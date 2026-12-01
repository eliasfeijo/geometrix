# M2 tasks — The DNA kits

**Status:** done: F1–F6 implemented, K1 and K2 played (2026-11-28); K closed. Branches `m2/kits-f<n>-<slug>` (skill `commit`).
**Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md)

## F0 — Spec and plan

- [x] Design round with the owner (2026-11-25), recorded in GDD 02 and 06
- [x] The kits' details answered by the owner (D3–D8) and the spec approved (2026-11-25), in GDD 02, 05, 06 and 07
- [x] **Checkpoint:** the owner approves the plan (P1–P10) (2026-11-25)
- [x] The owner's second round (2026-11-28): the seam for progression, the triangle's lance and the reflecting guard
      (spec D21–D24, GDD 02 and 06)
- [x] **Checkpoint:** the owner approves the plan's amendment (P11–P14) (2026-11-28)

## F1 — The bar and the strike

- [x] The kits-off fixture: today's results (winner, ticks, each participant's outcome, HP and totals) for the
      `battle verify` seeds and a slice of the sweep, recorded before any rule changes, with its test (P6)
- [x] The `kits` params block in the schema, `params/battle.json` and the test params, with `checkConsistency` (§3)
- [x] `Participant.kit` in the state and the setup, with the skill by id from the DNA and the rules branching on it (P11), the view's `kit` fields; `BATTLE_VERSION` 7; the fixed hashes
- [x] Stage 3a (`kits.ts`): the hold, the release, the tap window; with the kit off, Space as today (B-1, B-2)
- [x] The square's strike: damage and stun by the charge; the stun stops walking, keeps the longer (SQ-1, SQ-2, B-4)
- [x] The countdown with the hold (B-3); the kits' events so far (D18); the fixture green with every kit off

**F1 record (2026-11-28).** `npm run check` green (140 files, 3,166 tests), `geo battle verify` deterministic, the
kits-off fixture (`apps/cli/test/kits-off.test.ts`) unchanged. `geo battle sweep` with `params/battle.json` (every
kit on, 9,200 battles): 3 × 3 median 38.9 s of battle, cost 41.4 ms per 2,400 ticks (target 50). No comparison with
the kits off yet (`--kits` is F4).

What F2 onwards needs to know:
- `kits.ts`: `stepKits` (stage 3a), `blow` (the strike's damage and stun), `byBar`, `resetHold`, `skillEnabled`.
  `resetHold` already zeroes `charged`. The stun counts down in the walk (stage 4), one per stunned tick.
- The test params have **every kit off** (`enabled` 0); a kits test turns its own on with `paramsWith`.
- The view's `kit.charging` is `held > 0 && charged > 0`, provisional until F2 writes `charged`. The frame's delta
  compares `kit` by value; `PROTOCOL_VERSION` is untouched (F6).
- `fixtures/lab-battle.json` was re-pinned (kits block off, version 7, new hash): the same commands.

Interpretations, to validate in the playtest:
1. The AI's `attack` with a skill on is already a tap (spec D15, brought from F4: a held Space that never comes up
   would silence it): one tap per decision, and a tap not yet out is dropped at the next decision.
2. Until F3, a triangle's or circle's release past the tap window fires its basic shot.
3. The params blocks are named by ability: `kits.strike`, `guard`, `fan`, `lance`, `dodge` (P11).
4. **Decided by the owner (2026-11-28):** every kit is off (`enabled` 0) in `params/battle.json` until K1, because the
   world server reads that file and only what passes K1 reaches the world (spec D20). F4's `--kits on` forces every
   switch on, and F5's lab form turns them on per battle; F6 writes what passed. The sweep above ran with them on.
5. The `strike` event is only the charged strike's; `stunned` is every stun's, a tap's included.

## F2 — The charge and the dodge

- [x] The charge: the bonus by the bar on the braked gain, the limit, its return with the attack's cooldown (SQ-3,
      SQ-5)
- [x] The charge's collision: the strike in the same tick with the bar's charge (SQ-4, P8)
- [x] The dodge command and its refusals; the dash before the walkers, one cell per tick (DG-1, P5)
- [x] Untouchable on the dash's ticks, against projectiles and blows (DG-2, P4); the dash onto an exit cell (DG-4)
- [x] The dodge's priority: resets the bar, ends the charge (DG-3); the load's cooldown (DG-5); the countdown drops it

