# M2 plan — The combat mode

**Status:** Approved (2026-12-03) · **Date:** 2026-12-03
**Spec:** [spec.md](spec.md) · **ADRs:** [0011](../../adr/0011-combat-rooms.md) (combat rooms),
[0008](../../adr/0008-battle-package.md) (the battle package), [0004](../../adr/0004-persistence-sqlite-command-log.md)
(SQLite and the command log), [0005](../../adr/0005-mvp-deploy-vps-websocket.md) (one server, a tunnel),
[0009](../../adr/0009-prediction-in-the-lab.md) (prediction, `Proposed`, unchanged)

The decisions the owner approved with the plan (2026-12-03) are marked **(P*n*)** and listed in §11. ADR-0011 left three things to this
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
  "times": { "adminHandoverMs": 60000, "emptyRoomMs": 600000, "resultMs": 45000, "pingMs": 2000, "pingTimeoutMs": 6000 },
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
  killing), `oneAgainstMany` (a side that started with `oneAgainstManyMinPerSide`). Each names its participant and
  the tick. The session screen orders by the badges' points (spec D56), computed in the client from
  `room.json`'s `badges.scores`, sent with the session's list.
- **Moments (D33):** each kill, a multi-kill's last kill, the duelist's combo, a perfect parry, a guard broken, a
  backstab that kills; each `{ kind, tick, participant }`. The **cover tick** is the last kill's (D34), or the last
  tick for a battle with no kill.

## 6. Network, persistence and the CLI (P8–P13)

### Joining (P9)

| Route | What |
|---|---|
| `GET /api/rooms` | The lobby's list (D53): the open rooms, then the closed ones with battles. → `{ rooms }` |
| `POST /api/rooms` `{ name, room? }` | Creates a room; the creator is its admin. `room` `{ title, slug }` names it and makes the slug its code (D54): `409 slugTaken` when any room had it, `400 invalidSlug`. → `{ code, token }` |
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

**A silent socket (spec D36, owner 2026-12-03).** A socket that answers no ping for `pingTimeoutMs` (6 s, more than
`pingMs`) is terminated and handled as a closed one.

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

