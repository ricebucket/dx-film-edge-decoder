import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { blank } from '../../scripts/lib/js-source.mjs';

const app = readFileSync(new URL('../../site/js/app.js', import.meta.url), 'utf8');

// The parts of the page (PARTS in site/js/app.js) are drawn again when their
// view of the state changes. A part that read the state anywhere else would
// show something it does not list, and miss its changes: the bug this
// structure is there to prevent. The test sees direct reads only: a helper
// that reads the state, called while a part draws, passes unseen.
test('each part of the page reads the state only in its `view`, which is what decides when it is drawn again', () => {
  const start = app.indexOf('  const PARTS = {\n');
  const end = app.indexOf('\n  };\n', start);
  assert.ok(start > 0 && end > start, 'PARTS not found in site/js/app.js');
  const lines = app.slice(start, end).split('\n');
  const parts = lines.filter((line) => /^ {4}\w+: \{$/.test(line)).map((line) => line.trim().split(':')[0]);
  assert.deepEqual(parts, ['strip', 'toolbar', 'tabs', 'source', 'result']);
  // One `view` and one `draw` each; the state is named on the lines of the views alone.
  assert.equal(lines.filter((line) => /^ {6}view: /.test(line)).length, parts.length);
  assert.equal(lines.filter((line) => /^ {6}draw[:(]/.test(line)).length, parts.length);
  const outside = lines.filter((line) => /\bstate\b/.test(line) && !/^ {6}view: /.test(line) && !/^\s*\/\//.test(line));
  assert.deepEqual(outside, []);
  // What follows from the state by a rule (isEmpty, mirrored, photoRow, edited) is asked in the views too.
  const rules = lines.filter((line) => /\b(isEmpty|mirrored|photoOnStrip|photoRow|edited)\(\)/.test(line) && !/^ {6}view: /.test(line));
  assert.deepEqual(rules, []);
});

test('the page keeps what it shows in one object: no part of it in a variable of its own', () => {
  // The tab that is open and where the code came from were such variables once.
  assert.doesNotMatch(app, /^\s*let (way|origin|resultShown|sourceShown)\b/m);
  assert.match(app, /const state = \{ format: 'long', cells: emptyCells\('long'\), loaded: false, picked: \[\], origin: null, way: 'copy', mirrored: false, look: 'negative' \};/);
});

// The small drawings (ICONS in site/js/ui-dom.js) and the places that draw
// them. A drawing that nothing draws is sent with every visit for nothing,
// and a name that the list does not have draws an empty box. The check fails
// closed: a call whose name it cannot read fails it.
test('every small drawing in the list is drawn somewhere on the page, and every drawing asked for is in the list', () => {
  const js = new URL('../../site/js/', import.meta.url);
  const list = /\n {2}const ICONS = \{\n([\s\S]*?)\n {2}\};\n/.exec(readFileSync(new URL('ui-dom.js', js), 'utf8'));
  assert.ok(list, 'ICONS not found in site/js/ui-dom.js');
  const listed = list[1].split('\n').map((line) => {
    const entry = /^ {4}(\w+): '[^']+',$/.exec(line);
    assert.ok(entry, `an entry of ICONS that the test cannot read: ${line}`);
    return entry[1];
  });
  // The names asked for: those written in the first argument of each call of icon().
  const asked = new Set();
  const lookedUp = [];
  for (const file of readdirSync(js).filter((name) => name.endsWith('.js')).sort()) {
    const src = readFileSync(new URL(file, js), 'utf8');
    const code = blank(src); // comments and the insides of strings are blank, every offset kept
    for (const call of code.matchAll(/(?<![\w$])icon\(/g)) {
      if (code.slice(0, call.index).endsWith('function ')) continue; // where icon() itself is written
      const open = call.index + call[0].length;
      let close = open;
      for (let level = 1; level > 0; close++) {
        assert.ok(close < code.length, `${file}: a call of icon() that does not close`);
        if (code[close] === '(') level++;
        else if (code[close] === ')') level--;
      }
      // Up to the first comma: no comma is left inside a string, and no call so far has brackets in its name.
      const comma = code.slice(open, close - 1).indexOf(',');
      const first = src.slice(open, comma < 0 ? close - 1 : open + comma);
      const names = [...first.matchAll(/'([^']*)'/g)].map((name) => name[1]);
      if (names.length) names.forEach((name) => asked.add(name));
      else lookedUp.push(`${file}: icon(${first})`);
    }
    // The one call that looks its name up takes it from the `icon:` of a kind, in the same file.
    if (file === 'ui-source.js') for (const kind of src.matchAll(/\bicon: '([^']*)'/g)) asked.add(kind[1]);
  }
  assert.deepEqual(lookedUp, ['ui-source.js: icon(kind.icon)']);
  assert.deepEqual([...asked].filter((name) => !listed.includes(name)), [], 'asked for, and not in the list');
  assert.deepEqual(listed.filter((name) => !asked.has(name)), [], 'in the list, and drawn nowhere');
});
