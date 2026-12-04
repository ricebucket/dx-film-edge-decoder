// The custom films: the file they are kept in (data/custom/films.csv), the
// page's file the build makes of it, and their lookups. Every test here has
// films of its own, so that a film added to the repository's cannot fail one;
// the browser tests and the snapshots have theirs in
// tests/fixtures/custom-films.csv.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLUMNS, readCustomFilms } from '../../scripts/lib/custom-films.mjs';
import { parseCsv } from '../../scripts/lib/csv.mjs';
import { customFile } from '../../scripts/build-data.mjs';
import { buildIndex } from '../../scripts/lib/dx-index.mjs';

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const createLookup = require('../../site/js/dx-lookup.js');
const HEADER = COLUMNS.join(',');
const FILE = join(ROOT, 'data', 'custom', 'films.csv');
const FIXTURE = join(ROOT, 'tests', 'fixtures', 'custom-films.csv');

/**
 * `line` with the empty cells at its end written out: a film's line has as
 * many cells as the header, and the tests here write a line up to its last
 * filled cell. A line that cannot be read, or has cells enough, stays as it is.
 */
const whole = (line) => {
  let cells;
  try {
    [cells = ['']] = parseCsv(line);
  } catch {
    return line;
  }
  return line + ','.repeat(Math.max(0, COLUMNS.length - cells.length));
};
/** The rows of films written as lines under the header, each made whole. */
const films = (...lines) => readCustomFilms([HEADER, ...lines.map(whole)].join('\n'));
/** The rows of lines under the header, taken as they are written. */
const asWritten = (...lines) => readCustomFilms([HEADER, ...lines].join('\n'));
const names = (entries) => entries.map((e) => e.name);

