import { describe, expect, it } from "vitest";
import type { Settlement } from "@raventide/engine";
import { covertTargetHolds } from "../ui/DiplomacyModal";

const hold = (id: string, factionId: string): Settlement =>
  ({ id, factionId, name: id }) as unknown as Settlement;

describe("covert target holds", () => {
  const live = [hold("seen", "rival"), hold("unseen", "rival"), hold("taken", "other")];

  it("lists only remembered holds under their remembered owner when fog memory is given", () => {
    const remembered = [hold("seen", "rival"), hold("taken", "rival")];
    expect(covertTargetHolds(live, remembered, "rival").map((s) => s.id)).toEqual(["seen", "taken"]);
    expect(covertTargetHolds(live, remembered, "other")).toEqual([]);
  });

  it("lists every live hold of the rival without fog memory", () => {
    expect(covertTargetHolds(live, undefined, "rival").map((s) => s.id)).toEqual(["seen", "unseen"]);
  });
});
