
# M2 plan — The Arcane Duelist

**Status:** Draft, revised 2026-11-29 with the resolved open questions (spec §8.1); awaiting the owner's approval · **Date:** 2026-11-29
**Spec:** [spec.md](spec.md) · **Tasks:** [tasks.md](tasks.md)

Every number below is a configurable initial hypothesis. The owner-approved intent is spec §2.1; the behavior and the acceptance criteria are in the spec's §5, which this plan implements.

## 1. What changes

The Triangle becomes an arcane duelist: it reads an incoming attack, defends with precise timing, and converts a successful defense into a powerful offensive opportunity.

| Current behavior | In this slice |
|---|---|
| Triangle's basic attack is a projectile | Proposed one-cell melee basic attack |
| Holding Space raises Guard after the tap window | Holding Space continues to Guard; a quick tap during an eligible reaction window attempts Parry |
| Guard reflects eligible projectiles | Guard keeps its existing blocking/reflection behavior |
| No explicit anticipation for melee attacks | Eligible melee attacks telegraph before resolving |
| No counterattack after a successful defense | A successful Parry opens a short manual Riposte opportunity |
| No post-hit repositioning ability | A successful basic hit or Riposte can open Shadow Step |
| No global backstab multiplier | Attacks from behind deal 2× damage for every DNA |

The Triangle's basic attack proposal is intentionally isolated from the Parry implementation. If the melee basic does not work in the lab, it can be revised without discarding the rest of the design.

## 2. Where each thing lives

Expected ownership, to be confirmed against the branch after K and any intervening merges:

```text
params/
  battle.json             arcane duelist parameters; world switches remain controlled by validation

packages/battle/src/
  params.ts               parameter schema and consistency
  state.ts                Triangle's ability state; BATTLE_VERSION
  kits.ts                 Space tap/hold resolution, opportunities and cooldowns
  combat.ts                melee attack, telegraph resolution, parry, riposte and backstab
  movement.ts              Shadow Step movement and destination validation
  step.ts                  pipeline integration and deterministic ordering
  events.ts                parry, perfect parry, riposte and shadow step events
  view.ts                  state exposed to battle screens and AI
  gambits.ts, actions.ts,
  mind.ts, presets.ts      AI decisions and Triangle preset
  setup.ts                 initial ability state, if needed

packages/protocol/src/
  index.ts                 input command additions, only if existing commands are insufficient
  battle-delta.ts          fields required by the client

apps/client/src/battle/
  input.ts                 Space tap/hold and directional dash input
  arena-view.tsx           telegraphs, parry feedback, riposte and Shadow Step feedback
  events-list.tsx          event descriptions
  labels.ts                labels for new events and states
  battle-screen.tsx        input and presentation integration

apps/client/src/lab/
  setup-form.tsx           ability switches and parameters, if needed
  labels.ts                new action labels

apps/cli/src/
  battle.ts                deterministic verification and relevant options
  junction-matrix.ts       matchup comparisons
  report.ts                ability usage and outcome reporting

docs/
  gdd/06-battles.md        Triangle design and global backstab rule
  gdd/07-autopilot.md      AI behavior, if the design requires a GDD update
  PLAYTEST.md              lab and world validation scripts
```

The implementation must follow the existing battle pipeline and avoid moving combat rules into the client. The client sends input and renders authoritative state/events; the battle package decides outcomes.

## 3. Parameters

Initial values are hypotheses for the lab. Every duration must be represented in whole ticks or converted consistently using the battle's 50 ms tick.

| Parameter (spec §6 names) | Initial hypothesis | Purpose |
|---|---:|---|
| `triangle.melee.reachCells` | 1 cell | Basic melee reach (may reuse the `kits.lance` path, spec §8.2 C2) |
| `triangle.melee.damagePermille` | 1000 | Basic melee damage, of `dna.triangle.damage` |
| `triangle.telegraphMs` | 450 ms | Warning before an eligible melee attack resolves (9 ticks) |
| `kits.parry.windowMs` | 200 ms | Ordinary Parry window: ticks `[T−4, T)` before impact |
| `kits.parry.perfectWindowMs` | 100 ms | Perfect Parry window: ticks `[T−2, T)`; must be ≤ `windowMs` |
| `kits.riposte.windowMs` | 1000 ms | Time to manually execute a Riposte (20 ticks) |
| `kits.riposte.meleeDamagePermille` | 2500 | Melee Riposte damage, of the basic melee damage |
| `kits.riposte.projectileDamagePermille` | 2000 | Returned projectile damage |
| `kits.riposte.projectileSpeedPermille` | 2000 | Returned projectile speed |
| `kits.riposte.projectileRangePermille` | 2000 | Returned projectile range |
| `kits.shadowStep.windowMs` | 1000 ms | Opportunity duration after an eligible hit (20 ticks) |
| `kits.shadowStep.rangeCells` | 2 cells | Maximum distance from the Triangle to the target along the dash |
| `backstab.damagePermille` | 2000 | Global damage multiplier for attacks from behind, every DNA |

