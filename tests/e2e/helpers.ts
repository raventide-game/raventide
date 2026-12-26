import { expect, type BrowserContext, type Page } from "@playwright/test";
import {
  hexDistance,
  hexNeighbors,
  HexMap,
  isWaterTerrain,
  NORTH_SEA_RIM_MAP,
  RIVERS_OF_THE_RUS_MAP,
  TWIN_FJORDS_MAP,
  type AxialCoord,
  type MapDefinition
} from "@raventide/engine";

function mapLabel(definition: MapDefinition): string {
  return `${definition.name} · ${HexMap.fromDefinition(definition).tiles.length} Hexes`;
}

export const TWIN_FJORDS_LABEL = mapLabel(TWIN_FJORDS_MAP);
export const NORTH_SEA_RIM_LABEL = mapLabel(NORTH_SEA_RIM_MAP);
export const RIVERS_OF_THE_RUS_LABEL = mapLabel(RIVERS_OF_THE_RUS_MAP);
export const TWIN_FJORDS_START: AxialCoord = { q: TWIN_FJORDS_MAP.starts[0]!.q, r: TWIN_FJORDS_MAP.starts[0]!.r };
export const TWIN_FJORDS_TILE_COORDS: AxialCoord[] = HexMap.fromDefinition(TWIN_FJORDS_MAP).tiles.map((t) => ({
  q: t.q,
  r: t.r
}));
export const TWIN_FJORDS_HEX_COUNT = HexMap.fromDefinition(TWIN_FJORDS_MAP).tiles.length;

export function villageApproachTile(village: AxialCoord): AxialCoord {
  const land = hexNeighbors(village).filter((n) => {
    const tile = twinFjordsTiles.find((t) => t.q === n.q && t.r === n.r);
    return tile !== undefined && !isWaterTerrain(tile.terrain) && tile.terrain !== "MOUNTAINS";
  });
  return land.sort((a, b) => hexDistance(a, TWIN_FJORDS_START) - hexDistance(b, TWIN_FJORDS_START))[0]!;
}
const twinFjordsTiles = HexMap.fromDefinition(TWIN_FJORDS_MAP).tiles;
export const TWIN_FJORDS_EMBARK_TILE: AxialCoord = hexNeighbors(TWIN_FJORDS_START).find((n) =>
  twinFjordsTiles.some((t) => t.q === n.q && t.r === n.r && isWaterTerrain(t.terrain))
)!;
export const TWIN_FJORDS_LAND_TARGET: AxialCoord = twinFjordsTiles
  .filter((t) => hexDistance(t, TWIN_FJORDS_START) === 3 && t.terrain === "FARMLAND")
  .map((t) => ({ q: t.q, r: t.r }))[0]!;
const centreQ = twinFjordsTiles.reduce((sum, t) => sum + t.q, 0) / twinFjordsTiles.length;
const centreR = twinFjordsTiles.reduce((sum, t) => sum + t.r, 0) / twinFjordsTiles.length;
export const TWIN_FJORDS_SHROUD_TILE: AxialCoord = twinFjordsTiles
  .filter((t) => hexDistance(t, TWIN_FJORDS_START) >= 8)
  .map((t) => ({ q: t.q, r: t.r }))
  .reduce((best, t) =>
    Math.hypot(t.q - centreQ, t.r - centreR) < Math.hypot(best.q - centreQ, best.r - centreR) ? t : best
  );

export const DEFAULT_GAME_SEED = "79301";

export async function startDefaultGame(page: Page, options: { fog?: boolean } = {}): Promise<void> {
  await page.goto("/?debug");
  await expect(page.getByTestId("wasm-status")).toHaveText("ready");
  await expect(page.getByTestId("webgl-status")).toHaveText("ready");
  await page.getByTestId("main-menu-new-game-btn").click();
  await expect(page.getByTestId("game-setup")).toBeVisible();
  await page.getByTestId("setup-seed-input").fill(DEFAULT_GAME_SEED);
  await page.getByTestId("setup-fog-of-war").setChecked(options.fog ?? true);
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("game-setup")).toHaveCount(0);
  await expect(page.getByTestId("top-band")).toBeVisible();
  await expect(page.getByTestId("map-label")).toContainText(TWIN_FJORDS_LABEL);
}

