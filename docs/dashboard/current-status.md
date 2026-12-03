# Current status

> **How to use.** The top is the snapshot of now. **Now** is **rewritten** when a phase closes, an approval gate is
> passed or a blocker appears: it never accumulates. What a phase measured, interpreted or decided goes to its
> slice's `tasks.md`. The source of truth stays in the linked docs.

## Now

**Updated:** 2026-12-03 (R F8b measured on its branch; checkpoint C4 waiting on the owner)

| | |
|---|---|
| **Milestone** | **M2 — The ambush** ([ROADMAP](../ROADMAP.md)). M0, M1 and M1.5 ✅ |
| **Slices** | A ✅ 2026-11-17 · B ✅ 2026-11-20 · D ✅ 2026-11-25 · E-min ✅ 2026-11-27 · K ✅ 2026-11-28 (K1, K2) · K+ ✅ 2026-12-01 (the arcane duelist; [spec](../specs/m2-arcane-duelist/spec.md), [tasks](../specs/m2-arcane-duelist/tasks.md); F1–F6, AD1–AD4) · **R — Rebalance and pace** (F1–F7 done, C3 on 2026-11-28; F8a done 2026-12-01; **F8b next**, then C4) |
| **In progress** | **R F8b measured, not merged** (branch `m2/rebalance-f8b-world-sweeps`; Sonnet; [F8b record](../specs/m2-rebalance/tasks.md#f8b-record-2026-12-03-sonnet)): the §7 sweeps with the kits at ×8. No param or rule changed. The one target the kits moved: a wanderer alive 70% of the time (18 → 13 of 20 seeds, mean 74%). Hard beats easy 40/40 and normal 31/40; recovery still fails (0 of 40, mean 33 min); the tick costs 95–106 µs; battle frames reach 21,552 B/s in the worst battle (target 16,384); soak and `geo verify` OK. The strategist's DNA strength weights are stale, and today's matrix alone makes the hard bot lose more creeps |
| **Next front** | **C4** (owner): the four questions below; then R closes (merge). Then **G** |
| **Then** | **G — Groups and formations** (F1–F2, world only, may run next to R F8b once its plan is approved; F3+ after R F8b; spec approved and [plan](../specs/m2-groups/plan.md) drafted 2026-11-25: squads built with Ctrl and the embodied creep, the panel and the selection keys, formations in the world and in battle, the side each DNA engages from, the battle bot's load experiment; lab first; **scope warning:** about R's size), then **P — The friends' playtest** (two teams: humans against humans, or co-op against the bot); after it, **E** (siege and repair) or **T** (more teams), chosen at P's checkpoint |
| **Waiting on the owner** | **C4** ([F8b record](../specs/m2-rebalance/tasks.md#f8b-record-2026-12-03-sonnet)): **C4-1** wanderer frequency: keep the interval 1,200 → 600 world s (a wanderer alive 70% of the time on 27 of 40 seeds; recommended), or 1,200 → 450 (35 of 40; about 12% more battles, 6.7 → 7.5 deaths per team, fewer creeps after a shock). **C4-2** the stale strength weights (■ 310 · ▲ 510 · ● 640 against today's 500 · 732 · 255): leave them for the bot tuning round, with how it weighs a wanderer (recommended), or apply the new ones now (more deaths, recovery never on 7 seeds against 1). **C4-3** accept the failing targets for P: crossing, opening, creep gap and population (near misses, as at C2), recovery, tick cost 95–106 µs (accepted at 86–100), worst battle frames 21.5 KB/s against 16 (recommended: accept). **C4-4** close R and merge. **Also waiting:** (1) [ADR-0009](../adr/0009-prediction-in-the-lab.md) (`Proposed`): prediction as a lab experiment option; the review kept prediction out of K+ (R15) and left the ADR as it is. (2) `gambits.meleeBerthSteps` 3 (provisional, lab F7), not asked at K1 nor in the review. (3) G's [plan](../specs/m2-groups/plan.md), before G F1. (4) Whenever the owner wants: PLAYTEST lab group 7 (the movement options). (5) A design round on battles without a human at ×N and the opening hold's purpose (GDD 06's open question). (6) When and how the bots are tuned (C3: hard and normal need it; GDD 07). |
| **Blockers** | None |

### Next steps

1. **From C3** ([F7 record](../specs/m2-rebalance/tasks.md), "What C3 leaves open"): the hard bot never attacked in
   31 minutes and needs tuning; regrouping after the leader dies and the silent 5-minute domination timeout are
   answered by G's spec; "Seguir…" disabled for a while, unexplained; the battle's size per team (GDD 01's proposal);
   no human has played the whole 2 hours.
   **R's F2–F8** from the [approved plan](../specs/m2-rebalance/plan.md) ([tasks](../specs/m2-rebalance/tasks.md);
   `implement-phase` skill), **F6 done** (the client), **F7 done** (soak, C3), **F4 done** (the 2-hour world at ×8 with the ×6 and ×12 candidates; C2 answered; the F4 record also holds the owner's quick playtest), **F5 done** (the pauses, network and server; the F5 record says what F6 needs to know about `battleHold`), **F3 done** (the strategist; F3 record in the tasks: with the defense only against
   threats, C1-1, no team is wiped at normal or hard, hard beats easy on 10/10 runs, and D16's groups never form on
   the 72-hour world, measured again at F4's C2, C1-2; the tick cost follows the population, 65–78 µs per tick with
   both teams near the cap, accepted at C1-3), **F2 done** (the world vocabulary), from the [approved spec](../specs/m2-rebalance/spec.md)
   (D1–D29). **Waves and models** in the tasks' "Running the phases": two tasks moved (the server's threat pass from F5
   to F3, `geo net` on the new world from F5 to F7) so F5 depends on F2 alone and runs next to F3. **F1 is done:** the pace harness (`--mult`, real minutes, the §7 targets table, `--shock`) and the
   baseline of the 72-hour world at ×6 (F1 record in the tasks): of the measured targets it misses the length (720
   real minutes), the crossing (3.6 min), the opening (first extra creep at real minute 212), exploring (124), the first
   wanderer (10), the population (7/20 seeds) and the recovery (0/20 seeds back within 15 minutes; 15 never). **G's design round** is done (2026-11-25): squads (built with Ctrl; a plain order to a
   free creep is one-shot), dominating (Shift+N) picks the embodied creep (glow and name for all), C's panel, the
   selection keys, the minimal squad orders and the battle's commands through Z, in [GDD 02](../gdd/02-creeps-and-domination.md),
   [GDD 06](../gdd/06-battles.md) and [GDD 07](../gdd/07-autopilot.md); G's [spec](../specs/m2-groups/spec.md) is approved (2026-11-25, D1–D28) and its [plan](../specs/m2-groups/plan.md) (P1–P15, F0–F7) waits for the owner; F1 starts after R's F2 and F3 are in `main`, F3 after K's merge. The spec's starting point, from the round, in the GDD (01, 03, 05, 06, 07):
   a 2-hour match through a shorter world at a moderate ×N with faster DNAs (sweeps with targets for 2 hours; at C2
   the economy gave a first extra creep at ~3 world hours, the first wanderer came at world hour 1 and the map was
   explored by hour 3); the wanderers early and regular; only the pace rescale against the snowball; the opening
   countdown for humans (5 s, paused, an "Entrar" button); "follow"; helping an ally in battle as a preset rule; the
   road builder as an autopilot preset with its plan on the map (replaces the 2026-11-20 bug); the strategist for
   both P modes; the selected creep's destination on the map and the current action's estimated time in the panel.
   **Scope warning:** the largest of the three.
2. **E-min's F1–F5, done 2026-11-27 (C1 played),** from the [approved plan](../specs/m2-minimal-end/plan.md) ([tasks](../specs/m2-minimal-end/tasks.md);
   `implement-phase` skill; P1–P13 approved 2026-11-25): F1 the end in the world (`end.ts` as a stage of `step`,
   `concede`, the team out, the first blood, the counters and highlights in the state, `endSummary`), F2 the bot and
   the harness, F3 network and server, F4 client (the end screen, "Desistir", the replay markers by a scan pass), F5
   soak and playtest (checkpoint C1). It shares `strategist.ts`, the CLI reports, `world-host.ts`, the top bar and the
   `SIM_VERSION`/`PROTOCOL_VERSION` bumps with R's phases (plan §9): the second to merge rebases and takes the next
   free numbers.
3. **From K2** ([record](../specs/m2-kits/tasks.md)): **bug**, a scout carrying a spoil cannot be sent to deliver it by its rules; the opening hold plus countdown still bothers a joining human. **K, done** (the K1 changes are still to do) from the [approved plan](../specs/m2-kits/plan.md) (P1–P10; [tasks](../specs/m2-kits/tasks.md);
   `implement-phase` skill), F1–F6 implemented, from the [approved spec](../specs/m2-kits/spec.md)
   (D1–D20, 2026-11-25): Space as every DNA's kit
   key (a tap attacks, a hold fills the DNA's bar: the square's strike and charge, the triangle's guard, the circle's
   fan's range), the double-tap dodge, kits behind on/off params, the gambits and presets, the lab first (K1) and the
   world after (K2). The wanderers' own DNA and kit wait for their own design round (GDD 05). **Scope warning:**
   revises "only base stats in M2".
4. **Session findings** for the specs that touch them: extortion against the bot is almost free (R's strategist); the
   battle AI is predictable in the corridors (GDD 06, parked); a wanderer cannot be selected with a left click (no
   inspector for it); the soak's server process grows from about 150 MB to 210–256 MB within a run (RSS, not
   investigated).
5. **To validate in P:** the interpretations of the junction F4 (1–9), F5 (1–14) and F7 (1–4) records, J6 (two
   humans in one battle, a teammate watching, a third creep joining), and R's F1 record (1–9, the harness's readings
   of the §7 targets).
6. **Design rounds when the owner wants:** the role of cristal (GDD 03), E (siege and repair) and T (more teams, GDD
   01's proposal with the agent's analysis).

### What the next front needs to know about the code

- **R F8b's harness** (`apps/cli`): `geo sim` and `geo sweep` take `--battle-params <file>` (named in `run.json` and the reports), to compare the same bot worlds under other battle params.
- **The attacking dodge after R F8a** (`packages/battle`): the `dodge` action's `toward` and `away` (a target; only
  with the dash ready; `toward` only from `kits.dodge.cells` + 2 cells away, so it never overshoots) and `moves` (an AI
  move with no direction); `params.gambits.dashMoves` (0 or 1, refused otherwise) gates all three, and at 0 those rules
  pass. Presets: `frontline` gained a dash-only dodge out of a shot or a wind-up (after its charge) and `dodge toward
  the nearest` (before its attack); `skirmisher` (9 rules) `dodge away from a square within 1`. A marksman dash-away
  rule was tried and dropped: it took ■ × ● back to 41–52%. **The lab's editor** (fixed after F8a, merged
  2026-12-02): a dodge has a direction select (out of danger, toward, away) with its target, and
  every dodge edit keeps the other fields (`withDodgeWay`, `withDashOnly`); `moves` is not shown, only kept.
  `harness.test.ts`'s two timeouts are 60 s (the easy bot world is slower with more battles). The F8a record's 4
  interpretations are for C4 or P; the frame size was not measured (the view did not change).
