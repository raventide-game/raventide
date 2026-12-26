import {
  canAfford,
  LORD_APPOINT_COST_SILVER,
  LORD_ARCHETYPES,
  LORD_ARCHETYPE_SPECS,
  LORD_RECRUIT_COST,
  REGIMENT_SPECS,
  type FactionTreasury,
  type LordArchetype,
  type Settlement,
  type Warband
} from "@raventide/engine";
import { CostList } from "./CostList";
import { LordPortraitGlyph } from "./LordSkillTreeModal";

export interface RecruitLordPanelProps {
  readonly settlement: Settlement;
  readonly treasury: FactionTreasury;
  readonly nearbyArmies?: readonly Warband[] | undefined;
  readonly mode?: "recruit" | "appoint" | undefined;
  readonly targetWarbandName?: string | undefined;
  readonly busy?: boolean | undefined;
  readonly besieged?: boolean | undefined;
  readonly onSelectArchetype: (archetype: LordArchetype) => void;
  readonly onOpenArmyRecruit?: ((warbandId: string) => void) | undefined;
}

export function RecruitLordPanel({
  settlement,
  treasury,
  nearbyArmies = [],
  mode = "recruit",
  targetWarbandName,
  busy = false,
  besieged = false,
  onSelectArchetype,
  onOpenArmyRecruit
}: RecruitLordPanelProps) {
  const isAppoint = mode === "appoint";
  const blockers: string[] = [];
  if (besieged) blockers.push("Settlement is under siege");
  if (isAppoint) {
    if (treasury.silver < LORD_APPOINT_COST_SILVER) {
      blockers.push(`Need ${LORD_APPOINT_COST_SILVER} silver`);
    }
  } else {
    if (settlement.karls < LORD_RECRUIT_COST.karls) blockers.push("Insufficient Karls");
    if (settlement.food < LORD_RECRUIT_COST.food) blockers.push("Insufficient food");
    if (
      !canAfford(treasury, {
        timber: 0,
        iron: LORD_RECRUIT_COST.iron,
        stone: 0,
        silver: LORD_RECRUIT_COST.silver
      })
    ) {
      blockers.push("Insufficient treasury resources");
    }
  }

  return (
    <div className="settlement-section" data-testid="recruitment-section">
      {!isAppoint && (
        <div className="muster-info-box" data-testid="muster-nearby-armies">
          <div className="hud-section-label">Army Recruitment at {settlement.name}</div>
          <p className="hud-muted">
            Troops are recruited directly inside the <strong>Army View</strong> by any Lord-led army
            stationed in or adjacent to this hold.
          </p>
          {nearbyArmies.length > 0 ? (
            <div className="muster-army-list">
              {nearbyArmies.map((wb) => (
                <div key={wb.id} className="muster-army-row">
                  <span>
                    <strong>{wb.name}</strong> ({wb.commander?.name ?? "No Lord"} · {wb.regiments.length} units)
                  </span>
                  {onOpenArmyRecruit && (
                    <button
                      type="button"
                      className="hud-btn-secondary"
                      data-testid={`jump-army-recruit-${wb.id}`}
                      onClick={() => onOpenArmyRecruit(wb.id)}
                    >
                      Recruit in Army View
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="hud-muted">
              No Lord-led army is currently within 1 hex. March an army here or raise a new Lord below.
            </div>
          )}
        </div>
      )}

      <div className="hud-section-label">
        {isAppoint
          ? `Appoint a Lord to Lead ${targetWarbandName ?? "Warband"}`
          : `Raise New Warband — Recruit a Lord at ${settlement.name}`}
      </div>
      <div className="building-meta">
        Cost:{" "}
        {isAppoint ? (
          <CostList cost={{ silver: LORD_APPOINT_COST_SILVER }} have={{ silver: treasury.silver }} />
        ) : (
          <CostList
            cost={LORD_RECRUIT_COST}
            have={{
              karls: settlement.karls,
              food: settlement.food,
              iron: treasury.iron,
              silver: treasury.silver
            }}
          />
        )}
      </div>

      <div className="lord-archetype-grid">
        {LORD_ARCHETYPES.map((archId) => {
          const spec = LORD_ARCHETYPE_SPECS[archId];
          const retinueLabel = REGIMENT_SPECS[spec.retinueKind].label;
          return (
            <div
              key={archId}
              className={`building-card lord-archetype-card arch-${archId.toLowerCase()}`}
              data-testid={`lord-card-${archId}`}
            >
              <div className="lord-archetype-head">
                <div className={`lord-portrait-frame arch-${archId.toLowerCase()}`}>
                  <LordPortraitGlyph archetype={archId} />
                </div>
                <div>
                  <div className="building-name">{spec.title}</div>
                  <div className="building-meta">{spec.role}</div>
                </div>
              </div>
              <div className="lord-archetype-trait">
                <strong>{spec.traitName}:</strong> {spec.traitSummary}
              </div>
              {!isAppoint && (
                <div className="building-meta">
                  Starts at Level 1 (1 Skill Point) with {retinueLabel} retinue
                </div>
              )}
              <button
                type="button"
                className="hud-btn-secondary"
                data-testid={isAppoint ? `appoint-lord-${archId}` : `recruit-lord-${archId}`}
                disabled={busy || blockers.length > 0}
                title={blockers.length > 0 ? blockers.join(" · ") : undefined}
                onClick={() => onSelectArchetype(archId)}
              >
                {isAppoint ? `Appoint ${spec.title}` : `Raise ${spec.title}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
