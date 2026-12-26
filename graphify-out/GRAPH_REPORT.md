# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 333 files · ~688,685 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3664 nodes · 12326 edges · 122 communities (111 shown, 11 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 305 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `41f63abe`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- DiplomacyModal.tsx
- deployMemory.ts
- terrainMath.ts
- index.ts
- GameState
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- App.tsx
- villages.ts
- reducer.ts
- progression.ts
- m9-sync-perf.test.ts
- MultiplayerController
- vitest
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- openBandPanel
- TerrainKind
- expeditions.ts
- MapDefinition
- types.rs
- BroadcastChannelLike
- client/package.json
- App
- compilerOptions
- m23-art-style.test.ts
- tsconfig.typecheck.json
- node-env.d.ts
- worldProps.ts
- client/package.json
- worker.ts
- tsconfig.test.json
- CI Build Workflow
- WebRTC Test Doubles
- P2PTurnSyncSession
- m17-content.test.ts
- villageMarkers.ts
- hexNeighbors
- warbands.ts
- m14-voyages.test.ts
- siege.ts
- m22-field-attack.test.ts
- m12-roads.spec.ts
- m6-religion-dilemmas.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m5-progression-xp.test.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- TWIN_FJORDS_MAP
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- applyCommand
- GameSetupScreen.tsx
- combat/types.ts
- botPlanner.ts
- victory.ts
- FakeElement
- economy.ts
- @playwright/test
- compilerOptions
- mpController.ts
- board.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- m12-settlement-overlay.test.ts
- determinism.test.ts
- createInitialState
- RawWasmExports
- warbandLayout.ts
- saveCodec.ts
- .processStateHashAck
- HexGridMode
- relay/tsconfig.json
- m11-income-projection.test.ts
- .connect
- m10-expeditions.test.ts
- m12-audio.spec.ts
- webrtcMesh.ts
- compareCodeUnits
- BotWorkerClient
- turnReportLines.ts
- worker.test.ts
- check-relay.mjs
- r6-coalition-banner.test.ts
- worker.ts
- FakeWebSocket
- scaledMap.ts
- terrainPatterns.ts
- mod.rs
- build-wasm.mjs
- .acceptManualOffer
- .safeCloseChannel
- warbandRenderer.ts
- summaries.ts
- MultiplayerModal.tsx
- helpers.ts
- m14-seat-symmetry.test.ts
- turnSync.ts
- r9-ui.spec.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- classicTwinFjords.ts
- granary-overflow.test.ts
- m21-battle-board.test.ts
- keyboard-map.spec.ts
- r7-layout.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 150 edges
2. `GameState` - 121 edges
3. `createInitialState()` - 120 edges
4. `vitest` - 120 edges
5. `applyTurnBatch()` - 105 edges
6. `P2PTurnSyncSession` - 97 edges
7. `AxialCoord` - 95 edges
8. `FactionId` - 93 edges
9. `App()` - 87 edges
10. `Settlement` - 76 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts

## Import Cycles
- None detected.

