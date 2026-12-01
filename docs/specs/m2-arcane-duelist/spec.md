# M2 spec — The Arcane Duelist

**Status:** Approved by the owner 2026-12-01 (reconciled the same day with the design review's decisions, §2.2, and
the repository's code) · **Date:** 2026-11-28 · **Milestone:** M2 — The ambush, slice
**K+**, after K and before R's F8 ([ROADMAP](../../ROADMAP.md))

**Related specs:** [DNA kits](../m2-kits/spec.md), [battle rebalance](../m2-rebalance/spec.md), [groups and formations](../m2-groups/spec.md)  
**Related GDD:** [02](../../gdd/02-creeps-and-domination.md) (DNA), [06](../../gdd/06-battles.md) (battle rules), [07](../../gdd/07-autopilot.md) (gambits)  
**ADRs:** [0008](../../adr/0008-battle-package.md), [0010](../../adr/0010-world-side-of-the-battle-contract.md)

## 1. Hypothesis

> Does the battle change the course of the world without dominating the game? (ROADMAP, M2)

K1 gave every DNA its kit, but the triangle's role remains insufficiently defined. Its guard reflects projectiles,
but it does not yet block melee (K1's change 2 is not implemented: the code checks the guard only on projectiles,
`combat.ts`), and it does not create the active, high-skill combat identity expected from the triangle.

This slice explores the triangle as an **arcane duelist**: a defensive fighter who turns precise reactions into
decisive counterattacks and positional advantage.

The hypothesis:

1. **Does the triangle become an active duelist?** Its basic melee attack, guard, parry and riposte should create
   meaningful decisions instead of encouraging passive guarding.
2. **Does precision beat raw aggression?** A well-timed parry should create a powerful counterattack opportunity. A
   successful sequence should reward execution, not happen automatically.
3. **Does positioning matter?** Shadow Step and attacks from behind should make facing and movement meaningful on the
   four-direction grid.
4. **Can the triangle survive outnumbered?** A skilled player should have a credible opportunity to win a 1v2 or 1v3
   through parries, counterattacks and positional play.
5. **Does the new combat remain readable and playable under latency?** Telegraphs, reaction windows and manual
   follow-up inputs must be legible and reliable.

The lab is the first validation environment. Nothing reaches the world until the new rules pass their lab checkpoints.

## 2. Decisions

Three kinds of content: **owner decisions** (§2.1 and §2.2, changed only by the owner), **rules derived from them and
from the code** (§5, written so the decisions hold on the real tick pipeline) and **configurable hypotheses** (every
number in §3 and §6, which the lab validates and may change).

### 2.1 Design intent (owner, 2026-11-28 and 2026-11-29)

| Topic | Decision |
|---|---|
| Triangle's identity | **Arcane duelist:** a demanding, high-skill DNA that converts precise defense into a powerful offense |
| Riposte after parry | **Manual:** a successful parry opens a short window; the player must press Space again. A parry never executes the Riposte by itself |
| Melee parry reward | A **melee Riposte**: a high-damage counterattack (2.5× the basic melee damage, hypothesis) |
| Projectile parry reward | The parry captures the original projectile; a second Space press returns it along the reverse of its incoming trajectory. A deliberate redirection, not an automatic reflection |
| Captured projectile | Keeps its properties (damage, source, speed, range, kind), with configurable multipliers on the return |
| Riposte and Shadow Step | A Riposte that hits may open a Shadow Step opportunity against its target |
| Shadow Step and basic attacks | A successful basic melee hit may also open a Shadow Step opportunity |
| Shadow Step | Directional movement toward the target that places the triangle behind it, facing it |
| Back attacks | An attack from behind deals **2× damage**, a **global** rule for every DNA |
| Parry direction | **Frontal only** |
| Space | **Hold:** Guard. **Quick tap** in an eligible reaction window: Parry. **Quick tap** outside it: the basic attack. No new key |
| Perfect Parry | A Parry in a narrower window, with **distinct, immediate visual feedback**; no extra gameplay reward unless playtesting shows the need and the owner decides it |
| Combo | Parry → Riposte → Shadow Step → Backstab is an intended high-skill sequence; it may be lethal in a 1v1 but is never guaranteed |
| AI | Triangle AI reads eligible telegraphs, faces the attacker, attempts Parry and uses Riposte and Shadow Step; its timing depends on difficulty and is never guaranteed perfect |

### 2.2 The design review (owner, 2026-12-01)

| # | Topic | Decision |
|---|---|---|
| R1 | Placement (C1) | K → **K+ complete** → R F8 (split into F8a and F8b) → G F3+ → P. G F1–F2 may run next to K+ only while they stay world-only. **The whole core loop is in P:** Riposte, Shadow Step and Backstab are not optional experiments; switches exist for lab comparisons, not to cut scope |
| R2 | Telegraph (U1) | A **generic per-DNA wind-up**, `dna.<d>.windupMs`; 0 keeps today's instant blow. The triangle's basic melee: a short, configurable wind-up. The square's tap and its **released** charged strike: a configurable wind-up, as a controlled experiment, measured on ■ × ▲ and the other matchups and resolved (on or off) before P. The melee Riposte has no wind-up |
| R3 | Square strikes | A released charged strike is **Parry-eligible at any charge**, above `kits.strike.breakGuardPermille` too: breaking the guard and being parryable are separate rules. The charge's collision strike (`chargeStrike`) stays **instant and not Parry-eligible**, with the guard rules of R5 |
| R4 | Wind-up movement (U7) | **Rooted, not frozen:** the attack's direction locks at the wind-up's start; walking and turning are suspended and the held walking intent resumes after the impact; turning commands are refused; the dodge cancels the wind-up (and starts the dodge's cooldown); a stun or death cancels it. The target stays free to walk and dodge. No strafe and no movement queue |
| R5 | Guard against melee | K1's change 2 enters in F2: a raised guard **blocks a frontal melee blow** (the lance and the collision strike included). A strike that breaks the guard (`held × 1000 ≥ breakGuardPermille × bar`) keeps today's break: the blow lands whole and the guard drops. A blocked blow is **no hit**: no damage, no micro-stun, no reset of the idle clock |
| R6 | Parry anti-spam | **One attempt per incoming attack.** The first real press while an attack is telegraphed at the triangle registers the attempt; a press before the Parry window burns it, with no buffering; later presses make no new attempt against that attack; a new attack is a new opportunity; a held Space makes no new presses |
| R7 | Overlapping threats (B) | A press registers against **one threat only**: the eligible one with the **earliest predicted impact**, ties broken by the lowest attack or projectile id. An early press burns that threat's attempt; a cancelled threat does not pass the attempt on; one press never parries two attacks |
| R8 | Projectile threats (C) | A projectile in flight is a telegraphed threat when the current geometry predicts a frontal collision (same line, no obstacle between, within the eligibility bounds of §5.3). The press records or burns the attempt by that prediction; a later move of the projectile or the triangle does not correct it |
| R9 | The triangle's own state (D) | A successful Parry **cancels the triangle's own pending wind-up** before opening the Riposte opportunity. Parry does **not** depend on the guard's cooldown; the restrictions that already gate the triangle (being dead, the countdown) still apply |
| R10 | Riposte timing | The melee Riposte resolves **on the press tick**, with no wind-up |
| R11 | Projectile Riposte (U6) | The return travels the reverse of the incoming direction, **from the triangle's current cell**, does not home or track, uses the normal collision rules, may miss, and **cannot be captured again by a Parry** |
| R12 | Shadow Step (U3) | It starts the dodge's cooldown and gives **no dodge invulnerability**. Its opportunity is offered **only if the dodge is ready** when the qualifying hit or Riposte resolves |
| R13 | Backstab stacking (U2) | **Multiplicative, applied exactly once per hit**, at the one damage-resolution point (`applyHits`), as the last multiplier |
| R14 | Basic melee and the lance (U4) | One melee path, separate configuration: the triangle's basic melee is its DNA's attack data; `kits.lance` stays a separate switch (off), unchanged |
| R15 | Latency | No client prediction and no retroactive server resolution. Latency and jitter measurements are lab acceptance criteria; any visual anticipation is judged only after them |
| R16 | K1's other changes | Changes 1 (the dodge as an attacking move) and 3 (the square catches the circle) and the `frontline` dodge rule go to **R F8a** |
| R17 | The blow after the Shadow Step (AD2, 2026-12-01) | Right after a Shadow Step, a press within `kits.shadowStep.strikeWindowMs` (1 000 ms) is the basic melee blow **at once**: no wind-up, ignoring and restarting the attack's cooldown, as the melee Riposte. At AD2 the target always turned during the 250 ms wind-up, so the backstab never landed (B-38b) |
| R18 | The square's charge (AD1, AD2, 2026-12-01) | During the charge its direction is locked; when the square stops or turns, the charge ends and the charged strike is reset. In F5, with the AI's opening charge; judged at AD3 |
| R19 | Input inside a tick (AD2 C1, 2026-12-01) | A press and a release of Space stay **separate events** even inside one 50 ms tick; the tick is never reduced to the key's last state. This restores lost inputs only: one Parry attempt per threat stays, repetition gives no new attempt, and it is not a buff to spamming. Replaces F2's interpretation 6 (B-11) |
| R20 | The lance (AD2 C2-c, 2026-12-01) | The lance is a **deprecated** mechanic: off, outside the active scope; Parry, Riposte and the new mechanics are not adapted to its reach-2 interactions. Historical references kept. F4b turns it off in the lab and marks it deprecated in the code; F6 removes its code |
| R21 | Riposte priority (AD2 C2-i, 2026-12-01) | A valid Riposte has priority over a wind-up of the triangle's own started after the Parry: that wind-up never stops the Riposte. The Riposte cancels the triangle's pending wind-up, but never a blow whose impact is already determined (owner, AD2-D; R24). F4b |
| R22 | The Shadow Step as a teleport (AD2 C2-p, 2026-12-01) | A **contextual teleport**, not a dash: no distance limit and no check of what lies between. Any qualifying damage that takes HP off a surviving target opens it (any damage the triangle deals: the basic blow, the Riposte, the guard's reflection; owner, AD2-D), with the approved conditions (the switch, the dodge ready when the damage resolves, the target alive, the opportunity live). At execution the target's current cell and facing count; the double tap counts when it points roughly towards the target (AD2-D); the cell right behind it first; if taken, the target's sides, the triangle facing the target (AD2-D); never off the arena, onto rock or onto a creep, never a far-away cell; with no valid cell, a normal dodge (AD2-D). It still spends the dodge's cooldown, gives no invulnerability and creates no `kit.dash`. Replaces B-33's range and B-35's path; F4b |
| R23 | Root after the Shadow Step (AD2, 2026-12-01; **hypothesis**) | After the teleport, the target is rooted briefly so the Shadow Step → backstab window holds: it cannot change cell but can turn at once with the direction keys (no Shift); attacks, the guard and the dodge are not blocked; not a stun; the target only. Tests start at 2–3 ticks (100–150 ms), validated against humans and with latency before the value closes. Turning to face the triangle stays a defense against the backstab. The rooted target may still dodge out (the owner's leaning, AD2-D; to validate at AD3). F4b. **AD2b** (owner, 2026-12-01): 150 ms kept, provisional until AD3 (no difference felt against 100 ms); the side landing kept |
| R24 | Simultaneous impacts (AD2, 2026-12-01) | Impacts in the same tick are **simultaneous**, never ordered by the lowest id: every impact of the tick is determined from one consistent state before any effect is applied, then all are applied, and a death or change from one never stops another already determined (two creeps with 10 HP dealing 10 to each other both die; an attacker that dies in the tick still lands its determined blow). Explicit deterministic rules stay for effects that are not naturally simultaneous (stun, incompatible states); network arrival order is never a criterion; a residual technical tie-break only for that conflict, never to give one attacker damage priority. Distinct from R19 (input order). Replaces F2's interpretation 7 |
| R25 | The square's straight charge (owner, F5's opening, 2026-12-01) | Replaces R18 and revises K's charge. The charge is a **straight, accelerating run with no time limit** (§5.11): the course is locked, other direction keys are ignored, and releasing the direction or Space, or bumping into anything that is not an enemy, ends it with **no blow** and the attack's cooldown. A frontal collision with an enemy strikes, at any moment of the run. Standing and holding Space, then releasing, still gives the released charged strike. It speeds up from 3 to 6 cells/s in 1 s (provisional), above the circle's 5. Built in F5 behind `kits.strike.straight`, off in the world; the world gets it in F6 with the rest of the slice, as AD3 approves |
| R26 | The AI's charge (owner, F5's opening and AD3, 2026-12-01; GDD 07) | The AI starts a charge only when its target is **hard to escape**: on a straight clear line at least `gambits.chargeMinCells` away, and winding up a blow, holding a raised guard, stunned, rooted, moving away along that line, or with no free cell to either side (the guard, stun and root added at AD3). It **cancels it intelligently**, by its difficulty, when no enemy is on the line ahead and none is likely to walk into it (B-60) |
| R27 | AD3 (owner, lab, 2026-12-01) | **The square's wind-up is on** (`dna.square.windupMs` 450; the world turns it on in F6): without a reaction window the triangle's Parry is impossible (the owner's reading since AD1). **The Shadow Step's root stays 150 ms**: its purpose is a window in which a triangle, human or AI, can try the backstab with the target not moving in the same tick, and it works; the rooted target is not required to be able to dodge out (a double tap does not fit in 150 ms); the combo works at 100 and 200 ms of RTT and rarely at 300, where the triangle's combos are hard in general. The AI's straight charge (R26) also starts against a target that holds a raised guard, is stunned or is rooted. **The triangle's strength is not judged yet:** the owner played ▲ against ■ and ■ against ▲ (balanced both ways, "o triângulo é cheio de maldades") and finds it ok for now; ▲ against ●, 3 × 3, 3 × 3 × 3 and the friends' playtest (P) are still to judge. The AI's Parry rate (hard 99%) needs no cap yet: the owner found the AI ▲ fun and fair |

## 3. Items and their status

| # | Item | Status | Behavior |
|---|---|---|---|
| P1 | Triangle basic attack | Decided (melee); reach and damage are hypotheses | The DNA's attack data: `dna.triangle.projectileCellsPerSecond` 0 and `range` 1 (§5.1) |
| P2 | Contextual Space | Decided (§2.1); order derived | A press is a Riposte, else a Parry attempt, else the normal press (§5.8) |
| P3 | Parry windows | Semantics decided; values hypotheses | Ordinary 200 ms (4 ticks), Perfect 100 ms (2 ticks), ending on the impact tick (§5.0) |
| P4 | Wind-up | Decided (R2, R4); values hypotheses | Triangle 250 ms; square 0, or 450 ms in the experiment |
| P5 | Projectile Riposte | Decided (R11); multipliers hypotheses | 2× damage, speed and range |
| P6 | Shadow Step input | Accepted 2026-11-29 | The directional double-tap dodge toward the opportunity's target |
| P7 | Shadow Step destination | Accepted 2026-11-29 | The free cell right behind the target, facing the target's facing |
| P8 | Backstab geometry | Accepted 2026-11-29 | The hit's travel direction equals the target's facing |
| P9 | Backstab multiplier | Decided (2×, global); value a hypothesis | `backstab.damagePermille` 2000 |
| P10 | Lab first | Accepted 2026-11-29 | Every mechanic behind params, off in the world's defaults until its checkpoint |

## 4. Scope

### In

- **`@geometrix/battle`:** the generic melee wind-up; the triangle's basic melee by its DNA data; the guard against
  frontal melee (K1's change 2); the press edge, Parry attempts and windows; the captured projectile; the melee and
  projectile Ripostes; the opportunity slot; the Shadow Step; the global backstab.
- **Params:** the wind-up per DNA, the new kit blocks and the `backstab` block (§6).
- **Commands:** the existing vocabulary only (`intent`, `attackOnce`, `dodge`, `face`); validation on the battle.
- **Events and view:** wind-up, block, Parry and Perfect Parry, capture, Riposte, Shadow Step, backstab.
- **Gambits:** the triangle's Parry, Riposte and Shadow Step, and every DNA's reading of a wind-up as danger (F5), so
  auto-resolve in P plays the new triangle.
- **Lab:** switches and params, the new states drawn, repeatable scenarios and latency bands.
- **World client:** the controls, drawing and protocol to play the mechanics (F6).
- **GDD:** the rules in GDD 06, the AI in GDD 07.

### Out

- A new DNA, or a redesign of the square and the circle beyond the wind-up experiment (R2).
- A new weapon, mana or energy system; a second skill slot; a general combo system.
- Mouse aiming, free movement, strafing.
- Changes to the world simulation or the battle/world contract.
- Client prediction (ADR-0009) and retroactive resolution (R15).
- K1's changes 1 and 3 and the `frontline` dodge rule (R F8a, R16); R's final balance (F8b).
- Removing the lance (K D22). The lance is deprecated (R20): off, and new mechanics are not adapted to it.

## 5. Behavior

Format: *When [trigger], the system shall [response].* "(Fn)" is the phase that first delivers the item ([plan](plan.md)
§9).

### 5.0 Conventions

- **Ticks:** 50 ms (20 ticks/s). Every window is whole ticks. An opportunity opened at tick `o` for `N` ticks is live
  in ticks `o ≤ t < o + N` and is discarded at the start of tick `o + N`, before its commands.
- **Impact tick `T`:** a melee wind-up started at tick `S` resolves at `T = S + windupTicks`. The Parry windows end
  **on `T` inclusive**: with the ordinary window of `W` ticks, a press applied in ticks `T − W + 1 … T` is in it; the
  Perfect window likewise with its own length. A press in tick `T` counts because the commands (stage 1) and the kits
  (3a) run before the attack (3b) — as a dodge arriving in tick `T` already escapes a blow of that tick (`enemyAt`
  ignores a dashing creep). A window longer than the wind-up is cut to the wind-up.
- **Travel direction `d` of a hit:** a melee blow, its attacker's (locked) facing; the collision strike, the direction
  of the blocked step; a projectile or fan lane, its direction; a Riposte, the triangle's facing or the return's
  direction. With the target's facing `f`: `d = opposite(f)` is **front**, `d = f` is **behind**, otherwise **side**.
  Every direction rule (Parry, guard, backstab) is evaluated **at the hit**, with the facing at that moment.

### 5.1 Triangle basic attack

- **B-1** The triangle's basic attack shall be a melee blow on the first enemy on the clear line in front within its
  reach, through the existing melee path: `dna.triangle.projectileCellsPerSecond` 0 and `dna.triangle.range` 1 (F1).
  No new code path and no `triangle.*` params.
- **B-2** It respects the four directions, collisions and one creep per cell.
- **B-3** Damage and cooldown are `dna.triangle.damage` and `cooldownMs`; the Riposte deals more (§5.4).
- **B-4** No micro-stun.
- **B-5** The projectile basic stays available for comparison by the old values (speed 10, range 4: `--set` or a lab
  param file).
- **B-5a** With `kits.lance.enabled` 1 the lance's reach overrides the basic's, as today (`combat.ts` `attack`,
  `mind.ts` `attackOf`); the lance stays off and unchanged.

### 5.2 Melee wind-up

- **B-6** A melee attack of a DNA with `dna.<d>.windupMs` > 0 shall show a wind-up of that length before it resolves
  (F1). With 0 it is instant, as today. The wind-up applies to melee blows only (the triangle's basic, the lance, the
  square's tap and released strike); never to projectiles, the fan, the melee Riposte or the collision strike.
- **B-7** At its start the wind-up fixes the direction, the impact tick and what the blow carries (damage, the strike's
  stun and guard break, from the bar released then), and it is drawn with its direction and countdown in the lab and
  the battle screen. The attack's cooldown starts then, as today.
- **B-8** While winding up the attacker is **rooted** (R4): it does not walk or turn (stage 3's turn and stage 4's walk
  skip it, as for the guard); its movement points keep filling as when standing, so it can step right after; a `face`
  command is refused; its walking intent is kept untouched and acts again from the impact tick on. A dodge, a stun or
  its death cancels the wind-up: no blow, the cooldown stays spent, and a cancelled wind-up leaves nothing behind.
- **B-9** At `T` (stage 3b) the blow resolves from the attacker's cell in the locked direction against the first enemy
  on the line within reach: a Parry (§5.3) first, then the guard (§5.3a), else the hit. An empty line, a rock or a
  dashing creep is a miss.
- **B-10** Wind-up start, cancellation and impact are battle events; every client sees the same attack and timing.
- **B-10a** The square's experiment (R2) is switched by `dna.square.windupMs` alone (0 or the tested value). Its tap and
  its released strike wind up; holding, charging and releasing are unchanged.

### 5.3 Parry

- **B-11** **The press:** a press is the tick Space goes down: `pressed` going from 0 to 1, or an `attackOnce` applied
  with Space up (a tap shorter than a tick; the AI's tap). Holding Space makes no further presses (R6).
- **B-12** **Threats:** at a press, the eligible threats against the triangle are
  - a melee wind-up whose line reaches the triangle's cell and which is frontal by the triangle's facing at the press;
  - a basic projectile (not a fan lane, not a returned one) in flight on the triangle's line, coming at its face with
    no rock between, whose predicted impact (the tick it would enter the triangle's cell if the triangle stays) is
    within `kits.parry.projectileThreatMs` and within its remaining range (R8);
  - and that the triangle has not already attempted.
- **B-13** **Selection (R7):** the press registers against one threat: the earliest predicted impact (a wind-up's `T`),
  ties by the lowest id (wind-ups take ids from `nextId`). If the press is in that threat's ordinary window it is a
  **live attempt**, Perfect when also in the Perfect window; earlier, it is **burned**. Either way that threat is
  attempted and is never selected again by this triangle. With no eligible threat, nothing is registered.
- **B-14** A cancelled or missed threat takes its attempt with it: nothing passes to another threat.
- **B-15** **Resolution:** when a threat with a live attempt reaches the triangle (§5.2 B-9 for melee, stage 5 for a
  projectile) and is frontal at that moment, it is **parried**: no hit. The press-time prediction is not corrected
  (R8); a melee prediction is exact (the attacker is rooted).
- **B-16** **Release:** a press that made a live attempt does not fire the basic attack on release (a tap), as the
  collision's spent hold does today (`kit.spent`); held past `kits.tapMs`, it raises the guard as usual. A burned press
  is a normal press: a tap fires the basic attack (approved: a tap outside the window), a hold guards.
- **B-17** A successful Parry cancels the triangle's own pending wind-up (R9), opens the Riposte opportunity (§5.4,
  §5.5) and emits `parried`, or `perfectParry` for a Perfect one, which the view shows at once with a cue that does not
  rely on colour alone.
- **B-17a** Parry is not gated by the guard's cooldown (R9). The micro-stun stops movement only (GDD 06), so it does
  not stop a Parry; the countdown does (no kit acts in it).
- **B-17b** The square's released strike is parryable at any charge (R3); the collision strike is not.
- **B-17c** Side and rear attacks are never threats: a press then is a normal press.

### 5.3a Guard against melee (K1's change 2)

- **B-17d** When a melee blow (wind-up impact, instant blow, lance or collision strike) reaches a guarding triangle
  that faces it (frontal) and was not parried, the blow is **blocked** unless it breaks the guard: no hit, no damage,
  no stun, no idle-clock reset; a `blocked` event (F2).
- **B-17e** A strike with `held × 1000 ≥ breakGuardPermille × bar` (the boundary included) breaks the guard as today:
  the blow lands whole (damage and stun) and the guard drops (`guardBroken`).
- **B-17f** Order at a blow: Parry, then the guard, then the hit. At a basic projectile: Parry capture, then the guard's
  reflection or block (unchanged), then the hit.

### 5.4 Melee Riposte

- **B-18** A melee Parry at tick `P` opens a melee Riposte opportunity against the attacker, live `[P, P + 20)`
  (`kits.riposte.windowMs` 1 000 ms).
- **B-19** A press while it is live, with the attacker still an enemy within the triangle's basic reach in front,
  executes the Riposte **on that tick** (R10): a hit recorded in stage 3b with damage
  `floor(basic damage × kits.riposte.meleeDamagePermille / 1000)`. Being immediate, it ignores the basic attack's
  cooldown and restarts it.
- **B-20** The Riposte deals substantially more than the basic attack.
- **B-21** It consumes the opportunity once, hit or not.
- **B-22** With the attacker gone, dead or out of reach, the opportunity is discarded and the press goes on as the next
  case of §5.8.
- **B-22a** A Riposte that deals damage may open a Shadow Step (B-31).

### 5.5 Projectile Riposte

- **B-23** A projectile Parry captures the shot: it leaves `projectiles` and its fields (damage, owner, side, speed,
  range, kind) go into the triangle's opportunity.
- **B-24** A press during `[P, P + 20)` relaunches it.
- **B-25** The relaunched shot belongs to the triangle's side and is credited to it.
- **B-26** Its damage, speed and range are the captured ones times `kits.riposte.projectileDamagePermille`,
  `…SpeedPermille` and `…RangePermille` (floored).
- **B-27** While held it hits nobody.
- **B-28** It is consumed when relaunched, when its opportunity expires or when a newer opportunity replaces it.
- **B-29** The return (R11) travels `opposite(incoming direction)` from the triangle's **current** cell (born on it,
  as the guard's reflection continues from the guard's cell), with a new id; the triangle turns to that direction. No
  homing; normal collision; it may miss.
- **B-29a** A returned shot is marked and cannot be captured by a Parry again; a guard blocks or reflects it as any
  basic shot.

### 5.6 Shadow Step

- **B-30** A triangle basic melee hit that deals damage and leaves its target alive opens a Shadow Step opportunity
  against that target, live 20 ticks (`kits.shadowStep.windowMs`), **only if** the dodge is on and
  `dodgeCooldownTicks` is 0 at that moment (stage 6, R12).
- **B-31** So does a Riposte that deals damage, under the same condition.
- **B-32** One target per opportunity; the newest replaces the older (B-50).
- **B-33** *(Range and line replaced by R22, AD2; F4 built this text.)* A `dodge` command (the double tap) whose direction points from the triangle toward the live opportunity's
  target, with the target on that line within `kits.shadowStep.rangeCells`, attempts a Shadow Step; any other dodge is
  a normal dodge. The dodge's own validation applies first (`dodgeIssue`: on, not stunned, not cooling down, not in the
  countdown).
- **B-34** Success places the triangle on `D = target cell − target facing`, facing the target's facing, when the
  command is applied. On `D` already, it only turns.
- **B-35** *(The path check replaced by R22, AD2; the cell rules stay.)* `D` must be inside the arena, floor and free of creatures; the cells from the triangle to the target along
  the dash must be free of rock and of other creatures (the target's own cell is passed).
- **B-36** *(R22: with no valid cell the Shadow Step is this normal dodge; owner, AD2-D.)* Otherwise it falls back to a normal dodge in the pressed direction.
- **B-37** A successful Shadow Step consumes the opportunity. Any dodge — the fallback included — starts the dodge's
  cooldown, so it also ends the opportunity.
- **B-38** It starts the dodge's cooldown with the dodge's formula (the load stretch included), drops the guard and
  resets the hold as the dodge does, and **creates no dash**: the dodge's invulnerability is `kit.dash` in `enemyAt`,
  so the Shadow Step has none (R12).
- **B-38a** It clears the triangle's walking intent: the held key of the double tap points through the target and
  would turn it away (the turn follows the walking intent). A new key press walks again.
- **B-38b** After a successful Shadow Step the slot holds, for `kits.shadowStep.strikeWindowMs`, an instant blow: a
  press then is the basic melee blow on the clear line in front within the basic reach, on the press tick, with no
  wind-up, ignoring and restarting the attack's cooldown (R17). It is consumed by the press, hit or not; the guard
  rules apply; behind the target, the backstab doubles it (B-39).

### 5.7 Backstab

- **B-39** A hit from behind (§5.0) deals `floor(damage × backstab.damagePermille / 1000)` (2000).
- **B-40** Global: every DNA and every hit (melee, collision, projectile, fan lane, Ripostes).
- **B-41** The facing that counts is the target's in stage 6.
- **B-42** Applied once per hit, in `applyHits`, as the last multiplier (R13). Each modifier before it is floored where
  it is today: the strike's bar in `blow()`, the guard's reflection, the Riposte multipliers. Examples (the battle
  params of 2026-12-01): a full collision strike from behind 30 → 60 → 120; a melee Riposte from behind 20 → 50 →
  100; a circle's shot captured and returned into a back 24 → 48 → 96.
- **B-43** The `hit` event marks a backstab.

### 5.8 Input and state

- **B-44** Space stays the only kit key.
- **B-45** A press resolves, in order: a live Riposte opportunity with a valid target (§5.4, §5.5); then a Parry
  attempt (§5.3); then the normal press (the existing tap and hold).
- **B-46** The tap and hold rule (`kits.tapMs`, decided at release) is unchanged except B-16.
- **B-47** The double tap stays the dodge; a live Shadow Step opportunity may change its outcome.
- **B-48** The battle decides every outcome; the client only shows.
- **B-49** A Parry is decided by the press tick and confirmed at the impact; it is never decided at release, which
  would be after the impact for presses in the last ticks of the window.
- **B-50** One opportunity slot per participant (a Riposte or a Shadow Step); the newest valid one replaces the older;
  attempts are per threat and outside the slot.

### 5.9 AI and gambits (F5)

- **B-51** The triangle's gambits parry eligible threats, riposte and Shadow Step when valid; the Parry rule comes
  before attacking, so the AI's own taps do not burn its attempts.
- **B-52** The AI decides at its cadence (`ai.<level>.decisionMs` ± jitter, `ai.ts`): it parries when a decision falls
  in the window. A fast cadence would parry almost always; a per-difficulty cap is a hypothesis for F5, measured before
  it is added.
- **B-53** The AI reads only the view: wind-ups, projectiles, facings, opportunities.
- **B-54** Every DNA's AI treats a wind-up's threatened cells as danger (as it treats incoming shots), so the sweeps
  measure the wind-up's real cost.
- **B-54a** AI rules are tunable apart from the human rules.

### 5.10 Versions and determinism

- **B-55** A change that makes a log give another result bumps `BATTLE_VERSION`.
- **B-56** A new frame field bumps `PROTOCOL_VERSION`.
- **B-57** No new rule consumes the battle RNG, except an AI cap if F5 adds one. New state is JSON only.

### 5.11 The square's straight charge (F5, R25, R26)

With `kits.strike.straight` 1; with 0 the charge is K's.

- **B-58** The charge starts when the square, holding Space past the tap window with the bar filling, means to walk.
  Its direction is locked then. Before the tap window is over, a release is still a tap.
- **B-58a** While it runs, the square steps and faces the locked direction: another direction key does not turn it,
  `face` is refused, and no attack goes out.
- **B-58b** Its speed grows with the ticks run, from the walking speed to `straightSpeedPermille` of it after
  `straightRampMs`, and stays there: no time limit (`chargeMaxMs` is not read). The load's brake applies on top.
- **B-58c** An enemy in the cell it steps into is struck by the collision, as today (the bar's damage and stun, the
  guard rules, the backstab from behind).
- **B-58d** The charge ends with **no blow** when Space or the walking direction is released, when the step is blocked by
  anything but an enemy (rock, an ally, the edge of the grid), or by a stun or a root. Ending so starts the attack's
  cooldown; the bar goes to 0 and fills again, on the same press, once the cooldown is over. A dodge cancels it as
  today (no attack cooldown; the hold starts over).
- **B-59** The AI starts a charge only at a target that is hard to escape (R26).
- **B-60** While charging, with no enemy on the clear line ahead, the AI releases Space: **easy** never does (it runs
  until it bumps), **normal** does at once, **hard** keeps running while an enemy that is not facing the square, or is
  winding up, stands beside a cell of the line ahead.

**Interpretations (agent, to validate at AD3):**

1. A stun or a root ends the charge with the attack's cooldown; a dodge ends it without (B-58d).
2. The course locks only after the tap window (B-58).
3. The split of the cancel by difficulty (B-60).
4. "Moving away along the line" (R26) means the target faces along the line, away from the square.
5. The numbers, 3 → 6 cells/s in 1 s and `chargeMinCells` 3, are provisional.
6. A guarding, stunned or rooted target counts as hard to escape because it cannot walk (AD3); a target that merely stands still in the open does not (asked at AD3, no answer: left out).

## 6. Parameters

Hypotheses, not balance. Names follow the schema's layout (`dna.<d>`, `kits.<ability>` with `enabled`, top-level
blocks for global rules).

| Parameter | Initial | Notes |
|---|---:|---|
| `dna.<d>.windupMs` | square 0 (experiment 450), triangle 250, circle 0 | New leaf in the `dna` block; melee blows only; a multiple of the tick |
| `dna.triangle.projectileCellsPerSecond`, `range` | 0, 1 | The melee basic (today 10 and 4, kept for comparison) |
| `kits.parry.enabled` | 0 | |
| `kits.parry.windowMs` | 200 | 4 ticks ending on `T` |
| `kits.parry.perfectWindowMs` | 100 | ≤ `windowMs` |
| `kits.parry.projectileThreatMs` | 450 | How far ahead a projectile's predicted impact makes it a threat (R8) |
| `kits.riposte.enabled` | 0 | Requires `kits.parry.enabled` |
| `kits.riposte.windowMs` | 1000 | 20 ticks |
| `kits.riposte.meleeDamagePermille` | 2500 | |
| `kits.riposte.projectileDamagePermille`, `…SpeedPermille`, `…RangePermille` | 2000 each | |
| `kits.shadowStep.enabled` | 0 | Requires `kits.dodge.enabled` |
| `kits.shadowStep.windowMs` | 1000 | 20 ticks |
| `kits.shadowStep.rangeCells` | 2 | Removed in F4b (R22: no distance limit) |
| `kits.shadowStep.strikeWindowMs` | 1000 | The instant blow after a step (R17); 0 leaves the press as it is |
| `kits.shadowStep.rootMs` | 150 | R23 (F4b); AD2b: 150 kept; AD3: 150 stays (R27) |
| `kits.strike.straight` | 0 | R25: the straight charge (off: K's charge) |
| `kits.strike.straightSpeedPermille` | 2000 | The top speed, of the walking speed (■ 3 → 6 cells/s) |
| `kits.strike.straightRampMs` | 1000 | The run it takes to reach it |
| `gambits.chargeMinCells` | 3 | The nearest the AI starts a straight charge from |
| `backstab.enabled` | 0 | Its own switch, measured alone and combined |
| `backstab.damagePermille` | 2000 | |

`checkConsistency`: every duration a multiple of the tick; `perfectWindowMs ≤ windowMs`; the two "requires" above;
`enabled` 0 or 1. `params/battle.json` and `packages/battle/test/params.json` get every leaf, off; the world turns on
what passes, in F6.

## 7. Validation

The lab checkpoints answer:

1. **Basic combat:** is the melee basic usable and readable?
2. **Melee Parry:** can a human read the wind-up and parry reliably?
3. **Projectile Parry:** can a human time a shot without making ranged attacks irrelevant?
4. **Manual Riposte:** a satisfying decision or input friction?
5. **Projectile counter:** powerful without making the circle unplayable?
6. **Shadow Step:** predictable in open space, near walls and edges, and with a moving target; how often is the dodge
   ready for it?
7. **Backstab:** does it reward flanking without making every retreat lethal? (Retreating turns the back: the turn
   follows the walking direction and there is no backpedal.) Measured with `geo junction matrix`'s fleeing battles.
8. **Combo ceiling:** the full sequence against a square and a triangle (the circle's AI keeps 5–6 cells away, beyond
   the Shadow Step's reach, so the full combo against it is rare).
9. **Outnumbered:** credible 1v2 and 1v3 chances without AI dominance.
10. **Latency (R15):** human sessions at 0, 100 and 200 ms RTT with jitter in the lab's simulator; the input-to-server
    delay measured apart from the windows. No prediction is assumed.
11. **AI parity:** Parry rates per difficulty; no perfect or privileged AI.
12. **The square's wind-up (R2):** ■ × ▲, ■ × ● and the others, `--set dna.square.windupMs=0,450`, with the AI reading
    wind-ups (B-54); decided at checkpoint AD3.
13. **Regression:** the kits-off fixture unchanged; reflection, dodge, the strike's guard break and the collision.

The combo being lethal is a possibility, not a pass criterion.

## 8. Decisions record

### 8.1 Resolved questions (2026-11-29, revised 2026-12-01)

| # | Question | Resolution | Where |
|---|---|---|---|
| OQ1 | Parry direction | Frontal only | B-12, §5.0 |
| OQ2 | Projectile eligibility | Basic projectiles only; fan lanes and returned shots are not captured | B-12, B-29a |
| OQ3 | Guard vs Parry | A press in the window parries even after a guard (releasing the guard and pressing again; the guard's cooldown does not gate it); a hold guards | B-16, B-17a |
| OQ4 | Melee telegraph | A per-DNA wind-up (R2), replacing the single 450 ms | B-6, §6 |
| OQ5 | Riposte target validity | The attacker still an enemy in reach | B-19, B-22 |
| OQ6 | Projectile Riposte direction | The reversed incoming direction from the triangle's current cell (R11) | B-29 |
| OQ7 | Shadow Step trigger | Every basic melee hit and Riposte that deals damage, with the dodge ready (R12) | B-30, B-31 |
| OQ8 | Blocked destination | A normal dodge | B-36 |
| OQ9 | Shadow Step protection | None | B-38 |
| OQ10 | Backstab geometry | The travel direction equals the target's facing; sides excluded | §5.0, B-39 |
| OQ11 | Backstab facing | At the hit (stage 6) | B-41 |
| OQ12 | Riposte damage | 2.5× | B-19 |
| OQ13 | Multiple opportunities | One slot, the newest wins | B-50 |
| OQ14 | AI Parry | After the human mechanics, in F5 | §5.9 |
| OQ15 | Backstab rollout | Its own switch; alone, then combined | §6 |

### 8.2 Conflicts with the repository, resolved

| # | Conflict | Resolution |
|---|---|---|
| C1 | The ROADMAP did not list the slice | Placed by R1: K+ between K and R F8 |
| C2 | The lance already is a 2-cell melee blow | R14, B-5a: the basic is the DNA's data, the lance its override |
| C3 | `triangle.*` params | Dropped: `dna.<d>` and `kits.<ability>` (§6) |
| C4 | Tap decided at release | The press decides the attempt, the impact confirms it (B-49); the release rule stays (B-16) |
| C5 | 500 ms in the first draft | 1 000 ms |
| C6 | The target's cell on the Shadow Step's path | Passed (B-35) |
| C7 | GDD 06's random critical | Separate; still open there |
| C8 | The first draft said K1 had made the guard block melee | It had not: the code checks the guard only on projectiles. K1's change 2 is F2 (R5) |
| C9 | Reflection excludes fan lanes (`!projectile.fan`) | Kept, and returned shots are excluded from capture |
| C10 | "A press at `T` is too late" (first draft) | Wrong for the pipeline (commands before the attack); the windows include `T` (§5.0) |
| C11 | The fallback dodge left the opportunity open (first draft B-37) | Any dodge starts the 3 s cooldown, longer than the 1 s window: any dodge ends it (B-37) |
| C12 | A wind-up only on the triangle made melee Parry a mirror-only mechanic (the square and the triangle are the melee attackers; wanderers use the circle's kit) | R2: the square's wind-up experiment |
| C13 | The held double-tap key would turn the triangle away after a Shadow Step | B-38a |

### 8.3 Open

None for the owner. Implementation hypotheses, settled by evidence in their phase: the AI's Parry cap (F5), the
triangle's wind-up length (AD1: 250 ms provisional, left to the agent by the owner, judged again at AD2) and the
square's experiment value (AD3; first impression at AD1: on), the projectile threat horizon (F2: 450 ms kept).

**From AD2, answered** (owner, AD2-D, 2026-12-01): the teleport's input, fallback cells, facing and failure, the
root and the dodge, what opens the Shadow Step and the Riposte's cancellation are in R21–R23; the phase (F4b) and the
lance were left to the agent (tasks.md, the AD2 record).

## 9. Dependencies and sequence

K (done) → **K+ F1–F6** → R F8a (battle follow-ups of K1) → R F8b (world sweeps, C4) → G F3+ → P. G F1–F2 may run
next to K+ while they stay in the world. The whole core loop (wind-up and melee basic, guard against melee, Parry and
Perfect Parry, both Ripostes, Shadow Step, global backstab, the AI that plays them) is in the world before P. A
mechanic that fails its checkpoint goes back to the owner; it is not switched off silently. The square's wind-up is
the one experiment that may end off, by the owner's decision at AD3.

## 10. Approval

**Owner decisions:** §2.1 (2026-11-28, 2026-11-29) and §2.2 (2026-12-01).  
**Hypotheses:** every number in §3 and §6.  
**Next:** the owner approves these documents; then F1.
