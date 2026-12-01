import test from 'node:test';
import assert from 'node:assert/strict';
import { DEF } from '../src/components/ic-library.js';
import { createDefaultState, createIC, pinTerminal } from '../src/simulator/circuit.js';
import { simulate } from '../src/simulator/engine.js';
import { analyseExpression } from '../src/simulator/logic-tools.js';
import { createWire } from '../src/ui/breadboard.js';

function wiredIC(type, col = 10) {
  const state = createDefaultState();
  state.psu = true;
  const ic = createIC(type, state.nextId++, col);
  state.ics.push(ic);
  const connect = (a, b) => state.wires.push(createWire(a, b, state.nextId++));
  connect('PSU+', 'Rt+:0');
  connect('PSUG', 'Rt-:0');
  connect(pinTerminal(ic, DEF[type].vcc), 'Rt+:1');
  connect(pinTerminal(ic, DEF[type].gnd), 'Rt-:1');
  return { state, ic, connect };
}

function setSwitch(state, index, value) { state.sw[index] = value; }
function level(state, terminal) { return simulate(state).read(terminal); }

test('all IC definitions have valid package and power-pin metadata', () => {
  for (const def of Object.values(DEF)) {
    assert.ok(def.pins === 14 || def.pins === 16, `unexpected pin count for ${def.n}`);
    assert.ok(def.vcc >= 1 && def.vcc <= def.pins, `bad VCC pin for ${def.n}`);
    assert.ok(def.gnd >= 1 && def.gnd <= def.pins, `bad GND pin for ${def.n}`);
    assert.notEqual(def.vcc, def.gnd, `power pins overlap for ${def.n}`);
    for (const gate of def.gates) {
      assert.ok(gate.out >= 1 && gate.out <= def.pins, `bad output pin for ${def.n}`);
      assert.ok(gate.in.every(pin => pin >= 1 && pin <= def.pins), `bad input pin for ${def.n}`);
      assert.equal(typeof gate.fn, 'function');
    }
  }
});

test('7408 performs a powered AND operation', () => {
  const { state, ic, connect } = wiredIC(7408);
  connect('SW0', pinTerminal(ic, 1));
  connect('SW1', pinTerminal(ic, 2));
  connect(pinTerminal(ic, 3), 'L0');
  for (const [a, b, expected] of [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 1]]) {
    setSwitch(state, 0, a); setSwitch(state, 1, b);
    assert.equal(level(state, 'L0'), expected, `AND(${a},${b})`);
  }
});

test('7483 uses the 74LS83A power pins and computes carry correctly', () => {
  const { state, ic, connect } = wiredIC(7483);
  assert.equal(DEF[7483].vcc, 5);
  assert.equal(DEF[7483].gnd, 12);
  connect('SW0', pinTerminal(ic, 10)); // A1
  connect('SW1', pinTerminal(ic, 11)); // B1
  for (const pin of [8, 3, 1]) connect('PSU+', pinTerminal(ic, pin)); // A2..A4 HIGH
  for (const pin of [7, 4, 16, 13]) connect('PSUG', pinTerminal(ic, pin)); // B2..B4 and C0 LOW
  connect(pinTerminal(ic, 9), 'L0');   // Sum 1
  connect(pinTerminal(ic, 14), 'L1'); // Carry out
  setSwitch(state, 0, 1); setSwitch(state, 1, 1);
  assert.equal(level(state, 'L0'), 0);
  assert.equal(level(state, 'L1'), 1);
});

test('74138 selects exactly one active-low output when enabled', () => {
  const { state, ic, connect } = wiredIC(74138);
  connect('SW0', pinTerminal(ic, 1));
  connect('SW1', pinTerminal(ic, 2));
  connect('SW2', pinTerminal(ic, 3));
  connect('PSUG', pinTerminal(ic, 4));
  connect('PSUG', pinTerminal(ic, 5));
  connect('PSU+', pinTerminal(ic, 6));
  setSwitch(state, 0, 0); setSwitch(state, 1, 0); setSwitch(state, 2, 0);
  assert.equal(level(state, pinTerminal(ic, 15)), 0);
  assert.equal(level(state, pinTerminal(ic, 14)), 1);
});

