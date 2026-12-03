# M2 tasks — The combat mode

**Status:** F0 ✅ (spec and plan approved 2026-12-03); F1 next. Branches `m2/combat-f<n>-<slug>` (skill `commit`).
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
- [ ] A battle test: in a closed arena a low-HP bot's `flee` passes over and the next rule acts; nobody ever escapes
- [ ] `geo battle sweep --room`: each preset at its format, hard bots, default presets, the room's params, seeds
      1–100: median duration, draw share, wins per side, cost; first report recorded here (P18)

## F2 — The room in memory

- [ ] `room/model.ts`: players, join, reconnect, disconnect, the admin's handover after `adminHandoverMs` (V-1..V-4;
      fake clock)
- [ ] Modes and places: "play" seats in the first free human place or waits, "watch" frees it for the next battle;
      `seat`, `free`, `pickDna`, `lock` (V-5, D14, D15)
- [ ] The admin's form: `setForm` keeping the seated players whose places remain (V-6); `setParams` through
      `parseBattleParams`; `clearScore`; `passAdmin`; every admin command refused to others (`notAdmin`)
- [ ] `startIssue` (V-7) and `setupOf`: names, the DNA's default preset for humans, bots' preset and reaction, full HP,
      empty carry, the seed (B-1; P7)
- [ ] `room/battle.ts`: `RoomBattle` on `BattleClock`; control commands on tick 0, at a disconnect and a reconnect
      (B-3, D22; P4); inputs only from the seat's player (B-2)
- [ ] `room/pause.ts`: pausing, paused, resuming; the clock stopped while held; refused to non-seated players and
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
