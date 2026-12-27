# Raventide — Design and Architecture

This document describes the game rules and the architecture. Keep it in line with the code. The game history is in the git log.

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
  - **Keyboard cursor**: with a warband selected, arrow keys move a cursor hex. The Hex Inspector follows the cursor. Open the Hex Inspector section to read it. Enter plans a route to the cursor hex. Enter again or the Confirm button commits the march. Escape cancels the plan and moves the cursor back to the warband. Escape without a plan removes the cursor. Without a cursor, arrow keys pan the camera.
    - The key handler is on the browser window (`renderer/worldScene.ts`). The map does not need focus. The handler ignores keys while a text field has focus.
    - Enter or Space on a focused button activates the button, not the cursor. An arrow step removes the focus from a button, so Enter after the step plans the route.
  - **March planning**: a tap or click on a highlighted hex, a right-click, or Enter plans a route first. On touch, tap Confirm to send the march. The plan shows the steps, total MP and number of turns. A route that needs more MP than one turn becomes a march order. The order continues at the start of each later turn until the warband arrives, its path is blocked, or the player cancels it or plans a new march. Single-player saves and auto-saves keep the active order. A loaded order stays only if its warband still exists and belongs to the player. A new game clears the order.
  - **Route Preview**: Shift+Click on a hex plans a route without selecting a march.
  - **Destination list**: the list offers only holds and villages on explored hexes. With fog of war off, all hexes count as explored.
- **Right Panel**: the panel shows the selected warband or hex.
  - The warband name, movement and status always show.
  - The sections *Units*, *Actions* and *Orders* are open at first. The sections *Split / Exchange*, *Details* and *Hex Inspector* are closed at first.
  - The movement mode buttons stay above the route summary when the *Hex Inspector* is closed.
  - If you close *Split / Exchange*, the game clears the regiment selection.
  - Click a section title to open or close it. The browser remembers the choice for the session.
  - Each regiment row shows its men and its XP inside the current rank, for example `Rank 2 · 12/150 XP`. A regiment at the top rank shows `Max rank`. Hover or focus the row to read all values.
  - Each attack, siege, pillage, raid and unite button names its target. Hover or focus the button to mark the target on the map.
- **Top Band**: the band stays at the top of the screen during a match.
  - *Resource chips* show Timber, Iron, Stone, Silver, thralls, Renown, victory progress and research. If the screen is 1320 px wide or less, one chip replaces the victory and research chips. With a mouse, hover or focus opens the chip tooltip. On touch, a tap toggles it. Click, Enter or Space toggles the tooltip. Escape closes an open tooltip and does not reach the map. Each chip has a description for screen readers. The victory chip shows the renown and the renown target. If Saga of Renown is off, it shows only the renown. If no victory path is on, the victory tooltip and description say so.
  - *Buttons* open Save / Load, Army, Holds, Progression, Faith, Diplomacy and Settings. Undo and End turn are also in the band. If the screen is 1280 px wide or more, each button shows a text label. On smaller screens, the buttons show icons only. If the screen is 780 px to 1279 px wide, the band has two rows: chips and buttons, then turn and End turn. The tooltip and the accessible name always give the full name, for example the chosen faith.
  - *Phone layout*: if the screen is less than 780 px wide, the band has three rows: chips, turn and End turn, buttons. The buttons stay in one row down to a width of 320 px. If the screen is less than 320 px wide, the buttons can wrap to a second row. On a touch screen less than 320 px wide, they wrap and the band is 188 px high. On touch screens, touch targets are at least 44 px high and the band buttons are at least 44 px wide. If a touch screen is less than 360 px wide, the band buttons are at least 40 px wide.
- **Settings Menu**: the menu sets the hex grid, the camera buttons and the music. It also opens the Main Menu, Multiplayer, the Tactical Battle Simulator and the Map Editor.
  - *Debug section*: this section shows the WASM and WebGL status, fog counts and the `stateHash`. It is hidden by default. It shows only in a dev build, with the `?debug` URL parameter, or after a WebGL or WASM load error.
- **Turn Report**: the report opens at the bottom right, next to the right panel, after the player ends a turn.
  - The *Turn report* button below the top band opens the latest report again.
  - *Previous* and *Next* show the reports of earlier turns. The label shows the turn number. The buttons are disabled at the two ends.
  - The game keeps the last 50 reports. A new match or a loaded save clears them.
