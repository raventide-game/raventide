import { describe, expect, it } from "vitest";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TWIN_FJORDS_MAP } from "@raventide/engine";
import { MultiplayerModal } from "../ui/MultiplayerModal.js";

const render = (isLocalCoordinator: boolean) =>
  renderToStaticMarkup(
    createElement(MultiplayerModal, {
      open: true,
      snapshot: {
        mode: "lobby",
        isLocalCoordinator,
        lobbyPeers: [],
        slots: [],
        committedSlotIds: [],
        localCommittedThisTurn: false
      },
      activeMapDef: TWIN_FJORDS_MAP,
      defaultSeed: 1,
      queuedCommands: []
    } as unknown as ComponentProps<typeof MultiplayerModal>)
  );

describe("lobby fog of war", () => {
  it("lets the coordinator choose", () => {
    expect(render(true)).toContain('data-testid="mp-fog-of-war"');
  });

  it("shows guests no checkbox that could differ from the host setting", () => {
    const markup = render(false);
    expect(markup).not.toContain('data-testid="mp-fog-of-war"');
    expect(markup).toContain("Fog of war: set by host");
  });
});
