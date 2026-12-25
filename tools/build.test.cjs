const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function setup(t) {
  const dir = fs.mkdtempSync(path.resolve('.test-site-'));
  t.after(() => {
    assert.equal(path.dirname(dir), process.cwd());
    assert(path.basename(dir).startsWith('.test-site-'));
    fs.rmSync(dir, { recursive: true });
  });
  const file = name => path.join(dir, name);
  const read = name => fs.readFileSync(file(name), 'utf8');
  const write = (name, data) => fs.writeFileSync(file(name), data);
  const build = (...args) => spawnSync(process.execPath, [path.resolve('tools/build.cjs'), ...args],
    { cwd: dir, encoding: 'utf8' });
  fs.mkdirSync(file('tools'));
  for (const item of ['tools/home.html', 'tools/layout.html', 'help.md']) fs.copyFileSync(item, file(item));
  fs.mkdirSync(file('legal/2001-01-01'), { recursive: true });
  for (const name of ['PRIVACY', 'TERMS', 'LEGAL']) {
    write(`legal/2001-01-01/${name}.md`, `# Ghostwright ${name}\n\n*Last updated January 1, 2001*\n\n[Privacy](PRIVACY.md)\n`);
  }
  fs.mkdirSync(file('release-notes'));
  write('releases.json', '{}');
  return { file, build, read, write };
}

test('a revision changes only its own feed entry and preserves previous documents', t => {
  const { file, build, read, write } = setup(t);
  assert.equal(build().status, 0);
  const before = JSON.parse(read('legal.json'));
  const original = read('TERMS.md');
  fs.cpSync(file('legal/2001-01-01'), file('legal/2001-01-02'), { recursive: true });
  const next = 'legal/2001-01-02/TERMS.md';
  write(next, original + 'Revision');
  assert.match(build().stderr, /Check the Last updated date/);
  write(next, read(next).replace('January 1', 'January 2'));
  assert.equal(build().status, 0);
  const after = JSON.parse(read('legal.json'));
  assert.deepEqual(after.privacy, before.privacy);
  assert.deepEqual(after.notices, before.notices);
  assert.equal(after.terms.markdown, next);
  assert.equal(read('TERMS.md'), read(next));
  assert.equal(read(before.terms.markdown), original);
  assert.match(read(after.terms.page), /href="privacy.html"/);
  assert.equal(build('--check').status, 0);
  write('TERMS.md', 'stale');
  assert.match(build('--check').stderr, /Stale TERMS.md/);
});

test('empty feed, platform selection, missing notes and prerelease ordering', t => {
  const { build, read, write } = setup(t);
  assert.equal(build().status, 0);
  assert.deepEqual(JSON.parse(read('releases.json')), {});
  const version = '1.0.0-beta.10';
  const beta = { windows: version, markdown: `release-notes/${version}.md`, releaseNotes: `release-notes/${version}.html` };
  write('releases.json', JSON.stringify({ beta }));
  assert.match(build().stderr, /Missing matching release notes/);
  write(beta.markdown, '## Improvements');
  write('release-notes/1.0.0-beta.2.md', '## Earlier');
  assert.equal(build().status, 0);
  assert.match(read(beta.releaseNotes), /<h2>Improvements/);
  const index = read('release-notes/index.html');
  assert(index.indexOf(version) < index.indexOf('1.0.0-beta.2'));
  write('releases.json', JSON.stringify({ beta: { ...beta, macos: '1.0.0-beta.2' } }));
  assert.match(build().stderr, /one shared beta version/);
});
