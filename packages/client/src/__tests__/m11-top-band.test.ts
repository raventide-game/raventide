import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TopBand } from "../ui/TopBand.js";

type TopBandProps = Parameters<typeof TopBand>[0];

const ZERO = { timber: 0, iron: 0, stone: 0, silver: 0 };
const ZERO_DELTAS = { net: ZERO, production: ZERO, other: ZERO };

function render(overrides: Partial<TopBandProps> = {}) {
  const getDeltas = vi.fn(() => ZERO_DELTAS);
  const props: TopBandProps = {
    turnLabel: "Turn 1 · Early Spring, Year 793",
    seasonEffect: "Harvest",
    resources: ZERO,
    thralls: 0,
    getDeltas,
    incomeKey: "0:p1",
    incomeBeforeTribute: false,
    renown: 0,
    renownTarget: 3000,
    victoryRows: [],
    research: 0,
    researchPerTurn: 0,
    undo: { disabled: true, tooltip: "Nothing to undo this turn", onClick: () => undefined },
    advance: null,
    army: { label: "Army", disabled: false, onClick: () => undefined },
    holds: { label: "Holds", disabled: false, onClick: () => undefined },
    progression: { label: "Progression", disabled: false, onClick: () => undefined },
    religion: { label: "Religion", disabled: false, onClick: () => undefined },
    diplomacy: { label: "Diplomacy", disabled: false, onClick: () => undefined },
    saveMenu: null,
    settingsMenu: null,
    ...overrides
  };
  const markup = renderToStaticMarkup(createElement(TopBand, props));
  return { markup, getDeltas };
}

function openingTag(markup: string, testId: string): string {
  const tag = markup.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0];
  if (tag === undefined) throw new Error(`no element with testid ${testId}`);
  return tag;
}

describe("M11 top band", () => {
  it("does not compute resource deltas during render", () => {
    const { getDeltas } = render();
    expect(getDeltas).not.toHaveBeenCalled();
  });

  it("names the season effect on the calendar", () => {
    const { markup } = render();
    expect(openingTag(markup, "band-calendar")).toContain("Harvest");
  });

  it("keeps a disabled Undo button focusable with aria-disabled", () => {
    const { markup } = render();
    const tag = openingTag(markup, "undo-btn");
    expect(tag).toContain('aria-disabled="true"');
    expect(tag).not.toMatch(/\sdisabled=""/);
  });

  it("renders resource chips as native buttons", () => {
    const { markup } = render();
    for (const key of ["timber", "iron", "stone", "silver", "renown", "research"]) {
      const tag = openingTag(markup, `band-res-${key}`);
      expect(tag.startsWith("<button")).toBe(true);
      expect(tag).toContain('type="button"');
      expect(tag).not.toContain('role="img"');
    }
  });

  it("names each focusable chip and the calendar with its label and value", () => {
    const { markup } = render({
      resources: { timber: 12, iron: 3, stone: 0, silver: 40 },
      renown: 5,
      research: 2,
      researchPerTurn: 1
    });
    expect(openingTag(markup, "band-res-timber")).toContain('aria-label="Timber 12"');
    expect(openingTag(markup, "band-res-iron")).toContain('aria-label="Iron 3"');
    expect(openingTag(markup, "band-res-renown")).toContain('aria-label="Renown 5"');
    expect(openingTag(markup, "band-res-research")).toContain('aria-label="Research 2, +1 per turn"');
    expect(openingTag(markup, "band-calendar")).toContain(
      'aria-label="Turn 1 · Early Spring, Year 793, Harvest"'
    );
  });
});

describe("resource chip toggletips", () => {
  it("describes every chip with text that is present while the tooltip is closed", () => {
    const { markup } = render({ victoryRows: [{ path: "HIGH_KING", label: "High King", detail: "1/9 holds" }] });
    const expected: Record<string, string> = {
      "band-res-timber": "Wood for buildings and ships.",
      "band-thralls": "Unfree workers add output and revolt risk.",
      "band-res-renown": "Saga of Renown is won at 3000 renown",
      "band-victory": "High King: 1/9 holds",
      "band-res-research": "Research points unlock science nodes.",
      "band-progress": "High King: 1/9 holds"
    };
    for (const [testId, text] of Object.entries(expected)) {
      const tag = openingTag(markup, testId);
      expect(tag).toContain('aria-expanded="false"');
      const id = tag.match(/aria-describedby="([^"]+)"/)?.[1];
      expect(id, testId).toBeDefined();
      const description = markup.split(`id="${id}"`)[1]?.split("</span>")[0];
      expect(description, testId).toContain(text);
    }
  });
});

describe("progress chip description", () => {
  it("says that no victory path is on before the research", () => {
    const { markup } = render({ victoryRows: [], research: 4, researchPerTurn: 2 });
    const id = openingTag(markup, "band-progress").match(/aria-describedby="([^"]+)"/)![1];
    expect(markup.split(`id="${id}"`)[1]).toMatch(/^[^>]*>No victory path is on\. Research 4, \+2 per turn</);
  });

  it("shows the renown without a target when Saga of Renown is off", () => {
    const { markup } = render({ renown: 120, renownTarget: null });
    expect(markup).not.toContain("null");
    expect(markup).toContain('<span data-testid="treasury-victory">120</span>');
    expect(markup).toContain('<span data-testid="treasury-progress">120</span>');
    expect(openingTag(markup, "band-progress")).toContain('aria-label="Victory progress 120, Research 0"');
  });

  it("says that no victory path is on in the victory chip description", () => {
    const { markup } = render({ victoryRows: [] });
    const id = openingTag(markup, "band-victory").match(/aria-describedby="([^"]+)"/)![1];
    expect(markup.split(`id="${id}"`)[1]).toMatch(/^[^>]*>No victory path is on</);
  });
});

describe("M14 thralls counter", () => {
  it("shows the thrall count with the word label in the top band", () => {
    const { markup } = render({ thralls: 12 });
    expect(openingTag(markup, "band-thralls")).toContain('aria-label="Thralls 12"');
    expect(markup).toContain(">12<");
  });
});

describe("R3 top band layout", () => {
  it("places the turn label beside Advance in the centre group", () => {
    const { markup } = render({
      advance: { label: "End Turn", disabled: false, onClick: () => undefined }
    });
    const left = markup.indexOf('class="band-left"');
    const turn = markup.indexOf('data-testid="turn-label"');
    const center = markup.indexOf('class="band-center"');
    const advance = markup.indexOf('data-testid="advance-season-btn"');
    const actions = markup.indexOf('class="band-actions"');
    expect(left).toBeLessThan(center);
    expect(turn).toBeGreaterThan(center);
    expect(turn).toBeLessThan(advance);
    expect(advance).toBeLessThan(actions);
  });
});

describe("R3 thralls tooltip", () => {
  it("wraps the thrall counter in a tooltip like the other band counters", () => {
    const { markup } = render({ thralls: 3 });
    expect(markup).toMatch(/class="ui-tooltip-wrap"><button[^>]*data-testid="band-thralls"/);
  });
});
