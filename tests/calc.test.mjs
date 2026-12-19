import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCalculation, formatCalculation } from '../js/calc.js';

test('Palette maths follows operator precedence and right-associative powers', () => {
  for (const [input, value] of [
    ['2+3*4', 14], ['(2+3)*4', 20], ['2^3^2', 512], ['-2^2', -4], ['2^-2', .25],
    ['1e-2 * 8', .08], ['7 % 4', 3], ['7 % (-3)', 1], ['10% + 25%', .35],
    ['50% * (1 + 5%)', .525], ['= 2', 2],
  ]) assert.deepEqual(evaluateCalculation(input), { value, unit: '' }, input);
});

test('Unit conversion is bidirectional across each supported unit pair', () => {
  for (const [input, value, unit] of [
    ['1 mi to km', 1.609344, 'km'], ['1.609344 km in mi', 1, 'mi'],
    ['1 lb to kg', .45359237, 'kg'], ['0.45359237 kg to lb', 1, 'lb'],
    ['(100 - 5) °C in °F', 203, '°F'], ['-40 F to C', -40, '°C'],
  ]) {
    const result = evaluateCalculation(input);
    assert.equal(result.unit, unit);
    assert.ok(Math.abs(result.value - value) < 1e-10);
  }
  assert.equal(formatCalculation(evaluateCalculation('0.1 + 0.2')), '0.3');
  assert.equal(formatCalculation(evaluateCalculation('32 F to C')), '0 °C');
});

test('Palette ignores unsafe syntax, plain queries, nonfinite and incompatible results', () => {
  for (const input of ['abc', '2026', '1e-3', '-20', '1 2 + 3', '2**2', '2 +', 'Infinity + 1',
    'globalThis.alert(1)', '1/0', '1/(1/0)', '2 km to kg', '3 + 2; alert(1)', '1e + 2', '('.repeat(513)]) {
    assert.equal(evaluateCalculation(input), null, input);
  }
});
