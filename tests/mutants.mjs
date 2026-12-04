// Mutants: the project with one thing broken, each beside the test that must
// then fail. `npm run test:mutants` tries them all (scripts/run-mutants.mjs),
// in copies of the project: a mutant whose test still passes shows a test that
// no longer guards what it was written for.
//
// A fix or a rule comes with its test, and the test with its mutant here: the
// fix taken out again, or the rule loosened the way a later change might.
//
//   name     what is broken, in a few words; no two the same
//   change   [file, the text taken out, the text put in its place] one or
//            more times. The text taken out must be in the file exactly once:
//            `npm test` fails when the code has moved on and it no longer is
//            (tests/unit/mutants.test.mjs), and names the mutant to bring up
//            to date.
//   fails    the test that must fail: `e2e(file, words, device)` for a browser
//            test in tests/e2e/<file>.spec.cjs with these words in its name,
//            on the desktop unless a device is named (android, iphone);
//            `unit(file, words)` for one in tests/unit/<file>.test.mjs;
//            `regressions` for the page's snapshots, which
//            `npm run check:regressions` compares.

const e2e = (file, name, device = 'desktop') => ({ kind: 'e2e', file: `tests/e2e/${file}.spec.cjs`, name, device });
const unit = (file, name) => ({ kind: 'unit', file: `tests/unit/${file}.test.mjs`, name });
const regressions = { kind: 'regressions' };

