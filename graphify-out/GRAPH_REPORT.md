# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 333 files · ~688,072 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3517 nodes · 12398 edges · 127 communities (119 shown, 8 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 307 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `08a5be17`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- turnReportLines.ts
- deployMemory.ts
- terrainMath.ts
- index.ts
- GameCommand
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- VillageActions.tsx
- villages.ts
- m6-religion-dilemmas.test.ts
- progression.ts
- P2PWireMessage
- @playwright/test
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
- GameState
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
- vitest
- m17-content.test.ts
- P2PTurnSyncSession
- winter.ts
- HexMap
- voyages.ts
- reducer.ts
- botPlanner.ts
- m16-villages.test.ts
- victory.ts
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
- classicTwinFjords.ts
- PeerId
- compilerOptions
- mpController.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- hexNeighbors
- package.json
- showCameraControls
- expeditions.ts
- createInitialState
- BattleBoard.tsx
- .acceptManualOffer
- saveCodec.ts
- BotWorkerClient
- warbandLayout.ts
- relay/tsconfig.json
- m14-unit-unlocks.test.ts
- BroadcastChannelLike
- m5-progression-xp.test.ts
- r10-houses-recruit-queue.test.ts
- m9-p2p-sync.test.ts
- webrtcMesh.ts
- m10.spec.ts
- granary-overflow.test.ts
- DiplomacyModal.tsx
- worker.test.ts
- check-relay.mjs
- warband-reorganise.test.ts
- worker.ts
- FakeWebSocket
- scaledMap.ts
- terrainPatterns.ts
- applyTurnBatch
- mod.rs
- m3-economy-saves.test.ts
- .connect
- .encodeOutgoingFrames
- warbandRenderer.ts
- r9-ui.spec.ts
- summaries.ts
- MultiplayerModal.tsx
- m12-roads.spec.ts
- m24-renderer-minor.test.ts
- keyboard-map.spec.ts
- m14-bot-voyages.test.ts
- turnSync.ts
- isLandPassable
- m10-recruitment.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- MoveMode
- botWorker.ts
- settlementOverlay.ts
- r8-ui.spec.ts
- m17-truce.test.ts

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 155 edges
2. `App()` - 144 edges
3. `createInitialState()` - 130 edges
4. `GameState` - 126 edges
5. `vitest` - 120 edges
6. `applyTurnBatch()` - 114 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 94 edges
10. `TWIN_FJORDS_MAP` - 81 edges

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

## Communities (127 total, 8 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.15
Nodes (17): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+9 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "turnReportLines.ts"
Cohesion: 0.21
Nodes (11): RESOURCES, flat, buildTurnReportLines(), formatRenownGain(), LOCAL_ONLY_KINDS, RENOWN_SOURCE_LABEL, REPORTED_EVENT_KINDS, RESOURCE_KEYS (+3 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.22
Nodes (8): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing(), CombatRegimentInput

### Community 4 - "terrainMath.ts"
Cohesion: 0.09
Nodes (36): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+28 more)

### Community 5 - "index.ts"
Cohesion: 0.07
Nodes (70): canAcceptProposalNow(), canProposeTreatyNow(), BatchConflictTracker, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById, DilemmaCategory (+62 more)

