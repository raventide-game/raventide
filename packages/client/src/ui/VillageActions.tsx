import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import {
  computeWarbandPower,
  getVillageActionPreview,
  VILLAGE_CONSTANTS,
  type GameState,
  type Village,
  type VillageInteraction,
  type Warband
} from "@raventide/engine";
import { CostList } from "./CostList";
import { FoundSettlementModal, type FoundSettlementProps } from "./FoundSettlementModal";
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
  const silver = state.factions.find((f) => f.id === warband.factionId)?.treasury.silver;
  const weak = computeWarbandPower(warband) <= village.militia;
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
        const payTermsAreReason =
          action === "TRIBUTE" && preview.block?.endsWith("from a weak warband") === true;
        return (
          <div key={action} className="building-row">
            <div>
              <div className="building-name">{ACTION_LABEL[action]}</div>
              {action === "TRIBUTE" && village.tributaryOf === undefined && (
                <div className="building-meta" data-testid="village-tribute-terms">
                  {weak && (
                    <div className="village-pay" id={payTermsAreReason ? reasonId : undefined}>
                      Your warband is weaker than the militia. You pay{" "}
                      <CostList
                        cost={{ silver: VILLAGE_CONSTANTS.tributeCostSilver }}
                        have={silver === undefined ? undefined : { silver }}
                      />{" "}
                      once.
                    </div>
                  )}
                  <div className="village-income">
                    The village then pays you +{VILLAGE_CONSTANTS.tributeSilver} Silver and +
                    {VILLAGE_CONSTANTS.tributeFood} food each turn.
                  </div>
                </div>
              )}
              {preview.block !== null ? (
                !payTermsAreReason && (
                <div className="building-meta" id={reasonId} data-testid={reasonId}>
                  {preview.block}
                </div>
                )
              ) : (
                action !== "TRIBUTE" && (
                  <div className="building-meta" data-testid={`village-${action.toLowerCase()}-preview`}>
                    For you: {formatVillagePreview(preview)}
                  </div>
                )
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

export function FoundSettlementControl(props: FoundSettlementProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="hud-muted" data-testid="found-settlement">
      <button
        type="button"
        className="hud-btn-secondary"
        data-testid="found-settlement-open"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Found settlement…
      </button>
      {open && createPortal(<FoundSettlementModal {...props} onClose={close} />, document.getElementById("root")!)}
    </div>
  );
}
