# M2 tasks — The Arcane Duelist

**Status:** Approved by the owner 2026-12-01 (F0's checkpoint: the documents, not any gameplay value); F1 done,
F2 done (AD1 played 2026-12-01), F3 done, F4 done (AD2 played), F4b done (AD2b played), F5 done (AD3 played), F6
done (AD4 played 2026-12-01): **K+ closed** · **Date:** 2026-11-29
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
- [x] `Kit.opportunity` (the slot, B-50) and its expiry at `o + 20`.
- [x] Melee Riposte (B-18–B-22): on the press tick, damage `floor(basic × meleeDamagePermille / 1000)`, ignoring and
      restarting the attack's cooldown; the target revalidated (enemy, in reach in front).
- [x] Projectile capture (B-23) and return (B-24–B-29a): from the triangle's current cell, `opposite(incoming)`, new
      id, the multipliers floored, `riposted` set, the triangle turned to it.
- [x] Events (`captured`, `riposte`) and drawing (the held shot, the window).
- [x] Riposte uses in the CLI counters.
- [x] Tests:
  - [x] Expiry: a press at `o + 19` ripostes, at `o + 20` is a normal press.
  - [x] Consumed once, hit or not; a newer opportunity replaces the older (the held shot discarded).
  - [x] Invalid target (moved away, dead, gone): discarded, and the press goes on as a Parry attempt or a normal press.
  - [x] The returned shot keeps the captured source data with the multipliers; it hits nobody while held; it misses a
        source that left the line; another triangle cannot capture it; a guard reflects or blocks it.
  - [x] Riposte priority over a Parry threat in the same press.

**F3 record (2026-12-01).** `npm run check` green (150 files, 3,359 tests), `geo battle verify` deterministic (its
params keep the Riposte off; a restore mid-capture and mid-window replays the same in `riposte.test.ts`). The kits-off
and "K+ off" fixtures unchanged; the battle's fixed hash and `fixtures/lab-battle.json` re-pinned once for
`BATTLE_VERSION` 10 (b6db10b), and no later fix changed a result; the junction's 6 h world hash did not move.
`geo battle sweep` (every kit forced on, 9,200 battles) gives the **same report as `main`** line for
line apart from the run's id, the times and the new "triângulo | riposta" row (0.00: the AI does not riposte, and `withKits` leaves the K+ switches off). The 3 × 3 cost 49.7 and 47.2 ms per
2,400 ticks against `main`'s 47.7 and 46.2 ms, run in turn on the same machine (noise, as in F2; a first pair read
61–64 ms on both sides while an orphaned Vitest worker left in this worktree by an earlier run held a core: it was
killed and the pairs run again).
Seen in the real lab (Playwright, Chromium, the build): ▲ against an AI ■ with its 450 ms wind-up, a Parry then a
press: `apara`, `contra-ataca`, a hit of 50 (20 × 2.5); ▲ against an AI ●, a Perfect parry, the shot held and sent back
(the AI dodged it); the early press's CEDO and the ordinary APAROU, both new in F3, drawn; no page errors.

How F3 was made: a Sonnet lane wrote the cues, the spam test and the Ripostes as a `wip` (bdc8837) and stopped for
usage; free-model executors (Kilo, nemotron-3-ultra), each step reviewed by the orchestrator, re-pinned the hashes
(b6db10b), added tests (98feb13; one false "BUG?" test replaced by the orchestrator in b7c5f6b), ticked four test boxes
(c316ec5) and drew the Riposte (4c05a67). An Opus lane reviewed it all and closed: the battle code matched spec
sections 5.4, 5.5 and 5.8 and plan section 5's order. It fixed two small things (c888b4d: the view still showed a
Riposte on the step its window ended, which no press could take; a `projectileSpeedPermille` flooring a shot to 0 cells/s
would have left it on its cell forever, now refused) and added the tests the ticks claimed but did not have (a
blocked Riposte is spent; a newer melee Parry discards a held shot, as a real replacement; the view drops the slot). The
drawing was redone (100cdfc, 9289c64): the target in gold corners where it is drawn, the held shot past the facing's
pointer on the side it goes back to, a cross on the cell struck or a chevron for the shot, RIPOSTA above the Parry's
word, the gold in the palette; two client tests that only checked their own fixture were removed. Then the lab's
switch (20048f3) and the CLI counter (bdf6100).

What F4 onwards needs to know:
- **`BATTLE_VERSION` 10.** `riposte.ts`: `riposteOn` (the switch over `parryOn`), `openMeleeRiposte` (from
  `strikeLine` after a melee Parry), `captureShot` (from `moveProjectiles` after a projectile Parry), `riposteTarget`,
  `pressRiposte` (stage 3a, before `pressParry`: B-45), `expireOpportunities` (the tick's start, after `endDashes`).
  `combat.ts` `riposte()` runs first in a participant's turn of stage 3b. State: `Kit.opportunity` (the slot:
  `{ kind: "melee", target, expiresTick }` or `{ kind: "projectile", shot, expiresTick }`), `Kit.riposting` (null
  between ticks), `Projectile.riposted`.
- **The slot is F4's too** (B-50): the Shadow Step goes in `Kit.opportunity` as a third kind, the newest replacing the
  older. A melee Riposte's hit is pushed in `riposte()` with no `dir` or `kind` yet: F4 adds them to `Hit` (plan
  section 5) for the backstab and the Shadow Step grant.
- Events `riposte` (`participant`, `kind`, `dir`) and `captured` (`participant`, `from`, `cell`); `ViewKit.opportunity`
  (the melee target, or the way and damage the shot goes back with), absent once the window is over. The protocol's
  frame does not carry it yet (F6).
- The lab: the switch "riposta ▲" (on, greyed out and off without "aparar ▲"). The CLI: a "triângulo | riposta" row
  in the uses, 0 until the AI ripostes (F5).

