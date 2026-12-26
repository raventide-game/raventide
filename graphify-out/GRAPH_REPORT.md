# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 332 files · ~687,355 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3514 nodes · 12381 edges · 132 communities (123 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 306 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7be7a405`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- m4-combat-siege.test.ts
- deployMemory.ts
- terrainMath.ts
- diplomacy.ts
- mpController.ts
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- classicTwinFjords.ts
- villages.ts
- index.ts
- progression.ts
- P2PTurnSyncSession
- helpers.ts
- warbandRenderer.ts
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
- FirstTurnGuide.tsx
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
- P2PWireMessage
- terrainPatterns.ts
- warbands.ts
- voyages.ts
- reducer.ts
- botPlanner.ts
- m16-villages.test.ts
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
- m11b-victory-ui.test.ts
- FakeElement
- HexMap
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
- createInitialState
- BattleBoard.tsx
- .acceptManualOffer
- saveCodec.ts
- m12-roads.test.ts
- warbandLayout.ts
- relay/tsconfig.json
- SettlementDrawer.tsx
- .getTile
- villageView.ts
- r10-houses-recruit-queue.test.ts
- turnSync.ts
- webrtcMesh.ts
- vitest
- GameState
- covert.ts
- worker.test.ts
- check-relay.mjs
- warband-reorganise.test.ts
- worker.ts
- FakeWebSocket
- DeterministicMinHeap
- m14-unit-unlocks.test.ts
- .handleSignalEnvelope
- mod.rs
- UnitSummary.tsx
- applyTurnBatch
- .encodeOutgoingFrames
- settlementOverlay.ts
- determinism.test.ts
- summaries.ts
- build-wasm.mjs
- m12-roads.spec.ts
- m24-renderer-minor.test.ts
- m14-voyages.test.ts
- .getTileIndex
- m9-p2p-sync.test.ts
- hexNeighbors
- m10-recruitment.test.ts
- turnReportHistory.ts
- .fromSeed
- saveStorage.ts
- BotWorkerClient
- board.ts
- marchPlanning.ts
- RegimentArchetype
- m17-truce.test.ts
- m11-resource-delta.test.ts
- m14-seat-symmetry.test.ts
- keyboard-map.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 155 edges
2. `App()` - 142 edges
3. `createInitialState()` - 130 edges
4. `GameState` - 126 edges
5. `vitest` - 119 edges
6. `applyTurnBatch()` - 114 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 94 edges
10. `TWIN_FJORDS_MAP` - 80 edges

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
Cohesion: 0.11
Nodes (18): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+10 more)

### Community 1 - "SimRegiment"
Cohesion: 0.22
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "m4-combat-siege.test.ts"
Cohesion: 0.08
Nodes (37): RESOURCES, after, before, renderDilemma(), flat, BattleModalProps, DilemmaModal(), formatEffectChips() (+29 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.24
Nodes (6): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, isAmbushing()

### Community 4 - "terrainMath.ts"
Cohesion: 0.09
Nodes (37): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+29 more)

### Community 5 - "diplomacy.ts"
Cohesion: 0.06
Nodes (61): canAcceptProposalNow(), canProposeTreatyNow(), ACTIVE_TREATY_KINDS, adjustDiplomaticTrust(), ALLIANCE_TRADE_BONUS_PCT, assertValidTurn(), BREAKABLE_TREATY_KINDS, breakTreaty() (+53 more)

