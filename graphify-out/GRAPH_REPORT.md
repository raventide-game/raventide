# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 333 files · ~688,280 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3643 nodes · 12335 edges · 125 communities (116 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 306 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c9edfd9a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- m24-renderer-minor.test.ts
- SimRegiment
- turnReportLines.ts
- deployMemory.ts
- terrainMath.ts
- index.ts
- HexMap
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- App.tsx
- villages.ts
- m6-religion-dilemmas.test.ts
- progression.ts
- P2PWireMessage
- @playwright/test
- Settlement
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
- m8-maps-suite.test.ts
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
- classicTwinFjords.ts
- m17-content.test.ts
- P2PTurnSyncSession
- hexNeighbors
- warbands.ts
- voyages.ts
- reducer.ts
- react-dom
- m16-villages.test.ts
- state/types.ts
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
- applyCommand
- GameSetupScreen.tsx
- combat/types.ts
- m22-field-attack.test.ts
- m11b-victory.test.ts
- FakeElement
- SettlementDrawer.tsx
- PeerId
- compilerOptions
- mpController.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- GameCommand
- botPlanner.ts
- createInitialState
- BattleBoard.tsx
- validateWireMessage
- saveCodec.ts
- BotWorkerClient
- HexGridMode
- relay/tsconfig.json
- m14-unit-unlocks.test.ts
- m12.spec.ts
- m17-bot-battles.test.ts
- r10-houses-recruit-queue.test.ts
- m17-truce.test.ts
- webrtcMesh.ts
- compareCodeUnits
- m18-pacing.test.ts
- worker.test.ts
- check-relay.mjs
- react
- worker.ts
- FakeWebSocket
- scaledMap.ts
- terrainPatterns.ts
- mod.rs
- determinism.test.ts
- .connect
- .handleIncomingRaw
- warbandRenderer.ts
- r9-ui.spec.ts
- summaries.ts
- mpController.ts
- m12-roads.spec.ts
- settlementOverlay.ts
- r8-ui.spec.ts
- turnSync.ts
- m12-roads.test.ts
- m10-recruitment.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- MoveMode
- coords.ts
- m21-battle-board.test.ts
- m11-income-projection.test.ts
- m14-voyages.test.ts
- .fromSeed

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 153 edges
2. `createInitialState()` - 126 edges
3. `GameState` - 124 edges
4. `vitest` - 120 edges
5. `applyTurnBatch()` - 110 edges
6. `P2PTurnSyncSession` - 97 edges
7. `AxialCoord` - 96 edges
8. `FactionId` - 93 edges
9. `App()` - 86 edges
10. `TWIN_FJORDS_MAP` - 79 edges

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

## Communities (125 total, 9 thin omitted)