The wireframes below fix each screen's layout, its panels, what each control does and the UI's Portuguese text:
the agent implementing F5 and F7 builds them as drawn and does not invent a layout. They are ASCII **by the owner's
exception for this plan** (2026-12-03; `CLAUDE.md` asks for Mermaid diagrams, which cannot draw a screen). Colors,
fonts, panels and buttons follow the existing screens (`styles.css`, the lab, the world's battle screen); sizes are
not to scale. The names, numbers and codes are examples. The numbers in parentheses point to the notes under each
wireframe. Code: `apps/client/src/room/` (and `room/session/` for 7.6 and 7.7). Since V2 a bot shows its own name where a wireframe writes
"● bot" (spec D55).

### 7.1 Entry (U-1)

The lobby gets a **"Modo combate"** panel between the name panel and "Novo mundo":

```text
+--------------------------------------------------------------------------------+
| Seu nome  [ Lia                         ]          (o painel que já existe)    |
+--------------------------------------------------------------------------------+
+--------------------------------------------------------------------------------+
| Modo combate                                                          (1)      |
| Batalhas entre amigos numa sala, sem mundo nem economia.                       |
|                                                                                |
| [ Criar sala ]                                                                 |
| Recebeu um link de sala? Abra-o: ele leva direto à sala.                       |
+--------------------------------------------------------------------------------+
+--------------------------------------------------------------------------------+
| Novo mundo  ...                                     (o painel que já existe)   |
+--------------------------------------------------------------------------------+
```

Opening a room link (`?room=<code>`) with no token stored for that code:

```text
+------------------------------------------------------------+
| geometrix · Sala K7Q2 M9XA 4T3B                            |
|                                                            |
| Seu nome  [ convidado                  ]        (2)        |
| [ Entrar na sala ]                                         |
|                                                            |
| Sala não encontrada.                            (3)        |
+------------------------------------------------------------+
```

1. "Criar sala" uses the name above ("convidado" when empty), `POST /api/rooms`, stores the token under the code and
   goes to `?room=<code>`. `app.tsx` routes `?room=<code>` to the room and `?room=<code>&session` to 7.6.
2. The name comes prefilled with the lobby's last name; "Entrar na sala" joins (`POST …/players`) and opens 7.2 as a
   spectator (V-2). With a token stored, the link opens the room directly (V-3).
3. An unknown code: "Sala não encontrada." A closed room: "Esta sala fechou." with "[ Ver a sessão ]" (S-5).

### 7.2 The room, a player's view (U-2)

```text
+------------------------------------------------------------------------------------------------------------------+
| <- Início   Sala K7Q2 M9XA 4T3B   [ copiar link ]  (1)                         Lia · jogando · conectado · 38 ms |
+------------------------------------------------------------------------------+-----------------------------------+
| Próxima batalha   3 × 3 · arena 3x3 (37 × 23)           falta 1 jogador  (2) | Na sala · 6                   (5) |
|                                                                              | ★ Elias    admin · jogando  12 ms |
| Lado A                                Lado B                                 |   Lia (você)       jogando  38 ms |
| ▲ Lia (você)    [ ▲ triângulo v ](3)  ● Davi              ● círculo          |   Rui              jogando  95 ms |
| ■ Rui           ■ quadrado · travado  · lugar livre (humano)       (4)       |   Davi             jogando 140 ms |
| ● bot · atirador · difícil            ■ bot · linha de frente · normal       |   Bia           assistindo  60 ms |
|                                                                              |   Caio         desconectado   —   |
| [ Jogar ]* [ Assistir ]    [ Treinar ] [ Questionário ] [ Sessão ]   (6)     |                                   |
| Você está no lado A da próxima batalha. Troque o DNA até o início.           |                                   |
|                                                                              |-----------------------------------|
| Placar · 7 batalhas                                                      (8) | Controles                     (7) |
|   jogador          batalhas   vitórias   kills   mortes                      | WASD ou setas      andar          |
|   Elias                   7          4       9        3                      | Shift + direção    virar parado   |
|   Lia                     7          3       6        5                      | Espaço (toque)     ataque         |
|   Davi                    6          2       5        6                      | Espaço (segurar)   habilidade     |
|   Rui                     5          3       4        2                      | 2 toques na direção  esquiva      |
|   Bia                     2          0       1        2                      | P   pausa para todos              |
|                                                                              | H   este cartão na batalha        |
|------------------------------------------------------------------------------|                                   |
| Última batalha  #7 · 3 × 3 · venceu o lado A · 1:42                          | ■ Quadrado  segure: golpe ...     |
| triple kill (Elias)                                   [ ver na sessão ]  (9) | ▲ Triângulo  segure: guarda ...   |
|                                                                              | ● Círculo  segure: leque ...      |
+------------------------------------------------------------------------------+-----------------------------------+
```

1. The code in groups of four; "copiar link" copies the full URL (`?room=<code>`) and says "copiado". On the right,
   one's name, mode and connection (as the world's top bar).
2. "Próxima batalha": the format and arena, and the state on the right: "falta 1 jogador" (a human place empty),
   "pronta" when the admin can start, "em andamento" while a battle runs.
3. One's own place: a DNA select, enabled while the room waits (D15). Other places show their DNA as text; a locked
   place adds "travado" and has no select, even for its own player.
4. A free human place reads "lugar livre (humano)"; "Jogar" takes the first one (V-5).
5. "Na sala": every player, ★ and "admin" for the admin, the mode ("jogando", "assistindo", "treinando",
   "desconectado") and the last RTT (green under 80 ms, amber up to 150, red above; "—" disconnected).
6. "Jogar" and "Assistir" are a toggle (the selected one marked); "Treinar" opens 7.5's dialog (disabled with a
   tooltip "Você está na batalha" while seated in a running one); "Questionário" opens 7.5's form; "Sessão" opens 7.6 (absent until F7, and if F7 is cut).
   The line under them says where the player stands ("Você está no lado A…", "Você assiste à próxima batalha",
   "Esperando um lugar livre").
7. The controls card (7.5), always visible here, scrolling on its own if the window is short.
8. The score (D19), sorted by wins then kills; one's own row highlighted.
9. The last battle's line, with its best badge; "ver na sessão" opens it in 7.7 (the link absent until F7, and if F7
   is cut). Hidden before the first battle.

### 7.3 The room, the admin's view (U-3, D13, D20)

The same screen as 7.2 for the admin, with the place list replaced by the form and the controls card's column by the
rules (the card stays reachable from a "Controles" button there):

