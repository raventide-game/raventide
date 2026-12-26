# Graph Report - raventide  (2026-12-26)

## Corpus Check
- 317 files · ~682,826 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .ico 1, .css 1)

## Summary
- 3464 nodes · 12163 edges · 122 communities (113 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 301 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2fe27698`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- minimap.ts
- SimRegiment
- turnReportLines.ts
- board.ts
- worldScene.ts
- createInitialState
- createWarbandRenderer
- WebRTC Mesh Transport
- m10-expeditions.test.ts
- proceduralGen.ts
- classicTwinFjords.ts
- villages.ts
- religion.ts
- progression.ts
- P2PTurnSyncSession
- helpers.ts
- terrainMath.ts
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
- m10-recruitment.test.ts
- client/package.json
- App.tsx
- compilerOptions
- worldScene.ts
- tsconfig.typecheck.json
- node-env.d.ts
- worldProps.ts
- client/package.json
- worker.ts
- tsconfig.test.json
- CI Build Workflow
- WebRTC Test Doubles
- AxialCoord
- winter.ts
- PeerId
- terrainPatterns.ts
- AxialCoord
- battleView.ts
- reducer.ts
- GameState
- hexNeighbors
- economy.ts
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
- vitest
- FakeElement
- BotWorkerClient
- PeerId
- compilerOptions
- webrtcMesh.test.ts
- deployment.ts
- Sim WASM Crate
- BattleModal.tsx
- m5-progression-xp.test.ts
- package.json
- deployMemory.ts
- expeditions.ts
- applyTurnBatch
- BattleBoard.tsx
- .acceptManualOffer
- saveCodec.ts
- hexDistance
- m14-voyages.test.ts
- relay/tsconfig.json
- openBandPanel
- m11b-victory-ui.test.ts
- villageView.ts
- marchDestinations.ts
- turnSync.ts
- webrtcMesh.ts
- mpController.ts
- botPlanner.ts
- reducer.ts
- m12.spec.ts
- check-relay.mjs
- KnownSite
- worker.ts
- FakeWebSocket
- coords.ts
- m14-unit-unlocks.test.ts
- saveStorage.ts
- mod.rs
- UnitSummary.tsx
- m12-settlement-overlay.test.ts
- m16-villages.test.ts
- warbandRenderer.ts
- determinism.test.ts
- state/types.ts
- m12-roads.test.ts
- AtmosphereBundle
- m18-pacing.test.ts
- m12-roads.spec.ts
- keyboard-map.spec.ts
- m9-p2p-sync.test.ts
- m13.spec.ts
- @playwright/test
- r8-ui.spec.ts
- MoveMode

## God Nodes (most connected - your core abstractions)
1. `HexMap` - 154 edges
2. `App()` - 140 edges
3. `createInitialState()` - 129 edges
4. `GameState` - 125 edges
5. `vitest` - 115 edges
6. `applyTurnBatch()` - 114 edges
7. `AxialCoord` - 99 edges
8. `P2PTurnSyncSession` - 97 edges
9. `FactionId` - 94 edges
10. `TWIN_FJORDS_MAP` - 79 edges

## Surprising Connections (you probably didn't know these)
- `findRoadTile()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/m12-roads.spec.ts → packages/engine/src/hex/coords.ts
- `TWIN_FJORDS_SHROUD_TILE` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `nearestVillage()` --calls--> `hexDistance()`  [EXTRACTED]
  tests/e2e/r7-villages-touch.spec.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `hexNeighbors()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/coords.ts
- `villageApproachTile()` --calls--> `isWaterTerrain()`  [EXTRACTED]
  tests/e2e/helpers.ts → packages/engine/src/hex/terrain.ts

## Import Cycles
- None detected.

## Communities (122 total, 9 thin omitted)

### Community 0 - "minimap.ts"
Cohesion: 0.11
Nodes (27): createMinimap(), cssColour(), layout(), MINIMAP_PIXELS, MINIMAP_WARBANDS_EVENT, MinimapExtent, MinimapMarker, minimapTileOwners() (+19 more)

### Community 1 - "SimRegiment"
Cohesion: 0.23
Nodes (20): apply_casualties_and_morale(), cell(), cheb(), deploy(), euclid2(), front_distance_cells(), move_to(), move_unit() (+12 more)

### Community 2 - "turnReportLines.ts"
Cohesion: 0.12
Nodes (23): RESOURCES, renderDilemma(), flat, CATEGORY_LABELS, DilemmaModal(), EffectChip, formatEffectChips(), SIGNED_EFFECT_METRICS (+15 more)

### Community 3 - "board.ts"
Cohesion: 0.18
Nodes (16): recallDeployment(), ambushFlags(), BoardUnitStats, deployLandBattle(), HIRD, inDeployZone(), isAmbushing(), ROW_ORDER (+8 more)

### Community 4 - "worldScene.ts"
Cohesion: 0.08
Nodes (18): cameraDistanceLimits(), catmullRom1D(), computeRiverEdgePolylines(), HexGridMode, TerrainField, createTerrainMesh(), FOG_OF_WAR_GLSL, FOG_WOBBLE (+10 more)

### Community 5 - "createInitialState"
Cohesion: 0.09
Nodes (25): createInitialState(), makeStartingRegiment(), resolveMap(), declaresWarOnTurn(), map, game(), map, map (+17 more)

### Community 6 - "createWarbandRenderer"
Cohesion: 0.16
Nodes (15): MOVE_STEP_MS, pathAnimationDurationMs(), PathSample, samplePath(), trimPathToDestination(), FIGURE_KIND, FigureKind, figuresForRegiment() (+7 more)

### Community 7 - "WebRTC Mesh Transport"
Cohesion: 0.15
Nodes (3): serializeDescription(), serializeIceCandidate(), WebRtcMeshTransport

### Community 8 - "m10-expeditions.test.ts"
Cohesion: 0.16
Nodes (15): EXPEDITION_RANGE_BY_SHIP, WarbandExpedition, bjornStrength(), coastalSettlementOf(), patchSettlement(), patchWarband(), raidSetup(), resolveTurn() (+7 more)

### Community 9 - "proceduralGen.ts"
Cohesion: 0.07
Nodes (63): hexDistanceCoords(), isWaterTerrain(), addSymmetricRiverEdge(), balanceStartNeighborhoods(), carveCorridorToComponent(), classifyWater(), clearRiverEdgesOnTile(), CLIMATE_LABELS (+55 more)

### Community 10 - "classicTwinFjords.ts"
Cohesion: 0.13
Nodes (17): buildSyntheticMap(), assertHexDirection(), setRiverOnEdge(), TerrainSpec, TerrainType, MutableGrid, ElevationTier, buildTwinFjordsMap() (+9 more)

### Community 11 - "villages.ts"
Cohesion: 0.10
Nodes (34): map, stateWithWarbandOnVillage(), SplitMix64, createStartingSettlement(), applyRegimentLosses(), coastal(), collectTribute(), countMen() (+26 more)

### Community 12 - "religion.ts"
Cohesion: 0.07
Nodes (41): DIPLOMACY_TABS, DiplomacyModal(), DiplomacyTab, getBreakTreatyTooltip(), getDeclareWarTooltip(), hasAnyVassals(), hasExistingOverlord(), PEACE_PROPOSAL_BUTTONS (+33 more)

### Community 13 - "progression.ts"
Cohesion: 0.06
Nodes (87): BRANCH_ICONS, CATEGORY_TABS, EDGE_Z_ORDER, EdgeState, GraphEdge, nodePos(), NormalizedNode, ProgressionModal() (+79 more)

### Community 14 - "P2PTurnSyncSession"
Cohesion: 0.13
Nodes (10): attestationQuorum(), computeSlotsHash(), computeTurnRoster(), isSafeInt(), majorityOf(), P2PTurnSyncSession, P2PWireMessage, PeerSlot (+2 more)

### Community 15 - "helpers.ts"
Cohesion: 0.18
Nodes (11): DEFAULT_GAME_SEED, mapLabel(), NORTH_SEA_RIM_LABEL, openBandMenu(), openBandSettings(), openNewGameFromBand(), returnToMainMenuFromBand(), RIVERS_OF_THE_RUS_LABEL (+3 more)

### Community 16 - "terrainMath.ts"
Cohesion: 0.07
Nodes (38): createRoads(), DIRT, LANES, RoadsBundle, AxialBounds, BiomeSample, createTerrainField(), EDGE_COS0 (+30 more)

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
Cohesion: 0.15
Nodes (16): MAX_PEERS_PER_ROOM, ALLOWED_ORIGINS, checkSignalFrame(), consumeRateBudget(), createRateLimiter(), FORBIDDEN_PEER_IDS, FrameRejection, isRecord() (+8 more)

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
Cohesion: 0.22
Nodes (6): evaluateVictory(), winsByHolds(), ALL_ON, base, evaluate(), twinFjords

### Community 26 - "TerrainKind"
Cohesion: 0.09
Nodes (23): archetype_stats(), ArchetypeStats, compute_melee_kills(), compute_ranged_kills(), gear_tier_mult_bp(), terrain_defense_pct(), terrain_kite_factor_bp(), xp_rank_bonus_bp() (+15 more)

### Community 27 - "FirstTurnGuide.tsx"
Cohesion: 0.20
Nodes (14): FIRST_TURN_GUIDE_STORAGE_KEY, FirstTurnGuide(), FirstTurnGuideProps, FirstTurnStep, readDismissed(), shortGoal(), victoryGoal(), computeTooltipShift() (+6 more)

### Community 28 - "MapDefinition"
Cohesion: 0.08
Nodes (26): TERRAIN_TYPES, NORTHERN_EUROPE_MAP, NORTHERN_EUROPE_ROWS, NORTH_SEA_RIM_MAP, NORTH_SEA_RIM_ROWS, MAP_SIZE_PRESETS, BUILTIN_MAPS, MAX_MAP_JSON_BYTES (+18 more)

### Community 29 - "types.rs"
Cohesion: 0.05
Nodes (52): BattleDoctrine, FeignedRetreat, ForestAmbush, HitAndRun, ShieldWall, WedgeCharge, BattleWinner, Attacker (+44 more)

### Community 30 - "m10-recruitment.test.ts"
Cohesion: 0.21
Nodes (9): advance(), capitalOf(), EXPECTED_TRACKS, newState(), recruit(), start(), twinFjords, withSettlement() (+1 more)

### Community 31 - "client/package.json"
Cohesion: 0.10
Nodes (25): AudioLike, createMusicPlayer(), createElement(), loadTrack(), musicPlayer, MusicPlayerDeps, START_EVENTS, CC0 (+17 more)

### Community 32 - "App.tsx"
Cohesion: 0.06
Nodes (64): App(), initWasm(), CHRISTIAN_ARRIVAL_OPTION_BY_FAITH, countRiverEdges(), EMPTY_MP_SNAPSHOT, formatMoveCost(), formatMovementModeLabel(), formatVisibility() (+56 more)

### Community 33 - "compilerOptions"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, lib, noEmit, paths, extends, include, ../../tsconfig.base.json (+1 more)

### Community 34 - "worldScene.ts"
Cohesion: 0.09
Nodes (37): BIRD_ALTITUDE, BIRD_WING_SPAN, birdFade(), birdFlight(), buildBirdGeometry(), buildSnowGeometry(), createAtmosphere(), hash01() (+29 more)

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
Cohesion: 0.12
Nodes (7): RATE_MAX_MESSAGES, FakeSocket, FakeState, joinedRoom(), RelaySocket, RelayState, RoomRelay

### Community 40 - "tsconfig.test.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, noEmit, extends, include, ./tsconfig.base.json

### Community 41 - "CI Build Workflow"
Cohesion: 0.05
Nodes (43): if, needs, runs-on, steps, runs-on, steps, concurrency, cancel-in-progress (+35 more)

### Community 42 - "WebRTC Test Doubles"
Cohesion: 0.09
Nodes (5): RTCDataChannelLike, FakeRTCDataChannel, FakeRtcNetwork, FakeRTCPeerConnection, onmessage()

### Community 43 - "AxialCoord"
Cohesion: 0.07
Nodes (11): Window, WarbandRendererBundle, WorldSceneHandle, MarchTurnPlan, AxialCoord, PathResult, ReachableTile, FactionVisibility (+3 more)

### Community 44 - "winter.ts"
Cohesion: 0.18
Nodes (15): MONTH_PHASE_LABELS, MONTHS_PER_SEASON, MONTHS_PER_YEAR, seasonIndexForMonth(), announceWinter(), applyWinterDisaster(), AUTUMN_START_MONTH, getWinterDisaster() (+7 more)

### Community 45 - "PeerId"
Cohesion: 0.18
Nodes (8): buildStepResult(), computeTurnCommitHash(), electCoordinator(), isValidPeerId(), validateMpRevealCommands(), P2PStepResult, PeerId, TurnRevealMessage

### Community 46 - "terrainPatterns.ts"
Cohesion: 0.55
Nodes (12): buildCliffStrataPattern(), buildEarthCoastPattern(), buildHighlandPattern(), buildMacroWashPattern(), buildMeadowPattern(), buildToonGradientTexture(), buildWoodlandPattern(), createSeamlessCanvas() (+4 more)

### Community 47 - "AxialCoord"
Cohesion: 0.07
Nodes (47): axialEquals(), HexDirection, hexRing(), IPathfinder, MAX_PATH_COST, TsPathfinder, computeStepCost(), ELEVATION_CLIMB_COST (+39 more)

### Community 48 - "battleView.ts"
Cohesion: 0.16
Nodes (16): plain, terrains, battleHeadline(), concealHidden(), frontLines(), lineGap(), OutcomePreview, SceneryContext (+8 more)

### Community 49 - "reducer.ts"
Cohesion: 0.06
Nodes (74): DiplomacyModalProps, BatchConflictTracker, CovertMissionKind, DelayedEffectSpec, DILEMMA_BY_ID, DILEMMA_CATALOG, DILEMMA_CATEGORIES, _dilemmaById (+66 more)

### Community 50 - "GameState"
Cohesion: 0.07
Nodes (37): BotWorkerRequest, BotWorkerResponse, BotWorkerScope, builtinMapCache, customMapCache, getOrBuildMap(), planner, workerScope (+29 more)

### Community 51 - "hexNeighbors"
Cohesion: 0.16
Nodes (16): hexNeighbors(), hird(), baseState(), besiegedState(), duel(), map, openPair(), siegeState() (+8 more)

### Community 52 - "economy.ts"
Cohesion: 0.04
Nodes (101): ENEMY_TOWN, ENEMY_VIEW, OWN_TOWN, OWN_VIEW, regiment(), warband(), render(), settlement() (+93 more)

### Community 53 - "Xoshiro PRNG Rust"
Cohesion: 0.24
Nodes (5): deterministic_sequence_for_same_seed(), different_seeds_diverge(), SplitMix64, state_roundtrip_matches(), Xoshiro128StarStar

### Community 54 - "Shared TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitOverride (+7 more)

### Community 55 - "siege.ts"
Cohesion: 0.13
Nodes (37): siegeRatio(), defaultGroupOrder(), withDefaultOrders(), hashString32(), isHostileActionBlockedByTreaty(), computeSeasonalWarbandMaxMp(), placeRecruitedRegiment(), degradeBuildingMasteryOnPillage() (+29 more)

### Community 56 - "simulate_land_battle"
Cohesion: 0.17
Nodes (26): ambush_flags(), at(), base(), coast_gives_negative_defense_skirmish_does_not_speed_shieldwall_and_shieldwall_boosts_morale(), default_formation_puts_melee_in_front_and_mirrors_defenders(), deploy_rejects_bad_cells_and_allows_ambush_mid_board(), duplicate_regiment_ids_are_rejected(), each_regiment_moves_at_its_own_speed() (+18 more)

### Community 57 - "MapEditorModal.tsx"
Cohesion: 0.13
Nodes (40): ALL_DIRECTIONS, applyTerrainPaint(), buildTileIndexMap(), clearRiverOnEdge(), cloneMapDefinition(), compactStartSlots(), DEFAULT_HOLD_NAMES, defaultFactionCountFor() (+32 more)

### Community 58 - "TopBand.tsx"
Cohesion: 0.07
Nodes (38): render(), TopBandProps, ZERO, ZERO_DELTAS, ZERO, hexMap, state, BUILDING_SYMBOL_KINDS (+30 more)

### Community 59 - "TWIN_FJORDS_MAP"
Cohesion: 0.09
Nodes (33): NavalBattleInput, HexMap, RIVERS_OF_THE_RUS_MAP, TWIN_FJORDS_MAP, encodeSaveFile(), engineRoot, wasmPath, engineRoot (+25 more)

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
Nodes (25): canUndoLastCommand(), isUndoableCommand(), planUndo(), recordCommand(), replayCommands(), UNDO_CLASS_BY_TYPE, UndoClass, undoLastCommand() (+17 more)

### Community 64 - "GameSetupScreen.tsx"
Cohesion: 0.06
Nodes (54): minimapTerrainColor(), botCountRange(), BotPersonalityChoice, buildGameConfigFromSetup(), defaultBotPersonality(), EXTRA_BOT_CLANS, GameSetupInput, GameSetupResult (+46 more)

### Community 65 - "combat/types.ts"
Cohesion: 0.12
Nodes (15): BATTLE_DOCTRINES, BattleWinner, DistanceBand, GROUP_ORDERS, NAVAL_TACTICS, NavalEnvironment, NavalShipInput, NavalShipOutcome (+7 more)

### Community 66 - "m22-field-attack.test.ts"
Cohesion: 0.35
Nodes (9): atWar(), band(), baseState(), duel(), fieldInput(), findPair(), map, run() (+1 more)

### Community 67 - "vitest"
Cohesion: 0.06
Nodes (20): HEX_RADIUS, TerrainPatternSet, after, before, start, holds, map, state (+12 more)

### Community 70 - "PeerId"
Cohesion: 0.13
Nodes (4): MultiplayerController, sanitizePlayerName(), IPeerTransport, P2PSessionSnapshot

### Community 71 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, lib, module, moduleResolution, outDir, rootDir, types, extends (+2 more)

### Community 72 - "webrtcMesh.test.ts"
Cohesion: 0.08
Nodes (25): bytesToHex(), canonicalizePublicKeyJwk(), computePublicKeyFingerprint(), createSignedPeerIdentity(), FORBIDDEN_PEER_IDS, generatePeerId(), generateSessionNonce(), generateTurnNonce() (+17 more)

### Community 73 - "deployment.ts"
Cohesion: 0.27
Nodes (11): LandPreset, BoardSide, applyBotBattlePlan(), BATTLE_STYLES, BattleStyle, battleStyle(), botBattleDoctrine(), isAggressiveBot() (+3 more)

### Community 76 - "BattleModal.tsx"
Cohesion: 0.15
Nodes (16): applyPlayerGearTier(), BattleModal(), buildSandboxNavalAttackers(), contextFromLandInput(), DEFAULT_NAVAL_ATTACKERS, DEFAULT_NAVAL_DEFENDERS, DISTANCE_BANDS, DOCTRINE_LABELS (+8 more)

### Community 77 - "m5-progression-xp.test.ts"
Cohesion: 0.09
Nodes (31): buildRegimentStats(), buildRegimentTrait(), GAME_VERSION, SAVE_FORMAT_VERSION, SettlementBuilding, computeRegimentCombatRating(), getRegimentRank(), MAX_WORKSHOP_MASTERY_XP (+23 more)

### Community 78 - "package.json"
Cohesion: 0.10
Nodes (20): devDependencies, @playwright/test@^1.52.0, typescript@^5.8.2, vitest@^3.1.1, license, name, private, scripts (+12 more)

### Community 79 - "deployMemory.ts"
Cohesion: 0.21
Nodes (6): read(), rememberDeployment(), Remembered, StoreLike, CombatRegimentInput, GarrisonPlan

### Community 80 - "expeditions.ts"
Cohesion: 0.12
Nodes (29): hasUnchartedSea(), applyPillageLoot(), assertSafeInt(), computePillageBaseLoot(), assertWarbandCanSail(), beginExpedition(), canExplore(), computeGarrisonPower() (+21 more)

### Community 81 - "applyTurnBatch"
Cohesion: 0.05
Nodes (49): applyCommand(), applyTurnBatch(), cloneBatchConflictTracker(), createBatchConflictTracker(), isValidWithoutRivals(), rebuildOwnedSettlements(), renownSourceOf(), skippedEvent() (+41 more)

### Community 82 - "BattleBoard.tsx"
Cohesion: 0.14
Nodes (20): ACTION_TEXT, BattleBoard(), BattleBoardProps, BoardMarker, describeUnit(), nearestEnemy(), GLYPHS, Scenery() (+12 more)

### Community 84 - "saveCodec.ts"
Cohesion: 0.07
Nodes (61): NavalBattleResult, isFaith(), isRealmName(), ISimEngine, COORD_KEYS, DecodedSaveFile, decodeSaveFile(), DecodeSaveOptions (+53 more)

### Community 85 - "hexDistance"
Cohesion: 0.24
Nodes (11): hexDistance(), landNeighbor(), tileScreenPoint(), TWIN_FJORDS_START, villageApproachTile(), VillageDebugWindow, nearestVillage(), foundingSiteAwayFrom() (+3 more)

### Community 86 - "m14-voyages.test.ts"
Cohesion: 0.23
Nodes (11): VOYAGE_DESTINATIONS, advance(), depart(), Destination, embarkedAtHold(), harbourTile(), hold(), newState() (+3 more)

### Community 87 - "relay/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, lib, noEmit, types, extends, include, ../../tsconfig.base.json

### Community 88 - "openBandPanel"
Cohesion: 0.20
Nodes (6): openBandPanel(), selectHird(), expectGuideAboveHold(), expectGuideBar(), hitAtCentre(), MAP_CONTROLS

### Community 89 - "m11b-victory-ui.test.ts"
Cohesion: 0.26
Nodes (10): base, rowLabels(), VICTORY_CAUSES, VictoryOverlay(), VictoryOverlayProps, buildVictoryProgressRows(), renownTooltipText(), VictoryProgressRow (+2 more)

### Community 90 - "villageView.ts"
Cohesion: 0.18
Nodes (16): createVillageMarkers(), village, village, ACTION_LABEL, ACTIONS, VillageActions(), VillageActionsProps, buildVillageSummary() (+8 more)

### Community 91 - "marchDestinations.ts"
Cohesion: 0.20
Nodes (9): line(), lineRoutes(), distanceRoute(), listMarchDestinations(), MarchDestination, marchTargetFor(), NamedPlace, MarchRoute (+1 more)

### Community 92 - "turnSync.ts"
Cohesion: 0.07
Nodes (54): AdvanceProtocolOutcome, appendTurnHashChainEntry(), CommittedTurnEntry, COORD_KEYS, FORBIDDEN_KEYS, GAME_COMMAND_ALLOWED_KEYS, hasForbiddenKeys(), hasOnlyAllowedKeys() (+46 more)

### Community 93 - "webrtcMesh.ts"
Cohesion: 0.08
Nodes (41): isValidPeerId(), isValidPublicKeyJwk(), PeerPublicKeyJwk, sanitizeRoomCode(), ALLOWED_ICE_CANDIDATE_KEYS, BufferedIceCandidate, canonicalizeManualSdpBytes(), canonicalizeSignalBytes() (+33 more)

### Community 94 - "mpController.ts"
Cohesion: 0.08
Nodes (33): exceedsManualTokenSizeLimit(), extractRoomIdFromManualToken(), FORBIDDEN_NAMES, hasWebCryptoSubtle(), JoinRoomParams, LobbyPeerEntry, MP_FACTION_IDS, MpControllerSnapshot (+25 more)

### Community 95 - "botPlanner.ts"
Cohesion: 0.07
Nodes (50): SettlementDrawerProps, FoundSettlementProps, BatchShadow, BOT_TRIBUTE_TARGET, BOT_VILLAGE_HOLD_TARGET, BOT_VOYAGE_DESTINATION, BotPersonalitySpec, chooseDilemmaOption() (+42 more)

### Community 96 - "reducer.ts"
Cohesion: 0.06
Nodes (65): canAcceptProposalNow(), canProposeTreatyNow(), ApplyTurnBatchOptions, assertCanReorganise(), assertSafeInt(), autoDeclareWarIfNeeded(), builtinMapCache, executeCommandInPlace() (+57 more)

### Community 97 - "m12.spec.ts"
Cohesion: 0.18
Nodes (5): TWIN_FJORDS_EMBARK_TILE, TWIN_FJORDS_LAND_TARGET, TWIN_FJORDS_SHROUD_TILE, RenderStats, WarbandRenderState

### Community 99 - "KnownSite"
Cohesion: 0.20
Nodes (3): MinimapBundle, VillageMarkersBundle, KnownSite

### Community 100 - "worker.ts"
Cohesion: 0.31
Nodes (6): isAllowedOrigin(), parseRoomPath(), RateState, Env, fetch(), SocketAttachment

### Community 101 - "FakeWebSocket"
Cohesion: 0.15
Nodes (4): WebSocketLike, FakeWebSocket, FakeWebSocketHub, UnopenedWebSocket

### Community 102 - "coords.ts"
Cohesion: 0.22
Nodes (8): compareAxial(), HEX_DIRECTIONS, MAX_ABS_COORD, SQRT3, DeterministicMinHeap, computeRoadSegments(), RoadSegment, traceRiver()

### Community 103 - "m14-unit-unlocks.test.ts"
Cohesion: 0.29
Nodes (7): advance(), capitalOf(), newState(), patchCapital(), recruit(), twinFjords, withBuilding()

### Community 104 - "saveStorage.ts"
Cohesion: 0.36
Nodes (7): AutoSaveMeta, clearAutoSave(), isValidAutoSaveMeta(), openSaveDb(), readAutoSave(), StoredAutoSave, writeAutoSave()

### Community 105 - "mod.rs"
Cohesion: 0.50
Nodes (3): MAX_COMBAT_REQ_BYTES, MAX_REGIMENTS_PER_SIDE, MAX_SHIPS_PER_SIDE

### Community 106 - "UnitSummary.tsx"
Cohesion: 0.36
Nodes (9): HoverCard(), HoverCardProps, RegimentStats, SettlementStats, WarbandStats, RegimentSummary(), SettlementSummary(), WarbandSummary() (+1 more)

### Community 107 - "m12-settlement-overlay.test.ts"
Cohesion: 0.22
Nodes (6): center, centerIdx, elementFromPoint, field, hexMap, overlay()

### Community 108 - "m16-villages.test.ts"
Cohesion: 0.11
Nodes (15): MP_PROTOCOL_VERSION, FOUNDING_CONSTANTS, getFoundingSiteBlock(), besideVillage(), botGame(), capital(), found(), foundingSite() (+7 more)

### Community 109 - "warbandRenderer.ts"
Cohesion: 0.10
Nodes (28): createEmblemGeometry(), EMBLEM_KINDS, EMBLEM_OUTLINES, emblemPathData(), EmblemPoint, emblemUnitOutline(), FactionEmblem, PathPoint (+20 more)

### Community 110 - "determinism.test.ts"
Cohesion: 0.22
Nodes (3): CustomThing, engineRoot, wasmPath

### Community 111 - "state/types.ts"
Cohesion: 0.06
Nodes (53): BattleModalProps, DilemmaModalProps, LandBattleInput, LandBattleResult, PrngState, RENOWN_SOURCES, RenownSource, FactionState (+45 more)

### Community 112 - "m12-roads.test.ts"
Cohesion: 0.29
Nodes (4): engineRoot, GLYPHS, LINE, wasmPath

### Community 114 - "m18-pacing.test.ts"
Cohesion: 0.40
Nodes (4): demands(), game(), map, sink

### Community 115 - "m12-roads.spec.ts"
Cohesion: 0.33
Nodes (3): DebugWindow, findRoadTile(), RoadsDebug

### Community 117 - "m9-p2p-sync.test.ts"
Cohesion: 0.07
Nodes (33): canonicalStringify(), canonicalStringifyInternal(), compareCodeUnits(), computeStateHash(), MAX_CANONICAL_DEPTH, rotr32(), SHA256_K, sha256Hex() (+25 more)

### Community 119 - "@playwright/test"
Cohesion: 0.13
Nodes (9): @playwright/test, showCameraControls(), startDefaultGame(), BUTTONS, CAMERA, CHIPS, Box, VIEWPORTS (+1 more)

### Community 120 - "r8-ui.spec.ts"
Cohesion: 0.67
Nodes (3): addReadyBadge(), BAND_BUTTONS, expectOneBandRow()

### Community 133 - "MoveMode"
Cohesion: 0.50
Nodes (4): MoveMode, Advance, Flee, Kite

## Knowledge Gaps
- **56 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+51 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 928 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `minimap.ts`, `turnReportLines.ts`, `board.ts`, `worldScene.ts`, `createInitialState`, `createWarbandRenderer`, `m10-expeditions.test.ts`, `classicTwinFjords.ts`, `villages.ts`, `religion.ts`, `progression.ts`, `terrainMath.ts`, `devServer.ts`, `protocol.ts`, `m11b-victory.test.ts`, `FirstTurnGuide.tsx`, `MapDefinition`, `m10-recruitment.test.ts`, `client/package.json`, `App.tsx`, `worldScene.ts`, `worker.ts`, `AxialCoord`, `battleView.ts`, `GameState`, `hexNeighbors`, `economy.ts`, `MapEditorModal.tsx`, `TopBand.tsx`, `TWIN_FJORDS_MAP`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `combat/types.ts`, `m22-field-attack.test.ts`, `webrtcMesh.test.ts`, `m5-progression-xp.test.ts`, `package.json`, `deployMemory.ts`, `applyTurnBatch`, `BattleBoard.tsx`, `m14-voyages.test.ts`, `m11b-victory-ui.test.ts`, `villageView.ts`, `marchDestinations.ts`, `m14-unit-unlocks.test.ts`, `saveStorage.ts`, `m12-settlement-overlay.test.ts`, `m16-villages.test.ts`, `warbandRenderer.ts`, `determinism.test.ts`, `m12-roads.test.ts`, `m18-pacing.test.ts`, `m9-p2p-sync.test.ts`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `App()` (e.g. with `readCameraControlsVisible()` and `.dispose()`) actually correct?**
  _`App()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _56 weakly-connected nodes found - possible missing edges._
- **Should `minimap.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11182795698924732 - nodes in this community are weakly interconnected._
- **Why does `react` connect `client/package.json` to `App.tsx`, `GameSetupScreen.tsx`, `turnReportLines.ts`, `vitest`, `client/package.json`, `UnitSummary.tsx`, `villages.ts`, `BattleModal.tsx`, `religion.ts`, `progression.ts`, `BattleBoard.tsx`, `economy.ts`, `m11b-victory-ui.test.ts`, `TopBand.tsx`, `FirstTurnGuide.tsx`, `mpController.ts`, `MapEditorModal.tsx`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `turnReportLines.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1164021164021164 - nodes in this community are weakly interconnected._
- **Why does `HexMap` connect `TWIN_FJORDS_MAP` to `minimap.ts`, `worldScene.ts`, `createInitialState`, `m10-expeditions.test.ts`, `proceduralGen.ts`, `classicTwinFjords.ts`, `villages.ts`, `progression.ts`, `P2PTurnSyncSession`, `helpers.ts`, `terrainMath.ts`, `m11b-victory.test.ts`, `MapDefinition`, `m10-recruitment.test.ts`, `App.tsx`, `worldScene.ts`, `AxialCoord`, `reducer.ts`, `GameState`, `hexNeighbors`, `economy.ts`, `siege.ts`, `TopBand.tsx`, `m10-undo.test.ts`, `GameSetupScreen.tsx`, `m22-field-attack.test.ts`, `vitest`, `BotWorkerClient`, `m5-progression-xp.test.ts`, `expeditions.ts`, `applyTurnBatch`, `hexDistance`, `m14-voyages.test.ts`, `m11b-victory-ui.test.ts`, `villageView.ts`, `turnSync.ts`, `mpController.ts`, `botPlanner.ts`, `reducer.ts`, `coords.ts`, `m14-unit-unlocks.test.ts`, `m12-settlement-overlay.test.ts`, `m16-villages.test.ts`, `warbandRenderer.ts`, `state/types.ts`, `m12-roads.test.ts`, `m18-pacing.test.ts`, `m9-p2p-sync.test.ts`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._