# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 309 files · ~678,715 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3557 nodes · 11883 edges · 122 communities (111 shown, 11 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 294 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f5307ed5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- App.tsx
- combat/types.ts
- worldScene.ts
- isValidGameState
- BattleBoard.tsx
- WebRTC Mesh Transport
- scaledMap.ts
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
- createInitialState
- TerrainKind
- ui-polish.test.ts
- MapDefinition
- types.rs
- VillageActions.tsx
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
- hexDistance
- vitest
- terrainPatterns.ts
- economy.ts
- DiplomacyModal.tsx
- reducer.ts
- HexMap
- isLandPassable
- m5-progression-xp.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m9-p2p-sync.test.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- TWIN_FJORDS_MAP
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- GameCommand
- GameSetupScreen.tsx
- modalShared.ts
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
- summaries.ts
- classicTwinFjords.ts
- deployMemory.ts
- expeditions.ts
- reducer.ts
- battleView.ts
- m11-income-projection.test.ts
- applyCommand
- determinism.test.ts
- .createManualOffer
- relay/tsconfig.json
- .processStateHashAck
- m11b-victory-ui.test.ts
- villageMarkers.ts
- marchDestinations.ts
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
- HoverCard.tsx
- m14-thralls-feasts.test.ts
- mapThumbnail.ts
- warbandLayout.ts
- m16-villages.test.ts
- m14-voyages.test.ts
- villages.spec.ts
- m12-roads.spec.ts
- r9-ui.spec.ts
- granary-overflow.test.ts
- settlementOverlay.ts
- worker.test.ts
- m12-audio.spec.ts
- r7-layout.spec.ts
- m13.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 142 edges
2. `createInitialState()` - 120 edges
3. `GameState` - 119 edges
4. `vitest` - 111 edges
5. `applyTurnBatch()` - 109 edges
6. `P2PTurnSyncSession` - 97 edges
7. `FactionId` - 86 edges
8. `AxialCoord` - 81 edges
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

## Communities (122 total, 11 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.16
Nodes (17): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTileOwners() (+9 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (7): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, TurnReport()

### Community 3 - "combat/types.ts"
Cohesion: 0.09
Nodes (27): BoardMarker, visibleBoardUnits(), BATTLE_DOCTRINES, BattleWinner, CombatRegimentInput, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS (+19 more)

### Community 4 - "worldScene.ts"
Cohesion: 0.09
Nodes (20): cameraDistanceLimits(), createRoads(), DIRT, LANES, RoadsBundle, TerrainField, WATER_LEVEL, createTerrainMesh() (+12 more)

### Community 5 - "isValidGameState"
Cohesion: 0.05
Nodes (76): NavalBattleResult, isFaith(), isRealmName(), ISimEngine, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions (+68 more)

### Community 6 - "BattleBoard.tsx"
Cohesion: 0.21
Nodes (16): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), GLYPHS, Scenery(), SCENERY_PATHS (+8 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.13
Nodes (6): sanitizeRoomCode(), canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), decodeBytesBase64(), serializeDescription(), WebRtcMeshTransport

### Community 8 - "scaledMap.ts"
Cohesion: 0.11
Nodes (21): DeterministicMinHeap, computeRoadSegments(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf(), mirrorEast() (+13 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.11
Nodes (44): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+36 more)

### Community 10 - "AxialCoord"
Cohesion: 0.07
Nodes (48): HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), hexRing(), hexSpiral(), MAX_ABS_COORD, SQRT3, MAX_PATH_COST (+40 more)

