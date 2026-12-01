// 74-series IC models. Pin numbers refer to 16/14-pin DIP packages, top view.
// Each combinational gate is { in: [pin...], out: pin, fn(inputs, ic) }.
const X = 'X';
const isBit = v => v === 0 || v === 1;
const inv = v => isBit(v) ? 1 - v : X;
const and = (...v) => v.includes(0) ? 0 : v.every(x => x === 1) ? 1 : X;
const or = (...v) => v.includes(1) ? 1 : v.every(x => x === 0) ? 0 : X;
const xor = (a, b) => isBit(a) && isBit(b) ? a ^ b : X;
const allKnown = v => v.every(isBit);
const bitAt = (value, bit) => isBit(value) ? ((value >> bit) & 1) : X;

const DEF = {};
const QG = [{ in: [1, 2], out: 3 }, { in: [4, 5], out: 6 }, { in: [9, 10], out: 8 }, { in: [12, 13], out: 11 }];
const NG = [{ in: [2, 3], out: 1 }, { in: [5, 6], out: 4 }, { in: [8, 9], out: 10 }, { in: [11, 12], out: 13 }];
const HG = [{ in: [1], out: 2 }, { in: [3], out: 4 }, { in: [5], out: 6 }, { in: [9], out: 8 }, { in: [11], out: 10 }, { in: [13], out: 12 }];

function registerGateIC(number, operation, description, gates, pinLabels = {}) {
  const labels = { ...pinLabels, 14: 'VCC', 7: 'GND' };
  gates.forEach((g, i) => {
    g.in.forEach((pin, j) => { labels[pin] ||= `${i + 1}${g.in.length === 1 ? 'A' : String.fromCharCode(65 + j)}`; });
    labels[g.out] ||= `${i + 1}Y`;
    g.fn ||= values => {
      if (operation === 'not') return inv(values[0]);
      if (operation === 'and') return and(...values);
      if (operation === 'nand') return inv(and(...values));
      if (operation === 'or') return or(...values);
      if (operation === 'nor') return inv(or(...values));
      if (operation === 'xor') return values.reduce((a, b) => xor(a, b), 0);
      return X;
    };
  });
  DEF[number] = { n: number, pins: 14, vcc: 14, gnd: 7, desc: description, op: operation, gates, L: labels };
}

registerGateIC(7400, 'nand', 'Quad 2-input NAND', QG.map(g => ({ ...g })));
registerGateIC(7402, 'nor', 'Quad 2-input NOR', NG.map(g => ({ ...g })));
registerGateIC(7404, 'not', 'Hex inverter', HG.map(g => ({ ...g })));
registerGateIC(7408, 'and', 'Quad 2-input AND', QG.map(g => ({ ...g })));
registerGateIC(7432, 'or', 'Quad 2-input OR', QG.map(g => ({ ...g })));
registerGateIC(7486, 'xor', 'Quad 2-input XOR', QG.map(g => ({ ...g })));

// Additional common small/medium-scale integration gate packages.
const triple3 = [{ in: [1, 2, 13], out: 12 }, { in: [3, 4, 5], out: 6 }, { in: [9, 10, 11], out: 8 }];
registerGateIC(7410, 'nand', 'Triple 3-input NAND', triple3.map(g => ({ ...g })));
registerGateIC(7411, 'and', 'Triple 3-input AND', triple3.map(g => ({ ...g })));
const dual4 = [{ in: [1, 2, 4, 5], out: 6 }, { in: [9, 10, 12, 13], out: 8 }];
registerGateIC(7420, 'nand', 'Dual 4-input NAND', dual4.map(g => ({ ...g })));
registerGateIC(7421, 'and', 'Dual 4-input AND', dual4.map(g => ({ ...g })));
registerGateIC(7430, 'nand', '8-input NAND', [{ in: [1, 2, 3, 4, 5, 6, 11, 12], out: 8 }]);

