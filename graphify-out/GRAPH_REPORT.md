# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 301 files · ~670,795 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3345 nodes · 11701 edges · 124 communities (115 shown, 9 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 298 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `030fb56c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- coords.ts
- App.tsx
- m17-content.test.ts
- saveCodec.ts
- index.ts
- WebRTC Mesh Transport
- m12-audio.spec.ts
- proceduralGen.ts
- GameState
- villages.ts
- diplomacy.ts
- progression.ts
- .handleTurnReveal
- warbands.ts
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
- hexDistance
- compareCodeUnits
- vitest
- m14-seat-symmetry.test.ts
- m22-field-attack.test.ts
- siege.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- .encodeOutgoingFrames
- simulate_land_battle
- MapEditorModal.tsx
- react
- determinism.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- renderer/roads.ts
- m11b-victory.test.ts
- scripts
- FakeElement
- botPlanner.ts
- PeerId
- compilerOptions
- BattleBoard.tsx
- DiplomacyModal.tsx
- Sim WASM Crate
- BattleModal.tsx
- villageView.ts
- deployMemory.ts
- hexNeighbors
- expeditions.ts
- createInitialState
- combat/types.ts
- MapDefinition
- state/types.ts
- deployment.ts
- .acceptManualOffer
- relay/tsconfig.json
- m10-expeditions.test.ts
- TopBand.tsx
- voyages.ts
- r9-ui.spec.ts
- turnSync.ts
- webrtcMesh.ts
- webrtcMesh.test.ts
- m14-voyages.test.ts
- .getTile
- applyTurnBatch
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
- HexMap
- botWorker.ts
- build-wasm.mjs
- covert.ts
- ui-polish.test.ts
- prng.ts
- marchDestinations.ts
- m16-villages.test.ts
- settlementOverlay.ts
- worker.test.ts
- react-dom
- .planAllBotsTurn
- .verifyAndDispatchSignal
- TurnEvent
- economy.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 148 edges
2. `App()` - 131 edges
3. `createInitialState()` - 124 edges
4. `GameState` - 121 edges
5. `applyTurnBatch()` - 111 edges
6. `vitest` - 108 edges
7. `P2PTurnSyncSession` - 97 edges
8. `AxialCoord` - 96 edges
9. `FactionId` - 92 edges
10. `executeCommandInPlace()` - 76 edges

