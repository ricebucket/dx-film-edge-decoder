// The custom films, supplied to this tool: in the result, in Find a film,
// in the cassette lookup and in the address. The test server
// gives the page no custom films (playwright.config.cjs); a test that needs
// some brings the tests' own (useCustomFilms), so that a film added to
// data/custom/films.csv cannot fail one.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test, expect } = require('@playwright/test');
const { watchConsole, useCustomFilms } = require('./helpers.cjs');

let checkConsole;
test.beforeEach(({ page }) => {
  checkConsole = watchConsole(page);
});
test.afterEach(() => checkConsole());

const films = (page) => page.locator('#result .matches > li');
/** The lines of fine print under the result's heading. */
const notes = (page) => page.locator('#result .result__main > .fineprint');

test('custom films come first in a result, marked C, ahead of the registry’s film and the database’s rows', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/?dx=79-15/23');
  // Both custom films name the code, as the registry's films would.
  await expect(page.locator('#result-title')).toHaveText('Custom Pan 400 / Custom Pan 400 Bulk');
  await expect(films(page).locator('.match__name').nth(0)).toHaveText('Custom Pan 400');
  await expect(films(page).locator('.match__name').nth(1)).toHaveText('Custom Pan 400 Bulk');
  await expect(films(page).locator('.match__name').nth(2)).toHaveText('KODAK Professional BW400CN Film');
  const tags = await films(page).locator('.source-tag').allTextContents();
  expect(tags.slice(0, 3)).toEqual(['C', 'C', 'I3A']);
  expect(tags.length).toBeGreaterThan(3);
  expect(new Set(tags.slice(3))).toEqual(new Set(['BFD']));
  // The mark: one letter, whose tip says what it stands for, in a box as wide as the other marks' three letters.
  const mark = films(page).first().locator('.source-tag');
  await expect(mark).toHaveAttribute('title', 'Custom addition, supplied to this tool');
  await expect(mark).toHaveClass('source-tag source-tag--custom');
  await expect(films(page).first()).toHaveClass('match match--custom');
  const widths = await films(page).locator('.source-tag').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
  expect(new Set(widths).size).toBe(1);
  // Its facts read as a database row's, without the database's certainty.
  const first = films(page).first();
  await expect(first.locator('.pill')).toHaveText('on the market');
  await expect(first.locator('.match__facts')).toHaveText('Made by Custom Works, 2021 to today, Nowhere, sold by Custom Shop.');
  await expect(first.locator('.match__original')).toHaveText('Notes: hand-coated, in small batches');
  await expect(first.locator('.certainty')).toHaveCount(0);
  // Two lines of the file that differ only by cassette number are one film.
  await expect(first.locator('.match__cassette')).toHaveText('Cassette numbers 012794, 012793');
  await expect(films(page).nth(1).locator('.match__cassette')).toHaveText('Cassette number 512795');
  // No line of fine print under the heading; the database's link and note stay, for its rows.
  await expect(notes(page)).toHaveCount(0);
  await expect(page.locator('#result .source-block__link a')).toContainText('Look up DX 79-15 on The Big Film Database');
  await expect(page.locator('#result .source-block > .fineprint')).toHaveText('The site has pictures of the films. Community-maintained.');
});

test('where no other source has a film, the custom films name the code, no line says where the name comes from, and nothing speaks of the database', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/?dx=126-3/1');
  await expect(page.locator('#result-title')).toHaveText('Custom Chrome 64 / 自定义彩色 200');
  // Under the heading, whose Part 1 it is and no more: each film's mark says where its name comes from.
  await expect(page.locator('#result .result__main > p')).toHaveText(['Part 1 = 126 was not assigned to any manufacturer in the 2008 registry.']);
  await expect(notes(page)).toHaveCount(0);
  await expect(films(page).locator('.match__name')).toHaveText(['Custom Chrome 64', '自定义彩色 200']);
  await expect(films(page).locator('.source-tag')).toHaveText(['C', 'C']);
  // A film no longer made, with the years it was.
  await expect(films(page).first().locator('.pill')).toHaveText('discontinued');
  await expect(films(page).first().locator('.pill')).toHaveClass('pill pill--gone');
  await expect(films(page).first().locator('.match__facts')).toHaveText('Made by Custom Works, 1990 to 1995.');
  // A line of the file with a name and a DX number alone.
  await expect(films(page).nth(1).locator('span:not(.match__title, .match__name, .visually-hidden, .row-dot)')).toHaveCount(0);
  await expect(page.locator('#result .source-block__link')).toHaveCount(0);
  await expect(page.locator('#result .source-block .fineprint')).toHaveCount(0);
  await expect(page.locator('#result')).not.toContainText('Community-maintained');
  await expect(page.locator('#result')).not.toContainText('Not found in any source');
});

