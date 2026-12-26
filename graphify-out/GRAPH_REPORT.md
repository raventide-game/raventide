# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 335 files · ~688,948 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3671 nodes · 12356 edges · 125 communities (115 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 305 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `eabde411`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- DiplomacyModal.tsx
- deployMemory.ts
- terrainMath.ts
- index.ts
- HexMap
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- App.tsx
- villages.ts
- reducer.ts
- progression.ts
- computeStepCost
- MultiplayerController
- .handleSignalEnvelope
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
- .fromSeed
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
- hexDistance
- villageMarkers.ts
- hexNeighbors
- coords.ts
- m14-voyages.test.ts
- siege.ts
- UnitSummary.tsx
- m12-roads.spec.ts
- m6-religion-dilemmas.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m5-progression-xp.test.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- TWIN_FJORDS_MAP
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- state/types.ts
- hexNeighbors
- m11b-victory-ui.test.ts
- FakeElement
- SettlementDrawer.tsx
- @playwright/test
- compilerOptions
- mpController.ts
- board.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- m16-villages.test.ts
- determinism.test.ts
- createInitialState
- visibility.ts
- warbandLayout.ts
- saveCodec.ts
- .processStateHashAck
- worldScene.ts
- relay/tsconfig.json
- m11b-victory.test.ts
- warbands.ts
- m10-expeditions.test.ts
- m8-procedural-gen.test.ts
- combat/types.ts
- webrtcMesh.ts
- compareCodeUnits
- BotWorkerClient
- buildTurnReportLines
- worker.test.ts
- check-relay.mjs
- m14-unit-unlocks.test.ts
- worker.ts
- FakeWebSocket
- scaledMap.ts
- terrainPatterns.ts
- AtmosphereBundle
- mod.rs
- save-march-order.test.ts
- .acceptManualOffer
- .safeCloseChannel
- warbandRenderer.ts
- REGIMENT_SPECS
- RecruitTab.tsx
- m9-p2p-sync.test.ts
- m12.spec.ts
- SettlementOverlayBundle
- m13.spec.ts
- turnSync.ts
- r9-ui.spec.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- granary-overflow.test.ts
- m21-battle-board.test.ts
- r8-ui.spec.ts
- showCameraControls
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 150 edges
2. `GameState` - 121 edges
3. `vitest` - 121 edges
4. `createInitialState()` - 120 edges
5. `applyTurnBatch()` - 105 edges
6. `P2PTurnSyncSession` - 97 edges
7. `AxialCoord` - 95 edges
8. `FactionId` - 93 edges
9. `App()` - 88 edges
10. `Settlement` - 76 edges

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

## Communities (125 total, 10 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.13
Nodes (24): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTerrainColor() (+16 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "DiplomacyModal.tsx"
Cohesion: 0.10
Nodes (28): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, DIPLOMACY_TABS (+20 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.22
Nodes (8): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing(), CombatRegimentInput

### Community 4 - "terrainMath.ts"
Cohesion: 0.10
Nodes (32): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+24 more)

### Community 5 - "index.ts"
Cohesion: 0.04
Nodes (75): DiplomacyModalProps, formatCalendarLabel(), MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), BatchConflictTracker, SEASONS (+67 more)

### Community 6 - "HexMap"
Cohesion: 0.08
Nodes (43): FoundSettlementProps, BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner (+35 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.17
Nodes (3): TransportStatus, serializeDescription(), WebRtcMeshTransport

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.18
Nodes (19): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+11 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.11
Nodes (41): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+33 more)

### Community 10 - "App.tsx"
Cohesion: 0.02
Nodes (9): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, CameraViewState, DebugDetails() (+1 more)

### Community 11 - "villages.ts"
Cohesion: 0.08
Nodes (50): village, map, stateWithWarbandOnVillage(), village, FoundSettlementModal(), trapTabFocus(), ACTION_LABEL, ACTIONS (+42 more)

### Community 12 - "reducer.ts"
Cohesion: 0.05
Nodes (92): BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, canAcceptProposalNow(), canProposeTreatyNow(), chooseDilemmaOption(), CONSTRUCTION_TRACKS (+84 more)

### Community 13 - "progression.ts"
Cohesion: 0.05
Nodes (105): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+97 more)

