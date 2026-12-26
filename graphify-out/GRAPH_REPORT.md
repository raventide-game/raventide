# Graph Report - raventide  (2026-12-27)

## Corpus Check
- 350 files · ~743,170 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 4067 nodes · 14156 edges · 135 communities (129 shown, 6 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 353 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d79f376b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- App.tsx
- reducer.ts
- terrainMath.ts
- index.ts
- ArmyBar.tsx
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- botPlanner.ts
- DiplomacyModal.tsx
- Season
- economy.ts
- Settlement
- P2PTurnSyncSession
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
- m12-roads.spec.ts
- types.rs
- order-queue.test.ts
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
- marchDestinations.ts
- villageView.ts
- combat-map.test.ts
- DilemmaModal.tsx
- terrain.ts
- RegimentArchetype
- warbands.ts
- m22-field-attack.test.ts
- r9-ui.spec.ts
- m6-religion-dilemmas.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- MapDefinition
- boardMap.ts
- MapEditorModal.tsx
- TopBand.tsx
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- GameState
- state/types.ts
- DeterministicMinHeap
- settlementOverlay.ts
- botPlanner.ts
- helpers.ts
- compilerOptions
- m14-voyages.test.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- hexNeighbors
- villages.ts
- createInitialState
- saveCodec.ts
- webrtcMesh.ts
- lords.ts
- villages.spec.ts
- worldScene.ts
- relay/tsconfig.json
- m10-expeditions.test.ts
- worker.test.ts
- r10-houses-recruit-queue.test.ts
- .fromDefinition
- sim_reg
- webrtcMesh.ts
- determinism.test.ts
- CellFeature
- winter.ts
- NavalBattleInput
- check-relay.mjs
- r10-recruit-queue-ui.test.ts
- worker.ts
- FakeWebSocket
- m11b-victory-ui.test.ts
- terrainPatterns.ts
- BroadcastChannelLike
- mod.rs
- .planAllBotsTurn
- .acceptManualOffer
- experience.ts
- m12.spec.ts
- army-recruitment.test.ts
- summaries.ts
- CombatRegimentInput
- m10-recruitment.test.ts
- settlementOverlay.ts
- HoldUpgradeCard.tsx
- FakeElement
- turnSync.ts
- UnitReaction
- m8-procedural-gen.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- AtmosphereBundle
- m14-unit-unlocks.test.ts
- SettlementTabs.tsx
- m21-battle-board.test.ts
- BattleDoctrine
- UnitAction
- MoveMode
- build-wasm.mjs
- HexMap
- DistanceBand
- SeasonKind
- @playwright/test
- local_elev_advantage

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 156 edges
2. `createInitialState()` - 132 edges
3. `vitest` - 128 edges
4. `GameState` - 125 edges
5. `applyTurnBatch()` - 116 edges
6. `AxialCoord` - 98 edges
7. `P2PTurnSyncSession` - 97 edges
8. `App()` - 92 edges
9. `executeCommandInPlace()` - 92 edges
10. `FactionId` - 90 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `stageRefugeeSave()` --calls--> `createInitialState()`  [EXTRACTED]
  tests/e2e/r7-dilemma.spec.ts → packages/engine/src/state/reducer.ts
- `TWIN_FJORDS_SHROUD_TILE` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- 2-file cycle: `packages/engine/src/systems/lords.ts -> packages/engine/src/systems/warbands.ts -> packages/engine/src/systems/lords.ts`

## Communities (135 total, 6 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.16
Nodes (19): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTerrainColor() (+11 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (27): active_nav_goal(), advance_waypoints(), cheb(), effective_range(), euclid2(), front_distance_cells(), has_ambush_proximity_trigger(), has_wall_cover() (+19 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (8): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, DebugDetails(), DebugDetailsProps

### Community 3 - "reducer.ts"
Cohesion: 0.05
Nodes (69): populateFuturePreQueuedConflicts(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, cloneBatchConflictTracker(), commandPhase() (+61 more)

### Community 4 - "terrainMath.ts"
Cohesion: 0.10
Nodes (33): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+25 more)

### Community 5 - "index.ts"
Cohesion: 0.04
Nodes (94): canAcceptProposalNow(), canProposeTreatyNow(), ShipClass, BatchConflictTracker, ACTIVE_TREATY_KINDS, ActiveTreatyKind, adjustDiplomaticTrust(), ALLIANCE_TRADE_BONUS_PCT (+86 more)

### Community 6 - "ArmyBar.tsx"
Cohesion: 0.15
Nodes (25): HOLD, TREASURY, WARBAND, ArmyBar(), TIER_ROMAN, UnitCardTooltip(), ArmyRecruitPanel(), formatTurns() (+17 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.12
Nodes (4): TransportStatus, serializeDescription(), utf8ByteLength(), WebRtcMeshTransport

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.16
Nodes (25): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), cellHash(), GLYPHS, isBridgeRoad() (+17 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.08
Nodes (63): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+55 more)

### Community 10 - "botPlanner.ts"
Cohesion: 0.11
Nodes (42): hashString32(), SEASONS, isHostileActionBlockedByTreaty(), cancelInvalidWarbandRecruitments(), SEASON_MODIFIERS, degradeBuildingMasteryOnPillage(), getRegimentRank(), awardLordXp() (+34 more)

### Community 11 - "DiplomacyModal.tsx"
Cohesion: 0.04
Nodes (15): covertTargetHolds(), DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals() (+7 more)

### Community 12 - "Season"
Cohesion: 0.11
Nodes (17): BattleModalProps, BattleMapSpec, BattleMap, LandBattleInput, LandBattleResult, NavalBattleInput, NavalBattleResult, ISimEngine (+9 more)

### Community 13 - "economy.ts"
Cohesion: 0.06
Nodes (106): computeFactionDiplomacyTradeBonusPct(), applyCompletedBuilding(), applyPillageLoot(), assertSafeInt(), computeEffectiveRecruitCost(), computePillageBaseLoot(), computeSeasonalWarbandMaxMp(), computeSettlementYield() (+98 more)

### Community 14 - "Settlement"
Cohesion: 0.08
Nodes (28): ArmyBarProps, ArmyRecruitPanelProps, DilemmaModalProps, FoundSettlementProps, HoldUpgradeCardProps, RecruitLordPanelProps, subtractCost(), FactionState (+20 more)

### Community 15 - "P2PTurnSyncSession"
Cohesion: 0.06
Nodes (41): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot (+33 more)

### Community 16 - "ProgressionModal.tsx"
Cohesion: 0.09
Nodes (40): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+32 more)

### Community 17 - "land.rs"
Cohesion: 0.05
Nodes (73): allocate_capped_kills(), ambush_flags(), AMBUSH_MELEE_TRIGGER, AMBUSH_RANGED_TRIGGER, ambush_stance_triggers_in_light_forest_and_hills(), at(), ATK_ZONE_MAX_X, band_from_distance() (+65 more)

### Community 18 - "WASM Memory ABI"
Cohesion: 0.10
Nodes (27): alloc_and_dealloc_handle_invalid_layouts_and_null_safely(), alloc_bytes(), alloc_frame(), alloc_framed_ok(), dealloc_bytes(), FRAME_HEADER_LEN, pack_and_free_frame(), pack_frame() (+19 more)

### Community 19 - "Naval Battle Simulation"
Cohesion: 0.12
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

### Community 25 - "map.rs"
Cohesion: 0.11
Nodes (30): BattleMapSpec, BOARD_CELLS, BOARD_H, BOARD_W, CACHE_CAP, cell_blocks_los(), cell_idx(), cell_passable() (+22 more)

### Community 26 - "TerrainKind"
Cohesion: 0.12
Nodes (19): a_rout_shakes_nearby_friends_only(), apply_casualties_and_morale(), compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), spread_routs(), terrain_defense_pct(), terrain_kite_factor_bp() (+11 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.05
Nodes (65): hasUnchartedSea(), applyRegimentLosses(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeEffectivePillageCooldown(), computeGarrisonPower(), computeRepelPct() (+57 more)

### Community 28 - "m12-roads.spec.ts"
Cohesion: 0.11
Nodes (9): NORTH_SEA_RIM_LABEL, openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), TWIN_FJORDS_TILE_COORDS, KeyboardDebugWindow, DebugWindow, findRoadTile() (+1 more)

### Community 29 - "types.rs"
Cohesion: 0.22
Nodes (10): BattleWinner, Attacker, Defender, Draw, LandBattleResult, NavalBattleResult, NavalShipOutcome, RegimentOutcome (+2 more)

### Community 30 - "order-queue.test.ts"
Cohesion: 0.07
Nodes (17): minimapWarbandMarkers(), HIDDEN, initial(), map, march, withEnemyAt(), withHoldAt(), applySeenCommand() (+9 more)

### Community 31 - "client/package.json"
Cohesion: 0.13
Nodes (23): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+15 more)

### Community 32 - "App"
Cohesion: 0.07
Nodes (30): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+22 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.11
Nodes (26): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+18 more)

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
Cohesion: 0.11
Nodes (5): RTCDataChannelLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "marchDestinations.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 44 - "villageView.ts"
Cohesion: 0.09
Nodes (24): MinimapBundle, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, village, village, ACTION_LABEL (+16 more)

