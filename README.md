# geometrix

**A multiplayer browser game made only of geometric shapes.** Today that means real-time arena battles between
squares, triangles and circles, played in the browser by a link, with friends, strangers or bots.

[Overview](docs/OVERVIEW.md) ([pt-br](docs/OVERVIEW.pt-br.md)) · [Current status](docs/dashboard/current-status.md) ·
[Roadmap](docs/ROADMAP.md)

![A 3 × 3 battle in a combat room: two humans and a bot on the blue side against three bots, the participants and their HP on the right, the player's kit and the events](docs/img/overview/room-battle.png)

> **Pre-alpha, and experimental.** What you can play today is the **combat mode**: an experimental version, being
> playtested now. The game started as a persistent RTS world, which exists but is unfinished and paused (below).

## Play it today: the combat mode

A **room** is joined by a link. Its admin builds each battle as they like: 2 to 4 sides, each place a human or a bot
(easy, normal or hard), with shortcuts for the usual formats (1×1, 3×3, 5×5 and three-sided 1×1×1, 3×3×3, 5×5×5) and
an arena made for each. Every player picks their shape. There is no economy and no escape: the last side standing
wins, and a battle with no damage for 30 seconds ends in a draw.

Each shape has a **kit**: its moves on one key, Space (a tap attacks, a hold fills a bar).

| Shape | Plays like | Its moves |
|---|---|---|
| ■ Square | A slow, sturdy melee tank | A heavy blow on the cell in front; a charged strike that stuns; a straight charge that catches runners |
| ▲ Triangle | A demanding duelist | A quick blow; a parry just before a hit lands, then a riposte; shots caught and sent back; the shadow step behind its target; a guard |
| ● Circle | A fast, fragile marksman | Projectiles that can be dodged; a fan of three whose reach grows with the bar |

Everyone **dodges** (tap a direction twice), and a hit from behind is a **backstab**, for double damage. The bots use
the same moves.

![The triangle parries a square's blows three times, answering each with a riposte, then steps behind the square and strikes its back](docs/img/overview/kit-triangle-combo.gif)

Around the battles:

- **Spectators.** Whoever enters during a battle watches it; anyone switches between "Jogar" (play) and "Assistir"
  (watch). A controls card is in the room and on the battle screen, and "Treinar" opens a private 1×1 against an easy
  bot.
- **A score and a session.** The room adds up wins, kills and deaths per player. Every battle is recorded: the
  session shows them as cards with a replay, the battles that stood out (a triple kill, a lone winner at low HP) and
  each battle's best moments.
- **The open room.** A room that runs by itself all day, for a public playtest: it starts the next battle on its own
  (a banner counts it down), fills empty places with bots, alternates "every human together against bots" with
  "humans against each other", and gives each player the next shape in turn unless they opt out.

![The open room between battles: the banner "Próxima batalha em 15 s", the next battle of bots, the Jogar and Assistir buttons and the controls card](docs/img/overview/open-room.png)

Playing needs a keyboard; on a phone you can watch. The interface text is in Portuguese for now.

## Where it might go

The combat mode is an experiment, and the game may evolve in another direction. What stays is the idea: **a
multiplayer browser game made only of geometric shapes**. The gameplay may change: other variants of the combat mode,
perhaps other modes besides it, and the RTS world may or may not go on. That last question is decided at the current
playtest's checkpoint ([roadmap](docs/ROADMAP.md)). Nothing outside the *Decided* items of the
[game design document](docs/gdd/README.md) is a commitment.

## The unfinished RTS world

The project began as a **persistent strategy world**, and that world exists and runs locally, against bots or with
friends. Two teams share a fogged jungle split by a river. Creeps gather matéria and cristal and haul them home one bag
at a time, following autopilot rules (`condition → action`) while you are away. An enemy may stop a loaded creep and
demand a toll, and a refusal opens the same real-time battle, played by any human on the team or by the AI. A team is
eliminated, concedes or draws at the clock, and every world can be replayed. It is **paused**: its gameplay is not
well defined yet, and whether it goes on is the checkpoint's call. The [overview](docs/OVERVIEW.md) describes it in
full.

![A world on day 3: the blue team's roads, creeps and core, with the river and its fords in the middle](docs/img/world-day3.png)

## Under the hood

- **Two deterministic simulations** (`packages/sim` for the world, `packages/battle` for combat; TypeScript, no
  runtime dependencies) run on the server, in a headless CLI and in the browser. Integer math only: positions in
  cells, speeds in per-mille, no `Math.random`, no floating-point literals. The linter enforces it.
- **Replay = seed + command log.** A world, or any battle of a combat room's session, replays to the same state hash;
  world replays match in V8 (Chromium) and JavaScriptCore (WebKit).
- **Server-authoritative.** Battles run on the server at 20 ticks per second and stream to every player and
  spectator over WebSocket, with each player's round trip measured in every battle. In the world, each team receives
  only what it sees, as small numbered deltas checked by hash.
- **SQLite** keeps the worlds (snapshots and command logs) and the rooms' sessions; a room reopens from its link after
  a restart.
- **A headless harness** plays whole bot-vs-bot worlds in seconds, runs thousands of AI battles across seeds for
  balance, and soak-tests the server (rooms under load; a world killed with `kill -9` and resumed).
- **Stack:** Node 26, TypeScript, Preact + signals with SVG, Vite, `ws`, `better-sqlite3`, zod, Vitest (about 3,750
  tests), Playwright.

## Run it locally

```bash
nvm use                                  # Node 26
npm install
npm run dev:combat -- --clients 3        # builds, starts a server and a combat room, one tab per player
npm run lab                              # the battle lab: set up any battle and play it against the AI
npm run dev:multi -- --clients 1 --bot   # the RTS world against the bot
npm run check                            # typecheck, lint, format and tests (what CI runs)
```

More commands (server, replay, network, battle sweeps and soak tests) are listed in [CLAUDE.md](CLAUDE.md).

## How to help

Contributions are welcome. The project is open source (below) and early, so the most useful things right now are:

- **Play** when a playtest link is posted, and say what was fun or confusing. Issues with impressions, ideas and
  questions about the architecture are welcome.
- **Code.** Start from the [overview](docs/OVERVIEW.md) and the [status dashboard](docs/dashboard/current-status.md);
  the conventions are in [CLAUDE.md](CLAUDE.md), and the workflow with AI agents in the
  [harness guide](docs/HARNESS.md). `npm run check` must be green.
- **Hosting.** Today the game runs on the owner's machine through a tunnel. If it reaches an MVP, it will need a real
  server; if you can help host it, open an issue.

## How it is built

Design and code move through explicit gates: pillars and a game design document, then a spec, a plan and tasks for
each slice, with the owner approving every step, architecture decisions recorded as ADRs, and small phases merged one
at a time. Development is done with [Claude Code](https://claude.com/claude-code): the owner decides the design and
approves each gate, and the workflow lives in [`CLAUDE.md`](CLAUDE.md) and `.claude/skills/`.

| To… | Read |
|---|---|
| Get the big picture, with no prior knowledge | [Overview](docs/OVERVIEW.md) ([pt-br](docs/OVERVIEW.pt-br.md)) |
| Understand the game | [Pillars](docs/PILLARS.md) → [GDD](docs/gdd/README.md) → [Glossary](docs/GLOSSARY.md) |
| See where the project is | [Status dashboard](docs/dashboard/current-status.md) |
| Understand the technical decisions | [ADRs](docs/adr/README.md) |
| See how a slice is specified | [Specs](docs/specs/README.md) |
| Run a playtest | [PLAYTEST.md](docs/PLAYTEST.md) |

The game's interface text is in Portuguese for now; everything else in the repository is in English.

## License

[GNU Affero General Public License v3.0 or later](LICENSE). You can play, study, modify and host the game; if you run
a modified version for others over a network, you must offer them its source code.
