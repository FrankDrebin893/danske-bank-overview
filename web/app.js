'use strict';

const MONTHS = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];

const fmt0 = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 0 });
const fmt2 = new Intl.NumberFormat('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n) => fmt0.format(Math.round(n) || 0).replace('-', '−');
const kr = (n) => num(n) + ' kr.';
// A single transaction: always signed, so money in and money out are told apart at a glance.
const money = (n) => (n < 0 ? '−' : '+') + fmt2.format(Math.abs(n)) + ' kr.';
// For sums written out as arithmetic: a true minus sign, no unit.
const signed = (n) => (Math.round(n) < 0 ? '−' : '') + num(Math.abs(n));

let state = null;
const ui = { view: 'year', period: null, year: null, open: new Set(), proof: false, focus: null, unfolded: null };

// ---------- small helpers ----------

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') el.style.cssText = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && !key.includes('-') && key !== 'list') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

async function uploadCsvFile(file) {
  if (!file) return null;
  const bytes = await file.arrayBuffer();
  return api('/api/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'text/csv',
      'X-Filename': encodeURIComponent(file.name),
    },
    body: bytes,
  });
}

// Problems are shown above the page and never replace it.
function showProblem(text, detail, retry) {
  const alerts = document.getElementById('alerts');
  if (!text) return alerts.replaceChildren();
  alerts.replaceChildren(
    h(
      'div',
      { class: 'warning', role: 'alert' },
      icon('alert'),
      h('span', null, text, detail && h('span', { class: 'why' }, ` Teknisk besked: ${detail}`)),
      retry ? h('button', { onclick: retry }, 'Prøv igen') : h('button', { class: 'link', onclick: () => showProblem(null) }, 'Luk')
    )
  );
}

// ---------- where you are: view, month and year live in the address ----------

function hashFor() {
  if (ui.view === 'settings') return '#settings';
  return ui.view === 'month' ? '#month/' + ui.period : '#year/' + ui.year;
}

function readHash() {
  const [view, argument] = location.hash.slice(1).split('/');
  ui.view = view in VIEWS ? view : 'year';
  if (ui.view === 'month' && argument) ui.period = argument;
  if (ui.view === 'year' && argument) ui.year = argument;
}

// Every move goes through the address, so Back, Forward and reload land where you were.
function go(changes) {
  Object.assign(ui, changes);
  settle();
  if (location.hash === hashFor()) render();
  else location.hash = hashFor();
}

// Replace anything the data cannot back (an unknown month, no year yet) with a sensible default.
function settle() {
  const months = state.periods;
  if (!report(ui.period)) {
    const finished = months.filter((p) => !p.open && p.has_salary);
    ui.period = (finished[finished.length - 1] || months[months.length - 1]).id;
  }
  if (!ui.year || !months.some((p) => p.id.startsWith(ui.year))) ui.year = months[months.length - 1].id.slice(0, 4);
}

function remember() {
  try {
    sessionStorage.setItem('danskebankoverview.ui', JSON.stringify({ open: [...ui.open], proof: ui.proof }));
  } catch {
    // private mode or a full store: the page works without it
  }
}

function recall() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('danskebankoverview.ui') || '{}');
    ui.open = new Set(Array.isArray(saved.open) ? saved.open : []);
    ui.proof = Boolean(saved.proof);
  } catch {
    // unreadable state is simply dropped
  }
}

// ---------- keeping keyboard focus across re-renders ----------

function focusTrail(el) {
  if (!el || !el.dataset || !el.closest('#main')) return null;
  const homes = [];
  for (let node = el.parentElement; node; node = node.parentElement) if (node.dataset.fkHome) homes.push(node.dataset.fkHome);
  return { own: el.dataset.fk, homes };
}

function findFocus(key) {
  return key && [...document.querySelectorAll('[data-fk]')].find((el) => el.dataset.fk === key && !el.disabled && el.offsetParent !== null);
}

const ICONS = {
  check: 'M3 8.5l3.2 3.2L13 4.8',
  alert: 'M8 2.2 14.2 13.3H1.8Z M8 6.4v3.3 M8 11.5v.2',
  chevron: 'M6 3.5 10.5 8 6 12.5',
  left: 'M10 3.5 5.5 8 10 12.5',
  right: 'M6 3.5 10.5 8 6 12.5',
  close: 'M4 4l8 8 M12 4l-8 8',
  up: 'M8 13V3.5 M3.5 8 8 3.5 12.5 8',
  down: 'M8 3v9.5 M3.5 8 8 12.5 12.5 8',
  plus: 'M8 3.5v9 M3.5 8h9',
  arrow: 'M3 8h9.5 M9 4.5 12.5 8 9 11.5',
  // One for each of the bank's categories, drawn on the same grid and stroke as the rest.
  house: 'M2.5 7.5 8 3l5.5 4.5 M4 6.5V13h8V6.5 M6.8 13V9.8h2.4V13',
  basket: 'M2.5 6.5h11l-1.2 6.5H3.7Z M5.5 6.5 7 3 M10.5 6.5 9 3',
  bus: 'M3.5 3h9v8.5h-9Z M3.5 7.5h9 M5.5 11.5V13 M10.5 11.5V13 M5.8 9.5h.1 M10.1 9.5h.1',
  ticket: 'M2.5 4.5h11v2.3a1.2 1.2 0 0 0 0 2.4v2.3h-11V9.2a1.2 1.2 0 0 0 0-2.4Z M9.5 6v1 M9.5 9v1',
  shirt: 'M5.5 2.5 2 5l1.5 2.5 1.5-1v7h6v-7l1.5 1L14 5l-3.5-2.5a2.6 2.6 0 0 1-5 0Z',
  receipt: 'M4 2.5h8v11l-2-1.2-2 1.2-2-1.2-2 1.2Z M6 5.5h4 M6 8h4',
  shield: 'M8 2.5l4.5 1.5v4c0 2.8-2 4.6-4.5 5.5-2.5-.9-4.5-2.7-4.5-5.5V4Z',
  note: 'M2 4.5h12v7H2Z M9.5 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  back: 'M6 3.5 3 6.5l3 3 M3 6.5h6.5a3 3 0 0 1 0 6H7',
  tag: 'M2.5 2.5h5l6 6-5 5-6-6Z M5.3 5.3h.1',
};
function icon(name, variant) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', variant ? 'icon ' + variant : 'icon');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

