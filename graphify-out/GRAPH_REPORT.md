# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 344 files · ~719,084 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3875 nodes · 13457 edges · 127 communities (120 shown, 7 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 314 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c5c9bcd3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- m4-combat-siege.test.ts
- deployMemory.ts
- terrainMath.ts
- diplomacy.ts
- webrtcMesh.test.ts
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- botPlanner.ts
- villages.ts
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
- App.tsx
- TerrainKind
- expeditions.ts
- proceduralGen.ts
- types.rs
- winter.ts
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
- army-recruitment.test.ts
- combat/types.ts
- hexNeighbors
- HexMap
- RegimentArchetype
- Settlement
- m22-field-attack.test.ts
- hexNeighbors
- index.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- hexDistance
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- GameState
- .planSingleBotTurn
- m11b-victory-ui.test.ts
- FakeElement
- SettlementDrawer.tsx
- helpers.ts
- compilerOptions
- PeerId
- board.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- m16-villages.test.ts
- villageView.ts
- createInitialState
- isValidGameState
- m18-pacing.test.ts
- saveCodec.ts
- .connect
- worldScene.ts
- relay/tsconfig.json
- m11-income-projection.test.ts
- m9-p2p-sync.test.ts
- r10-houses-recruit-queue.test.ts
- m24-renderer-minor.test.ts
- dilemma-pacing.test.ts
- webrtcMesh.ts
- m17-content.test.ts
- GameCommand
- vitest
- worker.test.ts
- check-relay.mjs
- m14-unit-unlocks.test.ts
- worker.ts
- FakeWebSocket
- declareWar
- terrainPatterns.ts
- BroadcastChannelLike
- mod.rs
- .planAllBotsTurn
- .acceptManualOffer
- warbands.ts
- warbandRenderer.ts
- simWasmBridge.ts
- summaries.ts
- mpController.ts
- applyCommand
- settlementOverlay.ts
- m14-voyages.test.ts
- utf8ByteLength
- turnSync.ts
- m12-settlement-overlay.test.ts
- m9-sync-perf.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- determinism.test.ts
- isValidCovertReport
- board.ts
- MoveMode
- SettlementOverlayBundle

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 155 edges
2. `createInitialState()` - 132 edges
3. `GameState` - 126 edges
4. `vitest` - 125 edges
5. `applyTurnBatch()` - 116 edges
6. `P2PTurnSyncSession` - 97 edges
7. `AxialCoord` - 97 edges
8. `App()` - 92 edges
9. `executeCommandInPlace()` - 92 edges
10. `FactionId` - 91 edges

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
- 2-file cycle: `packages/engine/src/systems/lords.ts -> packages/engine/src/systems/warbands.ts -> packages/engine/src/systems/lords.ts`

## Communities (127 total, 7 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.15
Nodes (16): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+8 more)

### Community 1 - "SimRegiment"
Cohesion: 0.22
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "m4-combat-siege.test.ts"
Cohesion: 0.04
Nodes (14): HIDDEN, initial(), map, march, seenBy(), withEnemyAt(), withHoldAt(), applySeenCommand() (+6 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.22
Nodes (8): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing(), CombatRegimentInput

### Community 4 - "terrainMath.ts"
Cohesion: 0.07
Nodes (30): DIRT, LANES, RoadsBundle, AxialBounds, BiomeSample, catmullRom1D(), createTerrainField(), EDGE_COS0 (+22 more)

### Community 5 - "diplomacy.ts"
Cohesion: 0.06
Nodes (37): ACTIVE_TREATY_KINDS, ALLIANCE_TRADE_BONUS_PCT, BREAKABLE_TREATY_KINDS, BreakTreatyResult, canonicalPair(), createInitialDiplomaticRelations(), DeclareWarResult, DIPLOMACY_EVENT_KINDS (+29 more)

### Community 6 - "webrtcMesh.test.ts"
Cohesion: 0.10
Nodes (24): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce() (+16 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.17
Nodes (3): serializeDescription(), serializeIceCandidate(), WebRtcMeshTransport

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.14
Nodes (24): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+16 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.09
Nodes (49): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), computeCoastDistance() (+41 more)

### Community 10 - "botPlanner.ts"
Cohesion: 0.11
Nodes (42): siegeRatio(), hashString32(), isHostileActionBlockedByTreaty(), cancelInvalidWarbandRecruitments(), createStartingSettlement(), computeLordCombatBonuses(), computeFactionCaptureRenownBonus(), computeFactionCombatRenownBonusPct() (+34 more)

### Community 11 - "villages.ts"
Cohesion: 0.10
Nodes (21): createBotTurnRng(), MAX_FAITH_HOLDS, MAX_MAP_TILES, SplitMix64, faithLandKeys(), FOUNDED_NAMES, FoundingCost, placeVillages() (+13 more)

### Community 12 - "reducer.ts"
Cohesion: 0.04
Nodes (110): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord() (+102 more)

### Community 13 - "economy.ts"
Cohesion: 0.05
Nodes (81): computeFactionDiplomacyTradeBonusPct(), ActiveConstruction, addResources(), applyCompletedBuilding(), assertSafeInt(), assertThrallCount(), BuildingChainSpec, BuildingTierSpec (+73 more)

### Community 14 - "victory.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 15 - "MultiplayerController"
Cohesion: 0.10
Nodes (12): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, CommittedTurnEntry, electCoordinator() (+4 more)

### Community 16 - "ProgressionModal.tsx"
Cohesion: 0.08
Nodes (42): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+34 more)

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

