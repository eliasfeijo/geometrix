# M2 tasks — The friends' playtest

**Status:** F0 ✅ (spec approved 2026-12-04, no plan by D13); F1 ✅ (2026-12-04); **F2 in progress** (D6a ✅, D6b ✅; the session to book); **O (the open playtest, spec §11) approved** 2026-12-04; O1 ✅; O2 ✅; O3 ✅; O4: the pre-flight done, the checkpoint's first round answered; **O5 ✅** (D31–D34, 2026-12-04); **next: the checkpoint's second round** (PLAYTEST group O-0), then the open day. Branches `m2/playtest-f<n>-<slug>` (skill
`commit`).
**Spec:** [spec.md](spec.md)

## F0 — Spec

- [x] Spec approved (2026-12-04), D1–D13: Cloudflare Quick Tunnel in WSL, the session script P-0 to P-6, the
      questionnaire, the pre-flight, the report, prediction's provisional rule, no `plan.md`
- [x] Checked before the approval (2026-12-03 and 04): `cloudflared` 2026.12.0 in `~/bin` serves the page, the API
      and the room's WebSocket through a Quick Tunnel; no `permessage-deflate` through it; the owner's upload 306
      Mbit/s, 150 ms of ping with the upload saturated (spec §5.1)

## F1 — Tools and docs (agent)

- [x] `soak:room --via <url>`: the server stays local on `--port`, the soak's clients (HTTP and WebSocket) go to the
      given address; the report records the address, the extensions negotiated and bytes per socket per second on the
      wire, as today (D6a). Tests for the option's parsing and the client's base address
- [x] `geo room report <session.json>` in `apps/cli`, writing `runs/<id>/room.md`: per battle (format, arena,
      duration, winner or draw, the humans and their DNAs), per player (battles, DNAs, wins, kills, deaths, the kit
      and duelist moves, RTT median and p95 per battle, trainings if the session holds them) and the answers by
      question; players by name in `runs/` (the record in the repo uses J1…Jn, D10). Tested on a small session
      fixture; run once on a V2 session file (D11)
- [x] `params/questions.txt`: the ten questions of spec §5.3, one per line; checked in the game's form
- [x] [PLAYTEST](../../PLAYTEST.md): "The friends' playtest (checkpoint P)", with the setup (spec §5.1: server,
      tunnel, the phone check, nothing else uploading, keeping the machine awake, "Baixar sessão"), what to do if the
      tunnel drops, the fallback (Tailscale Funnel) in short, the message to the friends (P-0) in Portuguese, and the
      groups P-0 to P-6 as outlines to re-plan on the day (D7)
- [x] `npm run check` green; the dashboard's Now updated

### F1 record (2026-12-04)

Branch `m2/playtest-f1-tools`. No owner question was needed: F1 adds no value or rule.

**Delivered.**
- `npm run soak:room -- --via <url>` (`apps/server/src/soak-room*.ts`): the server stays local on `--port`; the
  clients' HTTP and WebSocket go to the given origin (`clientBase`: `https` gives `wss`); the sessions are still
  downloaded from `localhost`. The report adds the clients' address, each socket's negotiated extensions (`none` when
  the tunnel drops compression) and the sessions' RTT (the server's pings to every player, spectators included).
  Smoke run through a second origin of the same server (`--via http://127.0.0.1:8087`, 1 room, one 5×5 of 109 s): 0
  drops, the session replays, `permessage-deflate` on 12 of 12 sockets, RTT median 6 ms and p95 at most 11 ms, 0
  late ticks; per socket 2.6 KB/s on the wire (compressed) and **31.7 KB/s of frames' JSON** plus 1.6 KB/s of
  roomState. So through the tunnel, with no compression, expect **~33 KB/s per socket in a 5×5**, a little above the
  spec §5.1 estimate (22–30): about 10 sockets would be ~2.7 Mbit/s of the owner's upload, still under 1% of it.
