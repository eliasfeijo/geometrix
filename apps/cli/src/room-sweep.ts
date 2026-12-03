// geo battle sweep --room (M2 combat mode spec section 7, plan P18): each
// arena preset of the room at its format, AI against AI, every participant
// hard and under its DNA's default preset, with the room's battle params,
// seeds 1-100. It reports the median duration, the share of draws, the wins
// per side and the cost; informational, since V1 judges the presets. Writes
// runs/<id>/battle.md and battle.csv.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  defaultGambits,
  DNAS,
  type BattleParams,
  type Dna,
  type ParticipantSetup,
} from "@geometrix/battle";
import {
  arenaCatalog,
  arenaFits,
  type RoomArena,
} from "@geometrix/server/room";
import {
  BATTLE_FILES,
  quantile,
  resolve,
  worldKits,
  type BattleRecord,
} from "./battle.ts";
import { table } from "./format.ts";

/** A preset at its format. */
export type RoomFormat = {
  arena: string;
  sides: number;
  perSide: number;
  /** Not one of the six presets' formats: the arena's other use. */
  extra?: boolean;
};

export const ROOM_FORMATS: readonly RoomFormat[] = [
  { arena: "duelo-1x1", sides: 2, perSide: 1 },
  { arena: "3x3", sides: 2, perSide: 3 },
  { arena: "5x5", sides: 2, perSide: 5 },
  { arena: "tres-1x1x1", sides: 3, perSide: 1 },
  { arena: "tres-3x3x3", sides: 3, perSide: 3 },
  { arena: "tres-5x5x5", sides: 3, perSide: 5 },
  // Four sides use the largest three-side arena's fourth zone (spec D17).
  { arena: "tres-5x5x5", sides: 4, perSide: 5, extra: true },
];

/** The share of draws no preset should pass (spec section 7). */
export const MAX_DRAW_PERMILLE = 250;

export function formatName(format: RoomFormat): string {
  return new Array<number>(format.sides).fill(format.perSide).join("x");
}

const DNA_GLYPHS: Record<Dna, string> = {
  square: "■",
  triangle: "▲",
  circle: "●",
};

/** A side of several creeps: one of each DNA, then again from the square. */
function teamOf(perSide: number): Dna[] {
  return Array.from({ length: perSide }, (_, i) => DNAS[i % DNAS.length]!);
}

/**
 * The DNAs of each battle of a format, side by side. Teams are the same on
 * every side, so the wins per side measure the arena; with one creep per
 * side, every assignment of the DNAs to the sides runs, for the same reason.
 */
export function compositions(format: RoomFormat): Dna[][][] {
  if (format.perSide > 1) {
    return [Array.from({ length: format.sides }, () => teamOf(format.perSide))];
  }
  let list: Dna[][][] = [[]];
  for (let side = 0; side < format.sides; side++) {
    list = list.flatMap((sides) => DNAS.map((dna) => [...sides, [dna]]));
  }
  return list;
}

function fighter(dna: Dna): ParticipantSetup {
  const { maxHp, capacity } = worldKits()[dna];
  return {
    name: dna,
    dna,
    hp: maxHp,
    maxHp,
    carry: { materia: 0, cristal: 0 },
    capacity,
    gambits: defaultGambits(dna),
    reaction: "hard",
  };
}

export type RoomRecord = BattleRecord & { composition: string };

export type RoomCell = {
  format: RoomFormat;
  arena: RoomArena;
  records: RoomRecord[];
};

export type RoomSweepOptions = {
  id: string;
  /** The room's battle params (roomBattleParams). */
  params: BattleParams;
  paramsSource: string;
  seeds: number[];
  formats?: readonly RoomFormat[];
};

export type RoomSweepResult = {
  options: RoomSweepOptions;
  cells: RoomCell[];
  wallSeconds: number;
};

export function roomSweep(
  options: RoomSweepOptions,
  clock: () => number = () => performance.now(),
): RoomSweepResult {
  const start = clock();
  const catalog = arenaCatalog();
  const cells = (options.formats ?? ROOM_FORMATS).map((format) => {
    const arena = catalog.find((a) => a.name === format.arena);
    const places = new Array<number>(format.sides).fill(format.perSide);
    if (arena === undefined || !arenaFits(arena, places)) {
      throw new Error(`${format.arena} does not fit ${formatName(format)}`);
    }
    const records = compositions(format).flatMap((dnas) => {
      const composition = dnas
        .map((side) => side.map((d) => DNA_GLYPHS[d]).join(""))
        .join(" × ");
      const sides = dnas.map((side) => side.map(fighter));
      const scenario = {
        id: `${formatName(format)} ${composition}`,
        group: "team" as const,
        label: composition,
        sides,
      };
      return options.seeds.map((seed): RoomRecord => ({
        ...resolve(
          scenario,
          arena.name,
          arena.rows,
          seed,
          options.params,
          clock,
        ),
        composition,
      }));
    });
    return { format, arena, records };
  });
  return { options, cells, wallSeconds: (clock() - start) / 1000 };
}

export type RoomStats = {
  battles: number;
  /** Wins per side. */
  wins: number[];
  /** No winner: the inactivity clock, both sides gone at once, or cut. */
  draws: number;
  /** The draws the inactivity clock gave. */
  idleDraws: number;
  cut: number;
  /** Battle seconds: p10, median, p90, max. */
  seconds: [number, number, number, number];
  /** Wall ms per battle: median, p95; and per 2 400 ticks, median. */
  ms: [number, number];
  msPer2400: number;
};

const ascending = (values: number[]) => [...values].sort((a, b) => a - b);

