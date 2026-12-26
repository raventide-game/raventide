# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 316 files · ~681,035 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3446 nodes · 12100 edges · 112 communities (104 shown, 8 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 300 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `74024bc3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- turnReportLines.ts
- combat/types.ts
- worldScene.ts
- ProgressionModal.tsx
- createWarbandRenderer
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- classicTwinFjords.ts
- villages.ts
- m6-religion-dilemmas.test.ts
- progression.ts
- P2PTurnSyncSession
- SettlementDrawer.tsx
- terrainMath.ts
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- m11b-victory.test.ts
- TerrainKind
- FirstTurnGuide.tsx
- MapDefinition
- types.rs
- m10-recruitment.test.ts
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
- m17-content.test.ts
- PeerId
- terrainPatterns.ts
- AxialCoord
- m8-procedural-gen.test.ts
- reducer.ts
- GameState
- isLandPassable
- economy.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- botPlanner.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- TWIN_FJORDS_MAP
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- DiplomacyModal.tsx
- m22-field-attack.test.ts
- vitest
- FakeElement
- botWorker.ts
- PeerId
- compilerOptions
- BroadcastChannelLike
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- index.ts
- scripts
- deployMemory.ts
- expeditions.ts
- createInitialState
- battleView.ts
- m17-truce.test.ts
- saveCodec.ts
- RawWasmExports
- RegimentArchetype
- relay/tsconfig.json
- InertWebSocket
- m11b-victory-ui.test.ts
- m24-renderer-minor.test.ts
- marchDestinations.ts
- turnSync.ts
- webrtcMesh.ts
- mpController.ts
- GameState
- reducer.ts
- check-relay.mjs
- worker.test.ts
- worker.ts
- FakeWebSocket
- scaledMap.ts
- .encodeOutgoingFrames
- mod.rs
- summaries.ts
- m16-villages.test.ts
- warbandRenderer.ts
- voyages.ts
- SettlementOverlayBundle
- m9-p2p-sync.test.ts
- helpers.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 153 edges
2. `App()` - 140 edges
3. `createInitialState()` - 127 edges
4. `GameState` - 124 edges
5. `vitest` - 114 edges
6. `applyTurnBatch()` - 112 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 94 edges
10. `TWIN_FJORDS_MAP` - 78 edges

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

## Communities (112 total, 8 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.10
Nodes (24): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+16 more)

### Community 1 - "SimRegiment"
Cohesion: 0.14
Nodes (27): allocate_capped_kills(), apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), make_frame() (+19 more)

### Community 2 - "turnReportLines.ts"
Cohesion: 0.09
Nodes (32): RESOURCES, after, before, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps (+24 more)

### Community 3 - "combat/types.ts"
Cohesion: 0.13
Nodes (18): BoardMarker, visibleBoardUnits(), BATTLE_DOCTRINES, CombatRegimentInput, GROUP_ORDERS, UnitAction, UnitFrame, GarrisonPlan (+10 more)

### Community 4 - "worldScene.ts"
Cohesion: 0.11
Nodes (27): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), catmullRom1D(), computeRiverEdgePolylines(), cycleHexGridMode() (+19 more)

### Community 5 - "ProgressionModal.tsx"
Cohesion: 0.08
Nodes (29): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+21 more)