test('beside database rows alone, the name is the custom film’s, and no line says where it comes from; its DX number can come from its cassette number', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/?dx=12-13/1');
  await expect(page.locator('#result-title')).toHaveText('Custom Color 100');
  await expect(page.locator('#result .result__main > p')).toHaveText(['Part 1 = 12 is assigned to FUJIFILM Corporation.']);
  await expect(notes(page)).toHaveCount(0);
  await expect(films(page).first().locator('.match__name')).toHaveText('Custom Color 100');
  // The file gives this film a cassette number alone: its middle four digits are DX 12-13.
  await expect(films(page).first().locator('.match__cassette')).toHaveText('Cassette number 102054');
  const tags = await films(page).locator('.source-tag').allTextContents();
  expect(tags[0]).toBe('C');
  expect(new Set(tags.slice(1))).toEqual(new Set(['BFD']));
  await expect(page.locator('#result .source-block__link a')).toContainText('Look up DX 12-13 on The Big Film Database');
});

test('a test that brings no custom films sees none, whatever the repository holds: the page is as the other sources make it', async ({ page }) => {
  await page.goto('/?dx=79-15/23');
  await expect(page.locator('#result-title')).toHaveText('KODAK Professional BW400CN Film');
  await expect(page.locator('.source-tag--custom')).toHaveCount(0);
  expect(await page.evaluate(() => window.DX.customData.rows.length)).toBe(0);
  // Where the database alone has films, its first row names the code, and no line under the heading says where the name comes from.
  await page.goto('/?dx=12-13/1');
  await expect(page.locator('#result-title')).toHaveText('Fujicolor Super HGV100 Asia');
  await expect(page.locator('#result .result__main > p')).toHaveText(['Part 1 = 12 is assigned to FUJIFILM Corporation.']);
  await expect(notes(page)).toHaveCount(0);
  await expect(films(page).first().locator('.source-tag')).toHaveText('BFD');
  await page.goto('/?dx=126-3/1');
  await expect(page.locator('#result-title')).toHaveText('Unregistered DX number');
  await expect(notes(page)).toHaveText(['Not found in any source.']);
  // An address that names a custom film picks nothing then.
  await page.goto('/?dx=79-15/23&film=c-1');
  await expect(page.locator('#result-title')).toHaveText('KODAK Professional BW400CN Film');
  await expect(page).toHaveURL(/\?dx=79-15\/23&lang=en$/);
});

test('the repository’s own custom films load in the page, however many they are, and each is found', async ({ page }) => {
  const file = readFileSync(join(__dirname, '..', '..', 'site', 'js', 'dx-data-custom.js'), 'utf8');
  await page.route('**/js/dx-data-custom.js', (route) => route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: file }));
  await page.goto('/');
  // The page has started: the code list is built last.
  await expect(page.locator('#reference-ui .assign-table')).toBeVisible();
  const count = await page.evaluate(() => window.DX.customData.rows.length);
  // As many as the file has when Node loads it: its text is not taken apart here, whatever a cell holds.
  expect(count).toBe(require('../../site/js/dx-data-custom.js').rows.length);
  const lost = await page.evaluate(() => {
    const { createLookup, data, communityData, index, customData } = window.DX;
    const lookup = createLookup(data, communityData, index, customData);
    const found = (e) => lookup.byId(e.id) === e && lookup.byDx(e.part1, e.part2).custom.includes(e) && lookup.search(e.name).some((hit) => hit.entry === e);
    return lookup.custom.filter((e) => !found(e)).map((e) => e.id);
  });
  expect(lost).toEqual([]);
});

