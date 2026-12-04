const { test, expect } = require('@playwright/test');
const { watchConsole, useCustomFilms, dataCell, setCells, sideOverflow } = require('./helpers.cjs');

let checkConsole;
test.beforeEach(async ({ page }) => {
  checkConsole = watchConsole(page);
  await page.goto('/');
});
test.afterEach(() => checkConsole());

test('search finds a film and shows its barcode on the strip', async ({ page }) => {
  await page.locator('#finder-q').fill('hp5 plus');
  const first = page.locator('.finder__item').first();
  await expect(first.locator('.match__name')).toHaveText('HP5 PLUS');
  await expect(first).toContainText('DX 109-9');
  await page.locator('#finder-frame').fill('12A');
  // Named for screen readers with its film.
  await first.getByRole('button', { name: 'Show barcode of HP5 PLUS', exact: true }).click();
  await expect(page.locator('#result-title')).toHaveText('HP5 PLUS');
  await expect(page.locator('.readout__value--edge')).toHaveText('12A');
  await expect(page.locator('#lighttable')).toBeInViewport();
});

test('the frame field of the search rejects labels it cannot read', async ({ page }) => {
  await page.locator('#finder-q').fill('hp5 plus');
  const show = page.locator('.finder__item').first().getByRole('button', { name: 'Show barcode' });
  // Printed numbers end at 60A: 61 to 63 are printed XX, X and 00.
  for (const frame of ['62', '64']) {
    await page.locator('#finder-frame').fill(frame);
    await show.click();
    await expect(page.locator('#finder-frame-help')).toContainText('Write the frame as printed, e.g. 23, 23A, X, 00.');
  }
  await expect(page.locator('#finder-frame')).toBeFocused();
  await expect(page.locator('#result-title')).not.toHaveText('HP5 PLUS');
  await page.locator('#finder-frame').fill('');
  await expect(page.locator('#finder-frame-help')).toHaveText('as printed, e.g. 12 or 12A');
  await show.click();
  await expect(page.locator('#result-title')).toHaveText('HP5 PLUS');
  await expect(page.locator('.readout__value--edge')).toHaveText('1');
});

test('search results without a usable DX number say why, in the row', async ({ page }) => {
  await page.locator('#finder-q').fill('neopan 400ug');
  const neopan = page.locator('.finder__item').first();
  await expect(neopan.getByRole('button', { name: 'No full code' })).toBeDisabled();
  // The number recorded is on the row's own line, and not said again in the reason.
  await expect(neopan.locator('.match__recorded')).toHaveText('Recorded DX number: 0000');
  await expect(neopan.locator('.match__why')).toHaveText('No maker held Part 1 = 0 in 2008.');
  await expect(neopan.locator('.match__dx')).toHaveCount(0);
  await expect(neopan.locator('.match__cassette')).toHaveCount(0); // no cassette number either
  await expect(neopan.locator('.match__recorded')).toHaveText('Recorded DX number: 0000');
  await page.locator('#finder-q').fill('cinestill 800t');
  const cine = page.locator('.finder__item').first();
  await expect(cine.locator('.match__why')).toHaveText('This cassette number is outside the range a film edge code can hold.');
  await expect(cine.locator('.match__cassette')).toHaveText('Cassette number 753914');
  await expect(cine.locator('.match__recorded')).toHaveText('Recorded DX number: 5391');
  // The registry's own augmented cassette numbers, as its rows.
  await page.locator('#finder-q').fill('jean coutu 100');
  const coutu = page.locator('.finder__item').first();
  await expect(coutu.locator('.match__name')).toHaveText('KODAK Gold 100 Film for Jean Coutu Pharmacies in Canada');
  await expect(coutu.locator('.source-tag')).toHaveText('I3A');
  await expect(coutu.locator('.match__cassette')).toHaveText('Cassette number 832973');
  // Its own line says why it has no code to show, so no other line repeats it.
  await expect(coutu.locator('.match__facts')).toHaveText(['Kodak’s “augmented” cassette number (ISO 1007, Annex A.4), outside the normal DX range.', 'Eastman Kodak Company.']);
  await expect(coutu.locator('.match__why')).toHaveCount(0);
  await expect(coutu.getByRole('button', { name: 'No full code' })).toBeDisabled();
  // A number recorded without a cassette number is not called one.
  await page.locator('#finder-q').fill('klick extra definition');
  const klick = page.locator('.finder__item').first();
  await expect(klick.locator('.match__why')).toHaveText('No film edge code can hold this number.');
  await expect(klick.locator('.match__dx')).toHaveCount(0);
  await expect(klick.locator('.match__recorded')).toHaveText('Recorded DX number: 3784');
  // The cassette helper lists it without a button, and so without a why: only Find a film says it.
  await page.locator('#cassette-code').fill('037840');
  await page.getByRole('button', { name: 'Look up' }).click();
  const listed = page.locator('.cassette__result .match', { hasText: 'Klick Extra Definition' });
  await expect(listed.locator('.match__recorded')).toHaveText('Recorded DX number: 3784');
  await expect(listed.locator('.match__why')).toHaveCount(0);
  await expect(listed.getByRole('button')).toHaveCount(0);
});

test('a cassette number finds the film recorded with it, as recorded, and its edge barcode is the one its row records', async ({ page }) => {
  // Harman Phoenix II: cassette 017765 (1776 = 16 × 111), recorded as 105-3, which its notes say its edge carries.
  await page.locator('#cassette-code').fill('017765');
  await page.getByRole('button', { name: 'Look up' }).click();
  const out = page.locator('.cassette__result');
  const row = out.locator('.match', { hasText: 'Harman Phoenix II' });
  await expect(row.locator('.match__dx')).toHaveText('DX 105-3');
  await expect(row.locator('.pill--near')).toHaveCount(0); // exactly this number, marked whole
  await expect(row.locator('.match__cassette mark')).toHaveText('017765');
  // Find a film finds it by name, and draws it as the cassette helper does: the same row, word for word.
  await page.locator('#finder-q').fill('harman phoenix');
  const item = page.locator('.finder__item', { hasText: 'Harman Phoenix II' });
  await expect(item.locator('.match__dx')).toHaveText('DX 105-3');
  expect(await item.locator('.match__body').innerText()).toBe(await row.locator('.match__body').innerText());
  // The edge barcode is the one the film's row records, not what the digits give (111-0).
  await expect(out.getByRole('link', { name: /on The Big Film Database/ })).toHaveAttribute('href', /dx_number=105-3$/);
  // Its own button shows it, as recorded.
  await row.getByRole('button', { name: 'Show barcode of Harman Phoenix II ISO 200', exact: true }).click();
  await expect(page.locator('#result .readout__value').first()).toHaveText('105-3');
  await expect(page.locator('#result-title')).toHaveText('Harman Phoenix II ISO 200');
});

test('the cassette helper shows the rows for a number as recorded, each with its DX number, and the edge barcode they record', async ({ page }) => {
  const lookUp = async (code) => {
    await page.locator('#cassette-code').fill(code);
    await page.getByRole('button', { name: 'Look up' }).click();
  };
  const out = page.locator('.cassette__result');
  const row = (name) => out.locator('div.source-block .match', { hasText: name });
  // 001742 is REALA 100 Gen 1, which the database records as DX 10-12, while
  // the number gives 10-14: REALA 100 Gen 2's, whose 001744 differs only by
  // the roll length, and comes after it as only related.
  await lookUp('001742');
  await expect(out.locator('.readout__value').nth(1)).toHaveText('10-14');
  await expect(row('REALA 100 Gen 1').locator('.match__dx')).toHaveText('DX 10-12');
  await expect(row('REALA 100 Gen 1').locator('.pill--near')).toHaveCount(0);
  await expect(row('REALA 100 Gen 2').locator('.pill--near')).toHaveText('Fuzzy match');
  await expect(row('REALA 100 Gen 2').locator('mark')).toHaveText('0174');
  // Each row's button is named for screen readers with its film: after it, the result is headed by the registry's.
  await expect(row('REALA 100 Gen 1').getByRole('button')).toHaveAccessibleName('Show barcode of FUJICOLOR REALA 100 Gen 1');
  await expect(out).not.toContainText('also gives DX');
  await expect(out).not.toContainText('edge code as DX');
  // Its edge barcode is the one it is recorded with.
  await expect(out.getByRole('link', { name: /on The Big Film Database/ })).toHaveAttribute('href', /dx_number=10-12$/);
  await row('REALA 100 Gen 1').getByRole('button').click();
  await expect(page.locator('#result .readout__value').first()).toHaveText('10-12');
  // Black's Astral 200: 701310 gives 8-3 (FUJICOLOR SUPERIA 200), its entry says 81-14.
  await lookUp('701310');
  await expect(out).toContainText('FUJICOLOR SUPERIA 200');
  await expect(row('Black').locator('.match__dx')).toHaveText('DX 81-14');
  // 114064 belongs to two films: one recorded as 87-14, as the number gives,
  // one as 103-14. Each row has its own button, for its own film.
  await lookUp('114064');
  await expect(out.locator('div.source-block .match__dx')).toHaveText(['DX 87-14', 'DX 103-14']);
  await expect(out.getByRole('button', { name: /^Show barcode of / })).toHaveCount(2);
  await expect(out.locator('.result__actions')).toHaveCount(0);
  // 333098 (Power Geek) gives no DX number, and its entry records 39-1: both as they are.
  await lookUp('333098');
  await expect(out).toContainText('3309 = 16 × 206 + 13: an augmented number');
  await expect(out).toContainText('a maker adds 128, 256 or 384');
  await row('Power Geek').getByRole('button').click();
  await expect(page.locator('#result .readout__value').first()).toHaveText('39-1');
});

test('under a DX number, the rows whose cassette number gives it but that record another come last, marked, with the digits they share', async ({ page }) => {
  // 114064 and 014061 give 87-14 (1406), and record 103-14 and 75-6.
  await page.goto('/?dx=87-14');
  await expect(page.locator('#result-title')).toHaveText('Lomography Color Print Film ISO 800');
  const rows = page.locator('#result .match--community');
  await expect(rows).toHaveCount(3);
  await expect(rows.first().locator('.pill--near')).toHaveCount(0);
  const related = rows.filter({ has: page.locator('.pill--near') });
  await expect(related.locator('.pill--near')).toHaveText(['Fuzzy match', 'Fuzzy match']);
  await expect(related.locator('.match__dx')).toHaveText(['DX 103-14', 'DX 75-6']);
  await expect(related.locator('mark')).toHaveText(['1406', '1406']);
  // Where no row records the number, none names it: Harman Phoenix II's 017765 gives 111-0, but it records 105-3.
  await page.goto('/?dx=111-0');
  await expect(page.locator('#result-title')).toHaveText('Unregistered DX number');
  await expect(page.locator('#result .match--community .pill--near')).toHaveText('Fuzzy match');
  // Its tag says it is not this number: no line says that nothing was found.
  await expect(page.locator('#result')).not.toContainText('Not found in any source');
  await expect(page.locator('#result').getByRole('link', { name: /on The Big Film Database/ })).toHaveCount(0);
});

test('Find a film searches names and makers, not codes: a DX number or a cassette number has a lookup of its own', async ({ page }) => {
  const status = page.locator('#finder-help');
  // Digits joined by marks are not run together: 40-0 and 20-0 are not the film speeds 400 and 200.
  // 832973 is an "augmented" cassette number, which gives no DX number.
  for (const q of ['79-15', 'DX 1279', '002720', '017765', '832973', '40-0', '20-0', '40-0.', '(20-0)']) {
    await page.locator('#finder-q').fill(q);
    // No advice for a number: fewer words won't find it.
    await expect(status).toHaveText(`Nothing matches “${q}”.`);
  }
  // A name that has them as typed is found, as a whole word, and counted as any search is.
  await page.locator('#finder-q').fill('100-2');
  await expect(page.locator('.finder__item').first().locator('.match__name')).toHaveText('AGFACOLOR OPTIMA 100-2');
  await expect(status).toHaveText(/^\d+ films found\.$/);
  await expect(page.locator('#finder .section-lead')).toHaveText('Search by film name or maker, then show its barcode on the strip to compare with actual film.');
  await expect(page.locator('#finder-q')).toHaveAttribute('placeholder', 'e.g. Portra 400, HP5, Fujicolor 200');
  await expect(page.locator('label[for="finder-q"]')).toHaveText('Film name or maker');
  // It looks up no number, so it marks none in its rows.
  await page.locator('#finder-q').fill('bw400cn');
  const bw = page.locator('.finder__item', { has: page.locator('.match__name', { hasText: /^Kodak Professional BW400CN Film$/ }) });
  await expect(bw.locator('.match__cassette')).toHaveText('Cassette numbers 212794, 312794, 412794');
  await expect(page.locator('.finder__item mark')).toHaveCount(0);
  // A name finds no fuzzy matches either: those are for numbers.
  await page.locator('#finder-q').fill('reala');
  await expect(page.locator('.finder__item').first()).toBeVisible();
  await expect(page.locator('.finder__item .pill--near')).toHaveCount(0);
  // A row with only a cassette number has no DX number to show.
  await page.locator('#finder-q').fill('tudorcolor xlx400');
  const tudor = page.locator('.finder__item').first();
  await expect(tudor.getByRole('button', { name: 'No full code' })).toBeDisabled();
  await expect(tudor.locator('.match__why')).toHaveText('The Big Film Database records no DX number for this film.');
  await expect(tudor.locator('.match__dx')).toHaveCount(0);
  await expect(tudor.locator('.match__cassette')).toHaveText('Cassette number 606253');
});

