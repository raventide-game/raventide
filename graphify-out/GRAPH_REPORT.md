# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 328 files · ~686,194 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3498 nodes · 12331 edges · 117 communities (109 shown, 8 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 305 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9e476329`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- turnReportLines.ts
- deployMemory.ts
- terrainMath.ts
- index.ts
- mpController.ts
- WebRTC Mesh Transport
- applyCommand
- proceduralGen.ts
- coords.ts
- villages.ts
- index.ts
- progression.ts
- compareCodeUnits
- helpers.ts
- ProgressionModal.tsx
- land.rs
- WASM Memory ABI
- Naval Battle Simulation
- devServer.ts
- protocol.ts
- compilerOptions
- Save Encryption Rust
- Deploy CI Workflow
- m11b-victory.test.ts
- TerrainKind
- FirstTurnGuide.tsx
- MapDefinition
- types.rs
- HexGridMode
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
- PeerId
- terrainPatterns.ts
- HexMap
- voyages.ts
- reducer.ts
- botPlanner.ts
- m16-villages.test.ts
- winter.ts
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
- getBuiltinMap
- PeerId
- compilerOptions
- mpController.ts
- board.ts
- Sim WASM Crate
- BattleModal.tsx
- m5-progression-xp.test.ts
- package.json
- LandBattleInput
- expeditions.ts
- createInitialState
- BattleBoard.tsx
- .acceptManualOffer
- saveCodec.ts
- .connect
- BroadcastChannelLike
- relay/tsconfig.json
- react-dom
- buildSiegeAssaultInput
- villageView.ts
- r10-houses-recruit-queue.test.ts
- turnSync.ts
- webrtcMesh.ts
- icons.tsx
- GameState
- DiplomacyModal.tsx
- worker.test.ts
- check-relay.mjs
- SettlementTabs.tsx
- worker.ts
- FakeWebSocket
- scaledMap.ts
- m14-unit-unlocks.test.ts
- compareCommands
- mod.rs
- UnitSummary.tsx
- m14-thralls-feasts.test.ts
- .encodeOutgoingFrames
- vitest
- determinism.test.ts
- economy.ts
- build-wasm.mjs
- AtmosphereBundle
- granary-overflow.test.ts
- m9-p2p-sync.test.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 154 edges
2. `App()` - 140 edges
3. `createInitialState()` - 129 edges
4. `GameState` - 126 edges
5. `vitest` - 117 edges
6. `applyTurnBatch()` - 114 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 94 edges
10. `Settlement` - 80 edges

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
- None detected.

