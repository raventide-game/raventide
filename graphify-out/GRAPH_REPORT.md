# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 349 files · ~741,732 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3890 nodes · 14163 edges · 135 communities (123 shown, 12 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 353 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fe003c93`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- order-queue.test.ts
- deployMemory.ts
- terrainMath.ts
- diplomacy.ts
- webrtcMesh.test.ts
- WebRTC Mesh Transport
- battleIcons.tsx
- proceduralGen.ts
- botPlanner.ts
- MAP_SCHEMA_VERSION
- reducer.ts
- economy.ts
- victory.ts
- MultiplayerController
- ProgressionModal.tsx
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- map.rs
- TerrainKind
- expeditions.ts
- MapDefinition
- types.rs
- applyTurnBatch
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
- P2PTurnSyncSession
- scaledMap.ts
- combat/types.ts
- vitest
- warbands.ts
- RegimentArchetype
- summaries.ts
- m22-field-attack.test.ts
- hexNeighbors
- FactionState
- Xoshiro PRNG Rust
- Shared TypeScript Config
- hexDistance
- boardMap.ts
- MapEditorModal.tsx
- TopBand.tsx
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- HexMap
- botPlanner.ts
- m11b-victory-ui.test.ts
- FakeElement
- SettlementDrawer.tsx
- helpers.ts
- compilerOptions
- FactionId
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- m16-villages.test.ts
- villages.ts
- createInitialState
- saveCodec.ts
- villages.spec.ts
- voyages.ts
- .connect
- worldScene.ts
- relay/tsconfig.json
- m11-income-projection.test.ts
- compareCodeUnits
- r10-houses-recruit-queue.test.ts
- r9-ui.spec.ts
- sim_reg
- webrtcMesh.ts
- FactionVisibility
- CellFeature
- vitest
- NavalBattleInput
- check-relay.mjs
- m14-unit-unlocks.test.ts
- worker.ts
- FakeWebSocket
- resourceDelta.ts
- terrainPatterns.ts
- BroadcastChannelLike
- mod.rs
- .planAllBotsTurn
- .acceptManualOffer
- index.ts
- warbandRenderer.ts
- m14-thralls-feasts.test.ts
- UnitSummary.tsx
- CombatRegimentInput
- m10-recruitment.test.ts
- settlementOverlay.ts
- AtmosphereBundle
- .encodeOutgoingFrames
- turnSync.ts
- UnitReaction
- m9-sync-perf.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- build-wasm.mjs
- .verifyAndDispatchSignal
- m14-seat-symmetry.test.ts
- m21-battle-board.test.ts
- BattleDoctrine
- UnitAction
- MoveMode
- granary-overflow.test.ts
- SettlementOverlayBundle
- DistanceBand
- SeasonKind
- m12-audio.spec.ts
- m13.spec.ts

## God Nodes (most connected - your core abstractions)
1. `App()` - 160 edges
2. `HexMap` - 159 edges
3. `createInitialState()` - 137 edges
4. `GameState` - 130 edges
5. `vitest` - 127 edges
6. `applyTurnBatch()` - 119 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 93 edges
10. `executeCommandInPlace()` - 92 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `render()` --indirect_call--> `TopBand()`  [INFERRED]
  packages/client/src/__tests__/m11-top-band.test.ts → packages/client/src/ui/TopBand.tsx
- `TWIN_FJORDS_SHROUD_TILE` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- 2-file cycle: `packages/engine/src/systems/lords.ts -> packages/engine/src/systems/warbands.ts -> packages/engine/src/systems/lords.ts`

## Communities (135 total, 12 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.11
Nodes (19): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+11 more)

### Community 1 - "SimRegiment"
Cohesion: 0.18
Nodes (36): active_nav_goal(), advance_waypoints(), cell(), cell_base_elev(), cheb(), deploy(), diagonal_melee_is_blocked_across_wall_corner(), effective_range() (+28 more)

