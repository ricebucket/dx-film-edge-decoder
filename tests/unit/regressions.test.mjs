import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteIn } from '../../scripts/check-regressions.mjs';
import { lookupSnapshot } from '../../scripts/lib/lookup-snapshot.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// The page's own snapshots need a browser (`npm run check:regressions`); this
// one needs only the lookup code and the data, so it runs with the unit tests.
test('tests/regressions/lookups.txt is what the lookups find (after a change that was meant: `npm run check:regressions -- --update`)', () => {
  const kept = readFileSync(join(ROOT, 'tests', 'regressions', 'lookups.txt'), 'utf8');
  const now = lookupSnapshot(join(ROOT, 'site'));
  if (kept === now) return;
  const [was, is] = [new Set(kept.split('\n')), now.split('\n')];
  const differ = is.filter((line) => !was.has(line));
  const gone = kept.split('\n').filter((line) => !is.includes(line));
  assert.fail(`${differ.length} lines differ and ${gone.length - differ.length > 0 ? gone.length - differ.length : 0} are gone; the first: ${[...differ, ...gone].slice(0, 5).map((line) => line.replace(/\t/g, ' ')).join(' | ')}`);
});

test('`npm run check:regressions -- --against <folder>` takes a copy of the project and a copy of its site/ alike, as DEVELOPMENT.md says to make one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dx-against-'));
  try {
    const make = (folder) => {
      mkdirSync(join(dir, folder, 'js'), { recursive: true });
      for (const file of ['index.html', join('js', 'app.js')]) writeFileSync(join(dir, folder, file), '');
    };
    make(join('project', 'site')); // cp -r . <folder>
    make('before'); // cp -r site <folder>, where the folder is new
    mkdirSync(join(dir, 'other'));
    writeFileSync(join(dir, 'other', 'index.html'), ''); // some other page
    assert.equal(siteIn(join(dir, 'project')), join(dir, 'project', 'site'));
    assert.equal(siteIn(join(dir, 'before')), join(dir, 'before'));
    assert.equal(siteIn(join(dir, 'other')), null);
    assert.equal(siteIn(join(dir, 'none')), null);
    assert.equal(siteIn('HEAD'), null);
    // The project's own folder is such a copy too.
    assert.equal(siteIn(ROOT), join(ROOT, 'site'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every language of the page has its snapshot of the page in tests/regressions (a new language: `npm run check:regressions -- --update`)', () => {
  const languages = ['en', ...readdirSync(join(ROOT, 'site', 'js', 'i18n')).filter((file) => file.endsWith('.js')).map((file) => file.slice(0, -3))];
  assert.deepEqual(languages.filter((language) => !existsSync(join(ROOT, 'tests', 'regressions', `page.${language}.txt`))), []);
});

// The strip can show one problem, a failed parity check. A state that only looks like one (two bars changed pass the
// check again) would leave its words, its corrections and its heading out of every snapshot.
test('the state of the page snapshots named for a code that fails its check holds one, in every language: its address is the cells themselves, which the page writes only for such a code', () => {
  const files = readdirSync(join(ROOT, 'tests', 'regressions')).filter((file) => /^page\..+\.txt$/.test(file)).sort();
  assert.ok(files.length >= 2, files.join(', '));
  for (const file of files) {
    const state = readFileSync(join(ROOT, 'tests', 'regressions', file), 'utf8').split('\n=== ').find((block) => block.startsWith('desktop / a code that fails its check\n'));
    assert.ok(state, `${file} has the state`);
    assert.match(state, /^address: \?bits=[01]+&lang=/m, `${file}: the state's address`);
  }
});
