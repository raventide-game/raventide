import type { BuildingKind, ResourceBundle } from "@raventide/engine";
import { BuildingSymbol } from "./buildingSymbols";
import { Icon } from "./icons";

const TIER_PIPS = 5;
const COST_ORDER: (keyof ResourceBundle)[] = ["timber", "iron", "stone", "silver"];

export const BUILDING_FLAVOUR: Record<BuildingKind, string> = {
  FARMSTEAD: "Fields around the hall, tended by the household.",
  GRANARY: "Stores grain against the lean months.",
  WHARF: "Timber piers where longships tie up.",
  LUMBER_CAMP: "Cut logs hauled down from the ridge.",
  IRON_MINE: "Ore dug from the hillside and smelted at home.",
  TRADING_POST: "Coin and goods changing hands at the gate.",
  TRAINING_YARD: "Drill ground where young warriors learn the shield wall.",
  PALISADE: "Sharpened stakes and timber walls around the hold.",
  ARCHERY_RANGE: "Butts and bows for the skirmish line.",
  SHIPYARD: "Keels laid on the shingle for the dragon ships.",
  RUNESTONE: "Carved stones that record the clan's deeds.",
  SHRINE: "A small place of offering to the household gods.",
  CHURCH: "A stone house for the new faith.",
  THRALL_QUARTERS: "Long huts for the unfree who work the land.",
  THING_ASSEMBLY: "The ring where the clan meets to judge and decide.",
  HOUSES: "Low turf huts. More roofs raise more thralls, and more mouths."
};

export function CostIcons({ cost }: { cost: ResourceBundle }) {
  return (
    <span className="cost-icons">
      {COST_ORDER.filter((key) => cost[key] > 0).map((key) => (
        <span key={key} className="cost-icon">
          <Icon name={key} />
          {cost[key]}
        </span>
      ))}
    </span>
  );
}

export function TierPips({ tier }: { tier: number }) {
  return (
    <span className="building-tile-tier" role="img" aria-label={`Tier ${tier} of ${TIER_PIPS}`} title={`Tier ${tier} of ${TIER_PIPS}`}>
      {Array.from({ length: TIER_PIPS }, (_, index) => (
        <span key={index} className={index < tier ? "tier-pip is-on" : "tier-pip"} />
      ))}
    </span>
  );
}

export function ChainArrow() {
  return (
    <svg className="chain-arrow" viewBox="0 0 24 12" aria-hidden="true" focusable="false">
      <path d="M1 6h19M16 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
    </svg>
  );
}

export interface BuildingTileProps {
  kind: BuildingKind;
  label: string;
  tier: number;
  cost: ResourceBundle;
  locked: boolean;
  unavailable: boolean;
  requirement?: string | undefined;
}

export function BuildingTile({ kind, label, tier, cost, locked, unavailable, requirement }: BuildingTileProps) {
  const state = locked ? " is-locked" : unavailable ? " is-unavailable" : "";
  return (
    <div className={`building-tile${state}`} data-testid={`tile-${kind}-${tier}`}>
      <div className="building-tile-frame">
        <BuildingSymbol kind={kind} />
        <TierPips tier={tier} />
        {unavailable && (
          <svg className="tile-cross" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <path d="M7 7l18 18M25 7L7 25" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
          </svg>
        )}
      </div>
      <div className="building-name">{label}</div>
      <CostIcons cost={cost} />
      {requirement && <div className="building-requirement">{requirement}</div>}
    </div>
  );
}
