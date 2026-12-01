import { DEF } from './components/ic-library.js';
import { createDefaultState, createIC, snapshotState, restoreState, History, exportCircuit, importCircuit, icWidth, pinTerminal } from './simulator/circuit.js';
import { simulate } from './simulator/engine.js';
import { analyseExpression } from './simulator/logic-tools.js';
import { ClockInstrument } from './instruments/clock.js';
import { captureSample, resetAnalyzer } from './instruments/logic-analyzer.js';
import { createBoard, boardPoint, drawBoard, canPlaceIC, createWire } from './ui/breadboard.js';
import { renderLibrary, renderInspector, renderTruthLog, renderStatus, renderLogicPanel, renderExperimentList, renderAnalyzerPanel, renderSevenSegmentDisplay } from './ui/panels.js';
import { loadExperiment } from './ui/experiments.js';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'prayogshala-v2-project';
const THEME_KEY = 'prayogshala-theme';

let state = createDefaultState();
let simulation;
let armedType = null;
let selectedTab = 'truth';
let probeText = 'Select a terminal to inspect its logic level.';
let pendingMouse = [0, 0];
let draggingIC = null;
let zoomWidth = 0;
let truthLog = [];
const history = new History(100);
const samples = [];
let logicResult = null;
let logicError = '';
let flashTimer = null;

const board = $('#breadboard');
createBoard(board);

function flash(message, level = 'info') {
  const element = $('#flash');
  element.textContent = message;
  element.dataset.level = level;
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => { element.textContent = ''; }, 3500);
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, snapshotState(state)); }
  catch { /* Local storage may be disabled or full; circuit export remains available. */ }
}

function loadLocalProject() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) Object.assign(state, importCircuit({ schema: 'prayogshala-circuit', version: 1, circuit: JSON.parse(saved) }));
  } catch {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* Storage may be unavailable. */ }
  }
}

function valueDescription(value) {
  if (value === 1) return 'HIGH (1)';
  if (value === 0) return 'LOW (0)';
  if (value === 'C') return 'CONTENTION';
  return 'FLOATING (X)';
}

function refreshClockControls() {
  $('#clock-toggle').textContent = state.clock.running ? 'Stop clock' : 'Start clock';
  $('#clock-frequency').value = String(state.clock.hz);
  $('#clock-frequency-label').textContent = `${state.clock.hz.toFixed(1)} Hz`;
  $('#clock-indicator').textContent = state.clock.level ? 'HIGH' : 'LOW';
  $('#clock-indicator').classList.toggle('is-high', state.clock.level === 1);
}

function renderDock() {
  const tabs = ['truth', 'analyzer', 'logic', 'experiments', 'messages'];
  tabs.forEach(tab => {
    const button = document.querySelector(`[data-tab="${tab}"]`);
    const panel = $(`#panel-${tab}`);
    const active = selectedTab === tab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
    panel.hidden = !active;
  });
  $('#dock-actions').hidden = selectedTab !== 'truth';
  if (selectedTab === 'truth') renderTruthLog($('#truth-log'), truthLog);
  if (selectedTab === 'analyzer') renderAnalyzerPanel($('#logic-analyzer'), samples);
  if (selectedTab === 'logic') renderLogicPanel($('#logic-results'), logicResult, logicError);
  if (selectedTab === 'experiments' && !$('#experiment-list').dataset.ready) {
    renderExperimentList($('#experiment-list'));
    $('#experiment-list').dataset.ready = 'true';
  }
  if (selectedTab === 'messages') renderStatus($('#status-list'), simulation);
}

function render() {
  simulation = simulate(state);
  captureSample(samples, state, simulation);
  drawBoard({ svg: board, state, simulation, selected: state.selected, pending: state.pending, mouse: pendingMouse });
  renderLibrary($('#component-library'), $('#search-ic').value, armedType);
  $('#library-count').textContent = String(Object.keys(DEF).length);
  renderInspector($('#inspector'), state, simulation, probeText);
  renderSevenSegmentDisplay($('#seven-segment-monitor'), Array.from({ length: 7 }, (_, index) => simulation.read(`L${index}`)));
  refreshClockControls();
  renderDock();
  persist();
}