test('a cassette number whose middle digits give Part 1 = 0 is called a filler, in Find a film and the cassette helper', async ({ page }) => {
  // The row's reason names no number: its line above has the one recorded. The cassette helper's lead names the DX number.
  await page.locator('#finder-q').fill('orwopan 25');
  await expect(page.locator('.finder__item').first().locator('.match__name')).toHaveText('Orwo ORWOPAN 25');
  await expect(page.locator('.finder__item').first().locator('.match__recorded')).toHaveText('Recorded DX number: 0005');
  await expect(page.locator('.finder__item').first().locator('.match__why')).toHaveText('Most likely a filler number: no maker held Part 1 = 0 in 2008.');
  await page.locator('#cassette-code').fill('000054');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result')).toContainText('Most likely a filler number: no maker held Part 1 = 0 in 2008, so DX 0-5 is not a maker’s code.');
  await expect(page.locator('.cassette__result .match__name').first()).toContainText('ORWO');
  // The other films sharing those digits are not said to share a DX number.
  await page.locator('#cassette-code').fill('000004');
  await page.getByRole('button', { name: 'Look up' }).click();
  // Those recorded with these digits but no cassette number come in a list of their own, last.
  await expect(page.locator('.cassette__result summary')).toHaveText(['2 films have the same middle four digits', '2 other films']);
  await expect(page.locator('.cassette__result details').last().locator('.match__name')).toHaveText(['Fujifilm Neopan 400UG (Uniform grain, first version)', 'Fujifilm Neopan SS - 100 ISO –']);
  // Both folded lists are fuzzy matches, with the digits they share marked where there is a cassette number.
  const folded = page.locator('.cassette__result details');
  await expect(folded.first().locator('.pill--near')).toHaveText(['Fuzzy match', 'Fuzzy match']);
  await expect(folded.first().locator('mark')).toHaveText(['0000', '0000']);
  await expect(folded.last().locator('.pill--near')).toHaveText(['Fuzzy match', 'Fuzzy match']);
});

test('a cassette number finds the films recorded with its DX number under a cassette number with other digits, in the last list, their DX number marked', async ({ page }) => {
  // Harman Phoenix II is recorded as 105-3 (1683), with cassette 017765.
  await page.locator('#cassette-code').fill('016834');
  await page.getByRole('button', { name: 'Look up' }).click();
  const out = page.locator('.cassette__result');
  // The only list: open, never folded, and its films are no "other" ones. Its title is plain text, no heading.
  await expect(out.locator('summary')).toHaveCount(0);
  await expect(out.locator('.source-block__title')).toHaveText(['1 film']);
  await expect(out.locator('.source-block__title')).toHaveJSProperty('tagName', 'P');
  const row = out.locator('.match', { hasText: 'Harman Phoenix II' });
  await expect(row.locator('.match__dx')).toHaveText('DX 105-3');
  await expect(row.locator('.pill--near')).toHaveText('Fuzzy match');
  // Its cassette number shares no digits with this one; its DX number, which these digits give, is why it is listed.
  await expect(row.locator('.match__cassette')).toHaveText('Cassette number 017765');
  await expect(row.locator('mark')).toHaveText(['105-3']);
  await expect(row.locator('.match__dx mark')).toHaveCount(1);
  await expect(out).not.toContainText('Not found in any source');
});

test('the cassette helper says when a Part 1 is for APS film, as the result does', async ({ page }) => {
  await page.locator('#cassette-code').fill('007153');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result')).toContainText('Part 1 = 44 is assigned to Agfa-Gevaert AG, for APS film.');
});

test('search explains when nothing matches', async ({ page }) => {
  await page.locator('#finder-q').fill('zzzz not a film');
  await expect(page.locator('#finder-help')).toHaveText('Nothing matches “zzzz not a film”. Try fewer words, or part of the name.');
});

test('a long word typed in Find a film wraps in the status line, which repeats it, rather than widen a phone\'s page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.locator('#finder-q').fill('kodak_portra_400_36exp_expired_2004_roll_07_scan_0001_final');
  await expect(page.locator('#finder-help')).toContainText('Nothing matches');
  expect(await sideOverflow(page)).toEqual([]);
});

test('a very long paste is cut short in Find a film, and shows no error', async ({ page }) => {
  // Digits joined by marks are one word; thousands of them are more than a regular expression can take.
  const paste = `${'1-'.repeat(20000)}1`;
  const search = page.locator('#finder-q');
  await search.fill(paste);
  await expect(page.locator('#finder-help')).toContainText('Nothing matches');
  expect((await search.inputValue()).length).toBe(200);
});

test('a DX number and frame can be entered directly', async ({ page }) => {
  await page.locator('#direct-dx').fill('47-1');
  await page.locator('#direct-frame').fill('22A');
  await page.locator('.direct').getByRole('button', { name: 'Show barcode' }).click();
  await expect(page.locator('#result-title')).toHaveText('Perutz Primera 200 (from 01/2002 on)');
  await page.locator('#direct-dx').fill('128-3');
  await page.locator('.direct').getByRole('button', { name: 'Show barcode' }).click();
  await expect(page.locator('#direct-help')).toContainText('not a DX number');
  await page.locator('#direct-dx').fill('79'); // Part 1 alone, not DX 4-15
  await page.locator('.direct').getByRole('button', { name: 'Show barcode' }).click();
  await expect(page.locator('#direct-help')).toContainText('not a DX number');
});

test('a code shown with a frame uses the 31-cell layout, even after the 23-cell one', async ({ page }) => {
  await page.locator('[data-control="format"]').getByRole('button', { name: '7 thin bars' }).click();
  await page.locator('#direct-dx').fill('79-15');
  await page.locator('#direct-frame').fill('23A');
  await page.locator('.direct').getByRole('button', { name: 'Show barcode' }).click();
  await expect(page.getByRole('button', { name: '11 thin bars' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.readout__value--edge')).toHaveText('23A');
});

test('a cassette number gives the film, the roll length and the edge code', async ({ page }) => {
  await page.locator('#cassette-code').fill('017563');
  await page.getByRole('button', { name: 'Look up' }).click();
  const out = page.locator('.cassette__result');
  await expect(out).toContainText('109-12');
  await expect(out).toContainText('24 exposures');
  // The last digit names its column; it needs no note where Wikipedia's older list reads it the same way.
  const last = out.locator('.readout').nth(2);
  await expect(last.locator('dt')).toHaveText('Last digit 3');
  await expect(last.locator('.readout__note')).toHaveCount(0);
  // The line under the box keeps saying where the digits are printed.
  await expect(page.locator('#cassette-help')).toHaveText('Printed between the barcode and the film slot.');
  await expect(out.locator('.match__name').first()).toHaveText('FP4 PLUS');
  await out.locator('.match').first().getByRole('button', { name: 'Show barcode of FP4 PLUS' }).click();
  await expect(page.locator('#result-title')).toHaveText('FP4 PLUS');
  // A digit that Wikipedia's older list reads differently says so.
  await page.locator('#cassette-code').fill('017560');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(last.locator('dt')).toHaveText('Last digit 0');
  await expect(last.locator('.readout__note')).toHaveText('Wikipedia lists an older meaning: 72 exposures.');
});

test('the cassette drawing shows a real cassette: its contact areas, then its barcode and the six digits, then the lip the film comes out of', async ({ page }) => {
  const figure = page.locator('#cassette .cassette-figure');
  await expect(figure).toBeVisible();
  // The cassette of the Wikimedia Commons photo DX-Codierung_asb_PICT3739.JPG, the number also given as the example.
  await expect(figure.locator('.cassette-figure__digits')).toHaveText('105514');
  await expect(page.locator('#cassette-code')).toHaveAttribute('placeholder', '105514');
  const drawn = await page.evaluate(() => {
    const svg = document.querySelector('#cassette .cassette-figure');
    // As drawn: the page turns the whole drawing, which would tilt what is level here.
    svg.style.transform = 'none';
    const all = (cls) => [...document.querySelectorAll(`#cassette .cassette-figure__${cls}`)];
    // On screen, as the digits are laid on the cassette's side by a transform.
    const box = (els) => {
      const b = els.map((el) => el.getBoundingClientRect());
      const left = Math.min(...b.map((r) => r.x));
      const right = Math.max(...b.map((r) => r.x + r.width));
      return { left, right, top: Math.min(...b.map((r) => r.y)), bottom: Math.max(...b.map((r) => r.y + r.height)), middle: (left + right) / 2 };
    };
    // A bar's width along the cassette: its first point and the last, both on its top edge.
    const width = (bar) => {
      const pts = bar.getAttribute('d').slice(1, -1).split('L').map((p) => p.split(' ').map(Number));
      return pts[pts.length - 1][0] - pts[0][0];
    };
    const widths = all('bar').map(width);
    const narrow = Math.min(...widths);
    const film = all('film')[0];
    return {
      mm: svg.getBoundingClientRect().width / svg.viewBox.baseVal.width,
      units: widths.map((w) => Math.round(w / narrow)),
      expected: window.DX.codec.cassetteBars('105514').filter((_, i) => i % 2 === 0),
      contacts: all('metal').length,
      areas: box(all('metal')),
      bars: box(all('bar')),
      digits: box(all('digits')),
      velvet: box(all('velvet')),
      film: { rule: film.getAttribute('fill-rule'), rings: film.getAttribute('d').split('M').length - 1 },
    };
  });
  // The bars are those of 105514 in Interleaved 2 of 5 (GB/T 9185-2003 §9).
  expect(drawn.units).toEqual(drawn.expected);
  // Bare metal where the photo shows it: areas 1, 3, 5, 7 and 10 (ISO 100, 36 exposures, ±1/2 stop).
  expect(drawn.contacts).toBe(5);
  // From the top: the contact areas, the bars, the digits, the lip (Figures 3 and 5, §9.1).
  expect(drawn.areas.bottom).toBeLessThan(drawn.bars.top);
  expect(drawn.bars.bottom).toBeLessThan(drawn.digits.top);
  expect(drawn.digits.bottom).toBeLessThan(drawn.velvet.top);
  // The digits centered under the bars, within a millimeter and a half on the drawing's scale.
  expect(Math.abs(drawn.digits.middle - drawn.bars.middle)).toBeLessThan(1.5 * drawn.mm);
  // The film's perforations are holes, cut out of it: two on each side at least.
  expect(drawn.film.rule).toBe('evenodd');
  expect(drawn.film.rings).toBeGreaterThanOrEqual(5);
});

test('the cassette drawing lies turned 10° clockwise, its shadow straight below it, and stays inside the page', { tag: '@phone' }, async ({ page, isMobile }) => {
  const figure = page.locator('#cassette .cassette-figure');
  await expect(figure).toBeVisible();
  const measure = () => figure.evaluate((svg) => {
    const turn = new DOMMatrixReadOnly(getComputedStyle(svg).transform);
    const box = svg.getBoundingClientRect();
    const wrap = svg.closest('.wrap');
    const pad = parseFloat(getComputedStyle(wrap).paddingLeft);
    const inside = wrap.getBoundingClientRect();
    const lead = document.querySelector('#cassette .section-lead').getBoundingClientRect();
    return {
      degrees: (Math.atan2(turn.b, turn.a) * 180) / Math.PI,
      scale: Math.hypot(turn.a, turn.b),
      moved: [turn.e, turn.f],
      onDrawing: getComputedStyle(svg).filter,
      onBox: getComputedStyle(svg.parentElement).filter,
      // The turned drawing's corners, from the edges of the page's text.
      left: box.left - (inside.left + pad),
      right: inside.right - pad - box.right,
      screen: document.documentElement.clientWidth - box.right,
      underLead: box.top - lead.bottom,
      aboveForm: document.querySelector('.cassette__form').getBoundingClientRect().top - box.bottom,
    };
  });
  const drawn = await measure();
  // To three decimal places: the browser gives the turn's sine and cosine to six.
  expect(drawn.degrees).toBeCloseTo(10, 3);
  expect(drawn.scale).toBeCloseTo(1, 3);
  expect(drawn.moved).toEqual([0, 0]);
  // The shadow is cast by the box around the drawing, which is not turned.
  expect(drawn.onDrawing).toBe('none');
  expect(drawn.onBox).toMatch(/^drop-shadow\(.*\b0px 3px 4px\)$/);
  expect(await sideOverflow(page)).toEqual([]);
  if (isMobile) {
    // On its own row: inside the page's side margins, below the lead and above the form.
    expect(drawn.left).toBeGreaterThanOrEqual(-0.5);
    expect(drawn.right).toBeGreaterThanOrEqual(-0.5);
    expect(drawn.underLead).toBeGreaterThan(0);
    expect(drawn.aboveForm).toBeGreaterThanOrEqual(-0.5);
  } else {
    // Beside the text: a corner may reach into the page's margin, never off the screen, also where two columns barely fit.
    expect(drawn.screen).toBeGreaterThan(0);
    for (const width of [701, 760, 900]) {
      await page.setViewportSize({ width, height: 800 });
      expect((await measure()).screen, `${width} px`).toBeGreaterThan(0);
      expect(await sideOverflow(page), `${width} px`).toEqual([]);
    }
    // On the narrowest phone screens too.
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 800 });
      const narrow = await measure();
      expect(narrow.left, `${width} px`).toBeGreaterThanOrEqual(-0.5);
      expect(narrow.right, `${width} px`).toBeGreaterThanOrEqual(-0.5);
      expect(narrow.underLead, `${width} px`).toBeGreaterThan(0);
      expect(narrow.aboveForm, `${width} px`).toBeGreaterThanOrEqual(-0.5);
      expect(await sideOverflow(page), `${width} px`).toEqual([]);
    }
  }
});

test('the cassette drawing sits to the right of the heading, the lead and the form, or between the lead and the form on phones; the results come below', { tag: '@phone' }, async ({ page, isMobile }) => {
  await page.locator('#cassette-code').fill('105514');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result dt').first()).toBeVisible();
  const [title, lead, form, figure, result] = await Promise.all(
    ['#cassette-title', '#cassette .section-lead', '.cassette__form', '.cassette__figure', '.cassette__result'].map((sel) => page.locator(sel).boundingBox()));
  if (isMobile) {
    // On its own row, so that it keeps its size.
    expect(figure.y).toBeGreaterThanOrEqual(lead.y + lead.height);
    expect(form.y).toBeGreaterThanOrEqual(figure.y + figure.height);
  } else {
    expect(figure.x).toBeGreaterThanOrEqual(Math.max(title.x + title.width, lead.x + lead.width, form.x + form.width));
    expect(Math.abs(figure.y - title.y)).toBeLessThan(2);
  }
  expect(result.y).toBeGreaterThanOrEqual(Math.max(figure.y + figure.height, form.y + form.height));
});

