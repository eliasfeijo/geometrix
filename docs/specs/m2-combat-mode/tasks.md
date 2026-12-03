# M2 tasks — The combat mode

**Status:** F0 ✅ (spec and plan approved 2026-12-03); F1–F5 ✅ (2026-12-03); F6 ✅ and V1 played (2026-12-03); F6b ✅ (the V1 fixes, 2026-12-03); F7 ✅ and V2 played, its fixes made in the phase (2026-12-03); **P next** (owner, V1). Branches `m2/combat-f<n>-<slug>` (skill `commit`).
**Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md)

## F0 — Spec and plan

- [x] Design round with the owner (2026-12-03), recorded in GDD 06
- [x] Spec approved (2026-12-03), with the inactivity clock (D35) and the session's history and screens (D29, D30)
- [x] ADR-0011 accepted (2026-12-03)
- [x] **Checkpoint:** the owner approves the plan (P1–P19), 2026-12-03, with the screens' wireframes (§7)

## F1 — Arenas and params

- [x] `params/room.json` and `room/params.ts`: the schema (integers, unknown keys refused), `GEO_ROOM_PARAMS`,
      `roomBattleParams` (the partial override over the server's battle params, validated whole) (P6)
- [x] The six closed arenas in `params/arenas/room/` (spec §6 sizes, zones a quarter in, a few rocks); each parses and
      spawns its format in a battle test (P5)
- [x] `closeRing` and the catalog (`room/arenas.ts`): the lab's three closed, name, size, zones, smallest zone; the
      fit rule (sides ≤ zones, places ≤ the zone's cells) (P5)
- [x] A battle test: in a closed arena a low-HP bot's `flee` passes over and the next rule acts; nobody ever escapes
- [x] `geo battle sweep --room`: each preset at its format, hard bots, default presets, the room's params, seeds
      1–100: median duration, draw share, wins per side, cost; first report recorded here (P18)

### F1 record (2026-12-03)

**Delivered:** `params/room.json` with `room/params.ts` (`parseRoomParams`, `loadRoomParams`, `roomBattleParams`) and
`ServerConfig.roomParamsFile` (`GEO_ROOM_PARAMS`); the six arenas of `params/arenas/room/`; `room/arenas.ts`
(`arenaCatalog`, `closeRing`, `arenaFits`); the closed-arena tests; `geo battle sweep --room` (`apps/cli/src/room-sweep.ts`).
The server does not load the room params yet (F2/F3 do). The CLI imports the params and the catalog from the server
through its new `@geometrix/server/room` export. `battle/src`, `BATTLE_VERSION`, `SIM_VERSION` and
`PROTOCOL_VERSION` untouched. `flee` in a closed arena passes over and nobody escapes by the edge (20 seeds): no battle
bug.

**Interpretations (to validate at V1):**

1. Each arena's spawn zones have exactly its format's places (1, 3 or 5 cells), so it takes the formats of the plan §3
   table and no larger one: a 3 × 3 does not fit the duel arena. With 1 per side the spawn cell is therefore fixed.
2. The zones are a row or a column of cells. The rocks mirror both ways in the two-side arenas and left to right in the
   three-side ones. The fourth zone of `tres-5x5x5` is at the bottom center.
3. The catalog's labels: "duelo 1x1", "3x3", "5x5", "1x1x1", "3x3x3", "5x5x5", "aberta", "pedras", "corredor".
4. The sweep's compositions: with teams every side is the same (3: ■▲●; 5: ■▲●■▲); with 1 per side every assignment of
   DNAs to sides runs on seeds 1–100 (9 for the duel, 27 for 1×1×1), so wins per side measure the arena. The four-side
   5×5×5×5 is an extra row, outside the six presets.

**First sweep** (`npm run geo -- battle sweep --room`, quiet machine, 4,100 battles, 82.7 s and 86.7 s in two runs with
the same outcomes). A draw is a battle with no winner.

| Format (arena) | Battles | Duration median (p10–p90) | Draws | Wins A / B / C / D | Per battle, median (run 1, run 2) | Per 2,400 ticks |
|---|---|---|---|---|---|---|
| 1×1 (`duelo-1x1`) | 900 | 17.8 s (8.3–55.6) | 1.3% | 52.4 / 46.2% | 3.0, 3.1 ms | 21 ms |
| 3×3 (`3x3`) | 100 | 37.9 s (22.4–60.1) | 0% | 54 / 46% | 24, 25 ms | 80–82 ms |
| 5×5 (`5x5`) | 100 | 44.2 s (29.1–62.0) | 0% | 54 / 46% | 49, 52 ms | 135–143 ms |
| 1×1×1 (`tres-1x1x1`) | 2,700 | 24.9 s (12.8–61.3) | 0.3% | 40.6 / 31.6 / 27.5% | 9, 9 ms | 38–41 ms |
| 3×3×3 (`tres-3x3x3`) | 100 | 41.0 s (30.3–56.4) | 1% | 38 / 34 / 27% | 55, 60 ms | 160–171 ms |
| 5×5×5 (`tres-5x5x5`) | 100 | 50.0 s (36.1–67.5) | 0% | 36 / 34 / 30% | 143, 152 ms | 337–361 ms |
| 5×5×5×5, extra (`tres-5x5x5`) | 100 | 57.6 s (41.8–74.8) | 2% | 42 / 24 / 19 / 13% | 209, 218 ms | 435–460 ms |

- **Draws:** every preset is far under the 25% limit, and the 30 s inactivity clock never ran out: every draw is the
  last creeps dying together (■ × ■ duels: 11%).
- **Cost:** the heaviest row is under 0.2 ms of battle step per tick, against a tick of 50 ms.
- **The top zone is favored in the three-side arenas** (plan §10). Rotating which side spawns in which zone (1×1×1 ×
  2,700; 3×3×3 and 5×5×5 × 600 seeds), the advantage follows the top zone, not the side's order: 37–43% for the top
  against 27–31% for each of the other two; with four sides, 36% for the top and 18–20% for the bottom center. A variant
  with an equal rock at the middle of each pair of zones moved the top to 37.1% (1×1×1), 36.8% (3×3×3) and 41.2%
  (5×5×5): not a fix, so the arenas stay as first drawn. V1 judges.
- **DNA in the duel arena** (informative, hard bots, default presets): ▲ beats ■ in 100% of the duels, ● beats ■ in
  90–92%, ▲ × ● is the closest (● wins 57–64%) and the longest (median 55 s).

## F2 — The room in memory

- [x] `room/model.ts`: players, join, reconnect, disconnect, the admin's handover after `adminHandoverMs` (V-1..V-4;
      fake clock)
- [x] Modes and places: "play" seats in the first free human place or waits, "watch" frees it for the next battle;
      `seat`, `free`, `pickDna`, `lock` (V-5, D14, D15)
- [x] The admin's form: `setForm` keeping the seated players whose places remain (V-6); `setParams` through
      `parseBattleParams`; `clearScore`; `passAdmin`; every admin command refused to others (`notAdmin`)
- [x] `startIssue` (V-7) and `setupOf`: names, the DNA's default preset for humans, bots' preset and reaction, full HP,
      empty carry, the seed (B-1; P7)
- [x] `room/battle.ts`: `RoomBattle` on `BattleClock`; control commands on tick 0, at a disconnect and a reconnect
      (B-3, D22; P4); inputs only from the seat's player (B-2)
- [x] `room/pause.ts`: pausing, paused, resuming; the clock stopped while held; refused to non-seated players and
      during a countdown (B-6; P3)
- [x] `room/summary.ts`: per-participant counters, kills by player, badges and moments, the cover tick, on hand-built
      events (D19, D26, D32, D33; P12)
- [x] The end: the score updated, the result time, back to waiting; a stop counts nothing (B-4, B-5, D23)
- [x] Training: a private 1×1 against an easy bot, restart and leave, refused while seated in a running battle, ended
      by a start with the player seated, never scored (T-1..T-3; P16)
- [x] `room/rooms.ts`: codes (12 base32 chars), find, the empty-room close (V-8)

### F2 record (2026-12-03)

**Delivered** (`apps/server/src/room/`, socket-free, fake clock): `model.ts` (players, join, connect and disconnect,
the admin's handover, modes and places, `pickDna`, the admin's `setForm`, `seat`, `free`, `lock`, `setParams`,
`clearScore`, `passAdmin`, `startIssue`, `setupOf`, `scoreAfter`, `roomKits`); `battle.ts` (`RoomBattle` on
`BattleClock`: the control commands on tick 0, at a disconnect and a reconnect, the seat's inputs, a frame per tick
through `diffBattleView`, the events and RTT samples kept, `opening()` for a socket joining mid-battle); `pause.ts`
(`RoomPause`, the world's holds without the opening hold, the clock stopped while held); `summary.ts` (`summarize`:
counters, kills, RTT, badges, moments, the cover tick; `scoreInput`); `room.ts` (`RoomHost`: the start, the end with
the score, the record and `resultMs`, the stop, the handover and empty-room timers, trainings, `view()`); `rooms.ts`
(`Rooms`, `roomCode`). 54 new server tests in `room-model`, `room-battle`, `room-summary` and `room-host` (19 + 10 + 10
+ 15); each battle's log replays to its hash, a disconnect and a reconnect
included. `battle/src`, `BATTLE_VERSION`, `SIM_VERSION`, `PROTOCOL_VERSION` and the `kits-off` and `kplus-off`
fixtures untouched; no battle bug found. Commits: the four model tasks share one commit (one file), and so do the end,
training and the rooms (the host and its test); the pause machine went in before the battle that uses it.

**Cost** (a scratch script, quiet machine, two runs): ten 5 × 5 battles of hard bots in `5x5` with the room's params,
8,521 ticks of `RoomBattle.realtimeTick` (the step, the events kept and the frame's diff): mean 0.087–0.111 ms, median
0.064–0.077 ms, p99 0.48–0.60 ms, max 5.7–6.6 ms, against the 50 ms tick. **Frames:** the same battles' frames
(`JSON.stringify` of delta and events) are **16.4–24.7 KB/s** per socket, above the 16 KB/s watcher budget in every
one; F6's soak measures it for real (plan §10's fallback: half rate for spectators, a proposal for V1).

**Interpretations (to validate at V1):**

1. A new room's form is the duel: two human places, ■ and ▲, unlocked, in `duelo-1x1`.
2. A player in "play" with no place is seated automatically, in player id order, when a human place frees or a form
   adds one, and only while connected (a disconnected one is seated when back).
3. The admin's `free` makes the player a spectator, so they do not take the place back at once; `seat` switches the
   player to "play" and moves them out of any other place.
4. `setForm` ignores the `player` of the places it receives (seats are the room's); a player kept in their place keeps
   their DNA pick unless the new place is locked, then the lock's DNA.
5. A human's participant plays its DNA's default preset at the **normal** reaction while its player is away (the
   world's reaction for a team with no bot); a bot is named "Quadrado (bot)", "Triângulo (bot)", "Círculo (bot)".
6. A battle's number is the scored battles + 1 at its start: a stopped battle's number goes to the next one, so the
   stored numbers have no gaps. Trainings are numbered on their own, from 1 (F3 must tell a training apart in
   `roomBattleOpen`).
7. While a battle is held, inputs are not refused (the plan's "accepted only … not held"): as in the world, each
   participant's latest intent waits for the resume and the one-shot commands are dropped, so a key let go in the
   pause does not stay down (D16, "as in the world").
8. P needs the player's participant in the arena (the world's `controls`): a player whose creep died cannot pause.
9. **Badges.** The multi-kill only for a creep seated by a player (D32 says "one player"); the others for any creep.
   The duelist's combo is a parry (or a Perfect one), a riposte, a shadow step and a backstab that kills, by one
   triangle, in that order with anything between and no time limit; it starts over after each, so a battle may have
   several. One against many is literal: with one creep per side every creep is already the last of its side, so a
   1×1×1 winner with two kills earns it. The lone winner counts in a duel too. Flawless needs every side at
   `flawlessMinPerSide` or more.
10. **Moments.** A kill names the killer (`participant`, null for a death with no killer) and the victim (`target`); a
    perfect parry the parrier and the attacker; a broken guard the breaker and the guard's owner. In tick order, then
    as emitted.
11. **RTT.** Whole ms, nearest-rank median and 95th percentile; the samples of a battle are only those received while
    it runs (not in its result time, nor in a training).
12. A training stays, with its result, until its player restarts or leaves it; if the player disconnects it goes on
    under the gambits (and ends with the room). P works in a training.
13. The admin may stop only a running battle (in the result time: `noBattle`); a start in the result time is
    `battleRunning`. A command to a closed room is `roomClosed`.
14. The admin's handover also happens at a reconnection when it was due and nobody else was connected then.
15. Room codes are looked up in any case.

**For F3:**

- **Types to move into `packages/protocol/src/room.ts`** (they are local to the server now): `ROOM_PRESETS`/`RoomPreset`,
  `RoomMode`, `Place` (`HumanPlace`, `BotPlace`), `RoomForm`, `ScoreRow` (`model.ts`); `RoomRefusal` into
  `RejectReason` (the plan's list plus `notSeated`, `unknownPlayer`, `noPlace`, `invalidForm`, `invalidName`,
  `roomClosed`); `RoomCommand`, `RoomView` (the `roomState`), `RoomPhase` (`room.ts`); `RoomFrame` (the `battleFrame`
  body) and `RoomHold` (the `battleHold` body) (`battle.ts`); `BattleSummary`, `Counters`, `ParticipantSummary`,
  `RttSummary`, `Badge`, `Moment`, `MomentKind` (`summary.ts`, F4's records too); `RoomArena` (`arenas.ts`, the
  catalog in the welcome). `RoomPlayer` (it has the token's hash), `RoomModel` and `Seat` stay the server's.
- **Wiring:** `RoomHost.connect`/`disconnect` are per player: F3 counts each player's sockets and calls them on the
  first open and the last close. `onBattleOpen(battle, trainee)` (null: everyone not training gets it), then the
  battle's `onFrame`/`onHold`; `battle.opening()` for a socket that joins mid-battle; `RoomHost.rtt(player, ms)` on
  each pong; `onChange` for `roomState`; `onFinished` (a `FinishedBattle` with the log, its hash and the summary) for
  F4; `Rooms.add` for F4's reopen. `Rooms` takes the room's battle params (`roomBattleParams` of the server's), the
  kits (`roomKits` of the sim params), `crypto.randomInt(2 ** 32)` as the seed and `crypto.randomBytes`; the server
  does not load `GEO_ROOM_PARAMS` yet.

## F3 — Network

- [x] `packages/protocol/src/room.ts`: the room's state, form, places, score, summary, badge and moment types; the
      client messages in zod, the server messages; the room's refusals in `RejectReason`; `PROTOCOL_VERSION` (P8, P19)
- [x] HTTP: `POST /api/rooms`, `POST /api/rooms/<code>/players`; tokens hashed (P9)
- [x] `/ws/room`: the upgrade routed by path; welcome, `roomState` on every change, `roomBattleOpen` and the frames
      through `diffBattleView`, `roomBattleInput`, `roomBattlePause`, `roomHold`, acks and refusals (P8)
- [x] A socket joining mid-battle watches from the view now (D21); a player in training gets only the training's frames
- [x] The ping and pong, each player's last RTT in `roomState`, samples kept per player during a battle (K-2, D27; P10)
- [x] A headless room test over real sockets: create, join three, play a battle with a disconnect and a reconnect, a
      pause, a stop, a training; the world's tests unchanged

### F3 record (2026-12-03)

**Delivered:** `packages/protocol/src/room.ts` (types and plain constants, also exported by
`@geometrix/protocol/stream`), `room-messages.ts` (the client's messages and the HTTP bodies, in zod) and
`battle-input.ts` (the battle input schema, moved out of `index.ts` so both can use it); `PROTOCOL_VERSION` **12**; the
room's refusals in `RejectReason`, with their Portuguese texts in the client's `REJECT_TEXTS`. On the server:
`room/http.ts` (`POST /api/rooms`, `POST /api/rooms/<code>/players`), `room/ws.ts` (`/ws/room`), one upgrade handler
routed by path (`ws.ts` is `noServer`), `GEO_ROOM_PARAMS` loaded by `main.ts`, `App.rooms`, and the HTTP helpers in
`http-util.ts`. Tests: `protocol/test/room.test.ts`, `room-http.test.ts`, `room-ws.test.ts` (over real sockets on a
fake clock: create, join three, a battle with an input, a second tab, a disconnect, a reconnect and a pause to its
end and result, with the stored log replaying to its hash; a stop; a training; the RTT into the summary; bad token,
unknown code, the empty-room close). `npm run check` green (3,623 tests, 127 s); `geo verify --seed 42`, `geo battle
verify` and `npm run soak` green; the world's tests unchanged; `battle`, `sim` and `junction` untouched. A smoke run
against a real `npm run server` process: a room created, a training of 99 frames in 5 s, RTT 1 ms on localhost, an
unknown upgrade path refused (400), a 70 KB message closing its socket (1009) with the server up.

**Reading** (a scratch headless run: 12 sockets, five all-bot 5 × 5 battles of hard `frontline` bots in `5x5` with the
shipped params, bytes of JSON per socket over the battle's 20–28 s): frames **21.8–26.0 KB/s**, plus **2.1–2.5 KB/s**
of `roomState` (3.4 KB each, once per ping round while RTTs move), above the 16 KB/s budget, as F2 measured. Not
optimized (F6's soak measures it; plan §10's fallback is a V1 proposal). One-off messages: welcome 18 KB (the nine
arenas' rows and two params), `roomBattleOpen` 9.6 KB, `roomResult` 4.1–4.4 KB. Server and the 12 in-process clients
together took under 1 ms of wall time per tick.

**Interpretations (to validate at V1):**

1. Messages beyond the plan's table: `roomResult` (a battle's summary to everyone at its end, again after the welcome
   to a socket that connects later; a training's to its player only), so the result table and "Última batalha" need no
   replay and `roomState` stays small. The welcome also has the params a new room starts with and `resultMs`; the room
   state has `startIssue` (why a start would be refused).
2. A summary names its arena (`BattleSummary.arena`), for the cards and "Última batalha".
3. A socket's screen is its player's training, else the room's battle while it runs or shows its result. It gets
   `roomBattleOpen` whenever that changes (`roomBattleOpen` may arrive before the `roomState` of the same change).
4. A player is connected while any of their sockets is open; inputs from any of them count.
5. RTT: a ping on connecting and then one per room every `pingMs`; the state goes out again at most once per round
   when an RTT moved (and on any other change). A socket keeps 30 unanswered pings; an older pong is ignored.
6. An ack's `tick` is the battle's for an input or P, else 0. A client message over 64 KB closes the socket.
7. A closed room is `unknownRoom` over HTTP and close code 4404 (reason `unknownRoom`) on the socket: telling a closed
   room apart ("Esta sala fechou.") needs F4's store.

**For F4 and F5** (neither should need to edit `protocol/room.ts`):

- Everything both read is there: `RoomView` and the messages (`RoomServerMessage`), `BattleSummary` and its parts,
  `RoomArena`, `ROOM_PRESETS`, `ROOM_CLOSE`, and F4's HTTP and file shapes (`CreateRoomResponse`, `JoinRoomResponse`,
  `RoomHttpError`, `RoomBattlesResponse`, `RoomBattleListing`, `RoomBattleRecord`, `RoomQuestionsResponse`,
  `RoomAnswers`, `RoomSessionFile`, `SESSION_FORMAT`); `roomAnswersRequest` in `room-messages.ts`.
- **F4:** `RoomHost.onChange` (write the model; RTTs do not fire it, but a training's start and stop do), `onFinished`,
  `onClose(reason)`: only `"empty"` closes a room for good, `"shutdown"` must leave it open to reopen (K-5).
  `new RoomHost({ ...options, model })` then `Rooms.add` reopens one; `Rooms` has no `onAdd`, and the socket channel
  attaches on a room's first connection. A reopened room has no `lastResult`: if "Última batalha" should survive a
  restart, F4 gives the host the stored one. New routes go in `room/http.ts`.
- **F5:** import values from `@geometrix/protocol/stream` and types from `@geometrix/protocol`. Answer each `ping` with
  `pong` at once. The frames are `battleFrame` with `battleId` the battle on screen; tell a training apart by the last
  `roomBattleOpen.training` (trainings are numbered apart, from 1). Drop the battle screen when `roomState` has
  neither one's training nor a battle. `REJECT_TEXTS` is keyed by reason, so `inBattle` and `unknownPlayer` read as
  the world's: the room's screens need their own texts for those two.

**Points of attention** (not changed here):

- A socket that dies with no close (a dropped tunnel) stays "connected" until TCP gives up: unanswered pings do not
  disconnect anyone. A timeout would be a new param; worth deciding before P.
- The world's `/ws` sockets have no `error` listener, so a broken frame from a client may take the server, and the
  rooms with it, down. The room's sockets have one.

## F4 — Records and the session

- [x] The room tables (`rooms`, `room_battles`, `room_battle_ticks`, `room_answers`); the model written on each change
      (P11)
- [x] A scored battle written in one transaction at its end, with its summary and hash; each stored log replays to its
      hash (K-1)
- [x] Reopening after a restart: the rooms not closed, with their score and players, nothing running (K-5, D31)
- [x] `GET /battles` and `GET /battles/<n>` (refused to a player seated in a running battle, D34); open after the room
      closes (S-5)
- [x] The session file and its route, admin only (K-3; P13); `geo battle verify --log` replays a session battle by
      battle
- [x] The questionnaire: `params/questions.txt` (a placeholder), `GET /questions`, `POST /answers` (K-4, D28)
- [x] The storage size per battle-minute of a 5 × 5 of two minutes, recorded here

### F4 record (2026-12-03)

**Delivered:** the four room tables in `persistence.ts`; `room/records.ts` (`keepRoom`: the model rewritten on each
change, a scored battle and the model it left in one transaction at its end, `closed_at` only on the empty-room
close; `reopenRooms` at start, with the last result); `room/session.ts` and the new routes in `room/http.ts`
(`GET /battles`, `/battles/<n>`, `/session`, `/questions`, `POST /answers`); `params/questions.txt` (one placeholder
line, `GEO_QUESTIONS`); `geo battle verify --log` on a session file. A closed room now reads `roomClosed` (404 on
join, the reason of close code 4404 on the socket). `protocol/room.ts`, `battle`, `sim`, `junction`,
`BATTLE_VERSION`, `SIM_VERSION` and `PROTOCOL_VERSION` (12) untouched.

**Owner's decision (2026-12-03, in the orchestrator session; spec D36, K-6, GDD 06):** a room socket that answers no
ping for 6 s is treated as disconnected. `times.pingTimeoutMs` 6000 in `params/room.json` (refused unless above
`pingMs`); `room/ws.ts` restarts a timer per socket on each pong and, when it runs out, handles the socket as closed
and terminates it, so a player with no other socket has their creep under the gambits (B-3). Tested on the fake
clock (connected at 5,999 ms, disconnected at 6,000 ms) and on a real server process (6,006 ms). The other socket
tests run with a huge timeout: they move the clock in synchronous loops, where no pong can come back.

**Verification:** `npm run check` green (3,633 tests, 136 s). Two earlier runs, with lane B loading the machine (load
7–10), each hit one 5 s timeout in a different untouched test (`cli/test/main.test.ts`, `server/test/recovery.test.ts`);
both pass alone. `geo verify --seed 42`, `geo battle verify` and `npm run soak` (port 8123) green.

**End to end** (a scratch script against a real `npm run server`): a room, a bot battle, 8 s of pongs, a restart, the
session downloaded and verified by `geo battle verify --log`, a silent socket dropped.

**Storage** (spec section 7; `room-records.test.ts`, a 5 × 5 of 149 s with ten humans each pressing keys about three
times a second for two minutes, a command on nearly every tick): 190,065 bytes of JSON (**75 KB per
battle-minute**); the database grew 308 KB (**124 KB per battle-minute**, rows and indexes, in whole pages). Three
hours of back-to-back battles at that rate are about 22 MB.

**Cost** (a scratch script on synthetic battles of 2,400 ticks with two commands each, quiet machine not
guaranteed): the write at a battle's end 6–10 ms (one of 60 took 20 ms), against the 50 ms tick; reading one battle
3 ms; reading and serializing a session of 60 such battles (20 MB) **233 ms**, which stalls the server's loop while
the admin downloads (the battle clock catches up).

**Interpretations (to validate at V1):**

1. `GET /battles/<n>` takes an optional `?token=`: it is refused (`409 inBattle`) when that player is seated in the
   running battle; with no token, or a spectator's, it answers (D34 is a courtesy among friends, not a lock). The
   battle list and the admin's session file are not refused.
2. The battle list, a battle's log and the questions need only the room's code; the session file needs the admin's
   token (also after the close); answers need a player's token and an open room (`404 roomClosed` after).
3. An answers send must have one answer per question of the file as it is then (`400 invalidRequest` otherwise);
   empty answers are fine; a new send replaces the player's. The questions file is read on each request, blank lines
   skipped, none when it is missing. The answers are stored without the questions' texts.
4. After a restart the admin's handover time counts from the restart, as does the empty-room time: a room nobody
   returns to within 10 minutes closes for good.
5. Stored rules that the running version refuses are replaced by a new room's (logged at start), so the room and its
   score survive; a battle stored under another `BATTLE_VERSION` stays listed and will not replay.
6. A reopened room sends its last stored battle as "Última batalha"; trainings number from 1 again.
7. Any pong to a ping still pending restarts the 6 s; other messages (inputs) do not. The wait starts when the
   socket connects.

**For F6 and F7:** `Store.roomBattles`/`roomBattle`/`roomAnswers` and `room/session.ts` read open and closed rooms
alike; `App.roomProblems` lists what reopening changed or skipped; the soak's clients must answer every ping.

## F5 — Client: the room and its battle

- [x] `app.tsx` and the lobby's "Modo combate" box: create a room, `?room=<code>` asking for a name once (U-1; P14;
      plan §7.1)
- [x] `room/connection.ts` and `room/store.ts`: the socket, reconnection with the token, the pong, the signals
- [x] The room screen: code and link, players and spectators with RTT and the admin's mark, places with their players
      and DNA pickers, "Jogar"/"Assistir", the score, the controls card (U-2, D25; plan §7.2, §7.5)
- [x] The admin's form: format shortcuts, sides and places, bots' DNA, preset and reaction, locks, the arena filtered
      by fit, seat and free; start, stop, clear the score, pass the role (U-3, D13; plan §7.3)
- [x] The rules panel: kit switches, wind-ups, countdown, inactivity timeout, reaction per difficulty, import and
      export a params file (D20; plan §7.3)
- [x] `battle/use-battle-keys.ts` extracted from `battle-screen.tsx`; the world's battle screen unchanged, its tests
      green (P15)
- [x] The room's battle screen: arena, kit signs, countdown, idle clock, result table, names and colors, one's RTT,
      the hold banner, the card on `H` and during the countdown; the result time then the room (U-4; plan §7.4)
- [x] "Treinar" with its two DNA pickers, restart and leave; the questionnaire form (T-1, D28; plan §7.4, §7.5)

### F5 record (2026-12-03)

**Delivered:** the combat mode in the browser (`apps/client/src/room/`): "Modo combate" in the lobby and `?room=<code>`
(the token kept per browser and slot; a `#token=…` fragment is adopted, for F6's `dev:combat`); the socket with
reconnection, pongs answered at once; the room screen, the admin's form and rules panel (params import and export);
the room's battle and training screens with the countdown's controls card, `H`, the pause banner, the result and the
way back; "Treinar" and the questionnaire. Shared with the world's battle screen: `battle/frames.ts`,
`battle/use-battle-keys.ts` (P15) and `battle/use-now.ts`; `ArenaView`'s side style gained two optional texts (idle
warning, no winner) that the world and the lab leave unset. `battle`, `sim`, `junction` and the versions untouched.

**Protocol (asked of the orchestrator, added):** `RoomHoldMessage.by` (who paused), `RoomWelcomeMessage.pauseCountdownMs`
and `RoomView.battles` (the score's "N batalhas"), with their server spots (`room/pause.ts`, `battle.ts`, `room.ts`
`view()`, `ws.ts`, `app.ts`) and tests.

**Verification:** `npm run check` green after the rebase on F4 (3,679 tests). A scratch Playwright script on a real
server (port 8091), two browsers: create and join, the form, a 3 × 3 started, paused by one and resumed, stopped; a
training restarted and left; the questionnaire sent to F4's routes; rules switched, exported and imported; a bot duel
to its result and back; a reload; an unknown code. The only console error was the unknown room's 404.
`npm run capture -- --only battle` shows the world's battle screen as before; its controls by hand are V1's to check.
The client tests cover the pure logic only: no component is rendered in them.

**Interpretations (to validate at V1):**

1. A new human place takes ■, ▲, ● in turn; a format shortcut keeps the existing human places' DNA and lock. A "✕"
   removes a place (the wireframe shows only "+ lugar" and "- lado").
2. A form edit that leaves the arena unfit moves to the catalog's first arena that fits. The admin changes a seated
   player's DNA by locking and unlocking the place, so it stays changeable.
3. "▲ corpo a corpo" and the reflect switch are disabled when the room's starting params lack their numbers (the
   shipped params have ▲ melee already); turning off a switch another needs turns that one off too, and turning the
   first back on leaves it off.
4. "Última batalha" shows every badge, unranked (rarity is F7's). "Sessão", "ver na sessão" and the closed room's
   "Ver a sessão" are F7's: a closed room only says "Esta sala fechou."
5. The controls card is over the lower part of the arena during the countdown and scrolls there; `H` shows or hides
   it later. Spectators read "H mostra os controles" without the `P` hint.
6. The card's lines follow the next battle's kit switches. "Copiar link" falls back to a prompt without clipboard
   access. The room's battle always draws on ticks (no network panel).

**For F6 and F7:** the soak's and `dev:combat`'s entry is `?room=<code>&slot=<n>#token=<t>`; the questionnaire keeps
what was typed only while the page is open.

## F6 — Harness and the owner's tools

- [x] `npm run soak:room`: 2 rooms, 8 players and 4 spectators each, 20 battles; late ticks, CPU per room, bytes per
      socket per second in a 5 × 5; report in `runs/soak-room-<id>/`, recorded here (P18)
- [x] `npm run dev:combat -- --clients 3` (`--no-build`, `--no-open`, `--room-params`); in `CLAUDE.md`'s commands
- [x] `npm run capture` scenes for the room and the room's battle; the overview's screenshots if the owner wants them
- [x] The PLAYTEST V1 group (spec §8 without the session screen), as scenarios with stop conditions
- [x] `npm run check`, `npm run soak`, `geo verify --seed 42`, `geo battle verify` green; the dashboard (its Now is the
      orchestrator's in this wave)
- [x] **Checkpoint V1:** the owner's session with `dev:combat` (P17), 2026-12-03

### F6 record (2026-12-03)

**Delivered:** `npm run soak:room` (`soak-room.ts`, `soak-room-client.ts`, `soak-room-main.ts`, and
`soak-room-server.ts`: `main.ts`'s server with the measuring on an IPC channel, nothing in the server changed);
`npm run dev:combat` (`dev-combat*.ts`; its launcher shared with `dev:multi` in `dev-launch.ts`), which also prints
the command that restarts the server with the same room and the one that downloads and verifies the session (until F7
there is no button for it); the `room` and `room-battle` capture scenes; the PLAYTEST V1 groups. `battle`, `sim`,
`junction`, `client`, `protocol` and the versions untouched. No screenshot copied to `docs/img/` (the owner's call).

**Owner's request (2026-12-03, relayed by the orchestrator):** the soak's default cut to about 10 minutes at most.
The default is now 4 battles per room, two of them 5×5; the plan's 20 per room is `--battles 20` and **was not run
to the end in this phase** (the first run of it was stopped).

**Room soak** (default run, quiet machine of 16 threads, 390 s of wall time; 2 rooms at once, 8 players with random
inputs and 4 spectators each, 8 battles, 705 battle-seconds):

| Reading | Result |
|---|---|
| Late ticks (run when the next was already due) | **0 of 14,106**; lateness median 0.9 ms, p99 2.0 ms, max 14.1 ms; event loop delay max 22 ms |
| Server CPU | 21.2 s over 389 s: 5.5% of one core, **2.7% per room** |
| Server memory, database | 159 MB max; 2.8 MB at the end |
| Sockets dropped, refused inputs | none; 1 (`noBattle`, a key after the end) |
| Sessions downloaded and replayed | 8 of 8 battles reach their hash |

| Format | Frames per socket, mean / worst battle | Peak second | `roomState` |
|---|---|---|---|
| 1×1 | 7.7 / 7.7 KB/s | 12.4 KB | 1.5 KB/s |
| 3×3 | 19.9 / 19.9 KB/s | 31.4 KB | 1.6 KB/s |
| 3×3×3 | 25.2 / 26.1 KB/s | 42.1 KB | 1.7 KB/s |
| **5×5** | **31.2 / 33.2 KB/s** | 48.0 KB | 1.8 KB/s |

**The bandwidth criterion fails:** a 5×5's frames are about twice the 16 KB/s budget (spec §7), above F2's and F3's
readings of all-bot battles (16–26 KB/s). The 3×3 and the 3×3×3 are over it too. Plan §10's fallback (frames to
spectators at half rate) is not implemented: it is V1's question.

**Verification:** `npm run check` green (3,706 tests, 107 s); `geo verify --seed 42`, `geo battle verify` and
`npm run soak` (port 8133) green; `npm run capture -- --only room,room-battle` gave its 7 screenshots; `dev:combat`
and `dev:multi` smoke-run without a browser.

**Interpretations (to validate):**

1. A late tick is one run 50 ms or more after it was due, timed in the server from each battle's opening to each of
   its frames.
2. Bytes are the messages' JSON (no WebSocket framing), KB of 1,024, one reading per socket per battle from its
   opening to its result. The soak's exit code does not fail on the budget; the report says OVER.
3. The soak's forms put humans in all but two places, at most 8 (one in the 1×1 and the 1×1×1), spread over the
   sides; the other places are hard bots with their DNA's preset. Each player presses a random key every 200–400 ms.
4. CPU per room is the server process's CPU over the battles' wall time, divided by the rooms; the session downloads
   come after the reading.
5. `dev:combat` starts everyone as a spectator.

**Seen in the captures, for V1:** at a battle's start the same side's creeps are adjacent in a column, and their
names and HP bars overlap; the room's events use the world's words ("um jogador domina Bia").

### V1 record (2026-12-03): the owner's session

Played with `dev:combat` (port 8097, a scratch database), then the owner's own `npm run server`. Seven scored
battles in the first room (1×1, 3×3, 5×5, 3×3×3, 5×5×5), downloaded and verified: every battle reaches its hash.
Nothing below was implemented in this phase.

| Group | The owner's findings |
|---|---|
| A — first battle | Building it: fine. **The result is abrupt:** from the arena to a screen of text with no transition; it could be drawn over the match's last state, after a transition saying who won, to release the tension |
| B — learning | **The card is drawn too small to read** and could be friendlier; **H should pause the training**. The owner did not stop to read it because it was not inviting, and expects others will not read it unless it is right in front of them with time to read |
| C — formats | No preset felt wrong in size; watching was easy to follow. **The top zone of some three-side arenas is better:** it spawns farther away and flanks the other two while they fight. The square is worth picking: in the large arena the charge repositions it, and with teamwork it has its place (micro-stun, high melee and charge damage); a charge into a full-HP circle's back is a one-hit knockout |
| D — running it | **"Passar admin para:" was not found**: it is a well-hidden select. The terminal was needed only to download and verify the session. The rules panel and params file: "acredito que sim". The owner suggested a disconnected creep should fight by the gambits: it already does (D22; checked headless against a real server during the session: control to the gambits and the creep moving within 3 s) |
| D2 — lobby | Opening a second tab of one browser needs a hand-written `?slot=2` (acceptable: it eases local testing); a private window on the room's link asks for the name. **The setup should be the owner running the server and creating the room from the lobby**, each human typing a name |
| E — world keys | The world's battle screen keys: normal |

**Asked for as the next fix:** "Todos humanos" and "Todos bots" buttons (D39). The agent recommended a short fix
branch after V1 and before F7, for these buttons and groups A, B and D's findings.

**Decisions (group F):** (1) three-side zones drawn at random each battle (D37); (2) compression on the room's socket
(D38); (3) the square's back charge stays; (4) a dead player cannot pause and a disconnected creep plays at normal
reaction: confirmed; (5) the questionnaire's questions are P's; (6) **the session's screens (F7) come before P** (D30).
The owner also proposed a **capture-the-flag** experiment next to the session screens (GDD 06; **scope warning:** a
battle package change with its version, and team tactics for the bots) and, for P, **voice** if viable or a **simple
chat** (GDD 08); after the agent's recommendation, **capture the flag waits until after P** and **the first playtest
uses Discord**. "What is missing before the friends" got no other item.

**Compression, measured for D38** (offline, the seven V1 battles replayed, frames through one Node raw-deflate stream
with context kept, level 6, flushed per frame):

| Format | Frames, JSON | Compressed |
|---|---|---|
| 1×1 | 3.2 KB/s | 0.4 KB/s |
| 3×3 | 13.9 KB/s | 1.0 KB/s |
| 5×5 | 21.8 KB/s | 1.5 KB/s |
| 3×3×3 | 18.9 KB/s | 1.3 KB/s |
| 5×5×5 (three battles) | 24.5–29.6 KB/s | 1.6–1.9 KB/s |

Not measured: the server's CPU compressing for 12 sockets (`ws` compresses per socket), its memory per socket, and
the tunnel.

**Seen during the session:**

- The first room's "Admin" player connected and left 36 s after the server started, never played, and the role passed
  to "Jogador 2"; slot 1 later asked for a name. The cause is not established (the tab links were pasted in a chat;
  the client removes the token from the address bar, so a copied address has none).
- Not exercised by the owner: importing a params file and sending the questionnaire (neither is in the databases).
- Group D2 was only partly answered: a tab of the first room reconnected to the restarted server (the database), and
  no battle was played in the room created from the lobby, so the owner did not watch a closed window's creep fight.

## F6b — The V1 fixes (before F7: agent's recommendation, owner's order at V1)

From the V1 record and the spec's D37–D39. One short phase; its check folds into V2 (no checkpoint of its own).

- [x] "Todos humanos" and "Todos bots" in the admin's form; "Todos bots" keeps seated humans and turns only the open
      human places into bots (D39)
- [x] Three-side zones drawn at random each battle: the room draws which side gets which zone when it builds the
      setup (the setup and the log carry the result, so replays are unchanged; no battle package change); a sweep or
      test showing no zone is fixed to a side (D37)
- [x] permessage-deflate on `/ws/room` (D38): the default soak:room again, recording bytes per socket and CPU per room
      with compression next to F6's readings; the world's `/ws` unchanged
- [x] The result: a transition that announces the winner, then the result drawn over the arena's last state instead
      of a plain table (V1 group A)
- [x] The controls card: large enough to read, inviting, in front of a newcomer with time to read it; **H** pauses
      the training (V1 group B)
- [x] "Passar admin para:" easy to find (V1 group D)
- [x] Before coding the result and the card: their wireframes (plan §7 style) to the owner for an OK (D40–D43)
- [x] A PLAYTEST note for V2 to check these fixes; `npm run check`, `npm run soak`, `geo battle verify` green

### F6b record (2026-12-03)

**Delivered:** "Todos humanos" and "Todos bots" (`allHumans`, `allBots` in `room/form.ts`); the three-side zones
drawn by the room (`drawZones` in `room/arenas.ts`, called by `setupOf`): the zones the battle uses are renamed in
the setup's arena rows from a hash of the battle's seed, so the setup and the log carry the draw; permessage-deflate
on `/ws/room`; the result over the arena's last state (the verdict for 2 s, then the table; `resultMs` 8,000); the
large controls card (`room/controls-card.tsx`, `room/card-seen.ts`); trainings that start paused and pause at once
(`RoomPause`'s instant pause); "tornar admin" in "Na sala". Owner's decisions on the wireframes: D40–D43.
`packages/` untouched: `BATTLE_VERSION`, `SIM_VERSION` and `PROTOCOL_VERSION` (12) as before.

**Zones:** over 600 seeds each side gets each zone within a third of an even share, in the three three-side arenas
(and with four sides in the 5×5×5), and all six orders come up (`room-arenas.test.ts`, `room-model.test.ts`).

**Room soak with compression** (the default run, quiet machine of 16 threads, 445 s measured; 24 of 24 sockets
agreed on it; `soak:room` now reads each socket's TCP bytes, so "wire" is everything received during a battle,
roomState, pings and framing included, and the budget is judged on it):

| Reading | F6 (no compression) | F6b |
|---|---|---|
| 5×5 per socket, mean / worst battle | 31.2 / 33.2 KB/s (frames, JSON) | **2.4 / 2.6 KB/s** (wire); JSON frames 29.2 / 31.8 |
| 3×3×3 | 25.2 / 26.1 | 2.0 / 2.2 |
| 3×3 | 19.9 / 19.9 | 1.7 / 1.8 |
| 1×1 | 7.7 / 7.7 | 0.6 / 0.7 |
| Server CPU per room (12 sockets) | 2.7% of a core | **7.0% of a core** |
| Late ticks | 0 of 14,106 | **0 of 14,280** |
| Tick lateness median / p99 / max | 0.9 / 2.0 / 14.1 ms | 0.9 / 1.9 / 9.8 ms |
| Event loop delay max, server memory max | 22 ms, 159 MB | 20 ms, 166 MB |

**The bandwidth criterion is met** (16 KB/s). Compression costs about 4 points of a core per room of 12 sockets; the
two runs' battles are not the same ones. Not measured: the tunnel (P).

**The first room's admin who left at V1:** not chased and not established. The route code shows nothing that would
drop a connected player: a link copied from the address bar has no token, and in the same browser and slot it opens
as the stored player. No change made.

**Verification:** `npm run check` green (3,717 tests, 124 s; its first run had one world recovery test over
Vitest's 5 s limit, green alone and on the second full run); `geo verify --seed 42`, `geo battle verify` and
`npm run soak` (port 8142) green; `npm run capture -- --only room,room-battle` gave 10 screenshots, with the new
`room-card`, `room-verdict` and `room-training-card`.

**Interpretations (to validate at V2):**

1. Only the zones in use are drawn among the sides: three sides in the 5×5×5 never get its fourth zone. `geo battle
   sweep --room` builds its own setups, so it still reads each zone as drawn in the file.
2. The 2 s of the verdict alone is a client constant (`ANNOUNCE_MS`); the whole result time is the param.
3. A training's card is up exactly while it is paused, so P brings it up too; a restarted training starts paused;
   a P during the resume's countdown pauses again.
4. The first-visit card is remembered per browser (not per room or slot) once closed; entering during a battle, it
   comes up back in the room.
5. In a room battle the large card covers the middle of the arena for the 3 s countdown (seen in the captures: it can
   hide one's own creep); H closes it.
6. "Todos bots" gives each bot the place's DNA, its default preset and the normal difficulty.

## F7 — The session's screens (before P: owner, V1)

- [x] The session screen from the room and from `?room=<code>&session`: cards with format, players, winner,
      duration and badges, ordered by the rarest badge then newest (S-1, D32, D34; plan §7.6)
- [x] Covers: each log replayed lazily to its cover tick and drawn small (D34)
- [x] The hover preview at `previewSpeed` inside the cover; the 300 ms target measured and recorded (S-2)
- [x] The replay player: play, pause, speeds, the timeline with the moments, the list jumping with the lead-in, the
      result table, the hash checked (S-3, S-4, D33; plan §7.7)
- [x] The read-only session after the room closes (S-5)
- [x] The PLAYTEST V2 group
- [x] **Checkpoint V2:** the owner goes through a V1 session's screens (P17), played 2026-12-03

### F7 record (2026-12-03)

**Delivered:** the session's screens in `apps/client/src/room/session/`: the card list (the standouts first, the
rarest badge first, then the others, newest first), reached from the room ("Sessão", "ver na sessão" with the last
battle's rarest badge), from `?room=<code>&session[&battle=<n>]` and from a closed room ("Ver a sessão"); covers
replayed in the browser to the cover tick, a battle at a time in idle time; the hover preview; the replay player
(play and Space, ×1 ×2 ×4 ×8, the timeline with the moments' marks, the list jumping 3 s before each, "Na arena",
the result table, "replay confere ✓"); the read-only session; the admin's download. `packages/` and the server
untouched: `BATTLE_VERSION`, `SIM_VERSION` and `PROTOCOL_VERSION` (12) as before.

**Owner's decision (2026-12-03, before coding; spec D44, S-6, GDD 06):** when a battle starts, only who plays in it
is taken from the session screen to it (and is in the room after it); anyone else stays, with "Batalha em andamento"
**[ assistir ]**.

**Verification:** `npm run check` green (3,734 tests, 115 s); `geo battle verify` green. A scratch Playwright script
on a real server (port 8141) over a copy of V1's database: all 7 battles reach their stored hash in the browser; the
admin's download of the closed room's session passes `geo battle verify --log` (7 of 7); D44 with three tabs (the
seated player taken, the spectator kept and then watching); a closed room read with and without a token (the only
console error: the refused join's 404). No component is rendered in the client's tests (pure logic only).

**Timings** (this machine, quiet):

| Reading | Result |
|---|---|
| Hover → first preview frame, browser, the log already fetched for its cover | 4–6 ms |
| A hover right after a reload, wall time from the script (hover included) | 160–183 ms (target 300) |
| The client test on a 5 × 5 (parse, create, tick 0) | under 1 ms |
| V1's 7 covers on screen, from opening the page | 0.5 s |
| Replay to the cover tick in Node, per V1 battle (1×1 to 5×5×5) | 5–99 ms |
| Dragging to the end of the longest V1 battle (1,168 ticks), hash included | 131 ms |

Covers are not too slow here: plan §10's fallback (the view at the cover tick in the summary) is not proposed.

**Interpretations (to validate at V2):**

1. A badge's rarity is the share of the session's battles with a badge of its kind; ties go to the newest. A card's
   badges are rarest first; a bot is "▲ bot" there too.
2. The cover is the view before the last kill's tick is stepped (the victim still up), with no HUD; on arenas wider
   than 24 cells it draws the creeps larger. Without a kill, the last tick.
3. The preview starts at tick 0 (countdown included), shows the attack's marks without their texts, and stays on the
   last state while the mouse stays.
4. The player starts playing at ×1; a jump (list or mark) plays from there. At the end the arena stays 2 s (as the
   live verdict's) before the table takes its place.
5. Moments' texts beyond the wireframe's: "kill pelas costas · … derruba …", mark "b costas", "kill · ● caiu" for a
   death with no killer; a bot is "bot" with its glyph. Marks of one tick share one; close ones stack in up to three
   rows.
6. A closed room has no arena catalog: the player shows the arena's name ("tres-3x3x3"). It says nobody's admin, so
   whoever kept a token there gets "Baixar sessão" and the server refuses all but the admin's. An open room's session
   link without a token is read-only too, with "← Sala" leading to the name's form.
7. A card shows its duration once its cover (the log with the tick rate) is in, or right away while in the room.

### V2 record (2026-12-03)

Played by the owner in this phase's session, over a copy of V1's database and then over rooms made there (port 8141),
in groups V2-A to V2-D of [PLAYTEST](../../PLAYTEST.md) and V2-E to V2-O on what was being fixed. The lane was not to
implement the findings; at V2-D the owner asked for them **now, here**, and the phase grew by D45–D56. The owner
closed V2 after V2-O.

| Group | What the owner found | What was done |
|---|---|---|
| A | The card and the paused training are fine; resuming a training's opening pause took longer than 3 s, stuck on "3" (two countdowns, 6 s) | D46: one countdown |
| B | Admin tools found; the card over the arena at a room battle's countdown is noise (training: fine); the end is great; three sides are more balanced; the watcher stayed on the session as wanted; nothing choppier | D47: no card at a room battle's countdown |
| C | The session is good; the replay's moments lack the sides' colors and the target, wrap badly, and should light up as the replay passes them | D45 |
| D | Jumps land well; picking a moment lit an earlier one; marks want colors and a hover card; the table wants ordering, the time of each fall and details | D48, D49 |
| E | Good; the result wants longer and a way out; the arena hangs from the corner | D50, D51 |
| F | 45 s; the score's headers are misaligned; players' shapes missing on cards; the lobby should list rooms | D50, D52, D53 |
| G, H | A room wants a name and address, collisions handled; bots want names of their own, humans told apart | D54, D55 |
| I | Keep saying "bot"; the glowing name is ugly, a faint light behind the shape instead | D55 as it is |
| J | The light is good; the cards of crowded battles do not read | Sides in columns, a participant to a line (plan §7.6) |
| K | The cards read; a crowded replay grows inner scrollbars | "Na arena" and the table drawn tight, only the moments scroll |
| L | "Um contra todos" on a bot that lost: unclear. After the explanation: rename and explain, no 1×1×1 gift, points per badge, sides' colors, a rewarding presentation | D56 |
| M, N, O | A podium of single badges is not it: rank each one's sum; points and colors are good; bots enter, marked | D56 as it is; **closed** |

**F6b's items:** only the zones in use drawn: accepted (three sides "more balanced"). The large card over a room
battle's countdown: rejected (D47). P bringing the card in training and the first-visit flag per browser: nothing
raised.

**Superseded from the F7 record:** interpretation 1 (rarity orders the standouts: now points, D56) and the bot's name
in interpretation 5.

**Changed outside the client:** the server (the training's resume, the result's exit, the lobby's list, named rooms,
bots' names, the badges' threshold and the session's badge params), `packages/protocol` (**`PROTOCOL_VERSION` 13**:
the room's title) and `params/room.json` (`times.resultMs` 45,000; `badges.oneAgainstManyMinPerSide` and
`badges.scores`). `packages/battle` and `packages/sim` untouched. The room soak waits up to 2 min for "back to the
room", for the longer result.

**Verification at the close:** `npm run check` green (183 files, 3,751 tests); `geo battle verify` green;
`npm run soak:room -- --battles 2` OK (4 battles, both sessions replay to every hash, 0 late ticks of 7,480, server
CPU 5.0% of a core per room, 5 × 5 wire worst 2.7 KB/s a socket). The hover preview's timing was not measured again
(its code did not change).

**Interpretations left to P:**

1. A room's name is optional (without one, a random code); a room cannot be renamed; a closed room with no battle is
   not listed.
2. Bots' names do not skip a human's name.
3. The light behind a human's shape is not on the events log nor on the verdict's sentence.
4. Points are computed in the client from the params the session is listed with, so an old session is scored by
   today's values; its stored badges and bot names stay as recorded.
5. A bot is one on the podium across battles by its name; a flawless side's points go to each of its creeps; equals
   go by the best badge, then a player before a bot.
6. A training reloaded mid-way has no hover cards in its result; dragging the timeline drops the picked moment.
7. Whoever opens the site sees every room's name and address (D53): what P shares is the tunnel's URL.

