import { useEffect, useRef } from "react";
import {
  computeEffectiveFoundingCooldown,
  FOUNDING_CONSTANTS,
  getFoundingBlock,
  getFoundingCost,
  getFoundingSiteBlock,
  HALL_TIER_SPECS,
  type FactionState,
  type GameState,
  type HexMap,
  type Settlement,
  type Warband
} from "@raventide/engine";
import { CostList } from "./CostList";
import { trapTabFocus } from "./modalShared";

export interface FoundSettlementProps {
  readonly state: GameState;
  readonly map: HexMap;
  readonly faction: FactionState;
  readonly warband: Warband;
  readonly sources: readonly Settlement[];
  readonly sourceId: string | null;
  readonly busy: boolean;
  readonly onSourceChange: (sourceId: string) => void;
  readonly onFound: (sourceId: string) => void;
}

export function FoundSettlementModal({
  state,
  map,
  faction,
  warband,
  sources,
  sourceId,
  busy,
  onSourceChange,
  onFound,
  onClose
}: FoundSettlementProps & { readonly onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
      trapTabFocus(event, dialogRef.current);
    };
    window.addEventListener("keydown", onKeyDown, false);
    return () => window.removeEventListener("keydown", onKeyDown, false);
  }, [onClose]);

  const source = sources.find((s) => s.id === sourceId) ?? sources[0] ?? null;
  const cost = getFoundingCost(faction);
  const reason = source ? getFoundingBlock(state, map, faction, warband, source, state) : "No own settlement to send settlers";
  const siteBlock = getFoundingSiteBlock(state, map, warband.coord, { factionId: faction.id, sight: state });
  const foundingCd = computeEffectiveFoundingCooldown(faction);
  const cooldownEnds = faction.lastFoundedTurn + foundingCd;
  const cooling = faction.lastFoundedTurn > 0 && state.turn < cooldownEnds;
  const tile = map.getTile(warband.coord);
  const hall = HALL_TIER_SPECS[1];

  return (
    <div
      className="found-modal-overlay"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        className="settlement-modal"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="found-modal-title"
        tabIndex={-1}
        data-testid="found-settlement-modal"
      >
        <div className="hud-title" id="found-modal-title">
          Found a settlement
        </div>
        <div className="building-meta">
          Site: {warband.name}&apos;s hex ({warband.coord.q}, {warband.coord.r})
          {tile ? ` · ${tile.terrain.toLowerCase().replace("_", " ")}` : ""}
        </div>
        {sources.length > 1 && (
          <label className="building-meta">
            Settlers from{" "}
            <select
              data-testid="found-settlement-source"
              value={source?.id ?? ""}
              onChange={(e) => onSourceChange(e.currentTarget.value)}
            >
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.karls} karls, {s.food} food)
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="building-meta" data-testid="found-settlement-cost">
          Cost:{" "}
          <CostList
            cost={{ silver: cost.silver, timber: cost.timber, food: cost.food, karls: cost.karls }}
            have={{
              silver: faction.treasury.silver,
              timber: faction.treasury.timber,
              ...(source
                ? { food: source.food, karls: Math.max(0, source.karls - FOUNDING_CONSTANTS.sourceMinKarls) }
                : {})
            }}
          />
        </div>
        <div className="building-meta">
          Requirements:
          <ul className="hall-unlocks">
            <li>The settlement that sends settlers keeps at least {FOUNDING_CONSTANTS.sourceMinKarls} karls</li>
            <li>
              Open land at least {FOUNDING_CONSTANTS.minSettlementDistance} hexes from any settlement or village
              {siteBlock === null ? " (met)" : " (not met)"}
            </li>
            <li data-testid="found-settlement-cooldown">
              {cooling
                ? `Cooldown until turn ${cooldownEnds}`
                : `Cooldown ${foundingCd} turns after each founding`}
            </li>
          </ul>
        </div>
        <div className="building-meta">
          You get:
          <ul className="hall-unlocks">
            <li>
              A new {hall.label} with {hall.colonySlots} building slots
            </li>
            <li>
              {FOUNDING_CONSTANTS.startKarls} karls, {FOUNDING_CONSTANTS.startFood} food, cohesion{" "}
              {FOUNDING_CONSTANTS.startCohesion}
            </li>
          </ul>
        </div>
        {reason !== null && (
          <div className="building-requirement" id="found-settlement-reason" data-testid="found-settlement-reason">
            {reason}
          </div>
        )}
        <div className="hud-chip-row">
          <button
            type="button"
            className="hud-btn-secondary"
            data-testid="found-settlement-btn"
            disabled={busy || source === null || reason !== null}
            aria-describedby={reason !== null ? "found-settlement-reason" : undefined}
            onClick={() => {
              if (!source) return;
              onFound(source.id);
              onClose();
            }}
          >
            Found settlement
          </button>
          <button type="button" className="cam-btn" data-testid="found-settlement-close" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
