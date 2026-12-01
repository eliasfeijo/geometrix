// The kit's signs on a creep in the arena (M2 kits spec D17, U-2): the bar as
// a thin arc under it, the square's charge as streaks behind it, the raised
// guard as a thick bar on the triangle's face and the stun as a star over it.
// The dash is the glide the motion already draws, faded (arena-view.tsx).
// A melee wind-up (arcane duelist spec B-7): a ring around the creep that
// empties until the blow lands, and the cells it threatens marked on the
// floor, filling as the impact comes.
// The Riposte opportunity (arcane duelist spec B-50): a ring around the
// triangle that empties as the window runs out; the held shot as a small
// diamond when the kind is "projectile"; the melee target's cell marked when
// the kind is "melee".

import type { BattleParams, ViewParticipant } from "@geometrix/battle";
import { arcDash } from "../map/shapes.ts";
import { COLORS } from "../map/colors.ts";
import { cellPoint } from "./interpolate.ts";
import { kitSigns, windupLeft, opportunityLeft } from "./kit.ts";

type Props = {
  p: ViewParticipant;
  params: BattleParams;
  /** The view's tick, for the wind-up's countdown. */
  tick: number;
  cx: number;
  cy: number;
  /** The facing, as a step in cells. */
  dx: number;
  dy: number;
  /** The arena width, for the melee target cell. */
  width?: number;
  /** The current view's participants, to find the melee target's cell. */
  participants?: ViewParticipant[];
};

/** The cells a wind-up threatens, under the creeps. */
export function WindupCells(props: {
  p: ViewParticipant;
  params: BattleParams;
  tick: number;
  width: number;
  color: string;
}) {
  const { p, params, tick, width, color } = props;
  const { windup } = p.kit;
  if (windup === null) return null;
  const left = windupLeft(p, tick, params);
  return (
    <g class="battle-windup-cells" pointer-events="none">
      {windup.cells.map((cell) => {
        const { x, y } = cellPoint(width, cell);
        return (
          <rect
            key={cell}
            x={x + 0.08}
            y={y + 0.08}
            width={0.84}
            height={0.84}
            fill={color}
            fill-opacity={0.1 + 0.4 * (1 - left)}
            stroke={color}
            stroke-width={0.08}
            stroke-dasharray="0.2 0.12"
          />
        );
      })}
    </g>
  );
}

export function KitMarks({
  p,
  params,
  tick,
  cx,
  cy,
  dx,
  dy,
  width,
  participants,
}: Props) {
  const { bar } = kitSigns(p, params);
  const r = 0.7;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy}`;
  const windup = windupLeft(p, tick, params);
  const opportunity = opportunityLeft(p, tick, params);

  // Find the melee target's cell if this participant has a melee opportunity
  let meleeTargetCell: number | null = null;
  const opp = p.kit.opportunity;
  if (
    opp &&
    opp.kind === "melee" &&
    width !== undefined &&
    participants !== undefined
  ) {
    const target = participants.find((pt) => pt.id === opp.target);
    if (target !== undefined) {
      meleeTargetCell = target.cell;
    }
  }

  return (
    <g pointer-events="none">
      {windup > 0 && (
        <circle
          class="battle-kit-windup"
          cx={cx}
          cy={cy}
          r={0.58}
          fill="none"
          stroke={COLORS.dominated}
          stroke-width={0.1}
          stroke-dasharray={arcDash(0.58, windup)}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      )}
      {opportunity > 0 && (
        <circle
          class="battle-kit-opportunity"
          cx={cx}
          cy={cy}
          r={0.58}
          fill="none"
          stroke="#ffd600"
          stroke-width={0.1}
          stroke-dasharray={arcDash(0.58, opportunity)}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      )}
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
      {p.kit.opportunity && p.kit.opportunity.kind === "projectile" && (
        <polygon
          class="battle-kit-held-shot"
          points={`${cx},${cy - 0.25} ${cx + 0.25},${cy} ${cx},${cy + 0.25} ${cx - 0.25},${cy}`}
          fill="#ffd600"
          stroke="none"
        />
      )}
      {meleeTargetCell !== null && width !== undefined && (
        <g class="battle-kit-melee-target" pointer-events="none">
          {(() => {
            const { x, y } = cellPoint(width, meleeTargetCell);
            return (
              <rect
                key={`target${meleeTargetCell}`}
                x={x + 0.08}
                y={y + 0.08}
                width={0.84}
                height={0.84}
                fill="none"
                stroke="#ffd600"
                stroke-width={0.15}
                stroke-dasharray="0.15 0.1"
              />
            );
          })()}
        </g>
      )}
    </g>
  );
}
