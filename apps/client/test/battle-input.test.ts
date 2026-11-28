import { describe, expect, test } from "vitest";
import {
  DOUBLE_TAP_MS,
  KeyboardInput,
  keyCommands,
  type KeyLike,
} from "../src/battle/input.ts";

const key = (code: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  code,
  shiftKey: false,
  repeat: false,
  ...extra,
});

describe("the keyboard (spec D13, plan P4)", () => {
  test("a held arrow is one intent on press and one on release", () => {
    const input = new KeyboardInput();
    expect(input.down(key("ArrowLeft"), 3).commands).toEqual([
      { type: "intent", id: 3, move: "left", attack: false },
    ]);
    // The key repeats while held: nothing more is sent.
    expect(input.down(key("ArrowLeft", { repeat: true }), 3)).toEqual({
      handled: true,
      commands: [],
    });
    expect(input.up(key("ArrowLeft"), 3).commands).toEqual([
      { type: "intent", id: 3, move: null, attack: false },
    ]);
  });

  test("WASD by position, and the last direction pressed wins", () => {
    const input = new KeyboardInput();
    input.down(key("KeyW"), 1);
    expect(input.down(key("KeyD"), 1).commands).toEqual([
      { type: "intent", id: 1, move: "right", attack: false },
    ]);
    // Releasing the newer one goes back to the one still held.
    expect(input.up(key("KeyD"), 1).commands).toEqual([
      { type: "intent", id: 1, move: "up", attack: false },
    ]);
  });

  test("Shift + a direction only turns", () => {
    const input = new KeyboardInput();
    expect(input.down(key("ArrowUp", { shiftKey: true }), 1).commands).toEqual([
      { type: "face", id: 1, dir: "up" },
    ]);
  });

  test("Space arms the latch and attacks while held", () => {
    const input = new KeyboardInput();
    expect(input.down(key("Space"), 2).commands).toEqual([
      { type: "attackOnce", id: 2 },
      { type: "intent", id: 2, move: null, attack: true },
    ]);
    input.down(key("ArrowDown"), 2);
    expect(input.up(key("Space"), 2).commands).toEqual([
      { type: "intent", id: 2, move: "down", attack: false },
    ]);
  });

  test("Q drops the bag and E picks up, and the held key rides on the intent", () => {
    const input = new KeyboardInput();
    expect(input.down(key("KeyQ"), 1).commands).toEqual([
      { type: "drop", id: 1 },
      { type: "intent", id: 1, move: null, attack: false, bag: "drop" },
    ]);
    expect(input.down(key("KeyQ", { repeat: true }), 1).commands).toEqual([]);
    expect(input.down(key("KeyE"), 1).commands).toEqual([
      { type: "pickup", id: 1 },
      { type: "intent", id: 1, move: null, attack: false, bag: "pickup" },
    ]);
    // Releasing the newer one goes back to the one still held, then to none.
    expect(input.up(key("KeyE"), 1).commands).toEqual([
      { type: "intent", id: 1, move: null, attack: false, bag: "drop" },
    ]);
    expect(input.up(key("KeyQ"), 1).commands).toEqual([
      { type: "intent", id: 1, move: null, attack: false },
    ]);
  });

  test("losing the keyboard lets go of the bag key too (spec S-4)", () => {
    const input = new KeyboardInput();
    input.down(key("KeyQ"), 1);
    expect(input.releaseAll(1)).toEqual([
      { type: "intent", id: 1, move: null, attack: false },
    ]);
  });

  test("Tab moves the domination and 0 releases it", () => {
    const input = new KeyboardInput();
    expect(input.down(key("Tab"), null)).toEqual({
      handled: true,
      commands: [],
      cycle: true,
    });
    expect(input.down(key("Digit0"), 1).release).toBe(true);
  });

  test("R restarts, P and Esc pause, once per press", () => {
    const input = new KeyboardInput();
    expect(input.down(key("KeyR"), 1)).toEqual({
      handled: true,
      commands: [],
      restart: true,
    });
    expect(input.down(key("KeyR", { repeat: true }), 1).restart).toBe(
      undefined,
    );
    expect(input.down(key("KeyP"), null).pause).toBe(true);
    expect(input.down(key("Escape"), 1).pause).toBe(true);
    expect(input.down(key("Escape", { repeat: true }), 1).pause).toBe(
      undefined,
    );
  });

  test("with Ctrl, Alt or Meta the key belongs to the browser", () => {
    const input = new KeyboardInput();
    expect(input.down(key("KeyR", { ctrlKey: true }), 1)).toEqual({
      handled: false,
      commands: [],
    });
    expect(input.down(key("ArrowUp", { altKey: true }), 1).handled).toBe(false);
    expect(input.down(key("Tab", { metaKey: true }), 1).handled).toBe(false);
  });

  test("without a dominated participant, game keys send nothing", () => {
    const input = new KeyboardInput();
    expect(input.down(key("ArrowUp"), null)).toEqual({
      handled: true,
      commands: [],
    });
    expect(input.down(key("KeyZ"), 1).handled).toBe(false);
  });

  test("what is held goes to the newly dominated participant", () => {
    const input = new KeyboardInput();
    input.down(key("ArrowRight"), 1);
    expect(input.retarget(2)).toEqual([
      { type: "intent", id: 2, move: "right", attack: false },
    ]);
    expect(input.releaseAll(2)).toEqual([
      { type: "intent", id: 2, move: null, attack: false },
    ]);
  });
});

