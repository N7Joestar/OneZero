import { DEF } from '../components/ic-library.js';

export function validateCircuit(state) {
  const messages = [];
  const add = (level, text) => messages.push({ level, text });
  const ids = new Set();
  for (const ic of state.ics) {
    if (!DEF[ic.type]) add('error', `IC ${ic.id} uses an unknown model (${ic.type}).`);
    if (ids.has(ic.id)) add('error', `Duplicate component ID ${ic.id}.`);
    ids.add(ic.id);
    if (!Number.isInteger(ic.col) || ic.col < 0) add('error', `IC ${ic.type} is outside the valid board columns.`);
  }
  const seen = new Set();
  for (const wire of state.wires) {
    if (!wire.a || !wire.b || wire.a === wire.b) add('warning', `Wire ${wire.id} has an invalid endpoint.`);
    const pair = [wire.a, wire.b].sort().join('|');
    if (seen.has(pair)) add('warning', `Duplicate wire between ${wire.a} and ${wire.b}.`);
    seen.add(pair);
  }
  if (!state.psu) add('info', 'Trainer power is OFF. IC outputs are inactive.');
  if (!messages.length) add('success', 'Circuit structure looks valid.');
  return messages;
}
