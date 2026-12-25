https://peterkuo.github.io/code-defuse/

# Code Defuse · 零連線雙機密語拆彈 (`v001 · Beta`)

Zero-server two-phone cooperative bomb defusal game synced purely by a **4-character deterministic mission code** (FNV-1a hash → Mulberry32 PRNG). No internet connection, no WebRTC, no backend required.

## How to Play

1. Two players open **Code Defuse** on separate phones (even completely offline).
2. Enter the exact same **4-character code** (e.g., `K7M2`), tap **Daily** for today's shared challenge, or tap **Share / QR** so your teammate opens the Expert Manual directly.
3. Choose roles:
   - **Defuser (拆彈員)**: Sees the bomb casing (`SN`, batteries, `CAR`/`FRK`/`SIG` indicator LEDs), a `3:00` countdown timer, 3 strike pips, and 3 interactive modules:
     - **01 · Wires** (4–6 matte colored wires with shape markers for color-blind accessibility)
     - **02 · Symbol Keypad** (2×2 tactile grid of 4 crisp geometric SVG symbols)
     - **03 · Frequency Dial** (rotary 6-detent oscillator dial with band code `α/β/γ/δ` and 3 status LEDs; supports drag with `touch-action: none`, stepper buttons, and keyboard arrows)
   - **Expert (手冊員)**: Sees a visual, zero-prose Field Manual synced deterministically to the same 4-char code — ordered wire rule tree, 3 unique-match symbol columns, and a frequency lookup matrix with a conditional shift badge.
4. Solve all 3 modules before `00:00` with fewer than 3 strikes. Copy the remaining-seconds report card when finished.

## Audio & Privacy

- Procedural **WebAudio** sound synthesis (`audio.js`): relay tick, metallic wire snip, switch click, dial detent, module-solved triad chord, strike buzzer, victory chime, and detonation sub-bass boom. Unlocks on first user gesture with a persistent mute button in the top bar.
- Pure static HTML/CSS/JS with zero external CDNs, zero external images, and zero external audio files.
- On the official site (`https://peterkuo.github.io/code-defuse/`), [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/code-defuse/` without URL query parameters (`?code=...&role=expert` is never sent). Offline launches and downloaded HTML files disable counting.
- Only language preference, mute preference, and local clear/daily-best stats are saved in `localStorage`.

## Updates and Offline Use

Browser tabs check for a new release on open/reload. Installed Home Screen apps check only when you press **? → Check for updates and install** and never reload during an active bomb countdown. Use **Ctrl+S / ⌘S** or **? → Download offline HTML** to save a fixed standalone copy.

## Development

Requires Node.js 22.15+ (or 24+) and Git.

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## Author & License

by TaiOne — [MIT License](LICENSE) · [Handoff](docs/HANDOFF.md) · [Rights](docs/RIGHTS.md)