const postings = (count) => (count === 1 ? '1 postering' : `${count} posteringer`);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const monthName = (id) => capitalize(MONTHS[Number(id.slice(5)) - 1]);
const periodName = (id) => monthName(id) + ' ' + id.slice(0, 4);
function shortDate(iso) {
  const [, month, day] = iso.split('-').map(Number);
  return day + '. ' + MONTHS[month - 1].slice(0, 3);
}
const report = (id) => state.periods.find((p) => p.id === id);
function delta(value, upIsGood, suffix) {
  if (Math.abs(value) < 0.5) return h('span', { class: 'delta secondary' }, suffix ? 'præcis på ' + suffix : '0');
  const up = value > 0;
  const words = suffix ? ' ' + (up ? 'over ' : 'under ') + suffix : up ? ' over' : ' under';
  return h('span', { class: 'delta ' + (up === upIsGood ? 'good' : 'bad') }, icon(up ? 'up' : 'down', 'small'), num(Math.abs(value)) + words);
}

// What was set aside against the target, where more is the good direction. Coloured only when asked to be.
function gain(actual, target, loud) {
  const diff = actual - target;
  if (Math.abs(diff) < 0.5) return h('span', { class: 'dev' }, h('span', { 'aria-hidden': 'true' }, '0'), h('span', { class: 'sr' }, 'præcis på målet'));
  const up = diff > 0;
  return h(
    'span',
    { class: 'dev' + (loud ? (up ? ' good' : ' bad') : '') },
    h('span', { 'aria-hidden': 'true' }, (up ? '+' : '−') + num(Math.abs(diff))),
    h('span', { class: 'sr' }, `${num(Math.abs(diff))} ${up ? 'over' : 'under'} målet`)
  );
}

// Lines are numbered the way a payslip numbers its own: the category in hundreds, its subcategories counted
// from one. The same line carries the same number in the month and the year.
const groupNo = (groupIndex) => (groupIndex + 1) * 100;
const lineNo = (groupIndex, lineIndex) => groupNo(groupIndex) + lineIndex + 1;

// ---------- tooltip ----------

// Purely visual: every element with a tooltip also carries the same facts in its accessible name.
const tip = h('div', { class: 'tooltip', hidden: true, 'aria-hidden': 'true' });
document.body.append(tip);

function tooltip(el, content) {
  const show = (x, y) => {
    const { title, rows } = content();
    tip.replaceChildren(
      h('div', { class: 't' }, title),
      // Spread: replaceChildren turns an array argument into its text, "[object HTMLDivElement]".
      ...rows.map(([label, value, color]) =>
        h('div', { class: 'r' }, h('span', null, color && h('span', { class: 'key', style: 'background:' + color }), label), h('span', null, value))
      )
    );
    tip.hidden = false;
    const box = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(x + 14, window.innerWidth - box.width - 8)) + 'px';
    tip.style.top = Math.max(8, y - box.height - 12) + 'px';
  };
  el.addEventListener('mousemove', (event) => show(event.clientX, event.clientY));
  el.addEventListener('mouseleave', () => (tip.hidden = true));
  el.addEventListener('focus', () => {
    const box = el.getBoundingClientRect();
    show(box.left + box.width / 2, box.top);
  });
  el.addEventListener('blur', () => (tip.hidden = true));
}

// ---------- shared pieces ----------

// The postings behind a line, read only: categories are set in the bank's app.
function postingRow(tx) {
  return h(
    'tr',
    null,
    h('td', { class: 'muted', style: 'white-space:nowrap' }, shortDate(tx.date)),
    h('td', null, h('div', { class: 'text', title: tx.text }, tx.text)),
    // The amount stands under the sheet's band column, as one of the figures the line sums.
    h('td', { class: 'num amount' }, money(tx.amount)),
    h('td', { class: 'gap' })
  );
}

function transactionTable(transactions, emptyText) {
  if (!transactions.length) return h('p', { class: 'note' }, emptyText || 'Ingen posteringer.');
  return h('table', { class: 'tx', 'aria-label': 'Posteringer' }, h('tbody', null, transactions.map(postingRow)));
}

// A line's postings across a year, one stretch per month under the month's name and what was paid in it.
function yearPostings(transactions, periods) {
  if (!transactions.length) return h('p', { class: 'note' }, 'Ingen betalinger i de afsluttede måneder.');
  const body = h('tbody');
  for (const p of periods) {
    const list = transactions.filter((t) => t.period === p.id);
    if (!list.length) continue;
    body.append(
      h(
        'tr',
        { class: 'month' },
        h('td', { colspan: 2 }, monthName(p.id), ' ', h('span', { class: 'n' }, h('span', { 'aria-hidden': 'true' }, `(${list.length})`), h('span', { class: 'sr' }, postings(list.length)))),
        h('td', { class: 'num amount' }, money(list.reduce((sum, t) => sum + t.amount, 0))),
        h('td', { class: 'gap' })
      ),
      ...list.map(postingRow)
    );
  }
  return h('table', { class: 'tx', 'aria-label': 'Posteringer' }, body);
}

// One term of a sum written across ruled cells: what it is, the figure, then how it is made.
// The last cell (' net') is the boxed result.
function term(cls, operator, figure, label, ...notes) {
  return h(
    'div',
    { class: 'term' + cls },
    h('div', { class: 'what' }, label),
    operator && h('span', { class: 'op' }, h('span', { 'aria-hidden': 'true' }, operator[0]), h('span', { class: 'sr' }, operator[1])),
    h('span', { class: 'fig' }, figure),
    notes.map((note) => note && h('div', { class: 'why' }, note))
  );
}

// The whole row opens the line; the button inside keeps it reachable by keyboard.
const opens = (key) => (event) => {
  if (event.target.closest('button')) return;
  ui.open.has(key) ? ui.open.delete(key) : ui.open.add(key);
  ui.unfolded = ui.open.has(key) ? key : null;
  ui.focus = { fk: 'row:' + key };
  render();
};

function expandable(key, label, count) {
  const open = ui.open.has(key);
  return h(
    'button',
    {
      class: 'rowbtn',
      'aria-expanded': String(open),
      'data-fk': 'row:' + key,
      onclick: () => {
        open ? ui.open.delete(key) : ui.open.add(key);
        ui.unfolded = open ? null : key;
        render();
      },
    },
    icon('chevron', 'small chev'),
    // The count sits inside the label, so a name that wraps keeps it at its end.
    h('span', null, label, count > 0 && [' ', h('span', { class: 'n' }, h('span', { 'aria-hidden': 'true' }, `(${count})`), h('span', { class: 'sr' }, postings(count)))])
  );
}

// ---------- the year's chart ----------

function niceScale(low, high) {
  const rough = (high - low || 1) / 4;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  const ticks = [];
  for (let value = min; value <= max + step / 2; value += step) ticks.push(value);
  return { min, max, ticks };
}

// A month reached its target when what was set aside is at least the target.
const reached = (p) => p.saved >= p.target - 0.5;

