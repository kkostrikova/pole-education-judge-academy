// Runs on polecompetition.com from the coordinator's bookmark. Reads the protocols with the
// signed-in account and hands them to the "Системник" page. It changes nothing there, and the
// sign-in token never leaves polecompetition.
(async () => {
  const target = new URL('../../system.html', document.currentScript.src);
  const win = window.__ngWin;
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
    const items = [];
    let done = 0;
    let failed = 0;
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const item = list[next++];
        try {
          const details = await get('draw-judgement-result/participation/' + item.competitionParticipationId);
          items.push({ item, details });
        } catch { failed++; }
        if (++done % 20 === 0) send({ type: 'progress', done, total: list.length });
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));

    const payload = { type: 'data', competition: competition.name ?? competition.title ?? '', at: new Date().toISOString(), failed, items };
    // The page may still be loading: repeat until it confirms.
    let received = false;
    const onAck = (e) => { if (e.origin === target.origin && e.data?.from === 'ng-system') received = true; };
    addEventListener('message', onAck);
    for (let i = 0; i < 60 && !received; i++) { send(payload); await new Promise((r) => setTimeout(r, 1000)); }
    removeEventListener('message', onAck);
    if (!received) alert('Вкладка «Системник» не відповіла. Натисніть закладку ще раз.');
  } catch (e) {
    send({ type: 'error', message: e.message });
    alert(e.message);
  }
})();
