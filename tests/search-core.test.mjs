import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGINES, parsePrefix, asUrl, searchUrl, engineById, PREFIXES } from '../js/search-core.js';

test('prefixes switch the service only when followed by a space', () => {
  assert.deepEqual(parsePrefix('/g hello world'), { engine: 'google', query: 'hello world' });
  assert.deepEqual(parsePrefix('/c explain closures'), { engine: 'claude', query: 'explain closures' });
  assert.deepEqual(parsePrefix('/ai  hi'), { engine: 'chatgpt', query: 'hi' });
  assert.deepEqual(parsePrefix('/gh react'), { engine: 'github', query: 'react' });
  assert.deepEqual(parsePrefix('/P rust'), { engine: 'perplexity', query: 'rust' });
  assert.equal(parsePrefix('/g'), null);
  assert.equal(parsePrefix('/x something'), null);
  assert.equal(parsePrefix('g hello'), null);
  assert.deepEqual(Object.keys(PREFIXES).sort(), ['ai', 'c', 'g', 'gh', 'p']);
});

test('URL detection opens links and refuses anything that is not http(s)', () => {
  assert.equal(asUrl('github.com'), 'https://github.com/');
  assert.equal(asUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(asUrl('localhost:3000/app'), 'http://localhost:3000/app');
  assert.equal(asUrl('192.168.1.1'), 'http://192.168.1.1/');
  assert.equal(asUrl('linear.app/team'), 'https://linear.app/team');
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'chrome://settings', 'package.json', 'notes.md', 'hello world.com', 'react hooks', '', ' ']) {
    assert.equal(asUrl(bad), null, bad);
  }
});

test('every service builds an https link and encodes the text', () => {
  for (const e of ENGINES) {
    const u = searchUrl(e, 'a b&c=d/é');
    assert.match(u, /^https:\/\//, e.id);
    assert.ok(!u.includes('a b'), e.id);
    assert.ok(u.includes('a%20b%26c%3Dd%2F%C3%A9'), e.id);
    assert.match(e.home, /^https:\/\//, e.id);
  }
  assert.equal(engineById('nope').id, 'google');
});

test('the AI services that cannot be relied on to prefill are marked so the copy fallback shows', () => {
  assert.equal(engineById('claude').prefill, 'unofficial');
  assert.equal(engineById('chatgpt').prefill, 'unofficial');
  assert.equal(engineById('gemini').copy, true);
});
