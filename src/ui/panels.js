import { DEF } from '../components/ic-library.js';
import { pinTerminal } from '../simulator/circuit.js';
import { renderAnalyzer } from '../instruments/logic-analyzer.js';
import { EXPERIMENTS } from './experiments.js';

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const valueLabel = value => value === 1 ? 'HIGH' : value === 0 ? 'LOW' : value === 'C' ? 'CONTENTION' : 'FLOATING';

export function renderLibrary(container, search = '', armed = null) {
  const query = search.trim().toLowerCase();
  const items = Object.values(DEF).filter(def => `${def.n} ${def.desc}`.toLowerCase().includes(query)).sort((a, b) => a.n - b.n);
  const groups = [
    { title: 'Basic logic gates', ids: [7400, 7402, 7404, 7408, 7410, 7411, 7420, 7421, 7430, 7432, 7486] },
    { title: 'Combinational logic', ids: [74138, 74139, 74151, 74157, 7442, 7447, 7483, 7485] },
    { title: 'Sequential logic', ids: [7474, 7476, 74193] }
  ];
  let html = '';
  groups.forEach(group => {
    const subset = items.filter(item => group.ids.includes(item.n));
    if (!subset.length) return;
    html += `<h3 class="library-group-title">${group.title}</h3><div class="library-grid">`;
    subset.forEach(item => {
      html += `<button class="library-item ${armed === item.n ? 'is-armed' : ''}" data-type="${item.n}" title="${escapeHtml(item.desc)}"><span class="ic-number">${item.n}</span><span class="ic-description">${escapeHtml(item.desc)}</span><span class="ic-package">${item.pins}-pin DIP</span></button>`;
    });
    html += '</div>';
  });
  if (!items.length) html = '<p class="empty-state">No ICs match that search.</p>';
  container.innerHTML = html;
}

function renderPinout(ic, def, simulation) {
  let rows = '';
  const half = def.pins / 2;
  for (let pin = 1; pin <= half; pin++) {
    const rightPin = def.pins + 1 - pin;
    const leftValue = simulation.read(pinTerminal(ic, pin));
    const rightValue = simulation.read(pinTerminal(ic, rightPin));
    rows += `<tr><td>${pin}</td><td>${escapeHtml(def.L[pin] || 'NC')}</td><td class="pin-value">${valueLabel(leftValue)}</td><td>${rightPin}</td><td>${escapeHtml(def.L[rightPin] || 'NC')}</td><td class="pin-value">${valueLabel(rightValue)}</td></tr>`;
  }
  return `<div class="table-wrap"><table class="pinout-table"><thead><tr><th>Pin</th><th>Signal</th><th>Level</th><th>Pin</th><th>Signal</th><th>Level</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderTruthTable(def) {
  if (def.tt) {
    const table = def.tt();
    return `<div class="table-wrap"><table><thead><tr>${table.head.map(header => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row => `<tr>${row.map(value => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="table-note">${escapeHtml(table.note)}</p>`;
  }
  const gate = def.gates?.[0];
  if (!gate) return '<p class="muted">No truth table available.</p>';
  const inputs = gate.in;
  if (inputs.length > 4) return '<p class="muted">This IC has a larger function table. See its pin configuration and datasheet notes.</p>';
  const rows = Array.from({ length: 1 << inputs.length }, (_, index) => inputs.map((_, bit) => (index >> (inputs.length - bit - 1)) & 1));
  return `<div class="table-wrap"><table><thead><tr>${inputs.map((pin, i) => `<th>${escapeHtml(def.L[pin] || `I${i + 1}`)}</th>`).join('')}<th>Y</th></tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${value}</td>`).join('')}<td>${gate.fn(row, {})}</td></tr>`).join('')}</tbody></table></div>`;
}