test('7474 captures D only on a rising clock edge', () => {
  const { state, ic, connect } = wiredIC(7474);
  connect('SW0', pinTerminal(ic, 2));
  connect('CLK', pinTerminal(ic, 3));
  connect('PSU+', pinTerminal(ic, 4));
  connect('PSU+', pinTerminal(ic, 1));
  connect(pinTerminal(ic, 5), 'L0');
  setSwitch(state, 0, 1);
  state.clock.level = 0;
  simulate(state);
  assert.equal(level(state, 'L0'), 0);
  state.clock.level = 1;
  assert.equal(level(state, 'L0'), 1);
});

test('74193 increments on a valid UP rising edge', () => {
  const { state, ic, connect } = wiredIC(74193);
  connect('CLK', pinTerminal(ic, 5));
  connect('PSU+', pinTerminal(ic, 4)); // DOWN held HIGH
  connect('PSUG', pinTerminal(ic, 14)); // CLR inactive
  connect('PSU+', pinTerminal(ic, 11)); // /LOAD inactive
  connect(pinTerminal(ic, 3), 'L0');
  state.clock.level = 0;
  simulate(state);
  state.clock.level = 1;
  assert.equal(level(state, 'L0'), 1);
  assert.deepEqual(ic.memory.bits, [1, 0, 0, 0]);
});

test('7485 compares two four-bit words with stand-alone cascade defaults', () => {
  const { state, ic, connect } = wiredIC(7485);
  // A = 1, B = 0; remaining bits are tied LOW.
  connect('SW0', pinTerminal(ic, 10));
  connect('PSUG', pinTerminal(ic, 12));
  connect('PSUG', pinTerminal(ic, 13));
  connect('PSUG', pinTerminal(ic, 15));
  connect('PSUG', pinTerminal(ic, 9));
  connect('PSUG', pinTerminal(ic, 11));
  connect('PSUG', pinTerminal(ic, 14));
  connect('PSUG', pinTerminal(ic, 1));
  connect('PSUG', pinTerminal(ic, 2));
  connect('PSU+', pinTerminal(ic, 3));
  connect('PSUG', pinTerminal(ic, 4));
  connect(pinTerminal(ic, 5), 'L0');
  connect(pinTerminal(ic, 6), 'L1');
  connect(pinTerminal(ic, 7), 'L2');
  setSwitch(state, 0, 1);
  assert.deepEqual([level(state, 'L0'), level(state, 'L1'), level(state, 'L2')], [1, 0, 0]);
});

test('Boolean workbench builds truth table, Karnaugh map and a valid SOP', () => {
  const result = analyseExpression("A.B + A'C");
  assert.deepEqual(result.variables, ['A', 'B', 'C']);
  assert.equal(result.rows.length, 8);
  assert.equal(result.kmap.length, 2);
  assert.equal(result.kmap[0].length, 4);
  assert.equal(result.rows.find(row => row.A === 1 && row.B === 0 && row.C === 0).Y, 0);
  assert.equal(result.rows.find(row => row.A === 0 && row.B === 0 && row.C === 1).Y, 1);
  assert.ok(result.sop.length > 0);
});

test('74157 selects A or B on all channels according to S', () => {
  const { state, ic, connect } = wiredIC(74157);
  connect('SW0', pinTerminal(ic, 2));
  connect('SW1', pinTerminal(ic, 3));
  connect('SW2', pinTerminal(ic, 1));
  connect('PSUG', pinTerminal(ic, 15)); // Active-low enable.
  connect(pinTerminal(ic, 4), 'L0');
  for (const [select, a, b, expected] of [[0, 0, 1, 0], [0, 1, 0, 1], [1, 0, 1, 1], [1, 1, 0, 0]]) {
    setSwitch(state, 0, a); setSwitch(state, 1, b); setSwitch(state, 2, select);
    assert.equal(level(state, 'L0'), expected);
  }
  const enableWire = state.wires.find(wire => wire.a === 'PSUG' && wire.b === pinTerminal(ic, 15));
  enableWire.a = 'PSU+';
  assert.equal(level(state, 'L0'), 0, 'disabled outputs are LOW');
});

