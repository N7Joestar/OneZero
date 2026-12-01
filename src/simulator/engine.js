import { DEF, X, isBit } from '../components/ic-library.js';
import { pinTerminal, terminalKey } from './circuit.js';
import { updateFlipFlops } from '../components/flipflops.js';
import { updateCounter } from '../components/counters.js';
import { validateCircuit } from './validation.js';

function makeDisjointSet() {
  const parent = new Map();
  const find = value => {
    if (!parent.has(value)) parent.set(value, value);
    const p = parent.get(value);
    if (p !== value) parent.set(value, find(p));
    return parent.get(value);
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  return { find, union };
}

function resolveDrivers(values) {
  if (!values?.length) return X;
  if (values.includes('C')) return 'C';
  const known = values.filter(isBit);
  if (known.includes(0) && known.includes(1)) return 'C';
  if (values.includes(X)) return X;
  return known.length ? known[0] : X;
}

function buildNets(state) {
  const dsu = makeDisjointSet();
  state.wires.forEach(wire => dsu.union(terminalKey(wire.a), terminalKey(wire.b)));
  return terminal => dsu.find(terminalKey(terminal));
}

function makeBaseDrivers(state, net) {
  const drivers = new Map();
  const drive = (node, value) => {
    const root = net(node);
    if (!drivers.has(root)) drivers.set(root, []);
    drivers.get(root).push(value);
  };
  // Trainer ground is a reference node. +5 V and logic sources are active only when PSU is on.
  drive('PSUG', 0);
  if (state.psu) {
    drive('PSU+', 1);
    state.sw.forEach((value, index) => drive(`SW${index}`, value));
    state.p.forEach((value, index) => drive(`P${index + 1}`, value));
    drive('CLK', state.clock.level);
  }
  return drivers;
}

function getAllNodes(state) {
  const nodes = new Set(['PSU+', 'PSUG', 'CLK']);
  state.sw.forEach((_, index) => { nodes.add(`SW${index}`); nodes.add(`L${index}`); });
  state.p.forEach((_, index) => nodes.add(`P${index + 1}`));
  ['t+', 't-', 'b+', 'b-'].forEach(rail => { for (let i = 0; i < 30; i++) nodes.add(`R${rail}:${i}`); });
  for (let col = 0; col < 30; col++) {
    for (const row of ['a', 'b', 'c', 'd', 'e']) nodes.add(`T${col}${row}`);
    for (const row of ['f', 'g', 'h', 'i', 'j']) nodes.add(`B${col}${row}`);
  }
  state.wires.forEach(w => { nodes.add(w.a); nodes.add(w.b); });
  state.ics.forEach(ic => {
    const def = DEF[ic.type];
    if (def) for (let pin = 1; pin <= def.pins; pin++) nodes.add(pinTerminal(ic, pin));
  });
  return nodes;
}

function getInput(values, net, ic, pin) {
  return values[net(pinTerminal(ic, pin))] ?? X;
}

function evaluateCombinational(state, net, baseDrivers, allNodes) {
  let values = Object.create(null);
  let powered = new Map();
  let stable = false;
  const seen = new Set();

  for (let pass = 0; pass < 40; pass++) {
    const drivers = new Map();
    baseDrivers.forEach((list, root) => drivers.set(root, list.slice()));
    powered = new Map();

    for (const ic of state.ics) {
      const def = DEF[ic.type];
      if (!def) continue;
      const vcc = values[net(pinTerminal(ic, def.vcc))] ?? X;
      const gnd = values[net(pinTerminal(ic, def.gnd))] ?? X;
      const isPowered = vcc === 1 && gnd === 0;
      powered.set(ic.id, isPowered);
      if (!isPowered) continue;

      for (const gate of def.gates || []) {
        const inputValues = gate.in.map(pin => getInput(values, net, ic, pin));
        const result = gate.fn ? gate.fn(inputValues, ic) : X;
        const root = net(pinTerminal(ic, gate.out));
        if (!drivers.has(root)) drivers.set(root, []);
        drivers.get(root).push(result);
      }
    }

    const next = Object.create(null);
    for (const node of allNodes) {
      const root = net(node);
      next[root] = resolveDrivers(drivers.get(root));
    }
    const signature = Object.keys(next).sort().map(k => `${k}:${next[k]}`).join('|');
    if (signature === seen.last) { values = next; stable = true; break; }
    if (seen.has(signature)) { values = next; break; }
    seen.add(signature);
    seen.last = signature;
    const oldSignature = Object.keys(values).sort().map(k => `${k}:${values[k]}`).join('|');
    values = next;
    if (signature === oldSignature) { stable = true; break; }
  }
  return { values, powered, stable };
}

function applySequential(state, net, values, powered) {
  let changed = false;
  const read = (ic, pin) => values[net(pinTerminal(ic, pin))] ?? X;
  for (const ic of state.ics) {
    const def = DEF[ic.type];
    if (!def || !powered.get(ic.id)) continue;
    if (def.flipFlops) changed = updateFlipFlops(ic, def, pin => read(ic, pin)) || changed;
    if (def.counter) changed = updateCounter(ic, def, pin => read(ic, pin)) || changed;
  }
  return changed;
}

export function simulate(state) {
  const net = buildNets(state);
  const allNodes = getAllNodes(state);
  const baseDrivers = makeBaseDrivers(state, net);
  const shortCircuit = state.psu && net('PSU+') === net('PSUG');
  let result = { values: Object.create(null), powered: new Map(), stable: true };

  if (!shortCircuit) {
    result = evaluateCombinational(state, net, baseDrivers, allNodes);
    if (applySequential(state, net, result.values, result.powered)) {
      result = evaluateCombinational(state, net, baseDrivers, allNodes);
    }
  }

  const values = shortCircuit ? Object.create(null) : result.values;
  const read = terminal => values[net(terminal)] ?? X;
  const wiredNets = new Set();
  state.wires.forEach(w => { wiredNets.add(net(w.a)); wiredNets.add(net(w.b)); });
  const messages = [];
  const push = (level, text) => messages.push({ level, text });
  if (!state.psu) push('info', 'Trainer power is OFF. IC outputs are inactive.');
  if (shortCircuit) push('error', 'SHORT CIRCUIT: +5V is connected to GND. Switch the trainer supply OFF and remove the offending connection.');
  if (!result.stable && !shortCircuit) push('warning', 'The circuit did not settle. Check for feedback loops or oscillating logic.');

  const reports = state.ics.map(ic => {
    const def = DEF[ic.type];
    if (!def) return { id: ic.id, powered: false, floating: [], unusedOutputs: [] };
    const vcc = read(pinTerminal(ic, def.vcc));
    const gnd = read(pinTerminal(ic, def.gnd));
    const powered = Boolean(result.powered.get(ic.id));
    const floating = [];
    const unusedOutputs = [];
    if (state.psu && !shortCircuit) {
      if (vcc !== 1) push('error', `IC ${ic.type} (ID ${ic.id}): VCC pin ${def.vcc} is not connected to +5V.`);
      if (gnd !== 0) push('error', `IC ${ic.type} (ID ${ic.id}): GND pin ${def.gnd} is not connected to ground.`);
    }
    if (powered) {
      for (const gate of def.gates || []) {
        gate.in.forEach(pin => { if (read(pinTerminal(ic, pin)) === X) floating.push(`${def.L[pin] || 'Pin'} (${pin})`); });
        if (!wiredNets.has(net(pinTerminal(ic, gate.out)))) unusedOutputs.push(`${def.L[gate.out] || 'Pin'} (${gate.out})`);
      }
      if (floating.length) push('warning', `IC ${ic.type}: floating inputs: ${[...new Set(floating)].join(', ')}.`);
      if (unusedOutputs.length) push('info', `IC ${ic.type}: some outputs are not connected.`);
    }
    if (def.flipFlops) {
      def.flipFlops.forEach((ff, i) => {
        const pre = ff.pre === undefined ? 1 : read(pinTerminal(ic, ff.pre));
        const clr = ff.clr === undefined ? 1 : read(pinTerminal(ic, ff.clr));
        if (pre === 0 && clr === 0) push('warning', `IC ${ic.type}, flip-flop ${i + 1}: PRE and CLR are asserted together (invalid state).`);
      });
    }
    return { id: ic.id, powered, vcc, gnd, floating, unusedOutputs };
  });

  const contention = Object.values(values).some(value => value === 'C');
  if (contention) push('error', 'Contention detected: conflicting outputs or sources drive the same node.');
  const leds = Array.from({ length: 12 }, (_, index) => read(`L${index}`));
  const inputs = state.sw.map((_, index) => index).filter(index => wiredNets.has(net(`SW${index}`)));
  const outputs = state.sw.map((_, index) => index).filter(index => wiredNets.has(net(`L${index}`)));
  const structural = validateCircuit(state);

  return {
    values, net, reports, shortCircuit, contention, messages,
    leds, inputs, outputs, stable: result.stable, structural,
    read: terminal => read(terminal)
  };
}
