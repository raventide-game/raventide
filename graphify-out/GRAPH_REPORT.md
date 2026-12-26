# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 332 files · ~687,453 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3612 nodes · 12401 edges · 130 communities (124 shown, 6 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 306 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `cb7a34f7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- turnReportLines.ts
- deployMemory.ts
- terrainMath.ts
- index.ts
- GameCommand
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- m12-roads.test.ts
- villages.ts
- m6-religion-dilemmas.test.ts
- progression.ts
- P2PWireMessage
- helpers.ts
- RecruitTab.tsx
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
- GameState
- MapDefinition
- types.rs
- worldScene.ts
- client/package.json
- App.tsx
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
- AxialCoord
- m17-content.test.ts
- P2PTurnSyncSession
- state/types.ts
- HexMap
- voyages.ts
- reducer.ts
- botPlanner.ts
- m16-villages.test.ts
- victory.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- siege.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- TWIN_FJORDS_MAP
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- BattleModal.tsx
- m22-field-attack.test.ts
- m11b-victory-ui.test.ts
- FakeElement
- hexDistance
- PeerId
- compilerOptions
- mpController.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- hexNeighbors
- package.json
- isValidGameState
- expeditions.ts
- createInitialState
- BattleBoard.tsx
- .acceptManualOffer
- saveCodec.ts
- covert.ts
- warbandLayout.ts
- relay/tsconfig.json
- SettlementDrawer.tsx
- BroadcastChannelLike
- economy.ts
- r10-houses-recruit-queue.test.ts
- turnSync.ts
- webrtcMesh.ts
- DilemmaModal.tsx
- granary-overflow.test.ts
- DiplomacyModal.tsx
- worker.test.ts
- check-relay.mjs
- warband-reorganise.test.ts
- worker.ts
- FakeWebSocket
- DeterministicMinHeap
- terrainPatterns.ts
- applyTurnBatch
- mod.rs
- simWasmBridge.ts
- .connect
- .encodeOutgoingFrames
- warbandRenderer.ts
- determinism.test.ts
- summaries.ts
- MultiplayerModal.tsx
- m12-roads.spec.ts
- vitest
- m14-voyages.test.ts
- m21-battle-board.test.ts
- m9-p2p-sync.test.ts
- m17-bot-battles.test.ts
- m10-recruitment.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- decodeSaveFile
- botWorker.ts
- SettlementOverlayBundle
- m22-balance.test.ts
- m17-truce.test.ts
- build-wasm.mjs
- RegimentArchetype
- dilemma-pacing.test.ts

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 149 edges
2. `App()` - 142 edges
3. `GameState` - 120 edges
4. `vitest` - 119 edges
5. `createInitialState()` - 118 edges
6. `applyTurnBatch()` - 104 edges
7. `P2PTurnSyncSession` - 96 edges
8. `AxialCoord` - 95 edges
9. `FactionId` - 94 edges
10. `Settlement` - 77 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `stageRefugeeSave()` --calls--> `createInitialState()`  [EXTRACTED]
  tests/e2e/r7-dilemma.spec.ts → packages/engine/src/state/reducer.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- None detected.

## Communities (130 total, 6 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.15
Nodes (17): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+9 more)

### Community 1 - "SimRegiment"
Cohesion: 0.12
Nodes (29): allocate_capped_kills(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), make_frame(), move_to() (+21 more)