### Community 11 - "villages.ts"
Cohesion: 0.06
Nodes (49): createBotTurnRng(), PrngState, SplitMix64, createStartingSettlement(), applyRegimentLosses(), assertWarbandCanSail(), coastal(), collectTribute() (+41 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.07
Nodes (45): applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_MIN_GAP_TURNS, DILEMMA_TRIGGER_CHANCE_PCT, dilemmaTurnsRemaining(), DISCOVERY_REVEAL_RADIUS, queueDilemma() (+37 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (81): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+73 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.12
Nodes (15): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding() (+7 more)

### Community 15 - "botPlanner.ts"
Cohesion: 0.09
Nodes (36): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+28 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.07
Nodes (29): AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1 (+21 more)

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

### Community 25 - "createInitialState"
Cohesion: 0.08
Nodes (26): createInitialState(), makeStartingRegiment(), declaresWarOnTurn(), map, game(), map, game(), map (+18 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "ui-polish.test.ts"
Cohesion: 0.12
Nodes (20): minimapWarbandMarkers(), start, hexMap, state, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps (+12 more)

### Community 28 - "MapDefinition"
Cohesion: 0.08
Nodes (30): ProceduralPreview, MapEditorModalProps, compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS (+22 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "VillageActions.tsx"
Cohesion: 0.12
Nodes (18): village, map, stateWithWarbandOnVillage(), village, SIZE_LABELS, ACTION_LABEL, ACTIONS, FoundSettlementControl() (+10 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (24): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+16 more)

### Community 32 - "App"
Cohesion: 0.09
Nodes (28): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+20 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m24-renderer-minor.test.ts"
Cohesion: 0.10
Nodes (29): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+21 more)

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
Nodes (6): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneHandle, WorldSceneOptions

### Community 44 - "hexDistance"
Cohesion: 0.06
Nodes (36): nearestSettlementDistanceBetween(), hexDistance(), MONTH_PHASE_LABELS, MONTHS_PER_SEASON, seasonIndexForMonth(), getFoundingSiteBlock(), VillageInteraction, announceWinter() (+28 more)

### Community 45 - "vitest"
Cohesion: 0.09
Nodes (18): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, serializeMapJson(), IMapGenerator, maps (+10 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "economy.ts"
Cohesion: 0.05
Nodes (79): render(), settlement(), TREASURY, after, before, ChainArrow(), CONSTRUCTION_TRACKS, formatSigned() (+71 more)

### Community 48 - "DiplomacyModal.tsx"
Cohesion: 0.20
Nodes (14): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+6 more)

### Community 49 - "reducer.ts"
Cohesion: 0.06
Nodes (76): canAcceptProposalNow(), canProposeTreatyNow(), BatchConflictTracker, RENOWN_SOURCES, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById (+68 more)

### Community 50 - "HexMap"
Cohesion: 0.10
Nodes (29): FoundSettlementProps, VillageActionsProps, PendingRequest, TsBotPlanner, AxialCoord, axialEquals(), IPathfinder, TsPathfinder (+21 more)

### Community 51 - "isLandPassable"
Cohesion: 0.10
Nodes (29): hexNeighbors(), isLandPassable(), reorganiseStepCost(), findAdjacentSpawnTile(), hird(), baseState(), besiegedState(), duel() (+21 more)

### Community 52 - "m5-progression-xp.test.ts"
Cohesion: 0.09
Nodes (28): GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, computeWorkshopMasteryBonusPct(), computeWorkshopMasteryRank(), MAX_WORKSHOP_MASTERY_XP, RankSpec, TRAINING_GAIN_FIELD_DRILL (+20 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m9-p2p-sync.test.ts"
Cohesion: 0.08
Nodes (32): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+24 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.16
Nodes (36): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+28 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (37): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS (+29 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.15
Nodes (17): TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath (+9 more)

### Community 60 - "relay/package.json"
Cohesion: 0.18
Nodes (10): license, name, private, scripts, build, check, dev, typecheck (+2 more)

### Community 61 - "Engine Package Config"
Cohesion: 0.17
Nodes (11): exports, license, main, name, private, scripts, build, typecheck (+3 more)

### Community 62 - "Node Test Environment Types"
Cohesion: 0.18
Nodes (5): Hash, node:crypto, node:fs, node:path, node:url

### Community 63 - "GameCommand"
Cohesion: 0.08
Nodes (34): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+26 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.09
Nodes (37): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput, GameSetupResult, HUMAN_FACTION_ID (+29 more)

### Community 65 - "modalShared.ts"
Cohesion: 0.16
Nodes (18): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, CAMERA_BLOCKED_KEYS, CLIMATE_LABELS (+10 more)

### Community 66 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 67 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 70 - "PeerId"
Cohesion: 0.11
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), hasWebCryptoSubtle(), MultiplayerController, sanitizePlayerName(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 73 - "deployment.ts"
Cohesion: 0.14
Nodes (21): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats (+13 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.15
Nodes (17): applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS (+9 more)

### Community 77 - "summaries.ts"
Cohesion: 0.08
Nodes (30): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), describeRecruitGear(), RecruitGearSummary (+22 more)

### Community 78 - "classicTwinFjords.ts"
Cohesion: 0.12
Nodes (25): computeRiverEdgePolylines(), hexEdgeDistance(), raycastTerrain(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertHexDirection(), assertPositiveHexRadius() (+17 more)

### Community 79 - "deployMemory.ts"
Cohesion: 0.23
Nodes (7): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing()

### Community 80 - "expeditions.ts"
Cohesion: 0.07
Nodes (42): hasUnchartedSea(), computePillageBaseLoot(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), EXPEDITION_RANGE_BY_SHIP (+34 more)

### Community 81 - "reducer.ts"
Cohesion: 0.04
Nodes (81): BuildingTileProps, formatCalendarLabel(), monthInSeasonFor(), MONTHS_PER_YEAR, applyCommand(), applyTurnBatch(), assertCanReorganise(), assertSafeInt() (+73 more)

### Community 82 - "battleView.ts"
Cohesion: 0.11
Nodes (11): plain, terrains, concealHidden(), lineGap(), OutcomePreview, outcomePreview(), SceneryContext, sceneryFor() (+3 more)

### Community 83 - "m11-income-projection.test.ts"
Cohesion: 0.10
Nodes (6): map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY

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
Cohesion: 0.37
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 89 - "m11b-victory-ui.test.ts"
Cohesion: 0.21
Nodes (11): base, rowLabels(), TopBandProps, VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText() (+3 more)

### Community 90 - "villageMarkers.ts"
Cohesion: 0.12
Nodes (9): MinimapBundle, createVillageMarkers(), HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, FactionPalette, isVillageRaided() (+1 more)

### Community 91 - "marchDestinations.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.07
Nodes (56): AdvanceProtocolOutcome, CommittedTurnEntry, COORD_KEYS, FORBIDDEN_KEYS, GAME_COMMAND_ALLOWED_KEYS, hasForbiddenKeys(), hasOnlyAllowedKeys(), isKnownBuildingKind() (+48 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (41): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, PeerTransportEvents, ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, ChunkAssembly, ChunkFrame (+33 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.07
Nodes (44): FORBIDDEN_NAMES, JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder, textEncoder (+36 more)

### Community 95 - "FactionId"
Cohesion: 0.05
Nodes (61): TerritorySeat, BattleModalProps, DilemmaModalProps, DiplomacyModalProps, ProgressionModalProps, ReligionModalProps, SettlementDrawerProps, BatchShadow (+53 more)

### Community 96 - "siege.ts"
Cohesion: 0.17
Nodes (29): hashString32(), isHostileActionBlockedByTreaty(), computeSeasonalWarbandMaxMp(), placeRecruitedRegiment(), computeFactionWarbandMpBonus(), addFactionRenown(), applyOutcomesToWarband(), applySiegeAssaultOutcome() (+21 more)

### Community 97 - "helpers.ts"
Cohesion: 0.08
Nodes (29): @playwright/test, NORTH_SEA_RIM_LABEL, openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, showCameraControls() (+21 more)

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
Cohesion: 0.16
Nodes (15): RESOURCES, flat, buildNextHint(), buildTurnReportLines(), buildVoyageLines(), formatRenownGain(), formatTurnsLeft(), LOCAL_ONLY_KINDS (+7 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "HoverCard.tsx"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 107 - "m14-thralls-feasts.test.ts"
Cohesion: 0.25
Nodes (6): advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 108 - "mapThumbnail.ts"
Cohesion: 0.53
Nodes (4): minimapTerrainColor(), centre(), MapThumbnail, mapThumbnail()

### Community 109 - "warbandLayout.ts"
Cohesion: 0.08
Nodes (29): MOVE_STEP_MS, pathAnimationDurationMs(), PathPoint, PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind (+21 more)

### Community 110 - "m16-villages.test.ts"
Cohesion: 0.18
Nodes (11): MP_PROTOCOL_VERSION, FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), map (+3 more)

### Community 111 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 112 - "villages.spec.ts"
Cohesion: 0.53
Nodes (4): villageApproachTile(), listVillages(), marchHirdNextToNearestVillage(), nearestVillage()

### Community 113 - "m12-roads.spec.ts"
Cohesion: 0.33
Nodes (3): DebugWindow, findRoadTile(), RoadsDebug

### Community 114 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 115 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 116 - "settlementOverlay.ts"
Cohesion: 0.07
Nodes (33): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, createSettlementOverlay() (+25 more)

### Community 117 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1050 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `combat/types.ts`, `worldScene.ts`, `AxialCoord`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `terrainMath.ts`, `devServer.ts`, `createInitialState`, `ui-polish.test.ts`, `MapDefinition`, `VillageActions.tsx`, `client/package.json`, `App`, `m24-renderer-minor.test.ts`, `hexDistance`, `economy.ts`, `DiplomacyModal.tsx`, `HexMap`, `isLandPassable`, `m5-progression-xp.test.ts`, `m9-p2p-sync.test.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `GameCommand`, `GameSetupScreen.tsx`, `modalShared.ts`, `m14-unit-unlocks.test.ts`, `package.json`, `summaries.ts`, `classicTwinFjords.ts`, `deployMemory.ts`, `expeditions.ts`, `reducer.ts`, `battleView.ts`, `m11-income-projection.test.ts`, `applyCommand`, `determinism.test.ts`, `m11b-victory-ui.test.ts`, `marchDestinations.ts`, `webrtcMesh.test.ts`, `FactionId`, `turnReportLines.ts`, `m14-thralls-feasts.test.ts`, `warbandLayout.ts`, `m16-villages.test.ts`, `m14-voyages.test.ts`, `granary-overflow.test.ts`, `settlementOverlay.ts`, `worker.test.ts`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.01818181818181818 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `PeerId`, `MapDefinition`, `reducer.ts`, `HexMap`, `m9-p2p-sync.test.ts`, `.processStateHashAck`, `turnSync.ts`, `webrtcMesh.test.ts`, `FactionId`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `combat/types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0896551724137931 - nodes in this community are weakly interconnected._
- **Why does `WorldSceneHandle` connect `AxialCoord` to `App.tsx`, `worldScene.ts`, `villageMarkers.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `worldScene.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09309309309309309 - nodes in this community are weakly interconnected._