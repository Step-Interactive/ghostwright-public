// Build static web pages beside the unmodified Markdown consumed by the desktop app.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path').posix;
const { marked } = require('marked');
const semver = require('semver');

const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const layout = read('tools/layout.html');
const outputs = new Map();
const navigation = { '': 'Overview', 'release-notes/': 'Release notes', 'legal/': 'Legal', 'help.html': 'Help' };
const fill = (template, data) => template.replace(/{{(\w+)}}/g, (_, key) => data[key]);

function render(file, section, title, content) {
  const root = '../'.repeat(file.split('/').length - 1) || './';
  const nav = Object.entries(navigation).map(([url, label]) =>
    `<a href="${root}${url}"${section === url ? ' aria-current="page"' : ''}>${label}</a>`
  ).join('\n        ');
  outputs.set(file, fill(layout, { title, nav, root, content }));
}

function article(file, section, title, body) {
  render(file, section, title, `
    <article class="wrap">
      <p class="label">Ghostwright &nbsp; / &nbsp; ${navigation[section]}</p>
      <h1>${title}</h1>
      ${body}
    </article>`);
}

function sources(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3));
}

function markdown(file) {
  const source = read(file).trim();
  assert(source && !source.startsWith('---'), `Expected plain Markdown in ${file}`);
  // Documents are owner-approved repository content. Keep raw HTML out of both views.
  return marked.parse(source, { walkTokens(token) {
    assert(token.type !== 'html', `Unexpected HTML in ${file}`);
    if (token.type === 'link' || token.type === 'image') {
      // In the browser, keep cross-links in the same revision's HTML pages.
      if (/^(PRIVACY|TERMS|LEGAL)\.md$/.test(token.href)) {
        token.href = token.href.slice(0, -3).toLowerCase() + '.html';
      }
      assert(!token.href.startsWith('/') && !/^(?!https:|mailto:)\w+:/i.test(token.href),
        `Unexpected URL in ${file}`);
    }
  } });
}

// Keep each set together so the original cross-document Markdown links stay valid.
const documents = { privacy: 'PRIVACY', terms: 'TERMS', notices: 'LEGAL' };
const legal = {};
const cards = {};
const archive = [];
const dates = fs.readdirSync('legal', { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
assert(dates.length, 'Expected at least one legal revision');
const prettyDate = date => new Date(date).toLocaleDateString('en-US', {
  month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
});

for (const date of dates) {
  assert(/^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(date).toISOString().slice(0, 10) === date, `Invalid revision date: ${date}`);
  assert(date <= new Date().toISOString().slice(0, 10), `Future revision: ${date}`);
  const links = [];
  for (const [key, name] of Object.entries(documents)) {
    const file = `legal/${date}/${name}.md`;
    const source = read(file);
    const slug = name.toLowerCase();
    const page = `legal/${date}/${slug}.html`;
    const title = source.match(/^# Ghostwright ([A-Za-z ]+)\n/)?.[1];
    assert(title, `Expected Ghostwright title in ${file}`);
    if (!legal[key] || source !== read(legal[key].markdown)) {
      assert(source.split('\n')[2].endsWith(`Last updated ${prettyDate(date)}*`),
        `Check the Last updated date in ${file}`);
      legal[key] = { lastUpdated: date, markdown: file, page };
      cards[key] = 'Updated ' + prettyDate(date);
      links.push(`<li><a href="${date}/${slug}.html">${title}</a></li>`);
    }
    const body = markdown(file).replace(/^<h1>.*?<\/h1>\n/, '');
    article(page, 'legal/', title, body + '<p><a href="../">Legal archive</a></p>');
    if (date === dates.at(-1)) {
      outputs.set(name + '.md', source);
      article(slug + '.html', 'legal/', title, body + '<p><a href="legal/">Legal archive</a></p>');
    }
  }
  assert(links.length, `No changes in ${date}`);
  archive.unshift(`<h2>${prettyDate(date)}</h2><ul>${links.join('')}</ul>`);
}
outputs.set('legal.json', JSON.stringify(legal, null, 2) + '\n');
article('legal/index.html', 'legal/', 'Legal archive', archive.join('\n'));

const releases = JSON.parse(read('releases.json'));
assert(releases && typeof releases === 'object' && !Array.isArray(releases));
assert(Object.keys(releases).every(key => key === 'beta'), 'Unsupported channel');
const versions = sources('release-notes');
for (const version of versions) {
  assert(semver.valid(version) === version, `Invalid version: ${version}`);
}
let latest;
if ('beta' in releases) {
  const beta = releases.beta;
  const fields = ['windows', 'macos', 'markdown', 'releaseNotes'];
  assert(Object.keys(beta).every(key => fields.includes(key)), 'Unsupported beta field');
  const builds = ['windows', 'macos'].filter(key => key in beta).map(key => beta[key]);
  assert(builds.length && new Set(builds).size === 1, 'Expected one shared beta version');
  latest = builds[0];
  assert(versions.includes(latest), 'Missing matching release notes');
  assert.equal(beta.markdown, `release-notes/${latest}.md`);
  assert.equal(beta.releaseNotes, `release-notes/${latest}.html`);
}
const notes = versions.sort(semver.rcompare).map(version => {
  const base = 'release-notes/' + version;
  article(base + '.html', 'release-notes/', 'Ghostwright ' + version,
    markdown(base + '.md') + '<p><a href="./">All release notes</a></p>');
  return `<li><a href="${version}.html">${version}</a>${version === latest ? ' · Current beta' : ''}</li>`;
});
article('release-notes/index.html', 'release-notes/', 'Release notes',
  (notes.length ? `<ul>${notes.join('')}</ul>` : '<p>No release notes have been published yet.</p>') +
  '<p><a href="../help.html">How do I find my version?</a></p>');
article('help.html', 'help.html', 'Beta FAQ', markdown('help.md'));
render('index.html', '', 'Overview', fill(read('tools/home.html'), cards));

for (const [file, content] of outputs) {
  if (process.argv.includes('--check')) {
    assert(read(file) === content, `Stale ${file}. Rebuild the site.`);
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}
console.log(`${outputs.size} outputs, ${Object.keys(legal).length} current policies, ${versions.length} releases`);
