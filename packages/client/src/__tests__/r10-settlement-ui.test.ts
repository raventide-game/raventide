/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  computeSettlementCapacity,
  HALL_TIER_SPECS,
  type Settlement
} from "@raventide/engine";
import { CostList } from "../ui/CostList.js";
import { describeHallUnlocks, HoldUpgradeCard } from "../ui/HoldUpgradeCard.js";
import { UNIT_COMBAT_STATS } from "../ui/unitCombatStats.js";
import { UnitStatsTip } from "../ui/UnitStatsTip.js";
import rust from "../../../sim-wasm/src/combat/land.rs?raw";

const hold: Settlement = {
  id: "h",
  factionId: "p1",
  name: "Hjalmhold",
  coord: { q: 2, r: 4 },
  isCapital: true,
  hasHarbor: true,
  hallTier: 1,
  food: 300,
  karls: 110,
  thralls: 0,
  refugees: 0,
  cohesion: 70,
  buildings: [],
  constructions: [],
  recruitments: [],
  garrisonCasualties: 0,
  lastAssaultedTurn: 0,
  lastSalliedTurn: 0,
  lastPillagedTurn: 0,
  gateSabotagedUntilTurn: 0,
  lastCivilStartTurn: 0,
  lastMilitaryStartTurn: 0,
  thrallSeasonPool: 0,
  lastFeastTurn: 0
};

describe("R10 cost list", () => {
  it("marks only the resources the player cannot afford", () => {
    const markup = renderToStaticMarkup(
      createElement(CostList, { cost: { silver: 100, timber: 40, stone: 0 }, have: { silver: 30, timber: 90 } })
    );
    expect(markup).toContain("not enough: need 100, have 30");
    expect(markup.match(/is-short/g)).toHaveLength(1);
    expect(markup).not.toContain("stone");
  });

  it("marks nothing when the holdings are unknown", () => {
    expect(renderToStaticMarkup(createElement(CostList, { cost: { silver: 100 } }))).not.toContain("is-short");
  });
});

describe("R10 hold upgrade card", () => {
  it("lists the unlocks from the engine capacity of the next tier", () => {
    const next = computeSettlementCapacity({ ...hold, hallTier: 2 });
    const text = describeHallUnlocks(hold, undefined).join(" | ");
    expect(text).toContain(`Building slots 4 → ${next.maxSlots}`);
    expect(text).toContain(`Population cap 240 → ${next.popCap}`);
    expect(text).toContain(`Garrison cap 60 → ${next.garrisonCap}`);
  });

  it("shows the tier name, build time and cost with the shortfall", () => {
    const markup = renderToStaticMarkup(
      createElement(HoldUpgradeCard, {
        settlement: hold,
        treasury: { timber: 500, iron: 500, stone: 500, silver: 0 },
        disabledReasons: ["Insufficient resources"],
        onUpgrade: () => undefined
      })
    );
    expect(markup).toContain(HALL_TIER_SPECS[2].label);
    expect(markup).toContain(`${HALL_TIER_SPECS[2].buildTurns} turns`);
    expect(markup).toContain(`not enough: need ${HALL_TIER_SPECS[2].upgradeCost.silver}, have 0`);
    expect(markup).toContain("Unlocks:");
  });
});

describe("R10 unit stats", () => {
  it("mirrors the combat stats of the Rust sim", () => {
    const archetype = {
      HIRD_WARRIORS: "HirdWarriors",
      SPEARMEN: "Spearmen",
      SHIELDMAIDENS: "Shieldmaidens",
      VALKYRIE_GUARD: "ValkyrieGuard",
      AXEMEN: "Axemen",
      HUSKARLS: "Huskarls",
      BERSERKERS: "Berserkers",
      ARCHERS: "Archers",
      HUNTERS: "Hunters",
      OUTRIDERS: "Outriders",
      HEAVY_CAVALRY: "HeavyCavalry",
      SLEIPNIR_RIDERS: "SleipnirRiders",
      SCOUTS: "Scouts",
      SHIP_CREW: "ShipCrew",
      DRAKKAR_MARINES: "DrakkarMarines"
    } as const;
    for (const [kind, name] of Object.entries(archetype)) {
      const block = rust.match(new RegExp(`RegimentArchetype::${name} => ArchetypeStats \\{([^}]*)\\}`))![1]!;
      const field = (key: string): number => Number(block.match(new RegExp(`\\b${key}: ([\\d_]+)`))![1]);
      const stats = UNIT_COMBAT_STATS[kind as keyof typeof archetype];
      expect(stats).toMatchObject({
        meleeAttack: field("melee_attack"),
        defense: field("melee_defense"),
        armor: field("armor"),
        rangedAttack: field("ranged_attack")
      });
    }
  });

  it("shows attack, defense, men, speed, range, upkeep, training time and role", () => {
    const markup = renderToStaticMarkup(createElement(UnitStatsTip, { kind: "ARCHERS" }));
    for (const label of ["Attack", "Defense", "Men", "Speed", "Range", "Upkeep", "Training", "Role", "Strong", "Weak"]) {
      expect(markup).toContain(label);
    }
  });
});
