// The kit's signs on a creep in the arena (M2 kits spec D17, U-2): the bar as
// a thin arc under it, the square's charge as streaks behind it, the raised
// guard as a thick bar on the triangle's face and the stun as a star over it.
// The dash is the glide the motion already draws, faded (arena-view.tsx).

import type { BattleParams, ViewParticipant } from "@geometrix/battle";
import { COLORS } from "../map/colors.ts";
import { kitSigns } from "./kit.ts";

type Props = {
  p: ViewParticipant;
  params: BattleParams;
  cx: number;
  cy: number;
  /** The facing, as a step in cells. */
  dx: number;
  dy: number;
};

export function KitMarks({ p, params, cx, cy, dx, dy }: Props) {
  const { bar } = kitSigns(p, params);
  const r = 0.7;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy}`;
  return (
    <g pointer-events="none">
      {bar > 0 && (
        <path
          class="battle-kit-bar"
          d={arc}
          fill="none"
          stroke={bar >= 1 ? COLORS.dominated : COLORS.outline}
          stroke-width={0.14}
          pathLength={1}
          stroke-dasharray={`${bar} 1`}
        />
      )}
      {p.kit.charging &&
        [-0.28, 0, 0.28].map((side) => (
          <line
            key={side}
            class="battle-kit-charge"
            x1={cx - dx * 0.6 - dy * side}
            y1={cy - dy * 0.6 - dx * side}
            x2={cx - dx * (side === 0 ? 1.35 : 1.1) - dy * side}
            y2={cy - dy * (side === 0 ? 1.35 : 1.1) - dx * side}
            stroke={COLORS.outline}
            stroke-width={0.1}
            stroke-linecap="round"
          />
        ))}
      {p.kit.guard && (
        <line
          class="battle-kit-guard"
          x1={cx + dx * 0.72 - dy * 0.55}
          y1={cy + dy * 0.72 - dx * 0.55}
          x2={cx + dx * 0.72 + dy * 0.55}
          y2={cy + dy * 0.72 + dx * 0.55}
          stroke={COLORS.outline}
          stroke-width={0.24}
          stroke-linecap="round"
        />
      )}
      {p.kit.stunTicks > 0 && (
        <text
          class="battle-kit-stun"
          x={cx + 0.75}
          y={cy - 0.25}
          text-anchor="middle"
          font-size={0.8}
          fill={COLORS.dominated}
        >
          ✶
        </text>
      )}
    </g>
  );
}