- `npm run geo -- room report <session.json>` (`apps/cli/src/room-report.ts`, `runs/<id>/room.md`): spec §7's
  readings (scored battles, fewest battles by a player, battles with a human on each DNA, all-triangle battles,
  humans with no RTT, who did not send the questionnaire), the battles table, the players table, the kit and duelist
  moves, RTT per player against D12's lines (≤ 100, 101–150, > 150 ms per battle's p95) and per battle, and the
  answers under each question (`--questions`, default `params/questions.txt`, now read through
  `@geometrix/server/room`'s `readQuestions`). Run on V2's session (room `ND6E15YN4MAX`, from a copy of the integration
  checkout's database): 3 battles, 1 player, one of them a 4 × 5 in `tres-5x5x5` (the report read it right).
- `params/questions.txt`: the ten questions of spec §5.3, word for word; seen in the game's form on a real server
  (Playwright): ten numbered questions with "Enviar" below, the dialog scrolls.
- [PLAYTEST](../../PLAYTEST.md), "The friends' playtest (checkpoint P)": setup, the end, the tunnel dropping, the
  fallback, the message to the friends and the groups P-0 to P-6 with answer templates.

**Interpretations to validate** (in F2 or at P):
1. **Trainings are not in the session file** (only scored battles and answers): the report says so, and §7's
   "trained at least once" comes from the owner's notes (P-1's stop condition asks for it).
2. The report's RTT tables count only the battles each player **played**; a watcher's RTT is in the session but not
   in the tables. The soak's RTT line counts every player (spectators included).
3. The report numbers sides from 1 ("side 1"), as a person would; the summary and the soak's console count from 0.
4. `--via` takes an origin only (`http(s)://host[:port]`, no path, query or user).
5. The wire bytes come from the socket's `bytesRead`; on `wss` that should be the WebSocket bytes after TLS (Node
   counts the TLS socket's cleartext), not checked: F2 compares them with the frames' JSON.
6. **The owner's tab is on `localhost`**, so its "copiar link" gives a `localhost` address: PLAYTEST has the owner
   post the tunnel's address with `?room=playtest-1` instead. No code for P (D4's spirit); a candidate fix after P.
7. The Tailscale Funnel commands in PLAYTEST were not tried (the fallback only runs if F2's D6 fails).

## F2 — Pre-flight

- [x] D6a (agent): a Quick Tunnel to the soak's server and `soak:room -- --via <url>` with the default rooms and
      battles: 0 dropped sockets, every session replays to its hash; bytes per socket and RTT recorded here
- [x] D6b (owner): the tunnel's address on a phone on mobile data, the lobby, a room as a spectator, a battle watched,
      its RTT read next to its name; the questionnaire read in the game
- [ ] If D6 fails: the fallback tunnel (spec §5.1) and D6 again
- [ ] **Checkpoint:** the owner books the session and answers the spec's open questions 1–3 (how many friends and
      when, where they are, their systems and browsers)

### F2 record (2026-12-04)

Branch `m2/playtest-f2-preflight`.

**D6a (agent), passed.** A Quick Tunnel from WSL (`cloudflared` 2026.12.0, `--no-autoupdate`), to the soak's server
on 8087; the address took about 5 s to come after "Requesting new quick Tunnel" (no error, only quic-go's UDP buffer
warning), on Cloudflare's **Rio de Janeiro edge** (`gig09`, QUIC). `npm run soak:room -- --via
https://<random>.trycloudflare.com`, the default 2 rooms × 4 battles, 9.4 min (run `soak-room-20261204-143851-s42`):

