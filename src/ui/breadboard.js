import { DEF } from '../components/ic-library.js';
import { icWidth, pinTerminal } from '../simulator/circuit.js';

const CX = column => 50 + column * 30;
const ROW_Y = { a: 230, b: 252, c: 274, d: 296, e: 318, f: 362, g: 384, h: 406, i: 428, j: 450 };
const RAIL_Y = { 't+': 160, 't-': 185, 'b+': 490, 'b-': 515 };

export function terminalPosition(id) {
  let match;
  if (id === 'PSU+') return [40, 50];
  if (id === 'PSUG') return [100, 50];
  if (id === 'CLK') return [100, 105];
  if ((match = id.match(/^P(\d)$/))) return [Number(match[1]) * 60 - 20, 598];
  if ((match = id.match(/^SW(\d+)$/))) return [190 + Number(match[1]) * 68, 598];
  if ((match = id.match(/^L(\d+)$/))) return [190 + Number(match[1]) * 68, 92];
  if ((match = id.match(/^R([tb][+-]):(\d+)$/))) return [CX(Number(match[2])), RAIL_Y[match[1]]];
  match = id.match(/^[TB](\d+)([a-j])$/);
  if (match) return [CX(Number(match[1])), ROW_Y[match[2]]];
  throw new Error(`Unknown terminal: ${id}`);
}

export function boardPoint(event, svg) {
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const matrix = svg.getScreenCTM();
  if (!matrix) return [0, 0];
  const local = point.matrixTransform(matrix.inverse());
  return [local.x, local.y];
}

export function createBoard(svg) {
  svg.innerHTML = '<title>Interactive digital logic breadboard</title><g id="g0"></g><g id="g1"></g><g id="g2"></g>';
  const g0 = svg.querySelector('#g0');
  const g2 = svg.querySelector('#g2');
  let base = '';
  let hitTargets = '';
  base += '<rect x="30" y="125" width="940" height="420" rx="12" fill="var(--board-surface)" stroke="var(--border)"/>';
  base += '<rect x="30" y="328" width="940" height="24" fill="var(--board-gap)"/>';
  base += '<rect x="10" y="22" width="125" height="93" rx="8" fill="var(--panel-strong)" stroke="var(--border)"/>';
  base += '<rect x="145" y="22" width="850" height="93" rx="8" fill="var(--panel-strong)" stroke="var(--border)"/>';
  base += '<rect x="10" y="565" width="125" height="185" rx="8" fill="var(--panel-strong)" stroke="var(--border)"/>';
  base += '<rect x="145" y="565" width="850" height="185" rx="8" fill="var(--panel-strong)" stroke="var(--border)"/>';
  base += '<g fill="var(--muted)" font-size="10" font-weight="700" letter-spacing=".7"><text x="12" y="14">POWER SUPPLY</text><text x="147" y="14">LOGIC OUTPUTS</text><text x="12" y="559">PULSE / CLOCK</text><text x="147" y="559">LOGIC INPUTS</text></g>';
  base += '<g fill="var(--muted)" font-size="10"><text x="28" y="38">+5V</text><text x="88" y="38">GND</text><text x="110" y="109">CLK</text><text x="32" y="676">P1</text><text x="92" y="676">P2</text></g>';

  for (let index = 0; index < 12; index++) {
    const x = 190 + index * 68;
    base += `<text x="${x}" y="38" text-anchor="middle" font-size="10" fill="var(--muted)">D${index + 1}</text>`;
    base += `<text x="${x}" y="584" text-anchor="middle" font-size="10" fill="var(--muted)">D${index + 1}</text>`;
    base += `<circle cx="${x}" cy="598" r="5" fill="#397ce3"/><circle cx="${x}" cy="92" r="5" fill="#9ca3af"/>`;
    hitTargets += `<circle data-t="SW${index}" cx="${x}" cy="598" r="11"/><circle data-t="L${index}" cx="${x}" cy="92" r="11"/>`;
  }
  base += '<circle cx="40" cy="50" r="5" fill="#e5484d"/><circle cx="100" cy="50" r="5" fill="#111827"/><circle cx="40" cy="598" r="5" fill="#397ce3"/><circle cx="100" cy="598" r="5" fill="#397ce3"/>';
  hitTargets += '<circle data-t="PSU+" cx="40" cy="50" r="11"/><circle data-t="PSUG" cx="100" cy="50" r="11"/><circle data-t="CLK" cx="100" cy="105" r="11"/><circle data-t="P1" cx="40" cy="598" r="11"/><circle data-t="P2" cx="100" cy="598" r="11"/>';

  for (const rail of Object.keys(RAIL_Y)) {
    const y = RAIL_Y[rail];
    base += `<text x="36" y="${y + 4}" font-size="12" font-weight="800" fill="${rail[1] === '+' ? '#e5484d' : 'var(--muted)'}">${rail[1] === '+' ? '+' : '−'}</text>`;
    for (let column = 0; column < 30; column++) {
      base += `<circle cx="${CX(column)}" cy="${y}" r="4" fill="var(--hole)"/>`;
      hitTargets += `<circle data-t="R${rail}:${column}" cx="${CX(column)}" cy="${y}" r="9"/>`;
    }
  }

  for (const row of Object.keys(ROW_Y)) {
    const y = ROW_Y[row];
    base += `<text x="38" y="${y + 4}" font-size="9" fill="var(--muted)">${row.toUpperCase()}</text>`;
    for (let column = 0; column < 30; column++) {
      base += `<circle cx="${CX(column)}" cy="${y}" r="4" fill="var(--hole)"/>`;
      hitTargets += `<circle data-t="${row < 'f' ? 'T' : 'B'}${column}${row}" cx="${CX(column)}" cy="${y}" r="9"/>`;
      if (row === 'a' || row === 'j') base += `<text x="${CX(column)}" y="${row === 'a' ? 218 : 468}" font-size="8" text-anchor="middle" fill="var(--muted)">${column + 1}</text>`;
    }
  }
  g0.innerHTML = base;
  g2.innerHTML = `<g class="terminal-hit-area" fill="transparent" stroke="transparent">${hitTargets}</g>`;
}

