# Graph Report - raventide  (2026-12-25)

## Corpus Check
- 295 files · ~667,174 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3422 nodes · 11480 edges · 119 communities (112 shown, 7 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 291 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d8fa2223`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- simWasmBridge.ts
- App
- m17-content.test.ts
- isValidGameState
- saveCodec.ts
- WebRTC Mesh Transport
- App.tsx
- proceduralGen.ts
- GameState
- villages.ts
- diplomacy.ts
- progression.ts
- P2PTurnSyncSession
- m5-progression-xp.test.ts
- terrainMath.ts
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- warbandRenderer.ts
- TerrainKind
- scaledMap.ts
- economy.ts
- types.rs
- helpers.ts
- client/package.json
- TWIN_FJORDS_MAP
- compilerOptions
- summaries.ts
- tsconfig.typecheck.json
- node-env.d.ts
- worldProps.ts
- client/package.json
- worker.ts
- tsconfig.test.json
- CI Build Workflow
- WebRTC Test Doubles
- AxialCoord
- m6-religion-dilemmas.test.ts
- board.ts
- terrainPatterns.ts
- hexDistance
- compareCodeUnits
- turnReportLines.ts
- m14-seat-symmetry.test.ts
- m22-field-attack.test.ts
- covert.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- marchPlanning.ts
- simulate_land_battle
- MapEditorModal.tsx
- DiplomacyModal.tsx
- m12-roads.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- HexMap
- state/types.ts
- scripts
- m12-settlement-overlay.test.ts
- resourceDelta.ts
- PeerId
- compilerOptions
- BattleBoard.tsx
- warbandLayout.ts
- Sim WASM Crate
- BattleModal.tsx
- villageView.ts
- deployMemory.ts
- worker.test.ts
- expeditions.ts
- createInitialState
- combat/types.ts
- MapDefinition
- botPlanner.ts
- deployment.ts
- .acceptManualOffer
- relay/tsconfig.json
- applyTurnBatch
- TopBand.tsx
- m14-unit-unlocks.test.ts
- villages.spec.ts
- turnSync.ts
- webrtcMesh.ts
- webrtcMesh.test.ts
- m14-voyages.test.ts
- BroadcastChannelLike
- m10-recruitment.test.ts
- check-relay.mjs
- worldScene.ts
- worker.ts
- FakeWebSocket
- m12-roads.spec.ts
- m14-thralls-feasts.test.ts
- .connect
- mod.rs
- m11b-victory-ui.test.ts
- m9-sync-perf.test.ts
- coords.ts
- BotWorkerClient
- m9-p2p-sync.test.ts
- DeterministicMinHeap
- FirstTurnGuide.tsx
- m22-balance.test.ts
- .verifyAndDispatchSignal
- r9-ui.spec.ts
- SettlementOverlayBundle
- siege.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 143 edges
2. `createInitialState()` - 120 edges
3. `GameState` - 118 edges
4. `applyTurnBatch()` - 109 edges
5. `vitest` - 106 edges
6. `P2PTurnSyncSession` - 97 edges
7. `AxialCoord` - 94 edges
8. `FactionId` - 89 edges
9. `executeCommandInPlace()` - 76 edges
10. `WebRtcMeshTransport` - 73 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `stageRefugeeSave()` --calls--> `createInitialState()`  [EXTRACTED]
  tests/e2e/r7-dilemma.spec.ts → packages/engine/src/state/reducer.ts

## Import Cycles
- None detected.

## Communities (119 total, 7 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.13
Nodes (20): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MinimapBundle, MinimapExtent, minimapTerrainColor(), minimapToWorld() (+12 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "simWasmBridge.ts"
Cohesion: 0.15
Nodes (8): ISimEngine, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, allocAndWrite(), RawWasmExports, readFramedBytes(), utf8Decoder, utf8Encoder

### Community 3 - "App"
Cohesion: 0.09
Nodes (23): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), isCoordExplored(), readCameraControlsVisible(), undoLabel() (+15 more)

### Community 4 - "m17-content.test.ts"
Cohesion: 0.11
Nodes (25): MP_PROTOCOL_VERSION, announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity(), isSeaIced(), WINTER_CONSTANTS (+17 more)

### Community 5 - "isValidGameState"
Cohesion: 0.29
Nodes (23): decodeSaveFile(), hasOnlyAllowedKeys(), isNonEmptyString(), isPlainObject(), isSafeInt(), isValidActiveConstruction(), isValidBuildingEntry(), isValidCommander() (+15 more)

### Community 6 - "saveCodec.ts"
Cohesion: 0.10
Nodes (24): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes() (+16 more)

### Community 8 - "App.tsx"
Cohesion: 0.02
Nodes (8): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, SETTLEMENT_KIND_LABEL, TurnReport()

### Community 9 - "proceduralGen.ts"
Cohesion: 0.09
Nodes (45): hexDistanceCoords(), balanceStartNeighborhoods(), carveCorridorToComponent(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance(), computeLocalStartScore(), defaultElevationFor() (+37 more)

### Community 10 - "GameState"
Cohesion: 0.08
Nodes (35): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner, workerScope, BotWorkerResult (+27 more)

### Community 11 - "villages.ts"
Cohesion: 0.10
Nodes (35): map, stateWithWarbandOnVillage(), ACTION_LABEL, ACTIONS, FoundSettlementControl(), FoundSettlementProps, VillageActionsProps, LandContext (+27 more)

### Community 12 - "diplomacy.ts"
Cohesion: 0.05
Nodes (95): canAcceptProposalNow(), canProposeTreatyNow(), assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), BatchConflictTracker, builtinMapCache, commandPhase() (+87 more)

### Community 13 - "progression.ts"
Cohesion: 0.07
Nodes (78): CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal(), ProgressionModalProps (+70 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.14
Nodes (12): LobbyPeerEntry, buildStepResult(), computeTurnCommitHash(), P2PTurnSyncSession, validateMpRevealCommands(), P2PSecurityViolation, P2PStepResult, P2PWireMessage (+4 more)

### Community 15 - "m5-progression-xp.test.ts"
Cohesion: 0.08
Nodes (51): LandBattleInput, seasonalShare(), Season, GAME_VERSION, SAVE_FORMAT_VERSION, SaveFileHeader, DelayedEffectSpec, DILEMMA_BY_ID (+43 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.09
Nodes (35): AxialBounds, BiomeSample, createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1, fbm2D() (+27 more)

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

### Community 25 - "warbandRenderer.ts"
Cohesion: 0.12
Nodes (28): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+20 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "scaledMap.ts"
Cohesion: 0.11
Nodes (29): isWaterTerrain(), addSymmetricRiverEdge(), classifyWater(), createGrid(), ValueNoise2D, buildScaledMap(), buildVertexGraph(), centerOf() (+21 more)

### Community 28 - "economy.ts"
Cohesion: 0.06
Nodes (70): render(), settlement(), TREASURY, ChainArrow(), describeRecruitGear(), RecruitGearSummary, CONSTRUCTION_TRACKS, formatSigned() (+62 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "helpers.ts"
Cohesion: 0.10
Nodes (20): @playwright/test, addLoopbackIceTwins(), NORTH_SEA_RIM_LABEL, openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL (+12 more)

### Community 31 - "client/package.json"
Cohesion: 0.10
Nodes (25): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+17 more)

### Community 32 - "TWIN_FJORDS_MAP"
Cohesion: 0.17
Nodes (16): hexNeighbors(), TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, engineRoot (+8 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "summaries.ts"
Cohesion: 0.11
Nodes (24): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), buildRegimentStats(), buildRegimentTrait() (+16 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.11
Nodes (23): hashCoords(), TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock(), buildMultiTierPineFoliage() (+15 more)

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
Cohesion: 0.11
Nodes (5): RTCDataChannelLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "AxialCoord"
Cohesion: 0.05
Nodes (9): HexGridMode, TerrainMeshBundle, WarbandRendererBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneHandle, WorldSceneOptions, ReachableTile (+1 more)

### Community 44 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.05
Nodes (63): ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, RENOWN_SOURCES, RenownSource, FactionState, TurnEvent, applyDilemmaEffectBundle() (+55 more)

### Community 45 - "board.ts"
Cohesion: 0.15
Nodes (18): recallDeployment(), ambushFlags(), ATK_ZONE_MAX_X, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle(), HIRD, inDeployZone() (+10 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "hexDistance"
Cohesion: 0.06
Nodes (39): nearestSettlementDistanceBetween(), hexDistance(), isLandPassable(), getFoundingSiteBlock(), MAX_REGIMENTS_PER_WARBAND, besideVillage(), botGame(), capital() (+31 more)

### Community 48 - "compareCodeUnits"
Cohesion: 0.15
Nodes (11): compareCodeUnits(), attestationQuorum(), computeCommitsRootHash(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), electLowestPeerId() (+3 more)

### Community 49 - "turnReportLines.ts"
Cohesion: 0.10
Nodes (28): RESOURCES, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips() (+20 more)

### Community 50 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 51 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 52 - "covert.ts"
Cohesion: 0.15
Nodes (19): compareCovertCooldowns(), COOLDOWN_KEYS, COVERT_COOLDOWN_TURNS, COVERT_MISSION_SPECS, COVERT_MISSIONS, CovertIntelSnapshot, CovertMissionSpec, CovertOutcome (+11 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "marchPlanning.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.16
Nodes (36): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+28 more)

### Community 58 - "DiplomacyModal.tsx"
Cohesion: 0.19
Nodes (15): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+7 more)

### Community 59 - "m12-roads.test.ts"
Cohesion: 0.07
Nodes (14): CustomThing, engineRoot, wasmPath, engineRoot, GLYPHS, LINE, wasmPath, engineRoot (+6 more)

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
Cohesion: 0.15
Nodes (21): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+13 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (52): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+44 more)

### Community 65 - "HexMap"
Cohesion: 0.10
Nodes (29): AxialCoord, IPathfinder, PathResult, TsPathfinder, computeStepCost(), isTileValidForMode(), MIN_STEP_COST, MovementMode (+21 more)

### Community 66 - "state/types.ts"
Cohesion: 0.04
Nodes (60): TerritorySeat, BattleModalProps, DiplomacyModalProps, SummaryView, BatchShadow, LandBattleResult, PrngState, M7MutableContext (+52 more)

### Community 67 - "scripts"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 68 - "m12-settlement-overlay.test.ts"
Cohesion: 0.12
Nodes (7): center, centerIdx, elementFromPoint, FakeElement, field, hexMap, overlay()

### Community 69 - "resourceDelta.ts"
Cohesion: 0.33
Nodes (8): BuildingTileProps, computeMonthlyProduction(), computeResourceDeltas(), ResourceDeltas, subtract(), ZERO, computeMonthlySettlementYield(), ResourceBundle

### Community 70 - "PeerId"
Cohesion: 0.11
Nodes (10): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), hasWebCryptoSubtle(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, getBuiltinMap() (+2 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BattleBoard.tsx"
Cohesion: 0.20
Nodes (14): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), KIND_SHORT, nearestEnemy(), BOARD_H (+6 more)

### Community 73 - "warbandLayout.ts"
Cohesion: 0.18
Nodes (14): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+6 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.14
Nodes (17): applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS (+9 more)

### Community 77 - "villageView.ts"
Cohesion: 0.17
Nodes (16): village, village, HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary() (+8 more)

### Community 78 - "deployMemory.ts"
Cohesion: 0.21
Nodes (6): read(), rememberDeployment(), Remembered, StoreLike, CombatRegimentInput, GarrisonPlan

### Community 79 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 80 - "expeditions.ts"
Cohesion: 0.12
Nodes (26): hasUnchartedSea(), computeFactionVisibility(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), EXPLORE_OUTCOME_WEIGHTS, EXPLORE_OUTCOMES (+18 more)

### Community 81 - "createInitialState"
Cohesion: 0.07
Nodes (31): getOrBuildMap(), createInitialState(), resolveMap(), endTurn(), newState(), RESOURCE_KEYS, SEEDS, twinFjords (+23 more)

### Community 82 - "combat/types.ts"
Cohesion: 0.15
Nodes (12): BattleWinner, DistanceBand, NAVAL_TACTICS, NavalBattleInput, NavalBattleResult, NavalEnvironment, NavalShipInput, NavalShipOutcome (+4 more)

### Community 83 - "MapDefinition"
Cohesion: 0.08
Nodes (24): MapEditorModalProps, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, listBuiltinMaps(), MAX_MAP_JSON_BYTES (+16 more)

### Community 84 - "botPlanner.ts"
Cohesion: 0.09
Nodes (31): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+23 more)

### Community 85 - "deployment.ts"
Cohesion: 0.36
Nodes (8): BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine(), isAggressiveBot(), GroupOrder

### Community 86 - ".acceptManualOffer"
Cohesion: 0.18
Nodes (8): canonicalizeSignalBytes(), encodeBase64Json(), encodeBytesBase64(), RTCPeerConnectionLike, serializeDescription(), signManualSdpPayload(), signManualSdpToken(), signSignalEnvelope()

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "applyTurnBatch"
Cohesion: 0.06
Nodes (40): applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf(), skippedEvent() (+32 more)

### Community 89 - "TopBand.tsx"
Cohesion: 0.07
Nodes (34): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS (+26 more)

### Community 90 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 91 - "villages.spec.ts"
Cohesion: 0.16
Nodes (10): tileScreenPoint(), TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, villageApproachTile(), RenderStats, WarbandRenderState, listVillages() (+2 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.06
Nodes (75): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+67 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (35): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), ChunkAssembly (+27 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.08
Nodes (34): FORBIDDEN_NAMES, JoinRoomParams, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder, textEncoder, bytesToHex() (+26 more)

### Community 95 - "m14-voyages.test.ts"
Cohesion: 0.19
Nodes (13): UnlockedShipClass, VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile() (+5 more)

### Community 96 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 97 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 99 - "worldScene.ts"
Cohesion: 0.08
Nodes (31): cameraDistanceLimits(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle, catmullRom1D(), computeRiverEdgePolylines() (+23 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "m12-roads.spec.ts"
Cohesion: 0.12
Nodes (9): showCameraControls(), BUTTONS, CAMERA, CHIPS, DebugWindow, findRoadTile(), RoadsDebug, Box (+1 more)

### Community 103 - "m14-thralls-feasts.test.ts"
Cohesion: 0.25
Nodes (6): advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 104 - ".connect"
Cohesion: 0.50
Nodes (3): PeerTransportEvents, isValidRelayUrl(), relayRoomUrl()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "m11b-victory-ui.test.ts"
Cohesion: 0.22
Nodes (12): base, rowLabels(), TopBandProps, VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText() (+4 more)

### Community 107 - "m9-sync-perf.test.ts"
Cohesion: 0.83
Nodes (3): benchmarkSync(), bestOfSync(), makeSlots()

### Community 108 - "coords.ts"
Cohesion: 0.07
Nodes (49): compareAxial(), HEX_DIRECTIONS, HexDirection, hexRing(), MAX_ABS_COORD, SQRT3, MAX_PATH_COST, ELEVATION_CLIMB_COST (+41 more)

### Community 110 - "m9-p2p-sync.test.ts"
Cohesion: 0.16
Nodes (6): engineRoot, make4PeerSessions(), make4PeerSlots(), make5PeerSessions(), make5PeerSlots(), wasmPath

### Community 112 - "FirstTurnGuide.tsx"
Cohesion: 0.19
Nodes (9): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+1 more)

### Community 113 - "m22-balance.test.ts"
Cohesion: 0.29
Nodes (6): BATTLE_DOCTRINES, GROUP_ORDERS, engineRoot, KINDS, TERRAINS, wasmPath

### Community 114 - ".verifyAndDispatchSignal"
Cohesion: 0.53
Nodes (3): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), decodeBytesBase64()

### Community 115 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 124 - "siege.ts"
Cohesion: 0.08
Nodes (52): after, before, buildProvisionLines(), formatStarvationCountdown(), BattleDoctrine, hashString32(), formatCalendarLabel(), MONTH_PHASE_LABELS (+44 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1003 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `worldProps.ts` to `minimap.ts`, `App`, `m17-content.test.ts`, `proceduralGen.ts`, `GameState`, `villages.ts`, `progression.ts`, `m5-progression-xp.test.ts`, `terrainMath.ts`, `devServer.ts`, `warbandRenderer.ts`, `economy.ts`, `client/package.json`, `TWIN_FJORDS_MAP`, `summaries.ts`, `m6-religion-dilemmas.test.ts`, `board.ts`, `hexDistance`, `turnReportLines.ts`, `m14-seat-symmetry.test.ts`, `m22-field-attack.test.ts`, `marchPlanning.ts`, `DiplomacyModal.tsx`, `m12-roads.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `HexMap`, `state/types.ts`, `scripts`, `m12-settlement-overlay.test.ts`, `warbandLayout.ts`, `villageView.ts`, `deployMemory.ts`, `worker.test.ts`, `createInitialState`, `MapDefinition`, `applyTurnBatch`, `TopBand.tsx`, `m14-unit-unlocks.test.ts`, `webrtcMesh.test.ts`, `m14-voyages.test.ts`, `m10-recruitment.test.ts`, `worldScene.ts`, `m14-thralls-feasts.test.ts`, `m11b-victory-ui.test.ts`, `m9-sync-perf.test.ts`, `coords.ts`, `m9-p2p-sync.test.ts`, `FirstTurnGuide.tsx`, `m22-balance.test.ts`, `siege.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13230769230769232 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `.connect`, `.verifyAndDispatchSignal`, `.acceptManualOffer`, `webrtcMesh.ts`, `webrtcMesh.test.ts`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `App` be split into smaller, more focused modules?**
  _Cohesion score 0.09359605911330049 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `HexMap`, `state/types.ts`, `PeerId`, `GameState`, `m9-sync-perf.test.ts`, `m9-p2p-sync.test.ts`, `m5-progression-xp.test.ts`, `compareCodeUnits`, `MapDefinition`, `turnSync.ts`, `webrtcMesh.test.ts`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `m17-content.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10846560846560846 - nodes in this community are weakly interconnected._