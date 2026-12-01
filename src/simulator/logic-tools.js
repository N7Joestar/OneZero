const PRECEDENCE = { '|': 1, '+': 1, '^': 2, '&': 3, '*': 3, '.': 3 };

function tokenize(source) {
  const compact = source.replace(/\s+/g, '').toUpperCase();
  if (!compact) throw new Error('Enter a Boolean expression first.');
  const raw = [];
  for (let index = 0; index < compact.length; index++) {
    const char = compact[index];
    if (/[A-D01]/.test(char) || '()!~\'&*.+|^'.includes(char)) raw.push(char);
    else throw new Error(`Unsupported character: ${char}`);
  }
  const result = [];
  const endsAtom = token => /^[A-D01]$/.test(token) || token === ')' || token === "'";
  const startsAtom = token => /^[A-D01]$/.test(token) || token === '(' || token === '!' || token === '~';
  for (const token of raw) {
    const previous = result[result.length - 1];
    if (previous && endsAtom(previous) && startsAtom(token)) result.push('&');
    result.push(token);
  }
  return result;
}

function parse(source) {
  const tokens = tokenize(source);
  let cursor = 0;
  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];
  const parsePrimary = () => {
    const token = consume();
    if (token === '!' || token === '~') return { type: 'not', child: parsePrimary() };
    if (token === '(') {
      const expression = parseExpression(1);
      if (consume() !== ')') throw new Error('Missing closing parenthesis.');
      return expression;
    }
    if (/^[A-D]$/.test(token || '')) return { type: 'variable', name: token };
    if (token === '0' || token === '1') return { type: 'constant', value: Number(token) };
    throw new Error(`Unexpected token: ${token ?? 'end of expression'}`);
  };
  const parseExpression = minimum => {
    let left = parsePrimary();
    while (peek() === "'") { consume(); left = { type: 'not', child: left }; }
    while (PRECEDENCE[peek()] >= minimum) {
      const operator = consume();
      const precedence = PRECEDENCE[operator];
      const right = parseExpression(precedence + 1);
      left = { type: operator === '+' || operator === '|' ? 'or' : operator === '^' ? 'xor' : 'and', left, right };
    }
    return left;
  };
  const tree = parseExpression(1);
  if (cursor !== tokens.length) throw new Error(`Unexpected token: ${tokens[cursor]}`);
  return tree;
}

export function evaluateBooleanTree(tree, variables) {
  switch (tree.type) {
    case 'constant': return tree.value;
    case 'variable': return variables[tree.name] ? 1 : 0;
    case 'not': return 1 - evaluateBooleanTree(tree.child, variables);
    case 'and': return evaluateBooleanTree(tree.left, variables) & evaluateBooleanTree(tree.right, variables);
    case 'or': return evaluateBooleanTree(tree.left, variables) | evaluateBooleanTree(tree.right, variables);
    case 'xor': return evaluateBooleanTree(tree.left, variables) ^ evaluateBooleanTree(tree.right, variables);
    default: throw new Error('Invalid expression tree.');
  }
}

function grayCode(bits) {
  return Array.from({ length: 1 << bits }, (_, index) => index ^ (index >> 1));
}

function countOnes(pattern) { return [...pattern].filter(bit => bit === '1').length; }
function combinePatterns(a, b) {
  let different = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (a[i] === '-' || b[i] === '-') return null;
    if (different !== -1) return null;
    different = i;
  }
  if (different === -1) return null;
  return a.slice(0, different) + '-' + a.slice(different + 1);
}

