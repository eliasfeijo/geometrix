// Creating and joining a room over HTTP (M2 combat mode spec V-1, V-2; plan
// section 6, P9).

import { afterEach, describe, expect, test } from "vitest";
import { hashToken } from "../src/hash.ts";
import { testApp } from "./helpers.ts";

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
});

describe("/api/rooms", () => {
  test("creates a room with its admin, and joins one by its code", async () => {
    const t = await testApp();
    close = t.app.close;
    const created = await t.post("/api/rooms", { name: " Ana " });
    expect(created.status).toBe(201);
    const { code, token } = created.body as { code: string; token: string };
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
    const host = t.app.rooms.find(code)!;
    expect(host.playerOf(hashToken(token))).toBe(host.model.admin);

    const joined = await t.post(`/api/rooms/${code.toLowerCase()}/players`, {
      name: "Bia",
    });
    expect(joined.status).toBe(201);
    const bia = (joined.body as { token: string }).token;
    expect(host.playerOf(hashToken(bia))).toBe(2);
    expect(host.model.players.map((p) => [p.name, p.mode])).toEqual([
      ["Ana", "watch"],
      ["Bia", "watch"],
    ]);
    // Only the hashes are kept.
    expect(JSON.stringify(host.model)).not.toContain(bia);
    // The room's own params: the server's with the room's override (D35).
    expect(host.model.params.inactivity.timeoutMs).toBe(30_000);
  });

  test("refuses a bad name and an unknown or closed room", async () => {
    const t = await testApp();
    close = t.app.close;
    expect(await t.post("/api/rooms", { name: "  " })).toMatchObject({
      status: 400,
      body: { error: "invalidRequest" },
    });
    expect(
      await t.post("/api/rooms/000000000000/players", { name: "Bia" }),
    ).toMatchObject({ status: 404, body: { error: "unknownRoom" } });
    const created = await t.post("/api/rooms", { name: "Ana" });
    const { code } = created.body as { code: string };
    // Nobody connects: the room closes after its empty time (V-8).
    t.timers.advance(600_000);
    expect(
      await t.post(`/api/rooms/${code}/players`, { name: "Bia" }),
    ).toMatchObject({ status: 404 });
  });
});
