// The kit's signs on a creep in the arena (M2 kits spec D17, U-2): the bar as
// a thin arc under it, the square's charge as streaks behind it, the raised
// guard as a thick bar on the triangle's face and the stun as a star over it.
// The dash is the glide the motion already draws, faded (arena-view.tsx).
// A melee wind-up (arcane duelist spec B-7): a ring around the creep that
// empties until the blow lands, and the cells it threatens marked on the
// floor, filling as the impact comes.
// The Riposte open to a press (arcane duelist spec B-50): a gold ring around
// the triangle that empties as the window runs out; a captured shot held on
// the side it will go back to; the melee Riposte's target in gold corners.

import type { BattleParams, Dir, ViewParticipant } from "@geometrix/battle";
import { arcDash } from "../map/shapes.ts";
import { COLORS } from "../map/colors.ts";
import { cellPoint, type Point } from "./interpolate.ts";
import { kitSigns, opportunityLeft, windupLeft } from "./kit.ts";

const STEP: Record<Dir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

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

/**
 * The melee Riposte's targets (B-18): gold corners around each, where it is
 * drawn now, over the creeps.
 */
export function RiposteTargets(props: {
  participants: readonly ViewParticipant[];
  drawn: ReadonlyMap<number, Point>;
}) {
  const marks = props.participants.flatMap((p) => {
    const { opportunity } = p.kit;
    if (opportunity?.kind !== "melee") return [];
    const at = props.drawn.get(opportunity.target);
    return at === undefined ? [] : [{ key: p.id, at }];
  });
  if (marks.length === 0) return null;
  const arm = 0.22;
  return (
    <g class="battle-riposte-targets" pointer-events="none">
      {marks.map(({ key, at }) => (
        <g
          key={key}
          fill="none"
          stroke={COLORS.opportunity}
          stroke-width={0.09}
          stroke-linecap="round"
        >
          {[
            [0, 0, 1, 1],
            [1, 0, -1, 1],
            [0, 1, 1, -1],
            [1, 1, -1, -1],
          ].map(([x, y, sx, sy]) => {
            const px = at.x + x!;
            const py = at.y + y!;
            return (
              <polyline
                key={`${x}${y}`}
                points={`${px},${py + sy! * arm} ${px},${py} ${px + sx! * arm},${py}`}
              />
            );
          })}
        </g>
      ))}
    </g>
  );
}

export function KitMarks({ p, params, tick, cx, cy, dx, dy }: Props) {
  const { bar } = kitSigns(p, params);
  const r = 0.7;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy}`;
  const windup = windupLeft(p, tick, params);
  const opportunity = opportunityLeft(p, tick, params);
  const held =
    p.kit.opportunity?.kind === "projectile" ? p.kit.opportunity : null;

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
          stroke={COLORS.opportunity}
          stroke-width={0.12}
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
      {held !== null &&
        (() => {
          // The captured shot past the facing's pointer, on the side it
          // goes back to (B-29).
          const [hx, hy] = STEP[held.dir];
          return (
            <circle
              class="battle-kit-held-shot"
              cx={cx + hx * 0.95}
              cy={cy + hy * 0.95}
              r={0.16}
              fill="#ffffff"
              stroke={COLORS.opportunity}
              stroke-width={0.08}
            />
          );
        })()}
    </g>
  );
}
