// The custom films: additions supplied to this tool, kept in
// data/custom/films.csv and edited by hand. This reads the file's text into
// the rows the build writes into site/js/dx-data-custom.js
// (scripts/build-data.mjs), and refuses a line it cannot use, by its number:
// nothing is guessed or corrected.

import { parseCsv } from './csv.mjs';

/** The header line, and so the order of a line's cells. */
export const COLUMNS = ['part1', 'part2', 'name', 'maker', 'cassette', 'note', 'status', 'from', 'to', 'country', 'distributor'];

/** A status as the file writes it, and as the page's data holds it: the numbers of the database's `Ava` (site/js/dx-lookup.js). */
const STATUS = new Map([['', -1], ['discontinued', 0], ['possibly discontinued', 1], ['on the market', 2]]);

/** A whole number written in digits alone, or NaN. */
const whole = (text) => (/^\d+$/.test(text) ? Number(text) : NaN);

/** Four digits, as a cassette number carries a DX number in its middle: 0081. */
const four = (n) => String(n).padStart(4, '0');

/**
 * Why `line`'s quotes would be read otherwise than they look, or '' where they
 * are read as they look. A quote opens a quoted cell only as the cell's first
 * character, and what follows its closing quote joins the cell
 * (scripts/lib/csv.mjs). So a quote after the spaces that follow a comma
 * opens nothing, and a comma between such quotes ends the cell; and text after
 * a closing quote is one cell with the quoted text, its quotes gone. Spaces
 * after a closing quote are dropped as around every cell, and a quote further
 * into a cell is the cell's own.
 */
function quotesMisread(line) {
  let quoted = false; // inside a quoted cell
  let closed = false; // after a quoted cell's closing quote, before the next comma
  let before = ''; // what an unquoted cell holds so far
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch !== '"') continue;
      if (line[i + 1] === '"') i++; // a quote written twice: the cell's own
      else [quoted, closed] = [false, true];
    } else if (ch === ',') {
      closed = false;
      before = '';
    } else if (closed) {
      if (ch.trim() !== '') return 'text after the closing quote of a cell: a cell that starts with a quote is quoted whole, its quotes written twice';
    } else if (ch === '"' && before === '') {
      quoted = true;
    } else if (ch === '"' && before.trim() === '') {
      return 'a quote must follow the comma directly';
    } else {
      before += ch;
    }
  }
  return '';
}

/**
 * The films of the file's `text`, each as the row the page's data holds:
 * [record, Part 1, Part 2, name, maker, cassette number, note, status, from,
 * to, country, distributor]. `record` is the film's place among the file's
 * films; Part 1 and Part 2 are -1 where the line leaves the DX number to its
 * cassette number; the status is 2, 1 or 0, or -1 for none.
 *
 * A line that starts with # is a comment and an empty line is skipped: neither
 * reaches the page. The first line that is neither is the header. Every other
 * line is a film, with as many cells as the header and in its order; none may
 * hold a line break. An error names the file and the line.
 */
export function readCustomFilms(text, file = 'films.csv') {
  const rows = [];
  const seen = new Map();
  let header = false;
  text.replace(/^﻿/, '').split(/\r\n|\n|\r/).forEach((line, n) => {
    if (line.trim() === '' || line.trimStart().startsWith('#')) return;
    const stop = (what) => { throw new Error(`${file} line ${n + 1}: ${what}`); };
    const misread = quotesMisread(line);
    if (misread) stop(misread);
    let cells;
    try {
      // A line that holds one empty quoted cell, "", is read as no row: it is that one cell.
      [cells = ['']] = parseCsv(line);
    } catch {
      stop('a quote is not closed');
    }
    if (!header) {
      if (cells.length !== COLUMNS.length || cells.some((name, i) => name.trim() !== COLUMNS[i])) stop(`the header line must be ${COLUMNS.join(',')}`);
      header = true;
      return;
    }
    // Tabs, semicolons or full-width commas between the cells leave one cell.
    if (cells.length === 1) stop('one cell only: cells are set apart by commas (,)');
    if (cells.length !== COLUMNS.length) stop(`${cells.length} cells, where the header has ${COLUMNS.length}`);
    const cell = Object.fromEntries(COLUMNS.map((name, i) => [name, cells[i].trim()]));
    if (!cell.name) stop('no name');
    // The DX number: Part 1 and Part 2 together, or both left to the cassette number.
    let part1 = -1;
    let part2 = -1;
    if (cell.part1 !== '' || cell.part2 !== '') {
      if (cell.part1 === '' || cell.part2 === '') stop('part1 and part2 go together: one of them is empty');
      part1 = whole(cell.part1);
      part2 = whole(cell.part2);
      if (!(part1 >= 1 && part1 <= 127)) stop(`part1 is "${cell.part1}", not a whole number from 1 to 127`);
      if (!(part2 >= 0 && part2 <= 15)) stop(`part2 is "${cell.part2}", not a whole number from 0 to 15`);
    }
    if (cell.cassette !== '') {
      if (!/^\d{6}$/.test(cell.cassette)) stop(`cassette is "${cell.cassette}", not six digits`);
      // A cassette number's middle four digits are its DX number, 16 × Part 1 + Part 2 (GB/T 9185-2003, §9.3).
      const middle = Number(cell.cassette.slice(1, 5));
      if (part1 === -1) {
        if (middle < 16 || middle > 2047) stop(`cassette ${cell.cassette} gives no DX number: its middle four digits, ${four(middle)}, are not from 0016 to 2047`);
      } else if (middle !== 16 * part1 + part2) {
        stop(`cassette ${cell.cassette} has ${four(middle)} as its middle four digits, where DX ${part1}-${part2} gives ${four(16 * part1 + part2)}`);
      }
    } else if (part1 === -1) {
      stop('no DX number: neither part1 and part2 nor cassette');
    }
    if (!STATUS.has(cell.status)) stop(`status is "${cell.status}", not one of: ${[...STATUS.keys()].filter(Boolean).reverse().join(', ')}`);
    const key = JSON.stringify(COLUMNS.map((name) => cell[name]));
    if (seen.has(key)) stop(`the same film as on line ${seen.get(key)}`);
    seen.set(key, n + 1);
    rows.push([rows.length + 1, part1, part2, cell.name, cell.maker, cell.cassette, cell.note, STATUS.get(cell.status), cell.from, cell.to, cell.country, cell.distributor]);
  });
  if (!header) throw new Error(`${file} has no header line: ${COLUMNS.join(',')}`);
  return rows;
}
