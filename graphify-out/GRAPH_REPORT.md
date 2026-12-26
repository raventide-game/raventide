# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 344 files · ~711,022 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3643 nodes · 13090 edges · 127 communities (119 shown, 8 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 316 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d2ac1002`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- DiplomacyModal.tsx
- deployMemory.ts
- terrainMath.ts
- diplomacy.ts
- HexMap
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- botPlanner.ts
- villages.ts
- reducer.ts
- progression.ts
- applyTurnBatch
- MultiplayerController
- economy.ts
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
- MapDefinition
- types.rs
- winter.ts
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
- P2PTurnSyncSession
- hexDistance
- villageMarkers.ts
- hexNeighbors
- coords.ts
- RegimentArchetype
- .getTile
- UnitSummary.tsx
- m12-roads.spec.ts
- m6-religion-dilemmas.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- index.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- state/types.ts
- m22-field-attack.test.ts
- m11b-victory-ui.test.ts
- FakeElement
- SettlementDrawer.tsx
- helpers.ts
- compilerOptions
- mpController.ts
- board.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- m16-villages.test.ts
- villageView.ts
- createInitialState
- visibility.ts
- Xoshiro128StarStar
- saveCodec.ts
- .processStateHashAck
- worldScene.ts
- relay/tsconfig.json
- m11b-victory.test.ts
- m10-expeditions.test.ts
- applyCommand
- m8-procedural-gen.test.ts
- declareWar
- webrtcMesh.ts
- m17-content.test.ts
- BotWorkerClient
- vitest
- worker.test.ts
- check-relay.mjs
- m14-unit-unlocks.test.ts
- worker.ts
- FakeWebSocket
- DeterministicMinHeap
- terrainPatterns.ts
- BroadcastChannelLike
- mod.rs
- classicTwinFjords.ts
- .acceptManualOffer
- computeWarbandPower
- warbandRenderer.ts
- saveStorage.ts
- warbands.ts
- m9-p2p-sync.test.ts
- m22-balance.test.ts
- settlementOverlay.ts
- m13.spec.ts
- isValidDiplomaticRelation
- turnSync.ts
- m14-seat-symmetry.test.ts
- m9-sync-perf.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- m12-audio.spec.ts
- BreakableTreatyKind
- board.ts
- r7-layout.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 159 edges
2. `App()` - 151 edges
3. `createInitialState()` - 137 edges
4. `GameState` - 130 edges
5. `vitest` - 125 edges
6. `applyTurnBatch()` - 118 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 95 edges
10. `Settlement` - 87 edges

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

## Communities (127 total, 8 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.20
Nodes (16): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTileOwners() (+8 more)

### Community 1 - "SimRegiment"
Cohesion: 0.22
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "DiplomacyModal.tsx"
Cohesion: 0.20
Nodes (13): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+5 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.16
Nodes (7): read(), rememberDeployment(), Remembered, StoreLike, defaultGroupOrder(), CombatRegimentInput, GarrisonPlan

### Community 4 - "terrainMath.ts"
Cohesion: 0.08
Nodes (38): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+30 more)

### Community 5 - "diplomacy.ts"
Cohesion: 0.06
Nodes (31): ACTIVE_TREATY_KINDS, ALLIANCE_TRADE_BONUS_PCT, BREAKABLE_TREATY_KINDS, BreakTreatyResult, canonicalizeTreaties(), DeclareWarResult, DIPLOMACY_EVENT_KINDS, DiplomacyEvent (+23 more)

### Community 6 - "HexMap"
Cohesion: 0.08
Nodes (33): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner, workerScope, BotWorkerResult (+25 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.12
Nodes (4): TransportStatus, serializeDescription(), utf8ByteLength(), WebRtcMeshTransport

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.17
Nodes (19): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+11 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.08
Nodes (59): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+51 more)

### Community 10 - "botPlanner.ts"
Cohesion: 0.08
Nodes (37): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+29 more)

### Community 11 - "villages.ts"
Cohesion: 0.12
Nodes (31): map, stateWithWarbandOnVillage(), FoundSettlementModal(), FoundSettlementProps, createStartingSettlement(), coastal(), collectTribute(), countMen() (+23 more)

### Community 12 - "reducer.ts"
Cohesion: 0.05
Nodes (80): RegimentOutcome, MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt() (+72 more)

### Community 13 - "progression.ts"
Cohesion: 0.07
Nodes (79): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+71 more)

### Community 14 - "applyTurnBatch"
Cohesion: 0.07
Nodes (28): applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), skippedEvent(), SEASONS, getCoalitionLeader(), advance() (+20 more)

### Community 15 - "MultiplayerController"
Cohesion: 0.11
Nodes (8): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, MultiplayerControllerOptions, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 16 - "economy.ts"
Cohesion: 0.09
Nodes (30): addResources(), applyCompletedBuilding(), applyPillageLoot(), assertSafeInt(), assertThrallCount(), BuildingChainSpec, cancelRecruitment(), cancelSettlementConstruction() (+22 more)

