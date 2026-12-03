# M2 tasks — The combat mode

**Status:** F0 ✅ (spec and plan approved 2026-12-03); F1 ✅ (2026-12-03); F2 next. Branches `m2/combat-f<n>-<slug>` (skill `commit`).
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
- [ ] `room/summary.ts`: per-participant counters, kills by player, badges and moments, the cover tick, on hand-built
      events (D19, D26, D32, D33; P12)
- [ ] The end: the score updated, the result time, back to waiting; a stop counts nothing (B-4, B-5, D23)
- [ ] Training: a private 1×1 against an easy bot, restart and leave, refused while seated in a running battle, ended
      by a start with the player seated, never scored (T-1..T-3; P16)
- [ ] `room/rooms.ts`: codes (12 base32 chars), find, the empty-room close (V-8)

## F3 — Network

- [ ] `packages/protocol/src/room.ts`: the room's state, form, places, score, summary, badge and moment types; the
      client messages in zod, the server messages; the room's refusals in `RejectReason`; `PROTOCOL_VERSION` (P8, P19)
- [ ] HTTP: `POST /api/rooms`, `POST /api/rooms/<code>/players`; tokens hashed (P9)
- [ ] `/ws/room`: the upgrade routed by path; welcome, `roomState` on every change, `roomBattleOpen` and the frames
      through `diffBattleView`, `roomBattleInput`, `roomBattlePause`, `roomHold`, acks and refusals (P8)
- [ ] A socket joining mid-battle watches from the view now (D21); a player in training gets only the training's frames
- [ ] The ping and pong, each player's last RTT in `roomState`, samples kept per player during a battle (K-2, D27; P10)
- [ ] A headless room test over real sockets: create, join three, play a battle with a disconnect and a reconnect, a
      pause, a stop, a training; the world's tests unchanged

## F4 — Records and the session

- [ ] The room tables (`rooms`, `room_battles`, `room_battle_ticks`, `room_answers`); the model written on each change
      (P11)
- [ ] A scored battle written in one transaction at its end, with its summary and hash; each stored log replays to its
      hash (K-1)
- [ ] Reopening after a restart: the rooms not closed, with their score and players, nothing running (K-5, D31)
- [ ] `GET /battles` and `GET /battles/<n>` (refused to a player seated in a running battle, D34); open after the room
      closes (S-5)
- [ ] The session file and its route, admin only (K-3; P13); `geo battle verify --log` replays a session battle by
      battle
- [ ] The questionnaire: `params/questions.txt` (a placeholder), `GET /questions`, `POST /answers` (K-4, D28)
- [ ] The storage size per battle-minute of a 5 × 5 of two minutes, recorded here

## F5 — Client: the room and its battle

- [ ] `app.tsx` and the lobby's "Modo combate" box: create a room, `?room=<code>` asking for a name once (U-1; P14;
      plan §7.1)
- [ ] `room/connection.ts` and `room/store.ts`: the socket, reconnection with the token, the pong, the signals
- [ ] The room screen: code and link, players and spectators with RTT and the admin's mark, places with their players
      and DNA pickers, "Jogar"/"Assistir", the score, the controls card (U-2, D25; plan §7.2, §7.5)
- [ ] The admin's form: format shortcuts, sides and places, bots' DNA, preset and reaction, locks, the arena filtered
      by fit, seat and free; start, stop, clear the score, pass the role (U-3, D13; plan §7.3)
- [ ] The rules panel: kit switches, wind-ups, countdown, inactivity timeout, reaction per difficulty, import and
      export a params file (D20; plan §7.3)
- [ ] `battle/use-battle-keys.ts` extracted from `battle-screen.tsx`; the world's battle screen unchanged, its tests
      green (P15)
- [ ] The room's battle screen: arena, kit signs, countdown, idle clock, result table, names and colors, one's RTT,
      the hold banner, the card on `H` and during the countdown; the result time then the room (U-4; plan §7.4)
- [ ] "Treinar" with its two DNA pickers, restart and leave; the questionnaire form (T-1, D28; plan §7.4, §7.5)

## F6 — Harness and the owner's tools

- [ ] `npm run soak:room`: 2 rooms, 8 players and 4 spectators each, 20 battles; late ticks, CPU per room, bytes per
      socket per second in a 5 × 5; report in `runs/soak-room-<id>/`, recorded here (P18)
- [ ] `npm run dev:combat -- --clients 3` (`--no-build`, `--no-open`, `--room-params`); in `CLAUDE.md`'s commands
- [ ] `npm run capture` scenes for the room and the room's battle; the overview's screenshots if the owner wants them
- [ ] The PLAYTEST V1 group (spec §8 without the session screen), as scenarios with stop conditions
- [ ] `npm run check`, `npm run soak`, `geo verify --seed 42`, `geo battle verify` green; the dashboard
- [ ] **Checkpoint V1:** the owner's session with `dev:combat` (P17)

## F7 — The session's screens (cut if it delays P)

- [ ] The session screen from the room and from `?room=<code>&session`: cards with format, players, winner,
      duration and badges, ordered by the rarest badge then newest (S-1, D32, D34; plan §7.6)
- [ ] Covers: each log replayed lazily to its cover tick and drawn small (D34)
- [ ] The hover preview at `previewSpeed` inside the cover; the 300 ms target measured and recorded (S-2)
- [ ] The replay player: play, pause, speeds, the timeline with the moments, the list jumping with the lead-in, the
      result table, the hash checked (S-3, S-4, D33; plan §7.7)
- [ ] The read-only session after the room closes (S-5)
- [ ] The PLAYTEST V2 group
- [ ] **Checkpoint V2:** the owner goes through a V1 session's screens (P17)