const WIRE_PALETTE = ['#397ce3', '#15966a', '#d97706', '#9557d8', '#0b8fa6', '#d34c8c', '#6b7280'];
function wireColor(a, b, id) {
  const ends = [a, b];
  if (ends.some(x => x === 'PSU+' || /^R[tb]\+/.test(x))) return '#e5484d';
  if (ends.some(x => x === 'PSUG' || /^R[tb]-/.test(x))) return '#475569';
  return WIRE_PALETTE[id % WIRE_PALETTE.length];
}

export function createWire(a, b, id) {
  return { id, a, b, color: wireColor(a, b, id) };
}

export function canPlaceIC(state, column, type, ignoreId = null) {
  const width = icWidth(type);
  if (!Number.isInteger(column) || column < 0 || column + width > 30) return { ok: false, reason: 'IC must fit entirely on the breadboard.' };
  const overlap = state.ics.some(ic => ic.id !== ignoreId && column < ic.col + icWidth(ic.type) && ic.col < column + width);
  if (overlap) return { ok: false, reason: 'ICs cannot overlap.' };
  const occupied = new Set();
  for (let pin = 1; pin <= DEF[type].pins; pin++) occupied.add(pinTerminal({ type, col: column }, pin));
  if (state.wires.some(wire => occupied.has(wire.a) || occupied.has(wire.b))) return { ok: false, reason: 'Remove wires from the holes occupied by this IC first.' };
  return { ok: true };
}