- **K+ in the world after F6** (K+ F6): every K+ switch is on in `params/battle.json`; the test params keep them off, so the kits-off and "K+ off" fixtures still pin their results; the lance is removed (params, combat, mind, the lab). `FieldKinds` gained `"deep"` (`packages/protocol/src/delta.ts`), used by the battle kit. `encounters.test.ts` runs its floors over seeds 42, 1, 5 and 8 (with K+ on seed 1 drops no spoils). Still open: whether a standing target in the open counts as hard to escape for the AI's charge (spec interpretation 6, not answered at AD3 nor AD4); the ▲'s strength against the ●, in teams and with humans (P). The ▲ is now melee (range 1, no projectile): F8a's K1 matchups (■ over ▲, ● over ▲) must be read again with it.
- **The duelist's AI after F5** (K+ F5, `packages/battle/src/duelist-actions.ts`): `parry`, `riposte`, `shadowStep` and the straight charge (`runStraightCharge`, `hardToEscape`, `keepsRunning`), dispatched by `actions.ts`; `kits.ts` `endCharge`, `straightCharge`, `chargePermille(params, kit)`, the event `chargeEnded`. The view gained `ViewProjectile.cellsPerSecond`, `entryTick`, `entryPoints`, `fan`, `riposted` and the optional `ViewKit.chargeDir` and `attempts` (a string, left out when empty: an array in a kit breaks the delta's `!==` comparison); `PROTOCOL_VERSION` untouched, F6 bumps it. Points of attention for F6: the 3 × 3 cost is **50.5–51.7 ms with K+ on** (target 50; 44.5 kits off); the worst battle's frame is **17,145 B/s** (target 16,384; `main` already 16,498); `kits.strike.straight` is not forced by `--kits` (the lab's "all on" turns it on); not answered at AD3: whether a standing target in the open counts as hard to escape (spec interpretation 6); the F5 record's 8 interpretations, AD3 validated the charge's.
- **The Shadow Step after F4b** (K+ F4 and F4b, `packages/battle`): `Kit.letGo` keeps a release and a press inside one tick apart (R19); `cancelPendingWindup` never erases a blow landing this tick (R24, R21); the teleport (R22) needs no range or path (`rangeCells` removed), its landing is in the view (`landing`) and drawn in the lab; `Kit.rootTicks` (R23, `kits.shadowStep.rootMs`) is read only by stage 4's walk; the lance is off in the lab's "all on" and marked deprecated. Points of attention: in AD2b some double taps did nothing, with no log, not seen again (taps over 250 ms apart, a refused dodge, or no step open); the F4b record has 8 interpretations; the owner wants playtest checks written as scenarios with stop conditions, not fixed battle counts.
- **The Riposte after F3** (K+ F3, `packages/battle/src/riposte.ts`): one slot per triangle, `Kit.opportunity` (melee: the target's id; projectile: the captured shot) with `expiresTick`, taken in stage 3a (`kit.riposting`) before a Parry attempt; `Projectile.riposted` keeps a returned shot from being captured again; the view hides a slot whose window ended; `checkConsistency` refuses a `projectileSpeedPermille` that floors a shot to no speed. For AD2: a release and a new press inside one 50 ms tick merge into a hold and nothing fires (K's input sampling, `packages/battle/test/spam.test.ts`), not changed; the 9 F3 interpretations are in its record. Free-model executors in a worktree need an untracked `kilo.json` with deny rules and `kilo run --auto` (without it a non-interactive run rejects its own commands); an orphaned Vitest worker from such a run skewed a tick-cost reading until it was killed.
- **The Parry after F2** (K+ F2, `packages/battle/src/parry.ts`): the press edge (`kit.press`, `pressed` 0→1) in stage 3a; one `ParryAttempt` per threat in `kit.attempts` (the earliest impact, then the lowest id; live, Perfect or burned), pruned each tick; `parries` resolves at the impact, before the guard, in `strikeLine` and `moveProjectiles`, and cancels the triangle's own wind-up; a live press's tap fires nothing (`parryPress`). The guard's melee block (`guardBlocks`, `kits.guard.blocksMelee`) also covers the charge's collision. Points of attention: the 3×3 cost brushes the 50 ms target even on `main` (47–50 ms); a possible spam-tap input issue, not consistent, to reproduce in F3 (the lane reads it as K's latch rule plus B-16); the F1 1–8 and F2 1–10 interpretations stay to validate, back at AD2; the owner asked for AD groups that skip obvious scenarios.
- **The arcane duelist after F1** (K+ F1, `packages/battle`): `Kit.windup` (`state.ts`) is fixed at the start of stage 3b (`attack` in `combat.ts`: direction, impact tick, the damage, stun and break of the bar released that tick; the cooldown runs from the start) and lands at its impact tick on the first enemy on the locked line within `blowReach`; `cancelWindup` (`kits.ts`) on a dodge, a stun or death; `turnToIntent` and `moveParticipants` root it; `ViewKit.windup` (id, dir, impact tick, threatened cells) is in the frame already, null in the world. The params `dna.<d>.windupMs`, `kits.parry`, `kits.riposte`, `kits.shadowStep` and `backstab` are all off. The **"K+ off" fixture** (`apps/cli/test/kplus-off.test.ts`) must stay unchanged in every later phase, like the kits-off one. Points of attention: `withKits` (`apps/cli/src/kit-uses.ts`) ignores the K+ switches, so `--kits off` would fail the shadow step's requires-dodge check once F6 turns it on: F5 extends it; the lab cannot set `windupMs` yet (F2's task). The F1 record's interpretations (1–8) are for AD1.
- **The kits** (K F1, `packages/battle/src/kits.ts`): stage 3a (`stepKits`), the strike (`blow`, `byBar`), `resetHold`, `skillEnabled`; `Participant.kit.skill` from the DNA, and the rules branch on it. Every kit is **off** in `params/battle.json` and in the test params: F4's harness and F5's lab switch them on themselves. The kits-off fixture (`apps/cli/test/kits-off.test.ts`) must stay unchanged. K F2 added the charge, its collision strike (`chargeStrike`, `kit.spent`) and the dodge (`startDash`, `endDashes`); F3's guard adds its cooldown when the dodge drops it (`startDash` already sets `guard` false). K F3 added the guard (`dropGuard`, `holdGuard`), the lance, the fan (`fireFan`) and the projectile's own `cellsPerSecond`, `range` and `fan` (`BATTLE_VERSION` still 7: a dev world saved with a shot in flight by an F2 build would be stuck; recreate it). K F4 added the actions `charge`, `guard`, `fan` and the dash `dodge` (`actions.ts`; `dashOnly` on the carrier), `attackOf` in `mind.ts` for the lance's reach, and `apps/cli/src/kit-uses.ts`; the lab's editor lists the new actions (K F5 added its "só com o dash" checkbox, and the fix after R F8a a dodge's direction); and no page sends `dodge` until F5/F6. The F1–F4 records in the kits' tasks say what comes next.
- **The end in the world** (E-min F1, `packages/sim/src/end.ts`): `Team.out`, `WorldState.result` and `highlights`, `Battle.entered`; `checkEnd` is stage 6b of `step` and `recordHighlights` runs with the stats; `endSummary(state)`; `params.end.highlights` 5. The concession (E-min F2, plan P14): `concede` and `rejectConcede`, `Team.vote` and `voteRejectedTick`, the refusals `tooEarly`, `voteCooldown`, `alreadyVoted`, `noVote`, the `concedeVoteOpened`/`Closed` events to the team, `end.concedeAfterSeconds` 7200, `concedeVoteSeconds` 480, `concedeRetrySeconds` 1440 (world s, in every params file); `apps/cli/src/ending.ts` (the End section, the ends table). The end through the network (E-min F3): `WorldHost` ends from `state.result` and skips the bots of a team out; `result` and `summary` go in the delta once, the team's `vote` by reference; the lobby's `WorldSummary.result`; an ended world restores without its battle instances. The end in the client (E-min F4): pure logic in `apps/client/src/match-end.ts` (real times from the world's ×N) and `replay/markers.ts`; `concede.tsx`, `end-screen.tsx`. Not seen in a browser yet (tests only): a team-out spectator (needs 3 teams) and a battle screen open when the world ends. E-min F5: `npm run soak` (~3 min) checks the end it reaches against the lobby's result and the clients' summaries, and its kills land before the end; `docs/PLAYTEST.md` has the E-min groups (short sessions need `--set end.concedeAfterSeconds=0`; a human vote `dev:multi --clients 3`). The replay's timeline listens to the native `change` event (preact/compat turns an `onChange` prop into a second `input` handler). Still tests only: a team-out spectator (needs 3 teams). The chronicle's `teamOut`/`worldEnded` sentences were reviewed at C1. `recovery.test` "stopped mid-run without a snapshot" hit its 5 s timeout once under `check:fast` load (0.8 s alone).
- **The 2-hour world** (R F4): `params/default.json` is ×8 (creep 1,100 + 5, road segment 10, matéria regen 5 per 60 s, speeds ■ 3 ▲ 4 ● 7 cells per world minute, the first wanderer at real minute 5); the other candidates run with `GEO_PARAMS=params/pace-x6.json` or `pace-x12.json`; `params/world-72h.json` is the old world. F7 ran the soak and `geo net` on this world; ×8 chosen at C3. Mechanics tests use `test/params.json`, but the CLI's `sim.test` reads the default's ×N. A whole match simulates in 4–6 s.
- **The world client after R F6** (`apps/client/src`): `map/pick.ts` (`actorsAt`, `creepsUnder`: a left click lists two or more actors in its area, wanderers and spoils selectable), `map/destination.ts` (the selected creep's path and ETA), `store.holds` (the `battleHold` alerts, dropped when the socket opens), the hostile layer, "Seguir", "Largar carga", the road builder's plan; the lobby reads `GET /api/config` (`multiplier` only). For C3: zoomed out the list opens on most clicks near a core or deposit, and the red sword looks like the red "in battle" mark.
- **The check loop** (`build/fast-check`): `npm run check:fast` (~20–80 s: incremental typecheck, cached lint and Prettier, the tests related to uncommitted changes with `GEO_FAST=1`) before each task commit; `npm run check` (~150 s) at the phase's close. A change to the root `package.json` makes `--changed` run every test.
- **The pace harness** (R F1, `apps/cli`): `world.multiplier` in the params (6; the sim never reads it;
  `params/world-72h.json` keeps the 72-hour world); `geo sim`/`geo sweep --mult`, real minutes in the reports;
  `pace.ts` (`PaceTracker`, `pace.json`, the §7 `TARGETS` and the targets table per run and per sweep value;
  `TeamPace.helpJoins` from the encounter tally since R F3); `shock.ts` (`--shock t:n@m`, no `replay.json`, refused
  by `geo verify`); `format.ts` (the report formatters). The tick-cost baseline is ~50 µs per world tick (seed 42,
  the 72-hour world).
- **The strategist** (R F3, `packages/sim/src/strategist.ts`, `threat.ts`): `botsFor(strategists, difficulties)`
  (hard by default); `geo sim --strategist balanced:hard,balanced:easy`; the level comes from the team's first bot
  player (`teamDifficulty`). `threatPass(state, team)` runs on every tick between the full decisions in `botCommands`
  and in `WorldHost.tick`; the settings (posture, groups, `RISK`) live in `BALANCED`, not in the params.
  `apps/cli/src/choices.ts` reads the bots' choices from the log for report.md's "Estrategista" section.

- **Packages** (versions in the code on 2026-12-02): `packages/battle` (pure combat, ADR-0008, `BATTLE_VERSION` 14;
  since 6 a participant's `control` changes only that participant, so several humans play one battle; the lab's page
  releases its previous one itself),
  `packages/sim` (the world; battle stubs, `Creep.battle`, the wanderers; `SIM_VERSION` 15), `packages/junction`
  (`createHost`, `stepJunction` on the world clock, `stepRealtime` for real-time battles, `setScreen`, `setHold`,
  `serializeHost`/`restoreHost`, `replayResults`), `packages/protocol` (`PROTOCOL_VERSION` 11; `battleHold`, `battlePause`, `battleOpen`,
  `battleFrame` with `applyBattleDelta`, `battleScreen`, `battleInput`).
- **The server** (`apps/server`): `WorldHost` steps through the junction host; results go into the tick's log as the
  system player's; the `battles` and `battle_ticks` tables, written in the tick's transaction, rebuild open battles on
  recovery (on the world clock until a human is back, N-3); `battle-clock.ts` steps real-paced battles every 50 ms;
  screens per socket, frames only to open screens, inputs only for the dominated participant; `holds.ts` (one per
  hosted world, in `Worlds`) holds battles for the opening pause and P, never stored. With a human connected, every
  new battle waits 5 real seconds: scripts that play over WebSocket have to allow for it.
- **The soak test** (`npm run soak`, `apps/server/src/soak*.ts`): a bot × bot world ×360 with `kill -9` and restart,
  WebSocket clients following the deltas, the exported replay checked against the server's hash. Since F7 each kill
  waits for a battle open in the tables, and `checkBattles` replays every ended battle's log to its final hash and
  to the world log's results (canonical JSON: the exported replay orders keys differently).
- **The world client's battle screen** (`apps/client/src`, F5): `battle/` holds what the lab shares (arena view,
  keyboard, motion, interpolation, signs, result table, events list, labels, `battle.css`); `battle-session.ts` (the
  screen from the messages, the auto-open), `battle-control.ts` (requests, reconnect, inputs, the round trip),
  `battle-screen.tsx` (the screen and the map's "Voltar à batalha" banner), `map/battle-layer.tsx` (bubble, sign,
  "in battle" mark), `panels/battle-inspector.tsx` (the battle's inspector and the watch button). `store.shownBattle`
  is the battle shown, `store.battleScreen` its data, `store.motion` the movement drawing.
- **Smoke tests in Chromium:** `npm run dev:multi -- --clients 2 --mult 36 --no-open` prints each player's URL with
  its token; a Node script can play the same players over WebSocket (dominate, order, approach) while the headless
  Chromium in the Playwright cache shows their tabs over CDP (`--remote-debugging-port`; `Input.dispatchKeyEvent`,
  `Input.dispatchMouseEvent`, `Page.captureScreenshot`). A command sent right after `dominate` is refused
  (`notDominating`) until the next world tick applies it. Stop the server before `npm run check`: its CPU makes the
  server tests time out.
- **The baseline** for D's comparisons is in the [tasks](../specs/m2-junction/tasks.md) F1 record.
- **The UI text is in Portuguese** (the chronicle templates, the lab and the world client). The repo is English-only;
  translating the UI is an open question for the owner.
