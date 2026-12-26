import { describe, expect, it } from "vitest";
import { hexDistance, type AxialCoord } from "@raventide/engine";
import { listMarchDestinations, marchTargetFor } from "../ui/marchDestinations.js";

const at = (q: number, r: number): AxialCoord => ({ q, r });
const distanceRoute = (from: AxialCoord) => (to: AxialCoord) => ({
  path: [from, to],
  cost: hexDistance(from, to) * 10
});

describe("march destinations", () => {
  it("lists own holds, villages, and rival holds, skipping the warband's own tile", () => {
    const list = listMarchDestinations(
      at(0, 0),
      [
        { id: "home", name: "Home", coord: at(0, 0) },
        { id: "port", name: "Port", coord: at(4, 0) }
      ],
      [{ id: "v1", name: "Ash", coord: at(2, 2) }],
      [{ id: "rival", name: "Keep", coord: at(6, -2) }],
      () => true
    );
    expect(list.map((d) => [d.key, d.label, d.hostile])).toEqual([
      ["hold:port", "Port (hold)", false],
      ["village:v1", "Ash (village)", false],
      ["rival:rival", "Keep (rival hold)", true]
    ]);
  });

  it("offers only explored holds and villages", () => {
    const list = listMarchDestinations(
      at(0, 0),
      [{ id: "port", name: "Port", coord: at(4, 0) }],
      [
        { id: "v1", name: "Ash", coord: at(2, 2) },
        { id: "v2", name: "Birch", coord: at(9, 0) }
      ],
      [{ id: "rival", name: "Keep", coord: at(8, -2) }],
      (coord) => coord.q < 5
    );
    expect(list.map((d) => d.key)).toEqual(["hold:port", "village:v1"]);
  });

  it("targets a friendly destination directly when a route exists", () => {
    const dest = { key: "hold:port", label: "Port (hold)", coord: at(4, 0), hostile: false };
    expect(marchTargetFor(dest, distanceRoute(at(0, 0)))).toEqual(at(4, 0));
    expect(marchTargetFor(dest, () => null)).toBeNull();
  });

  it("targets the cheapest reachable neighbour of a rival hold", () => {
    const dest = { key: "rival:k", label: "Keep (rival hold)", coord: at(5, 0), hostile: true };
    expect(marchTargetFor(dest, distanceRoute(at(0, 0)))).toEqual(at(4, 0));
    const onlyFromSouth = (to: AxialCoord) => (to.r === 1 ? { path: [at(0, 0), to], cost: 99 } : null);
    expect(marchTargetFor(dest, onlyFromSouth)?.r).toBe(1);
    expect(marchTargetFor(dest, () => null)).toBeNull();
  });
});
