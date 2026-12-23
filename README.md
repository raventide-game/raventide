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
- **Maps**: three handcrafted maps, a procedural generator, and a map editor.
- **Peer-to-peer multiplayer** with simultaneous turns and no game state on a server.
- **Encrypted save files** that you can download and load again.

## License

Raventide is free software under the GNU General Public License v3.0.
See [LICENSE](LICENSE) for the full text.
