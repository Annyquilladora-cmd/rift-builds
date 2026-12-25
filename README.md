# Rift Builds

A build calculator for **RiftStream**, the Twitch/Kick overlay RPG. Import your character by nickname and find out which gems, sets, rings and attributes give you the most Combat Power (FC) or damage.

**Live site:** https://annyquilladora-cmd.github.io/rift-builds/
(The interface is in Brazilian Portuguese, like the game's community. Instructions in Portuguese: [LEIA-ME.md](LEIA-ME.md).)

![Rift Builds: equipment, gem sockets and the gem brush](docs/screenshot.jpg)

> Fan-made project. Not affiliated with RiftStream.

## Features

- **Profile import:** type a Twitch nickname (or `kick:name`) to load level, attributes, equipped items and gems from the game's public API.
- **Gem editor:** a gem "brush" to fill sockets with one click. FC and DPS update instantly, and you can undo any change.
- **Gem optimizer:** finds the best arrangement and suggests the single swaps and tier upgrades that pay off most.
- **Item levels:** change the level of each piece and see the impact on stats and gems.
- **Set ranking:** every set for your class, simulated with your own item levels and gems.
- **Ring ranking:** the best Arcane and Celestial rings for each class, with stats and a utility rating for passives the FC formula doesn't capture.
- **Attribute planner:** how much each attribute level costs and gives, and where to spend a given amount of gold.
- **Progression guide:** alchemy level ranges, a forge level calculator (Epic to Celestial) and the recommended order for Prismatic and Supreme gems.
- **Official pixel art:** item icons, gems and an animated hero wearing your current gear.

## Tech

- Plain HTML, CSS and JavaScript (ES modules). No framework, no build step, no backend.
- Hosted for free on GitHub Pages.
- Everything runs in the browser. The only network call is to the game's public profile API, and builds are saved in the browser's local storage.

### Run locally

```bash
python -m http.server 8000
# open http://localhost:8000
```

## How it works

The stat, gem, set, FC and DPS formulas come from [riftinfos](https://github.com/Nandosts/riftinfos) (ISC license), a community project that documents the game's numbers. Those modules live in `engine/` unchanged, apart from file extensions and a credit header. `calc.js` adds the optimizer, rankings and planners on top, and `app.js` is the interface.

Some values are estimates: pieces marked "estimado" use riftinfos reference curves, and the attribute gold cost is fitted to in-game values (it can be calibrated on the site). Imported pieces use the real values from the game.

## Built with AI assistance

I'm a programming enthusiast, and I built this project with an AI assistant ([Claude](https://claude.ai)). I described what I wanted, checked the numbers against the game, tested every screen and decided what stayed. The AI helped write and explain the code.

## Credits

- Game data, formulas and pixel art extraction: [riftinfos](https://github.com/Nandosts/riftinfos).
- RiftStream, its name and its art belong to their owners. They are used here only to help players plan their builds.
