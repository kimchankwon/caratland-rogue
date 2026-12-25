# MINITEEN in Carat Land: Hushfall

A room-by-room action roguelike for the browser. You play as one of the 13 MINITEEN, or Bongbongee, and fight through 17 stages, one for each SEVENTEEN release from 17 Carat to 17 Is Right Here.

Play it at https://hushfall-caratland.netlify.app or https://kimchankwon.github.io/caratland-rogue/

- 14 characters, each with their own skill and ultimate, in three fighting styles by unit
- 17 stages, each with its own floor, props, music and song event, with bosses at stages 6, 12 and 17
- Fourteen themed dungeons to choose between after each room, each with its own entrance, rules and prize, plus the Carat Zone shop to spend crystals in
- Dungeons come back as remixes with a twist, and rooms can bring a secret mission or a visit from BONGBONGEE
- Four difficulties, from Easy to Extreme
- Light sticks to switch on: inside the ring you hit harder and charge your ultimate faster
- Cards in four elements, with a bonus when you hold three of the same one
- Keyboard and mouse, gamepad, or touch

## Controls

| | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD | Left thumb |
| Attack | Hold click, or J | Big button |
| Dash | Space or Shift | Arrows |
| Skill | E or right click | Star |
| Ultimate | R or F | Diamond |
| Pause | Escape | Pause button |

## Run it

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes the site to `dist`. `npm run playtest` runs a bot against the dev server and prints frame times (it needs Google Chrome installed). Add `-- --dungeon=mine --stage=4` to start in one dungeon.

## iPhone app

`ios` holds a landscape iPhone app with the whole game inside, so it opens offline. `npm run ios` builds the game into it (needs Node 24). [docs/ios.md](docs/ios.md) has the steps for TestFlight.

## How it is built

Vite, TypeScript and three.js. There is no game engine.

- `src/plush.ts` gives each supplied character picture a soft cushioned shape that faces the camera
- `src/fx.ts` holds the instanced particles, shards, decals and damage numbers
- `src/stage.ts` is the renderer, bloom, camera and automatic quality control
- `src/kits.ts` has the 14 skills and 14 ultimates
- `src/audio.ts` synthesises every sound and the music in the browser
- `src/eras.ts`, `src/floors.ts`, `src/props.ts` and `src/setpieces.ts` hold the look and song event of each stage
- `src/dungeons.ts` describes each dungeon and draws its entrance, props and walls, and `src/delve.ts` runs its rules (carts, shock panels, the bonfire, the clock). `src/guests.ts` handles visits and secret missions
- `src/songs.ts` has two original chiptune tracks per stage: side A follows the tempo, key and style of the album's title track, side B does the same for a B-side, and the tape flips partway through the fight
- `art/vector` holds the character drawings, and `npm run sprites` renders them for the game

The frame rate follows the display, so 120 Hz screens run at 120 fps when the device can keep up. Quality drops by itself on slower devices, and can be fixed in Settings.

## Rights

The MINITEEN characters belong to their owners and are used here under licence. They are not covered by any licence to reuse this code. The monsters, levels, music and sound effects were made for this game.