```text
+------------------------------------------------------------------------------------------------------------------+
| <- Início   Sala K7Q2 M9XA 4T3B   [ copiar link ]                  ★ Elias · admin · jogando · conectado · 12 ms |
+------------------------------------------------------------------------------+-----------------------------------+
| Próxima batalha                                     [ Iniciar batalha ]  (1) | Regras da próxima batalha  (6)    |
| Formato [1×1] [3×3]* [5×5] [1×1×1] [3×3×3] [5×5×5]                     (2)   | Kits                              |
| Lugares [Todos humanos] [Todos bots]                                         |
| Arena   [ 3x3 (37 × 23)          v ]  só as que cabem nos lados        (3)   | [x] esquiva                       |
|                                                                              | [x] golpe e investida ■           |
| Lado A                      [- lado]  Lado B                     [- lado]    | [x] investida reta ■              |
| 1 [humano v] [▲ triângulo v] [ ]trava 1 [humano v] [● círculo   v] [ ]trava  | [x] guarda ▲                      |
|   Lia                  [ liberar ]      Davi                 [ liberar ]     | [x] guarda bloqueia corpo a corpo |
| 2 [humano v] [■ quadrado  v] [x]trava 2 [humano v] [■ quadrado  v] [ ]trava  | [x] reflexo ▲                     |
|   Rui                  [ liberar ]      livre   [ sentar: v ]          (4)   | [x] ▲ corpo a corpo               |
| 3 [bot    v] [● círculo   v]          3 [bot    v] [■ quadrado  v]           | [x] aparar ▲                      |
|   [ atirador v ] [ difícil v ]          [ linha de frente v ] [ normal v ]   | [x] riposta ▲        (pede aparar)|
| [+ lugar]                             [+ lugar]                              | [x] passo sombrio ▲ (pede esquiva)|
| [+ lado]                                                                     | [x] golpe pelas costas            |
|                                                                              | [x] leque ●                       |
| Não dá para iniciar: o lado B, lugar 2, está sem jogador.           (5)      | Preparação   ■ [0 ms v] ▲ [250 v] |
|                                                                              | Raiz do passo sombrio  [150 ms v] |
| [ Zerar placar ]                                                             | Contagem inicial       [3 s    v] |
|                                                                              | Inatividade (empate)   [30 s   v] |
|------------------------------------------------------------------------------| Reação da IA     fácil   [ 600 ]  |
| Placar, Na sala e Controles: como na visão do jogador (7.2)                  |                  normal  [ 250 ]  |
|                                                                              |                  difícil [ 100 ]  |
|                                                                              | [Importar] [Exportar] params      |
|                                                                              | importado: teste-k.json      (7)  |
+------------------------------------------------------------------------------+-----------------------------------+
```

1. "Iniciar batalha" is enabled only when `startIssue` passes; otherwise (5) says why, in Portuguese, one reason at a
   time (an empty human place, an arena that does not fit, a battle running). While a battle runs, the admin sees
   the battle screen (7.4), whose header has "Parar batalha".
2. The format shortcuts set the sides, the places per side (all human) and the arena; the current one is marked, and
   none after a manual change ("livre"). Seated players keep their places when they still exist (V-6).
3. "Todos humanos" makes every place human; "Todos bots" turns only the open human places into bots, so a seated
   player keeps theirs (D39). The arena select lists only the arenas that fit the form (P5), by label and size.
4. A free human place offers "sentar:" with the players in "Jogar" mode with no place; a seated one offers "liberar".
   Each place: kind (humano or bot), DNA, and "trava" (human) or preset and difficulty (bot: "linha de frente",
   "atirador", "escaramuçador"; "fácil", "normal", "difícil"; P7). "[+ lugar]" up to 5 per side, "[- lado]" down to 2
   sides, "[+ lado]" up to 4.
5. The start's refusal (see 1).
6. The rules, for the next battle: the lab's kit switches with their labels (`KIT_SWITCH_LABELS`, the dependent ones
   disabled when what they need is off), the wind-ups (`WINDUP_CHOICES`), the shadow step's root (`ROOT_CHOICES`), the
   countdown (1–5 s), the inactivity timeout (15, 20, 30, 45, 60 s) and each difficulty's decision time in ms (a number
   field, multiples of 50). A value that differs from the room's start is shown in the accent color.
