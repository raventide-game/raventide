import { useEffect, useState, type ReactNode } from "react";
import type { ResourceBundle, ResourceDeltas } from "@raventide/engine";
import { BAND_COUNTERS, Icon, type IconName } from "./icons";
import { Tooltip } from "./Tooltip";
import { renownTooltipText, type VictoryProgressRow } from "./victoryProgress";

export type DeltaTone = "gain" | "loss" | "neutral";

export function formatSignedDelta(value: number): { text: string; tone: DeltaTone } {
  if (value > 0) return { text: `+${value}`, tone: "gain" };
  if (value < 0) return { text: `\u2212${Math.abs(value)}`, tone: "loss" };
  return { text: "0", tone: "neutral" };
}

type ResourceKey = keyof ResourceBundle;

const RESOURCE_MEANING: Record<ResourceKey, string> = {
  timber: "Wood for buildings and ships.",
  iron: "Metal for weapons, gear and recruitment.",
  stone: "Masonry for walls, towers and hall upgrades.",
  silver: "Coin for recruitment, training upkeep and diplomacy."
};
const RESOURCE_KEYS = Object.keys(RESOURCE_MEANING) as ResourceKey[];

export interface BandButton {
  label: string;
  name?: string | undefined;
  status?: string | undefined;
  disabled: boolean;
  badge?: ReactNode;
  onClick: () => void;
}

interface TopBandProps {
  turnLabel: string;
  seasonEffect: string;
  resources: ResourceBundle;
  thralls: number;
  getDeltas: () => ResourceDeltas;
  incomeKey: string;
  incomeBeforeTribute: boolean;
  renown: number;
  renownTarget: number | null;
  victoryRows: readonly VictoryProgressRow[];
  research: number;
  researchPerTurn: number;
  undo: { disabled: boolean; tooltip: string; onClick: () => void };
  advance: { label: string; busy?: boolean; disabled: boolean; onClick: () => void } | null;
  army: BandButton;
  holds: BandButton;
  progression: BandButton;
  religion: BandButton;
  diplomacy: BandButton;
  saveMenu: ReactNode;
  settingsMenu: ReactNode;
}

const THRALLS_MEANING =
  "Unfree workers add output and revolt risk. A hold sells one for 20 Silver or frees one for 1 Renown.";
const RESEARCH_MEANING = "Research points unlock science nodes. Scholars add more per turn.";

type BandMenu = "save" | "settings";

function DeltaLine({ label, value }: { label: string; value: number }) {
  const { text, tone } = formatSignedDelta(value);
  return (
    <span className={`band-tip-row band-tone-${tone}`}>
      {label} {text}
    </span>
  );
}

export function ResourceTip({
  resourceKey,
  getDeltas,
  beforeTribute
}: {
  resourceKey: ResourceKey;
  getDeltas: () => ResourceDeltas;
  beforeTribute: boolean;
}) {
  let deltas: ResourceDeltas;
  try {
    deltas = getDeltas();
  } catch {
    return (
      <span className="band-tip">
        <span className="band-tip-title">{BAND_COUNTERS[resourceKey].label}</span>
        <span className="band-tip-meaning">{RESOURCE_MEANING[resourceKey]}</span>
      </span>
    );
  }
  const netDelta = formatSignedDelta(deltas.net[resourceKey]);
  return (
    <span className="band-tip">
      <span className="band-tip-title">{BAND_COUNTERS[resourceKey].label}</span>
      <span className="band-tip-meaning">{RESOURCE_MEANING[resourceKey]}</span>
      <span className={`band-tip-net band-tone-${netDelta.tone}`} data-testid={`band-delta-${resourceKey}`}>
        Net per turn {netDelta.text}
        {beforeTribute && BEFORE_TRIBUTE}
      </span>
      <DeltaLine label="Production" value={deltas.production[resourceKey]} />
      <DeltaLine label="Other (upkeep, tribute, raids)" value={deltas.other[resourceKey]} />
    </span>
  );
}

const NO_VICTORY_PATH = "No victory path is on";

export function deferIncome(getDeltas: () => ResourceDeltas, publish: (net: ResourceBundle | null) => void): () => void {
  const run = () => {
    try {
      publish(getDeltas().net);
    } catch (err) {
      publish(null);
      throw err;
    }
  };
  if (typeof requestIdleCallback === "function") {
    const handle = requestIdleCallback(run, { timeout: 500 });
    return () => cancelIdleCallback(handle);
  }
  const timer = setTimeout(run, 0);
  return () => clearTimeout(timer);
}

const BEFORE_TRIBUTE = ", before tribute";

export function resourceName(label: string, amount: number, income: number | undefined, beforeTribute = false): string {
  if (!income) return `${label} ${amount}`;
  return `${label} ${amount}, ${formatSignedDelta(income).text} per turn${beforeTribute ? BEFORE_TRIBUTE : ""}`;
}

export function IncomeFigure({ resource, value }: { resource: ResourceKey; value: number }) {
  if (value === 0) return null;
  const { text, tone } = formatSignedDelta(value);
  return (
    <span className={`band-income band-tone-${tone}`} data-testid={`band-income-${resource}`}>
      {text}
    </span>
  );
}

