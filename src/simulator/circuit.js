import { DEF } from '../components/ic-library.js';

export function createDefaultState() {
  return {
    psu: false,
    p: [0, 0],
    sw: Array(12).fill(0),
    clock: { level: 0, running: false, hz: 1 },
    ics: [],
    wires: [],
    nextId: 1,
    selected: null,
    pending: null,
    settings: { showPinLabels: true }
  };
}

export function createIC(type, id, col) {
  const definition = DEF[type];
  if (!definition) throw new Error(`Unknown IC: ${type}`);
  const memory = {};
  if (definition.flipFlops) {
    memory.ff = definition.flipFlops.map(() => ({ q: 0, qb: 1, lastClk: 0 }));
  }
  if (definition.counter) {
    memory.bits = [0, 0, 0, 0];
    memory.lastUp = 0;
    memory.lastDown = 0;
  }
  return { id, type: Number(type), col, memory };
}

export function snapshotState(state) {
  return JSON.stringify({
    psu: state.psu,
    p: state.p,
    sw: state.sw,
    clock: state.clock,
    ics: state.ics,
    wires: state.wires,
    nextId: state.nextId,
    settings: state.settings
  });
}

export function restoreState(state, json) {
  const parsed = typeof json === 'string' ? JSON.parse(json) : json;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid saved circuit state.');
  const fresh = createDefaultState();
  Object.assign(fresh, parsed);
  fresh.ics = (Array.isArray(parsed.ics) ? parsed.ics : []).map(ic => {
    const normalized = createIC(ic.type, ic.id, ic.col);
    if (ic.memory && normalized.memory.ff) {
      const source = Array.isArray(ic.memory.ff) ? ic.memory.ff : [];
      normalized.memory.ff = normalized.memory.ff.map((defaultFF, index) => {
        const ff = source[index] || {};
        const valid = value => value === 0 || value === 1 || value === 'X';
        return {
          q: valid(ff.q) ? ff.q : defaultFF.q,
          qb: valid(ff.qb) ? ff.qb : defaultFF.qb,
          lastClk: valid(ff.lastClk) ? ff.lastClk : defaultFF.lastClk
        };
      });
    }
    if (ic.memory && normalized.memory.bits) {
      const source = Array.isArray(ic.memory.bits) ? ic.memory.bits : [];
      normalized.memory.bits = Array.from({ length: 4 }, (_, index) => [0, 1, 'X'].includes(source[index]) ? source[index] : 0);
      normalized.memory.lastUp = [0, 1, 'X'].includes(ic.memory.lastUp) ? ic.memory.lastUp : 0;
      normalized.memory.lastDown = [0, 1, 'X'].includes(ic.memory.lastDown) ? ic.memory.lastDown : 0;
    }
    return normalized;
  });
  fresh.wires = (Array.isArray(parsed.wires) ? parsed.wires : []).map(w => ({
    id: w.id, a: w.a, b: w.b, color: typeof w.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(w.color) ? w.color : '#397ce3'
  }));
  fresh.p = Array.from({ length: 2 }, (_, index) => parsed.p?.[index] === 1 ? 1 : 0);
  fresh.sw = Array.from({ length: 12 }, (_, index) => parsed.sw?.[index] === 1 ? 1 : 0);
  const defaultClock = createDefaultState().clock;
  const hz = Number(parsed.clock?.hz);
  fresh.clock = {
    level: parsed.clock?.level === 1 ? 1 : 0,
    running: false,
    hz: Number.isFinite(hz) ? Math.min(20, Math.max(0.5, hz)) : defaultClock.hz
  };
  fresh.psu = parsed.psu === true;
  fresh.settings = { ...createDefaultState().settings, ...(parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings) ? parsed.settings : {}) };
  fresh.settings.showPinLabels = fresh.settings.showPinLabels !== false;
  const maxId = Math.max(0, ...fresh.ics.map(ic => Number.isInteger(ic.id) ? ic.id : 0), ...fresh.wires.map(w => Number.isInteger(w.id) ? w.id : 0));
  fresh.nextId = Number.isInteger(parsed.nextId) && parsed.nextId > maxId ? parsed.nextId : maxId + 1;
  Object.assign(state, fresh, { selected: null, pending: null });
  return state;
}