describe("the double tap (kits spec U-1, plan P3)", () => {
  const press = (input: KeyboardInput, code: string, at: number) => {
    const result = input.down(key(code, { timeStamp: at }), 1);
    input.up(key(code), 1);
    return result;
  };

  test("a direction pressed again within the window dodges that way", () => {
    const input = new KeyboardInput();
    const first = press(input, "ArrowLeft", 1000);
    expect(first.dodge).toBeUndefined();
    expect(first.commands).toEqual([
      { type: "intent", id: 1, move: "left", attack: false },
    ]);
    const second = press(input, "KeyA", 1000 + DOUBLE_TAP_MS);
    expect(second.dodge).toEqual({ type: "dodge", id: 1, dir: "left" });
  });

  test("a late press or another direction does not", () => {
    const input = new KeyboardInput();
    press(input, "ArrowUp", 0);
    expect(press(input, "ArrowUp", DOUBLE_TAP_MS + 1).dodge).toBeUndefined();
    expect(press(input, "ArrowDown", DOUBLE_TAP_MS + 2).dodge).toBeUndefined();
  });

  test("a third press does not dodge again; Shift only turns", () => {
    const input = new KeyboardInput();
    press(input, "KeyD", 0);
    expect(press(input, "KeyD", 100).dodge).toBeDefined();
    expect(press(input, "KeyD", 200).dodge).toBeUndefined();
    const turn = key("KeyD", { shiftKey: true, timeStamp: 250 });
    expect(input.down(turn, 1).dodge).toBeUndefined();
  });

  test("the dodge goes out before the commands, and the first tap only walks", () => {
    const input = new KeyboardInput();
    const first = press(input, "ArrowRight", 0);
    expect(keyCommands(first)).toEqual([
      { type: "intent", id: 1, move: "right", attack: false },
    ]);
    const second = press(input, "ArrowRight", 100);
    expect(keyCommands(second)).toEqual([
      { type: "dodge", id: 1, dir: "right" },
      { type: "intent", id: 1, move: "right", attack: false },
    ]);
  });

  test("without a dominated participant there is no dodge", () => {
    const input = new KeyboardInput();
    const down = (at: number) =>
      input.down(key("ArrowLeft", { timeStamp: at }), null);
    down(0);
    expect(down(100).dodge).toBeUndefined();
    expect(keyCommands(down(200))).toEqual([]);
  });
});