### Community 14 - "computeStepCost"
Cohesion: 0.20
Nodes (10): IPathfinder, MAX_PATH_COST, PathResult, TsPathfinder, computeStepCost(), isTileValidForMode(), MIN_STEP_COST, MovementMode (+2 more)

### Community 15 - "MultiplayerController"
Cohesion: 0.12
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 16 - ".handleSignalEnvelope"
Cohesion: 0.23
Nodes (5): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), isValidPeerId(), PeerPublicKeyJwk, decodeBytesBase64()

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
Cohesion: 0.25
Nodes (8): tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), listVillages(), marchHirdNextToNearestVillage(), nearestVillage()

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.10
Nodes (33): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct() (+25 more)

### Community 28 - "MapDefinition"
Cohesion: 0.09
Nodes (27): MapEditorModalProps, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS, listBuiltinMaps() (+19 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - ".fromSeed"
Cohesion: 0.13
Nodes (10): createBotTurnRng(), ObserverSpec, SplitMix64, DILEMMA_MIN_GAP_TURNS, holds, map, state, triggersAt() (+2 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (22): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+14 more)

### Community 32 - "App"
Cohesion: 0.06
Nodes (38): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+30 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.10
Nodes (32): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+24 more)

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

### Community 43 - "P2PTurnSyncSession"
Cohesion: 0.15
Nodes (8): buildStepResult(), computeTurnCommitHash(), electCoordinator(), P2PTurnSyncSession, validateMpRevealCommands(), P2PStepResult, PeerId, TurnRevealMessage

### Community 44 - "hexDistance"
Cohesion: 0.07
Nodes (30): nearestSettlementDistanceBetween(), hexDistance(), isLandPassable(), computeSiegeYieldModifiers(), placeVillages(), applyWinterDisaster(), freeNeighbor(), act() (+22 more)

### Community 45 - "villageMarkers.ts"
Cohesion: 0.15
Nodes (6): MinimapBundle, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, KnownSite

### Community 46 - "hexNeighbors"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 47 - "coords.ts"
Cohesion: 0.06
Nodes (47): buildSyntheticMap(), assertHexDirection(), compareAxial(), HEX_DIRECTIONS, HexDirection, hexRing(), MAX_ABS_COORD, setRiverOnEdge() (+39 more)

### Community 48 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 49 - "siege.ts"
Cohesion: 0.15
Nodes (23): SEASON_MODIFIERS, SiegeYieldModifier, degradeBuildingMasteryOnPillage(), addFactionRenown(), applySiegeAssaultOutcome(), assertSafeInt(), assertUniqueRegimentId(), awardCaptureRenown() (+15 more)

### Community 50 - "UnitSummary.tsx"
Cohesion: 0.27
Nodes (12): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+4 more)

### Community 51 - "m12-roads.spec.ts"
Cohesion: 0.12
Nodes (8): openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), TWIN_FJORDS_TILE_COORDS, KeyboardDebugWindow, DebugWindow, findRoadTile(), RoadsDebug