### Community 2 - "turnReportLines.ts"
Cohesion: 0.16
Nodes (14): RESOURCES, flat, buildTurnReportLines(), formatRenownGain(), formatStarvationCountdown(), LOCAL_ONLY_KINDS, RENOWN_SOURCE_LABEL, REPORTED_EVENT_KINDS (+6 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.23
Nodes (7): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing()

### Community 4 - "terrainMath.ts"
Cohesion: 0.07
Nodes (32): AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1 (+24 more)

### Community 5 - "index.ts"
Cohesion: 0.04
Nodes (72): BatchConflictTracker, COVERT_COOLDOWN_TURNS, GATE_SABOTAGE_DURATION_TURNS, GATE_SABOTAGE_FORT_PENALTY_PCT, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById (+64 more)

### Community 6 - "GameCommand"
Cohesion: 0.10
Nodes (18): BotPersonalitySpec, chooseVillageAction(), isFaithRival(), isSameFaithCamp(), wantsVillageSettlement(), Xoshiro128StarStar, BotPersonality, GameCommand (+10 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.14
Nodes (3): serializeDescription(), serializeIceCandidate(), WebRtcMeshTransport

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.13
Nodes (10): bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), stateFor(), STRONG_REGIMENTS(), twinFjords (+2 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.09
Nodes (46): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+38 more)

### Community 10 - "m12-roads.test.ts"
Cohesion: 0.12
Nodes (15): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, parseMapJson(), serializeMapJson(), IMapGenerator (+7 more)

### Community 11 - "villages.ts"
Cohesion: 0.11
Nodes (27): createBotTurnRng(), PrngState, SplitMix64, applyRegimentLosses(), coastal(), collectTribute(), countMen(), faithLandKeys() (+19 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.07
Nodes (42): applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_MIN_GAP_TURNS, DILEMMA_TRIGGER_CHANCE_PCT, DISCOVERY_REVEAL_RADIUS, isValidDilemmaEffectBundle(), queueDilemma() (+34 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (93): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+85 more)

### Community 14 - "P2PWireMessage"
Cohesion: 0.37
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 15 - "helpers.ts"
Cohesion: 0.08
Nodes (21): @playwright/test, addLoopbackIceTwins(), DEFAULT_GAME_SEED, openBandPanel(), openSettlementTab(), showCameraControls(), startDefaultGame(), TWIN_FJORDS_EMBARK_TILE (+13 more)

### Community 16 - "RecruitTab.tsx"
Cohesion: 0.07
Nodes (36): render(), hold, BuildingSymbol(), HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow() (+28 more)

### Community 17 - "land.rs"
Cohesion: 0.07
Nodes (36): a_rout_shakes_nearby_friends_only(), apply_casualties_and_morale(), archetype_stats(), ArchetypeStats, ATK_ZONE_MAX_X, band_from_distance(), BOARD_H, BOARD_W (+28 more)

### Community 18 - "WASM Memory ABI"
Cohesion: 0.11
Nodes (26): alloc_and_dealloc_handle_invalid_layouts_and_null_safely(), alloc_bytes(), alloc_frame(), alloc_framed_ok(), dealloc_bytes(), FRAME_HEADER_LEN, pack_and_free_frame(), pack_frame() (+18 more)

### Community 19 - "Naval Battle Simulation"
Cohesion: 0.12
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
Cohesion: 0.15
Nodes (14): FOUNDING_CONSTANTS, tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), expectGuideAboveHold(), expectGuideBar() (+6 more)

### Community 26 - "TerrainKind"
Cohesion: 0.22
Nodes (9): TerrainKind, Coast, DenseForest, Farmland, Hills, LightForest, Mountains, Settlement (+1 more)

### Community 27 - "GameState"
Cohesion: 0.14
Nodes (27): map, stateWithWarbandOnVillage(), FoundSettlementModal(), FoundSettlementProps, trapTabFocus(), ACTION_LABEL, ACTIONS, VillageActionsProps (+19 more)

### Community 28 - "MapDefinition"
Cohesion: 0.06
Nodes (50): ProceduralPreview, TerrainType, ObserverSpec, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, createGrid() (+42 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "worldScene.ts"
Cohesion: 0.07
Nodes (28): cameraDistanceLimits(), createRoads(), DIRT, LANES, RoadsBundle, HexGridMode, TerrainField, WATER_LEVEL (+20 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (24): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+16 more)

### Community 32 - "App.tsx"
Cohesion: 0.06
Nodes (63): App(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility(), INITIAL_CONFIG (+55 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.08
Nodes (31): AtmosphereBundle, BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere() (+23 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.11
Nodes (22): hashCoords(), HEX_RADIUS, TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock() (+14 more)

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

### Community 43 - "AxialCoord"
Cohesion: 0.05
Nodes (15): Window, VillageMarkersBundle, WarbandRendererBundle, WorldSceneHandle, MarchDestination, NamedPlace, MarchTurnPlan, KnownSite (+7 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.09
Nodes (13): act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor(), inWinter() (+5 more)

### Community 45 - "P2PTurnSyncSession"
Cohesion: 0.13
Nodes (15): compareCodeUnits(), attestationQuorum(), buildStepResult(), CommittedTurnEntry, computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator() (+7 more)

### Community 46 - "state/types.ts"
Cohesion: 0.13
Nodes (25): BattleModalProps, DilemmaModalProps, DiplomacyModalProps, HoldUpgradeCardProps, RecruitGearSummary, RecruitTabProps, ReligionModalProps, SettlementDrawerProps (+17 more)

### Community 47 - "HexMap"
Cohesion: 0.06
Nodes (54): compareAxial(), HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), hexRing(), hexSpiral(), MAX_ABS_COORD, IPathfinder (+46 more)

### Community 48 - "voyages.ts"
Cohesion: 0.11
Nodes (19): computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_DESTINATIONS, VOYAGE_LOSS_PCT (+11 more)

### Community 49 - "reducer.ts"
Cohesion: 0.07
Nodes (68): recruitBlockers(), canAcceptProposalNow(), canProposeTreatyNow(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache (+60 more)

### Community 50 - "botPlanner.ts"
Cohesion: 0.10
Nodes (23): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), computeFactionStrengths(), CONSTRUCTION_TRACKS, createBatchShadow() (+15 more)

### Community 51 - "m16-villages.test.ts"
Cohesion: 0.21
Nodes (10): besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor(), map, newGame() (+2 more)

### Community 52 - "victory.ts"
Cohesion: 0.11
Nodes (15): COALITION_HOLD_SHARE_PCT, COALITION_RENOWN_PCT, evaluateVictory(), getCoalitionLeader(), VICTORY_PATHS, VICTORY_TURN_LIMIT, VictoryConfig, VictoryInput (+7 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.07
Nodes (57): after, before, buildProvisionLines(), withDefaultOrders(), hashString32(), formatCalendarLabel(), MONTH_PHASE_LABELS, monthInSeasonFor() (+49 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.14
Nodes (29): ambush_flags(), at(), base(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), distance_bp_from_cells(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+21 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.08
Nodes (60): computeRiverEdgePolylines(), hexEdgeDistance(), raycastTerrain(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), ALL_DIRECTIONS, applyTerrainPaint() (+52 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (41): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state, BUILDING_SYMBOL_KINDS (+33 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.13
Nodes (22): initWasm(), TWIN_FJORDS_MAP, encodeSaveFile(), GAME_VERSION, SAVE_FORMAT_VERSION, engineRoot, wasmPath, engineRoot (+14 more)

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
Cohesion: 0.17
Nodes (18): canUndoLastCommand(), isUndoableCommand(), planUndo(), replayCommands(), undoLastCommand(), advance(), apply(), buildCommand() (+10 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (52): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+44 more)

### Community 65 - "BattleModal.tsx"
Cohesion: 0.11
Nodes (22): DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS, LAND_PRESETS, LandBattleContext, LiveSiegeBattleMeta, NAVAL_TACTIC_LABELS (+14 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.13
Nodes (8): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, settled()

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (9): base, rowLabels(), VICTORY_CAUSES, VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow, VICTORY_PATH_LABELS (+1 more)

### Community 69 - "hexDistance"
Cohesion: 0.12
Nodes (20): findNeighborDirection(), nearestSettlementDistanceBetween(), resolveBotPersonality(), subtractCost(), TsBotPlanner, axialEquals(), hexDistance(), computeSeasonalWarbandMaxMp() (+12 more)

### Community 70 - "PeerId"
Cohesion: 0.12
Nodes (8): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, MultiplayerControllerOptions, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.08
Nodes (23): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+15 more)

### Community 73 - "deployment.ts"
Cohesion: 0.18
Nodes (17): LandPreset, ambushFlags(), BOARD_H, BoardSide, BoardUnitStats, deployLandBattle(), HIRD, ROW_ORDER (+9 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.12
Nodes (23): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), unpinned(), battleHeadline() (+15 more)

### Community 77 - "hexNeighbors"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), marchTargetFor(), furthestStop(), MarchRoute, MarchRouteFinder (+4 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "isValidGameState"
Cohesion: 0.35
Nodes (19): isNonEmptyString(), isPlainObject(), isSafeInt(), isValidActiveConstruction(), isValidBuildingEntry(), isValidCommander(), isValidConstructions(), isValidCoord() (+11 more)

### Community 80 - "expeditions.ts"
Cohesion: 0.12
Nodes (28): hasUnchartedSea(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), EXPEDITION_RANGE_BY_SHIP (+20 more)

### Community 81 - "createInitialState"
Cohesion: 0.06
Nodes (31): createInitialState(), makeStartingRegiment(), resolveMap(), resolveVictoryRules(), endTurn(), newState(), RESOURCE_KEYS, SEEDS (+23 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.21
Nodes (16): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), GLYPHS, Scenery(), SCENERY_PATHS (+8 more)

### Community 83 - ".acceptManualOffer"
Cohesion: 0.19
Nodes (3): PeerSigningIdentity, RTCPeerConnectionLike, WebRtcMeshOptions

### Community 84 - "saveCodec.ts"
Cohesion: 0.11
Nodes (22): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes() (+14 more)

### Community 85 - "covert.ts"
Cohesion: 0.20
Nodes (15): COOLDOWN_KEYS, COVERT_MISSION_SPECS, COVERT_MISSIONS, CovertIntelSnapshot, CovertMissionSpec, CovertOutcome, INTEL_KEYS, isNonEmptyString() (+7 more)

### Community 86 - "warbandLayout.ts"
Cohesion: 0.16
Nodes (15): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+7 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "SettlementDrawer.tsx"
Cohesion: 0.08
Nodes (21): CONSTRUCTION_TRACKS, formatSigned(), SETTLEMENT_KIND_LABEL, SettlementDrawer(), TRACK_LABEL, SETTLEMENT_TABS, SettlementTabId, SettlementTabs() (+13 more)

### Community 89 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 90 - "economy.ts"
Cohesion: 0.08
Nodes (36): applyCompletedBuilding(), applyPillageLoot(), assertSafeInt(), BuildingChainSpec, BuildingKind, BuildingTierSpec, computePillageBaseLoot(), computeThrallCap() (+28 more)

### Community 91 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.14
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 92 - "turnSync.ts"
Cohesion: 0.06
Nodes (71): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, textDecoder, textEncoder (+63 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.09
Nodes (39): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+31 more)

### Community 94 - "DilemmaModal.tsx"
Cohesion: 0.22
Nodes (12): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, formatSigned(), getFocusableElements() (+4 more)

### Community 95 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 96 - "DiplomacyModal.tsx"
Cohesion: 0.19
Nodes (15): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+7 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "warband-reorganise.test.ts"
Cohesion: 0.08
Nodes (6): hird(), map, freeNeighbors(), split(), twinFjords, wb()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "DeterministicMinHeap"
Cohesion: 0.23
Nodes (6): DeterministicMinHeap, computeRoadSegments(), traceRiver(), axialOf(), mirrorAxial(), offsetOf()

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "applyTurnBatch"
Cohesion: 0.06
Nodes (38): applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf(), skippedEvent() (+30 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "simWasmBridge.ts"
Cohesion: 0.19
Nodes (8): MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES, allocAndWrite(), RawWasmExports, readFramedBytes(), utf8Decoder, utf8Encoder

### Community 107 - ".connect"
Cohesion: 0.24
Nodes (4): PeerTransportEvents, TransportStatus, isValidRelayUrl(), relayRoomUrl()

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.09
Nodes (38): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+30 more)

### Community 110 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 111 - "summaries.ts"
Cohesion: 0.09
Nodes (32): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoverCard(), HoverCardProps (+24 more)

### Community 112 - "MultiplayerModal.tsx"
Cohesion: 0.29
Nodes (9): DEFAULT_RELAY_URL, ManualSdpAnswerResult, ManualSdpOfferResult, MP_MODAL_TABS, MpModalTab, MultiplayerModal(), MultiplayerModalProps, parseSeed() (+1 more)

### Community 113 - "m12-roads.spec.ts"
Cohesion: 0.09
Nodes (15): NORTH_SEA_RIM_LABEL, openBandSettings(), openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, TWIN_FJORDS_HEX_COUNT, TWIN_FJORDS_TILE_COORDS (+7 more)

### Community 114 - "vitest"
Cohesion: 0.15
Nodes (13): createVillageMarkers(), render(), settlement(), TREASURY, village, VillageActions(), buildVillageSummary(), formatVillageFaith() (+5 more)

### Community 115 - "m14-voyages.test.ts"
Cohesion: 0.13
Nodes (10): advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold(), newState(), runVoyage() (+2 more)

### Community 116 - "m21-battle-board.test.ts"
Cohesion: 0.29
Nodes (7): visibleBoardUnits(), UnitFrame, battle(), engineRoot, KINDS, reg(), wasmPath

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.07
Nodes (25): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+17 more)

### Community 118 - "m17-bot-battles.test.ts"
Cohesion: 0.16
Nodes (17): holdGarrison(), minSiegeTurns(), siegeRatio(), autoResolveLandBattle(), computeBattleStrengths(), outcomes(), hasSiegeDefenders(), previewSiegeAssaultOutcome() (+9 more)

### Community 119 - "m10-recruitment.test.ts"
Cohesion: 0.11
Nodes (7): capitalOf(), EXPECTED_TRACKS, recruit(), start(), twinFjords, withSettlement(), withTrainingYard()

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.31
Nodes (9): start, FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, readDismissed(), shortGoal(), victoryGoal() (+1 more)

### Community 122 - "decodeSaveFile"
Cohesion: 0.24
Nodes (7): NavalBattleResult, ISimEngine, decodeSaveFile(), hasForbiddenKeys(), hasOnlyAllowedKeys(), isValidMarchOrder(), isValidSaveHeader()

### Community 123 - "botWorker.ts"
Cohesion: 0.13
Nodes (11): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+3 more)

### Community 125 - "m22-balance.test.ts"
Cohesion: 0.16
Nodes (11): BoardMarker, defaultGroupOrder(), CombatRegimentInput, UnitAction, GarrisonPlan, REGIMENT_SPECS, RegimentKind, engineRoot (+3 more)

### Community 126 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 127 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 128 - "RegimentArchetype"
Cohesion: 0.33
Nodes (6): RegimentArchetype, Archers, HirdWarriors, Huskarls, Scouts, Spearmen

### Community 129 - "dilemma-pacing.test.ts"
Cohesion: 0.40
Nodes (4): holds, map, state, triggersAt()

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1022 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `dilemma-pacing.test.ts`, `turnReportLines.ts`, `deployMemory.ts`, `terrainMath.ts`, `index.ts`, `GameCommand`, `m10-expeditions.test.ts`, `m12-roads.test.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `RecruitTab.tsx`, `devServer.ts`, `GameState`, `MapDefinition`, `worldScene.ts`, `client/package.json`, `App.tsx`, `m23-art-style.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `HexMap`, `botPlanner.ts`, `m16-villages.test.ts`, `victory.ts`, `siege.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `m11b-victory-ui.test.ts`, `hexDistance`, `mpController.ts`, `BattleModal.tsx`, `hexNeighbors`, `package.json`, `createInitialState`, `warbandLayout.ts`, `r10-houses-recruit-queue.test.ts`, `DilemmaModal.tsx`, `granary-overflow.test.ts`, `DiplomacyModal.tsx`, `worker.test.ts`, `warband-reorganise.test.ts`, `DeterministicMinHeap`, `applyTurnBatch`, `warbandRenderer.ts`, `determinism.test.ts`, `summaries.ts`, `m14-voyages.test.ts`, `m21-battle-board.test.ts`, `m9-p2p-sync.test.ts`, `m17-bot-battles.test.ts`, `m10-recruitment.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `m22-balance.test.ts`, `m17-truce.test.ts`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `SimRegiment` be split into smaller, more focused modules?**
  _Cohesion score 0.12380952380952381 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `dilemma-pacing.test.ts`, `terrainMath.ts`, `index.ts`, `GameCommand`, `proceduralGen.ts`, `m12-roads.test.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `helpers.ts`, `RecruitTab.tsx`, `openBandPanel`, `GameState`, `MapDefinition`, `worldScene.ts`, `App.tsx`, `m23-art-style.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `P2PTurnSyncSession`, `state/types.ts`, `reducer.ts`, `botPlanner.ts`, `m16-villages.test.ts`, `victory.ts`, `siege.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `hexDistance`, `expeditions.ts`, `createInitialState`, `economy.ts`, `r10-houses-recruit-queue.test.ts`, `turnSync.ts`, `granary-overflow.test.ts`, `DeterministicMinHeap`, `applyTurnBatch`, `warbandRenderer.ts`, `vitest`, `m9-p2p-sync.test.ts`, `m17-bot-battles.test.ts`, `FirstTurnGuide.tsx`, `botWorker.ts`, `m17-truce.test.ts`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06825396825396825 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `mpController.ts`, `.connect`, `.encodeOutgoingFrames`, `.acceptManualOffer`, `turnSync.ts`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._