### Community 45 - "combat-map.test.ts"
Cohesion: 0.22
Nodes (8): BOARD_H, BOARD_W, ALL_TERRAINS, engineRoot, hasPassablePath(), landInput(), reg(), wasmPath

### Community 46 - "DilemmaModal.tsx"
Cohesion: 0.12
Nodes (23): render(), renderDilemma(), CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, CAMERA_BLOCKED_KEYS (+15 more)

### Community 47 - "terrain.ts"
Cohesion: 0.07
Nodes (46): buildLargeMap(), buildSyntheticMap(), assertHexDirection(), HEX_DIRECTIONS, HexDirection, MAX_ABS_COORD, setRiverOnEdge(), SQRT3 (+38 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.10
Nodes (20): archetype_stats(), ArchetypeStats, axemen_and_ship_crews_have_distinct_combat_archetypes(), is_seafarer(), RegimentArchetype, Archers, Axemen, Berserkers (+12 more)

### Community 49 - "warbands.ts"
Cohesion: 0.09
Nodes (30): hold, QUANTITIES, QUICK_SCOUT_COUNTS, TIER_ROMAN, describeRecruitGear(), RecruitGearSummary, buildRegimentTypeSummary(), UNIT_COMBAT_STATS (+22 more)

### Community 50 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 51 - "r9-ui.spec.ts"
Cohesion: 0.14
Nodes (10): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS, expectGuideAboveHold(), expectGuideBar() (+2 more)

### Community 52 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.05
Nodes (58): ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById (+50 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "MapDefinition"
Cohesion: 0.09
Nodes (14): MapEditorModalProps, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, RIVERS_OF_THE_RUS_ROWS, MapDefinition, TWIN_FJORDS_ROWS (+6 more)

### Community 56 - "boardMap.ts"
Cohesion: 0.12
Nodes (24): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, deployLandBattle(), inDeployZone(), CELL_FEATURE_INFO (+16 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.07
Nodes (62): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+54 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.09
Nodes (33): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state, HoldCard() (+25 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.17
Nodes (13): encodeSaveFile(), engineRoot, wasmPath, enc, engineRoot, initialState(), nonce, salt (+5 more)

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
Cohesion: 0.07
Nodes (37): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner, workerScope, BotWorkerResult (+29 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.08
Nodes (40): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+32 more)

### Community 65 - "GameState"
Cohesion: 0.08
Nodes (46): applyReplayedOrders(), chooseVillageAction(), computeFactionStrengths(), createBatchShadow(), holdGarrison(), isFaithRival(), isSameFaithCamp(), nearestSettlementDistanceBetween() (+38 more)

### Community 66 - "state/types.ts"
Cohesion: 0.10
Nodes (32): SettlementDrawerProps, BatchShadow, PrngState, M7MutableContext, createRenownLedger(), RENOWN_SOURCES, RenownSource, FactionId (+24 more)

### Community 67 - "DeterministicMinHeap"
Cohesion: 0.40
Nodes (3): DeterministicMinHeap, computeRoadSegments(), traceRiver()

### Community 68 - "settlementOverlay.ts"
Cohesion: 0.10
Nodes (25): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), isSettlementNameplateVisible() (+17 more)

### Community 69 - "botPlanner.ts"
Cohesion: 0.07
Nodes (55): describeHallUnlocks(), CONSTRUCTION_TRACKS, formatSigned(), SettlementDrawer(), TRACK_LABEL, SettlementTabs(), BOT_PERSONALITY_SPECS, BOT_TRIBUTE_TARGET (+47 more)

### Community 70 - "helpers.ts"
Cohesion: 0.15
Nodes (9): addLoopbackIceTwins(), DEFAULT_GAME_SEED, openBandMenu(), openBandPanel(), openSettlementTab(), RIVERS_OF_THE_RUS_LABEL, TWIN_FJORDS_HEX_COUNT, TWIN_FJORDS_LABEL (+1 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 73 - "deployment.ts"
Cohesion: 0.13
Nodes (24): ambushFlags(), ATK_ZONE_MAX_X, BOARD_UNIT_STATS, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, isAmbushing(), MAX_WAYPOINTS (+16 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.10
Nodes (34): plain, terrains, BoardInteractionMode, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS (+26 more)

### Community 77 - "AxialCoord"
Cohesion: 0.06
Nodes (9): TerritorySeat, WarbandRendererBundle, WorldSceneHandle, AxialCoord, IPathfinder, PathResult, ReachableTile, FactionVisibility (+1 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "hexNeighbors"
Cohesion: 0.16
Nodes (16): hexNeighbors(), hird(), baseState(), besiegedState(), duel(), map, openPair(), siegeState() (+8 more)

### Community 80 - "villages.ts"
Cohesion: 0.06
Nodes (40): map, state, visibility, seenBy(), map, stateWithWarbandOnVillage(), FoundSettlementModal(), computeFactionVisibility() (+32 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (74): TWIN_FJORDS_MAP, applyCommand(), applyTurnBatch(), createInitialState(), rebuildOwnedSettlements(), renownSourceOf(), resolveMap(), getCoalitionLeader() (+66 more)

### Community 82 - "saveCodec.ts"
Cohesion: 0.08
Nodes (61): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+53 more)

### Community 83 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (44): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, PeerTransportEvents, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes() (+36 more)

### Community 84 - "lords.ts"
Cohesion: 0.13
Nodes (32): LordSkillTreeModal(), LordSkillTreeModalProps, TIERS, trapTabFocus(), Commander, computeLordFortReductionPct(), computeLordPassiveCampaignXp(), computeLordRaidLootBonusPct() (+24 more)

### Community 85 - "villages.spec.ts"
Cohesion: 0.25
Nodes (8): tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), listVillages(), marchHirdNextToNearestVillage(), nearestVillage()

### Community 86 - "worldScene.ts"
Cohesion: 0.06
Nodes (35): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle (+27 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m10-expeditions.test.ts"
Cohesion: 0.19
Nodes (13): bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn(), startExplore(), startRaid() (+5 more)

### Community 89 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 90 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.18
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 91 - ".fromDefinition"
Cohesion: 0.17
Nodes (12): getOrBuildMap(), newGame(), makeLineMap(), makeBaseState(), makeBaseState(), make4PeerSessions(), make4PeerSlots(), make5PeerSessions() (+4 more)

### Community 92 - "sim_reg"
Cohesion: 0.21
Nodes (16): ambush_wait_respects_los_concealment_and_denies_bonus_when_exposed_under_fire(), cell(), charge_in_reach_does_not_abandon_waypoint_for_concealed_enemy(), deploy(), diagonal_melee_is_blocked_across_wall_corner(), group_order_hold_speed_penalty_applies_only_when_holding(), hold_order_with_advancing_reaction_sweeps_forward_against_hidden_enemies(), move_to() (+8 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.10
Nodes (23): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce() (+15 more)

### Community 94 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 95 - "CellFeature"
Cohesion: 0.15
Nodes (13): BattleMap, CellFeature, Bog, DeepWater, DenseWoods, Ford, Gate, HighGround (+5 more)

### Community 96 - "winter.ts"
Cohesion: 0.08
Nodes (40): after, before, flat, buildNextHint(), buildProvisionLines(), buildTurnReportLines(), formatRenownGain(), formatStarvationCountdown() (+32 more)

### Community 97 - "NavalBattleInput"
Cohesion: 0.15
Nodes (13): NavalBattleInput, NavalEnvironment, CoastalFjord, OpenSea, NavalShipInput, NavalTactic, ArrowExchange, GrappleAndBoard (+5 more)

### Community 99 - "r10-recruit-queue-ui.test.ts"
Cohesion: 0.23
Nodes (8): render(), settlement(), TREASURY, HOLD, makeWarband(), renderBar(), renderPanel(), createLord()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "m11b-victory-ui.test.ts"
Cohesion: 0.25
Nodes (9): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), DEFAULT_RENOWN_TARGET, VICTORY_PATH_LABELS (+1 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 107 - ".acceptManualOffer"
Cohesion: 0.16
Nodes (6): ManualSdpAnswerResult, ManualSdpOfferResult, PeerSigningIdentity, RTCPeerConnectionLike, WebRtcMeshOptions, MultiplayerModalProps

### Community 108 - "experience.ts"
Cohesion: 0.09
Nodes (30): GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, advanceBuildingMastery(), isWorkshopBuilding(), MAX_WORKSHOP_MASTERY_XP, RankProgress, RankSpec (+22 more)

### Community 109 - "m12.spec.ts"
Cohesion: 0.20
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 110 - "army-recruitment.test.ts"
Cohesion: 0.28
Nodes (7): findSupplyingSettlementsForWarband(), advance(), apply(), capitalOf(), newState(), recruit(), twinFjords

### Community 111 - "summaries.ts"
Cohesion: 0.10
Nodes (29): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoverCard(), HoverCardProps (+21 more)

### Community 112 - "CombatRegimentInput"
Cohesion: 0.25
Nodes (8): BoardPoint, CombatRegimentInput, GroupOrder, Flank, FocusRanged, Hold, Skirmish, LandBattleInput

### Community 113 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (36): createEmblemGeometry(), EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS, pathAnimationDurationMs() (+28 more)

### Community 115 - "HoldUpgradeCard.tsx"
Cohesion: 0.15
Nodes (20): EMBLEM_KINDS, BUILDING_SYMBOL_KINDS, BuildingSymbol(), HallSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps (+12 more)

### Community 117 - "turnSync.ts"
Cohesion: 0.05
Nodes (78): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+70 more)

### Community 118 - "UnitReaction"
Cohesion: 0.29
Nodes (7): UnitReaction, AmbushWait, ChargeInReach, EngageNearest, HoldGround, PressTarget, RetreatOnContact

### Community 119 - "m8-procedural-gen.test.ts"
Cohesion: 0.26
Nodes (8): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, IMapGenerator, SEED_MATRIX, SeedMatrixCase

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 123 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 124 - "SettlementTabs.tsx"
Cohesion: 0.50
Nodes (3): resetSettlementTab(), SETTLEMENT_TABS, SettlementTabId

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.08
Nodes (30): BoardMarker, LandPreset, outcomes(), visibleBoardUnits(), BATTLE_DOCTRINES, BoardPoint, CELL_FEATURES, CombatRegimentInput (+22 more)

### Community 126 - "BattleDoctrine"
Cohesion: 0.33
Nodes (6): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge

### Community 127 - "UnitAction"
Cohesion: 0.33
Nodes (6): UnitAction, Flee, Idle, Melee, Move, Shoot

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 129 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 130 - "HexMap"
Cohesion: 0.12
Nodes (11): createBotTurnRng(), TsPathfinder, HexMap, SplitMix64, findRetreatTile(), raidThralls(), axialOf(), mirrorAxial() (+3 more)

### Community 131 - "DistanceBand"
Cohesion: 0.40
Nodes (5): DistanceBand, Far, Melee, Mid, Skirmish

### Community 132 - "SeasonKind"
Cohesion: 0.40
Nodes (5): SeasonKind, Autumn, Spring, Summer, Winter

### Community 133 - "@playwright/test"
Cohesion: 0.12
Nodes (8): @playwright/test, openBandSettings(), startDefaultGame(), Probe, addReadyBadge(), BAND_BUTTONS, expectOneBandRow(), StartDebugWindow

### Community 134 - "local_elev_advantage"
Cohesion: 0.67
Nodes (3): cell_base_elev(), local_elev_advantage(), cell_elevation()

## Knowledge Gaps
- **83 isolated node(s):** `Flank`, `FocusRanged`, `Hold`, `Skirmish`, `AmbushWait` (+78 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1157 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `minimap.ts`, `HexMap`, `terrainMath.ts`, `ArmyBar.tsx`, `botPlanner.ts`, `DiplomacyModal.tsx`, `Season`, `economy.ts`, `Settlement`, `devServer.ts`, `order-queue.test.ts`, `client/package.json`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `marchDestinations.ts`, `villageView.ts`, `combat-map.test.ts`, `DilemmaModal.tsx`, `warbands.ts`, `m22-field-attack.test.ts`, `m6-religion-dilemmas.test.ts`, `MapDefinition`, `boardMap.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `GameState`, `settlementOverlay.ts`, `botPlanner.ts`, `m14-voyages.test.ts`, `deployment.ts`, `BattleModal.tsx`, `package.json`, `hexNeighbors`, `villages.ts`, `worldScene.ts`, `m10-expeditions.test.ts`, `worker.test.ts`, `r10-houses-recruit-queue.test.ts`, `webrtcMesh.ts`, `determinism.test.ts`, `winter.ts`, `r10-recruit-queue-ui.test.ts`, `m11b-victory-ui.test.ts`, `experience.ts`, `army-recruitment.test.ts`, `summaries.ts`, `m10-recruitment.test.ts`, `settlementOverlay.ts`, `HoldUpgradeCard.tsx`, `turnSync.ts`, `m8-procedural-gen.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `m14-unit-unlocks.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **What connects `Flank`, `FocusRanged`, `Hold` to the rest of the system?**
  _83 weakly-connected nodes found - possible missing edges._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.017857142857142856 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `.acceptManualOffer`, `webrtcMesh.ts`, `webrtcMesh.ts`, `P2PTurnSyncSession`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `reducer.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.053923541247484906 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `reducer.ts`, `terrainMath.ts`, `index.ts`, `proceduralGen.ts`, `botPlanner.ts`, `economy.ts`, `Settlement`, `P2PTurnSyncSession`, `expeditions.ts`, `order-queue.test.ts`, `m23-art-style.test.ts`, `worldProps.ts`, `villageView.ts`, `terrain.ts`, `warbands.ts`, `m22-field-attack.test.ts`, `m6-religion-dilemmas.test.ts`, `MapDefinition`, `MapEditorModal.tsx`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `GameState`, `state/types.ts`, `settlementOverlay.ts`, `botPlanner.ts`, `helpers.ts`, `m14-voyages.test.ts`, `AxialCoord`, `hexNeighbors`, `villages.ts`, `createInitialState`, `villages.spec.ts`, `worldScene.ts`, `m10-expeditions.test.ts`, `r10-houses-recruit-queue.test.ts`, `.fromDefinition`, `winter.ts`, `m11b-victory-ui.test.ts`, `.planAllBotsTurn`, `experience.ts`, `army-recruitment.test.ts`, `m10-recruitment.test.ts`, `settlementOverlay.ts`, `turnSync.ts`, `m8-procedural-gen.test.ts`, `FirstTurnGuide.tsx`, `m14-unit-unlocks.test.ts`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09841269841269841 - nodes in this community are weakly interconnected._