### Community 6 - "mpController.ts"
Cohesion: 0.10
Nodes (29): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder (+21 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.17
Nodes (3): TransportStatus, serializeDescription(), WebRtcMeshTransport

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.16
Nodes (15): EXPEDITION_RANGE_BY_SHIP, WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn() (+7 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.07
Nodes (66): hexDistanceCoords(), isWaterTerrain(), NORTH_SEA_RIM_ROWS, addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile() (+58 more)

### Community 10 - "classicTwinFjords.ts"
Cohesion: 0.21
Nodes (11): buildTwinFjordsMap(), charToTerrain(), CLASSIC_TWIN_FJORDS_MAP, LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial(), RIVER_OFFSET_PAIRS, SETTLEMENT_METADATA (+3 more)

### Community 11 - "villages.ts"
Cohesion: 0.17
Nodes (21): map, FoundSettlementModal(), applyRegimentLosses(), collectTribute(), countMen(), FOUNDED_NAMES, FOUNDING_CONSTANTS, foundSettlement() (+13 more)

### Community 12 - "index.ts"
Cohesion: 0.05
Nodes (80): CATEGORY_LABELS, EffectChip, SIGNED_EFFECT_METRICS, RENOWN_SOURCES, DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES (+72 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (80): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+72 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.11
Nodes (16): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding() (+8 more)

### Community 15 - "helpers.ts"
Cohesion: 0.13
Nodes (11): @playwright/test, addLoopbackIceTwins(), DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandSettings(), RIVERS_OF_THE_RUS_LABEL, startDefaultGame() (+3 more)

### Community 16 - "warbandRenderer.ts"
Cohesion: 0.12
Nodes (26): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+18 more)

### Community 17 - "land.rs"
Cohesion: 0.06
Nodes (34): a_rout_shakes_nearby_friends_only(), allocate_capped_kills(), ATK_ZONE_MAX_X, BOARD_H, BOARD_W, BP, DEF_ZONE_MIN_X, DIRS (+26 more)

### Community 18 - "WASM Memory ABI"
Cohesion: 0.12
Nodes (24): alloc_and_dealloc_handle_invalid_layouts_and_null_safely(), alloc_bytes(), alloc_frame(), alloc_framed_ok(), dealloc_bytes(), FRAME_HEADER_LEN, pack_and_free_frame(), pack_frame() (+16 more)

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
Cohesion: 0.08
Nodes (22): BUILD_IKM, decrypt_save(), DecryptedSave, derive_save_key(), different_salt_or_nonce_produces_different_ciphertext(), encrypt_save(), flipping_any_single_byte_in_entire_save_rejects_load(), GCM_TAG_LEN (+14 more)

### Community 24 - "Deploy CI Workflow"
Cohesion: 0.06
Nodes (32): runs-on, steps, concurrency, cancel-in-progress, group, environment, needs, runs-on (+24 more)

### Community 25 - "openBandPanel"
Cohesion: 0.15
Nodes (14): openBandPanel(), tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, selectHird(), nearestVillage(), expectGuideAboveHold() (+6 more)

### Community 26 - "TerrainKind"
Cohesion: 0.12
Nodes (17): band_from_distance(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+9 more)

### Community 27 - "FirstTurnGuide.tsx"
Cohesion: 0.17
Nodes (16): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+8 more)

### Community 28 - "MapDefinition"
Cohesion: 0.08
Nodes (23): compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, MAP_SIZE_PRESETS, BUILTIN_MAPS, listBuiltinMaps(), MAX_MAP_JSON_BYTES (+15 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "worldScene.ts"
Cohesion: 0.07
Nodes (26): createRoads(), DIRT, LANES, RoadsBundle, HexGridMode, TerrainField, WATER_LEVEL, createTerrainMesh() (+18 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (21): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+13 more)

### Community 32 - "App.tsx"
Cohesion: 0.09
Nodes (39): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+31 more)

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
Cohesion: 0.11
Nodes (23): hashCoords(), HEX_RADIUS, TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock() (+15 more)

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
Cohesion: 0.06
Nodes (12): Window, WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, SavedMarchOrder (+4 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.13
Nodes (19): announceWinter(), getWinterDisaster(), getWinterSeverity(), isSeaIced(), WINTER_CONSTANTS, winterPlan(), act(), advance() (+11 more)

### Community 45 - "P2PWireMessage"
Cohesion: 0.31
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "warbands.ts"
Cohesion: 0.07
Nodes (53): HEX_DIRECTIONS, hexRing(), hexSpiral(), MAX_ABS_COORD, IPathfinder, MAX_PATH_COST, TsPathfinder, computeStepCost() (+45 more)

### Community 48 - "voyages.ts"
Cohesion: 0.11
Nodes (19): computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_DESTINATION_SPECS (+11 more)

### Community 49 - "reducer.ts"
Cohesion: 0.09
Nodes (41): hexDistance(), assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), BatchConflictTracker, builtinMapCache, commandPhase(), commandUnlockTier() (+33 more)

### Community 50 - "botPlanner.ts"
Cohesion: 0.08
Nodes (39): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+31 more)

