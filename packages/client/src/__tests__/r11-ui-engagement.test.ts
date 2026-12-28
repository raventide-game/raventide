import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInitialState, HexMap, TWIN_FJORDS_MAP } from "@raventide/engine";
import { createMusicPlayer } from "../audio/musicPlayer.js";
import { createSfxPlayer, parseSfxSettings } from "../audio/sfxPlayer.js";
import { BuildingTile } from "../ui/BuildingTile.js";
import { CoalitionBanner } from "../ui/CoalitionBanner.js";
import { DiplomacyModal } from "../ui/DiplomacyModal.js";
import { MainMenu } from "../ui/MainMenu.js";
import { SettlementDrawer } from "../ui/SettlementDrawer.js";
import { TurnReport } from "../ui/TurnReport.js";
import { VictoryOverlay } from "../ui/VictoryOverlay.js";
import { createViewportStore } from "../ui/viewportStore.js";

describe("R11 Engagement, Audio & UI Polish", () => {
  it("parses and persists SFX settings and plays safely without AudioContext", () => {
    expect(parseSfxSettings(null)).toEqual({ volume: 65, muted: false });
    expect(parseSfxSettings('{"volume":140,"muted":true}')).toEqual({ volume: 100, muted: true });
    const data = new Map<string, string>();
    const sfx = createSfxPlayer({
      storage: {
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => void data.set(k, v)
      }
    });
    sfx.update({ volume: 40, muted: false });
    expect(sfx.getSettings()).toEqual({ volume: 40, muted: false });
    expect(() => sfx.play("warHorn")).not.toThrow();
  });

  it("switches musicPlayer to a combat track on battle mode and advances on nextTrack", async () => {
    const data = new Map<string, string>();
    class FakeAudio extends EventTarget {
      src = "";
      volume = 1;
      muted = false;
      play = vi.fn(() => Promise.resolve());
    }
    const audios: FakeAudio[] = [];
    const target = new EventTarget();
    const player = createMusicPlayer({
      createAudio: () => {
        const a = new FakeAudio();
        audios.push(a);
        return a;
      },
      storage: {
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => void data.set(k, v)
      }
    });
    player.listen(target);
    target.dispatchEvent(new Event("pointerdown"));
    await Promise.resolve();
    await Promise.resolve();

    player.setMode("battle");
    expect(audios[0]!.src).toMatch(/blood-rage\.mp3|ragnarok\.mp3/);
    const beforeFile = player.getCurrentTrack().file;
    player.nextTrack();
    expect(player.getCurrentTrack().file).not.toBe(beforeFile);
  });

  it("renders a Resume Game button in MainMenu when onClose is provided", () => {
    const noop = () => undefined;
    const paused = renderToStaticMarkup(
      createElement(MainMenu, {
        open: true,
        continueLabel: "Turn 5",
        status: "",
        onNewGame: noop,
        onContinue: noop,
        onLoadGame: noop,
        onMultiplayer: noop,
        onMapEditor: noop,
        onClose: noop
      })
    );
    expect(paused).toContain('data-testid="main-menu-resume-btn"');
    expect(paused).toContain("Resume Game");
    expect(paused).toMatch(/<img[^>]*class="main-menu-emblem"[^>]*src="[^"]*logo\.png"/);
    expect(paused).not.toContain('<svg class="main-menu-emblem"');

    const titleOnly = renderToStaticMarkup(
      createElement(MainMenu, {
        open: true,
        continueLabel: null,
        status: "",
        onNewGame: noop,
        onContinue: noop,
        onLoadGame: noop,
        onMultiplayer: noop,
        onMapEditor: noop
      })
    );
    expect(titleOnly).not.toContain('data-testid="main-menu-resume-btn"');
  });

  it("renders campaign summary scoreboard and saga epilogue in VictoryOverlay", () => {
    const markup = renderToStaticMarkup(
      createElement(VictoryOverlay, {
        victory: { factionId: "p1", path: "HIGH_KING", turn: 96 },
        winnerName: "Clan One",
        playerWon: true,
        summary: {
          yearsReigned: 8,
          holdsHeld: 3,
          renown: 620,
          faithLabel: "Old Gods",
          standings: [
            { name: "Clan One", holds: 3, renown: 620, isPlayer: true },
            { name: "Clan Two", holds: 1, renown: 310, isPlayer: false }
          ]
        },
        onKeepPlaying: vi.fn(),
        onMainMenu: vi.fn()
      })
    );
    expect(markup).toContain('data-testid="victory-summary"');
    expect(markup).toContain("620");
    expect(markup).toContain("Clan Two");
  });

  it("renders inline primary yield preview on BuildingTile", () => {
    const markup = renderToStaticMarkup(
      createElement(BuildingTile, {
        kind: "FARMSTEAD",
        label: "Farmstead",
        tier: 1,
        cost: { timber: 30, iron: 0, stone: 0, silver: 20 },
        locked: false,
        unavailable: false,
        yieldSummary: "+18 Food"
      })
    );
    expect(markup).toContain("+18 Food");
    expect(markup).toContain("building-tile-yield");
  });

  it("scopes aria-live to TurnReport lines instead of the interactive wrapper", () => {
    const markup = renderToStaticMarkup(
      createElement(TurnReport, {
        log: { entries: [{ turn: 2, lines: ["Resources: +5 timber"] }], open: 0 },
        onChange: vi.fn()
      })
    );
    expect(markup).toContain('aria-live="polite"');
    expect(markup).not.toMatch(/<section[^>]*role="status"/);
  });

  it("notifies only matching viewportStore subscribers on updates", () => {
    const store = createViewportStore(0);
    const listener = vi.fn();
    const unsub = store.subscribe(listener);
    store.set(0);
    expect(listener).not.toHaveBeenCalled();
    store.set(42);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get()).toBe(42);
    unsub();
    store.set(99);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("wraps clickable CoalitionBanner button in a role=status container instead of overriding button semantics", () => {
    const markup = renderToStaticMarkup(
      createElement(CoalitionBanner, {
        leaderName: "Clan Bjorn",
        isActivePlayer: true,
        onClick: vi.fn()
      })
    );
    expect(markup).toContain('class="coalition-banner-wrap" role="status"');
    expect(markup).not.toMatch(/<button[^>]*role="status"/);
  });

  it("disables Sell Thrall in SettlementDrawer for Christian realms and shows inline treachery warning in DiplomacyModal", () => {
    const map = HexMap.fromDefinition(TWIN_FJORDS_MAP);
    const state = createInitialState(
      {
        seed: 91011,
        mapId: "twin-fjords",
        factions: [
          { id: "p1", name: "Clan One", isHuman: true },
          { id: "p2", name: "Clan Two", isHuman: false, botPersonality: "MERCHANT_JARL" }
        ]
      },
      map
    );
    const human = state.factions.find((f) => f.id === "p1")!;
    const hold = state.settlements.find((s) => s.factionId === "p1")!;
    const christian = { ...human, religion: { ...human.religion, faithPath: "CHRISTIAN" as const } };
    const holdWithThralls = {
      ...hold,
      thralls: 3
    };
    const noop = () => undefined;
    const drawerHtml = renderToStaticMarkup(
      createElement(SettlementDrawer, {
        settlement: holdWithThralls,
        treasury: christian.treasury,
        faction: christian,
        season: state.season,
        monthInSeason: 1,
        currentTurn: state.turn,
        onBuild: noop,
        onUpgradeBuilding: noop,
        onUpgradeHall: noop,
        onCancelConstruction: noop,
        onRecruitLord: noop,
        onHoldFeast: noop,
        onSellThrall: noop,
        onFreeThrall: noop,
        onClose: noop
      })
    );
    expect(drawerHtml).toMatch(/data-testid="sell-thrall-btn"[^>]*disabled/);
    expect(drawerHtml).toContain("Christian doctrine forbids selling thralls");

    const alliedState = {
      ...state,
      diplomaticRelations: state.diplomaticRelations.map((r) => ({ ...r, treaties: ["ALLIANCE" as const] }))
    };
    const dipHtml = renderToStaticMarkup(
      createElement(DiplomacyModal, {
        state: alliedState,
        humanFaction: human,
        onProposeTreaty: noop,
        onRespondTreaty: noop,
        onDeclareWar: noop,
        onBreakTreaty: noop,
        onExecuteCovertOp: noop,
        onClose: noop
      })
    );
    expect(dipHtml).toContain('data-testid="declare-war-note-p2"');
    expect(dipHtml).toContain("Treachery:");
  });
});
