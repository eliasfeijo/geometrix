
# M2 spec — The Arcane Duelist

**Status:** Draft, revised 2026-11-29: the open questions are resolved with the owner's accepted recommendations (§8.1); awaiting the owner's approval of the spec, plan and tasks · **Date:** 2026-11-28 · **Milestone:** M2 — The ambush, proposed slice K+ (where it sits in the ROADMAP is open, see §8.2 C1)

**Related specs:** [DNA kits](../m2-kits/spec.md), [battle rebalance](../m2-rebalance/spec.md), [groups and formations](../m2-groups/spec.md)  
**Related GDD:** [02](../../gdd/02-creeps-and-domination.md) (DNA), [06](../../gdd/06-battles.md) (battle rules), [07](../../gdd/07-autopilot.md) (gambits)  
**ADRs:** [0008](../../adr/0008-battle-package.md), [0010](../../adr/0010-world-side-of-the-battle-contract.md)

## 1. Hypothesis

> Does the battle change the course of the world without dominating the game? (ROADMAP, M2)

K1 gave every DNA its kit, but the triangle's role remains insufficiently defined. Its current guard is useful against projectiles and, after K1, frontal melee, but it does not yet create the active, high-skill combat identity expected from the triangle.

This slice explores the triangle as an **arcane duelist**: a defensive fighter who turns precise reactions into decisive counterattacks and positional advantage.

The hypothesis:

1. **Does the triangle become an active duelist?** Its basic melee attack, guard, parry and riposte should create meaningful decisions instead of encouraging passive guarding.
2. **Does precision beat raw aggression?** A well-timed parry should create a powerful counterattack opportunity. A successful sequence should reward execution, not happen automatically.
3. **Does positioning matter?** Shadow Step and attacks from behind should make facing and movement meaningful on the four-direction grid.
4. **Can the triangle survive outnumbered?** A skilled player should have a credible opportunity to win a 1v2 or 1v3 through parries, counterattacks and positional play.
5. **Does the new combat remain readable and playable under latency?** Telegraphs, reaction windows and manual follow-up inputs must be legible and reliable.

The lab is the first validation environment. Nothing reaches the world until the new rules pass their lab checkpoint.

## 2. Decisions

The spec separates three kinds of content: **owner-approved intent** (§2.1, changed only by the owner), **accepted recommendations** (the resolutions in §8.1, which the owner accepted on 2026-11-29) and **configurable initial hypotheses** (every number, in §3 and §6, which the lab validates and may change).

### 2.1 Owner-approved design intent

Approved in the design round (2026-11-28) and in the owner's review of this spec (2026-11-29):

