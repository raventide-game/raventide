# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 344 files · ~718,394 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3720 nodes · 13507 edges · 133 communities (123 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 314 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f75c370c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- m24-renderer-minor.test.ts
- SimRegiment
- covert.ts
- deployMemory.ts
- terrainMath.ts
- index.ts
- HexMap
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- botPlanner.ts
- villages.ts
- reducer.ts
- economy.ts
- .planAllBotsTurn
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
- villages.spec.ts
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
- BattleModal.tsx
- hexNeighbors
- warbands.ts
- RegimentArchetype
- lords.ts
- UnitSummary.tsx
- .connect
- m6-religion-dilemmas.test.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- experience.ts
- simulate_land_battle
- MapEditorModal.tsx
- TopBand.tsx
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- Settlement
- isLandPassable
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
- .handleIncomingRaw
- voyages.ts
- saveCodec.ts
- .processStateHashAck
- worldScene.ts
- relay/tsconfig.json
- resourceDelta.ts
- RecruitableRegimentKind
- r10-houses-recruit-queue.test.ts
- m8-procedural-gen.test.ts
- ArmyBar.tsx
- webrtcMesh.ts
- m17-content.test.ts
- botWorker.ts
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
- ArmyRecruitPanel.tsx
- warbandRenderer.ts
- army-ui.test.ts
- summaries.ts
- m9-p2p-sync.test.ts
- m10-recruitment.test.ts
- settlementOverlay.ts
- m13.spec.ts
- order-queue.test.ts
- turnSync.ts
- Tooltip
- m9-p2p-sync.test.ts
- turnReportHistory.ts
- FirstTurnGuide.tsx
- m12-audio.spec.ts
- lords-and-stances.test.ts
- AtmosphereBundle
- m21-battle-board.test.ts
- RawWasmExports
- r9-ui.spec.ts
- MoveMode
- .fromSeed
- SettlementOverlayBundle
- MultiplayerModal
- granary-overflow.test.ts

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 159 edges
2. `App()` - 158 edges
3. `createInitialState()` - 137 edges
4. `GameState` - 130 edges
5. `vitest` - 125 edges
6. `applyTurnBatch()` - 119 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 93 edges
10. `executeCommandInPlace()` - 92 edges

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

## Communities (133 total, 10 thin omitted)

### Community 0 - "m24-renderer-minor.test.ts"
Cohesion: 0.08
Nodes (32): BIRD_ALTITUDE, createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent (+24 more)

### Community 1 - "SimRegiment"
Cohesion: 0.22
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "covert.ts"
Cohesion: 0.10
Nodes (32): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+24 more)

### Community 3 - "deployMemory.ts"
Cohesion: 0.23
Nodes (7): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing()

### Community 4 - "terrainMath.ts"
Cohesion: 0.08
Nodes (35): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), cycleHexGridMode(), EDGE_COS0, EDGE_COS1 (+27 more)

### Community 5 - "index.ts"
Cohesion: 0.05
Nodes (84): DiplomacyModalProps, ReligionModalProps, SettlementDrawerProps, BatchShadow, ShipClass, PrngState, BatchConflictTracker, M7MutableContext (+76 more)

### Community 6 - "HexMap"
Cohesion: 0.22
Nodes (6): findNeighborDirection(), axialEquals(), HexMap, findRetreatTile(), getWarbandMovementMode(), reachable()

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.18
Nodes (19): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+11 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.08
Nodes (63): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+55 more)

### Community 10 - "botPlanner.ts"
Cohesion: 0.10
Nodes (50): BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, chooseDilemmaOption(), CONSTRUCTION_TRACKS, getDesiredCultFocus(), getDesiredFaithPath(), isMilitaryPact() (+42 more)

### Community 11 - "villages.ts"
Cohesion: 0.12
Nodes (34): map, stateWithWarbandOnVillage(), FoundSettlementModal(), trapTabFocus(), FoundSettlementControl(), createStartingSettlement(), applyRegimentLosses(), computeFactionVillageBonuses() (+26 more)

### Community 12 - "reducer.ts"
Cohesion: 0.07
Nodes (70): canAcceptProposalNow(), canProposeTreatyNow(), assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, executeCommandInPlace(), findOwnWarbandIndex() (+62 more)