// 7442: BCD-to-decimal decoder with active-low outputs (DIP-16).
const DEC42_OUTPUTS = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11];
const DEC42_INPUTS = [15, 14, 13, 12]; // A, B, C, D (least to most significant).
DEF[7442] = {
  n: 7442, pins: 16, vcc: 16, gnd: 8, desc: 'BCD-to-decimal decoder (10 active-low outputs)', op: 'custom',
  gates: DEC42_OUTPUTS.map((pin, index) => ({ in: DEC42_INPUTS, out: pin, fn: v => {
    if (!allKnown(v)) return X;
    const value = v[0] + 2 * v[1] + 4 * v[2] + 8 * v[3];
    return value > 9 || value !== index ? 1 : 0;
  } })),
  L: { 1: 'Y0', 2: 'Y1', 3: 'Y2', 4: 'Y3', 5: 'Y4', 6: 'Y5', 7: 'Y6', 8: 'GND', 9: 'Y7', 10: 'Y8', 11: 'Y9', 12: 'D', 13: 'C', 14: 'B', 15: 'A', 16: 'VCC' },
  tt: () => ({ head: ['BCD (D C B A)', 'Active-low output'], rows: Array.from({ length: 10 }, (_, value) => [value.toString(2).padStart(4, '0'), `Y${value}=0; others=1`]).concat([['1010–1111', 'All outputs=1']]), note: 'A is the least-significant input. Exactly one output is LOW for valid BCD 0–9; all outputs are HIGH for invalid BCD codes 10–15.' })
};

// 7447: BCD-to-seven-segment decoder. The simulator models active-low logic
// outputs; it does not model open-collector output current or LED resistors.
const SEGMENT_PINS = [13, 12, 11, 10, 9, 15, 14]; // a, b, c, d, e, f, g.
const SEGMENT_INPUTS = [7, 1, 2, 6, 3, 4, 5]; // A, B, C, D, LT, BI/RBO, RBI.
const SEGMENT_DIGITS = [
  [1, 1, 1, 1, 1, 1, 0], // 0
  [0, 1, 1, 0, 0, 0, 0], // 1
  [1, 1, 0, 1, 1, 0, 1], // 2
  [1, 1, 1, 1, 0, 0, 1], // 3
  [0, 1, 1, 0, 0, 1, 1], // 4
  [1, 0, 1, 1, 0, 1, 1], // 5
  [1, 0, 1, 1, 1, 1, 1], // 6
  [1, 1, 1, 0, 0, 0, 0], // 7
  [1, 1, 1, 1, 1, 1, 1], // 8
  [1, 1, 1, 1, 0, 1, 1]  // 9
];
function sevenSegmentOutput(values, segmentIndex) {
  const [a, b, c, d, lampTest, blanking, rippleBlank] = values;
  if (blanking === 0) return 1;
  if (blanking !== 1) return X;
  if (lampTest === 0) return 0;
  if (lampTest !== 1 || ![a, b, c, d].every(isBit)) return X;
  const digit = a + 2 * b + 4 * c + 8 * d;
  if (digit > 9) return X;
  if (digit === 0 && rippleBlank === 0) return 1;
  if (digit === 0 && rippleBlank !== 1) return X;
  return 1 - SEGMENT_DIGITS[digit][segmentIndex];
}
DEF[7447] = {
  n: 7447, pins: 16, vcc: 16, gnd: 8, desc: 'BCD-to-seven-segment decoder/driver (active-low outputs)', op: 'custom',
  gates: SEGMENT_PINS.map((pin, index) => ({ in: SEGMENT_INPUTS, out: pin, fn: values => sevenSegmentOutput(values, index) })),
  L: { 1: 'B', 2: 'C', 3: '/LT', 4: '/BI/RBO', 5: 'RBI', 6: 'D', 7: 'A', 8: 'GND', 9: 'e', 10: 'd', 11: 'c', 12: 'b', 13: 'a', 14: 'g', 15: 'f', 16: 'VCC' },
  tt: () => ({ head: ['BCD', 'a b c d e f g (active-low)'], rows: SEGMENT_DIGITS.map((segments, digit) => [digit.toString(2).padStart(4, '0'), segments.map(value => 1 - value).join(' ')]), note: 'LT is active LOW, BI/RBO is treated as an active-low blanking input, and RBI suppresses a zero. Invalid BCD inputs return X. The model represents logic levels only; it does not simulate open-collector current, pull-ups, LED current or series resistors.' })
};