Spam finding, for the owner at AD2 (`packages/battle/test/spam.test.ts`; not changed): with every release seen by the
battle no attack is lost, whatever the pace (one per cooldown, late by at most half a tap). A release and the next
press inside one 50 ms tick merge into one hold and **nothing fires** (K's input sampling, F2's interpretation 6): the
likeliest cause of AD1's "spamming Space sometimes did not attack". Changing it is a rule for the owner.

Interpretations in the code, to validate at AD2:
1. A triangle whose basic is a shot gets no melee Riposte (B-19 needs a melee reach).
2. A Riposte press spends the tap like a live Parry (it reuses `kit.parryPress`); held, it still guards.
3. A dashing target is a valid target and the Riposte misses it; a guard facing it blocks it (B-17f); either way it is
   spent.
4. The melee Riposte does not cancel a pending wind-up of the triangle's own: both land (plan section 5's order). A
   Parry already cancelled any wind-up before the opportunity, so this needs a wind-up started after it.
5. The projectile Riposte does not touch the attack's cooldown.
6. A returned shot a guard reflects stays marked `riposted` (no Parry captures it).
7. The slot is taken in stage 3a (`kit.riposting`), so a Parry in 3b of the same tick opens a new one.
8. `parryBurned` (CEDO) is drawn for everyone watching, not only the triangle's player.
9. (F3 review) The melee Riposte strikes its target wherever it stands on the clear line within reach, past any
   creature between (as F2's interpretation 2 for threats); with the basic's reach 1 the case cannot arise, only with
   the lance's 2.

## F4 — Shadow Step and backstab

- [x] Shadow Step opportunity in stage 6 (B-30, B-31): a basic melee or Riposte hit that dealt damage on a survivor,
      with the dodge on and `dodgeCooldownTicks` 0.
- [x] Resolution in the `dodge` command (B-33–B-38a): direction and range, `D` and path validity, placement and facing,
      intent cleared, the dodge's cooldown (with the load stretch), guard dropped and hold reset, **no `kit.dash`**;
      the fallback normal dodge; any dodge ends the opportunity.
- [x] `Hit.dir`; backstab in `applyHits` (B-39–B-43) behind `backstab.enabled`; the `hit` event marks it.
- [x] Drawing: the Shadow Step and the backstab mark.
- [x] The instant blow after the Shadow Step (owner, AD2-A, 2026-12-01): for `kits.shadowStep.strikeWindowMs`
      (1 000 ms) after a step, a press is the basic melee blow at once, with no wind-up, ignoring and restarting the
      attack's cooldown (as the melee Riposte); the slot's fourth kind, `shadowStrike`; the violet ring wider, outside
      the body (AD2-A: hidden by a creep standing close).
- [x] Tests:
  - [x] No opportunity when the dodge is cooling down at the hit; one when it is ready; a dodge used in the window
        ends it.
  - [x] `D` behind a target facing the triangle (over its cell), facing sideways, and away; `D` on rock, off the
        arena, occupied; a creature on the path: fallback dodge.
  - [x] Wrong direction or out of range: a normal dodge.
  - [x] A blow arriving on the Shadow Step's tick lands (no invulnerability); a normal dodge still escapes it.
  - [x] After the step the held key does not turn the triangle away.
  - [x] Backstab front, side and rear for each DNA and kind: melee, wind-up blow, collision, projectile, fan lane,
        both Ripostes; the facing at stage 6.
  - [x] Combined damage, exact: a full collision strike from behind (×2 bar × ×2), a melee Riposte from behind
        (×2.5 × ×2), a returned shot into a back (×2 × ×2), a reflected shot into a back; backstab applied once.

**F4 record (2026-12-01).** `npm run check` green (152 files, 3,410 tests), `geo battle verify` deterministic, the kits-off and
"K+ off" fixtures unchanged; the battle's fixed hash and `fixtures/lab-battle.json` re-pinned for `BATTLE_VERSION` 11
(the same commands); the junction's 6 h world hash did not move. `geo battle sweep` (every kit forced on, 9,200
battles) gives the **same report as `main`** line for line apart from the run's id and the times (`withKits` leaves the K+ switches off); the 3 × 3 cost 47.8 and 49.8 ms per 2,400 ticks against `main`'s 54.7 and 47.8 ms, run in turn on the same quiet machine (noise: `main` itself failed the 50 ms target once). Seen in the real lab (Playwright, Chromium, the build; ▲ dominated × an AI ■ "linha de frente" on
"fácil", the lance off): the hit opens the Shadow Step (the violet countdown ring on the triangle, the dashed triangle
on the cell behind the square), the double tap steps behind it (the afterimages, "passa às costas"), a wind-up the
step cancels is listed; with the dodge still cooling down from a first step, a later hit opens nothing (R12); no page
errors. The COSTAS mark was not caught on screen: in every try the AI square turned to face the triangle within about
0.5–0.7 s of the step, so the 250 ms blow after it landed from the front (see AD2).

