# Canvas of Madness

A browser-based 3D first-person psychological horror game built with Three.js/WebGL,
inspired by *Layers of Fear* (2016). Explore a shifting Victorian mansion, gather the
three Masterpiece Ingredients — a **vial of blood**, a **lock of hair**, and a
**bone chisel** — and finish the painting waiting in the central atelier.

Every texture, portrait, and sound is generated procedurally at runtime; the game has
zero external assets and runs natively in any modern browser.

## Running it

The game is plain static HTML/JS (ES modules), so it just needs any static file server:

```bash
npm run serve          # → http://localhost:8080
# or: python3 -m http.server 8080
```

Then open `http://localhost:8080` in a browser. (ES modules cannot load from `file://`,
so a server is required. Three.js itself is pulled from the jsDelivr CDN via an import map.)

## Controls

| Input | Action |
|---|---|
| `W A S D` / arrows | Walk (slow and deliberate — this is a walking simulator) |
| Mouse | Look |
| Left click | Open doors, take items, inspect paintings |
| `Esc` | Pause / release the mouse |

Headphones recommended.

## The Look-Away Engine

The core mechanic is **non-Euclidean geometry shifting** (`js/shifts.js`): geometry is
only ever swapped while the changing region is *outside the player's view frustum*, so
the house is always different when you turn back around.

- **`away` triggers** fire the instant the target is squarely behind you
  (`forward · dirToTarget < -0.35`) while you stand in a trigger zone — walk past a
  doorway and it is bricked over at your back.
- **`stare` triggers** fire while you are pressed close to a bait object (a melting
  painting), which guarantees the entire room is behind you.

The scripted shifts:

1. The long north hallway seals into a **dead end with a massive, melting portrait** —
   and un-seals again later, when the house decides you may leave.
2. The study door you just walked through becomes a **brick wall weeping red paint**,
   while a bookcase drags itself aside to reveal a passage that has no business existing.
3. The music room **flips upside down** behind your back — the piano ends up on the
   ceiling and the bone chisel clatters to the floor.
4. The hallway back to the music room **stretches into an impossible corridor** of
   identical door frames marching into the dark.

## Tech notes

- **`js/world.js`** — mansion geometry, AABB colliders, candlelight, furniture, and the
  pre-built "shifted" room variants the engine swaps in.
- **`js/textures.js`** — procedural canvas art: mahogany floors, peeling damask
  wallpaper, dripping brick, and a seeded generator for disturbing Victorian portraits.
- **`js/shaders.js`** — the melting/dripping paint `ShaderMaterial` (driven by player
  proximity) and a full-screen post pass: film grain, canvas weave, chromatic
  aberration, chiaroscuro vignette, and a "sanity warp" that spikes when the house shifts.
- **`js/audio.js`** — fully synthesized WebAudio: low-frequency drones, floorboard
  creaks, distant weeping, whispers, and discordant piano clusters, spatialized with
  HRTF panners.
- **`js/player.js`** — pointer-lock first-person controller with sliding AABB collision
  and head bob. **`js/shifts.js`** — the look-away engine, room-entry audio sensors,
  and shift-driven furniture animation.