**F2 record (2026-11-28).** `npm run check` green (140 files, 3,183 tests), `geo battle verify` deterministic, the
kits-off fixture unchanged. `geo battle sweep` (kits off, as `params/battle.json` is): 3 × 3 median 38.5 s of battle,
cost 39.7 ms per 2,400 ticks (target 50). The charge and the dodge with the kits on are measured in F4.

Decided by the owner (2026-11-28, spec SQ-5 and DG-3, GDD 06): after the collision's strike the hold is spent (a
release in the cooldown does nothing); after a dodge with Space held, the hold starts over.

What F3 onwards needs to know:
- New state: `kit.spent`. `BATTLE_VERSION` stays 7 (no kit is on in any world yet); the lab fixture's hash was
  re-pinned.
- `startDash` already sets `guard` to false; the guard's cooldown on that drop (TR-4) is F3's.
- `kit.dash` stays, with `cellsLeft` 0, until the next tick starts (`endDashes`): `dash !== null` is "untouchable".
  `enemyAt` skips a dashing creep, so shots and melee blows go through it; F3's lance gets that by using it.
- `chargeStrike` (combat.ts) is called from the walk (stage 4). New events: `dodge`, `charge`, `collision`.
- The gambits do not dodge or charge yet (F4); no page sends `dodge` (F5, F6).

Interpretations, to validate in the playtest:
1. The charge's time counts every tick with a walk intent and the bar held, blocked against rock too; not stunned ones.
2. The collision needs only Space down and the attack ready: even a one-tick hold walking into an enemy strikes.
3. A collision with a dashing enemy still spends the strike.
4. A dash blocked at once still spends the cooldown and is untouchable for that tick.
5. A dashing creep may attack, and a `face` command still turns it; the dash itself does not.
6. Space released on the dodge's own tick, the bar just reset, is a tap.

## F3 — The guard and the fan

- [x] The guard: up past the tap window, no walking, turning or attacking, down at a full bar or on release (TR-1,
      P7); the basic shot on release (TR-3); its cooldown (TR-4); the dodge drops it
- [x] Blocking face to face, the fan's too; the flank and the back hit; a blocked shot is not damage (TR-2)
- [x] Breaking the guard at half a bar (SQ-6, D13)
- [x] The reflection: the basic shot turns with the triangle's side, the damage by `reflectPermille`, the full range and
      its own speed; the fan only blocked; 0 only blocks (TR-2, TR-5, P12)
- [x] The lance: an instant hit up to its reach, past allies, stopped by rock; the shot with it off (TR-6, P13)
- [x] The fan: three lanes, the bar's range, the rock and the grid's edge, its cooldown and the basic one's (CI-1..CI-3)

**F3 record (2026-11-28).** `npm run check` green (141 files, 3,209 tests), `geo battle verify` deterministic, the
kits-off fixture unchanged. `geo battle sweep` (kits off): 3 × 3 median 38.5 s of battle, cost 39.4 ms per 2,400
ticks (target 50). The kits on are measured in F4.

What F4 onwards needs to know:
- `kits.ts`: `dropGuard` is the one way a guard comes down (and starts its cooldown); `resetHold` and `stepKits` now
  take the event log.
- A projectile carries `cellsPerSecond`, `range` and `fan`. `BATTLE_VERSION` stays 7: a world saved by an F2 build
  with a shot in flight would restore it without them (dev worlds are recreated).
- New events: `guard` (up, down), `blocked`, `reflected`, `guardBroken`, `fan`; the events list words them.
- `face` is refused while guarding. The AI does not hold yet, and its gambits still read the triangle's old reach
  (F4).

Interpretations, to validate in the playtest:
1. A Space still held after the guard drops (full, broken or dodged out of) fills the bar again after the cooldown,
   and the guard rises by itself (D9).
2. The release after such a drop, in the cooldown, is a basic attack, as a tap.
3. The bar counts from the press, so the guard is up from the tap window to the bar's end (about 1.85 s of the 2 s).
4. A guard released with the attack in cooldown fires nothing (TR-3).
5. The fan goes out whatever the attack's cooldown, and restarts it (CI-3).
6. A change of controller drops the guard, with its cooldown.
7. A reflected shot keeps the first shooter's range and speed, also when turned again, and its movement points.
8. The lance goes by its own switch, with the guard on or off.

## F4 — The gambits and the reports

