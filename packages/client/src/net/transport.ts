export const MAX_P2P_MESSAGE_BYTES = 2 * 1024 * 1024;
export const MAX_PEERS_PER_ROOM = 16;
export const RTC_DATA_CHANNEL_LABEL = "raventide-p2p-v1";

export type TransportStatus = "disconnected" | "connecting" | "connected";

export interface PeerTransportEvents {
  onPeerConnected?: (peerId: string) => void;
  onPeerDisconnected?: (peerId: string) => void;
  onMessage?: (fromPeerId: string, payload: unknown) => void;
  onError?: (detail: string) => void;
  onStatusChange?: (status: TransportStatus) => void;
}

export interface ManualSdpOfferResult {
  readonly remotePeerId: string;
  readonly token: string;
}

export interface ManualSdpAnswerResult {
  readonly remotePeerId: string;
  readonly token: string;
}

export interface IPeerTransport {
  readonly localPeerId: string;
  readonly roomId: string;
  getConnectedPeers(): readonly string[];
  connect(events: PeerTransportEvents): Promise<void>;
  sendToPeer(peerId: string, payload: unknown): boolean;
  broadcast(payload: unknown): number;
  disconnect(): void;
  createManualOffer(): Promise<ManualSdpOfferResult>;
  acceptManualOffer(offerToken: string): Promise<ManualSdpAnswerResult>;
  acceptManualAnswer(answerToken: string): Promise<void>;
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return out;
}

export function generatePeerId(prefix = "peer"): string {
  const cleanPrefix = prefix.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16) || "peer";
  return `${cleanPrefix}-${randomHex(4)}`;
}

export function generateTurnNonce(): string {
  return randomHex(16);
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}
