export const WS_OPCODE_CONTINUATION = 0x0;
export const WS_OPCODE_TEXT = 0x1;
export const WS_OPCODE_BINARY = 0x2;
export const WS_OPCODE_CLOSE = 0x8;
export const WS_OPCODE_PING = 0x9;
export const WS_OPCODE_PONG = 0xa;

export interface ClientFrame {
  readonly opcode: number;
  readonly fin: boolean;
  readonly payload: Uint8Array;
}

export type ClientFrameResult =
  | { readonly status: "incomplete" }
  | { readonly status: "frame"; readonly frame: ClientFrame; readonly rest: Uint8Array }
  | { readonly status: "error"; readonly closeCode: 1002 | 1009; readonly reason: string };

export function parseClientFrame(buffer: Uint8Array, maxPayloadBytes: number): ClientFrameResult {
  if (buffer.length < 2) {
    return { status: "incomplete" };
  }
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const fin = (buffer[0]! & 0x80) !== 0;
  const rsv = buffer[0]! & 0x70;
  const opcode = buffer[0]! & 0x0f;
  if (rsv !== 0) {
    return { status: "error", closeCode: 1002, reason: "Reserved frame bits must be zero" };
  }
  if ((buffer[1]! & 0x80) === 0) {
    return { status: "error", closeCode: 1002, reason: "Client frames must be masked" };
  }
  let length = buffer[1]! & 0x7f;
  if (opcode >= 0x8 && (!fin || length > 125)) {
    return { status: "error", closeCode: 1002, reason: "Control frames must be unfragmented and <= 125 bytes" };
  }
  let offset = 2;
  if (length === 126) {
    if (buffer.length < 4) {
      return { status: "incomplete" };
    }
    length = view.getUint16(2);
    offset = 4;
  } else if (length === 127) {
    if (buffer.length < 10) {
      return { status: "incomplete" };
    }
    if (view.getUint32(2) !== 0) {
      return { status: "error", closeCode: 1009, reason: "Frame exceeds the size limit" };
    }
    length = view.getUint32(6);
    offset = 10;
  }
  if (length > maxPayloadBytes) {
    return { status: "error", closeCode: 1009, reason: "Frame exceeds the size limit" };
  }
  const payloadStart = offset + 4;
  if (buffer.length < payloadStart + length) {
    return { status: "incomplete" };
  }
  const payload = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    payload[i] = buffer[payloadStart + i]! ^ buffer[offset + (i % 4)]!;
  }
  return {
    status: "frame",
    frame: { opcode, fin, payload },
    rest: buffer.subarray(payloadStart + length)
  };
}

export function encodeServerFrame(opcode: number, payload: Uint8Array): Uint8Array {
  const headerLength = payload.length < 126 ? 2 : payload.length < 65536 ? 4 : 10;
  const frame = new Uint8Array(headerLength + payload.length);
  const view = new DataView(frame.buffer);
  frame[0] = 0x80 | opcode;
  if (headerLength === 2) {
    frame[1] = payload.length;
  } else if (headerLength === 4) {
    frame[1] = 126;
    view.setUint16(2, payload.length);
  } else {
    frame[1] = 127;
    view.setUint32(6, payload.length);
  }
  frame.set(payload, headerLength);
  return frame;
}