### Community 13 - "economy.ts"
Cohesion: 0.04
Nodes (119): computeFactionDiplomacyTradeBonusPct(), ActiveConstruction, applyCompletedBuilding(), applyPillageLoot(), assertSafeInt(), BUILDING_KINDS, BuildingChainSpec, BuildingTierSpec (+111 more)

### Community 14 - ".planAllBotsTurn"
Cohesion: 0.20
Nodes (9): applyReplayedOrders(), computeFactionStrengths(), createBatchShadow(), holdGarrison(), populateFuturePreQueuedConflicts(), queuedBattleWarbandIds(), PERSONALITIES, soak() (+1 more)

### Community 15 - "MultiplayerController"
Cohesion: 0.12
Nodes (8): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, MultiplayerControllerOptions, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 16 - "ProgressionModal.tsx"
Cohesion: 0.08
Nodes (43): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+35 more)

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

### Community 25 - "villages.spec.ts"
Cohesion: 0.31
Nodes (7): FOUNDING_CONSTANTS, villageApproachTile(), VillageDebugWindow, foundingSiteAwayFrom(), listVillages(), marchHirdNextToNearestVillage(), nearestVillage()

### Community 26 - "TerrainKind"
Cohesion: 0.13
Nodes (17): coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), is_seafarer(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+9 more)

### Community 27 - "expeditions.ts"
Cohesion: 0.07
Nodes (45): hasUnchartedSea(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower(), computeRepelPct(), computeSeaReach(), EXPEDITION_RANGE_BY_SHIP (+37 more)

### Community 28 - "MapDefinition"
Cohesion: 0.08
Nodes (25): MapEditorModalProps, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS, MAX_MAP_JSON_BYTES (+17 more)

### Community 29 - "types.rs"
Cohesion: 0.06
Nodes (39): BattleWinner, Attacker, Defender, Draw, DistanceBand, Far, Melee, Mid (+31 more)

### Community 30 - "winter.ts"
Cohesion: 0.27
Nodes (10): announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster(), getWinterSeverity(), WINTER_CONSTANTS, WINTER_DISASTERS, WinterDisaster (+2 more)

### Community 31 - "client/package.json"
Cohesion: 0.11
Nodes (26): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+18 more)

### Community 32 - "App.tsx"
Cohesion: 0.07
Nodes (43): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+35 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.16
Nodes (18): BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01(), MAX_SMOKE_SOURCES (+10 more)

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

### Community 43 - "P2PTurnSyncSession"
Cohesion: 0.15
Nodes (11): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf() (+3 more)

### Community 44 - "hexDistance"
Cohesion: 0.07
Nodes (22): nearestSettlementDistanceBetween(), hexDistance(), SEASONS, revealUnexploredSite(), advance(), apply(), capitalOf(), newState() (+14 more)

### Community 45 - "BattleModal.tsx"
Cohesion: 0.10
Nodes (30): BattleModalProps, DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS, LAND_PRESETS, LandBattleContext, LiveSiegeBattleMeta (+22 more)