export async function showCameraControls(page: Page): Promise<void> {
  await page.getByTestId("band-btn-settings").click();
  await expect(page.getByTestId("band-menu-settings")).toBeVisible();
  await page.getByTestId("camera-controls-toggle").click();
  await expect(page.getByTestId("camera-controls-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("band-menu-settings-close").click();
  await expect(page.locator(".camera-controls")).toBeVisible();
}

export async function returnToMainMenuFromBand(page: Page): Promise<void> {
  await page.getByTestId("band-btn-settings").click();
  await expect(page.getByTestId("band-menu-settings")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByTestId("band-main-menu-btn").click();
  await expect(page.getByTestId("main-menu")).toBeVisible();
}

export async function openNewGameFromBand(page: Page): Promise<void> {
  await returnToMainMenuFromBand(page);
  await page.getByTestId("main-menu-new-game-btn").click();
  await expect(page.getByTestId("game-setup")).toBeVisible();
}

export async function addLoopbackIceTwins(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const origAddIceCandidate = RTCPeerConnection.prototype.addIceCandidate as (
      this: RTCPeerConnection,
      candidate?: RTCIceCandidateInit | null
    ) => Promise<void>;
    RTCPeerConnection.prototype.addIceCandidate = function (
      this: RTCPeerConnection,
      candidate?: RTCIceCandidateInit | null
    ): Promise<void> {
      const result = origAddIceCandidate.call(this, candidate);
      if (
        candidate &&
        typeof candidate.candidate === "string" &&
        candidate.candidate.includes(" typ host ")
      ) {
        const loopbackCandidate = candidate.candidate.replace(
          /\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/,
          "127.0.0.1"
        );
        if (loopbackCandidate !== candidate.candidate) {
          origAddIceCandidate
            .call(this, {
              candidate: loopbackCandidate,
              sdpMid: candidate.sdpMid ?? null,
              sdpMLineIndex: candidate.sdpMLineIndex ?? null
            })
            .catch(() => {});
        }
      }
      return result;
    } as typeof RTCPeerConnection.prototype.addIceCandidate;
  });
}

export async function openBandPanel(page: Page, panel: "army" | "holds"): Promise<void> {
  const title = panel === "army" ? "Army" : "Holds";
  const heading = page.getByTestId("band-panel-heading");
  if ((await heading.count()) === 0 || (await heading.textContent())?.trim() !== title) {
    await page.getByTestId(`band-btn-${panel}`).click();
  }
  await expect(heading).toHaveText(title);
}

export async function openBandSettings(page: Page): Promise<void> {
  const menu = page.getByTestId("band-menu-settings");
  if (!(await menu.isVisible())) {
    await page.getByTestId("band-btn-settings").click();
  }
  await expect(menu).toBeVisible();
}

export async function openBandMenu(page: Page, menu: "save" | "settings"): Promise<void> {
  if (!(await page.getByTestId(`band-menu-${menu}`).isVisible())) {
    await page.getByTestId(`band-btn-${menu}`).click();
  }
}

export type VillageDebugWindow = Window & {
  __RAVENTIDE_DEBUG__?: {
    getVillages(): { id: string; name: string; coord: AxialCoord }[];
    getTileScreenPosition(coord: AxialCoord): { x: number; y: number } | null;
    grantFoundingResources?(factionId: string): void;
  };
};

export async function tileScreenPoint(page: Page, coord: AxialCoord): Promise<{ x: number; y: number }> {
  const pos = await page.evaluate(
    (c) => (window as VillageDebugWindow).__RAVENTIDE_DEBUG__?.getTileScreenPosition(c) ?? null,
    coord
  );
  expect(pos).not.toBeNull();
  return pos!;
}

export async function openSettlementTab(
  page: Page,
  tab: "overview" | "build" | "recruit" | "population" | "defense"
): Promise<void> {
  await page.getByTestId(`settlement-tab-${tab}`).click();
}

export async function restartDefaultGame(page: Page, options: { fog: boolean }): Promise<void> {
  await openNewGameFromBand(page);
  await page.getByTestId("setup-seed-input").fill(DEFAULT_GAME_SEED);
  await page.getByTestId("setup-fog-of-war").setChecked(options.fog);
  await page.getByTestId("setup-start-btn").click();
  await expect(page.getByTestId("top-band")).toBeVisible();
}
