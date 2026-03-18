import type {
  AgentDoctrineId,
  AgentGrowthFocusId,
  AgentModelSource,
} from '$lib/stores/agentJourneyStore'

export type StrategyRiskProfile = 'guarded' | 'balanced' | 'bold'
export type StrategyTimeframeProfile = 'scalp' | 'swing' | 'position'
export type StrategySignalProfile = 'priceAction' | 'orderFlow' | 'fundingBias' | 'memoryRecall'
export type StrategyRunType = 'backtest' | 'simulation'
export type StrategyRoleId = 'marketAnalyst' | 'researchLead' | 'riskManager' | 'executionChief'
export type StrategyRoleVerdict = 'support' | 'watch' | 'block'
export type StrategyRunVerdict = 'promote' | 'hold' | 'iterate' | 'block'

export interface StrategyRoleAssessment {
  role: StrategyRoleId
  score: number
  confidence: number
  verdict: StrategyRoleVerdict
  rationale: string[]
}

export interface StrategyAdjustmentSuggestion {
  field: 'doctrineId' | 'modelSource' | 'riskProfile' | 'timeframeProfile' | 'signalProfile'
  value: string
  reason: string
  expectedImpact: string
}

export interface StrategyRunResult {
  id: string
  type: StrategyRunType
  edgeScore: number
  winRate: number
  pnl: number
  maxDrawdown: number
  consistency: number
  deltaVsAnchor: number
  note: string
  createdAt: number
  verdict: StrategyRunVerdict
  summary: string
  nextAction: string
  readinessScore: number
  riskClearance: number
  regimeFit: number
  blockers: string[]
  strengths: string[]
  adjustments: StrategyAdjustmentSuggestion[]
  roleAssessments: StrategyRoleAssessment[]
}

export interface StrategyVariantRuntimeInput {
  id: string
  doctrineId: AgentDoctrineId
  modelSource: AgentModelSource
  growthFocus: AgentGrowthFocusId
  riskProfile: StrategyRiskProfile
  timeframeProfile: StrategyTimeframeProfile
  signalProfile: StrategySignalProfile
  runCount: number
}

export interface StrategyAnchorRuntimeInput {
  latestResult: Pick<StrategyRunResult, 'edgeScore'> | null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function hashString(input: string): number {
  let hash = 0
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(index)
    hash |= 0
  }
  return Math.abs(hash)
}

type EvalInput = {
  variant: StrategyVariantRuntimeInput
  runType: StrategyRunType
  noise: number
  echo: number
}

function verdictForScore(score: number): StrategyRoleVerdict {
  if (score >= 72) return 'support'
  if (score >= 56) return 'watch'
  return 'block'
}

function buildAssessment(
  role: StrategyRoleId,
  baseScore: number,
  confidenceBase: number,
  rationale: string[]
): StrategyRoleAssessment {
  const score = clamp(round(baseScore, 1), 32, 96)
  const confidence = clamp(round(confidenceBase, 1), 35, 96)

  return {
    role,
    score,
    confidence,
    verdict: verdictForScore(score),
    rationale: rationale.slice(0, 3),
  }
}