7. "Importar" reads a JSON file and sends it (`setParams`); a refused file shows the server's reason under the
   buttons. "Exportar" downloads the room's params as `sala-<code>-params.json`. The last imported file's name stays.
   "Zerar placar" asks for confirmation. The role passes from "Na sala": for the admin, each other
   connected player's line ends with "[ tornar admin ]", which asks for confirmation (D43).

### 7.4 The room's battle screen (U-4)

It replaces the room for everyone in it when a battle starts. Its layout is the world's battle screen, with the
room's header and without the roster's buttons and the chronicle:

```text
+------------------------------------------------------------------------------------------------------------------+
| Batalha #8 · 3 × 3 · arena 3x3   12.4 s   sua latência 38 ms  (1)            [ Parar batalha ] (só o admin)  (2) |
+------------------------------------------------------------------------------+-----------------------------------+
| Você joga com Lia (▲). H mostra os controles · P pausa para todos   (3)      | Na arena                      (5) |
| sem dano há 3 s · empate em 27 s                                         (4) | Lado A                            |
| +--------------------------------------------------------------------------+ | ▲ Lia      você        200/200    |
| |                                                                          | | ■ Rui      jogador     118/300    |
| |      ▲ Lia                                                               | | ● bot      IA difícil  120/120    |
| |                    ###                         ● Davi                    | | Lado B                            |
| |      ■ Rui         ###                                                   | | ● Davi     jogador      54/120    |
| |                                   ■ bot                                  | | ■ Bia      desconect.  300/300    |
| |      ● bot                                     ■ Bia                     | | ■ bot      IA normal   300/300    |
| |                                                                          | |-----------------------------------|
| +--------------------------------------------------------------------------+ | Kit de Lia                    (6) |
|                                                                              | Guarda pronta · Esquiva pronta    |
|                                                                              |-----------------------------------|
|                                                                              | Eventos                       (7) |
|                                                                              | 12.1 s  Davi (B ●) acerta Lia...  |
+------------------------------------------------------------------------------+-----------------------------------+
```

During the countdown, over the arena:

```text
+----------------------------------------------------------------------------+
|                              3                                     (8)     |
|      +-------------------------------------------------------+             |
|      | Controles  (o cartão de 7.5, sobre a arena)           |             |
|      | ...                                                   |             |
|      +-------------------------------------------------------+             |
+----------------------------------------------------------------------------+
```

A pause, as a banner above the arena:

```text
+----------------------------------------------------------------------------+
| PAUSA · Davi pausou · P retoma (contagem de 3 s)                    (9)    |
+----------------------------------------------------------------------------+
```

Training, in place of the header (1–2):

```text
+--------------------------------------------------------------------------------------------------------------+
| Treino · ▲ você × ● bot fácil · não conta no placar                    [ Reiniciar ] [ Sair do treino ] (10) |
+--------------------------------------------------------------------------------------------------------------+
```

At the end, the arena stays on its last state for `resultMs` (D40). First, for 2 s, the announcement:

```text
+--------------------------------------------------+
|        ▲ Lia                  ###                |
|              +----------------------------+      |
|      ■ Rui   |     Venceu o lado A        |  ●   |
|              |      Lia · Rui de pé       |      |
|              +----------------------------+      |
|   ● bot                           ■ Bia          |
+--------------------------------------------------+
```

Then the announcement moves up and the table comes over the dimmed arena (11):

```text
+------------------------------------------------------------------------------------------------+
|                                      Venceu o lado A                                     (11)  |
|   +----------------------------------------------------------------------------------------+   |
|   | participante   jogador   desfecho   HP        dano dado   recebido   kills             |   |
|   | ▲ Lia (A)      Lia       venceu     88/200        310        112        2              |   |
|   | ■ Rui (A)      Rui       morreu     0/300         140        300        0              |   |
|   | ● bot (B)      IA        morreu     0/120          95        120        1              |   |
|   |                                                             De volta à sala em 5 s     |   |
|   +----------------------------------------------------------------------------------------+   |
|                          (a arena continua visível ao redor, escurecida)                       |
+------------------------------------------------------------------------------------------------+
```

