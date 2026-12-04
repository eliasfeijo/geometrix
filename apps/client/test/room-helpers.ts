// A room as the client tests see it: the welcome, the view and a battle's
// opening and frames built with the battle package.

import {
  battleView,
  createBattle,
  DEFAULT_PRESETS,
  parseBattleParams,
  presetGambits,
  stepBattle,
  type BattleState,
  type Dna,
  type ParticipantSetup,
} from "@geometrix/battle";
import type {
  BattleFrameMessage,
  RoomArena,
  RoomBattleOpenMessage,
  RoomView,
  RoomWelcomeMessage,
} from "@geometrix/protocol";
import {
  diffBattleView,
  emptyBattleSent,
  PROTOCOL_VERSION,
  type BattleSent,
} from "@geometrix/protocol/stream";
import battleJson from "../../../params/battle.json?raw";
import duel from "../../../params/arenas/room/duelo-1x1.txt?raw";

export const PARAMS = parseBattleParams(JSON.parse(battleJson));

const DUEL_ROWS = duel.trimEnd().split("\n");

const arena = (
  name: string,
  zones: number,
  smallestZone: number,
): RoomArena => ({
  name,
  label: name,
  width: 25,
  height: 17,
  zones,
  smallestZone,
  rows: DUEL_ROWS,
});

export const ARENAS: RoomArena[] = [
  arena("duelo-1x1", 2, 1),
  arena("3x3", 2, 3),
  arena("5x5", 2, 5),
  arena("tres-1x1x1", 3, 1),
  arena("tres-3x3x3", 3, 3),
  arena("tres-5x5x5", 4, 5),
  arena("aberta", 4, 5),
];

export function roomView(patch: Partial<RoomView> = {}): RoomView {
  return {
    code: "K7Q2M9XA4T3B",
    title: null,
    admin: 1,
    players: [
      {
        id: 1,
        name: "Elias",
        mode: "play",
        connected: true,
        rttMs: 12,
        away: false,
        alternateDna: true,
        removed: false,
      },
      {
        id: 2,
        name: "Lia",
        mode: "watch",
        connected: true,
        rttMs: null,
        away: false,
        alternateDna: true,
        removed: false,
      },
    ],
    form: {
      arena: "duelo-1x1",
      sides: [
        [{ kind: "human", player: 1, dna: "square", locked: false }],
        [{ kind: "human", player: null, dna: "triangle", locked: false }],
      ],
    },
    params: PARAMS,
    score: [],
    phase: "waiting",
    battles: 0,
    battle: null,
    training: [],
    startIssue: "humanPlaceEmpty",
    open: false,
    autoStartMs: null,
    ...patch,
  };
}

export function welcome(patch: Partial<RoomView> = {}): RoomWelcomeMessage {
  return {
    type: "roomWelcome",
    protocol: PROTOCOL_VERSION,
    playerId: 1,
    arenas: ARENAS,
    presets: ["frontline", "marksman", "skirmisher"],
    defaultParams: PARAMS,
    resultMs: 45000,
    pauseCountdownMs: 3000,
    questionnaireAfter: null,
    startDelayMs: null,
    room: roomView(patch),
  };
}

function fighter(name: string, dna: Dna): ParticipantSetup {
  return {
    name,
    dna,
    hp: 100,
    maxHp: 100,
    carry: { materia: 0, cristal: 0 },
    capacity: 10,
    gambits: presetGambits(DEFAULT_PRESETS[dna]),
    reaction: "hard",
  };
}

export type TestBattle = {
  state: BattleState;
  open(training?: boolean, battle?: number): RoomBattleOpenMessage;
  /** The frame of the next tick. */
  frame(battle?: number): BattleFrameMessage;
};

/** A duel: Elias (player 1) against a bot. */
export function testBattle(): TestBattle {
  const setup = {
    rule: "grid" as const,
    arena: DUEL_ROWS,
    seed: 7,
    sides: [[fighter("Elias", "square")], [fighter("Círculo (bot)", "circle")]],
  };
  const state = createBattle(setup, PARAMS);
  const sent: BattleSent = emptyBattleSent();
  return {
    state,
    open(training = false, battle = 1) {
      const view = battleView(state);
      diffBattleView(sent, view);
      return {
        type: "roomBattleOpen",
        battle,
        training,
        arenaName: "duelo-1x1",
        arena: state.arena,
        params: PARAMS,
        seats: [
          {
            participant: 1,
            side: 0,
            place: 0,
            player: 1,
            name: "Elias",
            reaction: null,
          },
          {
            participant: 2,
            side: 1,
            place: 0,
            player: null,
            name: "Círculo (bot)",
            reaction: "hard",
          },
        ],
        view,
      };
    },
    frame(battle = 1) {
      const events = stepBattle(state, []);
      return {
        type: "battleFrame",
        battleId: battle,
        delta: diffBattleView(sent, battleView(state)),
        events,
      };
    },
  };
}