function yearChart(periods, open) {
  const target = periods[periods.length - 1].target;
  const values = periods.map((p) => p.saved);
  const scale = niceScale(Math.min(0, ...values), Math.max(target, ...values));
  const at = (value) => ((value - scale.min) / (scale.max - scale.min)) * 100;
  const css = getComputedStyle(document.documentElement);
  // Green is a month that reached the target; a month that fell short is drawn in steel.
  const color = (p) => css.getPropertyValue(reached(p) ? '--series' : '--meter').trim();

  const cols = periods.map((p) => {
    const gap = p.saved - p.target;
    const verdict = `${num(Math.abs(gap))} kr. ${gap < 0 ? 'under' : 'over'} målet`;
    // A real button: the column opens that month, so it earns its place in the tab order.
    const col = h(
      'button',
      {
        class: 'col',
        'aria-label': `Åbn ${periodName(p.id)}: ${kr(p.saved)} sat til side, ${verdict}`,
        onclick: () => open(p),
      },
      h('div', { class: 'bar' + (reached(p) ? '' : ' short'), style: `bottom:${Math.min(at(0), at(p.saved))}%;height:${Math.abs(at(p.saved) - at(0))}%` })
    );
    tooltip(col, () => ({
      title: periodName(p.id),
      rows: [
        ['Sat til side', kr(p.saved), color(p)],
        ['Mål', kr(p.target)],
        [gap < 0 ? 'Under målet' : 'Over målet', kr(Math.abs(gap))],
      ],
    }));
    return col;
  });

  return h(
    'div',
    null,
    h(
      'div',
      { class: 'legend' },
      h('span', null, h('span', { class: 'swatch', style: 'background:var(--series)' }), 'Nåede målet'),
      h('span', null, h('span', { class: 'swatch', style: 'background:var(--meter)' }), 'Under målet'),
      h('span', null, h('span', { class: 'dash' }), 'Mål ' + kr(target))
    ),
    h(
      'div',
      { class: 'chart' },
      h('div', { class: 'yaxis' }, scale.ticks.map((tick) => h('span', { style: `bottom:${at(tick)}%` }, num(tick)))),
      h(
        'div',
        { class: 'plot' },
        scale.ticks.map((tick) => h('div', { class: 'gridline' + (tick === 0 ? ' zero' : ''), style: `bottom:${at(tick)}%` })),
        h('div', { class: 'cols' }, cols),
        h('div', { class: 'target', style: `bottom:${at(target)}%` })
      ),
      h('div', { class: 'xaxis' }, periods.map((p) => h('span', null, MONTHS[Number(p.id.slice(5)) - 1].slice(0, 3))))
    )
  );
}

// ---------- category colours ----------

// A colour belongs to a category by name (config/overview.json), so it is the same in every month
// and every view. Categories without one share the neutral, and text never takes the colour.
const OTHER = 'Andre kategorier';
const catColor = (group) => (group.color ? `var(--cat-${group.color})` : 'var(--cat-other)');
// In the sheets a category is known by its icon and its tint: the icon stands before the name in the
// colour's text-safe shade, the category's own line is washed in it, and its striped lines carry a trace.
const CATEGORY_ICONS = {
  Bolig: 'house',
  Dagligvarer: 'basket',
  Transport: 'bus',
  'Fornøjelser og fritid': 'ticket',
  'Tøj, sko og personlig pleje': 'shirt',
  'Øvrige udgifter': 'receipt',
  Personforsikringer: 'shield',
  'Løn og pension': 'note',
  'Øvrige indtægter': 'back',
};
const catIcon = (group) => icon(CATEGORY_ICONS[group.name] || 'tag', 'caticon');
const tint = (group) => (group.color ? ' tinted c' + group.color : '');
const share = (value, total) => (total > 0.5 ? Math.round((value / total) * 100) + ' %' : '');

// A month's spending as its coloured categories in slot order, then everything else as one part.
// The rest is what is left of the month's total, so the parts always add up to it, money back included.
function spendParts(p) {
  const parts = p.groups
    .filter((group) => group.color)
    .sort((a, b) => a.color - b.color)
    .map((group) => ({ name: group.name, value: group.actual, color: catColor(group) }));
  parts.push({ name: OTHER, value: p.spend - parts.reduce((sum, part) => sum + part.value, 0), color: 'var(--cat-other)' });
  return parts;
}

const partRows = (p) => [...spendParts(p).filter((part) => Math.abs(part.value) > 0.5).map((part) => [part.name, kr(part.value), part.color]), ['Forbrug i alt', kr(p.spend)]];

function categoryLegend(parts) {
  return h('div', { class: 'legend' }, parts.map((part) => h('span', null, h('span', { class: 'swatch', style: 'background:' + part.color }), part.name)));
}

// Spending month by month, stacked by category. A part that came out as money back has no height.
function spendChart(periods, open) {
  const scale = niceScale(0, Math.max(...periods.map((p) => p.spend)));
  const at = (value) => ((value - scale.min) / (scale.max - scale.min)) * 100;
  const cols = periods.map((p) => {
    const parts = spendParts(p).filter((part) => part.value > 0.5);
    const height = parts.reduce((sum, part) => sum + part.value, 0);
    const col = h(
      'button',
      { class: 'col', 'aria-label': `Åbn ${periodName(p.id)}: forbrug ${kr(p.spend)}. ` + parts.map((part) => `${part.name} ${kr(part.value)}`).join(', '), onclick: () => open(p) },
      h('div', { class: 'stack', style: `height:${at(height)}%` }, parts.map((part) => h('span', { style: `flex:${part.value} 0 0;background:${part.color}` })))
    );
    tooltip(col, () => ({ title: periodName(p.id), rows: partRows(p) }));
    return col;
  });
  const used = spendParts(periods[0]).filter((part) => periods.some((p) => spendParts(p).find((other) => other.name === part.name).value > 0.5));
  return h(
    'div',
    null,
    categoryLegend(used),
    h(
      'div',
      { class: 'chart' },
      h('div', { class: 'yaxis' }, scale.ticks.map((tick) => h('span', { style: `bottom:${at(tick)}%` }, num(tick)))),
      h('div', { class: 'plot' }, scale.ticks.map((tick) => h('div', { class: 'gridline' + (tick === 0 ? ' zero' : ''), style: `bottom:${at(tick)}%` })), h('div', { class: 'cols' }, cols)),
      h('div', { class: 'xaxis' }, periods.map((p) => h('span', null, MONTHS[Number(p.id.slice(5)) - 1].slice(0, 3))))
    )
  );
}

