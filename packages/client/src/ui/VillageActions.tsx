import {
  FOUNDING_CONSTANTS,
  getFoundingBlock,
  getFoundingCost,
  getVillageActionPreview,
  type FactionState,
  type GameState,
  type HexMap,
  type Settlement,
  type Village,
  type VillageInteraction,
  type Warband
} from "@raventide/engine";
import { Icon } from "./icons";
import { formatVillageFaith, formatVillagePreview, isVillageRaided } from "./villageView";

const ACTION_LABEL: Record<VillageInteraction, string> = {
  RAID: "Raid",
  CAPTURE: "Capture",
  RAZE: "Raze",
  TRIBUTE: "Demand tribute"
};
const ACTIONS: readonly VillageInteraction[] = ["RAID", "CAPTURE", "RAZE", "TRIBUTE"];

interface VillageActionsProps {
  readonly state: GameState;
  readonly warband: Warband;
  readonly village: Village;
  readonly busy: boolean;
  readonly onAction: (action: VillageInteraction) => void;
}

export function VillageActions({ state, warband, village, busy, onAction }: VillageActionsProps) {
  const raided = isVillageRaided(village, state.turn);
  const tributaryOf = village.tributaryOf
    ? (state.factions.find((f) => f.id === village.tributaryOf)?.name ?? village.tributaryOf)
    : null;
  const faith = formatVillageFaith(village);
  return (
    <div className="hud-muted" data-testid="village-actions">
      <div className="hud-section-label">
        {village.name}
        {faith !== null ? ` · ${faith}` : ""} · population {village.population} · militia {village.militia}
        {raided ? " · raided recently" : ""}
        {tributaryOf !== null ? ` · tributary of ${tributaryOf}` : ""}
      </div>
      {ACTIONS.map((action) => {
        const preview = getVillageActionPreview(state, warband.factionId, warband.id, village.id, action);
        const reasonId = `village-${action.toLowerCase()}-reason`;
        return (
          <div key={action} className="building-row">
            <div>
              <div className="building-name">{ACTION_LABEL[action]}</div>
              <div className="building-meta" data-testid={`village-${action.toLowerCase()}-preview`}>
                {formatVillagePreview(preview)}
              </div>
              {preview.block !== null && (
                <div className="building-meta" id={reasonId} data-testid={reasonId}>
                  {preview.block}
                </div>
              )}
            </div>
            <button
              type="button"
              className="hud-btn-secondary"
              data-testid={`village-${action.toLowerCase()}-btn`}
              disabled={busy || preview.block !== null}
              aria-describedby={preview.block !== null ? reasonId : undefined}
              onClick={() => onAction(action)}
            >
              {ACTION_LABEL[action]} {village.name}
            </button>
          </div>
        );
      })}
    </div>
  );
}

interface FoundSettlementProps {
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

export function FoundSettlementControl({
  state,
  map,
  faction,
  warband,
  sources,
  sourceId,
  busy,
  onSourceChange,
  onFound
}: FoundSettlementProps) {
  const source = sources.find((s) => s.id === sourceId) ?? sources[0] ?? null;
  const cost = getFoundingCost(faction);
  const reason = source ? getFoundingBlock(state, map, faction, warband, source) : "No own settlement to send settlers";
  const cooldownEnds = faction.lastFoundedTurn + FOUNDING_CONSTANTS.cooldownTurns;
  return (
    <div className="hud-muted" data-testid="found-settlement">
      <div className="hud-section-label">Found a settlement at {warband.name}&apos;s hex</div>
      <div className="building-meta" data-testid="found-settlement-cost">
        Cost: <Icon name="silver" /> {cost.silver} Silver · <Icon name="timber" /> {cost.timber} timber · {cost.food} food ·{" "}
        {cost.karls} karls to lead the settlers
      </div>
      <div className="building-meta" data-testid="found-settlement-cooldown">
        {faction.lastFoundedTurn > 0 && state.turn < cooldownEnds
          ? `Cooldown until turn ${cooldownEnds}`
          : `Cooldown ${FOUNDING_CONSTANTS.cooldownTurns} turns after each founding`}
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
      {reason !== null && (
        <div className="building-meta" data-testid="found-settlement-reason">
          {reason}
        </div>
      )}
      <button
        type="button"
        className="hud-btn-secondary"
        data-testid="found-settlement-btn"
        disabled={busy || source === null || reason !== null}
        onClick={() => source && onFound(source.id)}
      >
        Found settlement
      </button>
    </div>
  );
}
