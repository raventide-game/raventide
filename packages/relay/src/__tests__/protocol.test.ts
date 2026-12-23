import { describe, expect, it } from "vitest";
import {
  MAX_PEERS_PER_ROOM,
  MAX_SIGNAL_FRAME_BYTES,
  checkSignalFrame,
  createRateLimiter,
  parseRoomPath
} from "../protocol.js";
import {
  MAX_PEERS_PER_ROOM as CLIENT_MAX_PEERS_PER_ROOM,
  MAX_SIGNAL_FRAME_BYTES as CLIENT_MAX_SIGNAL_FRAME_BYTES,
  sanitizeRoomCode
} from "../../../client/src/net/transport";

const ROOM = "VALHALLA-9";

function envelope(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ roomId: ROOM, kind: "PRESENCE", from: "jarl-pk-1", ...overrides });
}

describe("parseRoomPath", () => {
  it("accepts uppercase room codes with letters, digits, dash and underscore", () => {
    expect(parseRoomPath("/VALHALLA-9")).toBe("VALHALLA-9");
    expect(parseRoomPath("/A_1")).toBe("A_1");
    expect(parseRoomPath(`/${"A".repeat(32)}`)).toBe("A".repeat(32));
  });

  it("rejects lowercase, empty, nested, and over-long room codes", () => {
    expect(parseRoomPath("/valhalla")).toBeNull();
    expect(parseRoomPath("/")).toBeNull();
    expect(parseRoomPath("")).toBeNull();
    expect(parseRoomPath("/A/B")).toBeNull();
    expect(parseRoomPath(`/${"A".repeat(33)}`)).toBeNull();
  });
});

describe("checkSignalFrame", () => {
  it("accepts a well-formed envelope", () => {
    expect(checkSignalFrame(envelope(), ROOM)).toBeNull();
    expect(
      checkSignalFrame(envelope({ kind: "OFFER", to: "jarl-pk-2", sdp: { type: "offer" } }), ROOM)
    ).toBeNull();
  });

  it("rejects binary frames with close code 1003", () => {
    const bytes = new TextEncoder().encode(envelope());
    expect(checkSignalFrame(bytes.buffer, ROOM)?.closeCode).toBe(1003);
    expect(checkSignalFrame(bytes, ROOM)?.closeCode).toBe(1003);
  });

  it("rejects non-JSON and non-object JSON with close code 1008", () => {
    expect(checkSignalFrame("not json", ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame("[]", ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame("null", ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame('"text"', ROOM)?.closeCode).toBe(1008);
  });

  it("rejects missing or unknown kind with close code 1008", () => {
    expect(checkSignalFrame(envelope({ kind: undefined }), ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame(envelope({ kind: "HELLO" }), ROOM)?.closeCode).toBe(1008);
  });

  it("rejects missing or invalid from with close code 1008", () => {
    expect(checkSignalFrame(envelope({ from: undefined }), ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame(envelope({ from: "" }), ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame(envelope({ from: "has space" }), ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame(envelope({ from: "__proto__" }), ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame(envelope({ from: "x".repeat(65) }), ROOM)?.closeCode).toBe(1008);
  });

  it("rejects an invalid to field with close code 1008", () => {
    expect(checkSignalFrame(envelope({ to: "bad to" }), ROOM)?.closeCode).toBe(1008);
  });

  it("rejects a roomId that does not match the room with close code 1008", () => {
    expect(checkSignalFrame(envelope({ roomId: "OTHER" }), ROOM)?.closeCode).toBe(1008);
    expect(checkSignalFrame(envelope({ roomId: undefined }), ROOM)?.closeCode).toBe(1008);
  });

  it("accepts a frame of exactly MAX_SIGNAL_FRAME_BYTES and rejects one byte more with 1009", () => {
    const base = JSON.stringify({ roomId: ROOM, kind: "PRESENCE", from: "jarl-pk-1", pad: "" });
    const exact = JSON.stringify({
      roomId: ROOM,
      kind: "PRESENCE",
      from: "jarl-pk-1",
      pad: "a".repeat(MAX_SIGNAL_FRAME_BYTES - base.length)
    });
    expect(exact.length).toBe(MAX_SIGNAL_FRAME_BYTES);
    expect(checkSignalFrame(exact, ROOM)).toBeNull();
    expect(checkSignalFrame(`${exact} `, ROOM)?.closeCode).toBe(1009);
  });

  it("measures size in UTF-8 bytes, not UTF-16 code units", () => {
    const base = JSON.stringify({ roomId: ROOM, kind: "PRESENCE", from: "jarl-pk-1", pad: "" });
    const multibyte = JSON.stringify({
      roomId: ROOM,
      kind: "PRESENCE",
      from: "jarl-pk-1",
      pad: "ä".repeat(MAX_SIGNAL_FRAME_BYTES / 2)
    });
    expect(multibyte.length).toBeLessThan(MAX_SIGNAL_FRAME_BYTES);
    expect(new TextEncoder().encode(multibyte).byteLength).toBeGreaterThan(MAX_SIGNAL_FRAME_BYTES);
    expect(base.length).toBeLessThan(MAX_SIGNAL_FRAME_BYTES);
    expect(checkSignalFrame(multibyte, ROOM)?.closeCode).toBe(1009);
  });
});

describe("createRateLimiter", () => {
  it("allows maxMessages per window and resets after the window ends", () => {
    let now = 0;
    const allow = createRateLimiter({ windowMs: 1000, maxMessages: 2, now: () => now });
    expect(allow()).toBe(true);
    expect(allow()).toBe(true);
    expect(allow()).toBe(false);
    now = 999;
    expect(allow()).toBe(false);
    now = 1000;
    expect(allow()).toBe(true);
  });
});

describe("agreement with the client", () => {
  it("uses the same frame size limit and room capacity as the client", () => {
    expect(MAX_SIGNAL_FRAME_BYTES).toBe(CLIENT_MAX_SIGNAL_FRAME_BYTES);
    expect(MAX_PEERS_PER_ROOM).toBe(CLIENT_MAX_PEERS_PER_ROOM);
  });

  it("accepts every room code the client can produce", () => {
    const samples = ["valhalla-9", "  room 9 ", "A".repeat(40), "é-ROOM", "a/b?#", "_-_"];
    for (const sample of samples) {
      const clean = sanitizeRoomCode(sample);
      if (clean === "") {
        continue;
      }
      expect(parseRoomPath(`/${clean}`)).toBe(clean);
    }
  });
});