- **Minimap**: the minimap is in the bottom-left corner. It shows explored terrain, territory colours, settlements, villages and the camera view. Click or tap the minimap to move the camera.
- **First-Turn Guide**: the guide lists three steps on turn 1. It closes after turn 1 or when the player presses *Got it*. The browser remembers *Got it*.
  - The guide is in the bottom-right corner. If no panel is open, the Army and Holds buttons have a highlight ring.
  - If the inspector opens on a screen of 1024 px or more, the guide shows only the steps and *Got it*, and moves beside the inspector.
  - If a panel is open on a narrower screen, the guide becomes a bar between the top band and the panels. The bar shows only the current step and *Got it*. If the screen is 780 px to 1023 px wide and at most 500 px high, the guide hides while a panel is open.
  - If the hold screen is open, the guide is the same bar above the hold screen.
  - In a multiplayer match, the multiplayer panel is always open. On a screen less than 1024 px wide, the guide is always the bar, or hidden by the rule for screens 780 px to 1023 px wide.
  - In the full guide, the current step has a gold highlight.
  - The current step is step 3 after the first march. A march counts if a warband of the player is on a different hex than at the start of the turn. A split, a regiment transfer or Field Drill does not count. A warband that the player splits off in the turn counts only through its move order. A move order in the order list also counts. In a multiplayer match, move orders wait in that list until the turn resolves. Otherwise, the current step is step 2 after the first order, or while a warband is selected and the hold screen is closed. Otherwise, the current step is step 1.
  - Step 1 names the open hold. If no hold screen is open, step 1 names the capital.
  - The goal line lists only the victory paths that are on. If no path is on, the line says so.
  - On phones without an open panel, the guide is below the top band, so the minimap and the camera buttons stay free.
- **Victory Paths** (set at match creation; all paths default on). Multiplayer games use the default rules: all paths on and the default renown target.
  - **High King**: a faction wins with a strict majority of the full holds on the map, and at least 3 of them. If the map has fewer than 3 full holds, the faction needs all of them. Full holds of its vassals count for the overlord.
    - With 2 or 3 full holds, a faction needs all of them.
    - Only full holds count. Captured villages and founded settlements do not count, neither for the owner nor for the total.
    - Faith Hegemony counts the same holds as High King.
    - Saga of Renown needs at least one settlement of any kind.
  - **Faith Hegemony**: factions that chose the same faith path (Convert to Christianity or Resist & Fight Christianity) hold enough full holds to meet the High King threshold. Freedom of Faith (Syncretic) does not qualify. One faction in that group must hold more than half of the group's full holds and hold the most. A tie gives no win. Old Ways (no path chosen) does not qualify.
  - **Saga of Renown**: a faction wins when it reaches the renown target. The default target is 2000 for 2 or 3 factions, and 3000 for 4 or more factions. A player can set a different target. If no faction reaches it, the highest-renown faction wins at the end of Turn 480 (40 years). Only factions that hold at least one settlement qualify. The Saga counts the current renown. A tradition unlock spends renown, so it delays the Saga.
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
- **Settlement Window**: The window has five tabs: Overview, Build, Recruit, Population and Defense. Use the arrow keys to move between tabs. The window opens on the last tab that you used.
  - The Build tab shows a card for the central chain. The card shows the next tier, its cost, its build time and what it unlocks.
  - Point at a unit name in the Recruit tab, or move focus to it. A card shows attack, defense, men, speed, range, upkeep, training time, role, strengths and weaknesses.