describe('the file of custom films (scripts/lib/custom-films.mjs)', () => {
  test('a line is a film: its cells in the header’s order, in a row that starts with its place among the films', () => {
    assert.deepEqual(COLUMNS, ['part1', 'part2', 'name', 'maker', 'cassette', 'note', 'status', 'from', 'to', 'country', 'distributor']);
    assert.deepEqual(films('79,15,Pan 400,Works,012794,a note,on the market,2021,2024,Nowhere,Shop', '5,1,Color 200'), [
      [1, 79, 15, 'Pan 400', 'Works', '012794', 'a note', 2, '2021', '2024', 'Nowhere', 'Shop'],
      [2, 5, 1, 'Color 200', '', '', '', -1, '', '', '', ''],
    ]);
  });

  test('only a name and a DX number are needed, the DX number as part1 and part2 or as a cassette number; every other cell may stay empty', () => {
    assert.deepEqual(films('5,1,A'), [[1, 5, 1, 'A', '', '', '', -1, '', '', '', '']]);
    // Part 1 and Part 2 left to the cassette number (-1): its middle four digits are the DX number.
    assert.deepEqual(films(',,A,,000811'), [[1, -1, -1, 'A', '', '000811', '', -1, '', '', '', '']]);
    // The ends of the range: Part 1 from 1 to 127, Part 2 from 0 to 15; 0016 to 2047 in a cassette number.
    assert.deepEqual(films('1,0,A', '127,15,B', ',,C,,100164', ',,D,,120474').map((row) => row.slice(1, 3)), [[1, 0], [127, 15], [-1, -1], [-1, -1]]);
    // Each of the other cells filled alone.
    const optional = { maker: 'Works', cassette: '000811', note: 'a note', status: 'discontinued', from: '~1990 ?', to: '1995', country: 'Nowhere', distributor: 'Shop' };
    for (const [column, value] of Object.entries(optional)) {
      const at = COLUMNS.indexOf(column);
      const cells = COLUMNS.map((_, i) => (i === at ? value : ['5', '1', 'A'][i] || ''));
      const row = [1, 5, 1, 'A', '', '', '', -1, '', '', '', ''];
      row[at + 1] = column === 'status' ? 0 : value;
      assert.deepEqual(films(cells.join(',')), [row], column);
    }
    assert.deepEqual(Object.keys(optional), COLUMNS.slice(3));
  });

  test('a line has as many cells as the header, its empty cells too, and the spaces around a cell are dropped', () => {
    const full = asWritten('5,1,A,Works,,,,,,,');
    assert.deepEqual(full, [[1, 5, 1, 'A', 'Works', '', '', -1, '', '', '', '']]);
    assert.deepEqual(asWritten(' 5 , 1 ,  A ,Works  , ,,,,,,  '), full);
    // Spaces inside a cell stay as typed.
    assert.equal(films('5,1,Pan  400')[0][3], 'Pan  400');
    // The tests' own lines are made whole so, whatever their cells hold.
    assert.equal(whole('5,1,A,Works'), '5,1,A,Works,,,,,,,');
    assert.equal(whole('5,1,"Pan, 400",Works "East"'), '5,1,"Pan, 400",Works "East",,,,,,,');
    assert.equal(whole('5,1,A,,,,,,,,,x'), '5,1,A,,,,,,,,,x');
    assert.deepEqual(films('5,1,A,Works'), full);
  });

  test('a status is one of three, held as the database holds its own', () => {
    assert.deepEqual(films('5,1,A,,,,on the market', '5,1,B,,,,possibly discontinued', '5,1,C,,,,discontinued', '5,1,D').map((row) => row[7]), [2, 1, 0, -1]);
  });

  test('a line that starts with # is a comment and an empty line is skipped: neither is built into the page, nor counted', () => {
    const plain = films('5,1,A', '5,2,B');
    const text = ['# at the top: required are name and a DX number', '', HEADER, '# before the first', whole('5,1,A'), '', '   ', '  # between two, with a comma, and "a quote', whole('5,2,B'), '#5,3,C'].join('\n');
    assert.deepEqual(readCustomFilms(text), plain);
    // The page's file is the same with the comments or without.
    assert.equal(customFile(readCustomFilms(text)), customFile(plain));
    assert.doesNotMatch(customFile(readCustomFilms(text)), /at the top|before the first|between two|5,3,C/);
    // As an editor on Windows saves it, and with the mark some put first.
    assert.deepEqual(readCustomFilms(`﻿${text.replaceAll('\n', '\r\n')}\r\n`), plain);
    // A # anywhere else is the cell's own.
    assert.equal(films('5,1,Pan #2')[0][3], 'Pan #2');
  });

  test('a cell with a comma goes in quotes, and a quote in it is written twice', () => {
    assert.deepEqual(films('5,1,"Pan, 400","Works ""East"", Ltd",,"one, two"').map((row) => [row[3], row[4], row[6]]), [['Pan, 400', 'Works "East", Ltd', 'one, two']]);
    // The spaces after a closing quote are dropped, as around every cell.
    assert.deepEqual(films('5,1,"Pan, 400" ,"Works, Ltd"\t').map((row) => row.slice(3, 5)), [['Pan, 400', 'Works, Ltd']]);
    // A quote further into a cell is the cell's own; a cell that starts with one is quoted whole, its quotes written twice.
    assert.deepEqual(films('5,1,Pan 5" roll,Ilford "Pan" Works', '5,2,"""Lucky"" SHD 100"').map((row) => row.slice(3, 5)), [['Pan 5" roll', 'Ilford "Pan" Works'], ['"Lucky" SHD 100', '']]);
  });

  test('a line it cannot use stops it, with the file and the line named: nothing is guessed or corrected', () => {
    const range1 = (text) => `part1 is "${text}", not a whole number from 1 to 127`;
    const range2 = (text) => `part2 is "${text}", not a whole number from 0 to 15`;
    const cases = [
      // No name.
      ['5,1', 'no name'],
      ['5,1,,Works', 'no name'],
      ['5,1,   ', 'no name'],
      // Part 1 and Part 2 go together.
      ['5,,A', 'part1 and part2 go together: one of them is empty'],
      [',1,A', 'part1 and part2 go together: one of them is empty'],
      ['5,,A,,000811', 'part1 and part2 go together: one of them is empty'],
      // Part 1 from 1 to 127: Part 1 = 0 is no maker's.
      ['0,1,A', range1('0')],
      ['128,1,A', range1('128')],
      ['-5,1,A', range1('-5')],
      ['5.0,1,A', range1('5.0')],
      ['five,1,A', range1('five')],
      ['5-1,1,A', range1('5-1')],
      // Part 2 from 0 to 15.
      ['5,16,A', range2('16')],
      ['5,-1,A', range2('-1')],
      ['5,1.5,A', range2('1.5')],
      ['5,x,A', range2('x')],
      // A cassette number is six digits, and its middle four are the DX number.
      ['5,1,A,,81', 'cassette is "81", not six digits'],
      ['5,1,A,,00811', 'cassette is "00811", not six digits'],
      ['5,1,A,,0008110', 'cassette is "0008110", not six digits'],
      ['5,1,A,,00081x', 'cassette is "00081x", not six digits'],
      ['5,1,A,,000 811', 'cassette is "000 811", not six digits'],
      ['5,1,A,,000822', 'cassette 000822 has 0082 as its middle four digits, where DX 5-1 gives 0081'],
      ['79,15,A,,012804', 'cassette 012804 has 1280 as its middle four digits, where DX 79-15 gives 1279'],
      [',,A,,000154', 'cassette 000154 gives no DX number: its middle four digits, 0015, are not from 0016 to 2047'],
      [',,A,,120484', 'cassette 120484 gives no DX number: its middle four digits, 2048, are not from 0016 to 2047'],
      [',,A,,753914', 'cassette 753914 gives no DX number: its middle four digits, 5391, are not from 0016 to 2047'],
      // Neither a DX number nor a cassette number.
      [',,A', 'no DX number: neither part1 and part2 nor cassette'],
      [',,A,Works,,a note', 'no DX number: neither part1 and part2 nor cassette'],
      // A status that is none of the three, however close.
      ['5,1,A,,,,gone', 'status is "gone", not one of: on the market, possibly discontinued, discontinued'],
      ['5,1,A,,,,Discontinued', 'status is "Discontinued", not one of: on the market, possibly discontinued, discontinued'],
      ['5,1,A,,,,constructor', 'status is "constructor", not one of: on the market, possibly discontinued, discontinued'],
    ];
    // Lines taken as they are written, with no cell added at their end.
    const one = 'one cell only: cells are set apart by commas (,)';
    const directly = 'a quote must follow the comma directly';
    const after = 'text after the closing quote of a cell: a cell that starts with a quote is quoted whole, its quotes written twice';
    const written = [
      // Tabs, full-width commas or semicolons between the cells leave one cell, which is not "no name".
      ['40\t2\tKonica SR-G 100\tKonica', one],
      ['40，2，Konica SR-G 100，Konica', one],
      ['40;2;Konica SR-G 100;Konica', one],
      ['Konica SR-G 100', one],
      ['""', one],
      // More cells than the header, or fewer: a cell left out would move every cell after it.
      ['5,1,A,,,,,,,,,x', '12 cells, where the header has 11'],
      ['5,1,A,,,,,,,,,', '12 cells, where the header has 11'],
      ['5,1,A,,,,,,,', '10 cells, where the header has 11'],
      ['5,1,A,Works', '4 cells, where the header has 11'],
      ['5,1', '2 cells, where the header has 11'],
      // One full-width comma among the plain ones.
      ['5,1,A，Works,,,,,,,', '10 cells, where the header has 11'],
      // A quote that is not closed: read on, it would swallow the lines after it.
      ['5,1,"A,,,,,,,,', 'a quote is not closed'],
      // A quote after a space opens no cell: the comma between such quotes would end the cell.
      ['5,1,A,B,,,,,, "Fuji, Japan",', directly],
      ['5, 1, "Pan, 400",,,,,,,,', directly],
      ['5,1,A,,,,, "1990, maybe",,', directly],
      ['5,1, "Pan",,,,,,,,', directly],
      // Text after a closing quote would join the cell, its quotes gone.
      ['5,1,"Lucky" SHD 100,Lucky,,,,,,,', after],
      ['5,1,"Pan" "400",,,,,,,,', after],
    ];
    for (const [line, message] of [...cases.map(([short, message]) => [whole(short), message]), ...written]) {
      assert.throws(() => asWritten(line), { message: `films.csv line 2: ${message}` }, line);
      // The line's own number, whatever comments and empty lines stand above it; and the file as named.
      assert.throws(() => readCustomFilms(['# a comment', '', HEADER, '', '# another', whole('5,2,Fine'), line].join('\r\n'), 'other.csv'), { message: `other.csv line 7: ${message}` }, line);
    }
  });

  test('the same film twice stops it; another cassette number makes it another line of that film', () => {
    assert.throws(() => films('5,1,A,Works', '5,2,B', '5,1,A,Works'), { message: 'films.csv line 4: the same film as on line 2' });
    assert.throws(() => films('5,1,A,Works', ' 5 , 1 , A , Works ,,,,,,,'), { message: 'films.csv line 3: the same film as on line 2' });
    assert.equal(films('5,1,A,Works,000811', '5,1,A,Works,000813', '5,1,A,Works').length, 3);
    // The DX number written the other way is another line too: the file is taken as written.
    assert.equal(films('5,1,A,,000811', ',,A,,000811').length, 2);
  });

  test('the header is the first line that is neither a comment nor empty, exactly', () => {
    const none = { message: `films.csv has no header line: ${HEADER}` };
    assert.throws(() => readCustomFilms(''), none);
    assert.throws(() => readCustomFilms('# only a comment\n\n'), none);
    const must = (line) => ({ message: `films.csv line ${line}: the header line must be ${HEADER}` });
    assert.throws(() => readCustomFilms('5,1,A'), must(1));
    assert.throws(() => readCustomFilms(`# a comment\n5,1,A\n${HEADER}`), must(2));
    assert.throws(() => readCustomFilms(HEADER.replace('maker', 'manufacturer')), must(1));
    assert.throws(() => readCustomFilms(HEADER.replace('part1,part2', 'part2,part1')), must(1));
    assert.throws(() => readCustomFilms(`${HEADER},source`), must(1));
    assert.throws(() => readCustomFilms(HEADER.replace(',distributor', '')), must(1));
    assert.deepEqual(readCustomFilms(`${HEADER.replaceAll(',', ', ')}\n${whole('5,1,A')}`), films('5,1,A'));
    assert.deepEqual(readCustomFilms(HEADER), []);
  });

  test('the repository’s file says at its top, in a comment, which columns are required, and what each column is', () => {
    const lines = readFileSync(FILE, 'utf8').split('\n');
    const header = lines.indexOf(HEADER);
    assert.ok(header > 0, 'the header line is there');
    const comment = lines.slice(0, header);
    assert.ok(comment.every((line) => line.startsWith('#')), 'above the header, only a comment');
    const text = comment.map((line) => line.slice(1)).join(' ').replace(/\s+/g, ' ');
    assert.match(text, /Required in every line: name, and the film's DX number, written either as part1 and part2 or as cassette, whose middle four digits give it\./);
    assert.match(text, /Every other cell may stay empty, but its comma stays: every line has as many cells as the header\./);
    assert.match(text, /A line that starts with # is a comment: it is not built into the page\./);
    // Each column on a line of its own (the two years on one), in the header's order.
    const listed = comment.filter((line) => /^# {3}\S/.test(line)).flatMap((line) => line.slice(1).trim().split(/ {2,}/)[0].split(', '));
    assert.deepEqual(listed, COLUMNS);
    // What it says of a cell is what the reader takes.
    assert.match(text, /part1 Part 1 of the DX number, 1 to 127 /);
    assert.match(text, /part2 Part 2 of the DX number, 0 to 15 /);
    assert.match(text, /status on the market, possibly discontinued or discontinued /);
    assert.doesNotThrow(() => readCustomFilms(lines.join('\n')));
  });

  test('the tests’ own films (tests/fixtures/custom-films.csv) read as the cases they are there for', () => {
    const rows = readCustomFilms(readFileSync(FIXTURE, 'utf8'));
    assert.deepEqual(rows.map((row) => row.slice(0, 4)), [
      [1, 79, 15, 'Custom Pan 400'], [2, 79, 15, 'Custom Pan 400'], [3, 79, 15, 'Custom Pan 400 Bulk'], [4, -1, -1, 'Custom Color 100'], [5, 126, 3, '自定义彩色 200'], [6, 126, 3, 'Custom Chrome 64'],
    ]);
    assert.deepEqual(rows[0].slice(4), ['Custom Works', '012794', 'hand-coated, in small batches', 2, '2021', '', 'Nowhere', 'Custom Shop']);
    // The first two differ by their cassette number alone.
    assert.deepEqual(rows[1].filter((_, i) => i !== 0 && i !== 5), rows[0].filter((_, i) => i !== 0 && i !== 5));
    assert.deepEqual(rows[5].slice(4), ['Custom Works', '', '', 0, '1990', '1995', '', '']);
  });
});

describe('the page’s file of custom films (site/js/dx-data-custom.js)', () => {
  test('holds the build, left empty in the repository, and the films’ rows: no version, which no index needs', () => {
    assert.deepEqual(Object.keys(require('../../site/js/dx-data-custom.js')), ['build', 'rows']);
    const text = customFile(films('5,1,A,Works', ',,B,,000811'));
    const data = JSON.parse(/^ {2}const data = (.*);$/m.exec(text)[1]);
    assert.deepEqual(data, { build: '', rows: [[1, 5, 1, 'A', 'Works', '', '', -1, '', '', '', ''], [2, -1, -1, 'B', '', '000811', '', -1, '', '', '', '']] });
    // The slot that scripts/stamp-build.mjs fills, once.
    assert.equal(text.split('"build":""').length, 2);
    assert.match(text, /^\/\*\n \* GENERATED by scripts\/build-data\.mjs from data\/custom\/ — do not edit by hand\.\n/);
  });

  // The build on a copy of its scripts, the page's scripts and files it needs, and the data, with
  // `lines` added to the file of custom films (under the project's package.json, so that Node
  // loads the page's scripts as in the repository). `text`: a file of the test's own to add them
  // to, in place of the repository's.
  const withBuild = (lines, use, text) => {
    const dir = mkdtempSync(join(tmpdir(), 'dx-custom-'));
    try {
      cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));
      for (const file of ['build-data.mjs', 'lib/csv.mjs', 'lib/dx-index.mjs', 'lib/custom-films.mjs', 'lib/main.mjs']) cpSync(join(ROOT, 'scripts', file), join(dir, 'scripts', file));
      for (const file of ['dx-codec.js', 'dx-lookup.js', 'dx-data.js', 'dx-data-community.js', 'dx-index.js', 'dx-data-custom.js']) cpSync(join(ROOT, 'site', 'js', file), join(dir, 'site', 'js', file));
      cpSync(join(ROOT, 'data'), join(dir, 'data'), { recursive: true });
      const file = join(dir, 'data', 'custom', 'films.csv');
      if (text !== undefined) writeFileSync(file, text);
      // On lines of their own, whether or not the file ends with a line break.
      appendFileSync(file, `${readFileSync(file, 'utf8').endsWith('\n') ? '' : '\n'}${lines.map((line) => `${line}\n`).join('')}`);
      return use(dir, (...args) => spawnSync(process.execPath, [join(dir, 'scripts', 'build-data.mjs'), ...args], { encoding: 'utf8' }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  test('the build stops at a line it cannot use, and names it', () => {
    withBuild(['# a film without a name', whole('5,1')], (dir, build) => {
      // The line's own number in the file, whatever stands above it.
      const line = readFileSync(join(dir, 'data', 'custom', 'films.csv'), 'utf8').split('\n').lastIndexOf(whole('5,1')) + 1;
      for (const run of [build('--check'), build()]) {
        assert.equal(run.status, 1, run.stdout);
        assert.equal(run.stderr.trim(), `films.csv line ${line}: no name`);
      }
      // Nothing was written.
      assert.equal(readFileSync(join(dir, 'site', 'js', 'dx-data-custom.js'), 'utf8'), readFileSync(join(ROOT, 'site', 'js', 'dx-data-custom.js'), 'utf8'));
    });
  });

  test('a film added leaves the page’s file out of date until the build runs, which then changes that file alone', () => {
    const others = ['dx-data.js', 'dx-data-community.js', 'dx-index.js'];
    withBuild(['# a film of the test’s own', whole('126,3,Test Film 200,Test Works')], (dir, build) => {
      const check = build('--check');
      assert.equal(check.status, 1, check.stdout);
      assert.equal(check.stderr.trim(), 'Out of date: site/js/dx-data-custom.js; run `npm run build:data`.');
      assert.equal(build().status, 0);
      assert.equal(build('--check').status, 0);
      for (const file of others) assert.equal(readFileSync(join(dir, 'site', 'js', file), 'utf8'), readFileSync(join(ROOT, 'site', 'js', file), 'utf8'), file);
      const built = createRequire(join(dir, 'site', 'js', 'test.cjs'))('./dx-data-custom.js');
      const before = require('../../site/js/dx-data-custom.js').rows.length;
      assert.deepEqual(built.rows[before], [before + 1, 126, 3, 'Test Film 200', 'Test Works', '', '', -1, '', '', '', '']);
      assert.doesNotMatch(readFileSync(join(dir, 'site', 'js', 'dx-data-custom.js'), 'utf8'), /of the test’s own/);
    });
  });

  test('a film added after a last line without a line break is a line of its own: the film before it is built as written', () => {
    // A file of the test's own, as an editor leaves it that ends no file with a line break.
    const text = `${HEADER}\n${whole('5,1,Last Film 100,Works,,a note')}`;
    withBuild(['# a film of the test’s own', whole('126,3,Test Film 200,Test Works')], (dir, build) => {
      assert.equal(build().status, 0);
      const built = createRequire(join(dir, 'site', 'js', 'test.cjs'))('./dx-data-custom.js');
      assert.deepEqual(built.rows, [[1, 5, 1, 'Last Film 100', 'Works', '', 'a note', -1, '', '', '', ''], [2, 126, 3, 'Test Film 200', 'Test Works', '', '', -1, '', '', '', '']]);
    }, text);
  });
});

// A tiny registry and database, so that ranking and edge cases don't depend on the real tables.
const registry = {
  source: {},
  sensitizers: [{ label: 'Acme', name: 'Acme Film Co.' }],
  part1: Array.from({ length: 128 }, (_, n) => (n === 5 ? [0, 0, ''] : [-1, 0, ''])),
  // Each row starts with its record ID: 5-1, and Part 1 = 5 without a Part 2.
  products: [[1, 5, 1, 'ACME Color 200', 0, 1], [2, 5, -1, 'ACME Any 200', 0, 1]],
  augmented: [],
};
const database = {
  source: {},
  rows: [
    // 5-1 with a cassette number that gives it, rated 4; and without a cassette number.
    [1, 81, '000811', 'Shop Brand 200', '', '', 'Acme', 4, '', '', '', '', 2],
    [2, 81, '', 'Loose Brand 200', '', '', '', -1, '', '', '', '', 0],
  ],
};
const index = buildIndex(registry, database);
const lookupWith = (...lines) => createLookup(registry, database, index, { build: '', rows: films(...lines) });

describe('lookups of custom films', () => {
  test('a custom film has the fields of a database row, with its own source and record ID', () => {
    const lookup = lookupWith('5,1,Custom Pan 400,Works Ltd,000811,hand coated,on the market,2021,2024,Nowhere,Shop', ',,Left To Its Cassette,,100814', '5,2,Plain');
    const [full, left, plain] = lookup.custom;
    assert.deepEqual(full, {
      id: 'c-1', source: 'custom', record: 1, extract: 81, part1: 5, part2: 1, full: '000811', name: 'Custom Pan 400', tags: '', original: 'hand coated', manufacturer: 'Works Ltd',
      reliability: null, country: 'Nowhere', from: '2021', to: '2024', distributor: 'Shop', availability: 'on the market',
    });
    assert.deepEqual(Object.keys(full).sort(), Object.keys(lookup.community[0]).sort());
    // A DX number left to the cassette number is the one its middle four digits give (GB/T 9185-2003, §9.3).
    assert.deepEqual([left.id, left.extract, left.part1, left.part2, left.full], ['c-2', 81, 5, 1, '100814']);
    assert.deepEqual([plain.id, plain.extract, plain.part1, plain.part2, plain.full, plain.availability], ['c-3', 82, 5, 2, '', null]);
    assert.deepEqual(lookupWith('5,1,A,,,,possibly discontinued', '5,1,B,,,,discontinued').custom.map((e) => e.availability), ['possibly discontinued', 'discontinued']);
  });

  test('byDx lists the custom films with a DX number, whichever way their lines give it, and leaves the other sources’ lists as they are', () => {
    const lookup = lookupWith('5,1,Custom D', ',,Custom B,,100814', '5,2,Custom C', '5,1,Custom A,,000811');
    const none = lookupWith();
    // By name, as films with one score are ranked.
    assert.deepEqual(names(lookup.byDx(5, 1).custom), ['Custom A', 'Custom B', 'Custom D']);
    assert.deepEqual(names(lookup.byDx(5, 2).custom), ['Custom C']);
    assert.deepEqual(lookup.byDx(5, 3).custom, []);
    assert.deepEqual(none.byDx(5, 1).custom, []);
    for (const list of ['products', 'community', 'related']) assert.deepEqual(lookup.byDx(5, 1)[list], none.byDx(5, 1)[list], list);
    assert.deepEqual(names(lookup.byDx(5, 1).products), ['ACME Color 200', 'ACME Any 200']);
    assert.deepEqual(names(lookup.byDx(5, 1).community), ['Shop Brand 200', 'Loose Brand 200']);
    // A list is the caller's own: emptied, the next lookup has it whole.
    lookup.byDx(5, 1).custom.length = 0;
    assert.equal(lookup.byDx(5, 1).custom.length, 3);
    assert.deepEqual(names(lookup.custom), ['Custom D', 'Custom B', 'Custom C', 'Custom A']);
  });

  test('creating the lookup compares no names: a DX number’s custom films are ranked when the number is looked up', () => {
    // The first comparison of names by language is costly in a page (Chromium sets it up then),
    // and the page creates the lookup before it is drawn.
    const compare = String.prototype.localeCompare;
    let compared = 0;
    String.prototype.localeCompare = function counted(...args) {
      compared++;
      return compare.apply(this, args);
    };
    try {
      const lookup = lookupWith('5,1,Custom D', '5,1,Custom B', '5,2,Custom C', '5,1,Custom A', '5,2,Custom E', '5,3,Custom F');
      assert.equal(compared, 0);
      // Ranked all the same, by name, and that is where names are compared.
      assert.deepEqual(names(lookup.byDx(5, 1).custom), ['Custom A', 'Custom B', 'Custom D']);
      assert.deepEqual(names(lookup.byDx(5, 2).custom), ['Custom C', 'Custom E']);
      assert.ok(compared > 0);
    } finally {
      String.prototype.localeCompare = compare;
    }
  });

  test('byCassette lists them by their own cassette number: the same, the same but for the last digit, the same middle four digits, or none', () => {
    const lookup = lookupWith('5,1,Exact,,000811', '5,1,Other Length,,000813', '5,1,Other Prefix,,200811', '5,1,No Cassette', ',,Left To Its Cassette,,000811', '5,2,Elsewhere,,000821');
    const hit = lookup.byCassette('000811');
    assert.deepEqual(Object.keys(hit.custom), ['exact', 'sameFirstFive', 'sameMiddle', 'withoutCassette']);
    assert.deepEqual(names(hit.custom.exact), ['Exact', 'Left To Its Cassette']);
    assert.deepEqual(names(hit.custom.sameFirstFive), ['Other Length']);
    assert.deepEqual(names(hit.custom.sameMiddle), ['Other Prefix']);
    assert.deepEqual(names(hit.custom.withoutCassette), ['No Cassette']);
    // All of them are the DX number's custom films, and the database's lists hold none of them.
    assert.deepEqual(names(hit.dx.custom).sort(), ['Exact', 'Left To Its Cassette', 'No Cassette', 'Other Length', 'Other Prefix']);
    const plain = lookupWith().byCassette('000811');
    for (const list of ['augmented', 'augmentedRelated', 'exact', 'sameFirstFive', 'sameMiddle', 'recordedOnly']) assert.deepEqual(hit[list], plain[list], list);
    assert.deepEqual(names(hit.exact), ['Shop Brand 200']);
    // Another number of the same film: only the last digit differs from two, the first from none.
    assert.deepEqual(Object.values(lookup.byCassette('000815').custom).map(names), [[], ['Exact', 'Left To Its Cassette', 'Other Length'], ['Other Prefix'], ['No Cassette']]);
    assert.deepEqual(Object.values(lookup.byCassette('000821').custom).map(names), [['Elsewhere'], [], [], []]);
    // Numbers that give no DX number an edge can carry have no custom film.
    for (const digits of ['753914', '854011', '000004']) assert.deepEqual(Object.values(lookup.byCassette(digits).custom), [[], [], [], []], digits);
  });

  test('the search finds a custom film by its name, maker, note, distributor, country and years, and not by its numbers or status', () => {
    const lookup = lookupWith('5,1,Custom Pan 400,Works Ltd,000811,hand coated,on the market,2021,2024,Nowhere,Emporium');
    const finds = (query) => lookup.search(query).some((found) => found.entry.id === 'c-1');
    for (const query of ['custom pan', 'pan 400', 'custompan400', 'works', 'hand coated', 'emporium', 'nowhere', '2021', '2024']) assert.ok(finds(query), query);
    for (const query of ['000811', '0081', '5-1', 'on the market', 'market']) assert.ok(!finds(query), query);
    assert.deepEqual(lookupWith().search('custom pan'), []);
  });

  test('a custom film comes first among the films that match as well, and a film that matches better still comes before it', () => {
    const { ranked, scoreOf, WEIGHT, MATCH } = createLookup;
    const lookup = lookupWith('5,1,Zebra Custom 200,Acme', '5,1,Aardvark Custom 200,,000811,a note');
    // As a list of one DX number ranks them: both custom films, by name; the registry's film with
    // a Part 2, then without; the database's rows by their own rules.
    const all = [...lookup.community, ...lookup.products, ...lookup.custom];
    assert.deepEqual(names(ranked(all, (e) => scoreOf(e, 10))), ['Aardvark Custom 200', 'Zebra Custom 200', 'ACME Color 200', 'ACME Any 200', 'Shop Brand 200', 'Loose Brand 200']);
    // A custom film's score is its source's alone: a note or a cassette number changes nothing.
    assert.deepEqual(lookup.custom.map((e) => scoreOf(e)), [WEIGHT.custom, WEIGHT.custom]);
    // In the search: "200" is a whole word of every name, so the custom films lead.
    assert.deepEqual(names(lookup.search('200').map((found) => found.entry)), ['Aardvark Custom 200', 'Zebra Custom 200', 'ACME Color 200', 'ACME Any 200', 'Shop Brand 200', 'Loose Brand 200']);
    // "acme" is in two registry names, and only the maker of a custom film: the names come first.
    assert.deepEqual(names(lookup.search('acme').map((found) => found.entry)), ['ACME Color 200', 'ACME Any 200', 'Zebra Custom 200', 'Shop Brand 200']);
    // Each part of a score outweighs all the parts after it: a custom film every other source, the
    // smallest step between two matches a custom film, and a pick every match.
    assert.ok(WEIGHT.custom > WEIGHT.registry + WEIGHT.partTwo + WEIGHT.agrees + WEIGHT.noNote + 4 * WEIGHT.certainty);
    const levels = [...new Set([...Object.values(MATCH), 0, 5, 6, 7, 10])].sort((a, b) => a - b);
    const step = Math.min(...levels.slice(1).map((level, i) => level - levels[i]));
    assert.ok(step * WEIGHT.match > WEIGHT.custom, `a step of ${step}`);
    assert.ok(WEIGHT.picked > 10 * WEIGHT.match + WEIGHT.custom);
    const [zebra] = lookup.custom;
    const [color] = lookup.products;
    assert.ok(scoreOf(zebra, 9) > scoreOf(color, 9));
    assert.ok(scoreOf(zebra, 8.5) < scoreOf(color, 9));
    assert.ok(scoreOf(zebra, 10) < scoreOf(color, 5, true));
  });

  test('byId gives a custom film by its record ID, written as its own', () => {
    const lookup = lookupWith('5,1,First', '5,2,Second');
    assert.equal(lookup.byId('c-1').name, 'First');
    assert.equal(lookup.byId('c-2').name, 'Second');
    for (const id of ['c-0', 'c-3', 'c-01', 'C-1', 'c-', 'c1', 'custom-1']) assert.equal(lookup.byId(id), null, id);
    // The registry's and the database's rows as before.
    assert.equal(lookup.byId('i3a-1').name, 'ACME Color 200');
    assert.equal(lookup.byId('bfd-2').name, 'Loose Brand 200');
  });

  test('the index holds no custom film: it is the same with them or without', () => {
    const { entriesOf } = createLookup;
    assert.deepEqual(entriesOf(registry, database).custom, []);
    assert.equal(entriesOf(registry, database, { build: '', rows: films('5,1,A') }).custom.length, 1);
    assert.deepEqual(buildIndex(registry, database), index);
    assert.deepEqual(JSON.parse(JSON.stringify(index)), buildIndex(registry, database));
  });
});

describe('tests without the repository’s custom films', () => {
  test('the test server leaves them out when asked to (NO_CUSTOM_FILMS), and serves them otherwise', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dx-serve-'));
    const withFilms = customFile(readCustomFilms(readFileSync(FIXTURE, 'utf8')));
    // A free port: one the system gives, let go again.
    const freePort = () => new Promise((resolve) => {
      const probe = createServer().listen(0, () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
      });
    });
    const served = async (env) => {
      const port = await freePort();
      const server = spawn(process.execPath, [join(dir, 'scripts', 'serve.mjs')], { env: { ...process.env, NO_CUSTOM_FILMS: undefined, ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
      try {
        await new Promise((resolve, reject) => {
          let said = '';
          server.stdout.on('data', (d) => { said += d; if (said.includes('Serving')) resolve(); });
          server.stderr.on('data', (d) => { said += d; });
          server.on('close', (status) => reject(new Error(`the server stopped (${status}): ${said}`)));
          server.on('error', reject);
        });
        const [films, lookup] = await Promise.all(['dx-data-custom.js', 'dx-lookup.js'].map(async (file) => (await fetch(`http://localhost:${port}/js/${file}`)).text()));
        return { films, lookup };
      } finally {
        server.kill();
      }
    };
    try {
      // A copy of the project's scripts and site, whose file of custom films holds the tests' own.
      cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));
      cpSync(join(ROOT, 'scripts'), join(dir, 'scripts'), { recursive: true });
      cpSync(join(ROOT, 'site'), join(dir, 'site'), { recursive: true });
      writeFileSync(join(dir, 'site', 'js', 'dx-data-custom.js'), withFilms);
      const lookup = readFileSync(join(ROOT, 'site', 'js', 'dx-lookup.js'), 'utf8');
      assert.deepEqual(await served({ NO_CUSTOM_FILMS: '1' }), { films: customFile([]), lookup });
      assert.deepEqual(await served({}), { films: withFilms, lookup });
      assert.notEqual(withFilms, customFile([]));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('the browser tests start that server so, and the snapshots take the page’s films from the tests’ own file', () => {
    assert.match(readFileSync(join(ROOT, 'playwright.config.cjs'), 'utf8'), /\n {4}env: \{ PORT: String\(PORT\), NO_CUSTOM_FILMS: '1' \},\n/);
    const tool = readFileSync(join(ROOT, 'scripts', 'check-regressions.mjs'), 'utf8');
    assert.match(tool, /await context\.route\('\*\*\/js\/dx-data-custom\.js', \(route\) => route\.fulfill\(\{ contentType: 'text\/javascript; charset=utf-8', body: state\.custom \? CUSTOM\.films : CUSTOM\.none \}\)\);/);
    assert.match(readFileSync(join(ROOT, 'scripts', 'lib', 'lookup-snapshot.mjs'), 'utf8'), /require\('\.\/dx-index\.js'\), \{ build: createLookup\.BUILD \|\| '', rows: \[\] \}\);/);
  });
});
