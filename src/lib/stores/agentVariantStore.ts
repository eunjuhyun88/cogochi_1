import { derived, get, writable } from 'svelte/store';
import type {
  AgentDoctrineId,
  AgentGrowthFocusId,
  AgentJourneyState,
  AgentModelSource,
} from '$lib/stores/agentJourneyStore';
import { agentJourneyStore } from '$lib/stores/agentJourneyStore';
import {
  buildStrategyRunResult,
  type StrategyAdjustmentSuggestion,
  type StrategyRiskProfile,
  type StrategyRoleAssessment,
  type StrategyRunResult,
  type StrategyRunType,
  type StrategySignalProfile,
  type StrategyTimeframeProfile,
} from '$lib/engine/strategyLabRuntime';
import { STORAGE_KEYS } from '$lib/stores/storageKeys';
import { autoSave, loadFromStorage } from '$lib/utils/storage';

export interface StrategyVariant {
  id: string;
  label: string;
  name: string;
  doctrineId: AgentDoctrineId;
  modelSource: AgentModelSource;
  growthFocus: AgentGrowthFocusId;
  riskProfile: StrategyRiskProfile;
  timeframeProfile: StrategyTimeframeProfile;
  signalProfile: StrategySignalProfile;
  runCount: number;
  latestResult: StrategyRunResult | null;
  results: StrategyRunResult[];
  createdAt: number;
  updatedAt: number;
}

export interface StrategyVariantCollection {
  agentKey: string;
  activeVariantId: string | null;
  promotedVariantId: string | null;
  variants: StrategyVariant[];
}

export interface JourneyProofGateStatus {
  phase: 'setup' | 'train' | 'iterate' | 'ready';
  label: string;
  detail: string;
  nextAction: string;
}

interface StrategyVariantState {
  collections: Record<string, StrategyVariantCollection>;
}

const STORAGE_KEY = STORAGE_KEYS.agentVariants;

export const STRATEGY_RISK_OPTIONS: Array<{
  id: StrategyRiskProfile;
  label: string;
  detail: string;
}> = [
  { id: 'guarded', label: 'Guarded', detail: 'Lower drawdown and cleaner survival.' },
  { id: 'balanced', label: 'Balanced', detail: 'A steadier middle lane for repeat tests.' },
  { id: 'bold', label: 'Bold', detail: 'Higher upside with rougher downside.' },
];

export const STRATEGY_TIMEFRAME_OPTIONS: Array<{
  id: StrategyTimeframeProfile;
  label: string;
  detail: string;
}> = [
  { id: 'scalp', label: 'Scalp', detail: 'Fast entries and noisy short windows.' },
  { id: 'swing', label: 'Swing', detail: 'Middle-speed reads with cleaner confirmation.' },
  { id: 'position', label: 'Position', detail: 'Longer holds with calmer survival curves.' },
];

export const STRATEGY_SIGNAL_OPTIONS: Array<{
  id: StrategySignalProfile;
  label: string;
  detail: string;
}> = [
  { id: 'priceAction', label: 'Price Action', detail: 'Candle structure and break points first.' },
  { id: 'orderFlow', label: 'Order Flow', detail: 'Momentum, flow, and conviction first.' },
  { id: 'fundingBias', label: 'Funding Bias', detail: 'Risk context and crowd positioning first.' },
  { id: 'memoryRecall', label: 'Memory Recall', detail: 'Pattern carry-over and recall first.' },
];

function safeRecord<T extends Record<string, unknown>>(value: unknown): value is T {
  return typeof value === 'object' && value !== null;
}

function buildJourneyKey(journey: AgentJourneyState): string {
  return journey.agentId ?? `draft:${journey.shellId}:${journey.growthFocus}:${journey.agentName || 'agent'}`;
}

function buildVariantId(): string {
  return `variant-${Math.random().toString(36).slice(2, 10)}`;
}

function variantNumber(label: string): number {
  const match = label.match(/^V(\d+)$/i);
  return match ? Number(match[1]) : 0;
}

function nextVariantLabel(collection: StrategyVariantCollection): string {
  const maxValue = collection.variants.reduce((highest, item) => Math.max(highest, variantNumber(item.label)), 0);
  return `V${maxValue + 1}`;
}

