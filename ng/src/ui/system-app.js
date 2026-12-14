// "Системник": shows what the coordinator's bookmark collected on polecompetition.com.
import { h, mount, fmt, toast } from './dom.js';
import { buildCategories, categoryIndex, toRow } from '../system/summary.js';

const STORE = 'ng-system';
const SOURCE = ['https://polecompetition.com', 'https://www.polecompetition.com'];
const app = document.getElementById('app');
const st = { data: null, index: new Map(), timing: false, direction: '', progress: '' };

try { st.data = JSON.parse(localStorage.getItem(STORE)); } catch { /* nothing saved yet */ }

const bookmarklet = () => {
  const page = new URL('system.html', location.href).href;
  const script = new URL('src/system/collect.js', location.href).href;
  return `javascript:(()=>{if(!location.hostname.endsWith('polecompetition.com')){alert('Спочатку відкрийте polecompetition.com');return}`
    + `window.__ngWin=window.open('${page}','ngsystem');var s=document.createElement('script');s.src='${script}?'+Date.now();document.body.appendChild(s)})()`;
};

const help = () => h('details', { class: 'card no-print', open: !st.data },
  h('summary', {}, 'Як отримати протоколи з polecompetition'),
  h('p', {}, 'Один раз: натисніть Ctrl+Shift+B, щоб зʼявився рядок закладок, і перетягніть туди мишкою цю кнопку:'),
  h('p', {}, h('a', { class: 'bookmarklet', href: bookmarklet(), onclick: (e) => { e.preventDefault(); toast('Не натискайте тут: перетягніть кнопку в рядок закладок'); } }, 'Передати протоколи')),
  h('p', {}, 'Далі щоразу: відкрийте polecompetition.com під адмінським акаунтом і натисніть закладку «Передати протоколи». Таблиця відкриється тут.'));

const places = (r) => (r.place ? h('strong', {}, r.place) : '—');
const notes = (r) => [
  ...r.zeros.map(z => `${z.judge}: «${z.el}» = 0`),
  ...r.missing.map(m => `немає протоколу: ${m}`),
  ...r.doubled.map(m => `два протоколи: ${m}`),
  r.fewJudges ? `суддів ${r.fewJudges.have} з ${r.fewJudges.expected}` : null,
  r.judged ? null : 'ще немає протоколів',
].filter(Boolean);

function table(cat) {
  const n = (v, cls = 'num') => h('td', { class: cls }, fmt(v));
  const head = cat.sport
    ? ['Техніка', 'Обовʼязкові', 'Артистизм', 'Чистота і штрафи', 'Штрафи HJ']
    : ['Судді', 'Середній бал', 'Штрафи HJ'];
  return h('section', { class: 'print-block' },
    h('h3', {}, cat.name, ' ', h('span', { class: cat.complete ? 'cell-submitted' : 'cell-draft' }, cat.complete ? '✓ все заповнено' : 'попередньо')),
    h('div', { class: 'table-wrap' }, h('table', { class: 'ranking' },
      h('thead', {}, h('tr', {}, ['Місце', 'Учасниця', ...head, 'Загальний', 'Перевірити'].map(t => h('th', {}, t)))),
      h('tbody', {}, cat.rows.map(r => h('tr', {},
        h('td', {}, places(r)),
        h('td', {}, r.athlete),
        cat.sport
          ? [n(r.technical, r.topTechnique ? 'num top-tech' : 'num'), n(r.mandatory), n(r.artistry), n(r.clean), n(r.head)]
          : [h('td', {}, r.judges.map(j => h('div', {}, `${j.judge}: ${fmt(j.total)}`))), n(r.art), n(r.head)],
        h('td', { class: 'num' }, h('strong', {}, r.judged ? fmt(r.total) : '—')),
        h('td', {}, notes(r).map(t => h('div', { class: r.judged ? 'warn' : 'muted' }, t)))))))));
}

