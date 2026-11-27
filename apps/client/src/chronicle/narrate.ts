// Events as sentences (M2 encontro spec K-3, D17, plan section 9): each event
// of the sim becomes one sentence of the phrase bank, picked by a number of
// the event itself, (tick × 7919 + index) mod n, so every client and the
// replay read the same one. The sentence comes as segments, so the panel can
// make the creeps' names clickable.

import type { CreepRef, Stock, TeamEvent } from "@geometrix/sim";
import { stockText, teamName } from "../format.ts";
import { teamList } from "../match-end.ts";
import { TEMPLATES } from "./templates.ts";

/** A piece of a sentence: plain text, or a creep to name (and click). */
export type Segment = string | { creep: CreepRef };

/** The variant of an event in a list of n (plan section 9). */
export function variant(event: Pick<TeamEvent, "tick" | "index">, n: number) {
  return (event.tick * 7919 + event.index) % n;
}

const pick = (event: TeamEvent, list: readonly string[]) =>
  list[variant(event, list.length)]!;

/** The template of an event and what fills its placeholders. */
function template(event: TeamEvent): {
  text: string;
  creeps: Record<string, CreepRef>;
  values: Record<string, string>;
} {
  switch (event.type) {
    case "encounter": {
      const voice = TEMPLATES.encounter[event.intent][event.aggressor.dna];
      const prefix = event.mutual ? pick(event, TEMPLATES.mutual) : "";
      return {
        text: prefix + pick(event, voice),
        creeps: { aggressor: event.aggressor, victim: event.victim },
        values: { demand: stockText(event.demand ?? zero) },
      };
    }
    case "reaction":
      return {
        text: pick(event, TEMPLATES.reaction[event.choice][event.creep.dna]),
        creeps: { creep: event.creep },
        values: {},
      };
    case "paid":
      return {
        text: pick(event, TEMPLATES.paid),
        creeps: { from: event.from, to: event.to },
        values: { amount: stockText(event.amount) },
      };
    case "battleOpened":
      return {
        text: pick(
          event,
          event.cause === "wanderer"
            ? TEMPLATES.battleOpenedByWanderer
            : TEMPLATES.battleOpened[event.cause],
        ),
        creeps: {
          first: event.sides[0]!.creeps[0]!,
          second: event.sides[1]!.creeps[0]!,
        },
        values: {},
      };
    case "battleJoined":
      return {
        text: pick(
          event,
          event.creep.team === null
            ? TEMPLATES.battleJoinedByWanderer
            : TEMPLATES.battleJoined[event.creep.dna],
        ),
        creeps: { creep: event.creep },
        values: {},
      };
    case "battleLeft":
      return {
        text: pick(
          event,
          event.reason === "idle"
            ? TEMPLATES.battleLeft.idle
            : event.creep.team === null
              ? TEMPLATES.battleLeft.edgeWanderer
              : TEMPLATES.battleLeft.edge[event.creep.dna],
        ),
        creeps: { creep: event.creep },
        values: {},
      };
    case "battleEnded":
      return {
        text: pick(
          event,
          event.reason === "won" && event.winner?.team === null
            ? TEMPLATES.battleEnded.wanderers
            : TEMPLATES.battleEnded[event.reason],
        ),
        creeps: {},
        values: { team: teamName(event.winner?.team ?? -1) },
      };
    case "died":
      return {
        text: pick(
          event,
          event.firstBlood
            ? TEMPLATES.firstBlood[event.by === null ? "alone" : event.by.dna]
            : event.by === null
              ? TEMPLATES.died.alone
              : TEMPLATES.died.killed,
        ),
        creeps:
          event.by === null
            ? { creep: event.creep }
            : { creep: event.creep, by: event.by },
        values: {},
      };
    case "teamOut":
      return {
        text: pick(
          event,
          event.how === "eliminated"
            ? TEMPLATES.teamOut.eliminated
            : event.bot
              ? TEMPLATES.teamOut.bot
              : TEMPLATES.teamOut.conceded,
        ),
        creeps: {},
        values: { team: teamName(event.team) },
      };
    case "concedeVoteOpened":
      return {
        text: pick(event, TEMPLATES.concedeVoteOpened),
        creeps: {},
        values: { team: teamName(event.team) },
      };
    case "concedeVoteClosed":
      return {
        text: pick(event, TEMPLATES.concedeVoteClosed[event.outcome]),
        creeps: {},
        values: { team: teamName(event.team) },
      };
    case "worldEnded": {
      const { how, winner, teams } = event.result;
      return {
        text: pick(
          event,
          TEMPLATES.worldEnded[how === "lastTeam" ? "won" : how],
        ),
        creeps: {},
        values: { team: teamName(winner), teams: teamList(teams) },
      };
    }
    case "pickedUp":
      return {
        text: pick(event, TEMPLATES.pickedUp),
        creeps: { creep: event.creep },
        values: { taken: stockText(event.taken) },
      };
    case "dropped":
      return {
        text: pick(event, TEMPLATES.dropped),
        creeps: { creep: event.creep },
        values: { cargo: stockText(event.cargo) },
      };
    case "born":
      return {
        text: pick(event, TEMPLATES.born[event.creep.dna]),
        creeps: { creep: event.creep },
        values: {},
      };
    case "wandererBorn":
      return {
        text: pick(event, TEMPLATES.wandererBorn),
        creeps: { creep: event.wanderer },
        values: {},
      };
  }
}

