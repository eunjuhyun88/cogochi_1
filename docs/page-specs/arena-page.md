# Arena Page

Route scope:
- `/arena`

Purpose:
- Define the primary playable encounter route inside `Mission`.

## Primary User Job

- Resolve one meaningful encounter and leave with a clear result, reflection, and next step.

## Current Route Shape

- `/arena` still includes pre-match lobby and configuration behavior.
- The same match can be viewed through multiple presentation modes.
- Result flow includes more shell complexity than the release target needs.

This file defines the route contract while making the Steam release simplification explicit.

## Core Flow

1. User enters Arena as the next mission step.
2. Route checks the current strategy build proof gate before exposing lobby or draft actions.
3. If the build is not proof-ready, Arena stays blocked and routes the user back toward `Terminal` or `Agent HQ` training.
4. If the build is proof-ready, route establishes the current mission and encounter state quickly.
5. User commits to a stance or intervention.
6. Encounter resolves through the active battle phase.
7. Result screen shows consequence, score change, and next recommended action.
8. User exits toward `Agent HQ` or the next mission step.

## Release Target Contract

For the Steam-target version of `/arena`:

1. First contact should expose one primary battle presentation, not many equal view choices.
2. Lobby and setup chrome should be compressed or folded below the playable field.
3. The battle field must visually dominate the page more than HUD chrome.
4. The player must always know:
   - current phase
   - current stake
   - current next action
5. The result path must create replay desire, not only summarize telemetry.
6. The route should behave as one page with one obvious scroll container; avoid clipped content caused by nested hidden-overflow shells.

## Guardrails

- Do not let pre-match setup dominate first view.
- Do not let unverified builds enter live proof flow; Arena is a validation surface, not the first training step.
- Do not force users to discover a hidden inner scroll region just to see the bottom of the screen.
- Do not make tiny HUD labels compete with the playfield.
- Do not require wallet connection for the core mission loop.
- Do not expose tournament or bracket complexity before the base encounter is fun.
- Do not keep multiple same-weight panels if they delay the first decision.

## Key UI Blocks

- mission header with compact status
- proof-gate block state with training CTA when the build is not ready
- main encounter field
- one compact mission or objective card
- one compact combat log or event feed
- hypothesis or stance commit panel
- result screen with consequence and next-step CTA

## State Authority

- route phase, view mode, and transient encounter UI state: route local
- durable match state and result payload: server-backed Arena endpoints
- agent progression updates: shared progression and agent stores
- live market context: canonical live price store and route-specific read models

## Supporting APIs And Data

- `/api/arena/**`
- match and result payloads
- progression update endpoints
- live market context from shared price and market services

## Failure States

- first-time players see a lobby instead of a game
- too many view modes make the first decision unclear
- result screens feel like dashboards instead of encounter conclusions
- the route cannot explain why the player won or lost
- the player exits without a compelling reason to start another run

## Read These First

- `docs/design-docs/steam-ready-game-reset.md`
- `docs/design-docs/steam-ship-blueprint.md`
- `docs/product-specs/arena.md`
- `docs/design-docs/arena-domain-model.md`
- `docs/design-docs/learning-loop.md`