// 74138: 3-to-8 decoder, active-low outputs, DIP-16.
const DEC_OUTPUTS = [15, 14, 13, 12, 11, 10, 9, 7];
const DEC_INPUTS = [1, 2, 3, 4, 5, 6]; // A, B, C, /G2A, /G2B, G1
const decOutput = index => v => {
  const [a, b, c, g2a, g2b, g1] = v;
  if (g1 === 0 || g2a === 1 || g2b === 1) return 1;
  if (!allKnown(v)) return X;
  return a + 2 * b + 4 * c === index ? 0 : 1;
};
DEF[74138] = {
  n: 74138, pins: 16, vcc: 16, gnd: 8, desc: '3-to-8 line decoder (active-low outputs)', op: 'custom',
  gates: DEC_OUTPUTS.map((pin, i) => ({ in: DEC_INPUTS, out: pin, fn: decOutput(i) })),
  L: { 1: 'A', 2: 'B', 3: 'C', 4: '/G2A', 5: '/G2B', 6: 'G1', 7: '/Y7', 8: 'GND', 9: '/Y6', 10: '/Y5', 11: '/Y4', 12: '/Y3', 13: '/Y2', 14: '/Y1', 15: '/Y0', 16: 'VCC' },
  tt: () => ({ head: ['CBA', '/Y7 … /Y0'], rows: Array.from({ length: 8 }, (_, k) => [k.toString(2).padStart(3, '0'), Array.from({ length: 8 }, (_, j) => k === 7 - j ? 0 : 1).join('')]), note: 'Enabled when G1=1, /G2A=0 and /G2B=0. The selected output is LOW; all other outputs are HIGH.' })
};

// 74151: 8-to-1 data selector with complementary outputs.
const MUX151_INPUTS = [4, 3, 2, 1, 15, 14, 13, 12, 11, 10, 9, 7]; // D0..D7, C, B, A, /G
const mux151 = v => {
  const data = v.slice(0, 8), [a, b, c, enableBar] = v.slice(8);
  if (enableBar === 1) return 0;
  if (enableBar !== 0 || ![a, b, c].every(isBit)) return X;
  return data[a + 2 * b + 4 * c];
};
DEF[74151] = {
  n: 74151, pins: 16, vcc: 16, gnd: 8, desc: '8-to-1 data selector with complementary outputs', op: 'custom',
  gates: [{ in: MUX151_INPUTS, out: 5, fn: mux151 }, { in: MUX151_INPUTS, out: 6, fn: v => inv(mux151(v)) }],
  L: { 1: 'D3', 2: 'D2', 3: 'D1', 4: 'D0', 5: 'Y', 6: '/W', 7: '/G', 8: 'GND', 9: 'C', 10: 'B', 11: 'A', 12: 'D7', 13: 'D6', 14: 'D5', 15: 'D4', 16: 'VCC' },
  tt: () => ({ head: ['CBA', 'Y', '/W'], rows: Array.from({ length: 8 }, (_, k) => [k.toString(2).padStart(3, '0'), `D${k}`, `/D${k}`]), note: '/G is active LOW. When disabled (HIGH), Y=0 and /W=1.' })
};

// 74157: quad 2-to-1 mux. G is an active-low strobe/enable.
const mux157Channels = [
  { a: 2, b: 3, y: 4 }, { a: 5, b: 6, y: 7 },
  { a: 11, b: 10, y: 9 }, { a: 14, b: 13, y: 12 }
];
const mux157Fn = v => {
  const [a, b, select, strobeBar] = v;
  if (strobeBar === 1) return 0;
  if (strobeBar !== 0 || !isBit(select)) return X;
  return select ? b : a;
};
DEF[74157] = {
  n: 74157, pins: 16, vcc: 16, gnd: 8, desc: 'Quad 2-to-1 multiplexer (active-low strobe)', op: 'custom',
  gates: mux157Channels.map(ch => ({ in: [ch.a, ch.b, 1, 15], out: ch.y, fn: mux157Fn })),
  L: { 1: 'S', 2: '1A', 3: '1B', 4: '1Y', 5: '2A', 6: '2B', 7: '2Y', 8: 'GND', 9: '3Y', 10: '3B', 11: '3A', 12: '4Y', 13: '4B', 14: '4A', 15: '/G', 16: 'VCC' },
  tt: () => ({ head: ['/G', 'S', 'A', 'B', 'Y'], rows: [[0, 0, 0, 0, 0], [0, 0, 0, 1, 0], [0, 0, 1, 0, 1], [0, 0, 1, 1, 1], [0, 1, 0, 0, 0], [0, 1, 0, 1, 1], [0, 1, 1, 0, 0], [0, 1, 1, 1, 1], [1, 'X', 'X', 'X', 0]], note: 'Four channels share S and /G. When /G=1 every output is LOW; otherwise S=0 selects A and S=1 selects B.' })
};