| Topic | Decision |
|---|---|
| Triangle's identity | **Arcane duelist:** a demanding, high-skill DNA with strong defensive reactions and high offensive rewards. It converts precise defense into a powerful offense |
| Riposte after parry | **Manual:** a successful parry opens a short window; the player must tap Space again to execute the Riposte. A parry never executes the Riposte by itself |
| Melee parry reward | A successful melee parry enables a high-damage melee counterattack (the **melee Riposte**, 2.5× the triangle's basic melee damage in the initial hypothesis) |
| Projectile parry reward | A successful projectile parry captures the original projectile; a second Space tap launches it back toward its source. It is a deliberate redirection, not an automatic reflection on the parry |
| Captured projectile | Preserve the original projectile's properties (damage, owner/source, speed, range, kind) and apply configurable multipliers on the return |
| Riposte and Shadow Step | A successful Riposte that hits may open a Shadow Step opportunity against its target |
| Shadow Step and basic attacks | A successful basic melee hit may also open a Shadow Step opportunity; it is not exclusive to parries |
| Back attacks | An attack from behind deals **2× damage**, as a **global** combat rule for every DNA, not a triangle-only bonus |
| Combo identity | Parry → Riposte → Shadow Step → Backstab is an intended high-skill sequence, and it may be lethal in a 1v1 matchup. It is a possibility, **not a guaranteed outcome**: damage and timing stay configurable and are validated in the lab |
| Guard | Remains a **sustained defense**. Holding Space activates Guard; a quick tap is used for Parry during the reaction window |
| Perfect Parry | A successful Parry inside a narrower timing window is a **Perfect Parry**. It has **distinct, immediate visual feedback** in the client. It has no additional gameplay reward unless playtesting shows the need and the owner decides it |
| AI | Triangle AI recognizes eligible telegraphs, faces the attacker, attempts Parry and uses Riposte and Shadow Step opportunities. Its reaction timing depends on difficulty and never grants guaranteed perfect timing |

### 2.2 Resolved details

The open questions of the first draft (§8.1) are resolved by the owner's accepted recommendations. Their behavior is written into §5 and is not repeated here.

## 3. Design proposals and initial hypotheses

Status: **Approved** items come from §2; **Hypothesis** items are configurable starting values for the lab.

| # | Item | Status | Behavior |
|---|---|---|---|
| P1 | Triangle basic attack | Hypothesis (reach and damage) | A directional melee attack on the first enemy in the cell in front, reach 1 cell, replacing the current basic projectile only when the melee path passes F1 (§5.1, §8.2 C2) |
| P2 | Contextual Space input | Approved (B-45) | A tap performs the most specific available action: Riposte, then Parry when an attack is in its reaction window, otherwise the basic attack |
| P3 | Parry windows | Hypothesis (values); semantics Approved | Ordinary window 200 ms (4 ticks) before impact; Perfect window 100 ms (2 ticks) before impact (§5.0) |
| P4 | Melee telegraph | Hypothesis (450 ms) | A visible wind-up of 450 ms (9 ticks) before a melee attack resolves; the Parry window is its last 200 ms |
| P5 | Projectile Riposte | Hypothesis (multipliers) | Re-launch of the captured projectile with 2× damage, speed and range |
| P6 | Shadow Step input | Accepted recommendation | The existing directional double-tap dodge; when a valid Shadow Step opportunity exists and the dash points toward its target, it resolves as Shadow Step |
| P7 | Shadow Step destination | Accepted recommendation | The valid cell immediately behind the target, facing the target's facing (§5.6) |
| P8 | Backstab geometry | Accepted recommendation | The attack comes from behind when its travel direction equals the target's facing (§5.0, §5.7) |
| P9 | Global backstab multiplier | Approved (2×); value is a hypothesis | Exactly 2× damage for attacks from behind, every DNA |
| P10 | Lab-first rollout | Accepted recommendation | All new mechanics and tunable values sit behind params and are off in the world's defaults until the lab passes them |

## 4. Scope

### In

- **`@geometrix/battle`:** triangle's melee basic attack; parry state and timing; melee attack telegraph and wind-up; captured projectile state; manual melee and projectile Ripostes; Riposte windows; Shadow Step opportunity and resolution; global backstab damage calculation.
- **Params:** independent switches and tunable values for the new triangle mechanics, timing windows, damage and projectile multipliers.
- **Commands and validation:** represent parry and Riposte through the existing participant command vocabulary; validate timing and opportunity on the authoritative battle simulation.
- **Events and view:** attack wind-up, parry success and perfect parry, captured projectile, Riposte, Shadow Step, backstab and resulting damage must be observable in the lab.
- **Gambits:** enough support for automated participants to use the new triangle mechanics in auto-resolve, in F5 and only if the lab validates their decision rules.
- **Lab:** expose switches and params, show the new combat states and provide repeatable scenarios for timing, positioning and matchups.
- **World client:** only the controls, visuals and protocol changes required to use mechanics that passed the lab checkpoint.
- **GDD:** record the accepted combat rules in GDD 06 and the agreed AI behavior in GDD 07.

### Out

- A new DNA or a redesign of square and circle.
- A new weapon, mana or energy system.
- A second active skill slot or progression tree.
- A general-purpose combo system.
- Mouse aiming or free-direction movement.
- Changes to the world simulation or battle/world contract.
- Client prediction (ADR-0009, deferred to P).
- Final global balance work owned by slice R.
- Removing the existing lance (K D22). Its relation to the new melee basic is settled in §8.2 C2.

## 5. Behavior

Format: *When [trigger], the system shall [response].* Items marked "(F1)", "(F2)", and so on, are the phase where they are first validated; the phases are in [plan](plan.md) §9.

### 5.0 Conventions

- **Ticks:** the battle ticks every 50 ms (20 ticks/s). All windows are whole ticks, and they are **half-open**: an opportunity opened at tick `o` with duration `N` ticks is live for ticks `o ≤ t < o + N` and expires at tick `o + N`. Expiry is evaluated before any input of tick `o + N` is read.
- **Impact tick:** a melee attack starts its telegraph at tick `S` and resolves at impact tick `T = S + 9` (450 ms). Its Parry windows are the ticks `[T − 4, T)` for an ordinary Parry and `[T − 2, T)` for a Perfect Parry. A Space press at tick `T` is too late: the hit resolves first in the tick (as today, lab P3).
- **Travel direction and facing:** every hit has a travel direction `d` (for melee: from the attacker's cell into the target's cell; for a projectile or a fan lane: the direction it moves). Each target has a facing `f`. With `dot = d · f` on the four cardinal directions:
  - `dot < 0`: the attack comes from the **front** (it travels against the facing);
  - `dot = 0`: a **side** attack;
  - `dot > 0`: the attack comes from **behind**.

  Side attacks are excluded from Backstab; a Parry requires a front attack.

### 5.1 Triangle basic attack

- **B-1** A Triangle basic attack shall be a directional melee attack against the first enemy in the valid cell in front, reach 1 cell (F1).
- **B-2** The attack shall respect the grid's four cardinal directions, collision rules and one-creep-per-cell rule.
- **B-3** The basic attack shall have moderate damage, lower than a successful Riposte. Its damage and cooldown shall be configurable.
- **B-4** The basic attack shall not cause a micro-stun in the first experiment unless a later lab result justifies it.
- **B-5** The current projectile basic attack shall remain available behind a comparison switch, to measure the effect of changing the triangle's attack type.

### 5.2 Melee telegraph

- **B-6** A melee attack shall have a visible wind-up state of 450 ms (9 ticks) before its hit resolves (F1). Only the Triangle's melee attacks telegraph in F1; the other DNAs keep their current instant melee (open question U1, §8.3).
- **B-7** The wind-up shall communicate the attacker's intended direction and the impact tick (its countdown), and it shall be visible in the battle screen and the lab.
- **B-8** While the wind-up runs, the attacker is **frozen**: it does not move, turn or start another action. A micro-stun or the attacker's death cancels the attack. The target may still leave the cell with its dodge; the attack then resolves against the cell and misses if it is empty (U7, §8.3).
- **B-9** The attack resolves at its impact tick against the cell it was aimed at: an enemy there takes the hit unless the Parry rules (§5.3) apply; an empty cell or a rock is a miss.
- **B-10** The wind-up and impact shall be deterministic and represented in the battle event log, so every client sees the same attack and timing.

### 5.3 Parry

- **B-11** A Space press during the ordinary Parry window of an eligible incoming attack shall attempt a Parry instead of a basic attack. A press in the Perfect window is a Perfect Parry.
- **B-12** An eligible melee attack is one that comes from the Triangle's front (`dot < 0`) while the Triangle faces the attacker at the press tick. A successful melee Parry prevents the hit and opens a melee Riposte opportunity against the attacker (§5.4).
- **B-13** An eligible projectile is a **basic projectile** (not a fan lane), the same class the guard reflects today, arriving from the Triangle's front. A successful projectile Parry captures it for a projectile Riposte (§5.5). Fan lanes are not capturable (OQ2 A; the code's reflection already excludes fans).
- **B-14** A Parry shall not execute the Riposte. The player must press Space again during the Riposte opportunity.
- **B-15** A failed Parry shall not grant a Riposte. An attack outside its window, or from the side or rear, has no Parry window and a press there is the basic attack.
- **B-16** A Parry window shall expire at its tick boundary (§5.0). Parry opportunities are not bankable or stackable: a window belongs to one incoming attack.
- **B-17** Parry eligibility, direction and eligible projectile classes are explicit rules; the windows are params.
- **B-17a** A Perfect Parry emits its own event (`perfectParry`), and the view shows an immediate cue distinct from the ordinary Parry; the cue does not rely on colour alone (plan §7).
- **B-17b** Parry is decided by the press tick (§5.8). A press inside a window is a Parry attempt even while Guard is active (OQ3 A).