// One month's spending as a strip, with what each category comes to and its share written out.
function spendSplit(p) {
  const parts = spendParts(p).filter((part) => part.value > 0.5);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (!parts.length) return null;
  const strip = h(
    'div',
    { class: 'split', role: 'img', 'aria-label': 'Forbruget fordelt: ' + parts.map((part) => `${part.name} ${share(part.value, total)}`).join(', ') },
    parts.map((part) => {
      const segment = h('span', { style: `flex:${part.value} 0 0;background:${part.color}` });
      tooltip(segment, () => ({ title: part.name, rows: [['Forbrug', kr(part.value), part.color], ['Andel', share(part.value, total)]] }));
      return segment;
    })
  );
  const key = h(
    'div',
    { class: 'split-key' },
    parts.map((part) => h('span', null, h('span', { class: 'catkey', style: 'background:' + part.color, 'aria-hidden': 'true' }), part.name, h('span', { class: 'fig' }, num(part.value)), ' · ', share(part.value, total)))
  );
  return h('section', { class: 'block' }, h('h3', null, 'Forbruget fordelt på kategorier'), strip, key);
}

// ---------- month and year: salary against spending, by the bank's own categories ----------

// The months a figure can be given for: calendar months that are over and had a salary paid in them.
const finishedIn = (year) => state.periods.filter((p) => p.id.startsWith(year) && p.has_salary && !p.open);

// Can the month be trusted? Reconciliation against the bank balance, with what the bank's
// "Udeladt" took in or out as a term of its own.
function trust(data) {
  const expectedEnd = data.balance_start + data.salary + data.extra + data.excluded - data.spend - data.savings_moved;
  const row = (cls, operator, label, amount) => h('tr', { class: cls }, h('td', null, operator), h('td', null, label), h('td', { class: 'num' }, signed(amount)));
  const proof = h(
    'div',
    { class: 'proof', id: 'proof', hidden: data.reconciles && !ui.proof },
    h(
      'table',
      null,
      h(
        'tbody',
        null,
        row('', '', 'Saldo ved periodens start', data.balance_start),
        row('', '+', 'Løn', data.salary),
        row('', '+', 'Ekstra indtægter', data.extra),
        row('', '+', 'Udeladt i banken, netto', data.excluded),
        row('', '−', 'Forbrug', data.spend),
        row('', '−', 'Overført til opsparing', data.savings_moved),
        row('sum', '=', 'Beregnet saldo ved periodens slutning', expectedEnd),
        row('', '', 'Saldo i kontoudtoget', data.balance_end),
        !data.reconciles && row('sum', '', 'Forskel', data.balance_end - expectedEnd)
      )
    )
  );
  const toggle = h('button', { class: 'link', 'aria-controls': 'proof', 'aria-expanded': String(!proof.hidden) }, proof.hidden ? 'Vis afstemning' : 'Skjul afstemning');
  toggle.addEventListener('click', () => {
    proof.hidden = !proof.hidden;
    ui.proof = !proof.hidden;
    remember();
    toggle.setAttribute('aria-expanded', String(!proof.hidden));
    toggle.textContent = proof.hidden ? 'Vis afstemning' : 'Skjul afstemning';
  });
  if (!data.reconciles) {
    return h(
      'div',
      { class: 'trust failed', role: 'alert' },
      h('div', { class: 'line' }, h('span', { class: 'verdict' }, icon('alert'), 'Stemmer ikke med kontoudtoget'), toggle),
      h(
        'p',
        { class: 'why' },
        `Saldoen afviger med ${num(Math.abs(data.balance_end - expectedEnd))} kr., så månedens tal kan ikke bruges endnu. Oftest mangler der posteringer i eksporten. Eksportér perioden ${shortDate(data.start)} – ${shortDate(data.end)} igen fra banken, læg filen i data/, og genindlæs siden.`
      ),
      proof
    );
  }
  return h(
    'div',
    { class: 'trust' },
    h(
      'div',
      { class: 'line' },
      h('span', { class: 'verdict' }, icon('check'), 'Stemmer med kontoudtoget'),
      h('span', null, 'Saldo ', num(data.balance_start), ' ', icon('arrow', 'small'), h('span', { class: 'sr' }, 'til'), ' ', kr(data.balance_end)),
      data.open && h('span', null, `Måneden er i gang, kontoudtoget går til og med ${shortDate(data.end)}`),
      toggle
    ),
    proof
  );
}

