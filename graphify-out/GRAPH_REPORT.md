# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 332 files · ~687,355 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3578 nodes · 12349 edges · 128 communities (119 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 306 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `369eacdb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- m4-combat-siege.test.ts
- deployMemory.ts
- terrainMath.ts
- index.ts
- mpController.ts
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- coords.ts
- villages.ts
- index.ts
- progression.ts
- P2PTurnSyncSession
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
- visibility.ts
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
- LandBattleInput
- warbands.ts
- voyages.ts
- reducer.ts
- botPlanner.ts
- m16-villages.test.ts
- resourceDelta.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- siege.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- m12-roads.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- BattleModal.tsx
- m22-field-attack.test.ts
- m11b-victory-ui.test.ts
- FakeElement
- GameState
- PeerId
- compilerOptions
- mpController.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- m5-progression-xp.test.ts
- package.json
- m12.spec.ts
- expeditions.ts
- HexMap
- BattleBoard.tsx
- .acceptManualOffer
- saveCodec.ts
- HoldUpgradeCard.tsx
- warbandLayout.ts
- relay/tsconfig.json
- SettlementDrawer.tsx
- BroadcastChannelLike
- FactionState
- r10-houses-recruit-queue.test.ts
- turnSync.ts
- webrtcMesh.ts
- vitest
- granary-overflow.test.ts
- covert.ts
- worker.test.ts
- check-relay.mjs
- warband-reorganise.test.ts
- worker.ts
- FakeWebSocket
- scaledMap.ts
- m14-unit-unlocks.test.ts
- winter.ts
- mod.rs
- UnitSummary.tsx
- .connect
- .encodeOutgoingFrames
- warbandRenderer.ts
- determinism.test.ts
- summaries.ts
- MultiplayerModal.tsx
- m12-roads.spec.ts
- m24-renderer-minor.test.ts
- m14-voyages.test.ts
- m21-battle-board.test.ts
- m9-p2p-sync.test.ts
- isLandPassable
- m10-recruitment.test.ts
- turnReportHistory.ts
- prng.ts
- AtmosphereBundle
- botWorker.ts
- SettlementOverlayBundle
- m22-balance.test.ts
- m13.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 148 edges
2. `App()` - 142 edges
3. `GameState` - 119 edges
4. `vitest` - 119 edges
5. `createInitialState()` - 116 edges
6. `applyTurnBatch()` - 102 edges
7. `P2PTurnSyncSession` - 96 edges
8. `AxialCoord` - 95 edges
9. `FactionId` - 94 edges
10. `Settlement` - 76 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- None detected.

## Communities (128 total, 9 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.11
Nodes (23): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+15 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "m4-combat-siege.test.ts"
Cohesion: 0.11
Nodes (27): RESOURCES, after, before, flat, buildNextHint(), buildProvisionLines(), buildTurnReportLines(), buildVoyageLines() (+19 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.20
Nodes (9): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing(), CombatRegimentInput (+1 more)

### Community 4 - "terrainMath.ts"
Cohesion: 0.09
Nodes (33): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+25 more)

### Community 5 - "index.ts"
Cohesion: 0.04
Nodes (97): DiplomacyModalProps, BatchShadow, ShipClass, IVisibilityEngine, TsVisibilityEngine, ProceduralMapConfig, PrngState, BatchConflictTracker (+89 more)

### Community 6 - "mpController.ts"
Cohesion: 0.07
Nodes (32): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder (+24 more)

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.11
Nodes (10): bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), stateFor(), STRONG_REGIMENTS(), twinFjords (+2 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.10
Nodes (48): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+40 more)

### Community 10 - "coords.ts"
Cohesion: 0.09
Nodes (36): buildLargeMap(), buildSyntheticMap(), assertHexDirection(), compareAxial(), HEX_DIRECTIONS, HexDirection, hexRing(), MAX_ABS_COORD (+28 more)

### Community 11 - "villages.ts"
Cohesion: 0.09
Nodes (42): map, stateWithWarbandOnVillage(), FoundSettlementModal(), trapTabFocus(), ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions() (+34 more)

### Community 12 - "index.ts"
Cohesion: 0.05
Nodes (69): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, formatSigned() (+61 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (87): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+79 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.15
Nodes (11): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), electLowestPeerId(), majorityOf() (+3 more)

### Community 15 - "helpers.ts"
Cohesion: 0.12
Nodes (18): encodeSaveFile(), loadSimWasm(), @playwright/test, DEFAULT_GAME_SEED, openBandMenu(), openBandPanel(), openBandSettings(), openSettlementTab() (+10 more)

