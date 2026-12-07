# Pomofish

A calm pomodoro timer for a second monitor, drawn over a live ASCII clownfish aquarium.
Plain HTML/JavaScript, no build step, no server code, no accounts. Everything stays in your browser.

## Run

```
python3 -m http.server 8000      # any static server works
# open http://localhost:8000
```

Press `F` for fullscreen. (The screen Wake Lock needs `https` or `localhost`.)

## Use

1. Pick focus length (15/25/45/60 min), sessions (1/2/3/4/6/8), break length (3/5/10 min) and a clock font (pixel or tall).
2. `Space` starts. When a phase ends, the timer waits for you (`Space`) and the scene light dims gently.
3. The session survives a page refresh.

| Key | Action |
| --- | --- |
| `Space` | start / pause / resume |
| `R` / `S` | reset / skip the current phase |
| `Esc` `Esc` | leave the session (back to setup) |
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

Code in `src/scene/` is derived from the original Python renderer. The timer (`src/timer/`),
interface (`src/ui/`) and glue code (`src/main.js`) are new.
