import { h, mount } from './dom.js';

const keyFor = (tournamentId) => `ng-judge-name:${tournamentId}`;
const read = (k) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const write = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* not remembered */ } };

// «Хто судить ▾» above the page: judges take turns at one seat, each picks her own name.
// The choice stays on this device until someone changes it; every protocol saved here records it.
export function makeJudgePicker(api, doc = document) {
  const holder = h('div', { class: 'page judge-picker', hidden: true });
  doc.getElementById('app')?.before(holder);
  let tournamentId = null;
  let roster = [];
  let name = '';
  let token = 0;

  const draw = () => {
    holder.hidden = roster.length === 0;
    holder.classList.toggle('missing', roster.length > 0 && !name);
    if (!roster.length) { mount(holder); return; }
    const select = h('select', {
      'aria-label': 'Хто судить',
      onchange: (e) => { name = e.target.value; write(keyFor(tournamentId), name); draw(); },
    },
    h('option', { value: '', selected: !name }, '— оберіть своє імʼя —'),
    roster.map(j => h('option', { value: j.full_name, selected: j.full_name === name }, j.full_name)));
    mount(holder, h('label', {}, 'Хто судить:', select));
  };

  return {
    async use(id) {
      if (!id || id === tournamentId) return;
      tournamentId = id;
      const mine = ++token;
      let list = [];
      try { list = await api.judges(id); } catch { list = []; }
      if (mine !== token) return;
      roster = list;
      const saved = read(keyFor(id));
      name = roster.some(j => j.full_name === saved) ? saved : '';
      draw();
    },
    current: () => name,
    required: () => roster.length > 0,
  };
}
