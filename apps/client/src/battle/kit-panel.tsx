// The dominated creep's panel (M2 kits spec D17, U-2): its skill's bar and the
// cooldowns of the skill and of the dodge.

import type { BattleParams, Skill, ViewParticipant } from "@geometrix/battle";
import { kitSigns } from "./kit.ts";

const SKILL_LABELS: Record<Skill, string> = {
  strike: "Golpe",
  guard: "Guarda",
  fan: "Leque",
};

type Props = { p: ViewParticipant; params: BattleParams };

export function KitPanel({ p, params }: Props) {
  const kit = kitSigns(p, params);
  const ready = (on: boolean, ticks: number) => {
    if (!on) return "desligada";
    if (ticks === 0) return "pronta";
    return `${(ticks / params.tick.ticksPerSecond).toFixed(1)} s`;
  };
  return (
    <section class="battle-panel battle-kit">
      <h2>Kit de {p.name}</h2>
      <meter
        class="battle-kit-meter"
        aria-label="Barra"
        min={0}
        max={1}
        value={kit.bar}
      />
      <dl>
        <dt>{SKILL_LABELS[kit.skill]}</dt>
        <dd>{ready(kit.skillOn, kit.skillCooldownTicks)}</dd>
        <dt>Esquiva</dt>
        <dd>{ready(kit.dodgeOn, kit.dodgeCooldownTicks)}</dd>
      </dl>
    </section>
  );
}