function defaultRiskForDoctrine(doctrineId: AgentDoctrineId): StrategyRiskProfile {
  if (doctrineId === 'aggressive') return 'bold';
  if (doctrineId === 'defensive') return 'guarded';
  return 'balanced';
}

function defaultTimeframeForFocus(growthFocus: AgentGrowthFocusId): StrategyTimeframeProfile {
  if (growthFocus === 'signalHunter') return 'scalp';
  if (growthFocus === 'riskKeeper') return 'position';
  return 'swing';
}

function defaultSignalForFocus(growthFocus: AgentGrowthFocusId): StrategySignalProfile {
  if (growthFocus === 'signalHunter') return 'orderFlow';
  if (growthFocus === 'riskKeeper') return 'fundingBias';
  return 'memoryRecall';
}

function createBaseVariant(journey: AgentJourneyState): StrategyVariant {
  const now = Date.now();
  return {
    id: buildVariantId(),
    label: 'V1',
    name: `${journey.agentName || journey.shellLabel} Core`,
    doctrineId: journey.doctrineId,
    modelSource: journey.modelSource,
    growthFocus: journey.growthFocus,
    riskProfile: defaultRiskForDoctrine(journey.doctrineId),
    timeframeProfile: defaultTimeframeForFocus(journey.growthFocus),
    signalProfile: defaultSignalForFocus(journey.growthFocus),
    runCount: 0,
    latestResult: null,
    results: [],
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeResult(input: unknown): StrategyRunResult | null {
  if (!safeRecord<Record<string, unknown>>(input)) return null;
  if (input.type !== 'backtest' && input.type !== 'simulation') return null;

  const normalizeRoleAssessment = (entry: unknown): StrategyRoleAssessment | null => {
    if (!safeRecord<Record<string, unknown>>(entry)) return null;
    if (
      entry.role !== 'marketAnalyst' &&
      entry.role !== 'researchLead' &&
      entry.role !== 'riskManager' &&
      entry.role !== 'executionChief'
    ) {
      return null;
    }
    if (entry.verdict !== 'support' && entry.verdict !== 'watch' && entry.verdict !== 'block') return null;

    return {
      role: entry.role,
      score: Number.isFinite(entry.score) ? Number(entry.score) : 0,
      confidence: Number.isFinite(entry.confidence) ? Number(entry.confidence) : 0,
      verdict: entry.verdict,
      rationale: Array.isArray(entry.rationale) ? entry.rationale.filter((item): item is string => typeof item === 'string').slice(0, 3) : [],
    };
  };

  const normalizeAdjustment = (entry: unknown): StrategyAdjustmentSuggestion | null => {
    if (!safeRecord<Record<string, unknown>>(entry)) return null;
    if (
      entry.field !== 'doctrineId' &&
      entry.field !== 'modelSource' &&
      entry.field !== 'riskProfile' &&
      entry.field !== 'timeframeProfile' &&
      entry.field !== 'signalProfile'
    ) {
      return null;
    }

    return {
      field: entry.field,
      value: typeof entry.value === 'string' ? entry.value : '',
      reason: typeof entry.reason === 'string' ? entry.reason : '',
      expectedImpact: typeof entry.expectedImpact === 'string' ? entry.expectedImpact : '',
    };
  };

  return {
    id: typeof input.id === 'string' ? input.id : buildVariantId(),
    type: input.type,
    edgeScore: Number.isFinite(input.edgeScore) ? Number(input.edgeScore) : 0,
    winRate: Number.isFinite(input.winRate) ? Number(input.winRate) : 0,
    pnl: Number.isFinite(input.pnl) ? Number(input.pnl) : 0,
    maxDrawdown: Number.isFinite(input.maxDrawdown) ? Number(input.maxDrawdown) : 0,
    consistency: Number.isFinite(input.consistency) ? Number(input.consistency) : 0,
    deltaVsAnchor: Number.isFinite(input.deltaVsAnchor) ? Number(input.deltaVsAnchor) : 0,
    note: typeof input.note === 'string' ? input.note : '',
    createdAt: Number.isFinite(input.createdAt) ? Number(input.createdAt) : Date.now(),
    verdict:
      input.verdict === 'promote' || input.verdict === 'hold' || input.verdict === 'block'
        ? input.verdict
        : 'iterate',
    summary: typeof input.summary === 'string' ? input.summary : '',
    nextAction: typeof input.nextAction === 'string' ? input.nextAction : '',
    readinessScore: Number.isFinite(input.readinessScore) ? Number(input.readinessScore) : 0,
    riskClearance: Number.isFinite(input.riskClearance) ? Number(input.riskClearance) : 0,
    regimeFit: Number.isFinite(input.regimeFit) ? Number(input.regimeFit) : 0,
    blockers: Array.isArray(input.blockers) ? input.blockers.filter((item): item is string => typeof item === 'string').slice(0, 3) : [],
    strengths: Array.isArray(input.strengths) ? input.strengths.filter((item): item is string => typeof item === 'string').slice(0, 3) : [],
    adjustments: Array.isArray(input.adjustments)
      ? input.adjustments
          .map((entry) => normalizeAdjustment(entry))
          .filter((entry): entry is StrategyAdjustmentSuggestion => Boolean(entry))
          .slice(0, 3)
      : [],
    roleAssessments: Array.isArray(input.roleAssessments)
      ? input.roleAssessments
          .map((entry) => normalizeRoleAssessment(entry))
          .filter((entry): entry is StrategyRoleAssessment => Boolean(entry))
          .slice(0, 4)
      : [],
  };
}

function normalizeVariant(input: unknown, fallback: StrategyVariant): StrategyVariant {
  if (!safeRecord<Record<string, unknown>>(input)) return fallback;

  const results = Array.isArray(input.results)
    ? input.results.map((entry) => normalizeResult(entry)).filter((entry): entry is StrategyRunResult => Boolean(entry)).slice(-6)
    : [];
  const latestResult = normalizeResult(input.latestResult) ?? results[results.length - 1] ?? null;

  return {
    id: typeof input.id === 'string' ? input.id : fallback.id,
    label: typeof input.label === 'string' && input.label.trim() ? input.label : fallback.label,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 32) : fallback.name,
    doctrineId:
      input.doctrineId === 'aggressive' || input.doctrineId === 'defensive'
        ? input.doctrineId
        : 'balanced',
    modelSource:
      input.modelSource === 'hootVerified' || input.modelSource === 'custom'
        ? input.modelSource
        : 'openai',
    growthFocus:
      input.growthFocus === 'riskKeeper' || input.growthFocus === 'memoryGardener'
        ? input.growthFocus
        : 'signalHunter',
    riskProfile: input.riskProfile === 'guarded' || input.riskProfile === 'bold' ? input.riskProfile : 'balanced',
    timeframeProfile:
      input.timeframeProfile === 'scalp' || input.timeframeProfile === 'position' ? input.timeframeProfile : 'swing',
    signalProfile:
      input.signalProfile === 'priceAction' ||
      input.signalProfile === 'orderFlow' ||
      input.signalProfile === 'fundingBias' ||
      input.signalProfile === 'memoryRecall'
        ? input.signalProfile
        : fallback.signalProfile,
    runCount: Number.isFinite(input.runCount) ? Number(input.runCount) : results.length,
    latestResult,
    results,
    createdAt: Number.isFinite(input.createdAt) ? Number(input.createdAt) : fallback.createdAt,
    updatedAt: Number.isFinite(input.updatedAt) ? Number(input.updatedAt) : fallback.updatedAt,
  };
}

function normalizeCollection(input: unknown, journey: AgentJourneyState): StrategyVariantCollection {
  const baseVariant = createBaseVariant(journey);
  if (!safeRecord<Record<string, unknown>>(input)) {
    return {
      agentKey: buildJourneyKey(journey),
      activeVariantId: baseVariant.id,
      promotedVariantId: null,
      variants: [baseVariant],
    };
  }

  const rawVariants = Array.isArray(input.variants) ? input.variants : [];
  const variants = rawVariants.length > 0
    ? rawVariants.map((entry, index) =>
        normalizeVariant(entry, index === 0 ? baseVariant : { ...baseVariant, id: buildVariantId(), label: `V${index + 1}` })
      )
    : [baseVariant];
  const activeVariantId =
    typeof input.activeVariantId === 'string' && variants.some((item) => item.id === input.activeVariantId)
      ? input.activeVariantId
      : variants[0].id;
  const promotedVariantId =
    typeof input.promotedVariantId === 'string' && variants.some((item) => item.id === input.promotedVariantId)
      ? input.promotedVariantId
      : null;

  return {
    agentKey: buildJourneyKey(journey),
    activeVariantId,
    promotedVariantId,
    variants,
  };
}

function normalizeState(input: unknown): StrategyVariantState {
  if (!safeRecord<Record<string, unknown>>(input)) {
    return { collections: {} };
  }

  const collections = safeRecord<Record<string, unknown>>(input.collections) ? input.collections : {};
  const journey = get(agentJourneyStore);
  const normalizedCollections: Record<string, StrategyVariantCollection> = {};

  for (const [key, value] of Object.entries(collections)) {
    const draftJourney: AgentJourneyState = {
      ...journey,
      agentId: key.startsWith('draft:') ? null : key,
    };
    normalizedCollections[key] = normalizeCollection(value, draftJourney);
  }

  return {
    collections: normalizedCollections,
  };
}

function ensureCollection(state: StrategyVariantState, journey: AgentJourneyState): StrategyVariantCollection {
  const key = buildJourneyKey(journey);
  return state.collections[key] ?? normalizeCollection(null, journey);
}

function upsertCollection(state: StrategyVariantState, journey: AgentJourneyState, nextCollection: StrategyVariantCollection): StrategyVariantState {
  const key = buildJourneyKey(journey);
  return {
    ...state,
    collections: {
      ...state.collections,
      [key]: {
        ...nextCollection,
        agentKey: key,
      },
    },
  };
}

function withVariantUpdated(
  collection: StrategyVariantCollection,
  variantId: string,
  updater: (variant: StrategyVariant) => StrategyVariant
): StrategyVariantCollection {
  return {
    ...collection,
    variants: collection.variants.map((variant) => (variant.id === variantId ? updater(variant) : variant)),
  };
}

function toVariantPatch(
  adjustment: StrategyAdjustmentSuggestion
): Partial<Pick<StrategyVariant, 'doctrineId' | 'modelSource' | 'riskProfile' | 'timeframeProfile' | 'signalProfile'>> {
  if (adjustment.field === 'doctrineId') {
    if (adjustment.value === 'aggressive' || adjustment.value === 'defensive' || adjustment.value === 'balanced') {
      return { doctrineId: adjustment.value };
    }
    return {};
  }

  if (adjustment.field === 'modelSource') {
    if (adjustment.value === 'openai' || adjustment.value === 'hootVerified' || adjustment.value === 'custom') {
      return { modelSource: adjustment.value };
    }
    return {};
  }

  if (adjustment.field === 'riskProfile') {
    if (adjustment.value === 'guarded' || adjustment.value === 'balanced' || adjustment.value === 'bold') {
      return { riskProfile: adjustment.value };
    }
    return {};
  }

  if (adjustment.field === 'timeframeProfile') {
    if (adjustment.value === 'scalp' || adjustment.value === 'swing' || adjustment.value === 'position') {
      return { timeframeProfile: adjustment.value };
    }
    return {};
  }

  if (adjustment.field === 'signalProfile') {
    if (
      adjustment.value === 'priceAction' ||
      adjustment.value === 'orderFlow' ||
      adjustment.value === 'fundingBias' ||
      adjustment.value === 'memoryRecall'
    ) {
      return { signalProfile: adjustment.value };
    }
  }

  return {};
}

const initialState = normalizeState(loadFromStorage<StrategyVariantState | null>(STORAGE_KEY, null));

function createAgentVariantStore() {
  const store = writable<StrategyVariantState>(initialState);

  function syncToJourney(journey: AgentJourneyState) {
    store.update((state) => {
      const key = buildJourneyKey(journey);
      if (state.collections[key]) {
        return state;
      }
      return upsertCollection(state, journey, normalizeCollection(null, journey));
    });
  }

  function updateActiveVariant(
    patch: Partial<
      Pick<StrategyVariant, 'doctrineId' | 'modelSource' | 'riskProfile' | 'timeframeProfile' | 'signalProfile' | 'name'>
    >
  ) {
    const journey = get(agentJourneyStore);
    store.update((state) => {
      const collection = ensureCollection(state, journey);
      if (!collection.activeVariantId) return state;

      const nextCollection = withVariantUpdated(collection, collection.activeVariantId, (variant) => ({
        ...variant,
        doctrineId: patch.doctrineId ?? variant.doctrineId,
        modelSource: patch.modelSource ?? variant.modelSource,
        riskProfile: patch.riskProfile ?? variant.riskProfile,
        timeframeProfile: patch.timeframeProfile ?? variant.timeframeProfile,
        signalProfile: patch.signalProfile ?? variant.signalProfile,
        name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim().slice(0, 32) : variant.name,
        updatedAt: Date.now(),
      }));

      return upsertCollection(state, journey, nextCollection);
    });
  }

  function selectVariant(variantId: string) {
    const journey = get(agentJourneyStore);
    store.update((state) => {
      const collection = ensureCollection(state, journey);
      if (!collection.variants.some((variant) => variant.id === variantId)) return state;
      return upsertCollection(state, journey, {
        ...collection,
        activeVariantId: variantId,
      });
    });
  }

  function createVariantFromActive() {
    const journey = get(agentJourneyStore);
    store.update((state) => {
      const collection = ensureCollection(state, journey);
      const active = collection.variants.find((variant) => variant.id === collection.activeVariantId) ?? collection.variants[0];
      const now = Date.now();
      const nextVariant: StrategyVariant = {
        ...active,
        id: buildVariantId(),
        label: nextVariantLabel(collection),
        name: `${journey.agentName || journey.shellLabel} ${nextVariantLabel(collection)}`,
        runCount: 0,
        latestResult: null,
        results: [],
        createdAt: now,
        updatedAt: now,
      };

      return upsertCollection(state, journey, {
        ...collection,
        activeVariantId: nextVariant.id,
        variants: [...collection.variants, nextVariant],
      });
    });
  }

  function applyAdjustment(adjustment: StrategyAdjustmentSuggestion, options: { clone?: boolean } = {}) {
    const journey = get(agentJourneyStore);
    const patch = toVariantPatch(adjustment);
    if (Object.keys(patch).length === 0) return;

    store.update((state) => {
      const collection = ensureCollection(state, journey);
      const active = collection.variants.find((variant) => variant.id === collection.activeVariantId) ?? collection.variants[0];
      const now = Date.now();

      if (options.clone) {
        const label = nextVariantLabel(collection);
        const nextVariant: StrategyVariant = {
          ...active,
          ...patch,
          id: buildVariantId(),
          label,
          name: `${active.name} ${label}`,
          runCount: 0,
          latestResult: null,
          results: [],
          createdAt: now,
          updatedAt: now,
        };

        return upsertCollection(state, journey, {
          ...collection,
          activeVariantId: nextVariant.id,
          variants: [...collection.variants, nextVariant],
        });
      }

      const nextCollection = withVariantUpdated(collection, active.id, (variant) => ({
        ...variant,
        ...patch,
        latestResult: null,
        results: [],
        runCount: 0,
        updatedAt: now,
      }));

      return upsertCollection(state, journey, nextCollection);
    });
  }

  function applyTopAdjustment(options: { clone?: boolean } = { clone: true }) {
    const collection = get(currentJourneyVariantCollection);
    const active = collection.variants.find((variant) => variant.id === collection.activeVariantId) ?? collection.variants[0];
    const topAdjustment = active?.latestResult?.adjustments?.[0] ?? null;
    if (!topAdjustment) return;
    applyAdjustment(topAdjustment, options);
  }

  function runVariant(runType: StrategyRunType) {
    const journey = get(agentJourneyStore);
    store.update((state) => {
      const collection = ensureCollection(state, journey);
      const active = collection.variants.find((variant) => variant.id === collection.activeVariantId) ?? collection.variants[0];
      const anchorId = collection.promotedVariantId ?? collection.variants[0]?.id ?? null;
      const anchorVariant = collection.variants.find((variant) => variant.id === anchorId) ?? null;
      const result = buildStrategyRunResult(active, anchorVariant, runType);

      const nextCollection = withVariantUpdated(collection, active.id, (variant) => ({
        ...variant,
        runCount: variant.runCount + 1,
        latestResult: result,
        results: [...variant.results, result].slice(-6),
        updatedAt: Date.now(),
      }));

      return upsertCollection(state, journey, nextCollection);
    });

    const readiness = get(agentJourneyStore).readiness;
    if (!readiness.firstValidationRun) {
      agentJourneyStore.markReadinessStep('firstValidationRun');
    }
  }

  function promoteVariant(variantId?: string) {
    const journey = get(agentJourneyStore);
    store.update((state) => {
      const collection = ensureCollection(state, journey);
      const nextId = variantId ?? collection.activeVariantId ?? collection.variants[0]?.id ?? null;
      if (!nextId || !collection.variants.some((variant) => variant.id === nextId)) return state;
      return upsertCollection(state, journey, {
        ...collection,
        promotedVariantId: nextId,
        activeVariantId: nextId,
      });
    });
  }

  function resetCurrentCollection() {
    const journey = get(agentJourneyStore);
    store.update((state) => upsertCollection(state, journey, normalizeCollection(null, journey)));
  }

  agentJourneyStore.subscribe(syncToJourney);

  return {
    subscribe: store.subscribe,
    updateActiveVariant,
    selectVariant,
    createVariantFromActive,
    applyAdjustment,
    applyTopAdjustment,
    runVariant,
    promoteVariant,
    resetCurrentCollection,
  };
}

export const agentVariantStore = createAgentVariantStore();

autoSave(agentVariantStore, STORAGE_KEY, (value) => value, 250);

export const currentJourneyVariantCollection = derived([agentVariantStore, agentJourneyStore], ([$variantState, $journey]) => {
  const key = buildJourneyKey($journey);
  return $variantState.collections[key] ?? normalizeCollection(null, $journey);
});

export const journeyStrategyVariants = derived(currentJourneyVariantCollection, ($collection) => $collection.variants);

export const activeJourneyVariant = derived(currentJourneyVariantCollection, ($collection) =>
  $collection.variants.find((variant) => variant.id === $collection.activeVariantId) ?? $collection.variants[0] ?? null
);

export const liveJourneyVariant = derived(currentJourneyVariantCollection, ($collection) =>
  $collection.variants.find((variant) => variant.id === ($collection.promotedVariantId ?? $collection.variants[0]?.id)) ??
  $collection.variants[0] ??
  null
);

export const anchorJourneyVariant = liveJourneyVariant;

export const journeyBestVariant = derived(currentJourneyVariantCollection, ($collection) =>
  [...$collection.variants]
    .sort((left, right) => {
      const leftScore = (left.latestResult?.readinessScore ?? 0) + (left.latestResult?.edgeScore ?? 0) * 0.4;
      const rightScore = (right.latestResult?.readinessScore ?? 0) + (right.latestResult?.edgeScore ?? 0) * 0.4;
      return rightScore - leftScore;
    })[0] ?? null
);

export const journeyProofGateStatus = derived(
  [agentJourneyStore, liveJourneyVariant, activeJourneyVariant, journeyBestVariant],
  ([$journey, $liveVariant, $activeVariant, $bestVariant]): JourneyProofGateStatus => {
    if (!$journey.minted) {
      return {
        phase: 'setup',
        label: 'Choose a lead first',
        detail: 'Create the first lead before trying to prove anything.',
        nextAction: 'Finish setup in Create.',
      };
    }

    const liveResult = $liveVariant?.latestResult ?? null;
    const bestResult = $bestVariant?.latestResult ?? null;

    if (!liveResult) {
      return {
        phase: 'train',
        label: 'No validated build yet',
        detail: 'Run the first backtest or simulation before entering proof mode.',
        nextAction: $activeVariant?.latestResult?.nextAction ?? 'Run a first validation pass in Terminal.',
      };
    }

    if (liveResult.verdict === 'block' || liveResult.riskClearance < 56 || liveResult.readinessScore < 58) {
      return {
        phase: 'iterate',
        label: 'Build needs another pass',
        detail: liveResult.blockers[0] ?? 'The current live build does not clear the risk or readiness gate.',
        nextAction: liveResult.nextAction,
      };
    }

    if (liveResult.verdict === 'promote' || (liveResult.readinessScore >= 70 && liveResult.riskClearance >= 60)) {
      return {
        phase: 'ready',
        label: 'Arena ready',
        detail: liveResult.summary,
        nextAction: 'Take the live build into Arena and collect proof.',
      };
    }

    return {
      phase: 'iterate',
      label: 'Candidate is improving',
      detail: bestResult?.summary ?? liveResult.summary,
      nextAction: bestResult?.nextAction ?? liveResult.nextAction,
    };
  }
);
