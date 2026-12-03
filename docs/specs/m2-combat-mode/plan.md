# M2 plan — The combat mode

**Status:** Draft · **Date:** 2026-12-03
**Spec:** [spec.md](spec.md) · **ADRs:** [0011](../../adr/0011-combat-rooms.md) (combat rooms),
[0008](../../adr/0008-battle-package.md) (the battle package), [0004](../../adr/0004-persistence-sqlite-command-log.md)
(SQLite and the command log), [0005](../../adr/0005-mvp-deploy-vps-websocket.md) (one server, a tunnel),
[0009](../../adr/0009-prediction-in-the-lab.md) (prediction, `Proposed`, unchanged)

The decisions that need the owner's OK are marked **(P*n*)** and listed in §11. ADR-0011 left three things to this
plan: where the room host lives (P1), what is extracted from the lab host and the world's battle screen (P2, P3, P15)
and the exact messages (P8–P10).

## 1. What the code does today and what changes

| Today (`PROTOCOL_VERSION` 11, `BATTLE_VERSION` 15, `SIM_VERSION` 15) | In slice V |
|---|---|
| The server hosts worlds only (`Worlds`, `WorldHost`); a battle runs on it only through the junction | It also hosts **rooms** (`apps/server/src/room/`), each stepping its battles with the battle package directly (ADR-0011, P1) |
| A real-time battle on the server is the junction's, ticked by `BattleClock` through `WorldHost.realtimeTick` | A room's battle is ticked by the same `BattleClock` through the room (P2) |
| The humans' pause lives in `holds.ts`, bound to `WorldHost` and to the sim's `battle.hold` params | The room's own pause, the same states without the opening hold (P3) |
| The lab's arenas have an open ring (the exit) | Six closed room arenas in `params/arenas/room/`, and the lab's three closed at load (P5) |
| `params/battle.json` is the only battle params source; the world's inactivity clock is 15 s | `params/room.json` holds the room's operating values, thresholds and its overrides of the battle params (30 s inactivity, D35; P6) |
| One WebSocket path (`/ws`), world players only | A second path, `/ws/room`, with the room's messages (P8) |
| The world's battle frames go to its screens as `battleOpen` + `battleFrame` deltas | A room's battle opens with `roomBattleOpen` and reuses `battleFrame` and `diffBattleView` (P8) |
| No RTT measured on the server | An application ping every 2 s per room socket (P10) |
| SQLite holds worlds, their battles and battle ticks | Plus rooms, their battles, battle ticks and questionnaire answers (P11) |
| Battle counters live only in the CLI (`kit-uses.ts`) | Each room battle gets a summary (counters, kills, RTT, badges, moments) at its end (P12) |
| `geo battle verify --log` replays one lab log | It also takes a downloaded session and replays each battle (P13) |
| The client has the lobby, the game and the replay | Plus the room (`?room=<code>`) and the session screens (`?room=<code>&session`) (P14) |
| `battle-screen.tsx` mixes the world's roster and domination with the keyboard, glides and pause | The keyboard, glide and pause wiring moves to a hook both battle screens use (P15) |

## 2. Where each thing lives

