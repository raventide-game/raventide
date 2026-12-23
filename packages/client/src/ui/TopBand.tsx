import { useEffect, useState, type ReactNode } from "react";
import type { ResourceBundle, ResourceDeltas } from "@raventide/engine";
import { Tooltip } from "./Tooltip";
import { renownTooltipText, type VictoryProgressRow } from "./victoryProgress";

export type DeltaTone = "gain" | "loss" | "neutral";

export function formatSignedDelta(value: number): { text: string; tone: DeltaTone } {
  if (value > 0) return { text: `+${value}`, tone: "gain" };
  if (value < 0) return { text: `\u2212${Math.abs(value)}`, tone: "loss" };
  return { text: "0", tone: "neutral" };
}

type ResourceKey = keyof ResourceBundle;

const RESOURCE_META: Record<ResourceKey, { label: string; meaning: string }> = {
  timber: { label: "Timber", meaning: "Wood for buildings and ships." },
  iron: { label: "Iron", meaning: "Metal for weapons, gear and recruitment." },
  stone: { label: "Stone", meaning: "Masonry for walls, towers and hall upgrades." },
  silver: { label: "Silver", meaning: "Coin for recruitment, training upkeep and diplomacy." }
};
const RESOURCE_KEYS = Object.keys(RESOURCE_META) as ResourceKey[];

export interface BandButton {
  label: ReactNode;
  disabled: boolean;
  badge?: ReactNode;
  onClick: () => void;
}

interface TopBandProps {
  turnLabel: string;
  seasonEffect: string;
  resources: ResourceBundle;
  getDeltas: () => ResourceDeltas;
  renown: number;
  renownTarget: number | null;
  victoryRows: readonly VictoryProgressRow[];
  research: number;
  researchPerTurn: number;
  undo: { disabled: boolean; tooltip: string; onClick: () => void };
  advance: { label: string; disabled: boolean; onClick: () => void } | null;
  progression: BandButton;
  religion: BandButton;
  diplomacy: BandButton;
  saveMenu: ReactNode;
  settingsMenu: ReactNode;
}

type BandMenu = "save" | "settings";

function DeltaLine({ label, value }: { label: string; value: number }) {
  const { text, tone } = formatSignedDelta(value);
  return (
    <span className={`band-tip-row band-tone-${tone}`}>
      {label} {text}
    </span>
  );
}

function ResourceTip({
  resourceKey,
  getDeltas
}: {
  resourceKey: ResourceKey;
  getDeltas: () => ResourceDeltas;
}) {
  const meta = RESOURCE_META[resourceKey];
  const deltas = getDeltas();
  const netDelta = formatSignedDelta(deltas.net[resourceKey]);
  return (
    <span className="band-tip">
      <span className="band-tip-title">{meta.label}</span>
      <span className="band-tip-meaning">{meta.meaning}</span>
      <span className={`band-tip-net band-tone-${netDelta.tone}`} data-testid={`band-delta-${resourceKey}`}>
        Net per turn {netDelta.text}
      </span>
      <DeltaLine label="Production" value={deltas.production[resourceKey]} />
      <DeltaLine label="Other (upkeep, tribute, raids)" value={deltas.other[resourceKey]} />
    </span>
  );
}