### Community 25 - "App.tsx"
Cohesion: 0.02
Nodes (8): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, DebugDetails(), DebugDetailsProps

### Community 26 - "TerrainKind"
Cohesion: 0.13
Nodes (17): coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), is_seafarer(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+9 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.05
Nodes (72): hasUnchartedSea(), applyPillageLoot(), computePillageBaseLoot(), pillageSettlement(), applyRegimentLosses(), assertWarbandCanSail(), beginExpedition(), canExplore() (+64 more)

### Community 28 - "proceduralGen.ts"
Cohesion: 0.05
Nodes (53): compareAxial(), TerrainType, ObserverSpec, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, CLIMATE_LABELS (+45 more)

### Community 29 - "types.rs"
Cohesion: 0.06
Nodes (39): BattleWinner, Attacker, Defender, Draw, DistanceBand, Far, Melee, Mid (+31 more)

### Community 30 - "winter.ts"
Cohesion: 0.18
Nodes (16): formatCalendarLabel(), MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), computeFactionWinterDisasterBonuses(), announceWinter(), applyWinterDisaster() (+8 more)

### Community 31 - "client/package.json"
Cohesion: 0.08
Nodes (29): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+21 more)

### Community 32 - "App"
Cohesion: 0.06
Nodes (33): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+25 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.10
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
Cohesion: 0.11
Nodes (5): RTCDataChannelLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "P2PTurnSyncSession"
Cohesion: 0.11
Nodes (16): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnRoster(), electLowestPeerId(), majorityOf(), P2PTurnSyncSession (+8 more)

### Community 44 - "army-recruitment.test.ts"
Cohesion: 0.32
Nodes (6): advance(), apply(), capitalOf(), newState(), recruit(), twinFjords

### Community 45 - "combat/types.ts"
Cohesion: 0.10
Nodes (22): BattleModalProps, autoResolveLandBattle(), outcomes(), BATTLE_DOCTRINES, BattleWinner, DistanceBand, GROUP_ORDERS, LandBattleInput (+14 more)

