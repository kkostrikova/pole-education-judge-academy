import { h } from './dom.js';
import { renderProtocolForm } from './protocol-form.js';
import { submitErrors } from '../scoring/sheet.js';

export const sheetKey = (perfId, seatId) => `${perfId}:${seatId}`;

export function sheetEditor({ protocol, ctx, perf, seatId, queue, data, locked, lockedNote = null, judge = null, onSubmitted = () => {} }) {
  const id = sheetKey(perf.id, seatId);
  let latest = data ?? {};
  let timer;
  const formEl = h('div', { class: 'protocol' });
  renderProtocolForm(formEl, {
    protocol, apparatus: ctx.apparatus, data: latest, readOnly: locked,
    onChange: (d) => {
      if (judge?.current()) d.judge = judge.current();
      latest = d;
      queue.stage({ id, performanceId: perf.id, seatId, data: d, submit: false });
      clearTimeout(timer);
      timer = setTimeout(() => queue.flush(), 800);
    },
  });
  const errorsEl = h('div', { class: 'errors', role: 'alert' });

  const submit = () => {
    if (judge?.current()) latest = { ...latest, judge: judge.current() };
    const errs = submitErrors(protocol, latest, ctx);
    if (judge?.required() && !judge.current()) errs.unshift('Оберіть угорі, хто судить (своє імʼя зі списку)');
    if (errs.length) {
      errorsEl.replaceChildren(h('p', {}, 'Перед надсиланням виправте:'), h('ul', {}, errs.map(e => h('li', {}, e))));
      errorsEl.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      return;
    }
    const who = latest.judge ? ` від імені «${latest.judge}»` : '';
    if (!window.confirm(`Надіслати протокол №${perf.start_no}${who}? Після цього змінити його зможе лише Head Judge.`)) return;
    clearTimeout(timer);
    queue.stage({ id, performanceId: perf.id, seatId, data: latest, submit: true });
    queue.flush();
    onSubmitted();
  };

  return h('div', { class: 'sheet-editor' }, formEl, errorsEl,
    locked
      ? h('div', { class: 'locked-note' }, lockedNote ?? 'Протокол надіслано. Змінити його може лише Head Judge.')
      : h('button', { type: 'button', class: 'primary big', onclick: submit }, 'Надіслати протокол'));
}
