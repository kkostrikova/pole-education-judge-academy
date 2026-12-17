// Turns the protocols collected from polecompetition.com into category tables. Pure functions, no DOM.
import { rankCategory } from '../scoring/ranking.js';

// Protocol type ids as polecompetition numbers them.
const TECHNICAL = [1, 2, 3];
const CLEAN = 4;
const ARTISTRY = 5;
const ART = 6;
const MANDATORY = 7;
const HEAD = 8;

const round = (x) => Math.round(x * 100) / 100 + 0;
const sum = (list, f) => list.reduce((s, x) => s + (Number(f(x)) || 0), 0);

export const nameKey = (name) => String(name).toLowerCase().replace(/[ʼ’'`]/g, '').split(/\s+/).filter(Boolean).sort().join(' ');
const direction = (s) => String(s).split(/[(·]/)[0].trim();

function sessions(elements) {
  const map = new Map();
  for (const e of elements) {
    const key = `${e.judge}|${e.session}`;
    if (!map.has(key)) map.set(key, { judge: e.judge, items: [] });
    map.get(key).items.push(e);
  }
  return [...map.values()].map(s => ({ judge: s.judge, total: round(sum(s.items, i => i.score)) }));
}

export function athleteResult(row) {
  const sport = /sport/i.test(row.trend);
  const of = (...types) => row.elements.filter(e => types.includes(e.t));
  const score = (...types) => round(sum(of(...types), e => e.score));
  const judges = sessions(of(ART));
  const art = judges.length ? round(sum(judges, j => j.total) / judges.length) : 0;
  const mandatory = round(sum(row.exercises, x => x.result) + score(MANDATORY));
  const [technical, artistry, clean, head] = [score(...TECHNICAL), score(ARTISTRY), score(CLEAN), score(HEAD)];
  const judged = row.elements.length > 0 || row.exercises.length > 0;

  // Every field starts at 0 there, so a skipped criterion is saved as 0. Penalties are negative
  // and technique legitimately has zeros (elements not performed), so neither is reported.
  const zeros = of(ART, ARTISTRY).filter(e => e.max > 0 && !Number(e.score)).map(e => ({ judge: e.judge, el: e.el }));

  const parts = sport ? [['техніка', TECHNICAL], ['артистизм', [ARTISTRY]], ['чистота і штрафи', [CLEAN]]] : [];
  const missing = judged ? parts.filter(([, t]) => !of(...t).length).map(([n]) => n) : [];
  const doubled = [...parts, ['головний суддя', [HEAD]]].filter(([, t]) => sessions(of(...t)).length > 1).map(([n]) => n);

  return {
    athlete: row.athlete, order: row.order, sport, judged, judges, art, technical, artistry, mandatory, clean, head, zeros, missing, doubled,
    total: round((sport ? technical + artistry + mandatory + clean : art) + head),
  };
}

// The timing categories of this platform, keyed by direction and athlete name.
export function categoryIndex(categories) {
  const index = new Map();
  for (const c of categories) {
    for (const entry of c.athletes) {
      for (const person of entry.split('+')) index.set(`${direction(c.name)}|${nameKey(person)}`, { name: c.name, order: c.sort_order, entry });
    }
  }
  return index;
}

export function buildCategories(rows, index = new Map()) {
  const cats = new Map();
  for (const row of rows) {
    const hit = index.get(`${direction(row.trend)}|${nameKey(row.athlete)}`);
    const name = hit?.name ?? [direction(row.trend), row.age, row.level, /duo|дует|пар|груп/i.test(row.discipline ?? '') ? row.discipline : ''].filter(Boolean).join(' · ');
    if (!cats.has(name)) cats.set(name, { name, order: hit?.order ?? 10000, entries: new Map(), ids: [] });
    const entry = hit?.entry ?? row.athlete;
    const merged = cats.get(name).entries.get(entry);
    if (row.cp != null) cats.get(name).ids.push(row.cp);
    // A duet or group is registered once per person: join their protocols into one line.
    if (merged) {
      merged.elements = [...merged.elements, ...row.elements];
      merged.exercises = [...merged.exercises, ...row.exercises];
    } else {
      cats.get(name).entries.set(entry, { ...row, athlete: entry });
    }
  }

  return [...cats.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'uk')).map(c => {
    const results = [...c.entries.values()].map(athleteResult).sort((a, b) => a.order - b.order);
    const expected = Math.max(0, ...results.map(r => r.judges.length));
    const best = Math.max(0, ...results.filter(r => r.sport).map(r => r.technical));
    const ranked = rankCategory(results.map(r => ({ r, status: r.judged ? 'confirmed' : 'pending', final: r.total })));
    const placed = ranked.map(({ r, place }) => ({
      ...r, place,
      fewJudges: !r.sport && r.judged && r.judges.length < expected ? { have: r.judges.length, expected } : null,
      topTechnique: r.sport && best > 0 && r.technical === best,
    }));
    const complete = placed.every(r => r.judged && !r.zeros.length && !r.missing.length && !r.doubled.length && !r.fewJudges);
    return { name: c.name, sport: placed[0].sport, complete, ids: c.ids, rows: placed };
  });
}

// One registration from polecompetition with its protocols, in the shape used above.
export function toRow({ item, details }) {
  const p = item.participation ?? {};
  const full = (x) => [x?.firstName, x?.lastName].filter(Boolean).join(' ');
  return {
    cp: item.competitionParticipationId,
    athlete: full(p.Athlete).replace(/\s+/g, ' ').trim(),
    order: item.performanceOrder ?? 0,
    trend: p.AthleteTrend?.trends ?? '',
    age: p.AthleteAge?.age ?? '',
    level: p.Level?.name ?? '',
    discipline: p.discipline?.name ?? '',
    elements: (details?.elementResults ?? []).map((r) => ({
      t: r.detail?.protocolType?.id ?? r.protocolTypeId,
      el: String(r.detail?.elementName ?? '').trim(),
      max: Number(r.detail?.maxScore) || 0,
      score: Number(r.score) || 0,
      judge: full({ firstName: r.judge?.lastName, lastName: r.judge?.firstName }) || 'суддя',
      session: r.sessionId ?? '',
    })),
    exercises: (details?.exerciseProtocols ?? []).map((x) => ({ result: Number(x.result) || 0 })),
  };
}

// Oscar nominations: best technique, artistry (art categories) and cleanest performance,
// each picked separately among beginners/amateurs and among the three senior levels.
const GROUPS = [['Дебют і Аматор', /дебют|аматор/i], ['Напівпрофі, Профі і Еліт', /проф|еліт/i]];
const AWARDS = [
  ['Найкраща техніка', true, (r) => (r.judged && !r.missing.includes('техніка') ? r.technical : null)],
  ['Найкращий артистизм', false, (r) => (r.judged && r.judges.length ? r.art : null)],
  ['Найчистіший номер', true, (r) => (r.judged && !r.missing.includes('чистота і штрафи') ? r.clean : null)],
];

export function oscars(categories, count = { 0: 5, 1: 5 }) {
  const apparatus = (c) => c.name.split(' · ')[0];
  return AWARDS.map(([title, sport, value]) => {
    // Sport awards are given per apparatus; the art award is one list for all art categories.
    const scopes = sport ? [...new Set(categories.filter(c => c.sport).map(apparatus))].sort((a, b) => a.localeCompare(b, 'uk')) : [''];
    const groups = scopes.flatMap((scope) => GROUPS.map(([label, level], g) => {
      const pool = categories.filter(c => c.sport === sport && level.test(c.name) && (!sport || apparatus(c) === scope))
        .flatMap(c => c.rows.map(r => ({ athlete: r.athlete, category: c.name, value: value(r) })))
        .filter(x => x.value != null && (title !== 'Найкраща техніка' || x.value > 0))
        .sort((a, b) => b.value - a.value || a.athlete.localeCompare(b.athlete, 'uk'));
      return { label: scope ? `${scope}: ${label}` : label, winners: pool.slice(0, count[g] ?? 5), total: pool.length };
    }));
    return { title, groups };
  });
}