### Community 52 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.06
Nodes (51): CAMERA_BLOCKED_KEYS, ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_TRIGGER_CHANCE_PCT (+43 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m5-progression-xp.test.ts"
Cohesion: 0.04
Nodes (59): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoldCardProps, SETTLEMENT_KIND_LABEL (+51 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.16
Nodes (35): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+27 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.08
Nodes (36): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS (+28 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.19
Nodes (14): encodeSaveFile(), engineRoot, wasmPath, loadSimWasm(), DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandSettings() (+6 more)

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
Cohesion: 0.06
Nodes (51): DEFAULT_RELAY_URL, botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+43 more)

### Community 65 - "state/types.ts"
Cohesion: 0.06
Nodes (60): BattleModalProps, HoldUpgradeCardProps, RecruitTabProps, SettlementDrawerProps, BatchShadow, outcomes(), LandBattleInput, LandBattleResult (+52 more)

### Community 66 - "hexNeighbors"
Cohesion: 0.12
Nodes (28): getDesiredCultFocus(), getDesiredFaithPath(), matchChoiceHash(), hashString32(), hexNeighbors(), reorganiseStepCost(), buildSiegeAssaultInput(), buildSiegeSallyOutInput() (+20 more)

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.23
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), VictoryProgressRow, DEFAULT_RENOWN_TARGET (+2 more)

### Community 69 - "SettlementDrawer.tsx"
Cohesion: 0.06
Nodes (67): after, before, HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow(), TierPips() (+59 more)

### Community 70 - "@playwright/test"
Cohesion: 0.15
Nodes (6): @playwright/test, openBandPanel(), openSettlementTab(), startDefaultGame(), selectHird(), StartDebugWindow

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.07
Nodes (26): bytesToHex(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce(), HANDSHAKE_TIMEOUT_MS, ICE_DISCONNECT_GRACE_MS (+18 more)

### Community 73 - "board.ts"
Cohesion: 0.16
Nodes (19): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_W, BoardSide, BoardUnitStats, deployLandBattle(), HIRD (+11 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.10
Nodes (31): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+23 more)

### Community 77 - "AxialCoord"
Cohesion: 0.05
Nodes (14): WarbandRendererBundle, WorldSceneHandle, center, centerIdx, elementFromPoint, field, hexMap, overlay() (+6 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m16-villages.test.ts"
Cohesion: 0.17
Nodes (11): turnFactionRank(), FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), map (+3 more)

### Community 80 - "determinism.test.ts"
Cohesion: 0.13
Nodes (6): CustomThing, engineRoot, wasmPath, allocAndWrite(), RawWasmExports, readFramedBytes()

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (69): map, state, visibility, buildLargeMap(), computeFactionVisibility(), TWIN_FJORDS_MAP, applyCommand(), applyTurnBatch() (+61 more)

### Community 82 - "visibility.ts"
Cohesion: 0.19
Nodes (12): hexDistanceCoords(), TERRAIN_SPECS, hasLineOfSight(), isNudgedLineClear(), IVisibilityEngine, roundIntDiv(), TsVisibilityEngine, VISIBILITY_FOG (+4 more)

### Community 83 - "warbandLayout.ts"
Cohesion: 0.18
Nodes (14): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+6 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.09
Nodes (58): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+50 more)

### Community 85 - ".processStateHashAck"
Cohesion: 0.36
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 86 - "worldScene.ts"
Cohesion: 0.07
Nodes (32): cameraDistanceLimits(), menuPanOffset(), createRoads(), DIRT, LANES, RoadsBundle, cycleHexGridMode(), HexGridMode (+24 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m11b-victory.test.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 89 - "warbands.ts"
Cohesion: 0.24
Nodes (10): computeWarbandObserver(), findAdjacentSpawnTile(), findNeighborDirection(), getWarbandMovementMode(), isWarbandStealthed(), ResolvedBatchMove, resolveWarbandMove(), ValidatedMove (+2 more)

### Community 90 - "m10-expeditions.test.ts"
Cohesion: 0.03
Nodes (33): HIDDEN, map, march, queuedOrderBlock(), viewerState(), bjornStrength(), coastalSettlementOf(), patchSettlement() (+25 more)

### Community 91 - "m8-procedural-gen.test.ts"
Cohesion: 0.26
Nodes (8): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, IMapGenerator, SEED_MATRIX, SeedMatrixCase

### Community 92 - "combat/types.ts"
Cohesion: 0.20
Nodes (9): DistanceBand, NAVAL_TACTICS, NavalEnvironment, NavalShipInput, NavalShipOutcome, NavalTactic, RegimentOutcome, ReplayFrame (+1 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (41): isValidPublicKeyJwk(), PeerTransportEvents, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly (+33 more)

### Community 94 - "compareCodeUnits"
Cohesion: 0.19
Nodes (10): compareCodeUnits(), attestationQuorum(), computeCommitsRootHash(), computeSlotsHash(), computeTurnRoster(), electCoordinatorExcluding(), electLowestPeerId(), isSafeInt() (+2 more)

### Community 96 - "buildTurnReportLines"
Cohesion: 0.25
Nodes (7): RESOURCES, flat, buildTurnReportLines(), buildVoyageLines(), formatRenownGain(), signed(), TurnReportEvent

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

### Community 102 - "scaledMap.ts"
Cohesion: 0.12
Nodes (23): DeterministicMinHeap, createGrid(), computeRoadSegments(), buildScaledMap(), buildVertexGraph(), centerOf(), detailed(), distanceBetween() (+15 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "save-march-order.test.ts"
Cohesion: 0.11
Nodes (13): engineRoot, wasmPath, enc, engineRoot, initialState(), nonce, salt, wasmPath (+5 more)

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.09
Nodes (38): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+30 more)

### Community 110 - "REGIMENT_SPECS"
Cohesion: 0.40
Nodes (4): BOARD_UNIT_STATS, defaultGroupOrder(), withDefaultOrders(), REGIMENT_SPECS

### Community 111 - "RecruitTab.tsx"
Cohesion: 0.11
Nodes (25): render(), settlement(), TREASURY, render(), hold, CostList(), describeRecruitGear(), RecruitGearSummary (+17 more)

### Community 112 - "m9-p2p-sync.test.ts"
Cohesion: 0.05
Nodes (46): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder (+38 more)

### Community 113 - "m12.spec.ts"
Cohesion: 0.20
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 117 - "turnSync.ts"
Cohesion: 0.08
Nodes (54): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+46 more)

### Community 119 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 124 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.15
Nodes (13): visibleBoardUnits(), BATTLE_DOCTRINES, GROUP_ORDERS, UnitFrame, battle(), engineRoot, KINDS, reg() (+5 more)

### Community 126 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 127 - "showCameraControls"
Cohesion: 0.17
Nodes (6): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1068 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `minimap.ts`, `DiplomacyModal.tsx`, `deployMemory.ts`, `terrainMath.ts`, `index.ts`, `villages.ts`, `progression.ts`, `devServer.ts`, `MapDefinition`, `.fromSeed`, `client/package.json`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `hexDistance`, `hexNeighbors`, `coords.ts`, `m14-voyages.test.ts`, `m6-religion-dilemmas.test.ts`, `m5-progression-xp.test.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `hexNeighbors`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `mpController.ts`, `BattleModal.tsx`, `AxialCoord`, `package.json`, `m16-villages.test.ts`, `determinism.test.ts`, `warbandLayout.ts`, `worldScene.ts`, `m11b-victory.test.ts`, `warbands.ts`, `m10-expeditions.test.ts`, `m8-procedural-gen.test.ts`, `buildTurnReportLines`, `worker.test.ts`, `m14-unit-unlocks.test.ts`, `save-march-order.test.ts`, `warbandRenderer.ts`, `REGIMENT_SPECS`, `RecruitTab.tsx`, `m9-p2p-sync.test.ts`, `turnSync.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `granary-overflow.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12807881773399016 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `terrainMath.ts`, `index.ts`, `proceduralGen.ts`, `villages.ts`, `reducer.ts`, `progression.ts`, `computeStepCost`, `openBandPanel`, `expeditions.ts`, `MapDefinition`, `.fromSeed`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `P2PTurnSyncSession`, `hexDistance`, `coords.ts`, `m14-voyages.test.ts`, `siege.ts`, `m6-religion-dilemmas.test.ts`, `m5-progression-xp.test.ts`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `state/types.ts`, `hexNeighbors`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `AxialCoord`, `m16-villages.test.ts`, `createInitialState`, `visibility.ts`, `worldScene.ts`, `m11b-victory.test.ts`, `warbands.ts`, `m8-procedural-gen.test.ts`, `BotWorkerClient`, `m14-unit-unlocks.test.ts`, `save-march-order.test.ts`, `warbandRenderer.ts`, `m9-p2p-sync.test.ts`, `turnSync.ts`, `FirstTurnGuide.tsx`, `granary-overflow.test.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `DiplomacyModal.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10227272727272728 - nodes in this community are weakly interconnected._
- **Why does `AxialCoord` connect `AxialCoord` to `terrainMath.ts`, `index.ts`, `HexMap`, `villages.ts`, `reducer.ts`, `progression.ts`, `computeStepCost`, `openBandPanel`, `expeditions.ts`, `.fromSeed`, `App`, `hexDistance`, `villageMarkers.ts`, `hexNeighbors`, `coords.ts`, `m14-voyages.test.ts`, `siege.ts`, `m6-religion-dilemmas.test.ts`, `MapEditorModal.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `state/types.ts`, `hexNeighbors`, `m16-villages.test.ts`, `visibility.ts`, `saveCodec.ts`, `worldScene.ts`, `warbands.ts`, `warbandRenderer.ts`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09747899159663866 - nodes in this community are weakly interconnected._