// 7474: dual D flip-flop, rising-edge triggered, active-low PRE and CLR.
DEF[7474] = {
  n: 7474, pins: 14, vcc: 14, gnd: 7, desc: 'Dual positive-edge D flip-flop', op: 'sequential',
  flipFlops: [
    { clk: 3, d: 2, pre: 4, clr: 1, q: 5, qb: 6 },
    { clk: 11, d: 12, pre: 10, clr: 13, q: 9, qb: 8 }
  ],
  gates: [
    { in: [3, 2, 4, 1], out: 5, fn: (_, ic) => ic.memory.ff[0].q },
    { in: [3, 2, 4, 1], out: 6, fn: (_, ic) => ic.memory.ff[0].qb },
    { in: [11, 12, 10, 13], out: 9, fn: (_, ic) => ic.memory.ff[1].q },
    { in: [11, 12, 10, 13], out: 8, fn: (_, ic) => ic.memory.ff[1].qb }
  ],
  L: { 1: '1CLR', 2: '1D', 3: '1CLK', 4: '1PRE', 5: '1Q', 6: '/1Q', 7: 'GND', 8: '/2Q', 9: '2Q', 10: '2PRE', 11: '2CLK', 12: '2D', 13: '2CLR', 14: 'VCC' },
  tt: () => ({ head: ['/PRE', '/CLR', 'CLK', 'D', 'Q+', '/Q+'], rows: [[0, 1, 'X', 'X', 1, 0], [1, 0, 'X', 'X', 0, 1], [0, 0, 'X', 'X', 1, 1], [1, 1, '↑', 0, 0, 1], [1, 1, '↑', 1, 1, 0], [1, 1, '—', 'X', 'Q', '/Q']], note: 'PRE and CLR are asynchronous active-low inputs. With both HIGH, Q captures D on the rising clock edge. PRE=CLR=0 is an invalid control combination.' })
};

// 7476: dual JK flip-flop, falling-edge triggered, asynchronous active-low PRE/CLR.
DEF[7476] = {
  n: 7476, pins: 16, vcc: 5, gnd: 13, desc: 'Dual negative-edge J-K flip-flop', op: 'sequential',
  flipFlops: [
    { clk: 1, pre: 2, clr: 3, j: 4, k: 16, q: 15, qb: 14 },
    { clk: 6, pre: 7, clr: 8, j: 9, k: 12, q: 11, qb: 10 }
  ],
  gates: [
    { in: [1, 2, 3, 4, 16], out: 15, fn: (_, ic) => ic.memory.ff[0].q },
    { in: [1, 2, 3, 4, 16], out: 14, fn: (_, ic) => ic.memory.ff[0].qb },
    { in: [6, 7, 8, 9, 12], out: 11, fn: (_, ic) => ic.memory.ff[1].q },
    { in: [6, 7, 8, 9, 12], out: 10, fn: (_, ic) => ic.memory.ff[1].qb }
  ],
  L: { 1: '1CLK', 2: '1PRE', 3: '1CLR', 4: '1J', 5: 'VCC', 6: '2CLK', 7: '2PRE', 8: '2CLR', 9: '2J', 10: '/2Q', 11: '2Q', 12: '2K', 13: 'GND', 14: '/1Q', 15: '1Q', 16: '1K' },
  tt: () => ({ head: ['/PRE', '/CLR', 'CLK', 'J', 'K', 'Q+'], rows: [[0, 1, 'X', 'X', 'X', 1], [1, 0, 'X', 'X', 'X', 0], [0, 0, 'X', 'X', 'X', 1], [1, 1, '↓', 0, 0, 'Q'], [1, 1, '↓', 0, 1, 0], [1, 1, '↓', 1, 0, 1], [1, 1, '↓', 1, 1, '/Q']], note: 'PRE and CLR are asynchronous active-low inputs. J/K is sampled on the falling clock edge. PRE=CLR=0 is invalid.' })
};

