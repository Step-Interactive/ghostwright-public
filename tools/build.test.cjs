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

test('current and dated pages link to their own document history', t => {
  const { build, read } = setup(t);
  assert.equal(build().status, 0);
  const archive = read('legal/index.html');
  for (const [key, entry] of Object.entries(JSON.parse(read('legal.json')))) {
    const name = path.basename(entry.markdown, '.md');
    const page = path.basename(entry.page);
    assert(read(page).includes(`href="legal/#${key}">${name} archive</a>`));
    assert(read(entry.page).includes(`href="../#${key}">${name} archive</a>`));
    assert(archive.includes(`<h2 id="${key}">${name}</h2><ul><li><a href="2001-01-01/${page}">`));
  }
});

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

test('a second publication on the same date gets distinct paths and keeps the first snapshot', t => {
  const { file, build, read, write } = setup(t);
  assert.equal(build().status, 0);
  const before = JSON.parse(read('legal.json'));
  const original = read(before.privacy.markdown);
  const originalPage = read(before.privacy.page);
  const next = 'legal/2001-01-01-02';
  fs.cpSync(file('legal/2001-01-01'), file(next), { recursive: true });
  assert.match(build().stderr, /No changes/);
  write(next + '/PRIVACY.md', original + '## Optional checks\n');
  assert.equal(build().status, 0);
  const after = JSON.parse(read('legal.json'));
  assert.deepEqual(after, { ...before, privacy: {
    lastUpdated: before.privacy.lastUpdated,
    markdown: next + '/PRIVACY.md', page: next + '/privacy.html'
  } });
  assert.equal(read(before.privacy.markdown), original);
  assert.equal(read(before.privacy.page), originalPage);
  assert.equal(read('PRIVACY.md'), read(after.privacy.markdown));
  assert.match(read(after.privacy.page), /<h2>Optional checks<\/h2>/);
  const archive = read('legal/index.html');
  assert.match(archive, /January 1, 2001 · Revision 2/);
  assert.match(archive, /2001-01-01-02\/privacy.html[\s\S]*2001-01-01\/privacy.html/);
  assert.equal(build('--check').status, 0);
});

test('revision numbers cannot skip a snapshot', t => {
  const { file, build } = setup(t);
  fs.cpSync(file('legal/2001-01-01'), file('legal/2001-01-01-03'), { recursive: true });
  assert.match(build().stderr, /Invalid revision sequence/);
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
