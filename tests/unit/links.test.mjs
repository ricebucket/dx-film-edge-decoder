import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** The documentation and the pages: every .md and .html file outside .git. */
function documents(dir = '') {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return d.name === '.git' || d.name === 'node_modules' ? [] : documents(path);
    return /\.(md|html)$/.test(d.name) ? [path] : [];
  });
}

/**
 * The places a link can lead to in a file: the ids of a page, or of each
 * heading of a .md file as GitHub makes them (lowercase, without punctuation,
 * spaces as hyphens, and -1, -2 … after a heading that repeats).
 */
function places(text, isPage) {
  if (isPage) return new Set([...text.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const ids = new Set();
  const seen = new Map();
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const heading = !fenced && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const id = heading[1].replace(/\]\([^)]*\)/g, ']').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
    const n = seen.get(id) || 0;
    seen.set(id, n + 1);
    ids.add(n ? `${id}-${n}` : id);
  }
  return ids;
}

/**
 * Where the links and images of `file` lead within the project: each with
 * its target as written, the file or folder it leads to, and the place named
 * in it, if any.
 */
function leads(file, text) {
  const targets = file.endsWith('.md')
    ? [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
    : [...text.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  return targets
    .filter((target) => !/^[a-z][\w+.-]*:|^\/\//i.test(target)) // not another site
    .map((target) => {
      const [, address, place] = /^([^#]*)(?:#(.*))?$/.exec(target);
      const path = decodeURI(address.split('?')[0]);
      return { target, to: path ? join(dirname(file), path) : file, place };
    });
}

test('the links and images in the documentation and the pages lead to files that exist, and to places in them that exist', () => {
  const files = documents();
  const broken = [];
  for (const file of files) {
    for (const { target, to, place } of leads(file, readFileSync(join(ROOT, file), 'utf8'))) {
      if (!existsSync(join(ROOT, to))) broken.push(`${file}: ${target}`);
      else if (place && /\.(md|html)$/.test(to) && !places(readFileSync(join(ROOT, to), 'utf8'), to.endsWith('.html')).has(decodeURIComponent(place))) {
        broken.push(`${file}: ${target}`);
      }
    }
  }
  assert.ok(files.length > 20, `${files.length} files`);
  assert.deepEqual(broken, []);
});

/** A Chinese version: X.zh-CN.md beside X.md, and so for a page, a picture or a video. */
const isChinese = (file) => /\.zh-CN\.\w+$/.test(file);

/**
 * Why a link from `file` to the file or folder `to` leads to the wrong
 * language, or '' where it does not. A Chinese version leads to the Chinese
 * version of what it links to wherever there is one, and to no folder whose
 * README has one, as GitHub shows the English README there; no other file
 * leads to a Chinese version. `has` says whether a file is there.
 */
function wrongLanguage(file, to, has) {
  if (!isChinese(file)) return isChinese(to) ? `${file} leads to the Chinese ${to}` : '';
  const chinese = to.replace(/\.(\w+)$/, '.zh-CN.$1');
  if (!isChinese(to) && chinese !== to && has(chinese)) return `${file} leads to ${to}, though ${chinese} is there`;
  if (has(`${to.replace(/[\\/]$/, '')}/README.zh-CN.md`)) return `${file} leads to the folder ${to}, whose README has a Chinese version`;
  return '';
}

test('a Chinese version links to the Chinese version of a document, page, picture or video wherever there is one, and no other file links to a Chinese version', () => {
  const files = documents();
  assert.ok(files.filter(isChinese).length > 10, `${files.filter(isChinese).length} Chinese versions`);
  const there = (path) => existsSync(join(ROOT, path));
  assert.deepEqual(files.flatMap((file) => leads(file, readFileSync(join(ROOT, file), 'utf8')).map(({ to }) => wrongLanguage(file, to, there)).filter(Boolean)), []);
  // What it finds, and what it lets pass.
  const has = (path) => ['README.md', 'README.zh-CN.md', 'DEVELOPMENT.md', 'DEVELOPMENT.zh-CN.md', 'research/README.md', 'research/README.zh-CN.md', 'img/edge.svg', 'img/edge.zh-CN.svg', 'img/photo.jpg', 'LICENSE', 'site/index.html', 'site/sources.html', 'site/sources.zh-CN.html'].includes(path);
  assert.equal(wrongLanguage('README.zh-CN.md', 'DEVELOPMENT.md', has), 'README.zh-CN.md leads to DEVELOPMENT.md, though DEVELOPMENT.zh-CN.md is there');
  assert.equal(wrongLanguage('README.zh-CN.md', 'img/edge.svg', has), 'README.zh-CN.md leads to img/edge.svg, though img/edge.zh-CN.svg is there');
  assert.equal(wrongLanguage('README.zh-CN.md', 'research/', has), 'README.zh-CN.md leads to the folder research/, whose README has a Chinese version');
  assert.equal(wrongLanguage('README.md', 'DEVELOPMENT.zh-CN.md', has), 'README.md leads to the Chinese DEVELOPMENT.zh-CN.md');
  assert.equal(wrongLanguage('site/sources.html', 'site/sources.zh-CN.html', has), 'site/sources.html leads to the Chinese site/sources.zh-CN.html');
  for (const [file, to] of [
    ['README.zh-CN.md', 'DEVELOPMENT.zh-CN.md'], ['README.zh-CN.md', 'README.zh-CN.md'], ['README.zh-CN.md', 'research/README.zh-CN.md'],
    // Nothing Chinese to lead to: a picture with one version, a file without versions, the decoder's page.
    ['README.zh-CN.md', 'img/photo.jpg'], ['README.zh-CN.md', 'LICENSE'], ['site/sources.zh-CN.html', 'site/index.html'],
    ['README.md', 'DEVELOPMENT.md'], ['README.md', 'research/'], ['README.md', 'img/edge.svg'],
  ]) assert.equal(wrongLanguage(file, to, has), '', `${file} to ${to}`);
});

test('a heading\'s place is named as GitHub names it', () => {
  const ids = places('# 04 – The data\n## `big-film-database/` – community data\n```sh\n# not a heading\n```\n## Fuji’s frame-number barcode\n## 更新数据\n## Notes\n## Notes\n', false);
  assert.deepEqual([...ids], ['04--the-data', 'big-film-database--community-data', 'fujis-frame-number-barcode', '更新数据', 'notes', 'notes-1']);
});

/**
 * The marks of bold and italics in a .md text that GitHub would show as
 * typed, each as "line 3: …the text around it…". By CommonMark's rule a run
 * of * opens only before a letter or digit, or before a punctuation mark
 * that a space or another mark comes before; it closes only after a letter
 * or digit, or after a punctuation mark that a space or another mark
 * follows. So `**词：**词` stays as typed, where `**词**：词` is bold.
 */
function strayStars(text) {
  const mark = /[\p{P}$+<=>^`|~]/u; // punctuation as GitHub counts it: every ASCII mark, and Unicode's punctuation
  const space = (c) => c === undefined || /\s/u.test(c);
  const out = [];
  let fenced = false;
  let open = {}; // by the length of a run: the line where one stands open
  const close = () => {
    for (const [length, line] of Object.entries(open)) out.push(`line ${line}: ${'*'.repeat(Number(length))} is not closed in its paragraph`);
    open = {};
  };
  text.split('\n').forEach((raw, i) => {
    if (/^\s*```/.test(raw)) fenced = !fenced;
    // Code is not looked at: a span of it counts as the mark it starts with.
    const line = fenced || /^\s*```/.test(raw) ? '' : raw.replace(/`[^`]*`/g, '`');
    if (!line.trim()) return close(); // a paragraph ends
    for (const run of line.matchAll(/\*+/g)) {
      const [before, after] = [line[run.index - 1], line[run.index + run[0].length]];
      const opens = !space(after) && (!mark.test(after) || space(before) || mark.test(before));
      const closes = !space(before) && (!mark.test(before) || space(after) || mark.test(after));
      const length = run[0].length;
      // The runs of one length open and close in turn, as they were meant to, whether or not each one can.
      if (!(open[length] ? closes : opens)) out.push(`line ${i + 1}: …${line.slice(Math.max(0, run.index - 8), run.index + length + 8)}… ${open[length] ? 'closes' : 'opens'} nothing`);
      if (open[length]) delete open[length];
      else open[length] = i + 1;
    }
  });
  close();
  return out;
}

test('bold and italics in the documents are marked so that GitHub shows them: a punctuation mark stands outside the ** in Chinese text', () => {
  const files = documents().filter((file) => file.endsWith('.md'));
  assert.ok(files.length > 20, `${files.length} files`);
  assert.deepEqual(files.flatMap((file) => strayStars(readFileSync(join(ROOT, file), 'utf8')).map((at) => `${file}, ${at}`)), []);
  // What it finds, and what it lets pass.
  assert.deepEqual(strayStars('# 标题\n\n- **片条：**用浏览器。\n- **照片：**7 根细条。'), ['line 3: …- **片条：**用浏览器。… closes nothing', 'line 4: …- **照片：**7 根细条。… closes nothing']);
  assert.deepEqual(strayStars('- **片条**：用浏览器。\n- **工作流：**`npm test` 会检查。\n- **The strip:** measure it. A *title*, and (**this**).'), []);
  assert.deepEqual(strayStars('**Bold over\ntwo lines:** fine.\n\n```sh\necho **\n```\n\nIn code: `a ** b`.'), []);
  assert.deepEqual(strayStars('A *title\n\nof a work*.'), ['line 1: * is not closed in its paragraph', 'line 3: …f a work*.… opens nothing', 'line 3: * is not closed in its paragraph']);
});

test('the npm commands that the documentation, the scripts and the workflow name are scripts in package.json', () => {
  const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const code = readdirSync(join(ROOT, 'scripts'), { recursive: true }).filter((name) => name.endsWith('.mjs')).map((name) => join('scripts', name));
  const named = new Set();
  for (const file of [...documents().filter((name) => name.endsWith('.md')), ...code, '.github/workflows/tests.yml']) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    for (const [, run, alias] of text.matchAll(/\bnpm (?:run ([\w:-]+)|(test|start)\b)/g)) named.add(run || alias);
  }
  assert.ok(named.size >= 10, [...named].join(', '));
  assert.deepEqual([...named].filter((name) => !Object.hasOwn(scripts, name)), []);
});