function checkpoint() { history.checkpoint(state); }
function clearSelection() { state.selected = null; }

function addConnection(first, second) {
  if (first === second) return flash('Choose two different terminals.', 'warning');
  if (simulation.net(first) === simulation.net(second)) return flash('These terminals are already on the same electrical node.', 'warning');
  const duplicate = state.wires.some(wire => (wire.a === first && wire.b === second) || (wire.a === second && wire.b === first));
  if (duplicate) return flash('That wire already exists.', 'warning');
  checkpoint();
  state.wires.push(createWire(first, second, state.nextId++));
  state.pending = null;
  state.selected = null;
  render();
}

function placeICAt(point) {
  const column = Math.round((point[0] - 50) / 30 - 3);
  const placement = canPlaceIC(state, column, armedType);
  if (!placement.ok) return flash(placement.reason, 'warning');
  checkpoint();
  const ic = createIC(armedType, state.nextId++, column);
  state.ics.push(ic);
  state.selected = { type: 'ic', id: ic.id };
  flash(`${ic.type} placed on the breadboard.`);
  armedType = null;
  render();
}

function deleteSelected() {
  if (!state.selected) return flash('Select an IC or wire first.', 'warning');
  checkpoint();
  if (state.selected.type === 'ic') {
    const ic = state.ics.find(item => item.id === state.selected.id);
    if (ic) {
      const pinHoles = new Set(Array.from({ length: DEF[ic.type].pins }, (_, index) => pinTerminal(ic, index + 1)));
      state.wires = state.wires.filter(wire => !pinHoles.has(wire.a) && !pinHoles.has(wire.b));
      state.ics = state.ics.filter(item => item.id !== ic.id);
    }
  } else {
    state.wires = state.wires.filter(wire => wire.id !== state.selected.id);
  }
  clearSelection();
  state.pending = null;
  render();
}

function moveSelected(direction) {
  if (state.selected?.type !== 'ic') return flash('Select an IC before moving it.', 'warning');
  const ic = state.ics.find(item => item.id === state.selected.id);
  if (!ic) return;
  const pinHoles = new Set(Array.from({ length: DEF[ic.type].pins }, (_, index) => pinTerminal(ic, index + 1)));
  if (state.wires.some(wire => pinHoles.has(wire.a) || pinHoles.has(wire.b))) return flash('Disconnect this IC before moving it; connected wires are not auto-routed.', 'warning');
  const column = ic.col + direction;
  const placement = canPlaceIC(state, column, ic.type, ic.id);
  if (!placement.ok) return flash(placement.reason, 'warning');
  checkpoint();
  ic.col = column;
  render();
}

function resetCircuit() {
  clock.stop();
  checkpoint();
  state.ics = [];
  state.wires = [];
  state.nextId = 1;
  state.psu = false;
  state.p = [0, 0];
  state.sw = Array(12).fill(0);
  state.clock.level = 0;
  state.selected = null;
  state.pending = null;
  armedType = null;
  truthLog = [];
  resetAnalyzer(samples);
  render();
  flash('Circuit reset.');
}

function saveLocally() {
  persist();
  flash('Project saved in this browser.');
}

