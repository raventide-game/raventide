# Graph Report - raventide  (2026-12-27)

## Corpus Check
- 350 files · ~744,537 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 4084 nodes · 14177 edges · 146 communities (136 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 352 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bc9d1688`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- App.tsx
- reducer.ts
- terrainMath.ts
- m6-religion-dilemmas.test.ts
- PeerId
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- siege.ts
- DiplomacyModal.tsx
- state/types.ts
- economy.ts
- combat/types.ts
- P2PTurnSyncSession
- PeerId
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
- keyboard-map.spec.ts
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
- mpController.ts
- turnSync.ts
- diplomacy.ts
- classicTwinFjords.ts
- RegimentArchetype
- summaries.ts
- isLandPassable
- ArmyRecruitPanel.tsx
- botPlanner.ts
- Xoshiro PRNG Rust
- Shared TypeScript Config
- m8-maps-suite.test.ts
- boardMap.ts
- MapEditorModal.tsx
- TopBand.tsx
- m4-combat-siege.test.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- DilemmaModal.tsx
- victory.ts
- expeditions.ts
- settlementOverlay.ts
- HoldUpgradeCard.tsx
- helpers.ts
- compilerOptions
- marchDestinations.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- .connect
- m2-warbands-fow.test.ts
- createInitialState
- saveCodec.ts
- .handleIncomingRaw
- lords.ts
- .fromSeed
- worldScene.ts
- relay/tsconfig.json
- m10-expeditions.test.ts
- FoundSettlementModal.tsx
- r10-houses-recruit-queue.test.ts
- .processStateHashAck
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
- applyCommand
- terrainPatterns.ts
- BroadcastChannelLike
- mod.rs
- GameCommand
- .acceptManualOffer
- SettlementDrawer.tsx
- villages.spec.ts
- winter.ts
- m14-voyages.test.ts
- CombatRegimentInput
- m10-recruitment.test.ts
- settlementOverlay.ts
- r9-ui.spec.ts
- FakeElement
- m17-truce.test.ts
- UnitReaction
- m8-procedural-gen.test.ts
- turnReportHistory.ts
- SeasonKind
- deployMemory.ts
- HexGridMode
- order-queue.test.ts
- m21-battle-board.test.ts
- BattleDoctrine
- UnitAction
- MoveMode
- build-wasm.mjs
- coords.ts
- DistanceBand
- ArmyBar.tsx
- @playwright/test
- FirstTurnGuide.tsx
- m11-income-projection.test.ts
- m22-field-attack.test.ts
- m12-audio.spec.ts
- InertWebSocket
- .verifyAndDispatchSignal
- HoldCard.tsx
- granary-overflow.test.ts
- r7-layout.spec.ts
- m13.spec.ts
- m12-icons.spec.ts
- compareCommands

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
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts

## Import Cycles
- 2-file cycle: `packages/engine/src/systems/lords.ts -> packages/engine/src/systems/warbands.ts -> packages/engine/src/systems/lords.ts`

## Communities (146 total, 10 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.10
Nodes (22): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+14 more)

### Community 1 - "SimRegiment"
Cohesion: 0.18
Nodes (36): active_nav_goal(), advance_waypoints(), cell(), cell_base_elev(), cheb(), deploy(), diagonal_melee_is_blocked_across_wall_corner(), effective_range() (+28 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (9): CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, EMPTY_MP_SNAPSHOT, INITIAL_CONFIG, MOVEMENT_MODES, SPLIT_DIRECTIONS, Window, HUMAN_FACTION_ID, DebugDetails() (+1 more)

### Community 3 - "reducer.ts"
Cohesion: 0.06
Nodes (71): assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, executeCommandInPlace(), findOwnWarbandIndex(), getValidConstructionCost(), hasOtherFactionHostileBlock() (+63 more)

### Community 4 - "terrainMath.ts"
Cohesion: 0.09
Nodes (33): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), EDGE_COS0, EDGE_COS1, EDGE_SIN0 (+25 more)

### Community 5 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.06
Nodes (59): ReligionModalProps, SELECTABLE_CULTS, STRATEGIC_FAITH_PATHS, buildNextHint(), DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES (+51 more)

### Community 6 - "PeerId"
Cohesion: 0.12
Nodes (7): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport, P2PSessionSnapshot

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.15
Nodes (23): ACTION_TEXT, BattleBoard(), BattleBoardProps, describeUnit(), nearestEnemy(), cellHash(), GLYPHS, isBridgeRoad() (+15 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.07
Nodes (64): DeterministicMinHeap, isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+56 more)

### Community 10 - "siege.ts"
Cohesion: 0.08
Nodes (57): siegeRatio(), withDefaultOrders(), hashString32(), hexDistance(), isLandPassable(), computeSiegeYieldModifiers(), reorganiseStepCost(), SEASONS (+49 more)

### Community 11 - "DiplomacyModal.tsx"
Cohesion: 0.08
Nodes (13): covertTargetHolds(), DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals() (+5 more)

### Community 12 - "state/types.ts"
Cohesion: 0.08
Nodes (46): BattleModalProps, ProgressionModalProps, SettlementDrawerProps, SummaryView, BatchShadow, autoResolveLandBattle(), computeBattleStrengths(), outcomes() (+38 more)

### Community 13 - "economy.ts"
Cohesion: 0.04
Nodes (137): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+129 more)

### Community 14 - "combat/types.ts"
Cohesion: 0.11
Nodes (22): BoardMarker, LandBattleContext, LandPreset, BattleMapSpec, BattleStyle, BattleDoctrine, BattleMap, BattleWinner (+14 more)

### Community 15 - "P2PTurnSyncSession"
Cohesion: 0.15
Nodes (12): compareCodeUnits(), attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf() (+4 more)

### Community 16 - "PeerId"
Cohesion: 0.22
Nodes (6): CommittedTurnEntry, computeTurnCommitHash(), validateMpRevealCommands(), PeerId, TurnCommitMessage, TurnRevealMessage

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

### Community 25 - "map.rs"
Cohesion: 0.12
Nodes (30): BattleMapSpec, BOARD_H, BOARD_W, CACHE_CAP, cell_blocks_los(), cell_elevation(), cell_idx(), cell_passable() (+22 more)

### Community 26 - "TerrainKind"
Cohesion: 0.15
Nodes (15): compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp(), TerrainKind, Coast (+7 more)

### Community 27 - "villageView.ts"
Cohesion: 0.09
Nodes (27): village, village, HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary() (+19 more)

### Community 28 - "keyboard-map.spec.ts"
Cohesion: 0.18
Nodes (5): openBandSettings(), KeyboardDebugWindow, addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 29 - "types.rs"
Cohesion: 0.18
Nodes (10): BattleWinner, Attacker, Defender, Draw, LandBattleResult, NavalBattleResult, NavalShipOutcome, RegimentOutcome (+2 more)

### Community 30 - "m16-villages.test.ts"
Cohesion: 0.04
Nodes (15): besideVillage(), capital(), found(), freeNeighbor(), hird(), map, wasmPath, withHirdAt() (+7 more)

### Community 31 - "client/package.json"
Cohesion: 0.12
Nodes (24): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+16 more)

### Community 32 - "App"
Cohesion: 0.07
Nodes (29): App(), countRiverEdges(), formatMoveCost(), formatMovementModeLabel(), formatVisibility(), readCameraControlsVisible(), undoLabel(), warbandReorganiseBlock() (+21 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "m23-art-style.test.ts"
Cohesion: 0.08
Nodes (27): AtmosphereBundle, BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere() (+19 more)

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 37 - "worldProps.ts"
Cohesion: 0.12
Nodes (22): hashCoords(), TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull(), buildMassifRock(), buildMultiTierPineFoliage() (+14 more)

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

### Community 43 - "HexMap"
Cohesion: 0.14
Nodes (23): ArmyRecruitPanelProps, FoundSettlementProps, PendingRequest, BotPersonalitySpec, findNeighborDirection(), holdGarrison(), minSiegeTurns(), TsBotPlanner (+15 more)

### Community 44 - "mpController.ts"
Cohesion: 0.05
Nodes (42): FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MultiplayerControllerOptions, textDecoder, textEncoder (+34 more)

### Community 45 - "turnSync.ts"
Cohesion: 0.09
Nodes (54): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+46 more)

### Community 46 - "diplomacy.ts"
Cohesion: 0.03
Nodes (103): ObserverSpec, BatchConflictTracker, ACTIVE_TREATY_KINDS, ActiveTreatyKind, adjustDiplomaticTrust(), ALLIANCE_TRADE_BONUS_PCT, assertValidTurn(), BREAKABLE_TREATY_KINDS (+95 more)

### Community 47 - "classicTwinFjords.ts"
Cohesion: 0.24
Nodes (10): buildTwinFjordsMap(), charToTerrain(), LEFT_RIVER_OFFSET_PAIRS, mirrorOffsetColumn(), offsetToAxial(), RIVER_OFFSET_PAIRS, SETTLEMENT_METADATA, SYMMETRIC_RIVER_OFFSET_PAIRS (+2 more)

### Community 48 - "RegimentArchetype"
Cohesion: 0.10
Nodes (20): archetype_stats(), ArchetypeStats, axemen_and_ship_crews_have_distinct_combat_archetypes(), is_seafarer(), RegimentArchetype, Archers, Axemen, Berserkers (+12 more)

### Community 49 - "summaries.ts"
Cohesion: 0.08
Nodes (31): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), describeRecruitGear(), RecruitGearSummary (+23 more)

### Community 50 - "isLandPassable"
Cohesion: 0.16
Nodes (16): hexNeighbors(), isUndoableCommand(), baseState(), besiegedState(), duel(), map, openPair(), siegeState() (+8 more)

### Community 51 - "ArmyRecruitPanel.tsx"
Cohesion: 0.14
Nodes (16): render(), settlement(), TREASURY, HOLD, makeWarband(), renderBar(), renderPanel(), ArmyRecruitPanel() (+8 more)

### Community 52 - "botPlanner.ts"
Cohesion: 0.07
Nodes (46): BOT_PERSONALITY_SPECS, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, canAcceptProposalNow(), canProposeTreatyNow(), chooseDilemmaOption(), chooseVillageAction() (+38 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "m8-maps-suite.test.ts"
Cohesion: 0.06
Nodes (39): TERRAIN_TYPES, TerrainType, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS (+31 more)

### Community 56 - "boardMap.ts"
Cohesion: 0.20
Nodes (18): CELL_FEATURE_INFO, CellFeatureInfo, cellIdx(), cellPassable(), ensureConnectivity(), floodFromAttackerFront(), generateBattleMap(), MAP_BOARD_H (+10 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.15
Nodes (37): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+29 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.12
Nodes (24): render(), TopBandProps, ZERO, ZERO_DELTAS, hexMap, state, computeTooltipShift(), Tooltip() (+16 more)

### Community 59 - "m4-combat-siege.test.ts"
Cohesion: 0.17
Nodes (13): encodeSaveFile(), engineRoot, wasmPath, engineRoot, wasmPath, engineRoot, wasmPath, loadSimWasm() (+5 more)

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
Nodes (24): canUndoLastCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand(), UndoLog (+16 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (45): botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput (+37 more)

### Community 65 - "DilemmaModal.tsx"
Cohesion: 0.13
Nodes (19): render(), renderDilemma(), CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS (+11 more)

### Community 66 - "victory.ts"
Cohesion: 0.15
Nodes (8): evaluateVictory(), VICTORY_TURN_LIMIT, winsByHolds(), ALL_ON, base, evaluate(), twinFjords, PERSONALITIES

### Community 67 - "expeditions.ts"
Cohesion: 0.05
Nodes (80): hasUnchartedSea(), createStartingSettlement(), applyRegimentLosses(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeEffectivePillageCooldown(), computeGarrisonPower() (+72 more)

### Community 68 - "settlementOverlay.ts"
Cohesion: 0.09
Nodes (26): createSettlementOverlay(), Nameplate, SettlementOverlayBundle, hexEdgeEndpoints(), CAPITAL_TERRITORY_RADIUS, computeTerritoryBorderEdges(), computeTerritoryOwners(), isSettlementNameplateVisible() (+18 more)

### Community 69 - "HoldUpgradeCard.tsx"
Cohesion: 0.11
Nodes (26): ZERO, hold, BUILDING_SYMBOL_KINDS, BuildingSymbol(), HallSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile() (+18 more)

### Community 70 - "helpers.ts"
Cohesion: 0.10
Nodes (18): DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL, openNewGameFromBand(), restartDefaultGame(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL, showCameraControls(), TWIN_FJORDS_EMBARK_TILE (+10 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "marchDestinations.ts"
Cohesion: 0.17
Nodes (12): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, furthestStop() (+4 more)

### Community 73 - "deployment.ts"
Cohesion: 0.13
Nodes (26): ambushFlags(), ATK_ZONE_MAX_X, BOARD_H, BOARD_W, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle() (+18 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.11
Nodes (32): plain, terrains, BoardInteractionMode, applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS (+24 more)

### Community 77 - "AxialCoord"
Cohesion: 0.06
Nodes (11): WarbandRendererBundle, WorldSceneHandle, AxialCoord, PathResult, ReachableTile, FactionVisibility, SavedMarchOrder, SavedSightMemory (+3 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - ".connect"
Cohesion: 0.11
Nodes (7): PeerSigningIdentity, PeerTransportEvents, BroadcastChannelLike, isValidRelayUrl(), relayRoomUrl(), WebSocketLike, UnopenedWebSocket

### Community 80 - "m2-warbands-fow.test.ts"
Cohesion: 0.15
Nodes (9): computeFactionVisibility(), MAX_REGIMENTS_PER_WARBAND, advance(), apply(), capitalOf(), newState(), recruit(), twinFjords (+1 more)

### Community 81 - "createInitialState"
Cohesion: 0.05
Nodes (58): after, before, TWIN_FJORDS_MAP, formatCalendarLabel(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), createInitialState() (+50 more)

### Community 82 - "saveCodec.ts"
Cohesion: 0.06
Nodes (70): NavalBattleResult, isFaith(), isRealmName(), ISimEngine, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions (+62 more)

### Community 83 - ".handleIncomingRaw"
Cohesion: 0.14
Nodes (11): decodeBase64Json(), exceedsSignalLimitOrForbidden(), hasForbiddenKeys(), isChunkEnvelopeCandidate(), isInternalFrameCandidate(), isRecord(), measureBoundedSignalValue(), parseManualSdpToken() (+3 more)

### Community 84 - "lords.ts"
Cohesion: 0.15
Nodes (30): LordPortraitGlyph(), LordSkillTreeModal(), LordSkillTreeModalProps, TIERS, trapTabFocus(), Commander, computeLordBattleXpBonusPct(), computeLordDerivedStats() (+22 more)

### Community 85 - ".fromSeed"
Cohesion: 0.33
Nodes (4): SplitMix64, triggersAt(), buildLargeBenchmarkMap(), buildLargeVisibilityMap()

### Community 86 - "worldScene.ts"
Cohesion: 0.09
Nodes (32): pointScaleFor(), seasonGrade(), cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), createRoads(), DIRT, LANES (+24 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "m10-expeditions.test.ts"
Cohesion: 0.16
Nodes (15): EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn() (+7 more)

### Community 89 - "FoundSettlementModal.tsx"
Cohesion: 0.21
Nodes (10): map, stateWithWarbandOnVillage(), FoundSettlementModal(), computeEffectiveFoundingCooldown(), getFoundingBlock(), getFoundingCost(), getFoundingSiteBlock(), game() (+2 more)

### Community 90 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.18
Nodes (8): advance(), cancel(), capitalOf(), map, newState(), patch(), recruit(), withBuildings()

### Community 91 - ".processStateHashAck"
Cohesion: 0.37
Nodes (4): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry

### Community 92 - "sim_reg"
Cohesion: 0.22
Nodes (12): a_rout_shakes_nearby_friends_only(), ambush_wait_respects_los_concealment_and_denies_bonus_when_exposed_under_fire(), apply_casualties_and_morale(), charge_in_reach_does_not_abandon_waypoint_for_concealed_enemy(), group_order_hold_speed_penalty_applies_only_when_holding(), hold_order_with_advancing_reaction_sweeps_forward_against_hidden_enemies(), move_unit_persists_last_pos_across_ticks_and_resets_when_goal_changes(), only_victors_near_a_loser_pursue_it() (+4 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.07
Nodes (46): MpControllerSnapshot, bytesToHex(), createSignedPeerIdentity(), DEFAULT_RELAY_URL, FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+38 more)

### Community 94 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 95 - "CellFeature"
Cohesion: 0.15
Nodes (13): BattleMap, CellFeature, Bog, DeepWater, DenseWoods, Ford, Gate, HighGround (+5 more)

### Community 96 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), VictoryProgressRow, VICTORY_PATH_LABELS (+2 more)

### Community 97 - "NavalBattleInput"
Cohesion: 0.15
Nodes (13): NavalBattleInput, NavalEnvironment, CoastalFjord, OpenSea, NavalShipInput, NavalTactic, ArrowExchange, GrappleAndBoard (+5 more)

### Community 99 - "turnReportLines.ts"
Cohesion: 0.18
Nodes (14): RESOURCES, flat, buildProvisionLines(), buildTurnReportLines(), buildVoyageLines(), formatRenownGain(), formatStarvationCountdown(), LOCAL_ONLY_KINDS (+6 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 102 - "applyCommand"
Cohesion: 0.07
Nodes (29): applyCommand(), renownSourceOf(), WINTER_CONSTANTS, advance(), apply(), capitalOf(), newState(), patchCapital() (+21 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "BroadcastChannelLike"
Cohesion: 0.24
Nodes (4): close(), FakeBroadcastBus, FakeBroadcastChannel, postMessage()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "GameCommand"
Cohesion: 0.08
Nodes (18): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+10 more)

### Community 107 - ".acceptManualOffer"
Cohesion: 0.14
Nodes (12): isValidPublicKeyJwk(), sanitizeRoomCode(), canonicalizeManualSdpBytes(), canonicalizeSignalBytes(), encodeBase64Json(), encodeBytesBase64(), hasWebCryptoSubtle(), RTCPeerConnectionLike (+4 more)

### Community 108 - "SettlementDrawer.tsx"
Cohesion: 0.05
Nodes (63): CONSTRUCTION_TRACKS, formatSigned(), SettlementDrawer(), TRACK_LABEL, SettlementTabs(), TopBandProps, monthInSeasonFor(), seasonalShare() (+55 more)

### Community 109 - "villages.spec.ts"
Cohesion: 0.23
Nodes (9): FOUNDING_CONSTANTS, tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), listVillages(), marchHirdNextToNearestVillage() (+1 more)

### Community 110 - "winter.ts"
Cohesion: 0.20
Nodes (14): MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster() (+6 more)

### Community 111 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 112 - "CombatRegimentInput"
Cohesion: 0.25
Nodes (8): BoardPoint, CombatRegimentInput, GroupOrder, Flank, FocusRanged, Hold, Skirmish, LandBattleInput

### Community 113 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 114 - "settlementOverlay.ts"
Cohesion: 0.08
Nodes (40): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, MOVE_STEP_MS (+32 more)

### Community 115 - "r9-ui.spec.ts"
Cohesion: 0.53
Nodes (4): expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 117 - "m17-truce.test.ts"
Cohesion: 0.21
Nodes (8): axialOf(), mirrorAxial(), offsetOf(), game(), map, offered(), patch(), sink

### Community 118 - "UnitReaction"
Cohesion: 0.29
Nodes (7): UnitReaction, AmbushWait, ChargeInReach, EngageNearest, HoldGround, PressTarget, RetreatOnContact

### Community 119 - "m8-procedural-gen.test.ts"
Cohesion: 0.24
Nodes (9): MAP_CLIMATES, MapClimate, MapSizePreset, ProceduralMapConfig, TsMapGenerator, serializeMapJson(), IMapGenerator, SEED_MATRIX (+1 more)

### Community 120 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 121 - "SeasonKind"
Cohesion: 0.40
Nodes (5): SeasonKind, Autumn, Spring, Summer, Winter

### Community 122 - "deployMemory.ts"
Cohesion: 0.23
Nodes (7): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike, inDeployZone(), isAmbushing()

### Community 123 - "HexGridMode"
Cohesion: 0.13
Nodes (5): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneOptions

### Community 124 - "order-queue.test.ts"
Cohesion: 0.10
Nodes (13): HIDDEN, initial(), map, march, seenBy(), withEnemyAt(), withHoldAt(), applySeenCommand() (+5 more)

### Community 125 - "m21-battle-board.test.ts"
Cohesion: 0.12
Nodes (18): visibleBoardUnits(), defaultGroupOrder(), BATTLE_DOCTRINES, CombatRegimentInput, GROUP_ORDERS, UnitFrame, LordArchetypeSpec, GarrisonPlan (+10 more)

### Community 126 - "BattleDoctrine"
Cohesion: 0.33
Nodes (6): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge

### Community 127 - "UnitAction"
Cohesion: 0.33
Nodes (6): UnitAction, Flee, Idle, Melee, Move, Shoot

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 129 - "build-wasm.mjs"
Cohesion: 0.29
Nodes (5): manifestPath, root, sizeKb, targets, wasmSrc

### Community 130 - "coords.ts"
Cohesion: 0.07
Nodes (40): RiverEdgeRef, buildLargeMap(), assertHexDirection(), compareAxial(), HEX_DIRECTIONS, HexDirection, hexDistanceCoords(), hexRing() (+32 more)

### Community 131 - "DistanceBand"
Cohesion: 0.40
Nodes (5): DistanceBand, Far, Melee, Mid, Skirmish

### Community 132 - "ArmyBar.tsx"
Cohesion: 0.14
Nodes (24): HOLD, TREASURY, WARBAND, ArmyBar(), ArmyBarProps, TIER_ROMAN, UnitCardTooltip(), UnitGlyph() (+16 more)

### Community 133 - "@playwright/test"
Cohesion: 0.15
Nodes (5): @playwright/test, openBandPanel(), startDefaultGame(), selectHird(), StartDebugWindow

### Community 134 - "FirstTurnGuide.tsx"
Cohesion: 0.27
Nodes (11): start, factionHasMarched(), FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, firstTurnStep(), readDismissed() (+3 more)

### Community 135 - "m11-income-projection.test.ts"
Cohesion: 0.24
Nodes (8): minimapWarbandMarkers(), map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, isWarbandVisibleToFaction()

### Community 136 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 139 - ".verifyAndDispatchSignal"
Cohesion: 0.53
Nodes (3): canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), decodeBytesBase64()

### Community 140 - "HoldCard.tsx"
Cohesion: 0.50
Nodes (4): HoldCard(), HoldCardProps, SETTLEMENT_KIND_LABEL, garrisonStrength()

### Community 141 - "granary-overflow.test.ts"
Cohesion: 0.50
Nodes (4): base, map, siltedSettlement(), silverAfterMonth()

### Community 144 - "m12-icons.spec.ts"
Cohesion: 0.50
Nodes (3): BUTTONS, CAMERA, CHIPS

### Community 145 - "compareCommands"
Cohesion: 0.67
Nodes (3): commandPhase(), commandUnlockTier(), compareCommands()

## Knowledge Gaps
- **83 isolated node(s):** `Flank`, `FocusRanged`, `Hold`, `Skirmish`, `AmbushWait` (+78 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1161 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `createInitialState` to `minimap.ts`, `coords.ts`, `ArmyBar.tsx`, `terrainMath.ts`, `FirstTurnGuide.tsx`, `m11-income-projection.test.ts`, `m22-field-attack.test.ts`, `m6-religion-dilemmas.test.ts`, `siege.ts`, `DiplomacyModal.tsx`, `granary-overflow.test.ts`, `economy.ts`, `devServer.ts`, `protocol.ts`, `villageView.ts`, `m16-villages.test.ts`, `client/package.json`, `App`, `m23-art-style.test.ts`, `worldProps.ts`, `worker.ts`, `HexMap`, `mpController.ts`, `turnSync.ts`, `summaries.ts`, `isLandPassable`, `ArmyRecruitPanel.tsx`, `m8-maps-suite.test.ts`, `boardMap.ts`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `DilemmaModal.tsx`, `victory.ts`, `settlementOverlay.ts`, `HoldUpgradeCard.tsx`, `marchDestinations.ts`, `deployment.ts`, `BattleModal.tsx`, `package.json`, `m2-warbands-fow.test.ts`, `worldScene.ts`, `m10-expeditions.test.ts`, `FoundSettlementModal.tsx`, `r10-houses-recruit-queue.test.ts`, `webrtcMesh.ts`, `determinism.test.ts`, `m11b-victory-ui.test.ts`, `turnReportLines.ts`, `applyCommand`, `GameCommand`, `SettlementDrawer.tsx`, `m14-voyages.test.ts`, `m10-recruitment.test.ts`, `settlementOverlay.ts`, `m17-truce.test.ts`, `m8-procedural-gen.test.ts`, `turnReportHistory.ts`, `deployMemory.ts`, `order-queue.test.ts`, `m21-battle-board.test.ts`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **What connects `Flank`, `FocusRanged`, `Hold` to the rest of the system?**
  _83 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09659090909090909 - nodes in this community are weakly interconnected._
- **Why does `WebRtcMeshTransport` connect `WebRTC Mesh Transport` to `PeerId`, `.acceptManualOffer`, `mpController.ts`, `.verifyAndDispatchSignal`, `.connect`, `.handleIncomingRaw`, `webrtcMesh.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.018518518518518517 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `minimap.ts`, `coords.ts`, `reducer.ts`, `terrainMath.ts`, `m6-religion-dilemmas.test.ts`, `FirstTurnGuide.tsx`, `m11-income-projection.test.ts`, `m22-field-attack.test.ts`, `proceduralGen.ts`, `siege.ts`, `state/types.ts`, `economy.ts`, `granary-overflow.test.ts`, `P2PTurnSyncSession`, `m16-villages.test.ts`, `m23-art-style.test.ts`, `worldProps.ts`, `mpController.ts`, `turnSync.ts`, `diplomacy.ts`, `isLandPassable`, `botPlanner.ts`, `m8-maps-suite.test.ts`, `TopBand.tsx`, `m4-combat-siege.test.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `victory.ts`, `expeditions.ts`, `settlementOverlay.ts`, `helpers.ts`, `m2-warbands-fow.test.ts`, `createInitialState`, `worldScene.ts`, `m10-expeditions.test.ts`, `FoundSettlementModal.tsx`, `r10-houses-recruit-queue.test.ts`, `m11b-victory-ui.test.ts`, `applyCommand`, `GameCommand`, `SettlementDrawer.tsx`, `villages.spec.ts`, `m14-voyages.test.ts`, `m10-recruitment.test.ts`, `settlementOverlay.ts`, `m17-truce.test.ts`, `m8-procedural-gen.test.ts`, `order-queue.test.ts`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `reducer.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06034801925212884 - nodes in this community are weakly interconnected._