function render() {
  const rows = (st.data?.rows ?? []);
  const cats = buildCategories(rows, st.index);
  const judged = cats.filter(c => c.rows.some(r => r.judged));
  const directions = [...new Set(judged.map(c => c.name.split(' · ')[0]))];
  const shown = judged.filter(c => !st.direction || c.name.startsWith(st.direction));
  const problems = shown.flatMap(c => c.rows.filter(r => r.judged && notes(r).length).map(r => `${c.name} — ${r.athlete}: ${notes(r).join('; ')}`));
  const technique = judged.filter(c => c.sport).flatMap(c => c.rows.filter(r => r.technical > 0).map(r => ({ ...r, cat: c.name })))
    .sort((a, b) => b.technical - a.technical).slice(0, 10);
  const button = (value, label) => h('button', { 'aria-selected': String(st.direction === value), onclick: () => { st.direction = value; render(); } }, label);

  mount(app,
    help(),
    st.progress ? h('p', { class: 'locked-note' }, st.progress) : null,
    st.data ? h('p', { class: 'muted' }, `${st.data.competition} · отримано ${new Date(st.data.at).toLocaleString('uk-UA')} · учасниць із протоколами: ${rows.filter(r => r.elements.length || r.exercises.length).length} з ${rows.length}`) : null,
    st.data?.failed ? h('p', { class: 'errors' }, `Не вдалося прочитати ${st.data.failed} учасниць. Натисніть закладку ще раз.`) : null,
    st.data && !st.timing ? h('p', { class: 'muted no-print' }, 'Категорії показані так, як на polecompetition. Щоб обʼєднані категорії були як у таймінгу, ',
      h('a', { href: 'index.html?next=system.html' }, 'увійдіть на платформі'), ' як організатор.') : null,
    st.data && !judged.length ? h('p', { class: 'card' }, 'На polecompetition ще немає жодного заповненого протоколу.') : null,
    judged.length ? h('div', { class: 'tabs no-print' }, button('', 'Усі'), directions.map(d => button(d, d)), h('button', { onclick: () => print() }, 'Друк')) : null,
    problems.length ? h('details', { class: 'errors', open: true }, h('summary', {}, `Треба перевірити: ${problems.length}`), h('ul', {}, problems.map(p => h('li', {}, p)))) : null,
    technique.length && !st.direction ? h('details', { class: 'card' }, h('summary', {}, 'Найвища техніка (для нагород)'),
      h('ol', {}, technique.map(r => h('li', {}, `${r.athlete} — ${fmt(r.technical)} · ${r.cat}`)))) : null,
    shown.map(table));
}

// Organiser signed in on this platform: take the categories from the timing.
async function loadTiming() {
  if (!st.data) return;
  try {
    const { supabase } = await import('../data/client.js');
    const { data: session } = await supabase.auth.getSession();
    if (!session.session) return;
    const { data, error } = await supabase.from('performances').select('athlete_name, categories!inner(name, sort_order, tournaments!inner(name))');
    if (error) return;
    const wanted = st.data.competition.toLowerCase();
    const cats = new Map();
    for (const p of data) {
      const c = p.categories;
      if (!c.tournaments.name.toLowerCase().includes(wanted)) continue;
      if (!cats.has(c.name)) cats.set(c.name, { name: c.name, sort_order: c.sort_order, athletes: [] });
      cats.get(c.name).athletes.push(p.athlete_name);
    }
    if (!cats.size) return;
    st.index = categoryIndex([...cats.values()]);
    st.timing = true;
    render();
  } catch { /* offline: keep polecompetition categories */ }
}

addEventListener('message', (e) => {
  if (!SOURCE.includes(e.origin) || e.data?.from !== 'ng-collect') return;
  const msg = e.data;
  if (msg.type === 'progress') st.progress = `Читаю протоколи: ${msg.done} з ${msg.total}…`;
  if (msg.type === 'error') st.progress = msg.message;
  if (msg.type === 'data') {
    e.source?.postMessage({ from: 'ng-system' }, e.origin);
    if (st.data?.at === msg.at) return;
    st.progress = '';
    st.data = { competition: msg.competition, at: msg.at, failed: msg.failed, rows: msg.items.map(toRow) };
    try { localStorage.setItem(STORE, JSON.stringify(st.data)); } catch { /* too big to keep: stays on screen */ }
    loadTiming();
  }
  render();
});

render();
loadTiming();