```text
params/
  room.json                 new: the room's times, thresholds, battle overrides (P6)
  arenas/room/              new: duelo-1x1, 3x3, 5x5, tres-1x1x1, tres-3x3x3, tres-5x5x5 (P5)
packages/protocol/src/
  room.ts                   new: the room's state, form, places, score, summary, badges, moments; the room's client
                            and server messages (zod for the client's); the session file's shape (P8, P13)
  stream.ts                 PROTOCOL_VERSION (P19)
apps/server/src/room/
  arenas.ts                 the arena catalog: the room files, the lab's three closed by closeRing (P5)
  params.ts                 room.json's schema and parser; roomBattleParams (P6)
  model.ts                  pure: players, admin and handover, modes, places, the form, DNA picks, locks, the score,
                            the start's refusals, the setup from the form (V-1..V-7, D13–D15, D19; P4, P7)
  battle.ts                 a running battle: state, log, BattleClock, control by connection, events kept for the
                            summary, the pause (P2, P3, P4)
  pause.ts                  the humans' pause: pausing, paused, resuming (P3)
  summary.ts                pure: the counters, kills, badges and moments from the battle's events (D19, D26, D32, D33; P12)
  room.ts                   RoomHost: the model + the running battle + training + the result time + persistence
  rooms.ts                  the rooms by code: create, find, reopen after a restart, close when empty (V-8, K-5)
  ws.ts                     /ws/room: the socket's messages, the frames, the ping (P8, P10)
  http.ts                   /api/rooms…: create, join, session, battle log, questionnaire (P9, P13)
apps/server/src/
  persistence.ts            the room tables (P11)
  app.ts, main.ts, config.ts   rooms next to worlds; GEO_ROOM_PARAMS; the upgrade routed by path
  dev-combat.ts, dev-combat-main.ts   new: npm run dev:combat (P18)
  soak-room.ts, soak-room-main.ts     new: npm run soak:room (P18)
apps/cli/src/
  battle-verify.ts          a session file replays battle by battle (P13)
  battle.ts, sweep.ts       --room: the arena presets at their formats (P18)
apps/client/src/
  app.tsx, lobby.tsx        the combat mode's entry and its URL (U-1; P14)
  battle/use-battle-keys.ts new: the keyboard, glides and pause wiring, extracted from battle-screen.tsx (P15)
  room/                     new: connection, store, room screen, admin form, rules panel, places, score, controls
                            card, training, questionnaire, the room's battle screen (U-2..U-4)
  room/session/             new: the session screen, cards, covers, hover preview, replay player, moments (S-1..S-5)
docs/
  PLAYTEST.md               the V1 group (and V2, P17)
```

## 3. The room's params and arenas (P5, P6)

**`params/room.json`**, parsed by `room/params.ts` with a schema like `params.ts`'s (every number an integer, unknown
keys refused), loaded from `GEO_ROOM_PARAMS` (default `params/room.json`):

```json
{
  "battle": { "inactivity": { "timeoutMs": 30000 } },
  "pause": { "countdownMs": 3000 },
  "times": { "adminHandoverMs": 60000, "emptyRoomMs": 600000, "resultMs": 5000, "pingMs": 2000 },
  "badges": { "multiKill": 3, "loneWinnerHpPermille": 250, "flawlessMinPerSide": 2, "oneAgainstManyKills": 2 },
  "session": { "momentLeadInMs": 3000, "previewSpeed": 8 }
}
```

- `battle` is a **partial override** applied over the server's battle params (`GEO_BATTLE_PARAMS`), then validated
  whole by `parseBattleParams`: `roomBattleParams(base, room)`. Only the inactivity clock today (D35); any other
  default the room wants differs from the world's goes there.
