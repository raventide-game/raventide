# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 326 files · ~685,586 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3490 nodes · 12305 edges · 121 communities (112 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 304 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e6d68b70`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- turnReportLines.ts
- board.ts
- worldScene.ts
- createInitialState
- createWarbandRenderer
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- classicTwinFjords.ts
- villages.ts
- index.ts
- progression.ts
- compareCodeUnits
- helpers.ts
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
- worldScene.ts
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
- summaries.ts
- reducer.ts
- HexMap
- warband-reorganise.test.ts
- economy.ts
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
- combat/types.ts
- m22-field-attack.test.ts
- m14-seat-symmetry.test.ts
- m12-settlement-overlay.test.ts
- BotWorkerClient
- PeerId
- compilerOptions
- mpController.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- m5-progression-xp.test.ts
- package.json
- LandBattleInput
- expeditions.ts
- applyTurnBatch
- BattleBoard.tsx
- .acceptManualOffer
- saveCodec.ts
- validateWireMessage
- BroadcastChannelLike
- relay/tsconfig.json
- P2PWireMessage
- m8-procedural-gen.test.ts
- villageView.ts
- marchDestinations.ts
- turnSync.ts
- webrtcMesh.ts
- m11-income-projection.test.ts
- botPlanner.ts
- state/types.ts
- m12.spec.ts
- check-relay.mjs
- KnownSite
- worker.ts
- FakeWebSocket
- coords.ts
- m14-unit-unlocks.test.ts
- marchPlanning.ts
- mod.rs
- UnitSummary.tsx
- m14-thralls-feasts.test.ts
- .encodeOutgoingFrames
- warbandRenderer.ts
- determinism.test.ts
- FactionState
- build-wasm.mjs
- AtmosphereBundle
- .verifyAndDispatchSignal
- SettlementOverlayBundle
- granary-overflow.test.ts
- m9-sync-perf.test.ts
- m13.spec.ts
- m12-roads.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 154 edges
2. `App()` - 140 edges
3. `createInitialState()` - 129 edges
4. `GameState` - 126 edges
5. `vitest` - 116 edges
6. `applyTurnBatch()` - 114 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 94 edges
10. `TWIN_FJORDS_MAP` - 79 edges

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
Cohesion: 0.12
Nodes (24): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTerrainColor() (+16 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "turnReportLines.ts"
Cohesion: 0.10
Nodes (26): RESOURCES, after, before, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip (+18 more)

### Community 3 - "board.ts"
Cohesion: 0.11
Nodes (20): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, ambushFlags(), BoardUnitStats, deployLandBattle() (+12 more)

### Community 4 - "worldScene.ts"
Cohesion: 0.07
Nodes (31): cameraDistanceLimits(), createRoads(), DIRT, LANES, RoadsBundle, cycleHexGridMode(), HexGridMode, raycastTerrain() (+23 more)

### Community 5 - "createInitialState"
Cohesion: 0.07
Nodes (34): getOrBuildMap(), SplitMix64, createInitialState(), makeStartingRegiment(), createInitialDiplomaticRelations(), newState(), declaresWarOnTurn(), map (+26 more)

### Community 6 - "createWarbandRenderer"
Cohesion: 0.16
Nodes (15): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+7 more)

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.15
Nodes (16): EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup() (+8 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.07
Nodes (64): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+56 more)

