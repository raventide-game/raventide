# Graph Report - raventide  (2026-12-27)

## Corpus Check
- 361 files · ~752,855 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 4329 nodes · 14211 edges · 130 communities (117 shown, 13 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 333 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c2611c30`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ArmyBar.tsx
- SimRegiment
- App.tsx
- reducer.ts
- terrainMath.ts
- economy.ts
- m24-renderer-minor.test.ts
- WebRTC Mesh Transport
- BattleBoard.tsx
- proceduralGen.ts
- m4-combat-siege.test.ts
- DiplomacyModal.tsx
- m10-expeditions.test.ts
- ProgressionModal.tsx
- minimap.ts
- P2PTurnSyncSession
- botPlanner.ts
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
- registry.ts
- deployMemory.ts
- types.rs
- m16-villages.test.ts
- client/package.json
- mpController.ts
- compilerOptions
- MultiplayerController
- tsconfig.typecheck.json
- node-env.d.ts
- WarbandRendererBundle
- client/package.json
- expeditions.ts
- tsconfig.test.json
- CI Build Workflow
- WebRTC Test Doubles
- turnReportLines.ts
- turnSync.ts
- worldProps.ts
- m6-religion-dilemmas.test.ts
- RelaySocket
- RegimentArchetype
- warbands.ts
- hexNeighbors
- combat-map.test.ts
- HexMap
- Xoshiro PRNG Rust
- Shared TypeScript Config
- warbandLayout.ts
- boardMap.ts
- MapEditorModal.tsx
- TopBand.tsx
- summaries.ts
- relay/package.json
- Engine Package Config
- Node Test Environment Types
- m10-undo.test.ts
- GameSetupScreen.tsx
- mpController.ts
- index.ts
- SettlementDrawer.tsx
- turnReportHistory.ts
- m14-voyages.test.ts
- visibility.ts
- compilerOptions
- m10-recruitment.test.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- AxialCoord
- package.json
- scripts
- r10-houses-recruit-queue.test.ts
- m12-settlement-overlay.test.ts
- isValidGameState
- BotWorkerClient
- computeSettlementCapacity
- scaledMap.ts
- worldScene.ts
- relay/tsconfig.json
- .processStateHashAck
- MovementMode
- m8-maps-suite.test.ts
- isValidCovertReport
- cell
- webrtcMesh.ts
- simWasmBridge.ts
- CellFeature
- m11-income-projection.test.ts
- NavalBattleInput
- check-relay.mjs
- m17-content.test.ts
- worker.ts
- FakeWebSocket
- VillageActions.tsx
- terrainPatterns.ts
- m17-truce.test.ts
- mod.rs
- vitest
- .acceptManualOffer
- experience.ts
- .computeLocalTurnResolution
- m14-seat-symmetry.test.ts
- worker.test.ts
- CombatRegimentInput
- warbandRenderer.ts
- FakeElement
- UnitReaction
- SettlementOverlayBundle
- SeasonKind
- m23-art-style.test.ts
- BattleDoctrine
- UnitAction
- MoveMode
- coords.ts
- DistanceBand
- helpers.ts
- local_elev_advantage

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 145 edges
2. `vitest` - 132 edges
3. `createInitialState()` - 129 edges
4. `GameState` - 118 edges
5. `applyTurnBatch()` - 115 edges
6. `App()` - 96 edges
7. `P2PTurnSyncSession` - 93 edges
8. `executeCommandInPlace()` - 92 edges
9. `AxialCoord` - 81 edges
10. `FactionId` - 80 edges

## Surprising Connections (you probably didn't know these)
- `stageRefugeeSave()` --calls--> `createInitialState()`  [EXTRACTED]
  tests/e2e/r7-dilemma.spec.ts → packages/engine/src/state/reducer.ts
- `villageApproachTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts
- `foundingSiteAwayFrom()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/villages.spec.ts → packages/engine/src/hex/coords.ts

## Import Cycles
- None detected.

## Communities (130 total, 13 thin omitted)

### Community 0 - "ArmyBar.tsx"
Cohesion: 0.04
Nodes (23): HOLD, TREASURY, WARBAND, HOLD, makeWarband(), renderBar(), renderPanel(), ArmyBar() (+15 more)

### Community 1 - "SimRegiment"
Cohesion: 0.20
Nodes (29): active_nav_goal(), advance_waypoints(), apply_casualties_and_morale(), cheb(), effective_range(), euclid2(), facing_target(), front_distance_cells() (+21 more)

### Community 2 - "App.tsx"
Cohesion: 0.02
Nodes (50): App(), CameraReadout(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+42 more)

### Community 3 - "reducer.ts"
Cohesion: 0.05
Nodes (108): sortedLandNeighbors(), withDefaultOrders(), hashString32(), hexDistance(), isLandPassable(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt() (+100 more)

### Community 4 - "terrainMath.ts"
Cohesion: 0.09
Nodes (35): AxialBounds, BiomeSample, catmullRom1D(), computeRiverEdgePolylines(), createTerrainField(), cycleHexGridMode(), EDGE_COS0, EDGE_COS1 (+27 more)

### Community 5 - "economy.ts"
Cohesion: 0.04
Nodes (131): computeFactionDiplomacyTradeBonusPct(), applyCompletedBuilding(), assertSafeInt(), assertThrallCount(), computeArmyRecruitCost(), computeEffectiveFeastCooldown(), computeEffectiveFeastRewards(), computeEffectiveFreeThrallsRenown() (+123 more)

### Community 6 - "m24-renderer-minor.test.ts"
Cohesion: 0.11
Nodes (17): HUT_OFFSETS, Piece, PieceMesh, VillageMarkersBundle, coordOf(), field, hall(), hexMap (+9 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.11
Nodes (5): PeerTransportEvents, isValidRelayUrl(), relayRoomUrl(), serializeDescription(), WebRtcMeshTransport

### Community 8 - "BattleBoard.tsx"
Cohesion: 0.14
Nodes (29): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardInteractionMode, BoardMarker, describeUnit(), nearestEnemy(), cellHash() (+21 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.10
Nodes (46): isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS, computeCoastDistance() (+38 more)

### Community 10 - "m4-combat-siege.test.ts"
Cohesion: 0.18
Nodes (13): after, before, buildProvisionLines(), monthInSeasonFor(), seasonIndexForMonth(), SEASONS, computeSiegeStarvationTurns(), computeSiegeSurvivalTurns() (+5 more)

### Community 11 - "DiplomacyModal.tsx"
Cohesion: 0.10
Nodes (14): covertTargetHolds(), DIPLOMACY_TABS, DiplomacyModal(), DiplomacyModalProps, DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarInlineNote(), getDeclareWarTooltip() (+6 more)

### Community 12 - "m10-expeditions.test.ts"
Cohesion: 0.15
Nodes (16): EXPEDITION_RANGE_BY_SHIP, nextExpeditionShipClass(), WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup() (+8 more)

### Community 13 - "ProgressionModal.tsx"
Cohesion: 0.05
Nodes (19): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, fallbackNodeBox(), fanFractions(), getNodeIcon(), GraphEdge (+11 more)

### Community 14 - "minimap.ts"
Cohesion: 0.07
Nodes (34): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapBundle, MinimapExtent, MinimapMarker (+26 more)

### Community 15 - "P2PTurnSyncSession"
Cohesion: 0.12
Nodes (13): attestationQuorum(), buildStepResult(), computeSlotsHash(), computeTurnCommitHash(), computeTurnRoster(), electCoordinator(), electCoordinatorExcluding(), majorityOf() (+5 more)

### Community 16 - "botPlanner.ts"
Cohesion: 0.05
Nodes (79): HoldUpgradeCardProps, RecruitLordPanelProps, SummaryView, BatchShadow, BOT_PERSONALITY_SPECS, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION (+71 more)

### Community 17 - "land.rs"
Cohesion: 0.06
Nodes (70): allocate_capped_kills(), ambush_flags(), AMBUSH_MELEE_TRIGGER, AMBUSH_RANGED_TRIGGER, ambush_stance_triggers_in_light_forest_and_hills(), at(), ATK_ZONE_MAX_X, band_from_distance() (+62 more)

### Community 18 - "WASM Memory ABI"
Cohesion: 0.10
Nodes (27): alloc_and_dealloc_handle_invalid_layouts_and_null_safely(), alloc_bytes(), alloc_frame(), alloc_framed_ok(), dealloc_bytes(), FRAME_HEADER_LEN, pack_and_free_frame(), pack_frame() (+19 more)

### Community 19 - "Naval Battle Simulation"
Cohesion: 0.13
Nodes (22): active_ship_indices(), avg_hull_bp(), band_from_dist(), BP, crew_zero_hull_positive_marks_derelict_and_active_avg_hull_is_zero(), drakkar_ram_and_board_defeats_knarr_transport_deterministically(), duplicate_ship_ids_are_rejected(), fast_karve_arrow_exchange_does_not_pull_itself_into_slow_knarr_melee() (+14 more)

### Community 20 - "devServer.ts"
Cohesion: 0.12
Nodes (24): closePeer(), concat(), createRelayServer(), drain(), handleFrame(), handleUpgrade(), header(), leave() (+16 more)

### Community 21 - "protocol.ts"
Cohesion: 0.15
Nodes (16): ALLOWED_ORIGINS, checkSignalFrame(), consumeRateBudget(), createRateLimiter(), FORBIDDEN_PEER_IDS, FrameRejection, isRecord(), isValidPeerId() (+8 more)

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
Nodes (30): BattleMapSpec, BOARD_CELLS, BOARD_H, BOARD_W, CACHE_CAP, cell_blocks_los(), cell_idx(), cell_passable() (+22 more)

### Community 26 - "TerrainKind"
Cohesion: 0.11
Nodes (20): compute_melee_kills(), compute_ranged_kills(), flank_order_does_not_stack_bonus_while_braced_in_hold_ground(), gear_tier_mult_bp(), is_seafarer(), routed_anti_large_unit_does_not_damp_wedge_charge(), shieldmaidens_and_valkyrie_guard_damp_wedge_charge_like_spearmen(), terrain_defense_pct() (+12 more)

### Community 27 - "registry.ts"
Cohesion: 0.11
Nodes (15): NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_ROWS, BUILTIN_MAPS, MAX_MAP_JSON_BYTES, utf8Encoder, RIVERS_OF_THE_RUS_ROWS, TWIN_FJORDS_ROWS (+7 more)

### Community 28 - "deployMemory.ts"
Cohesion: 0.15
Nodes (5): read(), recallDeployment(), rememberDeployment(), Remembered, StoreLike

### Community 29 - "types.rs"
Cohesion: 0.18
Nodes (10): BattleWinner, Attacker, Defender, Draw, LandBattleResult, NavalBattleResult, NavalShipOutcome, RegimentOutcome (+2 more)

### Community 30 - "m16-villages.test.ts"
Cohesion: 0.02
Nodes (35): HIDDEN, initial(), map, march, withEnemyAt(), withHoldAt(), FakeWorker, map (+27 more)

### Community 31 - "client/package.json"
Cohesion: 0.07
Nodes (46): AudioSettings, AudioStorage, browserAudioStorage, createAudioSettingsStore(), parseAudioSettings(), AudioLike, createMusicPlayer(), createElement() (+38 more)

### Community 32 - "mpController.ts"
Cohesion: 0.06
Nodes (20): FORBIDDEN_NAMES, JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot, MultiplayerControllerOptions, textDecoder, textEncoder (+12 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "MultiplayerController"
Cohesion: 0.13
Nodes (6): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), MultiplayerController, sanitizePlayerName(), generateRoomCode(), IPeerTransport

### Community 35 - "tsconfig.typecheck.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, exclude, extends, include, ../../tsconfig.base.json

### Community 36 - "node-env.d.ts"
Cohesion: 0.11
Nodes (7): Hash, IncomingMessage, node:crypto, node:http, Server, ServerResponse, Socket

### Community 38 - "client/package.json"
Cohesion: 0.09
Nodes (27): dependencies, @raventide/engine@*, react@^19.0.0, react-dom@^19.0.0, three@^0.175.0, devDependencies, @types/react@^19.0.10, @types/react-dom@^19.0.4 (+19 more)

### Community 39 - "expeditions.ts"
Cohesion: 0.04
Nodes (110): seenBy(), createBotTurnRng(), hasUnchartedSea(), computeFactionVisibility(), SplitMix64, Xoshiro128StarStar, UnlockedShipClass, applyPillageLoot() (+102 more)

### Community 40 - "tsconfig.test.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, noEmit, extends, include, ./tsconfig.base.json

### Community 41 - "CI Build Workflow"
Cohesion: 0.05
Nodes (43): if, needs, runs-on, steps, runs-on, steps, concurrency, cancel-in-progress (+35 more)

### Community 42 - "WebRTC Test Doubles"
Cohesion: 0.11
Nodes (5): RTCDataChannelLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "turnReportLines.ts"
Cohesion: 0.04
Nodes (41): RESOURCES, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), DilemmaModalProps, EffectChip, formatEffectChips() (+33 more)

### Community 44 - "turnSync.ts"
Cohesion: 0.04
Nodes (87): canonicalStringify(), canonicalStringifyInternal(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex(), utf8Encoder (+79 more)

### Community 45 - "worldProps.ts"
Cohesion: 0.10
Nodes (23): mergeSimpleGeometries(), hashCoords(), HEX_RADIUS, TerrainPatternSet, buildGrassTuft(), buildLonghouseRoofs(), buildLonghouseWalls(), buildLongshipHull() (+15 more)

### Community 46 - "m6-religion-dilemmas.test.ts"
Cohesion: 0.05
Nodes (61): buildNextHint(), DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById, DilemmaCategory, DilemmaEffectBundle (+53 more)

### Community 47 - "RelaySocket"
Cohesion: 0.19
Nodes (4): FakeState, RelaySocket, RelayState, RoomRelay

### Community 48 - "RegimentArchetype"
Cohesion: 0.11
Nodes (19): archetype_stats(), ArchetypeStats, axemen_and_ship_crews_have_distinct_combat_archetypes(), RegimentArchetype, Archers, Axemen, Berserkers, DrakkarMarines (+11 more)

### Community 49 - "warbands.ts"
Cohesion: 0.04
Nodes (61): describeRecruitGear(), RecruitGearSummary, BOARD_UNIT_STATS, defaultGroupOrder(), BUILDING_KINDS, BUILDING_SPECS, computeRegimentCombatRating(), Commander (+53 more)

### Community 50 - "hexNeighbors"
Cohesion: 0.11
Nodes (26): hexNeighbors(), MAX_REGIMENTS_PER_WARBAND, hird(), baseState(), besiegedState(), duel(), map, openPair() (+18 more)

### Community 51 - "combat-map.test.ts"
Cohesion: 0.18
Nodes (10): BOARD_H, BOARD_W, BattleMapSpec, CombatTerrainKind, ALL_TERRAINS, engineRoot, hasPassablePath(), landInput() (+2 more)

### Community 52 - "HexMap"
Cohesion: 0.06
Nodes (60): VillageActionsProps, BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner (+52 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "warbandLayout.ts"
Cohesion: 0.15
Nodes (17): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+9 more)

### Community 56 - "boardMap.ts"
Cohesion: 0.16
Nodes (20): CELL_FEATURE_INFO, CellFeatureInfo, cellIdx(), cellPassable(), describeCellFeature(), ensureConnectivity(), floodFromAttackerFront(), generateBattleMap() (+12 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.14
Nodes (38): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+30 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.06
Nodes (47): render(), TopBandProps, ZERO, ZERO_DELTAS, base, rowLabels(), ZERO, start (+39 more)

### Community 59 - "summaries.ts"
Cohesion: 0.07
Nodes (39): ConnectedHoverCard(), ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), hold (+31 more)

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
Nodes (22): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), undoLastCommand(), advance(), apply() (+14 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.07
Nodes (51): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), buildMatchConfig(), DEFAULT_PLAYER_NAME, defaultBotPersonality(), EXTRA_BOT_CLANS (+43 more)

### Community 65 - "mpController.ts"
Cohesion: 0.07
Nodes (28): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+20 more)

### Community 66 - "index.ts"
Cohesion: 0.03
Nodes (112): canAcceptProposalNow(), canProposeTreatyNow(), BattleWinner, CELL_FEATURES, DistanceBand, LandBattleInput, LandBattleResult, NAVAL_TACTICS (+104 more)

### Community 67 - "SettlementDrawer.tsx"
Cohesion: 0.04
Nodes (32): render(), settlement(), TREASURY, BUILDING_SYMBOL_KINDS, BuildingSymbol(), SYMBOL_PARTS, BUILDING_FLAVOUR, BuildingTile() (+24 more)

### Community 68 - "turnReportHistory.ts"
Cohesion: 0.35
Nodes (10): record(), TurnReport(), closeTurnReport(), EMPTY_TURN_REPORT_LOG, MAX_TURN_REPORTS, openLatestTurnReport(), recordTurnReport(), stepTurnReport() (+2 more)

### Community 69 - "m14-voyages.test.ts"
Cohesion: 0.21
Nodes (12): VOYAGE_DESTINATIONS, VOYAGE_PROVISIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold() (+4 more)

### Community 70 - "visibility.ts"
Cohesion: 0.23
Nodes (9): hexDistanceCoords(), hasLineOfSight(), isNudgedLineClear(), IVisibilityEngine, roundIntDiv(), TsVisibilityEngine, VisibilityLabel, VisibilityTier (+1 more)

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 73 - "deployment.ts"
Cohesion: 0.09
Nodes (38): ambushFlags(), ATK_ZONE_MAX_X, BoardSide, BoardUnitStats, DEF_ZONE_MIN_X, deployLandBattle(), inDeployZone(), isAmbushing() (+30 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.04
Nodes (31): plain, terrains, applyPlayerGearTier(), BattleModal(), BattleModalProps, buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS (+23 more)

### Community 77 - "AxialCoord"
Cohesion: 0.05
Nodes (6): HexGridMode, TerrainMeshBundle, WaterAndRiversBundle, WorldSceneCallbacks, WorldSceneHandle, WorldSceneOptions

### Community 78 - "package.json"
Cohesion: 0.18
Nodes (11): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, type (+3 more)

### Community 79 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, build:wasm, dev, test, test:e2e, test:rust, typecheck (+1 more)

### Community 80 - "r10-houses-recruit-queue.test.ts"
Cohesion: 0.16
Nodes (9): isScoutWarband(), advance(), cancel(), capitalOf(), map, newState(), patch(), recruit() (+1 more)

### Community 81 - "m12-settlement-overlay.test.ts"
Cohesion: 0.22
Nodes (6): center, centerIdx, elementFromPoint, field, hexMap, overlay()

### Community 82 - "isValidGameState"
Cohesion: 0.10
Nodes (56): compareAxial(), isFaith(), isRealmName(), hasOnlyAllowedKeys(), isNonEmptyString(), isPlainObject(), isSafeInt(), isValidCoord() (+48 more)

### Community 84 - "computeSettlementCapacity"
Cohesion: 0.19
Nodes (19): HallSymbol(), ChainArrow(), TierPips(), describeHallUnlocks(), HoldUpgradeCard(), getValidConstructionCost(), canAfford(), computeEffectiveBuildingCost() (+11 more)

### Community 85 - "scaledMap.ts"
Cohesion: 0.11
Nodes (21): DeterministicMinHeap, computeRoadSegments(), buildVertexGraph(), centerOf(), detailed(), distanceBetween(), indexOf(), mirrorEast() (+13 more)

### Community 86 - "worldScene.ts"
Cohesion: 0.08
Nodes (28): cameraDistanceLimits(), MENU_PAN_REACH, menuPanOffset(), MIN_CAMERA_DISTANCE, createRoads(), DIRT, LANES, RoadsBundle (+20 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - ".processStateHashAck"
Cohesion: 0.33
Nodes (6): P2PSecurityViolation, P2PWireMessage, StateHashAckMessage, TurnHashChainEntry, DecodedSaveFile, EncodeSaveOptions

### Community 89 - "MovementMode"
Cohesion: 0.28
Nodes (3): IPathfinder, MovementMode, reachable()

### Community 90 - "m8-maps-suite.test.ts"
Cohesion: 0.05
Nodes (24): TsPathfinder, NORTH_SEA_RIM_MAP, MAP_SIZE_PRESETS, listBuiltinMaps(), RIVERS_OF_THE_RUS_MAP, CustomThing, engineRoot, wasmPath (+16 more)

### Community 91 - "isValidCovertReport"
Cohesion: 0.60
Nodes (6): isNonEmptyString(), isPlainObject(), isSafeInt(), isValidCovertCooldown(), isValidCovertIntel(), isValidCovertReport()

### Community 92 - "cell"
Cohesion: 0.14
Nodes (22): a_rout_shakes_nearby_friends_only(), ambush_wait_respects_los_concealment_and_denies_bonus_when_exposed_under_fire(), cell(), charge_in_reach_does_not_abandon_waypoint_for_concealed_enemy(), deploy(), diagonal_melee_is_blocked_across_wall_corner(), flank_and_rear_attacks_hit_harder_than_frontal_ones(), flank_bonus() (+14 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (42): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+34 more)

### Community 94 - "simWasmBridge.ts"
Cohesion: 0.23
Nodes (8): MAX_HEADER_BYTES, MAX_PAYLOAD_BYTES, allocAndWrite(), callJsonCombatExport(), RawWasmExports, readFramedBytes(), utf8Decoder, utf8Encoder

### Community 95 - "CellFeature"
Cohesion: 0.15
Nodes (13): BattleMap, CellFeature, Bog, DeepWater, DenseWoods, Ford, Gate, HighGround (+5 more)

### Community 96 - "m11-income-projection.test.ts"
Cohesion: 0.24
Nodes (7): map, state, visibility, excludesTribute(), incomeProjectionState(), UNKNOWN_RIVAL_TREASURY, FactionVisibility

### Community 97 - "NavalBattleInput"
Cohesion: 0.15
Nodes (13): NavalBattleInput, NavalEnvironment, CoastalFjord, OpenSea, NavalShipInput, NavalTactic, ArrowExchange, GrappleAndBoard (+5 more)

### Community 99 - "m17-content.test.ts"
Cohesion: 0.17
Nodes (13): act(), advance(), beside(), capital(), COMMAND, firstMonth(), freeNeighbor(), inWinter() (+5 more)

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "VillageActions.tsx"
Cohesion: 0.09
Nodes (16): village, village, FoundSettlementModal(), FoundSettlementProps, SIZE_LABELS, ACTION_LABEL, ACTIONS, FoundSettlementControl() (+8 more)

### Community 103 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 104 - "m17-truce.test.ts"
Cohesion: 0.38
Nodes (6): PEACE_TRUCE_TURNS, game(), map, offered(), patch(), sink

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "vitest"
Cohesion: 0.04
Nodes (81): buildLargeMap(), map, stateWithWarbandOnVillage(), TWIN_FJORDS_MAP, formatCalendarLabel(), MONTHS_PER_YEAR, applyCommand(), applyTurnBatch() (+73 more)

### Community 108 - "experience.ts"
Cohesion: 0.07
Nodes (41): MONTH_PHASE_LABELS, seasonalShare(), computeMonthlyProduction(), computeResourceDeltas(), subtract(), ZERO, GAME_VERSION, SAVE_FORMAT_VERSION (+33 more)

### Community 110 - "m14-seat-symmetry.test.ts"
Cohesion: 0.47
Nodes (3): axialOf(), mirrorAxial(), offsetOf()

### Community 111 - "worker.test.ts"
Cohesion: 0.22
Nodes (4): MAX_PEERS_PER_ROOM, RATE_MAX_MESSAGES, FakeSocket, joinedRoom()

### Community 112 - "CombatRegimentInput"
Cohesion: 0.25
Nodes (8): BoardPoint, CombatRegimentInput, GroupOrder, Flank, FocusRanged, Hold, Skirmish, LandBattleInput

### Community 114 - "warbandRenderer.ts"
Cohesion: 0.14
Nodes (22): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+14 more)

### Community 118 - "UnitReaction"
Cohesion: 0.29
Nodes (7): UnitReaction, AmbushWait, ChargeInReach, EngageNearest, HoldGround, PressTarget, RetreatOnContact

### Community 121 - "SeasonKind"
Cohesion: 0.40
Nodes (5): SeasonKind, Autumn, Spring, Summer, Winter

### Community 122 - "m23-art-style.test.ts"
Cohesion: 0.11
Nodes (20): AtmosphereBundle, BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere() (+12 more)

### Community 126 - "BattleDoctrine"
Cohesion: 0.33
Nodes (6): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge

### Community 127 - "UnitAction"
Cohesion: 0.33
Nodes (6): UnitAction, Flee, Idle, Melee, Move, Shoot

### Community 128 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

### Community 130 - "coords.ts"
Cohesion: 0.07
Nodes (49): buildSyntheticMap(), assertHexDirection(), hasRiverOnEdge(), HEX_DIRECTIONS, HexDirection, hexRing(), MAX_ABS_COORD, setRiverOnEdge() (+41 more)

### Community 131 - "DistanceBand"
Cohesion: 0.40
Nodes (5): DistanceBand, Far, Melee, Mid, Skirmish

### Community 133 - "helpers.ts"
Cohesion: 0.04
Nodes (55): encodeSaveFile(), loadSimWasm(), @playwright/test, expectFogged(), marchHirdTo(), addLoopbackIceTwins(), DEFAULT_GAME_SEED, NORTH_SEA_RIM_LABEL (+47 more)

### Community 147 - "local_elev_advantage"
Cohesion: 0.67
Nodes (3): cell_base_elev(), local_elev_advantage(), cell_elevation()

## Knowledge Gaps
- **83 isolated node(s):** `Flank`, `FocusRanged`, `Hold`, `Skirmish`, `AmbushWait` (+78 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1309 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `ArmyBar.tsx`, `App.tsx`, `coords.ts`, `terrainMath.ts`, `economy.ts`, `m24-renderer-minor.test.ts`, `m4-combat-siege.test.ts`, `DiplomacyModal.tsx`, `m10-expeditions.test.ts`, `minimap.ts`, `botPlanner.ts`, `devServer.ts`, `registry.ts`, `deployMemory.ts`, `m16-villages.test.ts`, `client/package.json`, `mpController.ts`, `turnReportLines.ts`, `turnSync.ts`, `worldProps.ts`, `m6-religion-dilemmas.test.ts`, `warbands.ts`, `hexNeighbors`, `combat-map.test.ts`, `HexMap`, `warbandLayout.ts`, `boardMap.ts`, `TopBand.tsx`, `summaries.ts`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `mpController.ts`, `SettlementDrawer.tsx`, `turnReportHistory.ts`, `m14-voyages.test.ts`, `m10-recruitment.test.ts`, `deployment.ts`, `BattleModal.tsx`, `package.json`, `r10-houses-recruit-queue.test.ts`, `m12-settlement-overlay.test.ts`, `computeSettlementCapacity`, `worldScene.ts`, `m8-maps-suite.test.ts`, `m11-income-projection.test.ts`, `m17-content.test.ts`, `VillageActions.tsx`, `m17-truce.test.ts`, `experience.ts`, `m14-seat-symmetry.test.ts`, `worker.test.ts`, `warbandRenderer.ts`, `m23-art-style.test.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `Flank`, `FocusRanged`, `Hold` to the rest of the system?**
  _83 weakly-connected nodes found - possible missing edges._
- **Should `ArmyBar.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0379746835443038 - nodes in this community are weakly interconnected._
- **Why does `isWaterTerrain()` connect `proceduralGen.ts` to `coords.ts`, `index.ts`, `reducer.ts`, `m14-voyages.test.ts`, `helpers.ts`, `expeditions.ts`, `m10-expeditions.test.ts`, `botPlanner.ts`, `warbands.ts`, `HexMap`, `scaledMap.ts`, `MapEditorModal.tsx`, `m8-maps-suite.test.ts`, `m10-undo.test.ts`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.024259113558877523 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `HexMap` to `coords.ts`, `reducer.ts`, `terrainMath.ts`, `economy.ts`, `helpers.ts`, `proceduralGen.ts`, `m4-combat-siege.test.ts`, `m10-expeditions.test.ts`, `minimap.ts`, `P2PTurnSyncSession`, `botPlanner.ts`, `registry.ts`, `m16-villages.test.ts`, `expeditions.ts`, `turnSync.ts`, `worldProps.ts`, `m6-religion-dilemmas.test.ts`, `warbands.ts`, `hexNeighbors`, `TopBand.tsx`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `index.ts`, `m14-voyages.test.ts`, `visibility.ts`, `m10-recruitment.test.ts`, `r10-houses-recruit-queue.test.ts`, `m12-settlement-overlay.test.ts`, `scaledMap.ts`, `worldScene.ts`, `MovementMode`, `m8-maps-suite.test.ts`, `m11-income-projection.test.ts`, `m17-content.test.ts`, `m17-truce.test.ts`, `vitest`, `experience.ts`, `.computeLocalTurnResolution`, `m14-seat-symmetry.test.ts`, `warbandRenderer.ts`, `m23-art-style.test.ts`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `reducer.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.045024064586244375 - nodes in this community are weakly interconnected._