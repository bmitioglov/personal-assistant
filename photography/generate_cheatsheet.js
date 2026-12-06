#!/usr/bin/env node
// Regenerates CHEATSHEET.md from engine.js:  node photography/generate_cheatsheet.js
const fs = require('fs');
const path = require('path');
const E = require('./engine.js');

const cell = (r) => (r.flash && r.flash.off ? '—' : `${r.text.N} · ${r.text.t} · ${r.iso}${r.flash && r.flash.hss ? ' · HSS' : ''}${r.warns.length ? ' ⚠' : ''}`);
const table = (opts) => {
  const head = `| Свет \\ Сюжет | ${E.SITS.map((s) => s.name).join(' | ')} |`;
  const sep = `|---|${E.SITS.map(() => '---').join('|')}|`;
  const rows = E.LIGHTS.map((L) => `| **${L.name}** | ${E.SITS.map((S) => cell(E.compute(L.id, S.id, opts))).join(' | ')} |`);
  return [head, sep, ...rows].join('\n');
};
const flashRows = E.LIGHTS.map((L) => {
  const r = E.compute(L.id, 'portrait', { flash: true });
  return `| ${L.name} | ${cell(r)} | ${r.flash.fec} | ${r.flash.head} |`;
}).join('\n');
const tripodRows = E.LIGHTS.map((L) => {
  const r = E.compute(L.id, 'landscape', { tripod: true });
  return `| ${L.name} | ${cell(r)} |`;
}).join('\n');
const advMark = { need: '**нужна**', helps: 'по желанию', no: '—' };
const adviceTable = [
  `| Свет \\ Сюжет | ${E.SITS.map((s) => s.name).join(' | ')} |`,
  `|---|${E.SITS.map(() => '---').join('|')}|`,
  ...E.LIGHTS.map((L) => `| **${L.name}** | ${E.SITS.map((S) => advMark[E.compute(L.id, S.id, {}).advice.lvl]).join(' | ')} |`),
].join('\n');
const lightRows = E.LIGHTS.map((L) => `| ${L.name} | ${L.sub} | ${L.wb} | ${L.tip} |`).join('\n');
const sitRows = E.SITS.map((S) => `| ${S.name} | ${S.af} | ${S.drive} | ${S.tip} |`).join('\n');

