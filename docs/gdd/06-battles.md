# 06 — Real-time battles

## Decided
- The **world state** and the **battle state** are separate concepts
  ([ADR-0001](../adr/0001-world-and-battle-as-separate-simulations.md)).
- A battle is a **dedicated instance** of real-time combat, MOBA-style. It does not sync in real time with the world
  and emits to it only the events that matter.
- Battles win clashes, not the war (pillar 1).
- **M2 design round** (owner, 2026-11-15):
  - **The encounter triggers the battle.** When creeps of opposing sides meet, an approach opens with a dialogue: the
    aggressor picks the first action, and the victim reacts if the action does not open a battle at once. The
    aggressor attacks or extorts; the victim pays, refuses (battle) or flees.
  - **Sides, not groups.** An encounter is at least 1×1 and can have more than two sides (teams, wanderers). One can
    join a battle already started.
  - **Who wins:** stats and the micro of whoever plays, human or bot. DNA and load do not decide alone. In M2, only
    base stats per DNA ([02](02-creeps-and-domination.md)).
  - **Experimental, configurable combat:** different combat rules behind the ADR-0001 contract, without one blocking
    another. M2 builds the encounter in the world and a local **battle lab** in parallel, and joins them later. Until
    the junction, the encounter's fight is decided by a **throwaway roll** nobody balances.
  - **Safe-conduct after paying extortion:** the victim is immune only to new approaches by the extorting team, for a
    while or until it reaches its own core's zone (encounter spec, D9), and loses it if it approaches someone.
  - **Fleeing: drop the purse and run.** The victim drops part or all of its load as spoils
    ([03](03-economy-and-logistics.md)) and gets faster; the aggressor chooses between picking up and chasing.
  - **Losses count in the world:** death is permanent, and HP persists after the battle.
- **M2 slice A, the encounter** (owner, 2026-11-15; [encounter spec](../specs/m2-encounter/spec.md), with the
  provisional numbers): approaching with the intent in the order (D5); a dialogue even for an attack, with a 60 s window
  for a dominated creep (D6); the throwaway roll (D7); fleeing by relative speed, dropping 50–100% of the purse (D10);
  mutual encounters (D12); the safe-conduct ending by time or at one's own core zone (D9). **Each combat rule tried has
  its own escape mechanic.**