### Community 46 - "hexNeighbors"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 47 - "warbands.ts"
Cohesion: 0.06
Nodes (60): compareAxial(), HEX_DIRECTIONS, HexDirection, hexRing(), MAX_ABS_COORD, SQRT3, IPathfinder, MAX_PATH_COST (+52 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.07
Nodes (29): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, CombatRegimentInput, GroupOrder (+21 more)

### Community 49 - "lords.ts"
Cohesion: 0.16
Nodes (27): LordSkillTreeModal(), LordSkillTreeModalProps, TIERS, Commander, computeLordBattleXpBonusPct(), computeLordDerivedStats(), computeLordFortReductionPct(), computeLordPassiveCampaignXp() (+19 more)

### Community 50 - "UnitSummary.tsx"
Cohesion: 0.33
Nodes (10): emblemPathData(), FactionBadge(), HoverCard(), HoverCardProps, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary() (+2 more)

### Community 51 - ".connect"
Cohesion: 0.10
Nodes (8): PeerSigningIdentity, PeerTransportEvents, BroadcastChannelLike, isValidRelayUrl(), relayRoomUrl(), WebRtcMeshOptions, WebSocketLike, UnopenedWebSocket

### Community 52 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.04
Nodes (72): CATEGORY_LABELS, DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS, CAMERA_BLOCKED_KEYS, formatSigned(), ReligionModal() (+64 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "experience.ts"
Cohesion: 0.08
Nodes (40): seasonalShare(), GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, advanceBuildingMastery(), degradeBuildingMasteryOnPillage(), getWarbandTrainingStatus(), isWorkshopBuilding() (+32 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.15
Nodes (31): ambush_flags(), ambush_stance_triggers_in_light_forest_and_hills(), at(), base(), berserkers_beat_hird_levies_and_seafarers_ignore_river_penalty(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected() (+23 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.16
Nodes (36): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+28 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (39): minimapTerrainColor(), render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state (+31 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.06
Nodes (22): CustomThing, engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath, engineRoot (+14 more)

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
Nodes (48): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+40 more)

### Community 65 - "Settlement"
Cohesion: 0.09
Nodes (30): HoldUpgradeCardProps, ProgressionModalProps, BotPersonalitySpec, isFaithRival(), isSameFaithCamp(), subtractCost(), TsBotPlanner, Xoshiro128StarStar (+22 more)

### Community 66 - "isLandPassable"
Cohesion: 0.13
Nodes (25): hexNeighbors(), isLandPassable(), reorganiseStepCost(), baseState(), besiegedState(), duel(), map, openPair() (+17 more)

### Community 67 - "m11b-victory-ui.test.ts"
Cohesion: 0.24
Nodes (11): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+3 more)

### Community 69 - "SettlementDrawer.tsx"
Cohesion: 0.11
Nodes (45): hold, HallSymbol(), BUILDING_FLAVOUR, BuildingTile(), BuildingTileProps, ChainArrow(), TierPips(), CostAmounts (+37 more)

### Community 70 - "helpers.ts"
Cohesion: 0.07
Nodes (31): encodeSaveFile(), @playwright/test, NORTH_SEA_RIM_LABEL, openBandMenu(), openBandPanel(), openBandSettings(), openNewGameFromBand(), openSettlementTab() (+23 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "PeerId"
Cohesion: 0.22
Nodes (6): CommittedTurnEntry, computeTurnCommitHash(), validateMpRevealCommands(), PeerId, TurnCommitMessage, TurnRevealMessage

### Community 73 - "board.ts"
Cohesion: 0.13
Nodes (23): LandPreset, ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_UNIT_STATS, BOARD_W, BoardSide, BoardUnitStats (+15 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.16
Nodes (19): plain, terrains, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), unpinned(), battleHeadline() (+11 more)

### Community 77 - "AxialCoord"
Cohesion: 0.06
Nodes (10): Window, WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, SavedMarchOrder (+2 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "m16-villages.test.ts"
Cohesion: 0.10
Nodes (18): turnFactionRank(), besideVillage(), botGame(), capital(), found(), foundingSite(), freeNeighbor(), hird() (+10 more)

### Community 80 - "villageView.ts"
Cohesion: 0.12
Nodes (27): village, village, FoundSettlementProps, ACTION_LABEL, ACTIONS, VillageActions(), VillageActionsProps, buildVillageSummary() (+19 more)

### Community 81 - "createInitialState"
Cohesion: 0.04
Nodes (62): buildLargeMap(), TWIN_FJORDS_MAP, MONTHS_PER_YEAR, applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), createInitialState() (+54 more)

### Community 82 - ".handleIncomingRaw"
Cohesion: 0.14
Nodes (11): decodeBase64Json(), exceedsSignalLimitOrForbidden(), hasForbiddenKeys(), isChunkEnvelopeCandidate(), isInternalFrameCandidate(), isRecord(), measureBoundedSignalValue(), parseManualSdpToken() (+3 more)

### Community 83 - "voyages.ts"
Cohesion: 0.12
Nodes (20): LORD_XP_AWARDS, computeFactionVoyageBonuses(), computeVoyageDuration(), computeVoyageLostPct(), GOODS_RESOURCES, resolveVoyagesForTurn(), rollOutcome(), VOYAGE_CREW_POWER_PER_SAFETY_PCT (+12 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (63): isFaith(), isRealmName(), COORD_KEYS, decodeSaveFile(), DecodeSaveOptions, FORBIDDEN_KEYS, getRandomBytes(), hasForbiddenKeys() (+55 more)

### Community 85 - ".processStateHashAck"
Cohesion: 0.37
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 86 - "worldScene.ts"
Cohesion: 0.07
Nodes (30): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle (+22 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "resourceDelta.ts"
Cohesion: 0.15
Nodes (15): minimapWarbandMarkers(), map, state, visibility, TopBandProps, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY (+7 more)

### Community 89 - "RecruitableRegimentKind"
Cohesion: 0.18
Nodes (10): describeRecruitGear(), RecruitGearSummary, UNIT_COMBAT_STATS, UnitCombatStats, BUILDING_SPECS, QUARTER_TURNS_PER_TURN, RECRUITABLE_REGIMENT_KINDS, RecruitableRegimentKind (+2 more)

### Community 90 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.18
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 91 - "m8-procedural-gen.test.ts"
Cohesion: 0.26
Nodes (8): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, IMapGenerator, SEED_MATRIX, SeedMatrixCase

### Community 92 - "ArmyBar.tsx"
Cohesion: 0.20
Nodes (14): ArmyBarProps, TIER_ROMAN, ArmyRecruitPanelProps, RecruitLordPanelProps, FactionTreasury, LORD_APPOINT_COST_SILVER, LORD_ARCHETYPE_SPECS, LORD_ARCHETYPES (+6 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.06
Nodes (56): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce() (+48 more)

### Community 94 - "m17-content.test.ts"
Cohesion: 0.17
Nodes (13): act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor(), inWinter() (+5 more)

### Community 95 - "botWorker.ts"
Cohesion: 0.13
Nodes (11): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+3 more)

### Community 96 - "vitest"
Cohesion: 0.10
Nodes (29): RESOURCES, after, before, renderDilemma(), flat, DilemmaModal(), buildNextHint(), buildProvisionLines() (+21 more)

### Community 97 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 99 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "DeterministicMinHeap"
Cohesion: 0.40
Nodes (3): DeterministicMinHeap, computeRoadSegments(), traceRiver()

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "BroadcastChannelLike"
Cohesion: 0.24
Nodes (4): close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "classicTwinFjords.ts"
Cohesion: 0.12
Nodes (17): buildSyntheticMap(), assertHexDirection(), setRiverOnEdge(), StartPosition, buildTwinFjordsMap(), charToTerrain(), LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn() (+9 more)

### Community 107 - ".acceptManualOffer"
Cohesion: 0.16
Nodes (6): ManualSdpAnswerResult, ManualSdpOfferResult, RTCPeerConnectionLike, MP_MODAL_TABS, MpModalTab, MultiplayerModalProps

### Community 108 - "ArmyRecruitPanel.tsx"
Cohesion: 0.23
Nodes (15): ArmyRecruitPanel(), formatTurns(), QUANTITIES, QUICK_SCOUT_COUNTS, TIER_ROMAN, UnitStatsTip(), canAfford(), computeArmyRecruitCost() (+7 more)

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.11
Nodes (26): MOVE_STEP_MS, pathAnimationDurationMs(), PathPoint, PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind (+18 more)

### Community 110 - "army-ui.test.ts"
Cohesion: 0.22
Nodes (11): HOLD, TREASURY, WARBAND, HOLD, makeWarband(), renderBar(), renderPanel(), ArmyBar() (+3 more)

### Community 111 - "summaries.ts"
Cohesion: 0.10
Nodes (24): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), UnitCardTooltip(), buildRegimentStats() (+16 more)

### Community 112 - "m9-p2p-sync.test.ts"
Cohesion: 0.08
Nodes (30): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, textDecoder, textEncoder (+22 more)

### Community 113 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.08
Nodes (35): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, EmblemPoint, emblemUnitOutline(), FactionEmblem, createSettlementOverlay(), Nameplate (+27 more)

### Community 116 - "order-queue.test.ts"
Cohesion: 0.21
Nodes (10): HIDDEN, map, march, withEnemyAt(), queuedOrderBlock(), viewerState(), commandPhase(), commandUnlockTier() (+2 more)

### Community 117 - "turnSync.ts"
Cohesion: 0.09
Nodes (54): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+46 more)

### Community 118 - "Tooltip"
Cohesion: 0.31
Nodes (8): computeTooltipShift(), Tooltip(), TooltipProps, RegimentDetails(), RegimentRow(), TIER_ROMAN, describeRankProgress(), Regiment

### Community 119 - "m9-p2p-sync.test.ts"
Cohesion: 0.10
Nodes (14): GENESIS_HASH, ReconnectRequestMessage, verifyTurnHashChain(), VoteBotTakeoverMessage, IBotPlanner, engineRoot, make4PeerSessions(), make4PeerSlots() (+6 more)

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 123 - "lords-and-stances.test.ts"
Cohesion: 0.22
Nodes (6): LORD_RECRUIT_COST, MAX_LORD_LEVEL, advance(), apply(), newState(), twinFjords

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.15
Nodes (13): visibleBoardUnits(), BATTLE_DOCTRINES, GROUP_ORDERS, UnitFrame, battle(), engineRoot, KINDS, reg() (+5 more)

### Community 126 - "RawWasmExports"
Cohesion: 0.33
Nodes (3): allocAndWrite(), RawWasmExports, readFramedBytes()

### Community 127 - "r9-ui.spec.ts"
Cohesion: 0.15
Nodes (10): showCameraControls(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS, expectGuideAboveHold(), expectGuideBar() (+2 more)

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 129 - ".fromSeed"
Cohesion: 0.40
Nodes (3): createBotTurnRng(), SplitMix64, buildLargeVisibilityMap()

### Community 131 - "MultiplayerModal"
Cohesion: 0.50
Nodes (4): render(), MultiplayerModal(), parseSeed(), shortHash()

### Community 132 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

## Knowledge Gaps
- **66 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+61 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 976 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `m24-renderer-minor.test.ts`, `deployMemory.ts`, `terrainMath.ts`, `MultiplayerModal`, `index.ts`, `granary-overflow.test.ts`, `villages.ts`, `economy.ts`, `.planAllBotsTurn`, `devServer.ts`, `expeditions.ts`, `MapDefinition`, `client/package.json`, `App.tsx`, `m23-art-style.test.ts`, `worldProps.ts`, `hexDistance`, `hexNeighbors`, `warbands.ts`, `m6-religion-dilemmas.test.ts`, `experience.ts`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `Settlement`, `isLandPassable`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `board.ts`, `BattleModal.tsx`, `package.json`, `m16-villages.test.ts`, `villageView.ts`, `createInitialState`, `saveCodec.ts`, `worldScene.ts`, `resourceDelta.ts`, `RecruitableRegimentKind`, `r10-houses-recruit-queue.test.ts`, `m8-procedural-gen.test.ts`, `webrtcMesh.ts`, `m17-content.test.ts`, `worker.test.ts`, `m14-unit-unlocks.test.ts`, `classicTwinFjords.ts`, `warbandRenderer.ts`, `army-ui.test.ts`, `summaries.ts`, `m10-recruitment.test.ts`, `settlementOverlay.ts`, `order-queue.test.ts`, `turnSync.ts`, `Tooltip`, `m9-p2p-sync.test.ts`, `turnReportHistory.ts`, `FirstTurnGuide.tsx`, `lords-and-stances.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _66 weakly-connected nodes found - possible missing edges._
- **Should `m24-renderer-minor.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08013937282229965 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `covert.ts`, `MultiplayerModal`, `BattleBoard.tsx`, `villages.ts`, `ProgressionModal.tsx`, `App.tsx`, `client/package.json`, `BattleModal.tsx`, `lords.ts`, `UnitSummary.tsx`, `m6-religion-dilemmas.test.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `GameSetupScreen.tsx`, `m11b-victory-ui.test.ts`, `SettlementDrawer.tsx`, `villageView.ts`, `ArmyBar.tsx`, `vitest`, `.acceptManualOffer`, `ArmyRecruitPanel.tsx`, `army-ui.test.ts`, `Tooltip`, `FirstTurnGuide.tsx`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `covert.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10338680926916222 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `.acceptManualOffer`, `MultiplayerController`, `m9-p2p-sync.test.ts`, `.handleIncomingRaw`, `.connect`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._