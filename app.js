'use strict';
const BOOKS = ['الكل', 'صحيح البخاري', 'صحيح مسلم', 'صحيح أبي داود', 'صحيح الترمذي', 'صحيح النسائي', 'صحيح ابن ماجه'];
const BOOK_NAMES = BOOKS.slice(1);
const LIMIT = 40;
const KEY = 'sahih.read.v1';
const DIAC = /[\u0610-\u061A\u064B-\u0655\u0670\u06D6-\u06ED\u0640]/g;
function norm(s) {
  return s.replace(DIAC, '').replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
    .replace(/[^\u0621-\u064A0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
const HAR = '[\\u0610-\\u061A\\u064B-\\u0655\\u0670]*';
const SAL = '\\u0635' + HAR + '\\u0644' + HAR + '[\\u0649\\u064A]' + HAR + '\\s+\\u0627' + HAR + '\\u0644' + HAR + '\\u0644' + HAR + '\\u0647' + HAR +
  '\\s+\\u0639' + HAR + '\\u0644' + HAR + '\\u064A' + HAR + '\\u0647' + HAR + '\\s+\\u0648' + HAR + '\\u0633' + HAR + '\\u0644' + HAR + '\\u0645' + HAR;
const TOKEN = new RegExp(SAL + '|\\{[^{}]*\\}|\\([^()]*\\)', 'g');
const TOKEN_NOPAREN = new RegExp(SAL + '|\\{[^{}]*\\}', 'g');
const parenIsVerse = (inner, book) => book.includes('الترمذي') || norm(inner) === 'الحمد';
const ar = (n) => n.toLocaleString('ar-EG');
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderMatn(matn, book, allowParen) {
  const re = allowParen === false ? TOKEN_NOPAREN : TOKEN;
  const parts = matn.split(re), marks = matn.match(re) || [];
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    out += esc(parts[i]);
    if (i < marks.length) {
      const m = marks[i];
      if (m[0] === '{' || (m[0] === '(' && parenIsVerse(m.slice(1, -1), book))) out += '<span class="aya">' + esc(m) + '</span>';
      else if (m[0] === '(') out += renderMatn(m, book, false);
      else out += '<span class="sal">\uFDFA</span>';
    }
  }
  return out;
}

let INDEX = [], bk = -1, sc = -1, pg = 0;
const PAGE = 30;
let rows = [], idx = [], tok = [], bits = null, nbytes = 0;
let book = 'الكل', persisted = false;
const isBit = (i) => (bits[i >> 3] & (1 << (i & 7))) !== 0;
function encode() { let b = ''; for (let i = 0; i < bits.length; i++) b += String.fromCharCode(bits[i]); return btoa(b); }
function decode(code) {
  const o = new Uint8Array(nbytes);
  try { const b = atob(code); for (let i = 0; i < Math.min(b.length, nbytes); i++) o[i] = b.charCodeAt(i); } catch (e) {}
  return o;
}
function save() {
  try { localStorage.setItem(KEY, encode()); $('psave').textContent = 'محفوظ على الجهاز.'; }
  catch (e) { $('psave').textContent = 'تعذّر الحفظ على الجهاز: ' + e.message; }
}

async function loadData() {
  try { INDEX = (await (await fetch('index.json')).json()).map((x) => x); } catch (e) {}
  const res = await fetch('data.gz');
  if (!res.ok) throw new Error('fetch');
  const s = res.body.pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(s).text());
}

function stats() {
  const tot = BOOK_NAMES.map(() => 0), rd = BOOK_NAMES.map(() => 0);
  let all = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = isBit(i); if (r) all++;
    for (let b = 0; b < BOOK_NAMES.length; b++) if (rows[i][1].includes(BOOK_NAMES[b])) { tot[b]++; if (r) rd[b]++; }
  }
  return { tot, rd, all };
}
function renderProgress() {
  const s = stats();
  $('ph').textContent = 'تقدّم القراءة: ' + ar(s.all) + ' حديثًا مقروءًا';
  $('plist').innerHTML = BOOK_NAMES.map((n, b) =>
    '<li><span class="pname">' + n + '</span><span>قرأت ' + ar(s.rd[b]) + ' من ' + ar(s.tot[b]) + '، باقي ' + ar(s.tot[b] - s.rd[b]) +
    '</span><span class="pbar"><span style="width:' + (s.tot[b] ? 100 * s.rd[b] / s.tot[b] : 0) + '%"></span></span></li>').join('');
  $('code').value = 'HR1:' + encode();
}