export function roomStats(
  records: readonly BattleRecord[],
  sides: number,
  params: BattleParams,
): RoomStats {
  const wins = new Array<number>(sides).fill(0);
  for (const r of records) {
    if (r.winnerSide !== null) wins[r.winnerSide]! += 1;
  }
  const draws = records.filter((r) => r.winnerSide === null);
  const seconds = ascending(
    records.map((r) => r.ticks / params.tick.ticksPerSecond),
  );
  const ms = ascending(records.map((r) => r.ms));
  return {
    battles: records.length,
    wins,
    draws: draws.length,
    idleDraws: draws.filter((r) => r.idle).length,
    cut: records.filter((r) => r.cut).length,
    seconds: [
      quantile(seconds, 0.1),
      quantile(seconds, 0.5),
      quantile(seconds, 0.9),
      seconds.at(-1) ?? Number.NaN,
    ],
    ms: [quantile(ms, 0.5), quantile(ms, 0.95)],
    msPer2400: quantile(
      ascending(records.map((r) => (r.ms * 2400) / r.ticks)),
      0.5,
    ),
  };
}

const pct = (part: number, whole: number) =>
  whole === 0 ? "—" : `${((part * 100) / whole).toFixed(1)}%`;
const secs = (s: number) => `${s.toFixed(1)} s`;
const msText = (ms: number) => `${ms.toFixed(1)} ms`;
const sideName = (side: number) => String.fromCharCode(65 + side);

export function renderRoomReport(result: RoomSweepResult): string {
  const { options, cells } = result;
  const { params, seeds } = options;
  const battles = cells.reduce((n, c) => n + c.records.length, 0);
  const rows = cells.map((c) => ({
    cell: c,
    stats: roomStats(c.records, c.format.sides, params),
  }));
  const label = (c: RoomCell) =>
    `${formatName(c.format)} em \`${c.arena.name}\` (${c.arena.width} × ${c.arena.height})${c.format.extra ? " (extra)" : ""}`;
  const out: string[] = [
    `# geo battle sweep --room — ${options.id}`,
    "",
    `Params: ${options.paramsSource} · inatividade ${params.inactivity.timeoutMs / 1000} s · seeds ${seeds[0]}–${seeds.at(-1)} (${seeds.length}) · ${battles} batalhas · ${result.wallSeconds.toFixed(1)} s`,
    "",
    "Todos pela IA na reação difícil, com o preset do DNA, HP cheio e sem carga. Nos times, os lados têm a mesma composição (3: ■▲●; 5: ■▲●■▲). Com 1 por lado, cada distribuição de DNAs pelos lados roda em todas as seeds. Assim as vitórias por lado medem a arena, não o DNA. Informativo: o V1 julga os presets.",
    "",
    "## Arenas no seu formato",
    "",
    table(
      [
        "Formato",
        "Batalhas",
        "Duração p10 · mediana · p90 · máx.",
        "Empates (por inatividade)",
        `Alvo ≤ ${MAX_DRAW_PERMILLE / 10}%`,
        "Vitórias por lado",
      ],
      rows.map(({ cell, stats: s }) => [
        label(cell),
        String(s.battles),
        `${secs(s.seconds[0])} · **${secs(s.seconds[1])}** · ${secs(s.seconds[2])} · ${secs(s.seconds[3])}`,
        `${pct(s.draws, s.battles)} (${pct(s.idleDraws, s.battles)})${s.cut > 0 ? `, ${s.cut} cortadas` : ""}`,
        s.draws * 1000 <= MAX_DRAW_PERMILLE * s.battles ? "ok" : "**acima**",
        s.wins
          .map((w, side) => `${sideName(side)} ${pct(w, s.battles)}`)
          .join(" · "),
      ]),
    ),
    "",
    "## Custo",
    "",
    `Tempo de parede por batalha nesta máquina; por 2 400 ticks são 2 min de batalha. Um tick ao vivo tem ${1000 / params.tick.ticksPerSecond} ms.`,
    "",
    table(
      ["Formato", "Por batalha: mediana · p95", "Por 2 400 ticks (mediana)"],
      rows.map(({ cell, stats: s }) => [
        label(cell),
        `${msText(s.ms[0])} · ${msText(s.ms[1])}`,
        msText(s.msPer2400),
      ]),
    ),
    "",
  ];
  for (const { cell } of rows.filter((r) => r.cell.format.perSide === 1)) {
    const names = [...new Set(cell.records.map((r) => r.composition))];
    out.push(`## ${formatName(cell.format)}, por distribuição de DNAs`, "");
    out.push(
      table(
        ["Lados", "Mediana", "Empates", "Vitórias por lado"],
        names.map((name) => {
          const s = roomStats(
            cell.records.filter((r) => r.composition === name),
            cell.format.sides,
            params,
          );
          return [
            name,
            secs(s.seconds[1]),
            pct(s.draws, s.battles),
            s.wins.map((w) => pct(w, s.battles)).join(" / "),
          ];
        }),
      ),
      "",
    );
  }
  return out.join("\n");
}

function csv(result: RoomSweepResult): string {
  const lines = ["format,arena,composition,seed,winner_side,ticks,ms,idle,cut"];
  for (const cell of result.cells) {
    for (const r of cell.records) {
      lines.push(
        [
          formatName(cell.format),
          cell.arena.name,
          r.composition,
          r.seed,
          r.winnerSide ?? "",
          r.ticks,
          r.ms.toFixed(3),
          r.idle ? 1 : 0,
          r.cut ? 1 : 0,
        ].join(","),
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

export function writeRoomSweep(dir: string, result: RoomSweepResult): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, BATTLE_FILES.report), renderRoomReport(result));
  writeFileSync(join(dir, BATTLE_FILES.csv), csv(result));
}
