# Graph Report - raventide  (2026-12-27)

## Corpus Check
- 351 files · ~744,815 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 4089 nodes · 14199 edges · 135 communities (125 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 352 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `db43c5f4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- App.tsx
- reducer.ts
- terrainMath.ts
- ProgressionModal.tsx
- PeerId
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- siege.ts
- DiplomacyModal.tsx
- UnitSummary.tsx
- economy.ts
- combat/types.ts
- P2PTurnSyncSession
- BotWorkerClient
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
- villageView.ts
- r8-ui.spec.ts
- types.rs
- m16-villages.test.ts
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
- HexMap
- turnSync.ts
- compareCodeUnits
- index.ts
- coords.ts
- RegimentArchetype
- summaries.ts
- isLandPassable
- ArmyBar.tsx
- botPlanner.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m8-maps-suite.test.ts
- boardMap.ts
- MapEditorModal.tsx
- react
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- mpController.ts
- victory.ts
- expeditions.ts
- HexMap
- SettlementDrawer.tsx
- helpers.ts
- compilerOptions
- m14-thralls-feasts.test.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- m14-unit-unlocks.test.ts
- m2-warbands-fow.test.ts
- createInitialState
- saveCodec.ts
- .handleIncomingRaw
- lords.ts
- villages.ts
- worldScene.ts
- relay/tsconfig.json
- applyCommand
- FoundSettlementModal.tsx
- r10-houses-recruit-queue.test.ts
- m9-p2p-sync.test.ts
- sim_reg
- webrtcMesh.ts
- determinism.test.ts
- CellFeature
- m11b-victory-ui.test.ts
- NavalBattleInput
- check-relay.mjs
- turnReportLines.ts
- worker.ts
- FakeWebSocket
- m17-content.test.ts
- terrainPatterns.ts
- BroadcastChannelLike
- mod.rs
- GameCommand
- .createManualOffer
- experience.ts
- villages.spec.ts
- winter.ts
- worker.test.ts
- CombatRegimentInput
- combat-map.test.ts
- settlementOverlay.ts
- r9-ui.spec.ts
- FakeElement
- m17-truce.test.ts
- UnitReaction
- DeterministicMinHeap
- turnReportHistory.ts
- SeasonKind
- AtmosphereBundle
- SettlementOverlayBundle
- order-queue.test.ts
- m21-battle-board.test.ts
- BattleDoctrine
- UnitAction
- MoveMode
- coords.ts
- DistanceBand
- @playwright/test
- FirstTurnGuide.tsx
- m11-income-projection.test.ts
- m13.spec.ts

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 153 edges
2. `createInitialState()` - 129 edges
3. `vitest` - 128 edges
4. `GameState` - 124 edges
5. `applyTurnBatch()` - 115 edges
6. `P2PTurnSyncSession` - 97 edges
7. `AxialCoord` - 96 edges
8. `App()` - 94 edges
9. `executeCommandInPlace()` - 92 edges
10. `FactionId` - 89 edges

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
- 2-file cycle: `packages/engine/src/systems/lords.ts -> packages/engine/src/systems/warbands.ts -> packages/engine/src/systems/lords.ts`

## Communities (135 total, 10 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.12
Nodes (22): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+14 more)

### Community 1 - "SimRegiment"
Cohesion: 0.18
Nodes (36): active_nav_goal(), advance_waypoints(), cell(), cell_base_elev(), cheb(), deploy(), diagonal_melee_is_blocked_across_wall_corner(), effective_range() (+28 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (6): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window

### Community 3 - "reducer.ts"
Cohesion: 0.06
Nodes (86): canAcceptProposalNow(), canProposeTreatyNow(), assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, executeCommandInPlace(), findOwnWarbandIndex() (+78 more)

### Community 4 - "terrainMath.ts"
Cohesion: 0.07
Nodes (28): AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1 (+20 more)

### Community 5 - "ProgressionModal.tsx"
Cohesion: 0.09
Nodes (36): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+28 more)

### Community 6 - "PeerId"
Cohesion: 0.16
Nodes (4): MultiplayerController, electCoordinatorExcluding(), P2PSessionSnapshot, PeerId

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.15
Nodes (25): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), cellHash(), GLYPHS, isBridgeRoad() (+17 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.06
Nodes (71): compareAxial(), isWaterTerrain(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, addSymmetricRiverEdge(), balanceStartNeighborhoods() (+63 more)

### Community 10 - "siege.ts"
Cohesion: 0.13
Nodes (37): defaultGroupOrder(), withDefaultOrders(), hashString32(), isHostileActionBlockedByTreaty(), cancelInvalidWarbandRecruitments(), awardLordXp(), computeLordCombatBonuses(), computeFactionCaptureRenownBonus() (+29 more)

### Community 11 - "DiplomacyModal.tsx"
Cohesion: 0.08
Nodes (13): covertTargetHolds(), DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals() (+5 more)

### Community 12 - "UnitSummary.tsx"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 13 - "economy.ts"
Cohesion: 0.05
Nodes (103): computeFactionDiplomacyTradeBonusPct(), ActiveConstruction, applyCompletedBuilding(), applyPillageLoot(), assertSafeInt(), BuildingChainSpec, BuildingTierSpec, cancelRecruitment() (+95 more)

### Community 14 - "combat/types.ts"
Cohesion: 0.09
Nodes (32): BoardInteractionMode, BoardMarker, DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS, LAND_PRESETS, LandBattleContext (+24 more)

### Community 15 - "P2PTurnSyncSession"
Cohesion: 0.11
Nodes (15): attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator(), isSafeInt(), majorityOf() (+7 more)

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
Cohesion: 0.12
Nodes (30): BattleMapSpec, BOARD_H, BOARD_W, CACHE_CAP, cell_blocks_los(), cell_elevation(), cell_idx(), cell_passable() (+22 more)

### Community 26 - "TerrainKind"
Cohesion: 0.15
Nodes (15): compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp(), TerrainKind, Coast (+7 more)

### Community 27 - "villageView.ts"
Cohesion: 0.07
Nodes (32): isSettlementNameplateVisible(), rememberSeats(), HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, village, coordOf() (+24 more)

### Community 28 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 29 - "types.rs"
Cohesion: 0.18
Nodes (10): BattleWinner, Attacker, Defender, Draw, LandBattleResult, NavalBattleResult, NavalShipOutcome, RegimentOutcome (+2 more)

### Community 30 - "m16-villages.test.ts"
Cohesion: 0.04
Nodes (18): GAME_VERSION, SAVE_FORMAT_VERSION, BUILDING_KINDS, TRADITION_TREES, besideVillage(), capital(), found(), freeNeighbor() (+10 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (21): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+13 more)

### Community 32 - "App"
Cohesion: 0.06
Nodes (33): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+25 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.10
Nodes (26): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+18 more)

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

### Community 43 - "HexMap"
Cohesion: 0.15
Nodes (20): FoundSettlementProps, holdGarrison(), TsBotPlanner, axialEquals(), hexDistance(), GameState, Settlement, ExpeditionResolution (+12 more)

### Community 44 - "turnSync.ts"
Cohesion: 0.07
Nodes (55): AdvanceProtocolOutcome, CommittedTurnEntry, COORD_KEYS, FORBIDDEN_KEYS, GAME_COMMAND_ALLOWED_KEYS, hasForbiddenKeys(), hasOnlyAllowedKeys(), isKnownBuildingKind() (+47 more)

### Community 45 - "compareCodeUnits"
Cohesion: 0.10
Nodes (28): canonicalStringify(), canonicalStringifyInternal(), compareCodeUnits(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex() (+20 more)

### Community 46 - "index.ts"
Cohesion: 0.03
Nodes (129): DilemmaModalProps, ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, BOT_PERSONALITY_SPECS, ShipClass, VisibilityEffect, VisibilityLabel (+121 more)

### Community 47 - "coords.ts"
Cohesion: 0.10
Nodes (29): computeRiverEdgePolylines(), hexEdgeDistance(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), assertHexDirection(), assertPositiveHexRadius(), axialToWorld() (+21 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.10
Nodes (20): archetype_stats(), ArchetypeStats, axemen_and_ship_crews_have_distinct_combat_archetypes(), is_seafarer(), RegimentArchetype, Archers, Axemen, Berserkers (+12 more)

### Community 49 - "summaries.ts"
Cohesion: 0.08
Nodes (37): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), describeRecruitGear(), RecruitGearSummary (+29 more)

### Community 50 - "isLandPassable"
Cohesion: 0.16
Nodes (16): hexNeighbors(), hird(), baseState(), besiegedState(), duel(), map, openPair(), siegeState() (+8 more)

### Community 51 - "ArmyBar.tsx"
Cohesion: 0.08
Nodes (40): HOLD, TREASURY, WARBAND, render(), settlement(), TREASURY, HOLD, makeWarband() (+32 more)

### Community 52 - "botPlanner.ts"
Cohesion: 0.06
Nodes (56): BattleModalProps, applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), chooseVillageAction() (+48 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m8-maps-suite.test.ts"
Cohesion: 0.10
Nodes (21): MAP_CLIMATES, MAP_SIZE_PRESETS, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, MAX_MAP_JSON_BYTES, serializeMapJson() (+13 more)

### Community 56 - "boardMap.ts"
Cohesion: 0.14
Nodes (21): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, deployLandBattle(), inDeployZone(), CELL_FEATURE_INFO (+13 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.14
Nodes (39): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+31 more)

### Community 58 - "react"
Cohesion: 0.08
Nodes (38): rootEl, render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state (+30 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.09
Nodes (24): LandBattleInput, encodeSaveFile(), getRandomBytes(), RATIONING_SPECS, battle(), engineRoot, reg(), wasmPath (+16 more)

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
Cohesion: 0.10
Nodes (26): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+18 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (47): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput, GameSetupResult (+39 more)

### Community 65 - "mpController.ts"
Cohesion: 0.08
Nodes (28): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot (+20 more)

### Community 66 - "victory.ts"
Cohesion: 0.17
Nodes (7): evaluateVictory(), VICTORY_TURN_LIMIT, ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 67 - "expeditions.ts"
Cohesion: 0.04
Nodes (78): ArmyBarProps, ArmyRecruitPanelProps, HoldUpgradeCardProps, ProgressionModalProps, SummaryView, BatchShadow, hasUnchartedSea(), M7MutableContext (+70 more)

### Community 68 - "HexMap"
Cohesion: 0.07
Nodes (31): computeTerritoryBorderEdges(), computeTerritoryOwners(), findInlandCenter(), hexMap, EMBLEMS, hexSpiral(), isLandPassable(), IVisibilityEngine (+23 more)

### Community 69 - "SettlementDrawer.tsx"
Cohesion: 0.07
Nodes (64): hold, HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow(), TierPips(), CostAmounts (+56 more)

### Community 70 - "helpers.ts"
Cohesion: 0.11
Nodes (9): NORTH_SEA_RIM_LABEL, openNewGameFromBand(), restartDefaultGame(), TWIN_FJORDS_TILE_COORDS, DebugWindow, findRoadTile(), RoadsDebug, RenderStats (+1 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "m14-thralls-feasts.test.ts"
Cohesion: 0.20
Nodes (8): FEAST_CONSTANTS, THRALL_CONSTANTS, advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 73 - "deployment.ts"
Cohesion: 0.19
Nodes (17): ambushFlags(), ATK_ZONE_MAX_X, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, isAmbushing(), MAX_WAYPOINTS, ROW_ORDER (+9 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.14
Nodes (22): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), unpinned(), battleHeadline() (+14 more)

### Community 77 - "AxialCoord"
Cohesion: 0.05
Nodes (24): WarbandRendererBundle, WorldSceneHandle, line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor() (+16 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m14-unit-unlocks.test.ts"
Cohesion: 0.25
Nodes (8): getRecruitmentLock(), advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 80 - "m2-warbands-fow.test.ts"
Cohesion: 0.28
Nodes (7): findSupplyingSettlementsForWarband(), advance(), apply(), capitalOf(), newState(), recruit(), twinFjords

### Community 81 - "createInitialState"
Cohesion: 0.05
Nodes (43): applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), createInitialState(), isValidWithoutRivals(), makeStartingRegiment(), rebuildOwnedSettlements(), renownSourceOf() (+35 more)

### Community 82 - "saveCodec.ts"
Cohesion: 0.08
Nodes (65): isFaith(), isRealmName(), UnlockedShipClass, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions (+57 more)

### Community 83 - ".handleIncomingRaw"
Cohesion: 0.17
Nodes (10): decodeBase64Json(), exceedsSignalLimitOrForbidden(), hasForbiddenKeys(), isChunkEnvelopeCandidate(), isInternalFrameCandidate(), isRecord(), measureBoundedSignalValue(), parseManualSdpToken() (+2 more)

### Community 84 - "lords.ts"
Cohesion: 0.11
Nodes (39): LordSkillTreeModal(), LordSkillTreeModalProps, TIERS, RecruitLordPanelProps, Commander, computeLordBattleXpBonusPct(), computeLordDerivedStats(), computeLordFortReductionPct() (+31 more)

### Community 85 - "villages.ts"
Cohesion: 0.11
Nodes (23): seenBy(), applySeenCommand(), computeFactionVisibility(), ObserverSpec, SplitMix64, reorganiseStepCost(), createStartingSettlement(), coastal() (+15 more)

### Community 86 - "worldScene.ts"
Cohesion: 0.06
Nodes (35): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle (+27 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "applyCommand"
Cohesion: 0.07
Nodes (29): applyCommand(), EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), WarbandExpedition, advance(), apply(), newState(), twinFjords (+21 more)

### Community 89 - "FoundSettlementModal.tsx"
Cohesion: 0.22
Nodes (9): map, stateWithWarbandOnVillage(), FoundSettlementModal(), computeEffectiveFoundingCooldown(), getFoundingBlock(), getFoundingCost(), game(), map (+1 more)

### Community 90 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.15
Nodes (10): computeThrallCap(), isScoutWarband(), advance(), cancel(), capitalOf(), map, newState(), patch() (+2 more)

### Community 91 - "m9-p2p-sync.test.ts"
Cohesion: 0.12
Nodes (12): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry, verifyTurnHashChain(), engineRoot, make4PeerSlots(), make5PeerSlots() (+4 more)

### Community 92 - "sim_reg"
Cohesion: 0.22
Nodes (12): a_rout_shakes_nearby_friends_only(), ambush_wait_respects_los_concealment_and_denies_bonus_when_exposed_under_fire(), apply_casualties_and_morale(), charge_in_reach_does_not_abandon_waypoint_for_concealed_enemy(), group_order_hold_speed_penalty_applies_only_when_holding(), hold_order_with_advancing_reaction_sweeps_forward_against_hidden_enemies(), move_unit_persists_last_pos_across_ticks_and_resets_when_goal_changes(), only_victors_near_a_loser_pursue_it() (+4 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.06
Nodes (56): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generateSessionNonce(), generateTurnNonce(), HANDSHAKE_TIMEOUT_MS (+48 more)

### Community 94 - "determinism.test.ts"
Cohesion: 0.09
Nodes (13): NavalBattleInput, NavalBattleResult, ISimEngine, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, CustomThing, engineRoot, wasmPath (+5 more)

### Community 95 - "CellFeature"
Cohesion: 0.15
Nodes (13): BattleMap, CellFeature, Bog, DeepWater, DenseWoods, Ford, Gate, HighGround (+5 more)

### Community 96 - "m11b-victory-ui.test.ts"
Cohesion: 0.23
Nodes (11): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), VictoryProgressRow, DEFAULT_RENOWN_TARGET (+3 more)

### Community 97 - "NavalBattleInput"
Cohesion: 0.15
Nodes (13): NavalBattleInput, NavalEnvironment, CoastalFjord, OpenSea, NavalShipInput, NavalTactic, ArrowExchange, GrappleAndBoard (+5 more)

### Community 99 - "turnReportLines.ts"
Cohesion: 0.09
Nodes (31): RESOURCES, after, before, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip (+23 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "m17-content.test.ts"
Cohesion: 0.11
Nodes (24): MP_PROTOCOL_VERSION, WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth() (+16 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "GameCommand"
Cohesion: 0.15
Nodes (12): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+4 more)

### Community 108 - "experience.ts"
Cohesion: 0.08
Nodes (38): seasonalShare(), SettlementBuilding, advanceBuildingMastery(), degradeBuildingMasteryOnPillage(), getWarbandTrainingStatus(), isWorkshopBuilding(), MAX_WORKSHOP_MASTERY_XP, RankProgress (+30 more)

### Community 109 - "villages.spec.ts"
Cohesion: 0.11
Nodes (13): FOUNDING_CONSTANTS, expectFogged(), marchHirdTo(), returnToMainMenuFromBand(), tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow (+5 more)

### Community 110 - "winter.ts"
Cohesion: 0.10
Nodes (29): formatCalendarLabel(), MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), SEASONS, applyRegimentLosses(), computeFactionVillageBonuses() (+21 more)

### Community 111 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 112 - "CombatRegimentInput"
Cohesion: 0.25
Nodes (8): BoardPoint, CombatRegimentInput, GroupOrder, Flank, FocusRanged, Hold, Skirmish, LandBattleInput

### Community 113 - "combat-map.test.ts"
Cohesion: 0.22
Nodes (8): BOARD_H, BOARD_W, ALL_TERRAINS, engineRoot, hasPassablePath(), landInput(), reg(), wasmPath

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.07
Nodes (47): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+39 more)

### Community 115 - "r9-ui.spec.ts"
Cohesion: 0.14
Nodes (10): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS, expectGuideAboveHold(), expectGuideBar() (+2 more)

### Community 117 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 118 - "UnitReaction"
Cohesion: 0.29
Nodes (7): UnitReaction, AmbushWait, ChargeInReach, EngageNearest, HoldGround, PressTarget, RetreatOnContact

### Community 119 - "DeterministicMinHeap"
Cohesion: 0.40
Nodes (3): DeterministicMinHeap, computeRoadSegments(), traceRiver()

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "SeasonKind"
Cohesion: 0.40
Nodes (5): SeasonKind, Autumn, Spring, Summer, Winter

### Community 124 - "order-queue.test.ts"
Cohesion: 0.09
Nodes (13): minimapWarbandMarkers(), HIDDEN, initial(), map, march, withEnemyAt(), withHoldAt(), byId() (+5 more)

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.14
Nodes (15): visibleBoardUnits(), BATTLE_DOCTRINES, CombatRegimentInput, GROUP_ORDERS, UnitFrame, GarrisonPlan, battle(), engineRoot (+7 more)

### Community 126 - "BattleDoctrine"
Cohesion: 0.33
Nodes (6): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge

### Community 127 - "UnitAction"
Cohesion: 0.33
Nodes (6): UnitAction, Flee, Idle, Melee, Move, Shoot

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 130 - "coords.ts"
Cohesion: 0.08
Nodes (41): HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), hexRing(), MAX_ABS_COORD, IPathfinder, MAX_PATH_COST, TsPathfinder (+33 more)

### Community 131 - "DistanceBand"
Cohesion: 0.40
Nodes (5): DistanceBand, Far, Melee, Mid, Skirmish

### Community 133 - "@playwright/test"
Cohesion: 0.13
Nodes (14): @playwright/test, openBandMenu(), openBandPanel(), openBandSettings(), openSettlementTab(), RIVERS_OF_THE_RUS_LABEL, startDefaultGame(), TWIN_FJORDS_EMBARK_TILE (+6 more)

### Community 134 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 135 - "m11-income-projection.test.ts"
Cohesion: 0.28
Nodes (6): map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY

## Knowledge Gaps
- **83 isolated node(s):** `Flank`, `FocusRanged`, `Hold`, `Skirmish`, `AmbushWait` (+78 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1163 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `HexMap` to `minimap.ts`, `coords.ts`, `terrainMath.ts`, `FirstTurnGuide.tsx`, `m11-income-projection.test.ts`, `siege.ts`, `DiplomacyModal.tsx`, `economy.ts`, `devServer.ts`, `villageView.ts`, `m16-villages.test.ts`, `client/package.json`, `App`, `m23-art-style.test.ts`, `HexMap`, `compareCodeUnits`, `index.ts`, `coords.ts`, `summaries.ts`, `isLandPassable`, `ArmyBar.tsx`, `m8-maps-suite.test.ts`, `boardMap.ts`, `MapEditorModal.tsx`, `react`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `mpController.ts`, `victory.ts`, `SettlementDrawer.tsx`, `m14-thralls-feasts.test.ts`, `BattleModal.tsx`, `AxialCoord`, `package.json`, `m14-unit-unlocks.test.ts`, `m2-warbands-fow.test.ts`, `createInitialState`, `saveCodec.ts`, `villages.ts`, `worldScene.ts`, `applyCommand`, `FoundSettlementModal.tsx`, `r10-houses-recruit-queue.test.ts`, `m9-p2p-sync.test.ts`, `webrtcMesh.ts`, `determinism.test.ts`, `m11b-victory-ui.test.ts`, `turnReportLines.ts`, `m17-content.test.ts`, `GameCommand`, `experience.ts`, `winter.ts`, `worker.test.ts`, `combat-map.test.ts`, `settlementOverlay.ts`, `m17-truce.test.ts`, `turnReportHistory.ts`, `order-queue.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **What connects `Flank`, `FocusRanged`, `Hold` to the rest of the system?**
  _83 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11822660098522167 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `mpController.ts`, `HexMap`, `PeerId`, `proceduralGen.ts`, `HexMap`, `turnSync.ts`, `compareCodeUnits`, `index.ts`, `createInitialState`, `m9-p2p-sync.test.ts`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.01904761904761905 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `mpController.ts`, `PeerId`, `.createManualOffer`, `.handleIncomingRaw`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `reducer.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05590386624869383 - nodes in this community are weakly interconnected._