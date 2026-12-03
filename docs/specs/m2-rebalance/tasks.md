# M2 tasks — Rebalance and pace

**Status:** F0, F1 and F2 done (2026-11-25), F3 and F5 done (2026-11-26), F4 and F6 done (2026-11-27), F7 done with C3 (2026-11-28); F8 split into F8a (battle) and F8b (world, C4) after slice K+'s merge (owner, 2026-12-01; see F8); F8a done (2026-12-01, merged 2026-12-02); F8b done with C4 (2026-12-03): **slice R is done**. Branches `m2/rebalance-f<n>-<slug>` (skill `commit`).
**Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md)

## Running the phases: waves, lanes and models

The agent's recommendation at the owner's request (2026-11-25). It changes no plan decision (P1–P15); it orders the
sessions and moves two tasks (below) so that two phases can run side by side. The owner can change it at any wave.

**Inside a phase: sequential, one session.** F2's tasks all touch `orders.ts`, `autopilot.ts`, `rules.ts`,
`presets.ts`, `world.ts` and the fixed hashes; F3's the strategist; F5's the host, the server and the protocol. Agents
running in parallel inside a phase would edit the same files and each re-read the whole context, so one phase costs
more tokens with no gain. F6's tasks are the most separable (one layer each), but they share the store and the
inspector: one session too.

