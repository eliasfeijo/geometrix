# ADR-0011: Combat rooms: battles hosted by the server with no world

**Status:** Proposed · **Date:** 2026-12-03
**Related:** ADR-0001 (world and battle separated: a room is the battle side alone), ADR-0004 (the world's
persistence, which rooms do not use), ADR-0005 (the tunnel and the one server), ADR-0008 (the battle package, driven
directly here), ADR-0010 (the junction host, which rooms do not go through),
[combat mode spec](../specs/m2-combat-mode/spec.md) (D11, D26), GDD [06](../gdd/06-battles.md) (the combat mode)

## Context

The owner's design round of 2026-12-03 made the friends' playtest (P) a **combat mode**: a room joined by a link,
run by an admin, playing battles one after another with **no world and no economy**. Until now a battle ran in two
places only:

- **the lab**, in a browser worker (`apps/client/src/lab/host.ts`): one human against bots, a simulated network, no
  server;
- **the world**, through the junction host (ADR-0010) inside a world host on the server: opened by an encounter,
  paced by the world, its participants locked in the world, its results sent back to it, everything persisted with the
  world's command log (ADR-0004).

A room needs what neither gives alone: several humans over the real network, as the world's battles have, with a
setup built by hand, as the lab's are. Orders of magnitude for P: one or two rooms, up to 20 creeps per battle, a
handful of humans, battles of 1 to 3 minutes, a session of a few hours on the owner's machine.

## Alternatives

- **A. A room host on the server that drives the battle package directly** (recommended).
  - Pros: the battle package already exposes everything (create from a setup, step with commands, the view, the
    events, the log, the hash); the lab's host shows the real-time loop, free of the worker API; no world, so no
    locked creeps, no pace and no results to send back. The same server, port and tunnel serve worlds and rooms.
  - Cons: a second host of real-time battles on the server next to the junction's; the two share the loop's shape
    (inputs on the next tick, frames to the sockets) and may share code later, extracted when it is plain.
- **B. A minimal world per room, its battles through the junction.**
  - Pros: one host of battles; the world's battle screen as it is.
  - Cons: a fake world, locked creeps and encounters invented to open a battle built by hand; the junction's pace,
    holds and results would have to be bent for a mode that has none of them.
- **C. The lab's worker in each browser, with one browser as the host (peer to peer).**
  - Pros: no server change.
  - Cons: the host's browser is authoritative and its latency is nobody else's; no measured server RTT; WebRTC or a
    relay to set up; against ADR-0005's one server.

## Decision

**Option A**, with these rules:

1. **A room is a server object next to the worlds**, in the same process, with its own WebSocket messages in the
   `protocol` package. It holds players, the admin, places, the form, the params, the score and, while one runs, a
   battle `BattleState` with its log. The battle package does not change and still imports neither `sim` nor
   `protocol` (ADR-0008).
2. **Real time only:** a room's battle is stepped every battle tick on the server's clock, with the lab host's rule
   (the ticks due since the battle started, inputs applied on the next tick, a bounded catch-up). No world clock, no
   auto-resolve pace.
3. **Rooms live in memory.** They are not part of a world's snapshot or command log, and a server restart closes
   them. What must survive is written as it happens: each scored battle's **record** (setup, params, the log, the
   result and the counters) and the questionnaire's answers, as JSON files in a records directory, one folder per
   room. A record's log replays with `geo battle verify --log`, like a lab export.
4. **The frames reuse the world battle's format** where it fits (the battle view and the tick's events), so the
   client's battle drawing serves both; what is the world's (sides as teams, creeps, the map) stays out of a room's
   frames.
5. **Training battles** are rooms' battles too (private, one human and one bot), stepped the same way, never recorded.
6. **No new determinism rule:** the room host is server code (not `sim`, `battle` or `junction`), may use the clock,
   and keeps the battle deterministic by feeding it only commands.

Left to the slice's `plan.md`: whether the room host lives in `apps/server` or a small package, which parts of the
lab host and of the world's battle screen are extracted for reuse, and the exact messages.

## Consequences

- The server gains a second kind of hosted thing; its HTTP and WebSocket entry points route by kind (world or room).
- Bandwidth and CPU of room battles are measured like the junction's (the watcher budget, per-tick cost) by a
  headless room test, since the soak test covers only worlds.
- A server restart during P loses the running rooms (the friends recreate one from a new link) but not the records.
  If P shows this hurts, persistence becomes its own decision.
- If the RTS world does not go on after P, the room host may become the game's main host; the junction stays as it
  is until then.
