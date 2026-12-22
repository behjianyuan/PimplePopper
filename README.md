# Pimple Popper

Pick a face, pick how bad the breakout is, and pop every last one. Then calm the skin down and see the before and after.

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
| Find the next spot | **Find next** | `N` |
| Turn the head | Drag anywhere else | `←` `→` |
| Zoom | Wheel / pinch | |
| Change tool | Tool bar | `1` to `5` |

## Code map

- `js/main.js`: stage, camera, game flow, input
- `js/head.js`: loads the head, blends face shapes and expressions
- `js/skin.js`: skin, pimple, wound, cream and patch shader
- `js/hair.js`: hair, brows, lashes, eyes
- `js/tools.js`, `js/fx.js`, `js/audio.js`: tools, pus and blood, synthesised sound
- `js/quality.js`: graphics level for desktop and phones; force one with `?q=0`, `?q=1` or `?q=2`
- `js/faces.js`: the six faces; add your own here
- `tools/prepare-head.mjs`: rebuilds `assets/head.bin` from the original model files

## Credits

- Head model: [ICT-FaceKit](https://github.com/USC-ICT/ICT-FaceKit), USC Institute for Creative Technologies, MIT licence (`assets/ICT-FaceKit.LICENSE.txt`). The faces are synthetic blends, not real people.
- [three.js](https://threejs.org), MIT licence (`vendor/three.LICENSE.txt`)
