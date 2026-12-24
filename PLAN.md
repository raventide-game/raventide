# Raventide — Design, Architecture & Implementation Plan

Status: **Living plan.** Milestones M0–M14 and M20–M22 are done. The alpha is deployed at https://raventi.de (latest tag `v0.4.0-alpha`). The M13 relay still needs its first deploy (see `docs/relay-deploy.md`).

---

## 1. Locked Design Decisions

| Area | Final Decision |
| :--- | :--- |
| **Engine Stack** | **Hybrid TypeScript + Rust/WASM**: Strict pure TypeScript strategic engine (`packages/engine`) + **Rust → WebAssembly (`packages/sim-wasm`)** for the **Combat/Siege Simulation Engine** and **Tamper-Resistant Save Codec**. Hot paths (pathfinding, LoS, mapgen, Bot AI) sit behind clean interfaces and migrate into `sim-wasm` whenever profiling exceeds frame/turn budgets. |
| **Map Units** | **Warbands / Army Stacks** on the hex map (1–8 regiments + optional Commander per warband). |
| **Time Scale** | **12 Months per Year**, 3 per Season (`Spring`, `Summer`, `Autumn`, `Winter`), driving harvests, raiding windows, winter attrition, and siege supply pressure. One turn is one month. |
| **Multiplayer Turn Model** | **Simultaneous Turns** with deterministic commit-reveal resolution over hostless WebRTC full mesh (GitHub Pages compatible). A match seats up to the map's start count, so Twin Fjords seats 4 players. The mesh room allows up to 16 peers. |
| **Visual Style** | **Stylized Illustrated 3D WebGL** via Three.js (*Humankind* / *Total War: Warhammer* campaign-map inspiration): continuous sculpted & terraced terrain with repeatable, combinable painterly biome patterns, subtle comic cel-shading and restrained silhouette ink accents, depth-tinted fjord water, carved winding rivers, and an always-available crisp dark hex-grid border overlay (toggleable Bold / Subtle / Off). |
| **Experience, Training & Decay** | Units gain XP from combat (up to Rank 5) and from **Training** (capped below max rank). Extended peace without fighting causes **XP decay**, which is **completely halted** while actively training. |
| **Portable Encrypted Saves** | Local IndexedDB auto-saves + downloadable `.raventide` save files protected via **authenticated encryption (AES-256-GCM) + integrity verification** inside `packages/sim-wasm` to prevent casual tampering/editing. |

---

## 2. Setting, Theme & Core Loop

- **Role**: Jarl / Chieftain of a Norse clan starting with a coastal **Main Hold (Capital)**, a starting warband, and a scout.
- **Seasonal Cycle (12 Turns = 1 Year, 3 Months per Season)**: Durations are set in months or years. Per-turn rates scale so that per-year balance stays the same.
  - **Spring**: Planting, river thaw, fleet muster.
  - **Summer**: +1 movement point and +30% silver trade.
  - **Autumn**: Harvest stockpiled into settlement Granaries.
  - **Winter**: Attrition outside friendly settlements, higher food burn, reduced march speed, acute siege starvation pressure. The event log shows one attrition event per faction and turn, with the total men lost and the warband count.
- **Controls and March Orders**:
  - **Keyboard cursor**: with a warband selected, arrow keys move a cursor hex. The Hex Inspector follows the cursor. Enter plans a route to the cursor hex. Enter again or the Confirm button commits the march. Escape cancels the plan.
  - **March planning**: a tap or click on a highlighted hex, a right-click, or Enter plans a route first. On touch, tap Confirm to send the march. The plan shows the steps, total MP and number of turns. A route that needs more MP than one turn becomes a march order. The order continues at the start of each later turn until the warband arrives, its path is blocked, or the player cancels it or plans a new march. Single-player saves and auto-saves keep the active order. A loaded order stays only if its warband still exists and belongs to the player. A new game clears the order.
  - **Route Preview**: Shift+Click on a hex plans a route without selecting a march.
- **Victory Paths** (set at match creation; all paths default on). Multiplayer games use the default rules: all paths on and the default renown target.
  - **High King**: a faction wins with a strict majority of the full holds on the map, and at least 3 of them. If the map has fewer than 3 full holds, the faction needs all of them. Full holds of its vassals count for the overlord.
    - With 2 or 3 full holds, a faction needs all of them.
    - Only full holds count. Captured villages and founded settlements do not count, neither for the owner nor for the total.
    - Faith Hegemony counts the same holds as High King.
    - Saga of Renown needs at least one settlement of any kind.
  - **Faith Hegemony**: factions that chose the same faith path (Convert to Christianity or Resist & Fight Christianity) hold enough full holds to meet the High King threshold. Freedom of Faith (Syncretic) does not qualify. One faction in that group must hold more than half of the group's full holds and hold the most. A tie gives no win. Old Ways (no path chosen) does not qualify.
  - **Saga of Renown**: a faction wins when it reaches the renown target. The default target is 2000 for 2 or 3 factions, and 3000 for 4 or more factions. A player can set a different target. If no faction reaches it, the highest-renown faction wins at the end of Turn 480 (40 years). Only factions that hold at least one settlement qualify.
  - If several paths qualify on the same turn, High King wins, then Faith Hegemony, then Saga of Renown. Ties use faction order.
  - The check runs at the end of each turn. The first win is kept, and the game can continue after a win.
  - **Renown sources**: each turn logs one `RENOWN_GAINED` event per faction that gains renown. The event lists the amount per source.
  - **Coalition**: a leader holds at least 40% of full holds, or has at least 70% of the renown target.
    - The game logs `COALITION_FORMED` and `COALITION_DISSOLVED` with the leader.
    - A coalition needs at least 3 factions that hold a full hold.
    - A coalition gives no resource bonus. It changes only bot decisions.

---

## 3. Gameplay Systems Specification

### 3.1 Hex Map, Terrain & Extensible Map Format
- **Coordinates**: Pointy-top axial `(q, r)` with elevation tiers `0` (Water) to `3` (Mountain Peaks).
- **Rivers**: Both **hex-edge rivers** (movement crossing penalty + adjacent farmland yield bonus) and **navigable river/fjord hexes** (accessible to shallow-draft Viking longships).
- **Terrain Matrix**:

| Terrain Type | Move Cost (Land) | Move Cost (Naval) | Defense Bonus | Visibility Effect | Primary Yield |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **Deep Sea** | Impassable | 1 (Ocean ships) | — | Clear | Fish, Trade Lane |
| **Coast / Fjord / Wide River** | Embark/Disembark | 1 (All ships) | -10% landing | Clear | Fish, Harbor |
| **Farmland / Meadow** | 1 | Impassable | 0% | Clear | Food (Grain/Livestock) |
| **Light Forest** | 1.5 | Impassable | +15% | Normal | Timber, Game |
| **Dense Forest** | 2 | Impassable | +25% | **Blocks LoS beyond; hides units** | Timber, Furs |
| **Hills** | 2 | Impassable | +25% | **+1 Vision Range on top** | Ore, Stone |
| **Mountains** | 3 | Impassable | +40% | Blocks LoS | Iron, Silver |
| **Tundra / Bog** | 2 | Impassable | +10% | Normal | Peat, Furs |
| **Settlement / Village** | 1 (friendly) | Harbor access | +20% | Clear + Watchtower (+1 vision) | Hub |

- **Data-Driven Schema (`raventide.map.v1`)**:
  - **4 Handcrafted Launch Maps**:

| Map | Size (hexes) | Named holds | Factions |
| :--- | :---: | :---: | :---: |
| *Twin Fjords* | 48 x 36 | 17 | 2–4 |
| *The North Sea Rim* | 60 x 44 | 35 | 2–6 |
| *Rivers of the Rus & Baltic* | 68 x 48 | 40 | 2–8 |
| *Northern Europe* | 104 x 96 | 66 | 2–8 |

  - **Map build**: Each launch map keeps a small source layout. The engine upscales the layout with a fixed seed. The upscaler adds ragged coasts, terrain detail, small islands, rivers and holds. *Northern Europe* adds no small islands.
  - **Northern Europe**: The map shows Scandinavia, the Baltic, the North Sea coasts, Britain and Ireland. All starts are outside Britain and Ireland. The 23 holds in the British Isles are Christian holds of named realms.
  - **Mirror**: The eastern half of *Twin Fjords* mirrors the western half. The easternmost water strip has no mirror partner.
  - **Start fairness**: All starts on a launch map have the same ring terrain. Start positions come from seat win rate measurements. Target for seat 0: 40–60% with 2 seats, 15–35% with 4 seats. The seat win rates of *Northern Europe* are not measured yet.
  - **Neutral holds**: A hold without an owner is a named settlement tile.
  - **Procedural presets**:

| Preset | Size (hexes) | Factions | Neutral holds |
| :--- | :---: | :---: | :---: |
| Small | 44 x 32 | 2–4 | 8 |
| Medium | 56 x 40 | 2–6 | 12 |
| Large | 68 x 48 | 2–8 | 16 |
| Huge | 120 x 84 | 2–10 | 40 |

  - **Size limit**: The validator accepts at most 16384 tiles.
  - **Christian holds**: The validator accepts at most 256 Christian holds. A Christian hold cannot be a start. A realm name needs a Christian hold.
  - **Extensibility**: Procedural seeded map generator + in-browser Map Editor + JSON import/export using the identical schema.