Each ability has its own `enabled` switch in the `kits` block (K D21); the global backstab rule is a top-level `backstab` block. These names are the spec's §6 names. Do not introduce redundant parameters if an existing shared parameter already expresses the same rule (`kits.tapMs`, `ai.*.decisionMs`).

All multipliers use the repository's integer permille convention. Durations must be non-negative and tick-aligned where required. `checkConsistency` must validate relationships such as perfect Parry window ≤ Parry window.

## 4. State and mechanics

### 4.1 Triangle ability state

Add only the state needed to resolve the mechanics deterministically. The implementation should consider:

- Current Guard state and its existing cooldown.
- Telegraph state for an incoming eligible melee attack.
- A Parry opportunity, including its expiry and attack context.
- A Riposte opportunity, including its expiry and the target or projectile context.
- A Shadow Step opportunity, including its expiry and target.
- Any transient state needed to prevent one opportunity from being consumed twice.

Use explicit, serializable fields. Avoid timestamps from the wall clock: all expiry and timing decisions use battle ticks.

The exact representation is an implementation decision, but state transitions must be explicit and covered by tests.

### 4.2 Space input

Space remains the only Triangle ability key:

- A hold activates Guard according to the existing tap/hold rule.
- A quick tap during an eligible attack's reaction window attempts Parry.
- A quick tap outside an eligible reaction window performs the basic attack, when available.
- A second quick tap during a Riposte opportunity executes Riposte.
- A quick tap must not consume an opportunity that has already expired or been consumed.

The server-side battle simulation is authoritative for deciding whether an input was a tap, a hold, a Parry, a Riposte or a basic attack. Do not rely on client timing alone.

A Parry is decided by the **press tick** (spec B-49): a press inside an eligible window is a Parry attempt, so it is never late because the 150 ms tap threshold (`kits.tapMs`) has not elapsed. Outside a window, the existing release-based tap/hold rule applies. Contextual priority is Riposte, then Parry, then basic attack (spec B-45).

Preserve the existing kit-off behavior and the behavior of other DNAs.

### 4.3 Guard and Parry

Guard remains a sustained defense. It keeps the existing projectile reflection behavior and the melee blocking behavior introduced in K1, subject to the existing exceptions.

Parry is a distinct reaction action:

- It is attempted with a quick Space tap during the reaction window of an eligible attack.
- It only defends against attacks arriving from the Triangle's front.
- A successful Parry prevents the incoming attack and opens a Riposte opportunity.
- A perfect Parry is a successful Parry inside the narrower timing window and emits distinct visual feedback.
- A perfect Parry does not silently imply an extra damage bonus. Any additional reward requires evidence from playtesting and a separate decision.

The implementation must define deterministic precedence between Guard, Parry and basic attack. A held Space must not accidentally become a Parry.

### 4.4 Melee telegraph

An eligible melee attack must have a visible anticipation period before it resolves.

The attack's intended target and direction must remain unambiguous. The telegraph must be represented in authoritative battle state or events so all clients see the same attack and its timing.

The resolution must handle a target that moves, turns, dies or becomes invalid during the telegraph. Follow the existing combat rules where possible; do not introduce client-side hit decisions.

Decided in the spec (B-6 to B-9, U7 to confirm in the lab): only the Triangle's melee basic telegraphs in F1; the attacker is frozen during the wind-up (no move, turn or action), a micro-stun or its death cancels the attack, and the target may dodge out of the cell. The attack resolves at its impact tick against the cell it aimed at: an enemy takes the hit, an empty cell or a rock is a miss.

### 4.5 Riposte

A successful Parry opens a short manual opportunity:

- **Melee:** a second quick Space tap performs a high-damage melee counterattack.
- **Projectile:** a second quick Space tap launches the captured projectile back toward its original source.

The projectile Riposte preserves the original projectile's relevant properties and applies configurable damage, speed and range multipliers. It must not derive projectile speed from the Triangle's DNA if that would change the captured projectile's behavior.