- **M2 slice B, the battle lab** (owner, 2026-11-15; [lab spec](../specs/m2-battle-lab/spec.md)). **The first rule
  is the grid:**
  - **directional attack** (D4): the creep faces one of 4 directions; the square hits the cell in front; the circle
    and the triangle shoot a projectile that moves cell by cell and hits the first enemy, and can be dodged. No
    friendly fire. One cell, one creep: the square blocks the way (D5). In the same tick, the hit goes out before the
    step, and the projectile moves after the creeps (lab plan, P3);
  - **escape by the border** (D7): the arena is the bubble; whoever stays on the exit ring for a moment without being
    hit leaves the battle. Load slows the creep; it can drop the purse as a pile anyone can pick up (D8). **Revised**
    (owner, 2026-12-03, at R's C4; implemented in R F8b): any movement or action after entering an exit cell starts
    the count over, as a hit does: a step (along the ring too), a turn in place, an attack, a dodge, the Space skill
    and dropping the load. Before, a creep could circle the arena along the ring and escape, which unbalanced the
    fight;
  - **the end** (D9): **no duration clock**. A **battle-wide** inactivity clock resets when anyone deals or takes
    damage; when it runs out, everyone flees at once, with no winner. The battle ends when at most one side is left;
  - **sides** (D10, D11): 2 to 4, hostile to each other; one can join mid-fight, with no dialogue;
  - **gambits AI** (D14, D15): an ordered condition → action list per creep, with presets per DNA, editable in the
    lab; it is the lab's opponent and the auto-resolve.
- **Lab F3 checkpoint** (owner, 2026-11-17): **raw combat is not balanced** (basic attacks only) before skills, levels
  and stats; the lab is for trying and validating candidate rules. Arenas 2× larger, with spawn zones halfway between
  the border and the center, away from the exit. A hit resetting the escape count is fine, as long as **the bot's
  difficulty is configurable** (in the lab, each AI participant's reaction).
- **The starting countdown** (owner, 2026-11-17): a battle starts with a **3 s countdown** (provisional) in which
  everyone may turn but not move or attack, the AI included. It is a battle rule: it applies in the lab, the world and
  auto-resolve. **At the end of the countdown, only what is held at that instant counts** (2026-11-20): what was
  pressed and released during it is discarded.
- **Lab F5 checkpoint** (owner, 2026-11-18): **the first step is immediate** (a standing creep moves on the tick after
  the command, then at its DNA's pace); **inactivity is the battle's, not each creep's** (15 s with no damage to
  anyone, provisional).
- **Lab F5 checkpoint, part 2** (owner, 2026-11-19 and 20):
  - **the grid rule is fun:** "I really liked the result we reached for combat", above all after the attack, hit and
    miss signs on screen;
  - **no new combat rule before the junction:** "let's join what we have"; the grid is good enough to see how combat
    affects a real (and simulated) match;
  - **deploy and prediction wait for the junction:** acceptable latency and client prediction are decided after the
    whole cycle is joined (the world opens the instance, the channel stays open for reinforcements and third parties,
    the result returns to the world). Client prediction may come in;
  - **movement is tried before becoming a rule:** the lab compares four ways of drawing movement (PLAYTEST group 7).
- **M2 slice D, the junction: design round** (owner, 2026-11-24; [junction spec](../specs/m2-junction/spec.md)):
  - **the roll leaves:** an attack always opens the battle; on extortion, the victim pays or refuses, and refusing
    opens the battle. **Fleeing is only in the arena** (the border, dropping the purse); a free creep whose reaction
    rule says flee enters with the carrier gambits;
  - **world time:** the world keeps its pace (its ×N); a battle with a human playing runs in real time, and its
    participants stay locked in the world while it lasts;
  - **auto-resolve on the world clock:** with no human, 1 battle second = 1 world second, so reinforcements and a
    human taking over have time to arrive;
  - **only who chooses joins:** a creep that approaches a participant to attack, inside the bubble, enters on its
    team's side or on a new side; an ally helps by approaching the enemy;
  - **the arena from the terrain, enlarged:** the world cells around the encounter become blocks of the arena, at the
    lab's size; rock stays rock, river, ford and road become floor; spawn zones as in the lab;
  - **the loot:** at the end, the winning side's survivors collect up to their free capacity, cristal first, and the
    rest becomes spoils in the world (slice A's rule);
  - **the battle screen opens by itself** when the creep you dominate enters a battle, in place of the map, with a
    button back to the map; teammates get a button to watch;
  - **taking over mid-fight:** a player may dominate a creep of their team that is already in a battle; it leaves its
    gambits for the human, and the battle switches to real time.
- **M2 slice D, the junction spec** (owner, 2026-11-24, approving the agent's proposals in
  [the spec](../specs/m2-junction/spec.md); numbers provisional):
  - **the bubble is the arena's window:** 9 × 5 world cells around the battle's cell, each a 5 × 5 block of arena;
    a creep with an attack approach on a participant that enters it joins; a full side (5) makes the joiner wait at
    the edge; extorting a participant is refused (D5, D6);
  - **leaving mid-fight:** a participant that dies or escapes leaves the battle in the world on the same tick; an
    escapee comes back on the world cell under the border it left by, with slice A's run home; its order ends (D7);
  - **the end:** survivors come back on the world cell under their arena cell; an end by inactivity is an escape for
    everyone, without the speed bonus, and its piles become spoils (D8);
  - **real time while a human plays on the screen:** watching does not change the pace; a disconnected human counts as
    off the screen; on the map, a dominated creep in a battle plays by its gambits (D11, D13);
  - **the battle in the world view:** through the fog, its cell, the bubble, the participants "in battle" and their
    sides; a sign on the map to watch it (D16);
  - **the movement drawing:** the four lab options in the network panel, from the lab's default, until PLAYTEST group
    7; prediction waits for P (D19).

- **The opening countdown for humans** (owner, R and E-min design round, 2026-11-25; slice R): a battle opens
  **paused for a few real seconds** (5 s, provisional, in the params) when some team in it has a human connected, with
  an alert on the map, the countdown and an "Entrar" button that dominates the creep and opens the battle screen. With
  no human connected (bots only, the sweeps) it does not wait. Why: at checkpoint C2 a wanderer attacked one of the
  owner's triangles, and the battle, on the world clock, ended before the owner could watch or join it from the map.
  The owner asked for a minimum reaction time of about 5 s, configurable; the agent's pause won over a minimum
  duration, since a creep can die in the first seconds, and over 5 real-time seconds with damage already flowing.
- **DNA kits in battle** (owner, R and E-min design round, 2026-11-25; slice K): a dodge for every DNA, the square's
  charged strike and charge, the triangle's frontal guard and the circle's fan ([02](02-creeps-and-domination.md)).
  The grid stays. Tried in the lab first, behind params; the gambits learn them, so auto-resolve uses them; what is
  not fun in the lab does not reach the world (agent, approved).
- **The carrier dodges with the dash only** (owner, kits F4, 2026-11-28): its `dodge` rule is passed over with the
  dodge off or cooling down, and it goes on fleeing; with the kits off it plays as before them.
- **The kits' details** (owner, slice K's spec round, 2026-11-25; [kits spec](../specs/m2-kits/spec.md) D3–D8;
  details in [02](02-creeps-and-domination.md)): **Space is every DNA's kit key** (a tap attacks, a hold fills the
  DNA's bar); the charge's collision **carries the bar** built while running; the charge is limited and comes back
  with the attack's cooldown; **the dodge is a double tap** of a direction, a 2-cell dash, **untouchable**, with
  priority over the bar; **the load acts as in walking**; the wanderers get the circle's kit in slice K, and their
  own DNA and kit get their own design round ([05](05-tribes-and-diplomacy.md)).
- **The kits spec** (owner, 2026-11-25, approving the agent's proposals in [the spec](../specs/m2-kits/spec.md)
  D1, D9–D13; numbers provisional):
  - **behind params:** each kit has an on/off switch per DNA; with every kit off the battle plays the grid as before;
    the lab switches them per battle, and only what passes the lab checkpoint (K1) is on in the world;
  - **▲ the guard:** while Space is held past a tap, the triangle does not move, turn or attack, and blocks the
    projectiles that come at its face (the fan's too), not melee hits; the guard lasts while the bar fills and drops
    when it is full; releasing Space fires the basic shot; a short cooldown after it drops; a blocked shot does not
    reset the inactivity clock;
  - **● the fan:** the circle may walk while its bar fills; releasing fires three projectiles in parallel lanes (the
    cell in front and the two front diagonals), with a range that grows with the bar; the fan's long cooldown also
    restarts the basic attack's; while it cools down, a hold is just the basic shot;
  - **the countdown:** no kit acts during it; at its end a held Space starts the bar, and a dodge sent during it is
    discarded;
  - **the micro-stun stops movement only** (walking, the dodge, the charge); a new stun keeps the longer remaining
    time, never the sum;
  - **breaking the guard:** a square's strike with at least half the bar drops it; a weaker strike only hits.
- **A hold interrupted** (owner, 2026-11-28, K's F2): after the charge's collision strikes, **the hold is spent**:
  releasing Space during the attack's cooldown does nothing (held on, the bar and the charge come back when it ends).
  **After a dodge with Space held, the hold starts over** on the same press: the bar fills again and the charge has
  its full time.
- **The kits' second round** (owner, 2026-11-28, before K's F1; [kits spec](../specs/m2-kits/spec.md) D21–D24;
  numbers provisional, in the params; both validated at K1 against today's rule):
  - **▲ the lance:** the triangle's basic attack becomes an **instant blow, with no projectile, on the first enemy in
    its line up to 2 cells away**, so the three basics differ in kind (■ adjacent, ▲ the lance at 2, ● the long
    projectile), not only in numbers. Configurable, behind its own switch: switched off, the triangle fires today's
    projectile.
  - **▲ the guard reflects:** besides protecting, the guard **sends back the basic shots that come at its face**.
    Owner: "se só alterar o ataque básico estaríamos nerfando o triângulo e diminuindo seu potencial nas batalhas.
    Devemos deixar configurável e validar isso no K1." With the reflection at 0 the guard only blocks (the 2026-11-25
    rule).
- **The kits at checkpoint K1** (owner, 2026-11-28; [K1 record](../specs/m2-kits/tasks.md#k1-record-2026-11-28);
  numbers provisional):
  - the charged strike and charge, the guard, the reflection, the fan and the dodge **pass**; the **lance stays off**,
    behind its switch, so the triangle fires its projectile (**deprecated** at K+'s AD2, 2026-12-01: new mechanics
    are not adapted to it);
  - **the dodge is also an attacking move** (dash into a charge, a lance or a fan; closing or opening space), the
    gambits use it so, and every DNA should dodge in at least half the battles;
  - **▲ the guard blocks frontal melee too** (the lance included), **except the square's charged strike** (revises
    "not melee hits" below);
  - **the square shall catch the circle** with a dash into a charge, its everyday play against whoever flees;
  - **the triangle's role gets its own design round** before the friends' playtest;
  - the `frontline` preset gets a dodge rule; the guard's low use by the AI is accepted until that round.
  - **Where they go** (owner, 2026-12-01): the guard against melee in slice K+'s F2 (below); the attacking dodge, the
    square catching the circle and the `frontline` dodge rule in slice R's F8a.
  - **Done in R F8a** (2026-12-01; [F8a record](../specs/m2-rebalance/tasks.md#f8a--the-battle-follow-ups-of-k1);
    numbers provisional): the lance no longer exists (K+ F6), so "a dash into a charge, a lance or a fan" became the
    dash **toward** a target (the ■'s, before its charge or walk) and **away** from one (the ▲'s, from an adjacent
    square), the reading the owner chose (2026-12-01); `frontline` also dashes out of a shot or a wind-up. Every DNA
    now dodges in over half of its battles (■ 92%, ▲ 66%, ● 68%). The square already caught the circle with K+'s
    straight charge (■ × ● 96–100%), so nothing was added for it. Whether the ▲ (which now beats ■ and ●) or the
    extra dodge is too strong is for P.
- **The triangle as an arcane duelist** (owner, design round 2026-11-28; recommendations accepted 2026-11-29; design
  review 2026-12-01; slice **K+**, [arcane duelist spec](../specs/m2-arcane-duelist/spec.md) §2; numbers provisional,
  in the params):
  - the triangle is a demanding, high-skill DNA: a defensive fighter who turns precise defense into a powerful offense;
    its basic attack becomes a **melee blow** (its DNA's attack data; the lance was deprecated at AD2 and its code removed in F6);
  - **the wind-up:** a melee blow can show a wind-up before it lands, with its direction and its impact, **per DNA**
    (0 keeps today's instant blow): short on the triangle; on the square's tap and released strike as a **controlled
    experiment**, decided before P. The charge's collision strike stays instant. While winding up the attacker is
    **rooted, not frozen**: its direction is locked, it neither walks nor turns, a held walking key acts again after
    the impact; the dodge, a stun or death cancels the blow. The target is free to walk or dodge away;
  - **▲ the guard against melee** (K1's change, resolving its open question): a raised guard blocks a frontal melee
    blow (the lance and the collision included) unless it breaks the guard; a blocked blow deals no damage, no
    micro-stun and does not reset the idle clock. A strike charged to at least `breakGuardPermille` of the bar breaks
    the guard as before: it lands whole and the guard drops;
  - **the parry:** a quick Space press in a short window before a **frontal** attack prevents the hit; holding Space
    is still the guard. The parry is decided by the press and confirmed at the impact, never at the release. **One
    attempt per incoming attack:** the first press while an attack is telegraphed at the triangle counts, and a press
    before the window wastes it; a press counts against one threat only, the one that lands first (ties by the lowest
    id). A projectile in flight on a frontal collision course is a telegraphed threat. The square's released strike is
    parryable at any charge; its collision strike is not. A successful parry cancels the triangle's own pending blow
    and does not depend on the guard's cooldown. A **perfect parry**, inside a narrower window, has its own immediate
    visual cue and no extra reward for now;
  - **the riposte** is manual: a successful parry opens a short window for a second press. The melee riposte is a
    high-damage counterattack that lands **on that press**, with no wind-up; the projectile riposte captures the
    original shot and returns it along the reverse of its incoming trajectory, from where the triangle stands, with
    the shot's properties and its own multipliers. No homing: it may miss, and a returned shot cannot be captured
    again;
  - **the shadow step:** a successful basic melee hit or riposte opens a short window, **only if the dodge is ready**,
    in which the dodge toward the target places the triangle behind it, facing it. It spends the dodge's cooldown and
    gives no invulnerability; if the rear cell or the way is blocked, the dodge is a normal one. **Revised at AD2**
    (owner, 2026-12-01): the shadow step is a **contextual teleport**, not a dash: no distance limit and no check of
    what lies between; any qualifying damage that takes HP off a surviving target opens it (the basic blow, the melee
    riposte, the guard's reflection: any damage the triangle deals); the double tap points roughly towards the target;
    at execution the target's current cell and facing count; the cell right behind it first, else one of its sides,
    the triangle facing the target; never off the arena, onto rock or onto a creep, never a far-away cell; with no
    valid cell, a normal dodge. Still the dodge's cooldown, no invulnerability.
    **An experiment** (owner, AD2): a brief root on the target after the teleport (2–3 ticks to start), so the
    backstab window holds; the target cannot change cell but can turn at once with the direction keys, and its
    attacks, guard and dodge are not blocked (it may dodge out, to confirm in play); not a stun; turning to face the triangle stays its defense. Validated
    against humans and with latency before its value closes. **AD2b** (owner, 2026-12-01): the root stays 150 ms,
    provisional until AD3, and the landing at the target's side stays. **Right after the
    step** (owner, checkpoint AD2, 2026-12-01: the target always turned during the blow's wind-up), a press within a
    short window (1 s, provisional) is the basic blow **at once**: no wind-up, ignoring the attack's cooldown and
    restarting it, as the melee riposte does; behind the target, the backstab doubles it;
  - **▲ the global backstab:** an attack from behind (its direction is the target's facing) deals **2× damage**, for
    every DNA, not only the triangle. The facing that counts is the one at the hit. It multiplies once per hit, after
    every other modifier (the strike's bar, the riposte). It is positional and deterministic, not the random critical
    of the open questions below;
  - the sequence parry → riposte → shadow step → backstab is an intended high-skill combo that may be lethal in a 1v1.
    It is not guaranteed: its numbers are validated in the lab;
  - **checkpoint AD2** (owner, lab, 2026-12-01): the combo landed against the square and the triangle once the blow
    after the step became instant, "mais forte, mas ainda justo"; the triangle's wind-up stays **250 ms**, provisional
    (practice, not the value, moved the results). **Input:** a press and a release of Space stay separate events even
    inside one 50 ms tick, which restores lost inputs without loosening the one-attempt-per-attack rule. **A valid
    riposte has priority** over a blow of the triangle's own started after the parry: it cancels that pending blow,
    but never one whose impact is already determined. **The lance is deprecated:**
    off, and the new mechanics are not adapted to it;
  - **simultaneous impacts** (owner, AD2, 2026-12-01): blows that land in the same tick are simultaneous, never
    ordered by the creeps' ids: all of the tick's impacts are determined first, then applied, and one impact's death
    or change never stops another already determined (two creeps that deal each other their last HP both die; an
    attacker that dies in that tick still lands its blow). Effects that are not naturally simultaneous (stun,
    incompatible states) keep explicit deterministic rules; network arrival order never decides;
  - **in P whole** (owner, 2026-12-01): the riposte, the shadow step and the backstab are not optional experiments;
    latency is measured in the lab, with no client prediction and no retroactive resolution;
  - **checkpoint AD1** (owner, lab, 2026-12-01): the wind-up and the parry are readable and playable at 0, 100 and
    200 ms of RTT (harder at 200, still possible at 300). The triangle's wind-up is **250 ms**, provisional: the
    owner left the value to the agent, to be judged again at AD2 with the combo. The square's wind-up experiment: first
    impression **on**, decided **on** at AD3 (2026-12-01: without a reaction window the parry is impossible). The parry's cues are strengthened in K+'s F3: the ordinary parry drawn
    more visibly, and a sign for a press that came too early and wasted its attempt.
- **The square's straight charge** (owner, K+ checkpoints AD1 and AD2, 2026-12-01, then the opening of K+'s F5 the
  same day; replaces K's charge once it passes AD3; [arcane duelist spec](../specs/m2-arcane-duelist/spec.md) R25,
  §5.11). At AD2 the AI square charged whenever the triangle stepped away, and the collision cannot be parried. So
  the charge becomes a **straight run**: Space held with a direction locks the course; other directions are ignored;
  it **accelerates with no time limit**, from 3 to 6 cells/s in 1 s (provisional), faster than the circle. A frontal
  collision with an enemy strikes (from behind, a backstab). Releasing Space or the direction, or bumping into rock,
  an ally or the edge, ends it with **no blow** and pays the attack's cooldown. No normal attack during the run.
  Holding Space standing still and releasing is still the charged strike. Built in F5 behind a switch; in the world
  in F6 with the slice's other mechanics.
- **Checkpoint AD3 decisions** (owner, lab, 2026-12-01; [arcane duelist spec](../specs/m2-arcane-duelist/spec.md) R27):
  the square's wind-up is **on** (450 ms); the Shadow Step's root stays **150 ms** (a window for the backstab, not for
  dodging out; the combo works at 100 and 200 ms of RTT, rarely at 300); the triangle against the AI square and the
  square against the AI triangle are balanced, and the triangle's strength is judged again with the circle, 3 × 3,
  3 × 3 × 3 and the friends' playtest.
- **K+ in the world** (slice K+'s F6, 2026-12-01; what AD1–AD3 decided, now in `params/battle.json`; numbers
  provisional): the wind-ups (■ 450 ms, ▲ 250 ms), the triangle's melee basic (range 1, no shot), the guard's melee
  block, the Parry and the Perfect Parry, both Ripostes, the Shadow Step (root 150 ms), the global backstab and the
  square's straight charge are **on** in every battle of the world, human or auto-resolved; the circle is unchanged.
  The lance's code is gone. The world's battle screen draws them with what the lab draws (the wind-up's cells and
  ring, the Parry, the Riposte window, the step's landing, the backstab mark); the client decides nothing and does not
  anticipate by RTT. The triangle's strength against the circle, in teams and with humans is left to P.
- **A sign for hostile actions** (owner, slice R's spec review, 2026-11-25; slice R): a creep that heads for another
  to attack or to extort shows a **red sign** on the map (a sword's silhouette, or similar), so the target's team sees
  the threat coming and the bots' strategist can react to it by its difficulty ([07](07-autopilot.md)).
- **Pausing a battle** (owner, slice R's spec review, 2026-11-25; slice R): a human in a battle can **pause it with
  P**, after a **3-second countdown**; **any human** resumes it with P, after another 3-second countdown.
- **Tactical formations in battle** (owner, slice R's spec review, 2026-11-25; slice G, with its own design round):
  formation commands, presets and rules in the arena, in the style of Mount & Blade, for humans and for the battle
  bots (the gambits). The pause above lets a human give them.
- **Slice R's battle details** (agent, approved with the [R spec](../specs/m2-rebalance/spec.md) D6, D7, D25, D28, 2026-11-25):
  - **the opening pause** holds the battle on both clocks while the world keeps its pace; only an opening pauses, not
    a join; with no human connected it never pauses; **"Entrar"** dominates the team's participant of lowest id that
    no other player dominates, or opens the screen to watch;
  - **the hostile sign:** a sword for an attack, a purse for an extortion, both red, over a creep or wanderer that is
    chasing its target; every team that sees the aggressor sees the sign, and the target's team a red line to its
    creep. Another team's creep in sight now shows its hostile intent (fog spec D7 revised);
  - **the humans' pause:** only a human who controls a participant pauses or resumes; watchers cannot; P during a
    countdown does nothing; no limit on pauses in R; a paused battle with no human in control on its screen resumes
    after 3 s on the world clock. Both pauses are one state of the junction host, outside the battle.
- **Squads in battle** (owner, slice G's design round, 2026-11-25; slice G; the squads in
  [02](02-creeps-and-domination.md)):
  - **the squad decides who commands a participant:** among the players active in the battle, the **squad's leader
    has priority** over its creeps. When two players of a team each embody a creep in the same battle and their
    followers come in, each player commands their own squad. **No loan** (owner, G's spec review, 2026-11-25): with
    the leader not playing in that battle, its squad's creeps play their gambits under the last command, and no other
    player plays them;
  - **the human plays the embodied creep** (WASD, Space); **Shift+N** plays the squad's participant N; N and Tab
    select (owner, G's spec review, 2026-11-25: Tab no longer moves the embodiment, as the lab's Tab does);
  - **tactical commands through Z** (owner, G's spec review; the design round had them on the bare number keys): Z
    then **1 form on me, 2 hold position, 3 attack freely, 4 fall back** (flee by the border), 0 cancels, to the
    selected participants of the squad or, with none, all but the one played. The pause (slice R) gives time to think; **the battle bots use
    the same commands**. **Attack freely is the default** before any key (owner, G's spec review, 2026-11-25), so a
    battle where nobody commands plays as before;
  - **the embodied creep's glow and its player's name** show in the arena too.

- **The combat mode** (owner, design round 2026-12-03, after R's C4; slice **V**, before P; numbers provisional):
  a mode of the game with **no RTS world and no economy**: a room joined by a link, administered by one player (at
  first the owner), that runs battles one after another. Why: it tests what the kits and the arcane duelist built,
  the most fun part of the game today, while the RTS world has no well-defined gameplay yet and may not go on (the
  owner has other multiplayer directions in mind, to be settled after the friends' playtest).
  - **the friends' playtest (P) tests only the combat mode;** the RTS world waits, and whether it goes on is decided
    at P's checkpoint (slice G pauses until then; [ROADMAP](../ROADMAP.md));
  - **the admin builds each battle freely, as in the lab** (2 to 4 sides, 1 to 5 participants each, each place a
    human or a bot), with **shortcuts** for the usual formats that fill the form;
  - **each player picks the DNA** of their place before the battle; the admin may lock a place's DNA;
  - **loose battles and a score in the room:** each battle ends and everyone goes back to the room, which adds up
    wins and kills per player; the admin reconfigures freely between battles;
  - **no escape and no load:** the arena has no exit ring and nobody carries a purse; the battle ends when one side
    is left, or with no winner by the inactivity clock;
  - **arena presets per scenario:** arenas of different sizes, each made for a format. The owner's example, "estou
    dando um exemplo, mas penso em algo nessa direção": 1×1, 3×3, 5×5, 1×1×1, 3×3×3, 5×5×5;
  - **bots in any place,** allies or enemies, each with its own difficulty, as in the lab;
  - **every combat rule that makes sense is the admin's to set:** the experiments that came with the kits (the kit
    switches, the wind-ups and the like) are configurable in the room; the world's and the economy's rules do not
    apply to the combat mode;
  - **spectators:** whoever enters the room while a battle runs watches it and stays as a spectator in the room until
    taking a place; anyone may switch between "play in the next battle" and "watch" (a spectator follows the battles
    and the room);
  - **only one way to win:** the last side standing; other victory sub-modes are parked;
  - **help for newcomers:** a controls card in the room and on the battle screen (the keys and each DNA's kit in a few
    lines), and a "train" button that opens a 1×1 against an easy bot for that player alone;
  - **what P collects:** each battle recorded automatically (who, DNA, result, parries, ripostes, shadow steps,
    backstabs, each player's measured RTT), exportable, and a short questionnaire at the end of the session;
  - **the inactivity clock in the room** (owner, 2026-12-03, reviewing slice V's spec): configurable by the admin,
    **30 s** with no damage in the battle by default (provisional; the world keeps its 15 s);
  - **the session's history** (owner, 2026-12-03, reviewing slice V's spec): every battle of a session is persisted
    in SQLite, so the whole session can be reviewed later;
  - **the session's screens** (owner, the same review; slice V's last phase, cut if it delays P): the list of the
    session's battles as **cards with a cover and the replay's preview on mouse hover**, a replay player, the
    **battles that stood out in the session** ("triple kill de um jogador, 1 creep sozinho vencedor com pouco hp, e
    coisas do tipo") and, inside each battle, its best moments (the agent's suggestion, accepted);
  - **V's gameplay details** (agent, approved with the [combat mode spec](../specs/m2-combat-mode/spec.md) D17–D19,
    D22, D24, D31–D33, 2026-12-03; numbers provisional):
    - **the first arena presets:** six closed arenas, one per format of the owner's example (1×1, 3×3, 5×5 on two
      sides; 1×1×1, 3×3×3, 5×5×5 on three), each sized for its creeps, with a few rocks and the lab's spawn zones;
      4 sides use the largest with a fourth zone; the lab's three arenas come too, closed; a format shortcut picks
      its arena and the admin may pick another that fits;
    - **no escape, no load, by data:** the room's arenas have rock on the outer ring and everyone enters with an
      empty purse, so the combat rule does not change; an end by inactivity is a **draw** (no win; the kills count);
    - **the score:** per player, battles, wins (every human of the winning side, alive or dead), kills (the last
      blow) and deaths; a bot's are nobody's; the score is the player's, not the place's; the admin may clear it;
    - **a disconnected player's creep** plays by its DNA's preset gambits until the player is back and takes it
      again; their place stays theirs;
    - **training** runs on the server: a private 1×1 in the duel arena against an easy bot of a chosen DNA, not
      scored, not recorded, ended when the admin starts a battle with that player seated;
    - **a session outlives its room:** after a server restart the room reopens from its link with its score (the
      running battle is lost); a closed room's session stays readable by the same link;
    - **the standouts:** badges per battle: the owner's multi-kill (3+ kills by one player) and lone winner (the
      winning side's single creep at 25% HP or less), and the agent's flawless, the duelist's combo ending in a kill,
      and one against many;
    - **each battle's moments** on the replay's timeline (kills, multi-kill, the combo, a perfect parry, a guard
      broken, a killing backstab), with a list that jumps to each, 3 s before;
  - **a silent connection in the room** (owner, 2026-12-03, after slice V's F3): a player's connection that answers no
    ping for **6 s** (provisional) counts as disconnected, so their creep goes to its DNA's preset gambits as with a
    closed tab;
  - **readability waits for P:** nothing new on the battle's visual clarity before P; the questionnaire asks what was
    confusing, and the visual and sound feedback round (parked below) uses the answers.
- **The combat mode after the owner's session** (owner, 2026-12-03, slice V's checkpoint V1;
  [record](../specs/m2-combat-mode/tasks.md)):
  - **three-side arenas:** which side spawns in which zone is **drawn at random each battle** (the top zone, farther
    away, flanks the other two while they fight each other);
  - **the square's charge into a full-HP circle's back kills in one hit, and stays** (provisional numbers);
  - a player whose creep **died cannot pause**; a **disconnected player's creep** plays at the **normal** reaction;
  - the admin's form gets **"Todos humanos"** and **"Todos bots"** buttons; "Todos bots" does not replace a human
    seated in a place, only the human places still open;
  - **the session's screens come before P** (no longer cut if they delay it);
  - **capture the flag waits until after P** (parked below);
  - **the first playtest talks on Discord**, with no voice or chat in the game;
  - **learning** (same day, at the V1 fixes): the controls card opens by itself the first time someone enters a room,
    and **every training starts paused** with it in front; in a training **H (and P) pauses at once**, and resuming
    counts down as usual; in a room battle H only shows the card;
  - **reviewing the session during a battle** (owner, 2026-12-03, V F7): only who plays in a battle that starts is
    taken to it; anyone else on the session screen or a replay stays, with a notice offering to watch;
  - **following a replay** (owner, 2026-12-03, V2): the moments list names creeps in their side's color, the target
    too, and highlights the latest moment the replay reached, scrolling with it; the moment asked for is marked apart
    from that highlight; the timeline's marks have the sides' colors and a hover card of details;
  - **the result table** (owner, 2026-12-03, V2), at a battle's end and in its replay: who survived longest first
    (then kills, damage dealt, id), when each fell, and hover cards of who did what to whom;
  - **the controls card** (owner, 2026-12-03, V2) no longer opens at a room battle's countdown, and resuming a
    training's opening pause has only one countdown;
  - **leaving the result** (owner, 2026-12-03, V2): it stays 45 s, each player may go back to the room before that,
    and the admin may start the next battle meanwhile;
  - **the lobby lists the rooms** (owner, 2026-12-03, V2): the open ones to enter and the closed ones with battles to
    review, visible to whoever opens the site; the server's address is what is shared only with friends;
  - **a room may be named** (owner, 2026-12-03, V2): its address follows the name (editable, never one a room
    already had);
  - **bots have names** (owner, 2026-12-03, V2), the world's creep names, one per place of a room, shown as players'
    names are, saying "bot" in the lists; a faint light behind the shape tells the humans;
  - **the standouts have points** (owner, 2026-12-03, V2; the values provisional,
    [spec §6](../specs/m2-combat-mode/spec.md)): the session orders by them, ranks on a podium the three with the most
    points, players and bots (all their badges summed), and shows each earner in their side's color; one against many reads "sozinho: N kills", asks a side that started with at
    least 2 and explains itself under the pointer.
- **The open room** (owner, design round 2026-12-04, slice P's open playtest;
  [spec §11](../specs/m2-friends-playtest/spec.md), D14–D25; numbers provisional): a room that **runs by itself**
  for a public playtest through the tunnel:
  - the **server creates it** at start and gives the owner an **admin link**; no human admin is needed and the role
    never passes to a visitor;
  - it **starts each battle by itself** about 15 s after the room is back from the result, when someone is in
    "Jogar"; it **alternates** a battle with every human on one side against bots and one with the humans spread
    over the sides; the format and arena are **drawn** among the presets the humans fit in; **places left are bots**,
    at the **normal** reaction;
  - each player **alternates DNAs** battle after battle by default, with an option to turn it off and keep the DNA
    they pick;
  - in the open mode **visitors create no rooms or worlds**, and the room caps its players and the joins per address;
  - a player who **did nothing during a whole battle goes back to watching**;
  - the admin can **expel** a player (that browser only);
  - the questionnaire **invites** each player after their 3rd battle; the name form says the battles are recorded.
- **Phones** (owner, 2026-12-04, with P's open playtest): a long press on the game's drawings selects nothing (nor on
  the desktop: only text is selectable); on a phone the arena fits the screen's height with no inner scroll, ahead of
  the panels, and the session's cards come one per screen with the visible one's preview playing by itself, like a
  feed (the desktop keeps its grid and hover). **Entering a room during a result** lands in the room, and the result's
  counter is the server's remaining time.

## Proposal
See [ADR-0001](../adr/0001-world-and-battle-as-separate-simulations.md). The world side of the contract is
[ADR-0010](../adr/0010-world-side-of-the-battle-contract.md) (`Accepted`): battle instances next to the world, run by
a junction host; the world log keeps only the results.
- **Short battles** (agent): 1 to 2 minutes; each human controls only the creep they dominate.
- **Dialogue only at the opening** (agent): whoever joins mid-fight skips the conversation; the chronicle records the
  entry ([08](08-chronicle-chat-and-console.md)).
- **The battle bot and the load** (owner, slice R's spec review, 2026-11-25; "a proposal only, to experiment"; slice
  G, in the lab): attacked while loaded, a battle bot drops the load to fight or to flee more nimbly, or holds it if an
  ally is coming to protect it. It may need the world to tell the battle who is coming (world → battle).
  **Placement** (agent, slice G's design round, 2026-11-25): it stays in G, **in the lab only, behind a param**, and is
  the first thing cut if G runs long; slice R's encounter reactions (D27) already decide in the world whether to keep
  or drop the load, so G only adds the battle's side (the world telling the battle that help is coming).
- **Slice G's battle details** (agent, slice G's design round, 2026-11-25; to approve in G's spec): a squad that opens
  or joins a battle is born **in its formation**, on the side each DNA engages from (revising where a joiner is born,
  junction D6).

```mermaid
sequenceDiagram
    participant W as World (low tick)
    participant B as Battle (real time)
    W->>B: participants + terrain
    Note over W: participants are locked in the world
    W-->>B: late arrivals (reinforcements, third parties)
    B-->>B: combat (humans dominating and/or gambits)
    B->>W: result events
    W->>W: applies the events and releases the participants
```

## Parked (the owner's ideas, no milestone)
- **Victory sub-modes in the combat mode** (owner, 2026-12-03, at R's C4: "possibly with its own configurable combat
  sub-modes"): beyond the last side standing. Not in the first version (design round, 2026-12-03); after P.
- **Capture the flag, a combat sub-mode** (owner, 2026-12-03, V1; **after P**, owner the same day): an experiment
  that uses what exists, **the load included**, left out of the combat mode so far, as **the flag**; whoever carries
  it **moves slowly** and its actions **cost double** (e.g. the attack's wind-up). The owner expects the challenge in
  the **bots' tactics**: teamwork coordinated by a brain or commander is worth more than independent individual
  decisions (see "The commander", below). It changes the battle package (a new way to win, the carried flag) and
  needs new team tactics for the bots.
- **A round of visual and sound feedback** (K+ checkpoint AD1, 2026-12-01): cues for the square's charge about to
  happen and for a successful parry, possibly with sound effects, together with the choice of the libraries or
  framework that make such effects easier. A separate round, later (see the battle sound below). At AD2
  (2026-12-01) the owner added: in ▲ × ▲ the many simultaneous effects (wind-up, riposte window, hit…) make the
  fight hard to read; keep the effects, but "uma rodada de experimentos só de efeitos visuais, para ver se conseguimos
  melhorar a clareza da luta sem perder a essência do gameplay".
- **Battle sound and kill announcements** (2026-11-18 and 19): a sound for the shot and the hit; "double kill" style
  announcements for spectators. No priority.
- **The commander** (2026-11-20): in group battles, a player who sets the team's tactics in the arena, and whoever
  joins mid-fight follows them.
- **A learning AI** (2026-11-17): the bot starts dumb and gets smarter, up to a "nightmare mode". Agent's path: an
  offline search for gambit lists that beat the previous best, using auto-resolve. Lab finding: the ● still picks the
  same corridors, and a human learns the route.
- **Battle terrain from the surroundings** (2026-11-15): battles near the river, trees, rocks, roads and structures get
  their own terrain, with obstacles, walls and towers.
- **Other combat rules** (2026-11-15): free movement (MOBA-lite), a forge layer (physical weapons with durability).
  None before the junction (C9).

## Open questions
- **Battles without a human at ×N, and what the opening hold is for** (owner, R F4 playtest, 2026-11-27): on the world
  clock a battle runs ×N faster than real time (junction T-1), so the automatic battles end in a few real seconds,
  even with R's 5 s hold (D6). The owner sees the hold as time for humans to react to a battle that opens, also one
  their team is not in (joining as an opportunist), and asks whether longer battles (as in Mount & Blade) would do
  that without the hold. Today the hold and its alert reach only the teams with a side in the battle. For a design
  round with the rebalance; R's D6 stays as it is meanwhile.
- How movement is drawn in the game (the four lab options). After PLAYTEST group 7.
- **Critical hits?** (owner, 2026-11-18): a hit that sometimes deals more damage. With stats and skills; not in M2. The
  positional 2× backstab of the arcane duelist (decided above) is not this question: it is deterministic and comes from
  the facing, so this question stays open for random critical hits.