### Community 51 - "m16-villages.test.ts"
Cohesion: 0.21
Nodes (10): besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor(), map, newGame() (+2 more)

### Community 52 - "economy.ts"
Cohesion: 0.08
Nodes (38): RecruitQueue(), TopBandProps, computeSiegeYieldModifiers(), computeMonthlyProduction(), computeResourceDeltas(), ResourceDeltas, subtract(), ZERO (+30 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.17
Nodes (25): RiverEdgeRef, HexDirection, isLandPassable(), isHostileActionBlockedByTreaty(), addFactionRenown(), applyOutcomesToWarband(), applySiegeAssaultOutcome(), applyWarbandBattleOutcome() (+17 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed(), fast_scouts_close_on_kiters_and_stamina_drain_is_symmetric() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (37): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+29 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.11
Nodes (25): render(), TopBandProps, ZERO, ZERO_DELTAS, hexMap, state, HoldCard(), HoldCardProps (+17 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.15
Nodes (18): TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath (+10 more)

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
Cohesion: 0.18
Nodes (17): canUndoLastCommand(), planUndo(), replayCommands(), undoLastCommand(), advance(), apply(), buildCommand(), builtTrainingYard() (+9 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (58): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+50 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.09
Nodes (23): visibleBoardUnits(), BATTLE_DOCTRINES, BattleWinner, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS, NavalEnvironment, NavalShipInput (+15 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.24
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+2 more)

### Community 69 - "HexMap"
Cohesion: 0.06
Nodes (39): FoundSettlementProps, BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner, workerScope (+31 more)

### Community 70 - "PeerId"
Cohesion: 0.12
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), IPeerTransport, P2PSessionSnapshot, PeerId

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.07
Nodes (26): bytesToHex(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce(), HANDSHAKE_TIMEOUT_MS, ICE_DISCONNECT_GRACE_MS (+18 more)

### Community 73 - "deployment.ts"
Cohesion: 0.18
Nodes (15): LandPreset, BOARD_UNIT_STATS, BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine() (+7 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.12
Nodes (31): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+23 more)

### Community 77 - "m5-progression-xp.test.ts"
Cohesion: 0.09
Nodes (29): GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, advanceBuildingMastery(), degradeBuildingMasteryOnPillage(), isWorkshopBuilding(), MAX_WORKSHOP_MASTERY_XP, RankProgress (+21 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m12.spec.ts"
Cohesion: 0.10
Nodes (11): showCameraControls(), TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, BUTTONS, CAMERA, CHIPS, RenderStats (+3 more)

### Community 80 - "expeditions.ts"
Cohesion: 0.14
Nodes (26): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct() (+18 more)

### Community 81 - "createInitialState"
Cohesion: 0.07
Nodes (33): stateWithWarbandOnVillage(), getOrBuildMap(), MONTHS_PER_YEAR, createInitialState(), makeStartingRegiment(), resolveMap(), newState(), twinFjords (+25 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.19
Nodes (18): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+10 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (62): NavalBattleResult, isFaith(), isRealmName(), ISimEngine, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions (+54 more)

### Community 85 - "m12-roads.test.ts"
Cohesion: 0.14
Nodes (13): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, serializeMapJson(), IMapGenerator, engineRoot (+5 more)

### Community 86 - "warbandLayout.ts"
Cohesion: 0.16
Nodes (15): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+7 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "SettlementDrawer.tsx"
Cohesion: 0.08
Nodes (50): render(), settlement(), TREASURY, render(), BuildingSymbol(), HallSymbol(), BUILDING_FLAVOUR, BuildingTile() (+42 more)

### Community 89 - ".getTile"
Cohesion: 0.25
Nodes (13): withDefaultOrders(), hashString32(), buildSiegeAssaultInput(), buildSiegeSallyOutInput(), buildWarbandBattleInput(), collectSiegeDefenderRegiments(), hasRiverBetween(), coastal() (+5 more)

### Community 90 - "villageView.ts"
Cohesion: 0.18
Nodes (17): village, village, ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions(), VillageActionsProps, buildVillageSummary() (+9 more)

### Community 91 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.23
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 92 - "turnSync.ts"
Cohesion: 0.09
Nodes (52): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+44 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (41): isValidPublicKeyJwk(), PeerTransportEvents, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly (+33 more)

### Community 94 - "vitest"
Cohesion: 0.14
Nodes (12): rootEl, ZERO, BUILDING_SYMBOL_KINDS, SYMBOL_PARTS, BAND_COUNTERS, ICON_NAMES, ICONS, SYMBOL_INK (+4 more)

### Community 95 - "GameState"
Cohesion: 0.07
Nodes (47): DilemmaModalProps, HoldUpgradeCardProps, RecruitTabProps, ReligionModalProps, BatchShadow, PrngState, M7MutableContext, RenownSource (+39 more)

### Community 96 - "covert.ts"
Cohesion: 0.08
Nodes (36): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord() (+28 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "warband-reorganise.test.ts"
Cohesion: 0.12
Nodes (11): isUndoableCommand(), hird(), apply(), map, newState(), apply(), freeNeighbors(), newState() (+3 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 103 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 104 - ".handleSignalEnvelope"
Cohesion: 0.23
Nodes (5): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), isValidPeerId(), PeerPublicKeyJwk, decodeBytesBase64()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "UnitSummary.tsx"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 107 - "applyTurnBatch"
Cohesion: 0.09
Nodes (26): applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf(), skippedEvent() (+18 more)

### Community 109 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (23): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), LAND_STYLE (+15 more)

### Community 110 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 111 - "summaries.ts"
Cohesion: 0.06
Nodes (41): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), hold, describeRecruitGear() (+33 more)

### Community 112 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 113 - "m12-roads.spec.ts"
Cohesion: 0.13
Nodes (10): openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), TWIN_FJORDS_TILE_COORDS, DebugWindow, findRoadTile(), RoadsDebug, addReadyBadge() (+2 more)

### Community 114 - "m24-renderer-minor.test.ts"
Cohesion: 0.17
Nodes (13): BIRD_ALTITUDE, cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, coordOf(), field, fills() (+5 more)

### Community 115 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 116 - ".getTileIndex"
Cohesion: 0.19
Nodes (9): minimapWarbandMarkers(), map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, computeFactionVisibility() (+1 more)

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.06
Nodes (27): CHAIN_ENTRY_ALLOWED_KEYS, FORBIDDEN_KEYS, GENESIS_HASH, MAX_COMMANDS_PER_REVEAL, MAX_COMMIT_NONCE_LENGTH, MAX_PEER_ID_LENGTH, MAX_ROOM_ID_LENGTH, MAX_VIOLATION_HISTORY (+19 more)

### Community 118 - "hexNeighbors"
Cohesion: 0.21
Nodes (9): distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, describeTargetPosition(), DIRECTION_NAMES, TargetHighlight() (+1 more)

### Community 119 - "m10-recruitment.test.ts"
Cohesion: 0.19
Nodes (10): BUILDING_KINDS, advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords (+2 more)

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - ".fromSeed"
Cohesion: 0.18
Nodes (8): SplitMix64, placeVillages(), holds, map, state, triggersAt(), buildLargeBenchmarkMap(), buildLargeVisibilityMap()

### Community 122 - "saveStorage.ts"
Cohesion: 0.27
Nodes (9): AutoSaveMeta, clearAutoSave(), downloadSaveBytes(), isValidAutoSaveMeta(), openSaveDb(), readAutoSave(), readUploadedFileBytes(), StoredAutoSave (+1 more)

### Community 124 - "board.ts"
Cohesion: 0.22
Nodes (9): ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_W, BoardUnitStats, DEF_ZONE_MIN_X, HIRD, ROW_ORDER (+1 more)

### Community 125 - "marchPlanning.ts"
Cohesion: 0.33
Nodes (7): line(), lineRoutes(), furthestStop(), MarchRoute, MarchRouteFinder, MarchTurnPlan, planMarchTurns()

### Community 126 - "RegimentArchetype"
Cohesion: 0.25
Nodes (8): archetype_stats(), ArchetypeStats, RegimentArchetype, Archers, HirdWarriors, Huskarls, Scouts, Spearmen

### Community 127 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 128 - "m11-resource-delta.test.ts"
Cohesion: 0.29
Nodes (5): endTurn(), newState(), RESOURCE_KEYS, SEEDS, twinFjords

### Community 129 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 940 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `m11-resource-delta.test.ts`, `m4-combat-siege.test.ts`, `deployMemory.ts`, `terrainMath.ts`, `m14-seat-symmetry.test.ts`, `diplomacy.ts`, `m10-expeditions.test.ts`, `villages.ts`, `index.ts`, `progression.ts`, `warbandRenderer.ts`, `devServer.ts`, `FirstTurnGuide.tsx`, `MapDefinition`, `client/package.json`, `m23-art-style.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `warbands.ts`, `reducer.ts`, `m16-villages.test.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `combat/types.ts`, `m22-field-attack.test.ts`, `m11b-victory-ui.test.ts`, `HexMap`, `mpController.ts`, `deployment.ts`, `BattleModal.tsx`, `m5-progression-xp.test.ts`, `package.json`, `createInitialState`, `m12-roads.test.ts`, `warbandLayout.ts`, `SettlementDrawer.tsx`, `villageView.ts`, `r10-houses-recruit-queue.test.ts`, `turnSync.ts`, `GameState`, `covert.ts`, `worker.test.ts`, `warband-reorganise.test.ts`, `m14-unit-unlocks.test.ts`, `applyTurnBatch`, `settlementOverlay.ts`, `determinism.test.ts`, `summaries.ts`, `m24-renderer-minor.test.ts`, `m14-voyages.test.ts`, `.getTileIndex`, `m9-p2p-sync.test.ts`, `hexNeighbors`, `m10-recruitment.test.ts`, `turnReportHistory.ts`, `.fromSeed`, `saveStorage.ts`, `marchPlanning.ts`, `m17-truce.test.ts`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._
- **Why does `react` connect `vitest` to `mpController.ts`, `villages.ts`, `index.ts`, `progression.ts`, `FirstTurnGuide.tsx`, `client/package.json`, `App.tsx`, `client/package.json`, `MapEditorModal.tsx`, `TopBand.tsx`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `BattleModal.tsx`, `BattleBoard.tsx`, `SettlementDrawer.tsx`, `villageView.ts`, `covert.ts`, `UnitSummary.tsx`, `summaries.ts`, `hexNeighbors`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `m4-combat-siege.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07928118393234672 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `mpController.ts`, `.handleSignalEnvelope`, `mpController.ts`, `.encodeOutgoingFrames`, `.acceptManualOffer`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._