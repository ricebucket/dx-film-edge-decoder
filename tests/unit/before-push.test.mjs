import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STEPS, changedTests, commandOf, leftByHand, partSteps, planned, runAll, testsOf, withoutOtherVersion } from '../../scripts/before-push.mjs';

// `npm run before-push` (scripts/before-push.mjs): the steps before a push
// that a command can do. The steps themselves are the project's other
// commands; these tests are of which it runs, when it stops, which browser
// tests it repeats and what it leaves to a person.

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), 'utf8');

/** The commands a DEVELOPMENT document lists under its step for `npm run before-push`, each once, in order. */
function listed(text) {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => /^1\. .*`npm run before-push`/.test(line));
  assert.ok(at >= 0, 'a first step that names the command');
  const commands = [];
  for (const line of lines.slice(at + 1)) {
    if (/^(\d+\. |#)/.test(line)) break; // the next step, or the next section
    for (const [, command] of line.matchAll(/`(npm test|npm run [\w:-]+|reuse lint)\b[^`]*`/g)) {
      if (command !== 'npm run before-push' && !commands.includes(command)) commands.push(command);
    }
  }
  return commands;
}

test('before-push names the steps by hand that go with a part changed since the last push, each once, as DEVELOPMENT.md has them', () => {
  assert.deepEqual(partSteps([]), []);
  assert.deepEqual(partSteps(['site/js/app.js', 'README.md', 'tests/e2e/site.spec.cjs']), []);
  assert.deepEqual(partSteps(['site/js/ui-photo.js', '.github/workflows/tests.yml', 'site/js/dx-image.js', 'site/css/style.css', 'site/js/ui-strip.js']), [
    '- The strip changed: measure the cost of moving the mouse across the cells, at pixel ratio 1 and at 2.',
    '- The stylesheet changed: look at the printed page, and measure that cost of the strip if one of its rules changed.',
    '- The photo reader changed: compare what it reads from 7-bar photos with the version before the change.',
    '- The GitHub workflow changed: watch its first run.',
  ]);
  // The files it looks for exist, and the document has the section with these steps.
  for (const file of ['site/js/ui-strip.js', 'site/css/style.css', 'site/js/dx-image.js', 'site/js/ui-photo.js', '.github/workflows/tests.yml']) assert.equal(partSteps([file]).length, 1, file);
  for (const file of ['site/js/ui-strip.js', 'site/css/style.css', 'site/js/dx-image.js', 'site/js/ui-photo.js', '.github/workflows/tests.yml']) assert.ok(read(file).length > 0, file);
  const section = read('DEVELOPMENT.md').split('## When a particular part changes')[1].split('\n## ')[0];
  for (const words of ['moving the mouse across the cells at pixel ratio 1 and at 2', 'look at the printed page', 'from 7-bar photos with the version before the change', 'watch its first run']) assert.ok(section.replace(/\s+/g, ' ').includes(words), words);
  // They come first in what is left to do by hand.
  assert.deepEqual(leftByHand({ changed: [], sincePush: ['site/js/ui-strip.js'] }), [
    '- The strip changed: measure the cost of moving the mouse across the cells, at pixel ratio 1 and at 2.',
    '- git status: nothing differs from the last commit.',
  ]);
});

test('before-push runs the commands that DEVELOPMENT.md lists under it, in that order, in each version of the document', () => {
  const steps = STEPS.map(commandOf);
  assert.deepEqual(steps, [...new Set(steps)], 'no command twice');
  const documents = readdirSync(ROOT).filter((name) => /^DEVELOPMENT(\.[\w-]+)?\.md$/.test(name)).sort();
  assert.deepEqual(documents, ['DEVELOPMENT.md', 'DEVELOPMENT.zh-CN.md']);
  for (const name of documents) assert.deepEqual(listed(read(name)), steps, name);
});

test('each step of before-push is a command of package.json that node runs with plain options, or a tool with a note for where it is missing', () => {
  const { scripts } = JSON.parse(read('package.json'));
  assert.match(scripts['before-push'], /^node scripts\/before-push\.mjs$/);
  for (const step of STEPS) {
    if (step.tool) {
      assert.ok(step.tool.length > 0 && step.missing, step.name);
      continue;
    }
    assert.match(scripts[step.script] || '', /^node [\w./-]+\.mjs( --[\w-]+(=[\w-]+)?)*$/, step.script);
  }
  assert.equal(commandOf({ script: 'test' }), 'npm test');
  assert.equal(commandOf({ script: 'media', args: ['--force'] }), 'npm run media -- --force');
  assert.equal(commandOf({ tool: ['reuse', 'lint'] }), 'reuse lint');
});

test('before-push stops at the first step that fails and says which were not run; with --keep-going it runs them all', () => {
  const steps = [{ name: 'a', script: 'test' }, { name: 'b', script: 'x' }, { name: 'c', script: 'y' }, { name: 'd', script: 'z' }];
  const run = (ran) => (step) => {
    ran.push(step.name);
    return step.name === 'b' ? 1 : 0;
  };
  const statuses = (done) => done.map((step) => `${step.name} ${step.status}`);

  let ran = [];
  let said = [];
  assert.deepEqual(statuses(runAll(steps, run(ran), { say: (line) => said.push(line) })), ['a passed', 'b failed', 'c not run', 'd not run']);
  assert.deepEqual(ran, ['a', 'b']);
  assert.deepEqual(said, ['\n== 1 of 4: a (npm test)', '\n== 2 of 4: b (npm run x)']);

  ran = [];
  said = [];
  assert.deepEqual(statuses(runAll(steps, run(ran), { keepGoing: true, say: (line) => said.push(line) })), ['a passed', 'b failed', 'c passed', 'd passed']);
  assert.deepEqual(ran, ['a', 'b', 'c', 'd']);
  assert.equal(said.length, 4);

  // A step that ends without a status (stopped by a signal) has failed.
  assert.deepEqual(statuses(runAll(steps.slice(0, 1), () => null)), ['a failed']);
  assert.deepEqual(statuses(runAll(steps.slice(0, 1), () => 127)), ['a failed']);
});

test('before-push repeats the browser tests that changed, leaves the step out when none did, and records the videos in any case only when asked', () => {
  const steps = [{ name: 'repeat', script: 'test:repeat' }, { name: 'media', script: 'media' }, { name: 'last', script: 'test' }];
  const places = ['tests/e2e/a.spec.cjs:3', 'tests/e2e/b.spec.cjs:40'];

  const some = planned(steps, { places });
  assert.deepEqual(some, [{ name: 'repeat', script: 'test:repeat', args: places }, steps[1], steps[2]]);
  assert.equal(commandOf(some[0]), 'npm run test:repeat -- tests/e2e/a.spec.cjs:3 tests/e2e/b.spec.cjs:40');

  const none = planned(steps, { places: [], videos: true });
  assert.equal(none[0].skip, 'no browser test is new or changed');
  assert.deepEqual(none[1], { name: 'media', script: 'media', args: ['--force'] });
  assert.equal(planned(steps, { places: [], unknown: true })[0].skip, 'git could not tell which browser tests changed');
  assert.equal(planned(STEPS, { places }).filter((step) => step.args).length, 1, 'the steps have a repeat step');
  assert.equal(planned(STEPS, { places: [], videos: true }).filter((step) => step.args).length, 1, 'the steps have a media step');

  // A step left out is not run, takes no number of its own from the others, and stops nothing.
  const ran = [];
  const done = runAll(none, (step) => ran.push(step.name) && 0);
  assert.deepEqual(ran, ['media', 'last']);
  assert.deepEqual(done.map((step) => [step.name, step.status, step.why]), [
    ['repeat', 'not needed', 'no browser test is new or changed'],
    ['media', 'passed', undefined],
    ['last', 'passed', undefined],
  ]);
});

const FILE = `const { test, expect } = require('@playwright/test');

// A helper.
const open = (page) => page.goto('/');

test('one', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.body.click();
  });
});

test('two', { tag: '@phone' }, async ({ page }) => {
  await open(page);
});

test.describe('older film', () => {
  test.use({ locale: 'en' });

  test('three', async ({ page }) => {
    for (const n of [1, 2]) {
      await page.keyboard.press(String(n));
    }
  });
});

for (const lang of ['en', 'zh-CN']) {
  test(\`four (\${lang})\`, async ({ page }) => {
    await open(page);
  });
}
`;

test('the browser tests of a file are found by the line each starts on, with all of its text, at any indent', () => {
  const { tests, rest } = testsOf(FILE);
  assert.deepEqual(tests.map((found) => found.line), [6, 13, 20, 28]);
  assert.equal(tests[0].text, FILE.split('\n').slice(5, 11).join('\n'));
  assert.equal(tests[2].text, FILE.split('\n').slice(19, 24).join('\n'));
  assert.equal(tests[3].text, FILE.split('\n').slice(27, 30).join('\n'));
  // The rest: the code outside the tests, without blank lines and comments.
  assert.deepEqual(rest.split('\n'), [
    "const { test, expect } = require('@playwright/test');",
    "const open = (page) => page.goto('/');",
    "test.describe('older film', () => {",
    "  test.use({ locale: 'en' });",
    '});',
    "for (const lang of ['en', 'zh-CN']) {",
    '}',
  ]);
  assert.deepEqual(testsOf(''), { tests: [], rest: '' });
  // A test cut off at the end of a file runs to its end, and takes nothing with it that is not there.
  assert.deepEqual(testsOf("test('x', async () => {").tests, [{ line: 1, text: "test('x', async () => {" }]);
});

test('a browser test is repeated when it is new or reads differently, not when it only moved; a change outside the tests is named with its file', () => {
  const same = { lines: [], outside: false };
  assert.deepEqual(changedTests(FILE, FILE), same);

  // A line inside one test: that test, by the line it starts on now.
  assert.deepEqual(changedTests(FILE, FILE.replace('document.body.click();', 'document.body.focus();')), { lines: [6], outside: false });
  assert.deepEqual(changedTests(FILE, FILE.replace("{ tag: '@phone' }, ", '')), { lines: [13], outside: false });
  assert.deepEqual(changedTests(FILE, FILE.replace('[1, 2]', '[1, 2, 3]')), { lines: [20], outside: false });
  assert.deepEqual(changedTests(FILE, FILE.replace('four (', 'fourth (')), { lines: [28], outside: false });

  // A new test, with a comment and a blank line of its own: only that one, though the others moved down.
  const added = FILE.replace("test('two'", "// What a new test is for.\ntest('new', async ({ page }) => {\n  await open(page);\n});\n\ntest('two'");
  assert.deepEqual(changedTests(FILE, added), { lines: [14], outside: false });
  // A test taken out, or the tests in another order: nothing to repeat.
  assert.deepEqual(changedTests(added, FILE), same);
  const [one, two] = testsOf(FILE).tests;
  assert.deepEqual(changedTests(FILE, FILE.replace(one.text, 'ONE').replace(two.text, one.text).replace('ONE', two.text)), same);

  // Outside the tests: a helper, or the settings of a group. Comments and blank lines are no change.
  assert.deepEqual(changedTests(FILE, FILE.replace("page.goto('/')", "page.goto('/?lang=en')")), { lines: [], outside: true });
  assert.deepEqual(changedTests(FILE, FILE.replace("locale: 'en'", "locale: 'zh-CN'")), { lines: [], outside: true });
  assert.deepEqual(changedTests(FILE, FILE.replace('// A helper.', '// A helper, used by every test.\n')), same);
  // Both at once: the changed test is repeated, and the file is named for the others.
  assert.deepEqual(changedTests(FILE, FILE.replace("page.goto('/')", "page.goto('/#x')").replace('[1, 2]', '[2]')), { lines: [20], outside: true });

  // A new file: every test, and nothing is left over to name it for.
  assert.deepEqual(changedTests('', FILE), { lines: [6, 13, 20, 28], outside: false });
  // A file without tests of its own, such as the helpers: any change to its code is outside.
  assert.deepEqual(changedTests('const a = 1;\n', 'const a = 2;\n'), { lines: [], outside: true });
  assert.deepEqual(changedTests('const a = 1;\n', '// One.\nconst a = 1;\n'), same);
});

test('every browser test of the project starts and ends where before-push looks for it', () => {
  const files = readdirSync(join(ROOT, 'tests', 'e2e')).filter((name) => name.endsWith('.spec.cjs'));
  assert.ok(files.length >= 6, files.join(', '));
  let count = 0;
  for (const name of files) {
    const text = read(join('tests', 'e2e', name));
    const { tests } = testsOf(text);
    // None inside another: as many as there are lines that start one.
    assert.equal(tests.length, text.split('\n').filter((line) => /^\s*test\(/.test(line)).length, name);
    for (const found of tests) {
      const lines = found.text.split('\n');
      assert.match(lines[0], /^(\s*)test\(.*\{$/, `${name}:${found.line}`);
      assert.equal(lines.at(-1), `${/^\s*/.exec(lines[0])[0]}});`, `${name}:${found.line} ends at its own indent`);
    }
    count += tests.length;
  }
  assert.ok(count > 250, `${count} tests`);
});

test('before-push names a document or sources page changed without its other version', () => {
  assert.deepEqual(withoutOtherVersion([
    'README.md', 'README.zh-CN.md',
    'DEVELOPMENT.md',
    'research/02-frame-numbers.zh-CN.md',
    'site/sources.zh-CN.html',
    'site/index.html',
    'site/js/i18n/zh-CN.js',
    'data/README.md', 'data/README.zh-CN.md',
  ]), [
    ['DEVELOPMENT.md', 'DEVELOPMENT.zh-CN.md'],
    ['research/02-frame-numbers.zh-CN.md', 'research/02-frame-numbers.md'],
    ['site/sources.zh-CN.html', 'site/sources.html'],
  ]);
  assert.deepEqual(withoutOtherVersion([]), []);
});

test('before-push ends with what is left to do by hand: the pictures and videos to look at, the files to check, the tests it could not choose', () => {
  assert.deepEqual(leftByHand({ changed: [] }), ['- git status: nothing differs from the last commit.']);
  assert.deepEqual(leftByHand({ changed: null }), ['- git status: git could not list what changed.']);
  assert.deepEqual(leftByHand({ changed: ['site/js/app.js'] }), ['- git status: 1 file is changed or new. The snapshots, pictures and videos among them belong to the commit.']);
  // Files changed again after they were staged: a commit would take what no step ran.
  assert.deepEqual(leftByHand({ changed: ['site/js/app.js', 'tests/e2e/a.spec.cjs', 'README.md', 'README.zh-CN.md'], restaged: ['site/js/app.js', 'tests/e2e/a.spec.cjs'] }), [
    '- Changed again after `git add`, so a commit would take a version that these steps did not run. Stage again:\n    site/js/app.js, tests/e2e/a.spec.cjs',
    '- git status: 4 files are changed or new. The snapshots, pictures and videos among them belong to the commit.',
  ]);

  const lines = leftByHand({
    changed: [
      '.github/screenshot.png', '.github/demo.webm', '.github/demo-vertical.zh-CN.mp4', 'research/img/layout.svg',
      'site/img/icon.svg', 'tests/regressions/page.en.txt', 'README.md',
    ],
    outside: ['tests/e2e/helpers.cjs'],
  });
  assert.deepEqual(lines, [
    '- tests/e2e/helpers.cjs changed outside a test: tests that use that part and did not change themselves were not repeated.\n    To repeat one: npm run test:repeat -- -g "words of its name"',
    '- Look at the pictures that differ from the last commit:\n    .github/screenshot.png, research/img/layout.svg',
    '- Watch the videos that differ from the last commit:\n    .github/demo.webm, .github/demo-vertical.zh-CN.mp4',
    '- README.md is changed and its other version, README.zh-CN.md, is not.',
    '- git status: 7 files are changed or new. The snapshots, pictures and videos among them belong to the commit.',
  ]);
});

// ---- The command itself, in a project of its own
//
// What the tests above leave out: asking git, running a step, and ending the
// run. Nothing real runs here. The project has the command, a package.json
// whose steps are all one stand-in, a stand-in for the license tool on the
// PATH, two documents and a file of browser tests. Its git leaves out this
// computer's settings and the git variables the tests may run with, which
// would make it work on another repository.

const A_SPEC = `const { test } = require('@playwright/test');

test('one', async ({ page }) => {
  await page.goto('/');
});

test('two', async ({ page }) => {
  await page.goto('/#two');
});
`;

// The license tool's stand-in is a shell script.
const noPlayground = process.platform === 'win32' ? 'needs a shell script on the PATH' : spawnSync('git', ['--version']).error ? 'needs git' : false;

/** The project, with `run(options, environment)`: how the command ended, what it printed, and the steps it ran with what each was given. */
function playground() {
  const root = mkdtempSync(join(tmpdir(), 'dx-before-push-'));
  const dir = join(root, 'project');
  const write = (file, text) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  for (const file of ['scripts/before-push.mjs', 'scripts/lib/main.mjs']) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    cpSync(join(ROOT, file), join(dir, file));
  }
  // A step notes its name and what it was given, outside the project, and ends as the environment tells it.
  write('step.mjs', [
    "import { appendFileSync } from 'node:fs';",
    'const [name, ...given] = process.argv.slice(2);',
    "appendFileSync(new URL('../ran.txt', import.meta.url), `${[name, ...given].join(' ')}\\n`);",
    "if (process.env.STEP_STOPPED === name) process.kill(process.pid, 'SIGKILL');",
    'process.exit(process.env.STEP_FAILS === name ? 1 : 0);',
    '',
  ].join('\n'));
  write('package.json', `${JSON.stringify({ scripts: Object.fromEntries(STEPS.filter((step) => step.script).map((step) => [step.script, `node step.mjs ${step.script}`])) })}\n`);
  write('README.md', '# A project\n');
  write('README.zh-CN.md', '# 一个项目\n');
  write('tests/e2e/a.spec.cjs', A_SPEC);
  const quoted = (path) => `'${path.replace(/'/g, "'\\''")}'`;
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'bin', 'reuse'), `#!/bin/sh\nexec ${quoted(process.execPath)} ${quoted(join(dir, 'step.mjs'))} licenses "$@"\n`);
  chmodSync(join(root, 'bin', 'reuse'), 0o755);
  mkdirSync(join(root, 'empty'));
  writeFileSync(join(root, 'gitconfig'), '');
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
    NODE_TEST_CONTEXT: undefined, // as from a shell, not as a test file of this run
    GIT_CONFIG_GLOBAL: join(root, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CEILING_DIRECTORIES: root,
    PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH}`,
  };
  const git = (...args) => {
    const done = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(done.status, 0, `git ${args.join(' ')}: ${done.stderr}`);
  };
  // Started from another folder than the project's: the steps still run in the project.
  const run = (options = [], more = {}) => {
    rmSync(join(root, 'ran.txt'), { force: true });
    const done = spawnSync(process.execPath, [join(dir, 'scripts', 'before-push.mjs'), ...options], { cwd: root, encoding: 'utf8', env: { ...env, ...more } });
    const ran = existsSync(join(root, 'ran.txt')) ? readFileSync(join(root, 'ran.txt'), 'utf8').trim().split('\n') : [];
    // The summary: "passed     unit tests (0 s)" as "unit tests: passed".
    const steps = [...done.stdout.matchAll(/^(passed|failed|not needed|not run) +(.+?)(?: \(\d+ s\)|: .*)?$/gm)].map(([, status, name]) => `${name}: ${status}`);
    return { status: done.status, stdout: done.stdout, stderr: done.stderr, ran, steps };
  };
  return { root, dir, write, git, run, remove: () => rmSync(root, { recursive: true, force: true }) };
}

const EVERY_STEP = ['test', 'check:types', 'check:styles', 'licenses lint', 'check:regressions', 'test:e2e', 'test:mutants', 'media'];

test('before-push itself runs every step in the project’s folder and ends with status 0; after a step that failed or was stopped it ends with status 1', { skip: noPlayground }, () => {
  const { git, run, remove } = playground();
  try {
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'start');

    // Nothing changed: every step but the repeat, each run where its files are, and the run passes.
    const clean = run();
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    assert.deepEqual(clean.ran, EVERY_STEP);
    assert.deepEqual(clean.steps, STEPS.map((step) => `${step.name}: ${step.script === 'test:repeat' ? 'not needed' : 'passed'}`));
    assert.match(clean.stdout, /^not needed new and changed browser tests, many times over: no browser test is new or changed$/m);
    assert.match(clean.stdout, /^- git status: nothing differs from the last commit\.$/m);
    assert.match(clean.stdout, /\nEvery step passed\.\n$/);

    // A step fails: the rest is not run, and the run does not pass.
    const failed = run([], { STEP_FAILS: 'check:styles' });
    assert.equal(failed.status, 1);
    assert.deepEqual(failed.ran, ['test', 'check:types', 'check:styles']);
    assert.deepEqual(failed.steps.slice(0, 4), ['unit tests: passed', 'types: passed', 'styles: failed', 'licenses: not run']);
    assert.match(failed.stdout, /\nNot ready to push\. Failed: styles\. Not run: licenses; the page against its snapshots; browser tests on all three devices; new and changed browser tests, many times over; mutants; diagrams, screenshots and videos\.\n$/);
    assert.doesNotMatch(failed.stdout, /Every step passed/);

    // With --keep-going the rest runs all the same, and the run still does not pass.
    const kept = run(['--keep-going'], { STEP_FAILS: 'check:styles' });
    assert.equal(kept.status, 1);
    assert.deepEqual(kept.ran, EVERY_STEP);
    assert.match(kept.stdout, /\nNot ready to push\. Failed: styles\.\n$/);

    // A step stopped from outside has no status of its own: it has failed.
    const stopped = run([], { STEP_STOPPED: 'check:types' });
    assert.equal(stopped.status, 1);
    assert.deepEqual(stopped.steps.slice(0, 3), ['unit tests: passed', 'types: failed', 'styles: not run']);

    // --videos: the media step records the videos in any case.
    const videos = run(['--videos']);
    assert.equal(videos.status, 0, videos.stdout + videos.stderr);
    assert.deepEqual(videos.ran, [...EVERY_STEP.slice(0, -1), 'media --force']);
  } finally {
    remove();
  }
});

test('before-push itself repeats the browser tests that are new or changed since the last push, committed or not, and counts the files that git status lists', { skip: noPlayground }, () => {
  const { root, git, run, write, remove } = playground();
  try {
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'start');
    const repeated = (done) => done.ran.filter((step) => step.startsWith('test:repeat'));

    // A test changed and not committed: that test, by its file and line.
    write('tests/e2e/a.spec.cjs', A_SPEC.replace('/#two', '/#2'));
    const changed = run();
    assert.equal(changed.status, 0, changed.stdout + changed.stderr);
    assert.deepEqual(repeated(changed), ['test:repeat tests/e2e/a.spec.cjs:7']);
    assert.match(changed.stdout, /^- git status: 1 file is changed or new\./m);

    // A new file of tests that git does not know yet: its tests too.
    write('tests/e2e/b.spec.cjs', A_SPEC.replace("test('two'", "test('three'"));
    const added = run();
    assert.deepEqual(repeated(added), ['test:repeat tests/e2e/a.spec.cjs:7 tests/e2e/b.spec.cjs:3 tests/e2e/b.spec.cjs:7']);
    assert.match(added.stdout, /^- git status: 2 files are changed or new\./m);

    // Committed, and not pushed: the same tests, compared with what the branch has where it is pushed to.
    git('init', '-q', '--bare', join(root, 'pushed.git'));
    git('remote', 'add', 'origin', join(root, 'pushed.git'));
    git('push', '-q', '-u', 'origin', 'HEAD');
    git('add', '.');
    git('commit', '-qm', 'tests');
    const committed = run();
    assert.deepEqual(repeated(committed), repeated(added));
    assert.match(committed.stdout, /^- git status: nothing differs from the last commit\.$/m);

    // A file renamed: one file, under its new name, and not its old name beside it.
    git('mv', 'README.md', 'GUIDE.md');
    const renamed = run();
    assert.match(renamed.stdout, /^- GUIDE\.md is changed and its other version, GUIDE\.zh-CN\.md, is not\.$/m);
    assert.match(renamed.stdout, /^- git status: 1 file is changed or new\./m);
    assert.doesNotMatch(renamed.stdout, /Changed again after/);

    // Staged, then changed again: named, since a commit would take the staged version, which no step ran.
    write('tests/e2e/a.spec.cjs', A_SPEC.replace('/#two', '/#3'));
    git('add', 'tests/e2e/a.spec.cjs');
    write('tests/e2e/a.spec.cjs', A_SPEC.replace('/#two', '/#2'));
    const restaged = run();
    assert.match(restaged.stdout, /^- Changed again after `git add`, so a commit would take a version that these steps did not run\. Stage again:\n {4}tests\/e2e\/a\.spec\.cjs$/m);
    assert.match(restaged.stdout, /^- git status: 2 files are changed or new\./m);
    assert.doesNotMatch(restaged.stdout, /The strip changed/);

    // A part with a step by hand, changed since the last push: named while it is not pushed, committed or not.
    write('site/js/ui-strip.js', '// the strip\n');
    assert.match(run().stdout, /^- The strip changed: measure the cost of moving the mouse across the cells, at pixel ratio 1 and at 2\.$/m);
    git('add', '.');
    git('commit', '-qm', 'the strip');
    assert.match(run().stdout, /^- The strip changed: /m);
    git('push', '-q');
    assert.doesNotMatch(run().stdout, /The strip changed/);
  } finally {
    remove();
  }
});

test('before-push itself, where git and the license tool are not installed, says so: the license step has failed, and no browser test is called unchanged', { skip: noPlayground }, () => {
  const { root, run, remove } = playground();
  try {
    const bare = run(['--keep-going'], { PATH: join(root, 'empty') });
    assert.equal(bare.status, 1);
    assert.deepEqual(bare.ran, EVERY_STEP.filter((step) => step !== 'licenses lint'));
    assert.match(bare.stderr, /^The REUSE tool was not found\. Install it once: pipx install reuse$/m);
    assert.deepEqual(bare.steps.filter((step) => !step.endsWith(': passed')), ['licenses: failed', 'new and changed browser tests, many times over: not needed']);
    assert.match(bare.stdout, /^not needed new and changed browser tests, many times over: git could not tell which browser tests changed$/m);
    assert.match(bare.stdout, /^- git status: git could not list what changed\.$/m);
    assert.match(bare.stdout, /\nNot ready to push\. Failed: licenses\.\n$/);
  } finally {
    remove();
  }
});

// In the project of its own too: were the option ever let through, this test would start stand-ins, not the project's
// own steps (every browser test, the mutants, the pictures) from inside `npm test`.
test('before-push itself runs nothing when given an option it does not know', { skip: noPlayground }, () => {
  const { run, remove } = playground();
  try {
    const refused = run(['--keep-going', '--force']);
    assert.equal(refused.status, 1);
    assert.equal(refused.stdout, '');
    assert.equal(refused.stderr, 'Unknown option --force: the options are --keep-going and --videos.\n');
    assert.deepEqual(refused.ran, []);
  } finally {
    remove();
  }
});
