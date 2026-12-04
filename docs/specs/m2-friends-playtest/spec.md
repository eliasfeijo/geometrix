# M2 spec — The friends' playtest

**Status:** Approved (2026-12-04; §11, the open playtest, approved the same day) · **Date:** 2026-12-03 · **Milestone:** M2 — The ambush ([ROADMAP](../../ROADMAP.md)), slice P
**Related GDD:** [06](../../gdd/06-battles.md) (the combat mode, the kits, the arcane duelist),
[08](../../gdd/08-chronicle-chat-and-console.md) (talking on Discord) · **ADR:**
[0005](../../adr/0005-mvp-deploy-vps-websocket.md) (local playtests through a tunnel),
[0011](../../adr/0011-combat-rooms.md) (combat rooms), [0009](../../adr/0009-prediction-in-the-lab.md) (prediction,
`Proposed`: P's numbers decide it) · **Builds on:** [V's spec](../m2-combat-mode/spec.md) and its
[V1 and V2 records](../m2-combat-mode/tasks.md)

## 1. Hypothesis

Slice V built the combat mode and answered its four questions on the owner's machine only (V1, V2). P asks them
again with friends, over a real network:

1. **Is the battle fun between humans?** Friends who play a battle want another, and the duelist's loop (parry,
   riposte, shadow step, backstab) and the other kits happen between humans, not only against the AI.
2. **Can a newcomer learn it in minutes?** With the large card and a training, a friend who never saw the game plays
   a real battle within about 10 minutes.
3. **Does the real network hold the battle?** Each player's RTT through the tunnel, measured in every battle, against
   what they say about responsiveness. It decides client prediction (ADR-0009, C10).
4. **Can the owner run a session alone?** Seating friends, building battles and collecting the records with no
   terminal after the start.

And, for the owner at P's checkpoint: **what comes after P** — whether the RTS world goes on (G, then E or T) or the
game turns toward the combat mode and another direction (ROADMAP, "The combat mode before P"). P only brings the
evidence; the decision is the owner's.

## 2. What the owner already decided

| Topic | Decision | Where |
|---|---|---|
| What P plays | **Only the combat mode**; the RTS world is not in P | ROADMAP (2026-12-03), V's D1 |
| Where it runs | The owner's machine, a **free tunnel**, no VPS | ADR-0005, ROADMAP |
| Talking | **Discord**; no voice or chat in the game | GDD 08 (V1) |
| What is recorded | Every battle in SQLite, replayable; RTT per player per battle; the questionnaire's answers with the session | V's D26–D29 |
| The questionnaire's questions | Written by P (`params/questions.txt` is a placeholder) | V's §10 |
| Capture the flag | After P | GDD 06, parked |
| G | Paused until P's checkpoint | ROADMAP |

## 3. Scope decisions this spec assumes

All were the **agent's proposals**, **accepted by the owner with the spec** (2026-12-04). None adds gameplay.