test('community matches link once to their DX number on The Big Film Database', async ({ page }) => {
  const SEARCH = 'https://thebigfilmdatabase.merinorus.com/search?dx_number=';
  const links = (scope) => scope.getByRole('link', { name: /on The Big Film Database/ });
  // One link for all the films listed with the decoded number...
  await page.goto('/?dx=96-12/14A');
  const result = links(page.locator('#result'));
  await expect(result).toHaveText('Look up DX 96-12 on The Big Film Database (opens in a new tab)');
  await expect(result).toHaveAttribute('target', '_blank');
  await expect(result).toHaveAttribute('href', `${SEARCH}96-12`);
  // What the site has is in the text under the link.
  await expect(page.locator('#result p:has(> a[target="_blank"]) + .fineprint')).toHaveText(/^The site has pictures of the films\. Community-maintained/);
  // ...and for those of a cassette number.
  await page.locator('#cassette-code').fill('017563');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(links(page.locator('.cassette__result'))).toHaveAttribute('href', `${SEARCH}109-12`);
  await expect(page.locator('.cassette__result p:has(> a[target="_blank"]) + .fineprint')).toHaveText('The site has pictures of the films.');
  // Search results lead to the decoder and its link; they have none of their own.
  await page.locator('#finder-q').fill('kentmere');
  await expect(page.locator('.finder__item').first()).toBeVisible();
  await expect(page.locator('#finder-ui').getByRole('link')).toHaveCount(0);
  // No community matches, no link.
  await page.goto('/?dx=88-1/1');
  await expect(page.locator('#result-title')).toHaveText('RAINBOW / SEAGULL / SHANGHAI / SHENGUANG');
  await expect(links(page.locator('#result'))).toHaveCount(0);
});

test('community entries are merged only when they differ in nothing but the cassette number', async ({ page }) => {
  // DX 95-5: two Kodak HD2 rows, one of them sold by Kodak Australasia.
  await page.goto('/?dx=95-5/1');
  const all = page.locator('#result').getByRole('button', { name: /^Show all/ });
  if (await all.count()) await all.click();
  const hd2 = page.locator('#result .match--community').filter({ hasText: 'Kodak High Definition 200 Film HD2' });
  await expect(hd2).toHaveCount(2);
  await expect(hd2.filter({ hasText: 'sold by Kodak Australasia Pty Ltd' })).toContainText('Cassette number 315254');
});

test('the film look and Mirror leave the result as it is, with a list opened in it', async ({ page }) => {
  await page.goto('/?dx=39-1/1');
  const matches = page.locator('#result .matches > li:visible');
  const all = page.locator('#result').getByRole('button', { name: /^Show all \d+$/ });
  const n = Number((await all.textContent()).match(/\d+/)[0]);
  await all.click();
  await expect(matches).toHaveCount(n);
  // Its heading too, which every drawing of the result makes anew.
  await page.locator('#result-title').evaluate((el) => { el.dataset.seen = ''; });
  await page.locator('#toolbar').getByRole('button', { name: 'Mirror' }).click();
  await page.locator('[data-control="look"]').getByRole('button', { name: 'Slide' }).click();
  await expect(page.locator('#strip .strip')).toHaveAttribute('data-look', 'slide');
  await expect(matches).toHaveCount(n);
  await expect(page.locator('#result-title[data-seen]')).toHaveCount(1);
});

test('an edit that keeps the DX number and the films picked keeps the result’s list as it was, where it was, also opened; another film picked or another DX number lists anew', async ({ page }) => {
  await page.goto('/?dx=39-1/1');
  const shown = page.locator('#result .matches > li:visible');
  const all = page.locator('#result').getByRole('button', { name: /^Show all \d+$/ });
  const n = Number((await all.textContent()).match(/\d+/)[0]);
  await all.click();
  await expect(shown).toHaveCount(n);
  // Marked, to tell whether an edit makes the list again.
  const mark = () => page.locator('#result .matches').evaluate((el) => { el.dataset.seen = ''; });
  const kept = page.locator('#result .matches[data-seen]');
  await mark();
  // What leaves the result, even for a moment: an element moved is taken out first.
  await page.evaluate(() => {
    window.takenOut = [];
    new MutationObserver((records) => {
      for (const r of records) for (const el of r.removedNodes) if (el.nodeType === 1) window.takenOut.push(el);
    }).observe(document.getElementById('result'), { childList: true, subtree: true });
  });
  const takenOut = () => page.evaluate(() => window.takenOut
    .filter((el) => el.matches('.result__grid, .result__main, .result__lead, .source-block') || el.querySelector('.result__lead, .source-block'))
    .map((el) => el.className));
  // A frame cell: the DX number stays 39-1, and its lines and list stay as they were, where they were, the list opened.
  await dataCell(page, 20).click();
  await expect(page.locator('#result-title')).toHaveText('As copied: FUJICOLOR 200');
  await expect(kept).toHaveCount(1);
  await expect(shown).toHaveCount(n);
  expect(await takenOut()).toEqual([]);
  // Another film of DX 39-1 picked to show its code: listed first, in a list made anew.
  await page.locator('#finder-q').fill('fujicolor 200');
  await page.locator('.finder__item').getByRole('button', { name: 'Show barcode of Fujicolor 200', exact: true }).first().click();
  await expect(page.locator('#result .match').first().locator('.match__name')).toHaveText('Fujicolor 200');
  await expect(kept).toHaveCount(0);
  // Another DX number: its own list.
  await mark();
  await dataCell(page, 13).click();
  await expect(page.locator('#result .readout__value').first()).not.toHaveText('39-1');
  await expect(kept).toHaveCount(0);
});

test('an entry shows how sure the database is about its note, beside the note only', async ({ page }) => {
  const shown = (entry) => page.evaluate((e) => {
    const li = window.DX.ui.filmItem(Object.assign({ manufacturer: '', country: '', from: '', to: '', distributor: '', availability: '', cassettes: [], extract: null }, e), 'community');
    const certainty = li.querySelector('.certainty');
    return certainty && { text: li.textContent, title: certainty.title };
  }, entry);
  const noted = await shown({ name: 'A film', original: 'Same as B', reliability: 3 });
  expect(noted.text).toContain('Notes: Same as B (certainty 3/4)');
  expect(noted.title).toMatch(/0 = low, 4 = high/); // the database's own scale
  // The database rates only its notes, and shows the value nowhere else (two
  // entries are rated without one: Polaroid disposable camera film, DM Paradies 200).
  expect(await shown({ name: 'A film', original: '', reliability: 0 })).toBeNull();
  expect(await shown({ name: 'A film', original: '', reliability: null })).toBeNull();
  // Find a film's rows show it as the cassette helper's do: Walgreens ISO 200 C-41 wphoto, rated 4.
  await page.locator('#cassette-code').fill('706253');
  await page.getByRole('button', { name: 'Look up' }).click();
  await page.locator('#finder-q').fill('walgreens iso 200');
  const named = page.locator('.match__name', { hasText: /^Walgreens ISO 200 C-41 wphoto$/ });
  const inCassette = page.locator('.cassette__result .match', { has: named }).locator('.match__body');
  const inFinder = page.locator('.finder__item', { has: named }).locator('.match__body');
  await expect(inCassette).toContainText('(certainty 4/4)');
  await expect(inFinder).toBeVisible();
  expect(await inFinder.innerText()).toBe(await inCassette.innerText());
});

test('on the Chinese page, a source\'s own words are marked as English, and Chinese ones are not', async ({ page }) => {
  await page.goto('/?lang=zh-CN&dx=110-10/1');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  // Notes, as the database wrote them, inside the page's own Chinese words.
  const note = page.locator('#result .match__original').first();
  await expect(note).toContainText('备注：');
  await expect(note.locator('[lang="en"]')).toHaveText(/^[\x20-\x7e…’]+$/);
  const marked = await page.evaluate(() => [...document.querySelectorAll('#result .match [lang="en"]')].map((el) => el.textContent));
  expect(marked.length).toBeGreaterThan(1);
  expect(marked.some((text) => /[\u3400-\u9fff]/.test(text))).toBe(false);
  // Years, made of digits and signs only, are no language's words.
  await page.goto('/?lang=zh-CN&dx=49-9/1');
  const years = await page.evaluate(() => [...document.querySelectorAll('#result .match [lang="en"]')].map((el) => el.textContent));
  expect(years.filter((text) => !/[a-z]/i.test(text))).toEqual([]);
  // Notes and countries a source wrote in Chinese or Japanese stay unmarked: only the letters of the database's English name are.
  const cjk = await page.evaluate(() => [...window.DX.ui.filmItem({ name: 'A film', original: '業務記錄用', country: '日本', manufacturer: '', from: '1998', to: '', distributor: '', availability: '', reliability: null, cassettes: [], extract: null }, 'community').querySelectorAll('[lang="en"]')].map((el) => el.textContent));
  expect(cjk).toEqual(['BFD']);
});

test('community numbers below 16 name films by cassette only, never by the bars of DX 0-n', async ({ page }) => {
  await page.goto('/?dx=0-5/1');
  await expect(page.locator('#result-title')).toHaveText('Unregistered DX number');
  await expect(page.locator('#result .match--community')).toHaveCount(0);
  await page.locator('#cassette-code').fill('000054');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result')).toContainText('Orwo ORWOPAN 25');
  // As in Find a film, there is no edge code to show or look up.
  await expect(page.locator('.cassette__result').getByRole('button', { name: 'Show barcode' })).toHaveCount(0);
  await expect(page.locator('.cassette__result').getByRole('link', { name: /^Look up DX/ })).toHaveCount(0);
});

test('the cassette helper lists each film once, with all its cassette numbers, so that the other films are others', async ({ page }) => {
  // FUJICHROME SENSIA 100 RA: 005150, and 105154 with the same middle four digits.
  await page.locator('#cassette-code').fill('005150');
  await page.getByRole('button', { name: 'Look up' }).click();
  const out = page.locator('.cassette__result');
  await expect(out.locator('div.source-block .match', { hasText: 'SENSIA 100 RA' }).locator('.match__cassette')).toHaveText('Cassette numbers 005150, 105154');
  await expect(out.locator('summary')).toHaveText(['1 film has the same middle four digits']);
  await expect(out.locator('details .match__name')).toHaveText(['Voigtländer V Chrome 100']);
  // Every number recorded: a film in one list only.
  const twice = await page.evaluate(() => {
    const input = document.getElementById('cassette-code');
    const found = [];
    // Each row: its record ID, DX extract, cassette number …
    for (const n of new Set(window.DX.communityData.rows.map((r) => r[2]).filter((f) => /^\d{6}$/.test(f)))) {
      input.value = n;
      input.form.requestSubmit();
      const seen = new Set();
      for (const block of document.querySelectorAll('.cassette__result .source-block')) {
        const here = new Set();
        for (const li of block.querySelectorAll('.match--community')) {
          const copy = li.cloneNode(true);
          for (const el of copy.querySelectorAll('.match__cassette, .pill--near, button')) el.remove();
          here.add(copy.textContent);
        }
        for (const film of here) if (seen.has(film)) found.push(`${n}: ${film}`);
        for (const film of here) seen.add(film);
      }
    }
    return found;
  });
  expect(twice).toEqual([]);
});

test('the cassette helper lists the films of the registry and the database together, each saying its source', async ({ page }) => {
  const out = page.locator('.cassette__result');
  await page.locator('#cassette-code').fill('012794');
  await page.getByRole('button', { name: 'Look up' }).click();
  // The registry's BW400CN, then, folded, the database's with the same middle four digits: no heading per source.
  await expect(out.locator('h3')).toHaveCount(0);
  await expect(out.locator('div.source-block .match .source-tag')).toHaveText(['I3A']);
  // Every number whose middle four digits a row has or records: each row has one tag, its source's.
  const wrong = await page.evaluate(() => {
    const input = document.getElementById('cassette-code');
    const numbers = new Set();
    for (const [, extract, full] of window.DX.communityData.rows) {
      if (/^\d{6}$/.test(full)) numbers.add(full).add(`0${full.slice(1, 5)}0`);
      if (extract >= 0 && extract <= 9999) numbers.add(`0${String(extract).padStart(4, '0')}0`);
    }
    const found = [];
    for (const n of numbers) {
      input.value = n;
      input.form.requestSubmit();
      for (const li of document.querySelectorAll('.cassette__result .match')) {
        const tags = [...li.querySelectorAll('.source-tag')].map((el) => el.textContent);
        const source = li.classList.contains('match--community') ? 'BFD' : li.classList.contains('match--i3a') ? 'I3A' : '?';
        if (tags.length !== 1 || tags[0] !== source) found.push(`${n}: ${li.querySelector('.match__name').textContent}`);
      }
    }
    return found;
  });
  expect(wrong).toEqual([]);
});