/**
 * What a battle among the end's best moments adds to its sentence (GDD 01
 * "The moments on the end screen"): how many entered it, whether wanderers
 * were in it, what the winners took and what was left as spoils.
 */
export function battleDetail(event: TeamEvent): string | null {
  if (event.type !== "battleEnded") return null;
  const taken = event.loot.reduce(
    (sum, l) => ({
      materia: sum.materia + l.taken.materia,
      cristal: sum.cristal + l.taken.cristal,
    }),
    zero,
  );
  const wanderers = event.sideTeams.includes(null);
  const parts = [
    `${event.entered} combatentes${wanderers ? ", com andarilhos" : ""}`,
  ];
  if (taken.materia + taken.cristal > 0) {
    const who =
      event.winner?.team === null
        ? "os andarilhos levaram"
        : "o vencedor levou";
    parts.push(`${who} ${stockText(taken)}`);
  }
  if (event.spoiled.materia + event.spoiled.cristal > 0) {
    parts.push(`em despojos: ${stockText(event.spoiled)}`);
  }
  return parts.join(" · ");
}

const zero: Stock = { materia: 0, cristal: 0 };

/** The sentence of an event, as segments; a placeholder left over stays as is. */
export function narrate(event: TeamEvent): Segment[] {
  const { text, creeps, values } = template(event);
  const segments: Segment[] = [];
  let rest = text;
  for (;;) {
    const match = /\{(\w+)\}/.exec(rest);
    if (match === null) break;
    const [placeholder, name] = match as unknown as [string, string];
    const before = rest.slice(0, match.index);
    rest = rest.slice(match.index + placeholder.length);
    const creep = creeps[name];
    const value = values[name];
    if (creep !== undefined) {
      push(segments, before);
      segments.push({ creep });
    } else {
      push(segments, before + (value ?? placeholder));
    }
  }
  push(segments, rest);
  return capitalized(segments);
}

/** Appends text, merging it into the text before. */
function push(segments: Segment[], text: string): void {
  if (text === "") return;
  const last = segments[segments.length - 1];
  if (typeof last === "string") segments[segments.length - 1] = last + text;
  else segments.push(text);
}

/** The sentence with a capital first letter (a mutual prefix, an amount…). */
function capitalized(segments: Segment[]): Segment[] {
  const [first] = segments;
  if (typeof first !== "string") return segments;
  return [first.charAt(0).toUpperCase() + first.slice(1), ...segments.slice(1)];
}

/** The sentence as plain text, names included: for tests and titles. */
export function plainText(segments: readonly Segment[]): string {
  return segments
    .map((s) => (typeof s === "string" ? s : s.creep.name))
    .join("");
}
