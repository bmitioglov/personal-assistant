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
> Формат ячейки: **диафрагма · выдержка · ISO**. Это стартовые значения: сделай пробный кадр,
> посмотри на гистограмму и подкрути **ISO** (диафрагма и выдержка выбраны под сюжет).

## Когда надевать вспышку

${adviceTable}

## С рук, без вспышки

${table({})}

## Со вспышкой EL-100 (режим E-TTL, ISO фиксированный)

⚠ — на пределе: смаз или сильный шум, нужен штатив/вспышка.

«—» — вспышка для этого сюжета бесполезна. **HSS** — выдержка короче 1/180, включи высокоскоростную синхронизацию.

${table({ flash: true })}

### Портрет со вспышкой: куда направить и поправка

| Свет | Настройки | Поправка вспышки (FEC) | Голова вспышки |
|---|---|---|---|
${flashRows}

## Пейзаж со штатива (ISO 100, таймер 2 с)

| Свет | Настройки |
|---|---|
${tripodRows}

## Свет: баланс белого и советы

| Свет | Когда | Баланс белого | Совет |
|---|---|---|---|
${lightRows}

## Что это и где включить на EOS RP

Названия пунктов — как в русском меню камеры; в разных прошивках могут чуть отличаться.

${glossary}
## Сюжеты: автофокус и серия

| Сюжет | Автофокус | Режим съёмки | Совет |
|---|---|---|---|
${sitRows}
`;
fs.writeFileSync(path.join(__dirname, 'CHEATSHEET.md'), md);
console.log('CHEATSHEET.md written');