- `pause.countdownMs` is the room's copy of the sim's `battle.hold.countdownMs` (3 s): the room has no sim params.
- The DNAs' max HP come from the server's sim params (`kitsOf`, as the lab's `LAB_KITS`); every participant has an
  empty carry and the DNA's capacity (D18).

**The arenas.** Six new files in `params/arenas/room/`, drawn closed (rock on the whole outer ring), with the spawn
zones a quarter of the way in, facing the center, and a few rocks for cover (D17, sizes in spec §6):

| File | Size | Zones | Formats it fits |
|---|---|---|---|
| `duelo-1x1.txt` | 25 × 17 | 2 × 1+ cells | 2 sides, 1 per side |
| `3x3.txt` | 37 × 23 | 2 × 3+ | 2 sides, up to 3 |
| `5x5.txt` | 45 × 29 | 2 × 5+ | 2 sides, up to 5 |
| `tres-1x1x1.txt` | 29 × 29 | 3 × 1+ | 3 sides, 1 |
| `tres-3x3x3.txt` | 41 × 41 | 3 × 3+ | 3 sides, up to 3 |
| `tres-5x5x5.txt` | 51 × 51 | **4** × 5+ | 3 or 4 sides, up to 5 |

The lab's `aberta`, `pedras` and `corredor` are closed at load by `closeRing(rows)` (every ring cell becomes `#`), not
copied, so a lab edit reaches the room (P5). `room/arenas.ts` builds the **catalog** once at start: per arena its name,
label, size, zone count, the smallest zone (the most places a side may have) and the rows; the client gets it in the
room's welcome and never imports arena files. An arena **fits** a form when it has at least as many zones as sides and
each zone at least as many cells as its side's places (V-7). A format shortcut is `{ sides, perSide, arena }`; six of
them, one per file, in the client (they are UI, not params).

**Flee in a closed arena.** `flee` aims at the ring's exit cells (`actions.ts`); a closed arena has none, so `towards`
finds no goal, the action returns null and the gambit passes to the next rule: a bot low on HP fights on. A battle
test pins it (F1). The `carrier` preset (`always → flee`) would do nothing: the room does not offer it (P7).

## 4. The room on the server (P1, P4, P7)

### The model (`room/model.ts`, pure)

```ts
type RoomPlayer = { id: number; name: string; tokenHash: string; mode: "play" | "watch";
                    connected: boolean; connectedSince: number | null; disconnectedAt: number | null };
type Place = { kind: "human"; player: number | null; dna: Dna; locked: boolean }
           | { kind: "bot"; dna: Dna; preset: RoomPreset; reaction: Reaction };
type RoomForm = { sides: Place[][]; arena: string };
type ScoreRow = { player: number; battles: number; wins: number; kills: number; deaths: number };
type RoomModel = { code: string; admin: number; players: RoomPlayer[]; nextPlayer: number;
                   form: RoomForm; params: BattleParams; score: ScoreRow[]; battles: number };
```

Plain functions, each returning the new model or a refusal (`RoomRefusal`, §6), with the time passed in, so the room
flows are tested with no sockets and a fake clock (§7 "room flows"):

- `join`, `reconnect`, `disconnect` (V-2, V-3); `handover(model, now)`: an admin disconnected longer than
  `adminHandoverMs` passes the role to the connected player with the oldest `connectedSince` (V-4).
- `setMode`: "play" seats the player in the first free human place, in side then place order, or leaves them waiting;
  "watch" frees their place for the next battle (V-5, D14).
- `pickDna` for one's own unlocked place (D15); admin: `setForm` keeps every seated player whose (side, place) still
  exists and is still human (V-6), `seat`, `free`, `lock`, `setParams` (an imported file goes through
  `parseBattleParams`, D20), `clearScore`, `passAdmin`.
- `startIssue(model, running)`: a human place empty, a battle running, an arena that does not fit (V-7).
- `setupOf(model, seed, kits)`: the `BattleSetup`. Each side's places in order; a human place is a participant named
  after its player with its DNA's **default preset** (its gambits while disconnected, D22); a bot is named
  `"<DNA label> (bot)"` with its preset and reaction (D7). Full HP, empty carry (B-1). The seed comes from
  `crypto.randomInt` and is stored in the setup.
- `scoreAfter(model, seats, ended)`: D19 from the `ended` event and the kills of §5.

**Bots (P7).** A bot's difficulty is the battle's `reaction` (easy, normal, hard), whose timing is in
`params.ai.<reaction>` and is shown in the rules panel (D20). Its preset is one of `frontline`, `marksman`,
`skirmisher`, defaulting to its DNA's (`DEFAULT_PRESETS`).

### A running battle (`room/battle.ts`; P2, P4)

`RoomBattle` holds the `BattleState`, its `BattleLog`, the **seats** (participant id → player id, or null for a bot),
the `BattleSent` base for the frames, the events kept for the summary, and implements `RealtimeTicking` for a
`BattleClock` (tick 50 ms, catch-up `maxCatchUpBattleTicks`), as the junction's real-time battles do:

- Each tick it steps `stepLogged` with the commands that arrived since the previous one, in arrival order: first its
  own `control` commands, then the players' inputs. ADR-0011 rule 6: only commands reach the battle.
- **Control (P4).** Participants are created under their gambits. On tick 0 the room sends `control: human` for each
  seat whose player is connected; a disconnect sends `control: gambits`, a reconnect `control: human` (B-3, D22). The
  controller changes are in the log, so the replay matches.
- **Inputs.** A `roomBattleInput` is accepted only from the player seated on that participant, while the battle runs
  and is not held; the server checks the participant id (`notYourParticipant`) as the world's does.
- **The pause (`room/pause.ts`, P3).** The same machine as `holds.ts` without the opening hold: `running ─P→ pausing
  ─countdown→ paused ─P, or no seated human connected→ resuming ─countdown→ running`. P is accepted from a seated player
  of the battle (`notControlling` otherwise, `countingDown` during a countdown). While held, the clock stops (the
  `BattleClock` is stopped and restarted, so time held is not owed).
- **The end.** On `ended`, the room computes the summary (§5), updates the score, writes the battle (§6), sends the last
  frame and, after `resultMs`, goes back to waiting (B-4, D23). A stop by the admin drops the battle with nothing
  written (B-5).

### Training (P16)

A `Training` is a `RoomBattle` with one human seat and one easy bot, in `duelo-1x1`, owned by one player, whose
frames go only to that player's sockets and which never touches the score or the database (T-1, T-3). The player may
restart or leave it; it is refused while they are seated in a running battle; starting a battle with them seated ends
it (T-2). Its params are the room's.

### Rooms (`room/rooms.ts`)

The rooms by code, in memory. A code is 12 characters of Crockford base32 from `crypto.randomBytes` (60 bits; P9). A
room with nobody connected for `emptyRoomMs` closes: its running battle and trainings stop, its row gets `closed_at`,
and it stays readable through the session's link (V-8, D31, S-5). After a restart, `reopenAll()` reopens each room
whose row is not closed, from its stored model, with every player disconnected and nothing running (K-5); the
empty-room clock starts then.

## 5. The summary, badges and moments (`room/summary.ts`; P12)

Computed once at a battle's end from its seats and the events of every tick (kept during the battle; a 5 × 5 of two
minutes is a few thousand events). It is pure and tested against hand-built event lists.

