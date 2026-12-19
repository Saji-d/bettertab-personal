import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertCase, convertColor, convertTimestamp, decodeBase64, decodeUrl, diffLines,
  encodeBase64, encodeUrl, formatJson, generateUuid,
} from '../js/toolbox.js';

test('JSON formats source exactly and locates malformed tokens', () => {
  assert.equal(formatJson('{"large":9007199254740993,"large":4,"empty":[]}').formatted,
    '{\n  "large": 9007199254740993,\n  "large": 4,\n  "empty": []\n}');
  assert.equal(formatJson('{ "text": "some \\"text\\"" }', 0).formatted, '{"text":"some \\"text\\""}');
  assert.deepEqual(formatJson('[1,\r\n  2,]'), { error: 'Invalid JSON', position: 9, line: 2, column: 5 });
  assert.deepEqual(formatJson('{"x": truX}'), { error: 'Invalid JSON', position: 9, line: 1, column: 10 });
  assert.equal(formatJson('[1,').position, 3);
});

test('UTF-8 Base64 retains non-Latin text, emoji and BOM', () => {
  const text = '\ufeffবাংলা 😀 café'.repeat(2000);
  assert.equal(decodeBase64(encodeBase64(text)), text);
  assert.throws(() => decodeBase64('/w=='));
  assert.throws(() => decodeBase64('invalid!'));
});

test('UUID and URL component conversions use browser primitives', () => {
  assert.match(generateUuid(), /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.equal(encodeUrl('a b&চ'), 'a%20b%26%E0%A6%9A');
  assert.equal(decodeUrl('a%20b%26%E0%A6%9A'), 'a b&চ');
  assert.throws(() => decodeUrl('%gg'));
});

test('Unix seconds, milliseconds and ISO dates agree and format using IANA zones', () => {
  const spring = convertTimestamp('1710054000', 'seconds', 'America/New_York');
  assert.match(spring.zoned, /(?:03:00:00|3:00:00)/);
  assert.equal(spring.utc, '2024-03-10T07:00:00.000Z');
  assert.deepEqual(convertTimestamp('1710054000000', 'milliseconds', 'America/New_York'), spring);
  assert.deepEqual(convertTimestamp('2024-03-10T03:00:00-04:00', 'seconds', 'America/New_York'), spring);
  assert.equal(convertTimestamp('-0.001').milliseconds, -1);
  assert.throws(() => convertTimestamp('2025-02-29'));
  assert.throws(() => convertTimestamp('0', 'seconds', 'Not/A_Zone'));
});

test('Colour conversions handle HEX, percentages, decimal channels and HSL angle units', () => {
  assert.deepEqual(convertColor('#f00'), { hex: '#ff0000', rgb: 'rgb(255, 0, 0)', hsl: 'hsl(0, 100%, 50%)' });
  assert.equal(convertColor('rgb(100% 50% 0%)').hex, '#ff8000');
  assert.equal(convertColor('hsl(-.5turn, 100%, 50%)').hex, '#00ffff');
  assert.throws(() => convertColor('rgb(300, 0, 0)'));
});

test('Case conversions split acronyms and keep Unicode words', () => {
  const text = 'XMLHttp État_code';
  assert.equal(convertCase(text, 'camel'), 'xmlHttpÉtatCode');
  assert.equal(convertCase(text, 'snake'), 'xml_http_état_code');
  assert.equal(convertCase(text, 'kebab'), 'xml-http-état-code');
  assert.equal(convertCase(text, 'pascal'), 'XmlHttpÉtatCode');
  assert.equal(convertCase(text, 'title'), 'Xml Http État Code');
  assert.equal(convertCase(text, 'upper'), 'XMLHTTP ÉTAT_CODE');
  assert.equal(convertCase(text, 'lower'), 'xmlhttp état_code');
});

test('Line diff keeps repeated context and lists additions and removals in order', () => {
  assert.deepEqual(diffLines('keep\r\nold\r\nlast', 'keep\nnew\nlast\n'), [
    { type: 'equal', text: 'keep' }, { type: 'remove', text: 'old' },
    { type: 'add', text: 'new' }, { type: 'equal', text: 'last' }, { type: 'add', text: '' },
  ]);
  assert.deepEqual(diffLines('', 'new'), [{ type: 'add', text: 'new' }]);
  assert.throws(() => diffLines('a\n'.repeat(1200), 'b\n'.repeat(1200)), /smaller sections/);
});
