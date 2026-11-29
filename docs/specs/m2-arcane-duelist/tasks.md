
# M2 tasks — The Arcane Duelist

**Status:** Draft, revised 2026-11-29 (open questions resolved, spec §8.1) · **Date:** 2026-11-29
**Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md)
**Branches:** `m2/arcane-duelist-f<n>-<slug>` (skill `commit`)

Each phase's exit condition is in [plan](plan.md) §9. Numbers are configurable hypotheses; behavior and boundaries are in the spec's §5.

## F0 — Spec and plan

- [x] Record the Triangle design decisions in GDD 06 (spec §2.1; GDD 06 "Decided"):
  - Arcane duelist identity.
  - Frontal Parry and manual Riposte.
  - Projectile capture and return.
  - Shadow Step after a successful basic hit or Riposte.
  - Global 2× backstab damage.
- [x] Update the spec with the approved Space behavior (spec B-44 to B-49):
  - Quick tap during an eligible reaction window attempts Parry (press-time, B-49).
  - Quick tap outside that window performs the basic attack.
  - Holding Space activates Guard.
  - Perfect Parry has distinct immediate visual feedback.
- [x] Ensure the spec distinguishes owner decisions (§2.1), accepted recommendations (§8.1) and initial hypotheses (§3, §6).
- [x] Resolve the spec's open questions OQ1 to OQ15 (§8.1); list the repository conflicts (§8.2) and the unresolved details (§8.3).
- [ ] Confirm links and paths against the current repository. (Relative links to `../m2-kits/`, `../../gdd/`, `../../adr/` and `../../ROADMAP.md` are checked; the ROADMAP is not edited.)
- [ ] **Checkpoint:** owner approves spec, plan and tasks before implementation. The owner also decides C1 (where the slice sits in the ROADMAP) and U1 (whether other DNAs' melee telegraphs and can be parried) before F2.

## F1 — Basic melee attack and telegraph

- [ ] Record a kits-off fixture before changing combat behavior, using the established verification seeds and representative sweep scenarios.
- [ ] Add the Triangle's basic melee attack parameters and schema validation.
- [ ] Implement the basic melee attack with its agreed reach, direction and cooldown semantics.
- [ ] Replace the Triangle's current basic projectile only when the melee path is complete and independently tested.
- [ ] Decide U4 (§8.3): whether the melee basic shares the `kits.lance` path with its own reach (C2). Confirm the param names (C3).
- [ ] Add an authoritative telegraph for the Triangle's melee basic (B-6, only the Triangle in F1; U1 is the owner's).
- [ ] Define deterministic telegraph start, countdown and resolution behavior: 450 ms = 9 ticks, impact tick `T = S + 9`, the direction and the cell fixed at `S`.
- [ ] Freeze the attacker during the wind-up; a micro-stun or its death cancels it; the target may dodge out (B-8, U7).
- [ ] Resolve against the aimed cell at `T`: an enemy takes the hit, an empty cell or rock is a miss (B-9).
- [ ] Add combat events and view fields required to render the telegraph.
- [ ] Draw the telegraph in the lab and battle screen.
- [ ] Add unit tests for attack range, facing, collision, telegraph duration and invalidation.
- [ ] Verify that other DNAs and kits-off behavior remain unchanged.
- [ ] Run `geo battle verify` and the kits-off fixture.

**F1 checkpoint**
- [ ] Basic attack works in the lab.
- [ ] Telegraph is visible and readable.
- [ ] Tests and deterministic verification pass.
- [ ] Owner validates the basic attack and telegraph feel before F2.

## F2 — Guard, Parry and perfect feedback

