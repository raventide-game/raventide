# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 305 files · ~675,053 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3561 nodes · 11597 edges · 124 communities (111 shown, 13 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 292 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d5a2a5bc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- classicTwinFjords.ts
- marchDestinations.ts
- m17-content.test.ts
- isValidGameState
- ProgressionModal.tsx
- WebRTC Mesh Transport
- DeterministicMinHeap
- proceduralGen.ts
- AxialCoord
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
- MapDefinition
- types.rs
- m13.spec.ts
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
- WorldSceneHandle
- applyTurnBatch
- combat/types.ts
- terrainPatterns.ts
- economy.ts
- mpController.ts
- reducer.ts
- HexMap
- m22-field-attack.test.ts
- m5-progression-xp.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m9-p2p-sync.test.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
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
- BotWorkerClient
- PeerId
- compilerOptions
- GameCommand
- m8-procedural-gen.test.ts
- Sim WASM Crate
- BattleModal.tsx
- summaries.ts
- winter.ts
- deployMemory.ts
- expeditions.ts
- createInitialState
- m14-thralls-feasts.test.ts
- FactionId
- applyCommand
- m12-roads.test.ts
- .acceptManualOffer
- relay/tsconfig.json
- .processStateHashAck
- m11b-victory-ui.test.ts
- voyages.ts
- WarbandRendererBundle
- turnSync.ts
- webrtcMesh.ts
- webrtcMesh.test.ts
- state/types.ts
- siege.ts
- helpers.ts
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
- warband-reorganise.test.ts
- m14-voyages.test.ts
- FirstTurnGuide.tsx
- hexNeighbors
- App.tsx
- r9-ui.spec.ts
- settlementOverlay.ts
- worker.test.ts
- IVisibilityEngine
- m22-field-attack.spec.ts
- m17-truce.test.ts
- granary-overflow.test.ts
- reducer.ts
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
10. `App()` - 73 edges

## Surprising Connections (you probably didn't know these)
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/villages.spec.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- None detected.

## Communities (124 total, 13 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.08
Nodes (18): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+10 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "classicTwinFjords.ts"
Cohesion: 0.18
Nodes (13): buildLargeMap(), assertHexDirection(), setRiverOnEdge(), buildTwinFjordsMap(), charToTerrain(), LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial() (+5 more)

### Community 3 - "marchDestinations.ts"
Cohesion: 0.18
Nodes (11): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+3 more)

### Community 4 - "m17-content.test.ts"
Cohesion: 0.15
Nodes (15): MP_PROTOCOL_VERSION, WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth() (+7 more)

### Community 5 - "isValidGameState"
Cohesion: 0.06
Nodes (78): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+70 more)

### Community 6 - "ProgressionModal.tsx"
Cohesion: 0.06
Nodes (13): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+5 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.07
Nodes (64): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+56 more)

### Community 10 - "AxialCoord"
Cohesion: 0.06
Nodes (60): MarchTurnPlan, AxialCoord, HEX_DIRECTIONS, HexDirection, hexRing(), MAX_ABS_COORD, SQRT3, IPathfinder (+52 more)

### Community 11 - "villages.ts"
Cohesion: 0.09
Nodes (36): VillageMarkersBundle, map, stateWithWarbandOnVillage(), ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActionsProps, LandContext (+28 more)

### Community 12 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.05
Nodes (60): ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById (+52 more)

### Community 13 - "progression.ts"
Cohesion: 0.08
Nodes (65): ShipClass, UnlockedShipClass, applyCompletedBuilding(), computeSettlementYield(), resolveEconomyAndSeasonTurn(), getWarbandTrainingStatus(), BASE_SCHOLARS_PER_FACTION, computeFactionDefenseBonusPct() (+57 more)

