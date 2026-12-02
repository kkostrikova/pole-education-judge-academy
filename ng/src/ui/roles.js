import { h } from './dom.js';

// The protocols a judge can take in a tournament, per kind of category.
export const ROLES = {
  sport: [
    { panel: 'technical', seat_no: 1, label: 'Техніка' },
    { panel: 'mandatory', seat_no: 1, label: 'Обовʼязкові елементи' },
    { panel: 'artistry', seat_no: 1, label: 'Артистизм і хореографія' },
    { panel: 'deductions', seat_no: 1, label: 'Штрафи' },
    { panel: 'head', seat_no: 1, label: 'Head Judge' },
  ],
  art: [
    ...[1, 2, 3, 4, 5].map(n => ({ panel: 'art', seat_no: n, label: `Арт ${n}` })),
    { panel: 'head', seat_no: 1, label: 'Head Judge' },
  ],
};
export const KIND_TITLES = { sport: 'Спорт', art: 'Арт' };

export const sameRole = (a, b) => a.panel === b.panel && a.seat_no === b.seat_no;

// One block of role buttons. Taken by someone else: disabled with her name; mine: highlighted.
export function rolesBlock({ kind, claims, email, isAdmin, onTake, onOpen, onRelease, onFree }) {
  const mine = claims.find(c => c.kind === kind && c.email === email);
  return h('section', { class: 'card roles', 'data-kind': kind },
    h('h3', {}, KIND_TITLES[kind]),
    h('div', { class: 'role-grid' }, ROLES[kind].map(role => {
      const holder = claims.find(c => c.kind === kind && sameRole(c, role));
      const isMine = holder && holder.email === email;
      const taken = holder && !isMine;
      return h('div', { class: 'role-cell' },
        h('button', {
          type: 'button', class: `role${isMine ? ' is-mine' : ''}`, disabled: taken,
          'data-role': `${kind}:${role.panel}:${role.seat_no}`, 'aria-pressed': isMine ? 'true' : 'false',
          onclick: () => (isMine ? onOpen(kind, role) : onTake(kind, role)),
        }, role.label, h('small', {}, isMine ? 'ваш протокол · відкрити' : taken ? `зайнято · ${holder.judge_name || holder.email}` : 'вільно')),
        taken && isAdmin ? h('button', { type: 'button', class: 'link', onclick: () => onFree(kind, role, holder) }, 'звільнити') : null);
    })),
    mine ? h('button', { type: 'button', class: 'link', onclick: () => onRelease(kind) }, 'Звільнити мій протокол') : null);
}
