# Grudgewood

A 3D trap platformer about walking home after a picnic. The forest does not want you to get there.

It's a troll platformer in the style of Trees Hate You and Level Devil, with a bit of Foddian punishment:

- The trail is a 2 m ledge cut into a mountain face, with a sheer drop on one side. Six terraces joined by hairpins.
- There's a trap every few metres: trees that punch, fake floors, logs that drop on your head mid-jump, rocks that fall if you stand still, signs that lie.
- Deaths are instant and respawn takes about a second. A counter keeps score.
- Each zone has one real checkpoint, at its start. The other flags are bait: some ring the bell and save nothing, some slap you, some run away and jump off the cliff.
- Traps change after they get you. A fake floor holds the second time, and a tree that missed you once may swing earlier.

Twelve zones, about 1 km of trail: Picnic Meadow, Pine Wood, The Ledge, Mushroom Hollow, Sumpwater, The Orchard, Crater Lagoon, Rustle Glade, Deadwood, The Watching Wood, Snowline, Home. Four hats are hidden along the way.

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
- `src/terrain.js` solves a heightfield around the trail: trail and pads are fixed, the rest is a harmonic (Laplace) fill. The uphill side gets a wall and the downhill side is carved into a cliff, so stepping off the ledge is a fall.
- `src/traps.js` and `src/zones.js` hold the 25 trap types and where they go.
- `src/player.js` is a kinematic character controller with a ragdoll-ish knockdown state; `src/physics.js` is a heightfield plus boxes and cylinders.

## Credits

Models are CC BY 4.0 from Sketchfab, and music and sound are CC0 from OpenGameArt. The full list is in `src/credits.js` and on the in-game credits screen.
