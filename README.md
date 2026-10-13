# HIVE QUEEN — Defend the Colony

A top-down minimalist action-roguelike hive defense game. You are **The Queen** — a cybernetic hive mother who commands drone swarms, breeds reinforcements from fallen intruders, upgrades her colony's stats, and defends her hive's resources against realistic bee threats across a 12-room hive, all the way to a multi-phase Hornet Queen boss.

Beyond the core loop, the game includes drone **castes**, a **squad command** system (rally, split, and commit autonomous groups), **pheromone stances**, a **drone cap with overflow-empowerment**, procedural **sound and music**, **save/continue**, a **game-over screen**, three **difficulty modes**, **Royal Lineage** meta-progression between runs, an in-game **bestiary** with first-encounter cinematics, and a skippable, cinematic first-run **tutorial**.

## Project Structure

```
hive-queen/
├── hive_queen.html              # Page markup; loads src/main.js
├── level_editor.html            # Visual room editor (saves rooms into src/ under npm run dev)
├── archive/                     # Old standalone variants, kept for reference (not built)
├── src/
│   ├── main.js                  # Boot, fixed-timestep game loop, dev room check
│   ├── style.css
│   ├── config.js                # C constants
│   ├── platform/                # canvas, native bridge (save/load/vibrate)
│   ├── audio/                   # procedural sfx + ambient music
│   ├── core/                    # input, particles, physics
│   ├── render/                  # sprite drawing
│   ├── meta/                    # royal lineage, difficulty, bestiary
│   ├── story/                   # cinematic cards, tutorial
│   ├── swarm/                   # stances, drone stats, breed + consume menus
│   ├── entities/                # drone, corpse, pickup, enemy + robber/zombie/bird/boss
│   ├── world/                   # world, waves, buildRooms (linear CHAIN)
│   │   └── rooms/               # one file per room, listed in rooms/index.js
│   ├── game/                    # Game object (state, save, damage, kills), draw + minimap
│   │   └── update/              # Game.update() phases, run in order each tick
│   └── ui/                      # title, pause menu + panels, game over, victory, lineage
├── vite.config.js               # Dev server + single-file build
├── tools/vite-room-writer.js    # Dev-only endpoint the level editor saves through
├── ROADMAP.txt                  # Expansion & improvement roadmap
└── README.md
```

### Planned: Native C++/Android port (not yet implemented)

A native port is on the roadmap (item 5.6) but has **not been started** — none of
the files below exist in the repo yet. The intended layout:

```
hive-queen/
├── cpp/                         # PLANNED — does not exist yet
│   ├── CMakeLists.txt           # Android NDK build config
│   ├── include/hive_queen.h     # Core types, interfaces, constants
│   └── src/
│       ├── entities.cpp         # Entity classes + particle system
│       ├── game.cpp             # Main loop, physics, world
│       └── android_bridge.cpp   # JNI bridge for Android
└── android/GameActivity.kt      # PLANNED — Android Activity (WebView + Native)
```

## Controls

The control scheme separates the **queen** (WASD) from the **swarm** (arrow keys), so you can pilot the queen and maneuver drones independently.

| Action | Keyboard | Touch |
|--------|----------|-------|
| Move the Queen | WASD (8-directional) | D-pad |
| Steer the Swarm (rally point) | Arrow keys | — |
| Split — fraction of the swarm to command | 1–5 (all / half / third / quarter / floor) | — |
| Caste — select a whole caste to rally | 6–0 (6 soldiers, 7 nurses, 8 foragers, 9 guards, 0 workers) | — |
| Commit / recall autonomous squads | `+` commit, `−` recall all | — |
| Sting / Inject (seed corpse or emergency inject) | Space | ATK button |
| Consume drone (opens a caste picker; heal / +1 max HP) | X / Z | EAT button |
| Royal Jelly regen (breed 1 drone for 1 jelly) | V | — |
| Jelly Shell (spend 3 jelly, absorb next 2 hits) | C | — |
| Pheromone stance (DEFEND / HUNT / HARVEST) | Tab | — |
| Skip a cinematic (disables tutorials + cutaways) | Hold X | Hold EAT |
| Pause | Escape | ESC button |