The opportunity expires, is consumed once, and is invalidated if its target/context is no longer usable according to the spec's target-validity rules (B-22: the attacker must still be in melee reach and an enemy at execution).

Each participant holds **one** live Riposte or Shadow Step opportunity; a newer valid one replaces the older one, and an expired one is discarded (B-50). A parry window belongs to one incoming attack and is not in that slot. The returned projectile goes in the reversed incoming direction (B-29, U6).

### 4.6 Shadow Step

A successful basic attack or Riposte can open a Shadow Step opportunity.

The player activates it using the existing directional dash input, directing the dash toward the target. On a valid activation, the Triangle is placed immediately behind the target and faces it.

Shadow Step is a distinct movement technique, not an automatic consequence of Riposte. It must validate the destination against the grid, occupied cells, rocks and other movement constraints.

Decided in the spec: the destination is `D = target cell − target facing`; the Triangle ends on `D` facing the target's facing (B-34). `D` must be inside the arena, not a rock and not occupied by another creature (its own cell is allowed); the path must be free of rocks and boundaries, and the target's own cell is passed through (B-35, C6). An invalid target, destination or path falls back to a **normal dodge**, and the opportunity is not consumed (B-36, B-37). Shadow Step does not grant untouchable frames (B-38). Whether a successful Shadow Step starts the dodge cooldown is U3 (default: yes).

### 4.7 Backstab

Backstab is a global combat rule:

- An attack that hits an enemy from behind deals 2× damage.
- The rule applies to every DNA, not only Triangle.
- Determine the attacker's position relative to the target's facing at hit resolution.
- The rule must apply consistently to melee and projectile hits.
- Do not multiply damage twice when an attack has another damage multiplier.

