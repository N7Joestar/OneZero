import { isBit } from './ic-library.js';

export function updateCounter(ic, definition, read) {
  const pins = definition.counter;
  if (!pins) return false;
  const m = ic.memory;
  const clear = read(pins.clear);
  const load = read(pins.load);
  const up = read(pins.up);
  const down = read(pins.down);
  const oldBits = m.bits.join('');
  const risingUp = m.lastUp === 0 && up === 1 && down === 1;
  const risingDown = m.lastDown === 0 && down === 1 && up === 1;

  if (clear === 1) m.bits = [0, 0, 0, 0];
  else if (load === 0) m.bits = pins.data.map(pin => read(pin));
  else if (clear === 0 && load === 1 && (risingUp || risingDown) && !(risingUp && risingDown)) {
    if (!m.bits.every(isBit)) m.bits = ['X', 'X', 'X', 'X'];
    else {
      const value = m.bits.reduce((sum, bit, i) => sum + (bit << i), 0);
      const next = (value + (risingUp ? 1 : -1) + 16) % 16;
      m.bits = [0, 1, 2, 3].map(bit => (next >> bit) & 1);
    }
  }
  m.lastUp = up;
  m.lastDown = down;
  return oldBits !== m.bits.join('');
}
