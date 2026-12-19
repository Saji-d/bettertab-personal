import test from 'node:test';
import assert from 'node:assert/strict';
import { getProjectShortcuts, loadProjects, normalizeProject, normalizeProjectUrl, projectShortcuts, seedProjects } from '../js/projects.js';

test('Project examples start with empty, independently editable link lists', async () => {
  const projects = await loadProjects({ async get() { return {}; } });
  assert.deepEqual(projects.map(({ name }) => name), ['World Bridge', 'Qualify First', 'Lumifi Solutions', 'Aria ERP']);
  assert.deepEqual(projectShortcuts(projects), []);
  projects[0].links.push({});
  assert.deepEqual(seedProjects()[0].links, []);
  assert.deepEqual(await loadProjects({ async get(key) { return { [key]: [] }; } }), []);
});

test('Project URLs require an absolute HTTP(S) scheme and exclude user info', () => {
  assert.equal(normalizeProjectUrl(' Https://EXAMPLE.test/dev?q=1 '), 'https://example.test/dev?q=1');
  assert.equal(normalizeProjectUrl('http://localhost:8800'), 'http://localhost:8800/');
  for (const url of ['javascript:alert(1)', '/docs', 'file:///doc', '//example.test', 'https://',
    'https://sample:bogus@example.test', 'https://exa\nmple.test', 'https://example.test\\@test.test']) {
    assert.equal(normalizeProjectUrl(url), null, url);
  }
});

test('Palette shortcuts use normalized links and ignore unsafe saved URLs', async () => {
  const project = normalizeProject({ id: 'a', name: ' Example ', icon: ' ✦ ', links: [{ kind: 'github', url: 'https://example.test/repo' }] });
  const items = [{ ...project, links: [...project.links, { kind: 'custom', label: 'Bad', url: 'javascript:void(0)' }] }];
  assert.deepEqual(await getProjectShortcuts({ async get(key) { return { [key]: items }; } }), [
    { projectId: 'a', title: 'Example · GitHub', icon: '✦', url: 'https://example.test/repo' },
  ]);
  assert.throws(() => normalizeProject({ name: 'Example', links: [{ kind: 'custom', url: 'data:text/plain,hi' }] }));
});