const glossary = E.GLOSSARY.map((g) => `### ${g.term}\n\n${g.what}\n\n${g.how.map((h, i) => `${i + 1}. ${h}`).join('\n')}\n`).join('\n');
const md = `# Шпаргалка M-режима — Canon EOS RP + RF 50mm f/1.8 + Speedlite EL-100

> Сгенерировано из \`engine.js\` командой \`node photography/generate_cheatsheet.js\`. Не правь руками — правь движок.
>
> Формат ячейки: **aperture · shutter speed · ISO**. Это стартовые значения: сделай пробный кадр,
> посмотри на histogram и подкрути **ISO** (aperture и shutter speed выбраны под сюжет).

## Как думать

Несколько правил, из которых выводится вся шпаргалка.

**У каждой настройки две роли**

| Настройка | Светлее, если… | Побочный эффект |
|---|---|---|
${E.THINK.roles.map((r) => `| **${r.k}** | ${r.brighter} | ${r.side} |`).join('\n')}

${E.THINK.order}

**Со вспышкой — два источника света**

${E.THINK.flash.map((x) => `- ${x}`).join('\n')}

**Хочешь уютнее — больше света ламп**

${E.THINK.cozy.map((x) => `- ${x}`).join('\n')}

${E.THINK.cozyHint}

**Пробный кадр: что не так → что крутить**

| Что не так | Что крутить |
|---|---|
${E.THINK.fix.map(([a, b]) => `| ${a} | ${b} |`).join('\n')}

${E.THINK.rule}

**Закрепить за 5 минут**

${E.THINK.drills.map((x) => `- ${x}`).join('\n')}

## Как делают профи

${E.PRO.map((p) => `- **${p.t}.** ${p.d}`).join('\n')}

**Надел оранжевый фильтр — а всё оранжевое?**

${E.GEL.why}

${E.GEL.fix.map((x, i) => `${i + 1}. ${x}`).join('\n')}

## Как пользоваться цифрами

**Без вспышки**

1. Поставь все три значения из таблицы: aperture, shutter speed и ISO.
2. Внизу видоискателя есть exposure scale — линейка **−3 … 0 … +3**, а под ней маленькая **метка**. Метка показывает, темнее или светлее выйдет кадр. Она должна стоять на 0 (или где указано в совете — например +2/3 для лица против солнца).
3. Метка левее нуля (в минусе) — кадр будет тёмным: **подними ISO**. Правее нуля (в плюсе) — будет пересвечен: **опусти ISO**. Крути ISO, пока метка не встанет на место.
4. Aperture и shutter speed не трогай — они отвечают за размытие фона и отсутствие смаза.
5. Сделай пробный кадр и посмотри histogram.
6. Если ISO уже 100 (меньше нельзя), а метка всё равно правее нуля — слишком светло: сделай shutter speed короче, например 1/250 → 1/500, пока метка не встанет на место.

Пример: вечер дома, портрет — f/2 · 1/125 · ISO 800. Метка стоит на −1 → ставишь ISO 1600 → метка на 0 → снимаешь.

**Со вспышкой**

1. Поставь все три значения из таблицы и поправку вспышки (дома — −2/3).
2. Метка на exposure scale будет немного в минусе (около −2/3) — так и надо: комнату освещают лампы, вспышка только добавляет света лицам.
3. Пробный кадр. Вспышку видно слишком сильно, кадр плоский — поправка ещё в минус (−1, −1 1/3). Лица тёмные — ближе к нулю (−1/3, 0).
4. Комната слишком тёмная, торшер не светится — подними ISO на ступень. Слишком светлая — опусти.

## Куда ставить метку на exposure scale

0 — норма по мнению камеры, но она всё усредняет до «серого». Когда сцена заметно светлее или темнее обычной, правильная метка не на нуле.

| Метка | Сцена | Зачем |
|---|---|---|
${E.METER_TARGETS.map((g) => `| **${g.v}** | ${g.where} | ${g.why} |`).join('\n')}

Когда на метку не смотреть:

${E.METER_IGNORE.map((t) => `- ${t}`).join('\n')}

## Какой ISO можно ставить

| ISO | Качество | Когда ставить |
|---|---|---|
${E.ISO_GUIDE.map((g) => `| **${g.range}** | ${g.q} | ${g.when} |`).join('\n')}

${E.NOISE_TIPS.map((t) => `- ${t}`).join('\n')}

## Когда надевать вспышку

${adviceTable}

## С рук, без вспышки

${table({})}

## Со вспышкой EL-100 (режим E-TTL, ISO фиксированный)

⚠ — на пределе: смаз или сильный шум, нужен штатив/вспышка.

«—» — вспышка для этого сюжета бесполезна. **HSS** — shutter speed короче 1/180, включи высокоскоростную синхронизацию.

${table({ flash: true })}

### Портрет со вспышкой: куда направить и поправка

| Свет | Настройки | Поправка вспышки (FEC) | Голова вспышки |
|---|---|---|---|
${flashRows}

## Пейзаж со штатива (ISO 100, таймер 2 с)

| Свет | Настройки |
|---|---|
${tripodRows}

## Свет: white balance и советы

| Свет | Когда | White balance | Совет |
|---|---|---|---|
${lightRows}

## Что это и где включить на EOS RP

Вкладки MENU на RP по значкам: фотоаппарат — Shooting (там же все настройки AF), ▶ — Playback, гаечный ключ — Set-up, фотоаппарат с точками — C.Fn, звезда — My Menu. Внутри вкладки страницы листаются диском.

${glossary}
## Сюжеты: автофокус и серия

| Сюжет | AF | Drive mode | Совет |
|---|---|---|---|
${sitRows}
`;
fs.writeFileSync(path.join(__dirname, 'CHEATSHEET.md'), md);
console.log('CHEATSHEET.md written');
