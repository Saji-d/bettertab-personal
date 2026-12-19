// Palette calculator. A leading "=" opts into evaluation of a bare number.
const NUMBER = /(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/iy;
const CONVERSION = /^(.*?)\s*°?(km|mi|kg|lb|c|f)\s+(?:to|in)\s+°?(km|mi|kg|lb|c|f)$/i;

function arithmetic(source) {
  let index = 0;
  const peek = () => source[index];
  function take(token) {
    if (peek() !== token) return false;
    index++;
    return true;
  }
  function finite(value) {
    if (!Number.isFinite(value)) throw new SyntaxError('Invalid result');
    return value;
  }

  function atom() {
    let value;
    if (take('(')) {
      value = sum();
      if (!take(')')) throw new SyntaxError('Missing closing parenthesis');
    } else {
      NUMBER.lastIndex = index;
      const match = NUMBER.exec(source);
      if (!match) throw new SyntaxError('Expected a number');
      index = NUMBER.lastIndex;
      value = finite(Number(match[0]));
    }
    // A following number or parenthesis makes "%" a remainder operator.
    if (peek() === '%' && !/[\d.(]/.test(source[index + 1] ?? '')) {
      index++;
      value /= 100;
    }
    return value;
  }

  function unary() {
    if (take('+')) return unary();
    if (take('-')) return -unary();
    const base = atom();
    return take('^') ? finite(base ** unary()) : base;
  }

  function product() {
    let value = unary();
    while (['*', '/', '%'].includes(peek())) {
      const op = source[index++];
      const right = unary();
      if (op === '*') value *= right;
      else if (op === '/') value /= right;
      else value %= right;
      finite(value);
    }
    return value;
  }

  function sum() {
    let value = product();
    while (peek() === '+' || peek() === '-') {
      const op = source[index++];
      const right = product();
      value = finite(op === '+' ? value + right : value - right);
    }
    return value;
  }

  // Remove whitespace around operators while rejecting split numeric tokens.
  if (/[\d.eE]\s+[\d.eE]|\d[eE]\s|\d[eE][+-]\s/.test(source)) throw new SyntaxError('Unexpected whitespace');
  source = source.replace(/\s+/g, '');
  const value = sum();
  if (index !== source.length || !Number.isFinite(value)) throw new SyntaxError('Invalid calculation');
  return value;
}

const UNITS = {
  km: { group: 'distance', factor: 1 },
  mi: { group: 'distance', factor: 1.609344 },
  kg: { group: 'mass', factor: 1 },
  lb: { group: 'mass', factor: 0.45359237 },
  c: { group: 'temperature', factor: 1, offset: 0, label: '°C' },
  f: { group: 'temperature', factor: 5 / 9, offset: 32, label: '°F' },
};

export function evaluateCalculation(input) {
  if (typeof input !== 'string' || input.length > 512) return null;
  const text = input.trim();
  const explicit = text.startsWith('=');
  const expression = (explicit ? text.slice(1) : text).trim();
  const conversion = expression.match(CONVERSION);
  try {
    if (conversion) {
      const [, amount, from, to] = conversion;
      const src = UNITS[from.toLowerCase()], dst = UNITS[to.toLowerCase()];
      if (src.group !== dst.group) return null;
      const value = (arithmetic(amount) - (src.offset ?? 0)) * src.factor / dst.factor + (dst.offset ?? 0);
      if (!Number.isFinite(value)) return null;
      return { value, unit: dst.label ?? to.toLowerCase() };
    }
    const operators = expression.replace(/(\d)e[+-]\d/gi, '$1').replace(/^[+-]/, '');
    if (!explicit && !/[+*/%^()-]/.test(operators)) return null;
    return { value: arithmetic(expression), unit: '' };
  } catch {
    return null;
  }
}

export function formatCalculation({ value, unit }) {
  return [Number(value.toPrecision(12)), unit].filter((part) => part !== '').join(' ');
}