test('74139 decodes one address to one active-low output', () => {
  const { state, ic, connect } = wiredIC(74139);
  connect('PSUG', pinTerminal(ic, 1)); // Enable first half.
  connect('SW0', pinTerminal(ic, 2)); // A
  connect('SW1', pinTerminal(ic, 3)); // B
  [4, 5, 6, 7].forEach((pin, i) => connect(pinTerminal(ic, pin), `L${i}`));
  setSwitch(state, 0, 1); setSwitch(state, 1, 0);
  assert.deepEqual([0, 1, 2, 3].map(i => level(state, `L${i}`)), [1, 0, 1, 1]);
});

test('7476 toggles only on a falling clock edge', () => {
  const { state, ic, connect } = wiredIC(7476);
  connect('PSU+', pinTerminal(ic, 2)); // /PRE inactive
  connect('PSU+', pinTerminal(ic, 3)); // /CLR inactive
  connect('PSU+', pinTerminal(ic, 4)); // J=1
  connect('PSU+', pinTerminal(ic, 16)); // K=1
  connect('CLK', pinTerminal(ic, 1));
  connect(pinTerminal(ic, 15), 'L0');
  state.clock.level = 1;
  simulate(state); // Establish HIGH clock level; no falling edge yet.
  assert.equal(level(state, 'L0'), 0);
  state.clock.level = 0;
  assert.equal(level(state, 'L0'), 1);
  state.clock.level = 1;
  simulate(state);
  assert.equal(level(state, 'L0'), 1, 'rising edge must not toggle a negative-edge device');
  state.clock.level = 0;
  assert.equal(level(state, 'L0'), 0);
});

test('all bundled experiments start powered without shorts or floating-input warnings', async () => {
  const { EXPERIMENTS } = await import('../src/ui/experiments.js');
  for (const experiment of EXPERIMENTS) {
    const state = experiment.build().state;
    const result = simulate(state);
    assert.equal(result.shortCircuit, false, `${experiment.id}: short circuit`);
    assert.ok(result.reports.every(report => report.powered), `${experiment.id}: all ICs should be powered`);
    assert.equal(result.messages.some(message => message.level === 'error' || message.level === 'warning'), false, `${experiment.id}: diagnostics ${JSON.stringify(result.messages)}`);
  }
});

test('project export/import preserves circuits and rejects overlapping ICs', async () => {
  const { exportCircuit, importCircuit, createDefaultState, createIC } = await import('../src/simulator/circuit.js');
  const state = createDefaultState();
  state.psu = true;
  state.ics.push(createIC(7408, 1, 3));
  state.wires.push(createWire('PSU+', 'Rt+:0', 2));
  state.nextId = 3;
  const roundTrip = importCircuit(JSON.stringify(exportCircuit(state)));
  assert.equal(roundTrip.ics[0].type, 7408);
  assert.equal(roundTrip.ics[0].id, 1);
  assert.equal(roundTrip.wires.length, 1);
  const invalid = exportCircuit(state);
  invalid.circuit.ics.push(createIC(7400, 3, 5));
  assert.throws(() => importCircuit(invalid), /overlapping ICs/);
});

test('7442 produces one active-low decimal output and blanks invalid BCD codes', () => {
  const { state, ic, connect } = wiredIC(7442);
  [15, 14, 13, 12].forEach((pin, index) => connect(`SW${index}`, pinTerminal(ic, pin)));
  const outputPins = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11];
  outputPins.forEach((pin, index) => connect(pinTerminal(ic, pin), `L${index}`));
  [0, 1, 1, 0].forEach((value, index) => setSwitch(state, index, value)); // BCD 6
  assert.deepEqual(outputPins.map((_, index) => level(state, `L${index}`)), [1, 1, 1, 1, 1, 1, 0, 1, 1, 1]);
  setSwitch(state, 3, 1); // BCD 14 is invalid.
  assert.deepEqual(outputPins.map((_, index) => level(state, `L${index}`)), Array(10).fill(1));
});

