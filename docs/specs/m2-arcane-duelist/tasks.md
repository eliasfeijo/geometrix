# M2 tasks — The Arcane Duelist

**Status:** F0 reconciled 2026-12-01 (the owner's decisions in spec §2.2); waiting for the owner's approval of the
documents. No implementation phase has started · **Date:** 2026-11-29
**Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md)
**Branches:** `m2/arcane-duelist-f<n>-<slug>` (skill `commit`)

Each phase's checkpoint is in [plan](plan.md) §9. Numbers are hypotheses; behavior and IDs are in the spec's §5. Every
phase ends with `npm run check` green, `geo battle verify` deterministic and the kits-off fixture unchanged.

## F0 — Spec and plan

- [x] Record the design intent in GDD 06 (spec §2.1).
- [x] Resolve OQ1–OQ15 (spec §8.1).
- [x] Design review (2026-12-01): the owner's decisions R1–R16 (spec §2.2), the conflicts with the code (spec §8.2),
      the documents reconciled (spec, plan, tasks, GDD 06 and 07, ROADMAP, dashboard, CLAUDE.md, R's tasks, G's plan,
      K's tasks).
- [ ] **Checkpoint:** the owner approves spec, plan and tasks. This approves the documents, not any gameplay value.

## F1 — The wind-up and the triangle's melee basic

- [ ] Record the "K+ off" fixture first: today's results on the `battle verify` seeds and a slice of the sweep.
- [ ] Params (spec §6): `dna.<d>.windupMs`, `kits.parry`, `kits.riposte`, `kits.shadowStep`, `backstab`, in the
      schema, both params files (everything off, `windupMs` 0) and `checkConsistency` (tick multiples,
      `perfectWindowMs ≤ windowMs`, `riposte` requires `parry`, `shadowStep` requires `dodge`, `enabled` 0 or 1).
- [ ] `Kit.windup` and its start in `attack()` (B-6, B-7): direction, `impactTick`, damage, the strike's stun and break
      from the bar released that tick; the cooldown starts at the wind-up.
- [ ] Rooted (B-8): `turnToIntent` and the walk skip it, points fill as standing, `face` refused, the intent untouched;
      the dodge, a stun and death cancel it (`windupCancelled`).
- [ ] The impact at `T` (B-9) against the first enemy on the locked line within reach; a dashing creep is missed.
- [ ] The triangle's melee basic by `dna.triangle` values (B-1, B-5a); the lance's override unchanged.
- [ ] Events and view for the wind-up; the lab draws its direction, cells and countdown.
- [ ] Tests:
  - [ ] `windupMs` 0 gives today's results (the "K+ off" fixture).
  - [ ] Impact exactly at `S + windupTicks`; the cooldown counted from `S`.
  - [ ] A held direction during the wind-up: no turn, no step; after `T` it walks on (no step queued while rooted, no
        step after a released key).
  - [ ] Cancel by dodge (the cooldown stays spent, the dash moves), by a stun applied before `T`, by death; nothing
        lands afterwards.
  - [ ] A target that walks or dodges out before `T` is missed; one that walks in is hit.
  - [ ] The square's tap and released strike wind up with their bar's damage, stun and break; the collision strike
        stays instant.
  - [ ] The triangle's basic at reach 1; with the lance on, reach 2 as today.
  - [ ] Serialize, restore and replay mid-wind-up give the same hash.

## F2 — The guard against melee, Parry and Perfect Parry

- [ ] Guard against frontal melee (B-17d, B-17e): wind-up impacts, instant blows, the lance and `chargeStrike`;
      blocked below the break threshold, broken at or above it (`held × 1000 ≥ breakGuardPermille × bar`).
- [ ] The press edge (B-11): the 0 → 1 step of `pressed`, and `attackOnce` with Space up; none while held.
- [ ] Threat selection (B-12, B-13): frontal wind-ups reaching the triangle and predicted frontal basic projectiles
      within `projectileThreatMs` and their range; earliest impact, then lowest id; live, Perfect or burned; one attempt
      per threat.
- [ ] Resolution (B-15): at the impact, a live attempt and a frontal hit → parried; order Parry → guard → hit.
- [ ] Release (B-16): a live attempt spends the tap; a hold still raises the guard; a burned press is a normal press.
- [ ] A Parry cancels the triangle's own wind-up (B-17); it ignores the guard's cooldown (B-17a).
- [ ] Events `blocked` (melee), `parried`, `perfectParry`; the lab draws them (Perfect not by colour alone).
- [ ] The lab can set `dna.square.windupMs` (the experiment) and the triangle's.
- [ ] Tests:
  - [ ] Window boundaries with `W` 4 and Perfect 2: presses at `T − 4` (burned), `T − 3` and `T − 2` (ordinary),
        `T − 1` and `T` (Perfect), `T + 1` (no threat left).
  - [ ] Tap vs hold at `tapMs` and `tapMs` + 1 tick; a sub-tick tap (`attackOnce` with Space up); the AI's tap.
  - [ ] A hold started inside the window parries and then guards; one started before the window burns and guards.
  - [ ] Front, side and rear: only front is a threat; the triangle turning between the press and `T`.
  - [ ] Anti-spam: a second press against the same threat does nothing; a held Space makes no attempt; a new attack
        after a burned one can be parried.
  - [ ] Overlaps: two wind-ups, the earliest impact is selected; equal impacts, the lowest id; the selected one
        cancelled, the other not parried by that press.
  - [ ] Projectiles: a predicted frontal shot is a threat; a fan lane and a shot beyond the horizon or behind a rock
        are not; a burned prediction stays burned after the triangle moves.
  - [ ] The guard blocks a frontal tap strike, the lance and a collision below the threshold (no damage, no stun, the
        idle clock not reset); a strike exactly at the threshold breaks it; side and rear blows land.
  - [ ] A released strike above the threshold is parried.
  - [ ] A Parry during the triangle's own wind-up cancels it; after a guard released, a new press parries during the
        guard's cooldown.

**AD1** (owner, lab): the wind-up and the Parry readable at 0, 100 and 200 ms RTT with jitter (spec §7.10); the
triangle's wind-up value; the square's wind-up played both ways (decided at AD3).

## F3 — Riposte

- [ ] `Kit.opportunity` (the slot, B-50) and its expiry at `o + 20`.
- [ ] Melee Riposte (B-18–B-22): on the press tick, damage `floor(basic × meleeDamagePermille / 1000)`, ignoring and
      restarting the attack's cooldown; the target revalidated (enemy, in reach in front).
- [ ] Projectile capture (B-23) and return (B-24–B-29a): from the triangle's current cell, `opposite(incoming)`, new
      id, the multipliers floored, `riposted` set, the triangle turned to it.
- [ ] Events (`captured`, `riposte`) and drawing (the held shot, the window).
- [ ] Riposte uses in the CLI counters.
- [ ] Tests:
  - [ ] Expiry: a press at `o + 19` ripostes, at `o + 20` is a normal press.
  - [ ] Consumed once, hit or not; a newer opportunity replaces the older (the held shot discarded).
  - [ ] Invalid target (moved away, dead, gone): discarded, and the press goes on as a Parry attempt or a normal press.
  - [ ] The returned shot keeps the captured source data with the multipliers; it hits nobody while held; it misses a
        source that left the line; another triangle cannot capture it; a guard reflects or blocks it.
  - [ ] Riposte priority over a Parry threat in the same press.

## F4 — Shadow Step and backstab

- [ ] Shadow Step opportunity in stage 6 (B-30, B-31): a basic melee or Riposte hit that dealt damage on a survivor,
      with the dodge on and `dodgeCooldownTicks` 0.
- [ ] Resolution in the `dodge` command (B-33–B-38a): direction and range, `D` and path validity, placement and facing,
      intent cleared, the dodge's cooldown (with the load stretch), guard dropped and hold reset, **no `kit.dash`**;
      the fallback normal dodge; any dodge ends the opportunity.
- [ ] `Hit.dir`; backstab in `applyHits` (B-39–B-43) behind `backstab.enabled`; the `hit` event marks it.
- [ ] Drawing: the Shadow Step and the backstab mark.
- [ ] Tests:
  - [ ] No opportunity when the dodge is cooling down at the hit; one when it is ready; a dodge used in the window
        ends it.
  - [ ] `D` behind a target facing the triangle (over its cell), facing sideways, and away; `D` on rock, off the
        arena, occupied; a creature on the path: fallback dodge.
  - [ ] Wrong direction or out of range: a normal dodge.
  - [ ] A blow arriving on the Shadow Step's tick lands (no invulnerability); a normal dodge still escapes it.
  - [ ] After the step the held key does not turn the triangle away.
  - [ ] Backstab front, side and rear for each DNA and kind: melee, wind-up blow, collision, projectile, fan lane,
        both Ripostes; the facing at stage 6.
  - [ ] Combined damage, exact: a full collision strike from behind (×2 bar × ×2), a melee Riposte from behind
        (×2.5 × ×2), a returned shot into a back (×2 × ×2), a reflected shot into a back; backstab applied once.

**AD2** (owner, lab): the full Parry → Riposte → Shadow Step → Backstab against a square and a triangle.

## F5 — AI and measurements

- [ ] Gambits and presets (plan §6, spec §5.9): `parry` above attacking, `riposte`, `shadowStep`; wind-up cells in
      `dangerCells` for every DNA.
- [ ] Parry rate per difficulty in the reports; a cap only with the owner's OK (B-52).
- [ ] Counters: wind-ups, blocks, parries (perfect, burned), Ripostes, Shadow Steps, backstabs.
- [ ] Sweeps and matrix: the triangle melee vs the shot; `--set dna.square.windupMs=0,450`; backstab alone and
      combined; fleeing battles; against K's F4 record and K1's measures.
- [ ] Tick cost and the frame's size against the existing targets.
- [ ] Tests: the AI never presses before a threat's window; it ripostes and steps when valid; its decisions read only
      the view.

**AD3** (owner): the AI's use; **the square's wind-up on or off** (R2); the numbers that go to F6.

## F6 — The world

- [ ] Protocol: the frame's new fields, `PROTOCOL_VERSION` (the next free).
- [ ] The world's battle screen: drawing and feedback (plan §7).
- [ ] `params/battle.json`: the mechanics that passed, on; the triangle's melee basic; the square's wind-up as AD3
      decided.
- [ ] `geo net` with a watcher, `geo verify --seed 42`, `npm run soak`, `geo battle verify`.
- [ ] GDD 06 and 07 with the final behavior; the PLAYTEST script.
- [ ] Dashboard and ROADMAP.

**AD4** (owner, a world battle); K+ closes, R F8a next.

## Notes

- One phase per work unit; the `commit` skill; no merge or push without the owner.
- A contradiction found in a phase stops it at its boundary, with the evidence for the owner.