- [ ] Implement the Space tap/hold resolution for Triangle without changing other DNAs. A press inside an eligible window is a Parry attempt, decided by the press tick (B-49, U5); outside it the existing tap/hold rule applies.
- [ ] Preserve Guard as the sustained hold behavior.
- [ ] Implement Parry as a quick tap during an eligible reaction window.
- [ ] Restrict Parry to attacks arriving from the Triangle's front (`dot < 0`, and the Triangle faces the attacker at the press tick).
- [ ] Define and implement the ordinary Parry window `[T−4, T)` and the perfect window `[T−2, T)` (boundaries in spec §5.0; the impact tick itself is too late).
- [ ] Parry is available only against basic projectiles, the class the guard reflects; fan lanes are not captured (B-13).
- [ ] Ensure successful Parry prevents the incoming attack.
- [ ] Emit distinct events for successful Parry and perfect Parry.
- [ ] Draw immediate, distinguishable feedback for perfect Parry.
- [ ] Ensure feedback does not rely on color alone.
- [ ] Add tests for:
  - [ ] Tap versus hold boundaries.
  - [ ] Parry in front, side and rear.
  - [ ] Successful Parry timing boundaries.
  - [ ] Perfect Parry timing boundaries.
  - [ ] Guard behavior while Space is held.
  - [ ] Parry outside the reaction window falling back to the basic attack.
  - [ ] Simultaneous or overlapping incoming attacks.
- [ ] Verify the existing projectile reflection and melee blocking behavior.

**F2 checkpoint**
- [ ] Guard and Parry are distinguishable in input and behavior.
- [ ] Perfect Parry feedback is immediate and clear.
- [ ] Owner validates the reaction window and visual feedback.

## F3 — Riposte

- [ ] Add serializable Riposte opportunity state and expiry (live `[P, P+20)`, B-18 and B-24).
- [ ] One opportunity slot per participant: a newer valid opportunity replaces an older one; expired ones are discarded (B-50).
- [ ] A successful melee Parry opens a melee Riposte opportunity.
- [ ] A successful projectile Parry captures the original projectile context.
- [ ] A second quick Space tap executes the available Riposte, and the target is revalidated at execution: in melee reach and an enemy (B-22).
- [ ] Implement the high-damage melee counterattack (2.5× the basic melee damage).
- [ ] Implement projectile return in the reversed incoming direction (B-29, U6).
- [ ] Preserve the captured projectile's relevant properties.
- [ ] Apply configurable damage, speed and range multipliers.
- [ ] Define source/target invalidation and expiry behavior.
- [ ] Ensure an opportunity can only be consumed once.
- [ ] Emit Riposte availability and execution events.
- [ ] Draw Riposte feedback in the battle screen.
- [ ] Add tests for both Riposte paths, expiry, invalid targets, projectile properties and double consumption.
- [ ] Add ability usage counters to the relevant CLI reports.

**F3 checkpoint**
- [ ] Both Riposte paths work deterministically.
- [ ] Manual execution is reliable and does not conflict with Guard.
- [ ] Owner validates damage and opportunity duration in the lab.

## F4 — Shadow Step

- [ ] Add serializable Shadow Step opportunity state and expiry (20 ticks).
- [ ] A successful basic melee hit can open a Shadow Step opportunity.
- [ ] A successful Riposte that hits can open a Shadow Step opportunity.
- [ ] Reuse the existing directional double-tap dodge to request Shadow Step when the dash points at the target (B-33).
- [ ] Validate target identity, range (`rangeCells`) and availability.
- [ ] Resolve the destination `D = target cell − target facing` (B-34); the Triangle ends on `D` facing the target's facing. If it already stands on `D`, it only turns.
- [ ] Set Triangle's facing to the target's facing after a successful move.
- [ ] Validate destination against rocks, occupied cells and grid boundaries; the path is free of rocks and boundaries, and the target's cell is passed through (B-35).
- [ ] Implement the invalid-destination fallback: a normal dodge, the opportunity not consumed (B-36, B-37). Decide U3 (dodge cooldown, default yes).
- [ ] Ensure Shadow Step does not accidentally inherit dodge invulnerability.
- [ ] Define how Shadow Step interacts with a normal dodge and other movement commands.
- [ ] Emit activation, success and failure events as needed.
- [ ] Draw Shadow Step feedback.
- [ ] Add tests for valid/invalid destinations, target movement/death, expiry, facing and input conflicts.