export function drawBoard({ svg, state, simulation, selected, pending, mouse }) {
  const g1 = svg.querySelector('#g1');
  let markup = '';
  state.ics.forEach((ic, index) => {
    const definition = DEF[ic.type];
    const firstX = CX(ic.col) - 14;
    const lastX = CX(ic.col + icWidth(ic.type) - 1) + 14;
    const isSelected = selected?.type === 'ic' && selected.id === ic.id;
    const powered = simulation.reports.find(report => report.id === ic.id)?.powered;
    markup += `<g class="chip" data-ic="${ic.id}"><rect x="${firstX}" y="324" width="${lastX - firstX}" height="32" rx="5" fill="var(--chip)" stroke="${isSelected ? 'var(--accent)' : 'var(--chip-border)'}" stroke-width="${isSelected ? 2.5 : 1.2}"/><path d="M${firstX + 3},340 a6,6 0 0 1 12,0" fill="none" stroke="var(--chip-notch)" stroke-width="2"/><circle cx="${lastX - 8}" cy="332" r="3" fill="${powered ? '#38b26d' : '#e35b5b'}"/><text x="${(firstX + lastX) / 2}" y="345" text-anchor="middle" font-size="10" font-weight="800" fill="#f8fafc" font-family="ui-monospace,monospace">${ic.type}</text>`;
    if (state.settings.showPinLabels) {
      for (let pin = 1; pin <= definition.pins; pin++) {
        const leftSide = pin <= definition.pins / 2;
        const x = leftSide ? CX(ic.col + pin - 1) : CX(ic.col + definition.pins - pin);
        const label = definition.L[pin] || String(pin);
        if (leftSide) markup += `<rect x="${x - 3}" y="354" width="6" height="8" fill="#b8c0cc"/><text x="${x}" y="352" font-size="7" text-anchor="middle" fill="var(--muted)">${label}</text>`;
        else markup += `<rect x="${x - 3}" y="318" width="6" height="8" fill="#b8c0cc"/><text x="${x}" y="334" font-size="7" text-anchor="middle" fill="var(--muted)">${label}</text>`;
      }
    }
    markup += '</g>';
  });

  state.wires.forEach(wire => {
    const a = terminalPosition(wire.a), b = terminalPosition(wire.b);
    const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const path = `M${a[0]},${a[1]} Q${(a[0] + b[0]) / 2},${Math.min(a[1], b[1]) - 12 - distance * 0.06} ${b[0]},${b[1]}`;
    const isSelected = selected?.type === 'wire' && selected.id === wire.id;
    if (isSelected) markup += `<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="10" opacity=".3" pointer-events="none"/>`;
    markup += `<path d="${path}" fill="none" stroke="${wire.color}" stroke-width="4.5" stroke-linecap="round" pointer-events="none"/><path data-wire="${wire.id}" d="${path}" fill="none" stroke="transparent" stroke-width="18" class="wire-hit"/><circle cx="${a[0]}" cy="${a[1]}" r="4" fill="${wire.color}" pointer-events="none"/><circle cx="${b[0]}" cy="${b[1]}" r="4" fill="${wire.color}" pointer-events="none"/>`;
  });

  if (pending) {
    try {
      const start = terminalPosition(pending);
      markup += `<line x1="${start[0]}" y1="${start[1]}" x2="${mouse[0]}" y2="${mouse[1]}" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="6 5" pointer-events="none"/>`;
    } catch { /* Ignore a stale pending terminal during import/reset. */ }
  }

  const powerLamp = state.psu && !simulation.shortCircuit;
  markup += `<g class="psu-switch" data-psu="true"><rect x="25" y="64" width="70" height="30" rx="6" fill="var(--border)"/><rect x="${state.psu ? 65 : 27}" y="66" width="28" height="26" rx="4" fill="${state.psu ? '#15966a' : '#64748b'}"/><text x="60" y="108" text-anchor="middle" font-size="10" font-weight="800" fill="var(--text)">${state.psu ? 'ON' : 'OFF'}</text></g>`;
  markup += `<circle cx="112" cy="79" r="4" fill="${powerLamp ? '#38b26d' : '#64748b'}"/>`;
  markup += `<circle cx="100" cy="105" r="5" fill="${state.clock.level ? '#f59e0b' : '#64748b'}"/>`;

  for (let index = 0; index < 12; index++) {
    const x = 190 + index * 68;
    const value = state.sw[index];
    const led = simulation.leds[index];
    markup += `<g data-switch="${index}" class="logic-switch"><rect x="${x - 14}" y="648" width="28" height="64" rx="7" fill="var(--border)"/><rect x="${x - 10}" y="${value ? 652 : 680}" width="20" height="28" rx="5" fill="${value ? 'var(--accent)' : '#64748b'}"/><text x="${x}" y="732" text-anchor="middle" font-size="11" font-weight="800" fill="var(--text)">${value}</text></g>`;
    markup += `<circle cx="${x}" cy="58" r="12" fill="${led === 1 ? '#ef4444' : led === 0 ? '#334155' : '#64748b'}" stroke="var(--border)"/><text x="${x}" y="81" text-anchor="middle" font-size="9" fill="var(--muted)">${led === 'X' ? 'X' : led}</text>`;
  }
  for (let index = 0; index < 2; index++) {
    markup += `<circle data-pulse="${index}" cx="${40 + index * 60}" cy="640" r="17" fill="${state.p[index] ? 'var(--accent)' : '#64748b'}" stroke="var(--border)" stroke-width="3"/>`;
  }
  g1.innerHTML = markup;
}
