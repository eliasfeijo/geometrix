# M2 spec — The combat mode

**Status:** Approved (2026-12-03) · **Date:** 2026-12-03 · **Milestone:** M2 — The ambush ([ROADMAP](../../ROADMAP.md)), slice V
**Related GDD:** [06](../../gdd/06-battles.md) (the combat mode, the grid, the kits, the arcane duelist),
[02](../../gdd/02-creeps-and-domination.md) (the DNAs and their kits), [07](../../gdd/07-autopilot.md) (battle
gambits) · **ADR:** [0011](../../adr/0011-combat-rooms.md) (combat rooms, `Accepted`);
[0008](../../adr/0008-battle-package.md) (the battle package), [0005](../../adr/0005-mvp-deploy-vps-websocket.md)
(deploy through a tunnel), [0009](../../adr/0009-prediction-in-the-lab.md) (prediction, `Proposed`, unchanged here)

## 1. Hypothesis

> Does the battle change the course of the world without dominating the game? (ROADMAP, M2)

M2's question assumes the world. The owner's design round of 2026-12-03 set it aside for the friends' playtest: the
RTS world has no well-defined gameplay yet and may not go on, while the battle (the grid, the kits, the arcane
duelist) is the most fun part of the game and has only been played by the owner against bots. This slice builds a
mode of the game with **no world and no economy**, a room of battles, so that P can ask:

1. **Is the battle fun between humans?** Friends who play a battle want to play another, and the kits and the
   duelist's loop (parry, riposte, shadow step, backstab) happen between humans, not only against the AI.
2. **Can a newcomer learn it in minutes?** With a controls card and a training 1 × 1, a friend who has never seen the
   game plays a real battle within about 10 minutes.
3. **Does the real network hold the battle?** Each player's RTT through a free tunnel, measured in every battle,
   against how they played and what they said; it decides client prediction (ADR-0009, C10).
4. **Can the owner run a session alone?** Building each battle, seating the friends, keeping the score and collecting
   the records, without touching the server or a terminal.

This slice answers questions 1–4 only on the owner's machine (checkpoint V1); P answers them with friends.

## 2. What the owner already decided

A summary; the source is GDD 06 ("The combat mode", design round 2026-12-03).

| Topic | Decision |
|---|---|
| The mode | A room joined by a link, administered by one player (at first the owner), running battles one after another, with **no RTS world and no economy** |
| P | The friends' playtest tests **only** the combat mode; G pauses until P's checkpoint decides whether the RTS world goes on |
| Building a battle | Free, as in the lab (2 to 4 sides, 1 to 5 places each, each a human or a bot), with **shortcuts** for the usual formats |
| DNA | Each player picks the DNA of their place; the admin may lock a place's DNA |
| A match | **Loose battles** with a **score in the room**: wins and kills per player; the admin reconfigures freely between battles |
| No escape, no load | No exit ring, nobody carries a purse; the battle ends when one side is left, or with no winner by the inactivity clock |
| Arenas | **Presets per scenario**, sized for a format (the owner's example: 1×1, 3×3, 5×5, 1×1×1, 3×3×3, 5×5×5; a direction, not a list) |
| Bots | In any place, ally or enemy, each with its own difficulty |
| Combat rules | Everything that makes sense is the admin's to set, above all the kits' experiments; the world's and the economy's rules do not apply |
| Spectators | Whoever enters while a battle runs watches it and stays a spectator until taking a place; anyone switches between "play in the next battle" and "watch" |
| Victory | Only the last side standing; other sub-modes are parked |
| Newcomers | A controls card in the room and on the battle screen, and a "train" button: a 1×1 against an easy bot for that player alone |
| What P collects | Each battle recorded automatically (who, DNA, result, the duelist's moves, each player's RTT), exportable, and a short questionnaire at the end of the session |
| Readability | Nothing new before P; the questionnaire asks what was confusing |
| The inactivity clock | Configurable by the admin; **30 s** with no damage in the battle by default, high on purpose (owner, reviewing this spec, 2026-12-03; provisional). The world keeps its 15 s |
| The session's history | Every battle of a session persisted in SQLite, so the whole session can be reviewed (owner, reviewing this spec, 2026-12-03) |
| The session's screens | The session's battles as **cards with a cover and the replay's preview on hover**, a replay player, the **battles that stood out** in the session ("triple kill de um jogador, 1 creep sozinho vencedor com pouco hp, e coisas do tipo") and each battle's best moments. **In V, as its last phase, cut if it delays P** (owner, the same review) |

## 3. Scope decisions this spec assumes

D1–D10, D29–D30, D35 and D44–D56 are the owner's (the round of 2026-12-03 and the spec's review, §2), and so is D36 (decided
after V F3, 2026-12-03). The others were the
**agent's proposals**, **accepted by the owner with the spec** (2026-12-03); those marked **(gameplay)** complete the
GDD and are in GDD 06. The numbers are in §6 and are guesses.