export function TopBand({
  turnLabel,
  seasonEffect,
  resources,
  thralls,
  getDeltas,
  incomeKey,
  incomeBeforeTribute,
  renown,
  renownTarget,
  victoryRows,
  research,
  researchPerTurn,
  undo,
  advance,
  army,
  holds,
  progression,
  religion,
  diplomacy,
  saveMenu,
  settingsMenu
}: TopBandProps) {
  const [published, setPublished] = useState<{ key: string; net: ResourceBundle | null } | null>(null);
  const income = published?.key === incomeKey ? published.net : null;
  useEffect(
    () => deferIncome(getDeltas, (net) => setPublished({ key: incomeKey, net })),
    [getDeltas, incomeKey]
  );
  const victoryText = victoryRows.map((row) => `${row.label}: ${row.detail}`).join(". ");
  const renownText = renownTarget === null ? String(renown) : `${renown}/${renownTarget}`;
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
      <div className="band-left">
        <div className="band-resources" data-testid="treasury-bar">
          {RESOURCE_KEYS.map((key) => (
            <Tooltip
              key={key}
              description={RESOURCE_MEANING[key]}
              content={
                <ResourceTip
                  resourceKey={key}
                  getDeltas={getDeltas}
                  beforeTribute={incomeBeforeTribute && key === "silver"}
                />
              }
            >
              <button
                type="button"
                className="band-res"
                aria-label={resourceName(
                  BAND_COUNTERS[key].label,
                  resources[key],
                  income?.[key],
                  incomeBeforeTribute && key === "silver"
                )}
                data-testid={`band-res-${key}`}
              >
                <Icon name={BAND_COUNTERS[key].icon} />
                <span data-testid={`treasury-${key}`}>{resources[key]}</span>
                {income && <IncomeFigure resource={key} value={income[key]} />}
              </button>
            </Tooltip>
          ))}
          <Tooltip
            description={THRALLS_MEANING}
            content={
              <span className="band-tip">
                <span className="band-tip-title">{BAND_COUNTERS.thralls.label}</span>
                <span className="band-tip-meaning">{THRALLS_MEANING}</span>
              </span>
            }
          >
            <button
              type="button"
              className="band-res"
              aria-label={`${BAND_COUNTERS.thralls.label} ${thralls}`}
              data-testid="band-thralls"
            >
              <Icon name={BAND_COUNTERS.thralls.icon} />
              <span data-testid="thralls-count">{thralls}</span>
            </button>
          </Tooltip>
          <Tooltip
            description={renownTooltipText(renownTarget)}
            content={
              <span className="band-tip">
                <span className="band-tip-title">{BAND_COUNTERS.renown.label}</span>
                <span className="band-tip-meaning">{renownTooltipText(renownTarget)}</span>
              </span>
            }
          >
            <button
              type="button"
              className="band-res"
              aria-label={`${BAND_COUNTERS.renown.label} ${renown}`}
              data-testid="band-res-renown"
            >
              <Icon name={BAND_COUNTERS.renown.icon} />
              <span data-testid="treasury-renown">{renown}</span>
            </button>
          </Tooltip>
          <Tooltip
            description={victoryText || NO_VICTORY_PATH}
            content={
              <span className="band-tip">
                <span className="band-tip-title">{BAND_COUNTERS.victory.label}</span>
                {victoryRows.length === 0 && <span className="band-tip-meaning">{NO_VICTORY_PATH}</span>}
                {victoryRows.map((row) => (
                  <span key={row.path} className="band-tip-row" data-testid={`band-victory-${row.path}`}>
                    {row.label}: {row.detail}
                  </span>
                ))}
              </span>
            }
          >
            <button
              type="button"
              className="band-res band-progress-full"
              aria-label={BAND_COUNTERS.victory.label}
              data-testid="band-victory"
            >
              <Icon name={BAND_COUNTERS.victory.icon} />
              <span data-testid="treasury-victory">{renownText}</span>
            </button>
          </Tooltip>
          <Tooltip
            description={RESEARCH_MEANING}
            content={
              <span className="band-tip">
                <span className="band-tip-title">{BAND_COUNTERS.research.label}</span>
                <span className="band-tip-meaning">{RESEARCH_MEANING}</span>
              </span>
            }
          >
            <button
              type="button"
              className="band-res band-progress-full"
              aria-label={`${BAND_COUNTERS.research.label} ${research}, +${researchPerTurn} per turn`}
              data-testid="band-res-research"
            >
              <Icon name={BAND_COUNTERS.research.icon} />
              <span data-testid="treasury-research">
                {research} +{researchPerTurn}/t
              </span>
            </button>
          </Tooltip>
          <Tooltip
            description={`${victoryText || NO_VICTORY_PATH}. ${BAND_COUNTERS.research.label} ${research}, +${researchPerTurn} per turn`}
            content={
              <span className="band-tip">
                <span className="band-tip-title">{BAND_COUNTERS.victory.label}</span>
                {victoryRows.length === 0 && <span className="band-tip-meaning">{NO_VICTORY_PATH}</span>}
                {victoryRows.map((row) => (
                  <span key={row.path} className="band-tip-row">
                    {row.label}: {row.detail}
                  </span>
                ))}
                <span className="band-tip-title">{BAND_COUNTERS.research.label}</span>
                <span className="band-tip-meaning">
                  {research} +{researchPerTurn} per turn
                </span>
              </span>
            }
          >
            <button
              type="button"
              className="band-res band-progress-compact"
              aria-label={`${BAND_COUNTERS.victory.label} ${renownText}, ${BAND_COUNTERS.research.label} ${research}`}
              data-testid="band-progress"
            >
              <Icon name={BAND_COUNTERS.victory.icon} />
              <span data-testid="treasury-progress">{renownText}</span>
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="band-center">
        <div className="band-turn">
        <Tooltip
          content={
            seasonEffect ? (
              <span className="band-tip">
                <span className="band-tip-title">Season effect</span>
                <span className="band-tip-meaning" data-testid="season-effect">
                  {seasonEffect}
                </span>
              </span>
            ) : null
          }
        >
          <span
            className="band-calendar"
            tabIndex={0}
            aria-label={seasonEffect ? `${turnLabel}, ${seasonEffect}` : turnLabel}
            data-testid="band-calendar"
          >
            <span className="band-value" data-testid="turn-label">
              {turnLabel}
            </span>
          </span>
        </Tooltip>
        </div>
        {advance && (
          <Tooltip content={`${advance.label.replace(/\.+$/, "")}. Bots take their turns, then the economy resolves.`}>
            <button
              type="button"
              className="band-btn band-btn-primary"
              data-testid="advance-season-btn"
              aria-label={advance.label}
              disabled={advance.disabled}
              onClick={advance.onClick}
            >
              <Icon name="advance" />
              {advance.busy ? "Resolving" : "End turn"}
            </button>
          </Tooltip>
        )}
      </div>

      <div className="band-actions">
        <Tooltip content={undo.tooltip}>
          <button
            type="button"
            className="band-btn band-btn-icon"
            data-testid="undo-btn"
            aria-label="Undo"
            aria-disabled={undo.disabled}
            onClick={undo.disabled ? undefined : undo.onClick}
          >
            <Icon name="undo" />
            <span className="band-btn-label">Undo</span>
          </button>
        </Tooltip>
        <div className="band-menu-anchor">
          <Tooltip content={openMenu === "save" ? null : "Save / Load"}>
            <button
              type="button"
              className="band-btn band-btn-icon"
              data-testid="band-btn-save"
              aria-label="Save / Load"
              aria-expanded={openMenu === "save"}
              onClick={() => toggleMenu("save")}
            >
              <Icon name="save" />
              <span className="band-btn-label">Save / Load</span>
            </button>
          </Tooltip>
          {openMenu === "save" && (
            <div className="band-menu" data-testid="band-menu-save">
              <div className="band-menu-head">
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="band-menu-save-close"
                  onClick={() => setOpenMenu(null)}
                >
                  Close
                </button>
              </div>
              {saveMenu}
            </div>
          )}
        </div>
        <BandNavButton testId="band-btn-army" icon="army" button={army} />
        <BandNavButton testId="band-btn-holds" icon="holds" button={holds} />
        <BandNavButton testId="band-btn-progression" icon="progression" button={progression} />
        <BandNavButton testId="band-btn-religion" icon="faith" button={religion} />
        <BandNavButton testId="band-btn-diplomacy" icon="diplomacy" button={diplomacy} />
        <div className="band-menu-anchor">
          <Tooltip content={openMenu === "settings" ? null : "Settings"}>
            <button
              type="button"
              className="band-btn band-btn-icon"
              data-testid="band-btn-settings"
              aria-label="Settings"
              aria-expanded={openMenu === "settings"}
              onClick={() => toggleMenu("settings")}
            >
              <Icon name="settings" />
              <span className="band-btn-label">Settings</span>
            </button>
          </Tooltip>
          <div className="band-menu" data-testid="band-menu-settings" hidden={openMenu !== "settings"}>
            <div className="band-menu-head">
              <button
                type="button"
                className="hud-btn-secondary"
                data-testid="band-menu-settings-close"
                onClick={() => setOpenMenu(null)}
              >
                Close
              </button>
            </div>
            {settingsMenu}
          </div>
        </div>
      </div>
    </header>
  );
}

function BandNavButton({ testId, icon, button }: { testId: string; icon: IconName; button: BandButton }) {
  const fullName = button.name ?? button.label;
  const name = button.status ? `${fullName}, ${button.status}` : fullName;
  return (
    <Tooltip content={name}>
      <button
        type="button"
        className="band-btn band-btn-icon"
        data-testid={testId}
        aria-label={name}
        disabled={button.disabled}
        onClick={button.onClick}
      >
        <Icon name={icon} />
        <span className="band-btn-label">{button.label}</span>
        {button.badge}
      </button>
    </Tooltip>
  );
}