function monthView() {
  const all = state.periods;
  const data = report(ui.period);
  const index = all.indexOf(data);
  const year = data.id.slice(0, 4);
  const step = (offset) => go({ period: all[index + offset].id });
  const transactions = state.transactions.filter((t) => t.period === data.id);
  const spendOf = (lineId) => transactions.filter((t) => t.kind === 'spend' && t.category === lineId);
  // Each line is held up against what it comes to in an average finished month of the year.
  const finished = finishedIn(year);
  const average = (pick) => (finished.length ? finished.reduce((sum, p) => sum + pick(p), 0) / finished.length : null);
  const mean = (pick) => {
    const value = average(pick);
    return value == null ? '' : num(value);
  };

  const header = h(
    'div',
    { class: 'period-bar', 'data-fk-home': 'month:select' },
    h('h2', null, periodName(data.id)),
    h('span', { class: 'range' }, `${shortDate(data.start)} – ${shortDate(data.end)}`),
    data.open && h('span', { class: 'tag' }, 'i gang'),
    !data.has_salary && h('span', { class: 'tag' }, data.open ? 'ingen løn endnu' : 'ingen løn i måneden'),
    h('span', { class: 'spacer' }),
    h('button', { class: 'link', 'data-fk': 'month:year', onclick: () => go({ view: 'year', year }) }, 'Hele ' + year),
    h(
      'span',
      { class: 'stepper' },
      h('button', { disabled: index === 0, onclick: () => step(-1), 'aria-label': 'Forrige måned', 'data-fk': 'month:prev' }, icon('left')),
      h(
        'select',
        { 'aria-label': 'Måned', 'data-fk': 'month:select', onchange: (event) => go({ period: event.target.value }) },
        [...all].reverse().map((p) => h('option', { value: p.id, selected: p.id === data.id }, periodName(p.id) + (p.open ? ' (i gang)' : '')))
      ),
      h('button', { disabled: index === all.length - 1, onclick: () => step(1), 'aria-label': 'Næste måned', 'data-fk': 'month:next' }, icon('right'))
    )
  );

  const overspent = data.saved < -0.5;
  const savedLabel = overspent ? 'Brugt mere end lønnen' : data.open ? 'Sat til side indtil nu' : 'Sat til side';
  const statement = h(
    'div',
    { class: 'statement' },
    term('', null, signed(data.salary), 'Løn'),
    term('', ['−', 'minus'], signed(data.spend), 'Forbrug', 'efter bankens kategorier'),
    term(
      ' net',
      ['=', 'er lig med'],
      [signed(data.saved), ' ', h('span', { class: 'unit' }, 'kr.')],
      savedLabel,
      overspent && (data.has_salary ? 'taget fra saldoen eller opsparingen' : 'lønnen er ikke kommet i denne måned'),
      data.open || !data.has_salary ? 'mål ' + kr(data.target) : delta(data.saved - data.target, true, 'målet på ' + kr(data.target))
    )
  );

  // Salary, every bank category with its subcategories, and under the double rule what was set aside.
  const body = h('tbody');
  const cells = (no, label, actual, usual) => [h('td', { class: 'nr' }, no), label, h('td', { class: 'num band' }, actual), h('td', { class: 'num secondary' }, usual)];
  const unfold = (key, list) => {
    if (!ui.open.has(key)) return;
    const cls = 'detail' + (ui.unfolded === key ? ' fresh' : '');
    body.append(h('tr', { class: cls, 'data-fk-home': 'row:' + key }, h('td', { colspan: 4 }, transactionTable(list, 'Ingen posteringer i denne måned.'))));
  };
  // Every second line under a category is striped, counted afresh in each category.
  const addLine = (no, line, usual, group, strong, alt) => {
    const key = 'm:' + line.id;
    const idle = Math.abs(line.actual) < 0.5 && !line.count;
    body.append(
      h(
        'tr',
        { class: (strong ? 'group cathead' : 'line') + tint(group) + (alt ? ' alt' : '') + (idle ? ' idle' : '') + ' opens', onclick: opens(key) },
        cells(no, h('td', null, expandable(key, strong ? [catIcon(group), ' ', line.id.replace(' / ', ', ')] : line.name, line.count)), idle ? '–' : num(line.actual), usual)
      )
    );
    unfold(key, spendOf(line.id));
  };
  // Money in or out that is not spending opens the same way as a line does.
  const addKind = (kind, label, amount, strong, usual) => {
    const key = 'k:' + kind;
    const list = transactions.filter((t) => t.kind === kind);
    body.append(h('tr', { class: (strong ? 'group' : 'line') + ' opens', onclick: opens(key) }, cells('', h('td', null, expandable(key, label, list.length)), amount, usual)));
    unfold(key, list);
  };

  addKind('salary', 'Løn', num(data.salary), true, mean((p) => p.salary));
  data.groups.forEach((group, g) => {
    if (group.lines.length === 1) {
      // A category with a single subcategory is one row, named by both.
      addLine(lineNo(g, 0), group.lines[0], mean((p) => p.groups[g].lines[0].actual), group, true);
      return;
    }
    body.append(h('tr', { class: 'group cathead' + tint(group) }, cells(groupNo(g), h('td', { class: 'label' }, catIcon(group), group.name), num(group.actual), mean((p) => p.groups[g].actual))));
    group.lines.forEach((line, l) => addLine(lineNo(g, l), line, mean((p) => p.groups[g].lines[l].actual), group, false, l % 2 === 1));
  });
  body.append(
    h('tr', { class: 'total' }, cells('', h('td', { class: 'label' }, 'Forbrug i alt'), num(data.spend), mean((p) => p.spend))),
    h('tr', { class: 'result' }, cells('', h('td', { class: 'label' }, savedLabel), signed(data.saved), mean((p) => p.saved))),
    h('tr', { class: 'aside' }, cells('', h('td', { class: 'label' }, 'Ikke medregnet')))
  );
  addKind('extra', 'Ekstra indtægter', num(data.extra));
  addKind('savings', 'Overført til opsparing og investering, netto', signed(data.savings_moved));
  addKind('excluded', 'Udeladt i banken, netto ind på kontoen', signed(data.excluded));

  const sheet = h(
    'section',
    { class: 'block' },
    h('h3', null, 'Løn og forbrug efter bankens kategorier'),
    h(
      'div',
      { class: 'scroll' },
      h(
        'table',
        { class: 'sheet' },
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', { class: 'nr' }, 'Nr.'),
            h('th', { class: 'label' }, 'Tekst'),
            h('th', { class: 'num band' }, 'Faktisk'),
            h('th', { class: 'num' }, finished.length ? 'Gns. i ' + year : '')
          )
        ),
        body
      )
    )
  );

  return [header, h('section', { class: 'month-top', 'aria-label': 'Månedens resultat' }, statement, trust(data)), spendSplit(data), sheet];
}

