# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 309 files · ~677,545 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3412 nodes · 11970 edges · 118 communities (108 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 298 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7c7f7537`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- .handleSnapshotSync
- combat/types.ts
- m17-content.test.ts
- isValidGameState
- BattleBoard.tsx
- WebRTC Mesh Transport
- pathfinder.ts
- proceduralGen.ts
- AxialCoord
- villages.ts
- m6-religion-dilemmas.test.ts
- progression.ts
- P2PTurnSyncSession
- botPlanner.ts
- terrainMath.ts
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- icons.tsx
- TerrainKind
- SettlementDrawer.tsx
- MapDefinition
- types.rs
- VillageActions.tsx
- client/package.json
- App.tsx
- compilerOptions
- m24-renderer-minor.test.ts
- tsconfig.typecheck.json
- node-env.d.ts
- worldProps.ts
- client/package.json
- worker.ts
- tsconfig.test.json
- CI Build Workflow
- WebRTC Test Doubles
- AxialCoord
- winter.ts
- board.ts
- terrainPatterns.ts
- economy.ts
- DiplomacyModal.tsx
- reducer.ts
- GameState
- m22-field-attack.test.ts
- m5-progression-xp.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m9-p2p-sync.test.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- HexMap
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- modalShared.ts
- m14-unit-unlocks.test.ts
- vitest
- m12-settlement-overlay.test.ts
- botWorker.ts
- PeerId
- compilerOptions
- BroadcastChannelLike
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- summaries.ts
- scripts
- deployMemory.ts
- expeditions.ts
- createInitialState
- resourceDelta.ts
- m11-game-setup.test.ts
- applyCommand
- determinism.test.ts
- .createManualOffer
- relay/tsconfig.json
- .processStateHashAck
- m11b-victory-ui.test.ts
- m22-balance.test.ts
- WarbandRendererBundle
- turnSync.ts
- webrtcMesh.ts
- webrtcMesh.test.ts
- FactionId
- siege.ts
- helpers.ts
- check-relay.mjs
- build-wasm.mjs
- worker.ts
- FakeWebSocket
- turnReportLines.ts
- .encodeOutgoingFrames
- AtmosphereBundle
- mod.rs
- .connect
- m10-expeditions.test.ts
- SettlementOverlayBundle
- warbandLayout.ts
- m16-villages.test.ts
- m14-voyages.test.ts
- m9-sync-perf.test.ts
- settlementOverlay.ts
- worker.test.ts
- IVisibilityEngine
- reducer.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 152 edges
2. `App()` - 134 edges
3. `createInitialState()` - 125 edges
4. `GameState` - 123 edges
5. `vitest` - 111 edges
6. `applyTurnBatch()` - 111 edges
7. `AxialCoord` - 98 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 95 edges
10. `TWIN_FJORDS_MAP` - 77 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `renderDilemma()` --indirect_call--> `DilemmaModal()`  [INFERRED]
  packages/client/src/__tests__/r3-accessibility.test.ts → packages/client/src/ui/DilemmaModal.tsx
- `TWIN_FJORDS_SHROUD_TILE` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- None detected.

## Communities (118 total, 10 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.10
Nodes (22): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+14 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - ".handleSnapshotSync"
Cohesion: 0.14
Nodes (10): attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnRoster(), isSafeInt(), majorityOf(), P2PWireMessage, PeerSlot (+2 more)

### Community 3 - "combat/types.ts"
Cohesion: 0.08
Nodes (21): BattleWinner, DistanceBand, LandBattleInput, NAVAL_TACTICS, NavalBattleInput, NavalBattleResult, NavalEnvironment, NavalShipInput (+13 more)

### Community 4 - "m17-content.test.ts"
Cohesion: 0.16
Nodes (14): WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor() (+6 more)

### Community 5 - "isValidGameState"
Cohesion: 0.09
Nodes (55): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes() (+47 more)

### Community 6 - "BattleBoard.tsx"
Cohesion: 0.16
Nodes (20): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+12 more)

### Community 8 - "pathfinder.ts"
Cohesion: 0.15
Nodes (10): DeterministicMinHeap, IPathfinder, MAX_PATH_COST, PathResult, TsPathfinder, isTileValidForMode(), MIN_STEP_COST, MovementMode (+2 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.07
Nodes (65): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+57 more)

### Community 10 - "AxialCoord"
Cohesion: 0.06
Nodes (50): RiverEdgeRef, HEX_DIRECTIONS, HexDirection, hexRing(), hexSpiral(), MAX_ABS_COORD, computeStepCost(), ELEVATION_CLIMB_COST (+42 more)

