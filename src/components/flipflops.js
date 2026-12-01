import { isBit } from './ic-library.js';

export function updateFlipFlops(ic, definition, read) {
  if (!definition.flipFlops) return false;
  let changed = false;
  definition.flipFlops.forEach((pinMap, index) => {
    const memory = ic.memory.ff[index];
    const clk = read(pinMap.clk);
    const pre = pinMap.pre === undefined ? 1 : read(pinMap.pre);
    const clr = pinMap.clr === undefined ? 1 : read(pinMap.clr);
    const data = pinMap.d === undefined ? undefined : read(pinMap.d);
    const j = pinMap.j === undefined ? undefined : read(pinMap.j);
    const k = pinMap.k === undefined ? undefined : read(pinMap.k);
    const oldQ = memory.q;
    const oldClock = memory.lastClk;
    let q = oldQ;
    let qb;

    if (pre === 0 && clr === 0) { q = 1; qb = 1; } // Invalid control combination: both outputs HIGH.
    else if (pre === 0) { q = 1; qb = 0; }
    else if (clr === 0) { q = 0; qb = 1; }
    else if (definition.n === 7474 && oldClock === 0 && clk === 1) q = data;
    else if (definition.n === 7476 && oldClock === 1 && clk === 0) {
      if (j === 0 && k === 0) q = oldQ;
      else if (j === 0 && k === 1) q = 0;
      else if (j === 1 && k === 0) q = 1;
      else if (j === 1 && k === 1) q = isBit(oldQ) ? 1 - oldQ : 'X';
      else q = 'X';
    }

    if (qb === undefined) qb = isBit(q) ? 1 - q : 'X';
    if (memory.q !== q || memory.qb !== qb || memory.lastClk !== clk) changed = true;
    memory.q = q;
    memory.qb = qb;
    memory.lastClk = clk;
  });
  return changed;
}