function evaluateMarketAnalyst({ variant, runType, noise, echo }: EvalInput): StrategyRoleAssessment {
  let score = 50
  let confidence = 57
  const rationale: string[] = []

  if (variant.growthFocus === 'signalHunter') {
    score += 7
    confidence += 3
    rationale.push('Momentum-first growth focus matches directional market reads.')
  } else if (variant.growthFocus === 'riskKeeper') {
    score += 3
    rationale.push('Risk-first growth focus slows entries but keeps market filters honest.')
  } else {
    score += 4
    confidence += 2
    rationale.push('Memory-led growth focus helps the analyst compare current and prior regimes.')
  }

  if (variant.signalProfile === 'priceAction') {
    score += 6
    rationale.push('Price action is surfacing clean structure for the analyst pass.')
  } else if (variant.signalProfile === 'orderFlow') {
    score += 5
    rationale.push('Order flow emphasis gives the analyst stronger momentum reads.')
  } else if (variant.signalProfile === 'fundingBias') {
    score += 3
    confidence += 3
    rationale.push('Funding bias gives the analyst better crowd-position context.')
  } else {
    score += 4
    confidence += 2
    rationale.push('Memory recall adds contextual pattern matches to the analyst pass.')
  }

  if (variant.timeframeProfile === 'swing') {
    score += 5
    confidence += 4
    rationale.push('Swing timeframe keeps signal noise low enough for consistent reading.')
  } else if (variant.timeframeProfile === 'scalp') {
    score += 3
    rationale.push('Scalp timeframe increases opportunity count but raises noise.')
  } else {
    score += 2
    confidence += 3
    rationale.push('Position timeframe improves context but slows directional response.')
  }

  if (variant.doctrineId === 'balanced') {
    score += 5
    confidence += 4
    rationale.push('Balanced doctrine keeps the analyst from overfitting one bias.')
  } else if (variant.doctrineId === 'aggressive') {
    score += 2
    rationale.push('Aggressive doctrine can exploit good signals quickly, but forces thinner confirmation.')
  } else {
    score += 3
    confidence += 2
    rationale.push('Defensive doctrine makes the analyst wait for cleaner confirmation.')
  }

  if (runType === 'backtest') {
    score += 4
    confidence += 2
    rationale.push('Historical replay gives the analyst a fuller comparison set.')
  } else {
    score += 1
    rationale.push('Simulation checks whether the analyst read survives forward pressure.')
  }

  return buildAssessment('marketAnalyst', score + noise, confidence + echo, rationale)
}

function evaluateResearchLead({ variant, runType, noise, echo }: EvalInput): StrategyRoleAssessment {
  let score = 49
  let confidence = 54
  const rationale: string[] = []

  if (variant.modelSource === 'hootVerified') {
    score += 8
    confidence += 6
    rationale.push('Verified model source gives the research lead tighter evidence discipline.')
  } else if (variant.modelSource === 'custom') {
    score += 6
    confidence -= 2
    rationale.push('Custom source increases experimentation range but raises variance risk.')
  } else {
    score += 4
    confidence += 3
    rationale.push('OpenAI starter model keeps the research loop fast and dependable.')
  }

  if (variant.growthFocus === 'memoryGardener') {
    score += 7
    confidence += 4
    rationale.push('Memory growth focus strengthens reflection and pattern carry-over.')
  } else if (variant.growthFocus === 'riskKeeper') {
    score += 4
    rationale.push('Risk-focused learning keeps the research brief grounded in failure review.')
  } else {
    score += 3
    rationale.push('Signal-focused growth keeps research tied to immediate directional proof.')
  }

  if (variant.signalProfile === 'memoryRecall') {
    score += 6
    confidence += 3
    rationale.push('Memory recall profile helps the research lead reuse prior playbooks.')
  } else if (variant.signalProfile === 'fundingBias') {
    score += 4
    confidence += 2
    rationale.push('Funding bias enriches the research pass with crowd and positioning context.')
  } else if (variant.signalProfile === 'priceAction') {
    score += 3
    rationale.push('Price action gives the research pass interpretable structure evidence.')
  } else {
    score += 2
    rationale.push('Order flow is useful, but can outrun the research lead when noisy.')
  }

  if (variant.timeframeProfile === 'position') {
    score += 4
    confidence += 3
    rationale.push('Longer timeframe improves the quality of the research sample.')
  } else if (variant.timeframeProfile === 'swing') {
    score += 3
    confidence += 2
    rationale.push('Swing timeframe offers enough confirmation without waiting too long.')
  } else {
    score -= 1
    rationale.push('Scalp timeframe compresses the research window and raises noise.')
  }

  if (runType === 'simulation') {
    score += 2
    confidence += 3
    rationale.push('Simulation confirms whether the research thesis survives unseen candles.')
  }

  return buildAssessment('researchLead', score + noise * 0.7, confidence + echo * 0.8, rationale)
}

