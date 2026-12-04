/*
 * Result panel: what the bars on the strip mean, in plain language, with the
 * raw fields underneath. Every change draws it again, but for the parts an
 * edit leaves as they are (renderResult).
 */
(function (root) {
  'use strict';
  const { h, icon, reconcile } = root.DX.dom;
  const codec = root.DX.codec;
  const i18n = root.DX.i18n;
  const t = i18n.t;

  const PREVIEW = 6;

  function rangeText(from, to) {
    return from === to ? String(from) : `${from}–${to}`;
  }

  /**
   * A source's own words, as it wrote them: on a page in another language
   * marked as English, which nearly all of them are (WCAG 3.1.2), unless
   * written in Chinese or Japanese, or without letters at all (years).
   */
  function source(text) {
    if (i18n.current === 'en' || !/[a-z]/i.test(text) || /[\u3040-\u30ff\u3400-\u9fff]/.test(text)) return text;
    return h('span', { lang: 'en' }, text);
  }

  /** The years an entry gives, in pieces (i18n.parts), or none. */
  function years(entry) {
    const from = entry.from ? source(entry.from) : '';
    const to = entry.to ? source(entry.to) : '';
    if (!from && !to) return null;
    if (from && !to) return entry.availability === 'on the market' ? i18n.parts('{from} to today', { from }) : i18n.parts('from {from}', { from });
    if (!from) return i18n.parts('until {to}', { to });
    return i18n.parts('{from} to {to}', { from, to });
  }

  /** The availability values of dx-lookup.js, as shown. */
  function availabilityLabel(value) {
    return {
      discontinued: t('discontinued'),
      'possibly discontinued': t('possibly discontinued'),
      'on the market': t('on the market'),
    }[value] || value;
  }

  /**
   * Everything filmItem shows of a database row or of a custom film, except
   * the cassette number: rows alike in this look like one film. Its source
   * comes first: a custom film is never one with a database row.
   */
  function communityKey(e) {
    return JSON.stringify([e.source, e.extract, e.name, e.manufacturer, e.original, e.reliability, e.country, e.from, e.to, e.distributor, e.availability]);
  }

  /**
   * Ranked rows ({ e, related }) as the films a list shows, in their order:
   * the database's rows that differ only by cassette number (communityKey)
   * go together, where the first of them comes, with the record IDs (`ids`)
   * and cassette numbers of all, and so do the custom films' lines; a
   * registry row stays a film of its own. As
   * [{ film, source, related, picked }]: `related` as for its first row, and
   * `picked` if the record ID of any of its rows is in `chosen`.
   */
  function collate(rows, chosen = new Set()) {
    const films = [];
    const groups = new Map();
    for (const { e, related } of rows) {
      const picked = chosen.has(e.id);
      if (e.source === 'i3a') {
        films.push({ film: e, source: 'i3a', related, picked });
        continue;
      }
      const known = groups.get(communityKey(e));
      if (known) {
        known.film.ids.push(e.id);
        if (e.full && !known.film.cassettes.includes(e.full)) known.film.cassettes.push(e.full);
        known.picked = known.picked || picked;
      } else {
        const film = { film: Object.assign({}, e, { ids: [e.id], cassettes: e.full ? [e.full] : [] }), source: e.source, related, picked };
        groups.set(communityKey(e), film);
        films.push(film);
      }
    }
    return films;
  }

  /**
   * `text` with its cassette numbers marked where they match what was looked
   * up: whole where one is `whole`, the cassette number looked up; else its
   * middle four digits where they are `digits`, the digits of the DX number,
   * which a row only related by digits can share with what was looked up.
   */
  function sharedDigits(text, digits, whole) {
    const pieces = [];
    let last = 0;
    for (const m of text.matchAll(/\d{6}/g)) {
      if (whole && m[0] === whole) {
        pieces.push(text.slice(last, m.index), h('mark', { class: 'shared' }, m[0]));
        last = m.index + 6;
      } else if (digits && m[0].slice(1, 5) === digits) {
        pieces.push(text.slice(last, m.index + 1), h('mark', { class: 'shared' }, m[0].slice(1, 5)));
        last = m.index + 5;
      }
    }
    pieces.push(text.slice(last));
    return pieces.filter((piece) => piece !== '');
  }

  function sensitizerName(s) {
    return s ? s.name : '';
  }

  // Antoine Mérino's edition of The Big Film Database looks up a DX number on
  // its site, with pictures of the films. Community matches link there
  // once for their number, not once per film. (The pictures are not ours to
  // copy: research/04.)
  const BFD_SEARCH = 'https://thebigfilmdatabase.merinorus.com/search?dx_number=';

  /** A link to this DX number on The Big Film Database's site. */
  function bfdLink(part1, part2) {
    if (part1 === null || part1 === undefined) return null;
    const dx = `${part1}-${part2}`;
    return h('p', { class: 'source-block__link' },
      h('a', { href: BFD_SEARCH + dx, target: '_blank', rel: 'noopener' },
        t('Look up DX {dx} on The Big Film Database', { dx }),
        icon('external'),
        h('span', { class: 'visually-hidden' }, ' ', t('(opens in a new tab)'))));
  }

  /**
   * Which source an entry comes from, said before its name: the films of all
   * are in one list. Three letters for the registry and for the database, and
   * C for a custom film, the same in every language; their tip says what they
   * stand for, and The Big Film Database's is English on every page.
   */
  function sourceTag(source) {
    if (source === 'i3a') return h('abbr', { class: 'source-tag source-tag--i3a', title: t('International Imaging Industry Association') }, 'I3A');
    if (source === 'custom') return h('abbr', { class: 'source-tag source-tag--custom', title: t('Custom addition, supplied to this tool') }, 'C');
    return h('abbr', { class: 'source-tag source-tag--community', title: 'The Big Film Database', lang: i18n.current === 'en' ? null : 'en' }, 'BFD');
  }

  /**
   * Pieces of text and elements (i18n.parts), joined by `between` and closed
   * by `mark`, unless they end in a period already ("sold by Walgreens Co."),
   * as in i18n's fill().
   */
  function joined(items, between, mark) {
    const pieces = items.flatMap((item, i) => (i ? [between] : []).concat(item));
    const last = pieces[pieces.length - 1];
    const words = typeof last === 'string' ? last : last.textContent;
    return words.endsWith('.') ? pieces : pieces.concat(mark);
  }

  /** After one of a row's short pieces: a separator that is read out but not shown. */
  const said = () => h('span', { class: 'visually-hidden' }, i18n.punctuation().comma);
  /** Between two of them: a middle dot that is not read out, shown only where Windows contrast themes take the tint away. */
  const dot = () => h('span', { class: 'row-dot', 'aria-hidden': 'true' }, '·');

  /**
   * A row's short pieces (its source and name, DX number, "Fuzzy match" and
   * status), each one followed by a separator that is read out but not
   * shown (said), unless nothing follows it: on screen, tint and spacing set
   * them apart. Between two of them, a middle dot (dot). Then the rest of
   * the row (`rest`).
   */
  function separated(short, rest) {
    const pieces = short.filter(Boolean);
    const after = rest.filter(Boolean);
    return pieces.flatMap((piece, i) => {
      const next = i + 1 < pieces.length;
      if (!next && !after.length) return [piece];
      return next ? [piece, said(), dot()] : [piece, said()];
    }).concat(after);
  }

  /** Four digits, as a cassette number carries a DX number in its middle: 0625. */
  const four = (n) => String(n).padStart(4, '0');

  /**
   * One film in any list of films: the result's, Find a film's and the
   * cassette helper's. `film` is a registry film, one of the registry's
   * augmented cassette numbers (`code`), a row of The Big Film Database
   * (`cassettes`: rows that differ only by cassette number come as one), or
   * a custom film, which has a database row's fields; `kind` says which
   * ('i3a', 'community' or 'custom'). Its short pieces come
   * first (separated): its source and name, DX number, "Fuzzy match", then
   * its status; then what its source records. Options:
   * - `dx`: its DX number shown;
   * - `related`: the four digits looked up, for a film listed only for them:
   *   it says so, and they are marked where it has them, in a cassette number
   *   or else as its recorded DX number;
   * - `cassette`: the cassette number looked up, marked whole where the film
   *   has it;
   * - `maker`: a registry film's maker said, where no lead above names it;
   * - `onShow(film, button)`: a "Show barcode" on a film with a code to draw
   *   (showButton);
   * - `explain`: on a film without one, a disabled "No full code", and why.
   */
  function filmItem(film, kind, options = {}) {
    const p = i18n.punctuation();
    const augmented = kind === 'i3a' && film.code !== undefined;
    const registry = kind === 'i3a' && !augmented;
    const related = options.related || null;
    const cassettes = augmented ? [film.code] : registry ? [] : film.cassettes || (film.full ? [film.full] : []);
    // The digits looked up are marked where the row has them: in a cassette
    // number, or else as the DX number it records, which is then why it is listed.
    const inCassette = Boolean(related) && cassettes.some((c) => c.slice(1, 5) === related);
    const markRecorded = Boolean(related) && !inCassette && film.extract !== null && film.extract !== undefined && four(film.extract) === related;
    const edge = film.part1 !== null && film.part1 !== undefined;
    const number = !edge ? null : film.wildcard ? `${film.part1}-?` : codec.formatDxNumber(film.part1, film.part2);
    const status = registry
      ? film.status && h('span', { class: `pill pill--${film.status === 'in-use' ? 'live' : 'gone'}` }, film.status === 'in-use' ? t('in production in 2008') : t('discontinued by 2008'))
      : !augmented && film.availability && h('span', { class: `pill pill--${film.availability === 'on the market' ? 'live' : 'gone'}` }, availabilityLabel(film.availability));
    const facts = [];
    if (kind === 'i3a') {
      if (options.maker && film.sensitizer) facts.push(sensitizerName(film.sensitizer));
    } else {
      if (film.manufacturer) facts.push(t('Made by {maker}', { maker: film.manufacturer }));
      const y = years(film);
      if (y) facts.push(y);
      if (film.country) facts.push(source(film.country));
      if (film.distributor) facts.push(t('sold by {distributor}', { distributor: film.distributor }));
    }
    // How sure the database is about the note, after it: the database rates
    // only its notes, and shows the value nowhere else.
    const certainty = (...text) => h('span', { class: 'certainty', title: t('How sure the database is about this (0 = low, 4 = high)') }, ...text);
    const notes = kind !== 'i3a' && film.original
      ? h('span', { class: 'match__original' }, ...i18n.parts('Notes: {notes}', { notes: source(film.original) }),
        film.reliability !== null ? certainty(p.space, t('(certainty {n}/4)', { n: film.reliability })) : null)
      : null;
    // A recorded number the lookup takes as no edge code (entriesOf), as
    // recorded: above 2047, more than an edge can carry, or with Part 1 = 0,
    // which no maker held in 2008.
    const recorded = kind === 'community' && !edge && film.extract !== null
      ? h('span', { class: 'match__recorded' }, ...i18n.parts('Recorded DX number: {digits}', { digits: markRecorded ? h('mark', { class: 'shared' }, four(film.extract)) : four(film.extract) }))
      : null;
    const numbers = cassettes.length ? i18n.plural(cassettes.length, 'Cassette number {numbers}', 'Cassette numbers {numbers}', { numbers: cassettes.join(p.list) }) : null;
    const showable = (registry && !film.wildcard) || (kind !== 'i3a' && edge);
    let button = null;
    if (options.onShow && showable) button = showButton(film, options);
    else if (options.onShow && options.explain) button = h('button', { type: 'button', class: 'tool', disabled: true }, t('No full code'));
    // Why there is no code to draw, where the row's own line doesn't say it.
    // The number recorded is on its line above ("Recorded DX number"): not
    // named again.
    const why = !button || showable || film.wildcard || augmented ? null
      : film.extract === null ? t('The Big Film Database records no DX number for this film')
      : film.extract > 2047
        ? (film.full ? t('This cassette number is outside the range a film edge code can hold') : t('No film edge code can hold this number'))
        // A cassette number whose middle digits give Part 1 = 0 (Neopan 000004, ORWOPAN 000054).
        : film.full
          ? t('Most likely a filler number: no maker held Part 1 = 0 in 2008')
          : t('No maker held Part 1 = 0 in 2008');
    const body = separated([
      // The source stands in the name's own text, so that a long name runs on under it.
      h('span', { class: 'match__title' }, sourceTag(kind), said(), dot(), h('span', { class: 'match__name' }, film.name)),
      options.dx && number ? h('span', { class: 'match__dx' }, 'DX ', markRecorded && edge ? h('mark', { class: 'shared' }, number) : number) : null,
      related ? h('span', { class: 'pill pill--near' }, t('Fuzzy match')) : null,
      status || null,
    ], [
      registry && film.wildcard ? h('span', { class: 'match__facts' }, t('Listed by I3A for this Part 1 without a Part 2 number.')) : null,
      augmented ? h('span', { class: 'match__facts' }, t('Kodak’s “augmented” cassette number (ISO 1007, Annex A.4), outside the normal DX range.')) : null,
      facts.length ? h('span', { class: 'match__facts' }, ...joined(facts, p.comma, p.period)) : null,
      notes,
      recorded,
      numbers ? h('span', { class: 'match__cassette' }, ...(related || options.cassette ? sharedDigits(numbers, related, options.cassette) : [numbers])) : null,
      // Said in the row, where touch and keyboard users see it too.
      why ? h('span', { class: 'match__why' }, why + p.period) : null,
    ]);
    const row = `match match--${kind}`;
    if (!button) return h('li', { class: row }, body);
    return h('li', { class: `${row} match--action` }, h('div', { class: 'match__body' }, body), button);
  }

  /**
   * A row's "Show barcode", which shows its film's barcode (options.onShow),
   * and only that film's. Named for screen readers with its film, which the
   * row shows. onShow gets the button too, for "Back to …" to come back to.
   */
  function showButton(film, options) {
    const show = h('button', { type: 'button', class: 'tool', 'aria-label': t('Show barcode of {name}', { name: film.name }) }, t('Show barcode'));
    show.addEventListener('click', () => options.onShow(film, show));
    return show;
  }

  /**
   * The films a DX number's entries name, ranked in one list by the lookup's
   * scoreOf, each row on its own, whatever else is listed: picked if its
   * record ID is in `picked`; matching exactly if it is a custom film with
   * this number, the registry lists it for this number or a database row
   * records it, and only by digits if its
   * cassette number gives the number but it records another one or none.
   * Then the rows of one film go together, where its best row comes
   * (collate).
   */
  function rankFilms(info, picked) {
    const { ranked, scoreOf } = root.DX.createLookup;
    const chosen = new Set(picked || []);
    const rows = [
      ...info.custom.map((e) => ({ e, related: false, match: 10 })),
      ...info.products.map((e) => ({ e, related: false, match: 10 })),
      ...info.community.map((e) => ({ e, related: false, match: 10 })),
      ...info.related.map((e) => ({ e, related: true, match: 5 })),
    ];
    return collate(ranked(rows, ({ e, match }) => scoreOf(e, match, chosen.has(e.id)), (r) => r.e), chosen);
  }

  /** The ranked films (rankFilms) of a DX number, as the result lists them. */
  function filmsBlock(ranked, info, d) {
    const digits = String(info.extract).padStart(4, '0');
    const items = ranked.map(({ film, source, related }) => filmItem(film, source, related ? { related: digits, dx: true } : {}));
    if (!items.length) return null;
    const block = h('div', { class: 'source-block' }, h('ul', { class: 'matches' }, items));
    if (items.length > PREVIEW) {
      // On screen, the first few until "Show all"; printed, all of them.
      const later = items.slice(PREVIEW);
      for (const item of later) item.classList.add('match--later');
      const more = h('button', { type: 'button', class: 'text-button' }, t('Show all {n}', { n: items.length }));
      more.addEventListener('click', () => {
        for (const item of later) item.classList.remove('match--later');
        // The button goes: carry on at the first entry it brought.
        later[0].tabIndex = -1;
        later[0].focus();
        more.remove();
      });
      block.append(more);
    }
    if (!ranked.some((f) => f.source === 'community')) return block;
    // The site lists the rows that record the number.
    const link = ranked.some((f) => f.source === 'community' && !f.related) ? bfdLink(d.part1, d.part2) : null;
    if (link) block.append(link);
    const about = t('Community-maintained.');
    // What the linked site has goes in the text under the link, not in the link.
    block.append(h('p', { class: 'fineprint' },
      link ? t('The site has pictures of the films') + i18n.punctuation().sentence + about : about));
    return block;
  }

  /**
   * Plain-language explanation for a problem the decoder reports. On the
   * strip that is a failed parity check alone: the cells that are the same on
   * every film are kept as every film has them (app.js).
   */
  function explainIssue(issue) {
    if (issue.code === 'parity') {
      return {
        title: t('The parity check fails'),
        text: t('One bar is probably misread: check faint or scratched bars, or the next code along the film.'),
      };
    }
    return { title: issue.code, text: '' };
  }

  function fieldsTable(d) {
    const format = codec.getFormat(d.format);
    const rows = format.fields.map((f) => {
      const bits = d.bits.slice(f.from - 1, f.to);
      let value = '';
      let ok = true;
      if (f.kind === 'fixed') value = t('fixed pattern');
      else if (f.kind === 'blank') value = t('empty, as it should be');
      else if (f.id === 'part1') value = String(d.part1);
      else if (f.id === 'part2') value = String(d.part2);
      else if (f.id === 'frame') value = d.frame >= 61 ? t('{value} (printed {label})', { value: d.frame, label: codec.frameLabel(d.frame, false) }) : String(d.frame);
      else if (f.id === 'half') value = d.half ? t('A position') : t('whole frame');
      else if (f.kind === 'parity') {
        ok = d.parity.ok;
        value = ok ? t('expected {bit}, matches', { bit: d.parity.expected }) : t('expected {bit}, does not match', { bit: d.parity.expected });
      }
      return h('tr', { class: ok ? null : 'is-error' },
        h('th', { scope: 'row' }, h('span', { class: `swatch swatch--${f.kind === 'blank' ? 'blank' : f.kind === 'fixed' ? 'fixed' : f.id}` }),
          { start: t('Start'), part1: t('Part 1'), blank1: t('Unassigned'), part2: t('Part 2'), frame: t('Frame'), half: t('A flag'), blank2: t('Unassigned'), parity: t('Parity'), stop: t('Stop') }[f.id]),
        h('td', null, rangeText(f.from, f.to)),
        h('td', null, h('code', { class: 'bits' }, bits)),
        h('td', null, value));
    });
    return h('table', { class: 'raw-table' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('Field')), h('th', { scope: 'col' }, t('Cells')), h('th', { scope: 'col' }, t('Bits')), h('th', { scope: 'col' }, t('Value')))),
      h('tbody', null, rows));
  }

  /** As zxing-cpp writes the code and Zint reads it: the frame as a number, so 62A for the frame printed XA. */
  function textForm(d) {
    return d.frame === null ? d.dxNumber : `${d.dxNumber}/${d.frame}${d.half ? 'A' : ''}`;
  }

  function emptyState(ctx) {
    return [
      // No heading until there is a code: this names the section and takes the focus.
      h('div', { class: 'status status--idle' }, h('span', { id: 'result-title', tabindex: '-1' }, t('Waiting for bars'))),
      h('p', { class: 'result__lead' }, t('Not sure what a barcode looks like? Try an example:')),
      h('div', { class: 'examples' }, exampleChips(ctx)),
    ];
  }

  function exampleChips(ctx) {
    return ctx.examples.map((ex) => h('button', { type: 'button', class: 'chip', onClick: () => ctx.onLoadExample(ex) }, ex.label));
  }

  /**
   * Once the strip is in use the examples fold away behind a button beside
   * the status, so they can be brought back. They stay open across re-renders
   * (loading one after another to compare) until hidden again.
   */
  function examplesToggle(container, ctx) {
    const open = Boolean(container.querySelector('#examples-panel:not([hidden])'));
    const panel = h('div', { class: 'examples examples--panel', id: 'examples-panel', hidden: !open }, exampleChips(ctx));
    const button = h('button', { type: 'button', class: 'text-button', 'aria-expanded': String(open), 'aria-controls': 'examples-panel' },
      open ? t('Hide examples') : t('Show examples'));
    button.addEventListener('click', () => {
      const show = panel.hidden;
      panel.hidden = !show;
      button.setAttribute('aria-expanded', String(show));
      button.textContent = show ? t('Hide examples') : t('Show examples');
    });
    return { button, panel };
  }

  /** An older 23-cell code entered in the 31-cell strip: offer to switch. */
  function shortCodeHint(d, ctx) {
    if (d.format !== 'long') return null;
    const head = codec.shortCodeInLong(d.bits);
    if (!head) return null;
    const s = codec.decode(head, 'short');
    // The copy also reads as a valid 31-cell code of the same film (frame 10
    // or 42), so only the clock row can settle it: ask the user to look.
    return h('div', { class: 'problems' }, h('div', { class: 'problem problem--suggest' },
      h('p', { class: 'problem__title' }, t('Only 7 thin bars in the film’s top row?')),
      h('p', null, t('Then it is an older code without a frame number: the film is still DX {dx}, but ignore the frame below. With 11 thin bars, the reading is right.', { dx: s.dxNumber })),
      h('button', { type: 'button', class: 'tool tool--primary', onClick: () => ctx.onUseShort(head) }, t('Switch to 7 thin bars'))));
  }

  /**
   * The name filmName gives a DX number with the films picked for it, kept
   * once made: its films don't change while the page is open. The one-bar
   * corrections name up to 19 numbers at every edit, many of them again:
   * each correction of the frame, the A flag or the parity cell has the
   * code's own DX number.
   */
  const names = new WeakMap(); // lookup → name by DX number and picked films
  function nameAt(ctx, part1, part2) {
    if (!names.has(ctx.lookup)) names.set(ctx.lookup, new Map());
    const known = names.get(ctx.lookup);
    const picked = ctx.pickedAt(part1, part2);
    const key = `${part1}-${part2} ${picked.join(' ')}`;
    if (!known.has(key)) known.set(key, filmName(ctx.lookup.byDx(part1, part2), picked));
    return known.get(key);
  }

  function suggestions(d, ctx) {
    if (!d.issues.some((i) => i.code === 'parity')) return null;
    const fixes = codec.nearMisses(d.bits, d.format);
    if (!fixes.length) return null;
    const known = [];
    const unknown = [];
    for (const f of fixes) {
      const name = nameAt(ctx, f.result.part1, f.result.part2); // as the heading would name it
      (name ? known : unknown).push({ f, name });
    }
    const item = ({ f, name }) => {
      const code = f.result.frame === null ? f.result.dxNumber : t('{dx}, frame {frame}', { dx: f.result.dxNumber, frame: f.result.frameLabel });
      return h('li', null, h('button', { type: 'button', class: 'fix', onClick: () => ctx.onApplyCells(f.bits) },
        h('span', { class: 'fix__cell' }, d.bits[f.cell - 1] === '1' ? t('Remove the bar in cell {cell}', { cell: f.cell }) : t('Add the bar in cell {cell}', { cell: f.cell })),
        h('span', { class: 'fix__what' }, name ? t('{code}: {name}', { code, name }) : t('{code} (not in the lists)', { code }))));
    };
    const block = h('div', { class: 'fixes' },
      // Not a heading: it comes before the result's own heading.
      h('p', { class: 'fixes__title' }, t('Possible one-bar corrections')),
      known.length ? h('ul', { class: 'fixes__list' }, known.map(item)) : h('p', { class: 'fineprint' }, t('No single-bar correction gives a listed film.')));
    if (unknown.length) {
      const list = h('ul', { class: 'fixes__list' }, unknown.map(item));
      const summary = i18n.plural(unknown.length, 'One other correction gives a valid but unlisted code', '{n} other corrections give valid but unlisted codes');
      block.append(h('details', { class: 'fixes__more' }, h('summary', null, summary), list));
    }
    return block;
  }

  /**
   * The film a DX number's entries name, at the top of their ranking
   * (rankFilms): those picked to show its code, or else every custom film,
   * or else every registry product, or else the database's first; null for
   * none. The result's
   * heading, its one-bar corrections and the photo reader say it so.
   * `ranked`: their ranking, where it is made already.
   */
  function filmName(info, picked, ranked = rankFilms(info, picked)) {
    const films = ranked.filter((f) => !f.related);
    if (!films.length) return null;
    const [first] = films;
    const top = first.picked ? films.filter((f) => f.picked) : first.source === 'community' ? [first] : films.filter((f) => f.source === first.source);
    return top.map((f) => f.film.name).join(' / ');
  }

  /** The result's heading: the films its DX number names (filmsOf), or what is known of the number. */
  function titleOf(d, info, picked, films) {
    const s = info.part1Info.sensitizer;
    let title = filmName(info, picked, films.ranked);
    if (title === null) {
      if (!d.valid) title = t('DX {dx}, not in the lists', { dx: d.dxNumber });
      else if (s) title = t('Unlisted {maker} film', { maker: s.label });
      else title = t('Unregistered DX number');
    }
    // A code that fails its checks is probably misread: say what it reads as, no more.
    return d.valid ? title : t('As copied: {title}', { title });
  }

  /** The lines under the heading, which depend on the DX number alone: whose Part 1 it is, and that no list has a film for it. */
  function linesOf(d, info) {
    const s = info.part1Info.sensitizer;
    const products = info.products;
    const community = info.community;
    const custom = info.custom;
    const lines = [];
    const part1 = { part1: d.part1, maker: sensitizerName(s), dx: d.dxNumber };
    if (s) {
      lines.push(h('p', { class: 'result__lead' }, info.part1Info.aps
        ? t('Part 1 = {part1} is assigned to {maker}, for APS film.', part1)
        : t('Part 1 = {part1} is assigned to {maker}.', part1)));
    } else {
      lines.push(h('p', { class: 'result__lead' }, t('Part 1 = {part1} was not assigned to any manufacturer in the 2008 registry.', part1),
        info.part1Info.previously ? [i18n.punctuation().space, i18n.parts('History: {history}', { history: source(info.part1Info.previously) })] : ''));
    }
    // No line says where the heading's name comes from: the mark of each film in the list says it.
    if (!products.length && !community.length && !info.related.length && !custom.length) {
      lines.push(h('p', { class: 'fineprint' }, t('Not found in any source.')));
    }
    return lines;
  }

  /**
   * The films of a DX number as the result ranks them (rankFilms) and the
   * block that lists them (filmsBlock), for the result in `container`: made
   * again only when the DX number or the films picked change. An edit of the
   * frame, say, keeps them, and the list as it was left ("Show all").
   */
  const listed = new WeakMap();
  function filmsOf(container, info, picked, d) {
    const key = `${d.part1}-${d.part2} ${picked.join(' ')}`;
    const kept = listed.get(container);
    if (kept && kept.key === key) return kept;
    const ranked = rankFilms(info, picked);
    const films = { key, ranked, block: filmsBlock(ranked, info, d) };
    listed.set(container, films);
    return films;
  }

  function readouts(d) {
    const items = [
      h('div', { class: 'readout' },
        h('dt', null, t('DX number')),
        h('dd', { class: 'readout__value' }, d.dxNumber),
        h('dd', { class: 'readout__note' }, t('Part 1 = {part1}, Part 2 = {part2}', { part1: d.part1, part2: d.part2 }))),
    ];
    if (d.frame !== null) {
      const p = i18n.punctuation();
      const notes = [];
      notes.push(d.half ? t('Half-frame (A) position') : t('Whole-frame position'));
      if (d.frameAliases.length) notes.push(t('also printed as {labels}', { labels: i18n.or(d.frameAliases) }));
      if (d.halfFrameIndex !== null) notes.push(t('half-frame count {n}', { n: d.halfFrameIndex }));
      else notes.push(t('before frame 0'));
      items.push(h('div', { class: 'readout' },
        h('dt', null, t('Printed frame label')),
        h('dd', { class: 'readout__value readout__value--edge' }, h('span', { class: 'edge-arrow', 'aria-hidden': 'true' }), d.frameLabel),
        h('dd', { class: 'readout__note' }, notes.join(p.semicolon) + p.period)));
    } else {
      items.push(h('div', { class: 'readout' },
        h('dt', null, t('Frame')),
        h('dd', { class: 'readout__value readout__value--muted' }, t('none')),
        h('dd', { class: 'readout__note' }, t('The 23-cell layout has no frame number.'))));
    }
    items.push(h('div', { class: 'readout' },
      h('dt', null, t('Cassette number')),
      h('dd', { class: 'readout__value readout__value--small' },
        h('span', { class: 'placeholder', 'aria-hidden': 'true' }, '?'),
        String(d.dxExtract).padStart(4, '0'),
        h('span', { class: 'placeholder', 'aria-hidden': 'true' }, '?')),
      h('dd', { class: 'readout__note' }, t('Usually the middle four digits of this film’s cassette barcode. The first digit is chosen by the maker, the last gives the roll length.'))));
    return h('dl', { class: 'readouts' }, items);
  }

  /**
   * The parts of the result in a container that an edit can leave as they
   * are, where they are: its grid and the grid's columns, and the lines under
   * the heading, which are kept while the DX number is the same (the list of
   * films is kept by filmsOf). What almost every edit changes is made again:
   * the status, the heading, the problems, the readouts, the raw fields; so
   * are the examples and the corrections, whose buttons, once used, give the
   * focus to the new heading (app.js).
   */
  const drawn = new WeakMap();

  /**
   * ctx: { decoded, empty (nothing entered yet), lookup, pickedAt(part1, part2) (the record IDs of the films picked to show
   *        the code that have this DX number, listed first),
   *        examples, onLoadExample(ex), onApplyCells(bits), onUseShort(bits) }
   */
  function renderResult(container, ctx) {
    const d = ctx.decoded;
    if (ctx.empty) {
      container.replaceChildren(...emptyState(ctx));
      return;
    }
    let kept = drawn.get(container);
    if (!kept || kept.grid.parentNode !== container) {
      const main = h('div', { class: 'result__main' });
      const side = h('div');
      kept = { grid: h('div', { class: 'result__grid' }, main, side), main, side, dx: null, lines: [] };
      drawn.set(container, kept);
    }

    const info = ctx.lookup.byDx(d.part1, d.part2);
    const status = d.valid
      ? h('div', { class: 'status status--ok' }, icon('check'), h('span', null, d.format === 'short' ? t('Valid DX code (23-cell layout)') : t('Valid DX code')))
      // The one problem a code on the strip can have (explainIssue): the status names it, and the box below it says what to do.
      : h('div', { class: 'status status--error' }, icon('cross'), h('span', null, explainIssue(d.issues[0]).title));

    const problems = d.issues.length
      ? h('div', { class: 'problems' }, d.issues.map((issue) => {
        const { text } = explainIssue(issue);
        return text ? h('div', { class: 'problem' }, h('p', null, text)) : null;
      }), suggestions(d, ctx))
      : null;

    const picked = ctx.pickedAt(d.part1, d.part2);
    const films = filmsOf(container, info, picked, d);
    if (kept.dx !== d.dxNumber) {
      kept.dx = d.dxNumber;
      kept.lines = linesOf(d, info);
    }
    reconcile(kept.main,
      h('h2', { id: 'result-title', class: `result__title${d.valid ? '' : ' result__title--tentative'}`, tabindex: '-1' }, titleOf(d, info, picked, films)),
      d.valid ? null : h('p', { class: 'fineprint' }, t('The code does not pass its checks yet, so this will probably change once the misread bar is fixed.')),
      kept.lines,
      films.block);
    reconcile(kept.side, readouts(d));

    // Keep "Raw fields" open across re-renders while the user edits the strip.
    const wasOpen = Boolean(container.querySelector('details.raw[open]'));
    const p = i18n.punctuation();
    const raw = h('details', { class: 'raw', open: wasOpen },
      h('summary', null, t('Raw fields')),
      h('div', { class: 'table-scroll' }, fieldsTable(d)),
      h('p', { class: 'raw__line' }, t('Data track') + p.colon, h('code', { class: 'bits' }, d.bits)),
      h('p', { class: 'raw__line' }, t('Clock track') + p.colon, h('code', { class: 'bits' }, codec.getFormat(d.format).clock)),
      // Both reject Part 1 = 0.
      h('p', { class: 'raw__line' }, (d.part1 === 0 ? t('Text form') : t('Text form (as used by zxing-cpp and Zint)')) + p.colon, h('code', null, textForm(d))));

    const examples = examplesToggle(container, ctx);
    reconcile(container,
      h('div', { class: 'result__top' }, status, examples.button),
      examples.panel,
      shortCodeHint(d, ctx),
      problems,
      kept.grid,
      raw);
  }

  root.DX.ui = root.DX.ui || {};
  root.DX.ui.renderResult = renderResult;
  root.DX.ui.filmName = filmName;
  root.DX.ui.communityKey = communityKey;
  root.DX.ui.sensitizerName = sensitizerName;
  root.DX.ui.filmItem = filmItem;
  root.DX.ui.sharedDigits = sharedDigits;
  root.DX.ui.separated = separated;
  root.DX.ui.bfdLink = bfdLink;
  root.DX.ui.sourceTag = sourceTag;
  root.DX.ui.collate = collate;
  root.DX.ui.source = source;
})(globalThis);
