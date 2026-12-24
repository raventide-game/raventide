import { describe, expect, it } from "vitest";
import type { DiplomaticRelation } from "@raventide/engine";
import { truceUntil } from "../ui/DiplomacyModal";

const relation = (status: DiplomaticRelation["status"], peaceUntilTurn: number): DiplomaticRelation =>
  ({ status, peaceUntilTurn, treaties: [] }) as unknown as DiplomaticRelation;

describe("peace truce", () => {
  it("blocks war until the truce turn is reached", () => {
    expect(truceUntil(relation("PEACE", 30), 12)).toBe(30);
    expect(truceUntil(relation("PEACE", 30), 29)).toBe(30);
    expect(truceUntil(relation("PEACE", 30), 30)).toBeNull();
  });

  it("never reports a truce outside peace or without a relation", () => {
    expect(truceUntil(relation("WAR", 30), 12)).toBeNull();
    expect(truceUntil(undefined, 12)).toBeNull();
  });
});
