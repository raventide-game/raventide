# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 333 files · ~688,571 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3661 nodes · 12519 edges · 131 communities (120 shown, 11 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 306 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0d9c8c09`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- DilemmaModal.tsx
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
- m9-p2p-sync.test.ts
- MultiplayerController
- villageView.ts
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
- worldScene.ts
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
- voyages.ts
- siege.ts
- react
- hexDistance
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
- hexNeighbors
- FactionId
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
- botWorker.ts
- HexMap
- createInitialState
- BattleBoard.tsx
- warbandLayout.ts
- saveCodec.ts
- .processStateHashAck
- HexGridMode
- relay/tsconfig.json
- m11-income-projection.test.ts
- IPeerTransport
- m10-expeditions.test.ts
- BuildingTile.tsx
- UnitSummary.tsx
- webrtcMesh.ts
- compareCodeUnits
- BotWorkerClient
- buildTurnReportLines
- worker.test.ts
- check-relay.mjs
- SettlementTabs.tsx
- worker.ts
- FakeWebSocket
- DeterministicMinHeap
- terrainPatterns.ts
- AtmosphereBundle
- mod.rs
- build-wasm.mjs
- .acceptManualOffer
- .safeCloseChannel
- warbandRenderer.ts
- REGIMENT_SPECS
- summaries.ts
- mpController.ts
- helpers.ts
- SettlementOverlayBundle
- .fromSeed
- m14-seat-symmetry.test.ts
- turnSync.ts
- m8-procedural-gen.test.ts
- r9-ui.spec.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- WarbandPanelTarget.tsx
- classicTwinFjords.ts
- granary-overflow.test.ts
- m21-battle-board.test.ts
- keyboard-map.spec.ts
- r7-layout.spec.ts
- MoveMode
- m12-icons.spec.ts
- r8-ui.spec.ts

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 152 edges
2. `App()` - 145 edges
3. `createInitialState()` - 124 edges
4. `GameState` - 123 edges
5. `vitest` - 120 edges
6. `applyTurnBatch()` - 108 edges
7. `AxialCoord` - 98 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 94 edges
10. `TWIN_FJORDS_MAP` - 78 edges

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

