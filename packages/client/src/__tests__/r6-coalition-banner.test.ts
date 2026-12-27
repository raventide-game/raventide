import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CoalitionBanner } from "../ui/CoalitionBanner";

describe("coalition banner", () => {
  it("warns against the coalition target in a status region", () => {
    const markup = renderToStaticMarkup(createElement(CoalitionBanner, { leaderName: "Clan Two" }));
    expect(markup).toContain('data-testid="coalition-banner"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain("Coalition against Clan Two");
  });

  it("warns the active player when rivals unite against them", () => {
    const markup = renderToStaticMarkup(
      createElement(CoalitionBanner, { leaderName: "Clan One", isActivePlayer: true })
    );
    expect(markup).toContain("Coalition against your clan!");
  });
});
