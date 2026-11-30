'use strict';
const BOOKS = ['الكل', 'صحيح البخاري', 'صحيح مسلم', 'صحيح أبي داود', 'صحيح الترمذي', 'صحيح النسائي', 'صحيح ابن ماجه'];
const BOOK_NAMES = BOOKS.slice(1);
const LIMIT = 50;
let spg = 0;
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
const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00acc1'];
function arc(cx, cy, r, a0, a1) {
  const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return 'M' + cx + ' ' + cy + 'L' + x0 + ' ' + y0 + 'A' + r + ' ' + r + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + x1 + ' ' + y1 + 'Z';
}
function renderCharts(s) {
  const total = rows.length, pct = total ? s.all / total : 0;
  // 1. donut
  const R = 54, C = 2 * Math.PI * R;
  const donut = '<div class="chart"><h4>نسبة المقروء من الكل</h4><svg viewBox="0 0 160 160" class="donut" role="img" aria-label="نسبة المقروء"><circle cx="80" cy="80" r="' + R + '" fill="none" stroke="#e6dfda" stroke-width="22"/><circle cx="80" cy="80" r="' + R + '" fill="none" stroke="url(#g1)" stroke-width="22" stroke-dasharray="' + (C * pct) + ' ' + C + '" transform="rotate(-90 80 80)" stroke-linecap="butt"/><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#43a047"/><stop offset="1" stop-color="#00acc1"/></linearGradient></defs><text x="80" y="78" text-anchor="middle" font-size="26" font-weight="700" fill="#2b2220">' + ar(Math.round(pct * 1000) / 10) + '٪</text><text x="80" y="100" text-anchor="middle" font-size="11" fill="#5b4f4b">' + ar(s.all) + ' من ' + ar(total) + '</text></svg></div>';
  // 2. bars per book: read vs total
  const BW = 300, BH = 190, bw = 34, gap = (BW - 6 * bw) / 7, maxT = Math.max.apply(null, s.rd) || 1;
  let bars = '';
  BOOK_NAMES.forEach((n, b) => {
    const x = gap + b * (bw + gap), ht = 130 * s.rd[b] / maxT, hr = 130 * s.rd[b] / maxT, y0 = 150;
    bars += '<rect x="' + (BW - x - bw) + '" y="' + (y0 - ht) + '" width="' + bw + '" height="' + ht + '" rx="4" fill="' + COLORS[b] + '" opacity=".22"/>' +
      '<rect x="' + (BW - x - bw) + '" y="' + (y0 - hr) + '" width="' + bw + '" height="' + hr + '" rx="4" fill="' + COLORS[b] + '"/>' +
      '<text x="' + (BW - x - bw / 2) + '" y="' + (y0 - ht - 4) + '" text-anchor="middle" font-size="9" fill="#5b4f4b">' + ar(s.rd[b]) + '</text>' +
      '<text x="' + (BW - x - bw / 2) + '" y="166" text-anchor="middle" font-size="9" fill="#2b2220">' + n.replace('صحيح ', '') + '</text>';
  });
  const barch = '<div class="chart"><h4>المقروء من كل كتاب (عدد الأحاديث)</h4><svg viewBox="0 0 ' + BW + ' ' + BH + '" class="bars" role="img" aria-label="أعمدة الكتب">' + bars + '</svg></div>';
  // 3. pie share of reads
  let pie = '', a0 = -Math.PI / 2;
  if (s.all) {
    s.rd.forEach((v, b) => { if (!v) return; const a1 = a0 + 2 * Math.PI * v / s.all;
      pie += v === s.all ? '<circle cx="80" cy="80" r="70" fill="' + COLORS[b] + '"/>' : '<path d="' + arc(80, 80, 70, a0, a1) + '" fill="' + COLORS[b] + '" stroke="#fff" stroke-width="1.5"/>'; a0 = a1; });
  } else pie = '<circle cx="80" cy="80" r="70" fill="#e6dfda"/>';
  const legend = BOOK_NAMES.map((n, b) => '<li><i style="background:' + COLORS[b] + '"></i>' + n + ' <b>' + ar(s.all ? Math.round(1000 * s.rd[b] / s.all) / 10 : 0) + '٪</b></li>').join('');
  const piech = '<div class="chart"><h4>توزيع قراءتك على الكتب</h4><svg viewBox="0 0 160 160" class="donut" role="img" aria-label="توزيع القراءة">' + pie + '</svg><ul class="legend">' + legend + '</ul></div>';
  // 4. horizontal progress per book
  const hb = BOOK_NAMES.map((n, b) => { const p = s.tot[b] ? 100 * s.rd[b] / s.tot[b] : 0;
    return '<div class="hrow"><span class="hn">' + n + '</span><span class="htrack"><span style="width:' + p + '%;background:' + COLORS[b] + '"></span></span><span class="hp">' + ar(Math.round(p * 10) / 10) + '٪</span></div>'; }).join('');
  $('charts').innerHTML = donut + piech + barch + '<div class="chart"><h4>نسبة إنجاز كل كتاب</h4>' + hb + '</div>';
}
function renderProgress() {
  if ($('statsView').hidden) return;
  const s = stats();
  renderCharts(s);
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
  results = []; spg = 0;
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
  renderResults();
}
function renderResults() {
  const SVG = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>';
  $('list').innerHTML = results.slice(spg * LIMIT, (spg + 1) * LIMIT).map((i, n) =>
    '<article class="card' + (isBit(i) ? ' read' : '') + '"><p class="matn"><span class="num">' + ar(spg * LIMIT + n + 1) + '. </span>' + renderMatn(rows[i][0], rows[i][1]) +
    '</p><div class="foot2"><p class="book">' + rows[i][1] + '</p><button type="button" class="rd' + (isBit(i) ? ' on' : '') + '" data-i="' + i +
    '" aria-pressed="' + isBit(i) + '" aria-label="علّم الحديث كمقروء">' + SVG + '</button></div></article>').join('');
  const np = Math.ceil(results.length / LIMIT);
  $('more').textContent = np > 1 ? 'الصفحة ' + ar(spg + 1) + ' من ' + ar(np) + ' · ' + ar(results.length) + ' نتيجة' : '';
  $('spager').innerHTML = np > 1 ? (spg > 0 ? '<button type="button" class="chip" data-act="sprev">‹ السابق</button>' : '<span></span>') +
    (spg < np - 1 ? '<button type="button" class="chip on" data-act="snext">التالي ›</button>' : '<span></span>') : '';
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
  $('browseView').hidden = m !== 'b'; $('statsView').hidden = m !== 't'; $('searchView').hidden = m === 'b' || m === 't';
  $('tabB').classList.toggle('on', m === 'b'); $('tabT').classList.toggle('on', m === 't'); $('tabS').classList.toggle('on', m !== 'b' && m !== 't');
  if (m === 'b') renderBrowse();
  if (m === 't') renderProgress();
}
$('tabS').addEventListener('click', () => setMode('s'));
$('tabB').addEventListener('click', () => setMode('b'));
$('tabT').addEventListener('click', () => setMode('t'));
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
$('spager').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  spg += t.dataset.act === 'snext' ? 1 : -1; renderResults(); $('count').scrollIntoView();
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

(function(){var b=document.getElementById('toTop');if(!b)return;
function u(){b.hidden=(window.pageYOffset||document.documentElement.scrollTop)<400}
window.addEventListener('scroll',u,{passive:true});u();
b.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'})});})();
