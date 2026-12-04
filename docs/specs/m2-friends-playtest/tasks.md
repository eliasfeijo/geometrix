# M2 tasks — The friends' playtest

**Status:** F0 ✅ (spec approved 2026-12-04, no plan by D13); **F1 next**. Branches `m2/playtest-f<n>-<slug>` (skill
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
- [ ] [PLAYTEST](../../PLAYTEST.md): "The friends' playtest (checkpoint P)", with the setup (spec §5.1: server,
      tunnel, the phone check, nothing else uploading, keeping the machine awake, "Baixar sessão"), what to do if the
      tunnel drops, the fallback (Tailscale Funnel) in short, the message to the friends (P-0) in Portuguese, and the
      groups P-0 to P-6 as outlines to re-plan on the day (D7)
- [ ] `npm run check` green; the dashboard's Now updated

## F2 — Pre-flight

- [ ] D6a (agent): a Quick Tunnel to the soak's server and `soak:room -- --via <url>` with the default rooms and
      battles: 0 dropped sockets, every session replays to its hash; bytes per socket and RTT recorded here
- [ ] D6b (owner): the tunnel's address on a phone on mobile data, the lobby, a room as a spectator, a battle watched,
      its RTT read next to its name; the questionnaire read in the game
- [ ] If D6 fails: the fallback tunnel (spec §5.1) and D6 again
- [ ] **Checkpoint:** the owner books the session and answers the spec's open questions 1–3 (how many friends and
      when, where they are, their systems and browsers)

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