- [x] The vocabulary: `charge`, `guard`, `fan`; possible only when ready (G-1); `dodge` with the dash (G-2)
- [x] The hold and the release by decisions (P2), with tests per action on text arenas
- [x] The lance's reach in `attack` and `meleeReach` (G-4, P13)
- [x] The presets (D16, G-3); the wanderers' marksman with the fan
- [x] `geo battle sweep --kits on,off` and `geo junction matrix --kits on,off`, with each kit's uses per battle (H-1,
      H-2, P9)
- [x] A first sweep and matrix read with the kits, quoted here (the square against the circle, the AI's use of each
      kit, the 3 × 3 cost)

**F4 record (2026-11-28).** `npm run check` green (142 files, 3,223 tests), `geo battle verify` deterministic, the
kits-off fixture unchanged.

First read, `geo battle sweep --kits on,off` (seeds 1–100, 90 s) and `geo junction matrix --kits on,off` (18 s). The
three lab arenas together, off → on:

| What | Off | On |
|---|---|---|
| square × triangle, square's wins | 49% | **100%** |
| square × circle, square's wins | 0% | 4% |
| triangle × circle, triangle's wins | 64% | **4%** |
| Matrix, circle × square victim fighting (empty · full), target ≤ 75% | 100% · 100% | 92% · 100% (**missed**) |
| Matrix, square × circle victim fighting (empty · full) | 0% · 94% | 7% · 100% |
| Median 1 × 1 · 3 × 3 | — · 38.5 s | 16.4 s · 34.3 s |
| 3 × 3 cost per 2,400 ticks (target 50 ms) | 37.4 ms | 43.1 ms |

The AI's use of each kit (share of battles over 10 s with a use, sweep · matrix; target 50%): strike 66% · 52%,
charge 82% · 80%, guard 54% · **37%**, fan 100% · 98%, dodge: square **9% · 7%**, triangle **44% · 34%**, circle
**49% · 45%**. The square's is low because `frontline` has no `dodge` rule (D16).

Read for K1: the circle still beats the square, and with the kits the 1 × 1 is more one-sided than without
(square over triangle, circle over triangle). Which kit does that was not measured.

Decided by the owner (2026-11-28, GDD 06): the carrier dodges with the dash only (`{ type: "dodge", dashOnly: true }`),
so with the kits off it plays as before them.

What F5 onwards needs to know:
- The new actions are `charge`, `guard`, `fan` (`actions.ts`); a later decision without `attack: true` is the release.
- The lab's editor already lists them with their labels and keeps `dashOnly` when a rule is edited; it neither shows
  nor sets it yet.
- `kit-uses.ts` (CLI): `withKits`, `countUses`, `usesTable`.
- With the kits on, the presets' kit rules also run in the lab and in the world (every world switch is still 0).

Interpretations, to validate in the playtest:
1. The charge starts only with the attack ready; once holding, next to the target with a partial bar it walks into it
   (the collision), and with the charge's time used up it goes on walking with the bar.
2. Any other decision releases a hold, so a rule that comes first (flee, dodge) fires the strike or the fan.
3. The guard faces the nearest coming shot.
4. The fan walks to its cell holding Space, around the melee reach, and releases there past the tap window.
5. The dash goes to any direction whose landing is off every shot's line.
6. The berth from a melee enemy is `meleeBerthSteps` plus one per cell of reach past the first.
7. `keepDistance` for a lanced triangle keeps 1 to 2 cells (range − 1 to range, as written).

## F5 — The lab

- [x] `input.ts`: the hold and its release, the double tap sending the dodge, the first tap still walking (U-1, P3)
- [x] The drawing: the bar, the charge, the guard, the stun, the dash (U-2); the kits' events in the list
- [x] `kit-panel.tsx`: the dominated creep's bar and cooldowns
- [x] The kit switches in the setup form, kept in the exported log (U-3, P10); a lab log with kits in `battle verify`
- [x] The gambits editor's new actions
- [x] The PLAYTEST lab group for K1 (each DNA dominated against each, the AI with and without kits, the short blind
      session)