### Community 6 - "GameCommand"
Cohesion: 0.10
Nodes (21): isFaithRival(), isSameFaithCamp(), nearestSettlementDistanceBetween(), subtractCost(), TsBotPlanner, hexDistance(), Xoshiro128StarStar, BotPersonality (+13 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.15
Nodes (3): serializeDescription(), serializeIceCandidate(), WebRtcMeshTransport

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.16
Nodes (15): EXPEDITION_RANGE_BY_SHIP, WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn() (+7 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.08
Nodes (52): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+44 more)

### Community 10 - "VillageActions.tsx"
Cohesion: 0.16
Nodes (14): render(), settlement(), TREASURY, map, stateWithWarbandOnVillage(), CoalitionBanner(), FoundSettlementModal(), trapTabFocus() (+6 more)

### Community 11 - "villages.ts"
Cohesion: 0.15
Nodes (27): createStartingSettlement(), applyRegimentLosses(), coastal(), collectTribute(), countMen(), faithLandKeys(), FOUNDED_NAMES, FoundingCost (+19 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.05
Nodes (68): CATEGORY_LABELS, DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, CAMERA_BLOCKED_KEYS, formatSigned(), ProgressionModalProps (+60 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (86): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+78 more)

### Community 14 - "P2PWireMessage"
Cohesion: 0.23
Nodes (6): compareCodeUnits(), electCoordinatorExcluding(), P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 15 - "@playwright/test"
Cohesion: 0.14
Nodes (7): @playwright/test, openBandMenu(), openBandPanel(), openBandSettings(), openSettlementTab(), startDefaultGame(), selectHird()

### Community 16 - "economy.ts"
Cohesion: 0.04
Nodes (98): render(), hold, BuildingSymbol(), HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow() (+90 more)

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
Cohesion: 0.18
Nodes (11): FOUNDING_CONSTANTS, tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), StartDebugWindow, foundingSiteAwayFrom() (+3 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "GameState"
Cohesion: 0.15
Nodes (27): DiplomacyModalProps, FoundSettlementProps, SettlementDrawerProps, VillageActionsProps, BatchShadow, PrngState, M7MutableContext, FactionId (+19 more)

### Community 28 - "MapDefinition"
Cohesion: 0.06
Nodes (53): ProceduralPreview, HexDirection, MAX_ABS_COORD, ELEVATION_CLIMB_COST, EMBARK_COST, MOVE_COST_SCALE, RIVER_CROSSING_COST, TERRAIN_SPECS (+45 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "worldScene.ts"
Cohesion: 0.06
Nodes (27): createRoads(), DIRT, LANES, RoadsBundle, HexGridMode, TerrainField, WATER_LEVEL, createTerrainMesh() (+19 more)

### Community 31 - "client/package.json"
Cohesion: 0.10
Nodes (25): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+17 more)

### Community 32 - "App.tsx"
Cohesion: 0.06
Nodes (66): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+58 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.11
Nodes (20): AtmosphereBundle, BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere() (+12 more)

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

### Community 43 - "vitest"
Cohesion: 0.11
Nodes (11): start, endTurn(), newState(), RESOURCE_KEYS, SEEDS, twinFjords, axialOf(), mirrorAxial() (+3 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.16
Nodes (14): WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor() (+6 more)

### Community 45 - "P2PTurnSyncSession"
Cohesion: 0.12
Nodes (15): attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator(), majorityOf(), P2PTurnSyncSession (+7 more)

### Community 46 - "winter.ts"
Cohesion: 0.17
Nodes (13): createBotTurnRng(), SplitMix64, seasonIndexForMonth(), announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity() (+5 more)

### Community 47 - "HexMap"
Cohesion: 0.05
Nodes (45): TerritorySeat, WorldSceneHandle, AxialCoord, axialEquals(), IPathfinder, PathResult, TsPathfinder, computeStepCost() (+37 more)

### Community 48 - "voyages.ts"
Cohesion: 0.12
Nodes (18): computeSeasonalWarbandMaxMp(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_DESTINATION_SPECS, VOYAGE_LOSS_PCT (+10 more)

### Community 49 - "reducer.ts"
Cohesion: 0.07
Nodes (51): ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, commandPhase(), commandUnlockTier(), compareCommands() (+43 more)

### Community 50 - "botPlanner.ts"
Cohesion: 0.09
Nodes (33): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths() (+25 more)

### Community 51 - "m16-villages.test.ts"
Cohesion: 0.21
Nodes (10): besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor(), map, newGame() (+2 more)

### Community 52 - "victory.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.08
Nodes (54): after, before, TopBandProps, buildProvisionLines(), withDefaultOrders(), hashString32(), MONTH_PHASE_LABELS, monthInSeasonFor() (+46 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.11
Nodes (45): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+37 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.08
Nodes (37): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state, BUILDING_SYMBOL_KINDS (+29 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.08
Nodes (30): TWIN_FJORDS_MAP, encodeSaveFile(), battle(), engineRoot, KINDS, reg(), wasmPath, engineRoot (+22 more)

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
Nodes (53): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+45 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.11
Nodes (19): BoardMarker, BATTLE_DOCTRINES, BattleWinner, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS, NavalEnvironment, NavalShipInput (+11 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow, VICTORY_PATH_LABELS (+2 more)

### Community 69 - "classicTwinFjords.ts"
Cohesion: 0.21
Nodes (11): buildTwinFjordsMap(), charToTerrain(), CLASSIC_TWIN_FJORDS_MAP, LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial(), RIVER_OFFSET_PAIRS, SETTLEMENT_METADATA (+3 more)

### Community 70 - "PeerId"
Cohesion: 0.11
Nodes (8): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, MultiplayerControllerOptions, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.10
Nodes (23): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+15 more)

### Community 73 - "deployment.ts"
Cohesion: 0.11
Nodes (24): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X (+16 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.11
Nodes (31): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+23 more)

### Community 77 - "hexNeighbors"
Cohesion: 0.15
Nodes (12): line(), lineRoutes(), distanceRoute(), MarchDestination, marchTargetFor(), NamedPlace, MarchRoute, MarchRouteFinder (+4 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "showCameraControls"
Cohesion: 0.17
Nodes (6): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS

### Community 80 - "expeditions.ts"
Cohesion: 0.12
Nodes (28): hasUnchartedSea(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), EXPLORE_OUTCOME_WEIGHTS (+20 more)

### Community 81 - "createInitialState"
Cohesion: 0.08
Nodes (25): map, state, visibility, getOrBuildMap(), createInitialState(), resolveMap(), getFactionObservers(), declaresWarOnTurn() (+17 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.21
Nodes (16): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), GLYPHS, Scenery(), SCENERY_PATHS (+8 more)

### Community 83 - ".acceptManualOffer"
Cohesion: 0.22
Nodes (3): PeerSigningIdentity, RTCPeerConnectionLike, WebRtcMeshOptions

### Community 84 - "saveCodec.ts"
Cohesion: 0.08
Nodes (58): isFaith(), isRealmName(), UnlockedShipClass, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions (+50 more)

### Community 86 - "warbandLayout.ts"
Cohesion: 0.16
Nodes (15): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+7 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 89 - "BroadcastChannelLike"
Cohesion: 0.24
Nodes (4): close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 90 - "m5-progression-xp.test.ts"
Cohesion: 0.08
Nodes (32): GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, advanceBuildingMastery(), isWorkshopBuilding(), MAX_WORKSHOP_MASTERY_XP, RANK_SPECS, RankProgress (+24 more)

### Community 91 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.23
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 92 - "m9-p2p-sync.test.ts"
Cohesion: 0.05
Nodes (45): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, textDecoder, textEncoder (+37 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (40): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+32 more)

### Community 94 - "m10.spec.ts"
Cohesion: 0.22
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 95 - "granary-overflow.test.ts"
Cohesion: 0.28
Nodes (7): RENOWN_SOURCES, RenownSource, TurnEvent, base, map, siltedSettlement(), silverAfterMonth()

### Community 96 - "DiplomacyModal.tsx"
Cohesion: 0.19
Nodes (16): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+8 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "warband-reorganise.test.ts"
Cohesion: 0.12
Nodes (12): isUndoableCommand(), MAX_REGIMENTS_PER_WARBAND, hird(), apply(), map, newState(), apply(), freeNeighbors() (+4 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "scaledMap.ts"
Cohesion: 0.12
Nodes (23): DeterministicMinHeap, createGrid(), computeRoadSegments(), buildScaledMap(), buildVertexGraph(), centerOf(), detailed(), distanceBetween() (+15 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "applyTurnBatch"
Cohesion: 0.08
Nodes (26): applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf(), skippedEvent() (+18 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "m3-economy-saves.test.ts"
Cohesion: 0.08
Nodes (21): BattleModalProps, LandBattleInput, LandBattleResult, NavalBattleInput, NavalBattleResult, ISimEngine, Season, MAX_HEADER_BYTES (+13 more)

### Community 107 - ".connect"
Cohesion: 0.10
Nodes (7): PeerTransportEvents, TransportStatus, BroadcastChannelLike, isValidRelayUrl(), relayRoomUrl(), WebSocketLike, UnopenedWebSocket

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.14
Nodes (23): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+15 more)

### Community 110 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 111 - "summaries.ts"
Cohesion: 0.10
Nodes (30): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoverCard(), HoverCardProps (+22 more)

### Community 112 - "MultiplayerModal.tsx"
Cohesion: 0.26
Nodes (10): DEFAULT_RELAY_URL, ManualSdpAnswerResult, ManualSdpOfferResult, render(), MP_MODAL_TABS, MpModalTab, MultiplayerModal(), MultiplayerModalProps (+2 more)

### Community 113 - "m12-roads.spec.ts"
Cohesion: 0.13
Nodes (13): addLoopbackIceTwins(), DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, TWIN_FJORDS_HEX_COUNT (+5 more)

### Community 114 - "m24-renderer-minor.test.ts"
Cohesion: 0.08
Nodes (27): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createVillageMarkers(), HUT_OFFSETS, Piece, PieceMesh (+19 more)

### Community 116 - "m14-bot-voyages.test.ts"
Cohesion: 0.50
Nodes (3): PERSONALITIES, soak(), twinFjords

### Community 117 - "turnSync.ts"
Cohesion: 0.09
Nodes (51): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+43 more)

### Community 118 - "isLandPassable"
Cohesion: 0.14
Nodes (18): isLandPassable(), baseState(), besiegedState(), duel(), map, openPair(), siegeState(), skippedMessages() (+10 more)

### Community 119 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.33
Nodes (8): FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, readDismissed(), shortGoal(), victoryGoal(), VictoryRules

### Community 122 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 123 - "botWorker.ts"
Cohesion: 0.20
Nodes (9): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner, workerScope, BotWorkerResult (+1 more)

### Community 124 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (21): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), LAND_STYLE (+13 more)

### Community 125 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 126 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 940 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `turnReportLines.ts`, `deployMemory.ts`, `terrainMath.ts`, `GameCommand`, `m10-expeditions.test.ts`, `proceduralGen.ts`, `VillageActions.tsx`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `economy.ts`, `devServer.ts`, `MapDefinition`, `client/package.json`, `App.tsx`, `m23-art-style.test.ts`, `worldProps.ts`, `m17-content.test.ts`, `HexMap`, `m16-villages.test.ts`, `victory.ts`, `siege.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `combat/types.ts`, `m22-field-attack.test.ts`, `m11b-victory-ui.test.ts`, `mpController.ts`, `deployment.ts`, `BattleModal.tsx`, `hexNeighbors`, `package.json`, `createInitialState`, `saveCodec.ts`, `warbandLayout.ts`, `m14-unit-unlocks.test.ts`, `m5-progression-xp.test.ts`, `r10-houses-recruit-queue.test.ts`, `m9-p2p-sync.test.ts`, `granary-overflow.test.ts`, `DiplomacyModal.tsx`, `worker.test.ts`, `warband-reorganise.test.ts`, `applyTurnBatch`, `m3-economy-saves.test.ts`, `warbandRenderer.ts`, `summaries.ts`, `MultiplayerModal.tsx`, `m24-renderer-minor.test.ts`, `m14-bot-voyages.test.ts`, `turnSync.ts`, `isLandPassable`, `m10-recruitment.test.ts`, `turnReportHistory.ts`, `settlementOverlay.ts`, `m17-truce.test.ts`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09041835357624832 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `App.tsx`, `DiplomacyModal.tsx`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `client/package.json`, `VillageActions.tsx`, `vitest`, `m6-religion-dilemmas.test.ts`, `BattleModal.tsx`, `progression.ts`, `summaries.ts`, `MultiplayerModal.tsx`, `economy.ts`, `BattleBoard.tsx`, `hexNeighbors`, `FirstTurnGuide.tsx`, `TopBand.tsx`, `MapEditorModal.tsx`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06735159817351598 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `mpController.ts`, `.connect`, `.encodeOutgoingFrames`, `.acceptManualOffer`, `m9-p2p-sync.test.ts`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._