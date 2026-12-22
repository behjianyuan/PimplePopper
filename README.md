# Pimple Popper

Pick a treatment (pimples, blackheads, facial hair or nose hair), pick a face, pick how bad it is, and clear every last bit. Then calm the skin down and see the before and after.

The Brazilian wax only comes off when you pull fast enough. Too slow and it stays stuck.

It is a plain static site: no build step, no server code, no external requests.

## Play it on GitHub Pages

Repo **Settings > Pages > Deploy from a branch**, choose `main` and `/ (root)`, then save. The game appears at `https://<user>.github.io/PimplePopper/` after a minute or so.

## Run it locally

Browsers block 3D files opened straight from disk, so use any small web server:

    npx serve .

## Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Squeeze | Press and hold a pimple | Hold `Space` |
| Clear blackheads | Hold the loop or vacuum on them, scrape, pluck, or tap to lay a pore strip and peel it when dry | `Space` |
| Remove hair | Drag the tool over it; press and pull with tweezers | `Space` |
| Wax a beard | Drag to spread, then yank the loose end | |
| Wax a nostril | Tap it, wait for it to set, then yank the stick | |
| Find the next spot | **Find next** | `N` |
| Turn the head | Drag bare skin or the background | `←` `→` |
| Zoom | Wheel / pinch | |
| Change tool | Tool bar | `1` to `6` |

## Code map

- `js/main.js`: stage, camera, game flow, input
- `js/head.js`: loads the head, blends face shapes and expressions
- `js/skin.js`: skin, pimple, wound, cream and patch shader
- `js/hair.js`: hair, brows, lashes, eyes
- `js/tools.js`, `js/fx.js`, `js/audio.js`: tools, pus and blood, synthesised sound
- `js/hairgame.js`: hair growth, hair tools, wax and pull speed (`need()` sets how fast is fast enough)
- `js/blackheads.js`: where blackheads grow, plugs and pores
- `js/feel.js`: pain and begging expressions, tears, breathing
- `js/quality.js`: graphics level for desktop and phones; force one with `?q=0`, `?q=1` or `?q=2`
- `js/faces.js`: the six faces; add your own here
- `tools/prepare-head.mjs`: rebuilds `assets/head.bin` from the original model files

## Credits

- Head model: [ICT-FaceKit](https://github.com/USC-ICT/ICT-FaceKit), USC Institute for Creative Technologies, MIT licence (`assets/ICT-FaceKit.LICENSE.txt`). The faces are synthetic blends, not real people.
- [three.js](https://threejs.org), MIT licence (`vendor/three.LICENSE.txt`)