### Community 0 - "m24-renderer-minor.test.ts"
Cohesion: 0.08
Nodes (34): BIRD_ALTITUDE, createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent (+26 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "turnReportLines.ts"
Cohesion: 0.14
Nodes (18): RESOURCES, renderDilemma(), flat, DilemmaModal(), buildNextHint(), buildTurnReportLines(), buildVoyageLines(), formatRenownGain() (+10 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.21
Nodes (8): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, isAmbushing(), CombatRegimentInput, GarrisonPlan

### Community 4 - "terrainMath.ts"
Cohesion: 0.09
Nodes (26): AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1 (+18 more)

### Community 5 - "index.ts"
Cohesion: 0.05
Nodes (87): DiplomacyModalProps, canAcceptProposalNow(), canProposeTreatyNow(), VisibilityEffect, VisibilityLabel, VisibilityTier, visibilityTierLabel(), StartBalanceEntry (+79 more)

### Community 6 - "HexMap"
Cohesion: 0.09
Nodes (28): applyReplayedOrders(), chooseVillageAction(), computeFactionStrengths(), createBatchShadow(), holdGarrison(), isFaithRival(), isSameFaithCamp(), nearestSettlementDistanceBetween() (+20 more)

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.06
Nodes (10): bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), stateFor(), STRONG_REGIMENTS(), twinFjords (+2 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.12
Nodes (42): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+34 more)

### Community 10 - "App.tsx"
Cohesion: 0.02
Nodes (6): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window

### Community 11 - "villages.ts"
Cohesion: 0.09
Nodes (45): map, village, CostList(), FoundSettlementModal(), trapTabFocus(), ACTION_LABEL, ACTIONS, FoundSettlementControl() (+37 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.04
Nodes (72): CATEGORY_LABELS, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip() (+64 more)

### Community 13 - "progression.ts"
Cohesion: 0.05
Nodes (98): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+90 more)

### Community 15 - "@playwright/test"
Cohesion: 0.16
Nodes (6): @playwright/test, openBandPanel(), openSettlementTab(), startDefaultGame(), CASES, selectHird()

### Community 16 - "Settlement"
Cohesion: 0.12
Nodes (22): render(), hold, describeRecruitGear(), RecruitGearSummary, QUANTITIES, QUICK_SCOUT_COUNTS, recruitBlockers(), recruitCost() (+14 more)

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
Cohesion: 0.12
Nodes (29): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach() (+21 more)

### Community 28 - "m8-maps-suite.test.ts"
Cohesion: 0.08
Nodes (24): compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, BUILTIN_MAPS, listBuiltinMaps(), MAX_MAP_JSON_BYTES (+16 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "worldScene.ts"
Cohesion: 0.07
Nodes (33): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle (+25 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (22): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+14 more)

### Community 32 - "App"
Cohesion: 0.07
Nodes (30): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+22 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.11
Nodes (19): AtmosphereBundle, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+11 more)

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
Cohesion: 0.11
Nodes (5): RTCDataChannelLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "classicTwinFjords.ts"
Cohesion: 0.14
Nodes (14): StartPosition, buildTwinFjordsMap(), charToTerrain(), LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial(), RIVER_OFFSET_PAIRS, SETTLEMENT_METADATA (+6 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.14
Nodes (19): announceWinter(), applyWinterDisaster(), getWinterDisaster(), getWinterSeverity(), WINTER_CONSTANTS, winterPlan(), act(), advance() (+11 more)

### Community 45 - "P2PTurnSyncSession"
Cohesion: 0.18
Nodes (9): buildStepResult(), CommittedTurnEntry, computeTurnCommitHash(), isValidNonce(), validateMpRevealCommands(), P2PStepResult, PeerId, TurnCommitMessage (+1 more)

### Community 46 - "hexNeighbors"
Cohesion: 0.12
Nodes (17): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+9 more)

### Community 47 - "warbands.ts"
Cohesion: 0.08
Nodes (46): HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), hexRing(), MAX_ABS_COORD, SQRT3, IPathfinder, MAX_PATH_COST (+38 more)

### Community 48 - "voyages.ts"
Cohesion: 0.11
Nodes (21): canAfford(), assertWarbandCanSail(), beginVoyage(), computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome() (+13 more)

