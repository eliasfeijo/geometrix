# M2 plan — The Arcane Duelist

**Status:** Approved by the owner 2026-12-01 (reconciled the same day with the owner's decisions, spec §2.2) ·
**Date:** 2026-11-29
**Spec:** [spec.md](spec.md) · **Tasks:** [tasks.md](tasks.md)

Every number is a hypothesis (spec §6). The behavior and its IDs (B-n) are in the spec's §5; this plan says where each
thing lives in the code and in what order it is built.

## 1. What changes

| Today (K, `BATTLE_VERSION` 7) | In this slice |
|---|---|
| The triangle shoots (`dna.triangle` speed 10, range 4) | A melee basic by the same DNA data (speed 0, range 1) |
| Melee blows are instant (`attack`, stage 3b) | A per-DNA wind-up, `dna.<d>.windupMs`; 0 is today's blow |
| The guard blocks and reflects shots only (`moveProjectiles`) | It also blocks frontal melee below the break threshold (K1's change 2) |
| A tap is classified at release (`stepKits`, `kits.tapMs`) | Unchanged, plus a press edge that registers one Parry attempt |
| No counterattack | Melee and projectile Ripostes in one opportunity slot |
| The dodge is the only dash | The Shadow Step through the same `dodge` command, without its invulnerability |
| No positional damage | The global backstab in `applyHits` |

## 2. Where each thing lives

```text
params/battle.json, packages/battle/test/params.json   every new leaf, every switch off
packages/battle/src/
  params.ts     dna.<d>.windupMs; kits.parry, kits.riposte, kits.shadowStep; backstab; checkConsistency
  state.ts      Kit fields (§4); Projectile.riposted; BATTLE_VERSION
  kits.ts       the press edge and its classification (stage 3a); the opportunity's expiry
  combat.ts     the wind-up (start, impact), Parry and guard at the impact, the Ripostes, capture in
                moveProjectiles, backstab and the Shadow Step grant in applyHits
  commands.ts   face refused while winding up; dodge → Shadow Step or dash, the wind-up cancelled
  movement.ts   turnToIntent and moveParticipants skip a winding-up participant (as a guarding one)
  events.ts     windup, windupCancelled, blocked (melee), parried, perfectParry, captured, riposte,
                shadowStep, hit.backstab
  view.ts       wind-ups, the opportunity, the attempt state the triangle's own screen needs
  mind.ts, actions.ts, gambits.ts, presets.ts   F5: parry/riposte/shadowStep, wind-up cells as danger
packages/protocol/src/  the frame's new fields (the participant's kit is sent by value), PROTOCOL_VERSION
apps/client/src/battle/  arena-view, kit-signs, kit-panel, events-list, labels: the drawing
apps/client/src/lab/     switches and params, scenarios
apps/cli/src/            battle sweep / junction matrix: the new uses and outcomes; kit-uses.ts
```

## 3. Parameters

The spec's §6 table is the list. Notes for the implementation:

- `windupMs` is a leaf of the `dna` block (`nonNegative`), so the square's experiment and the triangle's value are the
  same mechanism; `checkConsistency` adds it to the tick-multiple list.
- The triangle's melee basic is a change of `dna.triangle` values, not new params; the comparison runs with
  `--set dna.triangle.projectileCellsPerSecond=10 --set dna.triangle.range=4` (or the lab's param file).
- `kits.parry`, `kits.riposte`, `kits.shadowStep` join `checkKits`' `enabled` check; `riposte` requires `parry`,
  `shadowStep` requires `dodge`; `perfectWindowMs ≤ windowMs`.
- `backstab` is a top-level block (a global rule, not a kit).
- No parameter for the AI cap until F5 measures the need (spec B-52).
- F5's straight charge (spec R25, §5.11) adds `kits.strike.straight`, `straightSpeedPermille`, `straightRampMs` and
  `gambits.chargeMinCells`, and a locked direction on the kit (`Kit.chargeDir`), read by stage 3's turn and stage 4's
  walk; the AI's rules are in `actions.ts`.

## 4. State

New fields, JSON only, initial values in `setup.ts`:

- `Kit.windup: { id, dir, impactTick, damage, stunTicks, breakGuard } | null` — fixed at the start (B-7); `id` from
  `nextId`. The strike's values come from `blow()` with the bar released that tick (`kit.released` lives one tick).
- `Kit.attempts: { threat: number, live: boolean, perfect: boolean }[]` — by threat id, ordered; an entry leaves when
  its threat resolves, is cancelled or leaves the arena.
- `Kit.opportunity: { kind: "melee" | "projectile" | "shadowStep", target?: number, shot?: {…the captured fields},
  expiresTick } | null` — the one slot (B-50).
- `Kit.pressedNow: boolean` (or an equivalent per-tick mark) — the press edge of this tick, cleared at the next
  stage 3a; the `attackOnce` handler sets it when Space is up (`pressed` 0), the 0 → 1 step of `pressed` sets it
  otherwise.
- `Projectile.riposted: boolean` — a returned shot (B-29a).

The `participants` and `projectiles` arrays stay ordered by id; the battle's serialized shape changes, so
`BATTLE_VERSION` takes the next free number at the merge.

## 5. Tick pipeline

The order of `step.ts` stays; what each stage gains:

| Stage | Gains |
|---|---|
| start | `endDashes`; opportunities with `expiresTick ≤ tick` are discarded (a captured shot with them) |
| 1 commands | `attackOnce` marks the press edge; `face` refused while winding up; `dodge`: cancels a wind-up, then the Shadow Step (placement, facing, intent cleared, the dodge's cooldown, no `dash`) or `startDash` (which also ends a Shadow Step opportunity) |
| 2 gambits | unchanged (F5 adds actions) |
| 3 turn | skips a winding-up participant |
| 3a kits | the press edge: a valid Riposte opportunity → mark the Riposte for 3b; else select the threat (B-12, B-13) and record the attempt (a live one also sets `spent`, so the release fires nothing); the existing hold and release otherwise |
| 3b attack | in id order: a marked Riposte (melee hit, or relaunch); a wind-up whose `impactTick` is now → Parry, guard, hit (B-9, B-17f); a parried defender's own wind-up is cancelled; a new attack starts a wind-up (or lands at once with 0) |
| 4 movement | winding-up participants do not walk (points fill as standing); `chargeStrike` checks the guard (B-17d, B-17e) |
| 5 projectiles | at a body: a live attempt → capture (frontal at that moment); else the guard (unchanged); else the hit |
| 6 damage | per hit: backstab (`dir` vs the target's facing), then `min(damage, hp)`; a triangle basic melee or Riposte hit that dealt damage on a survivor, with the dodge ready → Shadow Step opportunity; stun cancels the target's wind-up; deaths remove wind-ups and attempts with their owners |

`Hit` gains `dir` (the travel direction, spec §5.0) and a `kind` for the Shadow Step grant (basic melee or Riposte).

## 6. AI and presets (F5)

- An action `parry`: when an eligible threat is in its window at a decision, press (`attackOnce`); placed above the
  attacking rules in the triangle's presets so the AI's taps do not burn its attempts (B-51).
- `riposte` when the slot holds a valid Riposte; `shadowStep` (a `dodge` toward the target) when the slot holds a
  valid one, weighed against keeping the dodge.
- `dangerCells` (`mind.ts`) gains the cells a wind-up threatens, for every DNA (B-54).
- Reaction is the existing cadence (`ai.ts` `reactionTicks`). The sweep reports Parry rates per difficulty; a cap
  (`ai.<level>.parryPermille`, RNG) is proposed to the owner only if hard parries nearly everything.

## 7. Client

The wind-up (direction, threatened cells, countdown to `impactTick`), the guard's melee block, Parry and Perfect Parry
(a distinct shape or motion, not colour only), the captured shot held, the Riposte window, the Shadow Step and the
backstab mark. The client never decides an outcome; anticipation drawn by RTT is not added before the latency
measurements (spec R15).

## 8. Validation

- **Unit tests** (`packages/battle/test/`, text arenas): the cases listed in each phase of the tasks.
- **Fixtures:** the kits-off fixture (`apps/cli/test/kits-off.test.ts`) unchanged; a "K+ off" reading (every new
  switch off, `windupMs` 0, the triangle's old values) equal to today's results on the `battle verify` seeds, recorded
  in F1 before the battle changes.
- **Harness:** `geo battle verify`; `battle sweep` and `junction matrix` with `--set` for the square's wind-up and the
  backstab, the triangle melee against the shot, and the fleeing battles; the uses counters.
- **Lab:** human sessions at 0, 100 and 200 ms RTT with jitter (spec §7.10).

## 9. Phases

| Phase | Scope | Checkpoint |
|---|---|---|
| F0 | Spec, plan, tasks | The owner approves the documents |
| F1 | Params; the generic wind-up (rooted, cancellations, events, view, lab drawing); the triangle's melee basic by data; the "K+ off" fixture | — |
| F2 | The guard against frontal melee (K1's change 2); the press edge; Parry and Perfect Parry with the attempt rules; the square's wind-up playable in the lab | **AD1** (owner, lab): the wind-up and the Parry readable at 0, 100 and 200 ms; the triangle's wind-up value |
| F3 | Melee Riposte (immediate) and projectile Riposte (capture, return, no recapture); the slot; the Parry's cues (AD1: a stronger ordinary parry, a sign for a wasted press) | — |
| F4 | Shadow Step; global backstab | **AD2** (owner, lab): the full combo against a square and a triangle |
| F4b | AD2's rule changes (spec R19–R24), on F4's branch, merged with it | **AD2b** (owner, lab): the teleport and the root |
| F5 | AI and presets; harness counters; sweeps and matrix (the square's wind-up on/off, backstab alone and combined, fleeing) | **AD3** (owner): the AI's use; **the square's wind-up decided** (R2) |
| F6 | Protocol, world battle screen, `params/battle.json` with what passed, PLAYTEST script, `geo net`, soak, docs | **AD4** (owner, world battle); K+ closes |

A phase whose exit fails stops; the finding goes to the owner before the scope changes.

### 9.1 F4b, the changes from AD2 (owner, 2026-12-01; spec R19–R24)

- **R19, input:** stage 1 keeps a release that comes before a press in the same tick (a mark on the kit, read by
  stage 3a before the press), so the release's tap and the new press both count; the Parry's attempt rules are
  unchanged.
- **R22, the Shadow Step:** opened in stage 6 by any hit of the triangle (a reflected shot gains a `Hit.kind`);
  `shadowStepCell` loses the range and the path, checks the dodge's direction against the target's, and picks the
  rear cell, else a side cell (the nearer, then a fixed order), facing the target. Stage 1 as today (the `dodge`
  command), no `kit.dash`; with no cell, `startDash`.
- **R23, the root:** `kits.shadowStep.rootMs`; a field on the target's kit (ticks left), read by stage 4's walk only;
  the turn in stage 3 and the dodge stay.
- **R24 and R21, simultaneous impacts:** stage 6 already applies all the tick's hits together. In stage 3b a Parry or
  a Riposte cancels only a wind-up of the triangle's whose impact is after this tick (R9 otherwise unchanged).
- **R20:** the lance off in the lab's "all on", a deprecated mark at its param and code; its code removed in F6.
- `BATTLE_VERSION` stays 11 while F4 is unmerged; a log recorded with the new rules on gives another result than F4's.

## 10. Running next to other slices

- **R:** its F8 runs after K+ in `main`, split (owner, 2026-12-01): **F8a** the battle follow-ups of K1 (the dodge as
  an attacking move in the gambits, the square catching the circle, the `frontline` dodge rule) with `battle sweep`
  and `junction matrix`; **F8b** the world sweeps of R's §7 and C4.
- **G:** F1–F2 (world only) may run next to K+; F3+ (battle: `mind`, `setup`, `BATTLE_VERSION`) after K+ and R F8.
- **Versions:** K+ takes the next free `BATTLE_VERSION` and `PROTOCOL_VERSION` at its merges.

## 11. Risks

| Risk | Containment |
|---|---|
| Latency eats the window (RTT and the client's one tick of interpolation shift what the player sees) | Lab sessions at 0/100/200 ms with jitter before AD1 closes; no prediction or retroactive resolution (R15) |
| The square's wind-up makes its blows walkable-away (a standing creep steps on the next tick) | The experiment value, AI reading wind-ups (B-54); decided at AD3: on (spec R27) |
| A fast AI cadence parries almost everything | Parry rates per difficulty in F5; a cap only with the owner |
| Backstab makes every retreat lethal (no backpedal) | The fleeing battles in the matrix; its own switch |
| The press edge and the release interact (a live attempt spends the tap) | Tests at `tapMs` ± 1 tick, sub-tick taps, AI taps |
| A projectile prediction diverges when the triangle moves | Accepted (R8); measured in the lab |
| The slice grows into a combat rewrite | Only the listed mechanics; K1's other changes stay in R F8a |
