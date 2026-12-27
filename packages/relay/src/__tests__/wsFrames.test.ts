import { describe, expect, it } from "vitest";
import { encodeServerFrame, parseClientFrame, WS_OPCODE_TEXT } from "../wsFrames.js";

function maskedFrame(payload: Uint8Array, opcode = WS_OPCODE_TEXT, fin = true): Uint8Array {
  const mask = [0x01, 0x02, 0x03, 0x04];
  const head: number[] = [(fin ? 0x80 : 0) | opcode];
  if (payload.length < 126) {
    head.push(0x80 | payload.length);
  } else if (payload.length < 65536) {
    head.push(0x80 | 126, payload.length >> 8, payload.length & 0xff);
  } else {
    throw new Error("test helper supports frames up to 65535 bytes");
  }
  const out = new Uint8Array(head.length + 4 + payload.length);
  out.set(head, 0);
  out.set(mask, head.length);
  for (let i = 0; i < payload.length; i += 1) {
    out[head.length + 4 + i] = payload[i]! ^ mask[i % 4]!;
  }
  return out;
}

const text = new TextEncoder().encode("hello relay");

describe("parseClientFrame", () => {
  it("unmasks a complete text frame and returns the rest of the buffer", () => {
    const next = new TextEncoder().encode("X");
    const buffer = new Uint8Array([...maskedFrame(text), ...maskedFrame(next)]);
    const result = parseClientFrame(buffer, 1024);

    expect(result.status).toBe("frame");
    if (result.status !== "frame") {
      return;
    }
    expect(result.frame.opcode).toBe(WS_OPCODE_TEXT);
    expect(result.frame.fin).toBe(true);
    expect(new TextDecoder().decode(result.frame.payload)).toBe("hello relay");
    expect(result.rest).toEqual(maskedFrame(next));
  });

  it("waits for more bytes when a frame is incomplete", () => {
    const frame = maskedFrame(text);
    expect(parseClientFrame(frame.subarray(0, 1), 1024).status).toBe("incomplete");
    expect(parseClientFrame(frame.subarray(0, frame.length - 1), 1024).status).toBe("incomplete");
  });

  it("rejects unmasked client frames with close code 1002", () => {
    const unmasked = new Uint8Array([0x81, 0x02, 0x41, 0x42]);
    expect(parseClientFrame(unmasked, 1024)).toMatchObject({ status: "error", closeCode: 1002 });
  });

  it("rejects a declared payload above the limit with close code 1009 before the payload arrives", () => {
    const header = new Uint8Array([0x81, 0x80 | 126, 0x04, 0x01, 0, 0, 0, 0]);
    expect(parseClientFrame(header, 1024)).toMatchObject({ status: "error", closeCode: 1009 });
  });

  it("rejects 64-bit payload lengths above the limit with close code 1009", () => {
    const header = new Uint8Array([0x81, 0x80 | 127, 0, 0, 0, 0, 0, 0, 0x10, 0]);
    expect(parseClientFrame(header, 1024)).toMatchObject({ status: "error", closeCode: 1009 });
  });

  it("rejects frames with non-zero RSV bits and fragmented or oversized control frames (RFC 6455)", () => {
    const badRsv = new Uint8Array([0xc1, 0x80 | 1, 1, 2, 3, 4, 0x41]);
    expect(parseClientFrame(badRsv, 1024)).toMatchObject({ status: "error", closeCode: 1002 });

    const fragmentedPing = maskedFrame(new Uint8Array([1]), 0x9, false);
    expect(parseClientFrame(fragmentedPing, 1024)).toMatchObject({ status: "error", closeCode: 1002 });

    const oversizedPing = maskedFrame(new Uint8Array(126).fill(1), 0x9, true);
    expect(parseClientFrame(oversizedPing, 1024)).toMatchObject({ status: "error", closeCode: 1002 });
  });
});

describe("encodeServerFrame", () => {
  it("writes an unmasked text frame with a 7-bit length", () => {
    const frame = encodeServerFrame(WS_OPCODE_TEXT, text);
    expect(frame[0]).toBe(0x81);
    expect(frame[1]).toBe(text.length);
    expect(frame.subarray(2)).toEqual(text);
  });

  it("writes a 16-bit length for payloads of 126 bytes or more", () => {
    const payload = new Uint8Array(300).fill(0x61);
    const frame = encodeServerFrame(WS_OPCODE_TEXT, payload);
    expect(frame[1]).toBe(126);
    expect((frame[2]! << 8) | frame[3]!).toBe(300);
    expect(frame.length).toBe(4 + 300);
  });
});