function downloadProject() {
  const blob = new Blob([JSON.stringify(exportCircuit(state), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'onezero-circuit.json';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  flash('Circuit exported as JSON.');
}

function importProject(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const incoming = importCircuit(String(reader.result));
      clock.stop();
      checkpoint();
      Object.assign(state, incoming);
      armedType = null;
      truthLog = [];
      resetAnalyzer(samples);
      render();
      flash('Circuit imported successfully.');
    } catch (error) {
      flash(error.message || 'Could not import this circuit file.', 'warning');
    }
  };
  reader.onerror = () => flash('The selected file could not be read.', 'warning');
  reader.readAsText(file);
}

function switchTab(tab) {
  selectedTab = tab;
  renderDock();
}

function logTruthRow() {
  const inputIds = simulation.inputs;
  const outputIds = simulation.outputs;
  truthLog.push({ inputs: inputIds.map(index => state.sw[index]), outputs: outputIds.map(index => simulation.leds[index]) });
  switchTab('truth');
}

function probeTerminal(terminal) {
  const value = simulation.read(terminal);
  probeText = `${terminal} → ${valueDescription(value)}`;
  $('#probe-value').innerHTML = `<span class="status-dot"></span>${probeText}`;
}

function loadDemo(id) {
  try {
    clock.stop();
    checkpoint();
    const next = loadExperiment(id);
    Object.assign(state, next);
    armedType = null;
    truthLog = [];
    resetAnalyzer(samples);
    switchTab('truth');
    render();
    flash('Experiment circuit loaded. Test the switches and clock on the board.');
  } catch (error) {
    flash(error.message || 'Could not load the experiment.', 'warning');
  }
}

const clock = new ClockInstrument(state, () => render());

// Library search and IC selection.
$('#search-ic').addEventListener('input', () => renderLibrary($('#component-library'), $('#search-ic').value, armedType));
$('#component-library').addEventListener('click', event => {
  const item = event.target.closest('[data-type]');
  if (!item) return;
  const type = Number(item.dataset.type);
  armedType = armedType === type ? null : type;
  renderLibrary($('#component-library'), $('#search-ic').value, armedType);
  flash(armedType ? `Selected ${type}. Click a free position on the breadboard.` : 'IC selection cancelled.');
});

// Board interactions: terminal-to-terminal wiring, switches, pulse buttons and IC placement.
board.addEventListener('pointerdown', event => {
  const point = boardPoint(event, board);
  pendingMouse = point;
  const terminal = event.target.closest?.('[data-t]')?.dataset.t;
  const switchElement = event.target.closest?.('[data-switch]');
  const pulseElement = event.target.closest?.('[data-pulse]');
  const icElement = event.target.closest?.('[data-ic]');
  const wireElement = event.target.closest?.('[data-wire]');
  const psuElement = event.target.closest?.('[data-psu]');

  if (armedType && point[1] > 215 && point[1] < 470) {
    placeICAt(point);
    return;
  }
  if (terminal) {
    probeTerminal(terminal);
    if (state.pending && state.pending !== terminal) addConnection(state.pending, terminal);
    else {
      state.pending = state.pending === terminal ? null : terminal;
      drawBoard({ svg: board, state, simulation, selected: state.selected, pending: state.pending, mouse: pendingMouse });
    }
    return;
  }
  if (pulseElement) {
    const index = Number(pulseElement.dataset.pulse);
    state.p[index] = 1;
    render();
    return;
  }
  if (switchElement) {
    const index = Number(switchElement.dataset.switch);
    checkpoint();
    state.sw[index] ^= 1;
    render();
    return;
  }
  if (psuElement) {
    checkpoint();
    state.psu = !state.psu;
    render();
    return;
  }
  if (icElement) {
    const id = Number(icElement.dataset.ic);
    state.selected = { type: 'ic', id };
    draggingIC = { id, startClientX: event.clientX, startClientY: event.clientY };
    render();
    return;
  }
  if (wireElement) {
    state.selected = { type: 'wire', id: Number(wireElement.dataset.wire) };
    render();
    return;
  }
  state.selected = null;
  state.pending = null;
  render();
});

window.addEventListener('pointermove', event => {
  if (state.pending) {
    pendingMouse = boardPoint(event, board);
    drawBoard({ svg: board, state, simulation, selected: state.selected, pending: state.pending, mouse: pendingMouse });
  }
  const hovered = event.target.closest?.('[data-t]')?.dataset.t;
  if (hovered && board.contains(event.target)) probeTerminal(hovered);
});

window.addEventListener('pointerup', event => {
  if (state.p.some(Boolean)) {
    state.p = [0, 0];
    render();
  }
  if (draggingIC) {
    const moved = Math.hypot(event.clientX - draggingIC.startClientX, event.clientY - draggingIC.startClientY) > 7;
    if (moved) {
      const point = boardPoint(event, board);
      const ic = state.ics.find(item => item.id === draggingIC.id);
      if (ic && point[1] > 215 && point[1] < 470) {
        const pinHoles = new Set(Array.from({ length: DEF[ic.type].pins }, (_, index) => pinTerminal(ic, index + 1)));
        if (state.wires.some(wire => pinHoles.has(wire.a) || pinHoles.has(wire.b))) flash('Disconnect this IC before moving it.', 'warning');
        else {
          const column = Math.round((point[0] - 50) / 30 - 3);
          const placement = canPlaceIC(state, column, ic.type, ic.id);
          if (placement.ok && column !== ic.col) { checkpoint(); ic.col = column; }
          else if (!placement.ok) flash(placement.reason, 'warning');
        }
      }
    }
    draggingIC = null;
    render();
  }
});

$('#inspector').addEventListener('click', event => {
  const action = event.target.closest?.('[data-action]')?.dataset.action;
  if (action === 'delete-selected') deleteSelected();
  if (action === 'move-left') moveSelected(-1);
  if (action === 'move-right') moveSelected(1);
});

$('#undo').addEventListener('click', () => { clock.stop(); if (history.undo(state)) render(); else flash('Nothing to undo.'); });
$('#redo').addEventListener('click', () => { clock.stop(); if (history.redo(state)) render(); else flash('Nothing to redo.'); });
$('#delete').addEventListener('click', deleteSelected);
$('#move-left').addEventListener('click', () => moveSelected(-1));
$('#move-right').addEventListener('click', () => moveSelected(1));
$('#reset').addEventListener('click', resetCircuit);
$('#save-project').addEventListener('click', saveLocally);
$('#export-project').addEventListener('click', downloadProject);
$('#import-project').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (file) importProject(file);
  event.target.value = '';
});
$('#theme-toggle').addEventListener('click', () => {
  const root = document.documentElement;
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch { /* Theme preference is optional. */ }
});

