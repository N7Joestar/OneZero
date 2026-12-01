import { DEF } from '../components/ic-library.js';
import { createDefaultState, createIC, pinTerminal } from '../simulator/circuit.js';
import { createWire } from './breadboard.js';

function makeExperiment(chips, connections, title) {
  const state = createDefaultState();
  state.psu = true;
  let id = 1;
  chips.forEach(({ type, col }) => state.ics.push(createIC(type, id++, col)));
  state.nextId = id;
  const wire = (a, b) => {
    if (a === b) return;
    state.wires.push(createWire(a, b, state.nextId++));
  };
  wire('PSU+', 'Rt+:0');
  wire('PSUG', 'Rt-:0');
  state.ics.forEach(ic => {
    const def = DEF[ic.type];
    wire(pinTerminal(ic, def.vcc), `Rt+:${(ic.col + 2) % 30}`);
    wire(pinTerminal(ic, def.gnd), `Rt-:${(ic.col + 2) % 30}`);
  });
  connections.forEach(([source, chipIndex, pin]) => {
    const ic = state.ics[chipIndex];
    wire(source, pinTerminal(ic, pin));
  });
  // Tie any unused logic inputs LOW so the experiment starts from a deterministic state.
  state.ics.forEach(ic => {
    const definition = DEF[ic.type];
    const connected = new Set(state.wires.flatMap(item => [item.a, item.b]));
    const inputPins = new Set((definition.gates || []).flatMap(gate => gate.in));
    inputPins.forEach(pin => {
      const terminal = pinTerminal(ic, pin);
      if (!connected.has(terminal)) wire('PSUG', terminal);
    });
  });
  return { title, state };
}

export const EXPERIMENTS = [
  {
    id: 'and-gate', title: 'AND gate', level: 'Beginner', summary: 'Verify the 7408 truth table using two switches and one LED.',
    build: () => makeExperiment([{ type: 7408, col: 11 }], [['SW0', 0, 1], ['SW1', 0, 2], ['L0', 0, 3]], 'AND gate')
  },
  {
    id: 'universal-nand', title: 'Universal NAND gate', level: 'Beginner', summary: 'Use one 7400 NAND gate as an inverter by tying both inputs together.',
    build: () => makeExperiment([{ type: 7400, col: 11 }], [['SW0', 0, 1], ['SW0', 0, 2], ['L0', 0, 3]], 'NAND as inverter')
  },
  {
    id: 'half-adder', title: 'Half adder', level: 'Intermediate', summary: 'Build SUM with XOR and CARRY with AND.',
    build: () => makeExperiment([{ type: 7486, col: 5 }, { type: 7408, col: 16 }], [['SW0', 0, 1], ['SW1', 0, 2], ['L0', 0, 3], ['SW0', 1, 1], ['SW1', 1, 2], ['L1', 1, 3]], 'Half adder')
  },
  {
    id: 'full-adder', title: '4-bit full adder', level: 'Intermediate', summary: 'Operate the 7483 as A + B + carry-in. Eight switches select A/B and one selects C0.',
    build: () => makeExperiment([{ type: 7483, col: 10 }], [['SW0', 0, 10], ['SW1', 0, 11], ['SW2', 0, 8], ['SW3', 0, 7], ['SW4', 0, 3], ['SW5', 0, 4], ['SW6', 0, 1], ['SW7', 0, 16], ['SW8', 0, 13], ['L0', 0, 9], ['L1', 0, 6], ['L2', 0, 2], ['L3', 0, 15], ['L4', 0, 14]], '4-bit full adder')
  },
  {
    id: 'mux', title: 'Quad 2:1 multiplexer', level: 'Intermediate', summary: 'Test one channel of the 74157; S chooses A or B and /G enables the device.',
    build: () => makeExperiment([{ type: 74157, col: 10 }], [['SW0', 0, 2], ['SW1', 0, 3], ['SW2', 0, 1], ['PSUG', 0, 15], ['L0', 0, 4]], '74157 multiplexer')
  },
  {
    id: 'decoder', title: '3-to-8 decoder', level: 'Intermediate', summary: 'Use the 74138 to activate one active-low output at a time.',
    build: () => makeExperiment([{ type: 74138, col: 10 }], [['SW0', 0, 1], ['SW1', 0, 2], ['SW2', 0, 3], ['PSUG', 0, 4], ['PSUG', 0, 5], ['PSU+', 0, 6], ['L0', 0, 15], ['L1', 0, 14], ['L2', 0, 13], ['L3', 0, 12], ['L4', 0, 11], ['L5', 0, 10], ['L6', 0, 9], ['L7', 0, 7]], '3-to-8 decoder')
  },
  {
    id: 'bcd-decoder', title: 'BCD-to-decimal decoder', level: 'Intermediate', summary: 'Use the 7442 to select one of ten active-low decimal outputs from four BCD switches.',
    build: () => makeExperiment([{ type: 7442, col: 10 }], [
      ['SW0', 0, 15], ['SW1', 0, 14], ['SW2', 0, 13], ['SW3', 0, 12],
      ...[1, 2, 3, 4, 5, 6, 7, 9, 10, 11].map((pin, index) => [`L${index}`, 0, pin])
    ], '7442 BCD decoder')
  },
  {
    id: 'seven-segment', title: 'BCD-to-seven-segment display', level: 'Intermediate', summary: 'Drive the virtual seven-segment monitor with a 7447. L0–L6 represent a–g; switch values form the BCD digit.',
    build: () => makeExperiment([{ type: 7447, col: 10 }], [
      ['SW0', 0, 7], ['SW1', 0, 1], ['SW2', 0, 2], ['SW3', 0, 6],
      ['PSU+', 0, 3], ['PSU+', 0, 4], ['PSU+', 0, 5],
      ...[13, 12, 11, 10, 9, 15, 14].map((pin, index) => [`L${index}`, 0, pin])
    ], '7447 seven-segment display')
  },
  {
    id: 'counter', title: '4-bit up counter', level: 'Advanced', summary: 'Pulse the 74193 clock input. DOWN is held HIGH; clear and load are inactive.',
    build: () => makeExperiment([{ type: 74193, col: 10 }], [['CLK', 0, 5], ['PSU+', 0, 4], ['PSUG', 0, 14], ['PSU+', 0, 11], ['PSUG', 0, 15], ['PSUG', 0, 1], ['PSUG', 0, 10], ['PSUG', 0, 9], ['L0', 0, 3], ['L1', 0, 2], ['L2', 0, 6], ['L3', 0, 7]], '74193 up counter')
  }
];

export function loadExperiment(id) {
  const experiment = EXPERIMENTS.find(item => item.id === id);
  if (!experiment) throw new Error('Experiment not found.');
  return experiment.build().state;
}