export const MUTANTS = [
  // ---- `npm run check:types`
  {
    name: 'check:types says nothing of a name imported from a module that lacks it',
    change: [['scripts/check-types.mjs', '  2305, 2614, 2724, // a name imported from a module that does not export it\n', '']],
    fails: unit('checks', 'check:types reports unused and unreached code'),
  },

  // ---- The search: its words (`analyze`), tests/unit/search-words.mjs
  {
    name: 'search: marks around digits joined by a mark stay on them',
    change: [['site/js/dx-lookup.js', 'return JOINED.test(core) ? core : t;', 'return t;']],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: only the marks after such digits are dropped',
    change: [['site/js/dx-lookup.js', 'const AROUND = /^[^\\p{L}\\p{N}]+|[^\\p{L}\\p{N}]+$/gu;', 'const AROUND = /[^\\p{L}\\p{N}]+$/gu;']],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: "search: a letter's own mark is split from it",
    change: [['site/js/dx-lookup.js', 'replace(/([^\\P{L}a-z]\\p{M}*)([a-z0-9])/gu', 'replace(/([^\\P{L}a-z])([a-z0-9])/gu']],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: letters of another script stay joined to Latin letters before them',
    change: [['site/js/dx-lookup.js', ".replace(/([a-z0-9])([^\\P{L}a-z])/gu, '$1 $2')", '']],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: a word with letters of another script is matched by its Latin letters and digits alone',
    change: [['site/js/dx-lookup.js', "const key = OTHER.test(t) ? '' : compact(t);", 'const key = compact(t);']],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: a number with marks around it does not read as a number',
    change: [['site/js/dx-lookup.js', "const bare = String(query || '').trim().replace(AROUND, '');", "const bare = String(query || '').trim();"]],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: a cassette number that gives no DX number does not read as a number',
    change: [['site/js/dx-lookup.js', 'number: Boolean(codec.parseDxNumber(bare) || codec.parseCassette(bare))', 'number: Boolean(codec.parseDxNumber(bare))']],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: a dash between digits stays as typed',
    change: [['site/js/dx-lookup.js', ".replace(/(\\d)[-\\u2010-\\u2015\\u2212]+(?=\\d)/g, '$1-')", '']],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: a mark typed on its own is left out of the words',
    change: [['site/js/dx-lookup.js', ".split(/\\s+/).filter(Boolean).map((t) => {", ".split(/\\s+/).filter((t) => /[\\p{L}\\p{N}]/u.test(t)).map((t) => {"]],
    fails: unit('search', 'the search takes each typed text of the table'),
  },
  {
    name: 'search: a text with no words is searched',
    change: [['site/js/dx-lookup.js', '      if (!typed.words.length) return [];\n', '']],
    fails: unit('search', 'a text with no words finds nothing'),
  },
  {
    name: 'search: the page asks about a number with the marks typed around it',
    change: [['site/js/ui-finder.js', 'else if (lookup.analyze(q).number)', 'else if (codec.parseDxNumber(q) || codec.parseCassette(q))']],
    fails: e2e('lookup', 'Find a film searches names'),
  },

  // ---- The search: how well a row matches (`matcher`) and the ranking
  {
    name: 'search: words of neighboring fields written together count as one',
    change: [['site/js/dx-lookup.js', 'h.fieldWords.flatMap(joinsOf)', 'joinsOf(h.words)']],
    fails: unit('lookup', 'words of neighboring fields written together are none'),
  },
  {
    name: 'search: a match in other fields comes before pieces of the name',
    change: [['site/js/dx-lookup.js', 'pieces: 4, elsewhere: 3', 'pieces: 2.9, elsewhere: 3']],
    fails: unit('lookup', 'every word somewhere in the name comes before a match in other fields'),
  },
  {
    name: 'search: pieces of the name come before the text as typed in it',
    change: [['site/js/dx-lookup.js', 'inName: 8, pieces: 4', 'inName: 3.5, pieces: 4']],
    fails: unit('lookup', 'every word somewhere in the name comes before a match in other fields'),
  },
  {
    name: 'search: the start of a word comes before a whole word',
    change: [['site/js/dx-lookup.js', 'words: 9, starts: 8.5', 'words: 8.5, starts: 9']],
    fails: unit('lookup', 'names match by words within one field'),
  },
  {
    name: 'search: digits joined by a mark run into other digits',
    change: [['site/js/dx-lookup.js', "asTyped(t, '0-9', '0-9'), asTyped(t, 'a-z0-9', 'a-z0-9'), asTyped(t, 'a-z0-9', '0-9')", "asTyped(t, '', ''), asTyped(t, 'a-z0-9', 'a-z0-9'), asTyped(t, 'a-z0-9', '0-9')"]],
    fails: unit('lookup', 'digits joined by a mark stay apart'),
  },
  {
    name: 'search: digits joined by a mark are a whole word with a letter against them',
    change: [['site/js/dx-lookup.js', "asTyped(t, '0-9', '0-9'), asTyped(t, 'a-z0-9', 'a-z0-9'), asTyped(t, 'a-z0-9', '0-9')", "asTyped(t, '0-9', '0-9'), asTyped(t, '0-9', '0-9'), asTyped(t, 'a-z0-9', '0-9')"]],
    fails: unit('lookup', 'a dash between digits finds the same films however it is typed'),
  },
  {
    name: 'search: digits joined by a mark start a word with a letter before them',
    change: [['site/js/dx-lookup.js', "asTyped(t, '0-9', '0-9'), asTyped(t, 'a-z0-9', 'a-z0-9'), asTyped(t, 'a-z0-9', '0-9')", "asTyped(t, '0-9', '0-9'), asTyped(t, 'a-z0-9', 'a-z0-9'), asTyped(t, '0-9', '0-9')"]],
    fails: unit('lookup', 'digits joined by a mark, outside the name'),
  },
  {
    name: 'search: digits joined by a mark are never a whole word outside the name',
    change: [['site/js/dx-lookup.js', 'wordElsewhere: (h) => whole.test(h.text),', 'wordElsewhere: () => false,']],
    fails: unit('lookup', 'digits joined by a mark, outside the name'),
  },
  {
    name: 'search: digits joined by a mark never start a word outside the name',
    change: [['site/js/dx-lookup.js', 'startElsewhere: (h) => start.test(h.text),', 'startElsewhere: () => false,']],
    fails: unit('lookup', 'digits joined by a mark, outside the name'),
  },
  {
    name: 'search: the start of a word counts as a whole word of the name',
    change: [['site/js/dx-lookup.js', 'wordOfName: (h) => h.nameJoins.includes(c),', 'wordOfName: (h) => h.nameRuns.some((r) => r.startsWith(c)),']],
    fails: unit('search', 'matches its example row as well as the table says'),
  },
  {
    name: 'search: a row that lacks a word is found by the others',
    change: [['site/js/dx-lookup.js', 'if (!tests.every((k) => k.found(h))) return 0;', 'if (!tests.some((k) => k.found(h))) return 0;']],
    fails: unit('search', 'matches its example row as well as the table says'),
  },
  {
    name: 'search: a mark typed against a part of a word is left out where the name is asked for each word',
    change: [['site/js/dx-lookup.js', "inName: (h) => h.name.includes(t) || (word.kind === 'letters' && word.key === t && (", "inName: (h) => h.name.includes(t) || (word.kind === 'letters' && ("]],
    fails: unit('search', 'matches its example row as well as the table says'),
  },
  {
    name: 'search: a word typed without the mark its name has counts for the name only as typed',
    change: [['site/js/dx-lookup.js', 'if (tests.every((k) => k.inName(h))) return MATCH.pieces;', 'if (tests.every((k) => h.name.includes(k.t))) return MATCH.pieces;']],
    fails: unit('search', 'matches its example row as well as the table says'),
  },
  {
    name: 'search: a mark typed against a part of a word is left out where the name is asked for the text as typed',
    change: [['site/js/dx-lookup.js', 'if (h.name.includes(text)) return MATCH.inName;', "if (h.name.includes(text.replace(/[^\\p{L}\\p{N} ]+( |$)/gu, '$1'))) return MATCH.inName;"]],
    fails: unit('search', 'matches its example row as well as the table says'),
  },
  {
    name: 'search: two levels change places',
    change: [['site/js/dx-lookup.js', 'starts: 8.5, inName: 8,', 'starts: 8, inName: 8.5,']],
    fails: unit('search', 'the levels are numbers from 10 down'),
  },
  {
    name: "search: a field's words run into the next field's",
    change: [['site/js/dx-lookup.js', '      runs: words.flatMap(runsFrom),', '      runs: runsFrom(words.flat()),']],
    fails: unit('search', 'a row of the index keeps each field apart'),
  },
  {
    name: 'search: films are ranked without how well they match',
    change: [['site/js/dx-lookup.js', 'if (match) found.push({ entry: h.entry, score: scoreOf(h.entry, match) });', 'if (match) found.push({ entry: h.entry, score: scoreOf(h.entry) });']],
    fails: unit('search', 'films are listed by how well they match first'),
  },
  {
    name: 'ranking: the registry weighs no more than a certainty',
    change: [['site/js/dx-lookup.js', 'registry: 1e3,', 'registry: 1,']],
    fails: unit('lookup', 'each part of a score outweighs all the parts after it'),
  },
  {
    name: 'ranking: a film without a note gets nothing for it',
    change: [['site/js/dx-lookup.js', 'noNote: 10,', 'noNote: 0,']],
    fails: unit('regressions', 'lookups.txt is what the lookups find'),
  },

  // ---- Mirror and the photo reader
  {
    name: "Mirror turns the strip with the reader's tab open",
    change: [['site/js/app.js', "  const mirrored = () => state.mirrored && state.way !== 'photo';", '  const mirrored = () => state.mirrored;']],
    fails: e2e('photo', 'Mirror is for copying by hand'),
  },
  {
    name: "the Mirror button shows with the reader's tab open",
    change: [['site/js/app.js', "        $('mirror-toggle').hidden = !view.mirrorOffered;\n", '']],
    fails: e2e('photo', 'Mirror is for copying by hand'),
  },
  {
    name: "the Mirror button is grayed out, not hidden, with the reader's tab open",
    change: [['site/js/app.js', "        $('mirror-toggle').hidden = !view.mirrorOffered;\n", "        $('mirror-toggle').disabled = !view.mirrorOffered;\n"]],
    fails: e2e('photo', 'Mirror is for copying by hand', 'android'),
  },
  {
    name: 'Mirror comes back at copying with a photo on the strip',
    change: [['site/js/app.js', '    if (leavesReader && state.mirrored && photoOnStrip()) {\n      state.mirrored = false;\n      savePrefs();\n    }\n', '']],
    fails: e2e('photo', 'Mirror is for copying by hand'),
  },
  {
    name: 'Mirror goes off at copying without a photo on the strip',
    change: [['site/js/app.js', '    if (leavesReader && state.mirrored && photoOnStrip()) {', '    if (leavesReader && state.mirrored) {']],
    fails: e2e('photo', 'Mirror is for copying by hand', 'iphone'),
  },
  {
    name: 'Mirror going off at copying is not kept',
    change: [['site/js/app.js', '      state.mirrored = false;\n      savePrefs();\n    }\n    update();', '      state.mirrored = false;\n    }\n    update();']],
    fails: e2e('photo', 'Mirror is for copying by hand'),
  },
  {
    name: 'nothing is drawn again as a tab is chosen',
    change: [['site/js/app.js', "      savePrefs();\n    }\n    update();\n    if (next === 'photo') {", "      savePrefs();\n    }\n    if (next === 'photo') {"]],
    fails: e2e('photo', 'Mirror is for copying by hand'),
  },
  {
    name: "a mirrored strip keeps the photo's row",
    change: [['site/js/app.js', 'const photoRow = () => (photoOnStrip() && !mirrored() ? state.origin.lined : null);', 'const photoRow = () => (photoOnStrip() ? state.origin.lined : null);']],
    fails: e2e('photo', 'while the strip is not mirrored and the layout stays'),
  },

  // ---- The page: one state, and parts drawn again when their view of it changes
  {
    name: 'every part is drawn again at every change',
    change: [['site/js/app.js', '      part.shown = view;\n', '']],
    fails: e2e('lookup', 'the film look and Mirror leave the result as it is'),
  },
  {
    name: 'the result is not drawn again for another film picked',
    change: [['site/js/app.js', 'empty: isEmpty(), picked: pickKey(state.picked) }),', 'empty: isEmpty() }),']],
    fails: e2e('lookup', 'a film picked to show its barcode comes first in the result'),
  },
  {
    name: 'the result takes the all-zero code for an empty strip',
    change: [['site/js/app.js', '      view: () => ({ format: state.format, cells: state.cells, empty: isEmpty(), picked: pickKey(state.picked) }),', '      view: () => ({ format: state.format, cells: state.cells, picked: pickKey(state.picked) }),']],
    fails: e2e('decoder', 'a link to the all-zero code shows it'),
  },
  {
    name: 'the bar above the strip is not drawn again when the strip is edited',
    change: [['site/js/app.js', '      view: () => ({ origin: state.origin, edited: edited() }),', '      view: () => ({ origin: state.origin }),']],
    fails: e2e('photo', 'while the strip is not mirrored and the layout stays'),
  },
  {
    name: 'the toolbar does not follow the tab that is open',
    change: [['site/js/app.js', "mirrored: mirrored(), mirrorOffered: state.way !== 'photo', canUndo", 'mirrored: mirrored(), mirrorOffered: true, canUndo']],
    fails: e2e('photo', 'Mirror is for copying by hand'),
  },
  {
    name: 'a part reads the state where it draws',
    change: [['site/js/app.js', "        $('way-copy').hidden = view.way !== 'copy';", "        $('way-copy').hidden = state.way !== 'copy';"]],
    fails: unit('app', 'each part of the page reads the state only in its'),
  },
  {
    name: 'the tab that is open is kept in a variable of its own',
    change: [['site/js/app.js', '  let photo = null;\n', "  let photo = null;\n  let way = 'copy';\n"]],
    fails: unit('app', 'the page keeps what it shows in one object'),
  },

  // ---- The strip's rows on one grid
  {
    name: "the ruler's row comes after the film's",
    change: [['site/css/style.css', '[photo-end ruler-start] auto [ruler-end film-start] auto [film-end fields-start] auto [fields-end];', '[photo-end film-start] auto [film-end ruler-start] auto [ruler-end fields-start] auto [fields-end];']],
    fails: e2e('decoder', 'mirror reverses the strip on screen'),
  },
  {
    name: "a photo's row comes after the ruler's",
    change: [['site/css/style.css', '[caption-end photo-start] auto [photo-end ruler-start] auto [ruler-end film-start] auto', '[caption-end ruler-start] auto [ruler-end photo-start] auto [photo-end film-start] auto']],
    fails: e2e('photo', 'while the strip is not mirrored and the layout stays'),
  },
  {
    name: "mirrored, the strip's columns stay as they are",
    change: [['site/css/style.css', '.strip.is-mirrored .strip__canvas {\n  grid-template-columns: [tail-start] var(--tail-w) [tail-end code-start] var(--code-w) [code-end label-start] var(--label-w) [label-end];\n}\n', '']],
    fails: e2e('decoder', 'mirror reverses the strip on screen'),
  },
  {
    name: "mirrored, the film's number stays before its code",
    change: [['site/css/style.css', '.strip.is-mirrored .film__row {\n  flex-direction: row-reverse;\n}\n', '']],
    fails: e2e('decoder', 'mirror reverses the strip on screen'),
  },
  {
    name: "the ruler is not in the code's column",
    change: [['site/css/style.css', '.ruler {\n  grid-row: ruler;\n  grid-column: code;\n}', '.ruler {\n  grid-row: ruler;\n}']],
    fails: e2e('decoder', 'mirror reverses the strip on screen'),
  },
  {
    name: "the labels under the strip are not in the code's column",
    change: [['site/css/style.css', '.annot {\n  grid-row: fields;\n  grid-column: code;\n}', '.annot {\n  grid-row: fields;\n}']],
    fails: e2e('decoder', 'mirror reverses the strip on screen'),
  },
  {
    name: "the film's number is not as wide as its column",
    change: [['site/css/style.css', '.film__label {\n  flex: none;\n  box-sizing: border-box;\n  width: var(--label-w);\n', '.film__label {\n  flex: none;\n  box-sizing: border-box;\n']],
    fails: e2e('decoder', 'mirror reverses the strip on screen'),
  },
  {
    name: 'the header needs color-mix() again: see-through in a browser without it',
    change: [['site/css/style.css', '  background: var(--header-bg);\n', '  background: color-mix(in srgb, var(--bg) 88%, transparent);\n']],
    fails: unit('style', 'no color is mixed by the browser'),
  },
  {
    name: 'a color written out is no longer the mix of the colors it comes from',
    change: [['site/css/style.css', '  --film-mark: #1f2327;\n', '  --film-mark: #2f3337;\n']],
    fails: unit('style', 'no color is mixed by the browser'),
  },
  {
    name: "a photo under its label is not in the code's column",
    change: [['site/css/style.css', '.strip__photo canvas {\n  grid-row: photo;\n  grid-column: code;\n', '.strip__photo canvas {\n  grid-row: photo;\n']],
    fails: e2e('photo', 'stands above the photo'),
  },
  {
    name: '"Photo detail" stays beside the photo on a strip that scrolls',
    change: [['site/css/style.css', '.strip[data-format="short"] .strip__photo-label,\n.strip.is-overflowing .strip__photo-label {', '.strip[data-format="short"] .strip__photo-label {']],
    fails: e2e('photo', 'stands above the photo', 'android'),
  },
  {
    name: '"Photo detail" stays before a 7-bar code, where there is no room',
    change: [['site/css/style.css', '.strip[data-format="short"] .strip__photo-label,\n.strip.is-overflowing .strip__photo-label {', '.strip.is-overflowing .strip__photo-label {']],
    fails: e2e('photo', 'lines up over the strip too'),
  },
  {
    name: '"Photo detail" lies in the row of the photo it should stand above',
    change: [['site/css/style.css', '.strip.is-overflowing .strip__photo-label {\n  grid-row: caption;\n', '.strip.is-overflowing .strip__photo-label {\n']],
    fails: e2e('photo', 'lines up over the strip too'),
  },
  {
    name: "the stylesheet puts the ruler's row after the film's",
    change: [['site/css/style.css', '[photo-end ruler-start] auto [ruler-end film-start] auto [film-end fields-start] auto [fields-end];', '[photo-end film-start] auto [film-end ruler-start] auto [ruler-end fields-start] auto [fields-end];']],
    fails: unit('style', 'the strip is laid out with plain grid alone'),
  },
  {
    name: 'the strip needs subgrid again',
    change: [['site/css/style.css', '.film {\n  grid-row: film;\n  grid-column: 1 / -1;\n}', '.film {\n  grid-row: film;\n  grid-column: 1 / -1;\n  grid-template-columns: subgrid;\n}']],
    fails: unit('style', 'the strip is laid out with plain grid alone'),
  },
  {
    name: 'the photo on the strip touches the ruler',
    change: [['site/css/style.css', '  height: calc(var(--cell) * 2.6);\n  margin-bottom: 8px;\n', '  height: calc(var(--cell) * 2.6);\n']],
    fails: e2e('photo', 'while the strip is not mirrored and the layout stays'),
  },
  {
    name: 'the photo on the strip is half as tall',
    change: [['site/css/style.css', '  height: calc(var(--cell) * 2.6);\n  margin-bottom: 8px;\n', '  height: calc(var(--cell) * 1.3);\n  margin-bottom: 8px;\n']],
    fails: e2e('photo', 'while the strip is not mirrored and the layout stays'),
  },
  {
    name: '"Photo detail" beside the photo stands at the top of its row, not level with the photo',
    change: [['site/css/style.css', '  grid-column: label;\n  align-self: center;\n', '  grid-column: label;\n']],
    fails: e2e('photo', 'stands above the photo, at its left, where it shows whole'),
  },
  {
    name: 'no room under "Photo detail" where it stands above the photo',
    change: [['site/css/style.css', '  margin-bottom: 0;\n  padding: 0 0 4px;\n', '  margin-bottom: 0;\n  padding: 0;\n']],
    fails: e2e('photo', 'stands above the photo, at its left, where it shows whole', 'android'),
  },
  {
    name: "a photo's row keeps its own colors in forced colors",
    change: [['site/css/style.css', '  .film,\n  .looks__film {\n    forced-color-adjust: none;', '  .film,\n  .strip__photo,\n  .looks__film {\n    forced-color-adjust: none;']],
    fails: e2e('photo', 'label beside the photo takes'),
  },

  // ---- The cells that are the same on every film: the start and stop patterns, and the unassigned cells
  {
    name: 'an unassigned cell can be changed again (the codec)',
    change: [['site/js/dx-codec.js', "          editable: f.kind !== 'fixed' && f.kind !== 'blank',\n", "          editable: f.kind !== 'fixed',\n"]],
    fails: unit('codec', 'says which cells can be changed'),
  },
  {
    name: 'a bar in an unassigned cell comes along to the other layout',
    change: [['site/js/dx-codec.js', '      .map((c) => (!c.editable ? String(c.fixed) : c.cell <= shared ? bits[c.cell - 1] : \'0\'))', '      .map((c) => (!c.editable && c.cell !== 14 ? String(c.fixed) : c.cell <= shared ? bits[c.cell - 1] : \'0\'))']],
    fails: unit('codec', 'transplant keeps Part 1 and Part 2'),
  },
  {
    name: 'an unassigned cell can be changed again (the strip): a click, a key or a stroke puts a bar in it',
    change: [['site/js/dx-codec.js', "          editable: f.kind !== 'fixed' && f.kind !== 'blank',\n", "          editable: f.kind !== 'fixed',\n"]],
    fails: e2e('decoder', 'the two unassigned cells take no bar'),
  },
  {
    name: 'an address can put a bar in a cell that is the same on every film',
    change: [['site/js/app.js', "    codec.layout(format).map((c) => (c.editable ? cells[c.cell - 1] : String(c.fixed))).join('');\n", "    cells;\n"]],
    fails: e2e('decoder', 'the two unassigned cells take no bar'),
  },
  {
    name: 'Backspace right after the last cell was typed takes back the key before it',
    change: [['site/js/ui-strip.js', '            if (typedLast === cellNo) setCell(cellNo, false);\n            else if (back !== undefined) {', '            if (back !== undefined) {']],
    fails: e2e('decoder', 'Backspace right after the last cell was typed takes that key back'),
  },
  {
    name: 'the last cell is still the one just typed after the arrow keys went away from it and back',
    change: [['site/js/ui-strip.js', '        e.preventDefault();\n        typedLast = null;\n        if (target !== undefined && target !== null) moveFocus(target);', '        e.preventDefault();\n        if (target !== undefined && target !== null) moveFocus(target);']],
    fails: e2e('decoder', 'Backspace right after the last cell was typed takes that key back'),
  },
  {
    name: 'the last cell is still the one just typed after its key was undone',
    change: [['site/js/ui-strip.js', '      if (outside) typedLast = null;\n', '']],
    fails: e2e('decoder', 'Backspace right after the last cell was typed takes that key back'),
  },
  {
    name: 'the last cell is still the one just typed after focus left the strip and came back',
    change: [['site/js/ui-strip.js', '        if (!track.contains(e.relatedTarget)) typedLast = null;\n', '']],
    fails: e2e('decoder', 'Backspace right after the last cell was typed takes that key back'),
  },
  {
    name: 'the last cell is still the one just typed after a press on it',
    change: [['site/js/ui-strip.js', '        if (!btn || e.button !== 0) return;\n        typedLast = null;\n', '        if (!btn || e.button !== 0) return;\n']],
    fails: e2e('decoder', 'Backspace right after the last cell was typed takes that key back'),
  },
  {
    name: 'an unassigned cell on the strip is named as a cell of the start and stop patterns is',
    change: [['site/js/ui-strip.js', "c.editable ? null : c.kind === 'blank' ? t('Unassigned: always empty') : t('Same on every film'),", "c.editable ? null : t('Same on every film'),"]],
    fails: e2e('decoder', 'cells 14 and 26 are called unassigned'),
  },
  {
    name: 'the photo reader gives a reading with a bar where every film has a gap',
    change: [['site/js/dx-image.js', '    return offered(reading);\n', '    return reading;\n']],
    fails: unit('image', 'a bar where every film has a gap, as a speck of dirt leaves'),
  },
  {
    name: 'the photo reader takes a scratched-off start or stop bar for a bar where there is none, and gives no reading',
    change: [['site/js/dx-image.js', '.filter((c) => c.fixed === 0 && reading.bits[c.cell - 1] === \'1\')', '.filter((c) => c.fixed !== null && Number(reading.bits[c.cell - 1]) !== c.fixed)']],
    fails: unit('image', 'a start or stop bar scratched off still reads'),
  },
  {
    name: 'the photo reader says nothing of where it looked when it gives no reading for such a bar',
    change: [['site/js/dx-image.js', "reason: reading.elevenBars ? 'eleven' : 'extra-bar', format, reversed, polarity, slope, clockY, dataY, x0, unit, cells, clockScore, stray };", "reason: reading.elevenBars ? 'eleven' : 'extra-bar' };"]],
    fails: unit('image', 'a bar where every film has a gap, as a speck of dirt leaves'),
  },
  {
    name: 'a 7-bar reading that may be a cut-off 11-bar code, and has such a bar, is refused without the advice for a code cut off',
    change: [['site/js/dx-image.js', "reason: reading.elevenBars ? 'eleven' : 'extra-bar', format,", "reason: 'extra-bar', format,"]],
    fails: unit('image', 'boxed too tightly to read either way'),
  },
  {
    name: 'the photo shows no mark on a code that is not given for such a bar',
    change: [['site/js/ui-photo.js', '      else if (result && result.stray) drawRefused(ctx, k, dpr);\n', '']],
    fails: e2e('photo', 'is marked on the photo: a frame around it, and the cell that has the bar'),
  },
  {
    name: 'the mark of such a bar is on another cell when the film is seen from the back',
    change: [['site/js/ui-photo.js', 'const x = r.x0 + (r.reversed ? r.cells - cell : cell - 1) * r.unit;\n        const y = r.dataY', 'const x = r.x0 + (cell - 1) * r.unit;\n        const y = r.dataY']],
    fails: e2e('photo', 'is marked on the photo: a frame around it, and the cell that has the bar'),
  },
  {
    name: 'the reader does not say which cells have such a bar',
    change: [['site/js/dx-image.js', 'x0, unit, cells, clockScore, stray };', 'x0, unit, cells, clockScore, stray: [] };']],
    fails: unit('image', 'a bar where every film has a gap, as a speck of dirt leaves'),
  },
  {
    name: 'the photo panel has no words for a reading refused for such a bar',
    change: [['site/js/ui-photo.js', "    'extra-bar': t('A valid code could not be read: a bar is where none belongs.'),\n", '']],
    fails: e2e('photo', 'a bar where every film has a gap is no code to the reader'),
  },

  // ---- The sources stay as they are written
  {
    name: 'the build gives a maker of the I3A list a name that the list does not have',
    change: [['scripts/build-data.mjs', "    return { label, name };\n", "    return label === 'Harman Technologies' ? { label, name, aka: 'ILFORD Photo' } : { label, name };\n"]],
    fails: unit('data', 'match the CSV sources'),
  },

  // ---- The small drawings
  {
    name: 'a drawing that nothing draws is back in the list',
    change: [['site/js/ui-dom.js', "    chevron: 'm7 10 5 5 5-5',\n  };", "    chevron: 'm7 10 5 5 5-5',\n    arrow: 'M5 12h14M13 6l6 6-6 6',\n  };"]],
    fails: unit('app', 'every small drawing in the list is drawn somewhere on the page'),
  },
  {
    name: 'the status of a valid code asks for a drawing that the list does not have',
    change: [['site/js/ui-result.js', "icon('check')", "icon('tick')"]],
    fails: unit('app', 'every drawing asked for is in the list'),
  },
  {
    name: 'a kind of the bar above the strip names a drawing that the list does not have',
    change: [['site/js/ui-source.js', "icon: 'barcode'", "icon: 'bars'"]],
    fails: unit('app', 'every drawing asked for is in the list'),
  },

  // ---- The photo reader
  {
    name: 'the strip watches its scroller for its width again',
    change: [['site/js/ui-strip.js', 'if (resizeObserver) resizeObserver.observe(width);', 'if (resizeObserver) resizeObserver.observe(scroller);']],
    fails: e2e('photo', 'starts and stops scrolling with a photo'),
  },
  {
    name: 'the photo panel never promises corrections for a reading that fails its checks',
    change: [['site/js/ui-photo.js', '        notes.push(codec.nearMisses(onStrip, r.format).length\n', '        notes.push(false\n']],
    fails: e2e('photo', 'promises the corrections that the strip then lists'),
  },
  {
    name: 'the photo panel promises corrections for the code as read, not as the strip will have it',
    change: [['site/js/ui-photo.js', '        notes.push(codec.nearMisses(onStrip, r.format).length\n', '        notes.push(codec.nearMisses(r.bits, r.format).length\n']],
    fails: e2e('photo', 'promises the corrections that the strip then lists'),
  },
  {
    name: 'a paste takes the first image, file or not',
    change: [['site/js/ui-photo.js', "const item = images.find((i) => i.kind === 'file') || images[0];", 'const item = images[0];']],
    fails: e2e('photo', 'the first image that is a file'),
  },
  {
    name: 'the line that runs while the reader loads flickers under reduced motion',
    change: [['site/css/style.css', '.photo[aria-busy="true"]:empty::before { animation-duration: 3s !important; }', '.photo[aria-busy="true"]:empty::before { animation-duration: 3s; }']],
    fails: e2e('photo', 'the line that runs while the reader loads goes slowly'),
  },
  {
    name: 'an SVG file is opened',
    change: [['site/js/ui-photo.js', "      if (/^image\\/svg/.test(blob.type)) throw new Error('not a photo');\n", '']],
    fails: e2e('photo', 'an SVG file is not opened'),
  },
  {
    name: 'only an SVG file of the exact type is refused',
    change: [['site/js/ui-photo.js', 'if (/^image\\/svg/.test(blob.type))', "if (blob.type === 'image/svg+xml')"]],
    fails: e2e('photo', 'an SVG file is not opened'),
  },
  {
    name: 'a flipped photo turns left the wrong way',
    change: [['site/js/ui-photo.js', 'turns = (turns + (flip ? 1 : 3)) % 4;', 'turns = (turns + 3) % 4;']],
    fails: e2e('photo', 'on a flipped photo'),
  },
  {
    name: 'a flipped photo turns right the wrong way',
    change: [['site/js/ui-photo.js', 'turns = (turns + (flip ? 3 : 1)) % 4;', 'turns = (turns + 1) % 4;']],
    fails: e2e('photo', 'on a flipped photo'),
  },
  {
    name: 'a photo is sent to the server',
    change: [['site/js/ui-photo.js', '      const ticket = ++loads;\n', "      const ticket = ++loads;\n      fetch('index.html', { method: 'POST', body: p.blob }).catch(() => {});\n"]],
    fails: e2e('photo', 'a photo stays in the page'),
  },
  {
    name: "a photo's name is kept in the browser",
    change: [['site/js/ui-photo.js', '      const ticket = ++loads;\n', "      const ticket = ++loads;\n      try { localStorage.setItem('dx-photo-name', p.blob.name); } catch (e) {}\n"]],
    fails: e2e('photo', 'a photo stays in the page'),
  },
  {
    name: 'a preview of a photo is kept in the browser',
    change: [['site/js/ui-photo.js', '      const ticket = ++loads;\n', "      const ticket = ++loads;\n      try { localStorage.setItem('dx-preview', 'x'.repeat(5000)); } catch (e) {}\n"]],
    fails: e2e('photo', 'a photo stays in the page'),
  },
  {
    name: 'a preview of a photo is stored while the photo is in use, and taken out when it is removed',
    change: [
      ['site/js/app.js', '    onApply(cells, format, polarity, shot) {\n      record();\n', "    onApply(cells, format, polarity, shot) {\n      record();\n      try { sessionStorage.setItem('dx-photo', shot.photo.toDataURL()); } catch (e) {}\n"],
      ['site/js/app.js', "    const origin = state.origin;\n    if (origin.kind === 'photo') photo.forget(origin.kept.picture);\n", "    const origin = state.origin;\n    try { sessionStorage.removeItem('dx-photo'); } catch (e) {}\n    if (origin.kind === 'photo') photo.forget(origin.kept.picture);\n"],
    ],
    fails: e2e('photo', 'a photo stays in the page'),
  },
  {
    name: 'a photo is sent as the page is left',
    change: [['site/js/ui-photo.js', '      const ticket = ++loads;\n', "      const ticket = ++loads;\n      addEventListener('pagehide', () => { navigator.sendBeacon('index.html', p.blob); }, { once: true });\n"]],
    fails: e2e('photo', 'a photo stays in the page'),
  },
  {
    name: 'a photo is sent when it is opened again from the bar',
    change: [['site/js/ui-photo.js', '    function restore(kept) {\n', "    function restore(kept) {\n      if (kept.picture.blob) fetch('index.html', { method: 'POST', body: kept.picture.blob }).catch(() => {});\n"]],
    fails: e2e('photo', 'a photo stays in the page'),
  },
  {
    name: "a photo's name is kept in the session history",
    change: [['site/js/ui-photo.js', '      const ticket = ++loads;\n', "      const ticket = ++loads;\n      try { history.replaceState({ photo: p.blob.name }, '', location.href); } catch (e) {}\n"]],
    fails: e2e('photo', 'a photo stays in the page'),
  },

  // ---- The cassette drawing
  {
    name: 'the cassette is not turned',
    change: [['site/css/style.css', '  forced-color-adjust: none;\n  transform: rotate(10deg);\n', '  forced-color-adjust: none;\n']],
    fails: e2e('lookup', 'lies turned 10'),
  },
  {
    name: 'the cassette is turned 5 degrees',
    change: [['site/css/style.css', '  transform: rotate(10deg);\n', '  transform: rotate(5deg);\n']],
    fails: e2e('lookup', 'lies turned 10'),
  },
  {
    name: "the cassette's shadow turns with it",
    change: [
      ['site/css/style.css', '  grid-area: figure;\n  filter: drop-shadow(0 3px 4px var(--cassette-drop));\n', '  grid-area: figure;\n'],
      ['site/css/style.css', '  transform: rotate(10deg);\n', '  transform: rotate(10deg);\n  filter: drop-shadow(0 3px 4px var(--cassette-drop));\n'],
    ],
    fails: e2e('lookup', 'lies turned 10'),
  },
  {
    name: 'the turned cassette has no room at its left',
    change: [['site/css/style.css', '    margin: 17px 0 22px 12px;\n', '    margin: 17px 0 22px;\n']],
    fails: e2e('lookup', 'lies turned 10'),
  },
  {
    name: 'the turned cassette has no room at its left, on an Android phone',
    change: [['site/css/style.css', '    margin: 17px 0 22px 12px;\n', '    margin: 17px 0 22px;\n']],
    fails: e2e('lookup', 'lies turned 10', 'android'),
  },
  {
    name: 'the turned cassette has no room at its left, on an iPhone',
    change: [['site/css/style.css', '    margin: 17px 0 22px 12px;\n', '    margin: 17px 0 22px;\n']],
    fails: e2e('lookup', 'lies turned 10', 'iphone'),
  },

  // ---- The code list
  {
    name: 'code list: the Part 1 menu lists every number whatever the manufacturer',
    change: [['site/js/ui-reference.js', 'const numbers = assigned.filter((info) => !m || info.sensitizer === m).map((info) => String(info.part1));', 'const numbers = assigned.map((info) => String(info.part1));']],
    fails: e2e('lookup', 'always go together'),
  },
  {
    name: 'code list: a number of another manufacturer keeps the manufacturer chosen',
    change: [['site/js/ui-reference.js', "      if (chosenMaker() && chosenMaker() !== info.sensitizer) maker.value = '';\n", '']],
    fails: e2e('lookup', 'always go together'),
  },
  {
    name: 'code list: any number chosen clears the manufacturer',
    change: [['site/js/ui-reference.js', "      if (chosenMaker() && chosenMaker() !== info.sensitizer) maker.value = '';\n", "      maker.value = '';\n"]],
    fails: e2e('lookup', 'always go together'),
  },
  {
    name: 'code list: choosing a manufacturer drops the number, its own too',
    change: [['site/js/ui-reference.js', "const kept = numbers.includes(part1.value) ? part1.value : '';", "const kept = '';"]],
    fails: e2e('lookup', 'always go together'),
  },
  {
    name: 'code list: choosing a manufacturer leaves the Part 1 menu as it was',
    change: [['site/js/ui-reference.js', "    maker.addEventListener('input', () => {\n      listPart1();\n      render();\n    });", "    maker.addEventListener('input', () => {\n      render();\n    });"]],
    fails: e2e('lookup', 'always go together'),
  },
  {
    name: 'code list: a number chosen in the table does not show in the menu',
    change: [['site/js/ui-reference.js', '      listPart1();\n      part1.value = String(info.part1);\n      render();', '      listPart1();\n      part1.value = String(info.part1);\n      render();\n      part1.selectedIndex = 0;']],
    fails: e2e('lookup', 'filters by Part 1 number'),
  },
  {
    name: 'code list: the total is said twice with no filter',
    change: [['site/js/ui-reference.js', "      if (whole) count.textContent = '';\n      else {\n", '      {\n']],
    fails: e2e('lookup', 'counts what its filters leave'),
  },
  {
    name: 'code list: one product is counted as "products"',
    change: [['site/js/ui-reference.js', "? i18n.plural(shown, '{n} registered product.', '{n} registered products.')", "? t('{n} registered products.', { n: shown })"]],
    fails: e2e('lookup', 'counts what its filters leave'),
  },
  {
    name: 'code list: the status menu hides no row',
    change: [['site/js/ui-reference.js', "\n          || (st !== '' && p.status !== (st === 'live' ? 'in-use' : 'discontinued'));", ';']],
    fails: e2e('lookup', 'shows the rows of the whole list that it matches'),
  },
  {
    name: 'code list: every filter change makes its rows anew',
    change: [['site/js/ui-reference.js', '      reset.hidden = whole;\n', '      reset.hidden = whole;\n      tbody.replaceChildren(...listed.filter(({ row }) => !row.hidden).map(({ p }) => rowFor(p)));\n']],
    fails: e2e('lookup', 'no row is made again'),
  },
  {
    name: 'code list: nothing matching names no filter',
    change: [['site/js/ui-reference.js', "          : t('No registered products match these filters.');", "          : t('No registered products.');"]],
    fails: e2e('lookup', 'counts what its filters leave'),
  },
  {
    name: 'code list: the count line collapses when empty',
    change: [['site/css/style.css', '.ref-count-row {\n  min-height: 1.8em;\n  font-size: 0.875rem;\n}\n', '.ref-count-row {\n  font-size: 0.875rem;\n}\n']],
    fails: e2e('lookup', 'counts what its filters leave'),
  },
  {
    name: 'code list: the count line is too low for Chinese',
    change: [['site/css/style.css', '.ref-count-row {\n  min-height: 1.8em;\n', '.ref-count-row {\n  min-height: 1.55em;\n']],
    fails: e2e('i18n', 'counts its products in Chinese'),
  },
  {
    name: 'code list: “Clear filters” never shows',
    change: [['site/js/ui-reference.js', '      reset.hidden = whole;\n', '']],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'code list: “Clear filters” stays when nothing is chosen',
    change: [['site/js/ui-reference.js', '      reset.hidden = whole;\n', '      reset.hidden = false;\n']],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'code list: “Clear filters” leaves the manufacturer chosen',
    change: [['site/js/ui-reference.js', "      maker.value = '';\n      status.value = '';\n      listPart1();", "      status.value = '';\n      listPart1();"]],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'code list: “Clear filters” leaves the status chosen',
    change: [['site/js/ui-reference.js', "      maker.value = '';\n      status.value = '';\n      listPart1();", "      maker.value = '';\n      listPart1();"]],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'code list: “Clear filters” leaves the Part 1 number chosen',
    change: [['site/js/ui-reference.js', "      listPart1();\n      part1.value = '';\n      render();\n      // The link has gone", '      listPart1();\n      render();\n      // The link has gone']],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'code list: “Clear filters” brings the Manufacturer menu to the middle of the screen',
    change: [['site/js/ui-reference.js', "      maker.focus({ preventScroll: true });\n      maker.closest('.field').scrollIntoView({ block: 'nearest' });\n", '      maker.focus();\n']],
    fails: e2e('lookup', 'no further than it takes to show the Manufacturer menu'),
  },
  {
    name: 'code list: “Clear filters” leaves keyboard focus on a menu out of view',
    change: [['site/js/ui-reference.js', "      maker.closest('.field').scrollIntoView({ block: 'nearest' });\n", '']],
    fails: e2e('lookup', 'no further than it takes to show the Manufacturer menu'),
  },
  {
    name: 'code list: “Clear filters” shows the Manufacturer menu without its label',
    change: [['site/js/ui-reference.js', "      maker.closest('.field').scrollIntoView({ block: 'nearest' });\n", "      maker.scrollIntoView({ block: 'nearest' });\n"]],
    fails: e2e('lookup', 'no further than it takes to show the Manufacturer menu'),
  },
  {
    name: 'code list: after “Clear filters”, keyboard focus is nowhere',
    change: [['site/js/ui-reference.js', '      maker.focus({ preventScroll: true });\n', '']],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'code list: “Clear filters” stands after the count again, not beside the menus',
    change: [['site/js/ui-reference.js', "          h('div', { class: 'field' }, h('label', { for: 'ref-status' }, t('Status in 2008')), status),\n          reset)),\n      h('div', { class: 'ref-count-row' }, count),\n", "          h('div', { class: 'field' }, h('label', { for: 'ref-status' }, t('Status in 2008')), status))),\n      h('div', { class: 'ref-count-row' }, count, reset),\n"]],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'code list: “Clear filters” is lower than a menu, its words under theirs',
    change: [['site/css/style.css', '.ref-reset {\n  display: inline-flex;\n  align-items: center;\n  min-height: 40px;\n', '.ref-reset {\n  display: inline-flex;\n  align-items: center;\n']],
    fails: e2e('lookup', 'while a menu is chosen'),
  },
  {
    name: 'printed, a strip may be cut in two where a page ends',
    change: [['site/css/style.css', '  .strip {\n    break-inside: avoid;\n  }\n', '']],
    fails: e2e('site', 'printed, the strip keeps its film and bars'),
  },
  {
    name: 'code list: “Clear filters” is said in English on the Chinese page',
    change: [['site/js/i18n/zh-CN.js', '    "Clear filters":\n      "清除筛选条件",\n', '    "Clear filters":\n      "Clear filters",\n']],
    fails: e2e('i18n', 'counts its products in Chinese'),
  },
  {
    name: 'code list: the Chinese count names Part 1',
    change: [['site/js/i18n/zh-CN.js', '"显示 {n} 个登记产品。"', '"显示第 1 部分的登记产品 {n} 个。"']],
    fails: e2e('i18n', 'counts its products in Chinese'),
  },
  {
    name: 'code list: the total is not said',
    change: [['site/js/ui-reference.js', "        h('p', { class: 'fineprint' }, t('{total} registered products in all.', { total: lookup.products.length })),\n", '']],
    fails: e2e('lookup', 'counts what its filters leave'),
  },
  {
    name: 'code list: a text box is back',
    change: [['site/js/ui-reference.js', "          h('div', { class: 'field' }, h('label', { for: 'ref-status' }, t('Status in 2008')), status),\n          reset)),", "          h('div', { class: 'field' }, h('label', { for: 'ref-status' }, t('Status in 2008')), status), h('input', { type: 'search' }),\n          reset)),"]],
    fails: e2e('lookup', 'has no text box'),
  },
  {
    name: 'code list: the browser restores the Part 1 menu after Back',
    change: [['site/js/ui-reference.js', "const part1 = h('select', { id: 'ref-part1', class: 'input', autocomplete: 'off' });", "const part1 = h('select', { id: 'ref-part1', class: 'input' });"]],
    fails: e2e('lookup', 'after Back loads the page again'),
  },

  // ---- The strip, the result and the page
  {
    name: 'a film row: its source comes after its name again',
    change: [['site/js/ui-result.js', "h('span', { class: 'match__title' }, sourceTag(kind), said(), dot(), h('span', { class: 'match__name' }, film.name)),", "h('span', { class: 'match__title' }, h('span', { class: 'match__name' }, film.name), said(), dot(), sourceTag(kind)),"]],
    fails: e2e('lookup', 'stands before its name as three letters'),
  },
  {
    name: "a film row: the tip of its source's letters is the letters again",
    change: [['site/js/ui-result.js', "title: 'The Big Film Database', lang:", "title: 'BFD', lang:"]],
    fails: e2e('lookup', 'stands before its name as three letters'),
  },
  {
    name: "a film row: its name is a piece of its own, which leaves its source's letters alone on a line",
    change: [['site/css/style.css', '.match__name {\n  font-weight: 600;\n}\n', '.match__name {\n  display: block;\n  font-weight: 600;\n}\n']],
    fails: e2e('lookup', 'stands before its name as three letters'),
  },
  {
    name: "a film row: its source's letters are not the ones “How the DX edge code works” explains",
    change: [['site/js/ui-result.js', "}, 'BFD');", "}, 'TBFD');"]],
    fails: e2e('lookup', 'says what the letters of a film’s source stand for'),
  },
  {
    name: 'the source tag has an outline, as a button has',
    change: [['site/css/style.css', '  letter-spacing: 0.02em;\n  text-decoration: none;\n', '  letter-spacing: 0.02em;\n  text-decoration: none;\n  border: 1px solid var(--rule-strong);\n']],
    fails: e2e('site', 'gray letters on a gray tint with square corners'),
  },
  {
    name: 'in contrast themes the dot after a row’s source letters touches the film’s name',
    change: [['site/css/style.css', '  .match__title .row-dot {\n    margin: 0 10px 0 2px;\n  }\n', '']],
    fails: e2e('lookup', 'source letters has as much room on each side'),
  },
  {
    name: 'the source tags are as wide as their own letters, so the names after them start at different places',
    change: [['site/css/style.css', '  display: inline-block;\n  min-width: 3.2em;\n  margin-right: 8px;\n', '  display: inline-block;\n  margin-right: 8px;\n']],
    fails: e2e('site', 'source tags are one width'),
  },
  {
    name: 'the letters of a narrower source tag stand at its left, not in its middle',
    change: [['site/css/style.css', '  text-decoration: none;\n  text-align: center;\n  vertical-align: 1px;\n', '  text-decoration: none;\n  vertical-align: 1px;\n']],
    fails: e2e('site', 'source tags are one width'),
  },
  {
    name: 'a status that is over stands on the gray of the source tags again',
    change: [['site/css/style.css', '  background: var(--gone-soft);\n  color: var(--gone);\n', '  background: var(--tint);\n  color: var(--ink-2);\n']],
    fails: e2e('site', 'stands on a violet gray of its own'),
  },
  {
    name: 'a status that is over keeps its light bubble in the dark theme',
    change: [['site/css/style.css', '  background: var(--gone-soft);\n  color: var(--gone);\n', '  background: #e6e1f0;\n  color: #574a73;\n']],
    fails: e2e('site', 'stands on a violet gray of its own'),
  },
  {
    name: 'a line under the strip is back, told to screen readers',
    change: [['site/index.html', '          <div class="strip-host" id="strip"></div>\n', '          <div class="strip-host" id="strip"></div>\n          <p class="visually-hidden" aria-live="polite">Valid code.</p>\n']],
    fails: e2e('decoder', 'nothing under the strip says what the code reads as'),
  },
  {
    name: "the browser's own language is not looked at: English wherever the address names none",
    change: [['site/js/prepaint.js', "  root.DX.language = choose(new URLSearchParams(location.search).get('lang'), navigator.languages || [navigator.language]);\n", "  root.DX.language = choose(new URLSearchParams(location.search).get('lang'), []);\n"]],
    fails: e2e('i18n', 'where the address names no language'),
  },
  {
    name: 'a language kept in the browser by an earlier version is read again',
    change: [
      ['site/js/prepaint.js', "    localStorage.removeItem('dx-lang');\n", ''],
      ['site/js/prepaint.js', "  root.DX.language = choose(new URLSearchParams(location.search).get('lang'), navigator.languages || [navigator.language]);\n", "  root.DX.language = choose(new URLSearchParams(location.search).get('lang') || localStorage.getItem('dx-lang'), navigator.languages || [navigator.language]);\n"],
    ],
    fails: e2e('i18n', 'browser keeps nothing about the language'),
  },
  {
    name: 'a language kept in the browser by an earlier version stays there',
    change: [['site/js/prepaint.js', "    localStorage.removeItem('dx-lang');\n", '']],
    fails: e2e('i18n', 'browser keeps nothing about the language'),
  },
  {
    name: 'choosing a language saves it in the browser again',
    change: [['site/js/i18n.js', "    if (code === current.code || !available().some((l) => l.code === code)) return;\n", "    if (code === current.code || !available().some((l) => l.code === code)) return;\n    try { localStorage.setItem('dx-lang', code); } catch (e) { /* blocked */ }\n"]],
    fails: unit('i18n', 'no script keeps the language in the browser'),
  },
  {
    name: "the browser's language counts only by its whole tag: zh-TW gets English",
    change: [['site/js/prepaint.js', "const code = tag && (whole(tag) || codes.find((c) => first(c) === first(tag)));", "const code = tag && whole(tag);"]],
    fails: unit('i18n', 'by its whole tag or its first part'),
  },
  {
    name: "the browser's language wins over the one the address names",
    change: [['site/js/prepaint.js', "    if (named && whole(named)) return whole(named);\n", '']],
    fails: unit('i18n', 'the language the URL names wins'),
  },
  {
    name: 'the address names the language only where a link or the menu chose it',
    change: [['site/js/app.js', "    const query = `${urlQuery ? `${urlQuery}&` : '?'}lang=${encodeURIComponent(i18n.current)}`;\n", "    const named = new URLSearchParams(location.search).get('lang');\n    const query = named && named.toLowerCase() === i18n.current.toLowerCase() ? `${urlQuery ? `${urlQuery}&` : '?'}lang=${encodeURIComponent(i18n.current)}` : urlQuery;\n"]],
    fails: e2e('i18n', 'address always names the language shown'),
  },
  {
    name: 'the result: two rules where the button that copied a link stood',
    change: [['site/css/style.css', '.result .readout:last-child {\n  padding-bottom: 0;\n  border-bottom: 0;\n}\n', '']],
    fails: e2e('decoder', 'has no button that copies a link'),
  },
  {
    name: 'the result: a button that copies a link is back',
    change: [['site/js/ui-result.js', '    reconcile(kept.side, readouts(d));', "    reconcile(kept.side, readouts(d), h('button', { type: 'button', class: 'tool' }, 'Copy link'));"]],
    fails: e2e('decoder', 'has no button that copies a link'),
  },
  {
    name: 'compared with a commit: what a closed fold holds counts as shown',
    change: [['scripts/check-regressions.mjs', ' && (!el.checkVisibility || el.checkVisibility());', ';']],
    fails: e2e('site', 'sees a part of the page that moves as a whole'),
  },
  {
    name: 'compared with a commit: where a part stands on the page is not looked at',
    change: [['scripts/check-regressions.mjs', '      places[name] = [Math.round((at.left + scrollX) * 2) / 2, Math.round((at.top + scrollY) * 2) / 2];\n', '']],
    fails: e2e('site', 'sees a part of the page that moves as a whole'),
  },
  {
    name: 'compared with a folder: a copy of site/ itself is refused again',
    change: [['scripts/check-regressions.mjs', "  return existsSync(join(folder, 'index.html')) && existsSync(join(folder, 'js', 'app.js')) ? folder : null;\n", '  return null;\n']],
    fails: unit('regressions', 'takes a copy of the project and a copy of its site/ alike'),
  },
  {
    name: 'reduced motion: transitions only shortened',
    change: [['site/css/style.css', '    transition: none !important;', '    transition-duration: 1ms !important;']],
    fails: e2e('site', 'with reduced motion nothing'),
  },
  {
    name: "code list: the menus may be wider than their row",
    change: [['site/css/style.css', '.ref-filters .field,\n.ref-filters .input {\n  min-width: 0;\n  max-width: 100%;\n}\n', '']],
    fails: e2e('lookup', 'no wider than a 320 px screen'),
  },
  {
    name: "Find a film's box stands beside its label where the two fit",
    change: [['site/css/style.css', '  display: block; /* under its label, also where the two would fit on one line */\n', '']],
    fails: e2e('lookup', 'box stands under its label'),
  },
  {
    name: 'a long word typed runs out of its box',
    change: [['site/css/style.css', '  overflow-wrap: anywhere; /* it repeats what was typed */\n', '']],
    fails: e2e('lookup', 'a long word typed'),
  },
  {
    name: 'a very long paste is searched whole',
    change: [['site/js/ui-finder.js', "      maxlength: '200', // more than any film's name needs: a long paste, cut here, can't hold up the page\n", '']],
    fails: e2e('lookup', 'a very long paste'),
  },
  {
    name: "a name's period is doubled by the sentence's, filled in",
    change: [['site/js/i18n.js', 'return text.replace(/\\{(\\w+)\\}([.。]?)/g, (m, key, period) => {', 'return text.replace(/\\{(\\w+)\\}(\\.?)/g, (m, key, period) => {']],
    fails: e2e('i18n', 'a name that ends in a period'),
  },
  {
    name: "a name's period is doubled by the sentence's, in parts",
    change: [['site/js/i18n.js', 'template.replace(/\\{(\\w+)\\}([.。]?)/g, (m, key, period, at) => {', 'template.replace(/\\{(\\w+)\\}(\\.?)/g, (m, key, period, at) => {']],
    fails: e2e('i18n', 'a name that ends in a period'),
  },
  {
    name: "a name's period is doubled by a Chinese period",
    change: [['site/js/ui-result.js', "return words.endsWith('.') ? pieces : pieces.concat(mark);", "return mark === '.' && words.endsWith('.') ? pieces : pieces.concat(mark);"]],
    fails: e2e('i18n', 'a name that ends in a period'),
  },
  {
    name: 'a language chosen right after a link to a section keeps the place in the section above, which is not as tall in the other language',
    change: [['site/js/app.js', '.filter((s) => s.getBoundingClientRect().top <= line + 1)', '.filter((s) => s.getBoundingClientRect().top <= 0)']],
    fails: e2e('site', 'right after a link to a section keeps the section where the link put it'),
  },
  {
    name: 'the place kept across a language change is gone back to before the strips show the line that says they scroll sideways',
    change: [['site/js/app.js', '    if (place) requestAnimationFrame(() => goToPlace(place));\n', '    if (place) goToPlace(place);\n']],
    fails: e2e('site', 'right after a link to a section keeps the section where the link put it', 'iphone'),
  },
  {
    name: 'a triple-click on a short line of the decoder page selects the line break after it too',
    change: [['site/js/app.js', '    DX.dom.trimTripleClicks();\n', '']],
    fails: e2e('site', 'a triple-click on a short line'),
  },
  {
    name: 'a triple-click on a short line of the sources page selects the line break after it too',
    change: [['site/js/sources.js', '  globalThis.DX.dom.trimTripleClicks();\n', '']],
    fails: e2e('site', 'a triple-click on a short line'),
  },
  {
    name: 'a triple-click on a short line selects up to text that is not drawn',
    change: [['site/js/ui-dom.js', 'return el.getClientRects().length > 0 && getComputedStyle', 'return getComputedStyle']],
    fails: e2e('site', 'a triple-click on a short line'),
  },
  {
    name: 'a triple-click on a short line selects up to text hidden with visibility: hidden',
    change: [['site/js/ui-dom.js', " && getComputedStyle(el).visibility === 'visible'", '']],
    fails: e2e('site', 'a triple-click on a short line'),
  },
  {
    name: 'a triple-click takes the break off a paragraph of any length',
    change: [['site/js/ui-dom.js', 'const SHORT = { texts: 8, characters: 200 };', 'const SHORT = { texts: 8, characters: 2000 };']],
    fails: e2e('site', 'a triple-click on a short line'),
  },
  {
    name: 'a triple-click takes the break off a selection of any number of text nodes',
    change: [['site/js/ui-dom.js', 'const SHORT = { texts: 8, characters: 200 };', 'const SHORT = { texts: 1000, characters: 200 };']],
    fails: e2e('site', 'a triple-click on a short line'),
  },
  {
    name: 'a triple-click takes the break off a selection of several lines',
    change: [['site/js/ui-dom.js', " || words.includes('\\n')) return;", ') return;']],
    fails: e2e('site', 'a triple-click on a short line'),
  },
  {
    name: 'three quick clicks on a control set a text selected before anew, without its line break',
    change: [['site/js/ui-dom.js', '      if (!selection.containsNode(e.target, true)) return;\n', '']],
    fails: e2e('site', 'three quick clicks on a control leave a text selected before as it was'),
  },
  {
    name: 'the result is drawn anew as a whole by every edit, its list of films moved into it',
    change: [['site/js/ui-result.js', '    if (!kept || kept.grid.parentNode !== container) {', '    if (true) {']],
    fails: e2e('lookup', 'keeps the result’s list as it was'),
  },
  {
    name: "the result's lines under its heading are made again by every edit",
    change: [['site/js/ui-result.js', '    if (kept.dx !== d.dxNumber) {', '    if (true) {']],
    fails: e2e('lookup', 'keeps the result’s list as it was'),
  },
  {
    name: 'the result moves the parts it keeps: its children are put in again, all of them',
    change: [['site/js/ui-dom.js', '      if (child === at) at = at.nextSibling;\n      else el.insertBefore(child, at);', '      if (child === at) at = at.nextSibling;\n      el.insertBefore(child, at);']],
    fails: e2e('lookup', 'keeps the result’s list as it was'),
  },
  {
    name: "the one-bar corrections keep a DX number's name when another of its films is picked",
    change: [['site/js/ui-result.js', "    const key = `${part1}-${part2} ${picked.join(' ')}`;\n    if (!known.has(key))", '    const key = `${part1}-${part2}`;\n    if (!known.has(key))']],
    fails: e2e('lookup', 'a one-bar correction names the film picked'),
  },
  {
    name: "the result's list of films is made again by every edit",
    change: [['site/js/ui-result.js', '    if (kept && kept.key === key) return kept;\n', '']],
    fails: e2e('lookup', 'keeps the result’s list as it was'),
  },
  {
    name: "the result keeps its list when another film of its DX number is picked",
    change: [['site/js/ui-result.js', "const key = `${d.part1}-${d.part2} ${picked.join(' ')}`;", 'const key = `${d.part1}-${d.part2}`;']],
    fails: e2e('lookup', 'keeps the result’s list as it was'),
  },
  {
    name: 'an edit makes the plural rules again for each text',
    change: [['site/js/i18n.js', "rules(Intl.PluralRules, 'en')", "new Intl.PluralRules('en')"]],
    fails: e2e('decoder', 'plural and list rules are made once'),
  },
  {
    name: 'an edit makes the list rules again for each list',
    change: [['site/js/i18n.js', "rules(Intl.ListFormat, current.code, { type: 'disjunction' })", "new Intl.ListFormat(current.code, { type: 'disjunction' })"]],
    fails: e2e('decoder', 'plural and list rules are made once'),
  },
  {
    name: 'the box under a failed check names the problem again, which its status says',
    change: [['site/js/ui-result.js', "        return text ? h('div', { class: 'problem' }, h('p', null, text)) : null;", "        return text ? h('div', { class: 'problem' }, h('p', { class: 'problem__title' }, explainIssue(issue).title), h('p', null, text)) : null;"]],
    fails: e2e('decoder', 'a misread bar fails parity and the right correction is offered'),
  },
  {
    name: 'the status of a failed check counts problems again and does not name the one there is',
    change: [['site/js/ui-result.js', "h('span', null, explainIssue(d.issues[0]).title));", "h('span', null, 'One problem to check'));"]],
    fails: e2e('decoder', 'cells can be typed with the keyboard'),
  },
  {
    name: "the result's title takes no focus",
    change: [['site/js/ui-result.js', "h('span', { id: 'result-title', tabindex: '-1' }, t('Waiting for bars'))", "h('span', { id: 'result-title' }, t('Waiting for bars'))"]],
    fails: e2e('decoder', 'focus in the result goes'),
  },
  {
    name: 'a browser without :focus-visible throws where the page asks whether focus shows',
    change: [['site/js/ui-dom.js', "    try {\n      return el.matches(':focus-visible');\n    } catch (e) {\n      return true;\n    }\n", "    return el.matches(':focus-visible');\n"]],
    fails: e2e('photo', 'in a browser that does not know :focus-visible'),
  },
  {
    name: 'a browser without :focus-visible is taken to show no focus',
    change: [['site/js/ui-dom.js', "    } catch (e) {\n      return true;\n    }\n", "    } catch (e) {\n      return false;\n    }\n"]],
    fails: e2e('photo', 'in a browser that does not know :focus-visible'),
  },
  {
    name: 'focus moving within the track ends a click',
    change: [['site/js/ui-strip.js', "if (!track.contains(e.relatedTarget) && document.hasFocus()) track.classList.remove('is-clicked');", "if (document.hasFocus()) track.classList.remove('is-clicked');"]],
    fails: e2e('decoder', 'selecting one cell after'),
  },
  {
    name: 'focus leaving with the window ends a click',
    change: [['site/js/ui-strip.js', "if (!track.contains(e.relatedTarget) && document.hasFocus()) track.classList.remove('is-clicked');", "if (!track.contains(e.relatedTarget)) track.classList.remove('is-clicked');"]],
    fails: e2e('decoder', 'focus that goes with the window'),
  },
  {
    name: 'a clicked bar keeps its focus ring',
    change: [['site/css/style.css', '.track--data.is-clicked .cell--edit.is-bar:focus-visible {\n  box-shadow: none;\n}\n', '']],
    fails: e2e('decoder', 'selecting one cell after'),
  },
  {
    name: 'AltGraph on its own counts as a key',
    change: [['site/js/ui-strip.js', "['Shift', 'Control', 'Alt', 'AltGraph', 'Meta'].includes(e.key)", "['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)"]],
    fails: e2e('decoder', 'a modifier key on its own'),
  },

  // ---- The checks by machine
  {
    name: 'check:types passes when the compiler found nothing to check',
    change: [['scripts/check-types.mjs', '    if (own) {\n      out.push(own[1]);\n      continue;\n    }\n', '']],
    fails: unit('checks', 'check:types reports unused and unreached code'),
  },
  {
    name: 'check:types passes over a setting the compiler does not know',
    change: [['scripts/check-types.mjs', 'if (!settings && Number(code) >= 2000', 'if (Number(code) >= 2000']],
    fails: unit('checks', 'check:types reports unused and unreached code'),
  },
  {
    name: 'check:styles takes the words of the custom films for class names',
    change: [['scripts/check-styles.mjs', 'dx-(data|data-community|data-custom|index)', 'dx-(data|data-community|index)']],
    fails: unit('checks', 'check:styles reports a rule for a class nothing names'),
  },
  {
    name: 'documents: the Chinese README links to the English DEVELOPMENT.md',
    change: [['README.zh-CN.md', '](DEVELOPMENT.zh-CN.md)', '](DEVELOPMENT.md)']],
    fails: unit('links', 'a Chinese version links to the Chinese version of a document, page, picture or video wherever there is one'),
  },
  {
    name: 'documents: the English README links to the Chinese DEVELOPMENT.zh-CN.md',
    change: [['README.md', '](DEVELOPMENT.md)', '](DEVELOPMENT.zh-CN.md)']],
    fails: unit('links', 'no other file links to a Chinese version'),
  },
  {
    name: 'Chinese: a text of the page gets a space before DX',
    change: [['site/js/i18n/zh-CN.js', '没有记录这种胶片的DX码', '没有记录这种胶片的 DX码']],
    fails: unit('i18n', 'no Chinese text of the page has a space between DX and a Chinese character'),
  },
  {
    name: 'Chinese: a text of the page is left in English',
    change: [['site/js/i18n/zh-CN.js', '    "Show barcode":\n      "显示条码",', '    "Show barcode":\n      "Show barcode",']],
    fails: unit('i18n', 'every Chinese text of the page has a Chinese character'),
  },

  // ---- What GitHub runs (.github/workflows/tests.yml)
  {
    name: 'the list of licenses (research/06) leaves out the snapshots, which are under CC BY-SA 4.0',
    change: [['research/06-sources-and-licensing.md', ' (`tests/regressions/`, written by', ' (written by']],
    fails: unit('data', 'carry attribution for the CC BY-SA data'),
  },
  {
    name: 'a Chinese document has a colon inside its bold marks again, so GitHub shows the ** as typed',
    change: [['DEVELOPMENT.zh-CN.md', '- **胶片数据**：按', '- **胶片数据：**按']],
    fails: unit('links', 'bold and italics in the documents are marked so that GitHub shows them'),
  },
  {
    name: 'the deploy does not wait for the browser tests',
    change: [['.github/workflows/tests.yml', '    needs: [unit, browser]\n', '    needs: [unit]\n']],
    fails: unit('e2e-tags', 'deploys only after every job passed'),
  },
  {
    name: 'GitHub runs three of the four desktop parts',
    change: [['.github/workflows/tests.yml', '          - name: desktop, part 4 of 4\n            tests: --project=desktop --shard=4/4\n            browsers: --only-shell chromium\n', '']],
    fails: unit('e2e-tags', 'GitHub runs every browser test on the desktop, in parts'),
  },
  {
    name: 'GitHub runs no phone at all',
    change: [['.github/workflows/tests.yml', '          - name: iPhone\n            tests: --project=iphone --grep @phone\n            browsers: webkit\n', '']],
    fails: unit('e2e-tags', 'GitHub runs every browser test on the desktop, in parts'),
  },
  {
    name: 'the deploy runs whatever the tests say',
    change: [['.github/workflows/tests.yml', "    if: github.ref == 'refs/heads/main' && ", "    if: always() && github.ref == 'refs/heads/main' && "]],
    fails: unit('e2e-tags', 'deploys only after every job passed'),
  },
  {
    name: 'the config leaves the accessibility scans out on GitHub',
    change: [['playwright.config.cjs', '  fullyParallel: true,\n', '  fullyParallel: true,\n  grepInvert: process.env.CI ? /axe/ : undefined,\n']],
    fails: unit('e2e-tags', 'GitHub leaves out only the second theme'),
  },
  {
    name: 'GitHub runs every test on the iPhone, tagged or not',
    change: [['.github/workflows/tests.yml', '            tests: --project=iphone --grep @phone\n', '            tests: --project=iphone\n']],
    fails: unit('e2e-tags', 'GitHub runs every browser test on the desktop, in parts'),
  },
  {
    name: "GitHub keeps the browsers without the runner's Ubuntu release in the key",
    change: [['.github/workflows/tests.yml', 'key: playwright-${{ runner.os }}-${{ steps.system.outputs.release }}-', 'key: playwright-${{ runner.os }}-']],
    fails: unit('e2e-tags', 'kept by the Ubuntu release of the runner too'),
  },
  {
    name: 'GitHub keeps the browsers without the installed version of Playwright in the key',
    change: [['.github/workflows/tests.yml', '-${{ steps.playwright.outputs.version }}-', '-']],
    fails: unit('e2e-tags', 'keeps its browsers between runs by the version installed'),
  },
  {
    name: 'GitHub installs one fixed version of Playwright again',
    change: [['.github/workflows/tests.yml', 'npm install -g @playwright/test @axe-core', 'npm install -g @playwright/test@1.65.1 @axe-core']],
    fails: unit('e2e-tags', 'keeps its browsers between runs by the version installed'),
  },
  {
    name: 'a run anywhere leaves out accessibility scans as GitHub does',
    change: [['tests/e2e/on-github.cjs', '  if (!onGitHub || languages.length < themes.length) return true;', '  if (languages.length < themes.length) return true;']],
    fails: unit('e2e-tags', 'GitHub leaves out only the second theme'),
  },
  {
    name: 'on GitHub every language is scanned in the same theme',
    change: [['tests/e2e/on-github.cjs', '  return themes[languages.indexOf(language) % themes.length] === theme;', '  return themes[0] === theme;']],
    fails: unit('e2e-tags', 'GitHub leaves out only the second theme'),
  },

  // ---- The steps before a push (`npm run before-push`)
  {
    name: 'before-push: leaves out the mutants',
    change: [['scripts/before-push.mjs', "  { name: 'mutants', script: 'test:mutants' },\n", '']],
    fails: unit('before-push', 'runs the commands that DEVELOPMENT.md lists under it'),
  },
  {
    name: 'before-push: goes on after a step that failed',
    change: [['scripts/before-push.mjs', "    if (status === 'failed' && !keepGoing) stopped = true;\n", '']],
    fails: unit('before-push', 'stops at the first step that fails'),
  },
  {
    name: 'before-push: a step that ended without a status counts as passed',
    change: [['scripts/before-push.mjs', "run(step) === 0 ? 'passed' : 'failed'", "run(step) === 1 ? 'failed' : 'passed'"]],
    fails: unit('before-push', 'stops at the first step that fails'),
  },
  {
    name: 'before-push: with no test to repeat, the repeat step runs every test',
    change: [['scripts/before-push.mjs', "return places.length ? { ...step, args: places } : { ...step, skip: 'no browser test is new or changed' };", 'return { ...step, args: places };']],
    fails: unit('before-push', 'leaves the step out when none did'),
  },
  {
    name: 'before-push: a test counts as changed only when its first line does',
    change: [['scripts/before-push.mjs', 'const old = new Set(before.tests.map((test) => test.text));\n  const lines = after.tests.filter((test) => !old.has(test.text))', "const old = new Set(before.tests.map((test) => test.text.split('\\n')[0]));\n  const lines = after.tests.filter((test) => !old.has(test.text.split('\\n')[0]))"]],
    fails: unit('before-push', 'a browser test is repeated when it is new or reads differently'),
  },
  {
    name: 'before-push: a change outside the tests goes unsaid',
    change: [['scripts/before-push.mjs', 'outside: before.rest !== after.rest && !everyTest', 'outside: false']],
    fails: unit('before-push', 'a browser test is repeated when it is new or reads differently'),
  },
  {
    name: 'before-push: a comment outside the tests counts as a change to them all',
    change: [['scripts/before-push.mjs', '      if (!/^\\s*(\\/\\/.*)?$/.test(lines[i])) rest.push(lines[i]);\n', '      rest.push(lines[i]);\n']],
    fails: unit('before-push', 'a browser test is repeated when it is new or reads differently'),
  },
  {
    name: 'before-push: a test ends at the first closing line of any indent',
    change: [['scripts/before-push.mjs', '!lines[end].startsWith(`${start[1]}});`)', "!lines[end].trimStart().startsWith('});')"]],
    fails: unit('before-push', 'the browser tests of a file are found by the line each starts on'),
  },
  {
    name: 'before-push: a document changed alone goes unsaid',
    change: [['scripts/before-push.mjs', '  for (const [file, other] of withoutOtherVersion(changed)) lines.push(`- ${file} is changed and its other version, ${other}, is not.`);\n', '']],
    fails: unit('before-push', 'ends with what is left to do by hand'),
  },
  // The command itself, played in a project of its own: asking git, running a step, ending the run.
  {
    name: 'before-push: the run ends with status 0 after a step failed',
    change: [['scripts/before-push.mjs', "    process.exit(1);\n  }\n  console.log('\\nEvery step passed.');", "  }\n  console.log('\\nEvery step passed.');"]],
    fails: unit('before-push', 'before-push itself runs every step'),
  },
  {
    name: 'before-push: the steps that were not run are not named at the end',
    change: [['scripts/before-push.mjs', "${notRun ? ` Not run: ${notRun}.` : ''}", '']],
    fails: unit('before-push', 'before-push itself runs every step'),
  },
  {
    name: 'before-push: a step stopped by a signal ends with status 0, as one that passed',
    change: [['scripts/before-push.mjs', "return spawnSync(process.execPath, [...own, ...args], { cwd: ROOT, stdio: 'inherit' }).status ?? 1;", "return spawnSync(process.execPath, [...own, ...args], { cwd: ROOT, stdio: 'inherit' }).status ?? 0;"]],
    fails: unit('before-push', 'before-push itself runs every step'),
  },
  {
    name: 'before-push: the steps run in the folder the command was started in, not in the project',
    change: [['scripts/before-push.mjs', "return spawnSync(process.execPath, [...own, ...args], { cwd: ROOT, stdio: 'inherit' }).status ?? 1;", "return spawnSync(process.execPath, [...own, ...args], { stdio: 'inherit' }).status ?? 1;"]],
    fails: unit('before-push', 'before-push itself runs every step'),
  },
  {
    name: 'before-push: --keep-going does nothing',
    change: [['scripts/before-push.mjs', "keepGoing: args.includes('--keep-going')", 'keepGoing: false']],
    fails: unit('before-push', 'before-push itself runs every step'),
  },
  {
    name: 'before-push: --videos does nothing',
    change: [['scripts/before-push.mjs', "videos: args.includes('--videos')", 'videos: false']],
    fails: unit('before-push', 'before-push itself runs every step'),
  },
  {
    name: 'before-push: a changed strip asks for no step by hand',
    change: [['scripts/before-push.mjs', "  [/^site\\/js\\/ui-strip\\.js$/, 'The strip changed: measure the cost of moving the mouse across the cells, at pixel ratio 1 and at 2.'],\n", '']],
    fails: unit('before-push', 'names the steps by hand that go with a part changed since the last push'),
  },
  {
    name: 'before-push: the parts are looked for among the files not yet committed only',
    change: [['scripts/before-push.mjs', "  const tracked = base && git('diff', '--name-only', '-z', base);\n", "  const tracked = base && git('diff', '--name-only', '-z', 'HEAD');\n"]],
    fails: unit('before-push', 'before-push itself repeats the browser tests'),
  },
  {
    name: 'before-push: a new file of browser tests that git does not know yet is not looked at',
    change: [['scripts/before-push.mjs', "const fresh = git('ls-files', '--others', '--exclude-standard', '-z', '--', ...where);", "const fresh = '';"]],
    fails: unit('before-push', 'before-push itself repeats the browser tests'),
  },
  {
    name: 'before-push: the browser tests are compared with the last commit, pushed or not',
    change: [['scripts/before-push.mjs', "(git('merge-base', 'HEAD', '@{upstream}') || git('rev-parse', '--verify', 'HEAD') || '')", "(git('rev-parse', '--verify', 'HEAD') || '')"]],
    fails: unit('before-push', 'before-push itself repeats the browser tests'),
  },
  {
    name: 'before-push: git is never asked which browser tests changed',
    change: [['scripts/before-push.mjs', '  return { places, outside, unknown: false };', '  return { places: [], outside: [], unknown: true };']],
    fails: unit('before-push', 'before-push itself repeats the browser tests'),
  },
  {
    name: "before-push: a renamed file's old name counts as a file of its own",
    change: [['scripts/before-push.mjs', "    if (/[RC]/.test(entries[i].slice(0, 2))) i += 1; // a renamed file's old name follows it\n", '']],
    fails: unit('before-push', 'before-push itself repeats the browser tests'),
  },
  {
    name: 'before-push: a license tool that is not installed counts as passed',
    change: [['scripts/before-push.mjs', '      return 127;\n', '      return 0;\n']],
    fails: unit('before-push', 'before-push itself, where git and the license tool are not installed'),
  },
  {
    name: 'before-push: a file changed again after it was staged goes unsaid',
    change: [['scripts/before-push.mjs', "  if (restaged.length) lines.push(", '  if (restaged.length && !changed) lines.push(']],
    fails: unit('before-push', 'ends with what is left to do by hand'),
  },
  {
    name: 'before-push: every staged file counts as changed again since',
    change: [['scripts/before-push.mjs', "if (staged !== ' ' && staged !== '?' && since !== ' ') restaged.push", "if (staged !== ' ' && staged !== '?') restaged.push"]],
    fails: unit('before-push', 'before-push itself repeats the browser tests'),
  },
  {
    name: 'before-push: an option it does not know is passed over, and the steps run',
    change: [['scripts/before-push.mjs', "  const unknown = args.find((arg) => arg !== '--keep-going' && arg !== '--videos');\n", '  const unknown = undefined;\n']],
    fails: unit('before-push', 'before-push itself runs nothing when given an option it does not know'),
  },

  // ---- The page's snapshots (`npm run check:regressions`): a change no browser test is written for
  {
    name: 'snapshot: the film look chosen is not marked as chosen',
    change: [['site/js/app.js', "        setPressed(document.querySelector('[data-control=\"look\"]'), view.look);\n", '']],
    fails: regressions,
  },
  {
    name: "snapshot: the strip's edge fades are printed",
    change: [['site/css/style.css', '  .strip__viewport::before,\n  .strip__viewport::after {\n    display: none;\n  }\n', '']],
    fails: regressions,
  },
  {
    name: 'snapshot: the mouse rests on a cell of the strip as the page is looked at',
    change: [['scripts/check-regressions.mjs', 'await page.mouse.move(0, 0);', 'await page.locator(\'#strip .track--data [data-cell="2"]\').hover();']],
    fails: regressions,
  },
  {
    name: 'snapshot: a Chinese text loses two words',
    change: [['site/js/i18n/zh-CN.js', '"等待填写或读取"', '"等待填写"']],
    fails: regressions,
  },
  {
    name: "snapshot: a button's name for screen readers loses the film",
    change: [['site/js/ui-reference.js', "t('Show the barcode of {name}', { name: p.name })", "t('Show')"]],
    fails: regressions,
  },
  {
    name: "snapshot: the code list's Chinese heading gets a space after DX",
    change: [['site/js/i18n/zh-CN.js', '    "I3A DX code list":\n      "I3A 登记的DX码列表",', '    "I3A DX code list":\n      "I3A 登记的DX 码列表",']],
    fails: regressions,
  },
  {
    name: 'snapshot: the Chinese page says of a failed parity check that it is passed',
    change: [['site/js/i18n/zh-CN.js', '    "The parity check fails":\n      "奇偶校验未通过",', '    "The parity check fails":\n      "奇偶校验通过",']],
    fails: regressions,
  },
  {
    name: 'snapshot: the state named for a code that fails its check holds a valid code again',
    change: [['tests/regressions/page.zh-CN.txt', 'address: ?bits=1010101011111011110101110010101&lang=zh-CN\nfocus: button.cell\n', 'address: ?dx=87-15/23&lang=zh-CN\nfocus: button.cell\n']],
    fails: unit('regressions', 'named for a code that fails its check holds one'),
  },
  {
    name: 'snapshot: the data track under “Raw fields” is written backward',
    change: [['site/js/ui-result.js', "t('Data track') + p.colon, h('code', { class: 'bits' }, d.bits)),", "t('Data track') + p.colon, h('code', { class: 'bits' }, d.bits.split('').reverse().join(''))),"]],
    fails: regressions,
  },
  {
    name: 'snapshot: the fold of the other one-bar corrections holds no correction',
    change: [['site/js/ui-result.js', "block.append(h('details', { class: 'fixes__more' }, h('summary', null, summary), list));", "block.append(h('details', { class: 'fixes__more' }, h('summary', null, summary)));"]],
    fails: regressions,
  },

  // ---- The custom films (data/custom/films.csv): tests/unit/custom.test.mjs, tests/e2e/custom.spec.cjs
  {
    name: 'custom films: a line without a name is let through',
    change: [['scripts/lib/custom-films.mjs', '    if (!cell.name) stop(\'no name\');\n', '']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: Part 1 without Part 2 is not named as such',
    change: [['scripts/lib/custom-films.mjs', '      if (cell.part1 === \'\' || cell.part2 === \'\') stop(\'part1 and part2 go together: one of them is empty\');\n', '']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: Part 1 = 0 is let through',
    change: [['scripts/lib/custom-films.mjs', 'if (!(part1 >= 1 && part1 <= 127))', 'if (!(part1 >= 0 && part1 <= 127))']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: Part 1 = 128 is let through',
    change: [['scripts/lib/custom-films.mjs', '&& part1 <= 127))', '&& part1 <= 128))']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: Part 2 = 16 is let through',
    change: [['scripts/lib/custom-films.mjs', '&& part2 <= 15))', '&& part2 <= 16))']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a number is read as far as its digits go',
    change: [['scripts/lib/custom-films.mjs', 'const whole = (text) => (/^\\d+$/.test(text) ? Number(text) : NaN);', 'const whole = (text) => parseInt(text, 10);']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a cassette number of another length is not named as such',
    change: [['scripts/lib/custom-films.mjs', '      if (!/^\\d{6}$/.test(cell.cassette)) stop(`cassette is "${cell.cassette}", not six digits`);\n', '']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a cassette number that gives another DX number is let through',
    change: [['scripts/lib/custom-films.mjs', '      } else if (middle !== 16 * part1 + part2) {', '      } else if (false) {']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a cassette number alone that gives Part 1 = 0 is let through',
    change: [['scripts/lib/custom-films.mjs', 'if (middle < 16 || middle > 2047) stop(', 'if (middle < 0 || middle > 2047) stop(']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a cassette number alone that gives more than an edge can carry is let through',
    change: [['scripts/lib/custom-films.mjs', 'if (middle < 16 || middle > 2047) stop(', 'if (middle < 16 || middle > 9999) stop(']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a line with no DX number at all is let through',
    change: [['scripts/lib/custom-films.mjs', '    } else if (part1 === -1) {\n      stop(\'no DX number: neither part1 and part2 nor cassette\');\n    }', '    }']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: any status is let through',
    change: [['scripts/lib/custom-films.mjs', '    if (!STATUS.has(cell.status)) stop(', '    if (false) stop(']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a line with more cells than the header is let through',
    change: [['scripts/lib/custom-films.mjs', 'if (cells.length !== COLUMNS.length) stop(', 'if (cells.length < COLUMNS.length) stop(']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a line with fewer cells than the header is let through',
    change: [['scripts/lib/custom-films.mjs', 'if (cells.length !== COLUMNS.length) stop(', 'if (cells.length > COLUMNS.length) stop(']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a line of one cell does not say so',
    change: [['scripts/lib/custom-films.mjs', "    if (cells.length === 1) stop('one cell only: cells are set apart by commas (,)');\n", '']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a line that holds one empty quoted cell is read as no cell',
    change: [['scripts/lib/custom-films.mjs', "[cells = ['']] = parseCsv(line);", '[cells] = parseCsv(line);']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: a quote after a space is taken as text, and a comma between such quotes ends the cell',
    change: [['scripts/lib/custom-films.mjs', "      return 'a quote must follow the comma directly';", '      before += ch;']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: text after a closing quote joins the cell, its quotes gone',
    change: [['scripts/lib/custom-films.mjs', "if (ch.trim() !== '') return 'text after", "if (false) return 'text after"]],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: the spaces after a closing quote are refused',
    change: [['scripts/lib/custom-films.mjs', "if (ch.trim() !== '') return 'text after", "if (true) return 'text after"]],
    fails: unit('custom', 'a cell with a comma goes in quotes'),
  },
  {
    name: 'custom films: a quote further into a cell is refused',
    change: [['scripts/lib/custom-films.mjs', "} else if (ch === '\"' && before.trim() === '') {", "} else if (ch === '\"') {"]],
    fails: unit('custom', 'a cell with a comma goes in quotes'),
  },
  {
    name: 'custom films: a quote that is not closed drops its line without a word',
    change: [['scripts/lib/custom-films.mjs', "      stop('a quote is not closed');", '      return;']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: an error names the film’s place, not the line of the file',
    change: [['scripts/lib/custom-films.mjs', 'throw new Error(`${file} line ${n + 1}: ${what}`);', 'throw new Error(`${file} line ${rows.length + 2}: ${what}`);']],
    fails: unit('custom', 'a line it cannot use stops it, with the file and the line named'),
  },
  {
    name: 'custom films: the same film twice is let through',
    change: [['scripts/lib/custom-films.mjs', '    if (seen.has(key)) stop(`the same film as on line ${seen.get(key)}`);\n', '']],
    fails: unit('custom', 'the same film twice stops it'),
  },
  {
    name: 'custom films: the spaces around a cell stay',
    change: [['scripts/lib/custom-films.mjs', '[name, cells[i].trim()]', '[name, cells[i]]']],
    fails: unit('custom', 'a line has as many cells as the header, its empty cells too, and the spaces around a cell are dropped'),
  },
  {
    name: 'custom films: a comment is read as a film',
    change: [['scripts/lib/custom-films.mjs', "    if (line.trim() === '' || line.trimStart().startsWith('#')) return;", "    if (line.trim() === '') return;"]],
    fails: unit('custom', 'is a comment and an empty line is skipped'),
  },
  {
    name: 'custom films: a comment after spaces is read as a film',
    change: [['scripts/lib/custom-films.mjs', "line.trimStart().startsWith('#')", "line.startsWith('#')"]],
    fails: unit('custom', 'is a comment and an empty line is skipped'),
  },
  {
    name: 'custom films: a record ID counts the comments above its film',
    change: [['scripts/lib/custom-films.mjs', 'rows.push([rows.length + 1, part1,', 'rows.push([n, part1,']],
    fails: unit('custom', 'is a comment and an empty line is skipped'),
  },
  {
    name: 'custom films: the header line is not checked',
    change: [['scripts/lib/custom-films.mjs', '      if (cells.length !== COLUMNS.length || cells.some((name, i) => name.trim() !== COLUMNS[i])) stop(`the header line must be ${COLUMNS.join(\',\')}`);\n', '']],
    fails: unit('custom', 'the header is the first line that is neither a comment nor empty'),
  },
  {
    name: 'custom films: a file without a header is taken as empty',
    change: [['scripts/lib/custom-films.mjs', '  if (!header) throw new Error(`${file} has no header line: ${COLUMNS.join(\',\')}`);\n', '']],
    fails: unit('custom', 'the header is the first line that is neither a comment nor empty'),
  },
  {
    name: 'custom films: the file’s opening comment leaves out which columns are required',
    change: [['data/custom/films.csv', '# Required in every line: name, and the film\'s DX number, written either as\n# part1 and part2 or as cassette, whose middle four digits give it.\n', '']],
    fails: unit('custom', 'says at its top, in a comment, which columns are required'),
  },
  {
    name: 'custom films: the file’s opening comment leaves out a column',
    change: [['data/custom/films.csv', '#   distributor  who sold it\n', '']],
    fails: unit('custom', 'says at its top, in a comment, which columns are required'),
  },
  {
    name: 'custom films: the build does not write their file',
    change: [['scripts/build-data.mjs', '    \'site/js/dx-data-custom.js\': customFile(customRows),\n', '']],
    fails: unit('custom', 'a film added leaves the page’s file out of date until the build runs'),
  },
  {
    name: 'custom films: the build passes over a line it cannot use',
    change: [['scripts/build-data.mjs', "  const customRows = readCustomFilms(await read('data/custom/films.csv'));", "  const customRows = await read('data/custom/films.csv').then(readCustomFilms).catch(() => []);"]],
    fails: unit('custom', 'the build stops at a line it cannot use, and names it'),
  },
  {
    name: 'custom films: the lines a test adds join a last line that has no line break',
    change: [['tests/unit/custom.test.mjs', "appendFileSync(file, `${readFileSync(file, 'utf8').endsWith('\\n') ? '' : '\\n'}${lines.map(", 'appendFileSync(file, `${lines.map(']],
    fails: unit('custom', 'a film added after a last line without a line break is a line of its own'),
  },
  {
    name: 'custom films: a DX number left to the cassette number is not read from it',
    change: [['site/js/dx-lookup.js', 'const extract = part1 === -1 ? middleOf(full) : codec.dxExtract(part1, part2);', 'const extract = codec.dxExtract(part1, part2);']],
    fails: unit('custom', 'a custom film has the fields of a database row'),
  },
  {
    name: 'custom films: byDx lists none',
    change: [['site/js/dx-lookup.js', '        custom: customWith(extract),', '        custom: [],']],
    fails: unit('custom', 'byDx lists the custom films with a DX number'),
  },
  {
    name: 'custom films: byDx hands out the list it keeps',
    change: [['site/js/dx-lookup.js', 'const customWith = (extract) => ranked(customUnder.get(extract) || [], (c) => scoreOf(c));', "const customWith = (extract) => (customUnder.get(extract) || []).sort((a, b) => a.name.localeCompare(b.name, 'en') || a.record - b.record);"]],
    fails: unit('custom', 'byDx lists the custom films with a DX number'),
  },
  {
    name: 'custom films: byDx lists them in the file’s order',
    change: [['site/js/dx-lookup.js', 'const customWith = (extract) => ranked(customUnder.get(extract) || [], (c) => scoreOf(c));', 'const customWith = (extract) => (customUnder.get(extract) || []).slice();']],
    fails: unit('custom', 'byDx lists the custom films with a DX number'),
  },
  {
    name: 'custom films: ranked as the lookup is created, before the page is drawn',
    change: [['site/js/dx-lookup.js', '    for (const e of custom) {', '    for (const e of ranked(custom, (c) => scoreOf(c))) {']],
    fails: unit('custom', 'creating the lookup compares no names'),
  },
  {
    name: 'custom films: the cassette lookup takes every film of the DX number for the number looked up',
    change: [['site/js/dx-lookup.js', "e.full === parsed.digits ? 'exact' : e.full.slice(0, 5) === parsed.digits.slice(0, 5) ? 'sameFirstFive' : 'sameMiddle'", "'exact'"]],
    fails: unit('custom', 'byCassette lists them by their own cassette number'),
  },
  {
    name: 'custom films: the cassette lookup has no film without a cassette number',
    change: [['site/js/dx-lookup.js', '      for (const e of customWith(parsed.extract)) {', '      for (const e of customWith(parsed.extract).filter((c) => c.full)) {']],
    fails: unit('custom', 'byCassette lists them by their own cassette number'),
  },
  {
    name: 'custom films: the search does not look in them',
    change: [['site/js/dx-lookup.js', '        ...custom.map((c) => indexRow(c, [c.name, c.original, c.manufacturer, c.distributor, c.country, c.from, c.to])),\n', '']],
    fails: unit('custom', 'the search finds a custom film by its name, maker, note'),
  },
  {
    name: 'custom films: the search does not look at their maker',
    change: [['site/js/dx-lookup.js', 'indexRow(c, [c.name, c.original, c.manufacturer, c.distributor, c.country, c.from, c.to])),', 'indexRow(c, [c.name, c.original, c.distributor, c.country, c.from, c.to])),']],
    fails: unit('custom', 'the search finds a custom film by its name, maker, note'),
  },
  {
    name: 'custom films: ranked after the registry’s films',
    change: [['site/js/dx-lookup.js', '    custom: 2e3, // a custom film, supplied to this tool', '    custom: 9e2, // a custom film, supplied to this tool']],
    fails: unit('custom', 'a custom film comes first among the films that match as well'),
  },
  {
    name: 'custom films: ranked ahead of films that match better',
    change: [['site/js/dx-lookup.js', '    custom: 2e3, // a custom film, supplied to this tool', '    custom: 2e4, // a custom film, supplied to this tool']],
    fails: unit('custom', 'a custom film comes first among the films that match as well'),
  },
  {
    name: 'custom films: byId does not know their record IDs',
    change: [['site/js/dx-lookup.js', "'bfd-': rowAt, 'c-': customAt }", "'bfd-': rowAt }"]],
    fails: unit('custom', 'byId gives a custom film by its record ID'),
  },
  {
    name: 'custom films: the page starts without their file',
    change: [['site/js/dx-lookup.js', 'if (!data || !communityData || !index || !customData) throw', 'if (!data || !communityData || !index) throw']],
    fails: unit('lookup', 'needs all four files'),
  },
  {
    name: 'custom films: their file of another deploy is taken',
    change: [['site/js/dx-lookup.js', '[data, communityData, index, customData].some((d) =>', '[data, communityData, index].some((d) =>']],
    fails: unit('lookup', 'files from different builds stop it with an error'),
  },
  {
    name: 'custom films: marked with three letters',
    change: [['site/js/ui-result.js', "title: t('Custom addition, supplied to this tool') }, 'C');", "title: t('Custom addition, supplied to this tool') }, 'CUS');"]],
    fails: e2e('custom', 'custom films come first in a result, marked C'),
  },
  {
    name: 'custom films: the mark has no tip',
    change: [['site/js/ui-result.js', "{ class: 'source-tag source-tag--custom', title: t('Custom addition, supplied to this tool') }", "{ class: 'source-tag source-tag--custom' }"]],
    fails: e2e('custom', 'custom films come first in a result, marked C'),
  },
  {
    name: 'custom films: a result leaves them out',
    change: [['site/js/ui-result.js', '      ...info.custom.map((e) => ({ e, related: false, match: 10 })),\n', '']],
    fails: e2e('custom', 'custom films come first in a result, marked C'),
  },
  {
    name: 'custom films: only the first of them names the code',
    change: [['site/js/ui-result.js', "first.source === 'community' ? [first] : films.filter((f) => f.source === first.source)", "first.source !== 'i3a' ? [first] : films.filter((f) => f.source === first.source)"]],
    fails: e2e('custom', 'custom films come first in a result, marked C'),
  },
  {
    name: 'custom films: their notes are not shown',
    change: [['site/js/ui-result.js', "const notes = kind !== 'i3a' && film.original", "const notes = kind === 'community' && film.original"]],
    fails: e2e('custom', 'custom films come first in a result, marked C'),
  },
  {
    name: 'custom films: lines that differ only by cassette number are two films in a result',
    change: [['site/js/ui-result.js', '      if (e.source === \'i3a\') {\n        films.push({ film: e, source: \'i3a\', related, picked });', '      if (e.source !== \'community\') {\n        films.push({ film: e, source: e.source, related, picked });']],
    fails: e2e('custom', 'custom films come first in a result, marked C'),
  },
  {
    name: 'custom films: one with a database row’s facts is listed as that row',
    change: [['site/js/ui-result.js', 'return JSON.stringify([e.source, e.extract,', 'return JSON.stringify([e.extract,']],
    fails: e2e('custom', 'a custom film with the very facts of a database row stays a film of its own'),
  },
  {
    name: 'custom films: a line under the heading says that their number is not in the registry',
    change: [['site/js/ui-result.js', "    // No line says where the heading's name comes from: the mark of each film in the list says it.\n", "    if (!products.length && custom.length) lines.push(h('p', { class: 'fineprint' }, 'Not in the 2008 registry.'));\n"]],
    fails: e2e('custom', 'where no other source has a film, the custom films name the code'),
  },
  {
    name: 'custom films: a line under the heading says so beside database rows',
    change: [['site/js/ui-result.js', "    // No line says where the heading's name comes from: the mark of each film in the list says it.\n", "    if (!products.length && custom.length) lines.push(h('p', { class: 'fineprint' }, 'Not in the 2008 registry.'));\n"]],
    fails: e2e('custom', 'beside database rows alone, the name is the custom film’s, and no line says where it comes from'),
  },
  {
    name: 'a line under the heading says that the database’s films are not in the registry',
    change: [['site/js/ui-result.js', "    // No line says where the heading's name comes from: the mark of each film in the list says it.\n", "    if (!products.length && community.length) lines.push(h('p', { class: 'fineprint' }, 'Not in the 2008 registry.'));\n"]],
    fails: e2e('custom', 'a test that brings no custom films sees none'),
  },
  {
    name: 'custom films: "Not found" is said beside them',
    change: [['site/js/ui-result.js', '&& !info.related.length && !custom.length) {', '&& !info.related.length) {']],
    fails: e2e('custom', 'where no other source has a film, the custom films name the code'),
  },
  {
    name: 'a DX number that no source lists: the line names two of the sources',
    change: [['site/js/ui-result.js', "t('Not found in any source.')", "t('Not found in either the 2008 I3A registry or The Big Film Database.')"]],
    fails: e2e('custom', 'a test that brings no custom films sees none'),
  },
  {
    name: 'a cassette number that no source lists: the line names two of the sources',
    change: [['site/js/ui-finder.js', "t('Not found in any source.')", "t('Not found in either the 2008 I3A registry or The Big Film Database.')"]],
    fails: regressions,
  },
  {
    name: 'the line for a number that no source lists is not in Chinese',
    change: [['site/js/i18n/zh-CN.js', '    "Not found in any source.":\n      "各来源均未收录。",\n', '']],
    fails: regressions,
  },
  {
    name: 'custom films: the database’s note stands under custom films alone',
    change: [['site/js/ui-result.js', "    if (!ranked.some((f) => f.source === 'community')) return block;", "    if (!ranked.some((f) => f.source !== 'i3a')) return block;"]],
    fails: e2e('custom', 'where no other source has a film, the custom films name the code'),
  },
  {
    name: 'custom films: no "Show barcode" on one',
    change: [['site/js/ui-result.js', "const showable = (registry && !film.wildcard) || (kind !== 'i3a' && edge);", "const showable = (registry && !film.wildcard) || (kind === 'community' && edge);"]],
    fails: e2e('custom', 'puts its code on the strip with the film picked'),
  },
  {
    name: 'custom films: an address cannot name one',
    change: [['site/js/app.js', '/^(?:i3a-a?|bfd-|c-)\\d+$/', '/^(?:i3a-a?|bfd-)\\d+$/']],
    fails: e2e('custom', 'an address picks a custom film by its record ID'),
  },
  {
    name: 'custom films: Find a film lists each line of a film',
    change: [['site/js/ui-finder.js', "      if (e.source === 'i3a') return true;", "      if (e.source !== 'community') return true;"]],
    fails: e2e('custom', 'Find a film finds custom films by their words'),
  },
  {
    name: 'custom films: Find a film shows one cassette number of a film with two',
    change: [['site/js/ui-finder.js', "const film = entry.source === 'i3a' ? entry : Object.assign({}, entry, { cassettes, ids });", "const film = entry.source !== 'community' ? entry : Object.assign({}, entry, { cassettes, ids });"]],
    fails: e2e('custom', 'Find a film finds custom films by their words'),
  },
  {
    name: 'custom films: the cassette lookup leaves out those with the number looked up',
    change: [['site/js/ui-finder.js', ' ...rows(custom.exact, 10),', '']],
    fails: e2e('custom', 'the cassette lookup lists a custom film by its own cassette number'),
  },
  {
    name: 'custom films: the cassette lookup leaves out those of another length',
    change: [['site/js/ui-finder.js', ', ...rows(custom.sameFirstFive, 7)],', '],']],
    fails: e2e('custom', 'the cassette lookup lists a custom film by its own cassette number'),
  },
  {
    name: 'custom films: the cassette lookup leaves out those with the same middle four digits',
    change: [['site/js/ui-finder.js', '[...rows(hit.sameMiddle, 6), ...rows(custom.sameMiddle, 6)],', 'rows(hit.sameMiddle, 6),']],
    fails: e2e('custom', 'the cassette lookup lists a custom film by its own cassette number'),
  },
  {
    name: 'custom films: the cassette lookup leaves out those without a cassette number',
    change: [['site/js/ui-finder.js', ' ...rows(custom.withoutCassette, 10),', '']],
    fails: e2e('custom', 'the cassette lookup lists a custom film by its own cassette number'),
  },
  {
    name: 'custom films: the cassette lookup takes one without a cassette number for a fuzzy match',
    change: [['site/js/ui-finder.js', '...rows(custom.withoutCassette, 10),', '...rows(custom.withoutCassette, 7),']],
    fails: e2e('custom', 'the cassette lookup lists a custom film by its own cassette number'),
  },
  {
    name: 'custom films: the page does not load their file',
    change: [['site/index.html', '  <script src="js/dx-data-custom.js" defer></script>\n', '']],
    fails: e2e('custom', 'a test that brings no custom films sees none'),
  },
  {
    name: 'custom films: the page does not explain the mark',
    change: [['site/index.html', ' <strong>C</strong> is a custom addition, supplied to this tool.', '']],
    fails: e2e('custom', 'in Chinese the mark is C too'),
  },
  {
    name: 'custom films: the Chinese page does not explain the mark',
    change: [['site/js/i18n/zh-CN.js', '<strong>C</strong> 是提供给本工具的自定义胶片。', '']],
    fails: e2e('custom', 'in Chinese the mark is C too'),
  },
  {
    name: 'custom films: the mark’s tip is not in Chinese',
    change: [['site/js/i18n/zh-CN.js', '    "Custom addition, supplied to this tool":\n      "提供给本工具的自定义胶片",\n', '']],
    fails: e2e('custom', 'in Chinese the mark is C too'),
  },
  {
    name: 'custom films: the sources page does not list them',
    change: [['site/sources.html', '          <li>Custom additions, supplied to this tool and kept in its repository.</li>\n', '']],
    fails: regressions,
  },
  {
    name: 'the footer names two of the three sources of the film data',
    change: [['site/index.html', ', <a href="sources.html#community-credit">The Big Film Database</a> (CC BY-SA 4.0) and custom additions.', ' and <a href="sources.html#community-credit">The Big Film Database</a> (CC BY-SA 4.0).']],
    fails: e2e('site', 'the footer names the three sources of the film data'),
  },
  {
    name: 'the Chinese footer leaves out the custom films',
    change: [['site/js/i18n/zh-CN.js', '</a>（CC BY-SA 4.0）和自定义胶片。', '</a>（CC BY-SA 4.0）。']],
    fails: e2e('site', 'the footer names the three sources of the film data'),
  },
  {
    name: 'custom films: the deploy does not stamp their file',
    change: [['scripts/stamp-build.mjs', "const DATA = ['js/dx-data.js', 'js/dx-data-community.js', 'js/dx-index.js', 'js/dx-data-custom.js'];", "const DATA = ['js/dx-data.js', 'js/dx-data-community.js', 'js/dx-index.js'];"]],
    fails: unit('stamp', 'the copy published carries the commit in the code and the data'),
  },
  {
    name: 'custom films: the test server serves the repository’s, whatever is asked',
    change: [['scripts/serve.mjs', "NO_CUSTOM_FILMS !== null && path === '/js/dx-data-custom.js' ? NO_CUSTOM_FILMS : await readFile(file)", 'await readFile(file)']],
    fails: unit('custom', 'the test server leaves them out when asked to'),
  },
  {
    name: 'custom films: the browser tests run with the repository’s',
    change: [['playwright.config.cjs', "    env: { PORT: String(PORT), NO_CUSTOM_FILMS: '1' },", '    env: { PORT: String(PORT) },']],
    fails: unit('custom', 'the browser tests start that server so'),
  },
  {
    name: 'custom films: the test of the page opened from disk runs with the repository’s',
    change: [['tests/e2e/site.spec.cjs', '  await useCustomFilms(page);\n', '']],
    fails: e2e('site', 'it also works opened straight from disk (file://)'),
  },
  {
    name: 'custom films: the lookups’ snapshot takes the repository’s',
    change: [['scripts/lib/lookup-snapshot.mjs', "{ build: createLookup.BUILD || '', rows: [] }", "require('./dx-data-custom.js')"]],
    fails: unit('custom', 'the browser tests start that server so'),
  },
  {
    name: 'custom films: the snapshots’ states with custom films get none',
    change: [['scripts/check-regressions.mjs', 'body: state.custom ? CUSTOM.films : CUSTOM.none }', 'body: CUSTOM.none }']],
    fails: regressions,
  },
];
