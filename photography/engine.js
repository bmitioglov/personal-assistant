/*
 * Photography exposure engine — single source of truth for the cheat sheet.
 * Gear: Canon EOS RP (full frame, 26 MP, sync 1/180, 1/4000 max),
 *       RF 50mm f/1.8 STM (f/1.8–f/16 used here, MFD 0.30 m, no IS),
 *       Canon Speedlite EL-100 (GN 26 m @ ISO 100, E-TTL II, HSS, bounce).
 * Works in the browser (window.PhotoEngine) and in Node (require).
 */
(function (root) {
  const SH = [30, 25, 20, 15, 13, 10, 8, 6, 5, 4, 3.2, 2.5, 2, 1.6, 1.3, 1, 0.8, 0.6, 0.5, 0.4, 0.3,
    1 / 4, 1 / 5, 1 / 6, 1 / 8, 1 / 10, 1 / 13, 1 / 15, 1 / 20, 1 / 25, 1 / 30, 1 / 40, 1 / 50, 1 / 60, 1 / 80,
    1 / 100, 1 / 125, 1 / 160, 1 / 200, 1 / 250, 1 / 320, 1 / 400, 1 / 500, 1 / 640, 1 / 800, 1 / 1000,
    1 / 1250, 1 / 1600, 1 / 2000, 1 / 2500, 1 / 3200, 1 / 4000];
  const AP = [1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16];
  const ISO = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200,
    4000, 5000, 6400, 8000, 10000, 12800];
  const GEAR = { sync: 1 / 180, tMax: 1 / 4000, gn: 26, isoClean: 3200, isoMax: 12800, safeHand: 1 / 100 };

  const snap = (list, v) => list.reduce((b, x) => (Math.abs(Math.log2(x / v)) < Math.abs(Math.log2(b / v)) ? x : b));
  const fmtT = (t) => (t >= 0.3 ? String(Math.round(t * 10) / 10).replace('.', ',') + '″' : '1/' + Math.round(1 / t));
  const fmtN = (n) => 'f/' + String(n).replace('.', ',');
  const fmtStops = (s) => {
    const thirds = Math.round(s * 3);
    if (thirds === 0) return '0';
    const sign = thirds > 0 ? '+' : '−';
    const a = Math.abs(thirds), w = Math.floor(a / 3), r = a % 3;
    return sign + (w ? w : '') + (w && r ? ' ' : '') + (r ? r + '/3' : '');
  };

  const LIGHTS = [
    { id: 'sun', name: 'Яркое солнце', sub: 'ясный день, солнце высоко', ev: 15, day: true,
      wb: 'Дневной свет (≈5200K)',
      tip: 'Свет жёсткий: людей ставь спиной к солнцу или уводи в тень, следи за пересветами по гистограмме.' },
    { id: 'cloudy', name: 'Облачно', sub: 'пасмурно, свет рассеян', ev: 13, day: true,
      wb: 'Облачно (≈6000K)',
      tip: 'Самый мягкий свет для портрета. Белое небо почти не показывай в кадре — оно выгорит.' },
    { id: 'shade', name: 'Открытая тень', sub: 'тень дома или дерева в ясный день', ev: 12, day: true,
      wb: 'Тень (≈7000K)',
      tip: 'Без баланса «Тень» кожа уйдёт в синеву. Встань так, чтобы лицо смотрело на освещённое пространство.' },
    { id: 'golden', name: 'Золотой час', sub: '≈1 ч после рассвета / до заката', ev: 11, day: true,
      wb: 'Дневной свет (≈5200K) — сохранит золото',
      tip: 'Не ставь AWB — он «съест» тёплый тон. Контровой свет: экспонируй по лицу, шкала +2/3.' , bias: 2 / 3 },
    { id: 'blue', name: 'Синий час', sub: '20–40 мин после заката', ev: 8,
      wb: 'Дневной свет или 4500K',
      tip: 'Свет уходит быстро: каждые 5–10 минут сверяйся со шкалой экспозиции и добавляй ISO или выдержку.' },
    { id: 'window', name: 'Дома у окна', sub: 'днём, боковой свет из окна', ev: 9,
      wb: 'AWB или Дневной свет',
      tip: 'Поставь человека под 45° к окну, с теневой стороны — белый лист или стена вместо отражателя.' },
    { id: 'lamps', name: 'Дома вечером', sub: 'лампы, торшер, гирлянды', ev: 6,
      wb: 'Лампа накаливания (≈3200K) или AWB «приоритет белого»',
      tip: 'Не смешивай свет: тёплые лампы + голубое окно дают грязный цвет. Выключи одно из двух.' },
    { id: 'night', name: 'Ночной город', sub: 'фонари, витрины, вывески', ev: 5,
      wb: 'AWB или ≈3800K',
      tip: 'Экспонируй по огням, а не по чёрному небу, иначе фонари выгорят: шкала −2/3.', bias: -2 / 3 },
    { id: 'dark', name: 'Ночь без огней', sub: 'загород, звёзды, луна', ev: -6,
      wb: '≈3900–4200K',
      tip: 'Только со штативом. Фокус вручную: увеличь ×10 на экране и наведи на яркую звезду или далёкий огонь.' },
  ];

  const SITS = [
    { id: 'portrait', name: 'Портрет', sub: '1 человек, размытый фон', N: 2, Nmin: 1.8, t: 1 / 250, tMin: 1 / 125,
      af: 'One Shot · Лицо+трекинг · Глаз вкл.', drive: 'Одиночный', meter: 'Оценочный; при контровом — точечный по лицу',
      fN: 2.8, flashOk: true, moving: true,
      tip: 'Фокус в ближний глаз. Дистанция 1,5–3 м: по пояс — ≈2 м. На f/1.8 в упор ГРИП всего пара сантиметров — f/2–2.8 надёжнее.' },
    { id: 'group', name: 'Группа людей', sub: '3+ человека, 1–2 ряда', N: 5.6, Nmin: 4, t: 1 / 250, tMin: 1 / 125,
      af: 'One Shot · Лицо+трекинг', drive: 'Серия (низкая) — 3–5 кадров, кто-то моргнёт', meter: 'Оценочный',
      fN: 5.6, flashOk: true, moving: true,
      tip: 'Ставь всех в одну плоскость, фокус на лицо в первом ряду. 50 мм для группы из 6–8 человек — отойди на 4–5 м.' },
    { id: 'landscape', name: 'Пейзаж, архитектура', sub: 'всё резкое от края до края', N: 8, Nmin: 5.6, t: 1 / 200, tMin: 1 / 80,
      af: 'One Shot · 1 точка (на треть кадра в глубину)', drive: 'Одиночный; со штативом — таймер 2 с', meter: 'Оценочный',
      fN: null, flashOk: false, moving: false,
      tip: 'f/8 — самое резкое значение объектива. Горизонт держи ровным: включи сетку и электронный уровень в видоискателе.' },
    { id: 'street', name: 'Улица, прогулка', sub: 'жанр, репортаж, путешествия', N: 5.6, Nmin: 2.8, t: 1 / 320, tMin: 1 / 125,
      af: 'Servo · Лицо+трекинг', drive: 'Серия (низкая)', meter: 'Оценочный',
      fN: null, flashOk: false, moving: true,
      tip: 'На f/5.6 с 3 м резко ≈ от 2,4 до 4 м: можно снимать «от бедра». Выдержку не длиннее 1/125 — прохожие движутся.' },
    { id: 'action', name: 'Дети, животные, спорт', sub: 'быстрое движение', N: 2.8, Nmin: 1.8, t: 1 / 640, tMin: 1 / 320,
      af: 'Servo · Лицо+трекинг (глаз людей/животных)', drive: 'Серия (высокая)', meter: 'Оценочный',
      fN: 2.8, flashOk: true, moving: true,
      tip: 'Бегущему ребёнку нужна 1/500+, спорту 1/1000. Лучше шумный резкий кадр, чем чистый смазанный: смело поднимай ISO.' },
    { id: 'food', name: 'Еда, предметы', sub: 'стол, детали, вблизи', N: 4, Nmin: 2.8, t: 1 / 160, tMin: 1 / 60,
      af: 'One Shot · 1 точка', drive: 'Одиночный', meter: 'Оценочный',
      fN: 5.6, flashOk: true, moving: false,
      tip: 'Минимальная дистанция фокусировки — 30 см. Вблизи на f/4 резко всего ≈1 см: для всей тарелки бери f/5.6–8.' },
  ];

  const ev = (N, t, iso) => Math.log2((N * N) / t) - Math.log2(iso / 100);
  const isoFor = (N, t, EV) => (100 * N * N) / (t * 2 ** EV);

  function finalize(N, t, EV, isoCap) {
    N = snap(AP, N); t = snap(SH, Math.min(30, Math.max(GEAR.tMax, t)));
    const iso = snap(ISO, Math.min(isoCap, Math.max(100, isoFor(N, t, EV))));
    return { N, t, iso, err: ev(N, t, iso) - EV };
  }

  function handheld(L, S, notes, warns) {
    const EV = L.ev;
    let N = S.N, t = S.t, iso = isoFor(N, t, EV);
    if (iso < 100) {
      t = (N * N) / 2 ** EV;
      if (t < GEAR.tMax) {
        t = GEAR.tMax; N = Math.sqrt(t * 2 ** EV);
        if (N > 16) { N = 16; warns.push('Слишком светло даже для f/16 и 1/4000 — нужен ND-фильтр.'); }
        if (N > S.N * 1.4) notes.push(`Светло: диафрагма прикрыта до ${fmtN(snap(AP, N))}. Хочешь ${fmtN(S.N)} — ND-фильтр на ${Math.round(Math.log2((N * N) / (S.N * S.N)))} ступ. или вспышка в HSS.`);
      }
      iso = 100;
    }
    if (iso > 800 && t < S.tMin) {
      t = Math.min(S.tMin, (N * N) / (2 ** EV * 8));
      iso = isoFor(N, t, EV);
      if (t > S.t * 1.2) notes.push(`Выдержка удлинена до ${fmtT(snap(SH, t))}, чтобы не задирать ISO. Медленнее для этой сцены уже рискованно.`);
    }
    if (iso > GEAR.isoClean && N > S.Nmin) {
      N = Math.max(S.Nmin, Math.sqrt((t * 2 ** EV * GEAR.isoClean) / 100));
      iso = isoFor(N, t, EV);
      notes.push(`Диафрагма открыта до ${fmtN(snap(AP, N))} — света мало. Следи за точностью фокуса.`);
    }
    if (iso > GEAR.isoMax) {
      t = (N * N) / (2 ** EV * (GEAR.isoMax / 100));
      warns.push(`Темно: даже на ISO 12800 нужна ${fmtT(snap(SH, t))} — смажется с рук. ${S.moving ? 'Нужна вспышка.' : 'Нужен штатив или вспышка.'}`);
      return finalize(N, t, EV, GEAR.isoMax);
    }
    const r = finalize(N, t, EV, GEAR.isoMax);
    if (r.iso >= 6400) warns.push('ISO 6400+ на RP даёт заметный шум — снимай в RAW и чисти шум при обработке.');
    return r;
  }

  function tripod(L, S, notes, warns) {
    const EV = L.ev;
    if (L.id === 'dark' && S.id === 'landscape') {
      notes.push('Звёзды: дольше 5–6″ на 50 мм они начнут вытягиваться в чёрточки. Темнее/светлее — меняй только ISO (1600–6400).');
      return { N: 2, t: 5, iso: 3200 };
    }
    let N = S.moving ? S.N : Math.max(S.N, 5.6), iso = 100, t = (N * N) / 2 ** EV;
    if (t > 30) { iso = Math.min(GEAR.isoClean, (100 * N * N) / (30 * 2 ** EV)); t = (N * N) / (2 ** EV * iso / 100); }
    if (t > 30) { N = Math.max(2.8, Math.sqrt(30 * 2 ** EV * iso / 100)); t = (N * N) / (2 ** EV * iso / 100); }
    if (t > 30) { iso = GEAR.isoMax; t = Math.min(30, (N * N) / (2 ** EV * iso / 100)); warns.push('На пределе: 30″ — максимум в M; дольше — режим Bulb и пульт.'); }
    notes.push('Штатив: таймер 2 с (или пульт), фокус по увеличенному изображению на экране.');
    if (t > 1 / 15) notes.push('Всё движущееся в кадре (люди, машины, вода) размоется — это нормально и красиво для огней.');
    return finalize(N, t, EV, 25600);
  }

  function withFlash(L, S, base, notes) {
    if (!S.flashOk) return { off: 'Для пейзажа и улицы вспышка бесполезна: EL-100 достаёт максимум метров на 10–20.' };
    const day = !!L.day, indoor = L.id === 'window' || L.id === 'lamps';
    let N, t, iso, hss = false, fec, head;
    if (day) {
      N = base.N; t = base.t; iso = base.iso; hss = t < GEAR.sync - 1e-9;
      const isoSync = isoFor(N, 1 / 160, L.ev);
      if (hss && isoSync >= 100) { t = 1 / 160; iso = isoSync; hss = false; notes.push('Выдержка 1/160 — в пределах синхронизации RP (1/180), вспышка работает на полную мощность без HSS.'); }
      fec = L.id === 'golden' ? '−1/3…0' : '−1…−2/3';
      head = 'Прямо на человека, рассеиватель-«шторку» не обязательно';
      notes.push('Вспышка как заполняющий свет: убирает тени под глазами, яркость задаёт солнце.');
    } else {
      N = Math.max(S.fN, 2.8); t = indoor || S.id === 'action' ? 1 / 125 : 1 / 30;
      iso = Math.min(3200, Math.max(200, isoFor(N, t, L.ev) / 2.5));
      if (L.id === 'dark') { t = 1 / 125; iso = 400; }
      fec = indoor ? '0…+1/3' : '−1/3…−2/3';
      head = indoor ? 'Вверх-назад в потолок или белую стену за тобой (отражённая)' : 'Прямо, вспышка — главный свет; фон даст длинная выдержка';
      if (t >= 1 / 60 && L.id !== 'dark') notes.push(`«Протягивание» выдержки ${fmtT(t)}: вспышка заморозит человека, а огни фона успеют проявиться.`);
      if (indoor) notes.push('Фон экспонирован чуть темнее (≈ −1⅓ ступ.), лицо светит вспышка — так кадр не выглядит «ночным снимком со вспышкой».');
    }
    const r = { N: snap(AP, N), t: snap(SH, t), iso: snap(ISO, iso) };
    const reach = (GEAR.gn * Math.sqrt(r.iso / 100)) / r.N;
    return { ...r, hss: hss || r.t < GEAR.sync - 1e-9, mode: 'E-TTL', fec, head,
      reach: hss ? 'в HSS мощность падает в разы: держись ближе 2–3 м' : `прямо ≈ ${Math.round(reach)} м, отражённой ≈ ${Math.max(1, Math.round(reach / 2.5))} м` };
  }

  // Надевать ли вспышку: need — обязательно, helps — по желанию, станет лучше, no — не нужна.
  function flashAdvice(L, S, dimWarn) {
    if (!S.flashOk) return { lvl: 'no', text: 'Вспышка не нужна: для пейзажа и улицы она не достаёт дальше 10–20 м.' };
    const people = S.id === 'portrait' || S.id === 'group';
    if (dimWarn || ['lamps', 'night', 'dark'].includes(L.id))
      return { lvl: 'need', text: S.id === 'action'
        ? 'Надень вспышку: без неё при таком свете движение смажется или кадр будет шумным.'
        : 'Надень вспышку: света мало — без неё будет высокий ISO, шум и риск смаза.' };
    if (L.id === 'blue')
      return { lvl: 'need', text: 'Надень вспышку: лицо или предмет выйдет тёмным на фоне вечернего неба. Вспышка осветит его, а длинная выдержка сохранит небо.' };
    if (L.id === 'window')
      return S.id === 'action'
        ? { lvl: 'helps', text: 'Вспышка поможет: дети и животные дома двигаются быстро, вспышка заморозит движение и снизит ISO.' }
        : { lvl: 'no', text: 'Вспышка не нужна: свет от окна мягкий и красивый, лучше подставь белый лист с теневой стороны.' };
    if (L.id === 'golden' && people)
      return { lvl: 'helps', text: 'Вспышка поможет, если солнце за спиной человека: подсветит лицо, и оно не уйдёт в тень.' };
    if (L.id === 'sun' && (people || S.id === 'action'))
      return { lvl: 'helps', text: 'Вспышка поможет, если тени под глазами и носом слишком жёсткие: она их смягчит. Можно и без неё — просто уведи человека в тень.' };
    return { lvl: 'no', text: 'Вспышка не нужна: света достаточно и он мягкий.' };
  }

  function compute(lightId, sitId, opts = {}) {
    const L = LIGHTS.find((x) => x.id === lightId) || LIGHTS[0];
    const S = SITS.find((x) => x.id === sitId) || SITS[0];
    const notes = [], warns = [];
    const useTripod = (opts.tripod || L.id === 'dark') && !(S.moving && opts.flash);
    let base;
    if (useTripod && S.moving) {
      if (opts.tripod) notes.push('Штатив не спасёт от смаза движущегося человека — расчёт как с рук.');
      base = handheld(L, S, notes, warns);
    } else if (useTripod) {
      if (L.id === 'dark' && !opts.tripod) warns.push('В такой темноте с рук не снять — расчёт сразу для штатива.');
      base = tripod(L, S, notes, warns);
    } else base = handheld(L, S, notes, warns);
    const advice = flashAdvice(L, S, warns.length > 0 && !useTripod);
    let flash = null, shot = base;
    if (opts.flash) {
      flash = withFlash(L, S, base, notes);
      if (!flash.off) { shot = flash; warns.length = 0; if (flash.hss) notes.push('Выдержка короче 1/180 (предел синхронизации RP) — включи на EL-100 режим HSS (кнопка со значком молнии с «H»).'); }
    }
    if (!flash || flash.off) {
      if (!useTripod && shot.t > 1 / 50 && !warns.length) warns.push(`${fmtT(shot.t)} с рук — на грани. Упрись локтями, делай серию из 3 кадров.`);
    }
    return {
      light: L, sit: S, advice, N: shot.N, t: shot.t, iso: shot.iso, flash, tripod: useTripod,
      bias: L.bias > 0 ? (S.id === 'portrait' || S.id === 'group' ? L.bias : 0) : (L.bias || 0),
      wb: L.wb, af: useTripod && !S.moving ? 'Ручной фокус по увеличению ×10 (или One Shot, затем MF)' : S.af,
      drive: S.drive, meter: S.meter, notes, warns,
      tips: [L.tip, S.tip],
      text: { N: fmtN(shot.N), t: fmtT(shot.t), iso: 'ISO ' + shot.iso },
    };
  }

  const api = { LIGHTS, SITS, GEAR, compute, fmtT, fmtN, fmtStops, ev };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PhotoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