test('a registry or database film’s source stands before its name as three letters, whose tip is the source’s full name', async ({ page }) => {
  // Every row of the three lists, as its place on the page: the letters, their tip, and where they stand against the name.
  const rows = () => page.locator('#result .match, #finder-ui .match, .cassette__result .match').evaluateAll((items) => items.filter((li) => li.getClientRects().length).map((li) => {
    const title = li.querySelector('.match__title');
    const tag = title.firstElementChild;
    const name = title.querySelector('.match__name');
    const [box, lines] = [tag.getBoundingClientRect(), [...name.getClientRects()]];
    return {
      row: li.classList.contains('match--i3a') ? 'i3a' : 'community',
      letters: tag.matches('abbr.source-tag') ? tag.textContent : '(no tag first)',
      tip: tag.title,
      tipLanguage: tag.lang,
      tags: li.querySelectorAll('.source-tag').length,
      // In the name's first line, to its left.
      inLine: box.right <= lines[0].left && box.top >= lines[0].top - 2 && box.bottom <= lines[0].bottom + 2,
      // A name of two lines runs on under the letters: its second line starts where they do.
      under: lines.length > 1 ? Math.abs(lines[lines.length - 1].left - box.left) < 1 : null,
    };
  }));
  const fill = async () => {
    await page.locator('#finder-q').fill('jean coutu');
    await page.locator('#cassette-code').fill('106253');
    await page.locator('#cassette-code').press('Enter');
    await expect(page.locator('.cassette__result .match').first()).toBeVisible();
    await expect(page.locator('.finder__item')).toHaveCount(10);
  };
  await page.goto('/?dx=39-1/1');
  await fill();
  let seen = await rows();
  expect(seen.length).toBeGreaterThan(15);
  for (const [row, letters, tip] of [['i3a', 'I3A', 'International Imaging Industry Association'], ['community', 'BFD', 'The Big Film Database']]) {
    const of = seen.filter((r) => r.row === row);
    expect(of.length, row).toBeGreaterThan(2);
    expect(of.filter((r) => r.letters !== letters || r.tip !== tip || r.tipLanguage !== '' || r.tags !== 1 || !r.inLine), row).toEqual([]);
  }
  // On a phone the long names take two lines.
  await page.setViewportSize({ width: 390, height: 800 });
  seen = await rows();
  expect(seen.filter((r) => r.under !== null).length).toBeGreaterThan(3);
  expect(seen.filter((r) => !r.inLine || r.under === false)).toEqual([]);
  // In Chinese the same letters; the database's name stays as it is, marked as English.
  await page.goto('/?dx=39-1/1&lang=zh-CN');
  await fill();
  seen = await rows();
  expect([...new Set(seen.map((r) => `${r.letters}: ${r.tip} (${r.tipLanguage})`))].sort()).toEqual(['BFD: The Big Film Database (en)', 'I3A: 国际影像行业协会 ()']);
});

test('“How the DX edge code works” says what the letters of a film’s source stand for, in each language', async ({ page }) => {
  // With the tests' own custom films, which a result marks beside the other sources' films.
  await useCustomFilms(page);
  for (const [lang, heading] of [['en', 'Where the film names come from'], ['zh-CN', '胶片名称的来源']]) {
    await page.goto(`/?dx=79-15/1&lang=${lang}`);
    // A result with films of all three sources: the letters its rows show, and the full names their tips give.
    const tags = page.locator('#result .source-tag');
    await expect(tags.first()).toBeVisible();
    const shown = await tags.evaluateAll((all) => [...new Map(all.map((tag) => [tag.textContent, tag.title])).entries()]);
    expect(shown.map(([letters]) => letters).sort(), lang).toEqual(['BFD', 'C', 'I3A']);
    // The section names the same letters, each with that full name, in whatever case its sentence has it ("a custom addition").
    const about = page.locator('#how h3', { hasText: heading }).locator('+ p');
    expect((await about.locator('strong').allTextContents()).sort(), lang).toEqual(shown.map(([letters]) => letters).sort());
    for (const [, name] of shown) await expect(about, lang).toContainText(name, { ignoreCase: true });
  }
});

test('a film picked to show its barcode comes first in the result, which names it, whatever its source', async ({ page }) => {
  const title = page.locator('#result-title');
  const rows = page.locator('#result .matches > li');
  // REALA 100 Gen 1 is recorded as 10-12, under which the database lists two other films first.
  await page.goto('/?dx=10-12/1');
  await expect(title).toHaveText('Fujicolor Super HR100 Gen 3');
  await page.locator('#cassette-code').fill('001742');
  await page.getByRole('button', { name: 'Look up' }).click();
  await page.locator('.cassette__result .match', { hasText: 'REALA 100 Gen 1' }).getByRole('button').click();
  await expect(title).toHaveText('FUJICOLOR REALA 100 Gen 1');
  await expect(rows.first().locator('.match__name')).toHaveText('FUJICOLOR REALA 100 Gen 1');
  // Another frame of the same film keeps it first.
  for (const cell of [25, 27]) await page.locator(`#strip .track--data [data-cell="${cell}"]`).click();
  await expect(page.locator('.readout__value--edge')).toHaveText('1A');
  await expect(title).toHaveText('FUJICOLOR REALA 100 Gen 1');
  // A database film comes before the registry's film of its DX number.
  await page.locator('#finder-q').fill('efiniti uxi');
  await page.locator('.finder__item').first().getByRole('button', { name: 'Show barcode of Efiniti Uxi Super 200' }).click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  await expect(rows.nth(0).locator('.match__name')).toHaveText('Efiniti Uxi Super 200');
  await expect(rows.nth(0).locator('.source-tag')).toHaveText('BFD');
  await expect(rows.nth(1).locator('.match__name')).toHaveText('FUJICOLOR 200');
  await expect(rows.nth(1).locator('.source-tag')).toHaveText('I3A');
  // The same code typed in: no film picked, so the registry's comes first again.
  await page.locator('#direct-dx').fill('39-1');
  await page.locator('.direct').getByRole('button', { name: 'Show barcode' }).click();
  await expect(title).toHaveText('FUJICOLOR 200');
  // Typed in, DX 3-9 names its five registry films, which have the same score, by name; picked in the code list, one of them comes first.
  await page.goto('/?dx=3-9/1');
  await expect(title).toHaveText('AGFACHROME CT precisa 100 / AGFACHROME CTX 100 / AGFACHROME RSX 100 Professional / AGFACHROME RSX II 100 Professional / Perutz CR 100 Chrome');
  await page.locator('#ref-part1').selectOption('3');
  await page.getByRole('button', { name: 'Show the barcode of Perutz CR 100 Chrome' }).click();
  await expect(title).toHaveText('Perutz CR 100 Chrome');
  await expect(rows.first().locator('.match__name')).toHaveText('Perutz CR 100 Chrome');
});

test('on the narrowest screens, nothing in a cassette helper row runs under its button', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  // 106253 lists films "possibly discontinued", the longest status, in each of its lists.
  await page.locator('#cassette-code').fill('106253');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result .match--action').first()).toBeVisible();
  const under = await page.evaluate(() => {
    for (const d of document.querySelectorAll('.cassette__result details')) d.open = true;
    const out = [];
    for (const li of document.querySelectorAll('.cassette__result .match--action')) {
      const button = li.querySelector(':scope > button').getBoundingClientRect();
      for (const el of li.querySelectorAll('.match__body *')) {
        const box = el.getBoundingClientRect();
        if (box.right > button.left + 0.5 && box.left < button.right && box.bottom > button.top + 0.5 && box.top < button.bottom - 0.5) out.push(`${li.querySelector('.match__name').textContent}: ${el.textContent}`);
      }
    }
    return out;
  });
  expect(under).toEqual([]);
});

test('on phones, each row of the cassette helper and of Find a film has its button under its text; on wider screens, beside it', async ({ page }) => {
  await page.locator('#finder-q').fill('fujicolor 200');
  // Up to 30em (480 px), and from just above it.
  for (const [width, under] of [[480, true], [481, false], [700, false]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('#cassette-code').fill('013954');
    await page.getByRole('button', { name: 'Look up' }).click();
    for (const rows of [page.locator('.cassette__result .match--action'), page.locator('.finder__item.match--action')]) {
      await expect(rows.first()).toBeVisible();
      const placed = await rows.evaluateAll((items) => items.map((li) => li.querySelector(':scope > button').getBoundingClientRect().top >= li.querySelector('.match__body').getBoundingClientRect().bottom - 1));
      expect(placed.length).toBeGreaterThan(2);
      expect(placed.every((p) => p === under), `${width} px`).toBe(true);
    }
  }
});

test('a row\'s source, name, DX number, tags and status are read out apart, and shown apart in contrast themes too', async ({ page }) => {
  await page.locator('#cassette-code').fill('106253');
  await page.getByRole('button', { name: 'Look up' }).click();
  const row = page.locator('.cassette__result .match').first();
  // A comma after each piece, read out but not shown, as in Find a film and the result.
  expect(await row.ariaSnapshot()).toMatch(/I3A\s*,\s*FUJICOLOR 200\s*,\s*DX 39-1\s*,\s*in production in 2008/);
  await page.locator('#finder-q').fill('fujicolor 200');
  await expect(page.locator('.finder__item').nth(1)).toContainText('DX 8-2');
  expect(await page.locator('.finder__item').nth(1).ariaSnapshot()).toMatch(/I3A\s*,\s*FUJICOLOR 200\s*,\s*DX 8-2\s*,\s*in production in 2008\s*,\s*FUJIFILM Corporation/);
  // The database's rows too, in the cassette helper and in the result.
  const community = page.locator('.cassette__result .match--community').first();
  expect(await community.ariaSnapshot()).toMatch(/BFD\s*,\s*Fujicolor 200\s*,\s*DX 39-1\s*,\s*discontinued\s*,\s*Made by/);
  const dots = page.locator('.cassette__result .row-dot');
  await expect(dots.first()).toBeHidden();
  // In Windows contrast themes, where tags and status lose their tint, a dot between the pieces, not read out.
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(dots.first()).toBeVisible();
  expect(await row.ariaSnapshot()).not.toContain('·');
  await page.goto('/?dx=39-1/1');
  const result = page.locator('#result .match--community', { hasText: 'Made by Fuji Photo Film' }).first();
  expect(await result.ariaSnapshot()).toMatch(/BFD\s*,\s*Fujicolor 200\s*,\s*discontinued\s*,\s*Made by/);
});

test('in contrast themes the dot after a row\'s source letters has as much room on each side as the row\'s other dots: the row\'s own gap', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/?dx=96-12/14A');
  await page.locator('#finder-q').fill('kodak gold 200');
  await page.locator('#cassette-code').fill('106253');
  await page.locator('#cassette-code').press('Enter');
  await expect(page.locator('.finder__item').first()).toBeVisible();
  await expect(page.locator('.cassette__result .match').first()).toBeVisible();
  // Each dot of each row that shows: the room to the piece before it and to the piece after it, measured at once.
  // Only dots whose neighbors stand on its line: a narrow screen wraps a row at a dot.
  const rooms = await page.locator('#result .match, #finder-ui .match, .cassette__result .match').evaluateAll((items) => items.filter((li) => li.getClientRects().length).flatMap((li) => {
    const shown = (el, step) => { let at = el[step]; while (at && at.classList.contains('visually-hidden')) at = at[step]; return at; };
    return [...li.querySelectorAll('.row-dot')].map((dot) => {
      const box = dot.getBoundingClientRect();
      const before = [...shown(dot, 'previousElementSibling').getClientRects()].pop();
      const after = shown(dot, 'nextElementSibling').getClientRects()[0];
      const level = (rect) => rect.top < box.bottom && rect.bottom > box.top;
      return {
        first: dot.parentElement.classList.contains('match__title'),
        gap: parseFloat(getComputedStyle(dot.closest('.match__body, .match')).columnGap),
        before: level(before) ? box.left - before.right : null,
        after: level(after) ? after.left - box.right : null,
      };
    });
  }));
  const first = rooms.filter((dot) => dot.first);
  expect(first.length).toBeGreaterThan(10);
  // The dot after the letters never ends a line: the name's first word stands against it.
  expect(first.filter((dot) => dot.before === null || dot.after === null)).toEqual([]);
  const others = rooms.filter((dot) => !dot.first && dot.before !== null && dot.after !== null);
  expect(others.length).toBeGreaterThan(0);
  const off = (dot) => Math.abs(dot.before - dot.gap) > 0.5 || Math.abs(dot.after - dot.gap) > 0.5;
  expect(others.filter(off)).toEqual([]);
  expect(first.filter(off)).toEqual([]);
});

test('a one-bar correction names the film picked to show the code, as the result does once it is used', async ({ page }) => {
  const title = page.locator('#result-title');
  const fix = (cell) => page.locator('#result .fix').filter({ has: page.locator('.fix__cell').getByText(cell, { exact: true }) });
  // Before any film is picked, the correction back to DX 39-1 names the registry's film.
  await page.goto('/?dx=39-1/1');
  await page.locator('#strip .track--data [data-cell="20"]').click();
  await expect(fix('Remove the bar in cell 20').locator('.fix__what')).toHaveText('39-1, frame 1: FUJICOLOR 200');
  await fix('Remove the bar in cell 20').click();
  await page.locator('#finder-q').fill('efiniti uxi');
  await page.locator('.finder__item').first().getByRole('button', { name: 'Show barcode of Efiniti Uxi Super 200' }).click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  // A frame bar miscopied: the correction back to DX 39-1 names the film
  // picked; one to another DX number names that number's own.
  await page.locator('#strip .track--data [data-cell="20"]').click();
  await expect(title).toHaveText('As copied: Efiniti Uxi Super 200');
  await expect(fix('Remove the bar in cell 20').locator('.fix__what')).toHaveText('39-1, frame 1: Efiniti Uxi Super 200');
  await expect(fix('Remove the bar in cell 18').locator('.fix__what')).toHaveText('39-0, frame 17: FUJICOLOR SUPERIA 200');
  await fix('Remove the bar in cell 20').click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  // A Part 2 bar miscopied: DX 39-0 is on the strip, and the correction back to 39-1 still names the film picked.
  await page.locator('#strip .track--data [data-cell="18"]').click();
  await expect(title).toHaveText('As copied: FUJICOLOR SUPERIA 200');
  await expect(fix('Add the bar in cell 18').locator('.fix__what')).toHaveText('39-1, frame 1: Efiniti Uxi Super 200');
  await fix('Add the bar in cell 18').click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
});

test('a picked film stays first when the bar is hidden, and through the address: a reload and another language', async ({ page }) => {
  const title = page.locator('#result-title');
  await page.locator('#finder-q').fill('efiniti uxi');
  await page.locator('.finder__item').first().getByRole('button', { name: 'Show barcode of Efiniti Uxi Super 200' }).click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  await expect(page).toHaveURL(/\?dx=39-1\/1&film=bfd-\d+&lang=en$/);
  // Hiding where the code came from leaves the result as it is.
  await page.locator('#source').getByRole('button', { name: 'Hide where this code came from' }).click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  await page.reload();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  await page.locator('#lang-select').selectOption('zh-CN');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  // The same code typed in picks no film, and the address says so.
  await page.locator('#direct-dx').fill('39-1');
  await page.locator('.direct').getByRole('button', { name: '显示条码' }).click();
  await expect(title).toHaveText('FUJICOLOR 200');
  await expect(page).not.toHaveURL(/film=/);
  // Undo brings the pick back.
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
});