// 7483 / 74LS83A: 4-bit binary full adder, DIP-16. This is NOT the 74LS283 pinout.
const ADDER_INPUTS = [10, 8, 3, 1, 11, 7, 4, 16, 13]; // A1..A4, B1..B4, C0
const adderBits = v => {
  const sums = [];
  let carry = v[8];
  for (let bit = 0; bit < 4; bit++) {
    const a = v[bit], b = v[bit + 4];
    if (![a, b, carry].every(isBit)) {
      sums.push(X);
      carry = X;
    } else {
      const total = a + b + carry;
      sums.push(total & 1);
      carry = total >> 1;
    }
  }
  return [...sums, carry];
};
const addPins = [{ out: 9, bit: 0 }, { out: 6, bit: 1 }, { out: 2, bit: 2 }, { out: 15, bit: 3 }, { out: 14, bit: 4 }];
DEF[7483] = {
  n: 7483, pins: 16, vcc: 5, gnd: 12, desc: '4-bit binary full adder (74LS83A pinout)', op: 'custom',
  gates: addPins.map(({ out, bit }) => ({ in: ADDER_INPUTS, out, fn: v => adderBits(v)[bit] })),
  L: { 1: 'A4', 2: 'Σ3', 3: 'A3', 4: 'B3', 5: 'VCC', 6: 'Σ2', 7: 'B2', 8: 'A2', 9: 'Σ1', 10: 'A1', 11: 'B1', 12: 'GND', 13: 'C0', 14: 'C4', 15: 'Σ4', 16: 'B4' },
  tt: () => ({ head: ['A + B + C0', 'S3..S0', 'C4'], rows: [['0 + 0 + 0', '0000', 0], ['1 + 1 + 0', '0010', 0], ['15 + 0 + 1', '0000', 1], ['15 + 1 + 0', '0000', 1]], note: 'Inputs A1–A4 and B1–B4 are weighted from bit 0 to bit 3. 7483/74LS83A uses VCC=5 and GND=12; it is not pin-compatible with 74LS283.' })
};

// 7485: 4-bit magnitude comparator. Cascade inputs permit multi-chip comparison.
const COMP_INPUTS = [10, 12, 13, 15, 9, 11, 14, 1, 2, 3, 4]; // A0..3, B0..3, A<B in, A=B in, A>B in
const compare85 = v => {
  if (!allKnown(v)) return null;
  const a = v[0] + 2 * v[1] + 4 * v[2] + 8 * v[3];
  const b = v[4] + 2 * v[5] + 4 * v[6] + 8 * v[7];
  if (a > b) return [0, 0, 1]; // A<B, A=B, A>B
  if (a < b) return [1, 0, 0];
  return [v[8], v[9], v[10]];
};
DEF[7485] = {
  n: 7485, pins: 16, vcc: 16, gnd: 8, desc: '4-bit magnitude comparator with cascade inputs', op: 'custom',
  gates: [{ out: 7, bit: 0 }, { out: 6, bit: 1 }, { out: 5, bit: 2 }].map(({ out, bit }) => ({ in: COMP_INPUTS, out, fn: v => { const r = compare85(v); return r ? r[bit] : X; } })),
  L: { 1: 'B3', 2: 'A<B in', 3: 'A=B in', 4: 'A>B in', 5: 'A>B out', 6: 'A=B out', 7: 'A<B out', 8: 'GND', 9: 'B0', 10: 'A0', 11: 'B1', 12: 'A1', 13: 'A2', 14: 'B2', 15: 'A3', 16: 'VCC' },
  tt: () => ({ head: ['A vs B', 'A>B', 'A=B', 'A<B'], rows: [['A>B', 1, 0, 0], ['A=B', 'I(A>B)', 'I(A=B)', 'I(A<B)'], ['A<B', 0, 0, 1]], note: 'For a stand-alone comparator, tie A>B in (pin 4)=0, A<B in (pin 2)=0 and A=B in (pin 3)=1. Cascade outputs into the matching inputs of the next higher-order stage.' })
};

