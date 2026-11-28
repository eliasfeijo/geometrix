# M2 tasks — The DNA kits

**Status:** F2 done (2026-11-28); F3 next. Branches `m2/kits-f<n>-<slug>` (skill `commit`).
**Spec:** [spec.md](spec.md) · **Plan:** [plan.md](plan.md)

## F0 — Spec and plan

- [x] Design round with the owner (2026-11-25), recorded in GDD 02 and 06
- [x] The kits' details answered by the owner (D3–D8) and the spec approved (2026-11-25), in GDD 02, 05, 06 and 07
- [x] **Checkpoint:** the owner approves the plan (P1–P10) (2026-11-25)
- [x] The owner's second round (2026-11-28): the seam for progression, the triangle's lance and the reflecting guard
      (spec D21–D24, GDD 02 and 06)
- [x] **Checkpoint:** the owner approves the plan's amendment (P11–P14) (2026-11-28)

## F1 — The bar and the strike

- [x] The kits-off fixture: today's results (winner, ticks, each participant's outcome, HP and totals) for the
      `battle verify` seeds and a slice of the sweep, recorded before any rule changes, with its test (P6)
- [x] The `kits` params block in the schema, `params/battle.json` and the test params, with `checkConsistency` (§3)
- [x] `Participant.kit` in the state and the setup, with the skill by id from the DNA and the rules branching on it (P11), the view's `kit` fields; `BATTLE_VERSION` 7; the fixed hashes
- [x] Stage 3a (`kits.ts`): the hold, the release, the tap window; with the kit off, Space as today (B-1, B-2)
- [x] The square's strike: damage and stun by the charge; the stun stops walking, keeps the longer (SQ-1, SQ-2, B-4)
- [x] The countdown with the hold (B-3); the kits' events so far (D18); the fixture green with every kit off

**F1 record (2026-11-28).** `npm run check` green (140 files, 3,166 tests), `geo battle verify` deterministic, the
kits-off fixture (`apps/cli/test/kits-off.test.ts`) unchanged. `geo battle sweep` with `params/battle.json` (every
kit on, 9,200 battles): 3 × 3 median 38.9 s of battle, cost 41.4 ms per 2,400 ticks (target 50). No comparison with
the kits off yet (`--kits` is F4).

What F2 onwards needs to know:
- `kits.ts`: `stepKits` (stage 3a), `blow` (the strike's damage and stun), `byBar`, `resetHold`, `skillEnabled`.
  `resetHold` already zeroes `charged`. The stun counts down in the walk (stage 4), one per stunned tick.
- The test params have **every kit off** (`enabled` 0); a kits test turns its own on with `paramsWith`.
- The view's `kit.charging` is `held > 0 && charged > 0`, provisional until F2 writes `charged`. The frame's delta
  compares `kit` by value; `PROTOCOL_VERSION` is untouched (F6).
- `fixtures/lab-battle.json` was re-pinned (kits block off, version 7, new hash): the same commands.

Interpretations, to validate in the playtest:
1. The AI's `attack` with a skill on is already a tap (spec D15, brought from F4: a held Space that never comes up
   would silence it): one tap per decision, and a tap not yet out is dropped at the next decision.
2. Until F3, a triangle's or circle's release past the tap window fires its basic shot.
3. The params blocks are named by ability: `kits.strike`, `guard`, `fan`, `lance`, `dodge` (P11).
4. **Decided by the owner (2026-11-28):** every kit is off (`enabled` 0) in `params/battle.json` until K1, because the
   world server reads that file and only what passes K1 reaches the world (spec D20). F4's `--kits on` forces every
   switch on, and F5's lab form turns them on per battle; F6 writes what passed. The sweep above ran with them on.
5. The `strike` event is only the charged strike's; `stunned` is every stun's, a tap's included.

## F2 — The charge and the dodge

- [x] The charge: the bonus by the bar on the braked gain, the limit, its return with the attack's cooldown (SQ-3,
      SQ-5)
- [x] The charge's collision: the strike in the same tick with the bar's charge (SQ-4, P8)
- [x] The dodge command and its refusals; the dash before the walkers, one cell per tick (DG-1, P5)
- [x] Untouchable on the dash's ticks, against projectiles and blows (DG-2, P4); the dash onto an exit cell (DG-4)
- [x] The dodge's priority: resets the bar, ends the charge (DG-3); the load's cooldown (DG-5); the countdown drops it

**F2 record (2026-11-28).** `npm run check` green (140 files, 3,183 tests), `geo battle verify` deterministic, the
kits-off fixture unchanged. `geo battle sweep` (kits off, as `params/battle.json` is): 3 × 3 median 38.5 s of battle,
cost 39.7 ms per 2,400 ticks (target 50). The charge and the dodge with the kits on are measured in F4.

Decided by the owner (2026-11-28, spec SQ-5 and DG-3, GDD 06): after the collision's strike the hold is spent (a
release in the cooldown does nothing); after a dodge with Space held, the hold starts over.

What F3 onwards needs to know:
- New state: `kit.spent`. `BATTLE_VERSION` stays 7 (no kit is on in any world yet); the lab fixture's hash was
  re-pinned.
- `startDash` already sets `guard` to false; the guard's cooldown on that drop (TR-4) is F3's.
- `kit.dash` stays, with `cellsLeft` 0, until the next tick starts (`endDashes`): `dash !== null` is "untouchable".
  `enemyAt` skips a dashing creep, so shots and melee blows go through it; F3's lance gets that by using it.