1. The battle's number, format and arena, its real time, and one's own RTT (as in "Na sala").
2. "Parar batalha" only for the admin, with a confirmation ("A batalha não conta. Parar?").
3. The help line: "Você joga com <name> (<glyph>)" for a seated player, "Você assiste." for anyone else; then the
   keys "H" and "P" (P only for a seated player).
4. The idle clock, as the world's, saying "empate em" instead of "todos fogem em" (D18).
5. "Na arena": per side (side colors), each participant's DNA glyph, name, who plays it ("você", "jogador", "IA
   <difficulty>", "desconect." while its player is away and the gambits play it, D22) and HP.
6. "Kit de <name>": the world's `KitPanel`, only for a seated player.
7. The world's events list.
8. The countdown's number; the large controls card (7.5) comes up only on H (D47). In a training, the battle opens
   paused with the card in front, H pauses at once and closing the card resumes after the pause's countdown (D42);
   the opening pause resumes straight into the battle's own countdown (D46).
9. The pause banner: who paused, the state ("pausando em 2 s", "PAUSA", "retomando em 2 s"), as the world's.
10. Training: "Reiniciar" starts a new 1 × 1 with the same DNAs, "Sair do treino" goes back to the room. No result
    time: the result shows as in 11, with "[ De novo ]" and "[ Voltar à sala ]" in place of the countdown.
11. The announcement: the winning side and its creeps still up, or "Empate" ("por inatividade", D18). The table is
    the world's `ResultTable` with the player's name and kills instead of the load; an `escapedIdle` outcome reads
    "empate". "De volta à sala em N s" counts down beside "[ Voltar à sala ]", which takes only that player out; the
    admin may start again meanwhile (D50). Its order and columns are D49's: who survived longest first (then
    kills, damage dealt, id), "caiu em", and a hover card over HP, damage dealt, damage taken and kills. Their data
    is the battle's hits and falls, added up from the frames; a screen that opened mid-battle replays the stored log
    (a training stores none, so such a screen has no cards).

### 7.5 Dialogs and the controls card

```text
+----------------------------------------------+
| Treinar                                (12)  |
| Um 1 × 1 contra um bot fácil, só para        |
| você. Não conta no placar.                   |
|                                              |
| Seu DNA     [ ▲ triângulo v ]                |
| DNA do bot  [ ● círculo   v ]                |
|                                              |
| [ Começar ]   [ Cancelar ]                   |
+----------------------------------------------+
```

```text
+------------------------------------------------------------------+
| Questionário do fim da sessão                              (13)  |
|                                                                  |
| 1. <a pergunta, uma linha de params/questions.txt>               |
| [                                                          ]     |
| [                                                          ]     |
| 2. <a pergunta>                                                  |
| [                                                          ]     |
|                                                                  |
| [ Enviar ]    enviado às 22:41 · enviar de novo substitui        |
+------------------------------------------------------------------+
```

The large card (D41), over the room on a browser's first visit and over the arena (D42), for a triangle:

```text
+----------------------------------------------------------+
|  Como jogar                                         (14) |
|                                                          |
|       [W]            [Espaço] toque    ataque            |
|    [A][S][D] andar   [Espaço] segurar  habilidade        |
|    [Shift]+direção  virar    [→][→]    esquiva           |
|    [P] pausa para todos      [H]       este cartão       |
|                                                          |
|  +-- Você é ▲ Triângulo ------------------------------+  |
|  | Segurar Espaço     guarda de frente                |  |
|  | Toque na hora      apara o golpe                   |  |
|  | Toque depois       riposta                         |  |
|  | Acertou + esquiva  passo sombrio, pelas costas     |  |
|  | Pelas costas       dano em dobro                   |  |
|  +----------------------------------------------------+  |
|  Os outros: ■ segura: golpe carregado · ● segura: leque  |
|                                                          |
|              [ Entendi, vamos jogar ]   (H)              |
+----------------------------------------------------------+
```

12. "Treinar": both DNAs default to the player's place's DNA and the square; "Começar" sends `train` and opens 7.4 as
    training.
13. The questionnaire: a modal over the room, one text area per question from `GET /questions`; "Enviar" sends them
    all; after a send it shows the time and keeps the answers for editing (a new send replaces them, D28).