| # | Decision | Default (the agent's recommendation) | Alternatives | Why |
|---|---|---|---|---|
| D1 | The tunnel | **Cloudflare Quick Tunnel** (`cloudflared tunnel --url http://localhost:8080`), run **inside WSL** next to the server (§5.1) | Tailscale Funnel as the fallback; ngrok; a named Cloudflare Tunnel; port forwarding (§5.1's table) | No account, no install beyond one binary, an outbound connection (WSL2's NAT and the router do not matter), WebSocket with no setup, Cloudflare edges in Brazil |
| D2 | The tunnel's address changes on each run | Accepted for P (this also answers whether a friend's score line must survive a tunnel restart: no code for P): the tunnel is started once and kept up for the session. If it drops, the owner restarts it and posts the new address on Discord; the friends **enter again with the same name** (§5.1, "If the tunnel drops") | A stable address: Tailscale Funnel (free, needs an account) or a named tunnel (needs a domain, not free) | A room's token is kept per origin (`localStorage`): a new address is a new origin, so the friend is a new player in the room. The session, its battles and the score so far stay; only that friend's line in the score splits |
| D3 | The server for P | The `main` build (`npm run build`), `npm run server` on port 8080, with a **new database** on WSL's own disk (`GEO_DB=~/geo-p/p.db`) and the default room params. Nothing else heavy runs on the machine during the session (no sweeps, lanes or `dev:*`) | The V2 database | A new database lists only P's room in the lobby (D53 lists every room to whoever opens the site); SQLite on `/mnt/c` is slow; the session must not compete for the CPU |
| D4 | The lobby's world entry | **No code:** the script tells the friends to use only "Modo combate" | A server option that hides "Novo mundo" | A friend who creates a world starts a bot world on the owner's CPU, but a sentence on Discord prevents it; G is paused, so no world code for P |
| D5 | Rules during the session | The room's **default params** (AD3's values, every kit on, the 30 s inactivity clock), **unchanged** for the whole session; the rules panel is not used | One block with a kit experiment | Battles comparable with each other and with V1 and V2; the one controlled experiment (the square's wind-up) was decided before P |
| D6 | Pre-flight | Before the session, two checks from outside the machine: **(a)** the agent runs `soak:room` with its clients going **through the tunnel** (a new `--via <url>` option: the server stays local, the clients connect to the tunnel's address); **(b)** the owner opens the tunnel's address on a **phone on mobile data** (no Wi-Fi), enters the room as a spectator and watches a battle, its RTT shown next to its name | (b) with one friend playing a 1×1 instead of the phone | ROADMAP's "tested from outside the owner's network (WSL2 included)". (a) measures the bytes per socket through Cloudflare (with no compression, §5.1) and drops; (b) measures a real outside RTT with zero friends' time |
| D7 | The session script | Groups P-0 to P-6 (§5.2), about **2 hours**, played as **sequential groups, each sent on its own** to the owner on the day, re-planned from what came before (as V1 and V2) | One fixed script read in advance | The way every earlier checkpoint ran; the friends' number and pace are only known on the day |
| D8 | The questionnaire | **The game's form** (V's D28): 10 questions (§5.3), in Portuguese, **free text**, scales written into the question ("de 0 a 10") | A Google Form | The answers stay with the session and its battles, by name; free text keeps V's form unchanged |
| D9 | The debrief | After the form, **10–15 min of open talk on Discord**, with the owner's notes; **not recorded** | Recording the call, with everyone's consent | Notes are enough for a first playtest, and nobody needs to consent to a recording |
| D10 | The friends in the repo | The P record in the repository names the friends **J1, J2, …**, never by name; the database, the session file and the answers stay in `runs/` (ignored by git) | Real names | The repository may become public; the friends did not agree to be named in it |
| D11 | The report | A small `geo room report <session.json>` (in `apps/cli`) writing `runs/<id>/room.md`: per battle (format, duration, winner or draw, the humans), per player (battles, DNAs, wins, kills, deaths, the kit moves, **RTT median and p95 per battle**) and the answers | The agent reads the session JSON by hand | The checkpoint's two decisions (prediction, what comes after P) rest on these tables; by hand, 15 battles × 8 players is error-prone. Small, and it reads the file the session already exports |
| D12 | Prediction's decision rule (provisional) | **No prediction** if every friend's p95 RTT is ≤ 100 ms in most battles **and** at most one friend reports delay in question 8; **prediction is planned after P** if any friend's p95 is > 150 ms in most battles **or** two or more report delay; in between, the owner judges at the checkpoint | The owner judges with no rule | The lab's blind F5 checkpoint graded the grid 4 or more up to 100 ms (ADR-0009); 150 ms is the PLAYTEST's comparison point. Guesses, to break |
| D13 | A plan | **No `plan.md`:** the code is two small items (D6's `--via`, D11's report); this spec and a short `tasks.md` | A `plan.md` | The spec-slice skill: a small slice may skip the plan with the owner's OK |

## 4. Scope

### In

- The tunnel's how-to in [PLAYTEST](../../PLAYTEST.md), with the fallback, run and checked from outside (D1, D6).
- `soak:room --via <url>` (D6) and its pre-flight reading (bytes per socket on the wire, with no compression through
  the tunnel (§5.1), RTT, drops).
- The questionnaire in `params/questions.txt` (§5.3).
- The session script as PLAYTEST groups (§5.2), and the message the owner sends the friends beforehand (§5.2, P-0).
- `geo room report` (D11).
- The session itself (checkpoint P) and its record, with the owner's decisions.
- Fixing what blocks the session, if the pre-flight finds it (a tunnel or connection bug). Anything else found goes
  to the record.

### Out

- The RTS world, G, E and T; the world's validations listed for P in the dashboard (junction F4, F5, F7, J6, R's F1
  record) wait with the world.