test('7447 produces correct active-low outputs for all BCD digits and control states', () => {
  const { state, ic, connect } = wiredIC(7447);
  [7, 1, 2, 6].forEach((pin, index) => connect(`SW${index}`, pinTerminal(ic, pin)));
  [3, 4, 5].forEach(pin => connect('PSU+', pinTerminal(ic, pin))); // /LT, /BI, RBI inactive.
  [13, 12, 11, 10, 9, 15, 14].forEach((pin, index) => connect(pinTerminal(ic, pin), `L${index}`));
  const segmentOn = [
    [1, 1, 1, 1, 1, 1, 0], [0, 1, 1, 0, 0, 0, 0],
    [1, 1, 0, 1, 1, 0, 1], [1, 1, 1, 1, 0, 0, 1],
    [0, 1, 1, 0, 0, 1, 1], [1, 0, 1, 1, 0, 1, 1],
    [1, 0, 1, 1, 1, 1, 1], [1, 1, 1, 0, 0, 0, 0],
    [1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 0, 1, 1]
  ];
  for (let digit = 0; digit <= 9; digit++) {
    [0, 1, 2, 3].forEach(bit => setSwitch(state, bit, (digit >> bit) & 1));
    assert.deepEqual(Array.from({ length: 7 }, (_, index) => level(state, `L${index}`)), segmentOn[digit].map(value => 1 - value), `digit ${digit}`);
  }
  [0, 1, 2, 3].forEach(bit => setSwitch(state, bit, (10 >> bit) & 1));
  assert.deepEqual(Array.from({ length: 7 }, (_, index) => level(state, `L${index}`)), Array(7).fill('X'), 'invalid BCD should be unknown in this logic model');
  const wireFor = pin => state.wires.find(wire => wire.b === pinTerminal(ic, pin));
  wireFor(5).a = 'PSUG'; // RBI LOW, input zero: leading zero suppressed.
  [0, 1, 2, 3].forEach(bit => setSwitch(state, bit, 0));
  assert.deepEqual(Array.from({ length: 7 }, (_, index) => level(state, `L${index}`)), Array(7).fill(1));
  wireFor(3).a = 'PSUG'; // Lamp test overrides RBI while BI is HIGH.
  assert.deepEqual(Array.from({ length: 7 }, (_, index) => level(state, `L${index}`)), Array(7).fill(0));
  wireFor(4).a = 'PSUG'; // BI LOW forces blanking.
  assert.deepEqual(Array.from({ length: 7 }, (_, index) => level(state, `L${index}`)), Array(7).fill(1));
});

test('minimized SOP and POS are equivalent to the source expression', () => {
  for (const expression of ['A.B + C', 'A^B', "A'B + CD'", '(A+B).(C+D)', 'A.B.C.D']) {
    const original = analyseExpression(expression);
    for (const minimized of [original.sop, original.pos]) {
      const candidate = analyseExpression(minimized);
      for (const row of original.rows) {
        const candidateRow = candidate.rows.find(item => candidate.variables.every(variable => item[variable] === row[variable]));
        assert.ok(candidateRow, `Missing row for ${minimized}`);
        assert.equal(candidateRow.Y, row.Y, `${expression} => ${minimized} at ${JSON.stringify(row)}`);
      }
    }
  }
});

test('SOP minimizer reduces a four-variable function independent of three variables', () => {
  const expression = "(A'BC'D')+(A'BC'D)+(A'BCD')+(A'BCD)+(ABC'D')+(ABC'D)+(ABCD')+(ABCD)";
  assert.equal(analyseExpression(expression).sop, 'B');
});

test('74151 selects D0 through D7 using A as LSB and C as MSB', () => {
  const { state, ic, connect } = wiredIC(74151);
  const dataPins = [4, 3, 2, 1, 15, 14, 13, 12];
  dataPins.forEach((pin, index) => connect(`SW${index}`, pinTerminal(ic, pin)));
  connect('SW8', pinTerminal(ic, 11)); // A (LSB)
  connect('SW9', pinTerminal(ic, 10)); // B
  connect('SW10', pinTerminal(ic, 9)); // C (MSB)
  connect('PSUG', pinTerminal(ic, 7));
  connect(pinTerminal(ic, 5), 'L0');
  connect(pinTerminal(ic, 6), 'L1');
  for (let index = 0; index < 8; index++) setSwitch(state, index, index % 2);
  for (let selected = 0; selected < 8; selected++) {
    setSwitch(state, 8, selected & 1);
    setSwitch(state, 9, (selected >> 1) & 1);
    setSwitch(state, 10, (selected >> 2) & 1);
    assert.equal(level(state, 'L0'), selected % 2);
    assert.equal(level(state, 'L1'), 1 - (selected % 2));
  }
});

