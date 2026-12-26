# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 305 files · ~674,941 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3560 nodes · 11593 edges · 128 communities (118 shown, 10 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 292 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d5e8b48c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- warbands.ts
- marchDestinations.ts
- m17-content.test.ts
- isValidGameState
- ProgressionModal.tsx
- WebRTC Mesh Transport
- warbands.ts
- proceduralGen.ts
- HexMap
- villages.ts
- m6-religion-dilemmas.test.ts
- progression.ts
- compareCodeUnits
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
- warbandRenderer.ts
- TerrainKind
- SettlementDrawer.tsx
- scaledMap.ts
- types.rs
- helpers.ts
- client/package.json
- encodeSaveFile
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
- WorldSceneHandle
- applyTurnBatch
- board.ts
- terrainPatterns.ts
- m16-villages.test.ts
- mpController.ts
- reducer.ts
- GameState
- m22-field-attack.test.ts
- m5-progression-xp.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m9-p2p-sync.test.ts
- simulate_land_battle
- MapEditorModal.tsx
- react
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- worldScene.ts
- m14-unit-unlocks.test.ts
- scripts
- FakeElement
- MapDefinition
- PeerId
- compilerOptions
- BattleBoard.tsx
- DiplomacyModal.tsx
- Sim WASM Crate
- BattleModal.tsx
- summaries.ts
- board.ts
- deployMemory.ts
- expeditions.ts
- createInitialState
- combat/types.ts
- FactionId
- applyTurnBatch
- deployment.ts
- .acceptManualOffer
- relay/tsconfig.json
- P2PTurnSyncSession
- TopBand.tsx
- voyages.ts
- WarbandRendererBundle
- turnSync.ts
- webrtcMesh.ts
- webrtcMesh.test.ts
- state/types.ts
- siege.ts
- @playwright/test
- check-relay.mjs
- Xoshiro128StarStar
- worker.ts
- FakeWebSocket
- turnReportLines.ts
- .encodeOutgoingFrames
- .verifyAndDispatchSignal
- mod.rs
- .connect
- m10-expeditions.test.ts
- m14-seat-symmetry.test.ts
- warbandLayout.ts
- hexNeighbors
- m14-voyages.test.ts
- FirstTurnGuide.tsx
- m17-bot-battles.test.ts
- App.tsx
- openBandPanel
- m12-settlement-overlay.test.ts
- worker.test.ts
- .fromSeed
- m12.spec.ts
- m22-field-attack.spec.ts
- build-wasm.mjs
- m17-truce.test.ts
- granary-overflow.test.ts
- reducer.ts
- SettlementOverlayBundle
- r8-ui.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 142 edges
2. `createInitialState()` - 119 edges
3. `GameState` - 118 edges
4. `applyTurnBatch()` - 109 edges
5. `vitest` - 108 edges
6. `P2PTurnSyncSession` - 97 edges
7. `FactionId` - 88 edges
8. `AxialCoord` - 82 edges
9. `executeCommandInPlace()` - 76 edges
10. `WebRtcMeshTransport` - 73 edges

## Surprising Connections (you probably didn't know these)
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts

## Import Cycles
- None detected.

## Communities (128 total, 10 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.11
Nodes (17): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+9 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "warbands.ts"
Cohesion: 0.09
Nodes (30): buildSyntheticMap(), assertHexDirection(), MAX_ABS_COORD, setRiverOnEdge(), ELEVATION_CLIMB_COST, EMBARK_COST, TERRAIN_SPECS, TERRAIN_TYPES (+22 more)

### Community 3 - "marchDestinations.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 4 - "m17-content.test.ts"
Cohesion: 0.17
Nodes (13): act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor(), inWinter() (+5 more)

### Community 5 - "isValidGameState"
Cohesion: 0.07
Nodes (63): compareAxial(), NORTHERN_EUROPE_MAP, MAX_MAP_JSON_BYTES, isFaith(), isRealmName(), MAX_FAITH_HOLDS, MAX_MAP_TILES, BOT_PERSONALITIES (+55 more)

### Community 6 - "ProgressionModal.tsx"
Cohesion: 0.06
Nodes (13): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+5 more)

