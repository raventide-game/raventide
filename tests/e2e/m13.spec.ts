import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { addLoopbackIceTwins } from "./helpers";

const RELAY_URL = "ws://127.0.0.1:8787";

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

function openRelaySocket(room: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${RELAY_URL}/${room}`);
    ws.binaryType = "arraybuffer";
    ws.onopen = () => resolve(ws);
    ws.onerror = () => reject(new Error(`Relay socket failed for room ${room}`));
  });
}

function closeCodeOf(ws: WebSocket): Promise<number> {
  return new Promise((resolve) => {
    ws.onclose = (ev) => resolve(ev.code);
  });
}

test("M13 two browser contexts join through the relay by room code and play 3 synchronized turns", async ({
  browser
}) => {
  test.setTimeout(process.env.CI ? 240_000 : 120_000);

  const contexts: BrowserContext[] = [];
  const pages: Page[] = [];
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  try {
    for (let i = 0; i < 2; i++) {
      const context = await browser.newContext();
      contexts.push(context);
      await addLoopbackIceTwins(context);
      const page = await context.newPage();
      const tag = `P${i + 1}`;
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push(`[${tag}] ${msg.text()}`);
        }
      });
      page.on("pageerror", (err) => {
        pageErrors.push(`[${tag}] ${err.message}`);
      });
      pages.push(page);
    }

    await Promise.all(
      pages.map(async (page) => {
        await page.goto("/?debug");
        await expect(page.getByTestId("wasm-status")).toHaveText("ready", { timeout: 60_000 });
        await expect(page.getByTestId("webgl-status")).toHaveText("ready", { timeout: 60_000 });
        await expect(page.getByTestId("main-menu")).toBeVisible();
      })
    );

    const roomCode = "RELAY-13";
    const playerNames = ["Jarl Alpha", "Jarl Beta"];
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i]!;
      await page.getByTestId("main-menu-multiplayer-btn").click();
      await expect(page.getByTestId("mp-modal")).toBeVisible();
      await page.getByTestId("mp-room-code").fill(roomCode);
      await page.getByTestId("mp-player-name").fill(playerNames[i]!);
      await page.getByTestId("mp-relay-url").fill(RELAY_URL);
      await page.getByTestId("mp-join-room-btn").click();
    }

    await Promise.all(
      pages.map(async (page) => {
        await expect(page.getByTestId("mp-peer-count")).toHaveText("2", { timeout: 25_000 });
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

    const localPeerIds = await Promise.all(
      pages.map(async (page) =>
        ((await page.getByTestId("mp-local-peer-id").textContent()) ?? "").trim()
      )
    );
    const coordinatorPage = pages[localPeerIds.findIndex((id) => id === coordinatorIds[0])]!;
    await expect(coordinatorPage.getByTestId("mp-start-match-btn")).toBeEnabled({
      timeout: 10_000
    });
    await coordinatorPage.getByTestId("mp-start-match-btn").click();

    await Promise.all(
      pages.map(async (page) => {
        await expect(page.getByTestId("mp-modal")).toHaveCount(0, { timeout: 15_000 });
        await expect(page.getByTestId("turn-label")).toHaveText("Turn 1 · Early Spring, Year 793", {
          timeout: 15_000
        });
      })
    );

    const readHashes = () =>
      Promise.all(
        pages.map(async (page) => ((await page.getByTestId("state-hash").textContent()) ?? "").trim())
      );

    let prevHash = (await readHashes())[0]!;
    expect(prevHash).toMatch(/^[0-9a-f]{64}$/);

    for (let turn = 1; turn <= 3; turn++) {
      await Promise.all(
        pages.map(async (page) => {
          const btn = page.getByTestId("mp-commit-turn-btn");
          await expect(btn).toBeEnabled({ timeout: 15_000 });
          await btn.click();
        })
      );

      await Promise.all(
        pages.map(async (page) => {
          await expect(page.getByTestId("turn-label")).toContainText(`Turn ${turn + 1} ·`, {
            timeout: 20_000
          });
          await expect(page.getByTestId("mp-hud-phase")).not.toHaveText("DESYNCED");
        })
      );

      const hashes = await readHashes();
      expect(hashes[0]).toMatch(/^[0-9a-f]{64}$/);
      expect(hashes[0]).not.toBe(prevHash);
      expect(hashes[1]).toBe(hashes[0]);
      prevHash = hashes[0]!;
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    for (const context of contexts) {
      await context.close();
    }
  }
});

test("M13 relay rejects malformed, binary, and oversized frames and fans out valid envelopes", async () => {
  const sockets: WebSocket[] = [];
  const join = async (room: string): Promise<WebSocket> => {
    const ws = await openRelaySocket(room);
    sockets.push(ws);
    return ws;
  };

  try {
    const sender = await join("M13-FRAMES");
    const receiver = await join("M13-FRAMES");
    const received = new Promise<string>((resolve) => {
      receiver.onmessage = (ev) => resolve(String(ev.data));
    });
    const envelope = JSON.stringify({ roomId: "M13-FRAMES", kind: "PRESENCE", from: "jarl-pk-a" });
    sender.send(envelope);
    expect(await received).toBe(envelope);

    const wrongRoom = await join("M13-FRAMES");
    const wrongRoomClosed = closeCodeOf(wrongRoom);
    wrongRoom.send(JSON.stringify({ roomId: "OTHER", kind: "PRESENCE", from: "jarl-pk-c" }));
    expect(await wrongRoomClosed).toBe(1008);

    const malformed = await join("M13-FRAMES");
    const malformedClosed = closeCodeOf(malformed);
    malformed.send("{not json");
    expect(await malformedClosed).toBe(1008);

    const binary = await join("M13-FRAMES");
    const binaryClosed = closeCodeOf(binary);
    binary.send(new Uint8Array([1, 2, 3]));
    expect(await binaryClosed).toBe(1003);

    const oversized = await join("M13-FRAMES");
    const oversizedClosed = closeCodeOf(oversized);
    oversized.send("x".repeat(64 * 1024 + 1));
    expect(await oversizedClosed).toBe(1009);
  } finally {
    for (const ws of sockets) {
      ws.close();
    }
  }
});
