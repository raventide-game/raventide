# Graph Report - raventide  (2026-12-27)

## Corpus Check
- 357 files · ~748,765 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 4157 nodes · 14179 edges · 135 communities (119 shown, 16 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 324 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c9039ab8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- mapThumbnail.ts
- SimRegiment
- App.tsx
- reducer.ts
- terrainMath.ts
- economy.ts
- BattleModal.tsx
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- m18-pacing.test.ts
- DiplomacyModal.tsx
- expeditions.ts
- army-recruitment.test.ts
- minimap.ts
- P2PTurnSyncSession
- victory.ts
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- map.rs
- TerrainKind
- villageView.ts
- m11.spec.ts
- types.rs
- m16-villages.test.ts
- client/package.json
- mpController.ts
- compilerOptions
- MultiplayerController
- tsconfig.typecheck.json
- node-env.d.ts
- WarbandRendererBundle
- client/package.json
- gameSetup.ts
- tsconfig.test.json
- CI Build Workflow
- WebRTC Test Doubles
- DilemmaModal.tsx
- turnSync.ts
- react
- m6-religion-dilemmas.test.ts
- m12-roads.spec.ts
- RegimentArchetype
- warbands.ts
- isLandPassable
- UnitSummary.tsx
- botPlanner.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- deployMemory.ts
- boardMap.ts
- MapEditorModal.tsx
- TopBand.tsx
- icons.tsx
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- mpController.ts
- index.ts
- SettlementDrawer.tsx
- m10-expeditions.test.ts
- m14-voyages.test.ts
- .fromSeed
- compilerOptions
- m10.spec.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- m14-unit-unlocks.test.ts
- createInitialState
- ref_node_fs
- isValidGameState
- BotWorkerClient
- saveCodec.ts
- DeterministicMinHeap
- worldScene.ts
- relay/tsconfig.json
- r10-houses-recruit-queue.test.ts
- .encodeOutgoingFrames
- MapDefinition
- isValidCovertReport
- cell
- webrtcMesh.ts
- simWasmBridge.ts
- CellFeature
- m14-seat-symmetry.test.ts
- NavalBattleInput
- check-relay.mjs
- m4-combat-siege.test.ts
- worker.ts
- FakeWebSocket
- hexDistance
- terrainPatterns.ts
- granary-overflow.test.ts
- mod.rs
- .fromDefinition
- .acceptManualOffer
- experience.ts
- villages.spec.ts
- m12-audio.spec.ts
- worker.test.ts
- CombatRegimentInput
- m13.spec.ts
- warbandRenderer.ts
- r9-ui.spec.ts
- FakeElement
- UnitReaction
- HexMap
- SeasonKind
- AtmosphereBundle
- combat-planning.test.ts
- BattleDoctrine
- UnitAction
- MoveMode
- coords.ts
- DistanceBand
- helpers.ts
- FirstTurnGuide.tsx
- m10-recruitment.test.ts
- local_elev_advantage

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 148 edges
2. `createInitialState()` - 131 edges
3. `vitest` - 131 edges
4. `GameState` - 121 edges
5. `applyTurnBatch()` - 116 edges
6. `App()` - 94 edges
7. `P2PTurnSyncSession` - 93 edges
8. `executeCommandInPlace()` - 92 edges
9. `AxialCoord` - 81 edges
10. `FactionId` - 80 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `TWIN_FJORDS_SHROUD_TILE` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `foundingSiteAwayFrom()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/villages.spec.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- None detected.

## Communities (135 total, 16 thin omitted)

### Community 0 - "mapThumbnail.ts"
Cohesion: 0.53
Nodes (4): minimapTerrainColor(), centre(), MapThumbnail, mapThumbnail()

### Community 1 - "SimRegiment"
Cohesion: 0.22
Nodes (31): active_nav_goal(), advance_waypoints(), cell(), cheb(), deploy(), effective_range(), euclid2(), facing_target() (+23 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (56): App(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility(), INITIAL_CONFIG (+48 more)

### Community 3 - "reducer.ts"
Cohesion: 0.05
Nodes (91): ApplyTurnBatchOptions, assertCanReorganise(), BatchConflictTracker, builtinMapCache, cloneBatchConflictTracker(), createBatchConflictTracker(), executeCommandInPlace(), findOwnWarbandIndex() (+83 more)

### Community 4 - "terrainMath.ts"
Cohesion: 0.05
Nodes (49): mergeSimpleGeometries(), AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+41 more)

### Community 5 - "economy.ts"
Cohesion: 0.04
Nodes (136): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+128 more)

### Community 6 - "BattleModal.tsx"
Cohesion: 0.06
Nodes (46): applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS (+38 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.12
Nodes (6): PeerTransportEvents, isValidRelayUrl(), relayRoomUrl(), serializeDescription(), serializeIceCandidate(), WebRtcMeshTransport

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.12
Nodes (30): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardInteractionMode, BoardMarker, describeUnit(), nearestEnemy(), cellHash() (+22 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.07
Nodes (64): hexDistanceCoords(), isWaterTerrain(), NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_ROWS, addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater() (+56 more)

### Community 10 - "m18-pacing.test.ts"
Cohesion: 0.40
Nodes (4): demands(), game(), map, sink

### Community 11 - "DiplomacyModal.tsx"
Cohesion: 0.08
Nodes (13): covertTargetHolds(), DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals() (+5 more)

### Community 12 - "expeditions.ts"
Cohesion: 0.05
Nodes (86): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), createStartingSettlement(), pillageSettlement(), applyRegimentLosses(), assertWarbandCanSail(), beginExpedition() (+78 more)

### Community 13 - "army-recruitment.test.ts"
Cohesion: 0.28
Nodes (7): findSupplyingSettlementsForWarband(), advance(), apply(), capitalOf(), newState(), recruit(), twinFjords

### Community 14 - "minimap.ts"
Cohesion: 0.06
Nodes (43): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTileOwners() (+35 more)

### Community 15 - "P2PTurnSyncSession"
Cohesion: 0.09
Nodes (28): compareCodeUnits(), AdvanceProtocolOutcome, attestationQuorum(), buildStepResult(), CommittedTurnEntry, computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster() (+20 more)

### Community 16 - "victory.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 17 - "land.rs"
Cohesion: 0.05
Nodes (75): allocate_capped_kills(), ambush_flags(), AMBUSH_MELEE_TRIGGER, AMBUSH_RANGED_TRIGGER, ambush_stance_triggers_in_light_forest_and_hills(), at(), ATK_ZONE_MAX_X, band_from_distance() (+67 more)

### Community 18 - "WASM Memory ABI"
Cohesion: 0.10
Nodes (27): alloc_and_dealloc_handle_invalid_layouts_and_null_safely(), alloc_bytes(), alloc_frame(), alloc_framed_ok(), dealloc_bytes(), FRAME_HEADER_LEN, pack_and_free_frame(), pack_frame() (+19 more)

### Community 19 - "Naval Battle Simulation"
Cohesion: 0.13
Nodes (22): active_ship_indices(), avg_hull_bp(), band_from_dist(), BP, crew_zero_hull_positive_marks_derelict_and_active_avg_hull_is_zero(), drakkar_ram_and_board_defeats_knarr_transport_deterministically(), duplicate_ship_ids_are_rejected(), fast_karve_arrow_exchange_does_not_pull_itself_into_slow_knarr_melee() (+14 more)

### Community 20 - "devServer.ts"
Cohesion: 0.12
Nodes (25): closePeer(), concat(), createRelayServer(), drain(), handleFrame(), handleUpgrade(), header(), leave() (+17 more)

### Community 21 - "protocol.ts"
Cohesion: 0.19
Nodes (13): ALLOWED_ORIGINS, checkSignalFrame(), consumeRateBudget(), createRateLimiter(), FORBIDDEN_PEER_IDS, FrameRejection, isRecord(), isValidPeerId() (+5 more)

### Community 22 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationMap, lib, outDir, rootDir, sourceMap, exclude (+3 more)

### Community 23 - "Save Encryption Rust"
Cohesion: 0.09
Nodes (20): BUILD_IKM, decrypt_save(), DecryptedSave, derive_save_key(), different_salt_or_nonce_produces_different_ciphertext(), encrypt_save(), flipping_any_single_byte_in_entire_save_rejects_load(), GCM_TAG_LEN (+12 more)

### Community 24 - "Deploy CI Workflow"
Cohesion: 0.06
Nodes (32): runs-on, steps, concurrency, cancel-in-progress, group, environment, needs, runs-on (+24 more)

### Community 25 - "map.rs"
Cohesion: 0.11
Nodes (30): BattleMapSpec, BOARD_CELLS, BOARD_H, BOARD_W, CACHE_CAP, cell_blocks_los(), cell_idx(), cell_passable() (+22 more)

### Community 26 - "TerrainKind"
Cohesion: 0.12
Nodes (19): a_rout_shakes_nearby_friends_only(), apply_casualties_and_morale(), compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), spread_routs(), terrain_defense_pct(), terrain_kite_factor_bp() (+11 more)

### Community 27 - "villageView.ts"
Cohesion: 0.10
Nodes (24): BIRD_ALTITUDE, createVillageMarkers(), HUT_OFFSETS, Piece, PieceMesh, village, coordOf(), field (+16 more)

### Community 28 - "m11.spec.ts"
Cohesion: 0.13
Nodes (6): returnToMainMenuFromBand(), TWIN_FJORDS_TILE_COORDS, KeyboardDebugWindow, addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 29 - "types.rs"
Cohesion: 0.22
Nodes (10): BattleWinner, Attacker, Defender, Draw, LandBattleResult, NavalBattleResult, NavalShipOutcome, RegimentOutcome (+2 more)

### Community 30 - "m16-villages.test.ts"
Cohesion: 0.03
Nodes (33): HIDDEN, initial(), map, march, withEnemyAt(), withHoldAt(), FakeWorker, map (+25 more)

### Community 31 - "client/package.json"
Cohesion: 0.16
Nodes (20): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+12 more)

### Community 32 - "mpController.ts"
Cohesion: 0.06
Nodes (21): FORBIDDEN_NAMES, JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder, textEncoder (+13 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "MultiplayerController"
Cohesion: 0.13
Nodes (5): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), IPeerTransport

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 38 - "client/package.json"
Cohesion: 0.10
Nodes (23): @raventide/engine@*, devDependencies, @types/react@^19.0.10, @types/react-dom@^19.0.4, @types/three@^0.175.0, vite@^6.2.0, @vitejs/plugin-react@^4.3.4, license (+15 more)

### Community 39 - "gameSetup.ts"
Cohesion: 0.15
Nodes (17): botCountRange(), buildGameConfigFromSetup(), buildMatchConfig(), EXTRA_BOT_CLANS, GameSetupInput, HUMAN_FACTION_ID, MAX_BOT_SLOTS, MAX_SETUP_SEED (+9 more)

### Community 40 - "tsconfig.test.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, noEmit, extends, include, ./tsconfig.base.json

### Community 41 - "CI Build Workflow"
Cohesion: 0.05
Nodes (43): if, needs, runs-on, steps, runs-on, steps, concurrency, cancel-in-progress (+35 more)

### Community 42 - "WebRTC Test Doubles"
Cohesion: 0.13
Nodes (4): FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "DilemmaModal.tsx"
Cohesion: 0.16
Nodes (16): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, CAMERA_BLOCKED_KEYS, CLIMATE_LABELS (+8 more)

### Community 44 - "turnSync.ts"
Cohesion: 0.05
Nodes (71): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), rotr32(), SHA256_K, sha256Hex(), utf8Encoder, getBuiltinMap() (+63 more)

### Community 45 - "react"
Cohesion: 0.14
Nodes (12): dependencies, react@^19.0.0, react-dom@^19.0.0, three@^0.175.0, rootEl, render(), TopBandProps, ZERO (+4 more)

### Community 46 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.03
Nodes (124): BattleModalProps, DilemmaModalProps, ProgressionModalProps, ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, SettlementDrawerProps, BatchShadow (+116 more)

### Community 47 - "m12-roads.spec.ts"
Cohesion: 0.11
Nodes (11): openNewGameFromBand(), restartDefaultGame(), showCameraControls(), BUTTONS, CAMERA, CHIPS, DebugWindow, findRoadTile() (+3 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.10
Nodes (20): archetype_stats(), ArchetypeStats, axemen_and_ship_crews_have_distinct_combat_archetypes(), is_seafarer(), RegimentArchetype, Archers, Axemen, Berserkers (+12 more)

### Community 49 - "warbands.ts"
Cohesion: 0.04
Nodes (111): HOLD, TREASURY, WARBAND, HOLD, makeWarband(), renderBar(), renderPanel(), ArmyBar() (+103 more)

### Community 50 - "isLandPassable"
Cohesion: 0.09
Nodes (36): hashString32(), hexNeighbors(), isLandPassable(), reorganiseStepCost(), buildSiegeAssaultInput(), buildSiegeSallyOutInput(), buildWarbandBattleInput(), hasRiverBetween() (+28 more)

### Community 51 - "UnitSummary.tsx"
Cohesion: 0.35
Nodes (10): FactionBadge(), HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary() (+2 more)

### Community 52 - "botPlanner.ts"
Cohesion: 0.08
Nodes (55): FoundSettlementProps, applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), chooseVillageAction() (+47 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "deployMemory.ts"
Cohesion: 0.15
Nodes (5): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike

### Community 56 - "boardMap.ts"
Cohesion: 0.13
Nodes (25): CELL_FEATURE_INFO, cellBlocksLos(), CellFeatureInfo, cellIdx(), cellPassable(), describeCellFeature(), ensureConnectivity(), floodFromAttackerFront() (+17 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.14
Nodes (39): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+31 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.14
Nodes (21): minimapWarbandMarkers(), hexMap, state, BandButton, BandMenu, deferIncome(), DeltaLine(), DeltaTone (+13 more)

### Community 59 - "icons.tsx"
Cohesion: 0.15
Nodes (13): ZERO, HoldCard(), HoldCardProps, BAND_COUNTERS, Icon(), ICON_NAMES, IconName, ICONS (+5 more)

### Community 60 - "relay/package.json"
Cohesion: 0.18
Nodes (10): license, name, private, scripts, build, check, dev, typecheck (+2 more)

### Community 61 - "Engine Package Config"
Cohesion: 0.17
Nodes (11): exports, license, main, name, private, scripts, build, typecheck (+3 more)

### Community 62 - "Node Test Environment Types"
Cohesion: 0.18
Nodes (5): Hash, node:crypto, node:fs, node:path, node:url

### Community 63 - "m10-undo.test.ts"
Cohesion: 0.10
Nodes (26): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+18 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.11
Nodes (23): BotPersonalityChoice, DEFAULT_PLAYER_NAME, defaultBotPersonality(), GameSetupResult, MAX_PLAYER_NAME_LENGTH, MAX_RENOWN_TARGET, MIN_RENOWN_TARGET, buildRangeOptions() (+15 more)

### Community 65 - "mpController.ts"
Cohesion: 0.07
Nodes (28): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+20 more)

### Community 66 - "index.ts"
Cohesion: 0.06
Nodes (60): canAcceptProposalNow(), canProposeTreatyNow(), assertSafeInt(), autoDeclareWarIfNeeded(), recordProposalPrunes(), ACTIVE_TREATY_KINDS, adjustDiplomaticTrust(), ALLIANCE_TRADE_BONUS_PCT (+52 more)

### Community 67 - "SettlementDrawer.tsx"
Cohesion: 0.09
Nodes (46): render(), settlement(), TREASURY, hold, BuildingSymbol(), HallSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR (+38 more)

### Community 68 - "m10-expeditions.test.ts"
Cohesion: 0.19
Nodes (13): bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn(), startExplore(), startRaid() (+5 more)

### Community 69 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 70 - ".fromSeed"
Cohesion: 0.15
Nodes (9): createBotTurnRng(), ObserverSpec, SplitMix64, DILEMMA_MIN_GAP_TURNS, holds, map, state, triggersAt() (+1 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "m10.spec.ts"
Cohesion: 0.18
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 73 - "deployment.ts"
Cohesion: 0.14
Nodes (24): LandPreset, ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X (+16 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.09
Nodes (12): plain, terrains, battleHeadline(), concealHidden(), frontLines(), OutcomePreview, REACTION_LABELS, SceneryContext (+4 more)

### Community 77 - "AxialCoord"
Cohesion: 0.05
Nodes (4): MinimapBundle, VillageMarkersBundle, WorldSceneHandle, KnownSite

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m14-unit-unlocks.test.ts"
Cohesion: 0.25
Nodes (8): RECRUITABLE_REGIMENT_KINDS, advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 80 - "createInitialState"
Cohesion: 0.04
Nodes (70): base, seenBy(), computeFactionVisibility(), TWIN_FJORDS_MAP, applyCommand(), applyTurnBatch(), createInitialState(), rebuildOwnedSettlements() (+62 more)

### Community 81 - "ref_node_fs"
Cohesion: 0.09
Nodes (18): encodeSaveFile(), CustomThing, engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath (+10 more)

### Community 82 - "isValidGameState"
Cohesion: 0.19
Nodes (31): FORBIDDEN_JSON_KEYS, hasForbiddenKeys(), hasOnlyAllowedKeys(), isNonEmptyString(), isPlainObject(), isSafeInt(), hasForbiddenKeys(), isValidCoord() (+23 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (35): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, DecodeSaveOptions, EncodeSaveOptions, getRandomBytes(), isBoundedInt() (+27 more)

### Community 86 - "worldScene.ts"
Cohesion: 0.05
Nodes (52): BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01(), MAX_SMOKE_SOURCES (+44 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.16
Nodes (9): computeThrallCap(), advance(), cancel(), capitalOf(), map, newState(), patch(), recruit() (+1 more)

### Community 90 - "MapDefinition"
Cohesion: 0.06
Nodes (36): MapEditorModalProps, NORTHERN_EUROPE_MAP, NORTH_SEA_RIM_MAP, MAP_CLIMATES, MAP_SIZE_PRESETS, MapClimate, MapSizePreset, ProceduralMapConfig (+28 more)

### Community 91 - "isValidCovertReport"
Cohesion: 0.60
Nodes (6): isNonEmptyString(), isPlainObject(), isSafeInt(), isValidCovertCooldown(), isValidCovertIntel(), isValidCovertReport()

### Community 92 - "cell"
Cohesion: 0.19
Nodes (14): ambush_wait_respects_los_concealment_and_denies_bonus_when_exposed_under_fire(), charge_in_reach_does_not_abandon_waypoint_for_concealed_enemy(), diagonal_melee_is_blocked_across_wall_corner(), flank_order_does_not_stack_bonus_while_braced_in_hold_ground(), focus_ranged_melee_unit_faces_adjacent_melee_enemy_instead_of_turning_back(), group_order_hold_speed_penalty_applies_only_when_holding(), hold_order_with_advancing_reaction_sweeps_forward_against_hidden_enemies(), move_unit_persists_last_pos_across_ticks_and_resets_when_goal_changes() (+6 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (40): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+32 more)

### Community 94 - "simWasmBridge.ts"
Cohesion: 0.21
Nodes (9): MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES, allocAndWrite(), callJsonCombatExport(), RawWasmExports, readFramedBytes(), utf8Decoder (+1 more)

### Community 95 - "CellFeature"
Cohesion: 0.15
Nodes (13): BattleMap, CellFeature, Bog, DeepWater, DenseWoods, Ford, Gate, HighGround (+5 more)

### Community 96 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 97 - "NavalBattleInput"
Cohesion: 0.15
Nodes (13): NavalBattleInput, NavalEnvironment, CoastalFjord, OpenSea, NavalShipInput, NavalTactic, ArrowExchange, GrappleAndBoard (+5 more)

### Community 99 - "m4-combat-siege.test.ts"
Cohesion: 0.05
Nodes (48): after, before, flat, TopBandProps, buildProvisionLines(), buildTurnReportLines(), formatRenownGain(), LOCAL_ONLY_KINDS (+40 more)

### Community 100 - "worker.ts"
Cohesion: 0.19
Nodes (8): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), RelayState, RoomRelay, SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "hexDistance"
Cohesion: 0.06
Nodes (36): distanceRoute(), map, stateWithWarbandOnVillage(), FoundSettlementModal(), ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActionsProps (+28 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - ".fromDefinition"
Cohesion: 0.09
Nodes (20): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+12 more)

### Community 108 - "experience.ts"
Cohesion: 0.04
Nodes (60): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), buildRegimentStats(), buildRegimentTrait() (+52 more)

### Community 109 - "villages.spec.ts"
Cohesion: 0.20
Nodes (11): FOUNDING_CONSTANTS, expectFogged(), marchHirdTo(), tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage() (+3 more)

### Community 111 - "worker.test.ts"
Cohesion: 0.14
Nodes (6): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, FakeState, joinedRoom(), RelaySocket

### Community 112 - "CombatRegimentInput"
Cohesion: 0.25
Nodes (8): BoardPoint, CombatRegimentInput, GroupOrder, Flank, FocusRanged, Hold, Skirmish, LandBattleInput

### Community 114 - "warbandRenderer.ts"
Cohesion: 0.07
Nodes (36): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+28 more)

### Community 115 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 118 - "UnitReaction"
Cohesion: 0.29
Nodes (7): UnitReaction, AmbushWait, ChargeInReach, EngageNearest, HoldGround, PressTarget, RetreatOnContact

### Community 119 - "HexMap"
Cohesion: 0.06
Nodes (40): map, state, visibility, line(), lineRoutes(), listMarchDestinations(), MarchDestination, marchTargetFor() (+32 more)

### Community 121 - "SeasonKind"
Cohesion: 0.40
Nodes (5): SeasonKind, Autumn, Spring, Summer, Winter

### Community 125 - "combat-planning.test.ts"
Cohesion: 0.50
Nodes (4): battle(), engineRoot, reg(), wasmPath

### Community 126 - "BattleDoctrine"
Cohesion: 0.33
Nodes (6): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge

### Community 127 - "UnitAction"
Cohesion: 0.33
Nodes (6): UnitAction, Flee, Idle, Melee, Move, Shoot

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 130 - "coords.ts"
Cohesion: 0.08
Nodes (46): computeRiverEdgePolylines(), hexEdgeDistance(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertHexDirection(), assertPositiveHexRadius(), axialToWorld() (+38 more)

### Community 131 - "DistanceBand"
Cohesion: 0.40
Nodes (5): DistanceBand, Far, Melee, Mid, Skirmish

### Community 133 - "helpers.ts"
Cohesion: 0.14
Nodes (12): @playwright/test, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openSettlementTab(), RIVERS_OF_THE_RUS_LABEL, startDefaultGame() (+4 more)

### Community 134 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 137 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 147 - "local_elev_advantage"
Cohesion: 0.67
Nodes (3): cell_base_elev(), local_elev_advantage(), cell_elevation()

## Knowledge Gaps
- **83 isolated node(s):** `Flank`, `FocusRanged`, `Hold`, `Skirmish`, `AmbushWait` (+78 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1220 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `App.tsx`, `coords.ts`, `terrainMath.ts`, `economy.ts`, `FirstTurnGuide.tsx`, `BattleModal.tsx`, `m10-recruitment.test.ts`, `m18-pacing.test.ts`, `DiplomacyModal.tsx`, `army-recruitment.test.ts`, `minimap.ts`, `victory.ts`, `devServer.ts`, `villageView.ts`, `m16-villages.test.ts`, `client/package.json`, `mpController.ts`, `gameSetup.ts`, `DilemmaModal.tsx`, `turnSync.ts`, `react`, `m6-religion-dilemmas.test.ts`, `warbands.ts`, `isLandPassable`, `deployMemory.ts`, `boardMap.ts`, `TopBand.tsx`, `icons.tsx`, `m10-undo.test.ts`, `mpController.ts`, `SettlementDrawer.tsx`, `m10-expeditions.test.ts`, `m14-voyages.test.ts`, `.fromSeed`, `deployment.ts`, `BattleModal.tsx`, `package.json`, `m14-unit-unlocks.test.ts`, `ref_node_fs`, `worldScene.ts`, `r10-houses-recruit-queue.test.ts`, `MapDefinition`, `m14-seat-symmetry.test.ts`, `m4-combat-siege.test.ts`, `hexDistance`, `granary-overflow.test.ts`, `experience.ts`, `worker.test.ts`, `warbandRenderer.ts`, `HexMap`, `combat-planning.test.ts`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **What connects `Flank`, `FocusRanged`, `Hold` to the rest of the system?**
  _83 weakly-connected nodes found - possible missing edges._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.018699983668136536 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `mpController.ts`, `.fromDefinition`, `turnSync.ts`, `m6-religion-dilemmas.test.ts`, `createInitialState`, `botPlanner.ts`, `HexMap`, `MapDefinition`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `reducer.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.04758636467627545 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `coords.ts`, `reducer.ts`, `terrainMath.ts`, `economy.ts`, `FirstTurnGuide.tsx`, `helpers.ts`, `proceduralGen.ts`, `m10-recruitment.test.ts`, `m18-pacing.test.ts`, `expeditions.ts`, `army-recruitment.test.ts`, `minimap.ts`, `P2PTurnSyncSession`, `victory.ts`, `m16-villages.test.ts`, `gameSetup.ts`, `turnSync.ts`, `m6-religion-dilemmas.test.ts`, `warbands.ts`, `isLandPassable`, `botPlanner.ts`, `TopBand.tsx`, `m10-undo.test.ts`, `m10-expeditions.test.ts`, `m14-voyages.test.ts`, `.fromSeed`, `m10.spec.ts`, `m14-unit-unlocks.test.ts`, `createInitialState`, `ref_node_fs`, `worldScene.ts`, `r10-houses-recruit-queue.test.ts`, `MapDefinition`, `m14-seat-symmetry.test.ts`, `m4-combat-siege.test.ts`, `hexDistance`, `granary-overflow.test.ts`, `.fromDefinition`, `experience.ts`, `villages.spec.ts`, `warbandRenderer.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05432692307692308 - nodes in this community are weakly interconnected._