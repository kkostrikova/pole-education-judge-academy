// "Системник": shows what the coordinator's bookmark collected on polecompetition.com.
import { h, mount, fmt, toast } from './dom.js';
import { buildCategories, categoryIndex, oscars, toRow } from '../system/summary.js';

const STORE = 'ng-system';
const SOURCE = ['https://polecompetition.com', 'https://www.polecompetition.com'];
const app = document.getElementById('app');
const st = { data: null, index: new Map(), timing: false, direction: '', category: '', mode: 'categories', top: 5, progress: '', link: window.opener, req: 0, waiting: 0 };

try { st.data = JSON.parse(localStorage.getItem(STORE)); } catch { /* nothing saved yet */ }
if (st.data && !st.data.rows?.every(r => r.cp != null)) st.data = null; // saved by the previous version

const save = () => { try { localStorage.setItem(STORE, JSON.stringify(st.data)); } catch { /* too big to keep: stays on screen */ } };

// Asks the polecompetition tab for the protocols of these registrations.
function load(ids) {
  if (!st.link || st.link.closed) {
    st.progress = 'Немає звʼязку з polecompetition. Відкрийте його й натисніть закладку «Передати протоколи».';
    return render();
  }
  const req = ++st.req;
  st.waiting = req;
  st.progress = 'Читаю протоколи…';
  for (const origin of SOURCE) st.link.postMessage({ from: 'ng-system', type: 'load', req, ids }, origin);
  setTimeout(() => {
    if (st.waiting !== req || st.progress !== 'Читаю протоколи…') return;
    st.progress = 'polecompetition не відповідає. Перевірте, що його вкладка відкрита, і натисніть там закладку ще раз.';
    render();
  }, 15000);
  render();
}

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

function oscarView(cats) {
  const loaded = cats.reduce((n, c) => n + c.rows.filter(r => r.judged).length, 0);
  const top = { 0: st.top, 1: st.top };
  return h('div', { class: 'page-section' },
    h('p', { class: 'card no-print' }, 'Оскар рахується по всіх категоріях, тому спершу треба прочитати їх усі. Це довго, робіть наприкінці. ',
      h('button', { class: 'primary', onclick: () => load(cats.flatMap(c => c.ids)) }, 'Прочитати всі категорії'),
      ' Показувати по ',
      h('select', { onchange: (e) => { st.top = Number(e.target.value); render(); } }, [5, 6].map(n => h('option', { value: n, selected: n === st.top }, n))),
      ' у групі. ', h('button', { onclick: () => print() }, 'Друк')),
    h('p', { class: 'muted no-print' }, `Прочитано протоколів: ${loaded}.`),
    oscars(cats, top).map(a => h('section', { class: 'card' }, h('h2', {}, a.title),
      a.groups.map(g => h('div', {}, h('h3', {}, `${g.label} (учасниць у розрахунку: ${g.total})`),
        g.winners.length ? h('ol', {}, g.winners.map(w => h('li', {}, `${w.athlete} — ${fmt(w.value)} · ${w.category}`))) : h('p', { class: 'muted' }, 'Ще немає балів.'))))));
}

function render() {
  const rows = st.data?.rows ?? [];
  const cats = buildCategories(rows, st.index);
  const directions = [...new Set(cats.map(c => c.name.split(' · ')[0]))];
  const current = cats.find(c => c.name === st.category);
  const problems = (current?.rows ?? []).filter(r => r.judged && notes(r).length).map(r => `${r.athlete}: ${notes(r).join('; ')}`);
  const tab = (on, label, click, extra = {}) => h('button', { 'aria-selected': String(on), onclick: click, ...extra }, label);
  const open = (c) => { st.category = c.name; load(c.ids); };

  const modes = st.data ? h('div', { class: 'tabs no-print' },
    tab(st.mode === 'categories', 'Категорії', () => { st.mode = 'categories'; render(); }),
    tab(st.mode === 'oscar', 'Оскар', () => { st.mode = 'oscar'; render(); })) : null;
  if (st.mode === 'oscar' && st.data) return mount(app, help(), st.progress ? h('p', { class: 'locked-note' }, st.progress) : null, modes, oscarView(cats));

  mount(app,
    help(),
    st.progress ? h('p', { class: 'locked-note' }, st.progress) : null,
    st.data ? h('p', { class: 'muted no-print' }, `${st.data.competition} · оновлено ${new Date(st.data.at).toLocaleString('uk-UA')}`) : null,
    st.data && !st.timing ? h('p', { class: 'muted no-print' }, 'Категорії показані так, як на polecompetition. Щоб обʼєднані категорії були як у таймінгу, ',
      h('a', { href: 'index.html?next=system.html' }, 'увійдіть на платформі'), ' як організатор.') : null,
    modes,
    directions.length ? h('div', { class: 'tabs no-print' }, directions.map(d => tab(st.direction === d, d, () => { st.direction = d; st.category = ''; render(); }))) : null,
    st.direction ? h('div', { class: 'cat-list no-print' }, cats.filter(c => c.name.split(' · ')[0] === st.direction)
      .map(c => tab(c.name === st.category, c.name.slice(st.direction.length + 3) || c.name, () => open(c)))) : null,
    current ? h('div', { class: 'tabs no-print' },
      h('button', { class: 'primary', onclick: () => load(current.ids) }, '↻ Оновити цю категорію'),
      h('button', { onclick: () => print() }, 'Друк')) : null,
    problems.length ? h('details', { class: 'errors', open: true }, h('summary', {}, `Треба перевірити: ${problems.length}`), h('ul', {}, problems.map(p => h('li', {}, p)))) : null,
    current ? table(current) : st.data ? h('p', { class: 'card' }, 'Оберіть напрям, а потім категорію, яка зараз судиться.') : null,
    null);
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
  st.link = e.source ?? st.link;
  if (msg.type === 'progress') st.progress = `Читаю протоколи: ${msg.done} з ${msg.total}…`;
  if (msg.type === 'error') st.progress = msg.message;
  if (msg.type === 'list') {
    e.source?.postMessage({ from: 'ng-system', type: 'list-ack' }, e.origin);
    if (st.listAt === msg.at) return;
    st.listAt = msg.at;
    st.progress = '';
    st.data = { competition: msg.competition, at: msg.at, rows: msg.items.map(item => toRow({ item })) };
    save();
    loadTiming();
    const current = buildCategories(st.data.rows, st.index).find(c => c.name === st.category);
    if (current) return load(current.ids);
  }
  if (msg.type === 'details' && st.data) {
    const got = new Map(msg.items.map(x => [x.cp, x.details]));
    st.data.rows = st.data.rows.map(row => {
      if (!got.has(row.cp)) return row;
      const { elements, exercises } = toRow({ item: {}, details: got.get(row.cp) });
      return { ...row, elements, exercises };
    });
    st.data.at = msg.at;
    st.progress = msg.failed ? `Не вдалося прочитати ${msg.failed} учасниць. Натисніть «Оновити».` : '';
    st.waiting = 0;
    save();
  }
  render();
});

render();
loadTiming();