**Between phases** (the plan's dependencies, with the two moved tasks below):

```mermaid
flowchart LR
  F2[F2 vocabulary] --> F3[F3 strategist + C1] --> F4[F4 balance + C2] --> F7[F7 soak + C3]
  F2 --> F5[F5 pauses, network, server] --> F6[F6 client] --> F7
  K[K merged] --> KP[K+ merged]
  KP --> F8a[F8a battle follow-ups of K1] --> F8b[F8b world sweeps + C4]
  F7 --> F8a
```

**Moved tasks**, so F5 depends on F2 alone: `WorldHost` running the threat pass every tick for hard bots goes from
F5 to F3 (F3 writes the function and already runs it every tick in the harness; the server side is one call), and
`geo net` on the new default world goes from F5 to F7 (the new world exists only after F4). The diff property with
the new fields stays in F5.

**Lanes.** At most two implementation sessions at once, counting E-min and K: **lane A** for the deep phases (`sim`
rules, the strategist, determinism) on **Opus 5.5**, **lane B** for the well-specified ones (server, client, the
balance runs, the soak) on **Sonnet 5.5**. Haiku is not used: every phase needs the whole repository context.

| Wave | Lane A (Opus 5.5) | Lane B (Sonnet 5.5) | Starts when |
|---|---|---|---|
| 1 | **R F2** — the world vocabulary | — (nothing in R runs without F2; K F1 fits here only with room in `/usage`, see below) | now |
| 2 | **R F3** — the strategist, then C1 | **R F5** — pauses, network, server | F2 in `main` |
| 3 | free for E-min or K's deep phases | **R F4** — the balance pass, then C2; **R F6** — client, after F4 or in its waits | F3 in `main` (F4), F5 in `main` (F6) |
| 4 | **E-min F1, F2** — the end in the world, the bot and the harness | **E-min F3, F4** — network, server, client; then **R F7** — soak and playtest, then C3 (owner, 2026-11-27: C3 plays with the end) | F6 in `main` (E-min F1); E-min F4 in `main` (R F7) |
| 5 | — | **R F8a** — K1's battle follow-ups; **R F8b** — the final balance pass, then C4 | K+ in `main`, C3 done (owner, 2026-12-01) |

**Why each model.** F2 and F3 are the hardest phases of R: new orders and actions on the deterministic pipeline, an
information-leak rule (HS-3), cycles, the load check's bounded search, the strategist's threat pass and risk. A
mistake there costs a hash rebuild and a re-sweep. F4 is mostly CPU-bound sweeps read against a fixed targets table
(the owner judges at C2); F5's state machine and F6's layers are spelled out by plan §6–§8; F7 and F8 rerun
harnesses. Sonnet does those for a fraction of Opus's usage. If a Sonnet session stalls on a judgment call, the owner
resumes the phase on Opus (the commits are per task, so nothing is lost).

**`/usage` and parallel work.** A phase costs about the same tokens run alone or next to another; running two at
once only spends them inside the same 5-hour window, and a session that hits the limit stops between task commits
(recoverable, but the phase sits half done). The agent cannot read `/usage`, so the rule is for the owner, before
opening lane B: **the current session below ~50% and the week below ~70%** (the Opus weekly share especially, since
lane A needs it); otherwise run the waves sequentially, lane A's phase first. Two sessions also share the CPU:
timing tests skew, the server tests may time out under load (`CLAUDE.local.md`), and F4's tick-cost reading must run
on a quiet machine.

**Conflicts to expect** (plan §10): E-min F1 also bumps `SIM_VERSION` and rebuilds the fixed hashes, and E-min F2
touches `strategist.ts` and the CLI reports, so E-min's sim phases go in lane A after R F2 and not next to R F3 when
avoidable; the second to merge rebases and takes the next version number. K F1–F5 live in `packages/battle` and the
lab, with no file shared with R F2–F7: K is the safe partner in lane B or A. R F4 rewrites `params/default.json`,
which R F5 also touches (`battle.hold`): a small rebase.

## F0 — Spec and plan

- [x] Design round with the owner (2026-11-25), recorded in GDD 01, 03, 05, 06 and 07
- [x] Spec approved (2026-11-25), with the owner's review (D23–D29) and slice G placed after K
- [x] **Checkpoint:** the owner approves the plan (P1–P15) (2026-11-25)

## F1 — Baseline and the pace harness

- [x] `world.multiplier` in the params schema and `params/default.json`; `params/world-72h.json` with today's numbers
      and ×6 (P1, P2)
- [x] `geo sim` and `geo sweep`: `--mult`, every time also in real minutes
- [x] `apps/cli/src/pace.ts`: the §7 metrics (crossing, the first extra creep, exploring, the wanderers, population,
      fights, the creep gap) and the targets table with pass or fail (P13)
- [x] The recovery scenario: `--shock team:count@minute`, not replayable, refused by `geo verify` (P12)
- [x] Baseline: `geo sim` and `geo sweep` (seeds 1–20, the full match) on the 72-hour world at ×6, quoted here

### F1 record

**Baseline** (`main` at `aa0edb9` plus F1's harness, which changes no world rule; `SIM_VERSION` 11;
`params/world-72h.json` read at ×6, the pace checkpoint C2 played; `runs/f1-baseline-72h`,
`runs/f1-baseline-72h-shock`, `runs/f1-baseline-sim-s42-1`/`-2`, not versioned):

- **`geo sim`, seed 42, the full 72-hour match (12 real hours at ×6):** 12.5 s and 13.3 s (two runs alone), hash
  `70582f0f…`; **tick cost 48.4 and 51.4 µs per world tick** (the §7 tick-cost target's baseline: F4 onwards compares
  with ~50 µs). 15 / 10 creeps at the end, 129,712 / 99,263 matéria delivered; the first extra creep at real minute
  175 / 152; the map 80% seen at real minute 31; 218 battles (1.8 / 1.2 per team per 10 real minutes, 6 / 4 with a
  join); the first wanderer at real minute 10, 22 born, 4 alive at once.
- **`geo sweep`, seeds 1–20, the full match** (`--set world.multiplier=6`, a value that changes no rule), the §7
  targets at ×6:

  | Criterion | Target | Measured | |
  |---|---|---|---|
  | Length (PA-1) | 115–125 real min | 720 min on every seed | ❌ |
  | Extortion window (PA-3) | ≥ 10 real s | 10 s | ✅ |
  | Crossing (▲, core to core, no roads) | 1.5–2.5 min | mean 3.6 (2.6–4.7), 0/20 | ❌ |
  | The opening (each team's first extra creep) | min 8–15 | mean 212 (142–336), 0/20 | ❌ |
  | Exploring (80% of the reachable map) | min 20–60 | mean 124 (35–214), 2/20 | ❌ |
  | First wanderer | min 4–6 | 10 on every seed | ❌ |
  | A wanderer alive after the first | ≥ 70% | 99.8% | ✅ |
  | Wanderers alive at once | ≤ 4 | 4 | ✅ |
  | Battles per team per 10 real min | reported | 1.9 (1.1–3.2); 2.1 participants per battle | — |
  | Help joins | ≥ 1 per team per 30 min | not measured before F2/F3 | — |
  | Both teams with creeps and delivering in the last 10 min | every seed | 20/20 | ✅ |
  | Creep gap at the end | median ≤ 3 | median 1.5 (0–9) | ✅ |
  | Creeps per team at the end | 10–24 | 7/20 seeds; mean 13 (3.5–30) | ❌ |
  | Population cap | not before min 90 | reached on 1 seed, at min 636 | ✅ |

  The upgrade at real minute 16 (12–26); the first matéria at real minute 1, the first cristal at 7 (4–11); the
  enemy core seen at real minute 47 (3–126); 27.9 deaths per team; 46% of the extortions paid.
- **Recovery** (`--shock 0:4@30`, seeds 1–20): team 0 back to its count within 15 real minutes on **0/20** seeds; 5
  came back, after 274–499 real minutes; 15 never did. Target ≥ 18/20.

**What the harness does now** (for F2 onwards):

- `world.multiplier` is in the params schema (`params/default.json` 6, still the 72-hour world until F4;
  `params/world-72h.json` the same numbers, kept for the 3-day hypothesis; `test/params.json` 6). The sim never reads
  it. The lobby and `dev:multi` defaulting to it are F5/F6's tasks.
- `geo sim` and `geo sweep` take `--mult` (default `world.multiplier`; a sweep defaults to each variant's, so
  `--set world.multiplier=6,8,12` compares the ×N candidates on one world). report.md gives each moment in world and
  real time; `metrics.csv` has `realMinutes`; the sweep adds a real-minutes row under each moment.
- `apps/cli/src/pace.ts`: `PaceTracker` (fed by `simulate` with the encounter tracker), `pace.json` in each run,
  the targets table at the top of report.md and per value in the sweep (`TARGETS` holds the §7 thresholds, P13),
  the pace columns in `sweep.csv`. `TeamPace.helpJoins` is null: F2/F3 fill it when the world can tell a help or a
  follow join apart. The bot's posture, the difficulty, the D27 choices and the drops are F3's metrics.
- `apps/cli/src/shock.ts`: `--shock t:n@m` on `geo sim` and `geo sweep`; `geo verify` refuses it.
- `apps/cli/src/format.ts` holds the report formatters (a refactor, so `pace.ts` and `report.ts` do not import each
  other). The server's soak rebuild test got an explicit 30 s timeout (it went past 5 s under parallel load).

**Interpretations to validate in the playtest** (harness details the plan leaves open):

1. The reachable map is every passable cell 4-connected to team 0's core; a team's explored share counts the
   reachable cells it has seen, sampled each world minute.
2. The crossing is the cheapest path's cost on the map as generated (no roads) from team 0's core to team 1's, for
   an empty triangle, by the path cost's own scale (not the per-tick movement points).
3. The first extra creep is the team's first `born` event (the starting creeps emit none).
4. "Delivering matéria at the end" is matéria delivered in the run's last 10 real minutes.
5. Battles per team are the battles the team had a side in, at the opening or by a join; "with a join" means some
   creep joined after the opening.
6. "A wanderer alive during 70% of the match after the first" counts ticks from the first birth to the end.
7. The shock lands after the tick of its real minute, once that tick's metrics are taken; "free" is outside an
   encounter and a battle; the highest HP is the absolute HP; the killed load becomes spoils; "back to its count" is
   the first tick with the team's creeps (in battle or not) at the count before the shock.
8. "Marked not replayable": a shocked run writes no `replay.json` (the client's replay would show a hash mismatch),
   and its run.json and report.md name the shock.
9. Over the seeds a target passes when it holds on every seed, except the creep gap (the median) and the recovery
   (90% of the seeds).

## F2 — The world vocabulary

- [x] `follow`: the order, the action, walking within `autopilot.followCells`, joining the target's battle, the end,
      the cycle refused (F-1..F-5)
- [x] `allyInBattle` and `joinBattle` with `minHpPermille` and the load check (H-1, H-2, H-4, F-6)
- [x] `drop`: the order and the action, the `dropped` event, the refusals; during an extortion, a refusal (DR-1..DR-3)
- [x] `buildRoad` with no cell; `roadTarget` into `roads.ts`; the road-builder preset with no target (RB-1, RB-2)
- [x] `presetRules(preset, dna)` with the help rule in every preset (H-3)
- [x] The hostile intent in the three creep views; nothing leaks (HS-1, HS-3)
- [x] The difficulty in `join` and `Player`; the junction's setup reaction from it (P8)
- [x] `SIM_VERSION` 12, the fixed hashes; the protocol and the client compile against the new types

### F2 record (2026-11-25)

Closed with `npm run check` green (2962 tests, ~115–130 s). In the code:

- `sim`: the `follow` and `drop` orders (`domination.ts` refusals `invalidTarget`, `emptyCargo`; a follow cycle is
  refused over orders and rules), `allyInBattle`/`joinBattle`/`follow`/`drop`/`buildRoad` with no cell in the
  autopilot, `deliversFirst` in `battle.ts`, `dropCargo` and the `dropped` event, `roadTarget` in `roads.ts`, the help
  rule per DNA (`presets.ts` `HELP`, `helpRule`, `withHelp`, `presetRules(preset, dna)`), `hostile` on the creep and
  wanderer views (`view.ts`), `Player.difficulty` and the `humanDifficulty` refusal, `SIM_VERSION` 12. The new
  `autopilot.followCells` and `autopilot.maxRules` params.
- `junction`: `teamReaction` in `setup.ts` (the team's first bot's difficulty, normal with none).
- `protocol`: the zod schemas for the new words and `join.difficulty`; `hostile` is a value field of the delta.
- Tests: `placeWorld` and `runUntil` in the sim's helpers; the server's `firstTeamBattle` (the fixtures found the
  battle by search instead of pinning tick 8,539); the delta property's battle floors lowered to 10/10/20 with the
  measured values; the cli's encounter floors over both fixture worlds.

**Measured.** A 3-day seed-42 `geo sim`: ~13.5 s at `cf74189` (before the road builder change), ~21 s with
`buildRoad` with no cell resolving its target every tick, ~18 s after `c0a4519` (skip it when the team can neither
pay nor resume a segment; same hashes). The profile's remaining growth is the junction's battles (`stepsFrom` ×2):
more battles, from help and the bot's hard reaction, not overhead. F3/F7 should watch the tick cost.

**Interpretations to validate in the playtest:**

1. H-4: a loaded helper that reaches its core sooner than the battle delivers first (`joinBattle` gives `deliver`),
   rather than joining with the load; `follow` toward a battle does the same (`deliversFirst`).
2. A follower whose target is in a battle walks to the battle's cell, waiting inside the window, and joins from
   there.
3. The help numbers per DNA (■ 6 cells / 400‰, ▲ 6 / 500‰, ● 8 / 500‰) live in `presets.ts` like the raider's,
   not in the params; the help rule goes after the leading reaction rules of every preset and bot role.
4. The hostile view's target is shown when the viewing team sees it (its own creep or one in sight), else null.
5. A bot joins at `hard` unless its `join` says otherwise, so today's bot worlds fight at hard (the 6 h bot world's
   hash moved).

## F3 — The strategist

- [x] The difficulty levels in `strategistCommands` (D26, S-6); the harness's strategist option with a difficulty
- [x] The posture per level (D17); production before the upgrade pinned by a test (D15, S-2)
- [x] The defense of the core zone (D14, S-1)
- [x] The raid group and the escort with `follow` (D16, S-3)
- [x] The threat pass and the risk (D27, S-7); the harness runs it every tick like the server will
- [x] `WorldHost`: the threat pass every tick for hard bots (moved from F5, see "Running the phases")
- [x] Any number of teams in the new rules (D18, S-5)
- [x] The strategist's metrics in the reports: help joins, groups, defense, payments, drops, the D27 choices
- [x] **Checkpoint C1:** bot × bot at each difficulty and hard against easy, the 72-hour world at ×6 in real time
      (measured and answered, below; the defense only against a threat, C1-1, measured again)

### F3 record (2026-11-25)

`npm run check` green (2999 tests). In the code:

- `sim/strategist.ts`: `Bot.difficulty` (`botsFor(strategists, difficulties)`, hard by default), the level in the
  bot's knowledge from `teamDifficulty` (the team's first bot player by id, hard with none). easy is slice D's
  strategist; normal and hard add the D17 posture (`standRules`: pay up to 250‰, flee below 400‰ HP, else fight), the
  D14 defense (`defenseRule`: attack within `hp.coreZoneRadius` while an enemy creep or wanderer is in the zone, on
  top of the role) and the D16 groups (`followerRules`; `BALANCED.raidGroup` 8 creeps / 2 followers,
  `BALANCED.escort` 10 / 1). `roleOf` reads a role under the wrappers (defense, a helper's follow, the pickup).
- `sim/threat.ts` (D27): `threatsIn`, the power (`RISK.strengthPermille` ■ 310, ▲ 510, ● 640, the junction matrix's
  mean win rates), `choose` (help / pay / drop and flee / drop and fight) and the response rules. `threatPass(state,
  team)` runs on every tick between full decisions, for hard teams only, and reads the state only to skip building
  the view when nobody chases the team; the full decision holds victims and helpers while their threat lasts.
- `apps/server/src/world-host.ts`: the threat pass on the ticks without a full decision, as `botCommands` does; a
  3 h server world reaches the harness world's hash.
- `apps/cli`: `--strategist name:difficulty`; `choices.ts` (the D27 choices, helpers, followers, defense entries
  and pickups from the bots' setRules); the encounter tally's `helpJoins` and `drops`; the "Estrategista" section of
  report.md; the help-joins target in the pace table is measured now.
- Tests on hand-made maps for every choice, the lock, the per-tick pass, HS-3 and a third team; the server's
  fixtures find their battle in the instance's opening members; the protocol's delta-property floors and the
  junction's bot-world hash moved with the hard bots (14–36 battles in 6 h on the test params after C1-1, 12–16
  before F3).
- `perf(sim)`: the bot's wrappers and responses are told apart before serializing (same hashes).

**C1** (`params/world-72h.json` at ×6, the whole 72-hour match, seeds 1–5, `geo sim --strategist
balanced:<a>,balanced:<b>`; runs in the job's scratchpad, not versioned). Means per team over the 5 seeds:

| | easy × easy | normal × normal | hard × hard | hard × easy (both sides, 10 runs) |
|---|---|---|---|---|
| A team wiped (0 creeps at the end) | 0/5 | 3/5 | 4/5 | 6/10, always the easy side |
| When (real minute) | — | 106–178 | 92–213 | 125–282 |
| Creeps at the end | 23 / 20 | 18 / 11 | 9 / 22 | hard 30 on 10/10, easy 5.5 |
| Matéria delivered | 138k / 139k | 120k / 80k | 54k / 133k | hard 176k, easy 58k; hard ahead 10/10 |
| Battles per team per 10 real min | 0.4–2.8 | 0.2–3.1 | 0.1–2.6 | hard 1.7–4.0, easy 0.1–3.1 |
| Help joins per team per 30 real min (target ≥ 1) | 0.2–4.7 | 0.1–8.8 | 0.1–11.4 | hard 7–34, easy 0–4 |
| D27 per hard team: help (helpers) / pay / drop-flee / drop-fight | — | — | 73 (76) / 0 / 81 / 32 | 178 (183) / 0 / 135 / 71 |
| Drops · pickups after a fight, per hard team | — | — | 113 · 12 | 207 · 26 |
| Defense entries per team | — | 15 | 25 | hard 96 |
| Followers (raid group, escort) | — | 0 | 0 | 0 |
| Extortions paid | 0.5 | 0 | 0 | 0 |

- **The wipes come from the defense (D14).** In hard × hard seed 1, 15 of the 16 encounters of the first 12 world
  hours were opened by the defense rule, 14 of them inside the defender's own core zone (radius 8), where the other
  team's collectors work a deposit; normal × normal seed 1: 10 of 10. A wiped team loses its 6 starting creeps
  before its first extra creep (the opening is at real minutes 120–340 on this world) and never produces again.
- **No group forms on this world.** The raid group needs 8 creeps *and* something left to explore (D16), the escort
  10 creeps and a cristal collector: the map is explored and the cristal gone before a team has 8–10 creeps (at
  48 h, seed 1, all 30 of the winner's creeps gather matéria). With no raider, no creep extorts, so the D27 "pay" and
  the D17 posture's payment never happen in these worlds (they are covered by the tests on hand-made maps).
- **Tick cost** (§7: ≤ 1.5× F1's ~50 µs): the C1 means were 54–86 µs per world tick before the `perf(sim)` commit;
  after it, hard × hard seed 1 runs at 48 µs (12.4 s) and the busiest world (easy × hard seed 2: one team at 30
  creeps, ~200 battles) at ~94 µs. In that world's profile the threat pass is 2.3% of the time; the full decision
  is 23%, three quarters of it `roadTarget` (on `main` since F2) and the rules' serialization.

**The owner's decisions at C1** (2026-11-26; plan §12, C1-1..C1-3):

1. The D14 defense starts only for a threat in the zone: a wanderer, or another team's creep chasing one of the
   team's creeps.
2. D16 keeps "while the team can still explore"; the groups are measured again at F4's C2.
3. The tick cost is accepted; a `roadTarget` cache per `roadRevision` is parked for F4/F7.

**C1 again, with C1-1** (`3591852`; same runs and seeds). The threat pass also holds only the victims it chooses for
(loaded and free, or with a response), so an empty chased creep still takes the defense:

| | easy × easy | normal × normal | hard × hard | hard × easy (both sides, 10 runs) |
|---|---|---|---|---|
| A team wiped (0 creeps at the end) | 0/5 | **0/5** (3/5 before) | **0/5** (4/5) | **2/10** (6/10), the easy side, real minutes 192 and 316 |
| Creeps at the end | 23 / 20 | 29 / 28 | 30 / 30 on every seed | hard 30, easy 17 |
| Matéria delivered | 138k / 139k | 152k / 162k | 168k / 167k | hard 174k, easy 94k; hard ahead 10/10 |
| Battles per team per 10 real min | 0.4–2.8 | 0.4–1.8 | 0.3–1.6 | hard 0.7–1.9, easy 0.1–1.2 |
| Help joins per team per 30 real min (target ≥ 1) | 0.2–4.7 | 0.3–7.0 | 0.7–10.7 | hard 2–10, easy 0–4 |
| D27 per hard team: help (helpers) / pay / drop-flee / drop-fight | — | — | 73 (77) / 0 / 68 / 32 | 159 (163) / 0 / 127 / 74 |
| Drops · pickups after a fight, per hard team | — | — | 100 · 11 | 203 · 26 |
| Defense entries per team | — | 2 | 2 | hard 2 |
| Followers (raid group, escort) | — | 0 | 0 | 0 |

The tick cost follows the population: 65–78 µs per tick on average with both teams near the cap (hard × hard 78, at
30 + 30 creeps), accepted at C1-3 and measured again at F4's C2.

**Interpretations to validate in the playtest:**

1. The team's difficulty is its first bot player's (by id); a team with no bot is hard.
2. The defense's attack radius is measured from the defending creep (the zone's radius), not from the core.
3. A group takes the free matéria creeps with the highest share of their DNA's HP, ties to the lower id; one raid
   group and one escort per team.
4. With help coming, the victim keeps its rules (its D17 posture still pays a demand up to 250‰): the plan's
   reading, where the spec says "refuse".
5. Drop and fight attacks within 6 cells (`RISK.fightRadius`) after dropping.
6. The pay estimate reads the aggressor's free capacity without the upgrade (another team's view does not show it).
7. A wanderer's power uses `wanderers.hp` as its HP.
8. A help join is a join on a side the team already had (the help rule, a follow or the defense).
9. `--strategist name:difficulty`, comma-separated per team; a missing difficulty is hard.
10. C1-1's threat is another team's creep whose hostile intent targets one of the team's creeps, anywhere, while it
    stands in the zone, or any wanderer in the zone; the defenders still attack the nearest enemy within the radius.

## F4 — The balance pass

- [x] Speeds and map size against crossing and exploring, per ×N candidate (6, 8, 12)
- [x] Costs and production against the opening, population and recovery
- [x] The wanderers' curve against its targets
- [x] The encounter windows (PA-3) and the other durations
- [x] The 2-hour default world in `params/default.json`; the PA-1/PA-3 test; the fixed hashes
- [x] **Checkpoint C2:** the targets' table per ×N candidate; the owner picks the candidates to play; the D16
      groups and the tick cost measured again (R F3's C1-2, C1-3)

### F4 record

**Chosen sets** (`params/default.json` is ×8, provisional until C2; `params/pace-x6.json` and `pace-x12.json` are the
other candidates, played with `GEO_PARAMS`). Each match is 2 real hours at its ×N; the map stays 64 × 64.

| Param | 72 h (before) | ×6 | ×8 (default) | ×12 |
|---|---|---|---|---|
| `world.durationSeconds` | 259,200 | 43,200 | 57,600 | 86,400 |
| Speed ■ ▲ ● (cells per world min) | 2 · 3 · 5 | 4 · 6 · 10 | 3 · 4 · 7 | 2 · 3 · 5 |
| Creep cost (matéria + cristal) | 3,000 + 10 | 1,000 + 5 | 1,100 + 5 | 1,100 + 5 |
| `creep.productionSeconds` | 600 | 225 | 300 | 450 |
| Road segment (cost · build s) | 150 · 120 | 10 · 90 | 10 · 120 | 10 · 180 |
| Matéria regen (amount / s) | 8 / 60 | 5 / 45 | 5 / 60 | 5 / 90 |
| HP regen ‰ per world min (map · core) | 10 · 100 | 13 · 133 | 10 · 100 | 7 · 67 |
| Extortion answer · flee · safe-conduct · block | 60 · 60 · 600 · 1,800 | 60 · 45 · 450 · 1,350 | 80 · 60 · 600 · 1,800 | 120 · 90 · 900 · 2,700 |
| Wanderers: first · interval · spare | 3,600 · 3,600→900 · 600 | 1,800 · 900→450 · 450 | 2,400 · 1,200→600 · 600 | 3,600 · 1,800→900 · 900 |

Capacities, gather rates, the upgrade, the wanderer cap and the map are unchanged. At each ×N the durations keep the
×8 real time.

**How they were chosen** (scratch runs, not versioned; seeds 1–8 for the grids, 1–20 for the finalists): the first
guess of spec §6 missed the opening by far (first extra creep at real minute 49–109 at ×8) because the bot's road builder
spent the stock on segments (150 each, ~60 per team) before a creep could be paid; a grid of creep cost × road cost ×
matéria regen found the three sets, which agree (road 10, regen 5). A 48 × 48 map was swept and rejected (the same
crossing ceiling, first extra creep up to real minute 65). Production time, build time, the encounter windows, HP
regen, the cristal and upgrade costs and the wanderer cap moved no target beyond seed noise (12 seeds).

**The §7 targets** (`geo sweep --set world.multiplier=N --seeds 1-20 --params <file> --keep-runs`, full match,
bot × bot at hard; recovery with `--shock 0:4@30`; "seeds" is how many of 20 meet it):

| Criterion | ×6 | ×8 | ×12 |
|---|---|---|---|
| Length, extortion window (PA-1, PA-3) | ✅ | ✅ | ✅ |
| Crossing 1.5–2.5 min | 17 (mean 1.8) ❌ | 17 (2.0) ❌ | 17 (1.8) ❌ |
| First extra creep, min 8–15 | 18 (mean 10.6, 7.1–14.3) ❌ | 17 (11.6, 7.6–17.6) ❌ | 17 (10.4, 5.9–16.8) ❌ |
| 80% of the map, min 20–60 | 20 (40) ✅ | 20 (40) ✅ | 20 (38) ✅ |
| First wanderer min 4–6; at most 4 alive | ✅ (5.0) | ✅ | ✅ |
| A wanderer alive ≥ 70% of the time after it | 16 (mean 78%) ❌ | 18 (81%) ❌ | 14 (75%) ❌ |
| Help joins ≥ 1 per team per 30 min | 20 ✅ | 20 ✅ | 20 ✅ |
| Battles per team per 10 min | 4.0 | 3.9 | 3.9 |
| Both teams with creeps and delivering at the end | 19 ❌ | 20 ✅ | 20 ✅ |
| Creep gap at the end, median ≤ 3 | 3 ✅ | 3.5 ❌ | 2 ✅ |
| 10–24 creeps at the end; cap not before min 90 | 16 · 20 | 17 · 20 | 18 · 20 |
| **Recovery** within 15 min on ≥ 18 seeds | **0** (mean 39 min) ❌ | **0** (36) ❌ | **0** (33, 5 never) ❌ |
| Extortions against the bot paid ≤ 30% | 22% ✅ | 8% ✅ | 17% ✅ |
| Loaded participants out by the border ≤ 50% | 1% ✅ | 2% ✅ | 1% ✅ |
| Hard vs easy ≥ 15/20 (both sides, 40 runs: more creeps and matéria) | 40 ✅ | 40 ✅ | 40 ✅ |
| Hard vs normal (reported, 40 runs) | 38 | 36 | 36 |
| Tick cost ≤ 1.5 × F1 (~75 µs; see below) | 89–103 ❌ | 86–100 ❌ | 65–71 ✅ |

- **The crossing cannot pass on every seed on a 64 × 64 map:** core-to-core paths range from 46 to 84
  cell-equivalents, wider than the target's window. 17/20 is the ceiling at the best triangle speed.
- **Recovery and the other targets pull against each other.** With no sink, a team's population is about its income
  over the creep cost. Creeps at 300 brought the shocked team back within 15 min on 5–7 of 8 seeds, but then the
  first extra creep came at minute 4–6 on every seed and the populations hit the cap of 30. No set tried passes both.
- **Bot per team per match** (×6 · ×8 · ×12): D27 help 35 · 39 · 40, drop and flee 40 · 45 · 46, drop and fight
  19 · 27 · 32, pay 0.3 · 0.1 · 0.5; drops 59 · 72 · 78, pickups after a fight 9 · 12 · 13; defense 0.8 · 0.5 · 0.4;
  deaths 8 · 9 · 9. About 85 battles per match, ~60–70% opened by wanderers; extortion is rare (24–32 extortions in
  20 matches). The easy side was wiped in 9–14 of 40 hard-vs-easy runs (easy is measured, not tuned).
- **D16 groups (C1-2):** they form on the 2-hour world: followers on 20/20 seeds, 3.6–4.5 per team per match (none on
  the 72-hour world).
- **Tick cost (C1-3),** measured alone, `geo sim` seeds 42 and 1, twice: ×6 89–103 µs, ×8 86–100, ×12 65–71; the
  72-hour world on today's code 84–90 (30 + 30 creeps; F1's 48–51 was 15 / 10). A whole match simulates in 4–6 s, and
  a server at ×8 runs 8 ticks a second (< 0.1% of a core). In a ×8 profile `roadTarget` is 1.4% (the parked C1-3 cache
  would not help); the strategist's rule comparisons by serialization are ~12%.
- **Junction matrix** with the new default: identical to the 72-hour world's (no battle number moved).

**A bug found and fixed** (`fix(junction)`): a wanderer that left a battle by the border could join it again on the
same tick, for a creep that joined and that it did not spare; the host read that as a refused `battleExit` and threw,
taking the world down (2 of 216 sweep runs). Pre-existing since slice D; no result or hash changes.

**Unchanged on purpose:** `SIM_VERSION` 13 and the fixed hashes (plan §4 expected a rebuild in F4, but they use
`test/params.json`, and a stored world keeps its own params).

**The owner's decisions at C2** (2026-11-27; plan §12, C2-1..C2-4):

1. **All three candidates** go to the playtest (×8 the default); the near misses (17–18 of 20 seeds) are accepted, and
   the ×N is chosen at C3.
2. **The failed recovery target is accepted:** no new rule (D4); the playtest says whether losing 4 creeps hurts too
   much. F8 measures it again with the kits.
3. **Road segments at 10 matéria** are accepted for now (provisional, judged in the playtest).
4. **The tick cost is accepted** (no optimization now).

**Interpretations to validate in the playtest:**

1. The candidates scale every other duration and the HP regen to the same real time as ×8 (rounded to integers).
2. Roads are almost free (10 matéria a segment): their cost is now the builder's time. At 30 a segment, with a creep
   cost and regen that keep the population in range, the first extra creep came at real minute 17–55 (900 + 4/60).
3. The lobby's default ×N is F6's; until then it offers its old default, while the params say ×8.

### Quick playtest after C2 (2026-11-27)

The owner played the ×8 default (`dev:multi --bot --bot-difficulty normal`, one human on Blue, the F4 branch before
F6's client) for about 17 real minutes, then stopped: without the minimal end, several dominated creeps or "follow",
a match has little to play for yet. Times are the world clock, ÷ 8 for real minutes.

- **The pace feels right.**
- **Roads too cheap:** a segment at 10 matéria could be **50** (the owner's suggestion); the builder felt a little
  slow, but it was a square. Judged at C3 (owner): at 30 the first extra creep came at real minute 17–55, so 50 needs
  the creep cost or the regen to make up for it.
- **First extra creep affordable** at world 02:18 (~17 real min; target 8–15, the bot's sweep 7.6–17.6).
- **First wanderer seen** at world 01:05 (~8 real min; it is born at ~5), far, at the river's lower-left ford, a
  circle exploring with no load; it did not attack.
- **Battles without a human end very fast,** even with the 5 s opening hold: on the world clock a battle advances one
  world second per world tick (junction T-1), so at ×8 it runs 8 times faster than real time. The owner sees the hold
  as a way for humans to react to a battle that opens, also one their team is not in (to join it as an opportunist),
  and wonders whether longer battles (as in Mount & Blade) would do that job without the hold. An open question in
  GDD 06; R's D6 stays as it is for F6.
- The crossing was not timed.

## F5 — The pauses, network and server

- [x] The held pace in the host (`holds`, `paceOf`), skipped by the battle clock (P11)
- [x] `holds.ts`: the opening hold, pausing, paused, resuming, released by absence (OC-1..OC-6, BP-1..BP-4)
- [x] `battlePause` and `battleHold`; the follow and drop orders; the hostile intent in the delta;
      `PROTOCOL_VERSION` 8
- [x] The bot's difficulty on its player row (migration), in world creation and `dev:multi --bot-difficulty`
- [x] The diff property with the new fields (U-4); `geo net` on today's default world still within targets

### F5 record (2026-11-26)

In the code:

- `junction`: the `held` pace, `host.holds` (not serialized), `setHold` (changes the instance's pace at once, so
  the battle clock follows before the next world tick) and `humanControls`.
- `sim`: only the params `battle.hold.openingMs` (5,000) and `countdownMs` (3,000), which the sim never reads, and
  `SIM_VERSION` 13. The fixed hashes change with the params and the version alone: without both, the old 6 h bot
  world hash came back.
- `protocol`: `battlePause` (client), `battleHold` (server), the reasons `notControlling` and `countingDown`,
  `botDifficulty` in `createWorldRequest`, `PROTOCOL_VERSION` 8. The `follow` and `drop` orders and the hostile
  intent's delta were already done in F2.
- `server`: `holds.ts` (the state machine, one per hosted world, made by `Worlds`), `WorldHost.setHold`,
  `controls`, `humanControlled`, `battleTeams` and `onScreens`; `PresenceTracker.isConnected`; the `difficulty`
  column; `dev:multi --bot-difficulty`. The strategist call in `WorldHost.tick` is untouched (the threat pass is
  F3's).
- `client`: only the two new refusal texts. It ignores `battleHold` until F6.

**Measured.** `geo net --seed 42 --days 3` on today's default world: 189 B/s per client (target <= 2,048), 149.0 us
of view and diff per send for 2 teams (<= 250), battle frames 5,584 B/s in the worst battle (<= 16,384), 0
divergences. The new diff property world (3 h, seed 42): 199 follow orders and 45 hostile intents sent, 48 drops,
155 battle ticks held, 0 divergences (all measured after the rebase on F3). `npm run soak` (port 8081) is OK with the holds: its clients are connected
humans, so 83 of the 94 ended battles lasted ~1,800 ticks (the 5 real seconds at ×360); 5 kills cut through open
battles, every battle log replayed to its hash and to the world log. At ×360 a hold locks creeps for 30 world
minutes: F7 should keep that in mind when reading its soak.

**Interpretations to validate in the playtest** (details the plan leaves open, or where F5 departs from it):

1. `SIM_VERSION` 13, which the plan does not name: a stored world of 12 lacks `battle.hold`, and `restore` would
   throw at the server's boot instead of skipping the world.
2. `battleHold` carries `remainingMs` (relative, real time), not the plan's `endsAt` in server time: the server's
   clock is monotonic and a client's cannot be compared with it.
3. The reject reasons are `notControlling` and `countingDown`, not the plan's `notInBattle` and `busy`, which are
   already sim refusals with other texts.
4. While a battle is held, only each participant's latest `intent` waits for the resume (a key released in the
   pause does not stay down); `attackOnce`, `face`, `drop` and `pickup` pressed then are dropped.
5. "Controls a participant" (P) is the dominated creep in the arena with its battle screen open, also before the
   world tick that puts the battle in real time.
6. The opening hold looks at the teams with a side when the opening tick ends, joiners of that tick included; "a
   human connected" is a player of such a team with a socket open, whether or not it dominates anyone.
7. A battle that ends during the pause countdown drops its hold.
8. `botDifficulty` is an object by team id (`{"1": "easy"}`), refused for a team not in `botTeams`.
9. `dev:multi --mult` now defaults to `world.multiplier` (R plan P1): 6 on today's default params, which until F4 are
   the 72-hour world (12 real hours; it was ×36).

**For F6.** `battleHold` goes to every socket of a team with a side in the battle, can arrive before the delta that
brings the battle's stub, and is sent again to a socket that connects while it lasts. A hold that ended while the
socket was down (or with a server restart) sends nothing, so the client drops its holds when the socket opens.

## F6 — Client

- [x] The actors' list on a click; a wanderer selectable (D21, D23, U-3, U-5)
- [x] The hostile layer: the signs and the line to the team's target (HS-2)
- [x] The destination layer and the ETA in the inspector (D19, D20, U-1, U-2)
- [x] "Seguir" in the right-click menu, "Seguir…" in the rules editor, the new rules' text (D8, D9)
- [x] "Largar carga" in the panel and in the extortion's reply (D24)
- [x] The road builder without a cell and its plan with the cost line (D12, D13, RB-3)
- [x] The battle alert with "Entrar" (D6, D7, OC-3); P on the battle screen and the countdowns (D28)
- [x] The lobby: the default ×N and the bot's difficulty

### F6 record (2026-11-27)

Closed with `npm run check` green (3061 tests). In the client:

- **The actors' list** (`map/pick.ts` `actorsAt`, `panels/actor-list.tsx`, replacing the stack list): creeps,
  wanderers, spoils, deposits, cores and a battle's sign; a wanderer and a spoil have an inspector. The right click
  and the cursor keep the narrower pick (`creepsUnder`).
- **The hostile layer** (`map/hostile-layer.tsx`, `hostileMarks`); **the destination and the estimate**
  (`map/destination.ts`: `routeOf`, `etaOf`; the layer and the inspector's "Previsão").
- **"Seguir"** in the right-click menu with the cell's order, and **"Seguir…"** in the rules editor (a `pickAlly`
  mode); follows read by name. **"Largar carga"** in the panel and the extortion's reply (`canDrop`).
- **The road builder's plan** (`builderPlan` in `road-plan.ts`, "Plano" in the inspector).
- **The holds** (`store.holds`, `battle-alert.tsx` with "Entrar", `entrarCreep`; P and the countdowns on the battle
  screen). **The lobby:** the ×N from the new `GET /api/config`, the difficulty per bot team.
- Also: the top bar read "/ 0 dias" on the 16-hour world and now reads the duration ("16 h"); `invalidTarget` reads
  "Alvo inválido." (a follow cycle is refused with it); the capture tool picks a line of the list.

No `sim`, `battle` or `junction` change and no version bump; the protocol gains only the HTTP type of
`/api/config`.

**Smoke test** (headless Chromium, a private server): the list on two creeps over a deposit; the destination and the
estimate; the road builder's plan; "Seguir…"'s banner; the "Seguir" menu with "Coletar aqui" and a follow order
given; the hostile sign and line; the alert, "Entrar", P to "Pausando" and "Pausada"; the lobby's ×8; no page
errors. Not seen in the browser: "Largar carga" given, the resume countdown, a wanderer's inspector, "Entrar" on a
battle whose creeps others dominate (the last has a unit test).

**The owner's decisions at the opening** (2026-11-27; plan §12, F6-1, F6-2; GDD 02 and 07):

1. A left click opens the list whenever two or more actors are in its area, even on a click right on one creep.
2. The right-click menu on an ally also offers the cell's order.

**Interpretations to validate in the playtest:**

1. The list's area: the creeps' hit radius (at least 20 px) for every actor; a deposit or spoil also on its own cell;
   a battle only by its sign.
2. The right-click menu shows the cell's order only when an ally is under the click; in road mode there is no menu.
3. "Seguir…" applies at once (no draft, disabled while one is open) and adds a `sempre → seguir` rule after the
   reactions, above the help rule; an older follow rule stays below it.
4. The destination of a creep whose target is in a battle is the battle; a loaded follower's is the core when that
   path is cheaper (H-4). A follow's path stops `followCells` short, a join's at the battle's window.
5. The estimate is rounded to the second, ignores the movement points already gathered and a deposit running dry on
   the way to full, and is absent while waiting at a drained deposit and in a replay.
6. The road plan's totals count every cell of the path that holds or can take a road; "paid" is the built cells and
   the paid jobs. A dominated builder shows no plan.
7. The alert shows on the map only (not over another battle's screen), only during the opening hold, one per battle.
8. P does nothing for a watcher (nothing is sent); there is no pause button.

**For F7's playtest to watch:** zoomed out, the list opens on most clicks near a core or a deposit (decision 1 read
with the 20 px area); the red sword of the hostile sign and the red "in battle" mark are close in look.

## F7 — Soak and playtest

- [x] **The best moments say a battle's size and load** (added by the owner, 2026-11-27, after E-min's checkpoint C1:
  GDD 01 "The moments on the end screen", E-min spec D9 revised; "recheio de info interessante é sempre bem vinda").
  Client only, from the `battleEnded` event the highlight holds
- [x] The soak on the new default world, with a restart during a hold
- [x] `geo net` on the new default world (moved from F5)
- [x] The PLAYTEST R groups (spec §8)
- [x] **Checkpoint C3:** the owner's sessions; the hypothesis questions; the ×N chosen

### F7 record (2026-11-27)

**The best moments** (`apps/client`): `battleDetail` in `chronicle/narrate.ts`, a second line under a battle on the end
screen. Client only; nothing in `sim`, `junction`, `battle`, the protocol or the versions changed.

**The soak** now also checks a restart during a hold: the headless clients keep the `battleHold` messages, each
interruption records which battles they were told were held, and the run fails when no interruption lands in a hold.
One run (seed 42, ×360, 2.7 min, port 8083, `SIM_VERSION` 15): OK. All 6 interruptions landed in a hold (5 kills and
the SIGTERM); every battle a kill cut through went on; the replay and the battle logs give the same hashes; the
clients' views, chronicles and summaries match; the clock ran out (a draw at 120 real minutes at ×8). 33 battles;
memory at most 225 MB; median loop speed 100%.

**`geo net --seed 42 --days 3`** on the new default world (the whole match, 16 world hours): 202 B/s per client
(target ≤ 2,048), 111.1 µs of view and diff per send for 2 teams (≤ 250; 91.4 + 19.7 of hash), battle frames
5,539 B/s in the worst battle (≤ 16,384), 0 divergences in 115,200 checks. 39 creeps at the peak.

**Tick cost:** `geo sim --seed 42` takes 4.0 and 4.1 s for 57,600 ticks with the report, at most ~71 µs per world
tick (F3 measured 65–78 µs with both teams near the cap). The parked `roadTarget` cache stays parked.

**Interpretations to validate at C3:**

1. A battle's size is how many ever entered it (`entered`, wanderers included), not each side's count ("3 contra 2"
   in E-min's D10 example): the event does not hold the sides' entrants, and adding them would change the `sim`.
2. The load is two parts: what the winners took, and what was left as spoils on the map. A part that is zero is not
   said. It is a second line under the moment's sentence, only on the end screen (not in the chronicle).

**C3 handoff** (the orchestrator, 2026-11-28). The owner runs C3 in a fresh interactive session opened in this
worktree (the F7 lane stopped after the tasks above; its context is this record). What C3 needs:

- **Setup:** a server on a `GEO_PORT` other than 8080 and a scratch `GEO_DB`, from this worktree; one PLAYTEST group
  per message (R1–R5 in `docs/PLAYTEST.md`, "The rebalance (checkpoint C3)") with its answer template; the owner's
  times in real minutes from the world's ×N. Short sessions with the end: `--set end.concedeAfterSeconds=0` (15 real
  minutes by default); a human vote takes `dev:multi --clients 3`. Stop the server before `npm run check`.
- **The owner's usage is high** (the week at 90% on 2026-11-27): keep the context lean, read only what each group
  needs, no reruns of the soak or `geo net`.
- **From E-min's F5 record ("For R's F7 and checkpoint C3"):** play the end against the **hard** bot at the default
  costs (E1 used easy, which has no defense); the owner does not play the bot "seriously": expect an early attack
  with all 6 creeps near its core, watch how the strategist answers that rush and ask about the micro against it; the
  script says how to bring creeps along ("Seguir…": E1's first try stalled without it); E1's observations (a 10-minute
  match has little story, the easy bot kept farming while three creeps approached, Blue's economy passed Orange's
  with roads only in the second third); the bot × bot world only ends at the clock.
- **From R's F6:** zoomed out, the list opens on most clicks near a core or deposit, and the red sword looks like the
  red "in battle" mark; the F6 record lists what C3 should play.
- **Also ask:** whether the replay's timeline follows after a release now (E-min C1's fix, checked headless only, the
  owner did not confirm it), and the two interpretations above on the best moments.
- **The ×N:** the candidates are `params/default.json` (×8), `params/pace-x6.json` and `params/pace-x12.json`. The
  chosen ×N is a decision (`gdd-decision`, with the owner's words); if it is not ×8, the default params follow it in a
  commit on this branch, then `npm run check:fast`.
- **Findings** go to this record (a "C3" subsection) and the GDD (decisions or open questions with the owner's words);
  nothing is implemented in the playtest unless the owner asks for a small fix.
- **Closing:** tick C3, `npm run check` green, rewrite the dashboard's Now on this branch (no orchestrator is running;
  R F7 done, next per R's waves: K's F1, then R's F8 after K's merge), write the merge message to
  `~/workspace/geometrix/r-f7-merge.txt` (outside the worktree), and end with the line for the owner's own WSL
  terminal: `cd /mnt/c/Users/Elias/workspace/geometrix && scripts/merge-phase.sh m2/rebalance-f7-soak-playtest
  ~/workspace/geometrix/r-f7-merge.txt --cleanup`. Do not merge or push yourself.

### C3 (2026-11-28)

**R1, first run** (2026-11-28, ×8, hard bot, seed 42, Blue; with the script's early rush): Blue won by elimination at
00:50 of the world (6:20 real). The owner gathered all 6 creeps near the bot's core and won dominating a circle: "A
partida acabou rápido pq vc mesmo instruiu atacar cedo com todos meus creeps". One battle, 12 creeps entered, Blue
lost 2 and Orange 6; no new creep was born (Blue delivered 628 matéria).

- From the log: the Blue group was in within 54 world seconds of the opening; Orange's creeps joined one at a time
  over 229.
- Around 00:29 **"Seguir…"** stayed disabled for a while on the triangle Bento (collecting), then enabled. Not
  explained: the button is disabled only offline or after the end, with an unapplied draft in the rules editor, or at
  10 rules (Bento had 5).
- Bento then followed carrying its load, walked slowly and joined late (215 world seconds into the battle).
- The owner suggests another match without forcing early encounters, to see whether the experience changes.

**R1, second run** (2026-11-28, same setup, no early rush): the owner conceded at 04:11 of the world (~31 real
minutes). First extra creep affordable at 01:26 (~11 real minutes; target 8–15), first wanderer seen at 01:20 (~10;
it is born at ~5).

- **Why it stopped:** in an attack around 03:45 the circle leading the army died, the others stopped following and
  scattered: "Eu achei muito trabalhoso reagrupar todo mundo, então desisti da partida. Eu poderia recuperar os
  creeps, mas o trabalho de clicar um creep de cada vez e mandar seguir um líder me desmotivou." G's squad keeps its
  creeps when the leader dies (G spec D3); G comes before P.
- Q2: could rebuild, yes. Q3: destinations clear apart from the regrouping, arrival times not known ("não sabia
  exatamente quando chegariam lá").
- Q4: **the hard bot never attacked.** The help and defense made sense, but came only after the battle: "não se
  preparou enquanto eu estava aguardando os creeps chegarem". (The same answer says "ele me ajudou a reagrupar";
  what that refers to is to be confirmed.)
- Q5: the actors' list helped; the red sword is not confused with "in battle".
- Q6: roads at 10 matéria and the builder's speed seem ok, "pelo menos nessa configuração de 2h".
- Q7, asked by the owner (not implemented, to be decided at C3's closing): a battle's size per team, in the team's
  color, besides the total (needs the `sim`: the highlight holds only `entered`); creep names in the best moments
  colored as on the map (client only).

**R2** (2026-11-28, two tabs on Blue, normal bot):

- Q8: "Seguir" did what was expected, but finding a wanderer to fight took a long walk, and on the way "a segunda aba
  parou de seguir sem motivo aparente". **Cause (from the log):** the server releases a domination after 5 real
  minutes without input (M1's rule): the second tab's follow order was at tick 338 and its release at 2,738, exactly
  300 real seconds at ×8; the creep went back to its rules. Nothing told the player why. G ends this timeout (G spec
  D6).
- Q9: the 5 seconds were enough; a creep another tab dominates could not be dominated through "Entrar".
- Q10: "Largar carga" is useful and was found.

**R3** (2026-11-28, two tabs on opposite teams): help arrived on both sides (Q11); the pause and its countdowns were
clear in both tabs (Q12); the replay's timeline moves freely after a release (Q13, E-min's C1 fix confirmed by the
owner).

**R4 skipped by the owner** (2026-11-28): "não precisamos testar o fácil, ele não vai ser mais divertido e já sabemos
que o bot difícil e normal precisam ser ajustados de qualquer jeito, o modo fácil só serve de parâmetro quando o
difícil estiver realmente difícil e o normal estiver difícil o suficiente para justificar um playtest comparando com o
easy, que provavelmente é um normal nerfado atualmente". **Finding: the hard and normal bots need tuning**; the three
levels are compared by a human only after that.

**The ×N and the battle's length** (2026-11-28): the owner closes **×8** ("Fecha x8"); R5 is not played. "A batalha
está com duração ok, e quando os skills entrarem isso vai mudar de qualquer jeito". GDD 06's open question (battles
without a human at ×N, the opening hold's purpose) stays open.

- **The battle screen's "soltar"** releases the domination, and the owner read it as dropping the bag: with a loaded
  triangle against a wanderer, they clicked it after the countdown, the creep was released, and the battle ran on the
  world clock and ended in 1 second. In battle the drop has no button, only **Q** (the screen's help line); the
  world's panel calls the release "Liberar".

**The fixes at the closing** (owner's pick, 2026-11-28; client only, no version bump):

- The battle roster says **"Liberar"** and **"Dominar"** (was "soltar", "dominar"), and the played participant has a
  **"Largar carga"** button beside the Q key.
- The creeps' names in **"Melhores momentos"** are in their team's color, as on the map.
- Not picked, kept for later: the battle's size per team (GDD 01's proposal; needs the `sim`).

`npm run check` green (3,146 tests). **Not seen in a browser:** the new buttons and the colored names. To validate:
"Largar carga" is disabled with no load, on the world clock and while the battle is held.

**What C3 leaves open:**

- The longest match played was ~31 real minutes: **no human has played the whole 2 hours**.
- The bots need tuning (GDD 07). Not played: easy (R4), ×6 and ×12 (R5).
- Regrouping after the leader dies (G's squads, spec D3) and the silent 5-minute domination timeout (G spec D6 ends
  it).
- "Seguir…" disabled for a while in R1, not explained.
- Finding a wanderer to fight can take a long walk (R2).
- Not answered: what "ele me ajudou a reagrupar" meant in R1's Q4.

## F8 — The final balance pass (after K+'s merge)

Split by the owner (2026-12-01, the arcane duelist's design review): F8 runs after slice K+ ([arcane duelist
spec](../m2-arcane-duelist/spec.md) §2.2, R1 and R16), so it measures the kits as P will play them, and it takes the
three K1 changes that had no home ([K1 record](../m2-kits/tasks.md#k1-record-2026-11-28)). **Scope warning:** F8 was a
re-run of R's §7 sweeps; F8a adds battle code (gambits, presets, a kit number) and its own battle measurements, so R
grows by a phase about the size of K's F4. F8b is the original F8.

### F8a — The battle follow-ups of K1

- [x] **The dodge as an attacking move** (K1 change 1): the gambits dash to close or open space; target: every DNA
      dodges in at least half of its battles (K1 measured ■ 7–9%). The lance no longer exists (K+ F6), so "a charge, a
      lance or a fan" became the dash toward a target (the ■'s, before its charge or walk) and away from one (the ▲'s);
      the owner chose this reading (2026-12-01)
- [x] **The square catches the circle** (K1 change 3): already met by K+ F5's straight charge: ■ × ● measured 96–100%
      on the AI before and after F8a, so nothing was added (`chargeSpeedPermille` and `chargeMaxMs` untouched)
- [x] **The `frontline` preset's dodge rule** (K1 record; not done in K's F6)
- [x] The one-sided matchups K1 sent to R's balance (■ over ▲, ● over ▲, ● over ■), read again with K+'s triangle
- [x] `BATTLE_VERSION` if a log gives another result; `geo battle verify`; the kits-off fixture unchanged
- [x] `battle sweep` and `junction matrix` (`--kits on,off`), with the dodge uses per DNA

**F8a record (2026-12-01, Sonnet lane).** `npm run check:fast` green per task, `geo battle verify` deterministic, the
kits-off and "K+ off" fixtures unchanged. `BATTLE_VERSION` 14 (the params gained `gambits.dashMoves`); the battle's
fixed hash, the lab fixture's version and final hash and the junction's 6 h world hash were re-pinned (params text
only: the same commands give the same results with the switch at 0).

- **What was added** (`packages/battle`): the `dodge` action gained `toward` and `away` (a target; the dash nearer to or
  farther from it, only with the dash ready; `toward` only from beyond the dash's reach plus one, so it never
  overshoots) and `moves` (a rule the AI-moves switch gates). `params.gambits.dashMoves` (0 or 1, **1** in
  `params/battle.json`, 0 in the test params) turns on `toward`, `away` and `moves`; at 0 those rules pass, which keeps
  the kits-off and "K+ off" fixtures exact. `maxRules` 8 → **10** (battle params and test params; the skirmisher has 9
  rules). Presets: `frontline` gained a dash-only dodge out of a shot or a wind-up (after its charge) and `dodge toward
  the nearest` (before its attack); `skirmisher` gained `dodge away from a square within 1` (after its shadow step).
  The lab's labels name the new dodges; its editor cannot set them (a checkbox edit of a dodge rule drops them).
  **Fixed after F8a** (2026-12-02, `fix(client)`, branch `m2/rebalance-f8a-lab-dodge`): the editor has a direction
  select (out of danger, toward, away) with its target, and every dodge edit keeps the other fields; `moves` is kept,
  not shown.
- **Dodge in battles of over 10 s** (sweep, 10,400 battles, every kit forced on): ■ **92%** (was 10%), ▲ **66%** (was
  15%), ● **68%** (was 69%): the target (half of the battles for every DNA) is met; per creep per battle ■ 4.2, ▲ 0.8,
  ● 1.6.
- **A rule that failed, and was dropped:** a marksman rule "dash away from an enemy within 2" took ● dodges to 83% but
  **took ■ × ● from 94–98% back to 41–52%** (the circle dashes out of the straight charge). The ● already met the
  target, so the rule is not in the preset. With both of the ■'s new rules and no marksman rule, ■ × ● is 96–100%;
  removing either one of the ■'s rules while the marksman's stayed left it at 37–65%.
- **The one-sided matchups, read again** (1 × 1 AI × AI, three arenas, first side's wins, baseline before F8a · after):
  ■ × ▲ **0–3% · 0–3%** (the ▲ beats the ■: K+'s Parry, Riposte and wind-ups reversed K1's "■ over ▲" 100%); ■ × ●
  **94–98% · 96–100%** (K1's "● over ■" is reversed by the straight charge, as F5 measured); ▲ × ● **73–77% · 73–77%**
  (K1's "● over ▲" is reversed too, the melee ▲ with the backstab and the Parry wins about three battles in four). The
  cycle K1 saw (■ > ▲ > ● > ■) no longer exists: ▲ beats both, ■ beats ●. Whether the ▲ is too strong is the owner's
  call in play (AD3: "left open for P"); no number was moved. Kits off, for reference: ■ × ▲ 1/99, ■ × ● 0/100, ▲ × ●
  6/94.
- **Junction matrix** (3,600 battles): aggressor wins 50% (empty victim that fights) and 58% (full); fleeing, the victim
  still escapes 99% (empty) and 90% (full) (before: 49%, 55%, 99%, 88%).
- **Cost** (`battle sweep --kits on,off`, quiet machine): the 3 × 3 per 2,400 ticks **57.8 ms** with the params'
  switches against 57.6 before (target 50, accepted for P); 45.0 ms kits off (44.5). The plain sweep's summary reads
  50.0 ms against 53.1 on the baseline run (forced on); readings vary about ±2 ms: no growth beyond noise. The path
  search was not touched.
- **Frame size** not measured (the view did not change).
- **A test timeout, not a cost:** with `dashMoves` 1, `harness.test.ts`'s easy 6 h bot world went from ~3.4 s to ~6 s
  alone and timed out at 30 s inside the full suite (it passes alone). The world's battles end differently (19 battles
  against 5 in a scratch run of the same seed), so more creeps live and the world steps more of them: emergent, not
  the battle code (`geo sim` is unchanged). The two timeouts in that file are 60 s now.

Interpretations in the code, to validate:
1. `toward` dashes only from at least `kits.dodge.cells` + 2 cells (Manhattan) away; `away` has no distance limit, the
   rule's condition says when.
2. The dash picks, among the four directions whose landing is free, off the danger cells and off the exit ring, the one
   that most reduces (increases) the Manhattan distance to the target and strictly improves it; ties are drawn.
3. The ■'s reactive dodge is a dash only (no step), as the carrier's; a ■ with no dash walks on as before.
4. Whether the extra dodge makes ■ and ▲ look too evasive in play is for P (not played).

### F8b — The world sweeps

- [x] The §7 sweeps again with the kits; the numbers that move
- [x] **The border escape** (C4): any move or act on the ring starts the count over
- [x] **The strategist's strength weights** from the junction matrix, measured with the new escape (C4)
- [x] The §7 sweeps again after both
- [x] **Checkpoint C4:** the targets with the kits; R closes

**Notes for the session** (the agent, 2026-12-02; pointers, no decision): branch `m2/rebalance-f8b-world-sweeps`;
Sonnet (wave 5, lane B); CPU-bound, so alone on the machine (a sweep takes ~11 cores).

- **What changed since the baseline:** the §7 table to compare with is F4's (above, ×8 column), measured with every
  kit off in `params/battle.json`; since then K, K+ and F8a turned the kits, the arcane duelist and
  `gambits.dashMoves` on, and E-min added the end. The world harness reads `params/battle.json` as it is
  (`apps/cli/src/harness.ts`); `geo sim` and `geo sweep` have no `--battle-params` or `--kits` flag, so a world
  comparison with the kits off needs a way to pass the battle params (not decided).
- **Commands** (F4's): `geo sweep --set world.multiplier=8 --seeds 1-20 --keep-runs` for the full match at hard;
  the recovery with `--shock 0:4@30`; hard against easy and normal with `--strategist balanced:hard,balanced:easy`
  (and `:normal`); the tick cost with `geo sim --seed 42` and `--seed 1`, twice, on a quiet machine (F4: 86–100 µs
  per world tick at ×8, accepted at C2; F7: ~71 µs); `geo junction matrix --kits on,off` for the bot's posture
  rows.
- **Expect the pace to move:** with `dashMoves` 1, world battles end differently (F8a: 19 battles against 5 on one
  scratch seed of the easy 6 h bot world), so fights, deaths, population and recovery may shift.
- **Not F8b unless the owner says so:** tuning the hard and normal bots (C3's finding, the dashboard's "Waiting on
  the owner"); the crossing ceiling (17/20) and the failed recovery were accepted at C2, and F8b only measures them
  again.
- **C4** is the owner's checkpoint: the numbers in an F8b record here, the questions in the dashboard's "Waiting on
  the owner", and stop before the merge (`implement-phase` §4).

### F8b record (2026-12-03, Sonnet)

**Measured** on `main` at `a424244` (the branch adds only `--battle-params` to `geo sim` and `geo sweep`, which changes
no rule): `SIM_VERSION` 15, `BATTLE_VERSION` 14, `params/default.json` (×8, closed at C3), `params/battle.json` as it
is (every kit, K+ and `gambits.dashMoves` on). No param, rule, version or hash changed. Runs in `runs/f8b*`, not
versioned.

**Commands:** `geo sweep --set world.multiplier=8 --seeds 1-20 --keep-runs` (the full match, bot × bot at hard), the
same with `--shock 0:4@30`, and with `--strategist balanced:hard,balanced:easy` (and `:normal`) from both sides;
seeds 21–40 for hard and the shock; the same worlds with a scratch battle file with every kit switch off
(`--battle-params`); `geo junction matrix --kits on,off`; `geo sim --seed 42` and `--seed 1` twice, alone;
`geo verify --seed 42 --ticks 57600`; `geo net --seed 42`; `npm run soak`.

**The §7 targets** ("seeds" is how many of 20 meet it):

| Criterion | F4 ×8 (kits off, C2) | **F8b, seeds 1–20** | F8b, seeds 21–40 | Today's code, kits off, 1–20 |
|---|---|---|---|---|
| Length, extortion window (PA-1, PA-3) | ✅ | ✅ | ✅ | ✅ |
| Crossing 1.5–2.5 min | 17 (mean 2.0) ❌ | 17 (2.0) ❌ | 17 (2.1) ❌ | 17 ❌ |
| First extra creep, min 8–15 | 17 (11.6) ❌ | 17 (11.5, 7.6–17.3) ❌ | 17 (11.2) ❌ | 17 (11.5) ❌ |
| 80% of the map, min 20–60 | 20 (40) ✅ | 20 (39) ✅ | 20 (41) ✅ | 19 (43) ❌ |
| First wanderer min 4–6; at most 4 alive | ✅ | ✅ | ✅ | ✅ |
| **A wanderer alive ≥ 70% of the time after it** | 18 (81%) ❌ | **13 (74%)** ❌ | 14 (77%) ❌ | 20 (92%) ✅ |
| Help joins ≥ 1 per team per 30 min | 20 ✅ | 20 ✅ | 20 ✅ | 20 ✅ |
| Battles per team per 10 min | 3.9 | 3.8 | 3.6 | 4.1 |
| Both teams with creeps and delivering at the end | 20 ✅ | 20 ✅ | 20 ✅ | 20 ✅ |
| Creep gap at the end, median ≤ 3 | 3.5 ❌ | 3.5 ❌ | 3 ✅ | 3 ✅ |
| 10–24 creeps at the end · cap not before min 90 | 17 · 20 | 16 · 20 | 14 · 20 | 12 · 20 |
| **Recovery** within 15 min on ≥ 18 seeds | 0 (mean 36 min) ❌ | 0 (31, 1 never) ❌ | 0 (34, 3 never) ❌ | 0 (35, 13 never) ❌ |
| Extortions against the bot paid ≤ 30% | 8% ✅ | 16% (5 of 32) ✅ | — | 42% (5 of 12) ❌ |
| Loaded participants out by the border ≤ 50% | 2% ✅ | 1.8% ✅ | — | 9% ✅ |
| Hard vs easy ≥ 15/20 (40 runs, both sides) | 40 ✅ | 40 ✅ | — | — |
| Hard vs normal (reported, 40 runs) | 36 | 31 | — | — |
| Tick cost ≤ 1.5 × F1 (~75 µs) | 86–100 ❌ | **95–106** ❌ | — | — |

- **The kits moved one target: the wanderers die faster.** About 61 are born per match against 52 with the kits off,
  and the creeps kill almost all of them (the wanderers kill 2.5 creeps a match against 16). The mean share of time with one
  alive is still over 70%; on 13 of 40 seeds it is under. The other failed targets were near misses at C2 and are
  about where they were, within what a second set of 20 seeds moves.
- **Deaths and population** (per team per match, seeds 1–20): with the kits 7.0 deaths (■ 2.7 · ▲ 1.5 · ● 2.9) and
  18.6 creeps at the end; kits off 11.5 deaths (■ 6.6 · ▲ 3.1 · ● 1.9) and 12.0. Battles last 16 world s (24 off).
- **The F8a dash alone** (`dashMoves` 0, the rest on): deaths 5.7 (7.0 with it), creeps 19.8 (18.6), a wanderer alive
  12/20, recovery mean 32.5 min, 2 never. The pace did not shift much with it, unlike the one scratch seed F8a saw.
- **The shock** with the kits ends at the clock on 19 of 20 seeds (one bot concedes); with the kits off 13 of 20
  matches end early (10 concessions, 3 eliminations).
- **Bot per team per match:** D27 help 39, drop and flee 43, drop and fight 21, pay 0.3; pickups after a fight 10;
  defense 0.5; followers on 20/20 seeds (4.5 per team). About 79 battles per match, 55 opened by wanderers, 3.5
  participants each. The easy side was wiped in 8 of 40 hard-vs-easy runs.
- **Junction matrix** (kits on): the aggressor wins 50% (empty victim that fights) and 58% (full); fleeing, the victim
  escapes 99% (empty) and 90% (full); kits off 47%, 51%, 90%, 64%. The same as F8a's.
- **Tick cost,** alone: seed 42 106 and 99 µs per world tick, seed 1 105 and 95; a whole match in 5.5–6.1 s,
  ~240 MB. Accepted at C2 at 86–100.
- **Determinism and the server:** `geo verify --seed 42` over the whole match: OK, 86 battles replayed. `npm run
  soak`: OK (2.8 min, 6 of 6 interruptions during a hold, 5 kills through a battle, same hashes, at most 268 MB,
  slowest loop 68%).
- **`geo net --seed 42`:** 241 B/s per client (≤ 2,048), 170.9 µs of view and diff per send (≤ 250), 0 divergences in
  115,200 checks. **Battle frames fail:** 21,552 B/s in the worst battle (≤ 16,384; mean 10,482, p95 15,602). F7
  measured 5,539 before the kits were on in the world; K+ F5 17,145.

**The strategist's strength weights are stale** (found in the matrix). D27's risk weighs each DNA by its mean win
rate in the junction matrix; the values in `sim/threat.ts` are F3's (■ 310 · ▲ 510 · ● 640 ‰). The same rule on
today's matrix (empty, fighting, as either side) gives **■ 500 · ▲ 732 · ● 255** (kits off on today's code:
140 · 503 · 810). Measured in a throwaway worktree with only those three numbers changed, seeds 1–20:

| | F3's weights (today) | Today's matrix |
|---|---|---|
| D27 per team: drop and flee · drop and fight | 43 · 21 | 2 · 53 |
| Deaths · creeps at the end, per team | 7.0 · 18.6 | 8.7 · 15.3 |
| 10–24 creeps at the end · a wanderer alive · help joins (seeds) | 16 · 13 · 20 | 13 · 11 · 19 |
| Shock: mean recovery · never · creeps at the end | 31 min · 1 · 16.6 | 36 min · 7 · 11.5 |
| Hard vs easy · vs normal (of 40) | 40 · 31 | 40 · 29 |

So the matrix's rule alone makes the hard bot worse at keeping creeps. The matrix does not measure wanderers, and the
risk weighs a wanderer as a circle (its DNA), so at 255 almost any creep reads it as weaker and fights. Not changed.

**Wanderer frequency candidates** (`wanderers.intervalSeconds` start → end, world s; hard, seeds 1–40):

| Interval | A wanderer alive ≥ 70% (seeds of 40; mean) | Battles per match | Deaths per team | Creeps at the end | 10–24 at the end (of 40) | Gap median |
|---|---|---|---|---|---|---|
| **1,200 → 600 (today)** | 27 (75%) | 77 | 6.7 | 18.4 | 30 | 3 |
| 1,200 → 450 | 35 (81%) | 86 | 7.5 | 17.5 | 32 | 3 |
| 960 → 480 | 35 (83%) | 95 | 7.0 | 17.8 | 28 | 4 |
| 900 → 450 | 36 (85%) | 98 | 8.1 | 16.7 | 31 | 3.5 |

None reaches every seed. With the shock (seeds 1–20) the gentlest one, 1,200 → 450, ends with fewer creeps (14.2
against 16.6; 10–24 on 9 seeds against 15) and recovers no faster (32.5 min against 31.3).

**Interpretations to validate:**

1. "Kits off" here is every kit switch, K+, the backstab, the wind-ups and `dashMoves` off on today's code. The ▲
   stays melee, so it is not F4's battle; it isolates the switches.
2. The weights "from today's matrix" take F3's rule as written in `threat.ts`.
3. Difficulty, the posture rows and the tick cost were measured on seeds 1–20 (42 and 1 for the tick) only.

**Machine:** one `npm run check:fast` and one `npm run check` timed out on unrelated tests (5 s and 30 s limits)
under load from outside the phase (another session's captures during the second); the files pass alone, and the full
check passed afterwards (3,500 tests).

### C4, the owner's first answers (2026-12-03)

- **C4-1, the wanderers:** the interval stays at 1,200 → 600 ("Ok").
- **C4-2, the strength weights:** open. The owner asked what the bot tuning round is (none is scheduled: it is C3's
  open "when and how the bots are tuned"), and does not take fewer flights or more deaths as a worse bot: against
  humans, if nobody flees, some creep dies on one side. The record's "makes the hard bot worse at keeping creeps"
  holds for that measure only: with today's matrix the hard bot also takes its opponent out more often (easy 17 of
  40 against 8, normal 8 against 3), at 40/40 against easy and 29/40 against normal.
- **A bug the owner wants fixed:** the border escape's count does not reset on a step along the exit ring
  (`battle/src/exits.ts` counts any exit cell; only leaving it or a hit resets). The decision is in
  [GDD 06](../../gdd/06-battles.md). The bots do not circle the ring, the owner says; humans can. Not implemented.
- **C4-3, the failing targets:** not accepted as they are: they need to be revised. The owner is also thinking of a
  different playtest with friends, on a "combat" mode ([GDD 06](../../gdd/06-battles.md), parked), after a design
  round.
- **C4-4:** the owner asked whether C4 was not still to be done. C4 is these questions (plan §13: "the targets with
  the kits; R closes"; no play session was planned); it stays unticked until they are answered.

**Then** (owner, the same day): the escape fix and the new strength weights are done **before R closes**; walking
(along the ring too), turning in place, attacking, dodging, the Space skill and dropping the load all start the count
over; no play script for C4; the merge is prepared after the changes (plan §12, C4).

### F8b after C4: the escape fix and the weights (2026-12-03, Sonnet)

**The border escape** (`793faf3`, `BATTLE_VERSION` 15): `restartEscape` (`battle/src/state.ts`) is called by a step,
a dash cell, a turn, an attack and its wind-up, the dodge, Space, the riposte, the straight charge, a hit, a drop and
a pickup. The kits-off, "K+ off", lab and battle fixed hashes were re-recorded on purpose.

**The strength weights** (`8b791a0`): D27's rule (each DNA's mean win rate in the junction matrix, empty and
fighting, as either side) on `BATTLE_VERSION` 15 gives **■ 500 · ▲ 730 · ● 260 ‰** (F3's: 310 · 510 · 640). The
threat tests pin their own strengths.

**Interpretations to validate** (in P):

1. The AI no longer drops its load on an exit cell: with the fix, dropping there restarted its own escape, and a
   loaded, fleeing victim died 63% of the time with kits on and kits off (10% and 36% before). With this, 43% and
   36%. It still dodges on the ring: not dodging was worse (49% died with kits on).
2. A pickup restarts the count, as the drop does. A turn counts only when the facing changes, and an empty-bag drop
   does nothing. The tick of the act counts as the first tick of the new count, as the step onto the ring did.
3. A wanderer is still weighed as a circle, which the matrix does not measure.

**Measured again** (seeds 1–20 and 21–40, ×8, hard; "fix" is `793faf3`, "final" adds the weights):

| Criterion (seeds of 20) | F8b before C4, 1–20 | Fix, 1–20 · 21–40 | **Final, 1–20 · 21–40** |
|---|---|---|---|
| Crossing | 17 | 17 · 17 | 17 · 17 ❌ |
| First extra creep, min 8–15 | 17 | 17 · 17 | 16 · 17 ❌ |
| 80% of the map, min 20–60 | 20 | 20 · 20 | 20 · 20 ✅ |
| A wanderer alive ≥ 70% (mean) | 13 (74%) | 10 (74%) · 13 (78%) | 10 (70%) · 13 (74%) ❌ |
| Help joins | 20 | 20 · 20 | 20 · 20 ✅ |
| Both teams delivering at the end | 20 | 20 · 20 | 20 · 20 ✅ |
| Creep gap at the end, median ≤ 3 | 3.5 | 4 · 4.5 | 3 ✅ · 5.5 ❌ |
| 10–24 creeps at the end | 16 | 13 · 13 | 16 · 12 ❌ |
| Deaths per team | 7.0 | 7.0 · 6.0 | 9.1 · 8.1 |
| Creeps at the end, per team | 18.6 | 18.4 · 18.7 | 15.3 · 15.4 |
| D27 per team: drop and flee · drop and fight | 43 · 21 | 41 · 21, 40 · 22 | 2 · 53, 2 · 54 |
| **Shock:** back within 15 min | 0 | 0 · 0 | 0 · 0 ❌ |
| Shock: mean recovery, min (never) | 31 (1) · 34 (3) | 34 (1) · 35 (3) | 36 (8) · 37 (10) |
| Shock: creeps at the end, per team | 16.6 | 16.4 · 15.4 | 11.7 · 9.8 |
| Shock: matches ended before the clock | 1 | 1 · 3 | 8 · 10 |
| Shock: 80% of the map | — | 19 · 18 | 14 · 8 |

- **The fix alone moves the world little.** Its cost is in the battle: in the junction matrix a fleeing victim
  escapes 95% when empty (99% before) and **57% when loaded** (90% before); kits off, 90% and 64%, as before. The
  rest of the matrix: the aggressor wins 50% (empty victim that fights) and 58% (full).
- **The weights move the world a lot.** The hard bot fights where it fled, loses more creeps, and takes the other
  team out far more often: against easy 40 of 40, the easy side out in 25 (8 before C4); against normal 30 of 40
  (31 before), the normal side out in 7 (3 before). **After the shock the shocked world no longer recovers as before:**
  18 of 40 matches end early (17 concessions, 1 elimination; 4 concessions with the fix alone), and exploring fails
  on 18 of 40.
- Extortions against the hard bot paid: 4 of 32 (≤ 30% ✅). Loaded participants out by the border 0.9% ✅.
- **Tick cost** (`geo sim`, seeds 42 and 1, twice): 87–90 µs per world tick (95–106 before), still over ~75; accepted
  at C2.
- **`geo battle sweep`:** the 3 × 3 costs 53.3 ms per 2,400 ticks (over 50; K+ accepted 57.6 for P). Wins are
  informative: ▲ beats ■ 97–100% and ■ beats ● 96–100% in the lab's arenas; ▲ beats ● 70–77%.
- **`geo verify --seed 42 --ticks 57600`:** OK, 78 battles replayed. **`geo net --seed 42`:** 205 B/s per client,
  125.8 µs per send, 0 divergences in 115,200 checks; the worst battle's frames still fail, 20,123 B/s (≤ 16,384;
  mean 11,058). **`npm run soak`:** OK twice (at most 238 MB; the low "slowest" speed it prints is the last, partial
  sample at the world's end; every other sample is at 98% or more).

