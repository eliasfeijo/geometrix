# Roadmap

Each milestone answers a design question in a playtest before the next. The roadmap names only the **current
milestone** and what comes **right after it**; ideas with no milestone stay in the GDD's **Parked** sections.

| Milestone | Scope | Question it answers | Status |
|---|---|---|---|
| **M0 — Design** | Pillars, GDD, ADRs, the DX harness (CLAUDE.md, spec flow) | What are we building? | ✅ |
| **M1 — The wealth cycle** | A minimal world: 2 cores on a small mirrored map, matéria + cristal, creeps that gather and carry to the base, creep production, road building, a basic declarative autopilot, dominate/release ([spec](specs/m1-wealth-cycle/spec.md)) | Is gathering, transporting and investing interesting on its own? | ✅ |
| **M1.5 — The fog** | Per-team view deltas ([ADR-0006](adr/0006-world-sync.md), [network spec](specs/m1.5-network/spec.md)); fog of war, in which clients and bots see only what their team sees ([fog spec](specs/m1.5-fog/spec.md)) | Does hiding information create interesting decisions without making the map unreadable? | ✅ |
| **M2 — The ambush** | An encounter with a load in transit opens a battle instance; a human dominates a creep; the result returns to the world; auto-resolve with no human. Then the first playtest with friends | Does the battle change the course of the world without dominating the game? | **Current** |

## M2 — The ambush

