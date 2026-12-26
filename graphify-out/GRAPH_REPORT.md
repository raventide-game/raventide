# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 310 files · ~679,316 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3590 nodes · 11937 edges · 121 communities (112 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 292 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c0706276`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- App.tsx
- combat/types.ts
- worldScene.ts
- saveCodec.ts
- BattleBoard.tsx
- WebRTC Mesh Transport
- warbands.ts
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
- pathfinder.ts
- TerrainKind
- FirstTurnGuide.tsx
- m8-maps-suite.test.ts
- types.rs
- applyTurnBatch
- client/package.json
- App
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
- warbands.ts
- icons.tsx
- reducer.ts
- GameState
- isLandPassable
- botPlanner.ts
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
- DiplomacyModal.tsx
- m14-unit-unlocks.test.ts
- package.json
- FakeElement
- BotWorkerClient
- PeerId
- compilerOptions
- BroadcastChannelLike
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- m5-progression-xp.test.ts
- MapDefinition
- deployMemory.ts
- expeditions.ts
- HexMap
- battleView.ts
- m11-income-projection.test.ts
- isValidGameState
- determinism.test.ts
- .createManualOffer
- relay/tsconfig.json
- covert.ts
- m11b-victory-ui.test.ts
- m24-renderer-minor.test.ts
- marchDestinations.ts
- turnSync.ts
- webrtcMesh.ts
- mpController.ts
- GameState
- reducer.ts
- winter.ts
- check-relay.mjs
- worker.test.ts
- worker.ts
- FakeWebSocket
- scaledMap.ts
- .encodeOutgoingFrames
- DeterministicMinHeap
- mod.rs
- summaries.ts
- m18-huge-and-europe.test.ts
- m16-villages.test.ts
- warbandLayout.ts
- AtmosphereBundle
- voyages.ts
- build-wasm.mjs
- m14-seat-symmetry.test.ts
- visibility.ts
- settlementOverlay.ts
- m9-p2p-sync.test.ts
- m14-voyages.test.ts
- helpers.ts
- m13.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 141 edges
2. `createInitialState()` - 120 edges
3. `GameState` - 119 edges
4. `vitest` - 112 edges
5. `applyTurnBatch()` - 109 edges
6. `P2PTurnSyncSession` - 97 edges
7. `FactionId` - 83 edges
8. `AxialCoord` - 79 edges
9. `App()` - 77 edges
10. `executeCommandInPlace()` - 76 edges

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

## Communities (121 total, 9 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.15
Nodes (16): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTileOwners() (+8 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (7): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, TurnReport()

### Community 3 - "combat/types.ts"
Cohesion: 0.09
Nodes (28): BoardMarker, visibleBoardUnits(), BATTLE_DOCTRINES, BattleWinner, CombatRegimentInput, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS (+20 more)

### Community 4 - "worldScene.ts"
Cohesion: 0.08
Nodes (28): cameraDistanceLimits(), menuPanOffset(), createRoads(), DIRT, LANES, RoadsBundle, cycleHexGridMode(), TerrainField (+20 more)

### Community 5 - "saveCodec.ts"
Cohesion: 0.09
Nodes (26): isFaith(), isRealmName(), TurnHashChainEntry, COORD_KEYS, DecodedSaveFile, DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+18 more)