14. The card's text, in `room/controls-card.tsx`. The player's DNA is their place's (in a battle or training, the
    participant's); someone with no place sees the three DNAs alike. A DNA's lines show only the moves whose kit
    switch is on in the room's params: with the parry off, the triangle's parry and riposte lines go; with the shadow
    step off, its line goes; with the backstab off, the "Pelas costas" line goes. The room screen's column (7.2) shows
    the same content in its width, with a button that opens the large card.

### 7.6 The session screen (S-1, S-2, S-5)

```text
+------------------------------------------------------------------------------------------------------------------+
| <- Sala   Sessão da sala K7Q2 M9XA 4T3B · 12 batalhas · 6 jogadores           [ Baixar sessão ] (só o admin) (1) |
+------------------------------------------------------------------------------------------------------------------+
| Com destaque (maior pontuação 1º)                                                        (2)                     |
|  +------------------------------+   +------------------------------+   +------------------------------+          |
|  | capa: a arena no último kill |   | capa                         |   | capa                         |          |
|  |   ■      ▲        ●  ■       |   |      ▲  ■                    |   |  ●     ■   ▲                 |          |
|  +------------------------------+   +------------------------------+   +------------------------------+          |
|  #7 · 3 × 3 · 1:42 · venceu A       #4 · 1 × 1 · 0:58 · venceu B       #11 · 1×1×1 · 2:10 · venceu C             |
|  A  ■ Elias · ▲ Lia · ● bot         A  ■ Rui                           A  ▲ Bia  B  ● Davi  C  ■ Elias           |
|  B  Davi · Rui · ■ bot              B  Lia                                                                       |
|  [triple kill · ■ Elias]            [combo do duelista · ▲ Lia]        [último de pé · ■ Elias]                  |
|                                                                                                                  |
| As outras (a mais nova primeiro)                                                                                 |
|  #12 · 5 × 5 · 2:31 · empate        #10 · 3 × 3 · 1:12 · venceu B      #9 · 3 × 3 · 1:50 · venceu A              |
|  ...                                ...                                ...                                       |
|                                                                                                                  |
| Mouse sobre um card: o replay roda acelerado (×8) dentro da capa (3) · clique: o player (7.7)                    |
+------------------------------------------------------------------------------------------------------------------+
```

1. "<- Sala" goes back to the room (hidden after it closed: the link opens this screen read-only, S-5). "Baixar
   sessão" (admin) downloads the session file (K-3).
2. Two groups: the battles with a badge, the worthiest badge first (D56), then the others, newest first. A card: the cover,
   the number, format, duration and winner ("empate"), the players by side (bots as "<glyph> bot"), and its badges:
   "triple kill · <name>" (quadra, penta…), "último de pé · <name>", "sem baixas", "combo do duelista · <name>",
   "sozinho: N kills · <name>".
3. On hover the cover plays the battle from the start at `previewSpeed`, with no HUD, and goes back to the still cover
   when the mouse leaves. Covers load lazily (P16); one not ready yet shows the arena empty.

**While a battle runs** (spec D44, S-6): a player with a place in it is taken to the battle screen from here and is
back in the room after it. Anyone else stays on this screen or on the player (7.7), with a line under the top bar:
"Batalha em andamento" **[ assistir ]**, which goes to the battle.

As built after V2, a card lists its sides in columns, two to a row, a participant to a line (the wireframe's one
line per side did not read with fifteen to twenty names). Each badge is a line (name, earner in their side's color,
points), and above the cards "Ranking de destaques da sessão" puts on a podium the three, players or bots, with
the most points in the session (D56).

### 7.7 The replay player (S-3, S-4)

```text
+------------------------------------------------------------------------------------------------------------------+
| <- Sessão   Batalha #7 · 3 × 3 · arena 3x3 · 1:42 · venceu o lado A                         replay confere ✓ (1) |
+------------------------------------------------------------------------------+-----------------------------------+
| +--------------------------------------------------------------------------+ | Momentos                      (2) |
| |                                                                          | | 0:12  kill · Elias ■ derruba ●    |
| |        a arena, desenhada como na batalha ao vivo                        | | 0:48  apara perfeita · Lia ▲      |
| |        (ArenaView, sem teclado)                                          | | 1:05  combo do duelista · Lia     |
| |                                                                          | | 1:21  guarda quebrada · Rui ■     |
| |                                                                          | | 1:30  triple kill · Elias         |
| +--------------------------------------------------------------------------+ |-----------------------------------|
| [ ▶ ]  [×1]* [×2] [×4] [×8]                           0:48 / 1:42     (3)    | Na arena (como na batalha)        |
| |-----k-----------p-------c--g----K--------------------------------------|   | ...                               |
|       marcas: k kill · p apara perfeita · c combo · g guarda · K triple  (4) |                                   |
+------------------------------------------------------------------------------+-----------------------------------+
```