test('Find a film finds custom films by their words, first among the films that match as well, each film once', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/');
  const items = page.locator('.finder__item');
  await page.locator('#finder-q').fill('custom');
  await expect(page.locator('#finder-help')).toHaveText('4 films found.');
  await expect(items.locator('.match__name')).toHaveText(['Custom Chrome 64', 'Custom Color 100', 'Custom Pan 400', 'Custom Pan 400 Bulk']);
  await expect(items.locator('.source-tag')).toHaveText(['C', 'C', 'C', 'C']);
  await expect(items.locator('.match__dx')).toHaveText(['DX 126-3', 'DX 12-13', 'DX 79-15', 'DX 79-15']);
  // The two lines that differ only by cassette number are one result, with both numbers.
  await expect(items.nth(2).locator('.match__cassette')).toHaveText('Cassette numbers 012794, 012793');
  // A name in another script, typed as it is written.
  await page.locator('#finder-q').fill('自定义');
  await expect(page.locator('#finder-help')).toHaveText('1 film found.');
  await expect(items.locator('.match__name')).toHaveText(['自定义彩色 200']);
  // By its maker and its note, as a database row is found.
  await page.locator('#finder-q').fill('hand-coated');
  await expect(items.locator('.match__name')).toHaveText(['Custom Pan 400']);
  // "pan 400" is two whole words of many names: the custom films lead them.
  await page.locator('#finder-q').fill('pan 400');
  await expect(items.nth(2)).toBeVisible();
  const tags = await items.locator('.source-tag').allTextContents();
  expect(tags.slice(0, 3).map((tag) => tag === 'C')).toEqual([true, true, false]);
  await expect(items.nth(0).locator('.match__name')).toHaveText('Custom Pan 400');
  await expect(items.nth(1).locator('.match__name')).toHaveText('Custom Pan 400 Bulk');
});

test('a custom film’s "Show barcode" puts its code on the strip with the film picked, by its lines’ record IDs in the address', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/');
  await page.locator('#finder-q').fill('custom pan');
  const items = page.locator('.finder__item');
  await expect(items.locator('.match__name')).toHaveText(['Custom Pan 400', 'Custom Pan 400 Bulk']);
  await items.nth(1).getByRole('button', { name: 'Show barcode of Custom Pan 400 Bulk', exact: true }).click();
  // The film picked names the code alone, and comes first; the other custom film follows.
  await expect(page.locator('#result-title')).toHaveText('Custom Pan 400 Bulk');
  await expect(films(page).locator('.match__name').nth(0)).toHaveText('Custom Pan 400 Bulk');
  await expect(films(page).locator('.match__name').nth(1)).toHaveText('Custom Pan 400');
  await expect(page).toHaveURL(/\?dx=79-15\/1&film=c-3&lang=en$/);
  await expect(page.locator('#source')).toContainText('Custom Pan 400 Bulk');
  // The address opens the same page again.
  await page.reload();
  await expect(page.locator('#result-title')).toHaveText('Custom Pan 400 Bulk');
  // A film of two lines is picked by both.
  await page.locator('#finder-q').fill('custom pan');
  await items.nth(0).getByRole('button', { name: 'Show barcode of Custom Pan 400', exact: true }).click();
  await expect(page.locator('#result-title')).toHaveText('Custom Pan 400');
  await expect(page).toHaveURL(/\?dx=79-15\/1&film=c-1,c-2&lang=en$/);
});

test('an address picks a custom film by its record ID, and one of another DX number picks nothing', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/?dx=79-15/23&film=c-3');
  await expect(page.locator('#result-title')).toHaveText('Custom Pan 400 Bulk');
  await expect(films(page).locator('.match__name').first()).toHaveText('Custom Pan 400 Bulk');
  await expect(page).toHaveURL(/\?dx=79-15\/23&film=c-3&lang=en$/);
  // c-5 is a film of DX 126-3, and c-9 no film at all.
  for (const id of ['c-5', 'c-9', 'c-03']) {
    await page.goto(`/?dx=79-15/23&film=${id}`);
    await expect(page.locator('#result-title')).toHaveText('Custom Pan 400 / Custom Pan 400 Bulk');
    await expect(page).toHaveURL(/\?dx=79-15\/23&lang=en$/);
  }
  // Beside a registry film picked, the custom films follow it.
  await page.goto('/?dx=79-15/23&film=i3a-141');
  await expect(page.locator('#result-title')).toHaveText('KODAK Professional BW400CN Film');
  await expect(films(page).locator('.source-tag').nth(0)).toHaveText('I3A');
  await expect(films(page).locator('.source-tag').nth(1)).toHaveText('C');
});