### Community 2 - "order-queue.test.ts"
Cohesion: 0.12
Nodes (17): HIDDEN, initial(), map, march, seenBy(), withEnemyAt(), withHoldAt(), applySeenCommand() (+9 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.24
Nodes (6): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone()

### Community 4 - "terrainMath.ts"
Cohesion: 0.08
Nodes (30): createRoads(), DIRT, LANES, RoadsBundle, AxialBounds, BiomeSample, createTerrainField(), EDGE_COS0 (+22 more)

### Community 5 - "diplomacy.ts"
Cohesion: 0.06
Nodes (60): canAcceptProposalNow(), canProposeTreatyNow(), COVERT_COOLDOWN_TURNS, GATE_SABOTAGE_DURATION_TURNS, GATE_SABOTAGE_FORT_PENALTY_PCT, ACTIVE_TREATY_KINDS, adjustDiplomaticTrust(), ALLIANCE_TRADE_BONUS_PCT (+52 more)

### Community 6 - "webrtcMesh.test.ts"
Cohesion: 0.07
Nodes (40): FORBIDDEN_NAMES, JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder, textEncoder (+32 more)

### Community 8 - "battleIcons.tsx"
Cohesion: 0.23
Nodes (11): cellHash(), GLYPHS, isBridgeRoad(), isWaterCell(), renderCellArtwork(), Scenery(), SCENERY_PATHS, SHIELDS (+3 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.11
Nodes (44): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+36 more)

### Community 10 - "botPlanner.ts"
Cohesion: 0.13
Nodes (40): siegeRatio(), hashString32(), computeSiegeYieldModifiers(), isHostileActionBlockedByTreaty(), cancelInvalidWarbandRecruitments(), computeSeasonalWarbandMaxMp(), placeRecruitedRegiment(), resolveRecruitmentForTurn() (+32 more)

### Community 11 - "MAP_SCHEMA_VERSION"
Cohesion: 0.15
Nodes (14): hexEdgeDistance(), raycastTerrain(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertHexDirection(), assertPositiveHexRadius(), axialToWorld() (+6 more)

### Community 12 - "reducer.ts"
Cohesion: 0.05
Nodes (83): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord() (+75 more)

### Community 13 - "economy.ts"
Cohesion: 0.05
Nodes (99): computeFactionDiplomacyTradeBonusPct(), applyCompletedBuilding(), applyPillageLoot(), assertSafeInt(), BuildingChainSpec, computeEffectiveRecruitCost(), computeSettlementYield(), computeThrallCap() (+91 more)

### Community 14 - "victory.ts"
Cohesion: 0.15
Nodes (12): COALITION_HOLD_SHARE_PCT, COALITION_RENOWN_PCT, defaultRenownTarget(), evaluateVictory(), resolveVictoryRules(), VICTORY_PATHS, VICTORY_TURN_LIMIT, winsByHolds() (+4 more)

### Community 15 - "MultiplayerController"
Cohesion: 0.11
Nodes (11): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), hasWebCryptoSubtle(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, CommittedTurnEntry (+3 more)

### Community 16 - "ProgressionModal.tsx"
Cohesion: 0.07
Nodes (48): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+40 more)

### Community 17 - "land.rs"
Cohesion: 0.05
Nodes (75): allocate_capped_kills(), ambush_flags(), AMBUSH_MELEE_TRIGGER, AMBUSH_RANGED_TRIGGER, ambush_stance_triggers_in_light_forest_and_hills(), at(), ATK_ZONE_MAX_X, band_from_distance() (+67 more)

### Community 18 - "WASM Memory ABI"
Cohesion: 0.10
Nodes (27): alloc_and_dealloc_handle_invalid_layouts_and_null_safely(), alloc_bytes(), alloc_frame(), alloc_framed_ok(), dealloc_bytes(), FRAME_HEADER_LEN, pack_and_free_frame(), pack_frame() (+19 more)

### Community 19 - "Naval Battle Simulation"
Cohesion: 0.12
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

### Community 25 - "map.rs"
Cohesion: 0.12
Nodes (30): BattleMapSpec, BOARD_H, BOARD_W, CACHE_CAP, cell_blocks_los(), cell_elevation(), cell_idx(), cell_passable() (+22 more)

### Community 26 - "TerrainKind"
Cohesion: 0.15
Nodes (15): compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp(), TerrainKind, Coast (+7 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.08
Nodes (40): hasUnchartedSea(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeEffectivePillageCooldown(), computeGarrisonPower(), computeRepelPct() (+32 more)

### Community 28 - "MapDefinition"
Cohesion: 0.07
Nodes (32): MapEditorModalProps, compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS (+24 more)

### Community 29 - "types.rs"
Cohesion: 0.18
Nodes (10): BattleWinner, Attacker, Defender, Draw, LandBattleResult, NavalBattleResult, NavalShipOutcome, RegimentOutcome (+2 more)

### Community 30 - "applyTurnBatch"
Cohesion: 0.04
Nodes (72): formatCalendarLabel(), MONTH_PHASE_LABELS, monthInSeasonFor(), MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), applyCommand(), applyTurnBatch() (+64 more)

### Community 31 - "client/package.json"
Cohesion: 0.14
Nodes (21): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+13 more)

### Community 32 - "App"
Cohesion: 0.07
Nodes (43): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+35 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.09
Nodes (31): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+23 more)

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