The precise rear-sector geometry must be consistent with the four cardinal directions and documented in tests. Decided in the spec (§5.0, B-39 to B-43): the hit's **travel direction** `d` and the target's facing `f` give `dot = d · f`. `dot > 0` is from behind (2× once, as the last step of that hit's damage), `dot < 0` is from the front and `dot = 0` is a side attack (no backstab). The target's facing at hit resolution decides (OQ11). The rule is positional and deterministic, not the random critical that GDD 06 leaves open.

## 5. Tick pipeline and determinism

Integrate the mechanics into the existing battle stages without introducing wall-clock dependencies.

The implementation must establish a deterministic order for:

1. Receiving and validating commands.
2. Resolving tap/hold state and ability opportunities.
3. Updating telegraphs and their countdowns.
4. Resolving eligible attacks and Parry windows.
5. Resolving Riposte and projectile return.
6. Resolving movement, including Shadow Step.
7. Resolving projectile movement and hits.
8. Expiring opportunities and emitting events.

This is a conceptual ordering, not an instruction to add a new stage for every item. Prefer the smallest changes to the existing pipeline.

The exact order must preserve existing same-tick combat semantics and be covered by deterministic tests.

## 6. AI and presets

The Triangle AI should be able to:

- Recognize an incoming eligible attack and face its source.
- Attempt Parry within its reaction capability.
- Use Riposte when an opportunity is available.
- Use Shadow Step when the target and destination are valid.
- Continue using Guard when a sustained defense is more appropriate.

AI reaction difficulty must matter. Do not give AI perfect timing on every attempt or make it react to information unavailable to a human player.

Decided in the spec (B-51 to B-54): the AI attempts Parry at `telegraph start + reaction time`, the reaction being the difficulty's existing decision time and jitter (`ai.easy/normal/hard`); it succeeds only if that tick is inside the window, so no attempt is guaranteed perfect. It sees only what a human sees. It enters in F5, after the human mechanics pass the lab.

Keep the AI rules readable and bounded. Do not add a general-purpose combat planner as part of this slice.

## 7. Client feedback

The battle screen must communicate:

- An incoming melee telegraph and its direction/target.
- Guard state.
- Successful Parry.
- Perfect Parry, with a clearly distinct visual cue.
- Riposte availability and execution.
- Shadow Step activation and destination/result.

Perfect Parry feedback must be immediate and visually distinguishable from an ordinary successful Parry. It must not depend on color alone.

Use the existing event/view patterns. Do not make the client infer whether an action was successful from its own input timing.

## 8. Validation

### Unit and integration tests

- Tap, hold and release boundaries.
- Guard behavior unchanged where expected.
- Frontal Parry succeeds; rear and side attacks do not. Direction is tested for front (`dot < 0`), side (`dot = 0`) and rear (`dot > 0`), with the Triangle facing and not facing the attacker.
- Ordinary and perfect Parry boundaries, exact ticks: the first and last tick of `[T−4, T)` and `[T−2, T)`, and the impact tick `T` itself (too late). Input is at the press tick (B-49).
- Opportunity expiry at exactly `o + 20` ticks, and consumption once; a newer opportunity replaces an older one (B-50).
- Projectile capture keeps damage, source and speed, and the return applies the 2× multipliers; a fan lane is not capturable.
- Shadow Step placement at `D` facing the target's facing; invalid `D` or path falls back to a normal dodge.
- Melee telegraph timing and cancellation/invalid-target behavior.
- Melee Riposte damage and expiry.
- Projectile capture, source tracking and returned properties.
- Shadow Step trigger, target validity, destination validation and fallback.
- Backstab geometry and 2× damage across every DNA.
- No double consumption or stacking of opportunities.
- Simultaneous attacks and same-tick interactions.
- Serialization, restore and deterministic replay.

### Harness and balance

- `geo battle verify` on the established seeds.
- Existing kits-off fixture unchanged.
- Sweep and junction matrix with the relevant abilities enabled/disabled.
- Ability usage counters and matchup outcomes in the report.
- Runtime and network measurements against existing targets.
- Human lab tests for input feel, telegraph readability and the complete combo.

### Required gameplay checks

1. Can a player identify an incoming melee attack in time to react?
2. Does Parry feel meaningfully different from holding Guard?
3. Is perfect Parry visually obvious without obscuring the battle?
4. Is Riposte powerful enough to reward skill without making every failed Parry irrelevant?
5. Is Shadow Step reliable on the grid without creating impossible placements?
6. Does the full Parry → Riposte → Shadow Step → Backstab chain feel earned and readable?
7. Does the global backstab rule create unintended advantages for other DNAs?

## 9. Implementation sequence

| Phase | Scope | Exit condition |
|---|---|---|
| F0 | Spec, plan and tasks | Owner approves the documents |
| F1 | Basic melee attack and telegraph | Deterministic tests pass; attack and telegraph are readable in the lab |
| F2 | Guard/Parry and perfect feedback | Frontal reaction, timing boundaries and visual feedback validated |
| F3 | Melee and projectile Riposte | Both paths work, expire and consume opportunities correctly |
| F4 | Shadow Step | Valid destinations, invalid destinations and input interactions covered |
| F5 | Global backstab, AI and balance | Cross-DNA tests, sweeps and human lab validation complete |

Do not proceed to the next phase when its exit condition fails. Record findings and adjust the spec/params before expanding scope.

## 10. Running next to other slices

- K is the prerequisite: this slice builds on its kits, input and battle pipeline.
- Coordinate shared files with R and G if their branches are still active. Do not assume the versions or client files remain unchanged after merges.
- The repository already has a 2-cell melee lance (`kits.lance`, K D22, off). The new melee basic overlaps it: decide in F1 whether they share one path (spec §8.2 C2, U4).
- The ROADMAP does not yet list this slice, and CLAUDE.md orders R, E-min, then P. The owner places it (spec §8.2 C1); the plan does not edit the ROADMAP.
- G should consume the final Triangle Guard behavior; avoid parallel edits to the same battle mechanics.
- The final R balance pass should measure the changed kits after this slice is merged, not against an outdated Triangle.
- P must include the final Triangle mechanics in the friends' playtest if this slice is a prerequisite for it.

## 11. Risks and containment

| Risk | Containment |
|---|---|
| Space tap/hold ambiguity | Keep server-side resolution and test exact tick boundaries |
| Parry makes Guard obsolete | Keep Guard as sustained defense; Parry requires timing and frontal positioning |
| Riposte combo becomes an automatic kill | Validate each multiplier and opportunity duration in the lab |
| Shadow Step bypasses grid constraints | Reuse movement validation and test blocked destinations |
| Backstab over-buffs other DNAs | Measure cross-DNA matchups; keep multiplier configurable |
| AI gains an unfair reaction advantage | Use difficulty-dependent reaction timing |
| Slice grows into a combat rewrite | Keep changes within Triangle mechanics and the global backstab rule |

## 12. Owner checkpoint

This plan is a draft. Implementation starts only after the owner approves the plan and the task breakdown.

The initial numerical values are lab hypotheses. They may be adjusted through evidence and playtesting without changing the approved mechanical intent.