### Community 6 - "BattleBoard.tsx"
Cohesion: 0.21
Nodes (16): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), GLYPHS, Scenery(), SCENERY_PATHS (+8 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.13
Nodes (3): PeerTransportEvents, signSignalEnvelope(), WebRtcMeshTransport

### Community 8 - "warbands.ts"
Cohesion: 0.12
Nodes (26): assertPositiveHexRadius(), compareAxial(), HEX_DIRECTIONS, HexDirection, hexRing(), hexSpiral(), MAX_ABS_COORD, SQRT3 (+18 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.10
Nodes (46): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+38 more)

### Community 10 - "classicTwinFjords.ts"
Cohesion: 0.21
Nodes (11): buildTwinFjordsMap(), charToTerrain(), CLASSIC_TWIN_FJORDS_MAP, LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial(), RIVER_OFFSET_PAIRS, SETTLEMENT_METADATA (+3 more)

### Community 11 - "villages.ts"
Cohesion: 0.10
Nodes (39): map, stateWithWarbandOnVillage(), ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions(), VillageActionsProps, formatVillageFaith() (+31 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.08
Nodes (41): TurnEvent, applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_MIN_GAP_TURNS, DILEMMA_TRIGGER_CHANCE_PCT, DISCOVERY_REVEAL_RADIUS, queueDilemma() (+33 more)

### Community 13 - "progression.ts"
Cohesion: 0.05
Nodes (96): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+88 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.14
Nodes (13): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), electCoordinatorExcluding(), electLowestPeerId(), majorityOf(), P2PTurnSyncSession (+5 more)

### Community 15 - "SettlementDrawer.tsx"
Cohesion: 0.06
Nodes (56): render(), settlement(), TREASURY, RESOURCES, after, before, flat, BuildingTileProps (+48 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.09
Nodes (27): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+19 more)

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

### Community 25 - "pathfinder.ts"
Cohesion: 0.23
Nodes (8): IPathfinder, MAX_PATH_COST, TsPathfinder, isTileValidForMode(), MIN_STEP_COST, MovementMode, roadStepCost(), reachable()

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 28 - "m8-maps-suite.test.ts"
Cohesion: 0.22
Nodes (7): NORTH_SEA_RIM_MAP, MAP_SIZE_PRESETS, listBuiltinMaps(), RIVERS_OF_THE_RUS_MAP, HERE, MAPS_DATA_DIR, utf8Decoder

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "applyTurnBatch"
Cohesion: 0.07
Nodes (33): computeFactionVisibility(), applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf() (+25 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (24): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+16 more)

### Community 32 - "App"
Cohesion: 0.09
Nodes (20): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+12 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m24-renderer-minor.test.ts"
Cohesion: 0.14
Nodes (19): BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01(), MAX_SMOKE_SOURCES (+11 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.14
Nodes (21): hashCoords(), TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock(), buildMultiTierPineFoliage() (+13 more)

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
Nodes (6): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneHandle, WorldSceneOptions

### Community 44 - "m17-content.test.ts"
Cohesion: 0.17
Nodes (13): act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor(), inWinter() (+5 more)

### Community 45 - "PeerId"
Cohesion: 0.14
Nodes (11): LobbyPeerEntry, buildStepResult(), CommittedTurnEntry, computeTurnCommitHash(), electCoordinator(), validateMpRevealCommands(), P2PStepResult, PeerId (+3 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "warbands.ts"
Cohesion: 0.21
Nodes (14): computeStepCost(), findAdjacentSpawnTile(), findNeighborDirection(), getWarbandMovementMode(), isWarbandStealthed(), MAX_REGIMENTS_PER_WARBAND, Regiment, REGIMENT_SPECS (+6 more)

### Community 48 - "icons.tsx"
Cohesion: 0.12
Nodes (20): ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile(), COST_ORDER, CostIcons() (+12 more)

### Community 49 - "reducer.ts"
Cohesion: 0.04
Nodes (81): PathResult, VisibilityEffect, VISIBILITY_FOG, VISIBILITY_UNEXPLORED, VisibilityLabel, VisibilityTier, visibilityTierLabel(), StartBalanceEntry (+73 more)

### Community 50 - "GameState"
Cohesion: 0.11
Nodes (32): FoundSettlementProps, BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner (+24 more)

### Community 51 - "isLandPassable"
Cohesion: 0.16
Nodes (23): hexNeighbors(), isLandPassable(), reorganiseStepCost(), declareWar(), freeNeighbor(), baseState(), besiegedState(), duel() (+15 more)

### Community 52 - "botPlanner.ts"
Cohesion: 0.07
Nodes (34): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+26 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.13
Nodes (31): createBotTurnRng(), withDefaultOrders(), hashString32(), SEASON_MODIFIERS, SiegeYieldModifier, computeFactionCaptureRenownBonus(), computeFactionSiegeRamBonus(), computeFactionWarbandMpBonus() (+23 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.12
Nodes (42): village, ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES (+34 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.10
Nodes (24): minimapWarbandMarkers(), render(), TopBandProps, ZERO, ZERO_DELTAS, hexMap, state, computeTooltipShift() (+16 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.06
Nodes (31): NavalBattleInput, computeStateHash(), decodeSaveFile(), encodeSaveFile(), CustomThing, engineRoot, wasmPath, hashOf() (+23 more)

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
Nodes (27): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+19 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (45): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+37 more)

### Community 65 - "DiplomacyModal.tsx"
Cohesion: 0.08
Nodes (40): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, DIPLOMACY_TABS, DiplomacyModal() (+32 more)

### Community 66 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 67 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 73 - "deployment.ts"
Cohesion: 0.10
Nodes (24): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats (+16 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.07
Nodes (10): DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS, LAND_PRESETS, LandBattleContext, LiveSiegeBattleMeta, NAVAL_TACTIC_LABELS (+2 more)

### Community 77 - "m5-progression-xp.test.ts"
Cohesion: 0.06
Nodes (39): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), buildRegimentStats(), buildRegimentTrait() (+31 more)

### Community 78 - "MapDefinition"
Cohesion: 0.23
Nodes (9): HEX_RADIUS, hexEdgeDistance(), raycastTerrain(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertHexDirection(), axialToWorld() (+1 more)

### Community 79 - "deployMemory.ts"
Cohesion: 0.24
Nodes (6): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone()

### Community 80 - "expeditions.ts"
Cohesion: 0.07
Nodes (45): hasUnchartedSea(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), EXPEDITION_RANGE_BY_SHIP, EXPLORE_OUTCOME_WEIGHTS (+37 more)

### Community 81 - "HexMap"
Cohesion: 0.04
Nodes (68): base, HexMap, TWIN_FJORDS_MAP, formatCalendarLabel(), createInitialState(), makeStartingRegiment(), resolveMap(), SEASONS (+60 more)

### Community 82 - "battleView.ts"
Cohesion: 0.10
Nodes (18): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), unpinned(), battleHeadline() (+10 more)

### Community 83 - "m11-income-projection.test.ts"
Cohesion: 0.15
Nodes (6): map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY

### Community 84 - "isValidGameState"
Cohesion: 0.26
Nodes (24): hasOnlyAllowedKeys(), isNonEmptyString(), isPlainObject(), isSafeInt(), isValidActiveConstruction(), isValidBuildingEntry(), isValidCommander(), isValidConstructions() (+16 more)

### Community 85 - "determinism.test.ts"
Cohesion: 0.14
Nodes (10): NavalBattleResult, ISimEngine, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES, allocAndWrite(), RawWasmExports, readFramedBytes() (+2 more)

### Community 86 - ".createManualOffer"
Cohesion: 0.19
Nodes (4): generateSessionNonce(), PeerSigningIdentity, RTCPeerConnectionLike, serializeDescription()

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "covert.ts"
Cohesion: 0.15
Nodes (20): compareCovertCooldowns(), COOLDOWN_KEYS, COVERT_COOLDOWN_TURNS, COVERT_MISSIONS, CovertIntelSnapshot, CovertMissionSpec, CovertOutcome, GATE_SABOTAGE_DURATION_TURNS (+12 more)

### Community 89 - "m11b-victory-ui.test.ts"
Cohesion: 0.19
Nodes (11): rowLabels(), TopBandProps, VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+3 more)

### Community 90 - "m24-renderer-minor.test.ts"
Cohesion: 0.07
Nodes (20): BIRD_ALTITUDE, MENU_PAN_REACH, MinimapBundle, FOG_WOBBLE, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle (+12 more)

### Community 91 - "marchDestinations.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.06
Nodes (69): canonicalStringify(), canonicalStringifyInternal(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder, getBuiltinMap() (+61 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (44): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes() (+36 more)

### Community 94 - "mpController.ts"
Cohesion: 0.07
Nodes (44): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions (+36 more)

### Community 95 - "GameState"
Cohesion: 0.08
Nodes (46): BattleModalProps, DilemmaModalProps, DiplomacyModalProps, ReligionModalProps, SettlementDrawerProps, BatchShadow, isFaithRival(), isSameFaithCamp() (+38 more)

### Community 96 - "reducer.ts"
Cohesion: 0.07
Nodes (61): canAcceptProposalNow(), canProposeTreatyNow(), populateFuturePreQueuedConflicts(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache (+53 more)

### Community 97 - "winter.ts"
Cohesion: 0.20
Nodes (14): MONTH_PHASE_LABELS, MONTHS_PER_SEASON, seasonIndexForMonth(), announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity() (+6 more)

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
Cohesion: 0.08
Nodes (32): ProceduralPreview, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_ROWS, StartBalanceReport, BUILTIN_MAPS, utf8Encoder, RIVERS_OF_THE_RUS_ROWS (+24 more)

### Community 104 - "DeterministicMinHeap"
Cohesion: 0.40
Nodes (3): DeterministicMinHeap, computeRoadSegments(), traceRiver()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "summaries.ts"
Cohesion: 0.14
Nodes (20): HoverCard(), HoverCardProps, buildSettlementSummary(), buildWarbandSummary(), describeConstruction(), describeWarbandStatus(), EXPEDITION_LABEL, QueueLine (+12 more)

### Community 107 - "m18-huge-and-europe.test.ts"
Cohesion: 0.24
Nodes (8): MAX_MAP_JSON_BYTES, MAX_FAITH_HOLDS, MAX_MAP_TILES, regrowVillages(), christianMap, hold(), inBritishIsles(), offsetOf()

### Community 108 - "m16-villages.test.ts"
Cohesion: 0.11
Nodes (16): evaluateVictory(), getFoundingSiteBlock(), VILLAGE_CONSTANTS, ALL_ON, base, evaluate(), twinFjords, besideVillage() (+8 more)

### Community 109 - "warbandLayout.ts"
Cohesion: 0.06
Nodes (41): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+33 more)

### Community 111 - "voyages.ts"
Cohesion: 0.10
Nodes (22): assertWarbandCanSail(), beginVoyage(), computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), Voyage (+14 more)

### Community 112 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 113 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 115 - "visibility.ts"
Cohesion: 0.15
Nodes (10): hexDistanceCoords(), hasLineOfSight(), isNudgedLineClear(), IVisibilityEngine, ObserverSpec, roundIntDiv(), TsVisibilityEngine, SplitMix64 (+2 more)

### Community 116 - "settlementOverlay.ts"
Cohesion: 0.08
Nodes (26): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), isSettlementNameplateVisible() (+18 more)

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.12
Nodes (11): GENESIS_HASH, MAX_MP_PLAYERS, MP_PROTOCOL_VERSION, ReconnectRequestMessage, BUILDING_SPECS, engineRoot, make4PeerSessions(), make4PeerSlots() (+3 more)

### Community 118 - "m14-voyages.test.ts"
Cohesion: 0.19
Nodes (13): UnlockedShipClass, VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile() (+5 more)

### Community 119 - "helpers.ts"
Cohesion: 0.05
Nodes (47): FOUNDING_CONSTANTS, @playwright/test, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand() (+39 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1072 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `HexMap` to `minimap.ts`, `combat/types.ts`, `worldScene.ts`, `warbands.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `SettlementDrawer.tsx`, `devServer.ts`, `FirstTurnGuide.tsx`, `m8-maps-suite.test.ts`, `applyTurnBatch`, `client/package.json`, `App`, `m24-renderer-minor.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `warbands.ts`, `icons.tsx`, `isLandPassable`, `botPlanner.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `DiplomacyModal.tsx`, `m14-unit-unlocks.test.ts`, `package.json`, `deployment.ts`, `m5-progression-xp.test.ts`, `MapDefinition`, `deployMemory.ts`, `expeditions.ts`, `battleView.ts`, `m11-income-projection.test.ts`, `m24-renderer-minor.test.ts`, `marchDestinations.ts`, `turnSync.ts`, `mpController.ts`, `worker.test.ts`, `scaledMap.ts`, `m18-huge-and-europe.test.ts`, `m16-villages.test.ts`, `warbandLayout.ts`, `m14-seat-symmetry.test.ts`, `visibility.ts`, `settlementOverlay.ts`, `m9-p2p-sync.test.ts`, `m14-voyages.test.ts`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.019230769230769232 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `saveCodec.ts`, `PeerId`, `scaledMap.ts`, `PeerId`, `HexMap`, `reducer.ts`, `GameState`, `m9-p2p-sync.test.ts`, `turnSync.ts`, `mpController.ts`, `GameState`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `combat/types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08602150537634409 - nodes in this community are weakly interconnected._
- **Why does `AxialCoord` connect `GameState` to `worldScene.ts`, `saveCodec.ts`, `warbands.ts`, `classicTwinFjords.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `terrainMath.ts`, `pathfinder.ts`, `m17-content.test.ts`, `warbands.ts`, `reducer.ts`, `isLandPassable`, `botPlanner.ts`, `siege.ts`, `MapEditorModal.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `expeditions.ts`, `HexMap`, `marchDestinations.ts`, `GameState`, `reducer.ts`, `m16-villages.test.ts`, `warbandLayout.ts`, `visibility.ts`, `settlementOverlay.ts`, `m14-voyages.test.ts`, `helpers.ts`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `worldScene.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0783673469387755 - nodes in this community are weakly interconnected._