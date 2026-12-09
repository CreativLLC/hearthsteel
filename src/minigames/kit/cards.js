// Step intro card (step name, one-line how-to, key prompts, the craft tip) and step result card
// (score, grade letter, what it changed on the weapon). Both are parchment, centre screen.
//   const c = introCard({ kicker, title, howTo, keys: [{ kind, label }], tip, go }); c.close()
//   const r = resultCard({ kicker, title, score, letter, tally, lines: [{ text, cls }], go }); r.close()
import { el, uiUrl } from './style.js';
import { mgInput } from './input.js';

export function introCard({ kicker = '', title, howTo = '', keys = [], tip = '', go = 'to begin' }) {
  const k = keys.map((x) => `<span>${mgInput.prompt(x.kind)} ${x.label}</span>`).join('');
  const d = el('mg-card', `
    <div class="kicker">${kicker}</div><h2>${title}</h2><div class="rule"></div>
    <div class="how">${howTo}</div>
    ${k ? `<div class="keys">${k}</div>` : ''}
    ${tip ? `<div class="tip"><img src="${uiUrl('icon_book.png')}" alt=""><span>${tip}</span></div>` : ''}
    <div class="go">${mgInput.prompt('primary')} ${go} &nbsp; ${mgInput.prompt('esc')} leave</div>`);
  return { el: d, close() { d.remove(); } };
}

export function resultCard({ kicker = '', title = '', score = 0, letter = '', tally = '', lines = [], go = 'continue' }) {
  const d = el('mg-card', `
    <div class="kicker">${kicker}</div><h2>${title}</h2>
    <div class="score"><div class="stamp">${letter}</div><div class="pct">${Math.round(score * 100)}%<small>quality</small></div></div>
    ${tally ? `<div class="tally">${tally}</div>` : ''}<div class="rule"></div>
    <div class="lines">${lines.map((l) => `<div class="${l.cls || ''}">${l.text}</div>`).join('')}</div>
    <div class="go">${mgInput.prompt('primary')} ${go}</div>`);
  return { el: d, close() { d.remove(); } };
}
