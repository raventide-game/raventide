# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 297 files · ~669,089 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3325 nodes · 11620 edges · 118 communities (111 shown, 7 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 293 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c2839f60`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- MapTile
- App.tsx
- m17-content.test.ts
- saveCodec.ts
- DilemmaModal.tsx
- WebRTC Mesh Transport
- @playwright/test
- proceduralGen.ts
- GameState
- villages.ts
- diplomacy.ts
- progression.ts
- .handleTurnReveal
- m5-progression-xp.test.ts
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
- scaledMap.ts
- reducer.ts
- types.rs
- helpers.ts
- client/package.json
- TWIN_FJORDS_MAP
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
- m6-religion-dilemmas.test.ts
- board.ts
- terrainPatterns.ts
- m16-villages.test.ts
- compareCodeUnits
- turnReportLines.ts
- m14-seat-symmetry.test.ts
- m22-field-attack.test.ts
- validateWireMessage
- Xoshiro PRNG Rust
- Shared TypeScript Config
- parseManualSdpToken
- simulate_land_battle
- MapEditorModal.tsx
- HexGridMode
- determinism.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- m2-warbands-fow.test.ts
- m11b-victory.test.ts
- scripts
- FakeElement
- .fromSeed
- PeerId
- compilerOptions
- BattleBoard.tsx
- warbandLayout.ts
- Sim WASM Crate
- BattleModal.tsx
- villageView.ts
- deployMemory.ts
- warband-reorganise.test.ts
- expeditions.ts
- createInitialState
- combat/types.ts
- MapDefinition
- botPlanner.ts
- deployment.ts
- .acceptManualOffer
- relay/tsconfig.json
- m10-expeditions.test.ts
- TopBand.tsx
- m17-bot-battles.test.ts
- openBandPanel
- turnSync.ts
- webrtcMesh.ts
- webrtcMesh.test.ts
- m14-voyages.test.ts
- BroadcastChannelLike
- m10-recruitment.test.ts
- check-relay.mjs
- worldScene.ts
- worker.ts
- FakeWebSocket
- m12-roads.spec.ts
- m12.spec.ts
- .connect
- mod.rs
- m11b-victory-ui.test.ts
- m17-truce.test.ts
- coords.ts
- botWorker.ts
- build-wasm.mjs
- granary-overflow.test.ts
- FirstTurnGuide.tsx
- r7-layout.spec.ts
- compareCommands
- SettlementOverlayBundle
- siege.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 146 edges
2. `App()` - 129 edges
3. `createInitialState()` - 123 edges
4. `GameState` - 121 edges
5. `applyTurnBatch()` - 111 edges
6. `vitest` - 107 edges
7. `P2PTurnSyncSession` - 97 edges
8. `AxialCoord` - 96 edges
9. `FactionId` - 92 edges
10. `executeCommandInPlace()` - 76 edges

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

## Communities (118 total, 7 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.21
Nodes (12): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MinimapBundle, MinimapExtent, minimapTerrainColor(), minimapToWorld() (+4 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "MapTile"
Cohesion: 0.10
Nodes (27): hexEdgeDistance(), raycastTerrain(), benchmarkRaycasts(), assertHexDirection(), axialToWorld(), setRiverOnEdge(), TerrainSpec, TerrainType (+19 more)

### Community 3 - "App.tsx"
Cohesion: 0.06
Nodes (61): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+53 more)

### Community 4 - "m17-content.test.ts"
Cohesion: 0.16
Nodes (14): WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor() (+6 more)

### Community 5 - "saveCodec.ts"
Cohesion: 0.05
Nodes (86): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+78 more)

### Community 6 - "DilemmaModal.tsx"
Cohesion: 0.12
Nodes (23): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, CAMERA_BLOCKED_KEYS, CLIMATE_LABELS (+15 more)

### Community 8 - "@playwright/test"
Cohesion: 0.10
Nodes (11): @playwright/test, startDefaultGame(), KeyboardDebugWindow, Probe, BUTTONS, CAMERA, CHIPS, addReadyBadge() (+3 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.09
Nodes (51): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+43 more)

### Community 10 - "GameState"
Cohesion: 0.11
Nodes (35): FoundSettlementProps, applyReplayedOrders(), chooseVillageAction(), computeFactionStrengths(), createBatchShadow(), holdGarrison(), isFaithRival(), isSameFaithCamp() (+27 more)

### Community 11 - "villages.ts"
Cohesion: 0.09
Nodes (37): PrngState, rotl32(), createStartingSettlement(), applyRegimentLosses(), computeFactionRaidLootBonusPct(), computeReligionRaidLootBonusPct(), coastal(), collectTribute() (+29 more)

