// A dialog over the room (M2 combat mode plan section 7.5).

import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";

export function Modal(props: {
  title: string;
  onClose(): void;
  children: ComponentChildren;
}) {
  const close = props.onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  return (
    <div class="room-modal-back" onClick={close}>
      <div
        class="panel room-modal"
        role="dialog"
        aria-label={props.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div class="room-modal-head">
          <h2>{props.title}</h2>
          <button class="ghost" aria-label="Fechar" onClick={close}>
            ✕
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
}