| Slice | Scope | Status |
|---|---|---|
| **A — The encounter** ([spec](specs/m2-encounter/spec.md)) | Names, creep HP, death; approach, attack, extort; pay, refuse, flee; spoils, loot, safe-conduct; the fight by a throwaway roll; autopilot stances; `sim` events and the chronicle | ✅ 2026-11-17 |
| **B — The battle lab** ([spec](specs/m2-battle-lab/spec.md)) | The deterministic battle package, the first combat rule (the grid), the gambits AI, base stats per DNA and simulated latency, on a local page with no world | ✅ 2026-11-20 |
| **D — The junction** ([spec](specs/m2-junction/spec.md)) | The encounter opens the battle instance instead of the roll; two or more sides and joining mid-fight; a human plays the battle from the world client; auto-resolve with no human; the result returns to the world; the **wanderers**, the first neutral faction. Its own ADR for the world side of the contract | ✅ 2026-11-25 |
| **R — Rebalance and pace** | A 2-hour match: a shorter world at a moderate ×N with faster DNAs, by a balance pass of sweeps ([GDD 01](gdd/01-world.md)); the wanderers early and regular ([GDD 05](gdd/05-tribes-and-diplomacy.md)); only the pace rescale against the snowball ([GDD 03](gdd/03-economy-and-logistics.md)); the opening countdown for humans ([GDD 06](gdd/06-battles.md)); "follow", helping an ally in battle, the road builder as an autopilot preset with its plan on the map, and the strategist for both playtest modes ([GDD 07](gdd/07-autopilot.md)); in the client, the selected creep's destination on the map and the current action's estimated time in the panel. Added at the spec's review (owner, 2026-11-25): the click that lists every actor under it, the red sign of a hostile action, the bot's difficulty (the hardest by default) and its reaction to each encounter by estimated risk, dropping the load in the world, and pausing a battle with P. **Out:** combat stats (slice K), the role of cristal, a sink, the deposit tie-break, the empty-deposit memory, the corridor AI. Its final balance pass runs after K+'s merge, split in F8a (K1's battle follow-ups: the attacking dodge, the square catching the circle, the `frontline` dodge rule; owner, 2026-12-01) and F8b (the world sweeps, C4) | ✅ 2026-12-03 (F1–F8b; C1–C4) |
| **E-min — The minimal end** | Before the siege: defeat by elimination in fact, a team's concession, the bot conceding with no chance, a draw at the clock; the world ends when one team remains and freezes read-only; the end screen with the chronicle summary; replay markers; written for N teams ([GDD 01](gdd/01-world.md)); first blood in the chronicle and the end's five events ([spec](specs/m2-minimal-end/spec.md)) | ✅ 2026-11-27 (C1) |
| **K — The DNA kits** | A dodge for every DNA; the square's charged strike and charge; the triangle's frontal guard; the circle's fan ([GDD 02](gdd/02-creeps-and-domination.md), [GDD 06](gdd/06-battles.md)). In the lab first, behind params; the gambits use them; the battle screen shows charge and cooldowns | ✅ 2026-11-28 (K1, K2); K1's changes in K+ and R F8a |
| **K+ — The arcane duelist** ([spec](specs/m2-arcane-duelist/spec.md)) | The triangle as a high-skill duelist: a melee basic; a per-DNA melee wind-up (the square's as a controlled experiment, decided before P); the guard against frontal melee (K1's change 2); a frontal parry with a perfect parry, one attempt per incoming attack; the manual melee and projectile ripostes; the shadow step; a **global** 2× backstab; the gambits that play them. The whole loop enters P ([GDD 06](gdd/06-battles.md), [GDD 07](gdd/07-autopilot.md)). Lab first, F1–F6 | **Design decided** (2026-11-28, 29 and the review of 2026-12-01); spec, plan and tasks approved 2026-12-01; ✅ 2026-12-01 (F1–F6, AD1–AD4) |
| **G — Groups and formations** | **Squads** ([GDD 02](gdd/02-creeps-and-domination.md)): the player builds the squad with Ctrl (a click or a drag box) and a creep in it obeys only that player until released, while a plain order to a free creep is one-shot; dominating (Shift+N) picks the **embodied creep** (a glow and the player's name for everyone); N, Tab and a drag box select; the squad's symbol; a disconnected player keeps the squad; bots lead several squads by difficulty; **C**'s panel, with the squad numbered and reorderable. Formations in the world (the squad follows the embodied creep in the default formation by DNA; the orders follow, hold, attack a target from each DNA's side, release) and in battle (the leader's priority over its squad; Z's commands 1–4: form on me, hold, attack freely, fall back; the battle bots use them); the side each DNA engages from, which revises where a joiner is born in the arena; the battle bot's load experiment, lab only and cuttable. Lab first ([GDD 06](gdd/06-battles.md), [GDD 07](gdd/07-autopilot.md)) | **Design round done** (2026-11-25); [spec](specs/m2-groups/spec.md) approved (2026-11-25), [plan](specs/m2-groups/plan.md) draft. **Paused** (owner, the combat mode's design round, 2026-12-03): P tests only the combat mode, and whether the RTS world goes on, G with it, is decided at P's checkpoint |
| **V — The combat mode** | A mode with no RTS world and no economy ([GDD 06](gdd/06-battles.md)): a room joined by a link and run by an admin who builds each battle as in the lab (sides, places for humans or bots with their difficulty, format shortcuts, arena presets per format, the combat rules and kit experiments), each player picking their DNA; loose battles with a score in the room; no escape and no load; spectators who switch between playing and watching; a controls card and a training 1×1 against an easy bot; each battle recorded for P's checkpoint. [Spec](specs/m2-combat-mode/spec.md) | ✅ 2026-12-03 (F1–F7, V1, V2) |
| **P — The friends' playtest** | The combat mode (slice V) played by friends: the local server reached through a free tunnel, friends joining from their machines with the room's link, several humans in the same battle, the real network's latency measured, and a questionnaire at the end of the session. The RTS world is not in P (owner, 2026-12-03). Since 2026-12-04 also an **open playtest**: a room that runs by itself all day, its link posted to people the owner does not know, with minimal protection against abuse (spec §11; a scope growth the owner chose, as the friends' evening is hard to book). [Spec](specs/m2-friends-playtest/spec.md) | **In progress**: F1 ✅, F2's pre-flight passed; the open playtest (§11) approved 2026-12-04, O1 and O2 done, O3 next |
| **E — Siege and repair** | HP of the core, finished roads and road jobs; how a building is attacked; paid repair; victory by the core. Needs its own design round | After P (C2), if the RTS world goes on |
| **T — More teams** | Worlds of up to 4 teams, with a map that adapts and the wanderers adjusted ([GDD 01](gdd/01-world.md), proposal with the agent's analysis). Needs its own design round | After P, a candidate competing with E; the order at P's checkpoint (2026-11-25), if the RTS world goes on |

```mermaid
flowchart LR
    A["A · the encounter ✅"] --> D["D · the junction ✅"]
    B["B · the battle lab ✅"] --> D
    D --> R["R · rebalance and pace ✅"]
    D --> M["E-min · the minimal end ✅"]
    D --> K["K · the DNA kits ✅"]
    K --> KP["K+ · the arcane duelist"]
    KP -. "F8a, F8b: final balance pass" .-> R
    R --> G["G · groups and formations (paused)"]
    KP --> G
    KP --> V["V · the combat mode"]
    R --> V
    V --> P["P · the friends' playtest"]
    P -. "if the RTS world goes on" .-> G
    P -. "if the RTS world goes on" .-> E["E · siege and repair"]
    P -. "if the RTS world goes on" .-> T["T · more teams"]
```

### Before P: the triangle and the kits' follow-ups (owner, 2026-12-01)

**Decided** (owner, kits K1): the triangle's role gets a design round before the friends' playtest. **Placed** (owner,
the arcane duelist's design review, 2026-12-01; [spec](specs/m2-arcane-duelist/spec.md) §2.2): the round became slice
**K+**, and the order is K → **K+ complete** → R F8a → R F8b → G F3+ → P, with G F1–F2 allowed next to K+ while they
stay in the world. K1's guard against melee is K+'s F2; the attacking dodge, the square catching the circle and the
`frontline` dodge rule are R's F8a. Riposte, shadow step and backstab are not optional: the whole loop is in P; the
square's wind-up is the one controlled experiment, decided before P. **Scope warning:** K+ is about K's size and F8a
adds a battle phase to R, so P moves later; the owner chose the duelist's identity in P over an earlier playtest.

### Why this order (owner, 2026-11-20)

> "The battle has to come in with the junction, and right after it we prepare the ground for the multiplayer
> playtest with more than one human." The goal is a playtest with friends over a free tunnel and a local server,
> with **real gameplay to test**, not only an economy simulator with extortion and RNG combat.

- **D first:** the grid is fun and good enough to see combat in a real match; no new combat rule before the junction
  (lab checkpoint, C9).
- **P right after D:** the deploy, even a test one, and client prediction waited for the joined cycle (C10). The
  playtest runs on the owner's machine with a free tunnel ([ADR-0005](adr/0005-mvp-deploy-vps-websocket.md):
  Cloudflare Tunnel or Tailscale Funnel), not a VPS.
- **E split at D's checkpoint** (owner, 2026-11-25, C2): the owner's session against the bot ended with every enemy
  creep dead and no way to end the match. Only E's **minimal end** comes before P; siege and repair after it.
- **A rebalance and pace round before P** (owner, 2026-11-25, C2): the bot never helped a fight, could not replace its
  losses, the wanderers came late and the map was explored in 3 of 72 world hours. **Scope warning:** R grows M2 with
  the strategist's changes and a new action ("follow"); its design round decides what is in.
- **The R and E-min design round** (owner, 2026-11-25): one round, two slices, run in parallel. The pace was the
  root of C2's findings: the economy was tuned for 72 world hours of bot against bot, and the session covered 4. The
  round also placed the owner's new requests: the road builder as a preset and two panel readouts go into R; the DNA
  kits become slice K before P (**scope warning:** it revises GDD 02's "only base stats in M2" and grows M2 by the
  battle package, the gambits, the lab and the battle screen; the lab first contains the risk); more teams become
  slice T after P, since 4 humans already fit in two teams.
- **R's spec review** (owner, 2026-11-25): the owner added items to R (the actors' list on a click, the hostile sign,
  the bot's difficulty and its reaction to encounters, dropping the load, pausing a battle) and asked for formations
  in the world and in battle. **Scope warning:** R was already the largest slice of M2 and grows again. The agent
  placed the formations and the battle bot's load experiment in a new slice **G** after K, not in R: the world
  formation's entry side changes where a joiner is born in the arena (junction D6), and the battle formation is built
  on the kits (the triangle's guard shields whoever is behind it), so both belong after K and in the lab first. G
  before P delays the playtest. **The owner approved it with R's spec** (2026-11-25): G's design round runs in a
  parallel session while R's plan is written.
- **G's design round** (owner, 2026-11-25): the owner added the roster, the Tab cycle, a review of domination and
  the squads to G, plus the wanderers in groups, a wanderers' stash and trees that can be climbed. **Scope warning:**
  the squads rework domination across `sim`, protocol, server, junction and client, so G becomes about the size of
  R and P moves later; they stay in G because a formation needs a group with an owner. The agent placed the rest
  outside G: the wanderers' groups and stash in the wanderers' own design round after P (GDD 05), the trees as a
  slice of their own after P, a candidate next to E (GDD 01).
- **Slice C** (chat, console and macros) left M2 (2026-11-20); it waits for a milestone.

### The combat mode before P (owner, design round, 2026-12-03)

The owner wants the friends' playtest to test what the kits and the arcane duelist built, the most fun part of the
game today: the RTS world with its economy has no well-defined gameplay yet and may not go on (the owner has other
multiplayer directions in mind, to settle after P). So **P tests only the combat mode** (slice V), and G pauses. The
round's decisions are in [GDD 06](gdd/06-battles.md). **Scope warning:** V adds a product to M2 (a room, an admin, a
link, spectators), but most of it exists: the battle package, the lab's setup form, the junction host's battles on
the server with several humans, and the world client's battle screen. The new part is a room on the server that hosts
battles with no world, and its lobby and setup screens. It is a shorter path to P than G.

### What P should contain (agent's proposal, to approve in P's spec)

- A tunnel how-to in the [PLAYTEST](PLAYTEST.md), tested from outside the owner's network (WSL2 included).
- Friends joining the combat mode's room with its link, and a reconnection that does not lose their place.
- Several humans in the same battle, and spectators (slice V).
- The latency over a real network measured in the battle, which decides client prediction (C10, ADR-0009).
- A session script with the end-of-session questionnaire (slice V records each battle).

## Decisions along the way (condensed)

- **M1 with no fun playtest** (owner, 2026-11-14): with no combat there was nothing to win. M1 closed with the owner's
  session, bots, a compressed soak test and a local readability round (F9).
- **M1.5 before M2** (owner, 2026-11-14): the ambush assumes not everything is visible. Two slices: the network
  (deltas, validated locally) and the fog (after a design round).
- **Fun before deploy** (owner, 2026-11-15): the deploy and the playtest with new people stopped blocking M2; fun was
  judged by the owner in local playtests. **Revised at the lab checkpoint** (2026-11-20): the grid held up to 100 ms
  blind, but the deploy and client prediction wait for the joined junction.
- **The refocus** (owner, 2026-11-20): the brainstorms after the lab checkpoint drifted from the goal of joining the
  world with the battle. They were dropped from the repo; the GDD keeps the older ideas in **Parked**, with no
  milestone. The next milestone is chosen after the friends' playtest.
- The full map of 3 lanes + 2 jungles comes as milestones ask for it, not before.