### Community 6 - "createWarbandRenderer"
Cohesion: 0.14
Nodes (18): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+10 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.12
Nodes (4): decodeBytesBase64(), serializeDescription(), utf8ByteLength(), WebRtcMeshTransport

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.16
Nodes (15): EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn() (+7 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.10
Nodes (44): assertHexDirection(), setRiverOnEdge(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile() (+36 more)

### Community 10 - "classicTwinFjords.ts"
Cohesion: 0.24
Nodes (10): buildTwinFjordsMap(), charToTerrain(), LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial(), RIVER_OFFSET_PAIRS, SETTLEMENT_METADATA, SYMMETRIC_RIVER_OFFSET_PAIRS (+2 more)

### Community 11 - "villages.ts"
Cohesion: 0.11
Nodes (32): map, ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions(), VillageActionsProps, SplitMix64, createStartingSettlement() (+24 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.07
Nodes (50): ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_DEADLINE_TURNS, DILEMMA_MIN_GAP_TURNS (+42 more)

### Community 13 - "progression.ts"
Cohesion: 0.10
Nodes (54): applyCompletedBuilding(), computeSettlementYield(), resolveEconomyAndSeasonTurn(), getWarbandTrainingStatus(), resolveWarbandExperienceTurn(), computeFactionCaptureRenownBonus(), computeFactionCombatRenownBonusPct(), computeFactionDecayGraceTurns() (+46 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.15
Nodes (11): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), electLowestPeerId(), majorityOf() (+3 more)

### Community 15 - "SettlementDrawer.tsx"
Cohesion: 0.12
Nodes (23): render(), settlement(), TREASURY, ChainArrow(), describeRecruitGear(), CONSTRUCTION_TRACKS, formatSigned(), regimentTypeTip() (+15 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.07
Nodes (35): DIRT, LANES, RoadsBundle, AxialBounds, BiomeSample, createTerrainField(), EDGE_COS0, EDGE_COS1 (+27 more)

### Community 17 - "land.rs"
Cohesion: 0.07
Nodes (26): a_rout_shakes_nearby_friends_only(), ATK_ZONE_MAX_X, band_from_distance(), BOARD_H, BOARD_W, BP, DEF_ZONE_MIN_X, DIRS (+18 more)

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

### Community 25 - "m11b-victory.test.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 26 - "TerrainKind"
Cohesion: 0.13
Nodes (17): archetype_stats(), ArchetypeStats, coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), xp_rank_bonus_bp() (+9 more)

### Community 27 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 28 - "MapDefinition"
Cohesion: 0.07
Nodes (33): compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, BUILTIN_MAPS, listBuiltinMaps(), MAX_MAP_JSON_BYTES (+25 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "m10-recruitment.test.ts"
Cohesion: 0.19
Nodes (10): BUILDING_KINDS, advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords (+2 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (24): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+16 more)

### Community 32 - "App.tsx"
Cohesion: 0.05
Nodes (57): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+49 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m24-renderer-minor.test.ts"
Cohesion: 0.11
Nodes (19): AtmosphereBundle, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+11 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.10
Nodes (24): hashCoords(), HEX_RADIUS, TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock() (+16 more)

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
Cohesion: 0.09
Nodes (5): RTCPeerConnectionLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "AxialCoord"
Cohesion: 0.04
Nodes (9): HexGridMode, TerrainMeshBundle, WarbandRendererBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneHandle, WorldSceneOptions, ReachableTile (+1 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.13
Nodes (19): announceWinter(), applyWinterDisaster(), getWinterDisaster(), getWinterSeverity(), WINTER_CONSTANTS, winterPlan(), act(), advance() (+11 more)

### Community 45 - "PeerId"
Cohesion: 0.16
Nodes (9): buildStepResult(), computeTurnCommitHash(), P2PTurnSyncSession, validateMpRevealCommands(), P2PSecurityViolation, P2PStepResult, PeerId, StateHashAckMessage (+1 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "AxialCoord"
Cohesion: 0.08
Nodes (42): TerritorySeat, AxialCoord, HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), SQRT3, IPathfinder, PathResult (+34 more)

### Community 48 - "m8-procedural-gen.test.ts"
Cohesion: 0.26
Nodes (8): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, IMapGenerator, SEED_MATRIX, SeedMatrixCase

### Community 49 - "reducer.ts"
Cohesion: 0.06
Nodes (53): seasonalShare(), BatchConflictTracker, computeMonthlyProduction(), ACTIVE_TREATY_KINDS, ActiveTreatyKind, adjustDiplomaticTrust(), ALLIANCE_TRADE_BONUS_PCT, assertValidTurn() (+45 more)

### Community 50 - "GameState"
Cohesion: 0.09
Nodes (35): FoundSettlementProps, PendingRequest, applyReplayedOrders(), chooseVillageAction(), computeFactionStrengths(), createBatchShadow(), holdGarrison(), nearestSettlementDistanceBetween() (+27 more)

### Community 51 - "isLandPassable"
Cohesion: 0.19
Nodes (16): hexNeighbors(), isLandPassable(), reorganiseStepCost(), SEASONS, declareWar(), baseState(), besiegedState(), duel() (+8 more)

### Community 52 - "economy.ts"
Cohesion: 0.08
Nodes (42): RecruitGearSummary, PersonalityProfile, getValidConstructionCost(), Season, addResources(), assertSafeInt(), assertThrallCount(), BuildingKind (+34 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "botPlanner.ts"
Cohesion: 0.08
Nodes (53): BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), CONSTRUCTION_TRACKS, createBotTurnRng(), findNeighborDirection(), getDesiredCultFocus() (+45 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.13
Nodes (29): ambush_flags(), at(), base(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), distance_bp_from_cells(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+21 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.09
Nodes (51): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+43 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (42): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS (+34 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.09
Nodes (27): TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath (+19 more)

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
Cohesion: 0.11
Nodes (22): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), undoLastCommand(), advance(), apply() (+14 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (52): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+44 more)

### Community 65 - "DiplomacyModal.tsx"
Cohesion: 0.18
Nodes (15): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+7 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 67 - "vitest"
Cohesion: 0.06
Nodes (24): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, type (+16 more)

### Community 69 - "botWorker.ts"
Cohesion: 0.14
Nodes (10): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+2 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 73 - "deployment.ts"
Cohesion: 0.12
Nodes (24): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats (+16 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.10
Nodes (28): BattleModalProps, DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS, LAND_PRESETS, LandBattleContext, LiveSiegeBattleMeta (+20 more)

### Community 77 - "index.ts"
Cohesion: 0.04
Nodes (77): VisibilityEffect, VisibilityLabel, VisibilityTier, RENOWN_SOURCES, GAME_VERSION, SAVE_FORMAT_VERSION, CovertIntelSnapshot, CovertMissionSpec (+69 more)

### Community 78 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, build:wasm, dev, test, test:e2e, test:rust, typecheck (+1 more)

### Community 79 - "deployMemory.ts"
Cohesion: 0.23
Nodes (7): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing()

### Community 80 - "expeditions.ts"
Cohesion: 0.11
Nodes (30): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), pillageSettlement(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct() (+22 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (71): stateWithWarbandOnVillage(), formatCalendarLabel(), seasonIndexForMonth(), applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), createInitialState() (+63 more)

### Community 82 - "battleView.ts"
Cohesion: 0.11
Nodes (34): plain, terrains, ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), GLYPHS (+26 more)

### Community 83 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (68): isFaith(), isRealmName(), COORD_KEYS, decodeSaveFile(), DecodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes(), hasForbiddenKeys() (+60 more)

### Community 85 - "RawWasmExports"
Cohesion: 0.33
Nodes (3): allocAndWrite(), RawWasmExports, readFramedBytes()

### Community 86 - "RegimentArchetype"
Cohesion: 0.33
Nodes (6): RegimentArchetype, Archers, HirdWarriors, Huskarls, Scouts, Spearmen

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 89 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), VictoryProgressRow, VICTORY_PATH_LABELS (+2 more)

### Community 90 - "m24-renderer-minor.test.ts"
Cohesion: 0.11
Nodes (20): BIRD_ALTITUDE, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, coordOf(), field, hall() (+12 more)

### Community 91 - "marchDestinations.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.07
Nodes (58): AdvanceProtocolOutcome, CommittedTurnEntry, COORD_KEYS, FORBIDDEN_KEYS, GAME_COMMAND_ALLOWED_KEYS, hasForbiddenKeys(), hasOnlyAllowedKeys(), isKnownBuildingKind() (+50 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.06
Nodes (44): isValidPublicKeyJwk(), PeerPublicKeyJwk, PeerTransportEvents, ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly (+36 more)

### Community 94 - "mpController.ts"
Cohesion: 0.07
Nodes (46): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot (+38 more)

### Community 95 - "GameState"
Cohesion: 0.09
Nodes (34): TerritoryBorderEdge, DiplomacyModalProps, SettlementDrawerProps, BatchShadow, BotPersonalitySpec, isFaithRival(), isSameFaithCamp(), subtractCost() (+26 more)

### Community 96 - "reducer.ts"
Cohesion: 0.09
Nodes (49): canAcceptProposalNow(), canProposeTreatyNow(), populateFuturePreQueuedConflicts(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache (+41 more)

### Community 99 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "scaledMap.ts"
Cohesion: 0.11
Nodes (25): DeterministicMinHeap, TerrainType, createGrid(), MutableGrid, computeRoadSegments(), buildScaledMap(), buildVertexGraph(), centerOf() (+17 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "summaries.ts"
Cohesion: 0.08
Nodes (38): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoldCard(), HoldCardProps (+30 more)

### Community 108 - "m16-villages.test.ts"
Cohesion: 0.11
Nodes (17): besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor(), hird(), map (+9 more)

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.08
Nodes (41): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, minimapTileOwners() (+33 more)

### Community 111 - "voyages.ts"
Cohesion: 0.11
Nodes (22): computeSeasonalWarbandMaxMp(), assertWarbandCanSail(), beginVoyage(), computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome() (+14 more)

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.08
Nodes (31): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+23 more)

### Community 119 - "helpers.ts"
Cohesion: 0.05
Nodes (46): FOUNDING_CONSTANTS, @playwright/test, addLoopbackIceTwins(), NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openNewGameFromBand() (+38 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 924 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `turnReportLines.ts`, `combat/types.ts`, `worldScene.ts`, `createWarbandRenderer`, `m10-expeditions.test.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `SettlementDrawer.tsx`, `terrainMath.ts`, `devServer.ts`, `m11b-victory.test.ts`, `FirstTurnGuide.tsx`, `MapDefinition`, `m10-recruitment.test.ts`, `client/package.json`, `App.tsx`, `m24-renderer-minor.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `AxialCoord`, `m8-procedural-gen.test.ts`, `GameState`, `isLandPassable`, `economy.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `DiplomacyModal.tsx`, `m22-field-attack.test.ts`, `deployment.ts`, `index.ts`, `deployMemory.ts`, `createInitialState`, `battleView.ts`, `m17-truce.test.ts`, `saveCodec.ts`, `m11b-victory-ui.test.ts`, `m24-renderer-minor.test.ts`, `marchDestinations.ts`, `mpController.ts`, `worker.test.ts`, `summaries.ts`, `m16-villages.test.ts`, `warbandRenderer.ts`, `m9-p2p-sync.test.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10483870967741936 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `GameState` to `minimap.ts`, `turnReportLines.ts`, `worldScene.ts`, `m10-expeditions.test.ts`, `proceduralGen.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `P2PTurnSyncSession`, `SettlementDrawer.tsx`, `terrainMath.ts`, `m11b-victory.test.ts`, `FirstTurnGuide.tsx`, `MapDefinition`, `m10-recruitment.test.ts`, `App.tsx`, `m24-renderer-minor.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `PeerId`, `AxialCoord`, `m8-procedural-gen.test.ts`, `isLandPassable`, `economy.ts`, `botPlanner.ts`, `MapEditorModal.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `vitest`, `botWorker.ts`, `index.ts`, `expeditions.ts`, `createInitialState`, `m17-truce.test.ts`, `saveCodec.ts`, `m11b-victory-ui.test.ts`, `m24-renderer-minor.test.ts`, `turnSync.ts`, `GameState`, `reducer.ts`, `m16-villages.test.ts`, `warbandRenderer.ts`, `m9-p2p-sync.test.ts`, `helpers.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `SimRegiment` be split into smaller, more focused modules?**
  _Cohesion score 0.1411764705882353 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `App.tsx`, `minimap.ts`, `turnReportLines.ts`, `DiplomacyModal.tsx`, `GameSetupScreen.tsx`, `ProgressionModal.tsx`, `client/package.json`, `summaries.ts`, `villages.ts`, `BattleModal.tsx`, `m6-religion-dilemmas.test.ts`, `SettlementDrawer.tsx`, `battleView.ts`, `m11b-victory-ui.test.ts`, `TopBand.tsx`, `FirstTurnGuide.tsx`, `mpController.ts`, `MapEditorModal.tsx`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._