### Community 46 - "hexNeighbors"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 47 - "HexMap"
Cohesion: 0.08
Nodes (31): HexDirection, MAX_ABS_COORD, DeterministicMinHeap, IPathfinder, TsPathfinder, computeStepCost(), ELEVATION_CLIMB_COST, EMBARK_COST (+23 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.07
Nodes (29): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, CombatRegimentInput, GroupOrder (+21 more)

### Community 49 - "Settlement"
Cohesion: 0.05
Nodes (93): HOLD, TREASURY, WARBAND, render(), settlement(), TREASURY, HOLD, makeWarband() (+85 more)

### Community 50 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 51 - "hexNeighbors"
Cohesion: 0.14
Nodes (18): hexNeighbors(), commandPhase(), commandUnlockTier(), compareCommands(), orderTurnCommands(), hird(), baseState(), besiegedState() (+10 more)

### Community 52 - "index.ts"
Cohesion: 0.04
Nodes (137): ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, ShipClass, GAME_VERSION, SAVE_FORMAT_VERSION, DelayedEffectSpec, DILEMMA_CATALOG (+129 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "hexDistance"
Cohesion: 0.12
Nodes (18): map, stateWithWarbandOnVillage(), FoundSettlementModal(), trapTabFocus(), nearestSettlementDistanceBetween(), hexDistance(), computeEffectiveFoundingCooldown(), foundSettlement() (+10 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.15
Nodes (31): ambush_flags(), ambush_stance_triggers_in_light_forest_and_hills(), at(), base(), berserkers_beat_hird_levies_and_seafarers_ignore_river_penalty(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected() (+23 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.07
Nodes (65): computeRiverEdgePolylines(), hexEdgeDistance(), benchmarkRaycasts(), buildLargeMap(), buildSyntheticMap(), ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap() (+57 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (39): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state, BUILDING_SYMBOL_KINDS (+31 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.10
Nodes (28): TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, assertEconomyInvariants(), engineRoot, wasmPath, engineRoot (+20 more)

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
Cohesion: 0.06
Nodes (53): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+45 more)

### Community 65 - "GameState"
Cohesion: 0.15
Nodes (18): FoundSettlementProps, findNeighborDirection(), holdGarrison(), minSiegeTurns(), TsBotPlanner, axialEquals(), GameState, Voyage (+10 more)

### Community 66 - ".planSingleBotTurn"
Cohesion: 0.14
Nodes (16): BotPersonalitySpec, chooseDilemmaOption(), getDesiredCultFocus(), getDesiredFaithPath(), isFaithRival(), isMilitaryPact(), isRefusedInDuel(), isSameFaithCamp() (+8 more)

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+2 more)

### Community 69 - "SettlementDrawer.tsx"
Cohesion: 0.07
Nodes (59): BuildingSymbol(), HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow(), TierPips(), CostAmounts (+51 more)

### Community 70 - "helpers.ts"
Cohesion: 0.06
Nodes (39): @playwright/test, addLoopbackIceTwins(), NORTH_SEA_RIM_LABEL, openBandPanel(), openBandSettings(), openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand() (+31 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "PeerId"
Cohesion: 0.32
Nodes (4): computeTurnCommitHash(), validateMpRevealCommands(), TurnRevealMessage, FactionId

### Community 73 - "board.ts"
Cohesion: 0.20
Nodes (14): LandPreset, BOARD_UNIT_STATS, deployLandBattle(), applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine() (+6 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.12
Nodes (25): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS (+17 more)

### Community 77 - "AxialCoord"
Cohesion: 0.07
Nodes (8): WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, LandContext, SavedMarchOrder

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m16-villages.test.ts"
Cohesion: 0.12
Nodes (17): MP_PROTOCOL_VERSION, FOUNDING_CONSTANTS, besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor() (+9 more)

### Community 80 - "villageView.ts"
Cohesion: 0.16
Nodes (19): village, village, ACTION_LABEL, ACTIONS, VillageActions(), VillageActionsProps, buildVillageSummary(), formatVillageFaith() (+11 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (50): applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), createInitialState(), isValidWithoutRivals(), makeStartingRegiment(), rebuildOwnedSettlements(), renownSourceOf() (+42 more)

### Community 82 - "isValidGameState"
Cohesion: 0.25
Nodes (24): decodeSaveFile(), hasForbiddenKeys(), hasOnlyAllowedKeys(), isNonEmptyString(), isPlainObject(), isSafeInt(), isValidActiveConstruction(), isValidBuildingEntry() (+16 more)

### Community 83 - "m18-pacing.test.ts"
Cohesion: 0.16
Nodes (12): populateFuturePreQueuedConflicts(), hasOtherFactionHostileBlock(), diplomacyPairKey(), game(), map, offered(), patch(), sink (+4 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.10
Nodes (25): isFaith(), isRealmName(), COORD_KEYS, DecodedSaveFile, DecodeSaveOptions, EncodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes() (+17 more)

### Community 85 - ".connect"
Cohesion: 0.10
Nodes (7): PeerTransportEvents, TransportStatus, BroadcastChannelLike, isValidRelayUrl(), relayRoomUrl(), WebSocketLike, UnopenedWebSocket

### Community 86 - "worldScene.ts"
Cohesion: 0.07
Nodes (31): pointScaleFor(), seasonGrade(), cameraDistanceLimits(), menuPanOffset(), createRoads(), cycleHexGridMode(), HexGridMode, raycastTerrain() (+23 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m11-income-projection.test.ts"
Cohesion: 0.24
Nodes (8): minimapWarbandMarkers(), map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, isWarbandVisibleToFaction()

### Community 89 - "m9-p2p-sync.test.ts"
Cohesion: 0.10
Nodes (11): GENESIS_HASH, ReconnectRequestMessage, IBotPlanner, MAX_HEADER_BYTES, SaveFileHeader, engineRoot, make4PeerSessions(), make4PeerSlots() (+3 more)

### Community 90 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.18
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 91 - "m24-renderer-minor.test.ts"
Cohesion: 0.12
Nodes (15): MENU_PAN_REACH, HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, coordOf(), field, fills() (+7 more)

### Community 92 - "dilemma-pacing.test.ts"
Cohesion: 0.33
Nodes (5): DILEMMA_MIN_GAP_TURNS, holds, map, state, triggersAt()

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.09
Nodes (37): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+29 more)

### Community 94 - "m17-content.test.ts"
Cohesion: 0.16
Nodes (14): WINTER_CONSTANTS, act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor() (+6 more)

### Community 95 - "GameCommand"
Cohesion: 0.18
Nodes (12): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+4 more)

### Community 96 - "vitest"
Cohesion: 0.11
Nodes (25): after, before, CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS (+17 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "declareWar"
Cohesion: 0.23
Nodes (19): canAcceptProposalNow(), canProposeTreatyNow(), adjustDiplomaticTrust(), assertValidTurn(), breakTreaty(), canonicalizeTreaties(), clampTrust(), declareWar() (+11 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "BroadcastChannelLike"
Cohesion: 0.24
Nodes (4): close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - ".planAllBotsTurn"
Cohesion: 0.21
Nodes (5): BotWorkerClient, applyReplayedOrders(), computeFactionStrengths(), createBatchShadow(), queuedBattleWarbandIds()

### Community 108 - "warbands.ts"
Cohesion: 0.08
Nodes (28): MOVE_COST_SCALE, RIVER_CROSSING_COST, TERRAIN_SPECS, computeFactionVisibility(), hasLineOfSight(), isNudgedLineClear(), IVisibilityEngine, roundIntDiv() (+20 more)

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.13
Nodes (24): FactionEmblem, MOVE_STEP_MS, pathAnimationDurationMs(), PathPoint, PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND (+16 more)

### Community 110 - "simWasmBridge.ts"
Cohesion: 0.18
Nodes (8): NavalBattleInput, NavalBattleResult, ISimEngine, allocAndWrite(), RawWasmExports, readFramedBytes(), utf8Decoder, utf8Encoder

### Community 111 - "summaries.ts"
Cohesion: 0.09
Nodes (34): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), UnitCardTooltip(), HoverCard() (+26 more)

### Community 112 - "mpController.ts"
Cohesion: 0.06
Nodes (40): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder (+32 more)

### Community 113 - "applyCommand"
Cohesion: 0.07
Nodes (30): applyCommand(), EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), MAX_LORD_LEVEL, WarbandExpedition, advance(), apply(), newState() (+22 more)

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.10
Nodes (31): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), createSettlementOverlay(), Nameplate (+23 more)

### Community 115 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 116 - "utf8ByteLength"
Cohesion: 0.24
Nodes (3): exceedsSignalLimitOrForbidden(), measureBoundedSignalValue(), utf8ByteLength()

### Community 117 - "turnSync.ts"
Cohesion: 0.09
Nodes (52): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+44 more)

### Community 118 - "m12-settlement-overlay.test.ts"
Cohesion: 0.22
Nodes (6): center, centerIdx, elementFromPoint, field, hexMap, overlay()

### Community 119 - "m9-sync-perf.test.ts"
Cohesion: 0.70
Nodes (4): verifyTurnHashChain(), benchmarkSync(), bestOfSync(), makeSlots()

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 122 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 123 - "isValidCovertReport"
Cohesion: 0.60
Nodes (6): isNonEmptyString(), isPlainObject(), isSafeInt(), isValidCovertCooldown(), isValidCovertIntel(), isValidCovertReport()

### Community 125 - "board.ts"
Cohesion: 0.16
Nodes (14): ambushFlags(), ATK_ZONE_MAX_X, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, ROW_ORDER, startsHidden(), visibleBoardUnits() (+6 more)

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **66 isolated node(s):** `Advance`, `Flee`, `Kite`, `../../tsconfig.base.json`, `Coast` (+61 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1097 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `client/package.json` to `minimap.ts`, `m4-combat-siege.test.ts`, `deployMemory.ts`, `webrtcMesh.test.ts`, `botPlanner.ts`, `villages.ts`, `reducer.ts`, `economy.ts`, `victory.ts`, `devServer.ts`, `proceduralGen.ts`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `army-recruitment.test.ts`, `combat/types.ts`, `hexNeighbors`, `HexMap`, `Settlement`, `m22-field-attack.test.ts`, `hexNeighbors`, `index.ts`, `hexDistance`, `MapEditorModal.tsx`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `GameState`, `.planSingleBotTurn`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `board.ts`, `BattleModal.tsx`, `package.json`, `m16-villages.test.ts`, `villageView.ts`, `createInitialState`, `m18-pacing.test.ts`, `worldScene.ts`, `m11-income-projection.test.ts`, `m9-p2p-sync.test.ts`, `r10-houses-recruit-queue.test.ts`, `m24-renderer-minor.test.ts`, `dilemma-pacing.test.ts`, `m17-content.test.ts`, `vitest`, `worker.test.ts`, `m14-unit-unlocks.test.ts`, `warbands.ts`, `warbandRenderer.ts`, `summaries.ts`, `applyCommand`, `settlementOverlay.ts`, `m14-voyages.test.ts`, `turnSync.ts`, `m12-settlement-overlay.test.ts`, `m9-sync-perf.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `determinism.test.ts`, `board.ts`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **What connects `Advance`, `Flee`, `Kite` to the rest of the system?**
  _66 weakly-connected nodes found - possible missing edges._
- **Should `m4-combat-siege.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.041248016922263354 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `terrainMath.ts`, `botPlanner.ts`, `villages.ts`, `reducer.ts`, `economy.ts`, `victory.ts`, `expeditions.ts`, `proceduralGen.ts`, `m23-art-style.test.ts`, `worldProps.ts`, `P2PTurnSyncSession`, `army-recruitment.test.ts`, `m22-field-attack.test.ts`, `hexNeighbors`, `index.ts`, `hexDistance`, `MapEditorModal.tsx`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `GameState`, `.planSingleBotTurn`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `helpers.ts`, `m16-villages.test.ts`, `villageView.ts`, `createInitialState`, `m18-pacing.test.ts`, `worldScene.ts`, `m11-income-projection.test.ts`, `m9-p2p-sync.test.ts`, `r10-houses-recruit-queue.test.ts`, `m24-renderer-minor.test.ts`, `dilemma-pacing.test.ts`, `m17-content.test.ts`, `GameCommand`, `vitest`, `m14-unit-unlocks.test.ts`, `.planAllBotsTurn`, `warbands.ts`, `mpController.ts`, `applyCommand`, `settlementOverlay.ts`, `m14-voyages.test.ts`, `turnSync.ts`, `m12-settlement-overlay.test.ts`, `m9-sync-perf.test.ts`, `FirstTurnGuide.tsx`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `terrainMath.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07226890756302522 - nodes in this community are weakly interconnected._
- **Why does `P2PTurnSyncSession` connect `P2PTurnSyncSession` to `GameState`, `webrtcMesh.test.ts`, `PeerId`, `MultiplayerController`, `mpController.ts`, `HexMap`, `index.ts`, `turnSync.ts`, `m9-sync-perf.test.ts`, `m9-p2p-sync.test.ts`, `proceduralGen.ts`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Should `diplomacy.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06116642958748222 - nodes in this community are weakly interconnected._