<p align="center">
  <img src="assets/logo.png" alt="Raventide logo" width="240">
</p>

# Raventide

Raventide is a turn-based strategy game for the browser, set in the Viking Age.
You lead a Norse clan as its jarl.
You settle, raid, trade, and fight on a hex map while the seasons change.

**Play:** <https://raventi.de>

This is an early alpha.
Multiplayer uses a room code and the signaling relay at `wss://relay.raventi.de`.
The game uses public STUN servers only. Some networks block direct connections, and the game provides no TURN server for them.
The default STUN servers (Google and Cloudflare) see players' IP addresses. The relay operator sees signaling messages, including IP candidates.
Room codes are shared secrets. Anyone with a room code can join that room.
To run your own relay, see `docs/relay-deploy.md`.

## Features

- **Illustrated 3D hex map** with rivers, fjords, forests, mountains, and fog of war.
- **Settlements and economy** with buildings, food stores, free Karls, thralls, and hard winters.
- **Land, naval, and siege combat** with battle doctrines and battle replays.
- **Progression** through two research trees, better gear, and veteran experience that fades in long peace.
- **Religion and dilemmas**: follow Odin, Thor, or Freyr, then answer the arrival of Christianity.
- **Diplomacy and intrigue** with treaties, spies, sabotage, and bribes.
- **AI opponents** with five different personalities.
- **Maps**: four handcrafted maps, a procedural generator with sizes up to 120 x 84 hexes, and a map editor.
- **Peer-to-peer multiplayer** with simultaneous turns and no game state on a server.
- **Encrypted save files** that you can download and load again.

## Development

For the game rules and the architecture, see `docs/design.md`.

Use Node.js and a Rust toolchain with the `wasm32-unknown-unknown` target.

| Task | Command |
| --- | --- |
| Install dependencies | `npm ci` |
| Build all packages | `npm run build` |
| Start the dev server | `npm run dev` |
| Check types | `npm run typecheck` |
| Run unit tests | `npm test` |
| Run Rust tests | `npm run test:rust` |

Build all packages once before the first `npm run dev`.
Unit tests import the built engine.
If you change `packages/engine`, run `npm run build --workspace=@raventide/engine` before `npm test`.

The Playwright tests need a test build:

1. Build with the test hooks: `VITE_E2E=1 npm run build`.
2. Run the tests: `npm run test:e2e`.

Caution: Do not deploy a build made with `VITE_E2E=1`. It exposes a debug hook that changes the game state.

To show the Debug section in the Settings menu of any build, add `?debug` to the URL.
The section shows the WASM and WebGL status, fog counts and the state hash.
It is read-only and does not need `VITE_E2E=1`.

## License

Raventide is free software under the GNU General Public License v3.0.
See [LICENSE](LICENSE) for the full text.