### Community 8 - "warbands.ts"
Cohesion: 0.11
Nodes (21): hexEdgeDistance(), assertPositiveHexRadius(), axialToWorld(), HEX_DIRECTIONS, HexDirection, hexRing(), SQRT3, worldToAxial() (+13 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.10
Nodes (47): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+39 more)

### Community 10 - "HexMap"
Cohesion: 0.08
Nodes (34): findNeighborDirection(), AxialCoord, hexDistanceCoords(), IPathfinder, MAX_PATH_COST, PathResult, TsPathfinder, isTileValidForMode() (+26 more)

### Community 11 - "villages.ts"
Cohesion: 0.09
Nodes (42): village, map, stateWithWarbandOnVillage(), village, ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions() (+34 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.08
Nodes (43): applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_TRIGGER_CHANCE_PCT, DISCOVERY_REVEAL_RADIUS, queueDilemma(), recordHistory(), resolveDelayedConsequencesForTurn() (+35 more)

### Community 13 - "progression.ts"
Cohesion: 0.07
Nodes (71): ShipClass, computeSettlementYield(), resolveEconomyAndSeasonTurn(), getWarbandTrainingStatus(), resolveWarbandExperienceTurn(), BASE_SCHOLARS_PER_FACTION, computeFactionCaptureRenownBonus(), computeFactionCombatRenownBonusPct() (+63 more)

### Community 14 - "compareCodeUnits"
Cohesion: 0.15
Nodes (11): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), electLowestPeerId(), majorityOf() (+3 more)