What F5 onwards needs to know:
- **`BATTLE_VERSION` 11** (a log played with the Shadow Step or the backstab switched on now gives another result).
  `shadow-step.ts`: `shadowStepOn` (the guard skill, the switch and the dodge's), `openShadowStep` (stage 6, from
  `applyHits` after every hit is in), `shadowStepCell` (the geometry: target on the dodge's line within `rangeCells`,
  path, `D`), `shadowStep` (stage 1, from the `dodge` command before `startDash`). `kits.ts` `startDodgeCooldown` is
  what every dodge does to the kit (cooldown with the load stretch, bar, charge, guard); `startDash` ends a Shadow Step
  slot. `riposte.ts` `pressRiposte` leaves a Shadow Step slot alone (B-45: it is the dodge's).
- `Kit.opportunity` gains `{ kind: "shadowStep", target, expiresTick }` (`kits.shadowStep.windowMs`); `Kit.riposting`
  is typed `Riposte` (the two Ripostes). `ViewOpportunity` gains the same kind: the gambits (F5) read the target from it.
- `Hit.dir` (every hit: the blow's locked direction, the collision's step, the shot's or lane's flight, the Riposte's)
  and `Hit.kind` (`melee` for every basic melee blow, the lance's and the wound-up ones included; `riposte` for the
  melee Riposte and a returned shot's hit). `applyHits` multiplies by `backstab.damagePermille` when `dir` equals the
  target's facing there, before `min(damage, hp)`; the `hit` event carries `backstab: true`.
- Event `shadowStep` (`participant`, `target`, `from`, `cell`, `dir`); a Shadow Step emits no `dodge`, so the CLI's
  dodge counter leaves it out (F5's counters add it). A wind-up it cancels says `reason: "dodge"`.
- The client sends a double tap's dodge **after** its intent (049a61b): before, the intent of the key pressed again
  re-set the walk the Shadow Step had cleared, and the triangle turned away (B-38a). A normal dodge plays the same.
- The lab: "passo sombrio ▲" (needs "esquiva") and "golpe pelas costas", both on. `params/battle.json` keeps both off.

Interpretations in the code, to validate at AD2:
1. The lance's blow is the triangle's basic melee for the Shadow Step (B-5a: one melee path).
2. A returned shot's hit is a Riposte hit (B-31): it opens a Shadow Step, usually against a target beyond the 2-cell
   reach. A returned shot an enemy guard reflects keeps its mark, so its hit would open one for the reflecting triangle.
3. The opening is decided once the tick's hits are all in: a target a later hit of the same tick kills opens nothing,
   and neither does a hitter who died in it.
4. "The dodge ready" is read in stage 6, after this tick's countdown of the cooldown in stage 3a.
5. The cell behind the target is checked alone when the target faces sideways (no path from the target to it); a
   dashing creature on the path or on `D` blocks the step.
6. The step leaves the movement points as they were (as the dash does): a new key press after it walks at once.
7. A press with a Shadow Step in the slot is a normal press (a tap attacks, a hold guards) and keeps the slot; the
   new hit it lands replaces it (B-32).
8. Backstab: the damage shown is the multiplied one, down to the target's HP; a blocked or parried blow is no hit, so
   it is never a backstab.

How F4 was made: an Opus lane, alone on the machine; four commits (738bf04 the Shadow Step, 003aee5 the backstab,
049a61b the double tap's order, 417acbb the lab's drawing).

**AD2** (owner, lab): the full Parry → Riposte → Shadow Step → Backstab against a square and a triangle.

**AD2 record (owner, lab, 2026-12-01).** Played in the lab (`pedras`, RTT 0, "interpolar (1 tick)", the lance off,
■ wind-up 450 ms, ▲ 250 ms unless said).
- **Group A** (▲ × AI ■ "linha de frente", normal): the Parry, the Riposte and the Shadow Step worked, the step
  landing where the dashed triangle showed; the **backstab never landed**: the square always turned during the 250 ms
  wind-up of the blow after the step (also seen in a scripted run against the easy AI). The violet ring was hard to see
  with the square standing close. The square charged whenever the triangle stepped away, and the collision cannot be
  parried. **Decided** (owner): the instant blow after the step (spec R17, B-38b; 1 s, provisional), built in F4
  (0c71a71); the square's charge holds its course, in F5 (spec R18, GDD 06). The ring drawn wider (0c71a71), then over
  the creeps (d3a28b7).
- **Group A′** (the same, with the instant blow): the full combo landed several times, not always; "mais forte, mas
  ainda justo". Win rate by the session record: ▲ wind-up 250 ms 1/13, 150 ms 2/7, 350 ms 5/6, played in that order;
  the owner reads the rise as practice ("curva de aprendizado e sincronização mental do timing do combo"), not the
  value. **The triangle's wind-up stays 250 ms, provisional**, judged again at AD3.
- **Group B** (▲ × AI ▲ "escaramuçador", normal; 9/12 won): the combo works in the mirror, but with many effects at
  once (wind-up, Riposte window, hit) the fight is hard to read: parked as part of the visual feedback round (GDD 06,
  7aa0950). The AI triangle never held its guard long enough to be flanked and never used the Shadow Step (F5's
  gambits); some battles were won by spamming Space with no care for the Parry's timing, likely the normal AI's slow
  reaction: F5 measures it against the hard AI (AD3). No backstab taken while backing off; fair so far, to test with
  every DNA, alone and together (F5's matrix, AD3).
- **Group C** (decisions, no play). C1, the spam finding: the battle shall **keep a press and a release as separate
  events even inside one 50 ms tick**, never reducing the tick to the key's last state; this restores lost inputs and
  does not loosen the anti-spam rules (one Parry attempt per threat; repetition gives no new attempt), and is not a
  deliberate buff to spamming (spec R19). C2, the agent's edge rules (the F1–F4 interpretations): **kept** a, b, e, f,
  g, h, j, k, l, m, n, o, q (see the mapping below); **c**: the lance is **deprecated**, and Parry and Riposte are not
  adapted to keep its reach-2 interactions (spec R20); **i**: a valid Riposte has priority over a wind-up of the
  triangle's own started after the Parry, which never stops the Riposte (spec R21); **p**: the Shadow Step becomes a
  **contextual teleport** (spec R22), with the owner's placement rules. Two more decisions: the **brief root after the
  Shadow Step**, a hypothesis to test (spec R23), and **simultaneous impacts** in place of the id-order tie-break
  (spec R24).
- **What stays validated from the lab play** (not asked): the swing drawn at the impact and walking right after it
  (F1 1, 3, 7); Space held after a Parry or a Riposte still guards, a tap fires nothing (F2 5, F3 2); a press with a
  Shadow Step open is a normal press (F4 7).
- **The edge rules' letters**, for the record: a = F1 4; b = F1 5; c = F2 2 and F3 9 (reach 2 exists only with the
  lance); d = F2 7 (replaced by R24); e = F2 8; f = F2 10; g = F3 1; h = F3 3; i = F3 4 (R21); j = F3 5; k = F3 6;
  l = F3 8; m = F4 1; n = F4 2; o = F4 3; p = F4 5 (replaced by R22); q = F4 8. Technical readings not put to the
  owner, kept: F1 2, 6, 8; F2 1, 3, 6 (replaced by R19); F2 4 and 9 (superseded by F3); F3 7; F4 4, 6.
- **Conflicts with F4 as built** (for the owner before any code): R22 replaces B-33, B-35 and B-36's path and range
  rules, which F4 implemented (`shadowStepCell`, `kits.shadowStep.rangeCells`); R24 changes R9 when the triangle's
  own blow and the blow it parries land on the same tick (today the participants' id order decides whether the
  triangle's lands); R19 changes F2's interpretation 6 (a release and a press in one tick merge into a hold). None
  needs a new architecture: stage 6 already applies every hit of a tick together (two creeps that kill each other
  both die, an attacker that dies still lands its blow), so R24's residual is the Parry's cancellation in stage 3b.
- **Group D** (decisions, no play; owner, 2026-12-01). The Shadow Step's double tap only counts **roughly towards
  the target**; when the cell behind is taken, the **sides of the target**, the triangle **facing the target**; with
  no valid cell, **a normal dodge**; the rooted target **may still dodge out** (the owner's leaning, validated once
  built); **any damage the triangle deals opens the Shadow Step**: the basic blow, the Riposte, the guard's reflection
  (the owner had already said so in group C); when the Riposte goes out it **cancels the triangle's pending wind-up,
  but never a blow whose impact is already determined**. The owner left two to the agent: **the phase** (F4b on this
  branch, below: rule changes found at a checkpoint are built in a fresh session, and `main` never gets the Shadow
  Step R22 replaces; the owner had leaned to F5) and **the lance** (off in the lab now and marked deprecated in the
  code, so no session adapts to it; its code removed in F6). The agent's reading, to validate at AD2b: the rear
  diagonals are not fallback cells (a 4-direction blow cannot strike from them), nor the cell in front of the target.

## F4b — The AD2 rule changes

Branch `m2/arcane-duelist-f4-shadow-step` (the same; F4 and F4b merge together). Spec R19–R24; plan section 9.1. Built
in a fresh session (the owner's rule: a checkpoint's rule changes are not built where they were found).

- [x] Input inside a tick (R19): a release and a press of Space in one tick both count: the release's tap, then the new
      press (its Parry attempt). One attempt per threat stays; `spam.test.ts` rewritten to the new rule.
- [x] Simultaneous impacts (R24) and the Riposte's priority (R21): in stage 3b, a Parry or a Riposte cancels only a
      wind-up of the triangle's whose impact is after this tick; a blow landing this tick is never erased, whatever
      the ids. Tests with both id orders; the stage-6 cases (two creeps killing each other both die, an attacker
      dying in the tick still lands) pinned by test.
- [x] The Shadow Step as a teleport (R22): any damage the triangle deals on a survivor opens it (the guard's reflection
      too); the double tap counts when its direction brings the triangle nearer the target on that axis; no range and
      no path check (`rangeCells` removed); the cell behind the target, else its two sides (the nearer to the
      triangle; then a fixed order), facing the target from a side; never off the arena, rock or a creep; with no
      valid cell, a normal dodge. No `kit.dash`, the dodge's cooldown, no invulnerability; the instant blow after it
      unchanged.
- [x] The root after the Shadow Step (R23, a hypothesis): `kits.shadowStep.rootMs` (150 to start); the target cannot
      walk, but may turn, attack, guard and dodge out (the owner's leaning); the lab draws it.
- [x] The lance (R20): off in the lab's "all on"; marked deprecated at its param and code; nothing new adapted to it.
- [x] Fixtures: the kits-off and "K+ off" results unchanged; hashes moved only by the params' text; sweep and `battle
      verify` as in F4.

**F4b record (2026-12-01).** `npm run check` green (153 files, 3,446 tests), `geo battle verify`
deterministic, the kits-off and "K+ off" fixtures unchanged. `BATTLE_VERSION` stays 11 (plan 9.1: F4 is unmerged). The
fixed hashes moved with the state's shape and the params' text only, each checked by hashing the same replay with the
new fields taken out (the battle's reference hash, `fixtures/lab-battle.json`, the junction's 6 h world, which ends with
no battle live). `geo battle sweep` (every kit forced on, 9,200 battles): the same results as F4's sweep, row by row (`battle.csv` without its time column), so the K+ switches stay off in it and R19 and R24 change nothing the AI does; the 3 × 3 cost 49.6 ms per 2,400 ticks (F4's 47.8 and 49.8 ms; the target 50).

What F5 onwards needs to know:
- **Input (R19):** `Kit.letGo`, set by stage 1 when an `intent` lets go of a hold stage 3a had counted (`pressed > 0`);
  an `attackOnce` after it in the same tick is a press (`kit.press`). Stage 3a (`letGoOf` in `kits.ts`) ends that hold
  first, its tap or skill going out, then takes the new press with its own attempt. The AI sets its intent directly,
  so it never makes one: only commands do.
- **Simultaneous impacts (R24, R21):** `cancelPendingWindup` (`kits.ts`) is what a Parry (`parries`) and a Riposte
  (`riposte` in `combat.ts`, every kind, the instant blow after a step included) do to the triangle's own wind-up: it
  stays when its impact is this tick. `windupCancelled` gains `reason: "riposte"`. Stage 6 already applied every hit of
  a tick together; `simultaneous.test.ts` pins both id orders.
- **The teleport (R22):** `shadow-step.ts` `shadowStepLanding` (rear, else the nearer side, facing the target; the
  triangle's own cell counts as free) and `shadowStepCell` (the slot, the target, the axis check); `Hit.kind` is gone:
  any hit of a guard-skill participant that took HP off a survivor opens it (`openShadowStep` checks the skill).
  `kits.shadowStep.rangeCells` removed. `ViewOpportunity` `shadowStep` gains `landing` (`{ cell, facing }` or null):
  the gambits (F5) can read where a step would land.
- **The root (R23):** `kits.shadowStep.rootMs` (150), `Kit.rootTicks` set on the target by the step, counted down at
  the start of each participant's stage 4 whatever else holds it, and read there only (as the wind-up's root: the
  points fill as when standing). `ViewKit.rootTicks`. The lab: "raiz do passo sombrio" (nenhuma, 100, 150 ms), violet
  stakes at the target's feet.
- **The lance (R20):** off in the lab's "all on" ("lança ▲ (obsoleta)"), named in a matchup only when on; marked at
  its param and `blowReach`. F6 removes it.

Interpretations in the code, to validate at AD2b:
1. A tap armed by the release of a hold still goes out when the new press of the same tick is taken by a Parry or a
   Riposte: the press spends its own tap only. Down, up and down again inside one tick are one attack (one per tick).
2. A Riposte cancels the pending wind-up with every kind of follow-up, the instant blow after a step included.
3. Any damage the triangle deals opens the Shadow Step, its basic shot too when its basic is a shot (the old triangle,
   only with the melee basic off).
4. "Roughly towards": the dodge brings the triangle nearer the target on the dodge's axis; a target straight above it
   (same column), with a sideways dodge, is a normal dodge.
5. The nearer side is by grid steps to the triangle; a tie takes the upper, then the left one (a fixed order on the
   board, not relative to the target).
6. The cell in front of the target and the rear diagonals are never landings (AD2-D, the agent's reading); with none
   free the dodge is a normal one, and the lab draws no landing.
7. The root's 150 ms are the step's tick and the next two (3 ticks); it counts down during a stun, a dash or a guard;
   a second step sets it again (no adding up); a rooted square cannot charge (it walks no step).
8. The rooted target turns at once with a walking key held (R23); turned sideways, the blow from behind is a side hit
   and not a backstab, so turning stays the defence.

How F4b was made: an Opus lane, alone on the machine; five commits (09f7e0b R19, 4a13f87 R24 and R21, e4ff756 R22,
4386f69 R23, 3d5e92d R20) and this record, every one with `check:fast` green.

**AD2b** (owner, lab): the combo with the teleport and the root against a square and a triangle; the root's length
(100 or 150 ms); the side cells. Then the phase closes, and F4 and F4b merge together.

**AD2b record (owner, lab, 2026-12-01).** Played in the lab (RTT 0, "interpolar (1 tick)", ■ wind-up 450 ms, ▲ 250 ms,
the lance off), ▲ dominated × the AI ■ "linha de frente", normal.
- **Group 1** (`pedras`; the root 150, 100, then 150 ms again): won 2/4, 0/4 (one draw), 0/2 (one draw). COSTAS seen
  more often at 150 ms, but the owner felt no real difference between the two values and cannot tell luck from the
  root. Some double taps did nothing at all (neither a step nor a dodge), so the owner spammed the arrow and lost the
  backstab; not seen again in group 2, no log. The three causes the code allows: the two presses more than
  `DOUBLE_TAP_MS` (250 ms) apart, the dodge refused (stunned, or cooling down), or no Shadow Step open (no violet
  ring: the dodge was not ready at the hit, R12). Spam inside a tick: not noticed either way; the owner finds the
  fight hard to read with wind-ups and instant blows mixed on the creeps (the visual round parked in GDD 06). COSTAS is
  drawn on the hit, not on the step, as built (the owner asked).
- **Group 2** (`corredor`, scenarios with a stop condition, at the owner's request: no fixed battle counts to check a
  feature): **the side landing serves** (C1: it landed where the dashed triangle showed); no failed teleport; every
  fight lost: the owner reads it as the triangle's micro (timing and focus) against the square's stun, which makes the
  combos hard to fit consistently.
- **Decided** (owner): **the root stays 150 ms, provisional until AD3** (G2, H4); **the side cells stay** (H1);
  **the backstab after a teleport behind a guard** (a guard never turns, so the ×2 always lands) goes to AD3 as "is it
  too strong in play", not as a check of the feature (H6; the AI raises its guard only against shots, so it cannot be
  played now).
- **Not validated yet:** a rooted target dodging out (the owner's leaning, AD2-D) needs the AI to Shadow Step (F5):
  AD3. The interpretations 1–8 of F4b: 5 (the side, then the fixed order) and 6 (no front landing) seen in play
  without objection; the rest are technical readings, not put to the owner.

## F5 — AI and measurements

- [x] Gambits and presets (plan §6, spec §5.9): `parry` above attacking, `riposte`, `shadowStep`; wind-up cells in
      `dangerCells` for every DNA.
- [x] The square's straight charge (owner, AD1, AD2 and F5's opening; spec R25, §5.11), behind
      `kits.strike.straight`: course locked, accelerating with no limit, ending with no blow and the cooldown.
- [x] The AI's straight charge (spec R26, B-59, B-60): only at a target hard to escape; cancelled by difficulty.
- [x] Parry rate per difficulty in the reports; a cap only with the owner's OK (B-52).
- [x] Counters: wind-ups, blocks, parries (perfect, burned), Ripostes, Shadow Steps, backstabs.
- [x] Sweeps and matrix: the triangle melee vs the shot; `--set dna.square.windupMs=0,450`; backstab alone and
      combined; fleeing battles; against K's F4 record and K1's measures.
- [x] Tick cost and the frame's size against the existing targets.
- [x] Tests: the AI never presses before a threat's window; it ripostes and steps when valid; its decisions read only
      the view.

**F5 record (2026-12-01).** `npm run check` green, `geo battle verify` deterministic, the kits-off and "K+ off"
fixtures unchanged (the sample leaves the new duelist group out). `BATTLE_VERSION` 12 (the kit gained `chargeDir`); the
battle's fixed hash, `fixtures/lab-battle.json` and the junction's 6 h world hash moved with the new state field and
the params' text only. Everything new is off in `params/battle.json`.

Sweeps (10,400 battles each, 1–100 seeds, `--kits params` on variant files in the lane's scratch space; the AI's
triangle is the `skirmisher` preset, the square `frontline`; "melee" = the triangle's melee basic, ■ wind-up 450 ms, ▲
250 ms, the guard blocks melee; K+ = Parry, Riposte, Shadow Step and backstab on):

| Variant | ■×▲ (A wins) | ■×● | ▲×● | 3×3 median / cost per 2,400 ticks |
|---|---|---|---|---|
| kits off | 48–52% | 0% | 49–87% | 38.5 s / 44.5 ms |
| the world today (K on, K+ off) | 99–100% | 3–5% | 9–30% | 34.5 s / 45.3 ms |
| K+ on, shot triangle, no wind-ups | 100% | 6–12% | 85–95% | 26.3 s / 51.7 ms |
| melee, K+ on, ■ wind-up 450 | 0–2% | 0–1% | 60–77% | 30.9 s / 50.5 ms |
| the same, ■ wind-up off (R2) | 100% | 6–12% | 60–77% | 30.3 s / 53.0 ms |
| the same, backstab off | 1–2% | 0–1% | 57–74% | 33.6 s / 51.0 ms |
| the same, backstab alone | 24–34% | 0–1% | 0–4% | 42.9 s / 43.8 ms |
| melee K+ + straight charge, ■ wind-up 450 | 0–2% | 94–99% | 60–77% | 29.0 s / 50.8 ms |
| the same, ■ wind-up off | 100% | 95–99% | 60–77% | 28.9 s / 54.9 ms |

- **Parry rate per difficulty** (`duelist` group: a triangle of each difficulty against a normal ■, melee K+, wind-up
  450): of the ■'s wind-ups that reached the impact the AI triangle parried **easy 24–25%, normal 67–68%, hard 99%**,
  0 presses burned; Perfect parries are 16% of the hard AI's parries (80 of 481: the window is 4 ticks, Perfect 2, and
  its decisions fall anywhere in it). The ▲ wins 100% at normal and hard, 12–14% at easy. **The hard AI parries nearly
  everything**, so spec B-52's cap is proposed to the owner at AD3 (`ai.<level>.parryPermille`, RNG), not added. A first
  version parried 20% at hard: a trace showed it pressing in the window and then dodging or stepping out of the line
  before the impact, wasting the live attempt; the AI now holds its cell until the blow lands (6f4a7c8).
- **The square's wind-up (R2), the data for AD3:** with it on, the K+ ▲ AI beats the ■ AI 98–100% in every arena; with
  it off the ■ beats the ▲ AI 100% (nothing to parry: the AI triangle's own wind-up and the Parry are all it has), and
  the ■ AI reads the same either way against the ●.
- **The backstab:** alone (no Parry, Riposte or step) it moves ■×▲ from 48–52% to 24–34% for the ■ (the ▲ AI gets
  behind more than the ■) and kills the shot-less melee ▲ against the ● (0–4%); combined it changes ▲×● by about 3–6
  points. In the junction matrix's **fleeing battles the victim still escapes 99% (empty) and 88% (full)** with the
  backstab on: it does not make a retreat lethal.
- **The straight charge** (the AI of R26): ■×● goes from 0–1% to **94–99%** (the ■ catches the circle: K1's change 3,
  with no dodge rule yet), ■×▲ stays 0–2%; 0.14 charges per ■ per battle end with no blow (19% of battles over 10 s),
  0.47 start. The world's charge is unchanged while `kits.strike.straight` is 0.
- **What the AI uses** (the uses table, melee K+ with the straight charge): per ▲ per battle 2.87 Parries (1.31 Perfect,
  0.08 early), 2.82 Ripostes, 1.23 Shadow Steps, 0.85 backstabs; per ■ 0.24 backstabs; per ● 1.05 (it is a K+ rule for
  every DNA). A hard ▲ uses 176–200 Shadow Steps per 100 battles of the duelist group.
- **Cost:** the 3 × 3 per 2,400 ticks is **50.5–51.7 ms with K+ on (target 50)**, 53–55 ms with the ■'s wind-up off
  (more fights, longer holds), against 44.5 ms with the kits off and 45.3 ms with today's world. The other sweeps'
  readings on this machine vary about ±2 ms; the K+ on rows sit above the target, to look at in F6.
- **Frames** (`geo net --seed 42 --days 3`, 79 battles, one watcher): worst battle **17,145 B/s** (target 16,384),
  mean 9,834 B/s, against `main`'s **16,498** and 9,504 on the same run: `main` already misses the target. The new view
  fields cost +3.5% on the mean and +3.9% on the worst; a first version, with an empty `attempts` array and a `points`
  field on every shot, cost +13.6% and +16%, and sent every kit every tick: an array in a kit breaks the delta's value
  comparison (the protocol's `delta.ts` compares a kit's members by `!==`), so the kit's `attempts` is a string and,
  like `chargeDir`, left out when empty; a shot's view carries `entryTick` and `entryPoints` (they change only when
  it enters a cell) instead of its points. The diff property holds (0 mismatches in 115,200 checks).
- **Junction matrix** (3,600 battles per variant): the melee K+ variant gives 49% / 57% aggressor wins against an empty
  and a full victim that fights; see the fleeing numbers above.

What F6 onwards needs to know:
- `duelist-actions.ts` (`packages/battle/src`): `parry`, `riposte`, `shadowStep` and the straight charge's rules
  (`runStraightCharge`, `hardToEscape`, `keepsRunning`); `actions.ts` dispatches them. `Action` gained `parry`,
  `riposte`, `shadowStep` (`gambits.ts`; the lab's labels; the world's rules editor does not offer battle actions).
  `PRESETS.skirmisher` is 8 rules, `maxRules`: flee, riposte, parry, guard, dodge, shadowStep, keepDistance, attack.
- The view: `ViewProjectile` gained `cellsPerSecond`, `entryTick`, `entryPoints`, `fan`, `riposted`; `ViewKit` gained
  optional `chargeDir` and `attempts`; `PROTOCOL_VERSION` is untouched (the frame carries the view by value: F6 bumps it
  with the rest). `projectileEntry` and `seenImpact` (`parry.ts`) give the shot's impact tick from the view, equal to
  `projectileImpact` on the state (tested for three speeds and every progress).
- `kits.ts` `endCharge`, `chargePermille(params, kit)`, `straightCharge`; the event `chargeEnded` (`reason` release,
  bump, stun, root); the lab's switch "investida reta ■" (on in "all on"). `withKits` also forces the Parry, the
  Riposte, the Shadow Step and the backstab, and `--kits params` leaves the params' switches (a variant file isolates
  one); the sweep has a `duelist` group and a table for it, the uses table the duelist's rows (left out where nothing
  happened, so a K+ off report keeps its old rows).

Interpretations in the code, to validate at AD3:
1. Against a **wind-up** the Parry action waits, facing it, with no tap, until the window opens; against a **shot** it
   acts only inside the window and leaves the guard and the other rules before it.
2. With a live attempt on a threat that has not landed, the AI **holds its cell** (stands still): no step, dodge or tap.
   A burned attempt is never made by the AI, so nothing is left to hold for.
3. One `riposte` action covers the melee Riposte, the projectile Riposte and the instant blow after a step (any enemy
   in front within the basic's reach); a target in reach but not in front is faced first.
4. The `shadowStep` action sits after `dodge` in the preset (that is the weighing against keeping the dodge) and
   double taps along the axis on which the target is farther (an even split is drawn).
5. A wind-up's cells are in `dangerCells` for every DNA, so a ●, a carrier or a ▲ without the Parry dodge it; the
   `frontline` preset has no dodge rule (R F8a), so the ■ does not react.
6. The AI starts the straight charge only on a clear line to its chosen target with nobody (ally included) between,
   and hard to escape: winding up, facing along the line, or no free cell on either side; once running it keeps going
   while an enemy is on the line and cancels (Space up) by its difficulty (B-60). "Distracted" is: winding up, or not
   looking back along the line. An unlocked hold that the AI lets go within the tap window fires a tap.
7. The straight charge: the course locks when the hold passes the tap window with a direction held; a key for another
   direction is ignored; letting go of every direction, a stun or a root ends it; a bump is a step blocked by anything
   that is not an enemy; ending costs the attack's cooldown (one tick longer when stage 3a ends it, so the cooldown
   counts as stage 3b's); a dodge cancels it with no attack cooldown (as K's rule). The speed ramps with the ticks run,
   not with the bar.
8. `kits.strike.straight` is not forced by `--kits`; the lab's "all on" turns it on.

**AD3 record (owner, lab, 2026-12-01).** Played in the lab (RTT 0 unless said, `pedras`/`corredor`, all kits and the
straight charge on, ■ 450 ms, ▲ 250 ms, root 150 ms, the lance off).
- **Group 1, the straight charge as ■** (you ■ × AI ● and AI ▲; then ▲ × the AI ■): the first full run killed the ● from
  behind in one blow ("engraçado e faz sentido": before, the circle won 100% against the square); the speed, the
  ignored arrows, releasing Space or the direction and bumping into rock all **ok**, the cooldown **fair**. The AI ■ did
  not charge in the fights where the owner did not walk away along its facing, and cancelled correctly when the owner
  left the line. **The owner asked** for more charges, e.g. against a raised guard: the AI now also charges a target
  that holds a guard, is stunned or rooted (66d4e88; spec R26 and R27).
- **Group 2:** the AI ■ charged the guard (the owner: "isso deveria ser óbvio pelos seus próprios testes"). The AI ▲ at
  hard against the owner's ■ (450 ms): Parry, Riposte and Shadow Step seen, **fair, "bem divertido"**, and ■ and ▲
  both stayed balanced in the owner's games, the ■ keeping its chance with the charge, the stun and the HP. The ■'s
  wind-up played off was **not needed** (asked by mistake: the owner had answered at AD1 and the sweep already showed
  100%); **decided on**.
- **Group 3:** the backstab behind a guard and the ▲'s strength: the owner finds it **ok for now**, and holds that
  bot × bot numbers (97% of ▲ × ▲ deaths end with a backstab, 21% of hits are backstabs; the AI never guards in
  melee) do not prove it too strong: it must be judged playing ▲ against each DNA and the reverse (the circle is
  missing), 3 × 3, 3 × 3 × 3 and the friends' playtest. **B**, the root against dodging: 150 ms is too short to
  dodge out of, and that is fine; what matters is a window for the backstab, and it works. **C**, latency: the combo
  and the COSTAS work at RTT 100 and 200 ms, at 300 rarely, and ▲'s combos are hard from 300 ms in general.
- **Decided** (owner): the square's wind-up **on**; the root **150 ms**; no Parry cap yet; the hard AI ▲ stays. **Left
  open** (P): the triangle's strength against the circle, in teams and with humans. **Not answered:** whether a
  standing target in the open counts as hard to escape for the AI's charge (left out, spec interpretation 6).

**AD3** (done, record above): the AI's use; **the square's wind-up on or off** (R2); the square's opening
charge as tuned (GDD 07); the numbers that go to F6. From AD2b: the root's value (150 ms provisional) against the hard
AI and with latency; a rooted target dodging out (the owner as the target); the backstab after a teleport behind a
guard, too strong in play or not; the triangle losing to the square's stun when the combo does not fit.

## F6 — The world

- [x] Remove the lance's code (R20): the param, `blowReach`, the AI's `attackOf`, the lab's box, its tests.
      `BATTLE_VERSION` 13 (the params lost a leaf); the fixed hashes re-pinned.
- [x] Protocol: the frame's new fields, `PROTOCOL_VERSION` 11 (the frame carries the view by value: the fields were
      already in it; the version tells an old client to reload).
- [x] The world's battle screen: drawing and feedback (plan §7). It already shares the lab's drawing (`battle/`):
      only a controls hint for the triangle was added; seen in Chromium (`npm run capture -- --only battle`).
- [x] `params/battle.json`: the mechanics that passed, on; the triangle's melee basic; the square's wind-up as AD3
      decided.
- [x] `geo net` with a watcher, `geo verify --seed 42`, `npm run soak`, `geo battle verify`.
- [x] GDD 06 and 07 with the final behavior; the PLAYTEST script (AD4 groups).
- [x] ROADMAP (the dashboard's Now is the orchestrator's: the lane's "For the dashboard" paragraph).

**F6 record (2026-12-01, Sonnet lane).** `npm run check` green at the close, `geo verify --seed 42` and `geo battle
verify` deterministic, `npm run soak` green (37 battles, 5 kills through a battle, every battle log replayed to its
hash and to the world log's results, the four clients' views the server's, 0 hash mismatches, max RSS 239.6 MB).

- **What turned on** (`params/battle.json`): `dna.square.windupMs` 450, `dna.triangle.windupMs` 250, the triangle's
  melee basic (`range` 1, `projectileCellsPerSecond` 0), `kits.guard.blocksMelee`, `kits.parry`, `kits.riposte`,
  `kits.shadowStep` (root 150 ms), `backstab` and `kits.strike.straight` all 1. `packages/battle/test/params.json`
  keeps everything off (the kits-off and "K+ off" fixtures read it, so they did not move).
- **The lance's code is gone** (`blowReach`, the AI's `attackOf`, the param, the lab's box and the tests that used it;
  tests of a reach of 2 now set the DNA's `range`). **`BATTLE_VERSION` 13** (the params lost a leaf): the battle's
  fixed hash, the lab fixture's version and final hash and the junction's 6 h world hash were re-pinned.
- **`PROTOCOL_VERSION` 11.** The frame carried the new view fields already; the bump makes an old client reload.
  `battle-delta.ts` now compares the participant's `kit` by deep value (`"deep"` in `FieldKinds`): the wind-up and the
  follow-up are objects rebuilt in every view, so a kit holding one went out every tick. Worst battle's frame
  18,775 → 18,147 B/s, mean 10,107 → 9,986 B/s; a test covers an equal rebuilt wind-up not being resent.
- **The world's screen** needed no new drawing (the lab's `battle/` code is shared); the controls line gains a
  sentence for the triangle when the Parry is on.
- **A coverage floor moved:** with K+ on, `encounters.test.ts`'s "spoils dropped" floor was 0 on seeds 42 and 1 (seed 1
  now pays 100 and drops none); seeds 5 and 8 drop 4 and 20, so the floors run over four worlds (42, 1, 5, 8).

**Measured, against the targets (all with the arcane duelist on):**
- **Frames** (`geo net --seed 42 --days 3`, 77 battles): worst battle **18,147 B/s against 16,384** (✗); F5 had
  17,145 and `main` before K+ 16,498 (the target was already missed). Mean 9,986 B/s. The delta property holds (0
  mismatches). What would bring it down is for the owner (a target moved, or a frame every other tick); not done.
- **Cost** (`geo battle sweep`, 10,400 battles): the 3 × 3 per 2,400 ticks is **55.8 ms (every K+ switch forced) and
  57.6 ms (the params' own switches), target 50 ms** (✗; 44.5 with the kits off). Isolated: the params with only `kits.strike.straight` back to 0 give **50.1 ms**, so the
  straight charge adds about 7.5 ms (why is not traced further); F5's 50.5–51.7 had it off; readings
  vary about ±2 ms. A CPU profile of 30 seeds puts **56% of the time in `stepsFrom`** (`arena.ts`, the AI's path
  search) and 9% in `clean`, and nothing in the duelist's own rules (`hardToEscape` and the line checks do not path).
  Not retuned.
- **Junction matrix** (3,600 battles): the aggressor wins 49% against an empty victim that fights and 55% against a
  full one; fleeing, the victim still escapes 99% (empty) and 88% (full).
- **What the AI uses** per battle (sweep): ■ 2.87 wind-ups (2.12 landed), 0.30 charges, 0.15 backstabs; ▲ 1.55 Parries
  (0.74 Perfect, 0.04 early), 1.54 Ripostes, 0.68 Shadow Steps, 2.23 wind-ups landed.

Interpretations in the code, to validate at AD4:
1. A kit's nested `windup` and `opportunity` stay objects (not flattened to scalars); the protocol compares them by
   content, so F5's rule "scalar members only" is no longer needed for them (an array in a kit is fine too).
2. The world's screen has no new cues: Perfect Parry, the Riposte window, the step's landing and the backstab mark
   are the lab's, as AD1–AD3 judged them.
3. The soak ran with the params' switches (all on); nothing in its checks distinguishes K+.

**AD4 record (owner, a world battle at ×8 then ×36, 2026-12-01).** Group A: everything worked in the world except the
Shadow Step, which the owner could not set up (finding a fight with a triangle is hard: no groups yet); the deaths
(to a wanderer, then to two squares) say nothing about the network. Group B: the owner saw the AI ▲ execute the Shadow
Step on them, so the world shows the Parry, Riposte, Shadow Step and the rest working; further groups were judged
low-information and skipped. Not answered: Q6, the AI ■ against a target standing in the open (still open).
**Decided** (owner): the 3 × 3 cost (57.6 ms against 50) is **accepted for P**, provisional. The frame (18,147 B/s
against 16,384) is **not acted on now**: slice G's battles in groups will change the number, so it is measured again
after G (a target moved or a cadence change is judged then). Nothing was optimized in F6.

**AD4** (owner, a world battle, [PLAYTEST](../../PLAYTEST.md) "The arcane duelist in the world"); K+ closes, R F8a next.

## Notes

- One phase per work unit; the `commit` skill; no merge or push without the owner.
- A contradiction found in a phase stops it at its boundary, with the evidence for the owner.