- Client prediction (decided at the checkpoint, D12), a VPS deploy, accounts.
- Voice or chat in the game (Discord, GDD 08), capture the flag, new arenas, rules or modes.
- Balance changes before the session; readability changes (V's D10: the questionnaire asks what was confusing).
- Mobile play: the game needs a keyboard (a phone only watches, D6).

## 5. Behavior

### 5.1 The tunnel

**Recommended: Cloudflare Quick Tunnel**, inside WSL, where the server runs:

```sh
# once: the cloudflared binary for Linux amd64, from Cloudflare's GitHub releases, in ~/bin
cd /mnt/c/Users/Elias/workspace/geometrix && npm run build
GEO_DB=~/geo-p/p.db npm run server          # terminal 1
cloudflared tunnel --url http://localhost:8080   # terminal 2: prints https://<random>.trycloudflare.com
```

The client already builds `wss://` from an `https://` page, so nothing changes in the code. The how-to in PLAYTEST
also covers: checking the address from the phone (D6b), keeping both terminals and the machine awake (no sleep on
Windows during the session), and where the session file is downloaded ("Baixar sessão", the session screen).

**Known limits** (Cloudflare's docs, 2026): a Quick Tunnel is for testing, with no uptime guarantee; a **new random
address** each run (D2); **200 in-flight requests** at most (a session needs about one WebSocket per friend plus the
page's files: far below, though whether a WebSocket counts against it is not documented); no Server-Sent Events (the
game does not use them).

**No compression through the tunnel** (the agent's check, 2026-12-03, `cloudflared` 2026.12.0): the same WebSocket
handshake offering `permessage-deflate` gets `Sec-WebSocket-Extensions: permessage-deflate` back from the server
directly, and **no extension** back through a Quick Tunnel. So V's D38 does not reach the friends: every frame
crosses the tunnel as plain JSON. By V1's offline readings, a friend receives ~3 KB/s in a 1×1, ~14–19 KB/s in a 3×3
or 3×3×3 and **~22–30 KB/s** in a 5×5 or 5×5×5, instead of ~0.4–1.9 KB/s compressed: above V's 16 KB/s budget, but
under 0.3 Mbit/s each, so not a blocker for a friend. What adds up is the **owner's upload**: every socket through the
tunnel (each friend and spectator; the owner's own tab on `localhost` does not cross it) sends the whole battle, so
about 10 sockets in a 5×5 is ~250–300 KB/s, **~2–2.5 Mbit/s of upload**. D6a measures the real bytes per socket.
The check did not establish whether the edge or `cloudflared` drops the extension; Tailscale Funnel (a TCP proxy)
would likely keep it.

**The owner's connection** (a speed test, 2026-12-04, wired, to a server in the same city): **306 Mbit/s up**, 218
down, 4 ms idle ping. The session's ~2.5 Mbit/s is under 1% of the upload: compression does not matter for P. The
same test read **150 ms of ping while the upload was saturated** (bufferbloat): anything else that fills the upload
during a battle (a cloud backup, a sync, Discord's screen share) would raise every friend's RTT, so the P-0 checklist
has them off, and Discord carries voice only.

**If the tunnel drops** during the session: the battle running goes on for the friends still connected and the
disconnected ones' creeps fight by their gambits (V's D22, D36). The owner restarts `cloudflared`, posts the new
address on Discord, and each friend opens it, enters the room from the lobby and types the **same name** (D2).

**The alternatives**, for the record and as the fallback:

| Option | Account | Address | Latency path | Limits and friction | Verdict |
|---|---|---|---|---|---|
| **Cloudflare Quick Tunnel** | None | Random, new per run | Friend → nearest Cloudflare edge → Cloudflare's network → the edge `cloudflared` holds | 200 in-flight requests; testing only; no SSE; **no WebSocket compression** (§5.1) | **Recommended** |
| Tailscale Funnel | Tailscale (free) | **Stable** (`<machine>.<tailnet>.ts.net`) | Friend → a Tailscale relay → the machine; relay locations not published | Bandwidth capped at an unpublished level (one report: ~1 Mbit/s; P needs ~0.2); TLS ports 443/8443/10000 only; `tailscaled` in WSL | **Fallback** if D6 fails with Cloudflare, or if the owner prefers a stable address |
| ngrok (free) | ngrok | Random (or one free static domain) | Friend → ngrok edge (fewer regions) → the machine | An **interstitial warning page** before the site for every new visitor; monthly bandwidth cap; free-plan terms changed often | Not recommended: the interstitial confuses friends |
| Named Cloudflare Tunnel | Cloudflare | Stable, on the owner's domain | As the Quick Tunnel | Needs a domain on Cloudflare (not free) | Later, if P is repeated often |
| Port forwarding | None | The home IP | Direct | Brazilian ISPs often use CGNAT; WSL2 needs a Windows port proxy and firewall rule; exposes the home IP | Rejected |

### 5.2 The session script (outline; the groups are written in PLAYTEST)

About **2 hours**, the owner as admin and on Discord. Each group has a goal and a stop condition; the agent sends one
group at a time on the day (D7). Battle formats assume 3 to 7 friends (open question 1); bots fill the empty places.

| Group | Time | What happens | Answers |
|---|---|---|---|
| **P-0 — Before** (the day before and 30 min before) | — | The owner sends the friends a short message: a computer with a keyboard, Chrome or Firefox, headphones, Discord; "use only Modo combate". 30 min before: on the owner's machine, nothing else uploading (backups, syncs; no screen share, §5.1); server, tunnel, phone check (D6b), the room created and **named** (e.g. "Playtest 1"), its link posted on Discord | Q4 |
| **P-1 — Arrival and training** | ~15 min | Each friend opens the link, types a name; the large card opens by itself (first visit). Each one **trains** (1×1 against an easy bot) until they feel ready, while the others arrive. The owner watches each RTT next to the names | Q2, Q3 |
| **P-2 — Together against bots** | ~15 min | 2–3 battles of **all humans on one side** against bots (e.g. 3×3 or 5×5 with hard bots), free DNA. Low pressure, first teamwork | Q1, Q2 |
| **P-3 — Humans against humans** | ~30 min | Teams mixed by the owner, bots filling: 3×3, 5×5, and a three-side format (1×1×1 or 3×3×3). Teams reshuffled each battle so nobody always loses | Q1, Q3 |
| **P-4 — The duelist** | ~15 min | One or two battles with **every place locked to the triangle**, then **1×1 duels between humans**, the winner stays (the others watch) | Q1 (the loop between humans) |
| **P-5 — Free, and a friend as admin** | ~15 min | The owner passes the admin role to a friend ("tornar admin"), who builds the next battles as the group asks | Q4, Q1 |
| **P-6 — Questionnaire and talk** | ~15 min | Everyone opens **"Questionário"** and sends it **before the room closes** (a closed room refuses answers); then the open talk on Discord (D9). The owner downloads the session ("Baixar sessão") and stops the server and the tunnel | All |

During the session the owner does not change the rules (D5) and notes only what the game does not record: who
struggled, what they said aloud, any stutter, any restart.

### 5.3 The questionnaire (`params/questions.txt`, one question per line)

In Portuguese, like the rest of the UI. Free text; about 5 minutes.

1. De 0 a 10, quanto você quer jogar de novo? O que mais pesou na nota?
2. Qual foi o melhor momento da sessão para você?
3. O que foi frustrante, chato ou injusto?
4. Com qual forma (quadrado, triângulo, círculo) você mais gostou de jogar, e por quê? Alguma pareceu forte ou fraca demais?
5. Jogando de triângulo: você conseguiu aparar, contra-atacar, dar o passo das sombras ou acertar pelas costas? O que foi difícil?
6. Depois de quanto tempo você sentiu que estava jogando e não mais aprendendo? O cartão de controles e o treino ajudaram?
7. O que ficou confuso na tela (quem é quem, quem acertou quem, o que significa cada sinal)?
8. O jogo respondeu na hora aos seus comandos? Em algum momento travou, pulou ou atrasou?
9. O que você preferiu: lutar junto com os outros, contra eles, ou os duelos 1×1? E os bots: fáceis, justos ou difíceis?
10. Seu computador, navegador e conexão (cabo ou Wi-Fi), e qualquer outra coisa que queira contar.

Questions 1–3 and 9 answer hypothesis question 1; 4–5 the kits and the duelist; 6–7 question 2; 8 and 10 question 3
(next to each one's RTT).

### 5.4 After the session

1. `npm run geo -- battle verify --log session.json`: every battle replays to its hash.
2. `npm run geo -- room report session.json` (D11), and the agent writes P's record in `tasks.md`: the tables, the
   answers condensed by question with J1…Jn (D10), the owner's notes, the pre-flight's readings.
3. **Checkpoint P** with the owner (§7): the decisions go to the ROADMAP, ADR-0009 and the GDD.

## 6. Initial parameters (guesses, made to be broken)

| Parameter | Guess | Note |
|---|---|---|
| Friends | 3–7 | Open question 1; a 5×5 needs at most 10 seats, bots fill the rest |
| Session length | ~2 h | P-1 to P-6 |
| Scored battles | ≥ 12 | ~3–5 min each with the 45 s result |
| Pre-flight soak through the tunnel | `soak:room -- --via <url>`, the default 2 rooms × 4 battles (~7 min) | D6a |
| Prediction thresholds | p95 RTT 100 ms / 150 ms | D12 |
| "Wants to play again" | median ≥ 7 of 10 in question 1 | A signal for the checkpoint, not a gate |

## 7. Harness and acceptance criteria

| Criterion | Target | How it is measured |
|---|---|---|
| The tunnel from outside | The phone on mobile data opens the lobby and watches a battle; its RTT shows | D6b, before the session |
| Through Cloudflare | `soak:room --via`: 0 dropped sockets, every session replays to its hash; bytes per socket recorded (§5.1) | D6a's report |
| Every battle recorded | Every scored battle has a record, replays to its hash, and has an RTT for every connected human | `battle verify --log`, D11's report |
| The session ran | ≥ 12 scored battles; every friend played ≥ 4 and trained at least once; each DNA played by a human in ≥ 3 battles; ≥ 1 battle all triangles | D11's report |
| The owner alone | No terminal after the start, except a tunnel restart; restarts recorded | The owner's notes |
| The questionnaire | Every friend sent it | The session's answers |
| Prediction | Decided by D12's rule or by the owner at the checkpoint | The record |

## 8. Test protocol

1. **F1 (agent):** `soak:room --via`, `geo room report` (tested on a V2 session file), `params/questions.txt`, the
   PLAYTEST section (the tunnel's how-to and groups P-0 to P-6). `npm run check` green.
2. **Pre-flight (agent, then owner):** the agent runs D6a with a Quick Tunnel; the owner runs D6b with the phone and
   reads the questionnaire in the game. If D6 fails, the fallback tunnel (§5.1) and D6 again.
3. **The session** (checkpoint P), on the day, group by group.
4. **The record and the decisions** (§5.4), then the slice closes.

### Checkpoint P: the owner's questions

1. Is the battle fun between humans? Which DNA, format and moment carried it, and which hurt it?
2. Client prediction: D12's reading, and the owner's call (ADR-0009 accepted, rejected or left `Proposed`).
3. What comes after P: the RTS world goes on (G, then E or T), or the combat mode becomes the game's direction, or
   something else. The ROADMAP's next slice.
4. Another playtest: when, and whether it needs a stable address (a named tunnel or a VPS, ADR-0005).

### Criteria to close the slice

The session played, §7's criteria met or their failure recorded, the record in `tasks.md`, and the owner's answers to
the checkpoint's questions in the ROADMAP (and ADR-0009 and the GDD where they apply).

## 9. Prerequisites before the tasks

- The owner's acceptance of D1–D13: done (2026-12-04). By D13 there is no `plan.md`; the phases are in
  [tasks.md](tasks.md).
- No new ADR: the tunnel is ADR-0005's own decision; D12 feeds ADR-0009 without changing it.

## 10. Open questions

Still open at the approval; answered when the session is booked (they shape P-0's message and the formats, not the
code):

1. **How many friends, and when?** The formats and the session's length assume 3–7 on one evening. *Partly answered (2026-12-04): the owner and 3 friends in Brazil; the date is hard to book (hence §11).*
2. **Where are they?** All in Brazil is assumed (Cloudflare edges near them); a friend abroad changes D12's reading. *Answered (2026-12-04): the 3 in Brazil; a friend in the US plays an individual session, read apart (D25).*
3. **Do the friends play on Windows with Chrome or Firefox?** The game was played only on the owner's browsers.

## 11. The open playtest (amendment, 2026-12-04)

**Why.** Booking one evening with every friend is hard (F2's record). The owner asked for a second way to run P:
an **open room** that runs by itself all day through the tunnel, its link posted in an IT networking group of
people the owner does not know, so whoever comes plays. It needs a room with **no human running it** and the
**minimum protection against abuse** a public link asks for. The friends' session (§5.2) still happens when it can
be booked; the US friend's session runs apart (D25). The owner decided D14–D25 in a design round on 2026-12-04 (each
the agent's recommendation); the details marked *proposal* are the agent's, approved with this amendment.

**Scope warning:** this grows P from two small tools to a server mode, an automatic room and client changes (the
CLAUDE.md scope guard): the owner chose it knowingly, to unblock the playtest. At the approval the owner added the
phone fixes and the result bug (D26–D29) to the same round, since the open link will reach phones.

### 11.1 Decisions

| # | Decision | Detail |
|---|---|---|
| D14 | **The server creates the open room** | An option at the server's start (`GEO_OPEN_ROOM="<name>"`) creates the room (or reopens it after a restart, by its address) and prints an **admin link** for the owner. The room runs with no human admin: the admin role never passes to anyone else, and the room never closes for being empty while the server runs. The owner's link can do everything an admin does today, plus D22 |
| D15 | **The room starts battles by itself** | While nothing runs and at least one connected player is in "Jogar", the next battle starts `open.startDelayMs` after the room is back from the result (**15 s**, provisional: about 1 min from one battle's end to the next, with the 45 s result). Everyone sees the countdown. A battle the admin starts by hand also counts. *Amended by D31–D33 at O4's checkpoint* |
| D16 | **Together, then against** | The room alternates: one battle with **every human on one side** against bots, the next with the **humans spread over the sides** (each side's first places before any side's next, as the soak does), bots filling the rest. One human always plays with bots on their side. Humans that do not fit one side play spread |
| D17 | **Format and arena drawn** | Among the six presets (1×1, 3×3, 5×5, 1×1×1, 3×3×3, 5×5×5), at random among those where the battle's humans fit; with more humans than places, the latest to arrive wait for the next battle |
| D18 | **Places left become bots; DNAs in turn, opt-out** | A human place nobody takes is a bot; a start is never blocked by an empty place. Each player has an **"Alternar DNA"** option, **on by default**: each battle gives them the next DNA in turn (square, triangle, circle). Unchecked, they keep the DNA they pick, battle after battle (owner, at the approval). Either way the DNA can be changed until the start. Only in the open room: in other rooms the admin's form decides, as today |
| D19 | **Bots on normal** | Every bot of the open room plays at the **normal** reaction, with its DNA's default preset; bot DNAs spread over the three |
| D20 | **Only the open room** | In open mode visitors can **neither create rooms nor worlds**: the lobby shows only the open room, `POST /api/rooms` and `POST /api/worlds` are refused, and the world's socket `/ws` refuses upgrades. Plus a cap of **`open.maxPlayers` 40** players in the room and **`open.joinsPerMinute` 6** new players per address per minute (the visitor's IP as Cloudflare forwards it, `CF-Connecting-IP`; the socket's address otherwise). Both provisional |
| D21 | **Away players go back to watching** | A seated human who sent **no input during a whole battle** goes back to "Assistir" after it, with a notice saying why; "Jogar" again brings them back |
| D22 | **"Expulsar"** | The admin removes a player from the room: their place is freed (a bot from the next battle), their browser's token is refused from then on (a "you were removed" screen). Only that browser: someone insisting comes back from another one |
| D23 | **The questionnaire invites** | After a player's **3rd battle played** (`open.questionnaireAfter`, provisional), a notice invites them to answer, once per player; the "Questionário" button stays. A room that never closes always accepts answers |
| D24 | **Recording notice** | The name form of the open room says, before entering: *"As batalhas são gravadas e seu nome aparece no placar e nas gravações. É um teste."* |
| D26 | **Nothing but text is selectable** | A long press on the arena (or on any game drawing: creeps, actors, the session's covers) selects nothing and opens no callout on a phone; on the desktop the same drawings cannot be selected either. Text stays selectable (owner, 2026-12-04, with the approval; for every room, not only the open one) |
| D27 | **The arena fills the phone's height** | On a phone the arena grows or shrinks to fit the screen's height (at most 100% of the visible height), with no inner scroll, and takes priority over the panels that compete for the space; the desktop layout does not change (owner, 2026-12-04) |
| D28 | **The session as a feed on a phone** | On a phone the session's battle cards come one per screen, and the visible card's preview plays by itself, like videos in a social feed; no long press needed. The desktop's grid and hover preview do not change (owner, 2026-12-04) |
| D29 | **Entering during a result** (a bug the owner found) | Today a player who enters a room while a battle's 45 s result runs is taken to that result, with the whole 45 s on its counter, and then back to the room early when the server's time ends. Fix (*the agent's proposal, owner 2026-12-04*): **who enters during the result lands in the room** (the battle stays reachable from "Última batalha"); and wherever the result is shown, **its counter is the server's remaining time**, so a player who reconnects into it reads the true seconds |
| D30 | **The link preview** | A shared link of the lobby or of a room shows a preview in chat apps: an image of the game's shapes and name (1200×630), and the room's name for a room's link (only the open room's in open mode, D20). The server writes the tags into the page, since previews do not run the client (owner, 2026-12-04, during O3: "OG images e tags para compartilhamento da sala e lobby, conforme fizer sentido") |
| D31 | **Bot battles while nobody plays** | While someone is in the room and nobody is in "Jogar", the room still starts a battle `open.startDelayMs` after it is back from a result: a format and arena drawn among D17's six, **every place a bot** (D19: normal, each DNA's default preset, DNAs spread). A battle, bots' or not, runs to its end and its result: "Jogar" is reached on the room's screen between battles and during a result, as today, and whoever presses it plays in the next battle, by D15–D18 (owner, O4's checkpoint, 2026-12-04) |
| D32 | **The countdown restarts** | Whenever the next battle's humans change (someone presses "Jogar" or leaves it, enters or goes), the room's start goes back to the full `open.startDelayMs` (15 s), and every page shows the new time (owner, O4's checkpoint) |
| D33 | **The countdown as a banner** | A large banner at the top of the room's screen and of the result: **"Próxima batalha em N s"**. During a result, N is the result's time left plus `open.startDelayMs`, with the parts under it: "(placar X s + preparo 15 s)". On the battle screen of a bots' battle the spectators read "Batalha de bots: no fim dela, aperte Jogar para entrar na próxima" (owner, O4's checkpoint; the agent's text) |
| D34 | **Bots' battles recorded, marked** | A bots' battle is recorded like any other (the session, the replay, its hash) and marked as **bots only**: `geo room report` counts them apart from the visitors' battles, and the session's cards say "só bots" (owner, O4's checkpoint) |
| D25 | **The US friend apart** | The individual session with a friend in the US is read **apart** from the Brazilian players for D12: it is the high-RTT case, which the owner judges at the checkpoint |

### 11.2 What stays

The room's rules are the default params, unchanged (D5); the room is recorded as any other (D26–D29 of V); `geo room
report` and `battle verify --log` read its session as they read any. The friends' session (§5.2) may still run in a
normal room of the same server, or in the open room. The open mode is a server option: without `GEO_OPEN_ROOM` the
server behaves as today.

### 11.3 The open playtest's script (outline)

1. **Pre-flight** (agent): the open room under `soak:room --via` (D6a again, the room starting its own battles), and
   the protections checked from outside: no room or world created, `/ws` refused, the caps.
2. **The owner's check:** the server in open mode and the tunnel; the admin link on the PC, the visitor's view on the
   phone; one battle started by the room itself.
3. **The open day:** the owner posts the link in the group with a short message (Portuguese, in PLAYTEST), leaves the
   server and tunnel up, looks in from time to time through the admin link (expelling if needed), and at the end
   downloads the session. Discord is not part of it.
4. **The record:** as §5.4, with the visitors named V1…Vn in the repository (D10's rule) and their RTT reported apart
   from the friends'.

### 11.4 Criteria

| Criterion | Target |
|---|---|
| The room runs alone | Every battle of the day started by the room (or the admin); no restart needed except a tunnel's |
| Protection | No room or world created by a visitor; no player over the caps; expulsions recorded in the owner's notes |
| Records | Every battle replays to its hash; RTT for every seated human |
| Answers | At least a few visitors answer (no target: a signal) |

### 11.5 Open questions of the amendment

1. ~~When is the open day, and which group gets the link?~~ Answered at O4's checkpoint: 2026-12-04, after O5, in a
   WhatsApp community group (not named in the repository, at the owner's request).
2. ~~The admin's name in the room~~ Answered at the approval: `GEO_OPEN_ADMIN`, default "Admin".