### Community 15 - "botPlanner.ts"
Cohesion: 0.09
Nodes (29): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+21 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.09
Nodes (29): AxialBounds, BiomeSample, createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1, fbm2D() (+21 more)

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
Cohesion: 0.09
Nodes (37): createEmblemGeometry(), EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint, createSettlementOverlay() (+29 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "SettlementDrawer.tsx"
Cohesion: 0.04
Nodes (11): render(), settlement(), TREASURY, CONSTRUCTION_TRACKS, formatSigned(), regimentTypeTip(), SettlementDrawer(), SettlementDrawerProps (+3 more)

### Community 28 - "scaledMap.ts"
Cohesion: 0.09
Nodes (34): GameSetupScreenProps, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, createGrid(), MAP_SIZE_PRESETS, ValueNoise2D, RIVERS_OF_THE_RUS_MAP (+26 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "helpers.ts"
Cohesion: 0.13
Nodes (12): addLoopbackIceTwins(), DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL (+4 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (24): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+16 more)

### Community 32 - "encodeSaveFile"
Cohesion: 0.16
Nodes (16): TWIN_FJORDS_MAP, encodeSaveFile(), GAME_VERSION, SAVE_FORMAT_VERSION, engineRoot, wasmPath, engineRoot, wasmPath (+8 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.13
Nodes (13): AtmosphereBundle, buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01(), MAX_SMOKE_SOURCES, SEASON_GRADES, SeasonGrade (+5 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.12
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

### Community 44 - "applyTurnBatch"
Cohesion: 0.08
Nodes (39): after, before, TopBandProps, buildProvisionLines(), formatCalendarLabel(), MONTH_PHASE_LABELS, monthInSeasonFor(), MONTHS_PER_SEASON (+31 more)

### Community 45 - "board.ts"
Cohesion: 0.14
Nodes (15): visibleBoardUnits(), BATTLE_DOCTRINES, CombatRegimentInput, GROUP_ORDERS, UnitFrame, GarrisonPlan, battle(), engineRoot (+7 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "m16-villages.test.ts"
Cohesion: 0.11
Nodes (14): MP_PROTOCOL_VERSION, FOUNDING_CONSTANTS, getFoundingSiteBlock(), besideVillage(), botGame(), capital(), found(), foundingSite() (+6 more)

### Community 48 - "mpController.ts"
Cohesion: 0.13
Nodes (16): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder (+8 more)

### Community 49 - "reducer.ts"
Cohesion: 0.06
Nodes (71): BatchConflictTracker, RENOWN_SOURCES, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById, DilemmaCategory, DilemmaFaithChoice (+63 more)

### Community 50 - "GameState"
Cohesion: 0.14
Nodes (20): FoundSettlementProps, subtractCost(), TsBotPlanner, axialEquals(), GameCommand, GameState, UndoPlan, Settlement (+12 more)

### Community 51 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 52 - "m5-progression-xp.test.ts"
Cohesion: 0.10
Nodes (28): SettlementBuilding, advanceBuildingMastery(), computeWorkshopMasteryBonusPct(), computeWorkshopMasteryRank(), isWorkshopBuilding(), MAX_WORKSHOP_MASTERY_XP, RankSpec, TRAINING_GAIN_FIELD_DRILL (+20 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m9-p2p-sync.test.ts"
Cohesion: 0.07
Nodes (25): CHAIN_ENTRY_ALLOWED_KEYS, FORBIDDEN_KEYS, GENESIS_HASH, MAX_COMMANDS_PER_REVEAL, MAX_COMMIT_NONCE_LENGTH, MAX_MP_PLAYERS, MAX_PEER_ID_LENGTH, MAX_ROOM_ID_LENGTH (+17 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (36): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+28 more)

### Community 58 - "react"
Cohesion: 0.11
Nodes (21): EMBLEM_KINDS, ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile(), ChainArrow() (+13 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.08
Nodes (16): NavalBattleInput, NavalBattleResult, ISimEngine, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES, CustomThing, engineRoot (+8 more)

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
Cohesion: 0.07
Nodes (43): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+35 more)

### Community 65 - "worldScene.ts"
Cohesion: 0.05
Nodes (33): cameraDistanceLimits(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle, catmullRom1D(), computeRiverEdgePolylines() (+25 more)

### Community 66 - "m14-unit-unlocks.test.ts"
Cohesion: 0.16
Nodes (12): describeRecruitGear(), RecruitGearSummary, RECRUIT_GEAR_PER_BUILDING_TIER, RECRUITABLE_REGIMENT_KINDS, REGIMENT_RECRUIT_SPECS, advance(), capitalOf(), newState() (+4 more)

### Community 67 - "scripts"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 69 - "MapDefinition"
Cohesion: 0.13
Nodes (11): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+3 more)

### Community 70 - "PeerId"
Cohesion: 0.11
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BattleBoard.tsx"
Cohesion: 0.20
Nodes (14): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), KIND_SHORT, nearestEnemy(), BOARD_H (+6 more)

### Community 73 - "DiplomacyModal.tsx"
Cohesion: 0.08
Nodes (38): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord() (+30 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.04
Nodes (18): applyPlayerGearTier(), BattleModal(), BattleModalProps, buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS (+10 more)

### Community 77 - "summaries.ts"
Cohesion: 0.08
Nodes (36): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), FactionBadge(), HoverCard() (+28 more)

### Community 78 - "board.ts"
Cohesion: 0.25
Nodes (8): ambushFlags(), ATK_ZONE_MAX_X, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, HIRD, ROW_ORDER, startsHidden()

### Community 79 - "deployMemory.ts"
Cohesion: 0.22
Nodes (8): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing(), LandBattleInput

### Community 80 - "expeditions.ts"
Cohesion: 0.12
Nodes (29): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), pillageSettlement(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct() (+21 more)

### Community 81 - "createInitialState"
Cohesion: 0.05
Nodes (41): createInitialState(), makeStartingRegiment(), resolveMap(), newState(), endTurn(), newState(), RESOURCE_KEYS, SEEDS (+33 more)

### Community 82 - "combat/types.ts"
Cohesion: 0.17
Nodes (11): BattleWinner, CombatTerrainKind, DistanceBand, NAVAL_TACTICS, NavalEnvironment, NavalShipInput, NavalShipOutcome, NavalTactic (+3 more)

### Community 83 - "FactionId"
Cohesion: 0.11
Nodes (20): BatchShadow, M7MutableContext, FactionId, CovertCooldownEntry, CovertOpReport, DiplomaticProposal, DiplomaticRelation, ExpeditionView (+12 more)

### Community 84 - "applyTurnBatch"
Cohesion: 0.07
Nodes (32): applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf(), skippedEvent() (+24 more)

### Community 85 - "deployment.ts"
Cohesion: 0.36
Nodes (9): deployLandBattle(), applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine(), isAggressiveBot(), BattleDoctrine (+1 more)

### Community 86 - ".acceptManualOffer"
Cohesion: 0.16
Nodes (6): ManualSdpAnswerResult, ManualSdpOfferResult, PeerSigningIdentity, RTCPeerConnectionLike, serializeDescription(), MultiplayerModalProps

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "P2PTurnSyncSession"
Cohesion: 0.15
Nodes (12): buildStepResult(), CommittedTurnEntry, computeTurnCommitHash(), P2PTurnSyncSession, validateMpRevealCommands(), P2PSecurityViolation, P2PStepResult, PeerId (+4 more)

### Community 89 - "TopBand.tsx"
Cohesion: 0.09
Nodes (29): render(), TopBandProps, ZERO, ZERO_DELTAS, base, rowLabels(), computeTooltipShift(), Tooltip() (+21 more)

### Community 90 - "voyages.ts"
Cohesion: 0.10
Nodes (23): computeSeasonalWarbandMaxMp(), placeRecruitedRegiment(), resolveRecruitmentForTurn(), assertWarbandCanSail(), beginVoyage(), computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES (+15 more)

### Community 91 - "WarbandRendererBundle"
Cohesion: 0.22
Nodes (3): WarbandRendererBundle, ReachableTile, FactionVisibility

### Community 92 - "turnSync.ts"
Cohesion: 0.09
Nodes (54): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+46 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (42): isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly (+34 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.09
Nodes (24): bytesToHex(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce(), HANDSHAKE_TIMEOUT_MS (+16 more)

### Community 95 - "state/types.ts"
Cohesion: 0.13
Nodes (21): DilemmaModalProps, ReligionModalProps, PrngState, rotl32(), RenownSource, FactionState, IBotPlanner, NewGameConfig (+13 more)

### Community 96 - "siege.ts"
Cohesion: 0.10
Nodes (45): hashString32(), hexDistance(), isLandPassable(), computeSiegeYieldModifiers(), reorganiseStepCost(), revealUnexploredSite(), isHostileActionBlockedByTreaty(), degradeBuildingMasteryOnPillage() (+37 more)

### Community 97 - "@playwright/test"
Cohesion: 0.08
Nodes (13): @playwright/test, showCameraControls(), startDefaultGame(), Probe, BUTTONS, CAMERA, CHIPS, DebugWindow (+5 more)

### Community 99 - "Xoshiro128StarStar"
Cohesion: 0.17
Nodes (11): BotPersonalitySpec, canAcceptProposalNow(), canProposeTreatyNow(), isFaithRival(), isSameFaithCamp(), Xoshiro128StarStar, BotPersonality, hasAnyVassals() (+3 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "turnReportLines.ts"
Cohesion: 0.07
Nodes (40): DEFAULT_PLAYER_NAME, RESOURCES, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips() (+32 more)

### Community 104 - ".verifyAndDispatchSignal"
Cohesion: 0.53
Nodes (3): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), decodeBytesBase64()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - ".connect"
Cohesion: 0.12
Nodes (6): PeerTransportEvents, BroadcastChannelLike, isValidRelayUrl(), relayRoomUrl(), WebSocketLike, UnopenedWebSocket

### Community 107 - "m10-expeditions.test.ts"
Cohesion: 0.15
Nodes (16): EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup() (+8 more)

### Community 108 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 109 - "warbandLayout.ts"
Cohesion: 0.18
Nodes (14): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+6 more)

### Community 110 - "hexNeighbors"
Cohesion: 0.16
Nodes (15): hexNeighbors(), firstLegalMove(), hird(), baseState(), besiegedState(), duel(), openPair(), siegeState() (+7 more)

### Community 111 - "m14-voyages.test.ts"
Cohesion: 0.19
Nodes (13): UnlockedShipClass, VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile() (+5 more)

### Community 112 - "FirstTurnGuide.tsx"
Cohesion: 0.13
Nodes (14): minimapWarbandMarkers(), start, hexMap, state, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps (+6 more)

### Community 113 - "m17-bot-battles.test.ts"
Cohesion: 0.23
Nodes (10): holdGarrison(), minSiegeTurns(), siegeRatio(), autoResolveLandBattle(), computeBattleStrengths(), outcomes(), LandBattleResult, hasSiegeDefenders() (+2 more)

### Community 114 - "App.tsx"
Cohesion: 0.02
Nodes (30): App(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility(), INITIAL_CONFIG (+22 more)

### Community 115 - "openBandPanel"
Cohesion: 0.15
Nodes (13): openBandPanel(), tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), expectGuideAboveHold(), expectGuideBar() (+5 more)

### Community 116 - "m12-settlement-overlay.test.ts"
Cohesion: 0.22
Nodes (6): center, centerIdx, elementFromPoint, field, hexMap, overlay()

### Community 117 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 118 - ".fromSeed"
Cohesion: 0.17
Nodes (9): createBotTurnRng(), SplitMix64, DILEMMA_MIN_GAP_TURNS, holds, map, state, triggersAt(), buildLargeBenchmarkMap() (+1 more)

### Community 119 - "m12.spec.ts"
Cohesion: 0.18
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 121 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 122 - "m17-truce.test.ts"
Cohesion: 0.47
Nodes (5): game(), map, offered(), patch(), sink

### Community 123 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 124 - "reducer.ts"
Cohesion: 0.06
Nodes (73): BuildingTileProps, ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, commandPhase(), commandUnlockTier() (+65 more)

### Community 126 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1090 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `minimap.ts`, `warbands.ts`, `marchDestinations.ts`, `m17-content.test.ts`, `isValidGameState`, `proceduralGen.ts`, `HexMap`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `terrainMath.ts`, `devServer.ts`, `warbandRenderer.ts`, `SettlementDrawer.tsx`, `scaledMap.ts`, `client/package.json`, `encodeSaveFile`, `m23-art-style.test.ts`, `worldProps.ts`, `applyTurnBatch`, `board.ts`, `m16-villages.test.ts`, `GameState`, `m22-field-attack.test.ts`, `m5-progression-xp.test.ts`, `m9-p2p-sync.test.ts`, `react`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `worldScene.ts`, `m14-unit-unlocks.test.ts`, `scripts`, `DiplomacyModal.tsx`, `summaries.ts`, `deployMemory.ts`, `FactionId`, `applyTurnBatch`, `TopBand.tsx`, `turnSync.ts`, `webrtcMesh.test.ts`, `siege.ts`, `Xoshiro128StarStar`, `turnReportLines.ts`, `m10-expeditions.test.ts`, `m14-seat-symmetry.test.ts`, `warbandLayout.ts`, `hexNeighbors`, `m14-voyages.test.ts`, `FirstTurnGuide.tsx`, `m17-bot-battles.test.ts`, `App.tsx`, `m12-settlement-overlay.test.ts`, `worker.test.ts`, `.fromSeed`, `m17-truce.test.ts`, `granary-overflow.test.ts`, `reducer.ts`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10846560846560846 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `.encodeOutgoingFrames`, `.verifyAndDispatchSignal`, `.connect`, `mpController.ts`, `.acceptManualOffer`, `webrtcMesh.ts`, `webrtcMesh.test.ts`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `warbands.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0873015873015873 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `warbands.ts`, `m17-content.test.ts`, `isValidGameState`, `warbands.ts`, `proceduralGen.ts`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `botPlanner.ts`, `terrainMath.ts`, `warbandRenderer.ts`, `scaledMap.ts`, `helpers.ts`, `encodeSaveFile`, `m23-art-style.test.ts`, `worldProps.ts`, `applyTurnBatch`, `m16-villages.test.ts`, `reducer.ts`, `GameState`, `m22-field-attack.test.ts`, `m5-progression-xp.test.ts`, `m9-p2p-sync.test.ts`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `worldScene.ts`, `m14-unit-unlocks.test.ts`, `MapDefinition`, `DiplomacyModal.tsx`, `expeditions.ts`, `createInitialState`, `FactionId`, `applyTurnBatch`, `P2PTurnSyncSession`, `TopBand.tsx`, `turnSync.ts`, `state/types.ts`, `siege.ts`, `Xoshiro128StarStar`, `m10-expeditions.test.ts`, `m14-seat-symmetry.test.ts`, `hexNeighbors`, `m14-voyages.test.ts`, `FirstTurnGuide.tsx`, `m17-bot-battles.test.ts`, `openBandPanel`, `m12-settlement-overlay.test.ts`, `.fromSeed`, `m17-truce.test.ts`, `granary-overflow.test.ts`, `reducer.ts`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `isValidGameState` be split into smaller, more focused modules?**
  _Cohesion score 0.07111501316944688 - nodes in this community are weakly interconnected._