export function renderInspector(container, state, simulation, probeText) {
  const selected = state.selected?.type === 'ic' ? state.ics.find(ic => ic.id === state.selected.id) : null;
  let html = `<div class="panel-section-title"><span>Inspector</span><span class="eyebrow">LIVE STATE</span></div>`;
  if (selected) {
    const def = DEF[selected.type];
    const report = simulation.reports.find(item => item.id === selected.id);
    html += `<div class="selected-chip"><div class="selected-chip-top"><span class="chip-badge">${def.pins}-PIN</span><span class="chip-number">${def.n}</span></div><h3>${escapeHtml(def.desc)}</h3><p class="status-line ${report?.powered ? 'status-good' : 'status-bad'}"><span class="status-dot"></span>${report?.powered ? 'Powered and operating' : 'Unpowered / inactive'}</p><div class="chip-actions"><button data-action="move-left">Move left</button><button data-action="move-right">Move right</button><button data-action="delete-selected" class="button-danger">Remove IC</button></div></div>`;
    html += `<h3 class="section-label">Pin configuration <span class="muted">board orientation · notch left</span></h3>`;
    html += renderPinout(selected, def, simulation);
    html += `<h3 class="section-label">Function / truth table</h3>${renderTruthTable(def)}`;
    if (selected.memory.ff) html += `<div class="memory-readout"><strong>Stored state</strong>${selected.memory.ff.map((ff, index) => `<span>FF${index + 1}: Q=${escapeHtml(ff.q)} · /Q=${escapeHtml(ff.qb)}</span>`).join('')}</div>`;
    if (selected.memory.bits) html += `<div class="memory-readout"><strong>Counter state</strong><span>QD QC QB QA = ${selected.memory.bits.slice().reverse().join(' ')}</span><span>Decimal: ${selected.memory.bits.every(v => v === 0 || v === 1) ? selected.memory.bits.reduce((sum, bit, i) => sum + bit * (2 ** i), 0) : 'unknown'}</span></div>`;
  } else if (state.selected?.type === 'wire') {
    const wire = state.wires.find(item => item.id === state.selected.id);
    html += wire ? `<div class="selected-chip"><span class="chip-badge">WIRE ${wire.id}</span><h3>Selected connection</h3><p class="muted">${escapeHtml(wire.a)} ↔ ${escapeHtml(wire.b)}</p><button data-action="delete-selected" class="button-danger">Remove wire</button></div>` : '<p class="muted">Select a component or wire to inspect it.</p>';
  } else {
    html += `<div class="overview-stats"><div><span>ICs</span><strong>${state.ics.length}</strong></div><div><span>Wires</span><strong>${state.wires.length}</strong></div><div><span>Supply</span><strong class="${state.psu && !simulation.shortCircuit ? 'status-good' : 'status-bad'}">${simulation.shortCircuit ? 'SHORT' : state.psu ? 'ON' : 'OFF'}</strong></div></div><h3 class="section-label">Probe</h3><div class="probe-card">${escapeHtml(probeText || 'Select a terminal to inspect its logic level.')}</div><h3 class="section-label">Getting started</h3><ol class="quick-guide"><li>Select an IC from the library.</li><li>Click an empty breadboard position to place it.</li><li>Connect power pins to +5V and GND rails.</li><li>Connect switches, IC pins and LED outputs.</li><li>Turn the trainer supply ON and test the circuit.</li></ol>`;
  }
  container.innerHTML = html;
}