let results = [];
function search() {
  const words = norm($('q').value).split(' ').filter(Boolean);
  const phrase = words.join(' '), exact = $('exact').checked, multi = words.length > 1;
  results = [];
  if (phrase) {
    for (let i = 0; i < idx.length; i++) {
      if (book !== 'الكل' && !rows[i][1].includes(book)) continue;
      const t = idx[i];
      const ok = !multi ? (exact ? tok[i].has(phrase) : t.indexOf(phrase) !== -1)
        : exact ? (' ' + t + ' ').indexOf(' ' + phrase + ' ') !== -1 : t.indexOf(phrase) !== -1;
      if (ok) results.push(i);
    }
  }
  $('hint').hidden = !!phrase;
  $('count').textContent = !phrase ? '' : results.length === 0 ? 'مفيش نتيجة مطابقة' : ar(results.length) + ' نتيجة' + (book !== 'الكل' ? ' في ' + book : '');
  const SVG = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>';
  $('list').innerHTML = results.slice(0, LIMIT).map((i, n) =>
    '<article class="card' + (isBit(i) ? ' read' : '') + '"><p class="matn"><span class="num">' + ar(n + 1) + '. </span>' + renderMatn(rows[i][0], rows[i][1]) +
    '</p><div class="foot2"><p class="book">' + rows[i][1] + '</p><button type="button" class="rd' + (isBit(i) ? ' on' : '') + '" data-i="' + i +
    '" aria-pressed="' + isBit(i) + '" aria-label="علّم الحديث كمقروء">' + SVG + '</button></div></article>').join('');
  $('more').textContent = results.length > LIMIT ? 'وفي ' + ar(results.length - LIMIT) + ' نتيجة تانية. ضيّق البحث بكلمة زيادة.' : '';
}