function evaluateRiskManager({ variant, runType, noise, echo }: EvalInput): StrategyRoleAssessment {
  let score = 47
  let confidence = 58
  const rationale: string[] = []

  if (variant.riskProfile === 'guarded') {
    score += 9
    confidence += 4
    rationale.push('Guarded risk profile gives the risk manager room to approve more setups.')
  } else if (variant.riskProfile === 'balanced') {
    score += 5
    rationale.push('Balanced risk keeps upside open without fully dropping safety rails.')
  } else {
    score -= 6
    rationale.push('Bold risk profile raises the chance of failing the approval gate.')
  }

  if (variant.doctrineId === 'defensive') {
    score += 8
    confidence += 4
    rationale.push('Defensive doctrine lowers drawdown pressure on the risk desk.')
  } else if (variant.doctrineId === 'balanced') {
    score += 4
    rationale.push('Balanced doctrine gives the risk desk predictable failure ranges.')
  } else {
    score -= 7
    rationale.push('Aggressive doctrine forces wider loss tolerance and faster failure states.')
  }

  if (variant.timeframeProfile === 'position') {
    score += 6
    confidence += 2
    rationale.push('Position timeframe smooths decision noise for the risk desk.')
  } else if (variant.timeframeProfile === 'swing') {
    score += 3
    rationale.push('Swing timeframe preserves control without becoming too slow.')
  } else {
    score -= 5
    rationale.push('Scalp timeframe creates too many noisy failure branches.')
  }

  if (variant.signalProfile === 'fundingBias') {
    score += 4
    confidence += 2
    rationale.push('Funding bias adds context filters that improve risk approval quality.')
  } else if (variant.signalProfile === 'orderFlow') {
    score -= 2
    rationale.push('Order flow entries can outrun the risk manager when conviction spikes.')
  }

  if (variant.modelSource === 'hootVerified') {
    score += 4
    confidence += 3
    rationale.push('Verified model source reduces trust overhead for the risk gate.')
  } else if (variant.modelSource === 'custom') {
    score -= 4
    rationale.push('Custom model source raises governance and stability concerns.')
  }

  if (runType === 'simulation') {
    score += 3
    confidence += 4
    rationale.push('Simulation gives the risk manager a better forward-pressure read than replay alone.')
  }

  return buildAssessment('riskManager', score + noise * 0.5, confidence + echo * 0.6, rationale)
}

function evaluateExecutionChief({ variant, runType, noise, echo }: EvalInput): StrategyRoleAssessment {
  let score = 50
  let confidence = 53
  const rationale: string[] = []

  if (variant.doctrineId === 'aggressive') {
    score += 8
    rationale.push('Aggressive doctrine sharpens execution speed and decisiveness.')
  } else if (variant.doctrineId === 'balanced') {
    score += 4
    confidence += 2
    rationale.push('Balanced doctrine keeps execution adaptable across multiple setups.')
  } else {
    score -= 2
    rationale.push('Defensive doctrine lowers execution tempo and opportunity capture.')
  }

  if (variant.timeframeProfile === 'scalp') {
    score += 7
    rationale.push('Scalp timeframe gives execution the fastest repetition loop.')
  } else if (variant.timeframeProfile === 'swing') {
    score += 4
    confidence += 2
    rationale.push('Swing timeframe gives execution clearer trigger quality.')
  } else {
    score += 1
    rationale.push('Position timeframe slows execution but improves patience.')
  }

  if (variant.signalProfile === 'orderFlow') {
    score += 7
    confidence += 3
    rationale.push('Order flow profile turns execution into a conviction-driven closer.')
  } else if (variant.signalProfile === 'priceAction') {
    score += 5
    rationale.push('Price action profile gives execution clean trigger structure.')
  } else if (variant.signalProfile === 'memoryRecall') {
    score += 3
    rationale.push('Memory recall helps execution repeat previously successful setups.')
  }

  if (variant.growthFocus === 'signalHunter') {
    score += 5
    rationale.push('Signal hunter focus rewards faster execution on good reads.')
  } else if (variant.growthFocus === 'riskKeeper') {
    score += 1
    rationale.push('Risk keeper focus slows execution enough to avoid overtrading.')
  } else {
    score += 2
    rationale.push('Memory-led focus gives execution a repeatable playbook.')
  }

  if (variant.riskProfile === 'bold') {
    score += 3
    rationale.push('Bold risk profile gives execution more room to press the upside.')
  } else if (variant.riskProfile === 'guarded') {
    score -= 2
    rationale.push('Guarded profile reduces execution freedom when entries are time-sensitive.')
  }

  if (runType === 'simulation') {
    score += 3
    confidence += 3
    rationale.push('Simulation checks whether execution timing survives new tape.')
  }

  return buildAssessment('executionChief', score + noise * 0.8, confidence + echo, rationale)
}

