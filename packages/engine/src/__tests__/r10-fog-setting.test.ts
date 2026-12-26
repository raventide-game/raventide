import { describe, expect, it } from "vitest";
import {
  buildLobbyStartMessage,
  computeStateHash,
  createInitialState,
  HexMap,
  isValidGameState,
  TWIN_FJORDS_MAP,
  validateWireMessage,
  verifyAndConstructLobbyStart,
  type NewGameConfig,
  type PeerSlot
} from "../index.js";

const config: NewGameConfig = {
  seed: 4242,
  mapId: "twin-fjords",
  factions: [
    { id: "clan-bjorn", name: "Clan Bjorn", isHuman: true },
    { id: "clan-astrid", name: "Clan Astrid", isHuman: false, botPersonality: "MERCHANT_JARL" }
  ]
};
const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
const slots: PeerSlot[] = ["alpha", "bravo"].map((name, slot) => ({
  slot,
  factionId: `clan-${name}`,
  factionName: name,
  controller: "HUMAN",
  peerId: `peer-${name}`,
  originalPeerId: `peer-${name}`,
  connectionState: "CONNECTED",
  botPersonality: null
}));

describe("fog of war game setting", () => {
  it("stores only an explicit off, so default states keep their hash", () => {
    const on = createInitialState(config, map);
    expect("fogOfWar" in on).toBe(false);
    expect(computeStateHash(createInitialState({ ...config, fogOfWar: true }, map))).toBe(computeStateHash(on));
    const off = createInitialState({ ...config, fogOfWar: false }, map);
    expect(off.fogOfWar).toBe(false);
    expect(isValidGameState(off)).toBe(true);
    expect(isValidGameState({ ...off, fogOfWar: "no" })).toBe(false);
  });

  it("carries the host value to peers through LOBBY_START", () => {
    const built = buildLobbyStartMessage({ roomId: "room-1", seed: 7, mapId: "twin-fjords", slots, fogOfWar: false });
    expect(validateWireMessage(built.message)).not.toBeNull();
    const verified = verifyAndConstructLobbyStart(built.message);
    expect(verified.valid && verified.initialState.fogOfWar).toBe(false);
    expect(validateWireMessage({ ...built.message, fogOfWar: 1 })).toBeNull();
  });
});