**F4 checkpoint**
- [ ] Shadow Step works after both basic hit and Riposte.
- [ ] No invalid placement or unintended invulnerability.
- [ ] Owner validates the movement feel and the combo sequence.

## F5 — Global backstab, AI and balance

- [ ] Add the global backstab damage parameter (`backstab.damagePermille`, 2000) and schema validation, behind its own switch (OQ15).
- [ ] Implement the 2× damage rule for attacks from behind across all DNAs, once per hit as the last step (B-39, B-42). Decide U2 (stacking with riposte and charge, default multiplicative).
- [ ] Implement the rear geometry from spec §5.0: `dot = d · f` with the travel direction `d` and the target's facing `f`; `dot > 0` is from behind, `dot = 0` is a side attack and is excluded.
- [ ] Evaluate the target's facing at hit resolution (B-41).
- [ ] Mark the backstab in the damage event for the lab view (B-43).
- [ ] Add tests for front, side and rear attacks for every DNA and attack type (melee, projectile, fan lane, riposte).
- [ ] Update Triangle gambits to recognize telegraphs and attempt Parry at `telegraph start + reaction` (B-52); the attempt succeeds only inside the window, so no AI is guaranteed perfect.
- [ ] Add difficulty-dependent reaction timing from the existing `ai.*` decision times; do not give AI perfect timing by default.
- [ ] Add Riposte and Shadow Step decisions to the Triangle AI, with the AI seeing only what a human sees (B-53).
- [ ] Update Triangle presets only as required by the new mechanics.
- [ ] Add ability usage and outcome reporting to battle sweep and junction matrix.
- [ ] Run matchup sweeps with the new mechanics on/off where possible.
- [ ] Compare Triangle matchups against the K1 baseline.
- [ ] Measure the impact of global backstab on Square and Circle matchups.
- [ ] Validate simulation runtime and network frame cost.
- [ ] Run `geo battle verify` on established seeds.
- [ ] Verify kits-off fixture and existing deterministic tests.
- [ ] Update GDD 06 and GDD 07 with final behavior and any playtest findings.
- [ ] Add the human lab script to `docs/PLAYTEST.md`.

**F5 checkpoint**
- [ ] Global backstab works consistently for all DNAs.
- [ ] AI uses the new mechanics without unfair reaction timing.
- [ ] Matchup and performance reports are recorded.
- [ ] Owner validates the complete Parry → Riposte → Shadow Step → Backstab sequence.

## F6 — Integration and closure

- [ ] Confirm all relevant ability switches in `params/battle.json` remain off until the owner accepts the lab results.
- [ ] Enable only the mechanics that pass validation.
- [ ] Confirm battle and protocol version bumps follow the repository's versioning policy and account for intervening merges.
- [ ] Confirm saved-world recovery behavior for any incompatible battle state.
- [ ] Run `npm run check`.
- [ ] Run `geo battle verify` and the relevant `geo verify` seed.
- [ ] Run the final battle sweep and junction matrix.
- [ ] Record final measurements and unresolved balance findings.
- [ ] Update `docs/dashboard/current-status.md`.
- [ ] Update `docs/ROADMAP.md` to show the slice's status and dependencies.
- [ ] **Checkpoint:** owner accepts the final lab results and the slice is ready for the next dependent work.

## Notes for execution

- Do not implement multiple phases in one work unit.
- Keep the worktree clean between phases and use the repository's `commit` skill.
- Do not merge or push without the owner's instruction.
- If implementation reveals a contradiction with the spec, stop at the phase boundary and report the evidence before changing the design.
- Numerical values are hypotheses until validated; do not silently hard-code them.