export class History {
  constructor(limit = 100) { this.limit = limit; this.undoStack = []; this.redoStack = []; }
  checkpoint(state) {
    this.undoStack.push(snapshotState(state));
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }
  undo(state) {
    if (!this.undoStack.length) return false;
    this.redoStack.push(snapshotState(state));
    restoreState(state, this.undoStack.pop());
    return true;
  }
  redo(state) {
    if (!this.redoStack.length) return false;
    this.undoStack.push(snapshotState(state));
    restoreState(state, this.redoStack.pop());
    return true;
  }
}

export function exportCircuit(state) {
  return {
    schema: 'prayogshala-circuit',
    version: 1,
    exportedAt: new Date().toISOString(),
    circuit: JSON.parse(snapshotState(state))
  };
}

export function importCircuit(payload) {
  let data;
  try { data = typeof payload === 'string' ? JSON.parse(payload) : payload; }
  catch { throw new Error('The selected file is not valid JSON.'); }
  if (!data || data.schema !== 'prayogshala-circuit' || data.version !== 1 || !data.circuit) {
    throw new Error('This is not a supported OneZero circuit file.');
  }
  const circuit = data.circuit;
  if (!Array.isArray(circuit.ics) || !Array.isArray(circuit.wires)) throw new Error('Circuit data is incomplete.');
  if (typeof circuit.psu !== 'boolean') throw new Error('Circuit has an invalid trainer power state.');
  if (!Array.isArray(circuit.p) || circuit.p.length !== 2 || !circuit.p.every(value => value === 0 || value === 1)) throw new Error('Circuit has invalid pulse input values.');
  if (!Array.isArray(circuit.sw) || circuit.sw.length !== 12 || !circuit.sw.every(value => value === 0 || value === 1)) throw new Error('Circuit has invalid switch values.');
  if (!circuit.clock || ![0, 1].includes(circuit.clock.level) || !Number.isFinite(circuit.clock.hz) || circuit.clock.hz < 0.5 || circuit.clock.hz > 20) throw new Error('Circuit has invalid clock settings.');
  const next = createDefaultState();
  restoreState(next, circuit);
  const usedIds = new Set();
  for (const ic of next.ics) {
    if (!Number.isInteger(ic.id) || ic.id <= 0 || usedIds.has(ic.id)) throw new Error('Circuit contains duplicate or invalid component IDs.');
    if (!DEF[ic.type]) throw new Error(`Circuit contains an unsupported IC (${ic.type}).`);
    usedIds.add(ic.id);
    if (!Number.isInteger(ic.col) || ic.col + icWidth(ic.type) > 30 || ic.col < 0) throw new Error(`IC ${ic.type} is outside the breadboard.`);
  }
  for (let i = 0; i < next.ics.length; i++) {
    for (let j = i + 1; j < next.ics.length; j++) {
      const a = next.ics[i], b = next.ics[j];
      if (a.col < b.col + icWidth(b.type) && b.col < a.col + icWidth(a.type)) throw new Error('Circuit contains overlapping ICs.');
    }
  }
  const validTerminal = terminal => typeof terminal === 'string' && /^(PSU\+|PSUG|CLK|P[12]|SW(?:[0-9]|1[01])|L(?:[0-9]|1[01])|R[tb][+-]:(?:[0-9]|[12][0-9])|[TB](?:[0-9]|[12][0-9])[a-j])$/.test(terminal);
  const wirePairs = new Set();
  for (const wire of next.wires) {
    if (!Number.isInteger(wire.id) || wire.id <= 0 || usedIds.has(wire.id)) throw new Error('Circuit contains duplicate or invalid wire IDs.');
    usedIds.add(wire.id);
    if (!validTerminal(wire.a) || !validTerminal(wire.b) || wire.a === wire.b) throw new Error('Circuit contains an invalid wire endpoint.');
    const pair = [wire.a, wire.b].sort().join('|');
    if (wirePairs.has(pair)) throw new Error('Circuit contains duplicate wires.');
    wirePairs.add(pair);
  }
  const maxId = Math.max(0, ...usedIds);
  next.nextId = Math.max(next.nextId, maxId + 1);
  return next;
}

export function terminalKey(id) {
  const hole = id.match(/^([TB]\d+)[a-j]$/);
  if (hole) return hole[1];
  if (id[0] === 'R') return id.split(':')[0];
  return id;
}

export function icWidth(type) {
  return (DEF[type]?.pins || 14) / 2;
}

export function pinTerminal(ic, pin) {
  const count = DEF[ic.type].pins || 14;
  const half = count / 2;
  return pin <= half ? `B${ic.col + pin - 1}f` : `T${ic.col + count - pin}e`;
}
