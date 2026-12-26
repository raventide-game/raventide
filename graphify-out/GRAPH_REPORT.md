# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 309 files · ~678,965 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3560 nodes · 11880 edges · 132 communities (123 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 292 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `012a6589`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- App.tsx
- m21-battle-board.test.ts
- worldScene.ts
- isValidGameState
- BattleBoard.tsx
- WebRTC Mesh Transport
- warbands.ts
- proceduralGen.ts
- terrain.ts
- villages.ts
- m6-religion-dilemmas.test.ts
- progression.ts
- P2PTurnSyncSession
- winter.ts
- terrainMath.ts
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- HexMap
- TerrainKind
- FirstTurnGuide.tsx
- MapDefinition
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
- economy.ts
- icons.tsx
- reducer.ts
- TsBotPlanner
- hexNeighbors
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
- createInitialState
- battleView.ts
- m11-income-projection.test.ts
- WarbandRendererBundle
- determinism.test.ts
- .createManualOffer
- relay/tsconfig.json
- .processStateHashAck
- m11b-victory-ui.test.ts
- m24-renderer-minor.test.ts
- marchDestinations.ts
- turnSync.ts
- webrtcMesh.ts
- webrtcMesh.test.ts
- GameState
- reducer.ts
- @playwright/test
- check-relay.mjs
- mpController.ts
- worker.ts
- FakeWebSocket
- scaledMap.ts
- parseManualSdpToken
- m10.spec.ts
- mod.rs
- HoverCard.tsx
- .connect
- vitest
- warbandLayout.ts
- hexDistance
- voyages.ts
- villages.spec.ts
- m12-roads.spec.ts
- r9-ui.spec.ts
- m2-warbands-fow.test.ts
- SettlementOverlayBundle
- m9-p2p-sync.test.ts
- m14-voyages.test.ts
- helpers.ts
- botWorker.ts
- prng.ts
- m10-recruitment.test.ts
- showCameraControls
- combat/types.ts
- m22-field-attack.test.ts
- m14-thralls-feasts.test.ts
- .acceptManualOffer
- keyboard-map.spec.ts
- m13.spec.ts
- r8-ui.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 141 edges
2. `createInitialState()` - 120 edges
3. `GameState` - 119 edges
4. `vitest` - 111 edges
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

## Communities (132 total, 9 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.09
Nodes (24): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+16 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (8): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, CameraViewState, TurnReport()

### Community 3 - "m21-battle-board.test.ts"
Cohesion: 0.16
Nodes (12): BATTLE_DOCTRINES, GROUP_ORDERS, LandBattleInput, battle(), engineRoot, KINDS, reg(), wasmPath (+4 more)

### Community 4 - "worldScene.ts"
Cohesion: 0.07
Nodes (30): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle (+22 more)

### Community 5 - "isValidGameState"
Cohesion: 0.11
Nodes (52): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+44 more)

### Community 6 - "BattleBoard.tsx"
Cohesion: 0.18
Nodes (19): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+11 more)

### Community 8 - "warbands.ts"
Cohesion: 0.11
Nodes (20): findInlandCenter(), assertPositiveHexRadius(), compareAxial(), HEX_DIRECTIONS, HexDirection, hexRing(), hexSpiral(), MAX_ABS_COORD (+12 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.09
Nodes (48): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+40 more)

### Community 10 - "terrain.ts"
Cohesion: 0.11
Nodes (26): TERRAIN_SPECS, TERRAIN_TYPES, TerrainSpec, TerrainType, VisibilityEffect, MutableGrid, ElevationTier, MapTile (+18 more)

