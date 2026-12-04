# Playtest

How to run a geometrix playtest session. The earlier sessions (M1 readability, the M1.5 fog, the M2 encounter, the
lab groups 1–6 and 8) are done; their scripts are summarized below, and their findings live in each slice's
`tasks.md`. The junction groups J1–J5 were played freely at slice D's checkpoint C2 (2026-11-25; J6 left to P).
The rebalance groups (checkpoint C3) were played on 2026-11-28 (R4 and R5 skipped by the owner; findings in R's
[F7 record](specs/m2-rebalance/tasks.md)).
The combat mode's V1 and V2 were played on 2026-12-03 ([records](specs/m2-combat-mode/tasks.md)).
**Pending:** lab group 7 (the movement options).
**Next:** the friends' playtest (slice P, [ROADMAP](ROADMAP.md)): [setup and groups P-0 to P-6](#the-friends-playtest-checkpoint-p).

The game's interface is in Portuguese; the labels below are quoted as they appear on screen, with a gloss.

## The world: setup (owner)

Node 26 and `npm install` done. At the repo root:

```sh
npm run dev:multi -- --clients 2 --mult 36
```

Builds the client, starts the server at `http://localhost:8080`, creates a world and opens one tab per player
(Blue and Orange alternating), already inside the world.

| Option | What for |
|---|---|
| `--clients 1` | One person alone, against the empty other side |
| `--bot` | A bot on Orange and every player on Blue |
| `--mult 6` | ×6: the encounter's 60 s reaction window lasts 10 real seconds; an hour of world takes 10 real minutes |
| `--mult 12` | Slow enough to see a road job (2 world minutes = 10 s real) |
| `--seed 42` | The same map for every session (compare answers) |
| `--no-open` | Only prints the URLs (to open in another browser or machine) |
| `--net` | The network panel (`?net=1`) |

### Access

- **Same machine:** the tabs `dev:multi` opens. Each tab is one player.
- **Another machine on the local network:** the server listens on every interface, so `http://<machine-ip>:8080`
  works outside WSL. **On WSL2** the port does not show on the network without `networkingMode=mirrored` in
  `.wslconfig` or a `netsh interface portproxy` on Windows. Not tested yet.
- **Over the internet (slice P, not tested yet):** a free tunnel to the local server
  ([ADR-0005](adr/0005-mvp-deploy-vps-websocket.md)): Cloudflare Tunnel (`cloudflared tunnel --url
  http://localhost:8080`, a temporary `trycloudflare.com` address, WebSocket included) or Tailscale Funnel. Slice P
  validates one of them from outside the owner's network and writes the steps here.
- The player token goes in the URL fragment and leaves the address bar after joining: to send a link to another
  machine, use `--no-open` and copy the printed URL.

### Earlier world sessions (done)

| Session | Hypothesis | Script (summary) | Findings |
|---|---|---|---|
| M1 readability (F9) | Is gathering, transporting and investing interesting on its own? Is the map readable? | Look without touching; ten tasks (core, full load, names, dominate, gather cristal, build a road, produce, upgrade, release); 10 min free play; a 1–5 questionnaire | [M1 tasks](specs/m1-wealth-cycle/tasks.md) |
| M1.5 fog | Does hiding information create decisions without making the map unreadable? | Black × remembered × visible; how far the team sees; find cristal; the last value seen; the enemy and its core; a road into the dark | [fog tasks](specs/m1.5-fog/tasks.md) |
| M2 encounter | Does the encounter create conflict and story, change what the player does, without dominating the game? | `--mult 6 --seed 42 --bot`; read an encounter in the chronicle; HP; extort and attack while dominating; the reaction panel; spoils; the raider preset; what changed after the first ambush | [encounter tasks](specs/m2-encounter/tasks.md) |

## The junction: the world with battles (checkpoint C2) — played 2026-11-25

Slice D's sessions ([spec §8](specs/m2-junction/spec.md)): the encounter now opens a real battle instead of the roll.
Two worlds, at ×6 and on seed 42: first alone against the bot (J1–J5, ~50 min), then three tabs with no bot (J6,
~15 min). The groups go in this order because the wanderers are born only after the first world hour (10 real
minutes at ×6) and multiply after that, and because J6 needs a fresh world without the bot.

**What is recorded by itself:** every battle (who, how it opened, how long, how it ended, each human input) is in the
server's database (`data/geometrix.db`); Claude reads it after the session and builds the tables. Note only what you
felt and the answers.

How a battle works in the world (the lab's rules, plus):

- **Attacking** opens the battle at once; an **extortion refused** ("Recusar e lutar", refuse and fight) opens it too.
  A creep in a battle stands still in the world (crossed blades over it) until it dies, escapes or the battle ends.
- **Your dominated creep in a battle opens the battle screen by itself**, over the map, with the 3 s countdown. The
  battle then runs in **real time** ("tempo real" in the bar) while you play; with nobody playing it runs on the
  world clock ("relógio do mundo"), a battle second per world second (at ×6, six per real second).
- **"Voltar ao mapa"** (back to the map) or **Esc** goes back to the map; the banner **"Voltar à batalha"** brings
  it back. The keys in the arena are the lab's: arrows or WASD, Shift + arrow turns, space attacks, Q drops the purse,
  E picks up. Tab, 0, R and P do nothing here.
- On the map, a battle is a **bubble** with a **sign** split in its sides' colors; clicking the sign selects the
  battle, and the inspector offers **"Assistir"** (watch). The chronicle tells the openings, joins, escapes, deaths
  and ends.
- **Joining:** right-click an enemy that is in a battle with a dominated creep and choose **"Atacar"**: the creep
  walks to the bubble and enters on its team's side (it waits at the edge while the side's zone is full).
- **Wanderers** (sand-colored circles, "andarilhos"): born in the jungle band along the river after the first world
  hour, up to 4 alive. They attack only **loaded** creeps in sight, join battles they see, carry what they loot and
  leave it as spoils when they die. A right click on one offers only "Atacar" (they do not pay).