test('the cassette lookup lists a custom film by its own cassette number, and one without a cassette number for its DX number', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/');
  const lookUp = async (digits) => {
    await page.locator('#cassette-code').fill(digits);
    await page.locator('#cassette-code').press('Enter');
    await expect(page.locator('.cassette__result .readout__value').first()).toHaveText(digits[0]);
  };
  const first = page.locator('.cassette__result .source-block:not(.source-block--more) .matches > li');
  const folded = page.locator('.cassette__result .source-block--more');
  // Its own number: the film first, ahead of the registry's, the number marked whole.
  await lookUp('012794');
  await expect(first.locator('.match__name').nth(0)).toHaveText('Custom Pan 400');
  await expect(first.locator('.source-tag').nth(0)).toHaveText('C');
  await expect(first.locator('.source-tag').nth(1)).toHaveText('I3A');
  await expect(first.nth(0).locator('.pill--near')).toHaveCount(0);
  await expect(first.nth(0).locator('mark.shared')).toHaveText('012794');
  await expect(first.nth(0).locator('.match__cassette')).toHaveText('Cassette numbers 012794, 012793');
  // The other custom film has only the middle four digits: with the films that share them, under their fold.
  await expect(first.locator('.match__name').filter({ hasText: 'Custom Pan 400 Bulk' })).toHaveCount(0);
  await folded.locator('summary').click();
  await expect(folded.locator('.match__name').first()).toHaveText('Custom Pan 400 Bulk');
  await expect(folded.locator('.source-tag').first()).toHaveText('C');
  // Another length of the same film: a fuzzy match, after the registry's film, which matches the DX number exactly.
  await lookUp('012795');
  await expect(first.locator('.source-tag').nth(0)).toHaveText('I3A');
  await expect(first.locator('.match__name').nth(1)).toHaveText('Custom Pan 400');
  await expect(first.nth(1).locator('.pill--near')).toHaveText('Fuzzy match');
  // Films without a cassette number are listed for their DX number, as the registry's are: first, and no fuzzy match.
  await lookUp('020194');
  await expect(first.locator('.match__name')).toHaveText(['Custom Chrome 64', '自定义彩色 200']);
  await expect(first.locator('.pill--near')).toHaveCount(0);
  await expect(page.locator('.cassette__result')).not.toContainText('Not found in any source');
  await expect(page.locator('.cassette__result .source-block__link')).toHaveCount(0);
  // From there to the strip, with the film picked.
  await first.nth(0).getByRole('button', { name: 'Show barcode of Custom Chrome 64', exact: true }).click();
  await expect(page.locator('#result-title')).toHaveText('Custom Chrome 64');
  await expect(page).toHaveURL(/\?dx=126-3\/1&film=c-6&lang=en$/);
});

test('in Chinese the mark is C too, with its tip and its sentence in Chinese', async ({ page }) => {
  await useCustomFilms(page);
  await page.goto('/?dx=126-3/1&lang=zh-CN');
  const mark = films(page).first().locator('.source-tag');
  await expect(mark).toHaveText('C');
  await expect(mark).toHaveAttribute('title', '提供给本工具的自定义胶片');
  await expect(notes(page)).toHaveCount(0);
  await expect(page.locator('#result-title')).toHaveText('Custom Chrome 64 / 自定义彩色 200');
  const sentence = page.locator('p', { hasText: '列表中的每种胶片都标有来源' });
  await expect(sentence).toContainText('C 是提供给本工具的自定义胶片。');
  await expect(sentence.locator('strong')).toHaveText(['I3A', 'BFD', 'C']);
  // In English, the sentence after the other sources'.
  await page.goto('/?dx=126-3/1');
  await expect(films(page).first().locator('.source-tag')).toHaveAttribute('title', 'Custom addition, supplied to this tool');
  const english = page.locator('p', { hasText: 'Each film in a list is marked with its source.' });
  await expect(english).toContainText('rebranded films. C is a custom addition, supplied to this tool.');
  await expect(english.locator('strong')).toHaveText(['I3A', 'BFD', 'C']);
});

test('a custom film with the very facts of a database row stays a film of its own in a list', async ({ page }) => {
  await page.goto('/');
  const listed = await page.evaluate(() => {
    const { ui, createLookup, data, communityData, index, customData } = window.DX;
    const [row] = createLookup(data, communityData, index, customData).byDx(79, 15).community;
    const twin = Object.assign({}, row, { id: 'c-1', source: 'custom', record: 1 });
    return ui.collate([{ e: twin, related: false }, { e: row, related: false }, { e: Object.assign({}, twin, { id: 'c-2', full: '912794' }), related: false }])
      .map(({ film, source }) => `${source}: ${film.ids.join(' ')}`);
  });
  expect(listed[0]).toBe('custom: c-1 c-2');
  expect(listed[1]).toMatch(/^community: bfd-\d+$/);
  expect(listed).toHaveLength(2);
});