### Community 10 - "classicTwinFjords.ts"
Cohesion: 0.13
Nodes (20): computeRiverEdgePolylines(), hexEdgeDistance(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertPositiveHexRadius(), axialToWorld(), setRiverOnEdge() (+12 more)

### Community 11 - "villages.ts"
Cohesion: 0.07
Nodes (46): map, stateWithWarbandOnVillage(), FoundSettlementModal(), trapTabFocus(), buildWarbandSummary(), describeWarbandStatus(), createStartingSettlement(), applyRegimentLosses() (+38 more)

### Community 12 - "index.ts"
Cohesion: 0.06
Nodes (73): ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, RENOWN_SOURCES, RenownSource, TurnEvent, DelayedEffectSpec, DILEMMA_CATALOG (+65 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (80): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+72 more)

### Community 14 - "compareCodeUnits"
Cohesion: 0.18
Nodes (10): compareCodeUnits(), attestationQuorum(), computeCommitsRootHash(), computeSlotsHash(), computeTurnRoster(), electCoordinatorExcluding(), electLowestPeerId(), majorityOf() (+2 more)

### Community 15 - "helpers.ts"
Cohesion: 0.08
Nodes (28): @playwright/test, DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, startDefaultGame() (+20 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.09
Nodes (26): AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1 (+18 more)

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

### Community 25 - "m11b-victory.test.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 28 - "MapDefinition"
Cohesion: 0.08
Nodes (30): compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, BUILTIN_MAPS, listBuiltinMaps(), MAX_MAP_JSON_BYTES (+22 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (22): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+14 more)

### Community 32 - "App.tsx"
Cohesion: 0.08
Nodes (41): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+33 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "worldScene.ts"
Cohesion: 0.08
Nodes (37): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+29 more)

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
Cohesion: 0.06
Nodes (11): Window, WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, LandContext (+3 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.16
Nodes (14): WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor() (+6 more)

### Community 45 - "PeerId"
Cohesion: 0.15
Nodes (9): buildStepResult(), computeTurnCommitHash(), electCoordinator(), isValidPeerId(), P2PTurnSyncSession, validateMpRevealCommands(), P2PStepResult, PeerId (+1 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "AxialCoord"
Cohesion: 0.07
Nodes (55): assertHexDirection(), hasRiverOnEdge(), HEX_DIRECTIONS, HexDirection, hexRing(), hexSpiral(), MAX_ABS_COORD, SQRT3 (+47 more)

### Community 48 - "summaries.ts"
Cohesion: 0.09
Nodes (29): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), buildRegimentStats(), buildRegimentTrait() (+21 more)

### Community 49 - "reducer.ts"
Cohesion: 0.05
Nodes (91): canAcceptProposalNow(), canProposeTreatyNow(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), BatchConflictTracker, builtinMapCache (+83 more)

### Community 50 - "HexMap"
Cohesion: 0.07
Nodes (53): FoundSettlementProps, BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner, workerScope (+45 more)

### Community 51 - "warband-reorganise.test.ts"
Cohesion: 0.24
Nodes (7): hird(), apply(), freeNeighbors(), newState(), split(), twinFjords, wb()

### Community 52 - "economy.ts"
Cohesion: 0.07
Nodes (65): CONSTRUCTION_TRACKS, formatSigned(), SettlementDrawer(), TRACK_LABEL, SETTLEMENT_TABS, SettlementTabId, SettlementTabs(), describeBuildingTier() (+57 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.10
Nodes (40): siegeRatio(), hashString32(), isHostileActionBlockedByTreaty(), addFactionRenown(), applyOutcomesToWarband(), applySiegeAssaultOutcome(), applyWarbandBattleOutcome(), assertSafeInt() (+32 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (36): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+28 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.06
Nodes (54): render(), TopBandProps, ZERO, ZERO_DELTAS, base, rowLabels(), ZERO, render() (+46 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.18
Nodes (15): TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath (+7 more)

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
Nodes (24): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+16 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (49): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+41 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.11
Nodes (20): BoardMarker, outcomes(), BATTLE_DOCTRINES, CombatRegimentInput, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS, NavalEnvironment (+12 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 67 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 68 - "m12-settlement-overlay.test.ts"
Cohesion: 0.13
Nodes (6): center, centerIdx, elementFromPoint, FakeElement, field, hexMap

### Community 70 - "PeerId"
Cohesion: 0.12
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), hasWebCryptoSubtle(), MultiplayerController, sanitizePlayerName(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.08
Nodes (40): FORBIDDEN_NAMES, JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder, textEncoder (+32 more)

### Community 73 - "deployment.ts"
Cohesion: 0.18
Nodes (14): LandPreset, BOARD_UNIT_STATS, BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine() (+6 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.12
Nodes (24): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+16 more)

### Community 77 - "m5-progression-xp.test.ts"
Cohesion: 0.09
Nodes (27): GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, MAX_WORKSHOP_MASTERY_XP, RankProgress, RankSpec, TRAINING_GAIN_FIELD_DRILL, TRAINING_GAIN_MEAD_HALL (+19 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "LandBattleInput"
Cohesion: 0.15
Nodes (13): BattleModalProps, LandBattleInput, LandBattleResult, NavalBattleInput, NavalBattleResult, ISimEngine, Season, UnlockedShipClass (+5 more)

### Community 80 - "expeditions.ts"
Cohesion: 0.07
Nodes (45): hasUnchartedSea(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach() (+37 more)

### Community 81 - "applyTurnBatch"
Cohesion: 0.05
Nodes (58): computeFactionVisibility(), formatCalendarLabel(), MONTH_PHASE_LABELS, monthInSeasonFor(), MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), applyCommand() (+50 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.13
Nodes (25): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), GLYPHS, Scenery(), SCENERY_PATHS (+17 more)

### Community 83 - ".acceptManualOffer"
Cohesion: 0.20
Nodes (3): PeerSigningIdentity, RTCPeerConnectionLike, serializeDescription()

### Community 84 - "saveCodec.ts"
Cohesion: 0.06
Nodes (72): isFaith(), isRealmName(), COORD_KEYS, decodeSaveFile(), DecodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes(), hasForbiddenKeys() (+64 more)

### Community 85 - "validateWireMessage"
Cohesion: 0.25
Nodes (18): hasForbiddenKeys(), hasOnlyAllowedKeys(), isKnownBuildingKind(), isKnownRegimentKind(), isKnownVoyageDestination(), isPlainObject(), isSafeInt(), isSafeString() (+10 more)

### Community 86 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "P2PWireMessage"
Cohesion: 0.37
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 89 - "m8-procedural-gen.test.ts"
Cohesion: 0.26
Nodes (8): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, IMapGenerator, SEED_MATRIX, SeedMatrixCase

### Community 90 - "villageView.ts"
Cohesion: 0.22
Nodes (14): village, ACTION_LABEL, ACTIONS, VillageActions(), VillageActionsProps, buildVillageSummary(), formatVillageFaith(), formatVillagePreview() (+6 more)

### Community 91 - "marchDestinations.ts"
Cohesion: 0.21
Nodes (9): distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, describeTargetPosition(), DIRECTION_NAMES, TargetHighlight() (+1 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.05
Nodes (60): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+52 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (44): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, PeerTransportEvents, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes() (+36 more)

### Community 94 - "m11-income-projection.test.ts"
Cohesion: 0.24
Nodes (8): minimapWarbandMarkers(), map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, isWarbandVisibleToFaction()

### Community 95 - "botPlanner.ts"
Cohesion: 0.08
Nodes (33): applyReplayedOrders(), BatchShadow, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+25 more)

### Community 96 - "state/types.ts"
Cohesion: 0.05
Nodes (54): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord() (+46 more)

### Community 97 - "m12.spec.ts"
Cohesion: 0.18
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 99 - "KnownSite"
Cohesion: 0.15
Nodes (6): MinimapBundle, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, KnownSite

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "coords.ts"
Cohesion: 0.40
Nodes (3): DeterministicMinHeap, computeRoadSegments(), traceRiver()

### Community 103 - "m14-unit-unlocks.test.ts"
Cohesion: 0.25
Nodes (8): RECRUITABLE_REGIMENT_KINDS, advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 104 - "marchPlanning.ts"
Cohesion: 0.33
Nodes (7): line(), lineRoutes(), furthestStop(), MarchRoute, MarchRouteFinder, MarchTurnPlan, planMarchTurns()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "UnitSummary.tsx"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 107 - "m14-thralls-feasts.test.ts"
Cohesion: 0.25
Nodes (6): advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.12
Nodes (29): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+21 more)

### Community 110 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 111 - "FactionState"
Cohesion: 0.07
Nodes (46): hold, BuildingSymbol(), HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow(), TierPips() (+38 more)

### Community 112 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 114 - ".verifyAndDispatchSignal"
Cohesion: 0.53
Nodes (3): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), decodeBytesBase64()

### Community 116 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 117 - "m9-sync-perf.test.ts"
Cohesion: 0.70
Nodes (4): verifyTurnHashChain(), benchmarkSync(), bestOfSync(), makeSlots()

### Community 119 - "m12-roads.spec.ts"
Cohesion: 0.12
Nodes (11): showCameraControls(), TWIN_FJORDS_TILE_COORDS, DebugWindow, findRoadTile(), RoadsDebug, Box, VIEWPORTS, expectGuideAboveHold() (+3 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 934 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `MapDefinition` to `minimap.ts`, `turnReportLines.ts`, `board.ts`, `worldScene.ts`, `createInitialState`, `createWarbandRenderer`, `m10-expeditions.test.ts`, `classicTwinFjords.ts`, `villages.ts`, `index.ts`, `progression.ts`, `devServer.ts`, `protocol.ts`, `m11b-victory.test.ts`, `FirstTurnGuide.tsx`, `m10-recruitment.test.ts`, `client/package.json`, `App.tsx`, `worldScene.ts`, `worldProps.ts`, `worker.ts`, `m17-content.test.ts`, `AxialCoord`, `summaries.ts`, `HexMap`, `warband-reorganise.test.ts`, `siege.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `combat/types.ts`, `m22-field-attack.test.ts`, `m14-seat-symmetry.test.ts`, `m12-settlement-overlay.test.ts`, `mpController.ts`, `deployment.ts`, `BattleModal.tsx`, `m5-progression-xp.test.ts`, `package.json`, `applyTurnBatch`, `saveCodec.ts`, `m8-procedural-gen.test.ts`, `villageView.ts`, `marchDestinations.ts`, `turnSync.ts`, `m11-income-projection.test.ts`, `state/types.ts`, `m14-unit-unlocks.test.ts`, `marchPlanning.ts`, `m14-thralls-feasts.test.ts`, `warbandRenderer.ts`, `determinism.test.ts`, `FactionState`, `granary-overflow.test.ts`, `m9-sync-perf.test.ts`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12315270935960591 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `mpController.ts`, `.encodeOutgoingFrames`, `.verifyAndDispatchSignal`, `.acceptManualOffer`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `turnReportLines.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10483870967741936 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `turnReportLines.ts`, `worldScene.ts`, `createInitialState`, `m10-expeditions.test.ts`, `proceduralGen.ts`, `classicTwinFjords.ts`, `villages.ts`, `index.ts`, `progression.ts`, `helpers.ts`, `terrainMath.ts`, `m11b-victory.test.ts`, `FirstTurnGuide.tsx`, `MapDefinition`, `m10-recruitment.test.ts`, `App.tsx`, `worldScene.ts`, `worldProps.ts`, `m17-content.test.ts`, `PeerId`, `AxialCoord`, `reducer.ts`, `warband-reorganise.test.ts`, `economy.ts`, `siege.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `m14-seat-symmetry.test.ts`, `m12-settlement-overlay.test.ts`, `BotWorkerClient`, `m5-progression-xp.test.ts`, `expeditions.ts`, `applyTurnBatch`, `saveCodec.ts`, `m8-procedural-gen.test.ts`, `villageView.ts`, `turnSync.ts`, `m11-income-projection.test.ts`, `botPlanner.ts`, `state/types.ts`, `coords.ts`, `m14-unit-unlocks.test.ts`, `m14-thralls-feasts.test.ts`, `warbandRenderer.ts`, `granary-overflow.test.ts`, `m9-sync-perf.test.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._