**Space is context-sensitive:** on a corpse it opens the breed menu (or emergency-inject when you're out of workers); otherwise it stings. A corpse within 30px always claims the press. **The queen cannot harvest resources** — forager drones do that (see Resource Harvesting).

## Core Mechanics

### Queen Movement
Top-down 8-directional movement with friction-based sliding. The camera always centers on the queen, scrolling across rooms larger than the viewport.

### Drone Swarm
A fresh run starts with **24 drones** — 16 workers plus 2 each of soldier, nurse, forager, and guard — that orbit the queen automatically. Drones auto-target and attack nearby enemies on contact, dealing damage based on the Drone ATK stat. Drones have their own HP, attack, defense, and speed stats that can be upgraded.

### Drone Castes
Regenerated drones can hatch as one of five castes (chosen in the breed menu). Only **workers** can ever be spent on upgrades — specialist castes are permanent.

| Caste | Fights? | Traits |
|-------|---------|--------|
| **Worker** | Yes | Baseline drone. The only caste that can be invested in upgrades or consumed. |
| **Soldier** | Yes | 2× attack, +1 HP, wider engage range. Refuses to be eaten. |
| **Nurse** | No | Passively heals the queen on a timer that scales with nurse count. Tight orbit. |
| **Forager** | No | Auto-harvests nearby resource tiles (+8 honey / +2 jelly). |
| **Guard** | Yes | +1 HP, 1.8× orbit radius, engages threats first at long range. |

### Drone Cap & Overflow
The swarm is capped at **100 drones**. Breeding past the cap isn't wasted: each surplus drone **doubles a living drone of the same caste** (least-buffed first, up to ×8). This buff is **temporary** — it lives on the individual drone, is never saved, and dies when that drone dies (unlike permanent stat upgrades). Buffed drones wear a pulsing gold aura. The breed menu warns in red when you're at the cap, and the first time you fill it a short cinematic explains the mechanic.

### Stinger Attack
The queen's personal weapon (**Space**, when not next to a corpse). Deals 2 base damage, boosted by the Queen ATK multiplier. Has a **Desperate Mode** — when the queen has zero drones AND zero usable corpses, the stinger powers up: 4 base damage, faster cooldown, wider hitbox, red plasma visual effect, and a pulsing red aura.

### Corpse Seeding & Breed Menu
When an enemy dies, it leaves a corpse (default 60 seconds; scaled by difficulty). Walk near a corpse and press **Space** to open the breed menu. A pulsing prompt appears when you're in range.

**Phase 1 — Choose Upgrade:** Select from 8 options using ↑↓, then confirm with Space.

**Phase 2 — Choose Amount:** Adjust how many *workers* to invest using ←→, then confirm.

**Phase 3 (Regenerate only) — Choose Caste:** Pick which caste the new drones hatch as (Worker / Soldier / Nurse / Forager / Guard).

### Upgrade Options (8 total)

| # | Upgrade | Effect | Cost |
|---|---------|--------|------|
| 1 | ❂ REGENERATE | Breed new drones (see curve below); pick their caste | All invested workers consumed |
| 2 | ♥ DRONE HP | +1% drone hit points per worker invested | Yield-scaled partial return after incubation |
| 3 | ⚔ DRONE ATK | +1% drone damage per worker invested | Yield-scaled partial return after incubation |
| 4 | ⚨ DRONE DEF | +1% drone damage reduction per worker invested | Yield-scaled partial return after incubation |
| 5 | ⚡ DRONE SPD | +1% drone movement speed per worker invested | Yield-scaled partial return after incubation |
| 6 | ♕ QUEEN ATK | +1% queen stinger damage per worker invested | Yield-scaled partial return after incubation |
| 7 | ♖ QUEEN DEF | +1% queen damage reduction per worker invested | Yield-scaled partial return after incubation |
| 8 | ✦ YIELD | +1% breeding output multiplier per worker invested | Yield-scaled partial return after incubation |

**Cost mechanic (stat upgrades):** All invested workers are consumed immediately. After incubation (~4 seconds), a fraction return from the corpse: `floor(count × yield / 2)`, capped at 90%. At base 120% yield that's a 60% return; raising Yield improves it. The rest are permanently lost. The live return percentage is shown in the menu.

**Regenerate curve:** Output is `round((n + 4·ln(1 + n/2)) × yield × elite)` — early drones pay back ~3× each, tailing toward ~1× for big batches. At base yield: 1→3, 2→6, 3→8, 5→12, 10→21, 24→41. Breeding from an **elite** corpse adds +50%.

**Yield starts at 120%.** Each Yield upgrade adds 1% per worker invested.

### Squad Command (Rally & Commit)
The swarm can be split off from the queen and ordered around as an independent unit:

- **Steer** the rally point with the arrow keys — drones detach and orbit/fight/forage around their station. Steer the rally back onto the queen (or press `−`) to recall.
- **Select scope** with the number row: **6–0** pick a whole caste, **1–5** take a fraction of the current scope. Selections *compose* — press 6 then 2 to send half the soldiers.
- **Commit** the rallied group with `+` — it becomes an autonomous **squad**: fighters hunt enemies room-wide until none remain; committed foragers roam and keep harvesting. Committing reattaches the rally so you can order more groups. `−` recalls all squads; changing rooms recalls them automatically (with a "squads rejoin" notice). Committed drones fly a gold pennant, and the HUD shows the squad count.

### Pheromone Stances
Press **Tab** to cycle the swarm's stance: **DEFEND** (tight orbit, normal engagement) / **HUNT** (wider orbit, aggressively chase enemies) / **HARVEST** (every non-nurse drone gathers resources). The current stance shows in the HUD and persists in the save.

### Royal Jelly Abilities
- **Regen (V):** spend 1 royal jelly to instantly breed 1 fresh drone.
- **Jelly Shell (C):** spend 3 royal jelly for a shield bubble that absorbs the next 2 hits (covers contact, hazards, and the bee-eater).

### Emergency Injection
When the queen has no spendable workers (specialists don't count) but HP > 1, she can sacrifice HP on a corpse instead. Opens the breed menu with HP as currency, with a red "EMERGENCY INJECT" UI and live HP preview.

### Consume Drone
Press **X / Z** to consume a drone: heals 1 HP, or grants +1 max HP if already full. This opens a **caste picker** so you choose which caste to spend (soldiers are never listed — they refuse to be eaten). When only one eatable caste is available it consumes directly, skipping the menu.

### Resource Harvesting
Rooms contain **honeycomb cells** (amber hexagons) and **royal jelly cells** (purple hexagons). **The queen cannot collect them herself** — resources are gathered by your drones:
- **Forager drones** auto-harvest resource tiles near the queen (+8 honey / +2 jelly each).
- The **HARVEST pheromone stance** (Tab) puts every non-nurse drone to gathering.

Pressing Space on a resource tile just shows a reminder that foragers do the gathering. Resources are harvest-only — no passive generation. Enemies will raid unprotected honeycomb and royal jelly, so keep your foragers alive and defended.

## Enemy Types

All enemies are realistic bee threats. Most target resources first by default, switching to the queen only when hit by a drone (aggro). Two exceptions: **wasps** always target the queen, and the **Varroa Mite** hunts your support drones (foragers and nurses).

### Core Raiders

| Enemy | HP | Speed | Damage | Behavior |
|-------|----|-------|--------|----------|
| **Giant Hornet** | 5 | 0.9 | 2 | Flies. Powerful. Targets resources, switches to queen when aggro'd. Orange-black with mandibles. |
| **Yellow Jacket Wasp** | 2 | 1.4 | 1 | Flies fast. Always targets the queen regardless of aggro. Yellow-black stripes. |
| **Varroa Mite** | 6 | 0.5 | 1 | Ground. Tanky parasite. Hunts your **forager & nurse** drones and devours them on contact, chasing at 2.2× speed; ignores resources. Falls back to creeping at the queen if no support drones remain. Reddish-brown with legs. |
| **Wax Moth** | 1 | 0.9 | 1 | Flies. Fragile but sneaky. Targets honeycomb. Pale dusty wings with antennae. |
| **Small Hive Beetle** | 3 | 0.5 | 1 | Ground. Dark shiny shell. Targets both honeycomb and royal jelly. |

### Special Threats

- **Robber Bee** — fast; steals a honeycomb tile and flees toward the nearest portal carrying a visible honey blob. Kill it for 2 guaranteed honey drops; let it escape and the honey is gone.
- **Zombie Fly (Apocephalus)** — seeks out corpses and burrows in (8-second timer). Breeding the corpse cures it; if the timer runs out, the corpse reanimates as a hostile **Zombie** drone that hunts the queen and leaves no corpse. An elite corpse yields an elite zombie.
- **Bee-Eater Bird** — an environmental hazard in open-air rooms. Telegraphs a growing shadow, then dive-bombs, snatching up to 2 orbit drones (or hitting a lone queen). 8–16 second cooldown between dives.

### Elite Variants
Any enemy has a chance (8–18% by difficulty) to spawn as an **elite**: 2× HP, damage, and XP, a larger sprite with a pulsing violet aura, and a shimmering corpse that yields +50% when bred.

### Boss — The Hornet Queen
The **Wasp Nest** chamber holds a multi-phase boss (60 HP, 3 phases): telegraphed charge attacks (interrupted by walls), summons wasp adds, and an enrage aura below 30% HP. Defeating her triggers the **THE HIVE IS SAFE** victory screen (KEEP PLAYING / TITLE), awards guaranteed royal spoils, and sets a persistent flag so she doesn't respawn.

### Aggro System
- Most enemies prioritize raiding the nearest resource tile (honeycomb or royal jelly)
- When hit by a drone, their `aggro` flag activates permanently and they switch to hunting the queen
- Wasps skip this — they always beeline for the queen
- Varroa Mites ignore resources entirely and hunt forager/nurse drones instead (queen as fallback)
- Enemy speed increases when chasing the queen and the drone count is low

### Aggression Scaling
With fewer drones, ALL enemies become more aggressive toward the queen:
- 0 drones: 220px detect range, 100% aggro chance, up to 1.7× speed
- 10 drones: ~130px range, 60% chance
- 25+ drones: 70px range, 15% chance — enemies mostly patrol

## World Design

Top-down arena-style rooms with organic elliptical boundaries, variable sizes, and hex portal transitions. The camera follows the queen, scrolling across rooms larger than the screen.

### Rooms
The hive is a single linear path of **12 rooms** (a scaled-down proof-of-concept — the codebase defines more, and the path length is just the `CHAIN` array). Each has its own palette, layout, resources, and enemy roster. You begin in the **Queen's Chamber** and work along the chain to the **Wasp Nest** boss arena.

The path (in order): Queen's Chamber (start) → Sky Tunnel → Ancient Hive → Royal Gardens → Honey Stores → Brood Chamber → Flooded Cell → Larva Pits → Pollen Vaults → Hive Entrance → Throne Approach → Wasp Nest (boss). Enemy debuts ramp along the way — moth → wasp → robber → beetle → zombie fly → mite → hornet by Hive Entrance.

**Rooms with special rules:**
- **Queen's Chamber** (start) — honeycomb and royal jelly are placed across the room from the queen's spawn, so you must fly to them and let your foragers gather — teaching the harvest loop.
- **Flooded Cell** — water tiles drag the queen to ~30% speed; flying enemies are unaffected.
- **Throne Approach** — a gauntlet of pillars, thorns, and hornets leading toward the boss.
- **Open-air rooms** (Hive Entrance, Sky Tunnel, Royal Gardens) — patrolled by the dive-bombing Bee-Eater Bird (which wakes only after the boss is beaten).

### Hex Portals
Black pulsing hexagons with golden borders connect rooms. Walk onto a portal to transition to the connected chamber. Rooms have 1-2 portals at their edges. Enemies you clear from a room stay dead for the rest of the run (Empress bonus invaders and boss summons still repopulate).

### Room Shape System
Rooms use elliptical boundary functions with optional sine-wave wobble, creating organic curved hive walls instead of rectangular boxes. Each room has its own width and height in tiles.

## Stat System

All stats are percentage-based multipliers starting at 100% (1.0). Each drone invested adds +1%.

| Stat | Base | Gameplay Effect |
|------|------|----------------|
| Drone HP | 100% | `Math.round(droneHp)` hit points per drone. 150%+ = 2HP. |
| Drone ATK | 100% | `Math.round(droneAtk)` damage per drone hit. |
| Drone DEF | 100% | Incoming damage ÷ droneDef. 200% = half damage taken. |
| Drone SPD | 100% | Direct multiplier on all drone movement. Immediately noticeable. |
| Queen ATK | 100% | Multiplier on stinger damage (2 base, 4 desperate). |
| Queen DEF | 100% | Incoming damage ÷ queenDef for queen. |
| Yield | 120% | Multiplies both the Regenerate output curve and the stat-upgrade return rate. Higher Yield = more drones per breed and a better refund. |

## Difficulty Modes
Selected on the title screen (persists with the run):

| Mode | Feel | Notable rules |
|------|------|---------------|
| **Worker** | Easy | Death soft-respawns at the Queen's Chamber (−5 drones, half honey); corpses last 1.5×; 8% elites. |
| **Queen** | Normal | Baseline balance. |
| **Empress** | Hard | +2 cloned invaders per room, 18% elites, corpses last half as long, 1.5× Royal Lineage points. |

## Progression & Persistence

### Save / Continue
The game autosaves every ~5 seconds and on return to title (stats, resources, level, drones by caste, room, position, visited rooms, stance, difficulty). A **CONTINUE** button on the title screen restores an in-progress run. Death clears the run save.

### Royal Lineage (meta-progression)
Surviving or winning earns **Royal Lineage** points (stored separately, so death never wipes them). Spend them on the title screen for permanent starting bonuses that apply to fresh runs only:

- **Royal Brood** — +2 starting drones
- **Fertile Line** — +5% Yield
- **Thick Carapace** — +1 max HP
- **Potent Venom** — +10% Queen ATK
- **Jelly Affinity** — +2 starting royal jelly

### Game Over & Victory
Death ends the run with a **THE QUEEN HAS FALLEN** screen: a death-cause message ("Slain by a Giant Hornet in the Brood Chamber"), a stats recap (kills, drones bred, honey/jelly, rooms, level, time), and RETRY / RETURN TO TITLE. Defeating the Hornet Queen shows the victory screen with the option to keep playing.

### Tutorial
The first-run tutorial has two parts and runs once (tracked in localStorage):

1. **Caste showcase** — a frozen cinematic that zooms in on each of the five castes with its role and traits.
2. **Hands-on steps** — a 13-step contextual banner covering movement, stinging, foraging, breeding, spending workers, **consuming a drone**, and the full squad workflow (rally → split → commit → recall). Each step advances on the real action.

It's also laced with **first-encounter cinematics** that fire the first time you do a thing: opening the breed menu (a zoom-in on each of the 8 upgrade options and their costs), gathering **honey**, gathering **royal jelly** (covering V-regen and the Jelly Shell), **consuming** a drone (a heart pops in to show the heal), and hitting the **drone cap**.

**Hold X** during any cinematic to skip it — this permanently turns off both the tutorial and all new-enemy cutaways (see Bestiary).

### Bestiary & First-Encounter Cinematics
The first time each enemy appears on screen, the world freezes and the camera zooms in on it with a short lore blurb (once per creature, persisted across runs). Every discovered creature is recorded in a **Bestiary** you can open from the pause (ESC) menu. Holding X to skip a tutorial cinematic also disables these cutaways for good.

## Audio
Fully procedural via the Web Audio API — no asset files, preserving the single-file architecture.

- **Sound effects:** 26 procedural sounds wired into combat, harvesting, breeding/hatching, menus, portals, the boss, discoveries, and death.
- **Music:** an ambient hive-hum loop (detuned saw + breathing LFO + wing-buzz noise) with a tension layer that rises with enemy count, aggro, and low queen HP.
- **Mute:** toggle in the pause (ESC) menu; the preference persists to localStorage.

## Technical Details

### Single-File Architecture
The entire game is one HTML file with embedded CSS, JS, and canvas rendering. No external dependencies. Runs in any modern browser.

### Rendering
- 352×240 logical viewport, rendered at 2× internal resolution (704×480) so sprites stay pixel-crisp while canvas text rasterizes at double detail
- Canvas-based sprite rendering with procedural pixel art
- Honeycomb-themed tile system (including water tiles in the Flooded Cell)
- Particle system for combat effects, breeding, harvesting
- Camera system with per-room clamping
- Fixed-timestep logic (60Hz) decoupled from render, so incubation and all timers run identically on 120Hz+ displays

### Physics
- Top-down 2D collision (no gravity)
- 8-directional movement with friction
- Wall collision for queen and enemies
- Distance-based interaction (30px radius for corpse seeding)

### Incubation
Breeding takes ~4 seconds (240 frames). The corpse visually fades during incubation, then bursts with particles when drones emerge.

## Quick Start

**Browser:** `npm install`, then `npm run dev` and open the printed URL
(`/hive_queen.html`). The source uses ES modules, so opening `hive_queen.html`
straight from disk won't work.

**Level editor:** with `npm run dev` running, open `/level_editor.html`. *Save to game*
writes the room to `src/world/rooms/<name>.js` and lists it in `rooms/index.js`;
*Open game room* loads any existing room as a starting point. To put a room on
the path, add its key to `CHAIN` in `src/world/buildRooms.js`. The editor never
overwrites hand-written rooms, only ones it created.

**Single shareable file:** `npm run build` writes `dist/hive_queen.html`, a
self-contained copy of the game that runs by just opening it in any browser.

**Android (planned, not yet implemented):** A native C++/Android port is on the
roadmap (item 5.6) but has not been built. The `cpp/` and `android/` sources it
would require do not exist yet. The intended flows once the port lands:

- **Android Studio (WebView):** Copy the built `dist/hive_queen.html` to `assets/`, use `WebViewGameActivity` as launcher. Set orientation to landscape.
- **Android Studio (NDK):** Copy `cpp/` to `src/main/cpp/`, implement `AndroidRenderer` for your graphics API, use `NativeGameActivity`.
