import { expect, test, type Page } from "@playwright/test";
import { openBandPanel, openSettlementTab } from "./helpers";

test.use({
  launchOptions: {
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--disable-features=WebRtcHideLocalIpsWithMdns"
    ]
  }
});

test("M9 3-Peer WebRTC Simultaneous Lockstep, 10 Turns Sync, Host Migration & Bot Takeover", async ({
  browser
}, testInfo) => {
  test.setTimeout(300_000);

  const context = await browser.newContext();
  // Keep original host ICE candidates and also register a 127.0.0.1 loopback twin so
  // real Chromium WebRTC UDP DataChannels work reliably across macOS Local Network privacy
  // and Linux CI containers without mDNS daemons.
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

  const pages: Page[] = [];
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  try {
    const p1 = await context.newPage();
    const p2 = await context.newPage();
    const p3 = await context.newPage();
    pages.push(p1, p2, p3);

    const labels = ["P1", "P2", "P3"];
    pages.forEach((page, idx) => {
      const tag = labels[idx]!;
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push(`[${tag}] ${msg.text()}`);
        }
      });
      page.on("pageerror", (err) => {
        pageErrors.push(`[${tag}] ${err.message}`);
      });
    });

    // 1. Load app on all 3 peers and wait for WASM + WebGL ready
    await Promise.all(
      pages.map(async (page) => {
        await page.goto("/?debug");
        await expect(page.getByTestId("wasm-status")).toHaveText("ready", { timeout: 60_000 });
        await expect(page.getByTestId("webgl-status")).toHaveText("ready", { timeout: 60_000 });
        await expect(page.getByTestId("main-menu")).toBeVisible();
      })
    );

    // 2. Join the same P2P room on all 3 pages (BroadcastChannel signaling + real WebRTC DataChannels)
    const roomCode = "VALHALLA-9";
    const playerNames = ["Jarl Alpha", "Jarl Beta", "Jarl Gamma"];

    for (let i = 0; i < pages.length; i++) {
      const page = pages[i]!;
      await page.getByTestId("main-menu-multiplayer-btn").click();
      await expect(page.getByTestId("mp-modal")).toBeVisible();
      await page.getByTestId("mp-room-code").fill(roomCode);
      await page.getByTestId("mp-player-name").fill(playerNames[i]!);
      await page.getByTestId("mp-relay-enabled").uncheck();
      await page.getByTestId("mp-join-room-btn").click();
    }

    // Wait for full 3-peer mesh convergence and identical Coordinator election
    await Promise.all(
      pages.map(async (page) => {
        await expect(page.getByTestId("mp-peer-count")).toHaveText("3", { timeout: 60_000 });
      })
    );

    const coordinatorIds = await Promise.all(
      pages.map(async (page) =>
        ((await page.getByTestId("mp-coordinator-id").textContent()) ?? "").trim()
      )
    );
    expect(coordinatorIds[0]).toBeTruthy();
    expect(coordinatorIds[0]).not.toBe("None");
    expect(coordinatorIds[1]).toBe(coordinatorIds[0]);
    expect(coordinatorIds[2]).toBe(coordinatorIds[0]);

    const localPeerIds = await Promise.all(
      pages.map(async (page) =>
        ((await page.getByTestId("mp-local-peer-id").textContent()) ?? "").trim()
      )
    );
    const coordinatorIdx = localPeerIds.findIndex((id) => id === coordinatorIds[0]);
    expect(coordinatorIdx).toBeGreaterThanOrEqual(0);

    const coordinatorPage = pages[coordinatorIdx]!;
    const survivors = pages.filter((_, idx) => idx !== coordinatorIdx);
    expect(survivors).toHaveLength(2);
    const survivorA = survivors[0]!;
    const survivorB = survivors[1]!;

    await expect(coordinatorPage.getByTestId("mp-start-match-btn")).toBeEnabled({
      timeout: 10_000
    });
    await expect(survivorA.getByTestId("mp-start-match-btn")).toBeDisabled();
    await expect(survivorB.getByTestId("mp-start-match-btn")).toBeDisabled();

    // 3. Coordinator starts the match; verify all 3 peers enter Turn 1 with bit-identical state hashes
    await coordinatorPage.getByTestId("mp-start-match-btn").click();

    await Promise.all(
      pages.map(async (page) => {
        await expect(page.getByTestId("mp-modal")).toHaveCount(0, { timeout: 15_000 });
        await expect(page.getByTestId("mp-hud-bar")).toBeVisible({ timeout: 15_000 });
        await expect(page.getByTestId("advance-season-btn")).toHaveCount(0);
        await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Early Spring, Year 793", {
          timeout: 15_000
        });
      })
    );

    const initialHashes = await Promise.all(
      pages.map(async (page) => ((await page.getByTestId("state-hash").textContent()) ?? "").trim())
    );
    expect(initialHashes[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(initialHashes[1]).toBe(initialHashes[0]);
    expect(initialHashes[2]).toBe(initialHashes[0]);

    // 4. Play 10 simultaneous turns (Turns 1 -> 11) with real queued orders on Turn 1 & strict hash checks
    let prevHash = initialHashes[0]!;

    // Turn 1: Peer A (survivorA) queues Cult of Odin; Peer B (survivorB) queues Timber Granary
    await survivorA.getByTestId("band-btn-religion").click();
    await expect(survivorA.getByTestId("religion-modal")).toBeVisible();
    await survivorA.getByTestId("select-cult-ODIN").click();
    await survivorA.getByTestId("close-religion-btn").click();
    await expect(survivorA.getByTestId("religion-modal")).toHaveCount(0);
    await expect(survivorA.getByTestId("mp-hud-clear-queue-btn")).toContainText("1");

    await openBandPanel(survivorB, "holds");
    await survivorB.getByTestId("open-settlement-btn").click();
    await expect(survivorB.getByTestId("settlement-drawer")).toBeVisible();
    await openSettlementTab(survivorB, "build");
    await survivorB.getByTestId("build-GRANARY").click();
    await survivorB.getByTestId("close-settlement-btn").click();
    await expect(survivorB.getByTestId("settlement-drawer")).toHaveCount(0);
    await expect(survivorB.getByTestId("mp-hud-clear-queue-btn")).toContainText("1");

    await openBandPanel(coordinatorPage, "army");
    await coordinatorPage.locator("[data-testid^='warband-btn-']").first().click();
    const unite = coordinatorPage.locator("[data-testid^='unite-with-']").first();
    await unite.click();
    await expect(coordinatorPage.getByTestId("mp-hud-clear-queue-btn")).toContainText("1");
    await expect(unite).toBeDisabled();
    await coordinatorPage.getByTestId("mp-hud-clear-queue-btn").click();
    await expect(unite).toBeEnabled();
    await coordinatorPage.getByTestId("inspector-close-btn").click();

    for (const page of pages) {
      await page.addLocatorHandler(
        page.getByTestId("dilemma-modal"),
        () => page.getByTestId("close-dilemma-btn").click(),
        { noWaitAfter: true }
      );
    }

    for (let turn = 1; turn <= 10; turn++) {
      await Promise.all(
        pages.map(async (page) => {
          const btn = page.getByTestId("mp-commit-turn-btn");
          await expect(btn).toBeEnabled({ timeout: 15_000 });
          await btn.click();
        })
      );

      const nextTurn = turn + 1;
      await Promise.all(
        pages.map(async (page) => {
          await expect(page.getByTestId("turn-label")).toContainText(`Turn ${nextTurn} ·`, {
            timeout: 20_000
          });
          await expect(page.getByTestId("mp-hud-phase")).not.toHaveText("DESYNCED");
          await expect(page.getByTestId("mp-hud-chain")).toContainText(`Chain T${nextTurn}`);
        })
      );

      const hashes = await Promise.all(
        pages.map(async (page) => ((await page.getByTestId("state-hash").textContent()) ?? "").trim())
      );
      expect(hashes[0]).toMatch(/^[0-9a-f]{64}$/);
      expect(hashes[0]).not.toBe(prevHash);
      expect(hashes[1]).toBe(hashes[0]);
      expect(hashes[2]).toBe(hashes[0]);
      prevHash = hashes[0]!;

      if (nextTurn === 2) {
        await expect(survivorA.getByTestId("band-btn-religion")).toHaveAccessibleName(/Cult of Odin/);
        await expect(survivorA.getByTestId("mp-hud-clear-queue-btn")).toHaveCount(0);
        await expect(survivorB.getByTestId("mp-hud-clear-queue-btn")).toHaveCount(0);
      }

      if (nextTurn === 4) {
        // Verify survivorB's queued Timber Granary (3-turn build) actually completed in synchronized state
        await openBandPanel(survivorB, "holds");
        await survivorB.getByTestId("open-settlement-btn").click();
        await expect(survivorB.getByTestId("settlement-drawer")).toBeVisible();
        await openSettlementTab(survivorB, "build");
        await expect(survivorB.getByTestId("built-GRANARY")).toBeVisible();
        await survivorB.getByTestId("close-settlement-btn").click();
        await expect(survivorB.getByTestId("settlement-drawer")).toHaveCount(0);
      }

      if (nextTurn === 5) {
        await survivorA.screenshot({ path: testInfo.outputPath("m9-mp-turn5.png") });
      }
    }

    // 5. Mid-game Creator disconnect -> automatic Host Migration + majority Bot Takeover vote
    const originalCoordinatorId = (
      (await coordinatorPage.getByTestId("mp-hud-coordinator").textContent()) ?? ""
    ).trim();
    const originalCreatorFactionId =
      (await coordinatorPage.getByTestId("mp-hud-bar").getAttribute("data-faction-id")) ?? "";
    expect(originalCoordinatorId).toBe(coordinatorIds[0]);
    expect(originalCreatorFactionId).toBeTruthy();

    await coordinatorPage.close();

    // Wait for both surviving peers to migrate coordinator & expose the inline Vote Bot button
    await Promise.all(
      survivors.map(async (page) => {
        await expect(page.getByTestId("mp-hud-coordinator")).not.toHaveText(originalCoordinatorId, {
          timeout: 30_000
        });
        await expect(page.getByTestId("mp-hud-coordinator")).not.toHaveText("None");
        await expect(
          page.getByTestId(`mp-hud-vote-bot-${originalCreatorFactionId}`)
        ).toBeVisible({ timeout: 30_000 });
      })
    );

    const newCoordA = (
      (await survivorA.getByTestId("mp-hud-coordinator").textContent()) ?? ""
    ).trim();
    const newCoordB = (
      (await survivorB.getByTestId("mp-hud-coordinator").textContent()) ?? ""
    ).trim();
    expect(newCoordA).toBeTruthy();
    expect(newCoordA).not.toBe(originalCoordinatorId);
    expect(newCoordB).toBe(newCoordA);

    // Both survivors vote for bot takeover (2/2 majority) -> disconnected slot converts to BOT
    await survivorA.getByTestId(`mp-hud-vote-bot-${originalCreatorFactionId}`).click();
    await survivorB.getByTestId(`mp-hud-vote-bot-${originalCreatorFactionId}`).click();

    await Promise.all(
      survivors.map(async (page) => {
        await expect(
          page.getByTestId(`mp-hud-vote-bot-${originalCreatorFactionId}`)
        ).toHaveCount(0, { timeout: 15_000 });
      })
    );

    await survivorA.screenshot({ path: testInfo.outputPath("m9-host-migrated.png") });

    // 6. Finish Turns 11 -> 16 (5 more simultaneous turns) with migrated coordinator + bot slot
    for (let turn = 11; turn <= 15; turn++) {
      await Promise.all(
        survivors.map(async (page) => {
          const btn = page.getByTestId("mp-commit-turn-btn");
          await expect(btn).toBeEnabled({ timeout: 15_000 });
          await btn.click();
        })
      );

      const nextTurn = turn + 1;
      await Promise.all(
        survivors.map(async (page) => {
          await expect(page.getByTestId("turn-label")).toContainText(`Turn ${nextTurn} ·`, {
            timeout: 20_000
          });
          await expect(page.getByTestId("mp-hud-phase")).not.toHaveText("DESYNCED");
          await expect(page.getByTestId("mp-hud-chain")).toContainText(`Chain T${nextTurn}`);
        })
      );

      const hashA = ((await survivorA.getByTestId("state-hash").textContent()) ?? "").trim();
      const hashB = ((await survivorB.getByTestId("state-hash").textContent()) ?? "").trim();
      expect(hashA).toMatch(/^[0-9a-f]{64}$/);
      expect(hashA).not.toBe(prevHash);
      expect(hashB).toBe(hashA);
      prevHash = hashA;
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await context.close();
  }
});