| # | Decision | Default | Why |
|---|---|---|---|
| D1 | The mode and P **(owner)** | A room of battles with no world; P plays only it | §2 |
| D2 | Building **(owner)** | The lab's freedom plus format shortcuts | §2 |
| D3 | DNA **(owner)** | The player picks; the admin may lock | §2 |
| D4 | Loose battles and a score **(owner)** | §2; how the score counts is D19 | §2 |
| D5 | No escape, no load **(owner)** | §2; how is D18 | §2 |
| D6 | Arena presets **(owner, direction)** | §2; the agent's first set is D17 | §2 |
| D7 | Bots anywhere **(owner)** | Per place: DNA, difficulty and (agent) gambits preset; difficulty is the battle's reaction, and the `carrier` preset is not offered, since a closed arena has no exit (plan P7, approved 2026-12-03) | §2 |
| D8 | Combat rules configurable **(owner)** | §2; what the panel shows is D20 | §2 |
| D9 | Spectators **(owner)** | §2; details in D21 | §2 |
| D10 | Newcomers, records, readability **(owner)** | Card and training (D24, D25), records and questionnaire (D26–D28); no visual round before P | §2 |
| D11 | Where it runs **(agent; ADR-0011)** | In the **same server and client** as the world: the server hosts rooms next to worlds, and each room steps its battle in real time with the **battle package directly**, not through the junction (which needs a world). A room's **session** is persisted in the server's SQLite (D26, D31); its live state (who is connected, a running battle) is not. The world's lobby and games are untouched | Most of it exists: the battle package, the lab's host and setup form, the battle screen's drawing, the world's battle tables |
| D12 | The room and its link **(agent)** | Anyone who opens the site may **create a room** and becomes its **admin**. The room has an unguessable code; its link opens it directly. One enters with a guest name (no accounts, as in M1); a token kept in the browser brings the same player, place and role back after a reconnection | The tunnel's URL is shared only with friends; a code that cannot be guessed keeps strangers out without accounts (until D53 listed the rooms; D54 lets the creator choose the code) |
| D13 | The admin's role **(agent)** | The admin builds and starts battles, seats and frees players, locks DNAs, changes the rules, clears the score, stops a running battle (no result, nothing counts), and may **pass the role** to another player. If the admin is disconnected for longer than the handover time (§6), the role passes to the player connected the longest. The admin may also take a place and play | The owner runs the session; a dropped connection must not freeze the room |
| D14 | Places **(agent)** | The admin's form sets each place to **human** or **bot**. A player in "play" mode takes a free human place (or the admin seats them); one in "watch" mode is a spectator. A battle **starts only with every human place taken**; the admin can turn an empty one into a bot. Everyone keeps their place from one battle to the next until they leave it, switch to "watch", or the admin changes the form | The usual session: the same friends, battle after battle, the admin changing only the format |
| D15 | DNA choice **(agent)** | Each human place shows a DNA picker for its player while the room waits; a locked place shows its DNA only. Starting takes every place's current DNA | D3 |
| D16 | The battle **(agent)** | The world's battle rule with the room's params (D20): the 3 s countdown, the kits, the inactivity clock. Each human controls only the creep of their place (WASD and Space, as in the world); bots play by their gambits; there are no squads and no Z commands (G is paused). The **humans' pause** works as in the world (P by a player who controls a participant, 3 s countdowns) | The battle the friends play is the one the owner validated, nothing added |
| D17 | The first arena presets **(agent; gameplay)** | Six **closed** arenas, one per format of the owner's example, each sized for its number of creeps, with a few rocks for cover and the spawn zones as in the lab (away from the edge, facing the center): duel 1×1, 3×3, 5×5 (two sides) and 1×1×1, 3×3×3, 5×5×5 (three sides). A **4-side** battle uses the largest three-side arena with a fourth zone. The lab's three arenas come too, closed. A format shortcut picks its arena; the admin may pick another one that fits the sides. Sizes in §6 | The owner's example, made concrete so V1 can judge it; a closed arena needs no code (D18) |
| D18 | No escape, no load **(agent; gameplay)** | The room's arenas have **rock** on the outer ring, so the exit rule never triggers and the battle package does not change; every participant enters with an **empty purse**, and dropping or picking up does nothing. When one side is left it wins. An end **by inactivity** is a **draw**: nobody wins, the kills count | D5 with no change to the combat rule; the inactivity clock already ends a stalled battle |
| D19 | The score **(agent; gameplay)** | Per player, across the room's battles: **battles**, **wins** (every human of the winning side, alive or dead), **kills** (a death whose last blow came from the participant that player controlled) and **deaths**. A draw gives no win. A bot's kills and deaths are not anyone's. The score belongs to the player, not the place, so changing DNA or side keeps it. The admin may clear it | Wins and kills, as the owner asked; counting a dead teammate's win keeps team fights from being a race to survive |
| D20 | The rules panel **(agent)** | The room starts from the world's battle params (`params/battle.json`, AD3's values). The admin's panel shows the lab's **kit switches** and **wind-ups**, the **countdown**, the **inactivity timeout** and the bots' **reaction** per difficulty; and **imports or exports a params file** for any other combat number (the same validation as the server's `GEO_BATTLE_PARAMS`). The escape and the load rules are not shown. Each battle's record carries the params it ran with | "Everything that makes sense" without rebuilding the whole file as a form: the lab's switches cover the experiments, the file covers the rest |
| D21 | Spectators **(agent)** | A spectator sees the room and, while a battle runs, the battle live, as a watcher of the world does: the whole arena, every creep, the events. A player whose creep died watches the rest of the battle. Switching to "watch" during a battle frees the place for the **next** battle; the creep they play stays theirs until the battle ends | §2; never leaving a creep without its human mid-fight by a click in the room |
| D22 | Disconnection **(agent; gameplay)** | A participant whose player disconnects plays by its DNA's gambits preset until the player comes back, who takes it over again (as in the world, junction D13). A disconnected player's place stays theirs for the next battle; the admin may free it | The world's rule; a friend's flaky connection should not end the fight |
| D23 | Ending a battle **(agent)** | When the battle ends, its result table (the battle screen's) shows for a few seconds (§6), then everyone is back in the room with the score updated. A battle stopped by the admin counts nothing and writes no record | The loop the owner chose: battle, room, battle |
| D24 | Training **(agent; gameplay)** | "Train" opens a **private** 1×1 for that player, on the server (the same network as a real battle), in the duel arena, against an **easy** bot whose DNA the player picks, with their own DNA picked too. It can be restarted and left at any time; it is not scored and writes no record. Training is not available while a battle runs with the player in it; when the admin starts one with the player seated, their training ends | §2. On the server, so a newcomer learns with the latency they will play with |
| D25 | The controls card **(agent)** | A short card, in Portuguese like the rest of the UI: the keys (WASD, Space tap and hold, the double tap, P) and, per DNA, its kit in two or three lines. Always visible in the room; on the battle screen, shown during the countdown and on a key | §2; the arcane duelist's moves are not discoverable alone |
| D26 | Records in SQLite **(owner: persisted; agent: what)** | Each scored battle is stored in the server's SQLite as the world's battles are (the setup, the params, `BATTLE_VERSION`, each tick's commands and the final hash), so it replays whole. Next to it, a **summary**: the time, who played each place, the result and the score change, its duration, and **per participant** hits, damage dealt and taken, kills, deaths, dodges, strikes, charges, guards, fans, parries, perfect parries, ripostes, shadow steps and backstabs; **per player** the RTT during the battle (median and 95th percentile); and its highlights (D32, D33). The admin downloads the session (summaries and logs) as one file, which `geo battle verify --log` replays battle by battle | §2; the summary lists the session without replaying every battle |
| D27 | Latency **(agent)** | The server measures each connection's RTT with a ping (§6) and shows it next to each name in the room; the battle screen shows one's own. No client prediction (ADR-0009 stays `Proposed`; P's numbers decide) | Question 3; the lab measured simulated delay, P measures the real one |
| D28 | The questionnaire **(agent)** | An "end of session" form each player can open in the room: its questions come from a text file on the server (P writes them, not this slice), and the answers are saved in SQLite with the session, by player name | §2; the owner gets the answers next to the battles they talk about |
| D29 | The session's history **(owner)** | §2; how: D26, D31 | §2 |
| D35 | The inactivity clock **(owner)** | The room's params start with `inactivity.timeoutMs` at **30,000 ms** instead of the world's 15,000; the admin changes it in the rules panel (D20), per battle | §2 |
| D36 | A silent socket **(owner, 2026-12-03, after V F3; gameplay)** | A room socket that answers no ping for the ping timeout (§6, 6 s) is treated as disconnected: the same path as a closed socket (D22), so a player with no other socket open has their creep played by its DNA's preset gambits | A dropped tunnel closes nothing: without it the player stays "connected" until TCP gives up, and their creep stands idle |
| D30 | The session's screens **(owner)** | §2; the last phase of V. It was "cut if it delays P"; at V1 (2026-12-03) the owner put the screens **before P** | §2 |
| D31 | A session outlives its room **(agent)** | The room's form, params, score, players and their tokens are stored with the session. After a server restart the room **reopens from its link** with them; a battle that was running is lost and not stored. When the room closes, its session stays readable by the same link: the screens of D34, with no room | A restart during P should cost one battle, not the evening's score; the friends can see the session afterwards |
| D32 | Battles that stood out **(owner's examples; agent's list; gameplay)** | Each stored battle gets **badges**, and the session's screen shows the battles with badges first, the rarest first. The owner's: a **multi-kill** (one player kills 3 or more in a battle: triple, quadra…) and a **lone winner** (the winning side ends with a single creep, at 25% of its HP or less). The agent's: **flawless** (the winning side of a battle of at least 2 per side loses nobody), **the duelist's combo** (a parry, a riposte, a shadow step and a backstab by one triangle ending in a kill) and **one against many** (a creep that kills 2 or more enemies while it is the last of its side). Thresholds in §6 | The owner's examples, plus the moments the kits and the duelist were built for |
| D33 | Each battle's best moments **(agent's suggestion, accepted; gameplay)** | The replay's timeline marks the battle's moments, as the world's replay marks its own (E-min): each kill, a multi-kill, the duelist's combo, a perfect parry, a guard broken, a backstab that kills. A list of the moments jumps to each, a few seconds before it | Finding the moment without watching the whole battle |
| D34 | The session's screens **(agent)** | A **"Sessão"** screen, from the room and from the session's link: the battles as **cards**, newest first and the standouts on top (D32). A card shows a **cover** (the arena drawn small at the battle's decisive moment: its last kill), the format, the players, the winner, the duration and the badges; **on hover** the card plays the replay accelerated inside the cover. A click opens the **replay player**: play, pause, speed, the timeline with D33's marks, the result table at the end. The replay runs in the browser from the stored commands (the battle package is pure); the server sends commands, not frames. Players in a running battle cannot open it until it ends | SVG makes a cover a small drawing; replaying in the browser costs the server nothing |
| D37 | Three-side zones **(owner, V1, 2026-12-03; gameplay)** | In a battle of three sides or more, which side spawns in which zone is drawn at random each battle. The room draws it from the battle's seed into the setup's arena rows, so replays carry it | The top zone wins more (F1's sweep) and the owner saw why: it spawns farther away and flanks the other two |
| D38 | Compressed frames **(agent's recommendation, chosen by the owner at V1)** | The room's socket compresses its messages (WebSocket permessage-deflate). Its cost was measured at V F6b (tasks, F6b record); its behavior through the tunnel is still to measure | A 5×5's frames are about twice §7's budget; offline, V1's battles compress about 15 times (F6 record) |
| D39 | All humans, all bots **(owner, V1)** | The admin's form has "Todos humanos" and "Todos bots"; "Todos bots" leaves seated humans in their places and turns only the open human places into bots | With more bots than humans, the form's all-human default is tedious |
| D40 | The result **(owner, 2026-12-03, V F6b)** | At a battle's end the arena stays on its last state; an announcement of the winner (or the draw) shows over it for 2 s, then the announcement moves up and the result table comes in a panel over the dimmed arena. The result time (§6) goes from 5 s to 8 s. A training shows the same, with no countdown (plan §7.4) | V1: the result was abrupt |
| D41 | The large controls card **(owner, 2026-12-03, V F6b)** | A large card in the middle of the screen, with the keys drawn as keys, the player's own DNA first and large, one move per line, and the other DNAs in one line each; a spectator sees the three alike (plan §7.5) | V1: the card was too small to read and not inviting |
| D42 | When the card comes up, and H in training **(owner, 2026-12-03, V F6b; gameplay)** | The card opens by itself over the room the first time a browser enters one; **every training starts paused** with the card in front. In a training, **H pauses at once** and P too (no countdown to pause); closing the card resumes after the 3 s countdown. In a room battle H only shows the card | V1: a newcomer will not read a card that is not in front of them with time to read |
| D43 | Passing the admin role **(owner, 2026-12-03, V F6b)** | In the admin's "Na sala" list, each other connected player has a "tornar admin" button, with a confirmation; the select goes | V1: "Passar admin para:" was not found |
| D44 | A battle starts while someone reviews the session **(owner, 2026-12-03, V F7; gameplay)** | Only who plays in it is taken to the battle (and back to the room after it); anyone else on the session screen or the replay player stays there, with a notice that a battle is running and a button to watch it | A spectator may go on reviewing; a seated player's creep is theirs to play |
| D45 | The replay's moments list **(owner, 2026-12-03, V2)** | Each creep a moment names is in its side's color, the target too, with its player's name; a long line wraps beside the time, not under it. As the replay's time reaches them, the latest moment stands out and the list scrolls with it; before the first, none stands out and the list is at the top | Following the replay in the list helps to catch a moment |
| D46 | Resuming a training's opening pause **(owner, 2026-12-03, V2; gameplay)** | While the battle's own countdown to its start is still to run, resuming a training has no countdown of the pause's: the arena's countdown is the resume's. Mid-fight it still counts down (D42) | The two ran one after the other: 6 s, the arena stuck on 3 |
| D47 | The card in room battles **(owner, 2026-12-03, V2)** | The large card no longer opens over a room battle's countdown; H still shows it. It still opens on a browser's first visit to a room and over every training's pause (D42) | 3 s are not enough to read it, and it was noise in every battle |
| D48 | Following a replay **(owner, 2026-12-03, V2)** | The moment asked for (from the list or a mark) is outlined, apart from the filled highlight of the ones the replay is on, and the list stays on it until the replay reaches it. The timeline's marks are in their side's color, and hovering one shows a card with its moments and, for a fall, the final blow and what the killer took from the fallen | A click highlighting an earlier moment looked like a bug |
| D49 | The result table **(owner, 2026-12-03, V2)** | At a battle's end and in the replay: who survived longest first, then by kills, damage dealt and id; a column with when each fell; hovering HP, damage dealt, damage taken or kills shows who did it | The table did not tell the battle's story |
| D50 | Leaving the result **(owner, 2026-12-03, V2; gameplay)** | The result time (§6) goes from 8 s to 45 s (15 s was tried first, in the same checkpoint), and "Voltar à sala" takes only who clicks it out of the result. The admin may start the next battle while a result still shows: who still looks at it is taken to the new one | The table's cards need more than 8 s, or 15 |
| D51 | The arena's place **(owner, 2026-12-03, V2)** | The room's battle and training center the arena in the room left for it | It hung from the top left corner |
| D52 | Names and numbers **(owner, 2026-12-03, V2)** | A session card shows each participant's shape, the players' too. The room score's number headers align right, over their numbers | Players' shapes did not show on the cards; the score read as misaligned |
| D53 | The lobby lists the rooms **(owner, 2026-12-03, V2)** | Under the combat mode's entry: the open rooms, to enter, and the closed ones with battles, to see their session and replays. Whoever opens the site sees them all, so a room's code no longer keeps anyone out (changes D12): the server's address, the tunnel's, is what is shared only with friends | To find a room again, and an old room's session, as the worlds are listed |
| D54 | A room's name and address **(owner, 2026-12-03, V2)** | Whoever creates a room may name it; its address follows the name as it is typed, as GitLab's slugs do, and may be edited. The address is the room's code, in its link and its session. One that any room had, open or closed, is refused, so nothing stored is overwritten. With no name, a random code as before | With sessions and replays kept, a room tells a story and must be easy to find |
| D55 | Bots' names, and who is human **(owner, 2026-12-03, V2)** | Each bot has a name of its own, from the world's creep names: one per place of the room, so no two bots of a battle share it, the same in every battle there and shown in the form before the start. It shows as a player's name does, a small "bot" beside it where a list would not tell it from a human's (the form, the cards, the replay; not over the arena). A human is told by a faint light behind their shape, in the arena and the lists; their name is plain (a glowing name was tried first and cluttered) | Bots named only by their DNA could not be told apart; with names, the humans must stand out |
| D56 | The standouts' scores **(owner, 2026-12-03, V2; the values and the podium the agent's, provisional; gameplay)** | Each badge is worth points (§6), and the session orders by them: a card's badges the worthiest on top, the cards with a badge by their best one, then by all of theirs, then the newest. This replaces D32's "rarest first". Above the cards, a podium ranks the three with the most points in the session, players and bots (a bot marked as one), by the sum of all their badges; a flawless side's go to each of its creeps. A badge shows its earner's shape and name in their side's color, and a hover card says what earns it and, of the kills it counts, who fell and when. "One against many" is called **"sozinho: N kills"** and asks a side that started with at least 2. The points order the standouts only: they are no part of the room's score | "Um contra todos" read as a winner's feat and a card explained nothing; the owner wants seeing one's name on top of the standouts to be a reward |

## 4. Scope

### In
- The server: rooms next to worlds (create, join by code, reconnect, the admin and its handover, places, start and
  stop a battle, the score, spectators, training), each battle stepped in real time with the battle package; the RTT
  ping; the session in SQLite (its battles, summaries, badges, the room's state to reopen it) and its download; the
  questionnaire's answers.
- The protocol: the room's messages (its state, the admin's commands, a player's choices) and the battle's opening,
  frames and inputs for a room's battle, sharing the world battle's frame format where it fits.
- The client: an entry to the combat mode next to the worlds' lobby; the room screen (the code and link, players and
  spectators with their RTT, the places and DNA pickers, the admin's form with the shortcuts, the arena and the rules
  panel, the score, "play" and "watch", "train", the controls card, the questionnaire); the battle screen for a room's
  battle, drawing what the world's battle screen draws.
- **The session's screens** (D32–D34), the slice's last phase, cut if it delays P.
- The arenas of D17 in `params/arenas/` (closed), and a closed version of the lab's three.
- The harness of §7: a headless room test, the records checked against the events, and a command that opens a room
  with a few tabs for the owner (as `dev:multi` does for a world).
- GDD 06 updated with the gameplay proposals accepted (D17–D19, D22, D24, D31–D33).

### Out
- The world, the economy, the escape and the load (D5); squads and Z commands (G, paused); joining a battle already
  running (the owner chose spectating until the next one).
- Other victory sub-modes (parked in GDD 06); the visual and sound round (after P).
- Client prediction (ADR-0009); accounts, persistence of rooms across a restart, matchmaking, more than one admin.
- The gambits editor in the room (it stays in the lab; bots pick a preset).
- The tunnel, its how-to and the session script with the questionnaire's questions: they are P's.

## 5. Behavior

Requirements in EARS form. **V-** for the room, **B-** for its battles, **T-** for training, **K-** for the records,
**U-** for the client, **S-** for the session's screens.

### The room (server)
- **V-1** When a player creates a room, the server shall make a room with a new unguessable code and that player as
  its admin.
- **V-2** When someone opens a room's link and gives a name, the server shall add them to the room as a spectator,
  with a token that brings them back as the same player.
- **V-3** When a known player reconnects with their token, the server shall restore their role, mode and place.
- **V-4** While the admin is disconnected for longer than the handover time, the server shall make the player
  connected the longest the admin.
- **V-5** When a player switches to "play", the server shall seat them in a free human place of the next battle, or
  keep them waiting for one; when a player switches to "watch", the server shall free their place for the next
  battle.
- **V-6** When the admin changes the form (sides, places human or bot, a bot's DNA, preset or difficulty, locked
  DNAs, the arena, the rules), the server shall keep the seated players whose places still exist.
- **V-7** The server shall refuse a start while a human place is empty, while a battle runs, or with an arena that
  does not fit the sides.
- **V-8** When the room has had nobody connected for the empty-room time, the server shall close it.

### Its battles (server)
- **B-1** When the admin starts a battle, the server shall create it from the room's form, params and each place's
  DNA, every participant with full HP and an empty purse, and step it in real time.
- **B-2** While a battle runs, the server shall apply each human's inputs to the participant of their place only, and
  send the battle's frames to everyone in the room.
- **B-3** When a player of a running battle disconnects, its participant shall play by its DNA's preset gambits until
  the player is back, who takes it again.
- **B-4** When the battle ends, the server shall update the score (D19), write the record (K-1) and, after the result
  time, bring everyone back to the room.
- **B-5** When the admin stops a battle, the server shall end it with no result, no score and no record.
- **B-6** The humans' pause shall work as in the world's battles.

### Training (server)
- **T-1** When a player not seated in a running battle asks to train, the server shall open a private 1×1 for them,
  in the duel arena, against an easy bot of the DNA they chose.
- **T-2** When the admin starts a battle with that player seated, the server shall end their training.
- **T-3** Training shall not change the score or write a record.
- **T-4** A training shall start paused; in it, P shall pause at once, with no countdown to pause, and resume after
  the pause's countdown (D42).

### Records and latency (server)
- **K-1** When a scored battle ends, the server shall store it in SQLite with its summary and badges (D26, D32),
  and its commands shall replay to the same final hash with `geo battle verify --log`.
- **K-5** When the server restarts, it shall reopen each open room from its session (D31), without the battle that
  was running.
- **K-2** The server shall measure each connection's RTT and give it to the room.
- **K-6** While a room socket has answered no ping for the ping timeout, the server shall treat it as closed (D36).
- **K-3** When the admin asks, the server shall give the session (summaries and logs) as one file.
- **K-4** When a player sends the questionnaire, the server shall save the answers with the session.

### Client
- **U-1** The start page shall offer the combat mode next to the worlds: create a room, or open one by its link.
- **U-2** The room screen shall show the code and a copyable link, the players and spectators with their RTT, the
  places and who sits in them, the score, "play" and "watch", "train", the controls card and the questionnaire.
- **U-3** For the admin, the room screen shall show the form (the lab's, with the format shortcuts and the arena), the
  rules panel (D20) and the commands of D13.
- **U-4** When a battle starts, everyone in the room shall see the battle screen: the players controlling their
  creep, the others watching; it shall draw what the world's battle screen draws (the kits, the duelist's signs, the
  countdown, the idle clock, the result table) and show one's own RTT.

### The session's screens (client; the last phase)
- **S-1** The session screen shall list the session's battles as cards, the standouts first (D32), each with its
  cover, format, players, winner, duration and badges.
- **S-2** While the mouse is over a card, the card shall play the battle's replay accelerated inside its cover.
- **S-3** When a card is opened, the replay player shall replay the battle from its stored commands, with play,
  pause, speed and the timeline marked with its best moments (D33), and a list that jumps to each.
- **S-4** The replay in the browser shall reach the stored final hash.
- **S-5** After the room closes, the session's link shall open the session screen read-only.
- **S-6** When a room battle starts while a player with no place in it is on the session screen or the replay
  player, they shall stay there, with a notice that offers to watch it; a player with a place in it is taken to the
  battle (D44).

## 6. Initial parameters (guesses, made to be broken)

The battle's own numbers are the world's (`params/battle.json`, AD3), except the inactivity clock (D35). The room's
are new, in a room params file:

| Parameter | Guess | Note |
|---|---|---|
| Inactivity timeout (the room's default) | 30,000 ms | the owner's; the world's stays 15,000 ms |
| Duel arena (1×1) | 25 × 17 cells | a quarter of the lab's 45 × 29 in area, so a circle cannot kite forever |
| 3×3 arena | 37 × 23 | |
| 5×5 arena | 45 × 29 | the lab's size |
| 1×1×1 arena | 29 × 29 | three zones, a triangle around the center |
| 3×3×3 arena | 41 × 41 | |
| 5×5×5 arena (and 4 sides) | 51 × 51 | a fourth zone for 4 sides |
| Admin handover | 60 s disconnected | |
| Empty room closes | 10 min | |
| Result before going back | 45 s | the announcement, then the table (D40); 5 s until V1, 8 s until V2 (D50) |
| RTT ping | every 2 s | |
| Ping timeout | 6 s with no ping answered | the owner's (D36); provisional |
| Multi-kill | 3 kills by one player in a battle | the owner's "triple kill" |
| Lone winner | the last creep of the winning side at 25% HP or less | the owner's "pouco hp" |
| Flawless | at least 2 per side, no death on the winning side | |
| One against many | 2 kills while last of its side, a side that started with at least 2 | D56 |
| A badge's points | multi-kill 500, one against many 400 (each + 250 per kill past its threshold), lone winner 350, the duelist's combo 300, flawless 200 | D56; the agent's, provisional. A quadra kill is 750 |
| A moment's lead-in | 3 s before it | where the player jumps to |
| Hover preview speed | ×8 | a 2-minute battle in 15 s |

## 7. Harness and acceptance criteria

| Criterion | Target | How it is measured |
|---|---|---|
| Determinism | Every stored battle replays to the server's final hash, on the CLI and in the browser | `geo battle verify --log` on the test's session; a client test (S-4) |
| Records match the battle | Each per-participant counter equals the count of its events in the log; the score equals the results; each badge matches its rule | A server test over a headless room |
| Storage | The session's size per battle-minute reported (a 5×5 of 2 minutes); a restart reopens the room with its score | The headless room test, with a restart |
| Hover preview | The preview starts within 300 ms of the hover for a 5×5 of 2 minutes | A client test, reported |
| A room under load | 2 rooms, 8 players and 4 spectators each, 20 battles mixing humans and bots: no tick later than the next, server CPU per room reported | A headless room test, as the soak test does for worlds |
| Bandwidth | A battle's frames per socket within the junction's watcher budget (16 KB/s) in a 5×5 | The same test |
| Arena presets | Each preset, AI × AI with hard bots, seeds 1–100: median duration and the share of draws reported; no preset with more than a quarter of draws | `geo battle sweep` on the new arenas (informational; V1 judges) |
| Room flows | Create, join, reconnect, handover, seating, refused starts, stop, training, empty-room close | Server tests with a fake clock |
| The world unchanged | `npm run soak`, `geo verify --seed 42` green; `BATTLE_VERSION` unchanged | CI |
| The owner's session | The owner runs a room alone with several tabs at V1 and answers questions 2 and 4 | Checkpoint V1 |

## 8. Test protocol

1. **Tests** (`server`, `protocol`, `client`): §5's requirements; the records against the logs; the closed arenas
   parse and spawn as the lab's do.
2. **Harness:** the headless room test and the sweep on the new arenas (§7).
3. **V1, the owner's session** (a new PLAYTEST group; **split by plan P17**, approved 2026-12-03: V1 after F6 without
   the session screen, and a short **V2** after F7 for the session screen): `npm run dev:combat -- --clients 3` opens a room with three
   tabs; the owner creates battles with the shortcuts, seats the tabs, plays 1×1, 3×3 with bots and a three-side
   battle, switches a tab to watch, trains, stops a battle, passes the admin role, closes a tab mid-battle and brings
   it back, changes a kit switch and imports a params file, restarts the server and gets the room back, downloads
   the session, fills the questionnaire, and goes through the session screen (cards, hover, the player, the
   moments).
   Questions: "could you run it without the terminal?", "which preset felt wrong in size?", "what is missing before
   the friends?".

### Criteria to close the slice
- §7's criteria green, or the owner decides what to do with what failed.
- V1 played; what it asks for is either done or placed (V, P or parked).

## 9. Prerequisites before the `plan.md`

- The owner's acceptance of the agent's proposals (D11–D28, D31–D34) ✅ with the spec (2026-12-03); the gameplay
  ones are in GDD 06.
- **ADR-0011** ✅ `Accepted` (2026-12-03): combat rooms, battles hosted by the server with no world, live in memory,
  their sessions in SQLite, with their own protocol messages.

## 10. Open questions

- The arena presets' sizes and shapes (§6) are the agent's first guess at the owner's example; V1 judges them.
- The badges and the moments (D32, D33) beyond the owner's two examples are the agent's list; V1 judges them.
- The questionnaire's questions belong to P's session script, not to this slice (confirmed at V1).
- **Asked for at V1** (2026-12-03), to place in a later phase: the result drawn over the arena's last state, after a
  transition that announces the winner (the jump to a plain table was abrupt); a controls card large enough to read,
  inviting and in front of a newcomer with time to read it, with **H** pausing the training; "Passar admin para:"
  easier to find (a small select at the bottom of the form).
- **Proposed by the owner at V1, settled the same day:** a capture-the-flag sub-mode waits until **after P** (GDD 06,
  parked); the first playtest talks on **Discord** (GDD 08).