test('a picked film comes first, and is named in the address, only while its own DX number is on the strip', async ({ page }) => {
  // REALA 100 Gen 1 records 10-12; its cassette number 001742 gives 10-14,
  // under which it is a fuzzy match of REALA 100 Gen 2's number.
  await page.locator('#cassette-code').fill('001742');
  await page.getByRole('button', { name: 'Look up' }).click();
  await page.locator('.cassette__result .match', { hasText: 'REALA 100 Gen 1' }).getByRole('button').click();
  await expect(page.locator('#result-title')).toHaveText('FUJICOLOR REALA 100 Gen 1');
  await expect(page).toHaveURL(/\?dx=10-12\/1&film=bfd-\d+&lang=en$/);
  // A bar more in Part 2, and the parity bit: DX 10-14.
  for (const cell of [17, 27]) await dataCell(page, cell).click();
  await expect(page.locator('#result .readout__value').first()).toHaveText('10-14');
  const rows = page.locator('#result .matches > li');
  await expect(rows.locator('.match__name')).toHaveText(['FUJICOLOR REALA 100 Gen 2', 'FUJICOLOR REALA 100 Gen 1']);
  await expect(rows.nth(1).locator('.pill--near')).toHaveText('Fuzzy match');
  await expect(page).toHaveURL(/\?dx=10-14\/1&lang=en$/);
  // And back: the film comes first again, and the address names it again.
  for (const cell of [17, 27]) await dataCell(page, cell).click();
  await expect(page.locator('#result-title')).toHaveText('FUJICOLOR REALA 100 Gen 1');
  await expect(page).toHaveURL(/\?dx=10-12\/1&film=bfd-\d+&lang=en$/);
});

test('Clear forgets the film picked: the same code entered again by hand names the number\'s own film', async ({ page }) => {
  const title = page.locator('#result-title');
  await page.locator('#finder-q').fill('efiniti uxi');
  await page.locator('.finder__item').first().getByRole('button', { name: 'Show barcode of Efiniti Uxi Super 200' }).click();
  await expect(title).toHaveText('Efiniti Uxi Super 200');
  const bits = await page.evaluate(() => window.DX.codec.encode({ part1: 39, part2: 1, frame: 1, half: false }, 'long'));
  await page.locator('#clear').click();
  await setCells(page, bits);
  await expect(title).toHaveText('FUJICOLOR 200');
  await expect(page).toHaveURL(/\?dx=39-1\/1&lang=en$/);
});

test('a link picks only films of its own code, each once, by their IDs as the page writes them', async ({ page }) => {
  const title = page.locator('#result-title');
  // An ID written with a leading zero names no film, and goes from the address.
  await page.goto('/?dx=96-12/1&film=bfd-0930');
  await expect(title).toHaveText('KODAK GOLD 200 Film');
  await expect(page).toHaveURL(/\?dx=96-12\/1&lang=en$/);
  // An ID given twice stays once.
  await page.goto('/?dx=96-12/1&film=bfd-930,bfd-930');
  await expect(title).toHaveText('Kodak Gold 200 GB 200-7');
  await expect(page).toHaveURL(/\?dx=96-12\/1&film=bfd-930&lang=en$/);
  // A film of another DX number (bfd-930 is 96-12) is not picked later either, when its number comes on the strip.
  await page.goto('/?dx=96-13/1&film=bfd-930');
  await expect(page).toHaveURL(/\?dx=96-13\/1&lang=en$/);
  await dataCell(page, 18).click();
  await expect(title).toHaveText('As copied: KODAK GOLD 200 Film');
  await expect(page).not.toHaveURL(/film=/);
});

test('each film of one cassette number has its own "Show barcode", which names it, also where they have the same DX number', async ({ page }) => {
  // 002930: two rows of DX 18-5 that differ only in their note.
  await page.locator('#cassette-code').fill('002930');
  await page.getByRole('button', { name: 'Look up' }).click();
  const out = page.locator('.cassette__result');
  for (const name of ['3M Scotch ColorPrint HR400 Gen 2', 'SCOTCH COLOR PRINT HR 400 Gen 2', '3M Scotch ColorPrint HR400 Gen 2']) {
    await out.getByRole('button', { name: `Show barcode of ${name}`, exact: true }).click();
    await expect(page.locator('#result-title')).toHaveText(name);
  }
});

test('the code list gives the films of a Part 1 in the order of their codes', async ({ page }) => {
  // "79-15" as [79, 15], "88-?" (no Part 2) as [88, -1].
  const codes = (texts) => texts.map((text) => text.replace(/^DX /, '').split('-').map((n) => (n === '?' ? -1 : Number(n))));
  const inOrder = (list) => list.every(([part1, part2], i) => i === 0 || part1 > list[i - 1][0] || (part1 === list[i - 1][0] && part2 >= list[i - 1][1]));
  // Every registered product, those listed without a Part 2 first under their Part 1.
  const cells = page.locator('.products-table tbody td.num');
  await expect(cells).toHaveCount(386);
  const listed = codes(await cells.allTextContents());
  expect(inOrder(listed), JSON.stringify(listed)).toBe(true);
});