function yearView() {
  const year = ui.year;
  const years = [...new Set(state.periods.map((p) => p.id.slice(0, 4)))];
  const inYear = state.periods.filter((p) => p.id.startsWith(year));
  const periods = finishedIn(year);
  const running = inYear.find((p) => p.open);
  // A finished month without a salary has spending but nothing to hold it against.
  const unpaid = inYear.filter((p) => !p.has_salary && !p.open);
  const count = periods.length;
  const months = count === 1 ? '1 måned' : `${count} måneder`;
  const total = (pick) => periods.reduce((sum, p) => sum + pick(p), 0);
  const open = (p) => go({ view: 'month', period: p.id });
  const target = state.target;

  const leftOut = [
    running && h('button', { class: 'link', onclick: () => open(running) }, monthName(running.id) + ' er i gang'),
    unpaid.map((p) => h('button', { class: 'link', onclick: () => open(p) }, monthName(p.id) + ' har ingen løn i eksporten')),
  ]
    .flat()
    .filter(Boolean);
  const header = h(
    'div',
    { class: 'period-bar' },
    h('h2', null, 'Året ' + year),
    h('span', { class: 'range' }, count === 1 ? '1 afsluttet måned' : `${count} afsluttede måneder`),
    h('span', { class: 'spacer' }),
    years.length > 1 &&
      h(
        'select',
        { 'aria-label': 'År', 'data-fk': 'year:select', onchange: (event) => go({ year: event.target.value }) },
        years.map((y) => h('option', { value: y, selected: y === year }, y))
      )
  );
  const aside = leftOut.length > 0 && h('p', { class: 'note' }, 'Tæller ikke med: ', leftOut.map((item, i) => [i > 0 && ', ', item]), '.');
  if (!count) return [header, h('p', { class: 'note' }, `Der er ingen afsluttede måneder med løn i ${year} endnu.`), aside];

  const sums = {
    salary: total((p) => p.salary),
    spend: total((p) => p.spend),
    saved: total((p) => p.saved),
    target: target * count,
    extra: total((p) => p.extra),
  };
  const means = Object.fromEntries(Object.entries(sums).map(([key, value]) => [key, value / count]));

  // The question is the average month, so the sum is written per month: salary − spending = set aside.
  const statement = h(
    'div',
    { class: 'statement year' },
    term('', null, signed(means.salary), 'Løn pr. måned', 'gennemsnit af ' + months),
    term('', ['−', 'minus'], signed(means.spend), 'Forbrug pr. måned', 'efter bankens kategorier'),
    term(
      ' net',
      ['=', 'er lig med'],
      [signed(means.saved), ' ', h('span', { class: 'unit' }, 'kr.')],
      means.saved < -0.5 ? 'Brugt mere end lønnen pr. måned' : 'Sat til side pr. måned',
      delta(means.saved - target, true, 'målet på ' + kr(target)),
      `${kr(sums.saved)} i alt på ${months}`,
      Math.abs(sums.extra) > 0.5 && `Ekstra indtægter på ${kr(sums.extra)} er ikke regnet med`
    )
  );

  const ledgerRow = (cls, first, values, dev, click) =>
    h(
      'tr',
      { class: cls, onclick: click },
      h('td', null, first),
      h('td', { class: 'num' }, num(values.salary)),
      h('td', { class: 'num' }, num(values.spend)),
      h('td', { class: 'num band' }, signed(values.saved)),
      h('td', { class: 'num' }, num(values.target)),
      h('td', { class: 'num' }, dev)
    );
  const ledger = h(
    'tbody',
    null,
    periods.map((p, i) =>
      ledgerRow(
        'line opens' + (i % 2 ? ' alt' : ''),
        h('button', { class: 'link', onclick: () => open(p) }, monthName(p.id)),
        { salary: p.salary, spend: p.spend, saved: p.saved, target: p.target },
        gain(p.saved, p.target, true),
        (event) => event.target.closest('button') || open(p)
      )
    ),
    ledgerRow('result', 'I alt', sums, gain(sums.saved, sums.target, true)),
    ledgerRow('mean', 'Gennemsnit pr. måned', means, gain(means.saved, means.target, true))
  );
  const ledgerHead = h(
    'thead',
    null,
    h(
      'tr',
      null,
      h('th', null, 'Måned'),
      h('th', { class: 'num' }, 'Løn'),
      h('th', { class: 'num' }, 'Forbrug'),
      h('th', { class: 'num band' }, 'Sat til side'),
      h('th', { class: 'num' }, 'Mål'),
      h('th', { class: 'num' }, 'Afvigelse')
    )
  );

  // Spending per bank category and subcategory, month by month. A subcategory opens to its postings.
  const ids = new Set(periods.map((p) => p.id));
  const spendOf = (lineId) => state.transactions.filter((t) => ids.has(t.period) && t.kind === 'spend' && t.category === lineId);
  const categories = h('tbody');
  const row = (cls, label, pick, no, lineId) => {
    const sum = total(pick);
    const key = lineId && `y:${year}:${lineId}`;
    const list = lineId ? spendOf(lineId) : [];
    const idle = lineId && Math.abs(sum) < 0.5 && !list.length;
    categories.append(
      h(
        'tr',
        { class: cls + (idle ? ' idle' : '') + (key ? ' opens' : ''), onclick: key && opens(key) },
        h('td', null, h('div', { class: 'cat' }, h('span', { class: 'nr' }, no), key ? expandable(key, label, list.length) : h('span', { class: 'name' }, label))),
        periods.map((p) => h('td', { class: 'num' }, num(pick(p)))),
        h('td', { class: 'num band' }, num(sum / count)),
        h('td', { class: 'num' }, num(sum))
      )
    );
    if (!key || !ui.open.has(key)) return;
    categories.append(
      h('tr', { class: 'detail' + (ui.unfolded === key ? ' fresh' : ''), 'data-fk-home': 'row:' + key }, h('td', { colspan: count + 3 }, yearPostings(list, periods)))
    );
  };
  state.groups.forEach((group, g) => {
    const many = group.lines.length > 1;
    if (many) row('group cathead' + tint(group), [catIcon(group), group.name], (p) => p.groups[g].actual, groupNo(g));
    group.lines.forEach((line, l) => row((many ? 'line' + (l % 2 ? ' alt' : '') : 'group cathead') + tint(group), many ? line.name : [catIcon(group), ' ', line.id.replace(' / ', ', ')], (p) => p.groups[g].lines[l].actual, lineNo(g, l), line.id));
  });
  row('total', 'Forbrug i alt', (p) => p.spend, '');
  const categoryHead = h(
    'thead',
    null,
    h(
      'tr',
      null,
      h('th', null, h('span', { class: 'nr' }, 'Nr.'), 'Kategori'),
      periods.map((p) => h('th', { class: 'num' }, MONTHS[Number(p.id.slice(5)) - 1].slice(0, 3))),
      h('th', { class: 'num band' }, 'Gns.'),
      h('th', { class: 'num' }, 'I alt')
    )
  );

  return [
    header,
    h('section', { class: 'month-top', 'aria-label': 'Årets resultat' }, statement, aside),
    h('section', { class: 'block' }, h('h3', null, 'Sat til side pr. måned'), yearChart(periods, open)),
    h('section', { class: 'block' }, h('h3', null, 'Forbrug pr. måned'), spendChart(periods, open)),
    h('section', { class: 'block' }, h('h3', null, 'Måned for måned'), h('div', { class: 'scroll' }, h('table', { class: 'sheet ledger' }, ledgerHead, ledger))),
    h('section', { class: 'block' }, h('h3', null, 'Forbrug pr. kategori'), h('div', { class: 'scroll' }, h('table', { class: 'grid' }, categoryHead, categories))),
  ];
}

// ---------- shell ----------

const RULE_KINDS = [
  ['excluded', 'Udeladt'],
  ['salary', 'Løn'],
  ['savings', 'Opsparing / investering'],
  ['extra', 'Ekstra indtægt'],
];

