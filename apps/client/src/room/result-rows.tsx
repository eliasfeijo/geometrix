// The result table of a room battle (M2 combat mode plan section 7.4, note
// 11), as the battle screen and the replay player show it: the world's with
// the player's name and kills instead of the load.

import type { BattleSummary } from "@geometrix/protocol";
import { sideColor } from "../battle/arena-view.tsx";
import { DNA_GLYPHS, sideLetter } from "../battle/labels.ts";
import { outcomeText } from "./battle-texts.ts";

export function ResultRows({ summary }: { summary: BattleSummary }) {
  return (
    <div class="battle-table-wrap">
      <table>
        <thead>
          <tr>
            <th>participante</th>
            <th>jogador</th>
            <th>desfecho</th>
            <th>HP</th>
            <th>dano dado</th>
            <th>recebido</th>
            <th>kills</th>
          </tr>
        </thead>
        <tbody>
          {summary.participants.map((p) => (
            <tr key={p.participant}>
              <td style={{ color: sideColor(p.side) }}>
                {DNA_GLYPHS[p.dna]} {p.name} ({sideLetter(p.side)})
              </td>
              <td>{p.player === null ? "IA" : p.name}</td>
              <td>{outcomeText(p.outcome)}</td>
              <td class="battle-num">
                {p.hp}/{p.maxHp}
              </td>
              <td class="battle-num">{p.dealt}</td>
              <td class="battle-num">{p.taken}</td>
              <td class="battle-num">{p.kills}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