function minimizeSOP(minterms, variables) {
  const width = variables.length;
  if (minterms.length === 0) return '0';
  if (minterms.length === (1 << width)) return '1';
  let current = minterms.map(value => ({ pattern: value.toString(2).padStart(width, '0'), covered: [value] }));
  const prime = new Map();
  while (current.length) {
    const used = new Set();
    const next = new Map();
    for (let i = 0; i < current.length; i++) {
      for (let j = i + 1; j < current.length; j++) {
        const pattern = combinePatterns(current[i].pattern, current[j].pattern);
        if (!pattern) continue;
        used.add(i); used.add(j);
        const covered = [...new Set([...current[i].covered, ...current[j].covered])].sort((a, b) => a - b);
        next.set(pattern, { pattern, covered });
      }
    }
    current.forEach((term, index) => { if (!used.has(index)) prime.set(term.pattern, term); });
    current = [...next.values()];
  }
  const primes = [...prime.values()];
  const choices = minterms.map(term => primes.map((primeTerm, index) => primeTerm.covered.includes(term) ? index : -1).filter(index => index >= 0));
  const essential = new Set();
  choices.forEach(options => { if (options.length === 1) essential.add(options[0]); });
  const coveredBy = selected => new Set([...selected].flatMap(index => primes[index].covered));
  let covered = coveredBy(essential);
  const remaining = minterms.filter(value => !covered.has(value));
  const candidates = primes.map((_, index) => index).filter(index => !essential.has(index));
  let best = null;
  const evaluateSelection = selection => {
    const full = new Set([...essential, ...selection]);
    const all = coveredBy(full);
    if (!minterms.every(value => all.has(value))) return;
    const literalCount = [...full].reduce((sum, index) => sum + primes[index].pattern.replace(/-/g, '').length, 0);
    const score = [full.size, literalCount];
    if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && score[1] < best.score[1])) best = { full, score };
  };
  // With at most four variables, exhaustive cover search remains small and deterministic.
  const search = (position, selected) => {
    if (position === candidates.length) { evaluateSelection(selected); return; }
    if (best && essential.size + selected.length >= best.score[0]) {
      const possible = coveredBy(new Set([...essential, ...selected]));
      if (!minterms.every(value => possible.has(value)) && essential.size + selected.length >= best.score[0]) return;
    }
    search(position + 1, selected);
    selected.push(candidates[position]);
    search(position + 1, selected);
    selected.pop();
  };
  if (remaining.length) search(0, []); else evaluateSelection([]);
  const selected = best?.full || essential;
  const terms = [...selected].map(index => primes[index].pattern).map(pattern => {
    const literals = [...pattern].map((bit, index) => bit === '-' ? '' : bit === '1' ? variables[index] : `${variables[index]}'`).filter(Boolean);
    return literals.join('');
  });
  return terms.length ? terms.join(' + ') : '0';
}

function minimizePOS(maxterms, variables) {
  if (maxterms.length === 0) return '1';
  if (maxterms.length === (1 << variables.length)) return '0';
  const complementSop = minimizeSOP(maxterms, variables);
  const productTerms = complementSop.split(' + ');
  const sumTerms = productTerms.map(term => {
    const literals = term.match(/[A-D]'?/g) || [];
    return `(${literals.map(literal => literal.endsWith("'") ? literal[0] : `${literal}'`).join(' + ')})`;
  });
  return sumTerms.join(' . ');
}

export function analyseExpression(source) {
  const tree = parse(source);
  const variables = [...new Set((source.toUpperCase().match(/[A-D]/g) || []))].sort();
  if (!variables.length) variables.push('A');
  if (variables.length > 4) throw new Error('The lab tool supports up to four variables (A–D).');
  const rows = Array.from({ length: 1 << variables.length }, (_, index) => {
    const values = Object.fromEntries(variables.map((name, column) => [name, (index >> (variables.length - column - 1)) & 1]));
    return { ...values, Y: evaluateBooleanTree(tree, values), minterm: index };
  });
  const minterms = rows.filter(row => row.Y === 1).map(row => row.minterm);
  const mapRows = Math.floor(variables.length / 2);
  const mapColumns = variables.length - mapRows;
  const rowOrder = grayCode(mapRows);
  const columnOrder = grayCode(mapColumns);
  const kmap = rowOrder.map(row => columnOrder.map(column => {
    const minterm = (row << mapColumns) | column;
    return rows[minterm].Y;
  }));
  return {
    variables, rows, minterms,
    maxterms: rows.filter(row => row.Y === 0).map(row => row.minterm),
    sop: minimizeSOP(minterms, variables),
    pos: minimizePOS(rows.filter(row => row.Y === 0).map(row => row.minterm), variables),
    kmap, rowOrder, columnOrder, mapRows, mapColumns
  };
}