### Community 16 - "RecruitTab.tsx"
Cohesion: 0.11
Nodes (22): render(), hold, describeRecruitGear(), RecruitGearSummary, QUANTITIES, QUICK_SCOUT_COUNTS, recruitBlockers(), RecruitQueue() (+14 more)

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
Cohesion: 0.19
Nodes (12): tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS (+4 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "visibility.ts"
Cohesion: 0.11
Nodes (9): WarbandRendererBundle, ReachableTile, FactionVisibility, hasLineOfSight(), isNudgedLineClear(), roundIntDiv(), VISIBILITY_UNEXPLORED, VisibilityLabel (+1 more)

### Community 28 - "MapDefinition"
Cohesion: 0.09
Nodes (24): MapEditorModalProps, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, BUILTIN_MAPS, listBuiltinMaps(), MAX_MAP_JSON_BYTES (+16 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "worldScene.ts"
Cohesion: 0.06
Nodes (36): pointScaleFor(), seasonGrade(), cameraDistanceLimits(), menuPanOffset(), createRoads(), DIRT, LANES, RoadsBundle (+28 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (22): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+14 more)

### Community 32 - "App.tsx"
Cohesion: 0.05
Nodes (59): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+51 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.13
Nodes (19): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+11 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.12
Nodes (32): hashCoords(), buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern() (+24 more)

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
Cohesion: 0.07
Nodes (18): Window, WorldSceneHandle, line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor() (+10 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.17
Nodes (13): act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor(), inWinter() (+5 more)

### Community 45 - "P2PTurnSyncSession"
Cohesion: 0.14
Nodes (12): buildStepResult(), CommittedTurnEntry, computeTurnCommitHash(), P2PTurnSyncSession, validateMpRevealCommands(), P2PSecurityViolation, P2PStepResult, PeerId (+4 more)

### Community 46 - "LandBattleInput"
Cohesion: 0.14
Nodes (15): BattleModalProps, LandBattleInput, LandBattleResult, NavalBattleInput, NavalBattleResult, ISimEngine, Season, UnlockedShipClass (+7 more)

### Community 47 - "warbands.ts"
Cohesion: 0.11
Nodes (27): IPathfinder, MAX_PATH_COST, TsPathfinder, computeStepCost(), ELEVATION_CLIMB_COST, EMBARK_COST, isTileValidForMode(), MIN_STEP_COST (+19 more)

### Community 48 - "voyages.ts"
Cohesion: 0.10
Nodes (21): computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_DESTINATION_SPECS (+13 more)

### Community 49 - "reducer.ts"
Cohesion: 0.05
Nodes (79): computeFactionVisibility(), formatCalendarLabel(), applyCommand(), applyTurnBatch(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded() (+71 more)

### Community 50 - "botPlanner.ts"
Cohesion: 0.07
Nodes (47): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, canAcceptProposalNow(), canProposeTreatyNow(), chooseDilemmaOption() (+39 more)

### Community 51 - "m16-villages.test.ts"
Cohesion: 0.19
Nodes (11): FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor(), map (+3 more)

### Community 52 - "resourceDelta.ts"
Cohesion: 0.27
Nodes (8): MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, computeMonthlyProduction(), computeResourceDeltas(), subtract(), ZERO, computeMonthlySettlementYield()

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.12
Nodes (39): siegeRatio(), withDefaultOrders(), hashString32(), computeSiegeYieldModifiers(), isHostileActionBlockedByTreaty(), computeSeasonalWarbandMaxMp(), placeRecruitedRegiment(), SEASON_MODIFIERS (+31 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.12
Nodes (44): village, ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES (+36 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.12
Nodes (26): render(), TopBandProps, ZERO, ZERO_DELTAS, Icon(), IconName, computeTooltipShift(), Tooltip() (+18 more)

### Community 59 - "m12-roads.test.ts"
Cohesion: 0.08
Nodes (18): GAME_VERSION, SAVE_FORMAT_VERSION, engineRoot, GLYPHS, LINE, wasmPath, engineRoot, wasmPath (+10 more)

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
Cohesion: 0.08
Nodes (40): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+32 more)

### Community 65 - "BattleModal.tsx"
Cohesion: 0.10
Nodes (26): DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS, LAND_PRESETS, LandBattleContext, LandPreset, LiveSiegeBattleMeta (+18 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.12
Nodes (8): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, settled()

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.24
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+2 more)

### Community 69 - "GameState"
Cohesion: 0.12
Nodes (26): FoundSettlementProps, chooseVillageAction(), holdGarrison(), nearestSettlementDistanceBetween(), subtractCost(), TsBotPlanner, wantsVillageSettlement(), autoResolveLandBattle() (+18 more)

### Community 70 - "PeerId"
Cohesion: 0.12
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.08
Nodes (24): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+16 more)

### Community 73 - "deployment.ts"
Cohesion: 0.15
Nodes (17): ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle() (+9 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.14
Nodes (21): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), unpinned(), battleHeadline() (+13 more)

### Community 77 - "m5-progression-xp.test.ts"
Cohesion: 0.10
Nodes (26): SettlementBuilding, MAX_WORKSHOP_MASTERY_XP, RankProgress, RankSpec, TRAINING_GAIN_FIELD_DRILL, TRAINING_GAIN_MEAD_HALL, TRAINING_GAIN_YARD, VETERAN_MUSCLE_MEMORY_FLOOR_XP (+18 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m12.spec.ts"
Cohesion: 0.12
Nodes (9): showCameraControls(), TWIN_FJORDS_LAND_TARGET, BUTTONS, CAMERA, CHIPS, RenderStats, WarbandRenderState, Box (+1 more)

### Community 80 - "expeditions.ts"
Cohesion: 0.12
Nodes (29): hasUnchartedSea(), applyPillageLoot(), assertSafeInt(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower() (+21 more)

### Community 81 - "HexMap"
Cohesion: 0.04
Nodes (61): HexMap, TWIN_FJORDS_MAP, createInitialState(), advance(), newState(), twinFjords, endTurn(), newState() (+53 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.18
Nodes (19): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+11 more)

### Community 83 - ".acceptManualOffer"
Cohesion: 0.21
Nodes (3): PeerSigningIdentity, RTCPeerConnectionLike, serializeDescription()

### Community 84 - "saveCodec.ts"
Cohesion: 0.11
Nodes (49): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+41 more)

### Community 85 - "HoldUpgradeCard.tsx"
Cohesion: 0.20
Nodes (16): BuildingSymbol(), HallSymbol(), BuildingTile(), BuildingTileProps, ChainArrow(), TierPips(), CostAmounts, CostList() (+8 more)

### Community 86 - "warbandLayout.ts"
Cohesion: 0.14
Nodes (18): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+10 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "SettlementDrawer.tsx"
Cohesion: 0.11
Nodes (29): render(), settlement(), TREASURY, BUILDING_FLAVOUR, HoldCard(), HoldCardProps, CONSTRUCTION_TRACKS, formatSigned() (+21 more)

### Community 89 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 90 - "FactionState"
Cohesion: 0.26
Nodes (12): HoldUpgradeCardProps, ProgressionModalProps, RecruitTabProps, SettlementDrawerProps, FactionState, DilemmaHistoryEntry, FactionTreasury, RecruitmentOrder (+4 more)

### Community 91 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.11
Nodes (6): cancel(), capitalOf(), map, patch(), recruit(), withBuildings()

### Community 92 - "turnSync.ts"
Cohesion: 0.09
Nodes (51): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+43 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (40): isValidPeerId(), isValidPublicKeyJwk(), sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly (+32 more)

### Community 94 - "vitest"
Cohesion: 0.22
Nodes (9): ZERO, BUILDING_SYMBOL_KINDS, SYMBOL_PARTS, BAND_COUNTERS, ICON_NAMES, ICONS, SYMBOL_INK, SYMBOL_PALETTE (+1 more)

### Community 95 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 96 - "covert.ts"
Cohesion: 0.09
Nodes (34): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+26 more)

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

### Community 102 - "scaledMap.ts"
Cohesion: 0.10
Nodes (23): DeterministicMinHeap, ValueNoise2D, computeRoadSegments(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf() (+15 more)

### Community 103 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 104 - "winter.ts"
Cohesion: 0.26
Nodes (11): announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity(), isSeaIced(), WINTER_CONSTANTS, WINTER_DISASTERS (+3 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "UnitSummary.tsx"
Cohesion: 0.39
Nodes (7): HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), VillageSummary

### Community 107 - ".connect"
Cohesion: 0.22
Nodes (4): PeerTransportEvents, TransportStatus, isValidRelayUrl(), relayRoomUrl()

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.07
Nodes (45): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+37 more)

### Community 110 - "determinism.test.ts"
Cohesion: 0.13
Nodes (6): CustomThing, engineRoot, wasmPath, allocAndWrite(), RawWasmExports, readFramedBytes()

### Community 111 - "summaries.ts"
Cohesion: 0.09
Nodes (28): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), buildRegimentStats(), buildRegimentTrait() (+20 more)

### Community 112 - "MultiplayerModal.tsx"
Cohesion: 0.29
Nodes (9): DEFAULT_RELAY_URL, ManualSdpAnswerResult, ManualSdpOfferResult, MP_MODAL_TABS, MpModalTab, MultiplayerModal(), MultiplayerModalProps, parseSeed() (+1 more)

### Community 113 - "m12-roads.spec.ts"
Cohesion: 0.10
Nodes (11): NORTH_SEA_RIM_LABEL, openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), TWIN_FJORDS_TILE_COORDS, KeyboardDebugWindow, DebugWindow, RoadsDebug (+3 more)

### Community 114 - "m24-renderer-minor.test.ts"
Cohesion: 0.11
Nodes (20): MENU_PAN_REACH, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, coordOf(), field, fills() (+12 more)

### Community 115 - "m14-voyages.test.ts"
Cohesion: 0.16
Nodes (10): advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold(), newState(), runVoyage() (+2 more)

### Community 116 - "m21-battle-board.test.ts"
Cohesion: 0.29
Nodes (7): visibleBoardUnits(), UnitFrame, battle(), engineRoot, KINDS, reg(), wasmPath

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.09
Nodes (15): GENESIS_HASH, ReconnectRequestMessage, verifyTurnHashChain(), VoteBotTakeoverMessage, IBotPlanner, BUILDING_SPECS, engineRoot, make4PeerSessions() (+7 more)

### Community 118 - "isLandPassable"
Cohesion: 0.15
Nodes (16): hexNeighbors(), isLandPassable(), reorganiseStepCost(), baseState(), besiegedState(), duel(), map, openPair() (+8 more)

### Community 119 - "m10-recruitment.test.ts"
Cohesion: 0.11
Nodes (7): capitalOf(), EXPECTED_TRACKS, recruit(), start(), twinFjords, withSettlement(), withTrainingYard()

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "prng.ts"
Cohesion: 0.33
Nodes (3): rotl32(), SplitMix64, buildLargeVisibilityMap()

### Community 123 - "botWorker.ts"
Cohesion: 0.13
Nodes (11): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+3 more)

### Community 125 - "m22-balance.test.ts"
Cohesion: 0.40
Nodes (4): engineRoot, KINDS, TERRAINS, wasmPath

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Archers`, `HirdWarriors`, `Huskarls`, `Scouts`, `Spearmen` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 993 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `HexMap` to `minimap.ts`, `m4-combat-siege.test.ts`, `deployMemory.ts`, `terrainMath.ts`, `index.ts`, `m10-expeditions.test.ts`, `proceduralGen.ts`, `coords.ts`, `villages.ts`, `index.ts`, `progression.ts`, `RecruitTab.tsx`, `devServer.ts`, `MapDefinition`, `worldScene.ts`, `client/package.json`, `App.tsx`, `m23-art-style.test.ts`, `worldProps.ts`, `AxialCoord`, `m17-content.test.ts`, `warbands.ts`, `reducer.ts`, `m16-villages.test.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `m12-roads.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `m11b-victory-ui.test.ts`, `GameState`, `mpController.ts`, `deployment.ts`, `BattleModal.tsx`, `m5-progression-xp.test.ts`, `package.json`, `HoldUpgradeCard.tsx`, `warbandLayout.ts`, `SettlementDrawer.tsx`, `r10-houses-recruit-queue.test.ts`, `turnSync.ts`, `vitest`, `granary-overflow.test.ts`, `covert.ts`, `worker.test.ts`, `warband-reorganise.test.ts`, `m14-unit-unlocks.test.ts`, `warbandRenderer.ts`, `determinism.test.ts`, `summaries.ts`, `m24-renderer-minor.test.ts`, `m14-voyages.test.ts`, `m21-battle-board.test.ts`, `m9-p2p-sync.test.ts`, `isLandPassable`, `m10-recruitment.test.ts`, `turnReportHistory.ts`, `m22-balance.test.ts`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Archers`, `HirdWarriors`, `Huskarls` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11397849462365592 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `m4-combat-siege.test.ts`, `terrainMath.ts`, `index.ts`, `mpController.ts`, `proceduralGen.ts`, `coords.ts`, `villages.ts`, `index.ts`, `progression.ts`, `helpers.ts`, `openBandPanel`, `visibility.ts`, `MapDefinition`, `worldScene.ts`, `App.tsx`, `m23-art-style.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `P2PTurnSyncSession`, `warbands.ts`, `reducer.ts`, `botPlanner.ts`, `m16-villages.test.ts`, `resourceDelta.ts`, `siege.ts`, `m12-roads.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `GameState`, `m5-progression-xp.test.ts`, `expeditions.ts`, `turnSync.ts`, `granary-overflow.test.ts`, `scaledMap.ts`, `m14-unit-unlocks.test.ts`, `warbandRenderer.ts`, `m24-renderer-minor.test.ts`, `m9-p2p-sync.test.ts`, `isLandPassable`, `botWorker.ts`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `m4-combat-siege.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10795454545454546 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `index.ts`, `PeerId`, `mpController.ts`, `GameState`, `MapDefinition`, `P2PTurnSyncSession`, `HexMap`, `m9-p2p-sync.test.ts`, `turnSync.ts`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._