function settingsView() {
  const current = state.settings || { savings_target: state.target || 0, category_colors: [], rules: [] };
  const colors = [...(current.category_colors || [])];
  const rules = (current.rules || []).map((r) => ({
    bank_category: r.bank_category || '',
    bank_subcategory: r.bank_subcategory || '',
    sign: r.sign || '',
    kind: r.kind || 'excluded',
  }));
  const knownCategories = [...new Set((state.groups || []).map((g) => g.name))];

  const targetInput = h('input', {
    id: 'settings-target',
    type: 'number',
    min: '0',
    step: '100',
    required: true,
    value: String(current.savings_target ?? 0),
  });

  const statusMsg = h('span', { class: 'settings-status', role: 'status', 'aria-live': 'polite' });
  const colorsList = h('div', { class: 'color-list' });
  const addColorInput = h('input', {
    type: 'text',
    list: 'known-categories',
    placeholder: 'Tilføj bankkategori…',
    'aria-label': 'Tilføj kategorifarve',
  });
  const datalist = h('datalist', { id: 'known-categories' }, knownCategories.map((c) => h('option', { value: c })));

  function renderColors() {
    colorsList.replaceChildren(
      ...colors.map((name, i) =>
        h(
          'div',
          { class: 'color-row' },
          h('span', { class: 'swatch', style: `background: var(--cat-${i + 1})` }),
          h('input', {
            type: 'text',
            value: name,
            'aria-label': `Kategorifarve ${i + 1}`,
            oninput: (e) => {
              colors[i] = e.target.value;
            },
          }),
          h(
            'button',
            {
              type: 'button',
              class: 'ghost',
              onclick: () => {
                colors.splice(i, 1);
                renderColors();
              },
            },
            'Fjern'
          )
        )
      )
    );
  }
  renderColors();

  const rulesBody = h('tbody');
  function renderRules() {
    rulesBody.replaceChildren(
      ...rules.map((rule, i) =>
        h(
          'tr',
          { class: i % 2 ? 'alt' : '' },
          h(
            'td',
            null,
            h('input', {
              type: 'text',
              value: rule.bank_category,
              list: 'known-categories',
              placeholder: 'fx Løn og pension',
              'aria-label': `Bankkategori for regel ${i + 1}`,
              oninput: (e) => {
                rule.bank_category = e.target.value;
              },
            })
          ),
          h(
            'td',
            null,
            h('input', {
              type: 'text',
              value: rule.bank_subcategory,
              placeholder: 'Alle underkategorier',
              'aria-label': `Underkategori for regel ${i + 1}`,
              oninput: (e) => {
                rule.bank_subcategory = e.target.value;
              },
            })
          ),
          h(
            'td',
            null,
            h(
              'select',
              {
                'aria-label': `Type for regel ${i + 1}`,
                onchange: (e) => {
                  rule.kind = e.target.value;
                },
              },
              RULE_KINDS.map(([val, label]) => h('option', { value: val, selected: rule.kind === val }, label))
            )
          ),
          h(
            'td',
            { class: 'num' },
            h(
              'button',
              {
                type: 'button',
                class: 'ghost',
                onclick: () => {
                  rules.splice(i, 1);
                  renderRules();
                },
              },
              'Fjern'
            )
          )
        )
      )
    );
  }
  renderRules();

  const saveBtn = h('button', { type: 'submit', class: 'primary' }, 'Gem indstillinger');

  const form = h(
    'form',
    {
      class: 'settings-form',
      onsubmit: async (event) => {
        event.preventDefault();
        const parsed = Number(targetInput.value);
        if (!Number.isFinite(parsed) || parsed < 0) {
          showProblem('Indtast et gyldigt mål pr. måned på 0 kr. eller mere.');
          targetInput.focus();
          return;
        }
        const cleanColors = colors.map((c) => c.trim()).filter(Boolean);
        const cleanRules = rules
          .filter((r) => r.bank_category.trim())
          .map((r) => {
            const out = { bank_category: r.bank_category.trim(), kind: r.kind };
            if (r.bank_subcategory.trim()) out.bank_subcategory = r.bank_subcategory.trim();
            if (r.sign) out.sign = r.sign;
            return out;
          });
        saveBtn.disabled = true;
        statusMsg.textContent = '';
        showProblem(null);
        try {
          await api('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              savings_target: Math.round(parsed),
              category_colors: cleanColors,
              rules: cleanRules,
            }),
          });
          state = await api('/api/state');
          render();
          const fresh = document.querySelector('.settings-status');
          if (fresh) fresh.textContent = 'Indstillinger er gemt.';
        } catch (error) {
          showProblem('Kunne ikke gemme indstillinger.', error.message);
        } finally {
          saveBtn.disabled = false;
        }
      },
    },
    h(
      'section',
      { class: 'block settings-section' },
      h('h3', null, 'Opsparingsmål'),
      h(
        'div',
        { class: 'setup-field' },
        h('label', { for: 'settings-target' }, 'Mål pr. måned (kr.)'),
        targetInput,
        h('p', { class: 'muted small' }, 'Hvor meget du gerne vil sætte til side i gennemsnit pr. måned (løn minus forbrug).')
      )
    ),
    h(
      'section',
      { class: 'block settings-section' },
      h('h3', null, 'Kategorifarver (op til 6)'),
      h('p', { class: 'muted small' }, 'Navnet skal matche topkategorien i Danske Banks app. Øvrige kategorier samles under Andre kategorier.'),
      colorsList,
      datalist,
      h(
        'div',
        { class: 'file-row' },
        addColorInput,
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              const name = addColorInput.value.trim();
              if (!name) return;
              if (colors.length >= 6) {
                showProblem('Du kan højst vælge 6 kategorifarver.');
                return;
              }
              if (!colors.includes(name)) colors.push(name);
              addColorInput.value = '';
              showProblem(null);
              renderColors();
            },
          },
          'Tilføj farve'
        )
      )
    ),
    h(
      'section',
      { class: 'block settings-section' },
      h('h3', null, 'Regler for bankens kategorier'),
      h('p', { class: 'muted small' }, 'Første match vinder. Alt, der ikke rammer en regel, tæller som forbrug.'),
      h(
        'div',
        { class: 'scroll' },
        h(
          'table',
          { class: 'sheet rules-table' },
          h(
            'thead',
            null,
            h('tr', null, h('th', null, 'Bankkategori'), h('th', null, 'Underkategori (valgfri)'), h('th', null, 'Type'), h('th', { class: 'num' }, ''))
          ),
          rulesBody
        )
      ),
      h(
        'div',
        { class: 'setup-actions' },
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              rules.push({ bank_category: '', bank_subcategory: '', sign: '', kind: 'excluded' });
              renderRules();
            },
          },
          'Tilføj regel'
        )
      )
    ),
    h('div', { class: 'setup-actions settings-save' }, saveBtn, statusMsg)
  );

  return [
    h(
      'div',
      { class: 'period-bar' },
      h('h2', null, 'Indstillinger'),
      h('div', { class: 'spacer' }),
      state.periods.length > 0 && h('button', { type: 'button', class: 'link', onclick: () => go({ view: 'year' }) }, 'Tilbage til oversigt')
    ),
    state.workspace &&
      h('p', { class: 'muted small' }, 'Gemmes i ', h('code', null, state.workspace + '\\config\\overview.json'), ' (kan også redigeres direkte i filen).'),
    form,
  ];
}

const VIEWS = { year: yearView, month: monthView, settings: settingsView };