- **Costs**: A resource that you cannot pay is red. Point at it to see how much you need and how much you have.
- **Building Chains**: Farmstead/Wharf/Granary, Lumber Camp/Iron Mine, Trading Post/Shipyard, **Training Yard** (enables unit training & decay halt; tier 2 is the **Huskarl Mead Hall**), Palisade/Stone Rampart, Runestone/Skald Hall (Scholars), Norse Hof *or* Christian Stave Church/Monastery Abbey, Thrall Quarters, Thrall Huts/Turf Longhouses, Thing Assembly.
- **Two Construction Tracks**: Each settlement has a **Civil** track (food, resources, trade, faith, scholars) and a **Military** track (Training Yard / Huskarl Mead Hall, Archery Range, Shipyard, Palisade). Each turn, a settlement can start or expand one building per track.
- **Army Recruitment (Total War Style)**: Troops are recruited directly inside the **Army View** by any Lord-led army stationed in or adjacent to (`hexDistance <= 1`) a friendly, unbesieged settlement. Moving out of range cancels active recruitment with a refund (100% same-turn, 50% later).
  - **Fractional-Turn Recruitment**: Recruitment runs in quarter-turns (`4` quarter-turns = 1 turn, boosted by Lord Blue-Line *Muster Master*, *Encamp* stance, and Hall Tier 3+/5). Unused progress carries over to the next queued unit so multiple light units finish in 1 turn, while apex evolutions take at most 3 turns. Completed regiments spawn at full strength into the recruiting army (up to `12` regiments per warband).
  - **Unit Families & Evolutions** (15 distinct Norse units across 6 families, all with distinct Rust/WASM combat stats, mounted charges, and anti-mounted spear defense):
    - *Shield Line*: Fyrd Spearmen (`0.5t`, Training Yard 1) → Shieldmaidens (`1.0t`, Training Yard 1) → Valkyrie Chosen (`2.5t`, Huskarl Mead Hall 2).
    - *Heavy Infantry*: Hird Warriors (`0.5t`, Hall 1) → Dane-Axe Raiders (`1.25t`, Bog Iron Pit 1) → Royal Huskarls (`2.5t`, Huskarl Mead Hall 2) & Ulfhednar Berserkers (`2.0t`, Huskarl Mead Hall 2).
    - *Ranged*: Norse Archers (`0.75t`, Archery Range 1) → Fjord Longbowmen (`1.5t`, Fletcher's Guild 2).
    - *Mounted*: Steppe Outriders (`0.75t`, Paddock & Stables 1) → Jarl's Cataphracts (`2.0t`, Warhorse Stud 2) → Valkyrie Lancers (`3.0t`, Royal Riding Hall 3).
    - *Recon*: Raven Scouts (`0.25t`, Hall 1).
    - *Seafarers*: Ship Crews (`0.75t`, Shipyard 1) → Drakkar Reavers (`1.75t`, Great Longship Yard 2).
  - **Lords, Leveling & 3-Line Skill Tree**: Armies are led by Lords (`Jarl Warlord`, `Shield-Valkyrie`, `Seidr-Skald`, `Sea-King Outrider`), raised from the Hold's *Muster* tab or appointed to leaderless bands. Lords gain XP from battles, captures, raids, and turns (up to Level 15) and spend skill points across 3 vertical lines: **Blue** (Campaign & Logistics), **Red** (Army Mastery), and **Yellow** (Martial & Command), directly feeding combat bonuses into the Rust/WASM simulator and auto-resolve.
  - **Army Stances & Casualty Replenishment**: Armies switch among *March*, *Forced March* (+35% MP), *Encamp & Muster* (heals anywhere on land, avoids winter attrition, +0.25t/turn recruitment speed), *Field Drill*, and *Ambush*. Damaged regiments replenish automatically near friendly holds (outside winter) or when encamped. Tier II/III units carry silver upkeep reduced by Lord *Quartermaster*.

- **Gear by Building Tier**: Each building tier above the unit minimum adds one gear tier to new recruits. Faction gear caps the result. Existing regiments keep their gear.
- **Thralls**: A hold stores thralls. Voyages and raids add thralls. Thralls add crop and timber output and revolt risk. Every `10` thralls eat `1` Food each season. A hold can sell thralls for 20 Silver each. A hold can free thralls for 1 renown each; freed thralls become Karls.
- **Thrall Housing**: *Thrall Huts* and *Turf Longhouses* raise thralls over time. Thrall Huts house `40` thralls and add `6` thralls each season. Turf Longhouses house `65` thralls and add `9` thralls each season.
  - Growth stops at the housing limit and at the population cap.
  - Growth stops during a siege, a famine, or low cohesion.
  - Thralls above the housing limit stay, but the houses add no more.
- **Feasts**: A hold holds a feast once every 5 turns. A feast costs food and silver. Food is 20 plus 4 per 10 Karls. Silver is 30 plus 6 per 10 Karls. A feast gives +3 renown and +10 cohesion, capped at 100.
- **Resources**:
  - **Food** (per-settlement Granary stockpile for winter & sieges + upkeep). Food above the granary cap converts to Silver at 2 food per Silver each month. Besieged holds do not convert.
  - **Hoard upkeep**: Each month, a faction loses one tenth of its Silver above `3000`. The amount rounds down. The loss applies after income and research. It applies before voyage loot, vassal tribute and village tribute.
  - **Goods** (Timber, Iron/Ore, Stone).
  - **Valuables** (Hacksilver/Silver, Prestige/Renown).
- **Social Strata**:
  - **Karls (Freemen)**: Core economic & levy base; sensitive to food, cohesion, and faith.
  - **Thralls (Slaves)**: Acquired via raids or events; high raw output, food upkeep, drives non-linear **Slave Revolt Risk** based on `thrall_share`.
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
| Tribute | The village stays a village and pays 4 Silver and 3 food each turn. It does not count for victory. |

- A warband that is stronger than the militia demands tribute for free. A weaker warband pays 50 Silver.
- The village panel says when you pay, and what the village pays you each turn.
- A tribute demand costs no men. A village with a patron refuses a second demand.
- A raid, capture or raze by any faction ends the tribute. The patron loses 10 renown for a raid or raze of its tributary.
- The tribute lapses if the patron holds no settlement. Food does not reach a besieged home settlement.
- The raid thrall roll depends on the seed, the turn and the village. The engine preview shows the exact result.

#### Founding Settlements
- A warband on open land leads settlers from one of the faction's settlements.
- Select **Found settlement…** to open a dialog. The dialog shows the site, the costs, the requirements and what you get. Select **Found settlement** to confirm. Press Escape to close the dialog.
- The site must be 4 hexes or more from each settlement and village that your faction sees.
- The check uses your sight at the start of the turn and the sight of the founding warband at the site. A settlement or village that you do not see does not block the site.
- In multiplayer, the order queue checks only what you saw at the start of the turn. If the founding warband sees a settlement or village near the site after its move, the founding fails.

| Cost | First founding | Each later founding adds |
| :--- | :---: | :---: |
| Silver (treasury) | 300 | 200 |
| Timber (treasury) | 150 | 100 |
| Food (source settlement) | 120 | 60 |
| Karls (source settlement) | 60 | 0 |

- The source settlement keeps at least 40 Karls.
- A faction waits 24 turns between foundings.
- A founded settlement starts with 40 Karls and grows like other colonies.
- The name of a founded settlement comes from a fixed list. If one of your own settlements has the same name, the name gets a number. Rival settlements do not change the name, so a rival hold can have the same name.
- Captured villages and founded settlements cannot hold feasts.
- An order of another faction can make a founding invalid in the same turn. For example, a pillage takes the food of the settlers. The engine then skips the founding and logs a `COMMAND_SKIPPED` event with the reason. The founding costs nothing.

### 3.3 Dual Progression Trees & Equipment
1. **Tradition & Legacy Tree (Deed-Driven "Technology Tree")**
   - Funded by **Renown / Mastery Points** earned from milestones, battles/raids, the seasonal renown deed (+5 renown for every faction at each season start), and dilemmas.
   - Four branches: *Way of the Sea* (travel speed, ocean endurance), *Way of the Axe* (combat doctrines, raid loot, higher training cap), *Way of the Thing* (diplomatic reach, assimilation, cohesion), *Way of the Hearth* (winter resilience, craftsman XP).
2. **Craft & Science Tree (Scholar-Driven "Science Tree")**
   - Driven by assigned **Scholars / Runemasters / Master Smiths** producing Research/turn.
   - Unlocks concrete hardware: Ships (*Coastal Boat → Karve → Knarr → Drakkar*), Metallurgy (*Wood/Bone → Bog Iron → Steel → Mail & Dane Axes*), Engineering (*Palisades → Rams/Towers → Stone Keeps*), Agriculture & Navigation (*Iron Plow, Sunstone, Herbal Medicine*).
3. **Equipment Progression**: Early units use primitive gear and coastal boats; unlocking and forging better tiers upgrades unit stats and unlocks elite classes (*Huskarls*, *Berserkers*, *Heavy Archers*, *Drakkar Fleets*).

**Tree screen**: each card has the height of the tallest card in the tree. No card cuts off its text. The tree area scrolls in both directions.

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
  - Open *Split / Exchange* to show the regiment checkboxes.
  - *Unite* moves all regiments of the selected warband into an own warband on the same or an adjacent tile. It follows the rules for *Transfer*. The button shows the reason if the two warbands cannot unite.
  - *Transfer* moves the selected regiments to an own warband on the same or an adjacent tile. The target holds at most `8` regiments. If no regiment stays, the old warband merges into the target.
  - A merge is not possible if both warbands have a commander.
  - A split or a transfer to an adjacent tile costs the MP of that step. Without enough MP, the regiments cannot move.
  - The receiving warband keeps the lower of its own MP and the MP that the moving regiments have left after the step.
  - Warbands that are embarked, on a voyage, in *Field Drill*, or besieging cannot reorganise.
  - A split cannot be undone, like a move. A transfer and a unite are undoable until End Turn.
  - In a multiplayer turn, splits, transfers and unites resolve before moves.
- **Land Pillage**: A landed warband adjacent to an enemy settlement can pillage it. A settlement cannot be pillaged again for `6` turns.
- **Voyages**: An embarked warband beside a friendly hold with a harbour can sail off the map.
  - Start a voyage from the warband panel. Provisions cost `20` food from the hold and `30` Silver.
  - A voyaging warband is off the map. It cannot be attacked or seen, and it pays no upkeep.
  - A returning warband gets the movement points of the coming season.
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

- **Fog setting**: the player sets fog of war on or off when a match starts. The default is on. The host sets it for a multiplayer match. Saves keep it. It cannot change during a match.
- **3-Tier Visibility**:
  1. `UNEXPLORED` (black/dark shroud)
  2. `FOG` (terrain & static settlements dimmed; armies hidden)
  3. `VISIBLE` (live terrain, armies, structures)
- **Fog memory**: a rival hold, a village or a ruin that you saw stays on the map in its last seen state when it goes out of sight. It disappears when you see its hex again and it is gone. Single-player saves and auto-saves keep this memory. Multiplayer saves do not keep it.
- **Vision & Stealth**: Standard warband (`1` clear + `1` fog); Hills and Watchtower tiles (`+1` vision); Scouts (`+2` vision + **detect hidden units in Dense Forest**). Dense Forests block LoS beyond them and conceal stationed warbands for ambushes.

### 3.8 Elaborate Combat, Naval & Siege Simulator (Rust/WASM)
Implemented inside **`packages/sim-wasm` (Rust)** using **deterministic integer / basis-point math** (no cross-platform floating-point variance):
- **Battle Board**: A land battle runs on a grid of 24 columns and 12 rows. Each regiment is one marker on one cell. The attacker deploys in columns 0–3. The defender deploys in columns 20–23. A regiment without a position gets a default line formation.
- **Tick-Based Resolution (up to 40 ticks)**: In each tick, each regiment picks the nearest enemy, moves, shoots or fights. Speed sets the cells per tick. Archers shoot up to 7 cells and Scouts up to 4 cells. Melee happens only between adjacent cells. A hit from the side or the rear of the target gets a flank bonus. A regiment that routs lowers the morale of friendly regiments within 2 cells. Routed regiments flee to their own board edge. The sim keeps armor vs pierce, stamina, morale, terrain, elevation, river crossing, gear tier and soldier XP ranks. Each replay frame stores the cell, count and state of every regiment.
- **Forest Ambush on the Board**: In Dense Forest, the side with the *Forest Ambush* doctrine can deploy anywhere outside the enemy zone. Its markers stay hidden until they come within 2 cells of an enemy. If the other side has Scouts, the markers are not hidden. The other side shoots no opening volley.
- **Battle Screen**: Before the fight, the player drags or taps own markers inside the own deploy zone. The screen shows the move range, the bow range and the distance to the nearest enemy. Enemy markers show only if the player sees the enemy warband on the map. Each doctrine, order and phase has a short plain-language explanation. The replay moves the markers on the board. A live battle does not let the player pick the enemy doctrine. The replay starts when the player sounds the war horn. The player can pause it, step through it and move the tick slider.
- **Group Orders**: Each regiment has one order: *Skirmish*, *Focus Ranged*, *Hold* or *Engage*. *Engage* advances on the nearest enemy and hits harder in melee. It does not move to the side or the rear on purpose. Your regiments start with a default order:
  - Archers and Raven Scouts: *Skirmish*.
  - Fyrd Spearmen: *Hold*.
  - All other regiments: *Engage*.
  - If each of your regiments would hold, they all get *Engage*. An army that only holds does not attack.
- **Field Attack**: A warband with movement points left can attack an adjacent hostile warband that it can see. In single player, the attack opens the battle screen. The enemy picks its doctrine and deployment from its bot personality. The siege assault and Sally Out screens use the same rule for the bot side. In multiplayer, the attack is a command that the engine resolves with auto-resolve, so no peer sends a battle result. The client remembers the last board cell of each regiment in local storage and uses it as the start position in the next battle. A remembered cell outside the deploy zone is dropped.
- **Naval Battles**: Ship class speed/hull (*Karve / Knarr / Drakkar*), coastal vs open sea, tactics (*Arrow Exchange*, *Ramming Run*, *Grapple & Board* using embarked warriors).
- **Auto-Resolve**: Bots do not use the tick simulator. The engine resolves their battles from unit count, gear, fortification, height, river crossing, rations and a seeded roll of plus or minus 15%.
- **Multi-Turn Sieges**: Encirclement cuts external food/water (coastal towns also need Naval Blockade). Tracks **Provisions** and Defender **Rationing Policy** (*Full / Half / Starvation* — extending survival turns at explicit penalties to garrison combat efficiency, worker output, morale, and unrest). Supports siege equipment construction, Sally Out, Starve Out, and Wall Assault.
- **Stale Siege Orders**: An order of another faction can lift a siege or capture the hold earlier in the turn. The engine then ignores a ration order or a siege equipment order for that siege. The order costs nothing and logs no event. If an own order lifts the siege first, the engine skips the later order and logs a `COMMAND_SKIPPED` event.

### 3.9 Diplomacy, Covert Politics & AI Bots
- **Treaties**: Non-Aggression, Trade Pact, Defensive Pact, Full Alliance, Vassalage/Tribute, War, Peace Treaty.
- **Peace Truce**: A Peace Treaty starts a truce of 45 turns. Neither faction can declare war during the truce. A call to arms does not break a truce. A bot waits 20 more turns after a truce ends before it declares war on the same faction. A human player has no wait.
- **Bot Peace**: Merchant and Steadfast bots accept peace only if their strength is below 80% of the proposer, or the war is 30 turns old. Cunning bots use a war age of 15. The rule for the coalition leader has priority.
- **Berserker Peace**: A Berserker accepts peace only if its strength is below 65% of the proposer, or if it fights 2 or more wars. The rule for the coalition leader has priority.
- **Bot Peace Offers**: A bot offers peace in these cases. The bot also must not be in its proposal cooldown, unless the war is new. The enemy must hold a settlement. The rule for the coalition leader has priority (see *Bot Coalition*).
  - Merchant: the war is 80 turns old.
  - Steadfast: the war is 80 turns old, or its strength is below 70% of the enemy.
  - Cunning: the war is 15 turns old and its strength is below 80% of the enemy.
  - Berserker: the war is 15 turns old and its strength is below 55% of the enemy.
  - Zealot: see *Zealot Peace*.
- **Zealot Peace**: A Zealot accepts peace from each faction that is not a faith rival. It accepts peace from a faith rival only if its strength is below 80% of the rival. It offers peace after 15 turns of war if its strength is below 60% of the enemy. The faith does not change this offer. The rule for the coalition leader has priority over both rules.
  - Rivals of a Christian Zealot are Resist & Fight and Old Ways factions.
  - Rivals of a Resist & Fight Zealot are Christian and Syncretic factions.
  - A Zealot on the Old Ways or the Syncretic path has no faith rival.
- **Bot Battles**: A bot attacks an adjacent hostile warband on land if its strength ratio is high enough. The ratios are Berserker 1.0, Zealot 1.2, Steadfast 1.25, Merchant 1.3 and Cunning 1.3.
- **Bot Defense**: A defending bot holds a Shield Wall. Berserker and Zealot bots are aggressive. On defense they keep their Wedge Charge and Engage orders. A Cunning bot in dense forest uses Forest Ambush, with hold orders on defense.
- **Bot Sallies**: An aggressive bot does not wait out a siege. It sallies out of a besieged hold if its garrison ratio reaches its battle ratio. It plans the sally after its other orders. It does not sally in these cases:
  - A garrison warband drills, has orders, or is in another battle.
  - The besieger has orders or is in another battle.
  - Another own warband moves into the hold.
  - An own settlement next to the hold falls in the same turn.
  - The bot resolves a dilemma in the same turn.
  - The besieger has a queued assault on the hold.
  - A queued order lifts the siege in the same turn.
  - The besieger defends a hold that the bot assaults in the same turn.

  If a sally fails, the bot predicts a capture only if the besieger survives and no defender is left. The defenders include regiments that stay home because of the 12-regiment limit.
- **Bot Assaults**: A bot assaults a besieged hold if its ratio exceeds the battle ratio by 0.2. The siege must be 21 turns old. The age is 56 turns after any faction holds 2 full holds. If a queued assault or sally targets a hold, the bot gives no orders to the garrison of that hold.
- **Bot Siege Starts**: A bot starts a siege only if the besieger can storm the hold. The check counts full siege equipment and uses the assault ratio. If the check fails, the bot can pillage.
- **Bot Siege Equipment**: A bot builds equipment only while the current equipment does not reach the assault ratio.
- **Bot Besiegers**: A bot does not attack a field warband if the predicted battle ends its own siege.
- **Bot Founding Check**: Before a bot founds, it applies the earlier orders of the turn. It founds only if the source hold still has enough food and Karls.
- **Bot Proposals**: A bot sends no proposal to a faction for 20 turns after the last diplomatic action between the two. This rule applies only while the two have no treaty. A war declaration does not start this wait. A rejected peace proposal starts it. A trust change from a covert operation does not start this wait.
- **Bot Queued Orders**: A bot plans with the queued orders of the factions that act before it in the turn. It predicts the result of each queued battle and assault. For this, it replays the earlier orders with the rules of the turn:
  - If a queued assault captures a hold, the bot gives no orders for that hold.
  - If a queued battle or assault ends a siege, the bot gives no orders for that siege. This includes a siege that another queued order starts in the same turn.
  - The bot ignores queued orders of a faction that is not in the game.
  - A queued order that the rules reject changes nothing in the prediction. This includes a battle that a new treaty blocks.
- **Bot Coalition**: While a coalition exists, a bot declares war only on the leader. A bot that has no war slot gets one slot. A bot offers or accepts peace with the leader only below 50% of the leader's strength.
- **Bot Lone Rival**: If a bot has only one rival, it does not propose or accept a military pact. A Zealot then ignores the faith condition for war.
- **Covert Ops**: Spies & bribed insiders execute *Gather Intel*, *Sabotage Stores* (combos with sieges), *Sow Discord*, *Incite Unrest*, *Bribe Gatekeeper*.
  - Under fog of war, you can target only the rival holds that you saw.
  - If the target hold has a new owner, the operation fails. You pay the cost and the cooldown starts.
- **5 Bot Personalities** (running via shared `GameCommand` API inside Web Worker): *Berserker Raider*, *Cunning Opportunist*, *Merchant Jarl*, *Steadfast Builder*, and *Faith Zealot*.
- **Bot Seat Order**: The start positions on Twin Fjords mirror each other across the map axis. Each turn, the planner and the command resolver rotate the faction order. The rotation uses the turn number, so every peer computes the same order.
- **Bot Voyages**: A bot sends an embarked warband on a voyage only while its faction is in no war. Neutral relations allow a voyage. A warband on a harbour hold can board a ship. A bot holds a feast when food and Silver allow it. A bot declares no war before turn 12. In a 2-faction game, a bot declares no war before turn 42.
- **Bot March Range**: If a bot changes its faith path or cult, the new movement limit applies in the same turn. The bot plans its marches with this limit.
- **Bot Buildings**: Each personality has its own building order. A Merchant builds a Thing Assembly and no Runestone.
- **Bot War Marches**: Berserker, Opportunist and Zealot bots march on their enemies. A Merchant marches at army strength 260. A Steadfast marches at strength 420, or when its hold is under siege. In a 2-faction game, every bot marches.
- **Bot Duels**: In a 2-faction game, a bot does not propose or accept a military pact or Vassalage with its only rival.
- **Bot Villages**: A bot captures villages up to a personality limit (Berserker 1, Opportunist 1, Merchant 3, Steadfast 4, Zealot 4). A bot with 1 village settlement demands tribute from up to 3 villages first. A Berserker never demands tribute. After the limit, a Berserker razes villages under 40 population (and 10% of others) or raids, a Zealot razes, and the others raid. A bot does not attack its own tributary. A bot marches to a village within 9 hexes of its home when it has no war march.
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
        Net["WebRTC Full-Mesh + Hostless Turn Sync"]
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
├── docs/                     # Design (this file) and relay deploy guide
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
└── .github/workflows/          # ci.yml: tests and sharded E2E. deploy.yml: unit tests and GitHub Pages deploy on v* tags of commits on main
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

Other budgets that tests guard:

| Check | Budget |
| :--- | :--- |
| Terrain mesh build | < 120 ms |
| 100 land and 50 naval battles in the board sim | < 250 ms |
| Board sim and auto-resolve agree on the winner | ≥ 75% of seeded matchups |

### 4.3 Tamper-Resistant Save Format (`.raventide`)
- **Pipeline inside `packages/sim-wasm`**:
  1. Canonicalize the payload JSON + attach metadata header (`formatVersion`, `gameVersion`, `turn`, `year`, `season`, `mapId`, `stateHash`, `mode: sp|mp`, optional MP chain fields `genesisChainHash`, `finalChainHash`, `chainLength`).
     - The payload is an envelope. Single-player: `{ state, marchOrder?, sightMemory? }`. Multiplayer: `{ state, turnHashChain, marchOrder? }`.
     - `sightMemory` is a list of `{ factionId, holds, sites }`, one entry for each viewing faction. `holds` are the last seen rival settlements. `sites` are `{ coord, village }` entries for the remembered villages and ruins. A site in fog that you never saw clearly is stored as a village named "Village". Decode rejects an unknown or repeated faction, an own hold, an invalid settlement or village, a village that is not on its site, or an unknown key.
     - `marchOrder` is `{ warbandId, destination, turn }`. Decode rejects an order for an unknown warband, a bad coordinate, a turn after the save turn, or an unknown key.
     - The current `formatVersion` is 4. The `GameState` `schemaVersion` is 4. Older saves do not load.
  2. Compress payload (`flate2` deflate).
  3. Generate random 16-byte `salt` + 12-byte `nonce` (sourced from browser CSPRNG passed into WASM).
  4. Derive 256-bit key via HKDF-SHA256 from `(compiled build key material inside WASM, salt, header AAD)`.
  5. Encrypt with **AES-256-GCM** using header as Associated Authenticated Data (AAD) — simultaneously hiding plaintext and cryptographically authenticating every byte of header + payload.
  6. Output compact binary `.raventide` file (magic bytes `RVTD` + version + salt + nonce + header + ciphertext + 16-byte GCM tag).
- **Security Guarantee**: Prevents casual text/hex editing, stat tweaking, and silent file corruption (any single-bit modification fails GCM authentication and displays a clear *"Save file corrupted or tampered"* error). Client-side encryption cannot stop determined reverse-engineering, so multiplayer also validates peer turn hash chains.

### 4.4 Serverless Hostless P2P Multiplayer
- **Full Mesh WebRTC `DataChannel`** (up to `16` players, `MAX_MP_PLAYERS`) with room-code signaling. Signaling uses a WebSocket relay (default `wss://relay.raventi.de`, deploy guide in `docs/relay-deploy.md`) or manual SDP copy/paste. Peers use public STUN servers by default.
- **Simultaneous Turn Commit-Reveal**: Every peer broadcasts `SHA-256(turnCommands + turnNonce)` → once all active peers commit, everyone reveals commands → all peers run the deterministic turn batch. The peers then compare `stateHash` automatically. Players do not compare hashes. The hash is visible only in the Debug section of the Settings menu.
- **Automatic Host Migration**: Deterministic lowest active `peerId` coordinates late-join/reconnect snapshot handoff. If the original creator disconnects, gameplay continues seamlessly without crashing; disconnected slots wait for reconnect or accept voted AI Bot takeover.