| Criterion | Reading |
|---|---|
| Sockets | 24 (16 players, 8 spectators) created rooms, joined and played through the tunnel; **0 dropped** |
| Battles | 8 played (four 5×5, two 3×3×3, a 3×3, a 1×1), 705 battle-seconds, 1 draw; inputs refused: `noBattle` 6 (keys sent as a battle ended) |
| Replays | Both sessions, every battle at its hash |
| Server | 0 late ticks of 14,092 (p99 2.3 ms, max 15.4 ms); 4.0% of one core for both rooms; 151 MB |
| Compression | **None on 24 of 24 sockets**: the tunnel drops `permessage-deflate`, as the spec's check found |
| RTT (server's pings, 96 player-battles) | Median of the battles' medians **18 ms** (worst 21); p95 median **26 ms**, worst **100 ms** |

Bytes per socket per second during battles (KB, the wire = what each socket read):

| Format | Wire mean | Wire worst | Frames' JSON mean | roomState mean |
|---|---|---|---|---|
| 1×1 | 9.3 | 9.4 | 7.6 | 1.6 |
| 3×3 | 21.3 | 21.4 | 19.5 | 1.6 |
| 3×3×3 | 25.2 | 25.7 | 23.3 | 1.7 |
| 5×5 | 29.7 | 32.8 | 27.8 | 1.8 |

**Reading.** The tunnel holds the session's load with nothing dropped. A friend receives up to ~33 KB/s (~0.27 Mbit/s)
in a 5×5; ten sockets through the tunnel are ~300 KB/s (~2.4 Mbit/s) of the owner's 306 Mbit/s upload, as spec
§5.1 expected. The wire is the JSON plus 9–11 bytes per frame (WebSocket headers, pings, acks): `bytesRead` on `wss`
counts the cleartext WebSocket bytes, not TLS (**F1 interpretation 5 confirmed**). The RTT is the machine's own round
trip through the Rio edge and back (the soak's clients run on the same machine), so a friend's RTT will be this
**plus their own path to their nearest edge**; the 100 ms worst p95 is one player-battle, the rest stayed near
26 ms. The 16 KB/s budget (V's spec) is over in every format but the 1×1, as expected with no compression: a reading,
not a P gate (spec §5.1).

**D6b (owner), passed** (2026-12-04, a server and tunnel the agent started on 8080 with a scratch database; Rio
edge `gig11`). The phone on mobile data opened the lobby and the room at once (the owner's first look at the game on
a phone) and watched a 1×1 the owner played: fluid as a spectator; playing needs a keyboard, as expected. Its RTT
stayed around **50–100 ms**, oscillating, with no slowness felt in the battle or the interface. The questionnaire read
in the game: no change. The new address answered `curl` only a few seconds after `cloudflared` registered (DNS), so
PLAYTEST should say to wait ~10 s before posting it.

**The session (open questions 1–3), partly answered:** the plan is the owner and **3 friends in Brazil**, the date
still being arranged; and a **separate, individual session with a friend in the US** (open question 2: a friend
abroad, whose RTT to the owner's machine D12 reads apart). Systems and browsers not known yet.

## O — The open playtest (spec §11, approved 2026-12-04)

Branches `m2/playtest-o<n>-<slug>`. No `plan.md` (D13): the technical choices are made per phase and recorded here.

### O1 — The open mode and its protections (server, protocol)

- [x] `params/room.json` `open` (`startDelayMs` 15000, `maxPlayers` 40, `joinsPerMinute` 6, `questionnaireAfter` 3),
      in the room params' schema; provisional
- [x] `GEO_OPEN_ROOM` (and the admin's name): the server creates the open room, or reopens it by its address after a
      restart, and prints the admin link; the admin role never passes on and the room never closes for being empty
      (D14)
- [x] Open mode refuses `POST /api/rooms`, `POST /api/worlds` and the world's `/ws`; `GET /api/config` names the
      open room; the caps on players and joins per address (D20); `/ws` gets a message size limit in every mode
- [x] "Expulsar" (D22): the admin's `kick` command, the place freed, the token refused from then on
- [x] Tests through the HTTP and socket paths; `npm run check:fast`

**O1 record (2026-12-04).** Branch `m2/playtest-o1-open-mode`. `GEO_OPEN_ROOM="Sala Aberta" GEO_OPEN_ADMIN=Elias npm
run server` prints `open mode: room "Sala Aberta", visitors at <tunnel>/?room=sala-aberta` and the admin link
`http://localhost:8080/?room=sala-aberta#token=…` (a new token on each start; `room/open.ts` `hostOpenRoom`). The
model has `open` (no handover, no empty close) and `removed` (D22: `kick`, refusal `cannotKickAdmin`, close code
4403, HTTP `removed`); the open mode's HTTP refusals are `openMode`, `roomFull` and `tooManyJoins`;
`ServerConfigResponse.openRoom`; **`PROTOCOL_VERSION` 14**. A removed player's page shows "Você foi removido desta
sala." instead of reconnecting (the rest of D22's client is O3's). 13 tests in `apps/server/test/room-open.test.ts`.

Interpretations to validate (O4 or the open day):
1. **Removed players count towards `open.maxPlayers`** (40): a crowd of trolls fills the room; restarting the server
   with another `GEO_OPEN_ROOM` name gives a new room.
2. Rooms from earlier runs on the same database stay hosted but are **out of reach** in the open mode (404, not
   listed); D3's new database avoids them anyway.
3. In the open mode `GET /api/worlds` answers an empty list (the lobby still asks for it until O3); every other world
   route is refused with `openMode`, and `/ws` answers 403.
4. A server started without `GEO_OPEN_ROOM`, or with another name, turns the old open room into an ordinary one
   (handover and empty close again).
5. The world's `/ws` refuses messages over 256 KB in every mode (it had no limit).
6. The visitor's address is `CF-Connecting-IP` (set by Cloudflare through the tunnel), else the socket's: a visitor
   reaching the server another way could forge it, but only the tunnel reaches it.

### O2 — The automatic room (server)

- [x] The room's own start (D15): the countdown from the result's end, at least one player in "Jogar", in the room's
      view for the clients; a hand start by the admin counts
- [x] The form (D16–D19): together then against, a preset drawn among those that fit, places left to normal bots,
      each player's DNA in turn unless their "Alternar DNA" is off (then the DNA they picked); a property over 1–20
      humans and both turns: the form always passes `startIssue`
- [x] Away players (D21): no input during a whole battle sends a seated player back to "Assistir", with the reason
      for the client
- [x] Entering during a result (D29): a socket that connects while the result runs lands in the room; the result's
      remaining time comes from the server
- [x] `PROTOCOL_VERSION` 15; tests; `npm run check:fast`

**O2 record (2026-12-04).** Branch `m2/playtest-o2-auto`. `room/auto.ts` (pure: `openFormats` from the six presets'
labels, `autoForm`, `turnOf`, `firstDna`, `nextDna`); `RoomHost.openUpkeep` before every roomState draws the form and
sets the own start; `model.ts` `openAfter` (D18's next DNA, D21's away players) and `alternateDna`; `RoomBattle`
keeps `active` (who sent input) and `dnas`. The view has `open`, `autoStartMs` and, per player, `away` and
`alternateDna`; the command `alternateDna`; `roomResult.remainingMs`; **`PROTOCOL_VERSION` 15**. The client's result
counter already reads `remainingMs` (one line of O3's D29 item; the landing in the room is the server's). 9 tests in
`apps/server/test/room-auto.test.ts` (the property: 1–20 humans × both turns × 6 draws, every form passes
`startIssue`); `room-ws.test.ts` checks both D29 cases.

Interpretations to validate (O4 or the open day):
1. **D29:** during a result, a new socket lands in the room unless its player **fought in that battle** (a
   reconnection keeps the result, with the true seconds); a spectator who reconnects lands in the room.
2. The form is drawn again when the set of connected players in "Jogar" changes or a battle ends; within the same
   wait the arena stays while they fit (a new draw after each battle). An admin's hand-made form lasts until then.
3. The countdown starts when the room is back from a result or a stop, or when someone enters "Jogar" while it waits;
   it is cancelled when nobody plays, and a hand start clears it.
4. "Together" puts the humans on a side drawn at random; the bots' DNAs go in turn by side and place; one human
   always plays together; humans over one side's size play spread; over 15 (5×5×5) the latest wait.
5. D18: a newcomer's first DNA is by player id (the three in turn); alternating means the DNA after the one **played**
   in that battle. A pick (`pickDna`) is remembered for the next forms, with or without alternation.
6. D21 only in the open room; a seated player who disconnects and sends nothing counts as away too.

### O3 — The client

- [x] The lobby in open mode (only the open room); the name form's recording notice (D24)
- [x] The countdown to the room's next battle; the away notice (D21); the questionnaire's invite after the 3rd
      battle (D23)
- [x] The admin's "expulsar" and the removed player's screen (D22)
- [x] "Alternar DNA" (D18), on by default, in the open room
- [x] The result's counter from the server, and landing in the room during a result (D29; the counter's line and
      the landing were done in O2: check them on a real page)
- [x] Phones: nothing but text selectable, no callout on a long press (D26); the arena fits the visible height
      (D27); the session's cards one per screen with the visible one's preview playing (D28)
- [x] The link preview (D30, the owner's addition during O3): the image and the tags of the lobby and of a room
- [x] A Playwright smoke on a real server in open mode; `npm run check`

**O3 record (2026-12-04).** Branch `m2/playtest-o3-client`. `npm run smoke:open` (`scripts/capture/open.ts`): 22 of
22 checks (the result's counter read 44 s; it is checked when its panel is up, so a run may have 21) on a real server in open mode (HTTP reach, the preview, the lobby, the recording notice, the countdown and
the room's own battle, the phone's arena with no inner scroll and nothing selectable, "expulsar" and the removed
screen, a phone entering during the result landing in the room, the next countdown, the session as a feed playing
the card on screen). **`PROTOCOL_VERSION` 16** (`removed` per player in the view, `questionnaireAfter` in the
welcome). The phone's arena measured with the probe: before, on a 390×664 iPhone the main column was 317 px with an
inner scroll of 149 px and the arena 370 px; after, the column is the whole 644 px and the arena box 548 px (the
landscape 750×342: arena box 730×249 instead of 192×192); the desktop's numbers unchanged. The preview's image
`apps/client/public/og.png` comes from `node scripts/capture/og-image.ts`; `apps/server/src/share.ts` fills the tags.

Interpretations to validate (O4 or the open day):
1. **"Expulsar" only in the open room**, in "Na sala" and also in the battle's side column (the open room runs battle
   after battle, so its admin is mostly on the battle screen); the open room's admin has no "tornar admin" (D14).
2. The removed players leave "Na sala" (the score keeps their rows).
3. The invite (D23) shows once per browser and player, set aside by "Responder" or "Agora não", and never after the
   answers were sent from this page.
4. Phones: D27 and the layout by width (≤ 820 px) or height (≤ 540 px); D28 by "no hover" (touch screens, tablets
   included); D26 everywhere (every SVG, image and button, and the arena's stage).
5. The preview names a room as the client's bar does ("Sala <name>", not twice when the name starts with "Sala",
   which also fixed "Sala Sala Aberta" in the bar, the lobby and the session); a closed, unknown or (in open mode)
   other room gets the game's preview. One image for both, the game's shapes and name.
6. The image's and og:url's address come from `X-Forwarded-Proto`/`X-Forwarded-Host` (the tunnel's), else `Host`;
   a host that is not a plain name gives relative addresses.

### O4 — Pre-flight and the open day

- [x] `soak:room --open`: the soak's clients join the server's open room (players in "Jogar", spectators) and
      follow the battles it starts by itself, through the tunnel (`--via`): 0 drops, every battle replays
- [x] The protections checked through the tunnel (no room, world or `/ws`; the caps)
- [x] PLAYTEST: the open day's setup, the admin link, the message for the group (Portuguese), what to watch
- [ ] **Checkpoint (owner):** the open mode on the PC and the phone, one battle started by the room; then the open
      day, the session downloaded; the record as F4 (visitors V1…Vn, their RTT apart from the friends')

Record (2026-12-04, the pre-flight):

- **`soak:room --open`** (`apps/server/src/soak-room-main.ts`): the soak's server starts in open mode with its own
  admin token and hands it over the IPC channel; the soak checks the visitors' reach through the clients' address
  first, then joins its 12 clients from one address (the 7th join must be refused with `tooManyJoins`, then it waits
  the minute out), puts 8 in "Jogar" and 4 plus the admin watching, and sends **no start and no form**: it waits for
  the room's own battles and times them. Its checks count in the result; the report has an "open room" section.
- **Local run** (2 battles, `runs/soak-room-20261204-171030-s42`): OK. The room drew `tres-5x5x5` and `tres-3x3x3`
  with the 8 humans seated (together against bots, D16); 15.0 s from its return to each next battle (`startDelayMs`);
  0 drops, 0 late ticks of 4,623, both battles replayed; CPU 7.9 % of one core; 7/7 checks (the config names the open
  room; no room, no world, no `/ws`; the list has the open room alone; the join limit refused the 7th; nobody who
  pressed keys sent back to watching).
- **Through the tunnel** (a Cloudflare Quick Tunnel, `--via https://<random>.trycloudflare.com`, 4 battles, 11.3 min,
  `runs/soak-room-20261204-171813-s42`): **OK**. The 7 checks held from outside (the 403s, the list, the 7th join
  refused); the room drew `tres-5x5x5` three times and `tres-3x3x3` once, 8 humans seated each time, 15.0–15.1 s
  between battles; 0 drops; the 4 battles replayed; 0 late ticks of 7,463 (p99 2.6 ms); 2.5 % of one core, 132 MB;
  RTT median of the medians 23 ms (worst 28), p95 worst 44 ms; inputs refused `noBattle` 2 (keys as a battle ended).
  **No compression on 13 of 13 sockets** (as D6a found): wire per socket 24.1 KB/s in a 3×3×3 and **37.8 KB/s mean,
  39.7 worst, in a 5×5×5**. The open room's ceiling, 40 sockets in a 5×5×5, is ~1.6 MB/s (~13 Mbit/s) of the owner's
  upload, ~4 % of the 306 Mbit/s measured: not a limit.
- **The tunnel's headers**, read with a scratch server behind a Quick Tunnel: `CF-Connecting-IP` arrives on every
  request and a client's own `CF-Connecting-IP` is **refused by Cloudflare** (error 1000), so the join limit counts the
  real visitor (O1's `visitorAddress`); `X-Forwarded-Proto: https` and the tunnel's `Host` arrive too (the preview's
  absolute URLs, D30).
- **PLAYTEST:** "The open playtest (P's open day)": the setup with the admin link, the link preview, group O-0 (the
  owner's check, this checkpoint), the message for the group, what to watch, the tunnel and server restarts, the end,
  group O-1.

Interpretations to validate (the checkpoint or the open day):

1. Through one tunnel every visitor shares no address with another (the limit is per `CF-Connecting-IP`); a group
   behind one home router does share one: 6 joins a minute from a house, then a minute's wait.
2. The admin link is `localhost`: the owner administers from the machine that runs the server only.

**Checkpoint, first round** (2026-12-04, PLAYTEST group O-0, the owner on the PC and a phone on mobile data):

- **Q1:** the room started no battle until a human sat in "Jogar". The owner expected battles all along, bots only,
  arena and size drawn, until a human presses "Jogar"; the 15 s countdown to restart when someone sits or leaves, and
  to be more visible, counting the result's time left too. Recorded as **D31–D34** (spec §11.1); the owner chose to
  implement them before the open day (**O5**). On "Jogar" during a bots' battle: a human reaches "Jogar" only between
  battles and during a result, so the battle runs to its end and the rules stay (D31).
- **Q2:** to test again on bigger arenas, and the long press (forgotten). The bots' battles of D31 bring the big
  arenas with no one else playing.
- **Q3:** the away notice and the expulsion as described.
- **Q4:** the link preview showed in WhatsApp.
- **Q5:** the open day today, after O5, in a WhatsApp community group; the group is not named in the repository.

## O5 — Bots' battles and the countdown (D31–D34)

Branch `m2/playtest-o5-bot-battles`. The room's code: `apps/server/src/room/room.ts` `openUpkeep` (the form drawn and
the start timer), `auto.ts` (`autoForm`, `openFormats`), `model.ts` `openAfter`; the client's countdown in
`apps/client/src/room/room-screen.tsx` (`.room-auto`) and `open-room.ts` (`autoStartText`).

- [x] D31, server: with someone connected and nobody in "Jogar", `openUpkeep` draws a bots' form (a format among the
      open formats at random, every place a normal bot with its DNA's preset, DNAs spread) and sets the start; nobody
      connected, nothing starts. The together/against turn (D16) counts only battles with humans, so bots' battles do
      not shift it
- [x] D32, server: the start timer goes back to `open.startDelayMs` whenever the next battle's humans change, and the
      view's `autoStartMs` follows it
- [x] D34: a battle is bots-only when its form has no human place; the session marks it (derived or a field, the
      simplest), `geo room report` counts bots' battles apart (their own line, out of the visitors' tables), and the
      session's cards say "só bots"
- [x] D33, client: the banner at the top of the room and of the result ("Próxima batalha em N s"; during a result the
      result's time left plus the start delay, with "(placar X s + preparo 15 s)"); on a bots' battle the spectators'
      line "Batalha de bots: no fim dela, aperte Jogar para entrar na próxima"; phone and desktop
- [x] Tests (room, auto, ws, client), `npm run smoke:open` updated (a bots' battle starts with only a spectator; the
      banner; the countdown restarts on "Jogar"), and PLAYTEST group O-0 rewritten for the checkpoint's second round
      (a bots' battle on a big arena on the phone, the long press, the banner, the restart on "Jogar")
- [x] **Checkpoint (owner):** the second round of group O-0 (2026-12-04, all passed); the open day is O4's checkpoint (group O-1)

**O5 record (2026-12-04).** Branch `m2/playtest-o5-bot-battles`. `RoomHost.openUpkeep` now draws, with someone
connected (any non-removed player, the admin included) and nobody in "Jogar", a bots' form (`auto.ts` `botsForm`: one
of the six presets at random, every place a normal bot with its DNA's preset, DNAs spread as in a humans' form) and
sets the start; with nobody connected nothing is drawn or started. D16's turn reads `RoomModel.turns` (battles with a
human, counted in `openAfter`; absent on older rooms = 0) instead of `battles`. D32: the start is set for the list of
connected players in "Jogar" (`timedFor`), and a different list clears it and sets the full delay again. D34:
`botsOnly(summary)` in the protocol (derived: every participant's `player` null), used by `geo room report` (a
"Bots' battles" count and section; out of the §7 readings, the battles, players and RTT tables) and by the session's
card line ("… · só bots"). D33: `RoomView.autoStartMs` is, while a result shows in the open room, the result's time
left plus `open.startDelayMs`; the welcome carries `startDelayMs` (null outside the open room); **`PROTOCOL_VERSION`
17**; `next-battle.tsx` `NextBattleBanner` at the top of the room's screen and inside the result's overlay (so the
arena's size does not change on the desktop or the phone); the old countdown line in "Jogar"/"Assistir" is gone.
Tests: `room-auto.test.ts` 12 (bots' form over every draw, bots' battles keep the turn and the score, nobody connected
starts nothing, the restart on sit, leave, disconnect and reconnect, a spectator's change keeps the time, the result's
`autoStartMs`), `room-records.test.ts` (a bots' battle stored, `botsOnly`, replayed to its hash, no score),
`room-report.test.ts`, the client's `open-room` and `room-session`. `npm run smoke:open`: **25 of 25** (the banner
watching alone, a bots' battle on a 5 × 5 with its line, the admin's stop, the countdown 11 s → 15 s on "Jogar", the
result's banner "(placar 45 s + preparo 15 s)").

Interpretations to validate (the second round or the open day):
1. **The admin tab keeps the room going:** any connected player counts as "someone", so the owner's open tab alone
   runs bots' battles all day; with every page closed the room idles.
2. Bots' battles draw among the six presets with equal chances (a 1 × 1 as likely as a 5 × 5 × 5), anew each battle.
3. D32's "the next battle's humans" is the set of connected players in "Jogar": a spectator entering or leaving keeps
   the time; during a result nothing restarts (the start's delay counts from the result's end anyway).
4. The banner shows only while a start is coming: none while a battle runs; on the battle screen only in a room
   battle's result (not a training's). Phone and desktop share it.
5. The bots' line replaces "Você assiste. H mostra os controles." while a bots' battle runs, not in its result
   (where the banner is).
6. The admin's "Parar batalha" on a bots' battle counts nothing (as any stop), and the bots' countdown starts again
   from 15 s.
7. Bots' battles take the room's numbers (#n, `battles`) but count for no score, no D16 turn and no D23 invite.

Found while closing: with the admin tab open all day, the room plays a bots' battle every 1–3 minutes, so the session
may hold hundreds of cards, and **every card fetched and replayed its battle on mount** for its cover. Fixed in O5
(`feed.ts` `useNear`): a cover loads once its card comes within a screen of the visible part, and the smoke checks a
cover draws. Bots' logs hold no commands (small); a session of hundreds of cards was still not measured, on the phone
least of all.

**Checkpoint, second round** (2026-12-04, PLAYTEST group O-0 on `GEO_DB=~/geo-open/check.db`, the owner on the PC
with the admin tab and a private window, and a phone on mobile data): everything passed.

- **Q1:** bots' battles started by themselves, one after another, with only the admin tab and a spectator; the 15 s
  between them is fine (interpretation 1 seen).
- **Q2:** the banner, in the room and in the result with "(placar X s + preparo 15 s)", is visible enough on the PC
  and the phone (4 and 5 seen).
- **Q3:** "Jogar" and "Assistir" restarted the countdown on every page: PC, phone and admin tab (3 seen).
- **Q4:** a big arena on the phone, upright and sideways, and the long press: nothing odd (O4's first round, Q2,
  closed).
- **Q5:** nothing to change: the link can be posted. Next: the open day (group O-1).

## F3 — The session (checkpoint P)

- [ ] **Checkpoint P:** the session, group by group (P-0 to P-6), each sent on its own and re-planned from the
      earlier ones (D7); the owner's notes kept; the session downloaded at the end

## F4 — The record and the decisions

- [ ] `geo battle verify --log` on the session: every battle reaches its hash
- [ ] `geo room report` on the session; P's record here: the tables, the answers by question with J1…Jn, the owner's
      notes, the pre-flight's readings, spec §7's criteria met or not
- [ ] **Checkpoint:** the owner's answers to spec §8's four questions (fun between humans, prediction by D12, what
      comes after P, another playtest), recorded in the ROADMAP, ADR-0009 and the GDD where they apply
- [ ] The slice closed: this file condensed, the specs index, the ROADMAP and the dashboard