- [x] **Checkpoint K1:** the owner plays each kit in the lab; each kit passes, changes or stays off ([K1 record](#k1-record-2026-11-28))

**F5 record (2026-11-28).** `npm run check` green, the client builds, the kits-off fixture unchanged,
`params/battle.json` untouched (every kit still off there). The screens were **not** opened in a browser: the drawing,
the panel and the form are only typechecked and their logic tested.

- The events list already worded the kits' events (F1–F3).
- The double tap's dodge goes out in `KeyResult.dodge`, apart from `commands`: only the lab sends it. F6 sends it from
  `battle-screen.tsx` and adds the `kit-panel.tsx` there; the arena's kit signs are already shared (`battle/`).
- The switches are in `lab/kit-switches.ts`; the reflection off is `reflectPermille` 0.

Interpretations, to validate in the playtest:
1. A third quick press does not dodge again; Shift + a direction never counts as a tap; the two keys of a direction
   (arrow, WASD) count as the same one.
2. The switches take effect on the next battle; R restarts with the battle's own.
3. The session counts battles with different switches as different matchups; a blind session saved before runs with
   every kit off.
4. The blind mode got a **short session** button (0 and 100 ms, 5 of each), for the spec §7 latency criterion.

### K1 handoff

- **Start:** `npm run lab` (in this branch's checkout, or `main` after the merge). Every "Kits" box starts on.
- **Play:** [PLAYTEST](../../PLAYTEST.md), "The kits (checkpoint K1)", groups K-A to K-E. The harness's columns are
  `npm run geo -- battle sweep --kits on,off` and `geo junction matrix --kits on,off` (F4's first read is above).
- **Decide:**
  1. Each kit (strike and charge, guard, reflection, lance, fan, dodge): passes, changes or stays off.
  2. The one-sided matchups with the kits on (square over triangle 100%, circle over triangle 96%, the circle still
     over the square; aggressor circle × square victim 92–100% against the ≤ 75% target): change a kit now, or leave
     it for R.
  3. Does `frontline` get a `dodge` rule? Without one the ■ AI dodges in only 7–9% of battles (target 50%).
  4. The guard is used in 37% of the matrix battles (target 50%): accept or change.
  5. The F1–F5 interpretations.
- **Closing:** F5 is on branch `m2/kits-f5-lab`, **not merged** (worktree `~/workspace/geometrix/kits-f5`). The K1
  session records the findings and the owner's decisions here and in the GDD (`gdd-decision`) in `docs` commits on
  that branch, implements nothing in the playtest, marks the checkpoint, rewrites the dashboard's Now and merges
  (`scripts/merge-phase.sh m2/kits-f5-lab <message-file> --cleanup` from the integration checkout).

### K1 record (2026-11-28)

Nothing was implemented at the checkpoint.

**Verdicts (owner, accepting the agent's recommendations).** Strike and charge, guard, reflection, fan and dodge
**pass**; the **lance stays off** (code and switch kept). F6 turns on in `params/battle.json` what passed. The
`frontline` preset gets a `dodge` rule. The guard's AI use under 50% is accepted for now. The one-sided matchups go to
R's balance, with the changes below.

**Changes asked (owner), not implemented yet** ([GDD 06](../../gdd/06-battles.md); proposed home in the
[ROADMAP](../../ROADMAP.md)):

1. The dodge is also an attacking move (dash into charge, lance or fan, closing and opening space), the AI uses it so,
   and the target is a dodge in at least half the battles for **every** DNA.
2. The guard blocks frontal melee too (the lance included), except the square's charged strike.
3. The square still loses easily to the circle: dash into charge shall catch it (e.g. a faster charge).
4. A design round on the triangle's role before the friends' playtest (new basic attack weaker than the old one, and
   the only skill that is not aggressive, the reflection aside).

**Where they went** (owner, 2026-12-01): change 2 is in slice K+'s F2 ([arcane duelist
spec](../m2-arcane-duelist/spec.md) R5, with the break threshold); changes 1 and 3 and the `frontline` dodge rule are
in R's F8a ([R tasks](../m2-rebalance/tasks.md), F8); change 4 is slice K+ itself.

**Findings.**

- **K-A:** each kit did what the owner wanted; the attack going out on release was not bothersome; the other's kit was
  readable in time; no bugs. ■ × ● felt decided: the square could not reach the circle even with dash and charge
  (3 against 5 cells/s; the charge's ×1.75 lasts 1.5 s). The arc left under the square after the charge ends was
  unclear (it is the bar, kept until release or collision).
- **K-B:** with the kits the square has a chance against the circle (the owner won one) and the triangle took a support
  role. The ■ AI opening with its charge may waste it. Wanted: a quick spear silhouette showing the lance's reach
  (kept for when the lance returns).
- **K-C:** the shot is easier and punishes better than the lance; every lance battle against the circle was lost.
  The reflection helps against the circle; the guard does nothing against melee.
- **K-D:** short blind session (kits on, `pedras`, 5 battles per RTT): median grade 5 at 0 ms and at 100 ms
  (key → screen 80 and 188 ms), no worsening noticed. Owner's wins: ■ × ▲ 10/10, ▲ × ● 1/10, ● × ▲ 9/10. As ●, the
  normal AI had trouble timing its guard.
- **Measured for K-E** (AI × AI 1 × 1, three lab arenas, seeds 1–100, an ad hoc script over `battleSweep`; first
  side's wins, kits off · all on · on without the lance): ■ × ▲ 49% · 100% · 100%; ■ × ● 0% · 4% · 4%; ▲ × ● 64% · 4%
  · 16%. The lance does not explain ■ over ▲.

**Not answered:** the F1–F5 interpretations (not put to the owner, to save the week's usage), which kit to switch off
first, the hypothesis questions 1–3 in the owner's words, ADR-0009 and `gambits.meleeBerthSteps`. Take them in the
triangle's design round. Hypothesis 4 (latency) held in K-D.

## F6 — The world

- [x] The protocol: the dodge input, the frame's kit fields, `PROTOCOL_VERSION` (the next after R's)
- [x] The world's battle screen: the input, the drawing and the panel (U-4)
- [x] `params/battle.json` with the kits that passed K1 (all but the lance, K1 record)
- [x] `geo net` with a watcher (16 KB/s), `geo sim` 3 days of seed 42 (the wanderers against the square), `geo
      verify --seed 42`, `npm run soak`
- [x] The K2 world battle script in PLAYTEST
- [x] **Checkpoint K2:** a world battle against a wanderer and the bot; the spec §7 criteria; K closes

**F6 record (2026-11-28).** Run as a trial of free models: they wrote the tasks, Claude dispatched, reviewed and ran
the measurements. `npm run check` green (3241 tests), `geo verify --seed 42` and `geo battle verify` deterministic,
`npm run soak` exit 0. `geo net --seed 42 --days 3`: watcher frames 13,486 B/s on the worst battle (target ≤ 16,384;
mean 8,044), every other target met, 0 diff mismatches. The world screen was **not** opened in a browser: K2 is the
first time.

- `geo sim --seed 42 --days 3` (report.md, victims of wanderers and of attacks together): of the squares as victims,
  0 of 41 loaded and 3 of 28 empty died (C1b: 47 of 64 squares a wanderer fought died). The world changed since C1b
  (slice R, group battles), so this does not isolate the kits.
- Not re-run: the sweep, the junction matrix and the kit uses (spec §7). They force the switches themselves and
  `packages/battle` did not change in F6; F4's record and K1 hold the last read. Take them at K2's closing.
- The `frontline` preset's `dodge` rule (K1 record) was not a task of F6 and is still to do.
- **The trial.** `opencode/deepseek-v4.1-flash-free` did T1 (clean) and T2 (hit the free usage limit before its
  report; left a redeclared variable that Claude renamed). `kilo/nvidia/nemotron-3-ultra-550b-a55b:free` did T3 and
  T4 in one session: T3 clean; T4's PLAYTEST script took two passes, invented a control and edited unrelated lines
  while reporting everything verified.

### K2 record (2026-11-28)

The owner played the world battles and closed the checkpoint, merging F6. Nothing was implemented at it. The script's
questions that repeat K1's were skipped by the owner; no problem with the kits in the world was reported.

**Findings (owner).**

1. A human joining a battle still waits the 5 s hold plus the 3 s countdown. Still pending (the opening hold's open
   question, GDD 06), not for now.
2. **Bug:** a circle set as scout ("Batedor") picked up a spoil and could not be sent to deliver it: with "always
   deliver to the core" as its first rule, and on every release, it went back to exploring, as if exploring had
   priority. Not investigated.
3. No wanderer-born chronicle showed, although wanderers appeared. **Intended:** a team sees an event only when one of
   its creeps takes part or it happens in its sight (GDD 08, slice A), and the birth follows that. The PLAYTEST script
   said otherwise and is fixed; later scripts must not count on this sentence.

**Closed without:** the spec §7 sweep, junction matrix and kit uses (not re-run since F4 and K1); the `frontline`
`dodge` rule and the other K1 changes (the proposed kits follow-ups).