function buildBlockers(
  result: Pick<StrategyRunResult, 'riskClearance' | 'consistency' | 'winRate' | 'deltaVsAnchor'>
): string[] {
  const blockers: string[] = []

  if (result.riskClearance < 52) blockers.push('Risk manager rejected the setup for exposure control.')
  if (result.consistency < 50) blockers.push('Research and execution disagree too often across runs.')
  if (result.winRate < 49) blockers.push('Backtest edge is still too thin to trust this live.')
  if (result.deltaVsAnchor <= 0) blockers.push('This build did not beat the current live anchor.')

  return blockers.slice(0, 3)
}

function buildStrengths(assessments: StrategyRoleAssessment[]): string[] {
  return assessments
    .filter((assessment) => assessment.verdict === 'support')
    .flatMap((assessment) => assessment.rationale.slice(0, 1))
    .slice(0, 3)
}

function buildAdjustments(
  variant: StrategyVariantRuntimeInput,
  result: Pick<StrategyRunResult, 'riskClearance' | 'consistency' | 'regimeFit'>,
  assessments: StrategyRoleAssessment[]
): StrategyAdjustmentSuggestion[] {
  const suggestions: StrategyAdjustmentSuggestion[] = []

  const pushSuggestion = (suggestion: StrategyAdjustmentSuggestion) => {
    if (suggestions.some((item) => item.field === suggestion.field && item.value === suggestion.value)) return
    suggestions.push(suggestion)
  }

  const riskAssessment = assessments.find((item) => item.role === 'riskManager')
  const marketAssessment = assessments.find((item) => item.role === 'marketAnalyst')
  const executionAssessment = assessments.find((item) => item.role === 'executionChief')

  if (result.riskClearance < 58) {
    if (variant.riskProfile !== 'guarded') {
      pushSuggestion({
        field: 'riskProfile',
        value: 'guarded',
        reason: 'The risk gate is the weakest link in this build.',
        expectedImpact: 'Raise approval odds and cut drawdown.'
      })
    }

    if (variant.timeframeProfile === 'scalp') {
      pushSuggestion({
        field: 'timeframeProfile',
        value: 'swing',
        reason: 'The current timeframe is creating too much noisy downside.',
        expectedImpact: 'Improve consistency without fully killing tempo.'
      })
    }
  }

  if (result.regimeFit < 60 && marketAssessment && marketAssessment.verdict !== 'support') {
    const nextSignal = variant.growthFocus === 'signalHunter'
      ? 'orderFlow'
      : variant.growthFocus === 'riskKeeper'
        ? 'fundingBias'
        : 'memoryRecall'

    if (variant.signalProfile !== nextSignal) {
      pushSuggestion({
        field: 'signalProfile',
        value: nextSignal,
        reason: 'The analyst pass is not getting enough clean evidence from the current signal profile.',
        expectedImpact: 'Sharpen regime fit and improve edge discovery.'
      })
    }
  }

  if (result.consistency < 60 && executionAssessment && executionAssessment.verdict === 'watch') {
    const nextTimeframe = variant.timeframeProfile === 'scalp' ? 'swing' : 'position'
    if (variant.timeframeProfile !== nextTimeframe) {
      pushSuggestion({
        field: 'timeframeProfile',
        value: nextTimeframe,
        reason: 'Execution is firing faster than the supporting evidence can hold.',
        expectedImpact: 'Reduce churn and stabilize repeat runs.'
      })
    }
  }

  if (riskAssessment && riskAssessment.verdict === 'block' && variant.doctrineId === 'aggressive') {
    pushSuggestion({
      field: 'doctrineId',
      value: 'balanced',
      reason: 'Aggressive doctrine is overloading the risk desk before the model is proven.',
      expectedImpact: 'Preserve upside while lowering rejection risk.'
    })
  }

  if (result.consistency < 55 && variant.modelSource === 'custom') {
    pushSuggestion({
      field: 'modelSource',
      value: 'openai',
      reason: 'The custom source is adding variance before the build is stable.',
      expectedImpact: 'Tighten the loop and make comparisons easier to trust.'
    })
  }

  return suggestions.slice(0, 3)
}

