// The rooms by code, in memory (M2 combat mode spec V-1, V-8, D12; plan
// section 4, P9). A code is 12 characters of Crockford base32 from 60 random
// bits, unguessable enough to keep strangers out with no accounts. A room
// with nobody connected for `emptyRoomMs` closes itself and leaves the list
// (its session stays readable from the store, S-5). The stored rooms reopen
// after a restart (K-5; records.ts).

import type { BattleParams } from "@geometrix/battle";
import { canonicalRoomCode, isRoomSlug } from "@geometrix/protocol";
import {
  createRoom,
  roomName,
  type RoomModel,
  type RoomRefusal,
} from "./model.ts";
import { RoomHost, type RoomHostOptions, type RoomResult } from "./room.ts";

/** Crockford's base32: no I, L, O or U. */
export const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 12;

/** The code of 8 random bytes: their first 60 bits, 5 per character. */
export function roomCode(bytes: Uint8Array): string {
  if (bytes.length < 8) throw new Error("roomCode: needs 8 bytes");
  let bits = 0n;
  for (let i = 0; i < 8; i++) bits = (bits << 8n) | BigInt(bytes[i]!);
  bits >>= 4n;
  let code = "";
  for (let i = CODE_LENGTH - 1; i >= 0; i--) {
    code += CODE_ALPHABET[Number((bits >> BigInt(5 * i)) & 31n)]!;
  }
  return code;
}

/** Why an address was refused (D54). */
export type SlugRefusal = "slugTaken" | "invalidSlug";

export type RoomsOptions = Omit<RoomHostOptions, "model" | "lastResult"> & {
  /** A new room's battle params: roomBattleParams of the server's. */
  battleParams: BattleParams;
  /** crypto.randomBytes on the server. */
  randomBytes: (n: number) => Uint8Array;
  /** Whether a stored room, open or closed, has the code. */
  stored?: (code: string) => boolean;
  /** Called with every room hosted, new or reopened (records.ts). */
  onAdd?: (host: RoomHost) => void;
};

export class Rooms {
  private readonly rooms = new Map<string, RoomHost>();
  private readonly options: RoomsOptions;

  constructor(options: RoomsOptions) {
    this.options = options;
  }

  /**
   * V-1: a room with its creator as the admin; returns its host (whose
   * player 1 is the creator). Its code is the address asked for, refused when
   * any room ever had it (D54), or else a random one.
   */
  create(
    name: unknown,
    tokenHash: string,
    wanted?: { title: string; slug: string },
  ): RoomHost | RoomRefusal | SlugRefusal {
    const valid = roomName(name);
    if (valid === null) return "invalidName";
    let code: string;
    if (wanted === undefined) {
      do code = roomCode(this.options.randomBytes(8));
      while (this.taken(code));
    } else {
      code = wanted.slug;
      if (!isRoomSlug(code)) return "invalidSlug";
      if (this.taken(code)) return "slugTaken";
    }
    const model = createRoom(
      code,
      { name: valid, tokenHash },
      this.options.battleParams,
      wanted?.title,
    );
    return this.add(new RoomHost({ ...this.options, model }));
  }

  /** A stored room's code is never given again: its session keeps it. */
  private taken(code: string): boolean {
    return this.rooms.has(code) || (this.options.stored?.(code) ?? false);
  }

  /** K-5: hosts a stored room again. */
  reopen(model: RoomModel, lastResult: RoomResult | null): RoomHost {
    return this.add(new RoomHost({ ...this.options, model, lastResult }));
  }

  /** Hosts a room (a new one, or a reopened one) until it closes. */
  add(host: RoomHost): RoomHost {
    this.rooms.set(host.code, host);
    host.onClose(() => {
      if (this.rooms.get(host.code) === host) this.rooms.delete(host.code);
    });
    this.options.onAdd?.(host);
    return host;
  }

  /** The open room of a code, in any case; undefined when unknown or closed. */
  find(code: string): RoomHost | undefined {
    return this.rooms.get(canonicalRoomCode(code));
  }

  /** The open rooms, in creation order. */
  get all(): RoomHost[] {
    return [...this.rooms.values()];
  }

  /** Server shutdown: stops every room's battles and timers. */
  closeAll(): void {
    for (const host of [...this.rooms.values()]) host.close();
  }
}