### Community 12 - "diplomacy.ts"
Cohesion: 0.05
Nodes (88): DiplomacyModalProps, canAcceptProposalNow(), canProposeTreatyNow(), BatchConflictTracker, M7MutableContext, FactionId, CovertCooldownEntry, CovertMissionKind (+80 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (92): CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal(), SHIP_LABELS (+84 more)

### Community 14 - ".handleTurnReveal"
Cohesion: 0.17
Nodes (5): computeTurnCommitHash(), isValidNonce(), validateMpRevealCommands(), TurnCommitMessage, TurnRevealMessage

### Community 15 - "m5-progression-xp.test.ts"
Cohesion: 0.05
Nodes (55): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), RecruitGearSummary, buildRegimentStats() (+47 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.07
Nodes (31): AxialBounds, BiomeSample, createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0, EDGE_SIN1, fbm2D() (+23 more)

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

### Community 25 - "warbandRenderer.ts"
Cohesion: 0.09
Nodes (39): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+31 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "scaledMap.ts"
Cohesion: 0.12
Nodes (21): DeterministicMinHeap, computeRoadSegments(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf(), mirrorEast() (+13 more)

### Community 28 - "reducer.ts"
Cohesion: 0.08
Nodes (44): populateFuturePreQueuedConflicts(), isLandPassable(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, cloneBatchConflictTracker() (+36 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "helpers.ts"
Cohesion: 0.14
Nodes (14): addLoopbackIceTwins(), DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL (+6 more)

### Community 31 - "client/package.json"
Cohesion: 0.10
Nodes (27): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+19 more)

### Community 32 - "TWIN_FJORDS_MAP"
Cohesion: 0.12
Nodes (20): encodeSaveFile(), MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, SaveFileHeader, engineRoot, wasmPath, assertEconomyInvariants(), engineRoot (+12 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.12
Nodes (13): AtmosphereBundle, buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01(), MAX_SMOKE_SOURCES, SEASON_GRADES, SeasonGrade (+5 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.11
Nodes (24): hashCoords(), HEX_RADIUS, TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock() (+16 more)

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
Cohesion: 0.05
Nodes (17): Window, TerritorySeat, VillageMarkersBundle, WarbandRendererBundle, WorldSceneHandle, MarchDestination, NamedPlace, MarchTurnPlan (+9 more)

### Community 44 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.08
Nodes (40): DilemmaModalProps, DilemmaEffectBundle, applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_DEADLINE_TURNS, DILEMMA_TRIGGER_CHANCE_PCT, DISCOVERY_REVEAL_RADIUS (+32 more)

### Community 45 - "board.ts"
Cohesion: 0.15
Nodes (18): recallDeployment(), ambushFlags(), ATK_ZONE_MAX_X, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle(), HIRD, inDeployZone() (+10 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "m16-villages.test.ts"
Cohesion: 0.07
Nodes (30): map, stateWithWarbandOnVillage(), ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions(), VillageActionsProps, turnFactionRank() (+22 more)

### Community 48 - "compareCodeUnits"
Cohesion: 0.13
Nodes (15): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf() (+7 more)

### Community 49 - "turnReportLines.ts"
Cohesion: 0.19
Nodes (12): RESOURCES, flat, buildTurnReportLines(), formatRenownGain(), LOCAL_ONLY_KINDS, RENOWN_SOURCE_LABEL, REPORTED_EVENT_KINDS, RESOURCE_KEYS (+4 more)

### Community 50 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 51 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 52 - "validateWireMessage"
Cohesion: 0.25
Nodes (19): hasForbiddenKeys(), hasOnlyAllowedKeys(), isKnownBuildingKind(), isKnownRegimentKind(), isKnownVoyageDestination(), isPlainObject(), isSafeInt(), isSafeString() (+11 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "parseManualSdpToken"
Cohesion: 0.16
Nodes (7): decodeBase64Json(), exceedsSignalLimitOrForbidden(), hasForbiddenKeys(), measureBoundedSignalValue(), parseManualSdpToken(), RTCDataChannelLike, utf8ByteLength()

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.14
Nodes (39): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+31 more)

### Community 58 - "HexGridMode"
Cohesion: 0.13
Nodes (5): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneOptions

### Community 59 - "determinism.test.ts"
Cohesion: 0.13
Nodes (6): CustomThing, engineRoot, wasmPath, allocAndWrite(), RawWasmExports, readFramedBytes()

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
Nodes (22): canUndoLastCommand(), isUndoableCommand(), planUndo(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand(), UndoLog (+14 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.08
Nodes (40): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+32 more)

### Community 65 - "m2-warbands-fow.test.ts"
Cohesion: 0.17
Nodes (14): hexDistanceCoords(), computeFactionVisibility(), hasLineOfSight(), isNudgedLineClear(), isWarbandVisibleToFaction(), IVisibilityEngine, roundIntDiv(), TsVisibilityEngine (+6 more)

### Community 66 - "m11b-victory.test.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 67 - "scripts"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 69 - ".fromSeed"
Cohesion: 0.14
Nodes (10): createBotTurnRng(), SplitMix64, DILEMMA_MIN_GAP_TURNS, raidThralls(), holds, map, state, triggersAt() (+2 more)

### Community 70 - "PeerId"
Cohesion: 0.09
Nodes (20): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot (+12 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BattleBoard.tsx"
Cohesion: 0.20
Nodes (14): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), KIND_SHORT, nearestEnemy(), BOARD_H (+6 more)

### Community 73 - "warbandLayout.ts"
Cohesion: 0.18
Nodes (14): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+6 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.14
Nodes (17): applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS (+9 more)

### Community 77 - "villageView.ts"
Cohesion: 0.18
Nodes (15): village, village, HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary() (+7 more)

### Community 78 - "deployMemory.ts"
Cohesion: 0.21
Nodes (6): read(), rememberDeployment(), Remembered, StoreLike, CombatRegimentInput, GarrisonPlan

### Community 79 - "warband-reorganise.test.ts"
Cohesion: 0.24
Nodes (7): hird(), apply(), freeNeighbors(), newState(), split(), twinFjords, wb()

### Community 80 - "expeditions.ts"
Cohesion: 0.05
Nodes (61): hasUnchartedSea(), ObserverSpec, UnlockedShipClass, isHostileActionBlockedByTreaty(), applyPillageLoot(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition() (+53 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (73): buildLargeMap(), after, before, TWIN_FJORDS_MAP, applyCommand(), applyTurnBatch(), createInitialState(), makeStartingRegiment() (+65 more)

### Community 82 - "combat/types.ts"
Cohesion: 0.12
Nodes (16): BATTLE_DOCTRINES, BattleWinner, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS, NavalEnvironment, NavalShipInput, NavalShipOutcome (+8 more)

### Community 83 - "MapDefinition"
Cohesion: 0.08
Nodes (28): ProceduralPreview, MapEditorModalProps, compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS (+20 more)

### Community 84 - "botPlanner.ts"
Cohesion: 0.06
Nodes (57): BattleModalProps, ProgressionModalProps, ReligionModalProps, SettlementDrawerProps, BatchShadow, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION (+49 more)

### Community 85 - "deployment.ts"
Cohesion: 0.36
Nodes (8): BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine(), isAggressiveBot(), GroupOrder

### Community 86 - ".acceptManualOffer"
Cohesion: 0.17
Nodes (5): ManualSdpAnswerResult, ManualSdpOfferResult, PeerSigningIdentity, RTCPeerConnectionLike, MultiplayerModalProps

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m10-expeditions.test.ts"
Cohesion: 0.16
Nodes (15): EXPEDITION_RANGE_BY_SHIP, WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn() (+7 more)

### Community 89 - "TopBand.tsx"
Cohesion: 0.07
Nodes (36): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS (+28 more)

### Community 90 - "m17-bot-battles.test.ts"
Cohesion: 0.38
Nodes (8): baseState(), besiegedState(), duel(), map, openPair(), siegeState(), skippedMessages(), soldiers()

### Community 91 - "openBandPanel"
Cohesion: 0.15
Nodes (13): openBandPanel(), tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), expectGuideAboveHold(), expectGuideBar() (+5 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.05
Nodes (61): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+53 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (36): PeerPublicKeyJwk, ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly, ChunkFrame, decodeBytesBase64() (+28 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.11
Nodes (24): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce() (+16 more)

### Community 95 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 96 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 97 - "m10-recruitment.test.ts"
Cohesion: 0.19
Nodes (10): BUILDING_KINDS, advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords (+2 more)

### Community 99 - "worldScene.ts"
Cohesion: 0.09
Nodes (27): cameraDistanceLimits(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle, catmullRom1D(), computeRiverEdgePolylines() (+19 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "m12-roads.spec.ts"
Cohesion: 0.33
Nodes (3): DebugWindow, findRoadTile(), RoadsDebug

### Community 103 - "m12.spec.ts"
Cohesion: 0.22
Nodes (3): TWIN_FJORDS_EMBARK_TILE, RenderStats, WarbandRenderState

### Community 104 - ".connect"
Cohesion: 0.28
Nodes (3): PeerTransportEvents, isValidRelayUrl(), relayRoomUrl()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (9): base, rowLabels(), VICTORY_CAUSES, VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow, VICTORY_PATH_LABELS (+1 more)

### Community 107 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 108 - "coords.ts"
Cohesion: 0.09
Nodes (28): assertPositiveHexRadius(), HEX_DIRECTIONS, HexDirection, hexRing(), MAX_ABS_COORD, SQRT3, worldToAxial(), IPathfinder (+20 more)

### Community 109 - "botWorker.ts"
Cohesion: 0.13
Nodes (11): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+3 more)

### Community 110 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 111 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 112 - "FirstTurnGuide.tsx"
Cohesion: 0.33
Nodes (8): start, FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, readDismissed(), victoryGoal(), VictoryRules

### Community 114 - "compareCommands"
Cohesion: 0.67
Nodes (3): commandPhase(), commandUnlockTier(), compareCommands()

### Community 124 - "siege.ts"
Cohesion: 0.06
Nodes (81): describeRecruitGear(), CONSTRUCTION_TRACKS, formatSigned(), regimentTypeTip(), SettlementDrawer(), TRACK_LABEL, buildRegimentTypeSummary(), describeBuildingTier() (+73 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 893 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `minimap.ts`, `MapTile`, `App.tsx`, `m17-content.test.ts`, `saveCodec.ts`, `DilemmaModal.tsx`, `proceduralGen.ts`, `GameState`, `progression.ts`, `m5-progression-xp.test.ts`, `terrainMath.ts`, `devServer.ts`, `protocol.ts`, `warbandRenderer.ts`, `reducer.ts`, `client/package.json`, `TWIN_FJORDS_MAP`, `m23-art-style.test.ts`, `worldProps.ts`, `worker.ts`, `m6-religion-dilemmas.test.ts`, `board.ts`, `m16-villages.test.ts`, `turnReportLines.ts`, `m14-seat-symmetry.test.ts`, `m22-field-attack.test.ts`, `MapEditorModal.tsx`, `determinism.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m2-warbands-fow.test.ts`, `m11b-victory.test.ts`, `scripts`, `.fromSeed`, `warbandLayout.ts`, `villageView.ts`, `deployMemory.ts`, `warband-reorganise.test.ts`, `combat/types.ts`, `MapDefinition`, `m10-expeditions.test.ts`, `TopBand.tsx`, `m17-bot-battles.test.ts`, `turnSync.ts`, `webrtcMesh.test.ts`, `m14-voyages.test.ts`, `m10-recruitment.test.ts`, `worldScene.ts`, `m11b-victory-ui.test.ts`, `m17-truce.test.ts`, `coords.ts`, `granary-overflow.test.ts`, `FirstTurnGuide.tsx`, `siege.ts`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `MapTile` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `GameSetupScreen.tsx`, `App.tsx`, `saveCodec.ts`, `client/package.json`, `DilemmaModal.tsx`, `BattleBoard.tsx`, `m11b-victory-ui.test.ts`, `BattleModal.tsx`, `villageView.ts`, `progression.ts`, `m16-villages.test.ts`, `FirstTurnGuide.tsx`, `TopBand.tsx`, `siege.ts`, `MapEditorModal.tsx`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05754527162977867 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `GameState` to `MapTile`, `App.tsx`, `m17-content.test.ts`, `saveCodec.ts`, `proceduralGen.ts`, `villages.ts`, `diplomacy.ts`, `progression.ts`, `m5-progression-xp.test.ts`, `terrainMath.ts`, `warbandRenderer.ts`, `reducer.ts`, `helpers.ts`, `TWIN_FJORDS_MAP`, `m23-art-style.test.ts`, `worldProps.ts`, `m6-religion-dilemmas.test.ts`, `m16-villages.test.ts`, `compareCodeUnits`, `m14-seat-symmetry.test.ts`, `m22-field-attack.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m2-warbands-fow.test.ts`, `m11b-victory.test.ts`, `.fromSeed`, `warband-reorganise.test.ts`, `expeditions.ts`, `createInitialState`, `MapDefinition`, `botPlanner.ts`, `m10-expeditions.test.ts`, `m17-bot-battles.test.ts`, `openBandPanel`, `turnSync.ts`, `m14-voyages.test.ts`, `m10-recruitment.test.ts`, `worldScene.ts`, `m11b-victory-ui.test.ts`, `m17-truce.test.ts`, `coords.ts`, `botWorker.ts`, `granary-overflow.test.ts`, `FirstTurnGuide.tsx`, `siege.ts`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._