function buildVerdict(
  readinessScore: number,
  riskClearance: number,
  deltaVsAnchor: number
): StrategyRunVerdict {
  if (riskClearance < 52 || readinessScore < 54) return 'block'
  if (deltaVsAnchor >= 4 && readinessScore >= 70 && riskClearance >= 60) return 'promote'
  if (deltaVsAnchor >= 1.5 && readinessScore >= 62) return 'hold'
  return 'iterate'
}

function buildSummary(
  verdict: StrategyRunVerdict,
  strengths: string[],
  blockers: string[],
  runType: StrategyRunType
): { note: string; summary: string; nextAction: string } {
  const best = strengths[0] ?? 'the setup tightened overall discipline'
  const blocker = blockers[0]

  if (verdict === 'promote') {
    return {
      note: `${runType === 'backtest' ? 'Backtest' : 'Simulation'} cleared ${best.toLowerCase()}.`,
      summary: `This build now beats the live anchor and clears the risk gate.`,
      nextAction: 'Promote this build, then challenge it in Arena as the new live version.'
    }
  }

  if (verdict === 'hold') {
    return {
      note: `${runType === 'backtest' ? 'Backtest' : 'Simulation'} improved ${best.toLowerCase()}, but proof is still partial.`,
      summary: blocker ? `The build is improving, but ${blocker.toLowerCase()}` : 'The build improved, but still needs one more proving pass.',
      nextAction: 'Keep this as the lead candidate and rerun with one smaller adjustment.'
    }
  }

  if (verdict === 'block') {
    return {
      note: blocker ?? `The ${runType} run exposed a weak approval path.`,
      summary: `This build should not be promoted yet.`,
      nextAction: 'Lower risk or stabilize the timeframe before spending another proof run.'
    }
  }

  return {
    note: `${runType === 'backtest' ? 'Backtest' : 'Simulation'} found a usable direction, but not enough lift yet.`,
    summary: blocker ? `Iteration is required because ${blocker.toLowerCase()}` : 'The build needs another controlled tweak before promotion.',
    nextAction: 'Clone this build, change one lever, and rerun to look for a cleaner delta.'
  }
}