test('74193 decrements on a rising DOWN edge when UP is held HIGH', () => {
  const { state, ic, connect } = wiredIC(74193);
  connect('PSU+', pinTerminal(ic, 5)); // UP held HIGH.
  connect('SW0', pinTerminal(ic, 4)); // DOWN pulse.
  connect('PSUG', pinTerminal(ic, 14)); // CLR inactive.
  connect('PSU+', pinTerminal(ic, 11)); // /LOAD inactive.
  [3, 2, 6, 7].forEach((pin, index) => connect(pinTerminal(ic, pin), `L${index}`));
  setSwitch(state, 0, 0);
  simulate(state); // Establish DOWN=LOW.
  setSwitch(state, 0, 1);
  simulate(state);
  assert.deepEqual(ic.memory.bits, [1, 1, 1, 1]); // 0 - 1 wraps to 15.
  assert.deepEqual(Array.from({ length: 4 }, (_, index) => level(state, `L${index}`)), [1, 1, 1, 1]);
});

test('simulator reports source contention and a powered +5V-to-GND short', () => {
  const state = createDefaultState();
  state.psu = true;
  state.sw[0] = 0;
  state.sw[1] = 1;
  state.wires.push(createWire('SW0', 'SW1', 1));
  let result = simulate(state);
  assert.equal(result.contention, true);
  assert.equal(result.read('SW0'), 'C');
  state.wires = [createWire('PSU+', 'PSUG', 2)];
  result = simulate(state);
  assert.equal(result.shortCircuit, true);
});

test('7483 sums every pair of four-bit operands', () => {
  const { state, ic, connect } = wiredIC(7483);
  [10, 8, 3, 1].forEach((pin, bit) => connect(`SW${bit}`, pinTerminal(ic, pin)));
  [11, 7, 4, 16].forEach((pin, bit) => connect(`SW${bit + 4}`, pinTerminal(ic, pin)));
  connect('PSUG', pinTerminal(ic, 13)); // C0 = 0.
  [9, 6, 2, 15, 14].forEach((pin, bit) => connect(pinTerminal(ic, pin), `L${bit}`));
  for (let a = 0; a < 16; a++) {
    for (let b = 0; b < 16; b++) {
      for (let bit = 0; bit < 4; bit++) {
        setSwitch(state, bit, (a >> bit) & 1);
        setSwitch(state, bit + 4, (b >> bit) & 1);
      }
      const result = simulate(state);
      const expected = a + b;
      const actual = Array.from({ length: 5 }, (_, bit) => result.read(`L${bit}`)).reduce((sum, value, bit) => sum + (value << bit), 0);
      assert.equal(actual, expected, `${a} + ${b}`);
    }
  }
});

test('74193 parallel load is active-low and asynchronous clear is active-high', () => {
  const { state, ic, connect } = wiredIC(74193);
  connect('PSUG', pinTerminal(ic, 5)); // UP idle LOW.
  connect('PSU+', pinTerminal(ic, 4)); // DOWN idle HIGH.
  connect('PSUG', pinTerminal(ic, 14)); // CLR inactive.
  connect('SW0', pinTerminal(ic, 11)); // /LOAD.
  connect('PSU+', pinTerminal(ic, 15)); // A=1
  connect('PSUG', pinTerminal(ic, 1)); // B=0
  connect('PSU+', pinTerminal(ic, 10)); // C=1
  connect('PSUG', pinTerminal(ic, 9)); // D=0
  [3, 2, 6, 7].forEach((pin, index) => connect(pinTerminal(ic, pin), `L${index}`));
  setSwitch(state, 0, 0);
  simulate(state);
  assert.deepEqual(ic.memory.bits, [1, 0, 1, 0]); // Load decimal 5.
  const clearWire = state.wires.find(wire => wire.b === pinTerminal(ic, 14));
  clearWire.a = 'SW1';
  setSwitch(state, 0, 1); // /LOAD inactive.
  setSwitch(state, 1, 1); // CLR asserted HIGH.
  simulate(state);
  assert.deepEqual(ic.memory.bits, [0, 0, 0, 0]);
});