$('#clock-toggle').addEventListener('click', () => clock.toggle());
$('#clock-step').addEventListener('click', () => clock.step());
$('#clock-frequency').addEventListener('input', event => {
  try { clock.setFrequency(event.target.value); refreshClockControls(); }
  catch (error) { flash(error.message, 'warning'); }
});

$('#log-row').addEventListener('click', logTruthRow);
$('#clear-log').addEventListener('click', () => { truthLog = []; renderTruthLog($('#truth-log'), truthLog); });
$('#clear-analyzer').addEventListener('click', () => { resetAnalyzer(samples); renderAnalyzerPanel($('#logic-analyzer'), samples); });
$('#show-pin-labels').addEventListener('change', event => { state.settings.showPinLabels = event.target.checked; render(); });

document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => switchTab(button.dataset.tab)));
$('#experiment-list').addEventListener('click', event => {
  const button = event.target.closest?.('[data-experiment]');
  if (button) loadDemo(button.dataset.experiment);
});
$('#logic-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    logicResult = analyseExpression($('#logic-expression').value);
    logicError = '';
  } catch (error) {
    logicResult = null;
    logicError = error.message || 'Could not analyse this expression.';
  }
  renderLogicPanel($('#logic-results'), logicResult, logicError);
});

function zoomTo(width) {
  zoomWidth = width;
  board.style.width = width ? `${width}px` : '100%';
}
$('#zoom-in').addEventListener('click', () => zoomTo(Math.min(2200, (zoomWidth || board.clientWidth || 1000) * 1.2)));
$('#zoom-out').addEventListener('click', () => zoomTo(Math.max(650, (zoomWidth || board.clientWidth || 1000) / 1.2)));
$('#zoom-fit').addEventListener('click', () => zoomTo(0));

window.addEventListener('keydown', event => {
  const tag = event.target?.tagName?.toLowerCase();
  const editing = tag === 'input' || tag === 'textarea' || event.target?.isContentEditable;
  if (editing) return;
  if (event.key === 'Escape') { state.pending = null; armedType = null; render(); }
  if (event.key === 'Delete' || event.key === 'Backspace') deleteSelected();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); $('#undo').click(); }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); $('#redo').click(); }
});

let savedTheme = null;
try { savedTheme = localStorage.getItem(THEME_KEY); } catch { /* Theme preference is optional. */ }
if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
loadLocalProject();
renderExperimentList($('#experiment-list'));
$('#experiment-list').dataset.ready = 'true';
$('#show-pin-labels').checked = state.settings.showPinLabels;
if (window.innerWidth < 760) zoomTo(1000);
render();
window.addEventListener('beforeunload', () => clock.dispose());