## Communities (117 total, 8 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.11
Nodes (19): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+11 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "turnReportLines.ts"
Cohesion: 0.15
Nodes (15): RESOURCES, after, before, flat, buildTurnReportLines(), buildVoyageLines(), formatRenownGain(), LOCAL_ONLY_KINDS (+7 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.24
Nodes (6): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone()

### Community 4 - "terrainMath.ts"
Cohesion: 0.05
Nodes (61): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle (+53 more)

### Community 5 - "index.ts"
Cohesion: 0.04
Nodes (70): ShipClass, RENOWN_SOURCES, CovertIntelSnapshot, CovertMissionSpec, CovertOutcome, DelayedEffectSpec, DILEMMA_CATALOG, DILEMMA_CATEGORIES (+62 more)

### Community 6 - "mpController.ts"
Cohesion: 0.07
Nodes (42): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, textDecoder, textEncoder (+34 more)

### Community 8 - "applyCommand"
Cohesion: 0.09
Nodes (26): applyCommand(), rebuildOwnedSettlements(), renownSourceOf(), EXPEDITION_RANGE_BY_SHIP, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband() (+18 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.09
Nodes (50): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+42 more)

### Community 10 - "coords.ts"
Cohesion: 0.08
Nodes (38): RiverEdgeRef, TerritoryBorderEdge, buildLargeMap(), buildSyntheticMap(), assertHexDirection(), HEX_DIRECTIONS, HexDirection, hexRing() (+30 more)

### Community 11 - "villages.ts"
Cohesion: 0.14
Nodes (29): map, FoundSettlementModal(), trapTabFocus(), createStartingSettlement(), applyRegimentLosses(), coastal(), collectTribute(), countMen() (+21 more)

### Community 12 - "index.ts"
Cohesion: 0.07
Nodes (42): seasonalShare(), applyDilemmaEffectBundle(), assertSafeInt(), computeDilemmaWeight(), DILEMMA_DEADLINE_TURNS, DILEMMA_MIN_GAP_TURNS, DILEMMA_TRIGGER_CHANCE_PCT, DISCOVERY_REVEAL_RADIUS (+34 more)

### Community 13 - "progression.ts"
Cohesion: 0.09
Nodes (58): applyCompletedBuilding(), computeSettlementYield(), computeThrallCap(), computeThrallGrowth(), resolveEconomyAndSeasonTurn(), getWarbandTrainingStatus(), resolveWarbandExperienceTurn(), BASE_SCHOLARS_PER_FACTION (+50 more)

### Community 14 - "compareCodeUnits"
Cohesion: 0.17
Nodes (12): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf() (+4 more)

### Community 15 - "helpers.ts"
Cohesion: 0.05
Nodes (44): @playwright/test, addLoopbackIceTwins(), NORTH_SEA_RIM_LABEL, openBandPanel(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL (+36 more)

### Community 16 - "ProgressionModal.tsx"
Cohesion: 0.09
Nodes (29): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+21 more)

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

### Community 25 - "m11b-victory.test.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 28 - "MapDefinition"
Cohesion: 0.08
Nodes (25): compareAxial(), NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS, listBuiltinMaps() (+17 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "HexGridMode"
Cohesion: 0.13
Nodes (5): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneOptions

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (23): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+15 more)

### Community 32 - "App.tsx"
Cohesion: 0.05
Nodes (66): App(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility(), INITIAL_CONFIG (+58 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.15
Nodes (19): BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01(), MAX_SMOKE_SOURCES (+11 more)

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
Cohesion: 0.13
Nodes (4): FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "AxialCoord"
Cohesion: 0.05
Nodes (21): Window, WarbandRendererBundle, WorldSceneHandle, line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination (+13 more)

### Community 44 - "m17-content.test.ts"
Cohesion: 0.16
Nodes (14): WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor() (+6 more)

### Community 45 - "PeerId"
Cohesion: 0.13
Nodes (10): AdvanceProtocolOutcome, electLowestPeerId(), P2PTurnSyncSession, validateMpRevealCommands(), P2PSecurityViolation, PeerId, StateHashAckMessage, TurnCommitMessage (+2 more)

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "HexMap"
Cohesion: 0.06
Nodes (35): hexDistanceCoords(), IPathfinder, MAX_PATH_COST, TsPathfinder, computeStepCost(), isTileValidForMode(), MIN_STEP_COST, MOVE_COST_SCALE (+27 more)

### Community 48 - "voyages.ts"
Cohesion: 0.15
Nodes (15): assertWarbandCanSail(), beginVoyage(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT, VOYAGE_CREW_SAFETY_CAP_PCT (+7 more)

### Community 49 - "reducer.ts"
Cohesion: 0.08
Nodes (54): canAcceptProposalNow(), canProposeTreatyNow(), assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, executeCommandInPlace(), findOwnWarbandIndex() (+46 more)

### Community 50 - "botPlanner.ts"
Cohesion: 0.06
Nodes (63): applyReplayedOrders(), BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption(), chooseVillageAction(), computeFactionStrengths() (+55 more)

### Community 51 - "m16-villages.test.ts"
Cohesion: 0.11
Nodes (17): FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), hird(), map (+9 more)

### Community 52 - "winter.ts"
Cohesion: 0.14
Nodes (22): TopBandProps, buildProvisionLines(), formatStarvationCountdown(), MONTH_PHASE_LABELS, monthInSeasonFor(), MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth() (+14 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.08
Nodes (45): nearestSettlementDistanceBetween(), hexDistance(), isLandPassable(), computeSiegeYieldModifiers(), revealUnexploredSite(), isHostileActionBlockedByTreaty(), computeFactionWarbandMpBonus(), addFactionRenown() (+37 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.16
Nodes (37): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+29 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.12
Nodes (26): ZERO, hexMap, state, HoldCard(), HoldCardProps, BAND_COUNTERS, Icon(), SETTLEMENT_KIND_LABEL (+18 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.15
Nodes (19): initWasm(), TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, enc (+11 more)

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
Nodes (25): canUndoLastCommand(), isUndoableCommand(), planUndo(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand(), UndoLog (+17 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (44): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+36 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.09
Nodes (27): BoardMarker, visibleBoardUnits(), BATTLE_DOCTRINES, BattleWinner, CombatRegimentInput, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS (+19 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.40
Nodes (8): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, settled()

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.23
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow, DEFAULT_RENOWN_TARGET (+2 more)

### Community 69 - "getBuiltinMap"
Cohesion: 0.13
Nodes (13): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+5 more)

### Community 70 - "PeerId"
Cohesion: 0.11
Nodes (8): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, MultiplayerControllerOptions, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "mpController.ts"
Cohesion: 0.10
Nodes (24): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateTurnNonce(), HANDSHAKE_TIMEOUT_MS (+16 more)

### Community 73 - "board.ts"
Cohesion: 0.16
Nodes (18): ambushFlags(), ATK_ZONE_MAX_X, BOARD_W, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle(), HIRD (+10 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.11
Nodes (31): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+23 more)

### Community 77 - "m5-progression-xp.test.ts"
Cohesion: 0.08
Nodes (40): RegimentDetails(), RegimentRow(), GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, advanceBuildingMastery(), computeRegimentCombatRating(), computeWorkshopMasteryBonusPct() (+32 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "LandBattleInput"
Cohesion: 0.09
Nodes (18): LandPreset, BattleDoctrine, LandBattleInput, NavalBattleInput, NavalBattleResult, ISimEngine, MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES (+10 more)

### Community 80 - "expeditions.ts"
Cohesion: 0.13
Nodes (27): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), pillageSettlement(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct() (+19 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (59): stateWithWarbandOnVillage(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), createInitialState(), isValidWithoutRivals(), makeStartingRegiment(), skippedEvent() (+51 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.21
Nodes (15): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), GLYPHS, Scenery(), SCENERY_PATHS (+7 more)

### Community 83 - ".acceptManualOffer"
Cohesion: 0.16
Nodes (10): generateSessionNonce(), canonicalizeSignalBytes(), encodeBase64Json(), encodeBytesBase64(), hasWebCryptoSubtle(), RTCPeerConnectionLike, serializeDescription(), signManualSdpPayload() (+2 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (71): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS (+63 more)

### Community 85 - ".connect"
Cohesion: 0.18
Nodes (6): PeerSigningIdentity, PeerTransportEvents, TransportStatus, isValidRelayUrl(), relayRoomUrl(), WebRtcMeshOptions

### Community 86 - "BroadcastChannelLike"
Cohesion: 0.18
Nodes (5): BroadcastChannelLike, close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "react-dom"
Cohesion: 0.18
Nodes (8): render(), TopBandProps, ZERO, ZERO_DELTAS, render(), settlement(), TREASURY, react-dom

### Community 89 - "buildSiegeAssaultInput"
Cohesion: 0.26
Nodes (10): BOARD_UNIT_STATS, defaultGroupOrder(), withDefaultOrders(), hashString32(), assertUniqueRegimentId(), buildSiegeAssaultInput(), buildSiegeSallyOutInput(), buildWarbandBattleInput() (+2 more)

### Community 90 - "villageView.ts"
Cohesion: 0.10
Nodes (28): BIRD_ALTITUDE, FOG_WOBBLE, HUT_OFFSETS, Piece, PieceMesh, village, coordOf(), field (+20 more)

### Community 91 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.23
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 92 - "turnSync.ts"
Cohesion: 0.10
Nodes (49): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+41 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.09
Nodes (32): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, ChunkAssembly, ChunkFrame, decodeBase64Json() (+24 more)

### Community 94 - "icons.tsx"
Cohesion: 0.27
Nodes (7): BUILDING_SYMBOL_KINDS, SYMBOL_PARTS, ICON_NAMES, IconName, ICONS, SYMBOL_INK, SYMBOL_PALETTE

### Community 95 - "GameState"
Cohesion: 0.10
Nodes (42): BattleModalProps, DiplomacyModalProps, FoundSettlementProps, HoldUpgradeCardProps, RecruitTabProps, ReligionModalProps, SettlementDrawerProps, BatchShadow (+34 more)

### Community 96 - "DiplomacyModal.tsx"
Cohesion: 0.07
Nodes (43): renderDilemma(), CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, DIPLOMACY_TABS (+35 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "scaledMap.ts"
Cohesion: 0.11
Nodes (25): DeterministicMinHeap, ValueNoise2D, computeRoadSegments(), buildScaledMap(), buildVertexGraph(), centerOf(), detailed(), distanceBetween() (+17 more)

### Community 103 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 104 - "compareCommands"
Cohesion: 0.67
Nodes (3): commandPhase(), commandUnlockTier(), compareCommands()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "UnitSummary.tsx"
Cohesion: 0.35
Nodes (10): FactionBadge(), HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary() (+2 more)

### Community 107 - "m14-thralls-feasts.test.ts"
Cohesion: 0.25
Nodes (6): advance(), apply(), capitalOf(), newState(), patchCapital(), twinFjords

### Community 109 - "vitest"
Cohesion: 0.05
Nodes (59): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+51 more)

### Community 110 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 111 - "economy.ts"
Cohesion: 0.04
Nodes (104): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), render(), hold (+96 more)

### Community 112 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 116 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.10
Nodes (14): GENESIS_HASH, MP_PROTOCOL_VERSION, PeerSlot, ReconnectRequestMessage, verifyTurnHashChain(), engineRoot, make4PeerSessions(), make4PeerSlots() (+6 more)

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 937 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `turnReportLines.ts`, `deployMemory.ts`, `terrainMath.ts`, `applyCommand`, `proceduralGen.ts`, `coords.ts`, `villages.ts`, `index.ts`, `progression.ts`, `devServer.ts`, `m11b-victory.test.ts`, `FirstTurnGuide.tsx`, `MapDefinition`, `client/package.json`, `App.tsx`, `m23-art-style.test.ts`, `AxialCoord`, `m17-content.test.ts`, `HexMap`, `reducer.ts`, `m16-villages.test.ts`, `winter.ts`, `siege.ts`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `combat/types.ts`, `m22-field-attack.test.ts`, `m11b-victory-ui.test.ts`, `mpController.ts`, `BattleModal.tsx`, `m5-progression-xp.test.ts`, `package.json`, `LandBattleInput`, `createInitialState`, `saveCodec.ts`, `react-dom`, `buildSiegeAssaultInput`, `villageView.ts`, `r10-houses-recruit-queue.test.ts`, `icons.tsx`, `DiplomacyModal.tsx`, `worker.test.ts`, `m14-unit-unlocks.test.ts`, `m14-thralls-feasts.test.ts`, `determinism.test.ts`, `economy.ts`, `granary-overflow.test.ts`, `m9-p2p-sync.test.ts`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `mpController.ts`, `villages.ts`, `ProgressionModal.tsx`, `FirstTurnGuide.tsx`, `App.tsx`, `client/package.json`, `MapEditorModal.tsx`, `TopBand.tsx`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `BattleModal.tsx`, `m5-progression-xp.test.ts`, `BattleBoard.tsx`, `react-dom`, `villageView.ts`, `icons.tsx`, `DiplomacyModal.tsx`, `SettlementTabs.tsx`, `UnitSummary.tsx`, `economy.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05292702485966319 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `mpController.ts`, `mpController.ts`, `.encodeOutgoingFrames`, `.acceptManualOffer`, `.connect`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._