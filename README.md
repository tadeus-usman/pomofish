# Pomofish

A calm pomodoro timer for a second monitor, drawn over a live ASCII clownfish aquarium.
Plain HTML/JavaScript, no build step, no server code, no accounts. Everything stays in your browser.

## Run

```
python3 -m http.server 8000      # any static server works
# open http://localhost:8000
```

Press `F` for fullscreen. (The screen Wake Lock, the offline mode and "install" need `https` or `localhost`.)

## Phone and install (PWA)

- Works on phones: the setup form and the control buttons are real buttons you can tap; the scene switches to a
  portrait layout.
- **Offline + install:** the app registers a service worker, so after the first visit it opens without a network, and
  browsers offer "Install app" (Chrome/Edge/Android; on iOS use Share > Add to Home Screen). There is also an
  "install app" button on the setup screen when the browser allows it.
- A phone cannot reach `localhost` on your computer. To use it on a phone, host the folder over https, for example with
  **GitHub Pages** (repo Settings > Pages > Deploy from branch `main`, folder `/`). Opening `http://<your-pc-ip>:8000`
  on the same Wi-Fi works for a look, but without install/offline/wake lock because it is not https.
- Updates: the service worker is network-first, so you get new files whenever you are online. Bump `VERSION` in
  `service-worker.js` to drop old caches.
- Icons are one frame of the real scene (clownfish in front of the anemone), rendered by `tools/icon.html`
  (open it through a local server, e.g. `http://localhost:8000/tools/icon.html`, and save the four download links into `icons/`).

## Use

1. Pick a scene (aquarium or canopy), focus length (15/25/45/60 min), sessions (1/2/3/4/6/8), break length (3/5/10 min) and a clock font (pixel or tall).
2. `Space` starts. When a phase ends, the timer waits for you (`Space`) and the scene light dims gently.
3. The session survives a page refresh.

| Key | Action |
| --- | --- |
| `Space` | start / pause / resume (on a phone: the buttons at the bottom) |
| `R` / `S` | reset / skip the current phase |
| `Esc` `Esc` | leave the session (back to setup) |
| `C` | switch scene: aquarium / canopy |
| `T` | clock font: pixel / tall |
| `[` `]` | scene speed |
| `E` | eco mode (15 fps) |
| `F` / `H` / `G` | fullscreen / hide HUD / glow |
| `A` | about and credits |

## Test

```
node --test tests/
```

## Credits

The aquarium is a JavaScript port of **"Clownfish & anemone"** from
[ASCII Lab](https://github.com/sapozhkov/ascii-lab-public) by Aleksandr Sapozhkov
([@ascii.lab](https://www.instagram.com/ascii.lab/)), used under the MIT License.
See [`LICENSE-ascii-lab.txt`](LICENSE-ascii-lab.txt). The original composition was inspired by a photo by
Nhobgood on Wikimedia Commons.

The **canopy** scene (`src/scene/canopy.js`) is inspired by ASCII Lab's "Bird in the Canopy" (the forest crowns, sun glare
and light shafts through mist, without the bird). It is a new lightweight implementation written from scratch, with no code
copied: noise fields instead of the original C++ ray tracer.

Code in the aquarium files of `src/scene/` is derived from the original Python renderer. The timer (`src/timer/`),
interface (`src/ui/`), PWA files and glue code (`src/main.js`) are new.