## Surprising Connections (you probably didn't know these)
- `TWIN_FJORDS_SHROUD_TILE` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `foundingSiteAwayFrom()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/villages.spec.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- None detected.

## Communities (124 total, 9 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.16
Nodes (15): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+7 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "coords.ts"
Cohesion: 0.09
Nodes (25): assertHexDirection(), assertPositiveHexRadius(), compareAxial(), HEX_DIRECTIONS, hexRing(), MAX_ABS_COORD, SQRT3, worldToAxial() (+17 more)

### Community 3 - "App.tsx"
Cohesion: 0.07
Nodes (51): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+43 more)

### Community 4 - "m17-content.test.ts"
Cohesion: 0.11
Nodes (25): MP_PROTOCOL_VERSION, announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity(), isSeaIced(), WINTER_CONSTANTS (+17 more)

### Community 5 - "saveCodec.ts"
Cohesion: 0.14
Nodes (43): isFaith(), isRealmName(), COORD_KEYS, decodeSaveFile(), FORBIDDEN_KEYS, getRandomBytes(), hasForbiddenKeys(), hasOnlyAllowedKeys() (+35 more)

### Community 6 - "index.ts"
Cohesion: 0.08
Nodes (42): DecodedSaveFile, DecodeSaveOptions, EncodeSaveOptions, GAME_VERSION, SAVE_FORMAT_VERSION, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES (+34 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.08
Nodes (52): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+44 more)

### Community 10 - "GameState"
Cohesion: 0.15
Nodes (19): FoundSettlementProps, TsBotPlanner, axialEquals(), GameState, Voyage, findNeighborDirection(), getWarbandMovementMode(), resolveWarbandMove() (+11 more)

### Community 11 - "villages.ts"
Cohesion: 0.09
Nodes (39): map, stateWithWarbandOnVillage(), village, ACTION_LABEL, ACTIONS, FoundSettlementControl(), VillageActions(), VillageActionsProps (+31 more)

### Community 12 - "diplomacy.ts"
Cohesion: 0.06
Nodes (42): BatchConflictTracker, ACTIVE_TREATY_KINDS, ActiveTreatyKind, ALLIANCE_TRADE_BONUS_PCT, BREAKABLE_TREATY_KINDS, BreakableTreatyKind, BreakTreatyResult, canonicalizeTreaties() (+34 more)

### Community 13 - "progression.ts"
Cohesion: 0.07
Nodes (76): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+68 more)

### Community 14 - ".handleTurnReveal"
Cohesion: 0.20
Nodes (9): buildStepResult(), CommittedTurnEntry, computeTurnCommitHash(), electCoordinator(), electCoordinatorExcluding(), validateMpRevealCommands(), P2PStepResult, PeerId (+1 more)

### Community 15 - "warbands.ts"
Cohesion: 0.06
Nodes (40): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), describeRecruitGear(), RecruitGearSummary (+32 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.08
Nodes (37): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+29 more)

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
Nodes (36): createEmblemGeometry(), EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS, pathAnimationDurationMs() (+28 more)

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "scaledMap.ts"
Cohesion: 0.11
Nodes (21): DeterministicMinHeap, computeRoadSegments(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf(), mirrorEast() (+13 more)

### Community 28 - "reducer.ts"
Cohesion: 0.09
Nodes (47): assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, commandPhase(), commandUnlockTier(), compareCommands(), executeCommandInPlace() (+39 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "helpers.ts"
Cohesion: 0.08
Nodes (27): @playwright/test, addLoopbackIceTwins(), DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand() (+19 more)

### Community 31 - "client/package.json"
Cohesion: 0.14
Nodes (21): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+13 more)

### Community 32 - "TWIN_FJORDS_MAP"
Cohesion: 0.17
Nodes (16): TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, enc, engineRoot (+8 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.12
Nodes (14): AtmosphereBundle, buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01(), MAX_SMOKE_SOURCES, SEASON_GRADES, SeasonGrade (+6 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.13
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

### Community 43 - "AxialCoord"
Cohesion: 0.06
Nodes (13): Window, VillageMarkersBundle, WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility (+5 more)

### Community 44 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.06
Nodes (51): CAMERA_BLOCKED_KEYS, ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_DEADLINE_TURNS (+43 more)

### Community 45 - "board.ts"
Cohesion: 0.15
Nodes (18): recallDeployment(), ambushFlags(), ATK_ZONE_MAX_X, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle(), HIRD, inDeployZone() (+10 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "hexDistance"
Cohesion: 0.10
Nodes (16): nearestSettlementDistanceBetween(), hexDistance(), getFoundingSiteBlock(), foundingSite(), demands(), game(), map, sink (+8 more)

### Community 48 - "compareCodeUnits"
Cohesion: 0.13
Nodes (10): compareCodeUnits(), attestationQuorum(), computeSlotsHash(), computeTurnRoster(), majorityOf(), P2PTurnSyncSession, P2PSecurityViolation, P2PWireMessage (+2 more)

### Community 49 - "vitest"
Cohesion: 0.10
Nodes (29): RESOURCES, after, before, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip (+21 more)

### Community 50 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 51 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 52 - "siege.ts"
Cohesion: 0.11
Nodes (28): BattleDoctrine, MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonalShare(), seasonIndexForMonth(), SEASONS, degradeBuildingMasteryOnPillage() (+20 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.16
Nodes (35): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+27 more)

### Community 58 - "react"
Cohesion: 0.13
Nodes (21): EMBLEM_KINDS, noop(), ZERO, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile() (+13 more)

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
Cohesion: 0.13
Nodes (25): PendingLocalReveal, ApplyTurnBatchOptions, GameCommand, canUndoLastCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE (+17 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (55): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+47 more)

### Community 65 - "renderer/roads.ts"
Cohesion: 0.25
Nodes (5): createRoads(), DIRT, LANES, RoadsBundle, VISIBILITY_VISIBLE

### Community 66 - "m11b-victory.test.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 67 - "scripts"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 69 - "botPlanner.ts"
Cohesion: 0.09
Nodes (37): DiplomacyModalProps, BatchShadow, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, canAcceptProposalNow(), canProposeTreatyNow() (+29 more)

### Community 70 - "PeerId"
Cohesion: 0.08
Nodes (20): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot (+12 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "BattleBoard.tsx"
Cohesion: 0.20
Nodes (14): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), KIND_SHORT, nearestEnemy(), BOARD_H (+6 more)

### Community 73 - "DiplomacyModal.tsx"
Cohesion: 0.11
Nodes (22): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+14 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.14
Nodes (17): applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS (+9 more)

### Community 77 - "villageView.ts"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 78 - "deployMemory.ts"
Cohesion: 0.21
Nodes (6): read(), rememberDeployment(), Remembered, StoreLike, CombatRegimentInput, GarrisonPlan

### Community 79 - "hexNeighbors"
Cohesion: 0.15
Nodes (17): hexNeighbors(), isUndoableCommand(), hird(), baseState(), besiegedState(), duel(), map, openPair() (+9 more)

### Community 80 - "expeditions.ts"
Cohesion: 0.11
Nodes (29): hasUnchartedSea(), computeFactionVisibility(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach() (+21 more)

### Community 81 - "createInitialState"
Cohesion: 0.06
Nodes (31): createInitialState(), makeStartingRegiment(), endTurn(), newState(), RESOURCE_KEYS, SEEDS, twinFjords, declaresWarOnTurn() (+23 more)

### Community 82 - "combat/types.ts"
Cohesion: 0.12
Nodes (15): BATTLE_DOCTRINES, BattleWinner, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS, NavalEnvironment, NavalShipInput, NavalShipOutcome (+7 more)

### Community 83 - "MapDefinition"
Cohesion: 0.09
Nodes (21): MapEditorModalProps, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAX_MAP_JSON_BYTES, RIVERS_OF_THE_RUS_MAP, RIVERS_OF_THE_RUS_ROWS (+13 more)

### Community 84 - "state/types.ts"
Cohesion: 0.07
Nodes (43): BattleModalProps, DilemmaModalProps, ProgressionModalProps, SettlementDrawerProps, LandBattleInput, LandBattleResult, NavalBattleInput, NavalBattleResult (+35 more)

### Community 85 - "deployment.ts"
Cohesion: 0.36
Nodes (8): BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine(), isAggressiveBot(), GroupOrder

### Community 86 - ".acceptManualOffer"
Cohesion: 0.16
Nodes (6): ManualSdpAnswerResult, ManualSdpOfferResult, PeerSigningIdentity, RTCPeerConnectionLike, serializeDescription(), MultiplayerModalProps

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m10-expeditions.test.ts"
Cohesion: 0.16
Nodes (15): EXPEDITION_RANGE_BY_SHIP, WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn() (+7 more)

### Community 89 - "TopBand.tsx"
Cohesion: 0.13
Nodes (21): render(), TopBandProps, ZERO, ZERO_DELTAS, IconName, computeTooltipShift(), Tooltip(), TooltipProps (+13 more)

### Community 90 - "voyages.ts"
Cohesion: 0.10
Nodes (24): BuildingTileProps, computeSeasonalWarbandMaxMp(), placeRecruitedRegiment(), ResourceBundle, computeFactionWarbandMpBonus(), applyOutcomesToWarband(), computeVoyageLostPct(), GOODS_RESOURCES (+16 more)

### Community 91 - "r9-ui.spec.ts"
Cohesion: 0.14
Nodes (10): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS, expectGuideAboveHold(), expectGuideBar() (+2 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.05
Nodes (87): SummaryView, canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex() (+79 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (42): isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), ChunkAssembly (+34 more)

### Community 94 - "webrtcMesh.test.ts"
Cohesion: 0.09
Nodes (24): bytesToHex(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce(), HANDSHAKE_TIMEOUT_MS (+16 more)

### Community 95 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 96 - ".getTile"
Cohesion: 0.17
Nodes (20): computeSiegeYieldModifiers(), computeMonthlyProduction(), computeResourceDeltas(), subtract(), ZERO, applySiegeAssaultOutcome(), applyWarbandBattleOutcome(), assertUniqueRegimentId() (+12 more)

### Community 97 - "applyTurnBatch"
Cohesion: 0.06
Nodes (38): formatCalendarLabel(), applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf() (+30 more)

### Community 99 - "worldScene.ts"
Cohesion: 0.08
Nodes (25): cameraDistanceLimits(), MIN_CAMERA_DISTANCE, HexGridMode, TerrainField, WATER_LEVEL, createTerrainMesh(), FOG_OF_WAR_GLSL, HEX_GRID_GLSL (+17 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "m12-roads.spec.ts"
Cohesion: 0.33
Nodes (3): TWIN_FJORDS_TILE_COORDS, DebugWindow, RoadsDebug

### Community 104 - ".connect"
Cohesion: 0.12
Nodes (6): PeerTransportEvents, BroadcastChannelLike, isValidRelayUrl(), relayRoomUrl(), WebSocketLike, UnopenedWebSocket

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow, VICTORY_PATH_LABELS (+2 more)

### Community 107 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 108 - "HexMap"
Cohesion: 0.07
Nodes (47): HexDirection, hexDistanceCoords(), IPathfinder, TsPathfinder, computeStepCost(), isLandPassable(), isTileValidForMode(), MIN_STEP_COST (+39 more)

### Community 109 - "botWorker.ts"
Cohesion: 0.13
Nodes (11): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+3 more)

### Community 110 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 111 - "covert.ts"
Cohesion: 0.16
Nodes (19): M7MutableContext, compareCovertCooldowns(), COOLDOWN_KEYS, CovertCooldownEntry, CovertIntelSnapshot, CovertMissionSpec, CovertOpReport, CovertOutcome (+11 more)

### Community 112 - "ui-polish.test.ts"
Cohesion: 0.17
Nodes (15): minimapTerrainColor(), start, hexMap, state, FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep (+7 more)

### Community 113 - "prng.ts"
Cohesion: 0.17
Nodes (12): holdGarrison(), minSiegeTurns(), siegeRatio(), autoResolveLandBattle(), computeBattleStrengths(), outcomes(), RegimentOutcome, PrngState (+4 more)

### Community 114 - "marchDestinations.ts"
Cohesion: 0.18
Nodes (10): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, MarchRoute (+2 more)

### Community 115 - "m16-villages.test.ts"
Cohesion: 0.21
Nodes (10): FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), freeNeighbor(), map, newGame() (+2 more)

### Community 116 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (24): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), isSettlementNameplateVisible(), LAND_STYLE (+16 more)

### Community 117 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 118 - "react-dom"
Cohesion: 0.28
Nodes (5): render(), settlement(), TREASURY, CoalitionBanner(), react-dom

### Community 119 - ".planAllBotsTurn"
Cohesion: 0.38
Nodes (5): applyReplayedOrders(), computeFactionStrengths(), createBatchShadow(), populateFuturePreQueuedConflicts(), queuedBattleWarbandIds()

### Community 120 - ".verifyAndDispatchSignal"
Cohesion: 0.53
Nodes (3): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), decodeBytesBase64()

### Community 121 - "TurnEvent"
Cohesion: 0.50
Nodes (4): createRenownLedger(), RENOWN_SOURCES, RenownSource, TurnEvent

### Community 124 - "economy.ts"
Cohesion: 0.08
Nodes (55): ChainArrow(), CONSTRUCTION_TRACKS, formatSigned(), regimentTypeTip(), SettlementDrawer(), TRACK_LABEL, buildRegimentTypeSummary(), formatCost() (+47 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 899 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `coords.ts`, `App.tsx`, `m17-content.test.ts`, `index.ts`, `proceduralGen.ts`, `GameState`, `villages.ts`, `progression.ts`, `warbands.ts`, `terrainMath.ts`, `devServer.ts`, `warbandRenderer.ts`, `client/package.json`, `TWIN_FJORDS_MAP`, `m23-art-style.test.ts`, `worldProps.ts`, `m6-religion-dilemmas.test.ts`, `board.ts`, `hexDistance`, `m14-seat-symmetry.test.ts`, `m22-field-attack.test.ts`, `siege.ts`, `react`, `determinism.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m11b-victory.test.ts`, `scripts`, `DiplomacyModal.tsx`, `deployMemory.ts`, `hexNeighbors`, `createInitialState`, `combat/types.ts`, `MapDefinition`, `state/types.ts`, `m10-expeditions.test.ts`, `TopBand.tsx`, `turnSync.ts`, `webrtcMesh.test.ts`, `m14-voyages.test.ts`, `applyTurnBatch`, `worldScene.ts`, `m11b-victory-ui.test.ts`, `m17-truce.test.ts`, `HexMap`, `ui-polish.test.ts`, `marchDestinations.ts`, `m16-villages.test.ts`, `settlementOverlay.ts`, `worker.test.ts`, `react-dom`, `economy.ts`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `coords.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0896551724137931 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `GameSetupScreen.tsx`, `App.tsx`, `client/package.json`, `BattleBoard.tsx`, `DiplomacyModal.tsx`, `m11b-victory-ui.test.ts`, `villages.ts`, `BattleModal.tsx`, `villageView.ts`, `progression.ts`, `m6-religion-dilemmas.test.ts`, `ui-polish.test.ts`, `vitest`, `economy.ts`, `react-dom`, `TopBand.tsx`, `MapEditorModal.tsx`, `client/package.json`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06883116883116883 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `coords.ts`, `App.tsx`, `m17-content.test.ts`, `index.ts`, `proceduralGen.ts`, `GameState`, `villages.ts`, `progression.ts`, `warbands.ts`, `terrainMath.ts`, `warbandRenderer.ts`, `reducer.ts`, `helpers.ts`, `TWIN_FJORDS_MAP`, `m23-art-style.test.ts`, `worldProps.ts`, `m6-religion-dilemmas.test.ts`, `hexDistance`, `compareCodeUnits`, `vitest`, `m14-seat-symmetry.test.ts`, `m22-field-attack.test.ts`, `siege.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m11b-victory.test.ts`, `botPlanner.ts`, `DiplomacyModal.tsx`, `hexNeighbors`, `expeditions.ts`, `createInitialState`, `MapDefinition`, `state/types.ts`, `m10-expeditions.test.ts`, `turnSync.ts`, `m14-voyages.test.ts`, `.getTile`, `applyTurnBatch`, `worldScene.ts`, `m11b-victory-ui.test.ts`, `m17-truce.test.ts`, `botWorker.ts`, `ui-polish.test.ts`, `prng.ts`, `m16-villages.test.ts`, `settlementOverlay.ts`, `.planAllBotsTurn`, `economy.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._