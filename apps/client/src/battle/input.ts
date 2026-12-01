// The keyboard of a battle screen, the lab's and the world client's (lab spec
// D13, L-2; lab plan section 13, P4; junction plan P10): keys become the
// battle's commands for the dominated participant. Arrows or WASD hold the
// intent to walk (the last one pressed wins; on a rock or a creep the creep
// only turns); Shift + a direction only turns; Space held attacks, and its tap
// also arms the latch, so a quick tap still fires; Q drops the bag, E picks up,
// and while held they ride on the intent as its `bag`, which is what counts at
// the end of the countdown (spec S-4: a Q pressed and let go during it is
// discarded); Tab moves the domination to the next participant and 0 releases
// it; R restarts the battle and P or Esc pauses it (F5). Keys are read by
// position (`code`), so WASD works on any layout; with Ctrl, Alt or Meta they
// belong to the browser (Ctrl + R still reloads). A new intent goes out only
// when it changes: with latency, one message on press and one on release, never
// one per cell. With a kit on, the battle itself tells a tap from a hold by the
// ticks Space is down (kits plan P3); a direction pressed again within
// DOUBLE_TAP_MS of its last press asks for the dodge that way (kits spec U-1),
// the first press still walking.

import type { Bag, BattleCommand, Dir } from "@geometrix/battle";

/**
 * What the keyboard sends: the commands a participant takes from whoever
 * controls it (the world's battle inputs, junction C-2).
 */
export type InputCommand = Extract<
  BattleCommand,
  { type: "intent" | "attackOnce" | "face" | "drop" | "pickup" }
>;

/** The double tap's dash, a battle input too (kits plan section 6). */
export type DodgeCommand = Extract<BattleCommand, { type: "dodge" }>;

/** Everything a key result sends: its commands and, first, a dodge. */
export type SentCommand = InputCommand | DodgeCommand;

export type KeyLike = {
  code: string;
  shiftKey: boolean;
  repeat: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  /** When the key was pressed, in ms (the DOM event's `timeStamp`). */
  timeStamp?: number;
};

/** The double tap's window (kits plan P3): the input's, not the battle's. */
export const DOUBLE_TAP_MS = 250;

const MOVE_KEYS: Record<string, Dir> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};

/** What a key asks of the page. */
export type KeyResult = {
  /** The key belongs to the lab: the page stops its default. */
  handled: boolean;
  commands: InputCommand[];
  /**
   * A double tap's dodge, to send after the commands (kits spec U-1,
   * `keyCommands`): the press still walks, so the commands hold its intent.
   */
  dodge?: DodgeCommand;
  /** Tab: dominate the next participant. */
  cycle?: boolean;
  /** 0: release the domination. */
  release?: boolean;
  /** R: restart the battle with the same setup. */
  restart?: boolean;
  /** P or Esc: pause, or resume. */
  pause?: boolean;
};

const withModifier = (key: KeyLike) =>
  key.ctrlKey === true || key.altKey === true || key.metaKey === true;

const IGNORED: KeyResult = { handled: false, commands: [] };

const BAG_KEYS: Record<string, Bag> = { KeyQ: "drop", KeyE: "pickup" };

type Sent = { move: Dir | null; attack: boolean; bag: Bag | null };

export class KeyboardInput {
  /** Direction keys held, the last pressed at the end. */
  private held: Dir[] = [];
  private attack = false;
  /** Bag keys held (Q, E), the last pressed at the end. */
  private bags: Bag[] = [];
  /** When each direction was last pressed, for the double tap. */
  private taps = new Map<Dir, number>();
  /** The last intent sent, to send only changes. */
  private sent: Sent = { move: null, attack: false, bag: null };

  /** The direction held to walk (the last pressed), or null. */
  get moving(): Dir | null {
    return this.held.at(-1) ?? null;
  }