- In the battle screen's roster, **"Dominar"** takes another participant of your team and **"Liberar"** releases
  yours (the world's dominate and release, with their cooldown).

### Setup (J1–J5)

```sh
npm run dev:multi -- --clients 1 --bot --mult 6 --seed 42
```

One tab, Blue, with the bot playing Orange. Open the chronicle on the right and keep it visible.

### Group J1: ambush (~10 min)

1. Dominate a **Blue triangle** ("Dominar" in the inspector) and walk it toward the middle of the map, where the
   Orange creeps gather.
2. When an Orange creep is in sight, **right-click** it and choose **"Atacar"**. The battle screen opens by itself:
   wait for the countdown and fight.
3. At the end, read the end table and press **Esc**. Look at the map and the chronicle: where did your creep come
   back, what happened to the loads?
4. If an Orange raider **extorts** one of your creeps (the reaction panel appears while you dominate it), answer
   **"Recusar e lutar"** and fight the battle that opens.

```
GROUP J1
Q1 Did the fight pay off the risk? Would you attack again with the same creep, or not?
Q2 Did the screen open at the right moment? Was the countdown long, short, fine?
Q3 After Esc, did you understand from the map and the chronicle how it ended?
```

### Group J2: taking over and reinforcing (~10 min)

1. Release your creep ("Liberar"). Watch the map and the chronicle until a battle opens with a Blue creep in it
   (a bubble with a blue arc in the sign; the chronicle tells it).
2. Click the battle's **sign**, then **"Assistir"** in the inspector: the screen opens watching ("Assistindo").
3. In the roster, click **"Dominar"** on the Blue participant: you take it mid-fight, with no countdown, and the bar
   changes to "tempo real".
4. In the next battle you see (or the same one, if it lasts): before it ends, **Esc** to the map, **dominate a free
   Blue creep nearby** and right-click an **enemy participant** → **"Atacar"**: a reinforcement. See it walk into the
   bubble and enter; open the screen ("Voltar à batalha" or "Assistir") and fight with it.

```
GROUP J2
Q4 Taking a creep mid-fight: did it feel like control, or like arriving late?
Q5 Did the reinforcement arrive in time? How long from the order to entering the arena?
Q6 Did the locked time bother you (your creep standing still in the world while the battle runs)?
```

### Group J3: watching from outside (~5 min)

Without dominating anyone in it, follow a battle of your team from the map: the bubble, the sign, the crossed blades,
the chronicle. Then open it with "Assistir" and go back with Esc.

```
GROUP J3
Q7 Without opening it: did you know a battle was happening, where, and who was in it?
Q8 Does the chronicle tell enough to follow it (who started, who joined, who fled, who won)? Is the tone right?
```

### Group J4: the wanderers (after ~10 real minutes; ~15 min)

1. When the chronicle says a wanderer was born ("surge na mata do rio"), find it on the map (a sand circle in the
   band along the river).
2. **Being attacked loaded:** dominate a Blue collector carrying a load and make it cross the band near the wanderer.
   Fight, or run for the border.
3. **Hunting a full one:** when a wanderer carries a load (a colored dot inside its circle; the right-click menu says
   "leva …"), right-click it with a dominated creep → **"Atacar"**. If it dies, pick up its spoils (right-click the
   pile).

```
GROUP J4
Q9 Being attacked loaded: fair, unfair, too frequent, too rare? Did fleeing work?
Q10 Hunting a loaded wanderer: was it worth it? Did you find one carrying something?
Q11 Did the wanderers change your routes or how you carry loads?
```

### Group J5: closing alone (~5 min)

```
GROUP J5
Q12 What did you change after the first battle?
Q13 Does the battle change the course of the world without dominating it (too many, too few, about right)?
Q14 The square against the circle (an open question in GDD 06): did one DNA feel stronger in the world's battles?
```

### Group J6: three tabs, no bot (~15 min)

```sh
npm run dev:multi -- --clients 3 --mult 6 --seed 42
```

Three tabs: **Jogador 1** (Blue), **Jogador 2** (Orange), **Jogador 3** (Blue). Stop the J1–J5 server first
(Ctrl+C).

1. In tab 1, dominate a Blue creep; in tab 2, an Orange creep; walk both toward the middle until they see each other.
2. In tab 1, right-click the Orange creep → "Atacar". Both screens open; fight one against the other, switching tabs
   (each tab keeps its own creep).
3. In tab 3, click the battle's sign → **"Assistir"**: a teammate watching.
4. Still in tab 3: Esc, dominate another Blue creep near the battle, right-click the Orange participant → "Atacar": a
   third creep joining. Play it from tab 3.
5. Optional, with `?net=1` in a tab's address (or `--net` at the start): the network panel's **"Movimento"** selector
   in a battle, as in lab group 7.

```
GROUP J6
Q15 Human against human: did it feel like a fight between people? Did either side keep control all the time?
Q16 The teammate watching: did the screen show enough to understand who was winning?
Q17 The third creep joining: did it enter in time, in a sensible place?
Interpretations to validate (junction tasks): F4 record 1–9 and F5 record 1–14, yes or no for each (Claude reads
them out one by one in the session).
```

### After J6: the checkpoint questions

```
C2-1 The hypothesis (spec §1): does the battle pay off the risk, change the course of the world, without dominating
     the game? Is the world readable with battles in it?
C2-2 The order of E (siege and repair) against P (the friends' playtest): E first, P first, or P with E's minimum?
```

## The minimal end (checkpoint C1) — played 2026-11-27

Slice E-min's sessions ([spec §8](specs/m2-minimal-end/spec.md)): does the match end when it feels over, is the end
readable, can the story be found again? Short worlds through `--set` (world params of the session only), at the
default ×8. At this ×N: the minimum time before "Desistir" is 15 real minutes by default, a vote lasts 60 s, the wait
after a rejected vote 3 min. One group at a time; stop the server (Ctrl+C) between groups.

### Group E1: against the bot until it concedes (~15–25 min)

```sh
npm run dev:multi -- --clients 1 --bot --bot-difficulty easy --seed 42 --set creep.cost.materia=99999 --set end.concedeAfterSeconds=0
```

Nobody can produce (the creep's cost is out of reach), so a death is final. To bring others along, select a Blue
creep that is not dominated, **"Seguir…"** in its rules, and click the leader (or, dominating one, right click an
ally, "Seguir"): the followers join its fights.

1. Dominate and hunt the Orange creeps ("Atacar") until the bot is left with one: it concedes on its next decision.
2. On the end screen, read the result, how it ended, the table and "Melhores momentos" (the best moments).
3. **"Ver o mapa"**: the frozen world; try to command a creep. **"Ver o resultado"** brings the end screen back.
4. **"Ver o replay"**: let the marks load, then hover and click a few.

### Group E2: a concession between two tabs (~10 min)

```sh
npm run dev:multi -- --clients 2 --seed 42 --set end.concedeAfterSeconds=0
```

1. In the Orange tab, **"Desistir"**: read the dialog, then **"Cancelar"**.
2. In the Blue tab, send a creep to attack an Orange one, so a battle screen is open there.
3. While it runs, concede in the Orange tab, through the confirmation. Watch what the Blue tab shows.
4. Leave to the lobby: the world lists its result.

### Group E3: the team's vote (~10 min)

```sh
npm run dev:multi -- --clients 3 --seed 42 --set end.concedeAfterSeconds=0 --set end.concedeRetrySeconds=240
```

Tabs 1 and 3 are Blue, tab 2 is Orange.

1. Tab 1: **"Desistir"**. Tab 3 sees the vote panel; answer **"Não"**. "Desistir" counts down the wait (30 real s).
2. Tab 1: **"Desistir"** again. In tab 1, try **"Retirar o meu sim"** (take my yes back); wait the 30 s.
3. Tab 1: **"Desistir"** once more and answer nothing in tab 3: at the deadline (60 s) the silence counts as yes.

### Group E4: the clock (~6 min)

```sh
npm run dev:multi -- --clients 2 --seed 42 --set world.durationSeconds=2400
```

The world lasts 5 real minutes. "Desistir" counts down to a time the world never reaches. Play both sides a little
and let the clock run out: the draw.

### Group E5: the marks of a whole match (~10 min)

```sh
npm run geo -- sim --seed 42 --days 3
npm run dev:multi -- --clients 1
```

Leave the world to the lobby and, under "Assistir replay (o replay.json de um geo sim)", open the `replay.json` of
the run just made (`runs/<id>/`).

1. Time from choosing the file to the marks being ready (target: 10 s).
2. Find the match's turning point with the marks: toggle the kinds, hover for the sentence, click to jump.
3. Drag to the last tick: the end screen opens.

### The checkpoint questions

```
Q1 Did the match end when it felt over?
Q2 Did the end screen tell you what happened? Are the moments' sentences enough, or should a battle say its size
   and load?
Q3 Is "Desistir" easy to find and hard to hit by accident? Is the vote clear?
Q4 Did the marks lead you to the moments that mattered?
Q5 The new sentences (the first blood, a team leaving, the vote, the world's end): is the tone right?
```

## The rebalance (checkpoint C3) — played 2026-11-28

Slice R's sessions ([spec §8](specs/m2-rebalance/spec.md)): did 2 hours feel like a match, can a team rebuild, does
help arrive, can the player read what is coming, and which ×N. The default params are the 2-hour world at **×8** (no
`--mult` needed); ×6 and ×12 are other params files (group R5). One group at a time; stop the server (Ctrl+C) between
groups.

To bring creeps along: select a Blue creep that is not dominated, **"Seguir…"** in its rules, and click the leader
(or, dominating one, right click an ally, **"Seguir"**). The followers join its fights.

### Group R1: a match against the hard bot (30 min to 2 h)

```sh
npm run dev:multi -- --clients 1 --bot --bot-difficulty hard --seed 42
```

Play as you like; stop when it feels over (**"Desistir"** opens after 15 real minutes) or let the clock end it.

1. The opening: note the real minute you could first pay for a new creep, and when you saw the first wanderer.
2. Attack early, with all your creeps, near the bot's core (dominating one, with followers): watch how the bot
   answers the rush, and what your own control (the micro) felt like against its answer.
3. Make one square a **"Construtor de estrada"** (road builder, in the rules editor): read its **"Plano"** and the
   dashed path on the map.
4. Select creeps on the way somewhere: read the destination on the map and **"Previsão"** in the inspector.
5. Click a busy deposit or your core zoomed out: the list of actors. Click a wanderer: its inspector.
6. When an enemy comes: did you see the red sword and its line before the fight? Is the sword confused with the
   "in battle" mark?
7. At the end, read **"Melhores momentos"**: each battle now says its size and load.

```
GROUP R1
Q1 Did it feel like a match, with an end in sight? Until which real minute did you play, and why did it stop?
Q2 Could you rebuild after losing creeps? First new creep at real minute: __  First wanderer seen: __
Q3 Did you know where each creep was going and when it would get there?
Q4 Did you see the bot's attacks coming? In your rush: did its help and defense arrive, did its choices make
   sense, and how did your micro feel against them?
Q5 The list of actors: opened when you wanted it, or in the way?
Q6 Roads (10 matéria a segment): too cheap? The builder's speed?
Q7 The moments' size and load: enough, wrong, missing something?
```

### Group R2: two tabs on one team against the bot (~20 min)

```sh
npm run dev:multi -- --clients 2 --bot --bot-difficulty normal --seed 42
```

1. In tab 1 dominate a creep; in tab 2, dominating another, right click it → **"Seguir"**.
2. Release one and give it **"Seguir…"** in the rules editor; walk the leader into a fight.
3. When the opening alert of a battle shows (the 5 s hold), click **"Entrar"** (try it too when the other tab already
   dominates the creeps in the battle).
4. Click a wanderer; carry a load into danger and use **"Largar carga"** in the panel.

```
GROUP R2
Q8  "Seguir": did the followers do what you expected?
Q9  Did the 5 seconds let you get into the fight? Was "Entrar" what you wanted?
Q10 "Largar carga": useful? Did you find it?
```

### Group R3: two tabs on opposite teams (~15 min)

```sh
npm run dev:multi -- --clients 2 --seed 42 --set end.concedeAfterSeconds=0
```

1. Pull help from both sides into one fight: rules or followers on each team.
2. In a battle, press **P** in one tab; resume it with **P** from the other, and watch both countdowns.
3. Get extorted while dominating: try **"Largar carga"** in the reply.
4. Concede in one tab, then **"Ver o replay"**: drag the timeline and release it, then play. It must not stay stuck
   (fixed at E-min's C1, checked headless only).

```
GROUP R3
Q11 Did help arrive, yours and the other side's?
Q12 P: was the pause and its countdown clear in both tabs?
Q13 The replay's timeline after a release: moves freely, or stuck?
```

### Group R4: the difficulties (~15 min each)

```sh
npm run dev:multi -- --clients 1 --bot --bot-difficulty easy --seed 42
npm run dev:multi -- --clients 1 --bot --bot-difficulty normal --seed 42
```

```
GROUP R4
Q14 Easy, normal, hard: did you feel the difference? In what?
```

### Group R5: the ×N (~15 min each)

```sh
GEO_PARAMS=params/pace-x6.json npm run dev:multi -- --clients 1 --bot --seed 42
GEO_PARAMS=params/pace-x12.json npm run dev:multi -- --clients 1 --bot --seed 42
```

×6 is a slower world and ×12 a faster one; both last 2 real hours. Compare each with the ×8 you played.

```
GROUP R5
Q15 Which ×N: 6, 8 or 12? Why?
Q16 Battles you did not join: too fast at that ×N?
```

## The battle lab

The battle has its own page, with no world and no game server: a battle is set up by hand, played dominating a creep
(or watched), with a simulated network between the page and the battle. Groups 0–6 and 8 were played at the lab
checkpoint (2026-11-18 to 20; results in the [lab tasks](specs/m2-battle-lab/tasks.md)). Group 7 is pending.

### Setup

```sh
npm run lab
```

Opens the lab on Vite (`/lab.html`). Without Vite: `npm run build` and `npm run server`, then
`http://localhost:8080/lab`. The page does not talk to the game server: everything runs in the browser.

- **Use a single tab at the same address** from start to end: the session record lives in this browser, per address
  (5173 and 8080 have separate records).
- In the **"Sessão"** (session) panel: export and **"Limpar"** (clear) old battles before a new session.
- In the **"Rede simulada"** (simulated network) panel: RTT and the **"Movimento"** (movement) selector.

Keys (on the whole page, unless a form field has focus): **arrows or WASD** move, **Shift + arrow** turns, **space**
attacks (with the DNA's kit on, a tap attacks and holding it is the skill), a **double tap** of a direction dodges,
**Q** drops the purse, **E** picks up, **Tab** dominates the next creep, **0** releases, **R** restarts,
**P** or **Esc** pauses and resumes.

The rules a player needs to know:

- Every battle starts with the **3 s countdown**: everyone stands still and can only turn. At its end, what is
  **held** counts (direction, space, Q or E); what was pressed and released during it is discarded.
- **A standing creep takes its first step at once**, and each tap moves one cell.
- Whoever stays **2 s** on the border ring without being hit escapes. If the whole battle goes **15 s** with no damage
  to anyone, **everyone flees**. The battle ends when at most one side is left.
- **On screen:** an attacker pulses in a ring of its side's color; whoever is hit flashes white, with the damage
  rising in yellow; a shot that vanishes leaves an **x**. A dying creep shatters; a fleeing one leaves an arrow off the
  arena. The time without damage is a discreet line above the arena, red and large over it in the last 5 s.

### The kits (checkpoint K1) — done 2026-11-28

Results in the [K1 record](specs/m2-kits/tasks.md#k1-record-2026-11-28).

The setup form's **"Kits"** boxes switch each kit for the next battle (all on when the page opens): esquiva (dodge),
golpe e investida ■ (strike and charge), guarda ▲ (guard), lança ▲ (lance), leque ● (fan), reflexo ▲ (reflection).
The exported log and the session record keep them.

| DNA | Holding space | On screen |
|---|---|---|
| ■ | fills the bar (1 s); release strikes the cell in front and stuns; walking while holding **charges**, and walking into an enemy strikes by itself | arc under the creep, streaks behind it |
| ▲ | past a tap, the **guard** is up (until the bar fills, 2 s): no walking or turning; release fires the basic attack | thick bar on its face |
| ● | fills the bar (1 s); release fires the **fan**, longer with a fuller bar | arc under the creep |

Any creep: a double tap of a direction dodges two cells (faded while untouchable); a ✶ is a stun. The panel "Kit de
…" shows your bar and cooldowns.

Rocks arena ("pedras"), 1 × 1, full HP, normal AI, RTT 0, "interpolar (1 tick)", ×1, unless a step says otherwise.
Group by group; export the session at the end.

**K-A: dominating, kits on (9 battles).** Each of ■, ▲, ● dominated against each of ■, ▲, ●.

```
K-A (per DNA you played)
Did the kit do what you wanted? (the hold, the release, the double tap)
Did the basic attack going out on release feel late?
Could you see the other's kit coming, in time to answer it?
Which matchup was decided before you played?
```

**K-B: the AI with and without kits (6 instant battles, or ×4 to watch).** "ninguém (só assistir)": ■ × ▲, ■ × ●,
▲ × ● with every box on, then the same with every box off.

```
K-B
What changed with the kits? Which AI used its kit badly?
```

**K-C: the lance and the reflection (4 battles).** ▲ dominated × ●: (1) all on; (2) without "lança ▲" (the shot);
(3) without "reflexo ▲" (the guard only blocks). Then ▲ × ■ without "lança ▲".

```
K-C
Lance or shot? Reflecting or only blocking? Why?
```

**K-D: the short blind session (~30 battles of ~30 s).** For each DNA dominated, one setup (against the AI that gave
the best fight in K-A): **"Sessão curta (0 e 100 ms)"**, 10 battles with the RTT hidden, a 1–5 score after each
("is it playable?").

```
K-D
Nothing to write: the scores are in the export. Anything that felt worse with latency?
```

**K-E: closing.**

```
K-E
Per kit (strike and charge, guard, reflection, lance, fan, dodge): passes, changes (what?) or stays off.
Which kit would you switch off first?
The square against the circle, and the 1 × 1 matchups that felt one-sided: leave for R's balance, or change a kit now?
Should "linha de frente" (the ■ AI) get a dodge rule?
The spec's hypothesis questions 1–4 (m2-kits/spec.md §1).
Interpretations to validate (m2-kits/tasks.md, F1–F5 records): any "no"?
```

### Group 7: movement, the four options (~10 min, 8 battles) — pending

Outside blind mode, ▲ dominated × ● at the rocks ("pedras"). The **"Movimento"** selector has four ways of drawing
the same combat (the battle does not change, only the drawing; ADR-0009):

| Option (on screen) | What it does | Measured in Chromium (▲ held; key → first on-screen move, 0 / 150 / 300 ms) |
|---|---|---|
| "sem interpolar" (no interpolation) | each creep jumps to the cell | 52 / 175 / 345 ms; stands ~240 ms between steps |
| "interpolar (1 tick)" | today's default: slides 50 ms, stands the rest of the step | 64 / 231 / 329 ms; stands ~210 ms between steps |
| "deslizar o passo inteiro" (slide the whole step) | slides at the DNA's speed, no pause, up to one step behind | 60 / 239 / 354 ms; no pause |
| "prever o meu creep" (predict my creep) | your creep moves the moment you press, without waiting for the network; the others as in 1 tick | 15 / 16 / 43 ms; no pause |

1. RTT **0 ms**. One battle with each option, in the table's order (4 battles).
2. RTT **150 ms**. One with each again (4 battles).
3. At the end, back to "interpolar (1 tick)" and RTT 0 ms.

What to look at: the pause between steps while holding a direction, whether your creep feels "late" or "sliding",
whether the prediction ever draws the creep where it is not (it corrects when wrong: a block, another creep ahead),
and whether aiming at the ● gets easier or harder.

```
GROUP 7
F6 At 0 ms, which of the four feels best? And worst? Why?
F7 At 150 ms, the same question.
F8 Did the prediction ever fool you (the creep appeared somewhere and went back)? Where?
F9 Which one do you want as the lab default (and, after the junction, as the starting point for the game)?
Interpretations to validate (lab tasks, F7 record): yes or no for each of 1–5.
```

### Earlier lab groups (done)

| # | Group | What it measured |
|---|---|---|
| 0 | Setup | A clean record, RTT 0, "interpolar (1 tick)", ×1, normal AI |
| 1 | Duels dominating (9 battles) | Each DNA against the normal AI in the three arenas ("pedras", "aberta", "corredor") |
| 2 | The AI in your place (27 instant battles) | The same 9 matchups AI × AI, for the "Você × IA" (you × AI) comparison |
| 3 | Watching | A 3 × 3 at the rocks and a 1 × 1 × 1 in the open arena |
| 4 | Changing the fight | Editing gambits and sending a reinforcement mid-fight |
| 5–6 | Blind (~30 battles) | The RTT drawn by the page among 0–300 ms, a 1–5 score before revealing it |
| 8 | Closing | The tables, the hypothesis questions and the next rule (none before the junction) |

## The world with kits (checkpoint K2)

Slice K's world phase ([spec §8](specs/m2-kits/spec.md)): a battle in the world client against a wanderer
and against the bot's creeps, with the kits that passed K1 (strike and charge, guard, reflection, fan,
dodge; the lance stays off). The world's `params/battle.json` has these kits enabled. One group at a time;
stop the server (Ctrl+C) between groups.

### Setup (K2)

```sh
npm run dev:multi -- --clients 1 --bot --seed 42
```

One tab, Blue, with the bot playing Orange. The world multiplier is **×8** (the params' default): an hour of world
time lasts 7.5 real minutes. The wanderers are born after **2400 world seconds (5 real minutes at ×8)**. Open the
chronicle on the right and keep it visible.

### Group K2-A: a wanderer battle (~15 min)

1. From real minute 5, find a wanderer on the map (a sand-colored circle in the band along the river). The chronicle
   announces its birth ("surge na mata do rio") only if your team has it in sight at that moment. Wanderers are circles and have the circle's kit (the fan).
2. Dominate a **Blue collector carrying a load** (a colored dot inside its circle) and make it cross the
   band near the wanderer. The wanderer attacks **loaded** creeps in sight.
3. When the battle screen opens by itself, wait for the countdown (**"A batalha começa em X s"**) and fight.
   Your kits are active: **esquiva** (double tap a direction), **golpe e investida** (hold Space to charge,
   release to strike), **guarda** (hold Space past a tap to guard, release fires the basic shot), **leque**
   (hold Space to charge the fan's range, release fires three projectiles).
4. At the end, read the end table and press **Esc** ("Voltar ao mapa"). Look at the map and the chronicle:
   where did your creep come back, what happened to the loads?

```
GROUP K2-A
Q1 Did the fight pay off the risk? Would you attack a wanderer again with the same creep?
Q2 Which kit made the difference (the dodge, the charge, the guard, the fan)?
Q3 Could you see the wanderer's kit coming (it has the circle's fan) in time to answer it?
Q4 After Esc, did you understand from the map and the chronicle how it ended?
```

### Group K2-B: battles against the bot with every kit (~25 min)

1. Release your creep ("Liberar"). Walk a **Blue square** toward the Orange core. When an Orange creep is in
   sight, right-click it → **"Atacar"**. Fight with the square's strike and charge, the dodge.
2. Release, then dominate a **Blue triangle**. Walk it toward an Orange creep and attack. Fight with the
   triangle's guard and the reflection, the dodge.
3. Release, then dominate a **Blue circle**. Walk it toward an Orange creep and attack. Fight with the
   circle's fan and the dodge.
4. Optional: in a battle, press **P** to pause and resume with **P**; watch both countdowns
   (**"Pausando em X s"**, **"Pausada · P retoma"**, **"Retomando em X s"**). In the roster, click
   **"Dominar"** on another Blue participant to take it mid-fight (no countdown, the bar changes to "tempo real").

```
GROUP K2-B
Q5 Square: did the charge and the dodge let you reach the circle? Did the strike's stun feel readable?
Q6 Triangle: did the guard block the shots you expected? Did the reflection turn a fight?
Q7 Circle: did the fan cover the area you wanted? Did the cooldown feel right?
Q8 Across the three: did the double-tap dodge feel like an attacking move (closing and opening space)?
Q9 Taking a creep mid-fight: did it feel like control, or like arriving late?
Q10 The locked time (your creep standing still in the world while the battle runs): did it bother you?
```

### Measured by the agent before K2

- Junction matrix: aggressor circle × square victim, fighting — win rate (target ≤ 75%). Run `npm run geo -- junction matrix --seeds 1-100`.
- Battle sweep: any DNA pair exceeding 75% wins in all three arenas. Run `npm run geo -- battle sweep --seeds 1-100 --kits on,off`.
- Wanderers against the square: share of loaded squares a wanderer kills in 3 days of seed 42. Run `npm run geo -- sim --seed 42 --days 3`.
- AI kit use: each kit used in at least half of battles where its DNA fights > 10 s. Check sweep and matrix reports.
- Kits off = today: with every kit off, sweep gives same wins and durations as before K. Run `npm run geo -- battle sweep --kits off`.
- Duration: median 1×1 and 3×3 with kits on, reported for R. Run `npm run geo -- battle sweep --kits on`.
- Auto-resolve cost: 3×3 of 120 battle seconds ≤ 50 ms median; junction matrix ≤ 2× its ~10 s. Run `npm run geo -- battle sweep --kits on` and `npm run geo -- junction matrix --kits on`.
- Network: battle frame with kits' fields within watcher budget (16 KB/s). Run `npm run geo -- net --seed 42 --days 3` with a watcher.
- Determinism: `npm run geo -- battle verify --seeds 1,42,649`, `npm run geo -- verify --seed 42`, `npm run soak` green.

### The checkpoint questions (K2)

```
K2-1 The hypothesis (spec §1): do the kits give the grid interesting micro? Does the square get a game against the kiting circle? Do the gambits use the kits credibly? Do the kits hold the latency the grid held?
K2-2 From Group K2-A: did the fight pay off the risk? Which kit made the difference? Could you see the wanderer's kit coming?
K2-3 From Group K2-B: square — did the charge and dodge let you reach the circle? Triangle — did the guard and reflection work? Circle — did the fan cover the area? Across the three: did the dodge feel like an attacking move? Taking a creep mid-fight: control or arriving late? Locked time: did it bother you?
```

## The arcane duelist in the world (checkpoint AD4)

Slice K+'s world phase ([spec](specs/m2-arcane-duelist/spec.md), [tasks](specs/m2-arcane-duelist/tasks.md) F6): every
mechanic that passed AD1–AD3 is on in the world's `params/battle.json`: the wind-ups (■ 450 ms, ▲ 250 ms), the
triangle's melee basic, the guard's melee block, the Parry and the Perfect Parry, both Ripostes, the Shadow Step, the
backstab and the square's straight charge. The groups are **scenarios with a stop condition**, not a number of
battles; each is sent on its own, planned again from the earlier answers.

### Setup (AD4)

```sh
GEO_PORT=8097 GEO_DB=/tmp/geo-ad4.db npm run dev:multi -- --clients 1 --bot --seed 42
```

One tab, Blue, against the bot on Orange at ×8. A battle opens by itself when creeps meet; stop the server (Ctrl+C)
when done and delete the scratch database.

### Group AD4-A: the triangle in a world battle

Dominate a **Blue triangle** and attack Orange creeps (right-click → "Atacar"). **Stop** when you have parried one
blow, or lost three fights. Read: the wind-up's cells and ring on the world's screen, the Parry (tap Space as the
blow lands) and PERFEITO, the Riposte window, the Shadow Step's landing and the backstab.

```
GROUP AD4-A
Q1 Did the world's screen draw the wind-up, the Parry and the Riposte as the lab did?
Q2 Did anything work in the lab and not here (a key, a cue, the timing)?
Q3 Over the real network (no simulated RTT), was the Parry as possible as in the lab?
```

### Group AD4-B: a square, and the AI's duelists

Dominate a **Blue square**. **Stop** when the AI's triangle has parried or riposted you twice, or you have killed one.
Then watch from the map until two battles between the bots end by themselves.

```
GROUP AD4-B
Q4 The square's wind-up and straight charge in the world: readable, and did the AI's triangle answer them?
Q5 Did the AI's square charge a target that was only standing in the open (spec §5 interpretation 6)? Should it?
Q6 The bots' battles on the map: did the results look sensible?
```

## The combat mode (checkpoint V1) — played 2026-12-03

Slice V's room of battles ([spec](specs/m2-combat-mode/spec.md) §8, [tasks](specs/m2-combat-mode/tasks.md) F6): the
owner runs a room alone with a few tabs, before P brings friends. The session's screens are not here (V2, after F7).
The groups are **scenarios with a stop condition**; each is sent on its own, planned again from the earlier answers.
The findings are in the [F6 record](specs/m2-combat-mode/tasks.md).

The questions V1 answers: **can a newcomer learn it in minutes** and **can the owner run a session alone** (spec §1,
questions 2 and 4), **which arena preset feels wrong in size**, and **what is missing before the friends**.

### Setup (V1)

```sh
GEO_PORT=8097 GEO_DB=/tmp/geo-v1.db npm run dev:combat -- --clients 3
```

Opens three tabs, "Admin", "Jogador 2" and "Jogador 3", all spectators of one new room, and prints the room's link,
the command that restarts the server with the same room and the one that downloads and verifies the session. Put the
Admin tab and one other side by side. **Only the focused window takes keys:** a creep of another tab stands still
while its player does nothing, so make the places you do not drive **bots**. At the end, Ctrl+C and delete the
scratch database.

**The owner's way** (asked for during V1, and how friends will enter): in your own terminal, `npm run build`, then
`GEO_PORT=8097 GEO_DB=/tmp/geo-v1.db npm run server`; open the address, "Criar sala" under "Modo combate", and open
the copied link in a private window or with `&slot=2` for each other player, typing a name.

### Group V1-A: the first battle

In **Admin**: format **1×1**, then "Jogar" in Admin and in Jogador 2. Try Jogador 2's DNA select, the "trava" box and
"liberar" / "sentar:". Turn Jogador 2's place into a **bot** (normal) and start. Read the countdown's card; press
**H** again later; pause with **P** and resume. **Stop** when one battle has ended with a result, you are back in the
room and the score counts it.

```
GROUP V1-A
Q1 Setting it up: anything you looked for and did not find, or did by trial and error?
Q2 The room during the battle and after it (countdown, card, pause, result, score): anything missing or unreadable?
```

### Group V1-B: learning with the card

In **Jogador 3**, as if you had never played: only the controls card and "Treinar" (the triangle first, then the
others). Restart and leave the training. **Stop** after each DNA's hold move worked once, or after 10 minutes.

```
GROUP V1-B
Q3 With only the card and the training, would a friend be playing a real battle within about 10 minutes? What would
   stop them?
Q4 Which line of the card is wrong, unclear or missing?
```

### Group V1-C: the formats and their arenas

Admin plays, the other places are **bots**. One battle each of **3×3**, **5×5**, **3×3×3** and **5×5×5** with the
shortcuts (add sides and places by hand once, for a 4-side battle), and keep one other tab on "Assistir". **Stop**
a battle early ("Parar batalha") once its arena's size is judged.

```
GROUP V1-C
Q5 Which preset felt too big, too small or badly laid out? Which one would you open with in front of friends?
Q6 Three sides: did where your side spawned matter? (The agent's runs give the top zone more wins.)
Q7 Watching from the other tab: could you follow it?
Q8 The duel arena against hard bots (triangle beats square 100%, circle beats square about 91% in the agent's runs):
   is the square worth picking?
```

### Group V1-D: running the evening

Start a 3×3 with Admin and Jogador 2 playing, the rest bots. Mid-battle **close Jogador 2's tab**, then reopen its URL.
Stop one battle. Pass the admin role and take it back. In the rules panel switch one kit off, then "Exportar", change a
number in the file and "Importar" it. **Restart the server** (Ctrl+C, then the printed command) and see the tabs come
back. Fill in the **"Questionário"**. Run the printed download command.

```
GROUP V1-D
Q9  Could you run a whole session without the terminal? Where did you need it?
Q10 The disconnection, the admin handover, the restart: did anything surprise you?
Q11 The rules panel and the params file: enough for the experiments you want?
```

### Group V1-E: the world's battle screen (regression)

The keyboard wiring of the world's battle screen moved to code shared with the room (F5). Stop the room's server and
run `GEO_PORT=8097 GEO_DB=/tmp/geo-v1-world.db npm run dev:multi -- --clients 1 --bot --seed 42`. In one battle:
dominate a creep, walk, **Shift + direction**, tap and hold **Space**, double tap to dodge, **P** to pause and resume.
**Stop** after one battle with every key tried.

```
GROUP V1-E
Q12 Does any key behave differently from before?
```

### Group V1-F: what comes before the friends

Decisions from the earlier answers and the measurements (asked in the session, with the numbers): the spawn zones in
three-side arenas, the frames' bandwidth, the questionnaire's questions, the readings of F1–F5 that changed behavior,
and **what is missing before the friends**.

## The session's screens and the V1 fixes (checkpoint V2) — played 2026-12-03

Groups A to D below, then E to O in the same session on what was being fixed; the findings, the owner's decisions
(spec D45–D56) and what changed are in the [record](specs/m2-combat-mode/tasks.md). The groups below describe the
screens as they were before those fixes.

Slice V's session screens ([spec](specs/m2-combat-mode/spec.md) S-1..S-6, [plan](specs/m2-combat-mode/plan.md) §7.6,
§7.7) and what V F6b changed after V1 ([record](specs/m2-combat-mode/tasks.md), F6b and F7). Scenarios with a stop
condition, one group per message.

### Setup (V2)

A server on a scratch copy of V1's database, on a port the browser has not seen (so the first visit is a first
visit), with a known token for V1's room admin:

```sh
npm run build
GEO_PORT=8141 GEO_DB=<scratch copy>.db npm run server
```

V1's room closes after 10 minutes with nobody in it; its session link keeps working, read-only (S-5).

### Group V2-A: the first visit and a training (~5 min)

At `http://localhost:8141`: "Modo combate" → "Criar sala". Deal with whatever comes up, then "Treinar" and fight.
Pause once with **H** and once with **P**. **Stop** when one training has ended with its result and you are back in
the room.

```
GROUP V2-A
Q1 The card on the first visit: could you read it before playing? Anything in it wrong?
Q2 The training starting paused, H and P pausing at once (P brings the card too), 3 s to resume: anything in the way?
```

### Group V2-B: battles with someone reviewing (~8 min)

Open the room's link in a private window as a second player, leave it **watching** and put it on "Sessão". In the
first window: three sides of 3, every place but yours a bot, you playing. Play **3 battles**. Between two of them,
hand the admin role to the other window and take it back. After one of them, from the room, open its replay from
"Última batalha". **Stop** after the third.

```
GROUP V2-B
Q1 Making the places bots and handing the admin over: found without being told?
Q2 The countdown with the large card over the arena's middle: did it get in the way?
Q3 The end (verdict, then the table, 8 s): too short, too long, covering something you wanted to see?
Q4 Three sides: did your spawn zone change, and does it still decide the battle? (Only the zones in use are drawn.)
Q5 The other window: did it stay on the session with the notice, and was that what you wanted?
Q6 Anything slower or choppier than at V1 (the frames are compressed now)?
```

### Group V2-C: V1's session as cards (~5 min)

The admin link of V1's room. Look for a battle you remember, hover a few cards. **Stop** when you have opened one.

```
GROUP V2-C
Q1 Finding a battle: do the covers, the lines and the badges' order tell them apart?
Q2 The preview on hover: useful at this speed and size?
Q3 Anything on a card missing or wrong?
```

### Group V2-D: the replay player (~5 min)

On a 5 × 5 × 5 of V1 (e.g. #7): jump to two or three moments, drag the timeline back and forth, change the speed,
let one reach its end. **Stop** at the result table.

```
GROUP V2-D
Q1 The moments: do the jumps land where you want (3 s before)? Can you tell who did what, with so many bots?
Q2 The timeline's marks: readable?
Q3 The end (the table in the arena's place) and "replay confere": anything missing?
Q4 Is anything in these screens needed before the friends (P)?
```

## The friends' playtest (checkpoint P)

Slice P ([spec](specs/m2-friends-playtest/spec.md), [tasks](specs/m2-friends-playtest/tasks.md)): friends play the
**combat mode only**, on the owner's machine through a free tunnel, talking on **Discord**. It asks the spec's four
questions again with real people over a real network: is the battle fun between humans, can a newcomer learn it in
minutes, does the network hold it (each player's RTT against what they say; it decides client prediction, spec D12),
and can the owner run the session alone. About **2 hours**; at the end every friend fills in the game's questionnaire.

The groups below are **outlines**: on the day the agent sends **one group per message**, re-planned from the earlier
ones and from how many friends came (spec D7). Battle formats assume 3 to 7 friends; bots fill the empty places.

### Setup (owner)

**Once, before the day:** `cloudflared` for Linux amd64 (Cloudflare's GitHub releases) in `~/bin`, and the pre-flight
done (P's F2: the agent's soak through the tunnel, the phone check below).

**30 minutes before**, in WSL, from the integration checkout on an up-to-date `main`:

```sh
cd /mnt/c/Users/Elias/workspace/geometrix && npm run build
mkdir -p ~/geo-p && GEO_DB=~/geo-p/p.db npm run server   # terminal 1: a new database, P's room alone in the lobby
~/bin/cloudflared tunnel --url http://localhost:8080      # terminal 2: prints https://<random>.trycloudflare.com
```

Then, in order:

1. **Nothing else uploading** on the machine or the home network: cloud backups and syncs paused, no Discord screen
   share (voice only), no sweeps, lanes or `dev:*` running. A full upload raised the ping to 150 ms in the owner's
   speed test (spec §5.1), and every friend's RTT with it.
2. **The machine stays awake:** Windows' "Screen and sleep" set to never while plugged in (or
   `powercfg /change standby-timeout-ac 0` in PowerShell, and back afterwards). Both terminals stay open.
3. **Your own tab on `http://localhost:8080`** (it does not cross the tunnel): "Modo combate", "Nome da sala"
   **Playtest 1** (its address becomes `?room=playtest-1`), "Criar sala", your name.
4. **The phone check** (spec D6b): on a phone **on mobile data** (Wi-Fi off), open
   `https://<random>.trycloudflare.com/?room=playtest-1` (a new address may take ~10 s to answer: reload), type a
   name, stay on "Assistir". Start a 1×1 against a bot
   from your tab and play it; the phone watches it, and its RTT shows next to its name in "Na sala". Then the phone
   leaves.
5. **The link for the friends** is the tunnel's address with the room: `https://<random>.trycloudflare.com/?room=playtest-1`.
   **Not** what "copiar link" gives in your tab, which is `localhost`. Post it on Discord when the session starts,
   only there: anyone who opens the site sees every room in the lobby.

**At the end:** in your tab, "Sessão" → **"Baixar sessão"** (admin only; the file lands in the browser's downloads)
**before** stopping anything, then Ctrl+C in both terminals. Keep `~/geo-p/p.db` until the record is written. The
agent runs `geo battle verify --log` and `geo room report` on the file (P's F4).

**If the tunnel drops** (the friends' pages say disconnected, your tab does not): the battle running goes on for those
still connected, and the others' creeps fight by their gambits. Ctrl+C `cloudflared`, start it again, and post the
**new** address with `?room=playtest-1` on Discord. Each friend opens it and types **the same name**: the room
remembers a browser per address, so they come back as a new player with the same name; the session and its battles
are kept, only their score line splits (spec D2). Note the time of every restart.

**The fallback, if Cloudflare fails the pre-flight** (spec §5.1): Tailscale Funnel, free with a Tailscale account,
with a stable `https://<machine>.<tailnet>.ts.net` address. In short: install Tailscale in WSL, log in
(`sudo tailscale up`), enable HTTPS and Funnel for the tailnet in Tailscale's admin console, then
`sudo tailscale funnel 8080`. Not tried yet: follow Tailscale's current Funnel docs, and run the pre-flight again
through it.

### Group P-0: before (the day before, and the 30 minutes before)

**The day before**, the owner sends the friends (Portuguese, edit freely):

```
Playtest do geometrix — <dia>, <hora>, uns 2h, no Discord (canal <canal>).

É um jogo de batalhas no navegador, feito de formas geométricas. Vocês vão jogar
uns contra os outros e contra bots, e no fim respondem um questionário curto.

Precisa de:
- computador com teclado (no celular não dá para jogar);
- Chrome ou Firefox atualizado;
- fone de ouvido, para conversar no Discord sem eco;
- se puder, cabo em vez de Wi-Fi.

Na hora eu mando o link no Discord. Abram, digitem seu nome e pronto. Usem só o
"Modo combate" (não criem "Novo mundo"). Nada para instalar.
```

**30 minutes before:** the setup above, steps 1 to 5. **Stop** when the phone watched a battle with its RTT showing.

```
GROUP P-0
Q1 The setup: did anything fail or need a second try (build, server, tunnel, phone)?
Q2 The phone's RTT on mobile data: about how many ms?
Q3 Who is coming (how many, from where, wired or Wi-Fi if known)?
```

### Group P-1: arrival and training (~15 min)

Post the link. Each friend opens it, types a name; the controls card opens by itself on the first visit. Each one
**trains** ("Treinar": a 1×1 against an easy bot) until they feel ready, while the others arrive. Watch each friend's
RTT next to their name. **Stop** when everyone has trained at least once, or after 15 minutes.

```
GROUP P-1
Q1 Did everyone get in? Anyone stuck (browser, link, name), and how was it solved?
Q2 The RTTs in "Na sala": the highest you saw, and whose (J1…Jn are assigned in the record)?
Q3 What did they ask aloud about the controls?
```

### Group P-2: together against bots (~15 min)

2–3 battles with **all humans on one side** against hard bots (e.g. a 3×3 or a 5×5), each choosing their DNA. Low
pressure, first teamwork. **Stop** after the third battle, or earlier if the group wants to fight each other.

```
GROUP P-2
Q1 Did they win? Who carried, who struggled?
Q2 Any stutter, jump or disconnection (and whose)?
Q3 What did they say aloud?
```

### Group P-3: humans against humans (~30 min)

Teams mixed by the owner, bots filling: a 3×3, a 5×5 and a three-side format (1×1×1 or 3×3×3). Reshuffle the teams
each battle so nobody always loses. **Stop** after about 30 minutes or 5–6 battles.

```
GROUP P-3
Q1 Which battle was the best and which the worst, and why?
Q2 Balance: did one DNA or one side win too often?
Q3 Building each battle as admin: fast enough between battles?
```

### Group P-4: the duelist (~15 min)

One or two battles with **every place locked to the triangle** ("trava" on each place), then **1×1 duels between
humans**, the winner stays and the others watch. **Stop** after everyone has dueled once, or after 15 minutes.

```
GROUP P-4
Q1 Did the duelist's loop (parry, riposte, shadow step, backstab) happen between humans? Who managed it?
Q2 The duels watched: were the watchers into it?
```

### Group P-5: free, and a friend as admin (~15 min)

Pass the admin role to a friend ("tornar admin" next to their name), who builds the next battles as the group asks.
Take it back at the end. **Stop** after about 15 minutes.

```
GROUP P-5
Q1 Did the friend find how to build and start a battle without help?
Q2 What did the group ask for?
```

### Group P-6: questionnaire and talk (~15 min)

Everyone opens **"Questionário"** and sends it **before leaving** (a room left empty closes after 10 minutes, and a
closed room refuses answers). Then 10–15 minutes of open talk on Discord, not recorded; the owner takes notes
(spec D9). Then **"Baixar sessão"** and the server and tunnel stopped (setup, "At the end").

```
GROUP P-6
Q1 Did everyone send the questionnaire?
Q2 The talk: the main points, in your words.
Q3 Tunnel restarts or terminal use during the session (when, why)?
Q4 Where is the session file?
```

**During the whole session** the rules are not changed (spec D5: the default params, every kit on), and the owner notes
only what the game does not record: who struggled, what was said aloud, any stutter, any restart.

## The open playtest (P's open day)

P's amendment ([spec §11](specs/m2-friends-playtest/spec.md#11-the-open-playtest-amendment-2026-12-04), D14–D34): the combat mode open to
**anyone with the link**, for a whole day, with **no one organizing**. The server runs in **open mode**: one room of
its own (no one can create rooms or worlds), which starts battle after battle by itself, **bots only while nobody
plays** and as long as anyone (the admin tab included) is connected (D31); visitors type a name and watch or play; the owner looks in from time to time through an **admin link** and expels whoever misbehaves. At the
end the owner downloads the session, and the agent writes the record as F4 (visitors named V1…Vn in the
repository).

### Setup (owner)

**Once:** `cloudflared` in `~/bin` (already there from F2). The pre-flight is the agent's (O4: `npm run smoke:open`
and `npm run soak:room -- --open --via <tunnel>`).

**Each time**, in WSL, from the integration checkout on an up-to-date `main`:

```sh
cd /mnt/c/Users/Elias/workspace/geometrix && npm run build
mkdir -p ~/geo-open
GEO_DB=~/geo-open/open.db GEO_OPEN_ROOM="Sala Aberta" GEO_OPEN_ADMIN=Elias npm run server   # terminal 1
~/bin/cloudflared tunnel --url http://localhost:8080                                          # terminal 2
```

Terminal 1 prints two lines after the usual one:

```
open mode: room "Sala Aberta", visitors at <tunnel>/?room=sala-aberta
admin link (keep it to yourself): http://localhost:8080/?room=sala-aberta#token=…
```

1. **The admin link** opens on **this machine only** (it is `localhost`), in your own browser: you are the room's
   admin ("★ Elias · admin"). The link is new on every server start, and only the newest works: **never share it**.
2. **The visitors' link** is the tunnel's address with the room: `https://<random>.trycloudflare.com/?room=sala-aberta`
   (a new address may take ~10 s to answer: reload). The plain address (`https://<random>.trycloudflare.com/`) also
   works: the lobby shows only the open room.
3. **As in the friends' setup:** nothing else uploading, the machine awake, both terminals open.

**The link preview** (D30): pasted in WhatsApp, Discord or LinkedIn, the link shows the game's image and "Sala Aberta ·
geometrix". The apps keep the preview of an address for a while: post the address that will stay up, and after a
tunnel restart post the new one rather than editing the old message.

### Group O-0: the owner's check (checkpoint O4, second round, ~20 min)

The first round (2026-12-04) validated the name form, the away notice, the expulsion, the session's feed on the phone
and the link preview. This round checks O5 (D31–D34) and what the first one left: **a big arena on the phone and the
long press**. Use another database for the check, so the open day's holds only the open day: `GEO_DB=~/geo-open/check.db`
in the server's command (and a fresh `npm run build` on the merged `main`).

1. Server and tunnel as above. Open the **admin link** on the PC and stay on the room's screen, pressing nothing: at
   the top a banner **"Próxima batalha em N s"** counts down from 15, and a **bots' battle** starts by itself (your
   tab is enough to keep the room going).
2. On the **phone on mobile data**, open the visitors' link and enter with a name. During a bots' battle the line
   under the battle's title reads **"Batalha de bots: no fim dela, aperte Jogar para entrar na próxima"**.
3. At the bots' battle's end, on both: the result's banner at its top, **"Próxima batalha em N s"** with **"(placar X
   s + preparo 15 s)"** under it, both counting down; then the next bots' battle, on another arena or size.
4. Let bots' battles run on the phone until a **big one** comes (5 × 5 or 5 × 5 × 5): the arena fits the screen's
   height with no scroll of its own; a **long press** on the arena (and on a creep) selects nothing and opens no
   menu. Turn the phone sideways once.
5. On the **PC**, in a private window, open the visitors' link and enter with another name. Between battles, press
   **"Jogar"**: the banner goes back to **15 s** on every page (PC, phone, admin tab); press "Assistir" and "Jogar"
   again: back to 15 each time. Let the battle start with you in it, and play it.
6. After it, press **"Assistir"** in the private window: the next battle is bots' again.
7. On the phone, **"Sessão"**: the bots' battles' cards say **"só bots"**; yours does not.

```
GROUP O-0, SECOND ROUND
Q1 Bots' battles with nobody playing: did they start by themselves, one after another? The 15 s between them: OK?
Q2 The banner (room and result, the parts under it): visible enough on the PC and the phone?
Q3 "Jogar" and "Assistir" restarting the countdown: did every page show it?
Q4 The big arena on the phone, sideways too, and the long press: anything odd?
Q5 Anything to change before posting the link?
```

### The open day

**The message for the group** (Portuguese, edit freely):

```
Estou testando um jogo que fiz: batalhas em tempo real no navegador, feitas só de
formas geométricas. Fica aberto hoje até <hora>, para quem quiser jogar ou assistir:

<link do túnel>/?room=sala-aberta

- é só digitar um nome; sempre tem batalha rolando (só bots quando ninguém joga):
  aperte Jogar para entrar na próxima, contra bots e contra quem mais estiver lá;
- para jogar precisa de teclado (no celular dá para assistir);
- as batalhas ficam gravadas, com o nome que você digitar;
- depois de 3 batalhas o jogo pede um questionário curto: ajuda muito.

É um teste: pode cair ou travar. Feedback é bem-vindo aqui mesmo.
```

**During the day:** look at the admin tab from time to time (the room needs no one to run). If someone misbehaves
(an offensive name, spam): **"expulsar"** on their line, in the room or in the battle's right column; note the time
and why (spec §11.4). If the room fills (40 players, the removed included), restart the server with another
`GEO_OPEN_ROOM` name and post the new link.

**If the tunnel drops:** restart `cloudflared` and post the **new** address with `?room=sala-aberta`. Everyone who
comes back is a new player with the same name (each address keeps its own browser data); the battles are kept. Note
the time.

**If the server stops** (Ctrl+C, a crash, a reboot): start it again with the same command and the same `GEO_DB`: the
same room reopens with its players and battles, and a **new admin link** is printed (the old one no longer works).

**At the end:** in the admin tab, **"Sessão" → "Baixar sessão"** **before** stopping anything; then Ctrl+C in both
terminals. Keep `~/geo-open/open.db` until the record is written. The agent runs `geo battle verify --log` and `geo
room report` on the file; the visitors become V1…Vn in the repository, their RTT apart from the friends' (D25).

```
GROUP O-1 (after the open day)
Q1 From when to when was it up? Tunnel or server restarts (when, why)?
Q2 Expulsions (when, why)?
Q3 Where is the session file?
Q4 What did people say in the group, in your words?
```

## Validating the replay (owner)

Pending since M1 F8. After a session:

1. In the lobby, on a **finished** world, click **"Assistir replay"** (watch replay) or open `/?replay=<id>`. Since
   the fog, a running world has no replay (the log would show the whole world through the fog); for a short world,
   use a high `--mult` in `dev:multi`, or the one from `npm run soak`.
2. **Play**, change the **speed** (1, 60, 600, 3600, max) and drag the **timeline** back and forth.
3. Switch the team in "Ver como" (view as) and check each side's core panel.
4. Let it reach the end (or use "max"): the seal must say **"✓ hash confere"** (hash matches).

## Recording

At the end of each session, the owner (or Claude, with the notes) records:

- **Findings** in `docs/dashboard/current-status.md` and in the slice's `tasks.md`: one item per problem, with the task
  or question that showed it.
- **Suggested gameplay changes:** in the system's GDD as **Proposal**, never as Decided without the owner's OK.