### Community 11 - "villages.ts"
Cohesion: 0.12
Nodes (32): map, ACTION_LABEL, ACTIONS, FoundSettlementControl(), applyRegimentLosses(), coastal(), collectTribute(), countMen() (+24 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.08
Nodes (43): applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_DEADLINE_TURNS, DILEMMA_MIN_GAP_TURNS, DILEMMA_TRIGGER_CHANCE_PCT, DISCOVERY_REVEAL_RADIUS, isValidDilemmaEffectBundle() (+35 more)

### Community 13 - "progression.ts"
Cohesion: 0.07
Nodes (77): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+69 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.17
Nodes (10): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf(), P2PTurnSyncSession (+2 more)

### Community 15 - "winter.ts"
Cohesion: 0.07
Nodes (41): after, before, buildNextHint(), buildProvisionLines(), formatStarvationCountdown(), LOCAL_ONLY_KINDS, RENOWN_SOURCE_LABEL, REPORTED_EVENT_KINDS (+33 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.07
Nodes (32): AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1 (+24 more)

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
Nodes (24): closePeer(), concat(), createRelayServer(), drain(), handleFrame(), handleUpgrade(), header(), leave() (+16 more)

### Community 21 - "protocol.ts"
Cohesion: 0.16
Nodes (15): ALLOWED_ORIGINS, checkSignalFrame(), consumeRateBudget(), createRateLimiter(), FORBIDDEN_PEER_IDS, FrameRejection, isRecord(), isValidPeerId() (+7 more)

### Community 22 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationMap, lib, outDir, rootDir, sourceMap, exclude (+3 more)

### Community 23 - "Save Encryption Rust"
Cohesion: 0.09
Nodes (20): BUILD_IKM, decrypt_save(), DecryptedSave, derive_save_key(), different_salt_or_nonce_produces_different_ciphertext(), encrypt_save(), flipping_any_single_byte_in_entire_save_rejects_load(), GCM_TAG_LEN (+12 more)

### Community 24 - "Deploy CI Workflow"
Cohesion: 0.06
Nodes (32): runs-on, steps, concurrency, cancel-in-progress, group, environment, needs, runs-on (+24 more)

### Community 25 - "HexMap"
Cohesion: 0.11
Nodes (30): AxialCoord, axialEquals(), IPathfinder, PathResult, TsPathfinder, computeStepCost(), isLandPassable(), isTileValidForMode() (+22 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 28 - "MapDefinition"
Cohesion: 0.09
Nodes (22): NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS, MAX_MAP_JSON_BYTES, serializeMapJson() (+14 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "applyTurnBatch"
Cohesion: 0.06
Nodes (39): applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf(), skippedEvent() (+31 more)

### Community 31 - "client/package.json"
Cohesion: 0.10
Nodes (27): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+19 more)

### Community 32 - "App"
Cohesion: 0.08
Nodes (26): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+18 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m24-renderer-minor.test.ts"
Cohesion: 0.10
Nodes (20): AtmosphereBundle, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+12 more)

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
Cohesion: 0.12
Nodes (7): RATE_MAX_MESSAGES, FakeSocket, FakeState, joinedRoom(), RelaySocket, RelayState, RoomRelay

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
Cohesion: 0.09
Nodes (24): MP_PROTOCOL_VERSION, VILLAGE_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), map (+16 more)

### Community 45 - "PeerId"
Cohesion: 0.18
Nodes (9): buildStepResult(), CommittedTurnEntry, computeTurnCommitHash(), validateMpRevealCommands(), P2PStepResult, PeerId, TurnCommitMessage, TurnRevealMessage (+1 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "economy.ts"
Cohesion: 0.06
Nodes (63): ChainArrow(), describeRecruitGear(), RecruitGearSummary, CONSTRUCTION_TRACKS, formatSigned(), regimentTypeTip(), SettlementDrawer(), TRACK_LABEL (+55 more)

### Community 48 - "icons.tsx"
Cohesion: 0.11
Nodes (21): ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, COST_ORDER (+13 more)

### Community 49 - "reducer.ts"
Cohesion: 0.05
Nodes (81): canAcceptProposalNow(), canProposeTreatyNow(), BatchConflictTracker, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById, DilemmaCategory (+73 more)

### Community 50 - "TsBotPlanner"
Cohesion: 0.10
Nodes (28): applyReplayedOrders(), chooseVillageAction(), computeFactionStrengths(), createBatchShadow(), isFaithRival(), isSameFaithCamp(), populateFuturePreQueuedConflicts(), queuedBattleWarbandIds() (+20 more)

### Community 51 - "hexNeighbors"
Cohesion: 0.15
Nodes (17): hexNeighbors(), isUndoableCommand(), hird(), baseState(), besiegedState(), duel(), map, openPair() (+9 more)

### Community 52 - "botPlanner.ts"
Cohesion: 0.09
Nodes (31): BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), CONSTRUCTION_TRACKS, findNeighborDirection(), getDesiredCultFocus() (+23 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.14
Nodes (33): RegimentOutcome, hashString32(), isHostileActionBlockedByTreaty(), computeSeasonalWarbandMaxMp(), placeRecruitedRegiment(), degradeBuildingMasteryOnPillage(), computeFactionWarbandMpBonus(), addFactionRenown() (+25 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (38): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+30 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.13
Nodes (20): render(), TopBandProps, ZERO, ZERO_DELTAS, computeTooltipShift(), Tooltip(), TooltipProps, BandButton (+12 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.08
Nodes (30): NavalBattleInput, TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, engineRoot (+22 more)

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
Nodes (18): canUndoLastCommand(), planUndo(), recordCommand(), replayCommands(), undoLastCommand(), advance(), apply(), buildCommand() (+10 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.08
Nodes (42): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput, GameSetupResult (+34 more)

### Community 65 - "DiplomacyModal.tsx"
Cohesion: 0.07
Nodes (44): DEFAULT_PLAYER_NAME, renderDilemma(), CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS (+36 more)

### Community 66 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 67 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 70 - "PeerId"
Cohesion: 0.15
Nodes (3): MultiplayerController, IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 73 - "deployment.ts"
Cohesion: 0.13
Nodes (24): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats (+16 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.15
Nodes (17): applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS (+9 more)

### Community 77 - "m5-progression-xp.test.ts"
Cohesion: 0.05
Nodes (54): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), buildRegimentStats(), buildRegimentTrait() (+46 more)

### Community 78 - "MapDefinition"
Cohesion: 0.16
Nodes (15): computeRiverEdgePolylines(), hexEdgeDistance(), raycastTerrain(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertHexDirection(), axialToWorld() (+7 more)

### Community 79 - "deployMemory.ts"
Cohesion: 0.21
Nodes (8): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), CombatRegimentInput, GarrisonPlan

### Community 80 - "expeditions.ts"
Cohesion: 0.13
Nodes (27): hasUnchartedSea(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach() (+19 more)

### Community 81 - "createInitialState"
Cohesion: 0.07
Nodes (29): stateWithWarbandOnVillage(), createInitialState(), makeStartingRegiment(), resolveMap(), declaresWarOnTurn(), map, game(), map (+21 more)

### Community 82 - "battleView.ts"
Cohesion: 0.11
Nodes (11): plain, terrains, battleHeadline(), concealHidden(), frontLines(), OutcomePreview, SceneryContext, sceneryFor() (+3 more)

### Community 83 - "m11-income-projection.test.ts"
Cohesion: 0.10
Nodes (6): map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY

### Community 84 - "WarbandRendererBundle"
Cohesion: 0.20
Nodes (3): WarbandRendererBundle, ReachableTile, FactionVisibility

### Community 85 - "determinism.test.ts"
Cohesion: 0.09
Nodes (13): NavalBattleResult, ISimEngine, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES, CustomThing, engineRoot, wasmPath (+5 more)

### Community 86 - ".createManualOffer"
Cohesion: 0.17
Nodes (5): ManualSdpAnswerResult, ManualSdpOfferResult, PeerSigningIdentity, RTCPeerConnectionLike, MultiplayerModalProps

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - ".processStateHashAck"
Cohesion: 0.31
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 89 - "m11b-victory-ui.test.ts"
Cohesion: 0.21
Nodes (12): base, rowLabels(), TopBandProps, VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText() (+4 more)

### Community 90 - "m24-renderer-minor.test.ts"
Cohesion: 0.06
Nodes (34): BIRD_ALTITUDE, FOG_WOBBLE, CAPITAL_TERRITORY_RADIUS, isSettlementNameplateVisible(), LAND_STYLE, rememberSeats(), SEA_STYLE, seatsVisibleTo() (+26 more)

### Community 91 - "marchDestinations.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.10
Nodes (51): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+43 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (36): PeerPublicKeyJwk, ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly, ChunkFrame, decodeBytesBase64() (+28 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.11
Nodes (24): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce() (+16 more)

### Community 95 - "GameState"
Cohesion: 0.10
Nodes (46): BattleModalProps, DiplomacyModalProps, ProgressionModalProps, ReligionModalProps, SettlementDrawerProps, SummaryView, FoundSettlementProps, VillageActionsProps (+38 more)

### Community 96 - "reducer.ts"
Cohesion: 0.06
Nodes (52): ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, commandPhase(), commandUnlockTier(), compareCommands() (+44 more)

### Community 97 - "@playwright/test"
Cohesion: 0.17
Nodes (4): @playwright/test, startDefaultGame(), Probe, StartDebugWindow

### Community 99 - "mpController.ts"
Cohesion: 0.07
Nodes (31): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder (+23 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "scaledMap.ts"
Cohesion: 0.13
Nodes (23): createGrid(), ValueNoise2D, buildScaledMap(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf() (+15 more)

### Community 103 - "parseManualSdpToken"
Cohesion: 0.16
Nodes (7): decodeBase64Json(), exceedsSignalLimitOrForbidden(), hasForbiddenKeys(), measureBoundedSignalValue(), parseManualSdpToken(), RTCDataChannelLike, utf8ByteLength()

### Community 104 - "m10.spec.ts"
Cohesion: 0.18
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "HoverCard.tsx"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 107 - ".connect"
Cohesion: 0.28
Nodes (3): PeerTransportEvents, isValidRelayUrl(), relayRoomUrl()

### Community 108 - "vitest"
Cohesion: 0.09
Nodes (15): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), base, map, siltedSettlement(), silverAfterMonth(), ALL_ON (+7 more)

### Community 109 - "warbandLayout.ts"
Cohesion: 0.08
Nodes (42): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+34 more)

### Community 110 - "hexDistance"
Cohesion: 0.12
Nodes (12): nearestSettlementDistanceBetween(), hexDistance(), getFoundingSiteBlock(), freeNeighbor(), demands(), game(), map, sink (+4 more)

### Community 111 - "voyages.ts"
Cohesion: 0.12
Nodes (18): computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_DESTINATIONS, VOYAGE_LOSS_PCT (+10 more)

### Community 112 - "villages.spec.ts"
Cohesion: 0.25
Nodes (8): tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), listVillages(), marchHirdNextToNearestVillage(), nearestVillage()

### Community 113 - "m12-roads.spec.ts"
Cohesion: 0.33
Nodes (3): DebugWindow, findRoadTile(), RoadsDebug

### Community 114 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 115 - "m2-warbands-fow.test.ts"
Cohesion: 0.14
Nodes (16): computeFactionVisibility(), hasLineOfSight(), isNudgedLineClear(), isWarbandVisibleToFaction(), IVisibilityEngine, ObserverSpec, roundIntDiv(), TsVisibilityEngine (+8 more)

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.14
Nodes (8): GENESIS_HASH, ReconnectRequestMessage, engineRoot, make4PeerSessions(), make4PeerSlots(), make5PeerSessions(), make5PeerSlots(), wasmPath

### Community 118 - "m14-voyages.test.ts"
Cohesion: 0.23
Nodes (11): VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold(), newState() (+3 more)

### Community 119 - "helpers.ts"
Cohesion: 0.17
Nodes (11): DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL (+3 more)

### Community 120 - "botWorker.ts"
Cohesion: 0.18
Nodes (10): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+2 more)

### Community 121 - "prng.ts"
Cohesion: 0.17
Nodes (8): createBotTurnRng(), PrngState, SplitMix64, holds, map, state, triggersAt(), buildLargeBenchmarkMap()

### Community 122 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 123 - "showCameraControls"
Cohesion: 0.17
Nodes (6): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS

### Community 124 - "combat/types.ts"
Cohesion: 0.18
Nodes (10): BattleWinner, DistanceBand, NAVAL_TACTICS, NavalEnvironment, NavalShipInput, NavalShipOutcome, NavalTactic, ReplayFrame (+2 more)

### Community 125 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 126 - "m14-thralls-feasts.test.ts"
Cohesion: 0.25
Nodes (6): advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 127 - ".acceptManualOffer"
Cohesion: 0.43
Nodes (4): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), sanitizePlayerName(), generateRoomCode()

### Community 130 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1052 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `m21-battle-board.test.ts`, `worldScene.ts`, `warbands.ts`, `proceduralGen.ts`, `terrain.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `winter.ts`, `terrainMath.ts`, `devServer.ts`, `protocol.ts`, `HexMap`, `FirstTurnGuide.tsx`, `MapDefinition`, `applyTurnBatch`, `client/package.json`, `App`, `m24-renderer-minor.test.ts`, `worker.ts`, `m17-content.test.ts`, `economy.ts`, `icons.tsx`, `TsBotPlanner`, `hexNeighbors`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `DiplomacyModal.tsx`, `m14-unit-unlocks.test.ts`, `package.json`, `m5-progression-xp.test.ts`, `MapDefinition`, `deployMemory.ts`, `createInitialState`, `battleView.ts`, `m11-income-projection.test.ts`, `determinism.test.ts`, `m11b-victory-ui.test.ts`, `m24-renderer-minor.test.ts`, `marchDestinations.ts`, `webrtcMesh.test.ts`, `warbandLayout.ts`, `hexDistance`, `m2-warbands-fow.test.ts`, `m9-p2p-sync.test.ts`, `m14-voyages.test.ts`, `prng.ts`, `m10-recruitment.test.ts`, `m22-field-attack.test.ts`, `m14-thralls-feasts.test.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08819345661450925 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `mpController.ts`, `PeerId`, `parseManualSdpToken`, `.connect`, `.createManualOffer`, `webrtcMesh.ts`, `webrtcMesh.test.ts`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.017699115044247787 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `mpController.ts`, `PeerId`, `PeerId`, `MapDefinition`, `reducer.ts`, `createInitialState`, `m9-p2p-sync.test.ts`, `.processStateHashAck`, `HexMap`, `turnSync.ts`, `webrtcMesh.test.ts`, `GameState`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `worldScene.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0734006734006734 - nodes in this community are weakly interconnected._