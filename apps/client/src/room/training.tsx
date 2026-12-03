// "Treinar" (M2 combat mode spec T-1, D24; plan section 7.5, note 12): a
// private 1 × 1 against an easy bot, with one's own DNA and the bot's.

import { DNAS, type Dna } from "@geometrix/battle";
import { useState } from "preact/hooks";
import { useRoom, useRoomView } from "./context.ts";
import { dnaText, placeOf } from "./format.ts";
import { Modal } from "./modal.tsx";

export function TrainingDialog({ onClose }: { onClose(): void }) {
  const { control } = useRoom();
  const { view, me } = useRoomView()!;
  const [dna, setDna] = useState<Dna>(
    placeOf(view.form, me.id)?.at.dna ?? "square",
  );
  const [botDna, setBotDna] = useState<Dna>("square");
  const start = async (event: Event) => {
    event.preventDefault();
    if (await control.send({ type: "train", dna, botDna })) onClose();
  };
  return (
    <Modal title="Treinar" onClose={onClose}>
      <form class="room-dialog" onSubmit={(e) => void start(e)}>
        <p>Um 1 × 1 contra um bot fácil, só para você. Não conta no placar.</p>
        <DnaPick label="Seu DNA" value={dna} onPick={setDna} />
        <DnaPick label="DNA do bot" value={botDna} onPick={setBotDna} />
        <div class="room-buttons">
          <button class="primary">Começar</button>
          <button type="button" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DnaPick(props: { label: string; value: Dna; onPick(dna: Dna): void }) {
  return (
    <label class="room-rule">
      <span>{props.label}</span>
      <select
        value={props.value}
        onChange={(e) => props.onPick(e.currentTarget.value as Dna)}
      >
        {DNAS.map((d) => (
          <option key={d} value={d}>
            {dnaText(d)}
          </option>
        ))}
      </select>
    </label>
  );
}