export function renderTruthLog(container, log) {
  if (!log.length) {
    container.innerHTML = '<div class="empty-state"><strong>No rows logged yet</strong><span>Connect switches and LED outputs, then press “Log row”.</span></div>';
    return;
  }
  const inputColumns = log[0].inputs.map((_, index) => index);
  const outputColumns = log[0].outputs.map((_, index) => index);
  container.innerHTML = `<div class="table-wrap"><table><thead><tr><th>#</th>${inputColumns.map(index => `<th>IN ${index + 1}</th>`).join('')}${outputColumns.map(index => `<th>OUT ${index + 1}</th>`).join('')}</tr></thead><tbody>${log.map((row, index) => `<tr><td>${index + 1}</td>${row.inputs.map(value => `<td>${value}</td>`).join('')}${row.outputs.map(value => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function renderStatus(container, simulation) {
  const messages = [...simulation.messages, ...simulation.structural.filter(item => item.level !== 'success').map(item => ({ level: item.level, text: item.text }))];
  const items = messages.length ? messages : [{ level: 'success', text: 'No simulation errors detected.' }];
  container.innerHTML = items.map(item => `<li class="status-message status-${item.level}"><span class="status-dot"></span><span>${escapeHtml(item.text)}</span></li>`).join('');
}

export function renderLogicPanel(container, result, error = '') {
  if (error) {
    container.innerHTML = `<div class="error-card">${escapeHtml(error)}</div>`;
    return;
  }
  if (!result) {
    container.innerHTML = '<div class="empty-state"><strong>Boolean logic workbench</strong><span>Enter an expression such as <code>A.B + A&apos;C</code>, then generate its truth table, K-map, minimized SOP and POS.</span></div>';
    return;
  }
  const variables = result.variables;
  const rowHead = variables.map(variable => `<th>${variable}</th>`).join('');
  const truthRows = result.rows.map(row => `<tr>${variables.map(variable => `<td>${row[variable]}</td>`).join('')}<td class="logic-output ${row.Y ? 'logic-one' : ''}">${row.Y}</td></tr>`).join('');
  const kmapHeaders = result.columnOrder.map(code => `<th>${code.toString(2).padStart(result.mapColumns, '0')}</th>`).join('');
  const kmapRows = result.kmap.map((row, index) => `<tr><th>${result.rowOrder[index].toString(2).padStart(result.mapRows, '0')}</th>${row.map(value => `<td class="${value ? 'logic-one' : ''}">${value}</td>`).join('')}</tr>`).join('');
  container.innerHTML = `<div class="logic-results-grid"><div><h3 class="section-label">Truth table</h3><div class="table-wrap"><table><thead><tr>${rowHead}<th>Y</th></tr></thead><tbody>${truthRows}</tbody></table></div></div><div><h3 class="section-label">Karnaugh map</h3><div class="table-wrap"><table class="kmap-table"><thead><tr><th></th>${kmapHeaders}</tr></thead><tbody>${kmapRows}</tbody></table></div></div></div><div class="logic-minimized-grid"><div class="minimized-result"><span>Minimized SOP</span><strong>${escapeHtml(result.sop)}</strong><small>Σm(${result.minterms.join(', ')})</small></div><div class="minimized-result"><span>Minimized POS</span><strong>${escapeHtml(result.pos)}</strong><small>ΠM(${result.maxterms.join(', ')})</small></div></div>`;
}

export function renderExperimentList(container) {
  container.innerHTML = EXPERIMENTS.map(experiment => `<article class="experiment-card"><div><span class="eyebrow">${experiment.level}</span><h3>${escapeHtml(experiment.title)}</h3><p>${escapeHtml(experiment.summary)}</p></div><button data-experiment="${experiment.id}" class="button-primary">Load experiment</button></article>`).join('');
}

export function renderSevenSegmentDisplay(container, values) {
  const paths = {
    a: 'M31 8 L79 8 L72 16 L38 16 Z',
    b: 'M82 11 L89 18 L82 45 L74 51 L78 21 Z',
    c: 'M82 56 L89 62 L82 89 L74 83 L78 60 Z',
    d: 'M31 92 L79 92 L72 84 L38 84 Z',
    e: 'M28 56 L36 60 L40 83 L32 89 L25 62 Z',
    f: 'M28 11 L36 21 L40 51 L32 45 L25 18 Z',
    g: 'M38 49 L72 49 L79 55 L72 62 L38 62 L31 55 Z'
  };
  const labels = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  container.innerHTML = `<svg class="seven-segment-svg" viewBox="0 0 112 100" role="img" aria-label="Seven segment display; L0 through L6 map to segments a through g">${labels.map((label, index) => {
    const value = values[index];
    const state = value === 0 ? 'is-on' : value === 1 ? 'is-off' : 'is-unknown';
    return `<path class="seven-segment ${state}" data-segment="${label}" d="${paths[label]}"/>`;
  }).join('')}</svg><div class="seven-segment-readout">${labels.map((label, index) => `<span><b>${label.toUpperCase()}</b> ${valueLabel(values[index])}</span>`).join('')}</div>`;
}

export function renderAnalyzerPanel(svg, samples) {
  const channels = [
    { label: 'CLK', read: sample => sample.clock, color: '#d97706' },
    { label: 'IN 1', read: sample => sample.inputs[0], color: '#397ce3' },
    { label: 'IN 2', read: sample => sample.inputs[1], color: '#15966a' },
    { label: 'OUT 1', read: sample => sample.leds[0], color: '#d34c8c' },
    { label: 'OUT 2', read: sample => sample.leds[1], color: '#9557d8' }
  ];
  renderAnalyzer(svg, samples, channels);
}