## Communities (131 total, 11 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.20
Nodes (16): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTileOwners() (+8 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "DilemmaModal.tsx"
Cohesion: 0.17
Nodes (17): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, formatSigned(), getFocusableElements() (+9 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.23
Nodes (7): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), CombatRegimentInput

### Community 4 - "terrainMath.ts"
Cohesion: 0.07
Nodes (32): AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1 (+24 more)

### Community 5 - "index.ts"
Cohesion: 0.05
Nodes (77): canAcceptProposalNow(), canProposeTreatyNow(), BatchConflictTracker, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById, DilemmaCategory (+69 more)

### Community 6 - "GameState"
Cohesion: 0.08
Nodes (50): DiplomacyModalProps, FoundSettlementProps, applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption() (+42 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.12
Nodes (3): decodeBytesBase64(), utf8ByteLength(), WebRtcMeshTransport

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.06
Nodes (13): capitalOf(), EXPECTED_TRACKS, recruit(), start(), twinFjords, withSettlement(), withTrainingYard(), cancel() (+5 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.08
Nodes (63): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+55 more)

### Community 10 - "App.tsx"
Cohesion: 0.02
Nodes (7): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, DebugDetails(), DebugDetailsProps

### Community 11 - "villages.ts"
Cohesion: 0.15
Nodes (27): createStartingSettlement(), applyRegimentLosses(), coastal(), collectTribute(), countMen(), faithLandKeys(), FOUNDED_NAMES, FoundingCost (+19 more)

### Community 12 - "reducer.ts"
Cohesion: 0.05
Nodes (67): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+59 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (85): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+77 more)

### Community 14 - "m9-p2p-sync.test.ts"
Cohesion: 0.06
Nodes (30): CHAIN_ENTRY_ALLOWED_KEYS, FORBIDDEN_KEYS, GENESIS_HASH, LobbyHelloMessage, LobbyStartMessage, MAX_COMMANDS_PER_REVEAL, MAX_COMMIT_NONCE_LENGTH, MAX_MP_PLAYERS (+22 more)

### Community 15 - "MultiplayerController"
Cohesion: 0.16
Nodes (3): hasWebCryptoSubtle(), MultiplayerController, P2PSessionSnapshot

### Community 16 - "villageView.ts"
Cohesion: 0.16
Nodes (20): map, village, CostList(), FoundSettlementModal(), trapTabFocus(), ACTION_LABEL, ACTIONS, FoundSettlementControl() (+12 more)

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
Cohesion: 0.21
Nodes (9): tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), StartDebugWindow, listVillages(), marchHirdNextToNearestVillage() (+1 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.10
Nodes (29): hasUnchartedSea(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), EXPEDITION_RANGE_BY_SHIP (+21 more)

### Community 28 - "MapDefinition"
Cohesion: 0.07
Nodes (37): computeRiverEdgePolylines(), hexEdgeDistance(), raycastTerrain(), benchmarkRaycasts(), axialToWorld(), TerrainType, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS (+29 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "worldScene.ts"
Cohesion: 0.10
Nodes (27): cameraDistanceLimits(), menuPanOffset(), createRoads(), DIRT, LANES, RoadsBundle, cycleHexGridMode(), TerrainField (+19 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (21): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+13 more)

### Community 32 - "App"
Cohesion: 0.07
Nodes (34): App(), initWasm(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel() (+26 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.09
Nodes (33): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+25 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.11
Nodes (23): hashCoords(), HEX_RADIUS, TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock() (+15 more)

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
Cohesion: 0.20
Nodes (10): LobbyPeerEntry, buildStepResult(), computeTurnCommitHash(), P2PTurnSyncSession, validateMpRevealCommands(), P2PStepResult, PeerId, TurnCommitMessage (+2 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.11
Nodes (25): MP_PROTOCOL_VERSION, announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity(), isSeaIced(), WINTER_CONSTANTS (+17 more)

### Community 45 - "villageMarkers.ts"
Cohesion: 0.15
Nodes (6): MinimapBundle, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, KnownSite

### Community 46 - "hexNeighbors"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 47 - "warbands.ts"
Cohesion: 0.09
Nodes (34): assertPositiveHexRadius(), compareAxial(), HEX_DIRECTIONS, HexDirection, hexRing(), hexSpiral(), MAX_ABS_COORD, SQRT3 (+26 more)

### Community 48 - "voyages.ts"
Cohesion: 0.08
Nodes (30): computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_DESTINATIONS (+22 more)

### Community 49 - "siege.ts"
Cohesion: 0.06
Nodes (62): after, before, buildNextHint(), buildProvisionLines(), formatStarvationCountdown(), LOCAL_ONLY_KINDS, RENOWN_SOURCE_LABEL, REPORTED_EVENT_KINDS (+54 more)

### Community 50 - "react"
Cohesion: 0.13
Nodes (14): rootEl, ZERO, render(), settlement(), TREASURY, BUILDING_SYMBOL_KINDS, SYMBOL_PARTS, BAND_COUNTERS (+6 more)

### Community 51 - "hexDistance"
Cohesion: 0.07
Nodes (26): nearestSettlementDistanceBetween(), hexDistance(), turnFactionRank(), FOUNDING_CONSTANTS, getFoundingSiteBlock(), besideVillage(), botGame(), capital() (+18 more)

### Community 52 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.07
Nodes (45): MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, SaveFileHeader, applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_TRIGGER_CHANCE_PCT, DISCOVERY_REVEAL_RADIUS (+37 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m5-progression-xp.test.ts"
Cohesion: 0.09
Nodes (27): GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, MAX_WORKSHOP_MASTERY_XP, RankProgress, RankSpec, TRAINING_GAIN_FIELD_DRILL, TRAINING_GAIN_MEAD_HALL (+19 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (37): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+29 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.09
Nodes (33): render(), TopBandProps, ZERO, ZERO_DELTAS, hexMap, state, HoldCard(), HoldCardProps (+25 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.09
Nodes (19): encodeSaveFile(), CustomThing, engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath (+11 more)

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
Cohesion: 0.11
Nodes (24): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+16 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (46): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+38 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.08
Nodes (31): BattleModalProps, DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS, LAND_PRESETS, LandBattleContext, LiveSiegeBattleMeta (+23 more)

### Community 66 - "hexNeighbors"
Cohesion: 0.18
Nodes (18): hexNeighbors(), baseState(), besiegedState(), duel(), map, openPair(), siegeState(), skippedMessages() (+10 more)

### Community 67 - "FactionId"
Cohesion: 0.08
Nodes (39): base, DilemmaModalProps, HoldUpgradeCardProps, RecruitTabProps, SettlementDrawerProps, BatchShadow, M7MutableContext, ZERO (+31 more)

### Community 69 - "economy.ts"
Cohesion: 0.07
Nodes (62): HallSymbol(), ChainArrow(), describeHallUnlocks(), HoldUpgradeCard(), CONSTRUCTION_TRACKS, formatSigned(), SettlementDrawer(), TRACK_LABEL (+54 more)

### Community 70 - "@playwright/test"
Cohesion: 0.16
Nodes (6): @playwright/test, openBandMenu(), openBandPanel(), openSettlementTab(), startDefaultGame(), selectHird()

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.07
Nodes (27): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+19 more)

### Community 73 - "board.ts"
Cohesion: 0.14
Nodes (21): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_W, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X (+13 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.16
Nodes (19): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), unpinned(), battleHeadline() (+11 more)

### Community 77 - "AxialCoord"
Cohesion: 0.07
Nodes (11): Window, WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, LandContext (+3 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "botWorker.ts"
Cohesion: 0.18
Nodes (10): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+2 more)

### Community 80 - "HexMap"
Cohesion: 0.10
Nodes (29): axialEquals(), isLandPassable(), hasLineOfSight(), isNudgedLineClear(), IVisibilityEngine, ObserverSpec, roundIntDiv(), TsVisibilityEngine (+21 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (79): stateWithWarbandOnVillage(), TWIN_FJORDS_MAP, formatCalendarLabel(), applyCommand(), applyTurnBatch(), createInitialState(), makeStartingRegiment(), rebuildOwnedSettlements() (+71 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.18
Nodes (19): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+11 more)

### Community 83 - "warbandLayout.ts"
Cohesion: 0.18
Nodes (14): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+6 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.10
Nodes (52): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+44 more)

### Community 85 - ".processStateHashAck"
Cohesion: 0.30
Nodes (5): AdvanceProtocolOutcome, P2PSecurityViolation, StateHashAckMessage, TurnHashChainEntry, TurnResult

### Community 86 - "HexGridMode"
Cohesion: 0.13
Nodes (5): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneOptions

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m11-income-projection.test.ts"
Cohesion: 0.24
Nodes (8): minimapWarbandMarkers(), map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, isWarbandVisibleToFaction()

### Community 89 - "IPeerTransport"
Cohesion: 0.15
Nodes (7): MultiplayerControllerOptions, IPeerTransport, PeerSigningIdentity, PeerTransportEvents, isValidRelayUrl(), relayRoomUrl(), WebRtcMeshOptions

### Community 90 - "m10-expeditions.test.ts"
Cohesion: 0.06
Nodes (21): commandPhase(), commandUnlockTier(), compareCommands(), orderTurnCommands(), bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband() (+13 more)

### Community 91 - "BuildingTile.tsx"
Cohesion: 0.25
Nodes (9): BuildingSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, TierPips(), CostAmounts, CostResource, RESOURCES (+1 more)

### Community 92 - "UnitSummary.tsx"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (40): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+32 more)

### Community 94 - "compareCodeUnits"
Cohesion: 0.13
Nodes (10): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf(), P2PWireMessage (+2 more)

### Community 96 - "buildTurnReportLines"
Cohesion: 0.25
Nodes (7): RESOURCES, flat, buildTurnReportLines(), buildVoyageLines(), formatRenownGain(), signed(), TurnReportEvent

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "SettlementTabs.tsx"
Cohesion: 0.25
Nodes (5): CoalitionBanner(), resetSettlementTab(), SETTLEMENT_TABS, SettlementTabId, SettlementTabs()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "DeterministicMinHeap"
Cohesion: 0.47
Nodes (3): DeterministicMinHeap, computeRoadSegments(), traceRiver()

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
Nodes (34): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+26 more)

### Community 110 - "REGIMENT_SPECS"
Cohesion: 0.40
Nodes (4): BOARD_UNIT_STATS, defaultGroupOrder(), withDefaultOrders(), REGIMENT_SPECS

### Community 111 - "summaries.ts"
Cohesion: 0.05
Nodes (54): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), render(), hold (+46 more)

### Community 112 - "mpController.ts"
Cohesion: 0.14
Nodes (21): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, JoinRoomParams, MP_FACTION_IDS, MpControllerSnapshot, sanitizePlayerName(), textDecoder (+13 more)

### Community 113 - "helpers.ts"
Cohesion: 0.09
Nodes (18): addLoopbackIceTwins(), NORTH_SEA_RIM_LABEL, openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, showCameraControls(), TWIN_FJORDS_EMBARK_TILE (+10 more)

### Community 115 - ".fromSeed"
Cohesion: 0.18
Nodes (8): createBotTurnRng(), SplitMix64, DILEMMA_MIN_GAP_TURNS, holds, map, state, triggersAt(), buildLargeBenchmarkMap()

### Community 116 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 117 - "turnSync.ts"
Cohesion: 0.09
Nodes (53): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+45 more)

### Community 118 - "m8-procedural-gen.test.ts"
Cohesion: 0.14
Nodes (15): village, CAMERA_BLOCKED_KEYS, CLIMATE_LABELS, FOCUSABLE_SELECTOR, MAX_MAP_IMPORT_BYTES, SIZE_LABELS, MAP_CLIMATES, MAP_SIZE_PRESETS (+7 more)

### Community 119 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (10): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+2 more)

### Community 122 - "WarbandPanelTarget.tsx"
Cohesion: 0.50
Nodes (3): describeTargetPosition(), DIRECTION_NAMES, TargetHighlight()

### Community 123 - "classicTwinFjords.ts"
Cohesion: 0.16
Nodes (15): buildLargeMap(), buildSyntheticMap(), assertHexDirection(), setRiverOnEdge(), buildTwinFjordsMap(), charToTerrain(), CLASSIC_TWIN_FJORDS_MAP, LEFT_RIVER_OFFSET_PAIRS (+7 more)

### Community 124 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.15
Nodes (13): visibleBoardUnits(), BATTLE_DOCTRINES, GROUP_ORDERS, UnitFrame, battle(), engineRoot, KINDS, reg() (+5 more)

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 129 - "m12-icons.spec.ts"
Cohesion: 0.50
Nodes (3): BUTTONS, CAMERA, CHIPS

### Community 130 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

## Knowledge Gaps
- **56 isolated node(s):** `raventide-sim-wasm`, `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1064 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `minimap.ts`, `DilemmaModal.tsx`, `deployMemory.ts`, `terrainMath.ts`, `m10-expeditions.test.ts`, `reducer.ts`, `progression.ts`, `m9-p2p-sync.test.ts`, `villageView.ts`, `devServer.ts`, `MapDefinition`, `worldScene.ts`, `client/package.json`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `hexNeighbors`, `warbands.ts`, `voyages.ts`, `siege.ts`, `react`, `hexDistance`, `m6-religion-dilemmas.test.ts`, `m5-progression-xp.test.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `applyCommand`, `GameSetupScreen.tsx`, `hexNeighbors`, `FactionId`, `economy.ts`, `mpController.ts`, `BattleModal.tsx`, `package.json`, `HexMap`, `warbandLayout.ts`, `m11-income-projection.test.ts`, `m10-expeditions.test.ts`, `buildTurnReportLines`, `worker.test.ts`, `SettlementTabs.tsx`, `warbandRenderer.ts`, `REGIMENT_SPECS`, `summaries.ts`, `mpController.ts`, `.fromSeed`, `m14-seat-symmetry.test.ts`, `turnSync.ts`, `m8-procedural-gen.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `WarbandPanelTarget.tsx`, `granary-overflow.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `raventide-sim-wasm`, `Advance`, `Flee` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06825396825396825 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `terrainMath.ts`, `index.ts`, `GameState`, `proceduralGen.ts`, `App.tsx`, `villages.ts`, `reducer.ts`, `progression.ts`, `m9-p2p-sync.test.ts`, `villageView.ts`, `openBandPanel`, `expeditions.ts`, `MapDefinition`, `worldScene.ts`, `m23-art-style.test.ts`, `worldProps.ts`, `P2PTurnSyncSession`, `m17-content.test.ts`, `warbands.ts`, `voyages.ts`, `siege.ts`, `hexDistance`, `m6-religion-dilemmas.test.ts`, `m5-progression-xp.test.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `applyCommand`, `GameSetupScreen.tsx`, `hexNeighbors`, `FactionId`, `economy.ts`, `@playwright/test`, `botWorker.ts`, `createInitialState`, `m11-income-projection.test.ts`, `m10-expeditions.test.ts`, `BotWorkerClient`, `warbandRenderer.ts`, `helpers.ts`, `.fromSeed`, `m14-seat-symmetry.test.ts`, `turnSync.ts`, `m8-procedural-gen.test.ts`, `FirstTurnGuide.tsx`, `granary-overflow.test.ts`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050156739811912224 - nodes in this community are weakly interconnected._
- **Why does `FactionId` connect `FactionId` to `index.ts`, `GameState`, `App.tsx`, `villages.ts`, `reducer.ts`, `m9-p2p-sync.test.ts`, `MultiplayerController`, `villageView.ts`, `expeditions.ts`, `worldScene.ts`, `m23-art-style.test.ts`, `P2PTurnSyncSession`, `voyages.ts`, `siege.ts`, `m6-religion-dilemmas.test.ts`, `TWIN_FJORDS_MAP`, `economy.ts`, `AxialCoord`, `HexMap`, `createInitialState`, `m11-income-projection.test.ts`, `UnitSummary.tsx`, `compareCodeUnits`, `warbandRenderer.ts`, `summaries.ts`, `mpController.ts`, `turnSync.ts`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._