function setupView() {
  let targetValue = state.target > 0 ? String(state.target) : '4000';
  let chosenFile = null;
  const fileLabel = h('span', { class: 'muted' }, 'Ingen fil valgt endnu (kan også tilføjes bagefter)');
  const fileInput = h('input', {
    id: 'setup-csv',
    type: 'file',
    accept: '.csv,text/csv',
    hidden: true,
    onchange: () => {
      chosenFile = fileInput.files && fileInput.files[0];
      fileLabel.textContent = chosenFile ? chosenFile.name : 'Ingen fil valgt endnu (kan også tilføjes bagefter)';
    },
  });
  const targetInput = h('input', {
    id: 'setup-target',
    type: 'number',
    min: '0',
    step: '100',
    required: true,
    value: targetValue,
    oninput: () => {
      targetValue = targetInput.value;
    },
  });
  const submitBtn = h('button', { type: 'submit', class: 'primary' }, 'Gem og fortsæt');

  const form = h(
    'form',
    {
      class: 'setup-form',
      onsubmit: async (event) => {
        event.preventDefault();
        const parsed = Number(targetInput.value);
        if (!Number.isFinite(parsed) || parsed < 0) {
          showProblem('Indtast et gyldigt mål pr. måned på 0 kr. eller mere.');
          targetInput.focus();
          return;
        }
        submitBtn.disabled = true;
        showProblem(null);
        try {
          await api('/api/setup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ savings_target: Math.round(parsed) }),
          });
          if (chosenFile) {
            await uploadCsvFile(chosenFile);
          }
          await start();
        } catch (error) {
          submitBtn.disabled = false;
          showProblem('Kunne ikke gemme opsætningen.', error.message);
        }
      },
    },
    h(
      'div',
      { class: 'setup-field' },
      h('label', { for: 'setup-target' }, 'Mål for opsparing pr. måned (kr.)'),
      targetInput,
      h('p', { class: 'muted small' }, 'Hvor meget du gerne vil sætte til side i gennemsnit pr. måned (løn minus forbrug).')
    ),
    h(
      'div',
      { class: 'setup-field' },
      h('label', { for: 'setup-csv' }, 'Kontoudtog fra Danske Bank (valgfrit nu)'),
      h(
        'div',
        { class: 'file-row' },
        h('button', { type: 'button', onclick: () => fileInput.click() }, 'Vælg CSV-fil'),
        fileLabel
      ),
      fileInput
    ),
    h('div', { class: 'setup-actions' }, submitBtn)
  );

  return h(
    'section',
    { class: 'setup' },
    h('h2', null, 'Kom i gang med DanskeBankOverview'),
    h(
      'p',
      { class: 'secondary' },
      'DanskeBankOverview kører helt lokalt på din computer og bruger dine kategoriserede kontoudtog (CSV) fra Danske Bank. Vælg dit månedlige opsparingsmål for at oprette opsætningen.'
    ),
    form,
    state.workspace &&
      h('p', { class: 'muted small' }, 'Data og konfiguration gemmes i ', h('code', null, state.workspace), '.')
  );
}

function render() {
  tip.hidden = true;
  const main = document.getElementById('main');
  const uploadBtn = document.getElementById('csv-upload-btn');
  const settingsLink = document.getElementById('settings-link');
  if (uploadBtn) uploadBtn.hidden = !state.configured;
  if (settingsLink) {
    settingsLink.hidden = !state.configured;
    settingsLink.classList.toggle('active', ui.view === 'settings');
  }

  const warnings = state.warnings.map((text) => h('div', { class: 'warning', role: 'alert' }, icon('alert'), h('span', null, text)));
  if (!state.configured) {
    document.title = 'Opsætning · DanskeBankOverview';
    main.replaceChildren(...warnings, setupView());
    return;
  }
  if (ui.view === 'settings') {
    document.title = 'Indstillinger · DanskeBankOverview';
    main.replaceChildren(...warnings, ...settingsView().flat().filter(Boolean));
    return;
  }
  if (!state.periods.length) {
    document.title = 'DanskeBankOverview';
    main.replaceChildren(
      ...warnings,
      h(
        'div',
        { class: 'empty' },
        h('h2', null, 'Ingen kontoudtog fundet'),
        h('p', { class: 'secondary' }, 'Upload en CSV-eksport fra Danske Bank direkte her, eller læg filen i mappen data/ og genindlæs siden.'),
        h(
          'div',
          { class: 'setup-actions' },
          h(
            'button',
            {
              type: 'button',
              class: 'primary',
              onclick: () => document.getElementById('csv-file-input').click(),
            },
            'Vælg CSV-fil fra Danske Bank'
          )
        ),
        state.workspace &&
          h('p', { class: 'muted small' }, 'Data og konfiguration gemmes i ', h('code', null, state.workspace), '.')
      )
    );
    return;
  }
  settle();
  if (location.hash !== hashFor()) history.replaceState(null, '', hashFor());
  const trail = focusTrail(document.activeElement);

  main.replaceChildren(...warnings, ...VIEWS[ui.view]().flat().filter(Boolean));
  ui.unfolded = null;
  document.title = (ui.view === 'month' ? periodName(ui.period) : 'Året ' + ui.year) + ' · DanskeBankOverview';
  remember();

  // A re-render replaces the element that had focus. Put focus where the next action is,
  // else back on the same control, else on the row it belonged to, else on the page heading.
  const want = ui.focus;
  ui.focus = null;
  let target = null;
  if (want) target = findFocus(want.fk);
  if (!target && trail) {
    target = findFocus(trail.own) || trail.homes.map(findFocus).find(Boolean) || main.querySelector('h2');
    if (target && target.tagName === 'H2') target.setAttribute('tabindex', '-1');
  }
  if (target) {
    target.focus();
  }
}

async function start() {
  try {
    state = await api('/api/state');
  } catch (error) {
    document.getElementById('main').replaceChildren();
    showProblem('Kunne ikke hente data fra DanskeBankOverview. Tjek at programmet kører (python app.py).', error instanceof TypeError ? null : error.message, start);
    return;
  }
  showProblem(null);
  readHash();
  render();
}

window.addEventListener('hashchange', () => {
  if (!state) return;
  readHash();
  render();
});

// The address is the router, so the skip link moves focus itself instead of changing the hash.
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  document.getElementById('main').focus();
});

// Top-bar CSV upload: sends raw file bytes so Danske Bank's cp1252 encoding stays intact.
const topFileInput = document.getElementById('csv-file-input');
const topUploadBtn = document.getElementById('csv-upload-btn');
if (topUploadBtn && topFileInput) {
  topUploadBtn.addEventListener('click', () => topFileInput.click());
  topFileInput.addEventListener('change', async () => {
    const file = topFileInput.files && topFileInput.files[0];
    topFileInput.value = '';
    if (!file) return;
    topUploadBtn.disabled = true;
    showProblem(null);
    try {
      await uploadCsvFile(file);
      await start();
    } catch (error) {
      showProblem('Kunne ikke importere CSV-filen.', error.message);
    } finally {
      topUploadBtn.disabled = false;
    }
  });
}

recall();
start();
