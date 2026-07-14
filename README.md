# HIVE QUEEN — Defend the Colony

A top-down minimalist action-roguelike hive defense game. You are **The Queen** — a cybernetic hive mother who commands drone swarms, breeds reinforcements from fallen intruders, upgrades her colony's stats, and defends her hive's resources against realistic bee threats across an 18-room hive, all the way to a multi-phase Hornet Queen boss.

Beyond the core loop, the game now includes drone **castes**, a **squad command** system (rally, split, and commit autonomous groups), **pheromone stances**, procedural **sound and music**, **save/continue**, a **game-over screen**, three **difficulty modes**, **Royal Lineage** meta-progression between runs, and a first-run **tutorial**.

## Project Structure

```
hive-queen/
├── hive_queen.html              # Complete playable game (single HTML file)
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

| Action | Keyboard | Touch |
|--------|----------|-------|
| Move | Arrows / WASD (8-directional) | D-pad |
| Sting | X / Z | ATK button |
| Inject (seed corpse / eat drone) | Space / E | INJ button |
| Pause | Escape | ESC button |

## Core Mechanics

### Queen Movement
Top-down 8-directional movement with friction-based sliding. The camera always centers on the queen, scrolling across rooms larger than the viewport.

### Drone Swarm
The queen starts with 12 drones that orbit her automatically. Drones auto-target and attack nearby enemies on contact, dealing damage based on the Drone ATK stat. Drones have their own HP, attack, defense, and speed stats that can be upgraded.

### Stinger Attack
The queen's personal weapon (X/Z). Deals 2 base damage, boosted by the Queen ATK multiplier. Has a **Desperate Mode** — when the queen has zero drones AND zero usable corpses, the stinger powers up: 4 base damage, faster cooldown, wider hitbox, red plasma visual effect, and a pulsing red aura.

### Corpse Seeding & Breed Menu
When an enemy dies, it leaves a corpse (lasts 60 seconds). Walk near a corpse and press **Space** to open the breed menu. A pulsing `[SPACE]` prompt appears when you're in range.

**Phase 1 — Choose Upgrade:** Select from 8 options using ↑↓, then press X/Space to proceed.

**Phase 2 — Choose Amount:** Adjust how many drones to invest using ←→, then confirm with X/Space.

### Upgrade Options (8 total)

| # | Upgrade | Effect | Cost |
|---|---------|--------|------|
| 1 | ❂ REGENERATE | Breed new drones (count × yield multiplier) | All drones consumed |
| 2 | ♥ DRONE HP | +1% drone hit points per drone invested | All consumed, half return after incubation |
| 3 | ⚔ DRONE ATK | +1% drone damage per drone invested | All consumed, half return after incubation |
| 4 | ⚨ DRONE DEF | +1% drone damage reduction per drone invested | All consumed, half return after incubation |
| 5 | ⚡ DRONE SPD | +1% drone movement speed per drone invested | All consumed, half return after incubation |
| 6 | ♕ QUEEN ATK | +1% queen stinger damage per drone invested | All consumed, half return after incubation |
| 7 | ♖ QUEEN DEF | +1% queen damage reduction per drone invested | All consumed, half return after incubation |
| 8 | ✦ YIELD | +1% breeding output multiplier per drone invested | All consumed, half return after incubation |

**Cost mechanic:** For stat upgrades, ALL invested drones are consumed immediately. After the incubation period (~4 seconds), half (rounded down) return from the corpse. The other half are permanently lost. For Regenerate, all invested drones are consumed and `count × yield%` new drones hatch.

**Yield starts at 120%.** Each upgrade adds 1% per drone invested.

### Emergency Injection
When the queen has zero orbit drones but HP > 1, she can sacrifice HP on a corpse instead. Opens the breed menu with HP as currency. Red pulsing "EMERGENCY INJECT" UI with live HP preview.

### Consume Drone
Press Space (when not near a corpse) to consume an orbit drone: heals 1 HP, or grants +1 max HP if already full.

### Resource Harvesting
Rooms contain **honeycomb cells** (amber hexagons) and **royal jelly cells** (purple hexagons). Press attack (X/Z) while standing on a resource tile to harvest it:
- **Honeycomb:** +15 honey, +1 heal
- **Royal Jelly:** +3 royal jelly

Resources are harvest-only — no passive generation. Enemies will raid unprotected resources.

## Enemy Types

All enemies are realistic bee threats. They target resources first by default, switching to target the queen only when hit by a drone (aggro). Wasps are the exception — they always target the queen.

| Enemy | HP | Speed | Damage | Behavior |
|-------|----|-------|--------|----------|
| **Giant Hornet** | 5 | 0.9 | 2 | Flies. Powerful. Targets resources, switches to queen when aggro'd. Orange-black with mandibles. |
| **Yellow Jacket Wasp** | 2 | 1.4 | 1 | Flies fast. Always targets the queen regardless of aggro. Yellow-black stripes. |
| **Varroa Mite** | 6 | 0.3 | 1 | Ground. Very tanky, very slow. Parasitic — targets royal jelly. Reddish-brown with legs. |
| **Wax Moth** | 1 | 0.9 | 1 | Flies. Fragile but sneaky. Targets honeycomb. Pale dusty wings with antennae. |
| **Small Hive Beetle** | 3 | 0.5 | 1 | Ground. Dark shiny shell. Targets both honeycomb and royal jelly. |

### Aggro System
- Enemies prioritize raiding the nearest resource tile (honeycomb or royal jelly)
- When hit by a drone, their `aggro` flag activates permanently and they switch to hunting the queen
- Wasps skip this — they always beeline for the queen
- Enemy speed increases when chasing the queen and the drone count is low

### Aggression Scaling
With fewer drones, ALL enemies become more aggressive toward the queen:
- 0 drones: 220px detect range, 100% aggro chance, up to 1.7× speed
- 10 drones: ~130px range, 60% chance
- 25+ drones: 70px range, 15% chance — enemies mostly patrol

## World Design

Top-down arena-style rooms with organic elliptical boundaries, variable sizes, and hex portal transitions. The camera follows the queen, scrolling across rooms larger than the screen.

### Rooms

| Room | Size (tiles) | Description |
|------|-------------|-------------|
| Queen's Chamber | 30×20 | Oval. Honeycomb cluster center, royal jelly alcove, 1 moth. Starting room. |
| Honey Stores | 35×18 | Wide. Three honeycomb clusters, two royal jelly cells, 5 enemies. |
| Brood Chamber | 28×25 | Tall. Royal jelly nursery, scattered honeycomb, 6 enemies incl. hornet. |
| Hive Entrance | 40×22 | Massive open. Sparse resources, 8 enemies with 2 hornets. Hardest room. |
| Deep Comb | 32×24 | Irregular wobbling walls. Dense honeycomb, 4 royal jelly, 6 enemies. |

### Hex Portals
Black pulsing hexagons with golden borders connect rooms. Walk onto a portal to transition to the connected chamber. Rooms have 1-2 portals at their edges.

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
| Yield | 120% | Breeding output = invested × yield%. 120% base = 12 from 10. |

## Technical Details

### Single-File Architecture
The entire game is one HTML file with embedded CSS, JS, and canvas rendering. No external dependencies. Runs in any modern browser.

### Rendering
- 352×240 viewport scaled to fill screen (pixel-perfect at 2×)
- Canvas-based sprite rendering with procedural pixel art
- Honeycomb-themed tile system with 11 tile types
- Particle system for combat effects, breeding, harvesting
- Camera system with per-room clamping

### Physics
- Top-down 2D collision (no gravity)
- 8-directional movement with friction
- Wall collision for queen and enemies
- Distance-based interaction (30px radius for corpse seeding)

### Incubation
Breeding takes ~4 seconds (240 frames). The corpse visually fades during incubation, then bursts with particles when drones emerge.

## Quick Start

**Browser:** Open `hive_queen.html` in any browser. This is the only supported
way to play today.

**Android (planned, not yet implemented):** A native C++/Android port is on the
roadmap (item 5.6) but has not been built. The `cpp/` and `android/` sources it
would require do not exist yet. The intended flows once the port lands:

- **Android Studio (WebView):** Copy `hive_queen.html` to `assets/`, use `WebViewGameActivity` as launcher. Set orientation to landscape.
- **Android Studio (NDK):** Copy `cpp/` to `src/main/cpp/`, implement `AndroidRenderer` for your graphics API, use `NativeGameActivity`.