1. The battle's line, and the hash check once the replay reaches the end: "replay confere ✓", or "replay diverge"
   in red (a bug to report).
2. "Momentos" (D33): each with its time and a short line; a click jumps to it minus `momentLeadInMs`. Creeps are
   named in their side's color, the target too ("kill · Elias ■ derruba Taro ● bot"), and a long line wraps beside the
   time. The latest moment the replay reached stands out and the list scrolls with it; before the first, none (D45).
   The moment asked for is outlined, and the list stays on it until the replay reaches it (D48).
3. Play and pause (also Space), the speeds, the time.
4. The timeline: a range input with the moments' marks over it (their letters in the legend), in their side's color
   and with a hover card of details (D48); dragging seeks (a seek back replays from the start). At the end, the result table (7.4, 11) in place of the arena.

### The room's code

- **`room/connection.ts` and `room/store.ts`**: the socket (reconnects with backoff and the same token, V-3), the
  signals (room state, battle screen, hold, training), the pong.
- **The extraction (P15).** `battle-screen.tsx`'s keyboard listeners, `KeyboardInput` wiring, step glides and the P
  key move to `battle/use-battle-keys.ts`, used by the world's screen and the room's; the world's roster rows,
  domination and chronicle stay where they are. The world's battle screen behaves exactly as before (its tests stay).
- **The session's screens** replay in the browser: covers to the summary's cover tick, lazily, a card at a time in
  idle callbacks, kept for the session; the hover preview on `requestAnimationFrame`; the 300 ms target (§8) counts
  the fetch and the creation; the hash with `webSha256(serializeBattle)` (P16).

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

## 11. Decisions (approved 2026-12-03)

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
| **F0** — Spec and plan | The spec (approved 2026-12-03), ADR-0011 (accepted 2026-12-03); this plan and P1–P19 (approved 2026-12-03) | ✅ The owner approved the plan |
| **F1** — Arenas and params | `params/room.json` and its parser; `roomBattleParams`; the six closed arenas; `closeRing` and the catalog with the fit rule; flee passing over in a closed arena; `geo battle sweep --room` and its first report | — |
| **F2** — The room in memory | `model.ts` (players, admin and handover, modes, places, form, DNA picks and locks, params import, refused starts, the setup, the score); `RoomBattle` on `BattleClock` with control, inputs and the pause; `summary.ts` (counters, kills, badges, moments); training; `rooms.ts` with the empty-room close; all with a fake clock, no sockets | — |
| **F3** — Network | `protocol/room.ts` (messages, the summary's types), `PROTOCOL_VERSION`; the HTTP routes to create and join; `/ws/room` with the upgrade routed by path; the room state, battle open and frames, inputs, pause; the ping and RTT; a headless room test over real sockets | — |
| **F4** — Records and the session | The room tables; the model written on change; a battle written at its end; reopening after a restart (K-5); the session file and its route; the battles' list and logs; the questionnaire's routes and `params/questions.txt`; `geo battle verify --log` on a session; the storage size reported | — (may run next to F5) |
| **F5** — Client: the room and its battle | The lobby's entry and `?room=`; the room's connection and store; the room screen (players and RTT, places and pickers, play and watch, score, card, training, questionnaire); the admin's form, shortcuts, arena and rules panel; `use-battle-keys.ts` extracted; the room's battle screen | — (may run next to F4) |
| **F6** — Harness and the owner's tools | `npm run soak:room` and its report; `npm run dev:combat`; the PLAYTEST V1 group; `npm run capture` scenes for the room; the dashboard | **V1:** the owner's session (spec §8 without the session screen): questions 2 and 4, the presets' sizes, what is missing before the friends |
| **F7** — The session's screens | The cards, ordering by badge, covers, hover preview, the replay player with moments and the hash, the read-only session after close; the hover preview timing; the PLAYTEST V2 group. **Cut if it delays P** (D30); the persistence stays from F4 | **V2:** the owner goes through a V1 session's screens |
