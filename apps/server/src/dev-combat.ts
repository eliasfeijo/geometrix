// npm run dev:combat (M2 combat mode plan section 8, P18): the parts that do
// not touch processes or the network, so the tests can check them. The script
// itself is dev-combat-main.ts. Development only.

import { parseArgs } from "node:util";

export const DEV_COMBAT_USAGE = `usage: npm run dev:combat -- [options]

Builds the client, starts the server (GEO_PORT, GEO_DB, GEO_ROOM_PARAMS),
creates a combat room as "Admin", joins "Jogador 2..K" and opens one browser
tab per player, each its own player. Everyone starts as a spectator. Ctrl+C
stops the server. Also printed: the command that starts it again with the
same room, and the one that downloads and verifies the room's session.

  --clients <k>          players (default 3)
  --room-params <file>   room params (default: GEO_ROOM_PARAMS, or
                         params/room.json)
  --no-build             serve the client build already in apps/client/dist
  --no-open              only print the URLs
`;

export type DevCombatOptions = {
  clients: number;
  /** Undefined: the server config's. */
  roomParams: string | undefined;
  build: boolean;
  open: boolean;
};

export class DevCombatError extends Error {}

export function parseDevCombatArgs(args: readonly string[]): DevCombatOptions {
  let values;
  try {
    ({ values } = parseArgs({
      args: [...args],
      options: {
        clients: { type: "string" },
        "room-params": { type: "string" },
        "no-build": { type: "boolean" },
        "no-open": { type: "boolean" },
      },
      strict: true,
    }));
  } catch (error) {
    throw new DevCombatError((error as Error).message);
  }
  const clients = values.clients === undefined ? 3 : Number(values.clients);
  if (!Number.isSafeInteger(clients) || clients < 1 || clients > 32) {
    throw new DevCombatError("--clients must be an integer in 1..32");
  }
  return {
    clients,
    roomParams: values["room-params"],
    build: values["no-build"] !== true,
    open: values["no-open"] !== true,
  };
}

/** Player i (1-based): the creator is the room's admin. */
export function combatName(i: number): string {
  return i === 1 ? "Admin" : `Jogador ${i}`;
}

/**
 * The tab of one player: the room and the browser slot in the query, the
 * token in the fragment (never sent to the server). The client stores it and
 * clears the URL.
 */
export function roomTabUrl(
  base: string,
  code: string,
  slot: number,
  token: string,
): string {
  const query = new URLSearchParams({ room: code, slot: String(slot) });
  const fragment = new URLSearchParams({ token });
  return `${base}/?${query.toString()}#${fragment.toString()}`;
}

/**
 * The command that downloads the room's session (K-3) with the creator's
 * token, while they are the admin: until the session screen (F7), the only
 * way to it.
 */
export function sessionCommand(
  base: string,
  code: string,
  token: string,
): string {
  return (
    `curl -sf "${base}/api/rooms/${code}/session?token=${token}" ` +
    "-o session.json && npm run geo -- battle verify --log session.json"
  );
}

/** The shell command that starts the same server again, rooms and all. */
export function restartCommand(env: {
  port: number;
  dbFile: string;
  roomParamsFile: string;
}): string {
  const quote = (value: string) =>
    /^[\w./-]+$/.test(value) ? value : `'${value.replaceAll("'", "'\\''")}'`;
  return (
    `GEO_PORT=${env.port} GEO_DB=${quote(env.dbFile)} ` +
    `GEO_ROOM_PARAMS=${quote(env.roomParamsFile)} npm run server`
  );
}