  /** A key pressed; `id` is the dominated participant, if any. */
  down(key: KeyLike, id: number | null): KeyResult {
    if (withModifier(key)) return IGNORED;
    if (key.code === "KeyR") {
      return key.repeat
        ? { handled: true, commands: [] }
        : { handled: true, commands: [], restart: true };
    }
    if (key.code === "KeyP" || key.code === "Escape") {
      return key.repeat
        ? { handled: true, commands: [] }
        : { handled: true, commands: [], pause: true };
    }
    if (key.code === "Tab") return { handled: true, commands: [], cycle: true };
    if (key.code === "Digit0" || key.code === "Numpad0") {
      return { handled: true, commands: [], release: true };
    }
    const dir = MOVE_KEYS[key.code];
    const known =
      dir !== undefined || ["Space", "KeyQ", "KeyE"].includes(key.code);
    if (!known) return IGNORED;
    if (key.repeat || id === null) return { handled: true, commands: [] };
    const commands: InputCommand[] = [];
    let dodge: KeyResult["dodge"];
    if (dir !== undefined) {
      if (!key.shiftKey && key.timeStamp !== undefined) {
        const last = this.taps.get(dir);
        if (last !== undefined && key.timeStamp - last <= DOUBLE_TAP_MS) {
          dodge = { type: "dodge", id, dir };
          // A third press starts over: it does not dodge again by itself.
          this.taps.delete(dir);
        } else {
          this.taps.set(dir, key.timeStamp);
        }
      }
      if (key.shiftKey) {
        commands.push({ type: "face", id, dir });
      } else {
        this.held = [...this.held.filter((d) => d !== dir), dir];
      }
    } else if (key.code === "Space") {
      this.attack = true;
      commands.push({ type: "attackOnce", id });
    } else {
      const bag = BAG_KEYS[key.code]!;
      this.bags = [...this.bags.filter((b) => b !== bag), bag];
      commands.push({ type: bag, id });
    }
    const result: KeyResult = {
      handled: true,
      commands: [...commands, ...this.intent(id)],
    };
    return dodge === undefined ? result : { ...result, dodge };
  }

  /** A key released. */
  up(key: KeyLike, id: number | null): KeyResult {
    const dir = MOVE_KEYS[key.code];
    if (dir !== undefined) {
      this.held = this.held.filter((d) => d !== dir);
    } else if (key.code === "Space") {
      this.attack = false;
    } else if (BAG_KEYS[key.code] !== undefined) {
      this.bags = this.bags.filter((b) => b !== BAG_KEYS[key.code]);
    } else {
      return IGNORED;
    }
    return { handled: true, commands: id === null ? [] : this.intent(id) };
  }

  /** The page lost the keyboard (blur): everything is released. */
  releaseAll(id: number | null): InputCommand[] {
    this.held = [];
    this.attack = false;
    this.bags = [];
    this.taps.clear();
    return id === null ? [] : this.intent(id);
  }

  /**
   * The domination moved to `id`: it starts still (spec D12), so what is
   * still held goes to it again.
   */
  retarget(id: number): InputCommand[] {
    this.sent = { move: null, attack: false, bag: null };
    this.taps.clear();
    return this.intent(id);
  }

  /** The intent, if it changed; `bag` only while a bag key is held. */
  private intent(id: number): InputCommand[] {
    const move = this.held.at(-1) ?? null;
    const bag = this.bags.at(-1) ?? null;
    const { sent } = this;
    if (move === sent.move && this.attack === sent.attack && bag === sent.bag) {
      return [];
    }
    this.sent = { move, attack: this.attack, bag };
    const intent = { type: "intent" as const, id, move, attack: this.attack };
    return [bag === null ? intent : { ...intent, bag }];
  }
}

/**
 * What a key result sends, in order: the commands, then the double tap's
 * dodge, in the same tick, so the dash goes out with the first press's walk
 * (kits spec U-1). Last, a Shadow Step clears the walk the pressed key just
 * asked for (arcane duelist spec B-38a); a dash ignores the intent either
 * way.
 */
export function keyCommands(result: KeyResult): SentCommand[] {
  return result.dodge === undefined
    ? result.commands
    : [...result.commands, result.dodge];
}