### 3.2 Settlements, Economy & Social Fabric (*Total War* Style)
- **Main Village & Colonies**: Upgrading the central chain (*Longhouse → Palisaded Village → Ringfort → Jarl's Hold → Royal Thingstead*) unlocks building slots (`4 → 6 → 7 → 8 → 9` in Capital; `2 → 3 → 3 → 4 → 4` in foreign outposts/colonies), garrison size, population cap, and Granary storage.
- **Building Chains**: Farmstead/Wharf/Granary, Lumber Camp/Iron Mine, Trading Post/Shipyard, **Training Yard** (enables unit training & decay halt; tier 2 is the **Huskarl Mead Hall**), Palisade/Stone Rampart, Runestone/Skald Hall (Scholars), Norse Hof *or* Christian Stave Church/Monastery Abbey, Thrall Quarters, Thing Assembly.
- **Two Construction Tracks**: Each settlement has a **Civil** track (food, resources, trade, faith, scholars) and a **Military** track (Training Yard / Huskarl Mead Hall, Archery Range, Shipyard, Palisade). Each turn, a settlement can start or expand one building per track.
- **Recruitment**: Military buildings train new regiments from Karl population. Each regiment costs Karls, Food, and Silver (elite units also cost Iron) and takes several turns. A finished regiment joins an own warband on the settlement that has fewer than `8` regiments. If there is none, the regiment forms a new warband (*<Settlement> Levy*) there.
- **Unit Types by Building (M14)**: A hold recruits a unit type only with its building. A locked unit shows the building it needs.

| Unit | Required building (min tier) | Notes |
| :--- | :--- | :--- |
| Spearmen | Training Yard (1) | |
| Archers | Archery Range (1) | Bowmen |
| Huskarls | Huskarl Mead Hall (2) | |
| Axemen | Bog Iron Pit (1) | Deep Iron Mine (2) recruits better armour |
| Ship Crews | Shipyard (1) | Lower loss risk on voyages |

- **Gear by Building Tier (M14)**: Each building tier above the unit minimum adds one gear tier to new recruits. Faction gear caps the result. Existing regiments keep their gear.
- **Thralls (M14)**: A hold stores thralls. Voyages and raids add thralls. Thralls add output and revolt risk as before. A hold can sell thralls for 20 Silver each. A hold can free thralls for 1 renown each; freed thralls become Karls.
- **Feasts (M14)**: A hold holds a feast once every 5 turns. A feast costs food and silver. Food is 20 plus 4 per 10 Karls. Silver is 30 plus 6 per 10 Karls. A feast gives +3 renown and +10 cohesion, capped at 100.
- **Resources**:
  - **Food** (per-settlement Granary stockpile for winter & sieges + upkeep). Food above the granary cap converts to Silver at 2 food per Silver each month. Besieged holds do not convert.
  - **Goods** (Timber, Iron/Ore, Stone).
  - **Valuables** (Hacksilver/Silver, Prestige/Renown).
- **Social Strata**:
  - **Karls (Freemen)**: Core economic & levy base; sensitive to food, cohesion, and faith.
  - **Thralls (Slaves)**: Acquired via raids or events; high raw output, low food upkeep, drives non-linear **Slave Revolt Risk** based on `thrall_share`.
  - **Refugees / Outsiders**: Temporary demographic tag generating **Cultural Tension** proportional to share until assimilated.

#### Independent Villages
- A village is a small settlement with no owner. Each match places them from the seed.
- The map has one village per 60 open land hexes. Map holds with no faction become villages first.
- A Christian hold always becomes a village. Density, village spacing and start distance do not remove it. These villages count toward the village number.
- A Christian village has a militia of 60. A raid or a raze gives 50% more Silver. The village panel and the hover card show "Christian" and the realm.
- Villages keep 3 hexes distance to each other and 4 hexes to faction starts. Christian holds are the exception.
- No secular village is placed on a landmass that has a Christian hold.
- A village has a population (60, maximum 80) and a militia (40). Population grows 2 per month. Militia grows 3 per month.
- A warband acts on a village from the same hex or an adjacent hex. The warband must be stronger than the militia. The action uses all movement points and costs some men.

| Action | Result |
| :--- | :--- |
| Raid | Silver, food, sometimes thralls, +3 renown. The village loses population and militia. No new raid for 12 turns. |
| Capture | The village becomes a small settlement of the faction. +12 renown. |
| Raze | More Silver, food and thralls, +12 renown. The village leaves ruins. |
| Tribute | The village stays a village and pays 4 Silver and 3 food each month. It does not count for victory. |

- A warband that is stronger than the militia demands tribute for free. A weaker warband pays 50 Silver.
- A tribute demand costs no men. A village with a patron refuses a second demand.
- A raid, capture or raze by any faction ends the tribute. The patron loses 10 renown for a raid or raze of its tributary.
- The tribute lapses if the patron holds no settlement. Food does not reach a besieged home settlement.
- The raid thrall roll depends on the seed, the turn and the village. The engine preview shows the exact result.

#### Founding Settlements
- A warband on open land leads settlers from one of the faction's settlements.
- The site must be 4 hexes or more from each settlement and village.

| Cost | First founding | Each later founding adds |
| :--- | :---: | :---: |
| Silver (treasury) | 300 | 200 |
| Timber (treasury) | 150 | 100 |
| Food (source settlement) | 120 | 60 |
| Karls (source settlement) | 60 | 0 |

- The source settlement keeps at least 40 Karls.
- A faction waits 24 turns between foundings.
- A founded settlement starts with 40 Karls and grows like other colonies.
- Captured villages and founded settlements cannot hold feasts.

### 3.3 Dual Progression Trees & Equipment
1. **Tradition & Legacy Tree (Deed-Driven "Technology Tree")**
   - Funded by **Renown / Mastery Points** earned from milestones, battles/raids, the seasonal renown deed (+5 renown for every faction at each season start), and dilemmas.
   - Four branches: *Way of the Sea* (travel speed, ocean endurance), *Way of the Axe* (combat doctrines, raid loot, higher training cap), *Way of the Thing* (diplomatic reach, assimilation, cohesion), *Way of the Hearth* (winter resilience, craftsman XP).
2. **Craft & Science Tree (Scholar-Driven "Science Tree")**
   - Driven by assigned **Scholars / Runemasters / Master Smiths** producing Research/turn.
   - Unlocks concrete hardware: Ships (*Coastal Boat → Karve → Knarr → Drakkar*), Metallurgy (*Wood/Bone → Bog Iron → Steel → Mail & Dane Axes*), Engineering (*Palisades → Rams/Towers → Stone Keeps*), Agriculture & Navigation (*Iron Plow, Sunstone, Herbal Medicine*).
3. **Equipment Progression**: Early units use primitive gear and coastal boats; unlocking and forging better tiers upgrades unit stats and unlocks elite classes (*Huskarls*, *Berserkers*, *Heavy Archers*, *Drakkar Fleets*).

### 3.4 Experience, Training Cap & Inactivity Decay
- **Soldier Experience (Regiment Ranks 1–5)**:
  - XP Thresholds (configurable constants): `Rank 1: 0`, `Rank 2: 100`, `Rank 3: 250`, `Rank 4: 450`, `Rank 5: 700` (max `850`).
  - Each rank grants fixed combat bonuses (Attack, Defense, Morale). Ranks 3–5 also show a trait label: *Shield-Hardened* (Ranks 3–4) and *Einherjar Veteran* (Rank 5).
  - Trait labels have no mechanical effect. The rank bonuses carry all combat effect.
  - **Training XP & Cap**:
    - A warband can gain **Training XP** each turn when stationed at a friendly settlement with a **Training Yard** (tier 2 is the **Huskarl Mead Hall**), OR when set to **Field Drill** posture (starts only with full movement points and blocks marching; upkeep is 5 Silver per season, reduced by up to 2 with traditions, minimum 2; no food upkeep).
    - **Training Cap**: Training can ONLY raise XP up to a ceiling:
      - *Field Drill*: caps at **Rank 2 (`120 XP`)**.
      - *Training Yard*: caps at **Rank 2.5 (`200 XP`)**.
      - *Huskarl Mead Hall*: caps at **Rank 3 (`260 XP`)**; with the *Huskarl Oath* tradition, `300 XP`.
    - Reaching true battle-hardened **Ranks 4–5** requires **actual combat/raids**.
  - **Inactivity Decay (Rust / Skill Atrophy)**:
    - Every regiment tracks `turnsSinceCombat`.
    - After a grace period of `24` turns (2 in-game years; `+6` turns with the Way of the Axe veteran-memory tradition) without combat, if the unit is **NOT actively training**, it loses XP each turn (one month).
    - The decay rate is set per season and split across the three months of the season. Rates: `8` XP per season at Ranks 1–2, `9` at Rank 3, `10` at Rank 4, `12` at Rank 5 (code field `decayPerTurn`).
    - Decay stops at a floor of `Rank 1 (0 XP)`, or at a `50 XP` muscle-memory floor for units that once reached Rank 4+.
  - **Decay Halt via Training**:
    - Any regiment actively training (stationed in a settlement with training facilities OR toggled to *Field Drill*) suffers **0 XP decay** — preserving Rank 4–5 veterans indefinitely during peacetime without allowing training to push them higher.
- **Craftsman Experience (Workshop Mastery 1–5)**:
  - Active Forges, Shipyards, and Farms accumulate mastery over turns of active crafting/production (+output & Masterwork gear chance); prolonged idleness slowly decays mastery, and enemy pillaging degrades/resets it.

### 3.5 Religion (Norse Variants → Coming of Christianity)
- **Early Cult Focus**: Choose/shift emphasis among *Odin* (lore, spies, elite warriors), *Thor* (levies, sea/storm defense), or *Freyr* (food, trade, growth).
- **Mid-Game Christian Arrival**: Triggered at turn `36`, or at turn `18` after the realm's first pillage of a foreign settlement. Unlocks three strategic paths:
  1. **Convert to Christianity**: Unlocks Abbeys/Churches, strong Science & Christian trade/diplomacy, restricts Thrall economy, triggers initial traditionalist unrest.
  2. **Resist & Fight Christianity**: Boosts Norse martial fervor, raiding bonuses, full Thrall economy; invites hostile pressure/crusades from Christian realms.
  3. **Freedom of Faith (Syncretic)**: Minimal religious revolt, open trade with both sides, unique dual-heritage events; slower religious unity and lower zealot peaks.

### 3.6 Dynamic Events & Dilemmas
- Prerequisite + weighted seeded-RNG dilemmas. From turn 6, while a faction has no pending dilemma, each turn has a 14% chance of a new one (e.g., *Refugee Boats*, *Winter Famine*, *Thrall Uprising*, *Traveling Skald*, *Christian Missionary*, *Rival Border Raid*). A new dilemma stays pending until the player resolves it or six turns pass. An unanswered dilemma lapses with no effect and frees the inbox. No new dilemma rolls while one is pending. After any dilemma, including follow-ups and discoveries, the next random roll waits 6 turns (`DILEMMA_MIN_GAP_TURNS`). A player who answers at once sees about one random dilemma per year.
- A choice can queue a follow-up dilemma after a fixed number of turns. This forms a chain of two or three steps.
- A follow-up dilemma never rolls at random. The engine skips it if the faction holds no settlement.
- The catalog has three chains: the grey stranger, the barrow hoard and the blood feud.
- A discovery dilemma comes from an *Explore* expedition. Its choices give renown, Silver, thralls or a map reveal.
- Transparent immediate impacts + visible systemic consequences (e.g., welcoming refugees adds food load + cultural tension; enslaving adds thralls + raises slave-revolt probability; rejecting hurts renown/risks retaliation).

### 3.7 Warbands, Movement & 3-Tier Fog of War
- **Movement**: Slowest regiment sets warband MP; terrain costs scale across plains, forests, hills, rivers, mountains; coastal embarkation onto fleets.
- **Reorganise Warbands**: A player can have any number of warbands. Use the warband panel to select regiments.
  - *Split* moves the selected regiments into a new warband on an adjacent land tile. Pick the tile with one of the six direction buttons. At least one regiment stays. The commander stays with the old warband.
  - The split tile must be free. An own warband on the tile blocks the split: use *Transfer* instead. A foreign settlement also blocks the split.
  - The engine never picks a tile, so units hidden by fog cannot change the result. If another warband reaches the chosen tile earlier in the same turn batch, it blocks the split, like a move.
  - *Transfer* moves the selected regiments to an own warband on the same or an adjacent tile. The target holds at most `8` regiments. If no regiment stays, the old warband merges into the target.
  - A merge is not possible if both warbands have a commander.
  - A split or a transfer to an adjacent tile costs the MP of that step. Without enough MP, the regiments cannot move.
  - The receiving warband keeps the lower of its own MP and the MP that the moving regiments have left after the step.
  - Warbands that are embarked, on a voyage, in *Field Drill*, or besieging cannot reorganise.
  - A split cannot be undone, like a move. A transfer is undoable until End Turn.
  - In a multiplayer turn, splits and transfers resolve before moves.
- **Land Pillage**: A landed warband adjacent to an enemy settlement can pillage it. A settlement cannot be pillaged again for `6` turns.
- **Voyages (M14)**: An embarked warband beside a friendly hold with a harbour can sail off the map.
  - Start a voyage from the warband panel. Provisions cost `20` food from the hold and `30` Silver.
  - A voyaging warband is off the map. It cannot be attacked or seen, and it pays no upkeep.
  - Trip length is the destination base plus the ship modifier, from `2` to `6` turns. Coastal `+1`, Karve `0`, Knarr `0`, Drakkar `-1`.
  - Destinations:

| Destination | Turns | Base loss | Main rewards |
| :--- | :---: | :---: | :--- |
| Frankish coast | 3 | 25% | Treasure, losses |
| Irish monasteries | 2 | 10% | Treasure, thralls |
| Eastern rivers and Miklagard | 6 | 8% | Goods |
| The Unknown West | 5 | 30% | Renown |

  - On return, one roll decides loss. Loss chance is base loss, plus 10 in Winter, minus ship safety (Coastal 0, Karve 5, Knarr 10, Drakkar 15), minus 5 with Ship Crews, minus up to 10 for crew strength.
  - A warband that is not lost gets one outcome: treasure, goods, thralls, renown, or losses (30% strength). Ship loot scales Silver and goods by 80%, 100%, 120%, or 140%.
  - A warband whose home hold is no longer friendly is lost.
  - Events: `VOYAGE_DEPARTED`, `VOYAGE_RETURNED`, `VOYAGE_LOST`. The turn report lists them.
- **Naval Expeditions**: An embarked warband can start an expedition from the warband panel.
  - *Raid* targets a settlement with a harbor (`hasHarbor`) that is in range over water. It yields loot and `1–3` thralls. A repelled raid costs `30%` regiment strength.
    - Sea range in hexes by ship: Coastal Boat `2`, Karve `3` (research *Karve Longboats*), Knarr `4`, Drakkar `5`. Winter cuts range by `2`, with a minimum of `1`.
  - *Explore* reveals sea and coast. Outcomes: treasure (`40` Silver and `2` renown), a discovery (a dilemma with a choice), nothing, or a storm (`20%` regiment loss). A bot explores only while unexplored sea is in expedition range.
  - Storms and winter months add risk.
#### Winter Disasters
- The engine sets a winter severity (mild or harsh) from the seed and the year. An event announces it at the start of Autumn.
- A harsh winter has two disasters in different months. A mild winter has one disaster with a 60% chance.
- Blizzard: warbands more than 2 hexes from an own settlement lose 8% of their men.
- Sea ice: no voyage and no expedition can depart that month.
- Hard frost: each settlement without a Granary loses 15% of its food. Besieged settlements keep their food.

- **3-Tier Visibility**:
  1. `UNEXPLORED` (black/dark shroud)
  2. `FOG` (terrain & static settlements dimmed; armies hidden)
  3. `VISIBLE` (live terrain, armies, structures)
- **Vision & Stealth**: Standard warband (`1` clear + `1` fog); Hills and Watchtower tiles (`+1` vision); Scouts (`+2` vision + **detect hidden units in Dense Forest**). Dense Forests block LoS beyond them and conceal stationed warbands for ambushes.

### 3.8 Elaborate Combat, Naval & Siege Simulator (Rust/WASM)
Implemented inside **`packages/sim-wasm` (Rust)** using **deterministic integer / basis-point math** (no cross-platform floating-point variance):
- **Battle Board (M20)**: A land battle runs on a grid of 24 columns and 12 rows. Each regiment is one marker on one cell. The attacker deploys in columns 0–3. The defender deploys in columns 20–23. A regiment without a position gets a default line formation.
- **Tick-Based Resolution (up to 40 ticks)**: In each tick, each regiment picks the nearest enemy, moves, shoots or fights. Speed sets the cells per tick. Archers shoot up to 7 cells and Scouts up to 4 cells. Melee happens only between adjacent cells. A hit from the side or the rear of the target gets a flank bonus. A regiment that routs lowers the morale of friendly regiments within 2 cells. Routed regiments flee to their own board edge. The sim keeps armor vs pierce, stamina, morale, terrain, elevation, river crossing, gear tier and soldier XP ranks. Each replay frame stores the cell, count and state of every regiment.
- **Forest Ambush on the Board**: In Dense Forest, the side with the *Forest Ambush* doctrine can deploy anywhere outside the enemy zone. Its markers stay hidden until they come within 2 cells of an enemy. If the other side has Scouts, the markers are not hidden. The other side shoots no opening volley.
- **Battle Screen (M21)**: Before the fight, the player drags or taps own markers inside the own deploy zone. The screen shows the move range, the bow range and the distance to the nearest enemy. Enemy markers show only if the player sees the enemy warband on the map. Each doctrine, order and phase has a short plain-language explanation. The replay moves the markers on the board. A live battle does not let the player pick the enemy doctrine.
- **Field Attack (M22)**: A warband with movement points left can attack an adjacent hostile warband that it can see. In single player, the attack opens the battle screen. The enemy picks its doctrine and deployment from its bot personality. In multiplayer, the attack is a command that the engine resolves with auto-resolve, so no peer sends a battle result. The client remembers the last board cell of each regiment in local storage and uses it as the start position in the next battle. A remembered cell outside the deploy zone is dropped.
- **Naval Battles**: Ship class speed/hull (*Karve / Knarr / Drakkar*), coastal vs open sea, tactics (*Arrow Exchange*, *Ramming Run*, *Grapple & Board* using embarked warriors).
- **Auto-Resolve**: Bots do not use the tick simulator. The engine resolves their battles from unit count, gear, fortification, height, river crossing, rations and a seeded roll of plus or minus 15%.
- **Multi-Turn Sieges**: Encirclement cuts external food/water (coastal towns also need Naval Blockade). Tracks **Provisions** and Defender **Rationing Policy** (*Full / Half / Starvation* — extending survival turns at explicit penalties to garrison combat efficiency, worker output, morale, and unrest). Supports siege equipment construction, Sally Out, Starve Out, and Wall Assault.

### 3.9 Diplomacy, Covert Politics & AI Bots
- **Treaties**: Non-Aggression, Trade Pact, Defensive Pact, Full Alliance, Vassalage/Tribute, War, Peace Treaty.
- **Peace Truce**: A Peace Treaty starts a truce of 45 turns. Neither faction can declare war during the truce. A call to arms does not break a truce. A bot waits 20 more turns after a truce ends before it declares war on the same faction. A human player has no wait.
- **Bot Peace**: Merchant and Steadfast bots accept peace only if their strength is below 80% of the proposer, or the war is 30 turns old. Cunning bots use a war age of 15.
- **Bot Battles**: A bot attacks an adjacent hostile warband on land if its strength ratio is high enough. The ratios are Berserker 1.0, Zealot 1.2, Steadfast 1.25, Merchant 1.3 and Cunning 1.3.
- **Bot Assaults**: A bot assaults a besieged hold if its ratio exceeds the battle ratio by 0.2. The siege must be 21 turns old. The age is 56 turns after any faction holds 2 full holds.
- **Bot Coalition**: While a coalition exists, a bot declares war only on the leader. A bot that has no war slot gets one slot. A bot accepts peace with the leader only below 50% of the leader's strength.
- **Bot Lone Rival**: If a bot has only one rival, it does not propose or accept a military pact. A Zealot then ignores the faith condition for war.
- **Covert Ops**: Spies & bribed insiders execute *Gather Intel*, *Sabotage Stores* (combos with sieges), *Sow Discord*, *Incite Unrest*, *Bribe Gatekeeper*.
- **5 Bot Personalities** (running via shared `GameCommand` API inside Web Worker): *Berserker Raider*, *Cunning Opportunist*, *Merchant Jarl*, *Steadfast Builder*, and *Faith Zealot*.
- **Bot Seat Order (M14)**: The start positions on Twin Fjords mirror each other across the map axis. Each turn, the planner and the command resolver rotate the faction order. The rotation uses the turn number, so every peer computes the same order.
- **Bot Voyages (M14)**: A bot sends an embarked warband on a voyage only while its faction is in no war. Neutral relations allow a voyage. A warband on a harbour hold can board a ship. A bot holds a feast when food and Silver allow it. A bot declares no war before turn 12. In a 2-faction game, a bot declares no war before turn 42.
- **Bot War Marches**: Berserker, Opportunist and Zealot bots march on their enemies. A Merchant marches at army strength 260. A Steadfast marches at strength 420, or when its hold is under siege. In a 2-faction game, every bot marches.
- **Bot Duels**: In a 2-faction game, a bot does not propose or accept a military pact or Vassalage with its only rival.
- **Bot Villages**: A bot captures villages up to a personality limit (Berserker 0, Opportunist 1, Merchant 3, Steadfast 4, Zealot 4). A bot with 1 village settlement demands tribute from up to 3 villages first. A Berserker never demands tribute. After the limit, a Berserker razes villages under 40 population (and 10% of others) or raids, a Zealot razes, and the others raid. A bot does not attack its own tributary. A bot marches to a village within 9 hexes of its home when it has no war march.
- **Bot Founding**: A bot founds only with 800 Silver above the cost and no village within 9 hexes. A bot keeps at most 4 settlements this way.
- **Bot Strength Estimate**: Captured villages and founded settlements add no strength.

---

## 4. Technical Architecture & Repo Layout

```mermaid
flowchart TD
    subgraph Client["packages/client (React + Three.js + Vite)"]
        UI["HUD, Settlement, Trees, Diplomacy, Battle Replay UI"]
        Renderer["Three.js 2.5D Instanced Hex World & FoW Shader"]
        Worker["Web Worker: Bot AI"]
        Storage["IndexedDB Auto-Saves + .raventide File I/O"]
        Net["WebRTC Full-Mesh + Hostless Turn Sync (M9)"]
    end

    subgraph Engine["packages/engine (Pure Deterministic TypeScript)"]
        State["Immutable GameState + Seeded PRNG"]
        Reducer["applyTurnBatch(state, cmds) -> nextState + events"]
        Systems["Economy, Settlements, XP/Training/Decay, Religion, Events, Diplomacy"]
        FogPath["Hex Math, Pathfinding & 3-Tier LoS (Swappable Interface)"]
        BotAI["Utility Bot AI Planner (Swappable Interface)"]
    end

    subgraph Wasm["packages/sim-wasm (Rust -> wasm32-unknown-unknown)"]
        CombatSim["Deterministic Land / Naval / Siege Simulator"]
        SaveCrypto["Deflate + AES-256-GCM + HMAC Save Codec"]
        HotPaths["Future Hot-Path Slot (Pathfinding / Mapgen / AI)"]
    end

    UI --> Reducer
    Renderer --> State
    Worker --> BotAI
    UI --> CombatSim
    Storage --> SaveCrypto
    Net --> Reducer
    Reducer --> CombatSim
```

### 4.1 Repository Structure
```text
raventide/
├── PLAN.md
├── packages/
│   ├── sim-wasm/                 # Rust crate -> wasm32-unknown-unknown (wasm-bindgen)
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs            # WASM exports & versioned ABI
│   │       ├── prng.rs           # Deterministic Xoshiro128** PRNG
│   │       ├── combat/           # Land, naval, siege fixed-point simulator + replay frames
│   │       └── save_codec.rs     # Deflate + HKDF-SHA256 + AES-256-GCM tamper-resistant save codec
│   ├── engine/                   # Pure zero-DOM TypeScript game engine
│   │   └── src/
│   │       ├── state/            # Canonical GameState, types, deterministic SHA-256 stateHash
│   │       ├── hex/              # Axial hex math, pathfinding, 3-tier LoS (IPathfinder)
│   │       ├── systems/          # Economy, settlements, XP/training/decay, trees, religion, events, diplomacy
│   │       ├── combat/           # Combat type definitions
│   │       ├── wasm/             # loadSimWasm bridge to sim-wasm (ISimEngine)
│   │       ├── ai/               # 5 bot personalities (IBotPlanner)
│   │       ├── maps/             # 4 handcrafted maps (with JSON copies) + procedural mapgen + validator
│   │       └── net/              # Simultaneous turn commit-reveal & hostless P2P state machine
│   ├── relay/                    # Signaling relay: Cloudflare Worker, one Durable Object per room, Node dev server
│   │   ├── src/
│   │   └── wrangler.toml
│   └── client/                   # Browser app (Vite + React + TypeScript + Three.js)
│       └── src/
│           ├── renderer/         # Three.js 2.5D hex world, low-poly procedural models, FoW shader
│           ├── ui/               # HUD, Settlement, Dual Trees, Pre-Battle/Replay, Diplomacy, Map Editor
│           ├── workers/          # Web Worker hosting Bot AI
│           └── storage/          # IndexedDB + encrypted .raventide download/upload
├── tests/e2e/                    # Playwright browser & multiplayer E2E suites
└── .github/workflows/deploy.yml  # CI test + Rust/WASM build + GitHub Pages deploy
```

### 4.2 Rust/WASM Performance Escalation Policy
Every potentially expensive engine subsystem is accessed through a clean boundary interface. During milestone verification, automated benchmarks measure execution times; if any threshold is breached, that subsystem is migrated into `packages/sim-wasm`:

| Subsystem | Initial Implementation | Swap-to-Rust/WASM Trigger |
| :--- | :--- | :--- |
| **Combat / Naval / Siege Simulator** | **Rust/WASM (`sim-wasm`) from Day 1** | Already native WASM |
| **Tamper-Resistant Save Codec** | **Rust/WASM (`sim-wasm`) from Day 1** | Already native WASM |
| **Hex Pathfinding & 3-Tier LoS** | TypeScript (`IPathfinder`) | > 15 ms per full-map LoS/path update on 8-player Large map |
| **Bot AI Turn Evaluation** | TypeScript in Web Worker (`IBotPlanner`) | > 300 ms per 8-bot simultaneous turn resolution |
| **Procedural Map Generation** | TypeScript (`IMapGenerator`) | > 500 ms for Large map generation |

### 4.3 Tamper-Resistant Save Format (`.raventide`)
- **Pipeline inside `packages/sim-wasm`**:
  1. Canonicalize the payload JSON + attach metadata header (`formatVersion`, `gameVersion`, `turn`, `year`, `season`, `mapId`, `stateHash`, `mode: sp|mp`, optional MP chain fields `genesisChainHash`, `finalChainHash`, `chainLength`).
     - The payload is an envelope. Single-player: `{ state, marchOrder? }`. Multiplayer: `{ state, turnHashChain, marchOrder? }`.
     - `marchOrder` is `{ warbandId, destination, turn }`. Decode rejects an order for an unknown warband, a bad coordinate, a turn after the save turn, or an unknown key.
     - The current `formatVersion` is 4. The `GameState` `schemaVersion` is 3. Older saves do not load.
  2. Compress payload (`flate2` deflate).
  3. Generate random 16-byte `salt` + 12-byte `nonce` (sourced from browser CSPRNG passed into WASM).
  4. Derive 256-bit key via HKDF-SHA256 from `(compiled build key material inside WASM, salt, header AAD)`.
  5. Encrypt with **AES-256-GCM** using header as Associated Authenticated Data (AAD) — simultaneously hiding plaintext and cryptographically authenticating every byte of header + payload.
  6. Output compact binary `.raventide` file (magic bytes `RVTD` + version + salt + nonce + header + ciphertext + 16-byte GCM tag).
- **Security Guarantee**: Prevents casual text/hex editing, stat tweaking, and silent file corruption (any single-bit modification fails GCM authentication and displays a clear *"Save file corrupted or tampered"* error). Client-side encryption cannot stop determined reverse-engineering, so M9 multiplayer also validates peer turn hash chains.

### 4.4 Serverless Hostless P2P Multiplayer (M9)
- **Full Mesh WebRTC `DataChannel`** (up to `16` players, `MAX_MP_PLAYERS`) with room-code signaling. Signaling uses a WebSocket relay (default `wss://relay.raventi.de`, see M13) or manual SDP copy/paste. Peers use public STUN servers by default (see M13).
- **Simultaneous Turn Commit-Reveal**: Every peer broadcasts `SHA-256(turnCommands + turnNonce)` → once all active peers commit, everyone reveals commands → all peers run the deterministic turn batch and compare `stateHash`.
- **Automatic Host Migration**: Deterministic lowest active `peerId` coordinates late-join/reconnect snapshot handoff. If the original creator disconnects, gameplay continues seamlessly without crashing; disconnected slots wait for reconnect or accept voted AI Bot takeover.

---

## 5. Multi-Agent Orchestration & Model Selection Plan

| Agent Role | Model | Responsibility |
| :--- | :--- | :--- |
| **Orchestrator (Main)** | **Gemini 4 Neon (High)** | Milestone gating, shared TS/WASM contracts, integration, final verification |
| **Rust/WASM Systems Builder** | **Gemini 4 Neon (High)** | `packages/sim-wasm`: deterministic combat/naval/siege engine, fixed-point math, AES-GCM save codec, `cargo test` |
| **TS Engine & AI Builder** | **Gemini 4 Neon (High / Medium)** | `packages/engine`: hex/FoW, settlements, economy, XP/training/decay, religion, diplomacy, bot AI, P2P state machine |
| **3D Renderer & UI Builder** | **Gemini 4 Neon (Medium)** | `packages/client`: Three.js low-poly 2.5D hex world, FoW shader, React HUD, settlement/trees/combat/editor screens |
| **Content, Maps & Test Workers** | **Gemini Helium** (parallel) | 3 handcrafted maps JSON, 25+ event dilemmas, unit/building/tech/science data tables, broad unit tests |
| **Browser QA / Visual Verifier** | **Gemini Helium** (`browser` / Playwright) | Headless E2E journeys, screenshot capture for visual inspection, FPS & zero-console-error checks |
| **Adversarial Auditor** | **Gemini 4 Carbon** | Deep audits at M1 (engine determinism), M4 (Rust/WASM combat edge cases & save codec), M9 (P2P desync & host migration) |

---

## 6. Implementation Milestones & Autonomous Verification Gates

Every milestone has machine-verifiable **Acceptance Gates** checked autonomously before advancing.

| Milestone | Scope & Deliverables | Autonomous Verification Gate |
| :--- | :--- | :--- |
| **M0: Monorepo, Rust/WASM Bridge & CI** | Workspace setup (`packages/sim-wasm`, `packages/engine`, `packages/client`), Rust `wasm32-unknown-unknown` build pipeline (`wasm-bindgen` / `wasm-pack`), Vitest + Playwright harness, canonical PRNG & `stateHash`, GitHub Pages workflow. | `cargo test` passes; WASM builds & loads cleanly in both Node (Vitest) and Chromium (Playwright); `npm run typecheck && npm run build` pass; identical seeded runs match SHA-256 `stateHash`; 0 console errors. |
| **M1: Hex World & 2.5D Three.js Renderer** | Axial hex engine, elevation/terrain/rivers, Map #1 (*Twin Fjords*), Three.js 2.5D hex renderer with instanced low-poly procedural props and a fog-of-war tile texture, isometric camera (pan/zoom/rotate/select), HUD shell + **Carbon determinism contract audit**. | Hex math/pathfinding tests pass across rivers & elevation; Playwright loads built app, selects hexes, pans/zooms, captures PNG inspected via `read_file`; 0 WebGL/console errors; benchmark logs pathfinding < 15 ms. |
| **M1.5: Stylized Illustrated Map & Art Direction** | Continuous sculpted & terraced terrain mesh derived from `HexMap`, repeatable/combinable procedural painterly biome patterns (*Humankind* / *Total War: Warhammer* inspiration), subtle comic cel-shading & restrained silhouette outlines, crisp analytical dark hex-grid border (Bold / Subtle / Off toggle), depth-tinted water with shoreline foam, carved winding rivers, upgraded instanced Nordic props & hamlets, modular renderer split. | Terrain math/heightfield/picking unit tests pass; Playwright captures overview, close-up, and grid-toggle PNGs inspected via `read_file`; 0 WebGL/console errors; terrain build < 120 ms & draw calls budgeted for 60 FPS; review-fix loop passes with 0 major findings. |
| **M2: Warbands, Movement & 3-Tier Fog of War** | Warband stacks (1–8 regiments), terrain/river MP costs, coastal embarkation, 3-tier visibility (`UNEXPLORED`/`FOG`/`VISIBLE`), Dense Forest LoS blocking & ambush stealth, Scout reveal, GPU FoW shader mask. | Deterministic tests verify hill vision bonus, forest stealth, scout detection, river MP penalties; Playwright screenshot visually confirms black shroud → dimmed fog → lit visible transitions on movement. |
| **M3: Settlements, Economy, Seasons & Encrypted Saves** | *Total War*-style settlement slots & building chains, Food/Goods/Valuables, Karls/Thralls, 4-Season cycle (winter burn/attrition), IndexedDB auto-saves + **Rust/WASM AES-256-GCM `.raventide` download/upload codec**. | 20-turn headless economy sim satisfies all resource/pop invariants; save → encrypt → download → upload → load produces bit-identical `stateHash`; **negative tamper test** flipping 1 byte of `.raventide` cleanly rejects load; Playwright verifies build & save/load flow. |
| **M4: Rust/WASM Combat, Naval & Siege Engine** | Full `packages/sim-wasm` tactical simulator (distance bands, speed, armor/pierce, stamina, morale, replay frames), pre-battle doctrine/order UI, naval battles (arrow/ram/board), multi-turn sieges with provisions & rationing policies + **Carbon adversarial audit**. | `cargo test` + TS integration tests prove: *Hit-and-Run* fast archers beat static stand-and-fight vs slow heavy infantry; forest ambush skips opening volley; Half/Starvation rations extend siege duration while lowering garrison combat power; 100 random battles produce identical hashes across runs; Playwright verifies pre-battle & replay UI. |
| **M5: Dual Progression Trees, Gear & XP Training/Decay** | Tradition/Legacy Tree + Craft/Science Tree (Scholars), equipment tiers, **Soldier XP (combat Ranks 1–5, Training Cap, inactivity decay after grace period, decay halt while training)**, Workshop Craftsman mastery & pillage degradation. | Automated unit tests prove: training stops strictly at facility cap (cannot reach Rank 4–5); idle units lose XP after grace turns; training/drilling Rank 5 veterans halts decay completely (`delta == 0`); unlocking Steel/Drakkar updates unit stats & naval range; Playwright renders and unlocks nodes in both trees. |
| **M6: Religion & Dynamic Event Dilemmas** | Norse cults (Odin/Thor/Freyr), mid-game Christianity arrival & 3-way choice (Convert / Resist / Freedom of Faith), data-driven Dilemma engine (25+ events including Refugees, Thrall Revolt, Winter Famine, Missionaries). | Scenario tests trigger Christianity crisis & Refugee dilemma, verifying thrall-share revolt probability curve, conversion building/diplomacy shifts, and multi-turn delayed consequences; Playwright completes dilemma choices in UI. |
| **M7: Diplomacy, Covert Politics & Bot AI** | Formal treaties (NAP, Trade, Alliance, Vassal, War, Peace), Spies/Bribery missions (Intel, Sabotage Stores, Sow Discord, Incite Unrest, Bribe Gatekeeper), 5 Bot personalities in Web Worker. | **50-turn headless 6-bot soak test** completes with 0 crashes/softlocks, deterministic replay match across 2 runs, measurable personality divergence (Berserker raids > Merchant; Merchant trade pacts > Berserker), turn latency < 300 ms (else triggers Rust/WASM AI escalation). |
| **M8: Full Map Suite, Procedural Gen & Map Editor** | Maps #2 (*North Sea Rim*) & #3 (*Rivers of the Rus*), seeded procedural map generator, in-browser Map Editor (paint terrain/elevation/rivers/starts + validator + JSON import/export), map selector. | Validator passes all 3 handcrafted maps + 20 procedural seeds (balanced starts, reachable capitals); Playwright edits custom map, exports JSON, re-imports, and plays 3 turns on it with 0 errors. |
| **M9: Serverless Hostless P2P Multiplayer** | WebRTC full-mesh (`DataChannel`), room-code signaling + manual SDP fallback, simultaneous-turn commit-reveal + `stateHash` desync check, automatic host migration + reconnect/bot takeover + **Carbon sync/security audit**. | Automated multi-page Playwright test runs 3–4 peers for 10 simultaneous turns, **closes original creator tab mid-game**, verifies remaining peers auto-migrate coordinator and finish turns 11–15 with identical `stateHash`. |
| **M10: Monthly Calendar, Recruitment, Expeditions & Undo** | 12 turns per year (3 months per season) with per-turn rates, durations, decay grace, and victory turn rescaled; Civil and Military construction tracks (one start or expansion per track per turn); regiment recruitment from Karls in military buildings; naval expeditions (*Raid*, *Explore*) with treasure and discovery events; undo of this turn's own undoable actions (construction, recruitment, expeditions, drill, focus, research) until End Turn, before commit in multiplayer; warband moves stay applied and are not undone, and a barrier command (war, treaty, siege, dilemma) blocks undo for earlier actions; bots use recruitment and expeditions. | Unit tests: 12-turn year cycles seasons correctly and per-year yields match the 4-turn baseline within tolerance; a second start on the same track in one turn is rejected; recruitment deducts Karls and resources and spawns the regiment after its duration; undo restores the exact pre-action `stateHash`; expedition outcomes are deterministic per seed; 50-turn bot soak stays deterministic; Playwright recruits a unit, starts a raid, and undoes a construction. |
| **M11: Game Flow & UI Overhaul** | Main menu with game setup (map, factions, bots, victory paths, multiplayer entry); top band with resources and buttons to open menus (save/load, progression, religion, diplomacy, settings); tooltips for resources (per-turn gain and loss, color-coded), traits, buildings, and selections; hover cards for towns and units, and unit names show current stats and strength; remove or merge windows that the top band and tooltips replace; undo control in the top band. | Unit tests verify per-turn resource delta computation used by tooltips; Playwright starts a game from the setup menu, hovers a resource, a town, and a unit and checks tooltip content, saves and loads from the top band menu; keyboard focus shows tooltips; 0 console errors; review-fix loop passes with 0 major findings. |
| **M12: Art Direction v2, Animation & Audio** | Rework the stylized map toward *Humankind* with restrained comic accents: richer painterly terrain detail, stronger ink outlines, and updated lighting and props. Scope follows user reference images. Warband figures that read as warbands (banner, grouped warriors by unit type); movement animation along the path; looping background music from royalty-free Norse tracks (CC0 or CC-BY, sources and licenses in a credits file) with volume and mute in the Settings menu of the top band and on the main menu, started after the first user input. Roads between settlements: the engine derives them from the map (minimum spanning forest over settlement hexes per landmass, no water or mountain hexes), and a step from a road hex to an adjacent road hex costs half, rounded up. Roads are not stored in state, saves, or map JSON. Faction territory borders and settlement nameplates; the engine has no territory ownership, so the renderer assigns each hex within radius 1 (2 for a capital) of a visible settlement to the nearest one. Top band and camera bar use inline SVG symbols with accessible names and tooltips. The camera bar is off by default. A toggle in the Settings menu shows it and the browser keeps that choice. | Playwright captures overview and close-up PNGs inspected via `read_file`; 0 WebGL/console errors; terrain build and draw calls stay within the M1.5 budgets; movement animation ends on the target hex and does not change `stateHash`; audio respects mute setting; review-fix loop passes with 0 major findings. |
| **M13: Online Multiplayer Connectivity** | Default public STUN servers passed to `RTCPeerConnection`, so manual SDP connects players behind home NAT; a WebSocket signaling relay (`packages/relay`: Cloudflare Worker with one Durable Object per room, deploy guide in `docs/relay-deploy.md`) so room codes work across the internet; default relay URL `wss://relay.raventi.de`, with the custom-relay field kept as override and a checkbox that turns the relay off. | Unit tests verify ICE server and default relay wiring; Playwright joins two browser contexts through the relay with a room code and plays 3 synchronized turns; relay rejects malformed, oversized, and disallowed-origin requests; the per-socket message budget survives room restarts; 0 console errors. |
| **M14: Voyages, Thralls, Feasts, Unit Unlocks & Balance** | Off-map voyages with four destinations and ship and season risk; thralls sold or freed; hold feasts with cooldown; Axemen and Ship Crews unlocked by buildings with tier gear; capital slots 4/6/7/8/9; mirrored Twin Fjords starts with per-turn seat rotation; bots use the new systems. | Unit tests cover voyage departure, return timing, outcome weights, ship and season risk, save and wire validation, thrall and feast costs and cooldown, unit locks and gear tiers, slot table, map mirror symmetry; bot soak completes with no skipped commands; Playwright sends a voyage and reads its outcome in the turn report and recruits an Axemen after an Iron Mine; no personality above ~40% at 4 bots; no-capture 2-bot rate under 10%. |
| **M20: Tactical Battle Board Sim** | Rust land sim on a 24×12 grid: deploy zones, default formation, per-tick targeting, movement by speed, bow range, adjacent melee, flank and rear bonus, rout spread, fleeing routers, forest ambush deploy and hidden markers; replay frames with unit cells; TS types. | Cargo tests cover deploy validation, movement, range, flank bonus, rout spread, ambush hiding and 100 bit-identical random battles; existing combat tests pass or are restated for the board; 100 land and 50 naval battles stay under 250 ms. |
| **M21: Battle Screen & Explanations** | 2D board in the battle screen with a TS default deployment helper, drag and tap deployment, move and bow range, distance to nearest enemy, scouted or hidden enemy markers, plain-language help for doctrines, orders and phases, replay on the board, live mode without sandbox controls. | Unit tests cover deploy validation and marker visibility; Playwright deploys a regiment, fights a siege assault and steps the board replay. |
| **M22: Field Attack, Bot Deployment & Balance** | Attack action on an adjacent visible hostile warband; enemy doctrine and deployment from bot personality; multiplayer attack command resolved by auto-resolve (protocol v3); client-side deployment memory per regiment; balance check of board sim against auto-resolve. | Unit tests cover attack rules, MP command validation, personality deployment, deployment memory; Playwright attacks a bot warband and commits the result; board sim and auto-resolve agree on the winner in at least 75% of seeded matchups. |