test('each choice of the code list\'s menus shows the rows of the whole list that it matches, in the same order, with their count; no row is made again', async ({ page }) => {
  await expect(page.locator('#reference-ui .assign-table')).toHaveCount(1); // the list is built once the page is drawn
  const result = await page.evaluate(() => {
    const tbody = document.querySelector('.products-table tbody');
    const count = document.querySelector('#codes p[aria-live]');
    // The rows shown, as they read, with what the menus choose them by.
    const shown = () => [...tbody.rows].filter((tr) => tr.checkVisibility()).map((tr) => {
      const [dx, , maker, status] = [...tr.cells].map((td) => td.textContent);
      return { text: tr.textContent, part1: dx.split('-')[0], maker, status };
    });
    const whole = shown();
    // From here on the menus only show and hide rows: none is put in or taken out.
    const watch = new MutationObserver(() => {});
    watch.observe(tbody, { childList: true });
    const menus = { maker: document.getElementById('ref-maker'), part1: document.getElementById('ref-part1'), status: document.getElementById('ref-status') };
    const choose = (menu, value) => {
      menus[menu].value = value;
      menus[menu].dispatchEvent(new Event('input', { bubbles: true }));
    };
    const STATUS = { live: 'in production', gone: 'discontinued' };
    const wrong = [];
    let cases = 0;
    const check = (what, matches) => {
      cases++;
      const want = whole.filter(matches).map((row) => row.text);
      const got = shown().map((row) => row.text);
      const said = want.length === 0 ? 'No registered products match these filters.' : want.length === 1 ? '1 registered product.' : `${want.length} registered products.`;
      if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${what}: ${got.length} rows shown, ${want.length} wanted`);
      if (count.textContent !== said) wrong.push(`${what}: "${count.textContent}", not "${said}"`);
    };
    const options = (menu) => [...menus[menu].options].filter((o) => o.value !== '').map((o) => [o.value, o.textContent]);
    for (const [value, name] of options('maker')) {
      choose('maker', value);
      check(name, (row) => row.maker === name);
      for (const [st, words] of Object.entries(STATUS)) {
        choose('status', st);
        check(`${name}, ${words}`, (row) => row.maker === name && row.status === words);
      }
      choose('status', '');
    }
    choose('maker', '');
    for (const [value] of options('part1')) {
      choose('part1', value);
      check(`Part 1 = ${value}`, (row) => row.part1 === value);
    }
    choose('part1', '');
    for (const [st, words] of Object.entries(STATUS)) {
      choose('status', st);
      check(words, (row) => row.status === words);
    }
    choose('status', '');
    const back = shown().map((row) => row.text);
    return { whole: whole.length, cases, wrong, back: JSON.stringify(back) === JSON.stringify(whole.map((row) => row.text)), made: watch.takeRecords().length };
  });
  expect(result.whole).toBe(386);
  expect(result.wrong).toEqual([]);
  // 12 manufacturers, each also with either status; 91 Part 1 numbers; 2 statuses.
  expect(result.cases).toBe(12 * 3 + 91 + 2);
  expect(result.back).toBe(true);
  expect(result.made).toBe(0);
});

test('the cassette helper adds the cassette numbers of a film\'s rows in its last list to the film in the list before', async ({ page }) => {
  // Made-up rows, as no film in the database has them yet: "One Film", DX
  // 5-1, under 100810 (the middle four digits of 000810) and 000823 (whose
  // digits give 5-2), and another film with exactly 000810.
  const { buildIndex } = await import('../../scripts/lib/dx-index.mjs');
  const data = { source: {}, sensitizers: [{ label: 'Acme', name: 'Acme Film Co.' }], part1: Array.from({ length: 128 }, (_, n) => (n === 5 ? [0, 0, ''] : [-1, 0, ''])), products: [], augmented: [] };
  const row = (id, full, name) => [id, 81, full, name, '', '', '', -1, '', '', '', '', 0];
  const community = { source: {}, rows: [row(1, '000810', 'Other Film'), row(2, '100810', 'One Film'), row(3, '000823', 'One Film')] };
  const shown = await page.evaluate(({ data, community, index }) => {
    const host = document.createElement('div');
    document.body.append(host);
    window.DX.ui.createCassette(host, { lookup: window.DX.createLookup(data, community, index, window.DX.customData), onShow() {} }).lookup('000810');
    return [...host.querySelectorAll('details')].map((list) => [list.querySelector('summary').textContent, ...[...list.querySelectorAll('.match__cassette')].map((c) => c.textContent)]);
  }, { data, community, index: buildIndex(data, community) });
  expect(shown).toEqual([['1 film has the same middle four digits', 'Cassette numbers 100810, 000823']]);
});

test('under every DX number, the result lists the fuzzy matches after the films that have the number', async ({ page }) => {
  // Whatever else they score on. DX 87-6, for one: Sunny color print film
  // ISO 200 (013980) is a fuzzy match, as its row, with a note and certainty
  // 3, records 87-3; Foma Fomapan 200 Retro Limited records 87-6, with a note
  // and no cassette number.
  const { wrong, mixed } = await page.evaluate(() => {
    const { codec, ui, createLookup, data, communityData, index, customData } = window.DX;
    const lookup = createLookup(data, communityData, index, customData);
    const host = document.createElement('div');
    const out = { wrong: [], mixed: 0 };
    for (let n = 16; n < 2048; n++) {
      const decoded = codec.decode(codec.encode({ part1: n >> 4, part2: n & 15, frame: 1, half: false }, 'long'), 'long');
      ui.renderResult(host, { decoded, empty: false, lookup, pickedAt: () => [], examples: [], way: 'copy', onLoadExample() {}, onApplyCells() {}, onUseShort() {} });
      const fuzzy = [...host.querySelectorAll('.matches > li')].map((li) => Boolean(li.querySelector('.pill--near')));
      if (fuzzy.some((f, i) => !f && fuzzy.slice(0, i).some(Boolean))) out.wrong.push(decoded.dxNumber);
      if (fuzzy.includes(true) && fuzzy.includes(false)) out.mixed++;
    }
    return out;
  });
  expect(wrong).toEqual([]);
  expect(mixed).toBeGreaterThan(0);
});

test('in the cassette helper\'s first list, the films with exactly the number come before its fuzzy matches, for every number recorded', async ({ page }) => {
  const { wrong, mixed } = await page.evaluate(() => {
    const input = document.getElementById('cassette-code');
    const out = { wrong: [], mixed: 0 };
    // Each row: its record ID, DX extract, cassette number …
    for (const n of new Set(window.DX.communityData.rows.map((r) => r[2]).filter((full) => /^\d{6}$/.test(full)))) {
      input.value = n;
      input.form.requestSubmit();
      const fuzzy = [...document.querySelectorAll('.cassette__result div.source-block .match')].map((li) => Boolean(li.querySelector('.pill--near')));
      if (fuzzy.some((f, i) => !f && fuzzy.slice(0, i).some(Boolean))) out.wrong.push(n);
      if (fuzzy.includes(true) && fuzzy.includes(false)) out.mixed++;
    }
    return out;
  });
  expect(wrong).toEqual([]);
  expect(mixed).toBeGreaterThan(0);
});

test('every film the cassette helper lists that has a code to show has its own "Show barcode", for that film alone', async ({ page }) => {
  const title = page.locator('#result-title');
  const out = page.locator('.cassette__result');
  const lookUp = async (code) => {
    await page.locator('#cassette-code').fill(code);
    await page.getByRole('button', { name: 'Look up' }).click();
  };
  // 013954 is nine films' number, all recorded as 87-3; the registry has one
  // film for 87-3, and more films share the first five digits: every row has
  // its button.
  await lookUp('013954');
  const rows = out.locator('div.source-block .match');
  const n = await rows.count();
  expect(n).toBeGreaterThanOrEqual(10);
  await expect(out.getByRole('button', { name: /^Show barcode of / })).toHaveCount(n);
  await expect(out.locator('.result__actions')).toHaveCount(0);
  // The folded lists too, opened as a reader would.
  for (const list of await out.locator('details').all()) await list.locator('summary').click();
  const all = await out.locator('.source-block .match').count();
  expect(all).toBeGreaterThan(n);
  await expect(out.getByRole('button', { name: /^Show barcode of / })).toHaveCount(all);
  // Each picks its own film, which the result then names.
  await out.getByRole('button', { name: 'Show barcode of Arista EDU Ultra 100', exact: true }).click();
  await expect(title).toHaveText('Arista EDU Ultra 100');
  await expect(page).toHaveURL(/\?dx=87-3\/1&film=bfd-\d+&lang=en$/);
  await lookUp('013954');
  await out.getByRole('button', { name: 'Show barcode of Ferrania Imaging Color FG Plus 100', exact: true }).click();
  await expect(title).toHaveText('Ferrania Imaging Color FG Plus 100');
  await expect(page).toHaveURL(/\?dx=87-3\/1&film=i3a-\d+&lang=en$/);
  // A folded row's too.
  await lookUp('013954');
  const folded = out.locator('details .match').first();
  await folded.locator('xpath=ancestor::details').locator('summary').click();
  const name = await folded.locator('.match__name').textContent();
  const dx = (await folded.locator('.match__dx').textContent()).replace(/^DX /, '');
  await folded.getByRole('button', { name: `Show barcode of ${name}`, exact: true }).click();
  await expect(title).toHaveText(name);
  await expect(page).toHaveURL(new RegExp(`\\?dx=${dx}/1&film=bfd-\\d+&lang=en$`));
});

test('a registry film in the cassette helper has its DX number and its own "Show barcode", which picks it', async ({ page }) => {
  const out = page.locator('.cassette__result');
  const lookUp = async (code) => {
    await page.locator('#cassette-code').fill(code);
    await page.getByRole('button', { name: 'Look up' }).click();
  };
  await lookUp('106253');
  const registry = out.locator('li.match--i3a');
  await expect(registry.locator('.match__dx')).toHaveText('DX 39-1');
  // Its maker is the lead's, as in the result: not said again in the row.
  await expect(registry.locator('.match__facts')).toHaveCount(0);
  await registry.getByRole('button', { name: 'Show barcode of FUJICOLOR 200', exact: true }).click();
  await expect(page.locator('#result-title')).toHaveText('FUJICOLOR 200');
  await expect(page).toHaveURL(/\?dx=39-1\/1&film=i3a-\d+&lang=en$/);
  const shown = page.locator('#result li.match--i3a', { hasText: 'FUJICOLOR 200' });
  await expect(shown).toHaveCount(1);
  await expect(shown.locator('.match__facts')).toHaveCount(0);
  // Films the registry lists for Part 1 = 88 without a Part 2 have no code to show: their DX number says so.
  await lookUp('014080');
  await expect(registry).toHaveCount(4);
  await expect(registry.locator('.match__dx')).toHaveText(['DX 88-?', 'DX 88-?', 'DX 88-?', 'DX 88-?']);
  await expect(registry.getByRole('button')).toHaveCount(0);
});

test('a film the registry lists without a Part 2 is DX 88-? in Find a film, with one line that says so and a disabled "No full code"', async ({ page }) => {
  const line = 'Listed by I3A for this Part 1 without a Part 2 number.';
  await page.locator('#finder-q').fill('shanghai');
  const row = page.locator('.finder__item', { has: page.locator('.match__name', { hasText: /^SHANGHAI$/ }) });
  await expect(row.locator('.match__dx')).toHaveText('DX 88-?');
  await expect(row.locator('.match__facts')).toHaveText([line, 'Shanghai General Photosensitive Film Factory.']);
  await expect(row.locator('.match__why')).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'No full code' })).toBeDisabled();
  // The result: the same line, and no button.
  await page.goto('/?dx=88-1/1');
  const rows = page.locator('#result .match');
  await expect(rows).toHaveCount(4);
  await expect(rows.locator('.match__facts')).toHaveText(Array(4).fill(line));
  await expect(rows.locator('.match__why')).toHaveCount(0);
  await expect(rows.getByRole('button')).toHaveCount(0);
});

test('only a database row whose recorded number is no edge code says what it records, after its source, name and tags', async ({ page }) => {
  const out = page.locator('.cassette__result');
  const lookUp = async (code) => {
    await page.locator('#cassette-code').fill(code);
    await page.getByRole('button', { name: 'Look up' }).click();
  };
  // 106253: rows recorded as DX 39-1, which an edge carries.
  await lookUp('106253');
  await expect(out.locator('.match--community').first()).toBeVisible();
  await expect(out.locator('.match__recorded')).toHaveCount(0);
  // 832973: the database's row records 3297; the registry's augmented number records no DX number.
  await lookUp('832973');
  await expect(out.locator('li.match--community .match__recorded')).toHaveText('Recorded DX number: 3297');
  await expect(out.locator('li.match--i3a')).toHaveCount(1);
  await expect(out.locator('li.match--i3a .match__recorded')).toHaveCount(0);
  // Where it is said: in the description, after the source, the name, the tags and the status.
  await lookUp('037840');
  expect(await out.locator('.match').first().ariaSnapshot()).toMatch(/BFD\s*,\s*[^\n,]*XD 200\s*,\s*Fuzzy match\s*,\s*discontinued\s*,\s*Made by Fujifilm[^\n]*Recorded DX number:/);
});

test('a cassette number can be typed with spaces between its digits', async ({ page }) => {
  await page.locator('#cassette-code').fill('0 1 2 7 9 4');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result')).toContainText('79-15');
});

test('Find a film lists each film once, and asks for two characters', async ({ page }) => {
  const status = page.locator('#finder-help');
  // Copies that differ only by cassette number are one row, with the cassette numbers of all, as in the other lists.
  await page.locator('#finder-q').fill('bw400cn');
  const bw = page.locator('.finder__item', { has: page.locator('.match__name', { hasText: /^Kodak Professional BW400CN Film$/ }) });
  await expect(bw).toHaveCount(1);
  await expect(bw.locator('.match__cassette')).toHaveText('Cassette numbers 212794, 312794, 412794');
  // Its "Show barcode" picks the film by the record IDs of all its rows, as the address shows.
  await bw.getByRole('button', { name: 'Show barcode of Kodak Professional BW400CN Film', exact: true }).click();
  await expect(page.locator('#result-title')).toHaveText('Kodak Professional BW400CN Film');
  await expect(page).toHaveURL(/\?dx=79-15\/1&film=bfd-\d+,bfd-\d+,bfd-\d+&lang=en$/);
  // Rows of one film that record different DX numbers are not copies: one for each number.
  await page.locator('#finder-q').fill('agfacolor 100-n');
  const agfa = page.locator('.finder__item', { has: page.locator('.match__name', { hasText: /^AGFA Agfacolor 100-N$/ }) });
  await expect(agfa.locator('.match__dx')).toHaveText(['DX 31-2', 'DX 47-3']);
  // Two rows that differ only by record ID are one film, with their one cassette number once,
  // whose button picks both. (The data has two such rows of SCOTCH COLOR 400AT.)
  await page.locator('#finder-q').fill('scotch color 400at');
  const scotch = page.locator('.finder__item', { has: page.locator('.match__name', { hasText: /^SCOTCH COLOR 400AT scotchcolor$/ }) });
  await expect(scotch.locator('.match__cassette')).toHaveText(['Cassette number 002980', 'Cassette number 002990']);
  await scotch.filter({ has: page.locator('.match__cassette', { hasText: /^Cassette number 002990$/ }) }).getByRole('button', { name: /^Show barcode of / }).click();
  await expect(page).toHaveURL(/&film=bfd-\d+,bfd-\d+&lang=en$/);
  // One letter or digit is not enough to search: each typed over a search that found films.
  for (const q of ['a', '4']) {
    await page.locator('#finder-q').fill('scotch color 400at');
    await expect(scotch).toHaveCount(2);
    await page.locator('#finder-q').fill(q);
    await expect(status).toHaveText('Type at least two characters.');
    await expect(page.locator('.finder__item')).toHaveCount(0);
  }
  // Two are.
  await page.locator('#finder-q').fill('hp');
  await expect(status).toHaveText(/^\d+ films found\.$/);
  await expect(page.locator('.finder__item').first()).toBeVisible();
});

test('Find a film finds a registry film by its maker\'s full name, as its row shows it', async ({ page }) => {
  await page.locator('#finder-q').fill('orwo media gmbh');
  const rows = page.locator('.finder__item');
  await expect(rows.first()).toBeVisible();
  // Each one a registry film whose maker the row names so.
  await expect(rows.locator('.source-tag--community')).toHaveCount(0);
  const makers = await rows.locator('.match__facts').allTextContents();
  expect(makers.length).toBe(await rows.count());
  expect(new Set(makers)).toEqual(new Set(['ORWO Media GmbH.']));
});

test('Find a film lists every cassette number of films without a DX number, and names typed as one word', async ({ page }) => {
  // Kodak's five "augmented" cassette numbers for Jean Coutu are all shown,
  // as the registry lists them and as The Big Film Database does.
  await page.locator('#finder-q').fill('jean coutu');
  await expect(page.locator('#finder-help')).toHaveText('10 films found.');
  await expect(page.locator('.finder__item .source-tag--i3a')).toHaveCount(5);
  await page.locator('#finder-q').fill('tmax400');
  await expect(page.locator('.finder__item').first()).toContainText('KODAK T-MAX 400 Professional Film');
});

test('Find a film reads letters of another script typed against digits as a word of their own', async ({ page }) => {
  const status = page.locator('#finder-help');
  // What a search says and lists: the box is emptied first, as the reply to one search may read like the last one's.
  const search = async (q) => {
    await page.locator('#finder-q').fill('');
    await expect(status).toHaveText('Type at least two characters.');
    await page.locator('#finder-q').fill(q);
    await expect(status).not.toHaveText('Type at least two characters.');
    return { said: await status.textContent(), films: await page.locator('.finder__item .match__name').allTextContents() };
  };
  // A name the database also gives in such letters, with a number right after them: whichever row has one now.
  const name = await page.evaluate(() => {
    const { createLookup, data, communityData, index, customData } = window.DX;
    for (const film of createLookup(data, communityData, index, customData).community) {
      const m = /([^\P{L}a-zA-Z\u00c0-\u024f]{2,})(\d{2,})/u.exec(film.name);
      if (m) return { letters: m[1], digits: m[2] };
    }
    return null;
  });
  expect(name, 'no row has such a name any more: use made-up rows here').not.toBeNull();
  // The digits alone find many films; with the letters typed apart, only the films that have both.
  const digits = await search(name.digits);
  const apart = await search(`${name.letters} ${name.digits}`);
  expect(apart.said).toMatch(/^\d+ films? found\.$/);
  expect(apart.films.length).toBeGreaterThan(0);
  expect(parseInt(apart.said, 10)).toBeLessThan(parseInt(digits.said, 10));
  // Typed together, in either order, they find the same films. Which comes first is another matter:
  // a name that has them written together comes before one that has them apart.
  const films = ({ said, films: names }) => ({ said, films: [...names].sort() });
  expect(apart.films.length).toBeLessThan(25); // all of them on the first page
  for (const q of [name.letters + name.digits, name.digits + name.letters]) expect(films(await search(q)), q).toEqual(films(apart));
  // Letters that no film has find nothing, rather than every film with the number.
  expect((await search('㐀㐁400')).said).toBe('Nothing matches “㐀㐁400”. Try fewer words, or part of the name.');
});

test('Find a film\'s box stands under its label, also where the two would fit on one line', async ({ page }) => {
  // One column from 900 px down: from 780 px up, wider than the label and the box together.
  for (const width of [390, 780, 820, 900, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const [label, box] = await page.evaluate(() => ['label[for="finder-q"]', '#finder-q'].map((sel) => document.querySelector(sel).getBoundingClientRect().toJSON()));
    expect(box.top, `${width} px`).toBeGreaterThanOrEqual(label.bottom);
    expect(Math.abs(box.left - label.left), `${width} px`).toBeLessThan(1);
  }
});

test('after Back loads the page again, the code list\'s filters are the ones its list shows', async ({ page }) => {
  const rows = page.locator('.products-table tbody tr:visible');
  const count = page.locator('#codes p[aria-live]');
  await page.locator('#ref-maker').selectOption({ label: 'Eastman Kodak' });
  await page.locator('#ref-part1').selectOption('79');
  await page.locator('#ref-status').selectOption('gone');
  await expect(count).toHaveText(/^\d+ registered products\.$/);
  await expect(rows).not.toHaveCount(386);
  await page.goto('/sources.html');
  await page.goBack();
  await expect(page.locator('#ref-maker')).toHaveValue('');
  await expect(page.locator('#ref-part1')).toHaveValue('');
  await expect(page.locator('#ref-status')).toHaveValue('');
  // Every Part 1 number is offered again, not Kodak's alone.
  await expect(page.locator('#ref-part1 option')).toHaveCount(92);
  await expect(rows).toHaveCount(386);
  await expect(count).toBeEmpty();
});

test('the code list names every "Show" with its film, also those of films without a code to show', async ({ page }) => {
  // Shanghai's four brands, listed without a Part 2, which their rows say.
  await page.locator('#ref-part1').selectOption('88');
  const rows = page.locator('.products-table tbody tr:visible');
  await expect(rows).toHaveCount(4);
  await expect(rows.locator('td.num')).toHaveText(['88-?', '88-?', '88-?', '88-?']);
  await expect(rows.first().locator('.products-table__why')).toHaveText('Part 2 not identified in the registry');
  for (const name of ['RAINBOW', 'SEAGULL', 'SHANGHAI', 'SHENGUANG']) {
    await expect(page.getByRole('button', { name: `Show the barcode of ${name}`, exact: true })).toBeDisabled();
  }
});

test('the code list has no text box: films are searched in Find a film, and the list is filtered by its three menus', async ({ page }) => {
  await expect(page.locator('#reference-ui .assign-table')).toBeVisible();
  await expect(page.locator('#reference-ui input')).toHaveCount(0);
  await expect(page.locator('#reference-ui .ref-filters label')).toHaveText(['Manufacturer', 'Part 1', 'Status in 2008']);
  await expect(page.locator('#reference-ui .ref-filters select')).toHaveCount(3);
  // No button of its own shows every Part 1 number again: the menu's first choice does. (The one button
  // among the menus clears all three.)
  await expect(page.locator('#reference-ui .ref-filters button:not(.ref-reset)')).toHaveCount(0);
  await expect(page.locator('#ref-part1 option').first()).toHaveText('All');
});

test('the code list\'s Part 1 menu and its manufacturer menu always go together', async ({ page }) => {
  const rows = page.locator('.products-table tbody tr:visible');
  const count = page.locator('#codes p[aria-live]');
  const maker = page.locator('#ref-maker');
  const part1 = page.locator('#ref-part1');
  const numbers = () => part1.locator('option').evaluateAll((options) => options.slice(1).map((o) => Number(o.value)));
  // Every assigned number at first, in order, each one a button in the table of manufacturers.
  await expect(page.locator('.assign-table .num-chip')).toHaveCount(91); // the list is built once the page is drawn
  const chips = await page.locator('.assign-table .num-chip').evaluateAll((buttons) => buttons.map((b) => Number(b.dataset.part1)).sort((a, b) => a - b));
  expect(await numbers()).toEqual(chips);
  // A manufacturer chosen: its own numbers only, those of its row in the table.
  const rowOf = (name) => page.locator('.assign-table tbody tr').filter({ has: page.locator('th', { hasText: name }) }).locator('.num-chip').evaluateAll((buttons) => buttons.map((b) => Number(b.dataset.part1)));
  await maker.selectOption({ label: 'Harman Technologies' });
  expect(await numbers()).toEqual(await rowOf('Harman Technologies'));
  expect(await numbers()).toEqual([105, 106, 107, 108, 109, 110]);
  await expect(part1).toHaveValue('');
  await expect(rows).toHaveCount(29);
  await expect(count).toHaveText('29 registered products.');
  // One of them chosen stays when its manufacturer is chosen again, or all of them.
  await part1.selectOption('109');
  await expect(rows).toHaveCount(15);
  await maker.selectOption('');
  await expect(part1).toHaveValue('109');
  expect(await numbers()).toEqual(chips);
  await expect(rows).toHaveCount(15);
  await maker.selectOption({ label: 'Harman Technologies' });
  await expect(part1).toHaveValue('109');
  await expect(rows).toHaveCount(15);
  // Another manufacturer: the number goes, as it is not one of its own, and the menu shows its first choice again.
  await maker.selectOption({ label: 'Eastman Kodak' });
  await expect(part1).toHaveValue('');
  await expect(part1.locator('option:checked')).toHaveText('All');
  expect(await numbers()).toEqual(await rowOf('Eastman Kodak'));
  await expect(rows).toHaveCount(91);
  await expect(count).toHaveText('91 registered products.');
  // A number of another manufacturer chosen in the table: the manufacturer goes back to all.
  await page.getByRole('button', { name: 'Part 1 number 109: show its products' }).click();
  await expect(maker).toHaveValue('');
  await expect(part1).toHaveValue('109');
  expect(await numbers()).toEqual(chips);
  await expect(rows).toHaveCount(15);
  // One of the manufacturer chosen: it stays.
  await maker.selectOption({ label: 'Harman Technologies' });
  await page.getByRole('button', { name: 'Part 1 number 108: show its products' }).click();
  await expect(maker).toHaveValue(await maker.locator('option', { hasText: 'Harman Technologies' }).getAttribute('value'));
  await expect(part1).toHaveValue('108');
  await expect(rows).toHaveCount(10);
  // Whatever the two menus say, every row listed is of that manufacturer and has that number.
  // (Numbers with products: one without lists no row to look at.)
  for (const [label, n] of [['FUJIFILM Corporation', '12'], ['KONICA MINOLTA', '50'], ['Agfa-Gevaert', '45']]) {
    await maker.selectOption({ label });
    await part1.selectOption(n);
    const listed = await rows.evaluateAll((trs) => trs.map((tr) => [tr.children[0].textContent.split('-')[0], tr.children[2].textContent]));
    expect(listed.length, `${label}, ${n}`).toBeGreaterThan(0);
    expect(listed.every(([number, name]) => number === n && name === label), `${label}, ${n}`).toBe(true);
  }
});

test('with the text half as large again, the code list\'s menus are no wider than a 320 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.locator('.products-table tbody tr')).toHaveCount(386); // the list is built once the page is drawn
  // As with a browser set to a 24 px default font size: a menu is as wide as its longest choice, unless that is wider than its row.
  await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });
  const past = await page.locator('#reference-ui .ref-filters').evaluate((row) => [...row.querySelectorAll('select')]
    .map((menu) => Math.round(menu.getBoundingClientRect().right - row.getBoundingClientRect().right)).filter((by) => by > 0));
  expect(past).toEqual([]);
  // … and with them the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('the code list counts what its filters leave, and the whole list once, above them', async ({ page }) => {
  const rows = page.locator('.products-table tbody tr:visible');
  const count = page.locator('#codes p[aria-live]');
  const total = page.locator('#reference-ui .ref-head > p');
  // Nothing chosen: the whole list, counted once.
  await expect(rows).toHaveCount(386);
  await expect(total).toHaveText('386 registered products in all.');
  await expect(count).toBeEmpty();
  expect(await page.locator('#codes').getByText('386').count()).toBe(1);
  // The count of the list as filtered keeps its line, so the list does not move when it speaks.
  const top = () => page.locator('.products-table').evaluate((table) => table.getBoundingClientRect().top + scrollY);
  const before = await top();
  await page.locator('#ref-part1').selectOption('79');
  await expect(count).toHaveText('8 registered products.');
  expect(await top()).toBe(before);
  // The line names no Part 1 number or manufacturer: the menus above it show them.
  await expect(count).not.toContainText('79');
  await expect(page.locator('#ref-part1 option:checked')).toHaveText('79');
  // One film is one product, whichever menu leaves it.
  await page.locator('#ref-part1').selectOption('9');
  await expect(count).toHaveText('1 registered product.');
  await page.locator('#ref-part1').selectOption('');
  await page.locator('#ref-maker').selectOption({ label: 'ERA Photo' });
  await expect(count).toHaveText('1 registered product.');
  // A number assigned with no product listed, and a status no product of a manufacturer has.
  await page.locator('#ref-maker').selectOption({ label: 'Eastman Kodak' });
  await page.locator('#ref-part1').selectOption('13');
  await expect(rows).toHaveCount(0);
  await expect(count).toHaveText('No registered products match these filters.');
  await page.locator('#ref-maker').selectOption({ label: 'Harman Technologies' });
  await page.locator('#ref-status').selectOption('live');
  await expect(rows).toHaveCount(0);
  await expect(count).toHaveText('No registered products match these filters.');
  // The whole list's count stays as it is throughout.
  await expect(total).toHaveText('386 registered products in all.');
  await page.locator('#ref-maker').selectOption('');
  await page.locator('#ref-status').selectOption('');
  await expect(rows).toHaveCount(386);
  await expect(count).toBeEmpty();
});

test('the code list offers "Clear filters" beside its menus while a menu is chosen: it brings back the whole list', { tag: '@phone' }, async ({ page, isMobile }) => {
  const rows = page.locator('.products-table tbody tr:visible');
  const count = page.locator('#codes p[aria-live]');
  const link = page.locator('#reference-ui .ref-reset');
  const menus = ['#ref-maker', '#ref-part1', '#ref-status'];
  const top = () => page.locator('.products-table').evaluate((table) => table.getBoundingClientRect().top + scrollY);
  // Where the link stands among the menus, and against the last of them.
  const place = () => page.evaluate(() => {
    const box = (el) => el.getBoundingClientRect().toJSON();
    const filters = document.querySelector('#reference-ui .ref-filters');
    const button = document.querySelector('#reference-ui .ref-reset');
    return { link: box(button), menu: box(document.getElementById('ref-status')), filters: box(filters), last: button === filters.lastElementChild, gap: parseFloat(getComputedStyle(filters).rowGap) };
  });
  await expect(rows).toHaveCount(386);
  const before = await top();
  const every = await page.locator('#ref-part1 option').count();
  // Nothing chosen: nothing to clear, and no link.
  await expect(link).toBeHidden();
  // Any one of the menus brings it, after the last menu. Where that menu's row has room for it, the list
  // below stays where it is; where it has none, the link takes a row of its own and the list is that much lower.
  for (const [menu, choice] of [['#ref-maker', { label: 'Eastman Kodak' }], ['#ref-part1', '79'], ['#ref-status', 'gone']]) {
    await page.locator(menu).selectOption(choice);
    await expect(link).toBeVisible();
    const at = await place();
    expect(at.last).toBe(true);
    const beside = Math.abs(at.link.bottom - at.menu.bottom) < 1;
    if (!isMobile) expect(beside, menu).toBe(true);
    if (beside) expect(at.link.left, menu).toBeGreaterThan(at.menu.right);
    else expect(Math.abs(at.link.left - at.filters.left), menu).toBeLessThan(1);
    expect(await top(), menu).toBe(beside ? before : before + at.link.height + at.gap);
    await page.locator(menu).selectOption('');
    await expect(link).toBeHidden();
    expect(await top(), menu).toBe(before);
  }
  // It says what it does, and that is its name for screen readers too.
  await page.locator('#ref-maker').selectOption({ label: 'Eastman Kodak' });
  await page.locator('#ref-part1').selectOption('79');
  await page.locator('#ref-status').selectOption('gone');
  await expect(count).toHaveText('7 registered products.');
  await expect(link).toHaveText('Clear filters');
  await expect(page.locator('#reference-ui').getByRole('button', { name: 'Clear filters', exact: true })).toHaveCount(1);
  // About as tall as a menu (Safari's are a little taller), so that its words stand level with theirs
  // wherever it stands beside one; no smaller than a finger needs.
  const at = await place();
  expect(at.link.height).toBeGreaterThanOrEqual(40);
  expect(Math.abs(at.link.height - at.menu.height)).toBeLessThanOrEqual(6);
  expect(at.link.width).toBeGreaterThanOrEqual(24);
  // The count's line holds the count alone.
  await expect(page.locator('#reference-ui .ref-count-row > *')).toHaveCount(1);
  // It sets every menu back, the Part 1 menu to all its numbers again, and the list to the whole one.
  await link.click();
  for (const menu of menus) await expect(page.locator(menu)).toHaveValue('');
  await expect(page.locator('#ref-part1 option')).toHaveCount(every);
  await expect(rows).toHaveCount(386);
  await expect(count).toBeEmpty();
  // The link has gone with the choices: keyboard focus carries on at the first menu.
  await expect(link).toBeHidden();
  await expect(page.locator('#ref-maker')).toBeFocused();
  expect(await top()).toBe(before);
  // A number chosen in the table of manufacturers is a choice too; the keyboard works the link as a click does.
  await page.locator('.num-chip[data-part1="109"]').click();
  await expect(page.locator('#ref-part1')).toHaveValue('109');
  await expect(link).toBeVisible();
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#ref-part1')).toHaveValue('');
  await expect(rows).toHaveCount(386);
  await expect(page.locator('#ref-maker')).toBeFocused();
});

test('"Clear filters" moves the page no further than it takes to show the Manufacturer menu, with its label', { tag: '@phone' }, async ({ page }) => {
  const link = page.locator('#reference-ui .ref-reset');
  await expect(page.locator('.products-table tbody tr')).toHaveCount(386);
  // Where the menu and its label stand, where the part of the screen begins
  // that the header leaves free, and the room the page keeps above what it scrolls to.
  const look = () => page.evaluate(() => {
    const header = document.querySelector('.site-header');
    return {
      y: scrollY,
      top: document.getElementById('ref-maker').closest('.field').getBoundingClientRect().top,
      free: getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().bottom : 0,
      room: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
    };
  });
  // The menu in view: the page stays where it is.
  await page.locator('#ref-status').selectOption('live');
  await page.locator('#ref-maker').evaluate((menu) => menu.closest('.field').scrollIntoView({ block: 'center' }));
  let before = await look();
  await link.click();
  await expect(page.locator('#ref-maker')).toBeFocused();
  expect((await look()).y).toBe(before.y);
  // The page scrolled until the link is the first thing under the header (or
  // as near to that as the page's end lets it come), the Manufacturer menu or
  // its label out of view above it: the page moves back just far enough to
  // show the menu with its label, not half a screen.
  await page.locator('#ref-status').selectOption('live');
  await page.evaluate(() => {
    const header = document.querySelector('.site-header');
    const free = getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().bottom : 0;
    scrollBy(0, document.querySelector('#reference-ui .ref-reset').getBoundingClientRect().top - free - 4);
  });
  before = await look();
  expect(before.top).toBeLessThan(before.free);
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page.locator('#ref-maker')).toBeFocused();
  const after = await look();
  expect(Math.abs(after.top - after.room)).toBeLessThan(1);
  expect(after.top).toBeGreaterThanOrEqual(after.free);
});

test('the cassette helper shows whose Part 1 an augmented number adds to, without claiming the cassette for that maker', async ({ page }) => {
  // 854011: 5401 = 16 × 337 + 9, and 337 = 81 + 256; The Big Film Database
  // lists Rollei Retro 400S, made by Agfa-Gevaert, under this number.
  await page.locator('#cassette-code').fill('854011');
  await page.getByRole('button', { name: 'Look up' }).click();
  const result = page.locator('.cassette__result');
  await expect(result).toContainText('Part 1 337 is 81 + 256. Part 1 = 81 is assigned to Eastman Kodak');
  await expect(result).not.toContainText('belongs to');
  // Above 8191 there is no DX number: others share only the digits.
  await page.locator('#cassette-code').fill('091003');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(result).toContainText('above 8191');
  await expect(result).not.toContainText('same DX number');
});

test('cassette input is validated', async ({ page }) => {
  await page.locator('#cassette-code').fill('12');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('#cassette-help')).toContainText('exactly six digits');
  await expect(page.locator('.cassette__said')).toBeEmpty();
  await page.locator('#cassette-code').fill('832973');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result')).toContainText('KODAK Gold 100 Film for Jean Coutu Pharmacies in Canada');
  // Screen readers are told where the result is; the help under the field stays.
  await expect(page.locator('.cassette__said')).toHaveText('The result is below.');
  await expect(page.locator('#cassette-help')).toHaveText('Printed between the barcode and the film slot.');
  // A wrong number next empties it, so that the next result is said again.
  await page.locator('#cassette-code').fill('12');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__said')).toBeEmpty();
  // Also when it comes before the good number's message: that is not said under the error.
  const saidAfter = await page.evaluate(async () => {
    const input = document.getElementById('cassette-code');
    input.value = '105514';
    input.form.requestSubmit();
    input.value = '12';
    input.form.requestSubmit();
    await new Promise((resolve) => setTimeout(resolve, 300)); // after the message's own timer
    return document.querySelector('.cassette__said').textContent;
  });
  expect(saidAfter).toBe('');
  await page.locator('#cassette-code').fill('832973');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__said')).toHaveText('The result is below.');
  // An augmented number (Annex A.4) names its maker, not a DX number.
  await expect(page.locator('.cassette__result')).toContainText('3297 = 16 × 206 + 1: an augmented number');
  await expect(page.locator('.cassette__result .readout__value').nth(1)).toHaveText('—');
  await expect(page.locator('.cassette__result')).toContainText('Part 1 206 is 78 + 128. Part 1 = 78 is assigned to Eastman Kodak');
  await expect(page.locator('.cassette__result').getByRole('button', { name: 'Show barcode' })).toHaveCount(0);
  // The same film in another roll length: the registry's record of it, as a fuzzy match.
  await page.locator('#cassette-code').fill('832974');
  await page.getByRole('button', { name: 'Look up' }).click();
  const registry = page.locator('.cassette__result .match--i3a');
  await expect(registry.locator('.match__name')).toHaveText('KODAK Gold 100 Film for Jean Coutu Pharmacies in Canada');
  await expect(registry.locator('.pill--near')).toHaveText('Fuzzy match');
  await expect(registry.locator('mark')).toHaveText('3297');
  // What the registry's row is, said apart from its source, name and tags.
  await expect(registry.locator('.match__facts')).toHaveText('Kodak’s “augmented” cassette number (ISO 1007, Annex A.4), outside the normal DX range.');
  expect(await registry.ariaSnapshot()).toMatch(/I3A\s*,\s*KODAK Gold 100[^\n,]*Canada\s*,\s*Fuzzy match\s*,\s*Kodak’s/);
  await page.locator('#cassette-code').fill('753914');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result')).toContainText('Part 1 336 is 80 + 256');
  await expect(page.locator('.cassette__result')).toContainText('CineStill');
  await expect(page.locator('.cassette__result').getByRole('button', { name: 'Show barcode' })).toHaveCount(0);
  await page.locator('#cassette-code').fill('012790');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.locator('.cassette__result')).toContainText('1–8 exposures');
  await expect(page.locator('.cassette__result')).toContainText('Wikipedia lists an older meaning: 72 exposures.');
  // Between two good lookups, too, the message is emptied before it is said again.
  const said = page.locator('.cassette__said');
  await expect(said).toHaveText('The result is below.');
  await said.evaluate((el) => {
    window.saidLog = [];
    new MutationObserver(() => window.saidLog.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await page.locator('#cassette-code').fill('105514');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(said).toHaveText('The result is below.');
  expect(await page.evaluate(() => window.saidLog)).toEqual(['', 'The result is below.']);
});

test('the code list filters by Part 1 number, and keyboard focus goes to what it shows', async ({ page }) => {
  const rows = page.locator('.products-table tbody tr:visible');
  const count = page.locator('#codes p[aria-live]');
  await expect(rows).toHaveCount(386);
  await page.getByRole('button', { name: 'Part 1 number 109: show its products' }).click();
  await expect(rows).toHaveCount(15);
  await expect(count).toHaveText('15 registered products.');
  await expect(count).toBeFocused();
  // The menu above the list shows the number chosen in the table, and shows every number again.
  const menu = page.locator('#ref-part1');
  await expect(menu).toHaveValue('109');
  await expect(menu.locator('option:checked')).toHaveText('109');
  await menu.selectOption({ label: 'All' });
  await expect(rows).toHaveCount(386);
  await expect(count).toBeEmpty();
  // The status the registry states: Harman's section and Agfa's first list state none.
  await page.locator('#ref-status').selectOption('live');
  await expect(rows).toHaveCount(163);
  await expect(count).toHaveText('163 registered products.');
  await page.locator('#ref-status').selectOption('gone');
  await expect(rows).toHaveCount(55);
  await page.locator('#ref-status').selectOption('');
  await menu.selectOption('109');
  const hp5 = rows.filter({ has: page.locator('td.num', { hasText: /^109-7$/ }) });
  await expect(hp5).toHaveCount(1);
  await expect(hp5.locator('.pill')).toHaveCount(0);
});

test('a Part 1 number chosen in the table of manufacturers brings the head of the list into view, clear of the header, at once under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const total = page.locator('#reference-ui .ref-head > p');
  const count = page.locator('#codes p[aria-live]');
  // The table's first number, the farthest from the list.
  const chip = page.locator('.assign-table .num-chip').first();
  await chip.scrollIntoViewIfNeeded();
  await expect(page.locator('#ref-maker')).not.toBeInViewport();
  // No smooth scrolling to wait for: the page has moved by the time the click is over.
  const moved = await chip.evaluate((button) => {
    const from = scrollY;
    button.click();
    return scrollY - from;
  });
  expect(moved).toBeGreaterThan(0);
  await expect(count).toBeFocused();
  await expect(page.locator('#ref-part1')).toHaveValue(await chip.getAttribute('data-part1'));
  // The whole count, the three menus and the count of what is listed, below the header.
  for (const part of [total, page.locator('#ref-maker'), page.locator('#ref-part1'), page.locator('#ref-status'), count]) await expect(part).toBeInViewport({ ratio: 1 });
  const [top, headerBottom] = await total.evaluate((line) => [line.getBoundingClientRect().top, document.querySelector('.site-header').getBoundingClientRect().bottom]);
  expect(top).toBeGreaterThanOrEqual(headerBottom);
});

test('a registry film is said to be in production in 2008, or discontinued, only where the registry says so', async ({ page }) => {
  await page.goto('/?dx=109-7/1');
  const hp5 = page.locator('#result .match--i3a').first();
  await expect(hp5.locator('.match__name')).toHaveText('HP5');
  await expect(hp5.locator('.pill')).toHaveCount(0);
  await page.goto('/?dx=31-1/1');
  await expect(page.locator('#result .match--i3a .match__name').first()).toHaveText('Perutz Primera 200 (until 12/2001)');
  await expect(page.locator('#result .match--i3a .pill')).toHaveCount(0);
  await page.goto('/?dx=96-12/1');
  await expect(page.locator('#result .match--i3a .pill').first()).toHaveText('in production in 2008');
  // One-bar corrections name a number's films as the heading would: all four
  // brands Shanghai General lists under Part 1 = 88, whose Part 2 it never gave.
  await page.goto('/?bits=1010101011000000110000010010101');
  const shanghai = page.locator('#result .fix__what').filter({ hasText: '88-11' });
  await expect(shanghai).toContainText('SHENGUANG');
  await expect(shanghai).toContainText('RAINBOW');
  // A distributor's name that ends in a period gets no second one either.
  await page.goto('/?dx=39-1/1');
  const more = page.locator('#result').getByRole('button', { name: /^Show all/ });
  if (await more.count()) await more.first().click();
  await expect(page.locator('#result')).toContainText('sold by Walgreens Co.');
  await expect(page.locator('#result')).not.toContainText('Co..');
  // A maker's name that ends in a period gets no second one.
  await page.goto('/?dx=2-0/1');
  await expect(page.locator('#result')).toContainText('Part 1 = 2 is assigned to KONICA MINOLTA PHOTO IMAGING, INC.');
  await expect(page.locator('#result')).not.toContainText('INC..');
  // Known only from the community list: named after the entry with the
  // highest score, here one whose cassette carries DX 2-0 and with no note.
  await expect(page.locator('#result-title')).toHaveText('Sakuracolor SR-100 Dx coded');
  // Not after a rebrand whose note names the film: DX 12-7 is Fuji's own, not Tudor's.
  await page.goto('/?dx=12-7/1');
  await expect(page.locator('#result-title')).toHaveText('Fujicolor Super HGII100');
});

test('the last "Show more" of the search hands focus to the first film it brought', async ({ page }) => {
  await page.locator('#finder-q').fill('portra');
  const more = page.getByRole('button', { name: /^Show \d+ more$/ });
  await expect(more).toBeVisible();
  while (await more.isVisible()) await more.click();
  await expect(page.locator('.finder__item:focus')).toHaveCount(1);
});

test('a shown code says where it came from, with a way back there', async ({ page }) => {
  // No smooth scrolling to wait for at each step.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const bar = page.locator('#source');
  await page.goto('/');
  await expect(bar).toBeHidden();
  await page.locator('.examples .chip').first().click();
  await expect(bar).toHaveText('Example: Kodak BW400CN, frame 23');

  // Back goes to the button used, to carry on with the next film; once its
  // list no longer shows it, to the field (or the code list's heading).
  await page.locator('#finder-q').fill('hp5 plus');
  const found = page.locator('.finder__item').first().getByRole('button', { name: /^Show barcode/ });
  await found.click();
  await expect(bar).toContainText('From Find a film: HP5 PLUS, frame 1');
  await bar.getByRole('button', { name: 'Back to the search' }).click();
  await expect(found).toBeFocused();
  await page.locator('#finder-q').fill('fp4 plus');
  await expect(page.locator('.finder__item').first()).toContainText('FP4 PLUS');
  await bar.getByRole('button', { name: 'Back to the search' }).click();
  await expect(page.locator('#finder-q')).toBeFocused();

  await page.locator('#cassette-code').fill('017563');
  await page.getByRole('button', { name: 'Look up' }).click();
  const row = page.locator('.cassette__result .match').first().getByRole('button');
  await row.click();
  await expect(bar).toContainText('From a cassette number: 017563, frame 1');
  await bar.getByRole('button', { name: 'Back to the cassette number' }).click();
  await expect(row).toBeFocused();
  // A row of a folded list, folded again since.
  await page.locator('#cassette-code').fill('106253');
  await page.getByRole('button', { name: 'Look up' }).click();
  const folded = page.locator('.cassette__result details').first();
  await folded.locator('summary').click();
  await folded.locator('.match').first().getByRole('button').click();
  await expect(bar).toContainText('From a cassette number: 106253, frame 1');
  await folded.locator('summary').click();
  await bar.getByRole('button', { name: 'Back to the cassette number' }).click();
  await expect(page.locator('#cassette-code')).toBeFocused();

  const listed = page.locator('#reference-ui button.tool--small:not([disabled])').first();
  await listed.click();
  await expect(bar).toContainText('From the code list:');
  await bar.getByRole('button', { name: 'Back to the code list' }).click();
  await expect(listed).toBeFocused();
  await page.locator('#ref-maker').selectOption({ label: 'Harman Technologies' });
  await bar.getByRole('button', { name: 'Back to the code list' }).click();
  await expect(page.locator('#codes-title')).toBeFocused();
  // Its row shown again, Back comes to that button again.
  await page.locator('#ref-maker').selectOption('');
  await bar.getByRole('button', { name: 'Back to the code list' }).click();
  await expect(listed).toBeFocused();

  // Edits are marked; × hides the bar and keeps the code; Clear takes it away too.
  await page.locator('#strip .track--data [data-cell="8"]').click();
  await expect(bar).toContainText('edited since');
  const code = page.url();
  await bar.getByRole('button', { name: 'Hide where this code came from' }).click();
  await expect(bar).toBeHidden();
  expect(page.url()).toBe(code);
  await page.goto('/?dx=79-15/23');
  await expect(bar).toBeHidden(); // a shared link has no bar
  await page.locator('#finder-q').fill('hp5 plus');
  await page.locator('.finder__item').first().getByRole('button', { name: /^Show barcode/ }).click();
  await page.locator('#clear').click();
  await expect(bar).toBeHidden();
});

test('Back comes to the button used last, also when it showed the same code again from a list drawn anew', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const bar = page.locator('#source');
  const back = (name) => bar.getByRole('button', { name }).click();
  // Find a film: the same film's button after the search is run again.
  const first = page.locator('.finder__item').first();
  await page.locator('#finder-q').fill('hp5 plus');
  await first.getByRole('button', { name: 'Show barcode of HP5 PLUS', exact: true }).click();
  await page.locator('#finder-q').fill('fp4 plus');
  await expect(first.locator('.match__name')).toHaveText('FP4 PLUS');
  await page.locator('#finder-q').fill('hp5 plus');
  await expect(first.locator('.match__name')).toHaveText('HP5 PLUS');
  const again = first.getByRole('button', { name: 'Show barcode of HP5 PLUS', exact: true });
  await again.click();
  await back('Back to the search');
  await expect(again).toBeFocused();
  // The cassette helper: the same row's button after Look up again.
  const row = page.locator('.cassette__result .match').first().getByRole('button');
  for (let n = 0; n < 2; n++) {
    await page.locator('#cassette-code').fill('106253');
    await page.getByRole('button', { name: 'Look up' }).click();
    await row.click();
  }
  await back('Back to the cassette number');
  await expect(row).toBeFocused();
  // The code list: the same film's "Show" after another filter.
  const listed = page.locator('.products-table tbody tr:visible').first().getByRole('button');
  await page.locator('#ref-maker').selectOption({ label: 'Harman Technologies' });
  await expect(listed).toHaveAccessibleName('Show the barcode of H 125');
  await listed.click();
  await page.locator('#ref-part1').selectOption('108');
  await expect(listed).toHaveAccessibleName('Show the barcode of H 125');
  await listed.click();
  await back('Back to the code list');
  await expect(listed).toBeFocused();
  // "Know the number already?": its own button.
  const direct = page.locator('.direct').getByRole('button', { name: 'Show barcode' });
  await page.locator('#direct-dx').fill('79-15');
  await direct.click();
  await expect(bar).toContainText('From Find a film: DX 79-15, frame 1');
  await back('Back to the search');
  await expect(direct).toBeFocused();
});

test('Back brings the button used into view, clear of the header', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no smooth scrolling to wait for
  const bar = page.locator('#source');
  await page.locator('#cassette-code').fill('106253');
  await page.getByRole('button', { name: 'Look up' }).click();
  const used = page.locator('.cassette__result div.source-block .match').last().getByRole('button');
  await used.click();
  await expect(page.locator('#result-title')).toBeFocused();
  await bar.getByRole('button', { name: 'Back to the cassette number' }).click();
  await expect(used).toBeFocused();
  await expect(used).toBeInViewport({ ratio: 1 });
  const [top, headerBottom] = await used.evaluate((b) => [b.getBoundingClientRect().top, document.querySelector('.site-header').getBoundingClientRect().bottom]);
  expect(top).toBeGreaterThanOrEqual(headerBottom);
});