export function buildStrategyRunResult(
  variant: StrategyVariantRuntimeInput,
  anchorVariant: StrategyAnchorRuntimeInput | null,
  runType: StrategyRunType
): StrategyRunResult {
  const runIndex = variant.runCount + 1
  const seed = `${variant.id}:${variant.doctrineId}:${variant.riskProfile}:${variant.timeframeProfile}:${variant.signalProfile}:${runType}:${runIndex}`
  const hash = hashString(seed)
  const noise = ((hash % 11) - 5) * 0.85
  const echo = (((hash >> 3) % 9) - 4) * 0.65
  const experienceBonus = Math.min(variant.runCount * 0.9, 5.5)

  const assessments = [
    evaluateMarketAnalyst({ variant, runType, noise, echo }),
    evaluateResearchLead({ variant, runType, noise: noise * 0.9, echo: echo * 0.7 }),
    evaluateRiskManager({ variant, runType, noise: noise * 0.6, echo: echo * 0.9 }),
    evaluateExecutionChief({ variant, runType, noise: noise * 0.8, echo }),
  ]

  const market = assessments[0]
  const research = assessments[1]
  const risk = assessments[2]
  const execution = assessments[3]

  const regimeFit = clamp(round((market.score * 0.58 + research.score * 0.42) + experienceBonus * 0.4, 1), 36, 95)
  const riskClearance = clamp(round((risk.score * 0.82 + research.confidence * 0.18) + (runType === 'simulation' ? 1.5 : 0), 1), 30, 95)
  const consistency = clamp(
    round((research.score * 0.34 + risk.score * 0.38 + execution.confidence * 0.28) + experienceBonus * 0.45 - noise * 0.4, 1),
    32,
    95
  )
  const edgeScore = clamp(
    round((market.score * 0.34 + research.score * 0.2 + risk.score * 0.16 + execution.score * 0.3) + experienceBonus + noise, 1),
    34,
    95
  )
  const winRate = clamp(round(36 + (edgeScore - 50) * 0.72 + (consistency - 50) * 0.18 + echo, 1), 31, 89)
  const pnl = round(
    (execution.score - 50) * 0.4 +
      (market.score - 50) * 0.24 +
      (runType === 'backtest' ? 1.4 : 0.6) -
      (100 - riskClearance) * 0.08 +
      echo,
    1
  )
  const maxDrawdown = -round(
    clamp(
      7 +
        (100 - riskClearance) * 0.16 +
        (variant.riskProfile === 'bold' ? 2.8 : variant.riskProfile === 'balanced' ? 1.1 : -1) +
        (variant.doctrineId === 'aggressive' ? 2.4 : variant.doctrineId === 'defensive' ? -1.6 : 0) +
        (variant.timeframeProfile === 'scalp' ? 1.7 : variant.timeframeProfile === 'position' ? -1.4 : 0) -
        experienceBonus * 0.18,
      2.8,
      27
    ),
    1
  )
  const readinessScore = clamp(round(edgeScore * 0.42 + consistency * 0.24 + riskClearance * 0.22 + regimeFit * 0.12, 1), 36, 95)
  const anchorScore = anchorVariant?.latestResult?.edgeScore ?? edgeScore
  const deltaVsAnchor = round(edgeScore - anchorScore, 1)

  const provisional = {
    riskClearance,
    consistency,
    winRate,
    deltaVsAnchor,
    regimeFit,
  }

  const blockers = buildBlockers(provisional)
  const strengths = buildStrengths(assessments)
  const adjustments = buildAdjustments(variant, provisional, assessments)
  const verdict = buildVerdict(readinessScore, riskClearance, deltaVsAnchor)
  const messaging = buildSummary(verdict, strengths, blockers, runType)

  return {
    id: `run-${Math.random().toString(36).slice(2, 10)}`,
    type: runType,
    edgeScore,
    winRate,
    pnl,
    maxDrawdown,
    consistency,
    deltaVsAnchor,
    note: messaging.note,
    createdAt: Date.now(),
    verdict,
    summary: messaging.summary,
    nextAction: messaging.nextAction,
    readinessScore,
    riskClearance,
    regimeFit,
    blockers,
    strengths,
    adjustments,
    roleAssessments: assessments,
  }
}
