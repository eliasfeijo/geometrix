# Current status

> **How to use.** The top is the snapshot of now. **Now** is **rewritten** when a phase closes, an approval gate is
> passed or a blocker appears: it never accumulates. What a phase measured, interpreted or decided goes to its
> slice's `tasks.md`. The source of truth stays in the linked docs.

## Now

**Updated:** 2026-12-03 (V F5 merged: the client; F6 next, then checkpoint V1; wave V orchestrated)

| | |
|---|---|
| **Milestone** | **M2 — The ambush** ([ROADMAP](../ROADMAP.md)). M0, M1 and M1.5 ✅ |
| **Slices** | A ✅ 2026-11-17 · B ✅ 2026-11-20 · D ✅ 2026-11-25 · E-min ✅ 2026-11-27 · K ✅ 2026-11-28 (K1, K2) · K+ ✅ 2026-12-01 (the arcane duelist; [spec](../specs/m2-arcane-duelist/spec.md), [tasks](../specs/m2-arcane-duelist/tasks.md); F1–F6, AD1–AD4) · **R ✅ 2026-12-03** (rebalance and pace; F1–F8b, C1–C4) |
| **In progress** | **V — The combat mode**, as a wave of background lanes run by an orchestrator session (`run-wave` skill). **Last closed: V F5** ([record](../specs/m2-combat-mode/tasks.md)): the combat mode in the browser: the lobby's "Modo combate" box and `?room=<code>`, the room screen, the admin's form and rules panel (import and export), the room's battle and training screens, the questionnaire; `battle/use-battle-keys.ts` shared with the world's battle screen. Before it: F1 (params, closed arenas, sweep), F2 (the room in memory), F3 (network, `PROTOCOL_VERSION` 12), F4 (records, the session, the 6 s ping timeout) |
| **Next front** | **V F6 — Harness and the owner's tools** (`soak:room`, `dev:combat`, capture scenes, PLAYTEST V1) → **checkpoint V1** (the owner's session), then F7 → V2 ([plan](../specs/m2-combat-mode/plan.md) §12, [tasks](../specs/m2-combat-mode/tasks.md)). R closed 2026-12-03 (F1–F8b, C1–C4) |
| **Then** | **P — The friends' playtest**, only in the combat mode (owner, 2026-12-03). **G is paused**: whether the RTS world goes on (G, then E or T) is decided at P's checkpoint |
| **Waiting on the owner** | (1) G's [plan](../specs/m2-groups/plan.md) and (2) the bot's behavior in the world (C3; GDD 07 says why): both paused with G until P's checkpoint. (3) The failing §7 targets, to be revised (C4-3): crossing, first extra creep, a wanderer alive, creep gap and population at the end, recovery, tick cost, battle frames. (4) [ADR-0009](../adr/0009-prediction-in-the-lab.md) (`Proposed`): prediction as a lab experiment option. (5) `gambits.meleeBerthSteps` 3 (provisional, lab F7). (6) Whenever the owner wants: PLAYTEST lab group 7 (the movement options). (7) A design round on battles without a human at ×N and the opening hold's purpose (GDD 06's open question) |
| **Blockers** | None |

### Next steps

1. **From C3** ([F7 record](../specs/m2-rebalance/tasks.md), "What C3 leaves open"): the hard bot never attacked in
   31 minutes and needs tuning; regrouping after the leader dies and the silent 5-minute domination timeout are
   answered by G's spec; "Seguir…" disabled for a while, unexplained; the battle's size per team (GDD 01's proposal);
   no human has played the whole 2 hours.
   **G's design round** is done (2026-11-25): squads (built with Ctrl; a plain order to a free creep is one-shot),
   dominating (Shift+N) picks the embodied creep, C's panel, the selection keys, the minimal squad orders and the
   battle's commands through Z, in [GDD 02](../gdd/02-creeps-and-domination.md), [GDD 06](../gdd/06-battles.md) and
   [GDD 07](../gdd/07-autopilot.md); [spec](../specs/m2-groups/spec.md) D1–D28 approved,
   [plan](../specs/m2-groups/plan.md) P1–P15, F0–F7.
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

- **V F5** (`apps/client/src/room/`, `battle/use-battle-keys.ts`): a token per browser and slot, and a `#token=` in the URL adopted (for F6's `dev:combat`); the socket reconnects and answers each ping at once. Protocol additions (no new bump): `RoomHoldMessage.by`, the welcome's `pauseCountdownMs`, `RoomView.battles`. The world's battle screen shares the frames, `use-battle-keys` and `use-now`; `ArenaView` got two optional side texts, unset in the world and the lab. Verified by a Playwright smoke on a real server; no component rendering tests (pure logic only); **the world's battle screen keys by hand are left to V1**. The F5 record lists the interpretations (new places take ■▲● in turn, an unfit arena switches to the first fitting, the ▲ switches disabled without numbers, badges unranked and no session links until F7).

- **V F4** (`apps/server/src/persistence.ts`, `room/records.ts`, `room/session.ts`, `room/http.ts`): four room tables (`CREATE TABLE IF NOT EXISTS`); a 5×5 with 10 humans takes ~75 KB of JSON / 124 KB of database per battle-minute; a battle's write at its end 6–10 ms; a 60-battle (20 MB) session download stalls the loop 233 ms. A closed room reads `roomClosed` (404 / 4404). `params/questions.txt` is a placeholder (`GEO_QUESTIONS`): **P has to write the questions**. `times.pingTimeoutMs` 6000 (owner, D36): any pong restarts it, inputs do not. **For F6:** the soak's clients must answer pings; server socket tests that advance the fake clock need a huge `pingTimeoutMs` (`patient()` in `room-ws.test.ts`). The F4 record has 7 interpretations for V1 (e.g. `/battles/<n>` refuses 409 only to a seated player who sends their token).

- **V F3** (`packages/protocol/src/room.ts`, `room-messages.ts`, `battle-input.ts`; `apps/server/src/room/ws.ts`, `room/http.ts`, `http-util.ts`): `PROTOCOL_VERSION` 12; one upgrade handler routed by path (the world's `/ws` is `noServer` now); extra messages `roomResult`, `defaultParams`/`resultMs` in the welcome, `startIssue` in `roomState`; a closed room reads `unknownRoom`/4404 until F4's store. `protocol/room.ts` already has F4's HTTP and session-file shapes: **neither F4 nor F5 should need to edit it**; the F3 record's "For F4 and F5" has the wiring (F4: only `onClose("empty")` closes for good; F5: answer the ping at once, its own texts for `inBattle`/`unknownPlayer`). **Frames:** an all-bot 5×5 with 12 sockets reads 21.8–26.0 KB/s of frames plus 2.1–2.5 KB/s of `roomState` per socket, over the 16 KB/s budget (F6's soak). A silently dropped socket stays "connected" until TCP gives up (see Waiting on the owner).

- **V F2** (`apps/server/src/room/`): `model.ts`, `battle.ts` (`RoomBattle` on `BattleClock`; control commands on tick 0, at a disconnect and a reconnect; frames through `diffBattleView`; events and RTT samples kept), `pause.ts`, `summary.ts`, `room.ts` (`RoomHost`), `rooms.ts` (12-char Crockford codes from `crypto.randomBytes`). Six refusals beyond the plan: `notSeated`, `unknownPlayer`, `noPlace`, `invalidForm`, `invalidName`, `roomClosed`. **For F3** (the F2 record lists them): the types to move into `protocol/room.ts`; count sockets per player and call connect/disconnect on the first open and last close; `onBattleOpen(battle, trainee)`; `battle.opening()` for a socket joining mid-battle; `RoomHost.rtt`; `onFinished` for F4; `Rooms.add` for the reopen; `GEO_ROOM_PARAMS` still not loaded. **Frames:** a 5×5's frames measured 16.4–24.7 KB/s per socket (JSON, delta and events), over the 16 KB/s budget in all ten runs; F6's soak measures it for real (plan §10's fallback is a V1 proposal). Inputs while held: the latest intent waits and one-shots are dropped (the plan said "refused"); this and 14 more interpretations are in the F2 record for V1.

- **V F1** (`apps/server/src/room/`): `params/room.json` (`GEO_ROOM_PARAMS` in `ServerConfig`, **not loaded by the server yet**: F2/F3), `roomBattleParams` (a partial override validated whole), `arenaCatalog`, `closeRing`, `arenaFits`. The server package now has an `exports` entry `./room` and the CLI depends on `@geometrix/server` for `geo battle sweep --room`. Zones hold exactly the format's places (1/3/5 cells, a row or a column), so a 3x3 does not fit the duel arena. Flee passes over in a closed arena (`packages/battle/test/closed-arena.test.ts`, no battle change). Finding for V1: the top zone wins more in three-side arenas (position, not side order; a midpoint rock did not fix it); an untested proposal is to shuffle which side gets which zone each battle by relabeling the setup. In the duel arena the triangle beats the square 100% and the circle beats the square 90–92% (hard bots). The F1 record has the interpretations to validate at V1.

- **The border escape after R F8b** (`packages/battle`): `restartEscape` (`state.ts`) is called wherever a creep
  moves, turns, acts, is hit, or drops or picks up; a new action has to call it. The AI's `drop` returns null on an
  exit cell. The threat tests pin their own `RISK.strengthPermille`.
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

- **Packages** (versions in the code on 2026-12-02): `packages/battle` (pure combat, ADR-0008, `BATTLE_VERSION` 15;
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
