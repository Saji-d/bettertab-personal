import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSecrets, exportSnippets, filterSnippets, importSnippets, loadSnippets, normalizeSnippet, seedSnippets } from '../js/snippets.js';

test('Snippet examples have clear categories and no detectable credentials', async () => {
  const examples = await loadSnippets({ async get() { return {}; } });
  assert.equal(examples.length, 6);
  assert.deepEqual(examples.flatMap(({ text }) => detectSecrets(text)), []);
  assert.deepEqual(await loadSnippets({ async get(key) { return { [key]: [] }; } }), []);
});

test('Snippet search works across fields, tags, categories and favourites', () => {
  const data = seedSnippets();
  assert.deepEqual(filterSnippets(data, { search: 'sql group' }).map(({ id }) => id), ['sql-count']);
  assert.deepEqual(filterSnippets(data, { search: 'working git', category: 'Terminal', favorites: true }).map(({ id }) => id), ['git-status']);
  assert.deepEqual(normalizeSnippet({ title: ' Example ', text: '  indent', tags: ' JS ,js, test ' }).tags, ['js', 'test']);
});

test('Likely credentials are classified without returning their values', () => {
  const text = ['ghp_' + 'X'.repeat(36), 'api_key' + '=placeholder9', '-----BEGIN OPENSSH PRIVATE KEY-----',
    'https://sample:' + 'example-value@example.test'].join('\n');
  assert.deepEqual(detectSecrets(text), ['Private key', 'GitHub token', 'Credential assignment', 'URL credentials']);
  assert.deepEqual(detectSecrets('password=$PASSWORD\nAuthorization: Bearer <TOKEN>'), []);
});

test('Export and import round trip content, re-identify records and reject malformed files', () => {
  const original = seedSnippets();
  const imported = importSnippets(exportSnippets(original));
  assert.deepEqual(imported.map(({ id, ...other }) => other), original.map(({ id, ...other }) => other));
  assert.equal(new Set(imported.map(({ id }) => id)).size, original.length);
  assert.notEqual(imported[0].id, original[0].id);
  assert.throws(() => importSnippets('{"version":2,"snippets":[]}'));
  assert.throws(() => importSnippets('[null]'));
});