export function TopBand({
  turnLabel,
  seasonEffect,
  resources,
  getDeltas,
  renown,
  renownTarget,
  victoryRows,
  research,
  researchPerTurn,
  undo,
  advance,
  progression,
  religion,
  diplomacy,
  saveMenu,
  settingsMenu
}: TopBandProps) {
  const [openMenu, setOpenMenu] = useState<BandMenu | null>(null);
  const toggleMenu = (menu: BandMenu) => setOpenMenu((prev) => (prev === menu ? null : menu));

  useEffect(() => {
    if (openMenu === null) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".band-menu-anchor")) return;
      setOpenMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  return (
    <header className="top-band" data-testid="top-band">
      <span
        className="band-calendar"
        tabIndex={0}
        aria-label={seasonEffect ? `${turnLabel}, ${seasonEffect}` : turnLabel}
        data-testid="band-calendar"
      >
        <span className="band-value" data-testid="turn-label">
          {turnLabel}
        </span>{" "}
        <span className="hud-muted" data-testid="season-effect">
          {seasonEffect}
        </span>
      </span>

      <div className="band-resources" data-testid="treasury-bar">
        {RESOURCE_KEYS.map((key) => (
          <Tooltip
            key={key}
            content={<ResourceTip resourceKey={key} getDeltas={getDeltas} />}
          >
            <span
              className="band-res"
              tabIndex={0}
              aria-label={`${resources[key]} ${RESOURCE_META[key].label}`}
              data-testid={`band-res-${key}`}
            >
              <span data-testid={`treasury-${key}`}>
                {resources[key]} {RESOURCE_META[key].label}
              </span>
            </span>
          </Tooltip>
        ))}
        <Tooltip
          content={<span className="band-tip-meaning">{renownTooltipText(renownTarget)}</span>}
        >
          <span
            className="band-res"
            tabIndex={0}
            aria-label={`${renown} Renown`}
            data-testid="band-res-renown"
          >
            <span data-testid="treasury-renown">{renown} Renown</span>
          </span>
        </Tooltip>
        <Tooltip
          content={
            <span className="band-tip">
              {victoryRows.map((row) => (
                <span key={row.path} className="band-tip-row" data-testid={`band-victory-${row.path}`}>
                  {row.label}: {row.detail}
                </span>
              ))}
            </span>
          }
        >
          <span
            className="band-res"
            tabIndex={0}
            aria-label="Victory progress"
            data-testid="band-victory"
          >
            Victory
          </span>
        </Tooltip>
        <Tooltip
          content={
            <span className="band-tip-meaning">
              Research points unlock science nodes. Scholars add more per turn.
            </span>
          }
        >
          <span
            className="band-res"
            tabIndex={0}
            aria-label={`${research} Research, +${researchPerTurn} per turn`}
            data-testid="band-res-research"
          >
            <span data-testid="treasury-research">
              {research} Res (+{researchPerTurn}/t)
            </span>
          </span>
        </Tooltip>
      </div>

      <div className="band-actions">
        <Tooltip content={undo.tooltip}>
          <button
            type="button"
            className="band-btn"
            data-testid="undo-btn"
            aria-disabled={undo.disabled}
            onClick={undo.disabled ? undefined : undo.onClick}
          >
            Undo
          </button>
        </Tooltip>
        {advance && (
          <Tooltip content="Ends the month. Bots take their turns, then the economy resolves.">
            <button
              type="button"
              className="band-btn band-btn-primary"
              data-testid="advance-season-btn"
              disabled={advance.disabled}
              onClick={advance.onClick}
            >
              {advance.label}
            </button>
          </Tooltip>
        )}
        <div className="band-menu-anchor">
          <button
            type="button"
            className="band-btn"
            data-testid="band-btn-save"
            aria-expanded={openMenu === "save"}
            onClick={() => toggleMenu("save")}
          >
            Save / Load
          </button>
          {openMenu === "save" && (
            <div className="band-menu" data-testid="band-menu-save">
              {saveMenu}
            </div>
          )}
        </div>
        <BandNavButton testId="band-btn-progression" button={progression} />
        <BandNavButton testId="band-btn-religion" button={religion} />
        <BandNavButton testId="band-btn-diplomacy" button={diplomacy} />
        <div className="band-menu-anchor">
          <button
            type="button"
            className="band-btn"
            data-testid="band-btn-settings"
            aria-expanded={openMenu === "settings"}
            onClick={() => toggleMenu("settings")}
          >
            Settings
          </button>
          {openMenu === "settings" && (
            <div className="band-menu" data-testid="band-menu-settings">
              {settingsMenu}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function BandNavButton({ testId, button }: { testId: string; button: BandButton }) {
  return (
    <button
      type="button"
      className="band-btn"
      data-testid={testId}
      disabled={button.disabled}
      onClick={button.onClick}
    >
      {button.label}
      {button.badge}
    </button>
  );
}
