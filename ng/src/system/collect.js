// Runs on polecompetition.com from the coordinator's bookmark. Reads the protocols with the
// signed-in account and hands them to the "Системник" page. It changes nothing there, and the
// sign-in token never leaves polecompetition.
(async () => {
  const target = new URL('../../system.html', document.currentScript.src);
  let win = window.__ngWin;
  const send = (msg) => win?.postMessage({ from: 'ng-collect', ...msg }, target.origin);
  try {
    if (location.hostname !== 'polecompetition.com') throw new Error('Відкрийте polecompetition.com і натисніть закладку там.');
    const token = localStorage.getItem('authToken');
    if (!token) throw new Error('Увійдіть на polecompetition під адмінським акаунтом.');
    const get = async (path) => {
      const r = await fetch('https://api.polecompetition.com/api/' + path, { headers: { Authorization: 'Bearer ' + token } });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Увійдіть на polecompetition ще раз.' : 'polecompetition відповів помилкою ' + r.status);
      return r.json();
    };
    const asList = (b) => (Array.isArray(b) ? b : b?.data ?? []);

    const competitions = asList(await get('competition'));
    const stored = String(localStorage.getItem('competitionJudgment_selectedCompetition') ?? '').match(/\d+/)?.[0];
    const competition = competitions.find((c) => String(c.id) === stored) ?? competitions.at(-1);
    if (!competition) throw new Error('Змагань не знайдено.');
    const list = asList(await get('draw-result/competition/' + competition.id));

    // Protocols are read only for what the page asks for: the category being judged.
    const load = async (req, ids) => {
      const items = [];
      let done = 0;
      let failed = 0;
      let next = 0;
      const worker = async () => {
        while (next < ids.length) {
          const cp = ids[next++];
          try {
            items.push({ cp, details: await get('draw-judgement-result/participation/' + cp) });
          } catch { failed++; }
          if (++done % 20 === 0) send({ type: 'progress', done, total: ids.length });
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      send({ type: 'details', req, at: new Date().toISOString(), failed, items });
    };

    let listed = false;
    const onMessage = (e) => {
      if (e.origin !== target.origin || e.data?.from !== 'ng-system') return;
      if (e.source) win = e.source;
      if (e.data.type === 'list-ack') listed = true;
      if (e.data.type === 'load' && Array.isArray(e.data.ids)) load(e.data.req, e.data.ids.filter(Number.isInteger));
    };
    window.__ngStop?.();
    addEventListener('message', onMessage);
    window.__ngStop = () => removeEventListener('message', onMessage);

    const payload = { type: 'list', competition: competition.name ?? competition.title ?? '', at: new Date().toISOString(), items: list };
    // The page may still be loading: repeat until it confirms.
    for (let i = 0; i < 60 && !listed; i++) { send(payload); await new Promise((r) => setTimeout(r, 1000)); }
    if (!listed) alert('Вкладка «Системник» не відповіла. Натисніть закладку ще раз.');
  } catch (e) {
    send({ type: 'error', message: e.message });
    alert(e.message);
  }
})();