## Communities (122 total, 11 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.11
Nodes (27): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTileOwners() (+19 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "DiplomacyModal.tsx"
Cohesion: 0.19
Nodes (15): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+7 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.23
Nodes (7): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing()

### Community 4 - "terrainMath.ts"
Cohesion: 0.06
Nodes (53): pointScaleFor(), seasonGrade(), menuPanOffset(), createRoads(), DIRT, LANES, RoadsBundle, AxialBounds (+45 more)

### Community 5 - "index.ts"
Cohesion: 0.04
Nodes (72): VisibilityEffect, VisibilityLabel, VisibilityTier, visibilityTierLabel(), StartBalanceEntry, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, SaveFileHeader (+64 more)

### Community 6 - "GameState"
Cohesion: 0.09
Nodes (37): DiplomacyModalProps, FoundSettlementProps, VillageActionsProps, BatchShadow, BotPersonalitySpec, isFaithRival(), isSameFaithCamp(), nearestSettlementDistanceBetween() (+29 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.15
Nodes (3): serializeDescription(), serializeIceCandidate(), WebRtcMeshTransport

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.06
Nodes (13): capitalOf(), EXPECTED_TRACKS, recruit(), start(), twinFjords, withSettlement(), withTrainingYard(), cancel() (+5 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.10
Nodes (45): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+37 more)

### Community 10 - "App.tsx"
Cohesion: 0.02
Nodes (9): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, CameraViewState, DebugDetails() (+1 more)

### Community 11 - "villages.ts"
Cohesion: 0.08
Nodes (42): map, stateWithWarbandOnVillage(), FoundSettlementModal(), trapTabFocus(), FoundSettlementControl(), createStartingSettlement(), applyRegimentLosses(), coastal() (+34 more)

### Community 12 - "reducer.ts"
Cohesion: 0.07
Nodes (75): canAcceptProposalNow(), canProposeTreatyNow(), hexDistance(), isLandPassable(), assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), BatchConflictTracker (+67 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (81): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+73 more)

### Community 14 - "m9-sync-perf.test.ts"
Cohesion: 0.83
Nodes (3): benchmarkSync(), bestOfSync(), makeSlots()

### Community 15 - "MultiplayerController"
Cohesion: 0.09
Nodes (17): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MultiplayerController (+9 more)

### Community 16 - "vitest"
Cohesion: 0.10
Nodes (28): cameraDistanceLimits(), MENU_PAN_REACH, MIN_CAMERA_DISTANCE, FOG_WOBBLE, isSettlementNameplateVisible(), village, coordOf(), field (+20 more)

### Community 17 - "land.rs"
Cohesion: 0.06
Nodes (36): a_rout_shakes_nearby_friends_only(), allocate_capped_kills(), ATK_ZONE_MAX_X, band_from_distance(), BOARD_H, BOARD_W, BP, DEF_ZONE_MIN_X (+28 more)

### Community 18 - "WASM Memory ABI"
Cohesion: 0.11
Nodes (26): alloc_and_dealloc_handle_invalid_layouts_and_null_safely(), alloc_bytes(), alloc_frame(), alloc_framed_ok(), dealloc_bytes(), FRAME_HEADER_LEN, pack_and_free_frame(), pack_frame() (+18 more)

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

### Community 25 - "openBandPanel"
Cohesion: 0.25
Nodes (8): tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), listVillages(), marchHirdNextToNearestVillage(), nearestVillage()

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.06
Nodes (53): buildWarbandSummary(), describeWarbandStatus(), hasUnchartedSea(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct() (+45 more)

### Community 28 - "MapDefinition"
Cohesion: 0.10
Nodes (23): MapEditorModalProps, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS, MAX_MAP_JSON_BYTES (+15 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "BroadcastChannelLike"
Cohesion: 0.20
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 31 - "client/package.json"
Cohesion: 0.14
Nodes (21): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+13 more)

### Community 32 - "App"
Cohesion: 0.07
Nodes (33): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), queuedOrderBlock(), readCameraControlsVisible(), undoLabel() (+25 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.11
Nodes (18): AtmosphereBundle, BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere() (+10 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.08
Nodes (30): hashCoords(), HEX_RADIUS, TerrainField, WATER_LEVEL, createTerrainMesh(), FOG_OF_WAR_GLSL, HEX_GRID_GLSL, hexGridModeToUniform() (+22 more)

### Community 38 - "client/package.json"
Cohesion: 0.09
Nodes (27): dependencies, @raventide/engine@*, react@^19.0.0, react-dom@^19.0.0, three@^0.175.0, devDependencies, @types/react@^19.0.10, @types/react-dom@^19.0.4 (+19 more)

### Community 39 - "worker.ts"
Cohesion: 0.19
Nodes (4): FakeState, RelaySocket, RelayState, RoomRelay

### Community 40 - "tsconfig.test.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, noEmit, extends, include, ./tsconfig.base.json

### Community 41 - "CI Build Workflow"
Cohesion: 0.05
Nodes (43): if, needs, runs-on, steps, runs-on, steps, concurrency, cancel-in-progress (+35 more)

### Community 42 - "WebRTC Test Doubles"
Cohesion: 0.13
Nodes (4): FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "P2PTurnSyncSession"
Cohesion: 0.17
Nodes (9): buildStepResult(), computeTurnCommitHash(), electCoordinator(), isValidPeerId(), P2PTurnSyncSession, validateMpRevealCommands(), P2PStepResult, PeerId (+1 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.13
Nodes (20): VillageInteraction, announceWinter(), getWinterDisaster(), getWinterSeverity(), isSeaIced(), WINTER_CONSTANTS, winterPlan(), act() (+12 more)

### Community 45 - "villageMarkers.ts"
Cohesion: 0.15
Nodes (6): MinimapBundle, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, KnownSite

### Community 46 - "hexNeighbors"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 47 - "warbands.ts"
Cohesion: 0.07
Nodes (46): compareAxial(), HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), hexRing(), MAX_ABS_COORD, SQRT3, IPathfinder (+38 more)

### Community 48 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 49 - "siege.ts"
Cohesion: 0.10
Nodes (34): withDefaultOrders(), hashString32(), MONTH_PHASE_LABELS, monthInSeasonFor(), MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), SEASONS (+26 more)

### Community 50 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 51 - "m12-roads.spec.ts"
Cohesion: 0.18
Nodes (5): NORTH_SEA_RIM_LABEL, TWIN_FJORDS_TILE_COORDS, DebugWindow, findRoadTile(), RoadsDebug

### Community 52 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.05
Nodes (77): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, HoldUpgradeCardProps (+69 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m5-progression-xp.test.ts"
Cohesion: 0.10
Nodes (25): SettlementBuilding, MAX_WORKSHOP_MASTERY_XP, RankProgress, RankSpec, TRAINING_GAIN_FIELD_DRILL, TRAINING_GAIN_MEAD_HALL, TRAINING_GAIN_YARD, VETERAN_MUSCLE_MEMORY_FLOOR_XP (+17 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.13
Nodes (39): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+31 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.06
Nodes (55): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state, BUILDING_SYMBOL_KINDS (+47 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.17
Nodes (16): TWIN_FJORDS_MAP, encodeSaveFile(), GAME_VERSION, SAVE_FORMAT_VERSION, engineRoot, wasmPath, enc, engineRoot (+8 more)

### Community 60 - "relay/package.json"
Cohesion: 0.18
Nodes (10): license, name, private, scripts, build, check, dev, typecheck (+2 more)

### Community 61 - "Engine Package Config"
Cohesion: 0.17
Nodes (11): exports, license, main, name, private, scripts, build, typecheck (+3 more)

### Community 62 - "Node Test Environment Types"
Cohesion: 0.18
Nodes (5): Hash, node:crypto, node:fs, node:path, node:url

### Community 63 - "applyCommand"
Cohesion: 0.05
Nodes (42): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+34 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (49): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+41 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.09
Nodes (30): BattleModalProps, outcomes(), DistanceBand, LandBattleInput, LandBattleResult, NAVAL_TACTICS, NavalBattleInput, NavalBattleResult (+22 more)

### Community 66 - "botPlanner.ts"
Cohesion: 0.08
Nodes (40): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+32 more)

### Community 67 - "victory.ts"
Cohesion: 0.10
Nodes (23): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), VictoryProgressRow, COALITION_HOLD_SHARE_PCT (+15 more)

### Community 69 - "economy.ts"
Cohesion: 0.06
Nodes (69): render(), settlement(), TREASURY, HallSymbol(), ChainArrow(), TierPips(), describeHallUnlocks(), HoldUpgradeCard() (+61 more)

### Community 70 - "@playwright/test"
Cohesion: 0.15
Nodes (6): @playwright/test, openBandPanel(), openSettlementTab(), startDefaultGame(), selectHird(), StartDebugWindow

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.10
Nodes (23): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+15 more)

### Community 73 - "board.ts"
Cohesion: 0.15
Nodes (20): LandPreset, ambushFlags(), BOARD_UNIT_STATS, BoardSide, BoardUnitStats, deployLandBattle(), HIRD, ROW_ORDER (+12 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.07
Nodes (52): plain, terrains, ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy() (+44 more)

### Community 77 - "AxialCoord"
Cohesion: 0.07
Nodes (9): WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, SavedMarchOrder, SettlementBlocker (+1 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m12-settlement-overlay.test.ts"
Cohesion: 0.22
Nodes (6): center, centerIdx, elementFromPoint, field, hexMap, overlay()

### Community 80 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 81 - "createInitialState"
Cohesion: 0.03
Nodes (83): buildLargeMap(), createBotTurnRng(), computeFactionVisibility(), HexMap, SplitMix64, formatCalendarLabel(), applyCommand(), applyTurnBatch() (+75 more)

### Community 82 - "RawWasmExports"
Cohesion: 0.33
Nodes (3): allocAndWrite(), RawWasmExports, readFramedBytes()

### Community 83 - "warbandLayout.ts"
Cohesion: 0.18
Nodes (14): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+6 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (71): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+63 more)

### Community 85 - ".processStateHashAck"
Cohesion: 0.38
Nodes (3): P2PSecurityViolation, StateHashAckMessage, TurnHashChainEntry

### Community 86 - "HexGridMode"
Cohesion: 0.13
Nodes (5): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneOptions

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m11-income-projection.test.ts"
Cohesion: 0.29
Nodes (5): map, state, visibility, excludesTribute(), UNKNOWN_RIVAL_TREASURY

### Community 89 - ".connect"
Cohesion: 0.12
Nodes (7): MpControllerSnapshot, PeerTransportEvents, TransportStatus, isValidRelayUrl(), relayRoomUrl(), WebSocketLike, UnopenedWebSocket

### Community 90 - "m10-expeditions.test.ts"
Cohesion: 0.06
Nodes (15): bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), stateFor(), STRONG_REGIMENTS(), twinFjords (+7 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (40): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+32 more)

### Community 94 - "compareCodeUnits"
Cohesion: 0.15
Nodes (11): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), electCoordinatorExcluding(), electLowestPeerId(), isSafeInt(), majorityOf() (+3 more)

