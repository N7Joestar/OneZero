# OneZero — Digital Logic Lab

A browser-based digital logic breadboard and IC simulator. The project is split into ES modules and runs as a static site: no framework, build system, external CDN, or runtime dependency is required.

## Features

- Interactive breadboard with 30 columns, IC placement, click-to-connect wires, switch inputs, LED outputs, power rails, trainer supply, pulse inputs, and clock terminal.
- IC library with 22 models:
  - **Logic gates:** 7400, 7402, 7404, 7408, 7410, 7411, 7420, 7421, 7430, 7432, 7486.
  - **Combinational logic:** 74138, 74139, 74151, 74157, 7442, 7447, 7483, 7485.
  - **Sequential logic:** 7474, 7476, 74193.
- Live IC pin inspector, pin labels, logic-level probe, truth-table row logger, diagnostics, and waveform history.
- Clock generator (0.5–20 Hz) with single-step pulses.
- Boolean expression parser, truth-table generator, 2–4 variable Karnaugh maps, minimized SOP and POS.
- Nine ready-wired experiments: AND gate, NAND inverter, half adder, 4-bit adder, 74157 mux, 74138 decoder, 7442 BCD decoder, 7447 seven-segment display, and 74193 up counter.
- Save in browser storage, JSON export/import, undo/redo, light/dark themes, responsive layout, and board zoom.

## Run locally

The app uses native JavaScript ES modules. Serve the folder over HTTP rather than opening `index.html` with `file://`:

```bash
cd Prayogshala
python -m http.server 8000
```

Open <http://localhost:8000> in a browser.

## Tests and checks

Node.js 18 or newer is recommended. No package installation is necessary.

```bash
npm test
npm run check
```

The test suite checks IC metadata and pin behaviour, combinational outputs, decoder/multiplexer selection, sequential edge behaviour, counter operation, project import/export validation, Boolean minimization, and all bundled experiments' power/floating-input startup state.

## Publish with GitHub Pages

1. Copy the **contents** of this folder into the root of your GitHub repository (so `index.html`, `src/`, and `styles/` are at the repository root, not one directory deeper).
2. Commit and push the changes to the branch you want to publish.
3. In GitHub, open **Settings → Pages**.
4. Select **Deploy from a branch**, choose the branch (usually `main`) and the folder **`/ (root)`**, then save.
5. Open the Pages URL shown by GitHub after deployment.

Relative module and stylesheet paths are used, so the app works from a GitHub Pages project subpath.

## Simulator model and limitations

This is an educational **logic-level** simulator, not a transistor-level or SPICE simulator. It models LOW, HIGH, unknown/floating (`X`), and output contention. It does not simulate analog voltage, current, propagation delay, fan-out/loading, metastability, thermal behaviour, or real electrical component tolerances. The 7447 model represents active-low logic outputs only; it does not model its open-collector output stage, pull-ups, LED current, or series resistors. Connect its a–g outputs to the monitor terminals L0–L6 respectively.

The 7483 model uses the **74LS83A** pinout (VCC pin 5, GND pin 12); it is not the 74LS283 pinout. The 7474 is positive-edge triggered, the 7476 model is negative-edge triggered, and the 74193 counts on a rising edge of UP or DOWN while the other clock input is held HIGH. See each IC's inspector notes for control polarity and pin details.

Pin numbering and logic functions follow common 74-series DIP packages. Check the exact manufacturer's datasheet for the specific family suffix and manufacturer before using a physical chip.


## Acknowledgements

OneZero is built upon and extends the original
[Prayogshala DLD Lab](https://github.com/Rohankumar2201/Prayogshala-DLD-LAB)
created by [Rohan Kumar](https://github.com/Rohankumar2201).

Full credit to the original author for the foundation and inspiration behind this project.