### Community 14 - "compareCodeUnits"
Cohesion: 0.11
Nodes (20): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeCommitsRootHash(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator() (+12 more)

### Community 15 - "botPlanner.ts"
Cohesion: 0.08
Nodes (37): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths(), CONSTRUCTION_TRACKS (+29 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.07
Nodes (37): createRoads(), DIRT, LANES, RoadsBundle, AxialBounds, BiomeSample, createTerrainField(), EDGE_COS0 (+29 more)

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
Cohesion: 0.11
Nodes (28): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+20 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "SettlementDrawer.tsx"
Cohesion: 0.04
Nodes (16): render(), settlement(), TREASURY, ChainArrow(), describeRecruitGear(), RecruitGearSummary, CONSTRUCTION_TRACKS, formatSigned() (+8 more)

### Community 28 - "MapDefinition"
Cohesion: 0.06
Nodes (36): GameSetupScreenProps, MapEditorModalProps, BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, planner (+28 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 31 - "client/package.json"
Cohesion: 0.10
Nodes (25): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+17 more)

### Community 32 - "App"
Cohesion: 0.09
Nodes (29): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), isCoordExplored(), readCameraControlsVisible(), undoLabel() (+21 more)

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
Cohesion: 0.10
Nodes (25): hashCoords(), HEX_RADIUS, TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock() (+17 more)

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
Cohesion: 0.10
Nodes (26): after, before, buildProvisionLines(), formatCalendarLabel(), MONTH_PHASE_LABELS, monthInSeasonFor(), MONTHS_PER_SEASON, MONTHS_PER_YEAR (+18 more)

### Community 45 - "combat/types.ts"
Cohesion: 0.06
Nodes (58): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), KIND_SHORT, nearestEnemy(), ambushFlags() (+50 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "economy.ts"
Cohesion: 0.07
Nodes (33): PersonalityProfile, Season, SaveFileHeader, ActiveConstruction, BUILDING_KINDS, BuildingChainSpec, BuildingKind, BuildingTierSpec (+25 more)

### Community 48 - "mpController.ts"
Cohesion: 0.07
Nodes (31): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder (+23 more)

### Community 49 - "reducer.ts"
Cohesion: 0.07
Nodes (67): canAcceptProposalNow(), canProposeTreatyNow(), BatchConflictTracker, RENOWN_SOURCES, RenownSource, TurnEvent, COVERT_COOLDOWN_TURNS, GATE_SABOTAGE_DURATION_TURNS (+59 more)

### Community 50 - "HexMap"
Cohesion: 0.12
Nodes (24): FoundSettlementProps, PendingRequest, TsBotPlanner, axialEquals(), HexMap, P2PTurnSyncSessionConfig, GameState, IBotPlanner (+16 more)

### Community 51 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 52 - "m5-progression-xp.test.ts"
Cohesion: 0.08
Nodes (37): GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, advanceBuildingMastery(), computeRegimentCombatRating(), computeWorkshopMasteryBonusPct(), computeWorkshopMasteryRank(), getRegimentRank() (+29 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m9-p2p-sync.test.ts"
Cohesion: 0.11
Nodes (13): GENESIS_HASH, PeerSlot, ReconnectRequestMessage, verifyTurnHashChain(), engineRoot, make4PeerSessions(), make4PeerSlots(), make5PeerSessions() (+5 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (37): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+29 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (43): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS (+35 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.05
Nodes (40): LandBattleInput, NavalBattleInput, NavalBattleResult, ISimEngine, encodeSaveFile(), MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, MAX_SAVE_BYTES (+32 more)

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
Cohesion: 0.17
Nodes (18): canUndoLastCommand(), planUndo(), recordCommand(), replayCommands(), undoLastCommand(), advance(), apply(), buildCommand() (+10 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.05
Nodes (56): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+48 more)

### Community 65 - "worldScene.ts"
Cohesion: 0.08
Nodes (19): cameraDistanceLimits(), MIN_CAMERA_DISTANCE, catmullRom1D(), computeRiverEdgePolylines(), HexGridMode, TerrainField, createTerrainMesh(), FOG_OF_WAR_GLSL (+11 more)

### Community 66 - "m14-unit-unlocks.test.ts"
Cohesion: 0.25
Nodes (8): RECRUITABLE_REGIMENT_KINDS, advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 67 - "scripts"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 70 - "PeerId"
Cohesion: 0.11
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "GameCommand"
Cohesion: 0.16
Nodes (9): GameCommand, UNDO_CLASS_BY_TYPE, UndoClass, UndoLog, UndoPlan, map, game(), map (+1 more)

### Community 73 - "m8-procedural-gen.test.ts"
Cohesion: 0.26
Nodes (8): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, IMapGenerator, SEED_MATRIX, SeedMatrixCase

### Community 76 - "BattleModal.tsx"
Cohesion: 0.04
Nodes (18): applyPlayerGearTier(), BattleModal(), BattleModalProps, buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS (+10 more)

### Community 77 - "summaries.ts"
Cohesion: 0.10
Nodes (28): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), HoverCard(), HoverCardProps (+20 more)

### Community 78 - "winter.ts"
Cohesion: 0.29
Nodes (10): announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity(), isSeaIced(), WINTER_DISASTERS, WinterDisaster (+2 more)

### Community 79 - "deployMemory.ts"
Cohesion: 0.24
Nodes (6): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone()

### Community 80 - "expeditions.ts"
Cohesion: 0.13
Nodes (23): hasUnchartedSea(), beginExpedition(), canExplore(), computeRepelPct(), computeSeaReach(), EXPLORE_OUTCOME_WEIGHTS, EXPLORE_OUTCOMES, EXPLORE_TREASURE_RENOWN (+15 more)

### Community 81 - "createInitialState"
Cohesion: 0.06
Nodes (39): getOrBuildMap(), TWIN_FJORDS_MAP, createInitialState(), resolveMap(), endTurn(), newState(), RESOURCE_KEYS, SEEDS (+31 more)

### Community 82 - "m14-thralls-feasts.test.ts"
Cohesion: 0.25
Nodes (6): advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 83 - "FactionId"
Cohesion: 0.10
Nodes (17): COALITION_HOLD_SHARE_PCT, COALITION_RENOWN_PCT, DEFAULT_RENOWN_TARGET, evaluateVictory(), getCoalitionLeader(), VICTORY_PATHS, VICTORY_TURN_LIMIT, VictoryConfig (+9 more)

### Community 84 - "applyCommand"
Cohesion: 0.13
Nodes (15): applyCommand(), rebuildOwnedSettlements(), renownSourceOf(), createRenownLedger(), startExplore(), startRaid(), advance(), capitalOf() (+7 more)

### Community 85 - "m12-roads.test.ts"
Cohesion: 0.29
Nodes (4): engineRoot, GLYPHS, LINE, wasmPath

### Community 86 - ".acceptManualOffer"
Cohesion: 0.16
Nodes (6): ManualSdpAnswerResult, ManualSdpOfferResult, PeerSigningIdentity, RTCPeerConnectionLike, serializeDescription(), MultiplayerModalProps

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - ".processStateHashAck"
Cohesion: 0.38
Nodes (3): P2PSecurityViolation, StateHashAckMessage, TurnHashChainEntry

### Community 89 - "m11b-victory-ui.test.ts"
Cohesion: 0.24
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+2 more)

### Community 90 - "voyages.ts"
Cohesion: 0.12
Nodes (17): computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT, VOYAGE_LOSS_PCT, VOYAGE_LOST_CAP_PCT (+9 more)

### Community 91 - "WarbandRendererBundle"
Cohesion: 0.22
Nodes (3): WarbandRendererBundle, ReachableTile, FactionVisibility

### Community 92 - "turnSync.ts"
Cohesion: 0.10
Nodes (49): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+41 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (42): isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly (+34 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.09
Nodes (24): bytesToHex(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce(), HANDSHAKE_TIMEOUT_MS (+16 more)

### Community 95 - "state/types.ts"
Cohesion: 0.10
Nodes (31): DilemmaModalProps, DiplomacyModalProps, BatchShadow, subtractCost(), PrngState, M7MutableContext, FactionId, FactionState (+23 more)

### Community 96 - "siege.ts"
Cohesion: 0.09
Nodes (48): hashString32(), hexDistance(), isLandPassable(), computeSiegeYieldModifiers(), isHostileActionBlockedByTreaty(), applyPillageLoot(), pillageSettlement(), degradeBuildingMasteryOnPillage() (+40 more)

### Community 97 - "helpers.ts"
Cohesion: 0.06
Nodes (37): @playwright/test, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL (+29 more)

### Community 99 - "Xoshiro128StarStar"
Cohesion: 0.27
Nodes (7): BotPersonalitySpec, isFaithRival(), isSameFaithCamp(), Xoshiro128StarStar, BotPersonality, ProposalTreatyKind, FaithPath

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "turnReportLines.ts"
Cohesion: 0.10
Nodes (25): RESOURCES, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS (+17 more)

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
Cohesion: 0.18
Nodes (14): EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup() (+6 more)

### Community 108 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 109 - "warbandLayout.ts"
Cohesion: 0.18
Nodes (14): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+6 more)

### Community 110 - "warband-reorganise.test.ts"
Cohesion: 0.24
Nodes (7): isUndoableCommand(), apply(), freeNeighbors(), newState(), split(), twinFjords, wb()

### Community 111 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 112 - "FirstTurnGuide.tsx"
Cohesion: 0.13
Nodes (13): minimapWarbandMarkers(), start, hexMap, state, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps (+5 more)

### Community 113 - "hexNeighbors"
Cohesion: 0.38
Nodes (9): hexNeighbors(), baseState(), besiegedState(), duel(), map, openPair(), siegeState(), skippedMessages() (+1 more)

### Community 114 - "App.tsx"
Cohesion: 0.02
Nodes (9): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, DebugDetails(), DebugDetailsProps (+1 more)

### Community 115 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 116 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (26): minimapTileOwners(), createSettlementOverlay(), Nameplate, SettlementOverlayBundle, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners() (+18 more)

### Community 117 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 122 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 123 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 124 - "reducer.ts"
Cohesion: 0.06
Nodes (70): computeFactionVisibility(), applyTurnBatch(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, cloneBatchConflictTracker() (+62 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Archers` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1090 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `worldProps.ts` to `minimap.ts`, `classicTwinFjords.ts`, `marchDestinations.ts`, `m17-content.test.ts`, `isValidGameState`, `AxialCoord`, `villages.ts`, `m6-religion-dilemmas.test.ts`, `progression.ts`, `terrainMath.ts`, `devServer.ts`, `warbandRenderer.ts`, `SettlementDrawer.tsx`, `MapDefinition`, `client/package.json`, `App`, `m23-art-style.test.ts`, `applyTurnBatch`, `combat/types.ts`, `economy.ts`, `reducer.ts`, `HexMap`, `m22-field-attack.test.ts`, `m5-progression-xp.test.ts`, `m9-p2p-sync.test.ts`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `worldScene.ts`, `m14-unit-unlocks.test.ts`, `scripts`, `GameCommand`, `m8-procedural-gen.test.ts`, `summaries.ts`, `deployMemory.ts`, `createInitialState`, `m14-thralls-feasts.test.ts`, `FactionId`, `applyCommand`, `m12-roads.test.ts`, `m11b-victory-ui.test.ts`, `webrtcMesh.test.ts`, `state/types.ts`, `siege.ts`, `turnReportLines.ts`, `m10-expeditions.test.ts`, `m14-seat-symmetry.test.ts`, `warbandLayout.ts`, `warband-reorganise.test.ts`, `m14-voyages.test.ts`, `FirstTurnGuide.tsx`, `hexNeighbors`, `settlementOverlay.ts`, `worker.test.ts`, `m17-truce.test.ts`, `granary-overflow.test.ts`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07681365576102418 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `.encodeOutgoingFrames`, `.verifyAndDispatchSignal`, `.connect`, `mpController.ts`, `.acceptManualOffer`, `webrtcMesh.ts`, `webrtcMesh.test.ts`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `m17-content.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14705882352941177 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `compareCodeUnits` to `PeerId`, `MapDefinition`, `mpController.ts`, `reducer.ts`, `HexMap`, `m9-p2p-sync.test.ts`, `.processStateHashAck`, `turnSync.ts`, `webrtcMesh.test.ts`, `state/types.ts`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `isValidGameState` be split into smaller, more focused modules?**
  _Cohesion score 0.05818395533352924 - nodes in this community are weakly interconnected._