- `chargeStrike` (combat.ts) is called from the walk (stage 4). New events: `dodge`, `charge`, `collision`.
- The gambits do not dodge or charge yet (F4); no page sends `dodge` (F5, F6).

Interpretations, to validate in the playtest:
1. The charge's time counts every tick with a walk intent and the bar held, blocked against rock too; not stunned ones.
2. The collision needs only Space down and the attack ready: even a one-tick hold walking into an enemy strikes.
3. A collision with a dashing enemy still spends the strike.
4. A dash blocked at once still spends the cooldown and is untouchable for that tick.
5. A dashing creep may attack, and a `face` command still turns it; the dash itself does not.
6. Space released on the dodge's own tick, the bar just reset, is a tap.

## F3 — The guard and the fan

- [x] The guard: up past the tap window, no walking, turning or attacking, down at a full bar or on release (TR-1,
      P7); the basic shot on release (TR-3); its cooldown (TR-4); the dodge drops it
- [x] Blocking face to face, the fan's too; the flank and the back hit; a blocked shot is not damage (TR-2)
- [x] Breaking the guard at half a bar (SQ-6, D13)
- [x] The reflection: the basic shot turns with the triangle's side, the damage by `reflectPermille`, the full range and
      its own speed; the fan only blocked; 0 only blocks (TR-2, TR-5, P12)
- [x] The lance: an instant hit up to its reach, past allies, stopped by rock; the shot with it off (TR-6, P13)
- [x] The fan: three lanes, the bar's range, the rock and the grid's edge, its cooldown and the basic one's (CI-1..CI-3)

**F3 record (2026-11-28).** `npm run check` green (141 files, 3,209 tests), `geo battle verify` deterministic, the
kits-off fixture unchanged. `geo battle sweep` (kits off): 3 × 3 median 38.5 s of battle, cost 39.4 ms per 2,400
ticks (target 50). The kits on are measured in F4.

What F4 onwards needs to know:
- `kits.ts`: `dropGuard` is the one way a guard comes down (and starts its cooldown); `resetHold` and `stepKits` now
  take the event log.
- A projectile carries `cellsPerSecond`, `range` and `fan`. `BATTLE_VERSION` stays 7: a world saved by an F2 build
  with a shot in flight would restore it without them (dev worlds are recreated).
- New events: `guard` (up, down), `blocked`, `reflected`, `guardBroken`, `fan`; the events list words them.
- `face` is refused while guarding. The AI does not hold yet, and its gambits still read the triangle's old reach
  (F4).

Interpretations, to validate in the playtest:
1. A Space still held after the guard drops (full, broken or dodged out of) fills the bar again after the cooldown,
   and the guard rises by itself (D9).
2. The release after such a drop, in the cooldown, is a basic attack, as a tap.
3. The bar counts from the press, so the guard is up from the tap window to the bar's end (about 1.85 s of the 2 s).
4. A guard released with the attack in cooldown fires nothing (TR-3).
5. The fan goes out whatever the attack's cooldown, and restarts it (CI-3).
6. A change of controller drops the guard, with its cooldown.
7. A reflected shot keeps the first shooter's range and speed, also when turned again, and its movement points.
8. The lance goes by its own switch, with the guard on or off.

## F4 — The gambits and the reports

- [x] The vocabulary: `charge`, `guard`, `fan`; possible only when ready (G-1); `dodge` with the dash (G-2)
- [x] The hold and the release by decisions (P2), with tests per action on text arenas
- [x] The lance's reach in `attack` and `meleeReach` (G-4, P13)
- [ ] The presets (D16, G-3); the wanderers' marksman with the fan
- [ ] `geo battle sweep --kits on,off` and `geo junction matrix --kits on,off`, with each kit's uses per battle (H-1,
      H-2, P9)
- [ ] A first sweep and matrix read with the kits, quoted here (the square against the circle, the AI's use of each
      kit, the 3 × 3 cost)

## F5 — The lab

- [ ] `input.ts`: the hold and its release, the double tap sending the dodge, the first tap still walking (U-1, P3)
- [ ] The drawing: the bar, the charge, the guard, the stun, the dash (U-2); the kits' events in the list
- [ ] `kit-panel.tsx`: the dominated creep's bar and cooldowns
- [ ] The kit switches in the setup form, kept in the exported log (U-3, P10); a lab log with kits in `battle verify`
- [ ] The gambits editor's new actions
- [ ] The PLAYTEST lab group for K1 (each DNA dominated against each, the AI with and without kits, the short blind
      session)
- [ ] **Checkpoint K1:** the owner plays each kit in the lab; each kit passes, changes or stays off

## F6 — The world

- [ ] The protocol: the dodge input, the frame's kit fields, `PROTOCOL_VERSION` (the next after R's)
- [ ] The world's battle screen: the input, the drawing and the panel (U-4)
- [ ] `params/battle.json` with the kits that passed K1
- [ ] `geo net` with a watcher (16 KB/s), `geo sim` 3 days of seed 42 (the wanderers against the square), `geo
      verify --seed 42`, `npm run soak`
- [ ] The K2 world battle script in PLAYTEST
- [ ] **Checkpoint K2:** a world battle against a wanderer and the bot; the spec §7 criteria; K closes