### Community 96 - "turnReportLines.ts"
Cohesion: 0.15
Nodes (16): RESOURCES, after, before, flat, buildNextHint(), buildTurnReportLines(), buildVoyageLines(), formatRenownGain() (+8 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "scaledMap.ts"
Cohesion: 0.10
Nodes (25): DeterministicMinHeap, createGrid(), ValueNoise2D, computeRoadSegments(), buildScaledMap(), buildVertexGraph(), centerOf(), detailed() (+17 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.10
Nodes (30): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+22 more)

### Community 111 - "summaries.ts"
Cohesion: 0.05
Nodes (60): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), render(), hold (+52 more)

### Community 112 - "MultiplayerModal.tsx"
Cohesion: 0.23
Nodes (11): DEFAULT_RELAY_URL, ManualSdpAnswerResult, ManualSdpOfferResult, DEFAULT_PLAYER_NAME, render(), MP_MODAL_TABS, MpModalTab, MultiplayerModal() (+3 more)

### Community 113 - "helpers.ts"
Cohesion: 0.11
Nodes (17): addLoopbackIceTwins(), DEFAULT_GAME_SEED, openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, showCameraControls(), TWIN_FJORDS_EMBARK_TILE (+9 more)

### Community 116 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 117 - "turnSync.ts"
Cohesion: 0.05
Nodes (83): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+75 more)