### Community 43 - "P2PTurnSyncSession"
Cohesion: 0.14
Nodes (8): buildStepResult(), electCoordinator(), P2PTurnSyncSession, P2PSecurityViolation, P2PStepResult, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 44 - "scaledMap.ts"
Cohesion: 0.12
Nodes (21): DeterministicMinHeap, computeRoadSegments(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf(), mirrorEast() (+13 more)

### Community 45 - "combat/types.ts"
Cohesion: 0.08
Nodes (28): BattleModalProps, outcomes(), BattleMapSpec, BattleMap, BattleWinner, CELL_FEATURES, DistanceBand, LandBattleInput (+20 more)

### Community 46 - "vitest"
Cohesion: 0.13
Nodes (13): EMBLEM_KINDS, render(), TopBandProps, ZERO, ZERO_DELTAS, render(), settlement(), TREASURY (+5 more)

### Community 47 - "warbands.ts"
Cohesion: 0.06
Nodes (61): HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), hexRing(), MAX_ABS_COORD, SQRT3, IPathfinder, MAX_PATH_COST (+53 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.10
Nodes (20): archetype_stats(), ArchetypeStats, axemen_and_ship_crews_have_distinct_combat_archetypes(), is_seafarer(), RegimentArchetype, Archers, Axemen, Berserkers (+12 more)

### Community 49 - "summaries.ts"
Cohesion: 0.04
Nodes (81): HOLD, TREASURY, WARBAND, ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment() (+73 more)

### Community 50 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 51 - "hexNeighbors"
Cohesion: 0.16
Nodes (11): commandPhase(), commandUnlockTier(), compareCommands(), isUndoableCommand(), hird(), apply(), freeNeighbors(), newState() (+3 more)

### Community 52 - "FactionState"
Cohesion: 0.04
Nodes (82): ArmyRecruitPanelProps, DilemmaModalProps, ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, SummaryView, seasonalShare(), FactionState (+74 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "hexDistance"
Cohesion: 0.08
Nodes (27): nearestSettlementDistanceBetween(), hexDistance(), isLandPassable(), findSupplyingSettlementsForWarband(), getFoundingSiteBlock(), advance(), apply(), capitalOf() (+19 more)

### Community 56 - "boardMap.ts"
Cohesion: 0.21
Nodes (17): CELL_FEATURE_INFO, CellFeatureInfo, cellIdx(), cellPassable(), ensureConnectivity(), floodFromAttackerFront(), generateBattleMap(), MAP_BOARD_H (+9 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.09
Nodes (50): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+42 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.12
Nodes (26): ZERO, hexMap, state, HoldCard(), HoldCardProps, BAND_COUNTERS, Icon(), IconName (+18 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.09
Nodes (24): TWIN_FJORDS_MAP, encodeSaveFile(), CustomThing, engineRoot, wasmPath, engineRoot, wasmPath, engineRoot (+16 more)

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
Cohesion: 0.14
Nodes (21): describeTargetPosition(), DIRECTION_NAMES, TargetHighlight(), hexNeighbors(), canUndoLastCommand(), planUndo(), replayCommands(), undoLastCommand() (+13 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (45): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+37 more)

### Community 65 - "HexMap"
Cohesion: 0.07
Nodes (47): FoundSettlementProps, RecruitLordPanelProps, BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner (+39 more)

### Community 66 - "botPlanner.ts"
Cohesion: 0.06
Nodes (44): applyReplayedOrders(), BatchShadow, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), computeFactionStrengths() (+36 more)

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.24
Nodes (11): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+3 more)

### Community 69 - "SettlementDrawer.tsx"
Cohesion: 0.08
Nodes (58): hold, BuildingSymbol(), HallSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow() (+50 more)

### Community 70 - "helpers.ts"
Cohesion: 0.08
Nodes (24): @playwright/test, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openNewGameFromBand(), openSettlementTab(), restartDefaultGame() (+16 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "FactionId"
Cohesion: 0.17
Nodes (10): attestationQuorum(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), majorityOf(), validateMpRevealCommands(), PeerSlot, SnapshotSyncMessage (+2 more)

### Community 73 - "deployment.ts"
Cohesion: 0.12
Nodes (29): ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_W, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle() (+21 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.09
Nodes (50): plain, terrains, ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardInteractionMode, BoardMarker, describeUnit() (+42 more)

### Community 77 - "AxialCoord"
Cohesion: 0.06
Nodes (21): Window, WorldSceneHandle, line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor() (+13 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m16-villages.test.ts"
Cohesion: 0.19
Nodes (11): FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor(), map (+3 more)

### Community 80 - "villages.ts"
Cohesion: 0.08
Nodes (48): village, map, stateWithWarbandOnVillage(), village, FoundSettlementModal(), trapTabFocus(), ACTION_LABEL, ACTIONS (+40 more)

### Community 81 - "createInitialState"
Cohesion: 0.07
Nodes (27): getOrBuildMap(), createInitialState(), makeStartingRegiment(), newState(), endTurn(), newState(), RESOURCE_KEYS, SEEDS (+19 more)

### Community 82 - "saveCodec.ts"
Cohesion: 0.07
Nodes (68): isFaith(), isRealmName(), COORD_KEYS, decodeSaveFile(), DecodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes(), hasForbiddenKeys() (+60 more)

### Community 83 - "villages.spec.ts"
Cohesion: 0.15
Nodes (12): tileScreenPoint(), TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, villageApproachTile(), VillageDebugWindow, RenderStats, WarbandRenderState (+4 more)

### Community 84 - "voyages.ts"
Cohesion: 0.12
Nodes (17): LORD_XP_AWARDS, GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_DESTINATION_SPECS, VOYAGE_LOSS_PCT (+9 more)

### Community 85 - ".connect"
Cohesion: 0.12
Nodes (6): PeerTransportEvents, BroadcastChannelLike, isValidRelayUrl(), relayRoomUrl(), WebSocketLike, UnopenedWebSocket

### Community 86 - "worldScene.ts"
Cohesion: 0.07
Nodes (32): cameraDistanceLimits(), catmullRom1D(), computeRiverEdgePolylines(), cycleHexGridMode(), HexGridMode, TerrainField, createTerrainMesh(), FOG_OF_WAR_GLSL (+24 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m11-income-projection.test.ts"
Cohesion: 0.24
Nodes (8): minimapWarbandMarkers(), map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, isWarbandVisibleToFaction()

### Community 89 - "compareCodeUnits"
Cohesion: 0.13
Nodes (20): canonicalStringify(), canonicalStringifyInternal(), compareCodeUnits(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex() (+12 more)

### Community 90 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.18
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 91 - "r9-ui.spec.ts"
Cohesion: 0.15
Nodes (10): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS, expectGuideAboveHold(), expectGuideBar() (+2 more)

### Community 92 - "sim_reg"
Cohesion: 0.22
Nodes (12): a_rout_shakes_nearby_friends_only(), ambush_wait_respects_los_concealment_and_denies_bonus_when_exposed_under_fire(), apply_casualties_and_morale(), charge_in_reach_does_not_abandon_waypoint_for_concealed_enemy(), group_order_hold_speed_penalty_applies_only_when_holding(), hold_order_with_advancing_reaction_sweeps_forward_against_hidden_enemies(), move_unit_persists_last_pos_across_ticks_and_resets_when_goal_changes(), only_victors_near_a_loser_pursue_it() (+4 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (41): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+33 more)

### Community 94 - "FactionVisibility"
Cohesion: 0.16
Nodes (3): WarbandRendererBundle, ReachableTile, FactionVisibility

### Community 95 - "CellFeature"
Cohesion: 0.15
Nodes (13): BattleMap, CellFeature, Bog, DeepWater, DenseWoods, Ford, Gate, HighGround (+5 more)

### Community 96 - "vitest"
Cohesion: 0.10
Nodes (27): RESOURCES, after, before, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip (+19 more)

### Community 97 - "NavalBattleInput"
Cohesion: 0.15
Nodes (13): NavalBattleInput, NavalEnvironment, CoastalFjord, OpenSea, NavalShipInput, NavalTactic, ArrowExchange, GrappleAndBoard (+5 more)

### Community 99 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "resourceDelta.ts"
Cohesion: 0.36
Nodes (8): TopBandProps, computeMonthlyProduction(), computeResourceDeltas(), ResourceDeltas, subtract(), ZERO, computeMonthlySettlementYield(), ResourceBundle

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "BroadcastChannelLike"
Cohesion: 0.24
Nodes (4): close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 107 - ".acceptManualOffer"
Cohesion: 0.19
Nodes (4): generateSessionNonce(), PeerSigningIdentity, RTCPeerConnectionLike, serializeDescription()

### Community 108 - "index.ts"
Cohesion: 0.07
Nodes (75): LordSkillTreeModal(), LordSkillTreeModalProps, TIERS, MOVE_COST_SCALE, GAME_VERSION, SAVE_FORMAT_VERSION, RecruitmentOrder, SettlementBuilding (+67 more)

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.12
Nodes (25): MOVE_STEP_MS, pathAnimationDurationMs(), PathPoint, PathSample, samplePath(), trimPathToDestination(), createVillageMarkers(), HUT_OFFSETS (+17 more)

### Community 110 - "m14-thralls-feasts.test.ts"
Cohesion: 0.25
Nodes (6): advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 111 - "UnitSummary.tsx"
Cohesion: 0.35
Nodes (10): FactionBadge(), HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary() (+2 more)

### Community 112 - "CombatRegimentInput"
Cohesion: 0.25
Nodes (8): BoardPoint, CombatRegimentInput, GroupOrder, Flank, FocusRanged, Hold, Skirmish, LandBattleInput

### Community 113 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.08
Nodes (30): createEmblemGeometry(), EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, createSettlementOverlay(), Nameplate (+22 more)

### Community 117 - "turnSync.ts"
Cohesion: 0.05
Nodes (67): AdvanceProtocolOutcome, appendTurnHashChainEntry(), COORD_KEYS, createGenesisHashChainEntry(), FORBIDDEN_KEYS, GAME_COMMAND_ALLOWED_KEYS, hasForbiddenKeys(), hasOnlyAllowedKeys() (+59 more)

### Community 118 - "UnitReaction"
Cohesion: 0.29
Nodes (7): UnitReaction, AmbushWait, ChargeInReach, EngageNearest, HoldGround, PressTarget, RetreatOnContact

### Community 119 - "m9-sync-perf.test.ts"
Cohesion: 0.83
Nodes (3): benchmarkSync(), bestOfSync(), makeSlots()

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 122 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 123 - ".verifyAndDispatchSignal"
Cohesion: 0.53
Nodes (3): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), decodeBytesBase64()

### Community 124 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.11
Nodes (20): BOARD_UNIT_STATS, startsHidden(), visibleBoardUnits(), defaultGroupOrder(), withDefaultOrders(), BATTLE_DOCTRINES, CombatRegimentInput, GROUP_ORDERS (+12 more)

### Community 126 - "BattleDoctrine"
Cohesion: 0.33
Nodes (6): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge

### Community 127 - "UnitAction"
Cohesion: 0.33
Nodes (6): UnitAction, Flee, Idle, Melee, Move, Shoot

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 129 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 131 - "DistanceBand"
Cohesion: 0.40
Nodes (5): DistanceBand, Far, Melee, Mid, Skirmish

### Community 132 - "SeasonKind"
Cohesion: 0.40
Nodes (5): SeasonKind, Autumn, Spring, Summer, Winter

## Knowledge Gaps
- **83 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+78 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1014 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `granary-overflow.test.ts`, `order-queue.test.ts`, `deployMemory.ts`, `diplomacy.ts`, `webrtcMesh.test.ts`, `MAP_SCHEMA_VERSION`, `reducer.ts`, `economy.ts`, `victory.ts`, `devServer.ts`, `protocol.ts`, `expeditions.ts`, `MapDefinition`, `applyTurnBatch`, `client/package.json`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `worker.ts`, `warbands.ts`, `summaries.ts`, `m22-field-attack.test.ts`, `hexNeighbors`, `FactionState`, `hexDistance`, `boardMap.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `HexMap`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `deployment.ts`, `BattleModal.tsx`, `AxialCoord`, `package.json`, `m16-villages.test.ts`, `villages.ts`, `createInitialState`, `saveCodec.ts`, `worldScene.ts`, `m11-income-projection.test.ts`, `compareCodeUnits`, `r10-houses-recruit-queue.test.ts`, `vitest`, `m14-unit-unlocks.test.ts`, `index.ts`, `warbandRenderer.ts`, `m14-thralls-feasts.test.ts`, `m10-recruitment.test.ts`, `settlementOverlay.ts`, `turnSync.ts`, `m9-sync-perf.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `m14-seat-symmetry.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _83 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._
- **Why does `react` connect `vitest` to `webrtcMesh.test.ts`, `battleIcons.tsx`, `reducer.ts`, `ProgressionModal.tsx`, `client/package.json`, `App`, `client/package.json`, `summaries.ts`, `FactionState`, `MapEditorModal.tsx`, `TopBand.tsx`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `BattleModal.tsx`, `villages.ts`, `vitest`, `index.ts`, `UnitSummary.tsx`, `FirstTurnGuide.tsx`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `order-queue.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12318840579710146 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `webrtcMesh.test.ts`, `.acceptManualOffer`, `MultiplayerController`, `.encodeOutgoingFrames`, `.connect`, `.verifyAndDispatchSignal`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._