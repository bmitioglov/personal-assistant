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
      wb: 'Daylight (≈5200K)',
      tip: 'Свет жёсткий: людей ставь спиной к солнцу или уводи в тень, следи за пересветами по histogram.' },
    { id: 'cloudy', name: 'Облачно', sub: 'пасмурно, свет рассеян', ev: 13, day: true,
      wb: 'Cloudy (≈6000K)',
      tip: 'Самый мягкий свет для портрета. Белое небо почти не показывай в кадре — оно выгорит.' },
    { id: 'shade', name: 'Открытая тень', sub: 'тень дома или дерева в ясный день', ev: 12, day: true,
      wb: 'Shade (≈7000K)',
      tip: 'Без white balance «Shade» кожа уйдёт в синеву. Встань так, чтобы лицо смотрело на освещённое пространство.' },
    { id: 'golden', name: 'Золотой час', sub: '≈1 ч после рассвета / до заката', ev: 11, day: true,
      wb: 'Daylight (≈5200K) — сохранит золото',
      tip: 'Не ставь AWB — он «съест» тёплый тон. Контровой свет: экспонируй по лицу, exposure scale +2/3.' , bias: 2 / 3 },
    { id: 'blue', name: 'Синий час', sub: '20–40 мин после заката', ev: 8,
      wb: 'Daylight или K 4500',
      tip: 'Свет уходит быстро: каждые 5–10 минут сверяйся с exposure scale и добавляй ISO или shutter speed.' },
    { id: 'window', name: 'В помещении у окна', sub: 'дом, вагон, кафе — днём', ev: 9,
      wb: 'AWB или Daylight',
      tip: 'Поставь человека под 45° к окну, с теневой стороны — белый лист или стена вместо отражателя. В вагоне или машине трясёт: shutter speed не длиннее 1/125.' },
    { id: 'lamps', name: 'В помещении вечером', sub: 'лампы, вагон вечером, кафе', ev: 5,
      wb: 'Tungsten light (≈3200K) или AWB White priority (AWBW)',
      tip: 'Не смешивай свет: тёплые лампы + голубое окно дают грязный цвет. Выключи одно из двух.' },
    { id: 'night', name: 'Ночной город', sub: 'фонари, витрины, вывески', ev: 5,
      wb: 'AWB или K 3800',
      tip: 'Экспонируй по огням, а не по чёрному небу, иначе фонари выгорят: exposure scale −2/3.', bias: -2 / 3 },
    { id: 'dark', name: 'Ночь без огней', sub: 'загород, звёзды, луна', ev: -6,
      wb: 'K 3900–4200',
      tip: 'Только со штативом. Фокус вручную: увеличь ×10 на экране и наведи на яркую звезду или далёкий огонь.' },
  ];

  const SITS = [
    { id: 'portrait', name: 'Портрет', sub: '1 человек, размытый фон', N: 2, Nmin: 1.8, t: 1 / 250, tMin: 1 / 125,
      af: 'ONE SHOT · Face+Tracking · Eye Detection AF: Enable', drive: 'Single shooting', meter: 'Evaluative; при контровом — Spot по лицу',
      fN: 2.8, flashOk: true, moving: true,
      tip: 'Фокус в ближний глаз. Дистанция 1,5–3 м: по пояс — ≈2 м. На f/1.8 в упор DOF всего пара сантиметров — f/2–2.8 надёжнее.' },
    { id: 'family', name: 'Семья дома', sub: 'жизнь как есть: сидят, играют, бегают', N: 2.8, Nmin: 2, t: 1 / 250, tMin: 1 / 160,
      af: 'SERVO · Face+Tracking · Eye Detection AF: Enable', drive: 'Low-speed continuous — по 2–3 кадра', meter: 'Evaluative',
      fN: 2.8, flashOk: true, moving: true,
      tip: 'Универсальный режим на весь вечер: f/2.8 держит в резкости всё лицо, 1/250 не даёт смаза, даже когда ребёнок шевелится, SERVO сам ведёт лицо. Меняй только ISO кольцом. Снимай с уровня глаз детей и сериями по 2–3 кадра — один выйдет лучше. Удобно записать в C1.' },
    { id: 'group', name: 'Группа людей', sub: '3+ человека, 1–2 ряда', N: 5.6, Nmin: 4, t: 1 / 250, tMin: 1 / 125,
      af: 'ONE SHOT · Face+Tracking', drive: 'Low-speed continuous — 3–5 кадров, кто-то моргнёт', meter: 'Evaluative',
      fN: 4, flashOk: true, moving: true,
      tip: 'Ставь всех в одну плоскость, фокус на лицо в первом ряду. 50 мм для группы из 6–8 человек — отойди на 4–5 м.' },
    { id: 'landscape', name: 'Пейзаж, архитектура', sub: 'всё резкое от края до края', N: 8, Nmin: 5.6, t: 1 / 200, tMin: 1 / 80,
      af: 'ONE SHOT · 1-point AF (на треть кадра в глубину)', drive: 'Single shooting; со штативом — Self-timer: 2 sec', meter: 'Evaluative',
      fN: null, flashOk: false, moving: false,
      tip: 'f/8 — самое резкое значение объектива. Горизонт держи ровным: включи сетку и электронный уровень в видоискателе.' },
    { id: 'street', name: 'Улица, прогулка', sub: 'жанр, репортаж, путешествия', N: 5.6, Nmin: 2.8, t: 1 / 320, tMin: 1 / 125,
      af: 'SERVO · Face+Tracking', drive: 'Low-speed continuous', meter: 'Evaluative',
      fN: null, flashOk: false, moving: true,
      tip: 'На f/5.6 с 3 м резко ≈ от 2,4 до 4 м: можно снимать «от бедра». Shutter speed не длиннее 1/125 — прохожие движутся.' },
    { id: 'action', name: 'Дети, животные, спорт', sub: 'быстрое движение', N: 2.8, Nmin: 1.8, t: 1 / 640, tMin: 1 / 320,
      af: 'SERVO · Face+Tracking + Eye Detection', drive: 'High-speed continuous', meter: 'Evaluative',
      fN: 2.8, flashOk: true, moving: true,
      tip: 'Бегущему ребёнку нужна 1/500+, спорту 1/1000. Лучше шумный резкий кадр, чем чистый смазанный: смело поднимай ISO.' },
    { id: 'food', name: 'Еда, предметы', sub: 'стол, детали, вблизи', N: 4, Nmin: 2.8, t: 1 / 160, tMin: 1 / 60,
      af: 'ONE SHOT · 1-point AF', drive: 'Single shooting', meter: 'Evaluative',
      fN: 5.6, flashOk: true, moving: false,
      tip: 'Минимальная дистанция фокусировки — 30 см. Вблизи на f/4 резко всего ≈1 см: для всей тарелки бери f/5.6–8.' },
    { id: 'vehicle', name: 'Из окна поезда, машины', sub: 'пейзаж в движении через стекло', N: 5.6, Nmin: 2.8, t: 1 / 1000, tMin: 1 / 500,
      af: 'ONE SHOT · 1-point AF на дальний план (не на стекло)', drive: 'High-speed continuous — серии по 3–5 кадров', meter: 'Evaluative (по улице, не по вагону)',
      fN: null, flashOk: false, moving: true,
      flashNo: 'Вспышку не используй: она отразится в стекле белым пятном.',
      tip: 'Объектив вплотную к стеклу (через рукав или ладонь, чтобы не трясло) — так пропадут отражения вагона. Тёмная одежда тоже помогает. Снимай вперёд по ходу движения: там меньше смаза, чем сбоку. Ближние столбы и кусты смажутся даже на 1/1000 — лови открытые виды и дальний план. AF может цепляться за грязь на стекле: если промахивается, переключи объектив в FOCUS и поставь фокус на бесконечность. Для смаза-эффекта попробуй 1/30.' },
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
        if (N > S.N * 1.4) notes.push(`Светло: aperture прикрыта до ${fmtN(snap(AP, N))}. Хочешь ${fmtN(S.N)} — ND-фильтр на ${Math.round(Math.log2((N * N) / (S.N * S.N)))} ступ. или вспышка в HSS.`);
      }
      iso = 100;
    }
    if (iso > 800 && t < S.tMin) {
      t = Math.min(S.tMin, (N * N) / (2 ** EV * 8));
      iso = isoFor(N, t, EV);
      if (t > S.t * 1.2) notes.push(`Shutter speed удлинена до ${fmtT(snap(SH, t))}, чтобы не задирать ISO. Медленнее для этой сцены уже рискованно.`);
    }
    if (iso > GEAR.isoClean && N > S.Nmin) {
      N = Math.max(S.Nmin, Math.sqrt((t * 2 ** EV * GEAR.isoClean) / 100));
      iso = isoFor(N, t, EV);
      notes.push(`Aperture открыта до ${fmtN(snap(AP, N))} — света мало. Следи за точностью фокуса.`);
    }
    if (iso > GEAR.isoMax) {
      t = (N * N) / (2 ** EV * (GEAR.isoMax / 100));
      warns.push(`Темно: даже на ISO 12800 нужна ${fmtT(snap(SH, t))} — смажется с рук. ${!S.flashOk ? 'Снимай только освещённые станции и огни.' : S.moving ? 'Нужна вспышка.' : 'Нужен штатив или вспышка.'}`);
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
    notes.push('Штатив: Self-timer: 2 sec (или пульт), фокус по увеличенному изображению на экране.');
    if (t > 1 / 15) notes.push('Всё движущееся в кадре (люди, машины, вода) размоется — это нормально и красиво для огней.');
    return finalize(N, t, EV, 25600);
  }

  function withFlash(L, S, base, notes) {
    if (!S.flashOk) return { off: S.flashNo || 'Для пейзажа и улицы вспышка бесполезна: EL-100 достаёт максимум метров на 10–20.' };
    const day = !!L.day, indoor = L.id === 'window' || L.id === 'lamps';
    let N, t, iso, hss = false, fec, head;
    if (day) {
      N = base.N; t = base.t; iso = base.iso; hss = t < GEAR.sync - 1e-9;
      const isoSync = isoFor(N, 1 / 160, L.ev);
      if (hss && isoSync >= 100) { t = 1 / 160; iso = isoSync; hss = false; notes.push('Shutter speed 1/160 — в пределах синхронизации RP (1/180), вспышка работает на полную мощность без HSS.'); }
      fec = L.id === 'golden' ? '−1/3…0' : '−1…−2/3';
      head = 'Прямо на человека, рассеиватель-«шторку» не обязательно';
      notes.push('Вспышка как заполняющий свет: убирает тени под глазами, яркость задаёт солнце.');
    } else {
      N = Math.max(S.fN, 2.8);
      const still = !S.moving || S.id === 'portrait' || S.id === 'group';
      t = indoor ? (still ? 1 / 60 : 1 / 125) : S.id === 'action' ? 1 / 125 : 1 / 30;
      if (indoor) {
        // «Уютный» баланс: комната на ≈ −2/3 по метке, лампы остаются главным светом, вспышка ослаблена.
        const isoBg = isoFor(N, t, L.ev) / 1.6;
        iso = Math.min(3200, Math.max(200, isoBg));
        if (isoBg > 3200) notes.push('Комната очень тёмная: даже на ISO 3200 фон выйдет темнее, лампы будут светиться слабее.');
      } else iso = Math.min(1250, Math.max(200, isoFor(N, t, L.ev) / 2.5));
      if (L.id === 'dark') { t = 1 / 125; iso = 400; }
      fec = indoor ? '−2/3 (−1, если вспышку видно; −1/3, если лица тёмные)' : '−1/3…−2/3';
      head = indoor ? 'Вверх-назад в потолок или белую стену за тобой (отражённая)' : 'Прямо, вспышка — главный свет; фон даст длинная shutter speed';
      if (!indoor && t >= 1 / 60 && L.id !== 'dark') notes.push(`«Протягивание» shutter speed ${fmtT(t)}: вспышка заморозит человека, а огни фона успеют проявиться.`);
      if (indoor) notes.push(`Уютный баланс: ISO и shutter speed ${fmtT(t)} делают комнату почти нормальной по яркости (≈ −2/3 по метке), торшер остаётся главным светом, а вспышка с поправкой −2/3 только подсвечивает лица. Так кадр не выглядит «вспышечным».`);
    }
    const r = { N: snap(AP, N), t: snap(SH, t), iso: snap(ISO, iso) };
    const reach = (GEAR.gn * Math.sqrt(r.iso / 100)) / r.N;
    return { ...r, hss: hss || r.t < GEAR.sync - 1e-9, mode: 'E-TTL', fec, head,
      reach: hss ? 'в HSS мощность падает в разы: держись ближе 2–3 м' : `прямо ≈ ${Math.round(reach)} м, отражённой ≈ ${Math.max(1, Math.round(reach / 2.5))} м` };
  }

  // Надевать ли вспышку: need — обязательно, helps — по желанию, станет лучше, no — не нужна.
  function flashAdvice(L, S, dimWarn) {
    if (!S.flashOk) return { lvl: 'no', text: S.flashNo || 'Вспышка не нужна: для пейзажа и улицы она не достаёт дальше 10–20 м.' };
    const people = ['portrait', 'group', 'family'].includes(S.id);
    if (dimWarn || ['lamps', 'night', 'dark'].includes(L.id))
      return { lvl: 'need', text: S.id === 'action'
        ? 'Надень вспышку: без неё при таком свете движение смажется или кадр будет шумным.'
        : 'Надень вспышку: света мало — без неё будет высокий ISO, шум и риск смаза.' };
    if (L.id === 'blue')
      return { lvl: 'need', text: 'Надень вспышку: лицо или предмет выйдет тёмным на фоне вечернего неба. Вспышка осветит его, а длинная shutter speed сохранит небо.' };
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
      if (!flash.off) { shot = flash; warns.length = 0; if (flash.hss) notes.push('Shutter speed короче 1/180 (предел синхронизации RP) — включи на EL-100 режим HSS (MENU → вкладка с фотоаппаратом (Shooting) → «Flash control» → «External flash func. setting» → «Shutter sync.» → «High-speed»).'); }
    }
    if (!flash || flash.off) {
      if (!useTripod && shot.t > 1 / 50 && !warns.length) warns.push(`${fmtT(shot.t)} с рук — на грани. Упрись локтями, делай серию из 3 кадров.`);
    }
    return {
      light: L, sit: S, advice, N: shot.N, t: shot.t, iso: shot.iso, flash, tripod: useTripod,
      bias: L.bias > 0 ? (['portrait', 'group', 'family'].includes(S.id) ? L.bias : 0) : (L.bias || 0),
      wb: L.wb, af: useTripod && !S.moving ? 'Ручной фокус по увеличению ×10 (или ONE SHOT, затем MF)' : S.af,
      drive: S.drive, meter: S.meter, notes, warns,
      tips: [L.tip, S.tip],
      text: { N: fmtN(shot.N), t: fmtT(shot.t), iso: 'ISO ' + shot.iso },
    };
  }

  // Что значат термины шпаргалки и где это на EOS RP. Пункты меню — как в английском меню камеры
  // (в разных прошивках могут чуть отличаться). Вкладки RP: фотоаппарат (Shooting), ▶ (Playback), ключ (Set-up), C.Fn, звезда (My Menu).
  const GLOSSARY = [
    { id: 'dials', term: 'Диски в режиме M', what: 'В M ты сам задаёшь shutter speed и aperture, камера ничего не меняет.',
      how: ['Поверни диск режимов на M.', 'Главный диск у кнопки спуска (под указательным пальцем) — shutter speed.',
        'Второй диск сзади, под большим пальцем — aperture.', 'ISO — быстрое меню (Q) → значок ISO, или кольцо объектива (см. ниже).'] },
    { id: 'iso', term: 'Как менять ISO', what: 'ISO ставь числом (100, 400, 1600…), а не AUTO, — иначе камера будет менять его сама и exposure scale перестанет подсказывать.',
      how: ['Быстрее всего — кольцом объектива: переключатель в CONTROL, кольцо назначено на ISO (см. «Control ring»). Просто крутишь, глядя в видоискатель.',
        'Кнопка M-Fn сверху, рядом со спуском: нажми, выбери ISO (повторными нажатиями M-Fn), поверни главный диск у спуска.',
        'Быстрое меню: Q/SET → выбери значок ISO → поверни главный диск → Q/SET.', 'Через меню: вкладка с фотоаппаратом (Shooting) → «ISO speed settings» → «ISO speed».',
        'Текущее ISO видно внизу видоискателя рядом с shutter speed и aperture. Крути, пока метка на exposure scale не встанет куда нужно.'] },
    { id: 'q', term: 'Быстрое меню (Q)', what: 'Экран с основными настройками: ISO, white balance, metering, автофокус, drive mode. Отдельной кнопки с буквой Q на RP нет — она совмещена с кнопкой SET.',
      how: ['Сзади справа от экрана есть круглая крестовина (кнопки вверх/вниз/влево/вправо). Кнопка в её центре — Q/SET: нажми её во время съёмки.',
        'Или коснись значка [Q] в углу сенсорного экрана.', 'Крестовиной или касанием выбери настройку, диском поменяй значение, ещё раз Q/SET — выход.'] },
    { id: 'ring', term: 'Control ring', what: 'На RF 50mm f/1.8 одно кольцо, и у него два режима — переключатель FOCUS / CONTROL на корпусе объектива. FOCUS: кольцо крутит ручную фокусировку. CONTROL: кольцо работает как третий диск, и на него можно повесить ISO. Тогда shutter speed, aperture и ISO меняются, не отрываясь от видоискателя.',
      how: ['Сдвинь переключатель на объективе в CONTROL.', 'MENU → вкладка C.Fn (значок фотоаппарата с точками, 4-я по счёту) → «C.Fn III: Operation/Others» → «Customize dials».',
        'На экране три строки: главный диск — Tv (shutter speed), задний диск — Av (aperture), кольцо — выбери его и поставь «ISO» («Set ISO speed»). Подтверди SET, выйди MENU.', 'Когда нужна ручная фокусировка (звёзды, штатив), верни переключатель в FOCUS.'] },
    { id: 'hist', term: 'Histogram', what: 'График яркости кадра: слева тёмные места, справа светлые. Горка, упёршаяся в правый край, — пересвет (белые пятна без деталей), в левый — провал в черноту. Хороший кадр — горка не прилипает к краям; для светлых сцен она смещена вправо, для ночных — влево, это нормально.',
        how: ['При съёмке нажимай кнопку INFO — экраны листаются, на одном из них есть histogram. Работает и на экране, и в видоискателе.',
        'После снимка: кнопка ▶ (просмотр) → INFO, пока не появится histogram.',
        'Полезно ещё: MENU → вкладка ▶ (Playback) → «Highlight alert» → «Enable». Пересвеченные места будут мигать.'] },
    { id: 'meter', term: 'Metering', what: 'Как камера измеряет свет, чтобы решить «светло или темно». Evaluative — по всему кадру, подходит почти всегда. Spot — только по маленькому кружку в центре: нужен, когда фон намного ярче лица (контровой свет, окно за спиной). Partial и Center-weighted average — промежуточные.',
      how: ['Быстрое меню (Q/SET в центре крестовины) → значок metering (прямоугольник с точкой) → выбери режим.', 'Или MENU → вкладка с фотоаппаратом (Shooting) → «Metering mode».'] },
    { id: 'scale', term: 'Exposure scale', what: 'Полоска с делениями −3 … 0 … +3 внизу видоискателя и экрана с бегущей меткой. В M она показывает, насколько твои настройки темнее (−) или светлее (+) того, что камера считает нормой. Шаг между длинными делениями — 1 ступень, короткие — по 1/3.',
      how: ['Ставь shutter speed и aperture из шпаргалки, потом крути ISO, пока метка не встанет туда, куда сказано («стрелка на 0», «на +2/3»).',
        '«+2/3» — на два коротких деления правее нуля: кадр светлее, так делают, когда лицо против солнца.', '«−2/3» — на два деления левее: ночью, чтобы огни не выгорели.',
        'Если ISO стоит в AUTO, камера сама держит метку на нуле, а exposure scale становится поправкой экспозиции. В этой шпаргалке ISO ставим вручную.'] },
    { id: 'af', term: 'One Shot и Servo', what: 'One Shot — навёл фокус, и он фиксируется, пока держишь кнопку наполовину: для неподвижных. Servo — фокус всё время следует за объектом: для движения.',
      how: ['Быстрое меню (Q/SET в центре крестовины) → значок AF operation → ONE SHOT или SERVO.', 'Или MENU → вкладка с фотоаппаратом (Shooting) → листай страницы до «AF operation».'] },
    { id: 'face', term: 'Face+Tracking и Eye Detection', what: 'Камера сама находит лицо и держит фокус на глазу.',
      how: ['MENU → вкладка с фотоаппаратом (Shooting) → листай страницы до «AF method» → «Face+Tracking».', 'Там же «Eye Detection AF» → «Enable».'] },
    { id: 'drive', term: 'Drive mode', what: 'Single shooting — один кадр на нажатие. High-/Low-speed continuous — серия, пока держишь кнопку. Self-timer: 2 sec — для штатива, чтобы камера не дрогнула от нажатия.',
      how: ['Быстрое меню (Q/SET в центре крестовины) → значок режима съёмки (прямоугольник или стопка кадров) → выбери.'] },
    { id: 'wb', term: 'White balance', what: 'Подстройка цвета под свет, чтобы белое было белым: лампы жёлтые, тень синяя. AWB — камера решает сама.',
      how: ['Быстрое меню (Q/SET в центре крестовины) → значок WB → выбери пресет (Daylight, Shade, Cloudy, Tungsten light) или K и число в кельвинах.'] },
    { id: 'bounce', term: 'Отражённая вспышка (голова в потолок)', what: 'Верхнюю часть EL-100 с окошком вспышки (голову) можно наклонять вверх и поворачивать в стороны. Если направить её в белый потолок, свет отразится от него и мягко упадёт сверху на всех сразу: нет жёстких теней за спиной, нет плоского «вспышечного» лица, нет красных глаз. Если направить прямо в лицо — резкий свет, блестящая кожа и чёрная тень на стене.',
      how: ['Голова поворачивается просто рукой.', 'Наклони её вверх, примерно на 60–90°, — чтобы окошко смотрело в потолок над тобой или чуть позади тебя.',
        'Камеру держишь вертикально — поверни голову вбок, чтобы она снова смотрела в потолок.', 'Работает, если потолок белый или светлый и не выше ≈3 м. Цветной потолок окрасит кадр, высокий — свет не долетит: тогда отражай от светлой стены сбоку или сзади.',
        'Режим E-TTL сам добавит мощности. Лица тёмные — поправка вспышки +1/3 или +2/3.'] },
    { id: 'flash', term: 'E-TTL, поправка и HSS', what: 'E-TTL — вспышка сама считает мощность по предвспышке. Поправка (FEC) — сделать вспышку слабее (−) или сильнее (+), не трогая остальное. HSS — режим, в котором вспышка работает на shutter speed короче 1/180, но слабее.',
      how: ['Надень вспышку, включи её: режим E-TTL ставится по умолчанию.', 'MENU → вкладка с фотоаппаратом (Shooting) → «Flash control» → «External flash func. setting».',
        'Там: «Flash exp. comp» — FEC; «Shutter sync.» → «High-speed» — HSS.'] },
  ];

  // Какой ISO можно ставить на EOS RP.
  const ISO_GUIDE = [
    { min: 100, max: 1600, range: '100–1600', q: 'чисто', when: 'смело, в любой ситуации', lvl: 'ok' },
    { min: 2000, max: 3200, range: '3200', q: 'почти чисто', when: 'дома вечером — нормальная рабочая настройка', lvl: 'ok' },
    { min: 4000, max: 6400, range: '6400', q: 'зерно видно при увеличении, на телефоне норм', when: 'когда иначе смажется, лучше в RAW', lvl: 'mid' },
    { min: 8000, max: 12800, range: '12800', q: 'заметный шум, цвета тускнеют', when: 'только если без этого кадра не будет', lvl: 'hi' },
    { min: 16000, max: 40000, range: '16000–40000', q: 'сильный шум', when: 'лучше не ставить: вспышка или шире aperture', lvl: 'bad' },
    { min: 51200, max: 102400, range: 'H (51200, 102400)', q: 'очень грязно', when: 'не ставить никогда', lvl: 'bad' },
    { min: 50, max: 50, range: 'L (50)', q: 'хуже, чем 100: можно потерять детали в светлом', when: 'не ставить, минимум — 100', lvl: 'bad' },
  ];
  const NOISE_TIPS = [
    'Смазанный или тёмный кадр хуже шумного. Шум из ISO 6400 убирается программой, смаз и сильную недодержку не исправишь.',
    'Шум сильнее всего не от высокого ISO, а от недодержки: тёмный кадр на 1600, осветлённый в редакторе, шумит сильнее, чем правильный на 3200. Держи метку на 0, а то и на +1/3.',
    'Меньше ISO без потерь: больше ламп в комнате, люди ближе к свету, aperture f/1.8–2, shutter speed 1/125 для спокойных людей, вспышка в потолок.',
    'Снимай в RAW — Lightroom (Denoise) почти полностью чистит ISO 3200–6400. Для JPEG: вкладка с фотоаппаратом → «High ISO speed NR» → Standard.',
  ];

  // Куда ставить метку на exposure scale. 0 — норма, но камера всё усредняет до «серого».
  const METER_TARGETS = [
    { v: '0', where: 'Обычная сцена: свет ровный, ни очень светлых, ни очень тёмных больших участков', why: 'это и есть норма' },
    { v: '+1/3', where: 'Светлый, воздушный стиль кадра', why: 'чуть светлее и мягче' },
    { v: '+2/3…+1', where: 'Человек против света: окно или солнце за спиной', why: 'иначе лицо будет тёмным' },
    { v: '+1', where: 'Снег, белый песок, белая стена на весь кадр', why: 'иначе белое выйдет серым' },
    { v: '−1/3…−2/3', where: 'Закат, яркое небо', why: 'сохранить цвет неба' },
    { v: '−2/3', where: 'Тёмная сцена, тёмный фон на весь кадр', why: 'иначе чёрное станет серым и шумным' },
    { v: '−2/3…−1', where: 'Ночной город, огни, свечи, сцена', why: 'иначе огни выгорят, а ночь станет серой' },
  ];
  const METER_IGNORE = [
    'Со вспышкой: шкала не учитывает свет вспышки — ISO ставь из шпаргалки и не подгоняй.',
    'Пробный кадр выглядит хорошо, а метка не на нуле — верь снимку и histogram, а не метке.',
  ];

  const api = { LIGHTS, SITS, GEAR, GLOSSARY, ISO_GUIDE, NOISE_TIPS, METER_TARGETS, METER_IGNORE, compute, fmtT, fmtN, fmtStops, ev };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PhotoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
