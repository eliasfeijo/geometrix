# M2 tasks — The Arcane Duelist

**Status:** Approved by the owner 2026-12-01 (F0's checkpoint: the documents, not any gameplay value); F1 done,
F2 done (AD1 played 2026-12-01) · **Date:** 2026-11-29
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
- [x] **Checkpoint:** the owner approves spec, plan and tasks (2026-12-01). This approves the documents, not any gameplay value.

## F1 — The wind-up and the triangle's melee basic

- [x] Record the "K+ off" fixture first: today's results on the `battle verify` seeds and a slice of the sweep.
- [x] Params (spec §6): `dna.<d>.windupMs`, `kits.parry`, `kits.riposte`, `kits.shadowStep`, `backstab`, in the
      schema, both params files (everything off, `windupMs` 0) and `checkConsistency` (tick multiples,
      `perfectWindowMs ≤ windowMs`, `riposte` requires `parry`, `shadowStep` requires `dodge`, `enabled` 0 or 1).
- [x] `Kit.windup` and its start in `attack()` (B-6, B-7): direction, `impactTick`, damage, the strike's stun and break
      from the bar released that tick; the cooldown starts at the wind-up.
- [x] Rooted (B-8): `turnToIntent` and the walk skip it, points fill as standing, `face` refused, the intent untouched;
      the dodge, a stun and death cancel it (`windupCancelled`).
- [x] The impact at `T` (B-9) against the first enemy on the locked line within reach; a dashing creep is missed.
- [x] The triangle's melee basic by `dna.triangle` values (B-1, B-5a); the lance's override unchanged.
- [x] Events and view for the wind-up; the lab draws its direction, cells and countdown.
- [x] Tests:
  - [x] `windupMs` 0 gives today's results (the "K+ off" fixture).
  - [x] Impact exactly at `S + windupTicks`; the cooldown counted from `S`.
  - [x] A held direction during the wind-up: no turn, no step; after `T` it walks on (no step queued while rooted, no
        step after a released key).
  - [x] Cancel by dodge (the cooldown stays spent, the dash moves), by a stun applied before `T`, by death; nothing
        lands afterwards.
  - [x] A target that walks or dodges out before `T` is missed; one that walks in is hit.
  - [x] The square's tap and released strike wind up with their bar's damage, stun and break; the collision strike
        stays instant.
  - [x] The triangle's basic at reach 1; with the lance on, reach 2 as today.
  - [x] Serialize, restore and replay mid-wind-up give the same hash.

**F1 record (2026-12-01).** `npm run check` green (145 files, 3,276 tests), `geo battle verify` deterministic, the
kits-off fixture unchanged and the new **"K+ off" fixture** (`apps/cli/test/kplus-off.test.ts`, recorded first: the
same sample with K's kits as `params/battle.json` has them, the lance off) unchanged. `geo battle sweep` (every kit
forced on, 9,200 battles) gives the **same report as `main`** line for line, apart from the run's id and time; the
3 × 3 cost 46.0 and 48.2 ms per 2,400 ticks (target 50); whole sweep 46.4 and 48.8 s against `main`'s 48.0 and 47.5 s
on the same quiet machine (noise). Seen in the real lab (Playwright, with the wind-ups switched on in a throwaway
params file): the ring and the threatened cells render; whether they read well is AD1's.

What F2 onwards needs to know:
- **`BATTLE_VERSION` 8** (the kit's serialized shape gained `windup`; a 7 snapshot or log is refused).
  `fixtures/lab-battle.json` was re-pinned (the new leaves off, version 8, new hash: the same commands). The junction's
  6 h world hash moved only with the params' text (checked: with the new leaves stripped it hashes as before).
  `PROTOCOL_VERSION` untouched: the frame sends the kit by value, so `kit.windup` (null in the world) already goes in
  it; F6 bumps the version with the rest of the frame.
- `combat.ts`: `blowReach` (the melee reach, the lance's override included; null for a shot), `windupTicks`,
  `strikeLine` (one melee blow on the line), `landWindup` (stage 3b, first in each participant's turn).
  `kits.ts`: `cancelWindup(log, participant, reason)`; `startDash` calls it, `applyHits` calls it on a stun and on
  death. `Kit.windup` = `{ id, dir, impactTick, damage, stunTicks, breakGuard }`, id from `nextId`.
- `view.ts`: `ViewKit.windup` = `{ id, dir, impactTick, cells }`, `cells` the clear line within reach (what F5's
  `dangerCells` can read). Client: `windupLeft` (`battle/kit.ts`), `WindupCells` and the ring in `kit-signs.tsx`.
- Events: `windup` (start, with `strike` for a released bar), `attacked` with `windup: id` at the impact,
  `windupCancelled` (`dodge`, `stun`, `death`).
- Every new switch is off and every `windupMs` 0 in both params files; the lab cannot set them yet (F2's task).
  `params/battle.json` keeps the triangle's shot (F6). `apps/cli/src/kit-uses.ts` `withKits` does not touch the K+
  switches: once F6 turns `shadowStep` on, `--kits off` (dodge 0) would break its "requires dodge" check — F5 extends
  it.
- `apps/cli/test/sample-results.ts` holds the sample both fixtures play.

Interpretations, to validate in the playtest:
1. A wound-up blow's `attacked` (the client's swing) goes out **at the impact**; at the start only `windup` (and the
   charged strike's `strike`, which carries the bar released then).
2. No other attack starts while winding up: a cooldown shorter than the wind-up waits for the impact; on the impact
   tick a new attack may start if the cooldown allows.
3. "Acts again from the impact tick on" (B-8): on the impact tick, after the blow, the attacker turns to its held
   direction and may step that same tick.
4. A guard raised during a wind-up does not cancel it, nor the other way round (until F2's Parry, which cancels it).
5. Escaping (edge or idle) while winding up takes the wind-up with the participant, with no `windupCancelled`; death
   emits it (`reason: "death"`) right before `died`.
6. The reach is read again at the impact (same participant and params), not stored in the wind-up.
7. The countdown ring is full on the first view after the start and shows one tick's share on the last view before
   the impact.
8. The new params' fixed values outside spec §6's table: `windupMs` is 0 for every DNA in both files (the spec's
   triangle 250 and square 450 are the experiment values, for the lab from F2); `backstab.damagePermille` and the
   Riposte multipliers only need to be ≥ 1 (no ≥ 1000 rule was asked).

## F2 — The guard against melee, Parry and Perfect Parry

- [x] Guard against frontal melee (B-17d, B-17e): wind-up impacts, instant blows, the lance and `chargeStrike`;
      blocked below the break threshold, broken at or above it (`held × 1000 ≥ breakGuardPermille × bar`).
- [x] The press edge (B-11): the 0 → 1 step of `pressed`, and `attackOnce` with Space up; none while held.
- [x] Threat selection (B-12, B-13): frontal wind-ups reaching the triangle and predicted frontal basic projectiles
      within `projectileThreatMs` and their range; earliest impact, then lowest id; live, Perfect or burned; one attempt
      per threat.
- [x] Resolution (B-15): at the impact, a live attempt and a frontal hit → parried; order Parry → guard → hit.
- [x] Release (B-16): a live attempt spends the tap; a hold still raises the guard; a burned press is a normal press.
- [x] A Parry cancels the triangle's own wind-up (B-17); it ignores the guard's cooldown (B-17a).
- [x] Events `blocked` (melee), `parried`, `perfectParry`; the lab draws them (Perfect not by colour alone).
- [x] The lab can set `dna.square.windupMs` (the experiment) and the triangle's.
- [x] Tests:
  - [x] Window boundaries with `W` 4 and Perfect 2: presses at `T − 4` (burned), `T − 3` and `T − 2` (ordinary),
        `T − 1` and `T` (Perfect), `T + 1` (no threat left).
  - [x] Tap vs hold at `tapMs` and `tapMs` + 1 tick; a sub-tick tap (`attackOnce` with Space up); the AI's tap.
  - [x] A hold started inside the window parries and then guards; one started before the window burns and guards.
  - [x] Front, side and rear: only front is a threat; the triangle turning between the press and `T`.
  - [x] Anti-spam: a second press against the same threat does nothing; a held Space makes no attempt; a new attack
        after a burned one can be parried.
  - [x] Overlaps: two wind-ups, the earliest impact is selected; equal impacts, the lowest id; the selected one
        cancelled, the other not parried by that press.
  - [x] Projectiles: a predicted frontal shot is a threat; a fan lane and a shot beyond the horizon or behind a rock
        are not; a burned prediction stays burned after the triangle moves.
  - [x] The guard blocks a frontal tap strike, the lance and a collision below the threshold (no damage, no stun, the
        idle clock not reset); a strike exactly at the threshold breaks it; side and rear blows land.
  - [x] A released strike above the threshold is parried.
  - [x] A Parry during the triangle's own wind-up cancels it; after a guard released, a new press parries during the
        guard's cooldown.

**F2 record (2026-12-01).** `npm run check` green (147 files, 3,324 tests), `geo battle verify` deterministic, the kits-off and
"K+ off" fixtures unchanged. `geo battle sweep` (every kit forced on, 9,200 battles)
gives the **same report as `main`** line for line apart from the run's id and times (`withKits` leaves the K+ switches
off); the 3 × 3 cost 47.9 and 49.9 ms per 2,400 ticks against `main`'s 47.3 and 50.1 ms on the same quiet machine
(noise; `main` itself brushed the 50 ms target once). Seen in the real lab (Playwright, Chromium, the build): the new
boxes and wind-up choices, a square's wind-up ring and cells, and an AI triangle's chance Parry (its tap) drawn and
listed, no page errors. The AI neither parries on purpose nor reads wind-ups yet (F5).

What F3 onwards needs to know:
- **`BATTLE_VERSION` 9** (F2 took it: the kit gained `press`, `parryPress` and `attempts`; the params a leaf). The
  battle's fixed hash and `fixtures/lab-battle.json` were re-pinned (the new leaf off, version 9, new hash, the same
  commands); the junction's 6 h world hash moved with the params' text only (the new rules are off there).
  `PROTOCOL_VERSION` untouched (F6).
- **A new switch, `kits.guard.blocksMelee`** (0 or 1; 0 in both params files, on in the lab; agreed with the
  orchestrator, for the owner at AD1): the guard's melee block (K1's change 2) has its own switch, because the guard is
  on in `params/battle.json` and the block would otherwise reach the world before AD4 (spec P10). The "K+ off" sample
  never strikes a raised guard frontally (counted: 0), so it says nothing about the block either way.
- `parry.ts`: `parryOn` (the guard skill with `kits.guard` and `kits.parry` on), `projectileImpact` (the tick a shot
  enters a cell if nothing moves), `parryThreats`, `pressParry`, `pruneAttempts`, `parries` (the resolution, called by
  `strikeLine` with the wind-up's id and by `moveProjectiles`). `combat.ts`: `guardBlocks`, `blockMelee`;
  `chargeStrike` takes the step's direction. `kits.ts` `stepKits`: the press (`kit.press` from `attackOnce` with Space
  up, or `pressed` leaving 0), then `pressParry`; a live press sets `kit.parryPress` (cleared by `resetHold`) or drops
  the latch of a sub-tick tap.
- F3's Riposte: `parries` is where the opportunity opens (melee: the attacker; projectile: the shot, which today just
  ends); B-45's order puts the Riposte before `pressParry` in `stepKits`; B-29a's `riposted` mark goes into
  `parryThreats`' projectile filter and `parries`.
- Events: `blocked` (now also melee: `from` the attacker), `parried` and `perfectParry` (`from`, `threat`, `kind`
  melee or projectile, `cell`), `windupCancelled` reason `parry`. Client: the effects `block` (a square shield) and
  `parry` (a diamond with four sparks; Perfect: eight rays and the word PERFEITO).
- The lab (`kit-switches.ts`): switches `parry` ("aparar ▲"), `blockMelee` ("guarda bloqueia corpo a corpo ▲"),
  `triangleMelee` ("▲ corpo a corpo": speed 0, reach 1), all on like the other kits; `windupMs` per square and
  triangle (0–500 ms; the form starts at ■ none, ▲ 250 ms). The lance box is on too, and with it the triangle's reach
  is the lance's 2: uncheck it to play the basic. The AI does not parry nor read wind-ups until F5.

Interpretations, to validate in the playtest:
1. The Parry belongs to the guard skill's owner and needs the guard switch on: it is the guard's tap.
2. A melee threat is a wind-up whose clear line within the attacker's reach holds the triangle's cell, whatever
   stands between (the blow itself hits the first enemy on the line at the impact).
3. "Within `projectileThreatMs`" is read like the windows: the predicted impact less than that many ticks ahead
   (450 ms: up to 8 ticks). The prediction counts stage 5's gain before the move, so this tick's move is the first.
4. A parried shot ends (no hit, gone); F3 turns it into the captured shot.
5. After a live press, only a tap is spent: a hold released past `tapMs` fires the basic attack, as a guard's release
   always does; a hold whose ticks all fell in the guard's cooldown counts as a tap (today's rule), so it is spent
   too.
6. `attackOnce` is a press only when the kit's Space was up (`pressed` 0, plan §4): a release and a new press inside
   one tick, after a hold, make no press.
7. When the triangle's own blow and the parried blow land on the same tick, stage 3b's id order decides whether the
   triangle's lands first.
8. A blocked collision strike is spent all the same (cooldown, bar, `spent`).
9. A burned press shows nothing on screen (no event, no view field): the player cannot tell "early" from "no threat".
10. Attempts survive a change of controller.

**AD1** (owner, lab): the wind-up and the Parry readable at 0, 100 and 200 ms RTT with jitter (spec §7.10); the
triangle's wind-up value; the square's wind-up played both ways (decided at AD3).

**AD1 record (owner, lab, 2026-12-01).** Played in the lab (▲ dominated × AI ■ "linha de frente", ■ wind-up 450 ms,
the lance off; then the ▲ wind-up at 150, 250 and 350 ms; then the ■ wind-up none and 450 ms, both sides).
- **Readable at 0, 100 and 200 ms:** the ring and the cells read well and leave time to react. At 100 ms slightly
  worse ("exige uma sincronização mental com o timing de latência"), several Perfect parries; at 200 ms much harder,
  the press anticipated, still possible; at 300 ms hard but some parries; 400 ms guessed unplayable. The sense that the
  wind-up gets shorter with latency is the RTT: the view arrives half an RTT late and the press half an RTT late, so
  at 200 ms about 250 ms of a 450 ms wind-up are left to see and press (R15: no prediction).
- **The cues:** the Perfect parry and the guard's block are told apart at a glance; the **ordinary parry went
  unnoticed**; after a failed parry the owner could not tell early from late. **Decided:** both go into F3 (a stronger
  ordinary parry; a sign for a wasted, early press).
- **The triangle's wind-up:** no difference felt between 150 and 350 ms; the owner left the value to the agent:
  **250 ms, provisional**, judged again at AD2 with the combo (▲ × ▲ and ▲ × ■). A possible input issue at 150 ms,
  not consistent: spamming Space sometimes did not attack. The agent's reading, to reproduce with a scripted test in
  F3: a new press clears the tap still waiting for the cooldown (K's rule: Space down is a hold), and a tap in a
  threat's window parries instead of attacking (B-16); neither depends on the wind-up's value.
- **The square's wind-up:** first impression **on** ("o ▲ ainda precisa de uma janela de tempo para reagir"), decided
  at AD3.
- **The finding that matters:** the owner lost every fight as ▲ and won every fight as ■ by just attacking: with no
  follow-up a parry only prevents damage, so defending pays nothing yet. The Riposte, the Shadow Step and the backstab
  (F3, F4) are what AD2 measures against it. The charge's collision is instant and not parryable (R3); the owner
  answered it with the guard.
- **Parked or asked** (GDD 06 and 07): the charge holding its course; a round of visual and sound feedback with the
  choice of libraries; the square AI's predictable opening charge (decided later the same day: tuned in F5,
  judged at AD3; GDD 07).
- **Interpretations:** F1's 1–8 and F2's 1–10 stay "to validate in the playtest" (owner), back at AD2.
- **Process:** the owner asked to stop scenarios whose answer is already known (AD1-D re-asked the ■ × ▲ balance).


## F3 — Riposte

- [x] The Parry's cues (AD1): the ordinary parry drawn more visibly; a sign for a press that wasted its attempt (the
      battle says so: an event or a view field, B-48); a scripted test of spamming Space (AD1's possible input issue).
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

**F3 handoff (2026-12-01, stopped for session usage; F3 is NOT closed).**

State:
- Done and committed: the Parry's cues (`parryBurned` event, effects `parry`/`early`) and the spam test. `check:fast`
  was green there. The cues have not been looked at in a real browser.
- Spam finding (`packages/battle/test/spam.test.ts`, report to the owner, not fixed): with every release seen no
  attack is lost; a release and the next press inside one 50 ms tick merge into one hold and nothing fires (K's input
  sampling, F2's interpretation 6).
- In a `wip(battle)` commit: the slot (`Kit.opportunity`, `Kit.riposting`, `Projectile.riposted`), its expiry, the
  melee Riposte, the capture and return, events `riposte` and `captured` with their list lines, `ViewKit.opportunity`,
  `BATTLE_VERSION` 10 (`riposte.ts`, `combat.ts`, `kits.ts`, `view.ts`, `step.ts`). Typecheck was green;
  `test/riposte.test.ts` had 18 of 19 passing, then the 19th's expectation was corrected and **not re-run**.
  **Not run:** the other tests, lint, Prettier on the last edit. The pinned hashes are **expected to fail**: they are
  not re-pinned for version 10.

Next steps:
1. Run `riposte.test.ts`; re-pin the battle's fixed hash (`packages/battle/test/serialize.test.ts`) and
   `apps/cli/test/fixtures/lab-battle.json` (version 10, new hash, same commands); check the junction's 6 h hash.
   The kits-off and "K+ off" fixtures must not change (B-55). `check:fast` green.
2. Add the missing tests, then tick the slot, melee and capture tasks: a dead target (B-22); the returned shot into
   a guard with the reflection at 0 blocks it (B-29a); a capture replacing a melee opportunity (B-28, B-50); restore
   mid-capture; the multipliers floored on odd values (B-26). File: `packages/battle/test/riposte.test.ts`.
3. Drawing (B-18, B-23, plan section 7): effects for `riposte` and `captured` (`apps/client/src/battle/effects.ts`,
   `arena-view.tsx`); the window ring and the held shot from `kit.opportunity` (`kit-signs.tsx`, `kit.ts`; the melee
   target marked). Test: `apps/client/test/lab-effects.test.ts`, `battle-kit.test.ts`.
4. Lab switch "riposte" (`apps/client/src/lab/kit-switches.ts`): today `riposte.enabled` follows the params (0), so
   the lab cannot play it. It needs `parry` on. Test: `battle-kit.test.ts`. Then look at it in the real lab.
5. CLI counter: a `riposte` use for the triangle (`apps/cli/src/kit-uses.ts`, `useOf`, `DNA_USES`).
6. Close: `npm run check`, `geo battle verify`, `geo battle sweep` and the 3×3 tick cost against `main` on the same
   machine; the F3 record.

Interpretations in the code, to record and validate at AD2:
1. A triangle whose basic is a shot gets no melee Riposte (B-19 needs a melee reach).
2. A Riposte press spends the tap like a live Parry (reuses `kit.parryPress`); held, it still guards.
3. A dashing target is a valid target and the Riposte misses it; a guard facing it blocks it (B-17f).
4. The melee Riposte does not cancel a pending wind-up of the triangle's own: both land (plan section 5's order).
5. The projectile Riposte does not touch the attack's cooldown.
6. A returned shot a guard reflects stays marked `riposted`.
7. The slot is taken in stage 3a (`kit.riposting`), so a Parry in 3b of the same tick opens a new one.
8. `parryBurned` is drawn for everyone watching, not only the triangle's player.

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
- [ ] The square's opening charge (owner, 2026-12-01; AD1, GDD 07): the AI's square no longer always charges at the
      start of a fight; it uses the charge "de forma mais inteligente".
- [ ] Parry rate per difficulty in the reports; a cap only with the owner's OK (B-52).
- [ ] Counters: wind-ups, blocks, parries (perfect, burned), Ripostes, Shadow Steps, backstabs.
- [ ] Sweeps and matrix: the triangle melee vs the shot; `--set dna.square.windupMs=0,450`; backstab alone and
      combined; fleeing battles; against K's F4 record and K1's measures.
- [ ] Tick cost and the frame's size against the existing targets.
- [ ] Tests: the AI never presses before a threat's window; it ripostes and steps when valid; its decisions read only
      the view.

**AD3** (owner): the AI's use; **the square's wind-up on or off** (R2); the square's opening
charge as tuned (GDD 07); the numbers that go to F6.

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