### Community 119 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 123 - "classicTwinFjords.ts"
Cohesion: 0.14
Nodes (18): buildSyntheticMap(), assertHexDirection(), setRiverOnEdge(), TerrainSpec, TerrainType, MutableGrid, ElevationTier, buildTwinFjordsMap() (+10 more)

### Community 124 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.15
Nodes (13): visibleBoardUnits(), BATTLE_DOCTRINES, GROUP_ORDERS, UnitFrame, battle(), engineRoot, KINDS, reg() (+5 more)

### Community 126 - "keyboard-map.spec.ts"
Cohesion: 0.20
Nodes (5): openBandSettings(), KeyboardDebugWindow, addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1069 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `DiplomacyModal.tsx`, `deployMemory.ts`, `terrainMath.ts`, `index.ts`, `GameState`, `m10-expeditions.test.ts`, `proceduralGen.ts`, `villages.ts`, `reducer.ts`, `progression.ts`, `m9-sync-perf.test.ts`, `devServer.ts`, `MapDefinition`, `client/package.json`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `hexNeighbors`, `warbands.ts`, `m14-voyages.test.ts`, `siege.ts`, `m22-field-attack.test.ts`, `m6-religion-dilemmas.test.ts`, `m5-progression-xp.test.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `applyCommand`, `GameSetupScreen.tsx`, `combat/types.ts`, `botPlanner.ts`, `victory.ts`, `economy.ts`, `mpController.ts`, `board.ts`, `BattleModal.tsx`, `package.json`, `m12-settlement-overlay.test.ts`, `determinism.test.ts`, `createInitialState`, `warbandLayout.ts`, `saveCodec.ts`, `m11-income-projection.test.ts`, `m10-expeditions.test.ts`, `turnReportLines.ts`, `worker.test.ts`, `r6-coalition-banner.test.ts`, `warbandRenderer.ts`, `summaries.ts`, `MultiplayerModal.tsx`, `m14-seat-symmetry.test.ts`, `turnSync.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `granary-overflow.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1053763440860215 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `index.ts`, `GameState`, `mpController.ts`, `m9-sync-perf.test.ts`, `MultiplayerController`, `createInitialState`, `turnSync.ts`, `.processStateHashAck`, `MapDefinition`, `compareCodeUnits`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06451612903225806 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `createInitialState` to `minimap.ts`, `terrainMath.ts`, `index.ts`, `GameState`, `proceduralGen.ts`, `villages.ts`, `reducer.ts`, `progression.ts`, `m9-sync-perf.test.ts`, `vitest`, `openBandPanel`, `expeditions.ts`, `MapDefinition`, `m23-art-style.test.ts`, `worldProps.ts`, `P2PTurnSyncSession`, `m17-content.test.ts`, `warbands.ts`, `m14-voyages.test.ts`, `siege.ts`, `m22-field-attack.test.ts`, `m6-religion-dilemmas.test.ts`, `m5-progression-xp.test.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `applyCommand`, `GameSetupScreen.tsx`, `combat/types.ts`, `botPlanner.ts`, `victory.ts`, `economy.ts`, `m12-settlement-overlay.test.ts`, `saveCodec.ts`, `m11-income-projection.test.ts`, `compareCodeUnits`, `BotWorkerClient`, `turnReportLines.ts`, `scaledMap.ts`, `warbandRenderer.ts`, `helpers.ts`, `m14-seat-symmetry.test.ts`, `turnSync.ts`, `FirstTurnGuide.tsx`, `classicTwinFjords.ts`, `granary-overflow.test.ts`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03815261044176707 - nodes in this community are weakly interconnected._