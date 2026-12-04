# geometrix: an overview

*Português: [OVERVIEW.pt-br.md](OVERVIEW.pt-br.md)*

This page is for someone who has never seen the project: a player curious about the game, a friend invited to a
playtest, or a developer opening the repository for the first time. It explains what the game is, what you can play
today, what is planned, how it works under the hood, and the vocabulary the other documents use. No prior knowledge is
assumed.

> **Status (early December 2026):** pre-alpha and experimental. What anyone can play today is the **combat mode**, in
> the browser, by a link: an experimental version, being playtested. The RTS world described further down runs on a
> local machine, unfinished and paused. The live snapshot of the project is the
> [status dashboard](dashboard/current-status.md).

## In one paragraph

geometrix is a **multiplayer browser game made only of geometric shapes**. Today it is played as the **combat
mode**: rooms joined by a link, where squares, triangles and circles fight short **real-time battles** in a grid
arena, humans and bots together, each shape with its own moves. The project started as a **persistent strategy
world**: two teams grow from their **cores** by carrying two resources, **matéria** and **cristal**, home one bag at a
time with small units called **creeps**, which keep working by the rules you left them while you are away; on the
roads an enemy may stop a loaded creep and demand its cargo, and the same real-time battle opens. That world exists
but is unfinished and paused, and the game may still evolve in another direction ([below](#where-it-might-go)).

![A 3 × 3 battle in a combat room: two humans and a bot on the blue side against three bots, the participants and their HP on the right, the player's kit and the events](img/overview/room-battle.png)

*A 3 × 3 battle in a combat room. Ana (the blue square, "você") and Bia (the blue triangle) are humans; Ulma is a
bot on their side, and the three orange creeps are bots. The right column lists who is in the arena, Ana's kit and
every hit and move.*

## The combat mode

The combat mode is a **room of battles** with no world and no economy. Someone creates a room in the lobby and shares
its link; whoever opens it types a name and is in.

- **The admin builds each battle**, as freely as in the [battle lab](#the-battle-lab): 2 to 4 sides, 1 to 5 places
  each, every place a human or a bot (easy, normal or hard). Shortcuts fill the form for the usual formats (1×1, 3×3,
  5×5 on two sides; 1×1×1, 3×3×3, 5×5×5 on three), each with an arena made for it. The admin may also switch each
  kit move on or off and change the combat rules for the next battle.
- **Each player picks their shape** (the admin may lock a place's). There is no escape and no cargo: the last side
  standing wins, and a battle with no damage for 30 seconds ends in a draw.
- **Spectators.** Whoever enters while a battle runs watches it; anyone switches between "Jogar" (play in the next
  battle) and "Assistir" (watch). A player who disconnects mid-battle leaves their creep to the AI until they are
  back.
- **Newcomers** get a controls card in the room and on the battle screen, and "Treinar": a private 1×1 against an
  easy bot.
- **The score and the session.** The room adds up battles, wins, kills and deaths per player. Every battle is recorded
  and can be replayed; the session lists the battles as cards with a cover, marks the ones that stood out (a triple
  kill, a lone winner at low HP, a flawless side, the duelist's combo) and each battle's best moments.

![A combat room seen by its admin: the next battle's form with the format shortcuts, two humans and four bots, the rules panel with the kit switches, and the players in the room with their latency](img/overview/room-admin.png)

*The admin's view of a room: the next battle (a 3 × 3, two humans on side A and the rest bots), the rules on the
right, and below, who is in the room, playing or watching, with each one's latency.*

![The end of a room's battle: "Venceu o lado B", a table of every participant with who played it, outcome, HP, damage and kills](img/overview/room-result.png)

*The end of the same battle: the orange triangle, a bot, is the last one standing. The room shows the result for a
while and everyone goes back to it for the next battle.*

### The open room

For a public playtest, the server can run an **open room** that needs nobody to run it. It starts the next battle on
its own (a banner counts it down: "Próxima batalha em N s"), draws a format the players fit in, fills the empty places
with bots, and alternates a battle with **every human on one side** against bots with one where the **humans are
spread** over the sides. Each player gets the next shape in turn unless they opt out ("Alternar DNA"). With nobody
playing, bots fight each other so a visitor always finds something to watch. A visitor can only join that room,
nobody can create rooms or worlds, and the owner keeps an admin link to remove a player if needed.

![The open room between battles: the banner "Próxima batalha em 15 s", the next battle (a 3 × 3 × 3 of bots), the Jogar and Assistir buttons with "Alternar DNA" checked, the empty score and the controls card](img/overview/open-room.png)

*The open room with one visitor, Ana, watching: nobody is in "Jogar", so the next battle is all bots, a 3 × 3 × 3.
Pressing "Jogar" puts her in it, and the countdown starts over. The controls card is on the right.*

Playing needs a keyboard; on a phone you can watch (the arena fits the screen, and the session's replays play one
after another, like a feed). The interface text is in Portuguese for now.

## The game's world (unfinished, paused)

The rest of this section describes the **RTS world**, where the project started. It exists and runs on a local
machine, against bots or with friends, but its gameplay is not well defined yet and it is paused: whether it goes on
is decided at the current playtest's checkpoint. The **battles and the kits** described here are the same in the
combat mode.

![A Blue team's view at the start of a match: the core, a first road and a few creeps, surrounded by the black of what the team has never seen](img/overview/world-start.png)

*The first world hour, seen by the Blue team: the core (the blue octagon) with a first stretch of road, six creeps at
work, matéria deposits (green hexagons) and a cristal deposit (the purple diamond at the top). Everything the team
has never seen is black.*

### A world that does not wait for you

A **match** is one persistent **world**: a map generated from a number (the **seed**), mirrored so both teams get
equivalent conditions, with jungle, rocks that block sight, a river and a few fords to cross it. The long-term design
target is a match that lasts **days** (three, for now), where you check in a few times a day, like a garden that keeps
growing while you are away. For now the default world is a shorter one that lasts **about two real hours** (16 world
hours at ×8); the three-day world stays as a separate set of numbers.

The world runs on its own clock, which ticks once per world second. A **multiplier** (written **×N**) says how much
faster than real time the clock runs: at ×6, a world hour goes by in ten real minutes; at ×2000, a whole three-day
world fits in a little over two real minutes, which is how bots and tests play entire matches quickly.

### Creeps, and why shape matters

Every unit is a **creep**: it has a name, hit points (HP), a bag, and it dies for good. Its innate shape is its
**DNA**, and the shape tells you its role at a glance:

| Shape | Role | In the world | In battle |
|---|---|---|---|
| ■ Square | Heavy hauler, melee tank | Carries the most (30), walks the slowest, sees the least (3 cells) | Most HP (300); a slow, heavy blow on the cell in front of it, and a charge that catches whoever flees |
| ▲ Triangle | In between; in battle, a duelist | Carries 20, medium speed, sees 4 cells | 200 HP; a quick blow on the cell in front of it; parries and strikes back |
| ● Circle | Fast scout, fragile marksman | Carries the least (10), walks the fastest, sees the farthest (6 cells) | 120 HP; shoots projectiles from afar, or a fan of three |

The numbers are provisional: they live in data files and change as playtests and simulations teach us something.
The three shapes are designed to move about the same amount of wealth per hour (a big slow bag or a small fast one);
they differ in what happens when trouble comes.

There is **no fixed hero**. Any creep can become the hero for a while: you **dominate** it (take direct control,
give it orders on the map, play it in battle) and later **release** it back to its rules.

### Wealth is physical

Resources are not numbers in a menu. They sit in **deposits** on the map and must be carried to the core:

- **Matéria** (green hexagons): heavy, abundant near the bases, grows back. It pays for most of a new creep and for
  roads.
- **Cristal** (purple diamonds): light, rare, in contested spots, runs out. Every new creep needs a little of it,
  upgrades need more, and it is the natural target of an ambush.

A loaded creep is slower and worth robbing. Teams build **roads** cell by cell to move faster, and roads are
**neutral**: the enemy walks on yours too.

### The autopilot: the rules you leave behind

Since nobody watches a world 24 hours a day, every creep follows an ordered list of **rules**, each one a
`condition → action`: the first rule whose condition is true decides what the creep does. It is the same idea as the
*gambits* of Final Fantasy XII. Ready-made lists, called **presets**, cover the common jobs (matéria gatherer, cristal
gatherer, road builder, scout, raider), and you can edit any rule. A creep can also **follow** an ally, walking with it
and joining the fight when its leader attacks or is attacked.

![A creep selected: its HP, state, order and full load of cristal, the Dominar button, and its autopilot rules, from joining a nearby fight to delivering at the core](img/overview/inspector.png)

*Clicking a creep shows what it is doing and its rules. This square carries a full bag of cristal home. In order, its
rules say: help an ally fighting within 6 cells, deliver when full, gather cristal, explore if the team knows no
cristal, and otherwise deliver at the core.*

A **bot** (a computer player, called the **strategist** in the code) plays whole teams with these same rules: it
chooses what to produce, where to build roads and how to react to threats, at three difficulty levels. Humans,
autopilot rules and bots all act through the same **commands**, so a bot never has powers a human lacks.

### Fog of war

A team only knows what its core and its creeps see, plus what it remembers. Never-seen ground is **black**;
ground seen before is **dimmed** and shows the last known state (a deposit's last amount, a road); enemy creeps
vanish when they leave sight. The server enforces this: your browser never even receives what your team cannot see,
so there is nothing to "hack" out of it.

### Ambush on the road

When a creep catches an enemy one, an **encounter** starts. The aggressor either:

- **attacks**, which opens a battle at once; or
- **extorts**, demanding the victim's cargo. The victim **pays** (and gets a **safe-conduct**: that team leaves it
  alone for a while) or **refuses**, which opens a battle.

Creeps on autopilot answer by their **stance** (rules like "pay if they ask for less than a quarter of my load, fight
otherwise, run if my HP is low"). A creep heading for another to attack or extort shows a **red sign** over it (a
sword or a purse), and the target's team sees a red line to its creep, so the threat is seen coming.

### Battles: a small real-time arena

A battle is a separate little game. The world cells around the encounter become a grid **arena** (rocks stay rocks).
Creeps face one of four directions: the square and the triangle strike the cell in front of them, after a short
**wind-up** that shows where the blow will land, while the circle fires projectiles that travel cell by cell and can be
dodged. There is a short countdown at the start, and nobody wins by the clock: a fight ends when one side is left, or
when 15 seconds pass with no damage and everyone flees. To escape, you stand still on the arena's border for a moment:
moving, acting or being hit starts the count over, so a bag to be dropped is dropped before getting there. A human in a battle can **pause** it (P), after a
3-second countdown, and any human resumes it.

![A battle in the world, played live: a Blue triangle controlled by the player, two Blue circles shooting at two wanderers, the participants, the triangle's kit and the events](img/overview/battle-live.png)

*A battle opened from the world and played live. The player controls Udo (the Blue triangle, "você"); two Blue circles
trade shots with two wanderers, who answer with fans of three. The right column lists who is in the arena, Udo's kit
(guard and dodge ready) and every hit and move.*

Other creeps can **join** a battle in progress, as reinforcements or opportunists, and a battle can have up to four
sides. When no human is playing, the same simulation runs on its own, driven by the battle AI (the **gambits**,
condition → action lists like the autopilot's): this is called **auto-resolve**. The result goes back to the world:
the dead stay dead, survivors keep their wounds, and the winners take the losers' cargo (what does not fit stays on
the ground as **spoils** anyone can pick up).

![The end of a battle: "the wanderers win", a table of every participant with outcome, HP, damage dealt and taken, and the chronicle beside it](img/overview/battle-result.png)

*The end of a 67-second battle that kept growing: two Blue squares and a triangle against five wanderers. The table
shows each participant's fate; the chronicle on the right tells the same story in sentences.*

### Every shape has its own moves: the kits

Each shape has a **kit**: its own moves, all on one key, **Space**. A tap is the basic attack; holding Space fills a
bar that powers the shape's move. Every shape also **dodges**: tap a direction twice to dash two cells, untouchable
while it dashes. Any hit from behind is a **backstab** and deals double damage, whoever strikes it. The battle AI uses
the same moves, so a battle with no human plays the same game, and the world's battle screen draws them the same way
for everyone. The numbers are provisional.

The clips below are real battles from the [battle lab](#the-battle-lab), the AI against itself, cropped around the
fighters.

**■ The square: the charged strike and the straight charge.** Its basic blow is slow and heavy: a wind-up of almost
half a second shows the cells it is about to hit. Holding Space standing still fills its bar, and releasing gives a
**charged strike**, up to twice the damage, with a short stun; with at least half the bar it breaks a raised guard.
Holding Space while walking is the **straight charge**: the course locks, the run speeds up from 3 to 6 cells per
second (faster than the circle), and running into an enemy strikes with the bar built on the way. Bumping into rock,
an ally or the arena's edge ends it with no blow.

![The square dashes, then charges a circle across the open arena, with speed lines behind it, until it hits the circle from behind](img/overview/kit-square-charge.gif)

*The square dashes, then charges a circle that keeps its distance. The run speeds up until it catches the circle
from behind: a full-bar strike doubled by the backstab, 120 damage, and the circle falls.*

**▲ The triangle: an arcane duelist.** A demanding shape that turns precise defense into offense. Its basic blow is
quick, with a quarter-second wind-up. A quick press of Space just before a frontal attack lands **parries** it (one
try per attack, and a tighter timing is a *perfect* parry, with its own cue); a second press right after is the
**riposte**, a counterattack that lands at once for two and a half times the damage. A parried shot is caught and
**sent back** the way it came. After the triangle deals damage, a double tap toward its target is the **shadow step**:
it appears behind the target, which is rooted for an instant, and a press right away is a blow with no wind-up,
doubled by the backstab. Holding Space raises the **guard**: the triangle stands still and blocks what comes at its
face, shots and blows alike (all but a strong charged strike), until its bar fills.

![The triangle parries a square's blows three times, answering each with a riposte, then steps behind the square and strikes its back](img/overview/kit-triangle-combo.gif)

*The whole combo against a square, at half speed: the triangle parries three blows in a row ("APAROU"), answering
each with a riposte ("RIPOSTA", −50); after the third it steps behind the square and strikes its back ("COSTAS", −40),
then parries again.*

![The triangle parries a circle's shot, catches it and sends it back; the circle dodges; the next shot is a perfect parry](img/overview/kit-triangle-return.gif)

*Against a circle, at half speed: the triangle parries a shot, catches it and sends it back; the circle dodges it. The
next shot meets a perfect parry ("PERFEITO") and goes back too.*

![The circle fires a fan of three shots; the triangle raises its guard and blocks the one that comes at its face](img/overview/kit-triangle-guard.gif)

*The circle fires a fan; the triangle raises its guard (the bar in front of it), blocks the shot that comes at its
face, lowers it and dodges.*

**● The circle: the fan.** It keeps walking while its bar fills; releasing fires a **fan** of three shots in parallel
lanes, whose reach grows with the bar, from 3 to 8 cells. The fan cools down for 6 seconds, and meanwhile a hold is
just the basic shot.

![The circle fills its bar, then fires three parallel shots at a square](img/overview/kit-circle-fan.gif)

*The circle fills its bar while it keeps its distance, then fires the fan at the square.*

**Everyone: the dodge.** A dash of two cells, untouchable (drawn faded) while it lasts, then 3 seconds to cool down,
longer with a full bag. The AI dashes out of a shot or a wind-up, away from a square next to it, and toward a target
to close the distance.

![A triangle dashes two cells away from a square next to it, drawn faded while it dashes; then the square dashes too](img/overview/kit-dodge.gif)

*At half speed: the triangle dashes out of the square's reach, and the square dashes too.*

### The wanderers

Not everything in the jungle belongs to a team. The **wanderers** are hostile neutral creeps (sand-colored circles)
that roam along the river, go after **loaded** creeps, join any nearby fight, and carry what they steal until someone
kills them. In battle they fight with the circle's moves. They never enter a team's core zone: home is safe from them.

### The chronicle and the replay

Creeps have names, and the game tells their story. The **chronicle** narrates what your team sees: "Nuva, a wanderer,
comes out of the jungle straight at Abo", "Abo drops 30 cristal on the ground". Every finished world can be watched
again as a **replay**, from start to end, with the whole map revealed.

![The replay of a finished world at day 2: both teams' road networks, a battle near the Blue base, wanderers by the river, and the chronicle](img/overview/match-replay.png)

*A replay halfway through a bot-versus-bot world: Blue's roads at the top, Orange's at the bottom, a battle (the dashed
red box) near the Blue base, wanderers by the fords. The timeline at the top jumps anywhere in the match.*

### How a match ends

The long-term goal is that **destroying the enemy core wins**. Until buildings can be attacked (the siege, if the
RTS world goes on), a match has a **minimal end**: a team with no creep alive, nothing in production and not
enough stock for a new creep is **eliminated**; a team may **concede** after the first quarter of an hour (with two or
more humans, by a short vote); the bot concedes when it has no chance; and when the clock runs out, the teams still in
the match **draw**. An **end screen** then sums up the match (the result and how it came, each team's creeps born and
lost, battles, deliveries, and the match's best moments), and the replay marks those moments on its timeline.

```mermaid
flowchart LR
    G["Gather matéria<br/>and cristal"] --> C["Carry it home<br/>(roads help)"]
    C --> I["Invest: new creeps,<br/>upgrades, roads"]
    I --> G
    C -. "on the way" .-> E["Encounter:<br/>extort or attack"]
    E -- "pay" --> C
    E -- "refuse or attack" --> B["Real-time battle<br/>(human or AI)"]
    B -- "deaths, wounds,<br/>loot, spoils" --> G
```

## The battle lab

Combat is designed in a separate page, the **battle lab**, before it reaches the world. There you set up a battle by
hand (arena, sides, shapes, AI difficulty), switch each kit move on or off, watch the AI fight or take over any creep,
and add fake network delay to feel how the game plays over the internet. It is where new combat ideas are tested and
tuned: every kit move above was played there at a checkpoint before it reached the world and the combat mode.

![The battle lab: an arena with rock walls, five creeps from three sides fighting, a triangle's riposte, the participants' HP on the right and the events list](img/overview/lab.png)

*The lab with three sides (A in blue, B in orange, C in yellow-green) fighting among rock walls, all played by the
AI: Eco, C's triangle, has just parried Brasa perfectly and answers with a riposte. The controls at the top restart,
pause or speed up the battle, and the panels below set up the next one.*

## What exists today, and what comes next

The project moves in **milestones**, each one answering a design question with a playtest before the next starts.

| Milestone | Question | Status |
|---|---|---|
| **M0 · Design** | What are we building? | ✅ Done |
| **M1 · The wealth cycle** | Is gathering, hauling and investing interesting on its own? | ✅ Done |
| **M1.5 · The fog** | Does hiding information create decisions without making the map unreadable? | ✅ Done |
| **M2 · The ambush** | Can a fight change the course of the world without dominating the game? | 🟡 In progress |

Each milestone is cut into **slices** (pieces of work with a letter). Inside M2:

| Slice | What it brings | Status |
|---|---|---|
| **A · The encounter** | Names, HP, death; attack, extort, pay, refuse; spoils; the chronicle | ✅ Done |
| **B · The battle lab** | The real-time combat and its AI, on a page of its own | ✅ Done |
| **D · The junction** | Joining the two: an encounter opens a real battle, humans play it from the world, the result comes back; the wanderers | ✅ Done |
| **E-min · The minimal end** | Elimination, conceding, a draw at the clock, the end screen, markers in the replay | ✅ Done |
| **K · The DNA kits** | A move per shape on Space, and the dodge ([above](#every-shape-has-its-own-moves-the-kits)) | ✅ Done |
| **K+ · The arcane duelist** | The triangle redone as a melee duelist (wind-up, parry, riposte, shadow step), the backstab for everyone, the square's straight charge | ✅ Done |
| **R · Rebalance and pace** | A two-hour match, wanderers early, smarter bots with three difficulties, "follow" an ally, help allies in a fight, a red sign over a creep with hostile intent, a pause in battle; the AI's attacking dodge | ✅ Done |
| **V · The combat mode** | Rooms of battles with no world, joined by a link, run by an admin; spectators, training, the score and the session's replays ([above](#the-combat-mode)) | ✅ Done |
| **P · The friends' playtest** | The combat mode played over the internet: friends through a tunnel to the owner's machine, and the open room for anyone with the link; latency measured, a questionnaire | 🟡 In progress |
| **G · Groups and formations** | Squads that follow the creep you play, in formation (below) | Designed, paused until P's checkpoint |
| **E · Siege and repair** | Attacking the core and the roads; paid repair; victory by destroying the core | If the RTS world goes on |
| **T · More teams** | Worlds of up to four teams | If the RTS world goes on, competing with E |

### Designed, paused: squads and formations (slice G)

In the world, today you control one creep at a time. Slice G lets a player gather a **squad**: the creep you play (the
**embodied** creep, shown to everyone with a glow and your name) leads, and the others follow it in formation (squares
in front, triangles in the middle and on the flanks, circles behind). A panel lists the squad, numbered so keys 1 to 9
pick a member, and simple orders (follow, hold, attack a target, fall back) work in the world and in battle.

![Mock-up of a squad on the map: Ana's glowing triangle leads six creeps in formation, all marked with her star symbol; an Orange bot squad with a red sword sign chases a loaded Blue creep; a numbered squad panel on the right](img/overview/mockup-squads.svg)

*Mock-up, not in the game yet. Ana's squad (★) moves right in the default formation; a bot's squad (⬢) shows its
symbol but no glow, since no human plays it. Its leader carries the red sword of a hostile intent (already in the
game since slice R), with a red line to the Blue creep it is chasing.*

### If the world goes on: the siege (slice E)

Siege and repair have not been designed yet; they get their own design round if the RTS world goes on. What is
already decided: the **core**, finished **roads** and roads **under construction** will have HP and can be destroyed,
and lost HP only comes back through **paid repair**. A proposal on the table is that destroying a core should be a
process of hours, not an instant, so no team loses while asleep.

![Concept mock-up of a siege: Orange creeps attacking the Blue core, whose HP bar is half empty, and a damaged road; a Blue defender on its way; a repair paid in matéria](img/overview/mockup-siege.svg)

*Concept only: how a siege might look once buildings have HP. None of its rules exist yet.*

### Ideas with no date

The design documents keep a **Parked** list of the owner's ideas with no milestone: creeps that level up and learn
skills, neutral tribes to befriend, bosses, trees to climb for ambushes, team votes and taxes, a world that ends in an
apocalypse, chat with console commands. They give a direction, not a promise.

## Where it might go

The combat mode is an experiment, and the game may evolve in another direction. What stays is the idea: **a
multiplayer browser game made only of geometric shapes**. The gameplay may change: other variants of the combat mode,
perhaps other modes besides it, and the RTS world above may or may not go on; that is decided at the friends'
playtest's checkpoint ([roadmap](ROADMAP.md)). Nothing outside the *Decided* items of the [GDD](gdd/README.md) is a
commitment: the slices above after P, the mock-ups and the parked ideas are a direction the owner may change.

## Under the hood, in plain words

The interesting engineering is not the graphics (it is all SVG shapes) but simulations that can be replayed exactly:
real-time battles that several humans play over the internet, and a world that runs for days and never shows a team
what it should not see.

```mermaid
flowchart LR
    subgraph Browser
        RC["Combat room client<br/>(lobby, room, battle, session)"]
        UI["World client<br/>(map, panels, battle screen)"]
        LAB["Battle lab"]
    end
    subgraph Server["Game server (Node)"]
        RH["Room host"] --> BAT["Battle simulation<br/>(packages/battle)"]
        WH["World host"] --> SIM["World simulation<br/>(packages/sim)"]
        WH --> J["Junction<br/>(packages/junction)"]
        J --> BAT
        DB[("SQLite:<br/>world snapshots + command logs,<br/>room sessions")]
        WH --> DB
        RH --> DB
    end
    RC -- "inputs" --> RH
    RH -- "battle frames, the room" --> RC
    UI -- "commands" --> WH
    WH -- "what your team sees,<br/>only the changes" --> UI
    LAB -- "runs a battle<br/>in the browser" --> BAT
    CLI["CLI (geo):<br/>bots, sweeps, checks"] --> SIM
    CLI --> BAT
```

- **Two simulations.** The world (`sim`) and the battle (`battle`) are separate programs with separate clocks: the
  world ticks once per second, a battle 20 times per second. A third piece, the **junction**, runs battles next to the
  world and passes the results back. The combat mode's **room host** drives the battle simulation directly, with no
  world ([ADR-0011](adr/0011-combat-rooms.md)).
- **Deterministic.** Given the same starting seed and the same list of commands, the simulations always produce
  exactly the same result, on any machine and any browser engine. To guarantee it, they use whole numbers only (no
  floating point, no randomness except a seeded generator), and the linter forbids anything that could differ between
  machines.
- **A replay is a seed plus a list of commands.** A whole three-day world between bots fits in a small file.
  The server stores periodic **snapshots** and the **command log** in SQLite, so after a crash it rebuilds the world
  exactly where it was. A combat room records each battle's setup and inputs the same way: every battle of a session
  replays to its hash, and a room reopens from its link after a restart.
- **The server is the authority.** Browsers only send commands ("move here", "dominate this creep") or a battle's
  key presses; the server checks them and runs the simulation. In a room, it streams each battle's frames to every
  player and spectator. In the world, it sends each team a **view**: only what that team sees, and only what changed
  since the last message (a **delta**), about 200 bytes per second per player at normal speed.
- **Network delay.** In a fast battle, a round trip to the server takes time. **Client prediction** means your
  browser draws your own creep moving right away, before the server confirms it, to hide that delay. It exists as an
  experiment in the lab; whether the game needs it is decided by the round trips measured in every battle of the
  playtest over the internet.
- **Bots and a headless harness.** The command line tool (`geo`) plays whole worlds bot against bot in seconds,
  runs thousands of AI battles across many seeds, and reports wins, durations and balance, so numbers are tuned with
  data before anyone plays. A **soak test** kills the server several times during a whole world and checks that every
  player ends with exactly the server's view; another puts rooms of eight players and spectators under load.
- **Stack:** TypeScript on Node 26 (Node runs it directly), Preact with signals and SVG in the browser, Vite, `ws`
  for WebSocket, `better-sqlite3`, zod, Vitest (thousands of tests) and Playwright for screenshots.

| Folder | What lives there |
|---|---|
| `packages/sim` | The world simulation: map, creeps, economy, fog, autopilot, bots |
| `packages/battle` | The battle simulation and its AI |
| `packages/junction` | Runs battles next to the world and returns their results |
| `packages/protocol` | The messages between browser and server |
| `apps/server` | The game server: worlds, combat rooms, players, persistence, WebSocket |
| `apps/client` | The browser game (lobby, combat rooms, the world), the replay viewers and the battle lab |
| `apps/cli` | `geo`: headless worlds, battle sweeps, determinism and network checks, a room session's report |
| `params/` | Every balancing number (costs, speeds, HP), as data |
| `docs/` | Design, decisions, specs, playtests and status |
| `scripts/capture/` | The tools that took the screenshots and the clips on this page |

## How the project is run

One person, **the owner**, decides the design; AI coding agents (mostly Claude Code) draft documents, implement and
report. Work moves through explicit gates, and nothing becomes a rule of the game without the owner's OK.

- The **pillars** ([PILLARS](PILLARS.md)) are the filter for every idea: the war is won in the economy and the fight
  in the micro; wealth is physical; any creep can be a hero; the world does not wait for you; collective decisions
  have rules; shape is meaning.
- The **game design document** ([GDD](gdd/README.md)) has one file per system, each split into *Decided*,
  *Proposal*, *Parked* and *Open questions*.
- Each slice goes through a **spec** (what and why), a **plan** (how) and **tasks** (the steps, grouped in
  **phases** called F1, F2…), each approved by the owner ([specs](specs/README.md)).
- Architecture choices are recorded as **ADRs** ([architecture decision records](adr/README.md)), *Proposed* until
  the owner *Accepts* them.
- Each phase is built on its own git branch and merged into `main` when the full check (types, lint, format, tests)
  is green. **Checkpoints** and **playtests** with humans ([PLAYTEST](PLAYTEST.md)) feed findings back into the
  design.

## Words you will meet in the other documents

| Term | In plain words |
|---|---|
| **M0, M1, M1.5, M2** | Milestones: the big steps of the [roadmap](ROADMAP.md). M2, "the ambush", is the current one |
| **Slice** (A, B, D, R, E-min, K, K+, V, P, G, E, T) | A piece of a milestone, named by a letter (see the table above) |
| **Phase** (F1, F2…) | A step inside a slice, one git branch each. "R F3" is phase 3 of slice R |
| **Spec / plan / tasks** | The three documents of a slice: what, how, and the steps |
| **GDD** | Game design document: the rules of the game, one file per system |
| **ADR** | Architecture decision record: a technical choice and why |
| **Checkpoint / C1, C2** | A stop where the owner plays or reviews and gives findings |
| **Owner** | The person who decides the design |
| **`sim`** | The world simulation (`packages/sim`) |
| **`battle`** | The battle simulation (`packages/battle`) |
| **Junction** | The part that opens a battle from the world and returns its result (also slice D's name) |
| **Tick** | One step of a simulation: one world second, or 50 ms of battle |
| **×N, multiplier** | How much faster than real time the world clock runs |
| **Seed** | The number that generates a map and its randomness; same seed, same world |
| **Deterministic** | Same seed and same commands always give the same result |
| **Hash** | A fingerprint of the whole state, used to check two runs match |
| **Command** | The only way to act in a simulation, for humans, rules and bots alike |
| **Command log** | The list of every command, in order: with the seed, it is the whole match |
| **Snapshot** | A saved copy of the whole state at one moment |
| **View / delta** | What one team is allowed to see / only what changed in it since the last message |
| **Fog** | What your team does not see right now |
| **Client prediction** | Drawing your own creep ahead of the server's answer to hide network delay |
| **Core** | The heart of a team's base: it makes creeps and receives deliveries |
| **Creep** | Any unit of a team |
| **DNA** | A creep's innate shape: square, triangle or circle |
| **Dominate / release** | Take direct control of one creep / give it back to its rules |
| **Embodied creep, squad** | The creep a player plays, and the creeps following it (slice G, paused) |
| **Autopilot, rules, preset** | A creep's `condition → action` list; a preset is a ready-made list |
| **Stance** | The autopilot rules for encounters: when to pay, fight or flee |
| **Strategist, bot** | The computer player that runs a whole team |
| **Gambits** | The battle AI's `condition → action` lists |
| **Auto-resolve** | A battle played by the AI alone, with no human |
| **Encounter, extortion, safe-conduct** | Meeting an enemy on the road; demanding its cargo; the immunity bought by paying |
| **Spoils** | Resources left on the ground, free for anyone |
| **Wanderers** | Hostile neutral creeps that hunt loaded creeps |
| **Chronicle** | The story of the match, told in sentences |
| **Battle lab** | The page where combat is tried on its own (`npm run lab`) |
| **Combat mode, room** | Battles with no world: a room joined by a link, its battles one after another (slice V) |
| **Admin** | The player who builds a room's battles; the role passes to someone else if they leave |
| **Spectator** | Someone in a room who watches instead of playing ("Assistir") |
| **Open room** | A room the server runs by itself for a public playtest: it starts its battles and fills places with bots |
| **Session** | Every battle of a room, recorded: replays, standouts, best moments, downloadable as a file |
| **Kit** | A shape's moves in battle, on the Space key, plus the dodge |
| **Wind-up, parry, riposte, shadow step, backstab** | Kit words: the warning before a blow; the triangle's block on a quick press, its counterattack, its jump behind the target; a hit from behind, for double damage |
| **Sweep, matrix** | Many simulated worlds or battles over many seeds, to measure balance |
| **Soak test** | A long run that crashes and restarts the server to prove nothing is lost |
| **Playtest** | A session where humans play and report what was fun or confusing |

The full glossary of game terms is in [GLOSSARY](GLOSSARY.md).

## Try it

You need Node 26 (`nvm use` picks it from `.nvmrc`).

```bash
npm install
npm run dev:combat -- --clients 3        # a combat room, one browser tab per player
npm run lab                              # the battle lab
npm run dev:multi -- --clients 1 --bot   # a world against the bot, one browser tab
npm run geo -- sim --seed 42             # a whole bot-vs-bot world, report in runs/
npm run capture                          # retake the screenshots of this page, into runs/
npm run capture:kits                     # retake the kit clips (needs ffmpeg), into runs/
```

`dev:combat` builds the client, starts a server and opens a tab per player ("Admin", "Jogador 2", "Jogador 3"); a
room can also be created from the lobby at `http://localhost:8080` after `npm run build` and `npm run server`. The
game's interface is in Portuguese for now ("Jogar" is play, "Assistir" is watch, "Núcleo" is the core, "Dominar" is
dominate); everything in the repository is in English. More commands are in [CLAUDE.md](../CLAUDE.md).

## How to help

geometrix is open source under the [GNU AGPL v3.0 or later](../LICENSE), and contributions are welcome:

- **Play** when a playtest link is posted, and say what was fun or confusing. Issues with impressions, ideas and
  questions about the architecture are welcome.
- **Code.** Start from the [status dashboard](dashboard/current-status.md); the conventions are in
  [CLAUDE.md](../CLAUDE.md), and the workflow with AI agents in the [harness guide](HARNESS.md). `npm run check` (types,
  lint, format and tests) must be green.
- **Hosting.** Today the game runs on the owner's machine through a tunnel. If it reaches an MVP, it will need a real
  server; if you can help host it, open an issue.

## Where to go next

| To… | Read |
|---|---|
| See where the project is right now | [Status dashboard](dashboard/current-status.md) |
| Understand the game's rules | [Pillars](PILLARS.md) → [GDD](gdd/README.md) → [Glossary](GLOSSARY.md) |
| See the build order | [Roadmap](ROADMAP.md) |
| Understand the technical choices | [ADRs](adr/README.md) |
| Run or join a playtest | [PLAYTEST](PLAYTEST.md) |
| Work on it with AI agents | [Harness guide](HARNESS.md) |