### Community 11 - "villages.ts"
Cohesion: 0.15
Nodes (26): createStartingSettlement(), applyRegimentLosses(), coastal(), collectTribute(), countMen(), faithLandKeys(), FOUNDED_NAMES, foundSettlement() (+18 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.06
Nodes (52): applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_DEADLINE_TURNS, DILEMMA_MIN_GAP_TURNS, DILEMMA_TRIGGER_CHANCE_PCT, DilemmaHistoryEntry, DISCOVERY_REVEAL_RADIUS (+44 more)

### Community 13 - "progression.ts"
Cohesion: 0.07
Nodes (72): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+64 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.17
Nodes (9): computeTurnCommitHash(), electCoordinator(), isValidNonce(), isValidPeerId(), P2PTurnSyncSession, validateMpRevealCommands(), P2PStepResult, PeerId (+1 more)

### Community 15 - "botPlanner.ts"
Cohesion: 0.08
Nodes (31): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), computeFactionStrengths(), CONSTRUCTION_TRACKS, createBatchShadow() (+23 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.05
Nodes (71): pointScaleFor(), seasonGrade(), cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT (+63 more)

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

### Community 25 - "icons.tsx"
Cohesion: 0.17
Nodes (14): EMBLEM_KINDS, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile(), COST_ORDER, CostIcons() (+6 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "SettlementDrawer.tsx"
Cohesion: 0.10
Nodes (32): render(), settlement(), TREASURY, ChainArrow(), trapTabFocus(), describeRecruitGear(), RecruitGearSummary, CONSTRUCTION_TRACKS (+24 more)

### Community 28 - "MapDefinition"
Cohesion: 0.08
Nodes (25): ProceduralPreview, MapEditorModalProps, compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, ProceduralMapConfig (+17 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "VillageActions.tsx"
Cohesion: 0.19
Nodes (15): map, stateWithWarbandOnVillage(), village, ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions(), buildVillageSummary() (+7 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (25): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+17 more)

### Community 32 - "App.tsx"
Cohesion: 0.06
Nodes (60): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+52 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m24-renderer-minor.test.ts"
Cohesion: 0.12
Nodes (25): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+17 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.17
Nodes (20): hashCoords(), buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock(), buildMultiTierPineFoliage(), buildPalisadeRing() (+12 more)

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
Nodes (17): Window, HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneHandle, WorldSceneOptions, MarchTurnPlan (+9 more)

### Community 44 - "winter.ts"
Cohesion: 0.17
Nodes (15): MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), SEASONS, announceWinter(), applyWinterDisaster(), getWinterDisaster() (+7 more)

### Community 45 - "board.ts"
Cohesion: 0.15
Nodes (18): recallDeployment(), ambushFlags(), ATK_ZONE_MAX_X, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle(), HIRD, inDeployZone() (+10 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "economy.ts"
Cohesion: 0.06
Nodes (45): ActiveConstruction, addResources(), applyCompletedBuilding(), applyPillageLoot(), assertSafeInt(), assertThrallCount(), BUILDING_KINDS, BuildingChainSpec (+37 more)

### Community 48 - "DiplomacyModal.tsx"
Cohesion: 0.20
Nodes (14): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+6 more)

### Community 49 - "reducer.ts"
Cohesion: 0.05
Nodes (65): RENOWN_SOURCES, DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById, DilemmaCategory, DilemmaFaithChoice (+57 more)

### Community 50 - "GameState"
Cohesion: 0.09
Nodes (36): FoundSettlementProps, VillageActionsProps, BotPersonalitySpec, chooseVillageAction(), holdGarrison(), isFaithRival(), isSameFaithCamp(), nearestSettlementDistanceBetween() (+28 more)

### Community 51 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 52 - "m5-progression-xp.test.ts"
Cohesion: 0.08
Nodes (35): seasonalShare(), GAME_VERSION, SAVE_FORMAT_VERSION, computeMonthlySettlementYield(), SettlementBuilding, advanceBuildingMastery(), computeRegimentCombatRating(), getRegimentRank() (+27 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m9-p2p-sync.test.ts"
Cohesion: 0.08
Nodes (24): canonicalStringify(), canonicalStringifyInternal(), compareCodeUnits(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+16 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.12
Nodes (43): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+35 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (40): minimapTerrainColor(), render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state (+32 more)

### Community 59 - "HexMap"
Cohesion: 0.08
Nodes (32): start, HexMap, MAP_SIZE_PRESETS, TWIN_FJORDS_MAP, decodeSaveFile(), encodeSaveFile(), engineRoot, GLYPHS (+24 more)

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
Cohesion: 0.20
Nodes (15): replayCommands(), undoLastCommand(), advance(), apply(), buildCommand(), builtTrainingYard(), capitalOf(), coastalLanding() (+7 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.10
Nodes (34): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupResult (+26 more)

### Community 65 - "modalShared.ts"
Cohesion: 0.18
Nodes (13): village, formatEffectChips(), CAMERA_BLOCKED_KEYS, CLIMATE_LABELS, FOCUSABLE_SELECTOR, formatSigned(), getFocusableElements(), MAX_MAP_IMPORT_BYTES (+5 more)

### Community 66 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 67 - "vitest"
Cohesion: 0.05
Nodes (33): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, type (+25 more)

### Community 68 - "m12-settlement-overlay.test.ts"
Cohesion: 0.12
Nodes (7): center, centerIdx, elementFromPoint, FakeElement, field, hexMap, overlay()

### Community 69 - "botWorker.ts"
Cohesion: 0.13
Nodes (11): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+3 more)

### Community 70 - "PeerId"
Cohesion: 0.13
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), hasWebCryptoSubtle(), MultiplayerController, sanitizePlayerName(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 73 - "deployment.ts"
Cohesion: 0.26
Nodes (11): LandPreset, BOARD_UNIT_STATS, BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine() (+3 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.12
Nodes (30): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+22 more)

### Community 77 - "summaries.ts"
Cohesion: 0.10
Nodes (27): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoverCard(), HoverCardProps (+19 more)

### Community 78 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, build:wasm, dev, test, test:e2e, test:rust, typecheck (+1 more)

### Community 79 - "deployMemory.ts"
Cohesion: 0.21
Nodes (6): read(), rememberDeployment(), Remembered, StoreLike, CombatRegimentInput, GarrisonPlan

### Community 80 - "expeditions.ts"
Cohesion: 0.09
Nodes (37): hasUnchartedSea(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), ExpeditionResolution (+29 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (62): computeStateHash(), computeFactionVisibility(), applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), createInitialState(), isValidWithoutRivals() (+54 more)

### Community 82 - "resourceDelta.ts"
Cohesion: 0.33
Nodes (8): BuildingTileProps, TopBandProps, computeMonthlyProduction(), computeResourceDeltas(), ResourceDeltas, subtract(), ZERO, ResourceBundle

### Community 83 - "m11-game-setup.test.ts"
Cohesion: 0.25
Nodes (6): GameSetupInput, MAX_BOT_SLOTS, ALL_VICTORY_PATHS, OLD_DEFAULT_CONFIG, MAX_MAP_PLAYERS, DEFAULT_RENOWN_TARGET

### Community 84 - "applyCommand"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 85 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - ".processStateHashAck"
Cohesion: 0.38
Nodes (3): P2PSecurityViolation, StateHashAckMessage, TurnHashChainEntry

### Community 89 - "m11b-victory-ui.test.ts"
Cohesion: 0.29
Nodes (7): base, rowLabels(), VICTORY_CAUSES, VictoryOverlayProps, buildVictoryProgressRows(), VictoryProgressRow, VictoryPath

### Community 90 - "m22-balance.test.ts"
Cohesion: 0.29
Nodes (6): BATTLE_DOCTRINES, GROUP_ORDERS, engineRoot, KINDS, TERRAINS, wasmPath

### Community 92 - "turnSync.ts"
Cohesion: 0.07
Nodes (59): AdvanceProtocolOutcome, appendTurnHashChainEntry(), CommittedTurnEntry, COORD_KEYS, createGenesisHashChainEntry(), FORBIDDEN_KEYS, GAME_COMMAND_ALLOWED_KEYS, hasForbiddenKeys() (+51 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (43): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate (+35 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.07
Nodes (40): FORBIDDEN_NAMES, JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder, textEncoder (+32 more)

### Community 95 - "FactionId"
Cohesion: 0.05
Nodes (70): BattleModalProps, CATEGORY_LABELS, DilemmaModalProps, EffectChip, SIGNED_EFFECT_METRICS, DiplomacyModalProps, ProgressionModalProps, ReligionModalProps (+62 more)

### Community 96 - "siege.ts"
Cohesion: 0.12
Nodes (42): siegeRatio(), hashString32(), hexNeighbors(), isLandPassable(), computeSiegeYieldModifiers(), reorganiseStepCost(), isHostileActionBlockedByTreaty(), computeFactionWarbandMpBonus() (+34 more)

### Community 97 - "helpers.ts"
Cohesion: 0.05
Nodes (46): @playwright/test, addLoopbackIceTwins(), NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand() (+38 more)

### Community 99 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "turnReportLines.ts"
Cohesion: 0.21
Nodes (11): RESOURCES, flat, buildTurnReportLines(), formatRenownGain(), LOCAL_ONLY_KINDS, RENOWN_SOURCE_LABEL, REPORTED_EVENT_KINDS, RESOURCE_KEYS (+3 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - ".connect"
Cohesion: 0.33
Nodes (4): PeerSigningIdentity, PeerTransportEvents, isValidRelayUrl(), relayRoomUrl()

### Community 107 - "m10-expeditions.test.ts"
Cohesion: 0.18
Nodes (14): EXPEDITION_RANGE_BY_SHIP, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn(), startExplore() (+6 more)

### Community 109 - "warbandLayout.ts"
Cohesion: 0.11
Nodes (26): createEmblemGeometry(), emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS, pathAnimationDurationMs(), PathPoint, PathSample, samplePath() (+18 more)

### Community 110 - "m16-villages.test.ts"
Cohesion: 0.11
Nodes (17): isUndoableCommand(), besideVillage(), botGame(), capital(), found(), foundingSite(), hird(), map (+9 more)

### Community 111 - "m14-voyages.test.ts"
Cohesion: 0.23
Nodes (11): VOYAGE_DESTINATIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold(), newState() (+3 more)

### Community 112 - "m9-sync-perf.test.ts"
Cohesion: 0.83
Nodes (3): benchmarkSync(), bestOfSync(), makeSlots()

### Community 116 - "settlementOverlay.ts"
Cohesion: 0.11
Nodes (27): EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, minimapTileOwners(), createSettlementOverlay(), Nameplate, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS (+19 more)

### Community 117 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 124 - "reducer.ts"
Cohesion: 0.06
Nodes (71): canAcceptProposalNow(), canProposeTreatyNow(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), BatchConflictTracker, builtinMapCache (+63 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 915 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `m17-content.test.ts`, `AxialCoord`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `botPlanner.ts`, `terrainMath.ts`, `devServer.ts`, `icons.tsx`, `SettlementDrawer.tsx`, `MapDefinition`, `VillageActions.tsx`, `client/package.json`, `App.tsx`, `m24-renderer-minor.test.ts`, `winter.ts`, `board.ts`, `DiplomacyModal.tsx`, `GameState`, `m22-field-attack.test.ts`, `m5-progression-xp.test.ts`, `m9-p2p-sync.test.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `HexMap`, `m10-undo.test.ts`, `modalShared.ts`, `m14-unit-unlocks.test.ts`, `m12-settlement-overlay.test.ts`, `BattleModal.tsx`, `summaries.ts`, `deployMemory.ts`, `createInitialState`, `m11-game-setup.test.ts`, `applyCommand`, `determinism.test.ts`, `m11b-victory-ui.test.ts`, `m22-balance.test.ts`, `webrtcMesh.test.ts`, `FactionId`, `siege.ts`, `turnReportLines.ts`, `m10-expeditions.test.ts`, `warbandLayout.ts`, `m16-villages.test.ts`, `m14-voyages.test.ts`, `m9-sync-perf.test.ts`, `settlementOverlay.ts`, `worker.test.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09655172413793103 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `App.tsx`, `GameSetupScreen.tsx`, `modalShared.ts`, `client/package.json`, `BattleBoard.tsx`, `HexMap`, `BattleModal.tsx`, `summaries.ts`, `progression.ts`, `DiplomacyModal.tsx`, `webrtcMesh.test.ts`, `VillageActions.tsx`, `m11b-victory-ui.test.ts`, `TopBand.tsx`, `SettlementDrawer.tsx`, `MapEditorModal.tsx`, `icons.tsx`, `FactionId`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `.handleSnapshotSync` be split into smaller, more focused modules?**
  _Cohesion score 0.14304993252361672 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `.handleSnapshotSync`, `m17-content.test.ts`, `pathfinder.ts`, `proceduralGen.ts`, `AxialCoord`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `P2PTurnSyncSession`, `botPlanner.ts`, `terrainMath.ts`, `MapDefinition`, `VillageActions.tsx`, `App.tsx`, `m24-renderer-minor.test.ts`, `winter.ts`, `economy.ts`, `reducer.ts`, `GameState`, `m22-field-attack.test.ts`, `m5-progression-xp.test.ts`, `m9-p2p-sync.test.ts`, `TopBand.tsx`, `m10-undo.test.ts`, `m14-unit-unlocks.test.ts`, `vitest`, `m12-settlement-overlay.test.ts`, `botWorker.ts`, `expeditions.ts`, `createInitialState`, `resourceDelta.ts`, `m11-game-setup.test.ts`, `applyCommand`, `m11b-victory-ui.test.ts`, `turnSync.ts`, `FactionId`, `siege.ts`, `helpers.ts`, `m10-expeditions.test.ts`, `m16-villages.test.ts`, `m14-voyages.test.ts`, `m9-sync-perf.test.ts`, `settlementOverlay.ts`, `IVisibilityEngine`, `reducer.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._