// 74139: dual 2-to-4 decoder, active-low outputs.
const DEC139 = [4, 5, 6, 7, 12, 11, 10, 9];
const DEC139_IN = [[1, 2, 3], [15, 14, 13]]; // /G, A, B
DEF[74139] = {
  n: 74139, pins: 16, vcc: 16, gnd: 8, desc: 'Dual 2-to-4 line decoder/demultiplexer', op: 'custom',
  gates: DEC139.map((out, i) => {
    const half = i < 4 ? 0 : 1, k = i % 4;
    return { in: DEC139_IN[half], out, fn: v => {
      if (v[0] === 1) return 1;
      if (v[0] !== 0 || !isBit(v[1]) || !isBit(v[2])) return X;
      return (v[1] + 2 * v[2]) === k ? 0 : 1;
    } };
  }),
  L: { 1: '1/G', 2: '1A', 3: '1B', 4: '1Y0', 5: '1Y1', 6: '1Y2', 7: '1Y3', 8: 'GND', 9: '2Y3', 10: '2Y2', 11: '2Y1', 12: '2Y0', 13: '2B', 14: '2A', 15: '2/G', 16: 'VCC' },
  tt: () => ({ head: ['/G', 'BA', '/Y3..0'], rows: [[1, 'X', '1111'], [0, '00', '1110'], [0, '01', '1101'], [0, '10', '1011'], [0, '11', '0111']], note: 'Each decoder half has an active-low enable and four active-low outputs.' })
};

// 74193: synchronous 4-bit up/down binary counter with asynchronous clear and active-low load.
DEF[74193] = {
  n: 74193, pins: 16, vcc: 16, gnd: 8, desc: 'Synchronous 4-bit up/down binary counter', op: 'sequential',
  counter: { up: 5, down: 4, clear: 14, load: 11, data: [15, 1, 10, 9], q: [3, 2, 6, 7], carry: 12, borrow: 13 },
  gates: [
    ...[3, 2, 6, 7].map((out, bit) => ({ in: [5, 4, 14, 11, 15, 1, 10, 9], out, fn: (_, ic) => ic.memory.bits[bit] })),
    { in: [5], out: 12, fn: (v, ic) => {
      if (!ic.memory.bits.every(isBit) || !isBit(v[0])) return X;
      return ic.memory.bits.every(x => x === 1) && v[0] === 0 ? 0 : 1;
    } },
    { in: [4], out: 13, fn: (v, ic) => {
      if (!ic.memory.bits.every(isBit) || !isBit(v[0])) return X;
      return ic.memory.bits.every(x => x === 0) && v[0] === 0 ? 0 : 1;
    } }
  ],
  L: { 1: 'B', 2: 'QB', 3: 'QA', 4: 'DOWN', 5: 'UP', 6: 'QC', 7: 'QD', 8: 'GND', 9: 'D', 10: 'C', 11: '/LOAD', 12: '/CO', 13: '/BO', 14: 'CLR', 15: 'A', 16: 'VCC' },
  tt: () => ({ head: ['CLR', '/LOAD', 'UP edge', 'DOWN edge', 'Action'], rows: [[1, 'X', 'X', 'X', 'Clear to 0000'], [0, 0, 'X', 'X', 'Load D,C,B,A'], [0, 1, '↑', 'HIGH', 'Increment'], [0, 1, 'HIGH', '↑', 'Decrement'], [0, 1, 'X', 'X', 'Hold']], note: 'CLR is asynchronous active HIGH. /LOAD is active LOW. UP counts on a rising edge when DOWN is HIGH; DOWN counts on a rising edge when UP is HIGH.' })
};

export { DEF, X, isBit, inv, and, or, xor };