### 5.4 Melee Riposte

- **B-18** A successful melee Parry at tick `P` shall open a Riposte opportunity against the attacker, live for `[P, P + 20)` ticks (1 000 ms, a hypothesis).
- **B-19** A Space press while the opportunity is live shall execute a melee counterattack against the parried attacker, if the attacker is still a valid target (B-22). The damage is `kits.riposte.meleeDamagePermille` of the Triangle's basic melee damage (2.5× initially).
- **B-20** The Melee Riposte shall deal substantially more damage than the basic attack (by the params above).
- **B-21** The Riposte consumes its opportunity once, whether it hits or is rejected. It is never repeatable from one Parry.
- **B-22** Target validity (OQ5 A): at execution the attacker must still be in the Triangle's melee reach (the cell in front, reach 1) and must be an enemy. Otherwise the opportunity is discarded without effect, and the press is evaluated as the next action of the contextual input (§5.8). A Riposte opportunity expires silently at its end tick.
- **B-22a** A Riposte that hits its target may open a Shadow Step opportunity (B-31).

### 5.5 Projectile Riposte

- **B-23** A successful projectile Parry shall capture the projectile and retain its properties: damage, owner and source identity, speed, full range and kind (the shot already carries its shooter's speed and range).
- **B-24** A Space press during the resulting Riposte opportunity, `[P, P + 20)` ticks, shall launch the captured projectile back.
- **B-25** The relaunch shall transfer ownership and side attribution to the Triangle, so damage dealt by the returning projectile is credited to it.
- **B-26** The returned projectile's damage, speed and range are the captured values multiplied by `kits.riposte.projectileDamagePermille`, `…SpeedPermille` and `…RangePermille` (2×, 2×, 2×, hypotheses).
- **B-27** The captured projectile shall not hit the Triangle while held.
- **B-28** A captured projectile is consumed when launched or when its opportunity expires. It is never duplicated.
- **B-29** The return direction is the reversed incoming direction (OQ6, §8.1 and §8.3 U6). The returned projectile moves cell by cell under the arena's existing projectile rules and hits the first enemy on its line. It never bypasses rocks or the boundary.

### 5.6 Shadow Step

- **B-30** A successful Triangle basic melee hit shall open a Shadow Step opportunity against the target it hit, live for 1 000 ms (20 ticks).
- **B-31** A successful Riposte that hits its target shall also open a Shadow Step opportunity against that target (B-22a).
- **B-32** An opportunity identifies one target. A newer valid opportunity replaces an older one (B-50). Opportunities are not stacked.
- **B-33** A directional double-tap whose direction points from the Triangle toward its opportunity's target, with the target within `kits.shadowStep.rangeCells` (2) along that direction and alive, shall attempt a Shadow Step instead of a normal dash. Any other dodge is a normal dodge.
- **B-34** A successful Shadow Step places the Triangle at the destination cell `D = target cell − target facing` (the cell immediately behind the target), with facing equal to the target's facing, so it faces the target's back. If the Triangle already stands on `D`, the step only turns it.
- **B-35** Destination validity: `D` must be inside the arena, not a rock, and not occupied by another creep (the Triangle's own cell is allowed). The path between the Triangle and `D` must be free of rocks and arena boundaries; the target's own cell is passed through, other creatures block the path (§8.2 C6).
- **B-36** If the target, the destination or the path is invalid, the fallback is a **normal dodge** in the pressed direction (OQ8 A). The Triangle never teleports into an occupied or invalid cell.
- **B-37** A successful Shadow Step consumes its opportunity. A fallback does not: the opportunity stays until it expires (U3 notes the cooldown).
- **B-38** Shadow Step does not grant the normal dodge's untouchable frames (OQ9 A). The dodge's invulnerability is unchanged for normal dodges.

### 5.7 Backstab and critical damage

- **B-39** A hit whose travel direction matches the target's facing (`dot > 0`, §5.0) shall deal 2× its damage (`backstab.damagePermille` = 2000, a hypothesis).
- **B-40** Backstab shall be a global combat rule and apply to every DNA, melee and projectile, including fan lanes and Ripostes.
- **B-41** The target's facing at the moment the hit resolves shall decide whether it comes from behind (OQ11).
- **B-42** The backstab multiplier shall apply once per hit, as the last step of that hit's damage, and never twice. It is not a random critical: it is positional and deterministic (§8.2 C7). Its stacking with the Riposte multiplier and the charge is an open detail (U2, §8.3).
- **B-43** The damage event and the lab view shall mark a backstab, so it is distinguishable from a normal hit.

### 5.8 Input and state interaction

- **B-44** Space remains the shared kit key. This slice shall not add a dedicated Parry or Riposte key.
- **B-45** A tap resolves contextually, in this order: a live Riposte opportunity whose target is valid; then a Parry (a press inside an eligible window); then the basic attack.
- **B-46** A press starts Guard only if it is not a Parry attempt and it is held past the tap threshold (`kits.tapMs`, 150 ms). A press that is a Parry attempt is not a Guard press.
- **B-47** The existing directional double-tap remains the dodge input; a valid Shadow Step opportunity may change its outcome (B-33).
- **B-48** The battle simulation, not the client, decides whether a Parry, Riposte or Shadow Step is valid. The client may display anticipation and feedback but shall not award a successful action on its own.
- **B-49** **Press-time resolution:** a Parry is decided by the tick at which Space is pressed, so it is never late because the 150 ms tap threshold has not yet elapsed. This replaces the release-time tap classification for presses inside a window (§8.2 C4, U5).
- **B-50** **One opportunity slot:** each participant holds at most one live Riposte or Shadow Step opportunity. A newer valid opportunity replaces the older one; an expired one is discarded. Parry windows are per incoming attack and are not in the slot. No existing repository convention for opportunity slots was found (K's dodge and bar are different state), so this rule is the spec's choice.

### 5.9 AI and gambits (F5 only)

- **B-51** Triangle gambits shall recognize an eligible telegraph, face the attacker and attempt Parry. They shall use Riposte and Shadow Step when the opportunity is live and its target and destination are valid.
- **B-52** The AI attempts a Parry at `telegraph start + reaction time`, the reaction time being the difficulty's existing decision time with its jitter (`ai.easy/normal/hard`, currently 600 ± 250, 250 ± 100, 100 ± 50 ms). The attempt succeeds only if that tick is inside the window: **no AI attempt is guaranteed perfect**.
- **B-53** The AI sees only what a human sees: the telegraph, the facing and the opportunity. It has no hidden information or timing advantage.
- **B-54** AI rules are tunable independently from the human rules; a weak first implementation shall not silently change the mechanics. The Parry and Riposte decisions are validated in the lab before they enter auto-resolve (OQ14 A).

### 5.10 Versions and determinism

- **B-55** Any state, command, event or resolution change that can make an existing battle log produce a different result shall bump `BATTLE_VERSION`.
- **B-56** Any new command or frame field crossing the battle protocol boundary shall bump `PROTOCOL_VERSION`.
- **B-57** The new mechanics shall remain deterministic for the same battle state, commands and RNG state. Timing, parry validation, Shadow Step destination and backstab calculation shall not consume battle RNG (the AI's existing difficulty jitter, B-52, is the only exception and it already uses the RNG).

## 6. Initial parameters

All values below are experimental starting points, not approved balance values. Names are illustrative until aligned with the existing params schema (§8.2 C3): the repository groups abilities under `kits.<ability>` with an `enabled` switch (K D21), and the global backstab rule is a top-level block.

| Parameter | Initial hypothesis | Notes |
|---|---:|---|
| `triangle.melee.enabled` | `0` | Melee basic switch (B-1); may be the `kits.lance` path (§8.2 C2) |
| `triangle.melee.reachCells` | `1` | Basic melee reach |
| `triangle.melee.damagePermille` | `1000` | Basic melee damage, of `dna.triangle.damage` |
| `triangle.telegraphMs` | `450` | Wind-up before a melee attack resolves (9 ticks) |
| `kits.parry.enabled` | `0` | Parry switch |
| `kits.parry.windowMs` | `200` | Ordinary Parry window (4 ticks before impact) |
| `kits.parry.perfectWindowMs` | `100` | Perfect Parry window (2 ticks before impact); must be ≤ `windowMs` |
| `kits.riposte.enabled` | `0` | Riposte switch |
| `kits.riposte.windowMs` | `1000` | Time to perform the second Space tap (20 ticks) |
| `kits.riposte.meleeDamagePermille` | `2500` | 2.5× the Triangle's basic melee damage |
| `kits.riposte.projectileDamagePermille` | `2000` | 2× captured projectile damage |
| `kits.riposte.projectileSpeedPermille` | `2000` | 2× captured speed |
| `kits.riposte.projectileRangePermille` | `2000` | 2× captured range |
| `kits.shadowStep.enabled` | `0` | Shadow Step switch |
| `kits.shadowStep.windowMs` | `1000` | Opportunity duration (20 ticks) |
| `kits.shadowStep.rangeCells` | `2` | Maximum distance from the Triangle to the target along the dash |
| `backstab.enabled` | `0` | Global backstab switch (OQ15: isolated first, then combined) |
| `backstab.damagePermille` | `2000` | Global 2× damage from behind |

Every duration is a whole number of ticks (multiples of 50 ms). `checkConsistency` validates `perfectWindowMs ≤ windowMs`, and the windows are non-negative.

## 7. Validation

The lab checkpoint shall answer:

1. **Basic combat:** Is the Triangle's melee basic attack usable and readable on the grid?
2. **Melee Parry:** Can a human understand the telegraph and consistently parry at the intended reaction window?
3. **Projectile Parry:** Can a human read projectile travel and time a Parry without making ranged attacks irrelevant?
4. **Manual Riposte:** Does requiring a second Space tap create a satisfying execution decision rather than input friction?
5. **Projectile counter:** Does returning the original projectile feel powerful without making Circle unable to play?
6. **Shadow Step:** Does the target-specific teleport work predictably in open space, near walls, near the arena edge and when the target moves?
7. **Backstab:** Does the global 2× rule reward flanking without making every encounter depend on facing exploits?
8. **Combo ceiling:** Can the full Parry → Riposte → Shadow Step → Backstab sequence defeat a Circle in 1v1, and is the execution demanding enough to justify that result?
9. **Outnumbered play:** Can a skilled Triangle create credible opportunities in 1v2 and 1v3 without becoming dominant in AI-vs-AI matchups?
10. **Latency:** Does the timing remain playable at the latency bands already tested by the battle lab? Measure input-to-server delay separately from the configured reaction window.
11. **AI parity:** Can gambits use the mechanics credibly without perfect reaction or privileged information?
12. **Regression:** Do K1-passed mechanics remain valid, especially frontal Guard against melee, projectile reflection, dodge and the Square's charged strike breaking Guard?

Validation should include human-controlled trials and seeded AI sweeps. The 1v1 combo being lethal is an intended possibility, not by itself a pass criterion; execution reliability, counterplay and matchup impact determine whether it is healthy.

## 8. Open questions and decisions

### 8.1 Resolved open questions

The owner accepted these recommendations (2026-11-29). They are binding for the implementation and are written into §5. Changing one needs the owner.

| # | Question | Resolution | Where |
|---|---|---|---|
| OQ1 | Parry direction | **Frontal attacks only.** The Triangle must face the incoming attack | B-12, §5.0 |
| OQ2 | Projectile eligibility | **Basic projectiles only**, the class the guard already reflects; fan lanes are not captured | B-13 |
| OQ3 | Guard vs Parry | **A.** A tap in the window performs Parry even while Guard is active; holding Space is Guard | B-11, B-46, B-49 |
| OQ4 | Melee telegraph | **450 ms** (9 ticks), configurable | B-6, §6 |
| OQ5 | Riposte target validity | **A.** The attacker must still be in melee reach and an enemy at execution | B-22 |
| OQ6 | Projectile Riposte direction | Toward the source. The implementation uses the **reversed incoming direction**, since projectiles move on straight grid lines (§8.3 U6) | B-29 |
| OQ7 | Shadow Step trigger | Every successful Triangle basic melee hit, and every Riposte hit | B-30, B-31 |
| OQ8 | Shadow Step blocked destination | **A.** Reject the Shadow Step and perform the normal dodge; the opportunity is not consumed | B-36, B-37 |
| OQ9 | Shadow Step protection | **A.** No untouchable frames | B-38 |
| OQ10 | Backstab geometry | The **rear half-plane**: the travel direction matches the target's facing; side attacks are excluded; diagonals need no separate case on the grid | §5.0, B-39 |
| OQ11 | Backstab facing | The target's facing **at hit resolution** | B-41 |
| OQ12 | Riposte damage | **2.5×** the basic melee damage, configurable | B-19, §6 |
| OQ13 | Multiple opportunities | One live Riposte or Shadow Step per participant; the newest valid one replaces the old | B-32, B-50 |
| OQ14 | AI Parry | Human mechanics first; AI behavior enters in F5, after timing and telegraph are stable | B-51, B-54 |
| OQ15 | Backstab rollout | **Separate switch** and an isolated baseline first, then the combined experiment | §6, F5 |

### 8.2 Conflicts in the repository and the closest safe behavior

These were found when the decisions were applied. Each keeps the closest safe behavior; none changes an owner decision.

| # | Conflict | Closest safe behavior |
|---|---|---|
| C1 | **Slice order.** The owner's proposal (§9) is K+ before P. [ROADMAP](../../ROADMAP.md) does not list this slice, and [CLAUDE.md](../../../CLAUDE.md) says the next steps are R, E-min, then P. | The slice stays proposed. The owner places it in the ROADMAP; this spec does not edit the ROADMAP |
| C2 | **The lance (K D22).** `kits.lance` is already a 2-cell instant melee blow on the Triangle's basic slot, off by default. A 1-cell melee basic would duplicate it. | The melee basic is built on the lance's melee path with its own reach parameter, and `kits.lance` stays unchanged for the K comparison. Whether to merge them is decided in F1 (U4) |
| C3 | **Parameter names.** The plan uses `triangle.*` names; the repository groups kits as `kits.<ability>` with `enabled` (K D21). | Use the `kits.*` layout for abilities and a top-level `backstab` block for the global rule. The names in §6 are confirmed in F1 |
| C4 | **Tap/hold decision.** P3 (first draft) said Parry is independent of the 150 ms tap threshold, but the code classifies a tap at release (`kits.tapMs`). A Parry decided at release can be late. | Press-time resolution for presses inside a window (B-49); the release rule is unchanged elsewhere |
| C5 | **Riposte window.** The first draft used 500 ms in some places and 1 000 ms in the plan. | 1 000 ms (20 ticks) per the accepted recommendation; the 500 ms values are obsolete |
| C6 | **Shadow Step and occupied cells.** B-35 (first draft) forbids passing through occupied cells, but the target sits on the path to its back whenever the Triangle dashes toward it. | The target's cell is passed through; other creatures and rocks block the path (B-35) |
| C7 | **"Critical hits?" (GDD 06, Open questions).** That question concerns a random extra damage, not in M2. Backstab is a positional, deterministic 2×. | The random critical stays open in GDD 06. Backstab is recorded as a separate positional rule |
| C8 | **Guard and frontal melee.** K1 made the guard block frontal melee, which the Parry rule builds on. | No conflict: a held guard blocks a frontal melee blow, and a tap in the window parries it instead (OQ3 A) |
| C9 | **Projectile eligibility.** The code reflects only non-fan shots (`!projectile.fan`, `reflectPermille`). | Matches OQ2 A. No open compatibility question |

### 8.3 Unresolved implementation and game details

These have no owner decision yet, and the repository does not settle them. Each has a default that the phase named in its row can change, with evidence.

| # | Detail | Default | Decided in |
|---|---|---|---|
| U1 | **Do the other DNAs' melee attacks telegraph and can they be parried?** The square's strike is instant today. Changing it changes the square, which the spec keeps as is. | No: only the Triangle's melee basic telegraphs. The owner's decision is needed before parry rules apply to squares | Owner, before F2 |
| U2 | **Backstab and other per-hit multipliers in one hit** (riposte, charge). | Multiplicative, applied once per hit, last | F5 (test) |
| U3 | **Does a successful Shadow Step start the dodge cooldown?** | Yes, so it keeps the dash's rhythm | F4 |
| U4 | **Melee basic and `kits.lance`:** one path with two reaches, or two paths. | One path with its own reach parameter; `kits.lance` unchanged (C2) | F1 |
| U5 | **Press-time vs release-time** Parry, beyond the window. | Press-time, inside the window (B-49) | F2 (lab) |
| U6 | **Riposte direction when the source has moved off the line.** | The reversed incoming direction, always (OQ6 with the grid's straight lines) | F3 |
| U7 | **Telegraph freeze.** Whether the attacker is frozen during the wind-up, and whether the target's dodge can leave the cell. | Frozen attacker; the target can dodge out (B-8) | F1 (lab) |

## 9. Dependencies and sequence

This slice follows K's K1 checkpoint. It must not absorb G's formations work or R's final balance pass. Where it sits in the ROADMAP is open (§8.2 C1).

Proposed sequence:

1. **K passes:** use the K1-passed kits as the baseline.
2. **K+ design and lab:** validate Triangle's basic melee attack, telegraph, Parry and Guard interaction first.
3. **K+ combo experiments:** add manual Riposte, projectile redirection, Shadow Step and global backstab as independently switchable mechanics.
4. **K+ AI and matchup validation:** only after human mechanics are stable, teach gambits and run matchup sweeps.
5. **R final balance pass:** measure the final kit values after K+ changes have merged.
6. **G and P:** formations and friends' playtest follow the ROADMAP dependencies.

The scope must be cut rather than allowing K+ to delay P indefinitely. If necessary, the first checkpoint can validate the Triangle's base combat and Parry, while Shadow Step and global backstab remain independently switchable experiments.

## 10. Approval

**Owner-approved:** the design intent in §2.1, as recorded by the owner in the 2026-11-28 design round and the 2026-11-29 review.  
**Accepted recommendations:** the resolutions in §8.1 (2026-11-29). They are binding for the implementation.  
**Hypotheses:** every number in §3 and §6, configurable and validated in the lab.  
**Still open:** the items in §8.2 (C1 is the owner's to place) and §8.3 (U1 is the owner's before F2).

This document and its plan and tasks are a draft for the owner's approval. No implementation begins until the owner approves them.