- **Per participant:** hits and damage dealt (`hit.by`), damage taken (`hit.target`), kills (`died.by`), deaths
  (`died`), dodges, strikes, charges, guards, fans, parries, perfect parries, ripostes, shadow steps, backstabs (`hit`
  with `backstab`), as the CLI's `kit-uses.ts` maps them. The §7 criterion checks each counter against the events'
  count in the stored log's replay.
- **Kills for the score (D19):** a `died` whose `by` is a participant seated by a player counts for that player; a
  bot's kills and deaths are nobody's.
- **RTT per player** during the battle: median and 95th percentile of the pings received while it ran (P10).
- **Badges (D32)**, thresholds from `room.json`: `multiKill` (with the count: triple, quadra, penta…), `loneWinner`,
  `flawless`, `duelistCombo` (one triangle's parry, riposte, shadow step and backstab, in that order, the backstab
  killing), `oneAgainstMany`. Each names its participant and the tick. The session screen orders by the rarest
  badge first: rarity is the share of the session's battles with that badge, computed when the session is listed.
- **Moments (D33):** each kill, a multi-kill's last kill, the duelist's combo, a perfect parry, a guard broken, a
  backstab that kills; each `{ kind, tick, participant }`. The **cover tick** is the last kill's (D34), or the last
  tick for a battle with no kill.

## 6. Network, persistence and the CLI (P8–P13)

### Joining (P9)

| Route | What |
|---|---|
| `POST /api/rooms` `{ name }` | Creates a room; the creator is its admin. → `{ code, token }` |
| `POST /api/rooms/<code>/players` `{ name }` | Joins as a spectator (V-2). → `{ token }`; `404` for an unknown or closed code |
| `GET /api/rooms/<code>/session?token=…` | The session file (admin only; K-3, P13) |
| `GET /api/rooms/<code>/battles` | The session's battle summaries (the session screen; open while the room exists and after it closes, S-5) |
| `GET /api/rooms/<code>/battles/<n>` | One battle's log (the replay player; refused to a player seated in a running battle, D34) |
| `POST /api/rooms/<code>/answers?token=…` | The questionnaire's answers (K-4) |
| `GET /api/rooms/<code>/questions` | The questions, from `params/questions.txt` (one per line; a placeholder until P writes them, D28) |

Tokens are 32 random bytes in base64url, stored hashed like the world players' (`hashToken`). The client keeps
`{ code → token }` in `localStorage`; `dev:combat` hands tokens in the fragment as `dev:multi` does.

### The room's socket (P8, P10)

`/ws/room?code=…&token=…`: the HTTP server's `upgrade` routes by path to the world's `WebSocketServer` or the room's
(both `noServer`). Close codes as the world's (`4401` unauthorized, `4404` no such room). Messages, in
`packages/protocol/src/room.ts`:

| Direction | Message | What |
|---|---|---|
| S → C | `roomWelcome` | Protocol version, the player's id, the arena catalog, the presets' names, the room state |
| S → C | `roomState` | The whole room, sent to every socket on any change (players with mode, connected and last RTT, admin, form, params, score, phase `waiting`/`running`/`result`, the running battle's number, who trains). Small (a few KB): no delta |
| S → C | `roomBattleOpen` | A battle (or one's training) on screen: number, arena, params, seats (participant → player name or bot), the view now |
| S → C | `battleFrame` | The world's message, reused (`battleId` = the room's battle number, no `roster`): the view's delta and the tick's events |
| S → C | `roomHold` | The pause's state and its countdown (as `battleHold`) |
| S → C | `ping` `{ n }` | Every `pingMs`; the client answers `pong` `{ n }` at once |
| S → C | `ack` / `reject` | As the world's, with the room's refusals |
| C → S | `roomCommand` `{ ref, command }` | `setMode`, `pickDna`, `train`/`stopTraining`, and the admin's `setForm`, `seat`, `free`, `lock`, `setParams`, `start`, `stop`, `clearScore`, `passAdmin` |
| C → S | `roomBattleInput` `{ ref, battle, command }` | `battleInputCommand` for one's seat (in the battle or the training) |
| C → S | `roomBattlePause` `{ ref, battle }` | P |
| C → S | `pong` `{ n }` | |

Everyone in the room who is not training gets the battle's frames (B-2, D21); a socket that connects mid-battle gets
`roomBattleOpen` with the view now (the base is brought up to now as `WorldHost.opening` does). The frames are built
once per tick and serialized once for all the room's sockets.

**RTT (P10).** The server stamps each `ping` with `timers.now()` and measures the `pong`'s return: end to end through
the tunnel, which a WebSocket control-frame ping might not be (a proxy may answer it). The last RTT goes in
`roomState`; while a battle runs, each sample is also kept per player for the summary.

**Refusals.** `RejectReason` gains the room's: `notAdmin`, `placeTaken`, `noFreePlace`, `dnaLocked`, `humanPlaceEmpty`,
`battleRunning`, `noBattle`, `arenaDoesNotFit`, `invalidParams`, `inBattle` (training while seated in a running battle),
`notYourParticipant`, `notControlling`, `countingDown`.

### Persistence (P11)

```sql
CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY, created_at TEXT NOT NULL, closed_at TEXT,
  model_json TEXT NOT NULL                 -- the RoomModel: form, params, score, players with token hashes
);
CREATE TABLE IF NOT EXISTS room_battles (
  code TEXT NOT NULL REFERENCES rooms(code), n INTEGER NOT NULL,
  started_at TEXT NOT NULL, battle_version INTEGER NOT NULL,
  setup_json TEXT NOT NULL, params_json TEXT NOT NULL, ticks INTEGER NOT NULL,
  final_hash TEXT NOT NULL, summary_json TEXT NOT NULL,
  PRIMARY KEY (code, n)
);
CREATE TABLE IF NOT EXISTS room_battle_ticks (
  code TEXT NOT NULL, n INTEGER NOT NULL, tick INTEGER NOT NULL, commands_json TEXT NOT NULL,
  PRIMARY KEY (code, n, tick)
);
CREATE TABLE IF NOT EXISTS room_answers (
  code TEXT NOT NULL REFERENCES rooms(code), player INTEGER NOT NULL, name TEXT NOT NULL,
  at TEXT NOT NULL, answers_json TEXT NOT NULL
);
```

- `rooms.model_json` is rewritten on every model change (they are human-paced: a few per minute).
- A finished battle is written in **one transaction at its end**: its row and its ticks with commands. Nothing is
  written while it runs, since a battle cut by a restart is lost anyway (D31).
- The final hash is sha256 of `serializeBattle` (the server's `hash.ts`).

### The session file and the CLI (P13)

`{ format: "geometrix-room-session", protocol, room: { code, createdAt, closedAt, players: [names], score },
battles: [{ n, startedAt, summary, log: BattleLog }], answers }`, downloaded by the admin. `geo battle verify --log
<file>` recognizes it by `format` and replays each battle's log, comparing its final hash; the report lists the battles
and stops on the first mismatch. `geo battle sweep --room` runs the arena presets at their formats (§8).

## 7. The client (P14, P15)

- **Entry (U-1).** The lobby gets a "Modo combate" box: a name and "Criar sala"; a room link (`?room=<code>`) opens
  the room directly, asking for a name the first time. `app.tsx` routes `?room=<code>` to `RoomScreen`,
  `?room=<code>&session` to the session screen. Training needs no URL.
- **`room/connection.ts` and `room/store.ts`**: the socket (reconnects with backoff and the same token, V-3), the
  signals (room state, battle screen, hold, training), the pong.
- **The room screen (U-2, U-3)**: the code and "copiar link"; players and spectators with their RTT and the admin's
  mark; the sides and places, each human place with its player and a DNA picker for its own player (a locked place
  shows its DNA, D15); "Jogar"/"Assistir"; "Treinar" with the two DNA pickers; the score table; the controls card;
  "Questionário"; "Sessão". For the admin: the format shortcuts, the side and place editor (the lab's `MemberFields`
  reduced to DNA, preset and reaction for a bot, DNA and lock for a human), the arena select filtered by fit, the rules
  panel (the lab's kit switches and wind-ups from `kit-switches.ts`, the countdown, the inactivity timeout, the
  reaction per difficulty; "importar params"/"exportar params"), "Iniciar", "Parar", "Zerar placar", "Passar admin",
  and seat/free on each place.
- **The room's battle screen (U-4)**: composes the `battle/` pieces (`ArenaView`, `KitPanel`, `EventsList`,
  `ResultTable`, the countdown and idle clock) with the seats' names and side colors, one's own RTT, the hold banner
  and the controls card during the countdown and on a key (`H`). The seated player drives their participant; everyone
  else watches. After the result time the screen gives way to the room.
- **The extraction (P15).** `battle-screen.tsx`'s keyboard listeners, `KeyboardInput` wiring, step glides and the P
  key move to `battle/use-battle-keys.ts`, used by the world's screen and the room's; the world's roster rows,
  domination and chronicle stay where they are. The world's battle screen behaves exactly as before (its tests stay).
- **The controls card (D25)**: `room/controls-card.tsx`, Portuguese text: WASD, Space tap and hold, the double tap, P,
  and each DNA's kit in two or three lines.
- **The questionnaire (D28)**: a form built from `/questions`, one text answer per question, sent once per player
  (a second send replaces the first).

### The session's screens (`room/session/`; S-1..S-5; P16)

- **The list (S-1)** from `/battles`: cards ordered by the rarest badge, then newest first; a card shows the cover,
  the format, the players by side, the winner, the duration and the badges.
- **Covers.** A card replays its log in the browser up to the summary's cover tick and draws `ArenaView` small; the
  logs and the replays are fetched and run lazily, a card at a time in idle callbacks, and kept for the session.
- **Hover (S-2).** On hover, the card steps its replay from the start at `previewSpeed` inside the cover, on
  `requestAnimationFrame`; it stops when the mouse leaves. The 300 ms target (§7) counts the fetch and the creation.
- **The player (S-3, S-4).** Play, pause, speeds (×1, ×2, ×4, ×8), a timeline with the moments' marks and a list that
  jumps to a moment minus `momentLeadInMs` (a jump back replays from the start; battles are short); the result table
  at the end; the final hash checked with `webSha256(serializeBattle)` against the stored one, shown as a small mark.
- **After the room closes (S-5)**: the same screen, read-only, from the same link.

## 8. Harness and tests (P18)

| Criterion (spec §7) | How |
|---|---|
| Determinism | `room/battle.test.ts`: a headless room plays battles of humans and bots with scripted inputs, a disconnect and a pause; each stored log replays with `replayLog` to the stored hash; the CLI test verifies a session file; a client test replays a stored log in the browser's code path (S-4) |
| Records match the battle | `summary.test.ts` on hand-built events; the headless room's counters checked against a recount from the replayed events; the score against the results; each badge against a hand-built battle that earns it |
| Storage | The headless room test reports bytes per battle-minute for a 5 × 5 of two minutes; a restart (new `App` on the same database) reopens the room with its score and players |
| Room flows | `model.test.ts` and `rooms.test.ts` with a fake clock: create, join, reconnect, handover at 60 s, seating, `setForm` keeping seats, refused starts, stop, training and its end at a start, empty-room close |
| A room under load | `npm run soak:room`: a real server, 2 rooms, 8 players and 4 spectators each over WebSocket, the players' clients sending random inputs, 20 battles per room mixing humans and bots; reports in `runs/soak-room-<id>/`: late ticks (none expected), server CPU per room, bytes per socket per second in a 5 × 5 (≤ 16 KB/s) |
| Arena presets | `geo battle sweep --room`: each preset at its format, AI × AI with hard bots and their default presets, the room's params, seeds 1–100: median duration, the share of draws (≤ 25 %), the cost; report in `runs/<id>/battle.md` (informational; V1 judges) |
| Hover preview | A client test steps a stored 5 × 5 log to tick 0 and its first preview frame within 300 ms on the test machine, reported |
| The world unchanged | `npm run check`, `npm run soak`, `geo verify --seed 42`, `geo battle verify`; `BATTLE_VERSION` and `SIM_VERSION` untouched |

**`npm run dev:combat -- --clients 3`** (`dev-combat.ts`): builds (unless `--no-build`), starts the server on
`GEO_PORT`, creates a room as "Admin", joins "Jogador 2..K", opens one tab per player with its token in the fragment;
`--no-open`, `--room-params <file>`.

## 9. Running next to the other slices

- **G is paused** and **R is closed**: nothing else is planned to run. The F8b worktree (`m2/rebalance-f8b-world-sweeps`)
  is still open; if it merges first, V rebases and takes the next free `PROTOCOL_VERSION`.
- The battle package does not change. If a V phase finds a battle bug, it goes to its own branch first and V rebases
  (the world's fixtures, `kits-off` and `kplus-off`, must stay as they are).
- Inside V, F4 (records) and F5 (client) both start from F3 and touch `packages/protocol/src/room.ts` (the summary's
  types): F4's types land first in F3, so the two can run in parallel lanes (see §12).

## 10. Risks

- **The tunnel.** A free tunnel's latency and its WebSocket handling are unknown until P; V measures only localhost.
  The application ping makes P's numbers comparable to the lab's simulated RTT.
- **Bandwidth of 5 × 5 battles** to 12 sockets: the frames are the junction's deltas, which `geo net` measured near the
  16 KB/s watcher budget for a world battle (17 KB/s worst case with K+). The soak reports it; above the budget, the
  fallback is sending frames to spectators at half the rate (a proposal for V1, not done here).
- **Three-side arenas** were never played: zone placement in a triangle may give one side the center. The sweep's
  wins per side show it.
- **Closed arenas and the gambits.** `flee` passes over (§3), but rules that kite away may corner a circle against
  the ring forever; the inactivity clock ends it as a draw, which the sweep's draw share shows.
- **The session screens' cost**: replaying many battles for the covers on a slow laptop. Covers are lazy and cached; if
  too slow, the fallback is storing the view at the cover tick in the summary (a few KB per battle).
- **The extraction from `battle-screen.tsx`** could regress the world's battle screen, which P no longer plays; its
  tests stay and `npm run capture` shows it.

## 11. Decisions for the owner's OK

| # | Proposal | Alternative |
|---|---|---|
| P1 | **The room host in `apps/server/src/room/`**, its pure parts (`model.ts`, `summary.ts`) as plain functions with no sockets | A `packages/room` package (no other user of it yet: the client only needs the protocol's types) |
| P2 | **Reuse `BattleClock`** for a room's battles and trainings, the room implementing `RealtimeTicking` | Copy the lab host's loop into the server |
| P3 | **The room's own pause** (`room/pause.ts`): `holds.ts`'s states without the opening hold, its countdown in `room.json` | Generalize `holds.ts` over an interface for both hosts (it reads `WorldHost`, the sim's params and team ids) |
| P4 | **Control by `control` commands in the log** on tick 0, at a disconnect and at a reconnect, as the junction does | A controller field in the setup (changes the battle package and its version) |
| P5 | **Six new closed arena files** in `params/arenas/room/`; **the lab's three closed by `closeRing`** at load; the catalog sent by the server | Closed copies of the lab's files (two copies drift) |
| P6 | **`params/room.json`** (`GEO_ROOM_PARAMS`) with the times, the badge thresholds, the session's numbers and a partial override of the battle params (the 30 s inactivity) | Times in `ServerConfig`, thresholds in code, a whole `room-battle.json` copy of `battle.json` |
| P7 | **Difficulty = the battle's reaction**; bot presets `frontline`, `marksman`, `skirmisher` (default the DNA's); **`carrier` not offered** (it only flees, and a closed arena has no exit) | Offer every preset |
| P8 | **A second socket path, `/ws/room`**, with the room's messages; `roomState` whole on each change; frames reuse `battleFrame` and `diffBattleView`; one `roomBattleOpen` per screen | Multiplex rooms on the world's `/ws` (its welcome, streams and presence are a world's) |
| P9 | **Join over HTTP** (create, join → token), the 12-character base32 code, tokens hashed as the world's | Join over the socket |
| P10 | **An application ping** (`ping`/`pong` JSON every 2 s), measured on the server | The WebSocket control-frame ping (no client code; a proxy may answer it, halving the path) |
| P11 | **Four room tables**; the room's model rewritten on each change; **a battle written once, at its end** | Battle ticks written as they happen, as the world's (nothing to resume: D31 drops a cut battle) |
| P12 | **The summary on the server at the battle's end**, from the events kept during it, in `room/summary.ts`; the CLI's `kit-uses.ts` untouched | A shared tally in the battle package for the CLI and the server (a refactor of the CLI with no need of its own yet) |
| P13 | **The session file** as one JSON, `geo battle verify --log` taking it | A zip, or a separate `geo room verify` |
| P14 | **The room in the main client** (`?room=`), code in `apps/client/src/room/` | A separate HTML entry like `lab.html` (a second bundle, the lobby link breaks the one-site flow) |
| P15 | **Extract the keyboard, glides and pause wiring** from `battle-screen.tsx` into `battle/use-battle-keys.ts` for both screens | A copy in the room's screen |
| P16 | **Training as a `RoomBattle` with a private audience**; **covers and previews replayed in the browser**, lazily | A battle host per training outside the room; covers drawn by the server |
| P17 | **Two checkpoints:** **V1** after F6 (the room, which is what P needs: spec §8 without the session screens) and **V2**, short, after F7 (the session screens). If F7 is cut, V closes at V1 | One V1 at the end, as spec §8 writes it (the room waits for the session screens before the owner plays it) |
| P18 | **`npm run soak:room`** for the load and bandwidth criteria, **`geo battle sweep --room`** for the presets, **`npm run dev:combat`** for the owner | Load and bandwidth in a Vitest test (too slow and CPU-heavy for `check`) |
| P19 | **One `PROTOCOL_VERSION` bump** for the slice, the next free number at F3's merge; `BATTLE_VERSION` and `SIM_VERSION` unchanged | One bump per phase that touches the protocol |

## 12. Implementation order

```mermaid
flowchart LR
  F1[F1 arenas and params] --> F2[F2 the room in memory]
  F2 --> F3[F3 network]
  F3 --> F4[F4 records and the session]
  F3 --> F5[F5 client: room and battle]
  F4 --> F6[F6 harness and dev:combat]
  F5 --> F6
  F6 --> V1{{V1}}
  V1 --> F7[F7 the session's screens]
  F7 --> V2{{V2}}
```

| Phase | Content | Checkpoint |
|---|---|---|
| **F0** — Spec and plan | The spec (approved 2026-12-03), ADR-0011 (accepted 2026-12-03); this plan and P1–P19 | The owner approves the plan |
| **F1** — Arenas and params | `params/room.json` and its parser; `roomBattleParams`; the six closed arenas; `closeRing` and the catalog with the fit rule; flee passing over in a closed arena; `geo battle sweep --room` and its first report | — |
| **F2** — The room in memory | `model.ts` (players, admin and handover, modes, places, form, DNA picks and locks, params import, refused starts, the setup, the score); `RoomBattle` on `BattleClock` with control, inputs and the pause; `summary.ts` (counters, kills, badges, moments); training; `rooms.ts` with the empty-room close; all with a fake clock, no sockets | — |
| **F3** — Network | `protocol/room.ts` (messages, the summary's types), `PROTOCOL_VERSION`; the HTTP routes to create and join; `/ws/room` with the upgrade routed by path; the room state, battle open and frames, inputs, pause; the ping and RTT; a headless room test over real sockets | — |
| **F4** — Records and the session | The room tables; the model written on change; a battle written at its end; reopening after a restart (K-5); the session file and its route; the battles' list and logs; the questionnaire's routes and `params/questions.txt`; `geo battle verify --log` on a session; the storage size reported | — (may run next to F5) |
| **F5** — Client: the room and its battle | The lobby's entry and `?room=`; the room's connection and store; the room screen (players and RTT, places and pickers, play and watch, score, card, training, questionnaire); the admin's form, shortcuts, arena and rules panel; `use-battle-keys.ts` extracted; the room's battle screen | — (may run next to F4) |
| **F6** — Harness and the owner's tools | `npm run soak:room` and its report; `npm run dev:combat`; the PLAYTEST V1 group; `npm run capture` scenes for the room; the dashboard | **V1:** the owner's session (spec §8 without the session screen): questions 2 and 4, the presets' sizes, what is missing before the friends |
| **F7** — The session's screens | The cards, ordering by badge, covers, hover preview, the replay player with moments and the hash, the read-only session after close; the hover preview timing; the PLAYTEST V2 group. **Cut if it delays P** (D30); the persistence stays from F4 | **V2:** the owner goes through a V1 session's screens |