const SVG2 = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>';
function renderBrowse() {
  const v = $('browseView'); let h = '';
  if (bk < 0) {
    h = '<ul class="blist">' + INDEX.map((b, i) => {
      const u = new Set(); b.secs.forEach((x) => x[1].forEach((r) => u.add(r)));
      let rd = 0; u.forEach((r) => { if (isBit(r)) rd++; });
      return '<li><button type="button" class="bitem" data-bk="' + i + '"><span class="bname">' + BOOK_NAMES[i] + '</span><span class="bsub">' + ar(b.secs.length) + ' كتابًا (بابًا رئيسيًا) · قرأت ' + ar(rd) + ' من ' + ar(u.size) + '</span></button></li>';
    }).join('') + '</ul>';
  } else if (sc < 0) {
    h = '<button type="button" class="back" data-act="books">› كل الكتب</button><h2 class="bh">' + BOOK_NAMES[bk] + '</h2><ol class="slist">' +
      INDEX[bk].secs.map((x, j) => { let rd = 0; x[1].forEach((r) => { if (isBit(r)) rd++; });
        return '<li><button type="button" class="sitem" data-sc="' + j + '"><span class="sn">' + ar(j + 1) + '</span><span class="sname">كتاب ' + x[0] + '</span><span class="ssub">' + ar(rd) + '/' + ar(x[1].length) + '</span></button></li>'; }).join('') + '</ol>';
  } else {
    const secs = INDEX[bk].secs, list = secs[sc][1], pages = Math.ceil(list.length / PAGE);
    h = '<button type="button" class="back" data-act="secs">› ' + BOOK_NAMES[bk] + '</button><h2 class="bh">كتاب ' + secs[sc][0] + '</h2><p class="muted">' + ar(list.length) + ' حديثًا · الصفحة ' + ar(pg + 1) + ' من ' + ar(pages) + '</p><div>' +
      list.slice(pg * PAGE, (pg + 1) * PAGE).map((i, n) =>
        '<article class="card' + (isBit(i) ? ' read' : '') + '"><p class="matn"><span class="num">' + ar(pg * PAGE + n + 1) + '. </span>' + renderMatn(rows[i][0], rows[i][1]) +
        '</p><div class="foot2"><p class="book">' + rows[i][1] + '</p><button type="button" class="rd' + (isBit(i) ? ' on' : '') + '" data-i="' + i + '" aria-pressed="' + isBit(i) + '" aria-label="علّم الحديث كمقروء">' + SVG2 + '</button></div></article>').join('') + '</div><div class="pager">' +
      (pg > 0 ? '<button type="button" class="chip" data-act="prev">‹ السابق</button>' : sc > 0 ? '<button type="button" class="chip" data-act="prevsec">‹ الكتاب السابق</button>' : '<span></span>') +
      (pg < pages - 1 ? '<button type="button" class="chip on" data-act="next">التالي ›</button>' : sc < secs.length - 1 ? '<button type="button" class="chip on" data-act="nextsec">الكتاب التالي ›</button>' : '<span></span>') + '</div>';
  }
  v.innerHTML = h;
}
function setMode(m) {
  $('browseView').hidden = m !== 'b'; $('searchView').hidden = m === 'b';
  $('tabB').classList.toggle('on', m === 'b'); $('tabS').classList.toggle('on', m !== 'b');
  if (m === 'b') renderBrowse();
}
$('tabS').addEventListener('click', () => setMode('s'));
$('tabB').addEventListener('click', () => setMode('b'));
$('browseView').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.classList.contains('rd')) {
    const i = +t.dataset.i; bits[i >> 3] ^= 1 << (i & 7);
    const on = isBit(i); t.classList.toggle('on', on); t.setAttribute('aria-pressed', on);
    t.closest('.card').classList.toggle('read', on); save(); renderProgress(); return;
  }
  if (t.dataset.bk) { bk = +t.dataset.bk; sc = -1; }
  else if (t.dataset.sc) { sc = +t.dataset.sc; pg = 0; }
  else {
    const a = t.dataset.act;
    if (a === 'books') bk = -1; else if (a === 'secs') sc = -1;
    else if (a === 'prev') pg--; else if (a === 'next') pg++;
    else if (a === 'prevsec') { sc--; pg = 0; } else if (a === 'nextsec') { sc++; pg = 0; }
  }
  renderBrowse(); window.scrollTo(0, 0);
});

function init(data) {
  rows = data; nbytes = Math.ceil(rows.length / 8);
  idx = rows.map((r) => norm(r[0])); tok = idx.map((t) => new Set(t.split(' ')));
  let saved = '';
  try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
  bits = decode(saved);
  $('fact').textContent = ar(rows.length) + ' حديثًا';
  $('progress').hidden = false;
  $('psave').textContent = saved ? 'محفوظ على الجهاز.' : 'القراءة بتتحفظ على الجهاز تلقائيًا.';
  $('chips').innerHTML = BOOKS.map((b) => '<button type="button" class="chip' + (b === book ? ' on' : '') + '" data-b="' + b + '">' + b + '</button>').join('');
  renderProgress(); search();
}
$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  book = b.dataset.b;
  document.querySelectorAll('#chips .chip').forEach((c) => c.classList.toggle('on', c.dataset.b === book));
  search();
});
$('q').addEventListener('input', search);
$('exact').addEventListener('change', search);
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('.rd'); if (!b) return;
  const i = +b.dataset.i; bits[i >> 3] ^= 1 << (i & 7);
  const on = isBit(i);
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  b.closest('.card').classList.toggle('read', on);
  save(); renderProgress();
});
$('restoreBtn').addEventListener('click', () => {
  const t = $('restoreText').value.trim();
  if (!t.startsWith('HR1:')) { $('restoreMsg').textContent = 'الكود غير صحيح'; return; }
  bits = decode(t.slice(4)); save(); renderProgress(); search();
  $('restoreMsg').textContent = 'تم استرجاع القراءة'; $('restoreText').value = '';
});
loadData().then(init).catch(() => { $('fact').textContent = 'المتصفح مش قادر يحمّل البيانات. جرّب Chrome حديث.'; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