### Community 17 - "land.rs"
Cohesion: 0.06
Nodes (38): a_rout_shakes_nearby_friends_only(), allocate_capped_kills(), archetype_stats(), ArchetypeStats, ATK_ZONE_MAX_X, axemen_and_ship_crews_have_distinct_combat_archetypes(), band_from_distance(), BOARD_H (+30 more)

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
Cohesion: 0.20
Nodes (11): tileScreenPoint(), villageApproachTile(), VillageDebugWindow, nearestVillage(), expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS (+3 more)

### Community 26 - "TerrainKind"
Cohesion: 0.13
Nodes (17): coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), is_seafarer(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+9 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.05
Nodes (42): ObserverSpec, Season, SaveFileHeader, SeasonModifier, assertWarbandCanSail(), computeRepelPct(), EXPLORE_OUTCOME_WEIGHTS, EXPLORE_OUTCOMES (+34 more)

### Community 28 - "MapDefinition"
Cohesion: 0.09
Nodes (28): compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS, listBuiltinMaps() (+20 more)

### Community 29 - "types.rs"
Cohesion: 0.06
Nodes (39): BattleWinner, Attacker, Defender, Draw, DistanceBand, Far, Melee, Mid (+31 more)

### Community 30 - "winter.ts"
Cohesion: 0.10
Nodes (20): createBotTurnRng(), PrngState, SplitMix64, applyRegimentLosses(), announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster() (+12 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (26): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+18 more)

### Community 32 - "App.tsx"
Cohesion: 0.05
Nodes (72): App(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility(), INITIAL_CONFIG (+64 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.08
Nodes (30): AtmosphereBundle, BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere() (+22 more)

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
Cohesion: 0.11
Nodes (5): RTCDataChannelLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "P2PTurnSyncSession"
Cohesion: 0.12
Nodes (13): attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator(), majorityOf(), P2PTurnSyncSession (+5 more)

### Community 44 - "hexDistance"
Cohesion: 0.08
Nodes (28): nearestSettlementDistanceBetween(), hexDistance(), hexNeighbors(), isLandPassable(), reorganiseStepCost(), advance(), apply(), newState() (+20 more)

### Community 45 - "villageMarkers.ts"
Cohesion: 0.15
Nodes (6): MinimapBundle, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, KnownSite

### Community 46 - "hexNeighbors"
Cohesion: 0.19
Nodes (9): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, NamedPlace, MarchRoute, MarchRouteFinder (+1 more)

### Community 47 - "coords.ts"
Cohesion: 0.11
Nodes (29): assertHexDirection(), hasRiverOnEdge(), HEX_DIRECTIONS, HexDirection, hexRing(), hexSpiral(), MAX_ABS_COORD, SQRT3 (+21 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.07
Nodes (29): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, CombatRegimentInput, GroupOrder (+21 more)

### Community 49 - ".getTile"
Cohesion: 0.50
Nodes (8): withDefaultOrders(), hashString32(), assertUniqueRegimentId(), buildSiegeAssaultInput(), buildSiegeSallyOutInput(), buildWarbandBattleInput(), collectSiegeDefenderRegiments(), hasRiverBetween()

### Community 50 - "UnitSummary.tsx"
Cohesion: 0.40
Nodes (8): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, SettlementSummary(), WarbandSummary(), VillageSummary

### Community 51 - "m12-roads.spec.ts"
Cohesion: 0.09
Nodes (14): NORTH_SEA_RIM_LABEL, openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), TWIN_FJORDS_START, TWIN_FJORDS_TILE_COORDS, KeyboardDebugWindow, DebugWindow (+6 more)

### Community 52 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.06
Nodes (58): SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById, DilemmaCategory (+50 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "index.ts"
Cohesion: 0.07
Nodes (74): LordSkillTreeModal(), LordSkillTreeModalProps, TIERS, trapTabFocus(), MOVE_COST_SCALE, GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding (+66 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.15
Nodes (31): ambush_flags(), ambush_stance_triggers_in_light_forest_and_hills(), at(), base(), berserkers_beat_hird_levies_and_seafarers_ignore_river_penalty(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected() (+23 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (36): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+28 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (38): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state, BUILDING_SYMBOL_KINDS (+30 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.06
Nodes (28): initWasm(), LandBattleInput, NavalBattleInput, encodeSaveFile(), CustomThing, engineRoot, wasmPath, engineRoot (+20 more)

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
Cohesion: 0.16
Nodes (20): canUndoLastCommand(), planUndo(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand(), UndoLog, UndoPlan (+12 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (57): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+49 more)

### Community 65 - "state/types.ts"
Cohesion: 0.09
Nodes (43): ArmyBarProps, ArmyRecruitPanelProps, BattleModalProps, DilemmaModalProps, HoldUpgradeCardProps, ProgressionModalProps, RecruitLordPanelProps, ReligionModalProps (+35 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (9): base, rowLabels(), VICTORY_CAUSES, VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow, VICTORY_PATH_LABELS (+1 more)

### Community 69 - "SettlementDrawer.tsx"
Cohesion: 0.08
Nodes (48): render(), settlement(), TREASURY, BuildingSymbol(), HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps (+40 more)

### Community 70 - "helpers.ts"
Cohesion: 0.10
Nodes (20): @playwright/test, openBandMenu(), openBandPanel(), openBandSettings(), openSettlementTab(), RIVERS_OF_THE_RUS_LABEL, showCameraControls(), startDefaultGame() (+12 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.10
Nodes (23): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce() (+15 more)

### Community 73 - "board.ts"
Cohesion: 0.14
Nodes (19): LandPreset, BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine(), BattleDoctrine (+11 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.10
Nodes (33): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+25 more)

### Community 77 - "AxialCoord"
Cohesion: 0.06
Nodes (9): Window, WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, LandContext, SavedMarchOrder (+1 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m16-villages.test.ts"
Cohesion: 0.21
Nodes (9): besideVillage(), botGame(), capital(), found(), foundingSite(), map, newGame(), wasmPath (+1 more)

### Community 80 - "villageView.ts"
Cohesion: 0.20
Nodes (15): village, village, ACTION_LABEL, ACTIONS, VillageActions(), VillageActionsProps, buildVillageSummary(), formatVillageFaith() (+7 more)

### Community 81 - "createInitialState"
Cohesion: 0.05
Nodes (42): buildLargeMap(), withEnemyAt(), buildSyntheticMap(), getOrBuildMap(), TWIN_FJORDS_MAP, createInitialState(), makeStartingRegiment(), resolveMap() (+34 more)

### Community 82 - "visibility.ts"
Cohesion: 0.16
Nodes (12): hexDistanceCoords(), RIVER_CROSSING_COST, hasLineOfSight(), isNudgedLineClear(), IVisibilityEngine, roundIntDiv(), TsVisibilityEngine, VISIBILITY_FOG (+4 more)

### Community 83 - "Xoshiro128StarStar"
Cohesion: 0.22
Nodes (9): DiplomacyModalProps, BotPersonalitySpec, isFaithRival(), isSameFaithCamp(), Xoshiro128StarStar, BotPersonality, CovertMissionKind, ProposalTreatyKind (+1 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.05
Nodes (74): NavalBattleResult, isFaith(), isRealmName(), ISimEngine, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions (+66 more)

### Community 85 - ".processStateHashAck"
Cohesion: 0.37
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 86 - "worldScene.ts"
Cohesion: 0.07
Nodes (33): cameraDistanceLimits(), menuPanOffset(), createRoads(), DIRT, LANES, RoadsBundle, cycleHexGridMode(), HexGridMode (+25 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m11b-victory.test.ts"
Cohesion: 0.12
Nodes (15): COALITION_HOLD_SHARE_PCT, COALITION_RENOWN_PCT, DEFAULT_RENOWN_TARGET, evaluateVictory(), VICTORY_PATHS, VICTORY_TURN_LIMIT, VictoryConfig, VictoryResult (+7 more)

### Community 89 - "m10-expeditions.test.ts"
Cohesion: 0.18
Nodes (14): EXPEDITION_RANGE_BY_SHIP, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn(), startExplore() (+6 more)

### Community 90 - "applyCommand"
Cohesion: 0.05
Nodes (32): applyCommand(), rebuildOwnedSettlements(), renownSourceOf(), isUndoableCommand(), advance(), capitalOf(), EXPECTED_TRACKS, newState() (+24 more)

### Community 91 - "m8-procedural-gen.test.ts"
Cohesion: 0.26
Nodes (8): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, IMapGenerator, SEED_MATRIX, SeedMatrixCase

### Community 92 - "declareWar"
Cohesion: 0.29
Nodes (16): canAcceptProposalNow(), canProposeTreatyNow(), adjustDiplomaticTrust(), assertValidTurn(), breakTreaty(), clampTrust(), declareWar(), emitDiplomacyEvent() (+8 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (44): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, PeerTransportEvents, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes() (+36 more)

### Community 94 - "m17-content.test.ts"
Cohesion: 0.17
Nodes (13): WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor() (+5 more)

### Community 96 - "vitest"
Cohesion: 0.10
Nodes (29): RESOURCES, after, before, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip (+21 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "DeterministicMinHeap"
Cohesion: 0.28
Nodes (7): DeterministicMinHeap, computeRoadSegments(), distanceBetween(), indexOf(), snapSite(), touchesCoast(), traceRiver()

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "classicTwinFjords.ts"
Cohesion: 0.21
Nodes (12): setRiverOnEdge(), buildTwinFjordsMap(), charToTerrain(), CLASSIC_TWIN_FJORDS_MAP, LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial(), RIVER_OFFSET_PAIRS (+4 more)

### Community 107 - ".acceptManualOffer"
Cohesion: 0.16
Nodes (6): ManualSdpAnswerResult, ManualSdpOfferResult, PeerSigningIdentity, RTCPeerConnectionLike, WebRtcMeshOptions, MultiplayerModalProps

### Community 108 - "computeWarbandPower"
Cohesion: 0.38
Nodes (10): hasUnchartedSea(), beginExpedition(), canExplore(), computeGarrisonPower(), computeSeaReach(), findRaidOption(), getExpeditionRange(), listRaidOptions() (+2 more)

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.09
Nodes (37): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+29 more)

### Community 110 - "saveStorage.ts"
Cohesion: 0.36
Nodes (7): AutoSaveMeta, clearAutoSave(), isValidAutoSaveMeta(), openSaveDb(), readAutoSave(), StoredAutoSave, writeAutoSave()

### Community 111 - "warbands.ts"
Cohesion: 0.04
Nodes (87): HOLD, TREASURY, WARBAND, ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment() (+79 more)

### Community 112 - "m9-p2p-sync.test.ts"
Cohesion: 0.05
Nodes (46): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, textDecoder, textEncoder (+38 more)

### Community 113 - "m22-balance.test.ts"
Cohesion: 0.29
Nodes (6): BATTLE_DOCTRINES, GROUP_ORDERS, engineRoot, KINDS, TERRAINS, wasmPath

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (21): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), LAND_STYLE, SEA_STYLE (+13 more)

### Community 116 - "isValidDiplomaticRelation"
Cohesion: 0.38
Nodes (7): canonicalPair(), createInitialDiplomaticRelations(), isNonEmptyString(), isPlainObject(), isSafeInt(), isValidDiplomaticProposal(), isValidDiplomaticRelation()

### Community 117 - "turnSync.ts"
Cohesion: 0.08
Nodes (55): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+47 more)

### Community 118 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 119 - "m9-sync-perf.test.ts"
Cohesion: 0.70
Nodes (4): verifyTurnHashChain(), benchmarkSync(), bestOfSync(), makeSlots()

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.31
Nodes (8): start, FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, readDismissed(), shortGoal(), victoryGoal()

### Community 123 - "BreakableTreatyKind"
Cohesion: 0.67
Nodes (3): BatchConflictTracker, ActiveTreatyKind, BreakableTreatyKind

### Community 125 - "board.ts"
Cohesion: 0.20
Nodes (14): ambushFlags(), BoardUnitStats, deployLandBattle(), inDeployZone(), isAmbushing(), ROW_ORDER, startsHidden(), visibleBoardUnits() (+6 more)

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **66 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+61 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 969 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `DiplomacyModal.tsx`, `deployMemory.ts`, `terrainMath.ts`, `HexMap`, `villages.ts`, `progression.ts`, `applyTurnBatch`, `devServer.ts`, `MapDefinition`, `winter.ts`, `client/package.json`, `App.tsx`, `m23-art-style.test.ts`, `worldProps.ts`, `hexDistance`, `hexNeighbors`, `coords.ts`, `m6-religion-dilemmas.test.ts`, `index.ts`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `mpController.ts`, `BattleModal.tsx`, `package.json`, `m16-villages.test.ts`, `villageView.ts`, `createInitialState`, `visibility.ts`, `saveCodec.ts`, `worldScene.ts`, `m11b-victory.test.ts`, `m10-expeditions.test.ts`, `applyCommand`, `m8-procedural-gen.test.ts`, `m17-content.test.ts`, `worker.test.ts`, `m14-unit-unlocks.test.ts`, `warbandRenderer.ts`, `saveStorage.ts`, `warbands.ts`, `m9-p2p-sync.test.ts`, `m22-balance.test.ts`, `settlementOverlay.ts`, `turnSync.ts`, `m14-seat-symmetry.test.ts`, `m9-sync-perf.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `board.ts`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _66 weakly-connected nodes found - possible missing edges._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08019323671497584 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `DiplomacyModal.tsx`, `BattleBoard.tsx`, `villages.ts`, `progression.ts`, `App.tsx`, `client/package.json`, `UnitSummary.tsx`, `m6-religion-dilemmas.test.ts`, `index.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `BattleModal.tsx`, `villageView.ts`, `vitest`, `warbands.ts`, `FirstTurnGuide.tsx`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `diplomacy.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `mpController.ts`, `.acceptManualOffer`, `MultiplayerController`, `m9-p2p-sync.test.ts`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._