### Community 49 - "reducer.ts"
Cohesion: 0.04
Nodes (89): rotl32(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, cloneBatchConflictTracker(), commandPhase() (+81 more)

### Community 50 - "react-dom"
Cohesion: 0.40
Nodes (4): render(), settlement(), TREASURY, react-dom

### Community 51 - "m16-villages.test.ts"
Cohesion: 0.10
Nodes (19): MP_PROTOCOL_VERSION, FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor() (+11 more)

### Community 52 - "state/types.ts"
Cohesion: 0.10
Nodes (41): DilemmaModalProps, FoundSettlementProps, HoldUpgradeCardProps, ProgressionModalProps, RecruitTabProps, ReligionModalProps, SettlementDrawerProps, BatchShadow (+33 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.13
Nodes (37): siegeRatio(), withDefaultOrders(), hashString32(), isHostileActionBlockedByTreaty(), computeSettlementCapacity(), degradeBuildingMasteryOnPillage(), computeFactionCaptureRenownBonus(), computeFactionCombatRenownBonusPct() (+29 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.12
Nodes (42): village, ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES (+34 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.11
Nodes (27): render(), TopBandProps, ZERO, ZERO_DELTAS, hexMap, state, computeTooltipShift(), Tooltip() (+19 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.11
Nodes (19): encodeSaveFile(), GAME_VERSION, SAVE_FORMAT_VERSION, engineRoot, wasmPath, engineRoot, wasmPath, engineRoot (+11 more)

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
Nodes (25): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+17 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (47): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+39 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.18
Nodes (10): BattleWinner, DistanceBand, NAVAL_TACTICS, NavalEnvironment, NavalShipInput, NavalShipOutcome, NavalTactic, RegimentOutcome (+2 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 67 - "m11b-victory.test.ts"
Cohesion: 0.10
Nodes (18): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), DEFAULT_RENOWN_TARGET (+10 more)

### Community 69 - "SettlementDrawer.tsx"
Cohesion: 0.07
Nodes (60): HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow(), TierPips(), CostAmounts, describeHallUnlocks() (+52 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.08
Nodes (27): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+19 more)

### Community 73 - "deployment.ts"
Cohesion: 0.13
Nodes (20): ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X (+12 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.11
Nodes (32): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+24 more)

### Community 77 - "AxialCoord"
Cohesion: 0.06
Nodes (13): WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, LandContext, SavedMarchOrder (+5 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "GameCommand"
Cohesion: 0.18
Nodes (10): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+2 more)

### Community 80 - "botPlanner.ts"
Cohesion: 0.07
Nodes (35): BattleModalProps, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), CONSTRUCTION_TRACKS, findNeighborDirection() (+27 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (68): after, before, stateWithWarbandOnVillage(), TWIN_FJORDS_MAP, formatCalendarLabel(), applyCommand(), applyTurnBatch(), createInitialState() (+60 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.19
Nodes (18): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+10 more)

### Community 83 - "validateWireMessage"
Cohesion: 0.25
Nodes (19): hasForbiddenKeys(), hasOnlyAllowedKeys(), isKnownBuildingKind(), isKnownRegimentKind(), isKnownVoyageDestination(), isPlainObject(), isSafeInt(), isSafeString() (+11 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (62): NavalBattleResult, isFaith(), isRealmName(), ISimEngine, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions (+54 more)

### Community 86 - "HexGridMode"
Cohesion: 0.13
Nodes (5): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneOptions

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 89 - "m12.spec.ts"
Cohesion: 0.20
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 90 - "m17-bot-battles.test.ts"
Cohesion: 0.38
Nodes (8): baseState(), besiegedState(), duel(), map, openPair(), siegeState(), skippedMessages(), soldiers()

### Community 91 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.23
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 92 - "m17-truce.test.ts"
Cohesion: 0.47
Nodes (5): game(), map, offered(), patch(), sink

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (37): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, PeerTransportEvents, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes() (+29 more)

### Community 94 - "compareCodeUnits"
Cohesion: 0.15
Nodes (12): compareCodeUnits(), attestationQuorum(), computeCommitsRootHash(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf() (+4 more)

### Community 95 - "m18-pacing.test.ts"
Cohesion: 0.40
Nodes (4): demands(), game(), map, sink

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "react"
Cohesion: 0.13
Nodes (17): ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS, CostResource, RESOURCES, HoldCard(), HoldCardProps (+9 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "scaledMap.ts"
Cohesion: 0.10
Nodes (22): DeterministicMinHeap, computeRoadSegments(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf(), mirrorEast() (+14 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "determinism.test.ts"
Cohesion: 0.12
Nodes (8): CustomThing, engineRoot, wasmPath, manifestPath, root, sizeKb, targets, wasmSrc

### Community 107 - ".connect"
Cohesion: 0.10
Nodes (4): BroadcastChannelLike, RTCPeerConnectionLike, WebSocketLike, UnopenedWebSocket

### Community 108 - ".handleIncomingRaw"
Cohesion: 0.18
Nodes (7): exceedsSignalLimitOrForbidden(), isChunkEnvelopeCandidate(), isInternalFrameCandidate(), isRecord(), measureBoundedSignalValue(), sanitizeIceCandidateInit(), utf8ByteLength()

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.08
Nodes (41): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+33 more)

### Community 110 - "r9-ui.spec.ts"
Cohesion: 0.14
Nodes (10): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS, expectGuideAboveHold(), expectGuideBar() (+2 more)

### Community 111 - "summaries.ts"
Cohesion: 0.08
Nodes (36): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoverCard(), HoverCardProps (+28 more)

### Community 112 - "mpController.ts"
Cohesion: 0.08
Nodes (27): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot (+19 more)

### Community 113 - "m12-roads.spec.ts"
Cohesion: 0.10
Nodes (14): addLoopbackIceTwins(), NORTH_SEA_RIM_LABEL, openBandSettings(), openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, TWIN_FJORDS_HEX_COUNT (+6 more)

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (23): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), LAND_STYLE (+15 more)

### Community 115 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 117 - "turnSync.ts"
Cohesion: 0.05
Nodes (64): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+56 more)

### Community 118 - "m12-roads.test.ts"
Cohesion: 0.24
Nodes (9): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, serializeMapJson(), IMapGenerator, SEED_MATRIX (+1 more)

### Community 119 - "m10-recruitment.test.ts"
Cohesion: 0.19
Nodes (10): BUILDING_KINDS, advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords (+2 more)

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (10): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+2 more)

### Community 122 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 123 - "coords.ts"
Cohesion: 0.13
Nodes (17): computeRiverEdgePolylines(), hexEdgeDistance(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertHexDirection(), assertPositiveHexRadius(), axialToWorld() (+9 more)

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.15
Nodes (13): visibleBoardUnits(), BATTLE_DOCTRINES, GROUP_ORDERS, UnitFrame, battle(), engineRoot, KINDS, reg() (+5 more)

### Community 126 - "m11-income-projection.test.ts"
Cohesion: 0.21
Nodes (9): minimapWarbandMarkers(), map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, isWarbandVisibleToFaction() (+1 more)

### Community 127 - "m14-voyages.test.ts"
Cohesion: 0.19
Nodes (13): UnlockedShipClass, VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile() (+5 more)

### Community 130 - ".fromSeed"
Cohesion: 0.17
Nodes (9): createBotTurnRng(), SplitMix64, DILEMMA_MIN_GAP_TURNS, holds, map, state, triggersAt(), buildLargeBenchmarkMap() (+1 more)

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1054 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `m24-renderer-minor.test.ts`, `turnReportLines.ts`, `deployMemory.ts`, `.fromSeed`, `HexMap`, `m10-expeditions.test.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `Settlement`, `devServer.ts`, `m8-maps-suite.test.ts`, `worldScene.ts`, `client/package.json`, `App`, `m23-art-style.test.ts`, `classicTwinFjords.ts`, `m17-content.test.ts`, `hexNeighbors`, `warbands.ts`, `react-dom`, `m16-villages.test.ts`, `state/types.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `applyCommand`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `m11b-victory.test.ts`, `SettlementDrawer.tsx`, `mpController.ts`, `deployment.ts`, `BattleModal.tsx`, `package.json`, `m14-unit-unlocks.test.ts`, `m17-bot-battles.test.ts`, `r10-houses-recruit-queue.test.ts`, `m17-truce.test.ts`, `m18-pacing.test.ts`, `worker.test.ts`, `react`, `determinism.test.ts`, `warbandRenderer.ts`, `summaries.ts`, `mpController.ts`, `settlementOverlay.ts`, `turnSync.ts`, `m12-roads.test.ts`, `m10-recruitment.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `coords.ts`, `m21-battle-board.test.ts`, `m11-income-projection.test.ts`, `m14-voyages.test.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `m24-renderer-minor.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07575757575757576 - nodes in this community are weakly interconnected._
- **Why does `AxialCoord` connect `AxialCoord` to `m24-renderer-minor.test.ts`, `terrainMath.ts`, `index.ts`, `HexMap`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `@playwright/test`, `openBandPanel`, `expeditions.ts`, `worldScene.ts`, `classicTwinFjords.ts`, `m17-content.test.ts`, `hexNeighbors`, `warbands.ts`, `reducer.ts`, `m16-villages.test.ts`, `state/types.ts`, `siege.ts`, `MapEditorModal.tsx`, `applyCommand`, `m22-field-attack.test.ts`, `botPlanner.ts`, `saveCodec.ts`, `warbandRenderer.ts`, `m12-roads.spec.ts`, `settlementOverlay.ts`, `coords.ts`, `m14-voyages.test.ts`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `turnReportLines.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13852813852813853 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `m24-renderer-minor.test.ts`, `.fromSeed`, `terrainMath.ts`, `index.ts`, `proceduralGen.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `@playwright/test`, `openBandPanel`, `expeditions.ts`, `m8-maps-suite.test.ts`, `worldScene.ts`, `m23-art-style.test.ts`, `classicTwinFjords.ts`, `m17-content.test.ts`, `warbands.ts`, `reducer.ts`, `m16-villages.test.ts`, `state/types.ts`, `siege.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `applyCommand`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `m11b-victory.test.ts`, `SettlementDrawer.tsx`, `GameCommand`, `botPlanner.ts`, `createInitialState`, `BotWorkerClient`, `m14-unit-unlocks.test.ts`, `m17-bot-battles.test.ts`, `r10-houses-recruit-queue.test.ts`, `m17-truce.test.ts`, `compareCodeUnits`, `m18-pacing.test.ts`, `warbandRenderer.ts`, `m12-roads.spec.ts`, `settlementOverlay.ts`, `turnSync.ts`, `m12-roads.test.ts`, `m10-recruitment.test.ts`, `FirstTurnGuide.tsx`, `coords.ts`, `m11-income-projection.test.ts`, `m14-voyages.test.ts`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09401709401709402 - nodes in this community are weakly interconnected._