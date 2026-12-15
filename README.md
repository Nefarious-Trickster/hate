# Grudgewood

A 3D trap platformer about walking home after a picnic. The forest does not want you to get there.

It is a cross between two genres:

- **Troll / trap platformers** (Trees Hate You, Level Devil, Cat Mario). Anything along the path can be a trap: trees that punch, fake floors, checkpoints that run away, signs that lie. Traps often change after the first time they get you.
- **Foddian climbing games** (Getting Over It, Jump King). The route is a switchback up a mountain face. A knock-off or a slip doesn't kill you; it drops you onto the trail below, and you walk it again. The HUD tells you how many metres you lost.

Twelve zones, about 2.3 km of trail and 230 m of climbing: Picnic Meadow, Pine Wood, The Ledge, Mushroom Hollow, Sumpwater, The Orchard, Crater Lagoon, Rustle Glade, Deadwood, The Watching Wood, Snowline, Home. Four hats are hidden along the way.

## Controls

| | |
|---|---|
| Move | WASD / arrow keys |
| Run | Shift |
| Jump | Space |
| Camera | Mouse (click to lock), Q / E, mouse wheel to zoom |
| Change hat | H |
| Pause | Esc / P |

Gamepad and touch are supported.

## Running it

```bash
npm install
npm run dev
```

`npm run build` writes a static build to `dist/`.

## How it's built

- `src/layout.js` lays out the trail with a turtle (straights, arcs, switchbacks, gaps, flat pads).
- `src/terrain.js` solves a heightfield around the trail: trail and pads are fixed, the rest is a harmonic (Laplace) fill, so there are no pits to get stuck in and every fall rolls downhill onto older trail. Uphill sides get a wall profile; downhill sides get pinned low wherever there is lower trail beneath, so they are too steep to stand on.
- `src/traps.js` and `src/zones.js` hold the 24 trap types and where they go.
- `src/player.js` is a kinematic character controller with a ragdoll-ish knockdown state; `src/physics.js` is a heightfield plus boxes and cylinders.

## Credits

Models are CC BY 4.0 from Sketchfab, and music and sound are CC0 from OpenGameArt. The full list is in `src/credits.js` and on the in-game credits screen.
