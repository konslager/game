// Serverio pusėje generuojamas WAP stiliaus HTML (be kliento JS – greita, veikia bet kur).
import { breadcrumb, getDistrict, getLocation } from '../data/locations.js';
import { describeEffects } from '../engine/effects.js';
import { getAvailableActions, visibleIntent, tellInfo } from '../engine/combat.js';
import { HEAT_LEVELS, TRAIN_STATS } from '../game/economy.js';
import { itemBonus, sellPrice, scrapValue, qualityOf, UPGRADE } from '../data/items.js';
import { FEATURES } from '../data/features.js';
import { STORY } from '../data/story.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (v) => `${Math.round(v * 100)}%`;
const bar = (v, max, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></i></div>`;

const HELP_ICON = '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>';
const MENU = [
  { id: 'map', href: '/map', icon: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>', label: 'Žemėlapis' },
  { id: 'fights', href: '/fights', icon: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6M16 16l4 4M19 21l2-2"/>', label: 'Kovos' },
  { id: 'hustles', href: '/hustles', icon: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>', label: 'Sukimai' },
  { id: 'char', href: '/char', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>', label: 'Veikėjas' },
  { id: 'missions', href: '/missions', icon: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>', label: 'Misijos/Top' },
];

/** 5-as meniu mygtukas: kol misijos neatsivėrė – „Kaip žaisti“. */
function menuOf(p) {
  return p.features?.missions ? MENU : [...MENU.slice(0, 4), { id: 'help', href: '/help', icon: HELP_ICON, label: 'Kaip žaisti' }];
}
const lvlBar = (p) => bar(p.rep - p.lvlFrom, Math.max(1, p.lvlNext - p.lvlFrom), 'xp');

function statusBar(p) {
  return `<div class="status"><div class="row">
    <div title="HP atsistato +${p.hpRegen} kas 2 min (ne kovoje)">❤ <b>${p.hp}</b>/${p.maxHp}${bar(p.hp, p.maxHp)}</div>
    <div>⚡ <b>${p.ap}</b>/20</div>
    <div>$ <b>${p.cash}</b></div>
    <div title="Reputacija – kelia lygį">★ <b>${p.rep}</b></div>
    <div class="heat-${p.heatLevel.id}">🔥 <b>${p.heat}%</b></div>
    <div title="${esc(p.rank)}"><a href="/char" style="color:inherit">Lv <b>${p.level}</b>${p.stat_points ? ' <span style="color:var(--acc)">+' + p.stat_points + '</span>' : ''}</a>${lvlBar(p)}<div class="mute" style="font-size:10px;line-height:1.2">${esc(p.rank)}</div></div>
  </div>${p.jailedMs > 0 ? `<div class="row" style="display:block;margin-top:4px"><a href="/jail" style="color:var(--red)">🚔 Areštinėje dar ${Math.ceil(p.jailedMs / 60_000)} min. – užstatas →</a></div>` : ''}
  ${p.sleepMs > 0 ? `<div class="row mute" style="display:block;margin-top:4px">😴 Miegi dar ${Math.ceil(p.sleepMs / 60_000)} min.</div>` : ''}
  ${p.exposedMs > 0 ? `<div class="row" style="display:block;margin-top:4px"><a href="/life" style="color:var(--red)">📰 Skandalas – dar ${Math.ceil(p.exposedMs / 60_000)} min.</a></div>`
    : p.exposeRisk > 0 ? `<div class="row" style="display:block;margin-top:4px"><a href="/life" style="color:var(--acc)">🎭 Šešėlis gali atsiskleisti: ${pct(p.exposeRisk)} per nusikaltimą</a></div>` : ''}</div>`;
}

function crumbsHtml(crumbs) {
  if (!crumbs?.length) return '';
  const back = crumbs.length > 1 ? crumbs[crumbs.length - 2].href : null;
  return `<div class="crumbs">${back ? `<a class="back" href="${back}">← Atgal</a>` : ''}
    ${crumbs.map((c, i) => (i === crumbs.length - 1 ? `<b>${esc(c.label)}</b>` : `<a href="${c.href}">${esc(c.label)}</a>`)).join(' › ')}</div>`;
}

export function layout({ title, body, p = null, active = '', crumbs = null, flash = null }) {
  return `<!doctype html><html lang="lt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Asfalto Karūna</title>
<link rel="stylesheet" href="/style.css"></head><body>
${p ? statusBar(p) : ''}
<div class="wrap">
${crumbsHtml(crumbs)}
${flash?.m ? `<div class="flash">${esc(flash.m)}</div>` : ''}${flash?.e ? `<div class="flash err">${esc(flash.e)}</div>` : ''}
${body}
</div>
${p?.fx?.length ? fxOverlay(p) : ''}
${p ? `<nav class="menu"><div class="row">${menuOf(p).map((m) => `<a href="${m.href}" class="${m.id === active ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${m.icon}</svg>${m.label}</a>`).join('')}</div></nav>` : ''}
</body></html>`;
}

// ── Efektai ekrane: scenos, lygis, grobis, nauji rajonai ──
const CHIP_IC = { cash: '💵', rep: '★', xp: '✦', scrap: '⚙', ap: '⚡', item: '🧴', loot: '', lvl: '', miss: '' };
export const rewardChips = (chips = []) => `<div class="rchips">${chips.map((c) => `<span class="rc ${esc(c.k)}">${CHIP_IC[c.k] ? `${CHIP_IC[c.k]} ` : ''}${esc(c.t)}</span>`).join('')}</div>`;

function sceneHtml(f) {
  return `<div class="fx scene"><div class="fxk">${esc(f.chapter ?? '')}</div><div class="fxt">${esc(f.title)}</div>
    <div class="dlg">${(f.lines ?? []).map((l) => `<div class="say"><span class="who">${l.icon}</span><div><b>${esc(l.who)}</b><p>${esc(l.text)}</p></div></div>`).join('')}</div>
    ${f.goal ? `<div class="goal">🎯 <b>Tikslas:</b> ${esc(f.goal)}</div>` : ''}</div>`;
}

function fxOverlay(p) {
  p.fxSeen?.();
  const card = (f) => {
    switch (f.kind) {
      case 'scene': return sceneHtml(f);
      case 'story': return `<div class="fx done"><div class="fxk">${esc(f.chapter)}</div><div class="big">✔</div><div class="fxt">„${esc(f.title)}“ įvykdyta</div>${rewardChips(f.chips)}</div>`;
      case 'levelup': return `<div class="fx lvl"><div class="fxk">Naujas lygis</div><div class="big">${f.level}</div><div class="fxt">LYGIS ${f.level}!</div>
        <div class="mute">MaxHP ${f.maxHp} · laisvi stato taškai: <b>${f.points}</b></div><a class="btn ghost" href="/char">Paskirstyti taškus →</a></div>`;
      case 'tier': return `<div class="fx tierfx" style="--d:${theme(f.id).d}">${skyline(f.id)}<div class="fxk">Atsivėrė naujas rajonas</div><div class="fxt">${esc(f.name)}</div>
        <div class="mute">${esc(f.blurb)}</div><a class="btn" href="/d/${esc(f.id)}">Eiti į rajoną →</a></div>`;
      case 'loot': { const q = qualityOf(f.quality); return `<div class="fx loot q${f.quality}"><div class="fxk">Grobis</div><div class="big">🎁</div>
        <div class="fxt" style="color:${q.color}">${esc(f.name)} ${q.mark}</div><div class="mute">${esc(q.name)} · ${f.slot === 'weapon' ? 'ginklas' : 'šarvai'} +${f.bonus}</div><a class="btn ghost" href="/inv">Į inventorių →</a></div>`; }
      case 'feature': return `<div class="fx feat"><div class="fxk">Atsivėrė nauja galimybė</div><div class="big">${f.icon}</div><div class="fxt">${esc(f.name)}</div>
        <div class="mute">${esc(f.text)}</div><a class="btn ghost" href="${esc(f.href)}">Pažiūrėti →</a></div>`;
      case 'daily': return `<div class="fx done"><div class="fxk">Dienos prizas · ${f.day} diena</div><div class="big">🎁</div><div class="fxt">Serija: ${f.streak} d.</div>${rewardChips(f.chips)}</div>`;
      default: return '';
    }
  };
  return `<input type="checkbox" id="fxc" class="fxc"><div class="fxwrap"><div class="fxbox">${p.fx.map(card).join('')}
    <label for="fxc" class="btn fxok">Tęsti</label></div></div>`;
}

// ── Siužetas ──
function storyCard(v) {
  if (!v) return '';
  if (v.finished) return `<a class="story fin" href="/story"><div class="sk">👑 Kelias į Karūną – baigtas</div><b>Miestas tavo. Dabar jį išlaikyk.</b></a>`;
  const st = v.step;
  const action = v.done
    ? `<form method="post" action="/story/claim"><button class="claim">Atsiimti atlygį</button></form>`
    : `<a class="btn" href="${st.href}">Eiti →</a>`;
  return `<div class="story ${v.done ? 'ready' : ''}">
    <div class="sk"><span>📖 ${esc(v.chapter.name)}</span><a href="/story">Dienoraštis ${v.index + 1}/${v.total} ›</a></div>
    <div class="stt">${esc(st.title)}</div>
    <div class="sg">${v.done ? '✔ ' : '🎯 '}${esc(st.goalText)}</div>
    <div class="sp"><div class="bar story"><i style="width:${Math.round((v.cur / v.target) * 100)}%"></i></div><span>${v.cur}/${v.target}</span></div>
    ${v.done ? '' : `<div class="sh">💡 ${esc(st.hint)}</div>`}
    <div class="sf"><div class="sr">Atlygis: ${rewardPreview(st.reward)}</div>${action}</div>
  </div>`;
}
function rewardPreview(r) {
  const out = [];
  if (r.cash) out.push(`$${r.cash}`);
  if (r.rep) out.push(`${r.rep} Rep`);
  if (r.scrap) out.push(`${r.scrap} Scrap`);
  if (r.ap) out.push(`${r.ap} AP`);
  for (const [id, q] of Object.entries(r.items ?? {})) out.push(`${({ tvarstis: 'Tvarstis', energetinis: 'Energetinis', adrenalinas: 'Adrenalinas', nuskausminamieji: 'Nuskausm.' })[id] ?? id} ×${q}`);
  if (r.drop) out.push('✦ daiktas');
  return out.map((t) => `<span>${esc(t)}</span>`).join('');
}

export function storyPage({ p, v, flash }) {
  let lastCh = null;
  const past = v.past.map((st) => {
    const head = st.chapterName !== lastCh ? `<h2>${esc(st.chapterName)}</h2>` : '';
    lastCh = st.chapterName;
    return `${head}<details class="jr"><summary>✔ ${esc(st.title)} <span class="mute">· ${esc(st.goalText)}</span></summary>
      <div class="dlg">${st.scene.map((l) => `<div class="say"><span class="who">${l.icon}</span><div><b>${esc(l.who)}</b><p>${esc(l.text)}</p></div></div>`).join('')}</div></details>`;
  }).join('');
  const now = v.finished
    ? `<h2>Epilogas</h2><div class="fx scene static"><div class="dlg">${v.epilogue.map((l) => `<div class="say"><span class="who">${l.icon}</span><div><b>${esc(l.who)}</b><p>${esc(l.text)}</p></div></div>`).join('')}</div></div>`
    : `${v.chapter.name !== lastCh ? `<h2>${esc(v.chapter.name)}</h2>` : ''}${storyCard(v)}
      <div class="fx scene static"><div class="dlg">${v.step.scene.map((l) => `<div class="say"><span class="who">${l.icon}</span><div><b>${esc(l.who)}</b><p>${esc(l.text)}</p></div></div>`).join('')}</div></div>`;
  const body = `<h1>📖 Kelias į Karūną</h1><div class="mute">Tomo skola, Karaliaus žmonės ir tavo vardas. ${v.index}/${v.total} įvykdyta.</div>${past}${now}`;
  return layout({ title: 'Dienoraštis', body, p, active: 'map', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Dienoraštis', href: '/story' }], flash });
}

function dailyCard(d) {
  if (!d) return '';
  const days = d.prizes.map((pr, i) => {
    const n = i + 1;
    const cls = n < d.day || (n === d.day && d.claimed) ? 'got' : n === d.day ? 'now' : '';
    const label = pr.drop ? '✦' : pr.cash ? `$${pr.cash}` : pr.ap ? `${pr.ap}⚡` : pr.scrap ? `${pr.scrap}⚙` : '🧴';
    return `<div class="dd ${cls}"><span>${n} d.</span><b>${label}</b></div>`;
  }).join('');
  return `<div class="daily"><div class="dh"><b>🎁 Dienos prizas</b><span class="mute">serija ${d.claimed ? d.streak : Math.max(0, d.streak - 1)} d.${d.broken ? ' · serija nutrūko' : ''}</span></div>
    <div class="days">${days}</div>
    ${d.claimed ? '<div class="mute dn">✔ Šiandien atsiimta. Grįžk rytoj – 7-ą dieną laukia ✦ daiktas.</div>'
      : '<form method="post" action="/daily/claim"><button class="claim">Atsiimti šiandienos prizą</button></form>'}</div>`;
}

function missionsMini(ms) {
  if (!ms?.length) return '';
  const ready = ms.filter((m) => !m.claimed && m.progress >= m.tpl.target).length;
  return `<a class="mmini" href="/missions"><div class="dh"><b>🏆 Dienos misijos</b><span class="${ready ? 'rdy' : 'mute'}">${ready ? `${ready} paruošta atsiimti ›` : 'visos ›'}</span></div>
    ${ms.map((m) => `<div class="mrow ${m.claimed ? 'ok' : ''}"><span>${m.claimed ? '✔ ' : ''}${esc(m.tpl.name)}</span><span class="mute">${Math.min(m.progress, m.tpl.target)}/${m.tpl.target}</span>${bar(m.progress, m.tpl.target, 'xp')}</div>`).join('')}</a>`;
}

/** HP regen informacija: kiek laukti iki pilno HP. */
export function hpRegenNote(p) {
  if (p.hp >= p.maxHp) return '';
  return `<div class="card mute">❤ HP atsistato pats: +${p.hpRegen} kas 2 min. (ne kovoje) – pilnas po ~${p.hpFullMin} min.${p.hpFightMin ? ` Kovai pakaks po ~${p.hpFightMin} min.` : ''} Greičiau – Nelegali klinika.</div>`;
}

// ── Auth ──
export function loginPage(flash) {
  return layout({ title: 'Prisijungti', flash, body: `
    <h1 style="margin-top:24px">👑 Asfalto Karūna</h1>
    <p class="mute">Nuo kiemo narvo iki Sindikato bokšto. Turn-based gatvės kovos, sukimai ir Heat.</p>
    <div class="card"><h2>Prisijungti</h2><form method="post" action="/login">
      <input name="username" placeholder="Vardas" autocomplete="username" required>
      <input name="password" type="password" placeholder="Slaptažodis" autocomplete="current-password" required>
      <button>Įeiti</button></form></div>
    <div class="card"><h2>Naujas veikėjas</h2><form method="post" action="/register">
      <input name="username" placeholder="Vardas (3–16)" required>
      <input name="password" type="password" placeholder="Slaptažodis (≥6)" required>
      <button class="ghost">Registruotis</button></form></div>` });
}

// ── Žemėlapis ──
// Kiekvienas rajonas – sava spalva ir piešta panorama (SVG, be paveikslėlių failų).
export const DTHEME = {
  t1: { d: '#ff6a3d', sky: ['#24131f', '#93402a'], far: '#3b2231', near: '#140d16', win: '#ffb36b', moon: '#ffd0a0' },
  t2: { d: '#2cc4b4', sky: ['#081b22', '#186560'], far: '#163840', near: '#081318', win: '#8af5e6', moon: '#c9fff7', crane: true },
  t3: { d: '#e455c6', sky: ['#170920', '#6d1f6c'], far: '#35173f', near: '#100816', win: '#ff96e8', moon: '#ffd6f6', neon: true },
  t4: { d: '#e3b54f', sky: ['#13110b', '#6b5426'], far: '#2e2817', near: '#0d0b07', win: '#ffe39a', moon: '#fff1c4', tower: true },
};
const LOC_TYPE = { arena: 'Arena', betArena: 'Lažybos', survivalArena: 'Išlikimas', championArena: 'Čempionatas', pawnshop: 'Parduotuvė',
  blackMarket: 'Juodoji rinka', clinic: 'Gydymas', hustle: 'Sukimai', gym: 'Treniruotės', bar: 'Baras', modShop: 'Dirbtuvės',
  contracts: 'Kontraktai', council: 'Įtaka', ownArena: 'Nuosavybė', bank: 'Bankas' };
const theme = (id) => DTHEME[id] ?? DTHEME.t1;

function prng(seed) { let x = seed >>> 0; return () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function skyline(id) {
  const t = theme(id);
  const r = prng([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const f = (n) => n.toFixed(1);
  let far = '', near = '', wins = '', extra = '';
  for (let x = -8; x < 400;) { const w = 16 + r() * 30, h = 34 + r() * 46; far += `<rect x="${f(x)}" y="${f(102 - h)}" width="${f(w)}" height="${f(h + 18)}"/>`; x += w + 3; }
  for (let x = -6; x < 400;) {
    const big = t.tower && x > 170 && x < 220;
    const w = big ? 34 : 24 + r() * 34, h = big ? 98 : 26 + r() * 44, y = 114 - h;
    near += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"/>`;
    if (big) near += `<path d="M${f(x + 13)} ${f(y)}l4 -14 4 14z"/>`;
    for (let wy = y + 6; wy < 106; wy += 8) for (let wx = x + 4; wx < x + w - 4; wx += 7) if (r() < 0.3) wins += `<rect x="${f(wx)}" y="${f(wy)}" width="3" height="4"/>`;
    x += w + 2;
  }
  if (t.crane) extra = `<g stroke="${t.far}" stroke-width="3" fill="none"><path d="M60 114V30h70M60 40l20-10M120 30v22"/><path d="M300 114V42h60M300 50l16-8M352 42v18"/></g>`;
  if (t.neon) extra = `<rect x="246" y="58" width="44" height="10" rx="3" fill="none" stroke="${t.win}" stroke-width="2" opacity=".9"/><rect x="86" y="70" width="28" height="8" rx="3" fill="none" stroke="#7fd3ff" stroke-width="2" opacity=".8"/>`;
  return `<svg class="sky" viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.sky[0]}"/><stop offset="1" stop-color="${t.sky[1]}"/></linearGradient></defs>
    <rect width="400" height="120" fill="url(#sky-${id})"/><circle cx="330" cy="32" r="30" fill="${t.moon}" opacity=".1"/><circle cx="330" cy="32" r="13" fill="${t.moon}" opacity=".9"/>
    <g fill="${t.far}">${far}</g>${t.crane ? extra : ''}<g fill="${t.near}">${near}</g><g fill="${t.win}" opacity=".9">${wins}</g>${t.neon ? extra : ''}
    <rect y="113" width="400" height="7" fill="${t.near}"/></svg>`;
}

function locTile(l) {
  if (l.lock) return `<div class="ltile locked"><span class="ic">${l.icon}</span><b>${esc(l.name)}</b><div class="lock">🔒 ${esc(l.lock)}</div></div>`;
  return `<a class="ltile" href="/l/${l.id}"><span class="ic">${l.icon}</span><b>${esc(l.name)}</b><div class="mute">${esc(l.blurb)}</div>
    <div class="badges"><span class="pill">${LOC_TYPE[l.type] ?? ''}</span>${l.legal ? '<span class="pill legal">legalu</span>' : ''}</div></a>`;
}
const tile = (href, ic, title, sub, color) => `<a class="tile" href="${href}" style="--d:${color}"><span class="ic">${ic}</span><b>${title}</b><span class="mute">${sub}</span></a>`;

export function mapPage({ p, map, flash, events, battle, heist = null, gang = null, story = null, daily = null, missions = null }) {
  const F = p.features ?? {};
  const alerts = [
    p.jailedMs > 0 && `<a class="alert" href="/jail">🚔 Esi areštinėje dar ${Math.ceil(p.jailedMs / 60_000)} min.</a>`,
    battle && '<a class="alert" href="/battle">⚔ Vyksta kova – grįžk į areną</a>',
    heist && `<a class="alert gold" href="/h/${heist.id}">🎯 Vyksta apiplėšimas: ${esc(heist.name)}</a>`,
    p.velvet_stage && `<a class="alert gold" href="/l/velvet">🍸 Velvet serija: kova ${p.velvet_stage}/3 laukia</a>`,
  ].filter(Boolean).join('');
  const city = map.map((d) => {
    const t = theme(d.id);
    return `<div class="dist ${d.lock ? 'locked' : ''}" style="--d:${t.d}"><a href="/d/${d.id}" style="color:inherit">${skyline(d.id)}</a>
      <div class="body"><a class="name" href="/d/${d.id}" style="color:inherit"><b>${esc(d.name)}</b><span class="pill">Tier ${d.tier} · ${esc(d.short)}</span></a>
        ${d.lock ? `<div class="lock">🔒 ${esc(d.lock)}</div>` : `<div class="mute">${esc(d.blurb)}</div>
        <div class="locs">${d.locations.map((l) => (l.lock ? `<span class="pill dim">🔒 ${esc(l.name)}</span>` : `<a href="/l/${l.id}">${l.icon} ${esc(l.name)}</a>`)).join('')}</div>`}
      </div></div>`;
  }).join('');
  const body = `${alerts}
    ${storyCard(story)}
    ${(() => { const duo = [F.daily && dailyCard(daily), F.missions && missionsMini(missions)].filter(Boolean); return duo.length ? `<div class="duo">${duo.join('')}</div>` : ''; })()}
    ${F.missions ? '' : '<a class="loc helpl" href="/help"><span>❓ Kaip žaisti – 1 minutė</span><span>›</span></a>'}
    <h1>Miestas</h1>${hpRegenNote(p)}
    <div class="city">${city}</div>
    <div class="tiles">
      ${F.life ? tile('/life', '🏠', 'Kasdienybė', 'Poilsis, AP ir HP', '#58a8ff') : ''}
      ${F.work ? tile('/work', '💼', 'Darbo vietos', 'Švarūs pinigai ir Vardas', '#3fd49a') : ''}
      ${F.gang ? tile('/g', '🏴', gang ? esc(gang.gang.name) : 'Gauja', gang ? `${gang.owned} teritorijų · galia ${gang.power}${gang.pending ? ` · $${gang.pending}` : ''}` : 'Teritorijos ir duoklė', '#ff5d4a') : ''}
      ${tile('/inv', '🎒', 'Inventorius', F.inv ? 'Gerinti ir išardyti' : 'Ginklai ir šarvai', '#b892ff')}
      ${nextLocked(p)}
    </div>
    <h2>Naujienos</h2>
    <div class="card log">${events.map((e) => `<div class="turn">${esc(e.text)}</div>`).join('') || '<span class="mute">Tylu.</span>'}</div>`;
  return layout({ title: 'Žemėlapis', body, p, active: 'map', crumbs: breadcrumb(null), flash });
}

/** Kita užrakinta sistema – rodoma kaip „greitai“, kad žaidėjas žinotų, kas laukia. */
function nextLocked(p) {
  const f = FEATURES.find((x) => !p.features?.[x.id] && !['missions', 'daily', 'npcs'].includes(x.id));
  if (!f) return '';
  const step = STORY.find((s) => s.id === f.after);
  return `<div class="tile soon"><span class="ic">🔒</span><b>${esc(f.name)}</b><div class="mute">Atsivers: „${esc(step?.title ?? '')}“</div></div>`;
}

export function districtPage({ p, d, flash, turf = [], work = [] }) {
  const t = theme(d.id);
  const hero = `<div class="hero ${d.lock ? 'dist locked' : ''}">${skyline(d.id)}<div class="ttl"><span class="pill">Tier ${d.tier} · ${esc(d.short)}</span>
    <h1>${d.lock ? '🔒 ' : ''}${esc(d.name)}</h1>${d.lock ? '' : `<div class="mute">${esc(d.blurb)}</div>`}</div></div>`;
  const body = d.lock
    ? `<div style="--d:${t.d}">${hero}<div class="card"><div class="lock">${esc(d.lock)}</div><div class="mute">Kas laukia viduje – sužinosi, kai atsirakins.</div></div></div>`
    : `<div style="--d:${t.d}">${hero}
      <h2>Vietovės</h2><div class="locgrid">${d.locations.map(locTile).join('')}</div>
      ${work.length && p.features?.work ? `<h2>Darbo vietos</h2><div class="locgrid">${work.map((w) => `<a class="ltile" href="/work"><span class="ic">${w.icon}</span><b>${esc(w.name)}</b><div class="mute">${esc(w.blurb)}</div><div class="badges"><span class="pill legal">darbas</span></div></a>`).join('')}</div>` : ''}
      ${turf.length && p.features?.gang ? `<h2>Teritorijos</h2>${turfRows(turf)}` : ''}</div>`;
  return layout({ title: d.name, body, p, active: 'map', crumbs: breadcrumb(d.id), flash });
}

// ── Vietovės mygtukai su kaina ir tikimybe ──
export function optionCard(o, locId, ret = '', action = `/l/${locId}/do`) {
  const c = o.cost ?? {};
  const chips = [];
  if (c.ap) chips.push(`<span class="chip ap">⚡ ${c.ap} AP</span>`);
  if (c.cash) chips.push(`<span class="chip cash">$ ${c.cash}</span>`);
  if (c.scrap) chips.push(`<span class="chip scrap">⚙ ${c.scrap} Scrap</span>`);
  if (c.heat) chips.push(`<span class="chip ${c.heat > 0 ? 'heat-up' : 'heat-down'}">🔥 ${c.heat > 0 ? '+' : ''}${c.heat}%</span>`);
  if (o.chance != null) chips.push(`<span class="chip ${o.chance >= 0.7 ? 'ch-hi' : o.chance >= 0.45 ? 'ch-mid' : 'ch-lo'}">${o.chanceLabel ?? (o.fight ? 'laimėjimas ~' : 'sėkmė ')}${pct(o.chance)}</span>`);
  if (o.expose) chips.push(`<span class="chip ch-lo">📰 skandalo rizika ${pct(o.expose)}</span>`);
  if (o.arrest) chips.push(`<span class="chip ch-lo">🚔 nesėkmės atveju areštas ${pct(o.arrest)} (${o.jailMin} min.)</span>`);
  if (o.gain) chips.push(`<span class="chip gain">→ ${esc(o.gain)}</span>`);
  return `<div class="opt"><form method="post" action="${action}">
    <input type="hidden" name="key" value="${esc(o.key)}">${ret ? `<input type="hidden" name="ret" value="${esc(ret)}">` : ''}
    <div class="hd"><span><b>${esc(o.label)}</b>${o.sub ? `<div class="mute">${esc(o.sub)}</div>` : ''}</span>
    <button ${o.disabled ? 'disabled' : ''}>${o.fight ? 'Kovoti' : 'Daryti'}</button></div>
    <div class="chips">${chips.join('')}</div>${o.disabled && o.reason ? `<div class="reason">${esc(o.reason)}</div>` : ''}</form></div>`;
}

function groupOptions(opts, locId, ret, action) {
  const groups = new Map();
  for (const o of opts) {
    if (!groups.has(o.group)) groups.set(o.group, []);
    groups.get(o.group).push(o);
  }
  return [...groups].map(([g, list]) => `<h2>${esc(g)}</h2>${list.map((o) => optionCard(o, locId, ret, action)).join('')}`).join('');
}

export function locationPage({ p, loc, lock, opts, flash, extra = '' }) {
  const d = getDistrict(loc.district);
  const body = `<div style="--d:${theme(d.id).d}"><div class="lochead"><span class="ic">${loc.icon}</span><div><h1>${esc(loc.name)}</h1><div class="mute">${esc(loc.blurb)}</div>
      <div class="meta"><span class="pill">${LOC_TYPE[loc.type] ?? ''}</span><span class="pill dim">${d.tier}. ${esc(d.name)}</span>${loc.legal ? '<span class="pill legal">legali vietovė</span>' : ''}</div></div></div>
    ${lock ? `<div class="card"><div class="lock">🔒 ${esc(lock)}</div></div>` : ''}
    ${extra}
    ${groupOptions(opts, loc.id)}
    ${opts.length ? '' : '<div class="card mute">Čia kol kas nieko negali padaryti.</div>'}</div>`;
  return layout({ title: loc.name, body, p, active: 'map', crumbs: breadcrumb(loc.id), flash });
}

/** Sąrašų ekranai (Kovos / Sukimai) – visos atitinkamo tipo vietovės per visus Tier'us. */
export function hubListPage({ p, title, active, sections, flash, intro = '' }) {
  const body = `<h1>${esc(title)}</h1>${intro}
    ${sections.map((s) => `<div class="card ${s.lock ? 'locked' : ''}"><div class="t"><a href="/l/${s.loc.id}"><b>${s.loc.icon} ${esc(s.loc.name)}</b></a>
      <span class="mute">Tier ${getDistrict(s.loc.district).tier}</span></div>
      ${s.lock ? `<div class="lock">🔒 ${esc(s.lock)}</div>` : s.opts.map((o) => optionCard(o, s.loc.id, `/${active}`)).join('')}
      ${s.more ? `<a href="/l/${s.loc.id}" class="mute">Daugiau →</a>` : ''}</div>`).join('')}`;
  return layout({ title, body, p, active, crumbs: [{ label: 'Miestas', href: '/map' }, { label: title, href: `/${active}` }], flash });
}

// ── Inventorius ──
function miniBtn(o, label) {
  return `<form method="post" action="/inv/do" style="display:inline"><input type="hidden" name="key" value="${esc(o.key)}">
    <button class="${o.key.startsWith('equip') || o.key.startsWith('lock') ? 'ghost' : ''}" ${o.disabled ? 'disabled' : ''} title="${esc(o.reason ?? '')}">${label}</button></form>`;
}

export function inventoryPage({ p, v, flash }) {
  const byItem = new Map();
  for (const o of v.options) if (o.item) { if (!byItem.has(o.item)) byItem.set(o.item, {}); byItem.get(o.item)[o.key.split(':')[0]] = o; }
  const junk = v.options.find((o) => o.key === 'junk');
  const card = (it) => {
    const o = byItem.get(it.id) ?? {};
    const q = qualityOf(it.quality);
    const stat = it.def.slot === 'weapon' ? 'WeaponBonus' : 'DEF';
    const up = o.up;
    return `<div class="opt" style="${it.equipped ? 'border-color:var(--acc)' : ''}">
      <div class="hd"><span><b style="color:${q.color}">${esc(it.def.name)}${it.level ? ` +${it.level}` : ''} ${q.mark}</b>${it.locked ? ' 🔒' : ''}${it.equipped ? ' <span class="chip gain">užsidėta</span>' : ''}
        <div class="mute">${it.def.slot === 'weapon' ? '🗡 ginklas' : '🛡 šarvai'} · ${stat} <b>${itemBonus(it.def, it.level, it.quality)}</b> · kokybė: ${q.name} · Tier ${it.def.tier}</div>
        <div class="mute" style="font-size:11px">parduoti $${sellPrice(it.def, it.level, it.quality)} (Lombarde)${p.features?.inv ? ` · išardyti → ${scrapValue(it.def, it.level, it.quality)} Scrap` : ''}</div></span></div>
      ${up ? `<div class="chips">${up.cost.scrap ? `<span class="chip scrap">⚙ ${up.cost.scrap}</span>` : ''}${up.cost.cash ? `<span class="chip cash">$ ${up.cost.cash}</span>` : ''}
        ${up.disabled && up.reason ? `<span class="reason">${esc(up.reason)}</span>` : `<span class="chip ${up.chance >= 0.7 ? 'ch-hi' : up.chance >= 0.45 ? 'ch-mid' : 'ch-lo'}">sėkmė ${Math.round(up.chance * 100)}%</span><span class="chip gain">→ ${esc(up.gain)}</span>`}</div>` : ''}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
        ${o.equip ? miniBtn(o.equip, o.equip.label) : ''}${up ? miniBtn(up, `🔧 +${it.level + 1}`) : ''}${o.scrap ? miniBtn(o.scrap, '♻ Išardyti') : ''}${o.lock ? miniBtn(o.lock, o.lock.label) : ''}
      </div></div>`;
  };
  const equipped = v.items.filter((it) => it.equipped);
  const bag = v.items.filter((it) => !it.equipped);
  const body = `<h1>🎒 Inventorius</h1>
    <div class="card grid2"><div>Vietos: <b>${v.items.length}/${v.cap}</b></div>${p.features?.inv ? `<div>⚙ Scrap: <b>${p.scrap}</b></div>` : '<div></div>'}
      <div>🗡 WeaponBonus: <b>${p.weaponBonus}</b></div><div>🛡 DEF viso: <b>${p.totalDef}</b></div></div>
    ${!p.features?.inv ? '<div class="mute">Užsidėk geriausią ginklą ir šarvus. Nereikalingus parduok Lombarde. 🔒 Gerinimas ir ardymas atsivers, kai įveiksi Geležinį.</div>' : `<div class="mute">Darbastalis: +1…+${UPGRADE.benchMax} (nuo +4 gali nepavykti). Aukščiau – tik profesionalios dirbtuvės, nuo +5 nesėkmė numuša lygį. Daiktai iškrenta iš kovų, bosų ir apiplėšimų – kuo retesnė kokybė (✦), tuo stipresnis.</div>`}
    <h2>Užsidėta</h2>${equipped.map(card).join('') || '<div class="card mute">Nieko neužsidėjęs.</div>'}
    <h2>Krepšys</h2>${bag.map(card).join('') || '<div class="card mute">Tuščia. Pirk Lombarde arba laimėk kovose.</div>'}
    ${junk ? `<div class="opt"><div class="hd"><span><b>${esc(junk.label)}</b><div class="mute">${esc(junk.sub)} → ${esc(junk.gain)}</div></span>${miniBtn(junk, 'Išardyti')}</div></div>` : ''}
    <h2>Consumable</h2><div class="card">${v.consumables.map((c) => `${esc(c.def.name)} ×${c.qty} <span class="mute">(${esc(c.def.desc)})</span>`).join('<br>') || '<span class="mute">Nėra – Juodoji rinka</span>'}</div>`;
  return layout({ title: 'Inventorius', body, p, active: 'char', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Veikėjas', href: '/char' }, { label: 'Inventorius', href: '/inv' }], flash });
}

// ── Kasdienybė ir darbas ──
export function shadowCard(p) {
  const risk = p.exposeRisk;
  return `<div class="card"><div class="grid2">
      <div>🙂 Vardas: <b>${p.vardas}</b><div class="mute" style="font-size:12px">kaip tave mato miestas</div>${bar(p.vardas, 1000, 'xp')}</div>
      <div>🌑 Šešėlis: <b>${p.shadow.name}</b><div class="mute" style="font-size:12px">${p.crime} · matai tik tu</div>${bar(p.crime, 400)}</div></div>
    <div class="mute" style="margin-top:6px">${esc(p.shadow.text)} Šešėlis blėsta -1 kas 20 min.</div>
    <div style="margin-top:4px">Priedanga: <b>-${pct(p.cover)}</b> Heat ir arešto tikimybės nusikaltimams.</div>
    ${p.exposedMs > 0 ? `<div class="reason">📰 Skandalas: dar ${Math.ceil(p.exposedMs / 60_000)} min. legalios vietos nepriima, darbai moka perpus, priedangos nėra.</div>`
      : risk > 0 ? `<div class="reason">🎭 Atsiskleidimo rizika: ${pct(risk)} kiekvienam nusikaltimui. Kelk Vardą arba nurimk.</div>`
      : '<div class="mute">Atsiskleisti gali tik labai aukštas šešėlis (150+), kai Vardas per silpnas.</div>'}</div>`;
}

export function lifePage({ p, options, flash }) {
  const body = `<h1>🏠 Kasdienybė</h1><div class="mute">Ne vien gatvė: pailsėk, pavalgyk, pasirodyk viešai.</div>
    ${p.features?.shadow ? shadowCard(p) : ''}${hpRegenNote(p)}
    ${groupOptions(options, 'life', '', '/life/do')}
    ${p.features?.work ? '<a class="loc" href="/work"><span>💼 Darbo vietos – švarūs pinigai</span><span>›</span></a>' : ''}`;
  return layout({ title: 'Kasdienybė', body, p, active: 'map', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Kasdienybė', href: '/life' }], flash });
}

export function workPage({ p, options, flash }) {
  const body = `<h1>💼 Darbo vietos</h1><div class="mute">Legalus darbas visada pavyksta: mažina Heat, kelia Vardą. Kuo daugiau pamainų – tuo aukštesnės pareigos ir alga.</div>
    ${p.features?.shadow ? `<div class="card">🙂 Vardas: <b>${p.vardas}</b> · 🌑 ${esc(p.shadow.name)}${p.exposedMs > 0 ? ' · <span class="reason">📰 skandalas – alga perpus</span>' : ''}</div>` : ''}
    ${groupOptions(options, 'work', '', '/work/do')}`;
  return layout({ title: 'Darbo vietos', body, p, active: 'hustles', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Darbo vietos', href: '/work' }], flash });
}

// ── Gaujos ir teritorijos ──
function turfRows(list) {
  return `<div class="list">${list.map(({ t, row, rival }) => `<a class="loc" href="/t/${t.id}" style="border-left:4px solid ${row ? 'var(--grn)' : rival.color}">
    <span><b>${esc(t.name)}</b> <span class="mute">· ${row ? `tavo${row.fort ? ` · 🧱${row.fort}` : ''}` : esc(rival.name)}</span>
    <div class="mute">gynyba ${t.defense} · $${t.income}/val.</div></span><span>›</span></a>`).join('')}</div>`;
}

export function gangPage({ p, v, flash }) {
  const g = v.gang;
  const byDistrict = new Map();
  for (const x of v.territories) {
    if (!byDistrict.has(x.t.district)) byDistrict.set(x.t.district, []);
    byDistrict.get(x.t.district).push(x);
  }
  const turf = [...byDistrict].map(([d, list]) => `<h2>${getDistrict(d).tier}. ${esc(getDistrict(d).name)} <span class="mute">${list.filter((x) => x.row).length}/${list.length}</span></h2>${turfRows(list)}`).join('');
  const body = g
    ? `<h1>🏴 ${esc(g.name)}</h1>
      <div class="card grid2"><div>Kovotojai: <b>${g.members}/${v.maxMembers}</b></div><div>Galia: <b>${v.power}</b></div>
        <div>Teritorijos: <b>${v.territories.filter((x) => x.row).length}</b></div><div>Išlaikymas: <b>$${g.members * 4}/val.</b></div></div>
      <div class="mute">Galia = kovotojai × (5 + tavo lygis). Ji leidžia pulti stipresnius kvartalus, prieš kovą nuslopina smogiką (iki -20% HP) ir gina teritorijas nuo kontratakų (kas 4–8 val.).</div>
      ${groupOptions(v.options, 'gang', '', '/g/do')}${turf}`
    : `<h1>🏴 Gauja</h1><div class="mute">Be gaujos teritorijų neužimsi. Kvartalus valdo varžovai – kiekvienas neša pajamas tam, kas jį laiko.</div>
      <div class="card"><form method="post" action="/g/found">
        <div>Įkūrimas: <b>$${v.found.cost}</b>, nuo <b>${v.found.level}</b> lygio${p.level < v.found.level ? ` <span class="reason">(tu – ${p.level})</span>` : ''}</div>
        <input name="name" placeholder="Gaujos pavadinimas" required minlength="3" maxlength="20" autocomplete="off">
        <button ${p.level < v.found.level || p.cash < v.found.cost ? 'disabled' : ''}>Įkurti gaują</button></form></div>${turf}`;
  return layout({ title: 'Gauja', body, p, active: 'map', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Gauja', href: '/g' }], flash });
}

export function territoryPage({ p, v, flash }) {
  const { t, rival, row } = v;
  const d = getDistrict(t.district);
  const body = `<h1>🏴 ${esc(t.name)}</h1><div class="mute">${d.tier}. ${esc(d.name)} · ${row ? '<span style="color:var(--grn)">tavo teritorija</span>' : `valdo <b style="color:${rival.color}">${esc(rival.name)}</b>`}</div>
    <div class="card grid2"><div>Gynyba: <b>${t.defense}</b></div><div>Pajamos: <b>$${t.income}/val.</b></div>
      <div>Tavo galia: <b>${v.power}</b></div><div>${row ? `Įtvirtinimas: <b>${row.fort}/3</b>` : `Smogikas: <b>${esc(v.enemy.name)}</b>`}</div></div>
    ${row ? `<div class="card">🛡 Kita kontrataka po ~${Math.ceil(v.nextAttackMs / 60_000)} min. · atmušimo šansas <b>${pct(v.hold)}</b>
      <div class="mute">Neatmušus – teritorija prarandama ir žūsta kovotojas. Galia ir įtvirtinimai didina šansą.</div></div>`
      : `<div class="card mute">Užėmus: +${30 * rival.tier} Rep, pajamos kas valandą (rinkti „Gaujos“ ekrane), bet ${esc(rival.name)} bandys atsiimti.</div>`}
    ${v.controlled ? '<div class="card" style="border-color:var(--acc)">👑 Visas rajonas tavo: +10% pajamų, +5% sukimų sėkmė šiame rajone.</div>' : ''}
    ${groupOptions(v.options, t.id, '', `/t/${t.id}/do`)}`;
  return layout({ title: t.name, body, p, active: 'map', crumbs: [...breadcrumb(t.district), { label: t.name, href: `/t/${t.id}` }], flash });
}

// ── NPC ──
export function npcCard(s) {
  if (!s) return '';
  const n = s.npc;
  return `<a class="loc npc" href="/n/${n.id}" ${s.ready ? 'style="border-color:var(--grn)"' : !s.rel.accepted && s.quest ? 'style="border-color:var(--acc)"' : ''}>
    <span><span style="font-size:20px">${n.icon}</span> <b>${esc(n.name)}</b> <span class="mute">· ${esc(n.role)}</span>
    <div class="mute" style="font-style:italic">„${esc(s.line)}“</div>${s.badge ? `<div style="font-size:12px;color:${s.ready ? 'var(--grn)' : 'var(--acc)'}">${esc(s.badge)}</div>` : ''}</span><span>›</span></a>`;
}

export function npcPage({ p, v, flash }) {
  const n = v.npc;
  const hearts = Array.from({ length: 10 }, (_, i) => (i < v.rel.trust ? '●' : '○')).join('');
  const q = v.quest;
  const body = `<h1>${n.icon} ${esc(n.name)}</h1><div class="mute">${esc(n.role)} · ${esc(v.loc.name)}</div>
    <div class="card"><div style="font-style:italic">„${esc(v.line)}“</div></div>
    <div class="card"><div>Pažintis: <b style="letter-spacing:1px">${hearts}</b> ${v.rel.trust}/10</div>
      ${n.perk ? `<div class="${v.perkActive ? '' : 'mute'}">${v.perkActive ? '🤝' : '🔒'} Nuo 4: ${esc(n.perk.text)}${v.perkActive ? ' – veikia' : ''}</div>` : ''}
      <div class="mute" style="font-size:12px">Pokalbiai duoda iki 2 pažinties, toliau – tik užduotys.</div></div>
    ${q ? `<div class="card"><b>📜 ${esc(q.name)}</b> <span class="mute">(${v.rel.step + 1}/${n.quests.length})</span><div class="mute">${esc(q.text)}</div>
      ${v.rel.accepted && q.kind !== 'deliver' ? `<div>${Math.min(v.rel.progress, q.target)}/${q.target}</div>${bar(v.rel.progress, q.target)}` : ''}</div>`
      : `<div class="card mute">✔ Visos ${esc(n.name)} užduotys atliktos.</div>`}
    ${groupOptions(v.options, v.loc.id, '', `/n/${n.id}/do`)}`;
  return layout({ title: n.name, body, p, active: 'map', crumbs: [...breadcrumb(v.loc.id), { label: n.name, href: `/n/${n.id}` }], flash });
}

// ── Planuoti apiplėšimai ──
export function heistLinks(list) {
  if (!list.length) return '';
  return `<div class="list">${list.map(({ heist: h, stage, preps, cooldownMs }) => {
    const st = stage >= 0 ? `vyksta: etapas ${stage + 1}/${h.stages.length}` : cooldownMs > 0 ? `atvėsta ${Math.ceil(cooldownMs / 60_000)} min.` : preps ? `paruošta ${preps}/${h.prep.length}` : 'planuoti';
    return `<a class="loc" href="/h/${h.id}" ${stage >= 0 ? 'style="border-color:var(--acc)"' : ''}><span>${h.icon} <b>${esc(h.name)}</b> <span class="mute">· ${st}</span></span><span>›</span></a>`;
  }).join('')}</div>`;
}

export function heistPage({ p, v, flash }) {
  const h = v.heist;
  const running = v.st.stage >= 0;
  const stageRows = v.stages.map((s) => {
    const mark = s.skipped ? '⏭' : s.done ? '✔' : s.current ? '▶' : '·';
    const what = s.type === 'check' ? `patikrinimas, sėkmė ${pct(s.chance)}` : `kova su „${esc(s.enemyObj.name)}“, laimėjimas ~${pct(s.chance)}`;
    return `<div class="turn" style="${s.current ? 'color:var(--acc)' : s.skipped || s.done ? 'opacity:.6' : ''}">${mark} ${s.index + 1}. <b>${esc(s.name)}</b>
      <div class="mute">${s.skipped ? 'praleista dėl pasiruošimo' : what}</div></div>`;
  }).join('');
  const body = `<h1>${h.icon} ${esc(h.name)}</h1><div class="mute">${esc(h.blurb)}</div>
    <div class="card">
      <div>Grobis: <b>$${h.reward.cash[0]}–${h.reward.cash[1]}</b> · +${h.reward.rep} Rep · +${h.reward.rep * 2} XP</div>
      <div class="mute">Bendra sėkmė (įvertis): <b>${pct(v.overall)}</b> · signalizacija: „${esc(v.alarm.name)}“ (laimėjimas ~${pct(v.alarmWin)}, Heat +10%)</div>
      <div class="mute">Pavyks: Heat +${h.heat.success}% · nepavyks: Heat +${h.heat.fail}%, areštas ${pct(Math.min(0.8, 0.4 + (p.heat + h.heat.fail) / 200))} · atvėsimas ${h.cooldownH} val.</div>
      ${running ? '<div style="color:var(--acc)">🎯 Apiplėšimas vyksta. HP tarp etapų neatsistato, klinika uždaryta.</div>' : ''}
      ${!running && v.cooldownMs > 0 ? `<div class="lock">⏳ Per karšta – kitas bandymas po ${Math.ceil(v.cooldownMs / 60_000)} min.</div>` : ''}
    </div>
    <h2>Etapai</h2><div class="card log">${stageRows}</div>
    ${groupOptions(v.options, v.loc.id, '', `/h/${h.id}/do`)}`;
  return layout({ title: h.name, body, p, active: 'hustles', crumbs: [...breadcrumb(v.loc.id), { label: h.name, href: `/h/${h.id}` }], flash });
}

// ── Kova ──
const ACT_ICON = {
  attack: '<path d="M14.5 3.5 20 9l-9.5 9.5-5.5-5.5zM5 13l-2 6 6-2M16 4l4 4"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/>',
  heal: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10zM12 10v5M9.5 12.5h5"/>',
  heavy: '<path d="M12 2.5 14 8l5.5-1.5L16 11l4 4.5-5.7-.6L13 21l-2.3-5.6L5 17l3-5-4-4.2 5.6.5z"/>',
};
const BEATS = { shield: 'attack', attack: 'heavy', heavy: 'shield' };

function readFeedback(battle) {
  const mine = battle.player.history.at(-1), theirs = battle.enemy.history.at(-1);
  if (!mine || !theirs || battle.lastAi?.turn !== battle.turn) return '';
  const out = [];
  if (BEATS[mine] === theirs) out.push('<span class="rf good">✔ PERSKAITEI!</span>');
  else if (BEATS[theirs] === mine) out.push('<span class="rf bad">✖ TAVE PERSKAITĖ</span>');
  const tell = battle.lastAi?.tell;
  if (tell && tell !== theirs) out.push(`<span class="rf bluff">🎭 Blefas! Rodė ${tellInfo(tell).icon}, darė ${tellInfo(theirs).icon}</span>`);
  return out.length ? `<div class="rfs">${out.join('')}</div>` : '';
}

function intentHtml(battle) {
  const it = visibleIntent(battle);
  if (!it) return '';
  const accCls = it.accuracy >= 0.7 ? 'hi' : it.accuracy >= 0.55 ? 'mid' : 'lo';
  return `<div class="intent i-${esc(it.shown)}"><div class="iic">${it.icon}</div>
    <div class="itx"><div class="ik">Priešo ketinimas</div><b>${esc(battle.enemy.name)} ${esc(it.text)}</b>
    <div class="iacc ${accCls}"><span>Nuojauta ${Math.round(it.accuracy * 100)}%</span><i><u style="width:${Math.round(it.accuracy * 100)}%"></u></i></div></div></div>`;
}
const actIcon = (id, fb) => ACT_ICON[id] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ACT_ICON[id]}</svg>` : `<span>${fb}</span>`;
const initials = (n) => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

function lastTurnHits(battle) {
  const last = battle.log.filter((l) => l.t === battle.log.at(-1)?.t);
  const dmg = { player: 0, enemy: 0 }, heal = { player: 0, enemy: 0 };
  for (const l of last) {
    const n = Number(/(\d+)\s*(?:žalos|HP)/.exec(l.text)?.[1] ?? 0);
    if (l.kind === 'attack' && (l.who === 'player' || l.who === 'enemy')) dmg[l.who === 'player' ? 'enemy' : 'player'] += n;
    else if (l.kind === 'dot' && dmg[l.who] !== undefined) dmg[l.who] += n;
    else if (l.kind === 'heal' && heal[l.who] !== undefined) heal[l.who] += n;
  }
  return { dmg, heal };
}

function fighterCard(f, side, hit = 0, healed = 0) {
  const fx = describeEffects(f);
  const hp = Math.max(0, f.hp), pctHp = Math.round((hp / f.maxHp) * 100);
  const lvl = pctHp <= 25 ? 'low' : pctHp <= 50 ? 'mid' : 'ok';
  return `<div class="fighter ${side}${hit ? ' hit' : ''}${hp <= 0 ? ' down' : ''}">
    <div class="ava">${initials(f.name)}${hit ? `<b class="float dmg">-${hit}</b>` : ''}${healed ? `<b class="float hl">+${healed}</b>` : ''}</div>
    <div class="fname">${esc(f.name)}</div><div class="frole">${side === 'me' ? 'tu' : 'priešas'}</div>
    <div class="hpnum"><b>${hp}</b><span>/${f.maxHp}</span></div>
    <div class="hpbar ${lvl}"><i style="width:${Math.max(0, Math.min(100, pctHp))}%"></i></div>
    <div class="stbar"><i style="width:${Math.round((f.stamina / f.maxStamina) * 100)}%"></i><span>⚡ ${f.stamina}/${f.maxStamina}</span></div>
    ${fx.length ? `<div class="fxs">${fx.map((e) => `<span class="fxp ${e.kind}" title="${esc(e.text)}">${esc(e.name)}${e.stacks > 1 ? ` ×${e.stacks}` : ''}${e.turns ? ` <small>${e.turns}</small>` : ''}</span>`).join('')}</div>` : ''}
  </div>`;
}

function logLine(l) {
  const cls = l.who === 'player' ? 'p' : l.who === 'enemy' ? 'e' : 's';
  return `<div class="ll ${cls} k-${esc(l.kind ?? '')}">${esc(l.text)}${l.reason ? `<div class="why">AI: ${esc(l.reason)}</div>` : ''}</div>`;
}

function logHtml(log) {
  const turns = new Map();
  for (const l of log) {
    if (!turns.has(l.t)) turns.set(l.t, []);
    turns.get(l.t).push(l);
  }
  return [...turns].reverse().slice(0, 12).map(([t, lines]) => `<div class="turn"><div class="tno">Ėjimas ${t}</div>${lines.map(logLine).join('')}</div>`).join('');
}

function debugHtml(ai) {
  if (!ai?.scores) return '';
  const rows = Object.keys(ai.scores).map((a) => `<tr><td>${a === ai.action ? '▶ ' : ''}${a}</td><td>${ai.scores[a]}</td><td>${ai.prediction?.[a] ?? ''}</td>
    <td>${(ai.terms?.[a] ?? []).map((t) => `${esc(t.label)} ${t.value > 0 ? '+' : ''}${t.value}`).join(', ')}</td></tr>`).join('');
  return `<h2>AI debug (ėjimas #${ai.turn})</h2><div class="card"><table><tr><th>veiksmas</th><th>balas</th><th>P(žaid.)</th><th>termai</th></tr>${rows}</table></div>`;
}

function nextFightsHtml(p, next) {
  if (!next?.length) return '';
  const hpLow = next.some((o) => o.disabled && /HP/.test(o.reason ?? ''));
  return `<div class="nextf">${next.map((o) => `<form method="post" action="/l/${esc(o.loc)}/do"><input type="hidden" name="key" value="${esc(o.key)}">
      <button class="nf ${o.kind}" ${o.disabled ? 'disabled' : ''}><span class="nft">${o.kind === 'next' ? '⏭' : '🔁'} ${esc(o.title)}</span>
      <span class="nfe">${esc(o.enemy ? o.enemy.name : o.label)}</span>
      <span class="nfc">${o.cost?.ap ? `⚡ ${o.cost.ap} AP` : 'be AP'}${o.cost?.cash ? ` · $${o.cost.cash}` : ''}${o.chance != null ? ` · ~${pct(o.chance)}` : ''}</span></button></form>`).join('')}</div>
    ${next.filter((o) => o.disabled && o.reason).slice(0, 1).map((o) => `<div class="reason nfr">${esc(o.reason)}</div>`).join('')}
    ${hpLow ? `<div class="nfh"><a href="/l/nelegali-klinika">💉 Klinika</a>${p.features?.life ? '<a href="/life">🍢 Kasdienybė</a>' : ''}<span class="mute">HP +${p.hpRegen} kas 2 min.</span></div>` : ''}`;
}

export function battlePage({ p, battle, consumables, flash, debug, next = [] }) {
  const arena = getLocation(battle.meta.arena ?? '') ?? null;
  const crumbs = arena ? [...breadcrumb(arena.id), { label: 'Kova', href: '/battle' }] : [{ label: 'Miestas', href: '/map' }, { label: 'Kova', href: '/battle' }];
  const active = battle.status === 'active';
  const acts = getAvailableActions(battle, battle.player);
  const dist = arena?.district ?? `t${p.tier ?? 1}`;
  const modeTxt = { bet: `Statymas $${battle.meta.bet ?? 0}`, velvet: `Velvet serija ${battle.meta.stage}/3`, ambush: 'Pasala – bėgti negalima', boss: 'Boso kova', arena: 'Arena', heist: `Apiplėšimas: ${battle.meta.heistName ?? ''}${battle.meta.alarm ? ' · signalizacija' : ''}`, territory: `Teritorija: ${battle.meta.territoryName ?? ''}` }[battle.meta.mode] ?? '';
  const { dmg, heal } = battle.turn > 1 || battle.log.length ? lastTurnHits(battle) : { dmg: {}, heal: {} };
  const status = { won: ['win', '🏆', 'PERGALĖ'], lost: ['lose', '💀', 'PRALAIMĖJIMAS'], draw: ['draw', '🤝', 'LYGIOSIOS'] }[battle.status];
  const result = !active ? `<div class="result ${status[0]}"><div class="ric">${status[1]}</div><div class="rtt">${status[2]}</div>
      ${battle.rewards?.length ? rewardChips(battle.rewards) : ''}<div class="rtx">${esc(battle.result ?? '')}</div>
      ${nextFightsHtml(p, next)}
      <div class="ractions">
      ${battle.meta.mode === 'territory' ? `<a class="btn" href="/t/${esc(battle.meta.territoryId)}">Į teritoriją →</a>` : ''}
      ${battle.meta.mode === 'heist' ? `<a class="btn" href="/h/${esc(battle.meta.heistId)}">${battle.status === 'won' ? 'Tęsti apiplėšimą →' : 'Į apiplėšimo planą'}</a>` : ''}
      ${arena ? `<a class="btn" href="/l/${arena.id}">Atgal į ${esc(arena.name)}</a>` : ''}<a class="btn ghost" href="/map">Žemėlapis</a></div></div>` : '';
  const lastT = battle.log.at(-1)?.t;
  const recent = battle.log.length ? battle.log.filter((l) => l.t === lastT && l.kind !== 'end') : [];
  const body = `<div class="arena" style="--d:${theme(dist).d}">
      ${skyline(dist)}
      <div class="atop"><span class="pill">Ėjimas ${battle.turn}/30</span>${modeTxt ? `<span class="pill mode ${esc(battle.meta.mode ?? '')}">${esc(modeTxt)}</span>` : ''}</div>
      <div class="vs">${fighterCard(battle.player, 'me', dmg.player, heal.player)}<div class="vsm">VS</div>${fighterCard(battle.enemy, 'foe', dmg.enemy, heal.enemy)}</div>
    </div>
    ${readFeedback(battle)}
    ${result}
    ${recent.length ? `<div class="recent">${recent.map(logLine).join('')}</div>` : ''}
    ${active ? `${intentHtml(battle)}<form method="post" action="/battle/act" class="acts">
      ${acts.map((a) => `<button name="action" value="${a.id}" class="act ${a.id}" ${a.available ? '' : 'disabled'}><span class="aic">${actIcon(a.id, a.icon)}</span><span class="alb">${a.labelLt}</span><span class="ahint">${esc(a.hint ?? '')}</span><span class="acost">⚡ ${a.staminaCost}</span></button>`).join('')}
    </form>
    <div class="tri"><span>👊 Smūgis</span><i>sužlugdo</i><span>💥 Galingą</span><i>pramuša</i><span>🛡 Skydą</span><i>atremia</i><span>👊 Smūgį</span></div>
    ${consumables.length ? `<h2>Daiktai <small class="mute">1 per ėjimą, neužima ėjimo</small></h2><div class="items">${consumables.map((c) => `<form method="post" action="/battle/item">
      <button class="item" name="item" value="${c.item_id}" ${battle.itemUsedTurn === battle.turn ? 'disabled' : ''}>${esc(c.def.name)}<small>×${c.qty}</small></button></form>`).join('')}</div>` : ''}` : ''}
    <h2>Kovos logas</h2><div class="blog">${logHtml(battle.log) || '<span class="mute">Kova prasideda. Rink veiksmą.</span>'}</div>
    ${debug ? debugHtml(battle.lastAi) : ''}`;
  return layout({ title: 'Kova', body, p, active: 'fights', crumbs, flash });
}

// ── Veikėjas ──
export function charPage({ p, gear, consumables, flash }) {
  const pts = p.stat_points;
  const body = `<h1>🧍 ${esc(p.username)}</h1><div class="mute">Lygis ${p.level} · ${esc(p.rank)} · Tier ${p.tier} · ${p.wins}W / ${p.losses}L · areštų: ${p.arrests}</div>
    ${hpRegenNote(p)}
    ${p.features?.shadow ? `<h2>Vardas ir Šešėlis</h2>${shadowCard(p)}` : ''}
    <h2>Lygis</h2><div class="card">★ Reputacija: <b>${p.rep}</b>${p.level < 30 ? ` · iki ${p.level + 1} lygio: <b>${p.lvlNext - p.rep}</b>` : ''}${lvlBar(p)}
      <div class="mute" style="margin-top:6px">Lygį kelia Reputacija (★): pergalės, sukimai, užduotys. Pralaimėjus – 20% (pamoka). Kiekvienas lygis – 2 stato taškai.</div></div>
    ${pts ? `<h2>Laisvi stato taškai: ${pts}</h2>${Object.entries(TRAIN_STATS).map(([k, l]) => `<div class="opt"><form method="post" action="/char/stat"><div class="hd">
      <span><b>${l}: ${p[k]} → ${p[k] + 1}</b><div class="mute">${{ str: 'Žala +1', def: 'Gaunama žala -0.6', agi: 'Kritas +1%, sukimų sėkmė +0.5%, iniciatyva', vit: `MaxHP ${p.maxHp} → ${p.maxHp + 10}` }[k]}</div></span>
      <button name="stat" value="${k}">+1</button></div></form></div>`).join('')}` : ''}
    <h2>Statai</h2><div class="card grid2">
      ${Object.entries(TRAIN_STATS).map(([k, l]) => `<div>${l}: <b>${p[k]}</b></div>`).join('')}
      <div>MaxHP: <b>${p.maxHp}</b></div><div>WeaponBonus: <b>${p.weaponBonus}</b></div>
      <div>DEF viso: <b>${p.totalDef}</b></div><div>Kritas: <b>${Math.round(Math.min(0.4, 0.05 + 0.01 * p.agi) * 100)}%</b></div>
      ${p.features?.inv ? `<div>Scrap: <b>${p.scrap}</b></div>` : ''}<div>Bankas: <b>$${p.bank}</b></div></div>
    <h2>Įranga</h2><div class="card">${['weapon', 'armor'].map((slot) => { const g = gear.find((x) => x.equipped && x.def.slot === slot);
      return `<div>${slot === 'weapon' ? '🗡' : '🛡'} ${g ? `<b style="color:${qualityOf(g.quality).color}">${esc(g.def.name)}${g.level ? ` +${g.level}` : ''} ${qualityOf(g.quality).mark}</b>` : '<span class="mute">nieko</span>'}</div>`; }).join('')}
      <a class="loc" href="/inv" style="margin-top:6px"><span>🎒 Inventorius (${gear.length})${p.features?.inv ? ' – gerinti, išardyti' : ''}</span><span>›</span></a></div>
    <h2>Consumable</h2><div class="card">${consumables.map((c) => `${esc(c.def.name)} ×${c.qty}`).join(' · ') || '<span class="mute">Nėra (Juodoji rinka)</span>'}</div>
    <h2>Heat taisyklės</h2><div class="card">${HEAT_LEVELS.map((l) => `<div class="heat-${l.id}" style="${l.id === p.heatLevel.id ? 'font-weight:700' : ''}">${l.min}–${l.max}% ${esc(l.name)}: <span class="mute">${esc(l.rules.join(', ') || 'normalu')}</span></div>`).join('')}</div>
    <h2>Nustatymai</h2><div class="card" style="display:flex;gap:6px">
      <form method="post" action="/char/debug"><button class="ghost">AI debug: ${p.debug ? 'ĮJ' : 'IŠJ'}</button></form>
      <form method="post" action="/logout"><button class="ghost">Atsijungti</button></form></div>`;
  return layout({ title: 'Veikėjas', body, p, active: 'char', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Veikėjas', href: '/char' }], flash });
}

export function missionsPage({ p, missions, ranking, flash, npcQuests = [] }) {
  const body = `<h1>🏆 Misijos</h1><div class="mute">Atsinaujina kas parą (UTC).</div>
    ${missions.map((m) => `<div class="opt"><form method="post" action="/missions/claim"><div class="hd">
      <span><b>${esc(m.tpl.name)}</b><div class="mute">${Math.min(m.progress, m.tpl.target)}/${m.tpl.target} · +$${m.tpl.reward.cash}, +${m.tpl.reward.rep} Rep</div>${bar(m.progress, m.tpl.target)}</span>
      <button name="id" value="${m.template_id}" ${m.claimed || m.progress < m.tpl.target ? 'disabled' : ''}>${m.claimed ? '✔' : 'Atsiimti'}</button></div></form></div>`).join('')}
    ${npcQuests.length ? `<h2>Žmonių užduotys</h2>${npcQuests.map(npcCard).join('')}` : ''}
    <h2>Miesto Top</h2><div class="card"><table><tr><th>#</th><th>Vardas</th><th>Rangas</th><th>Rep</th><th>W</th></tr>
    ${ranking.map((r) => `<tr style="${r.user_id === p.user_id ? 'color:var(--acc)' : ''}"><td>${r.pos}</td><td>${r.crowned ? '👑 ' : ''}${esc(r.username)}</td><td>${esc(r.rank)}</td><td>${r.rep}</td><td>${r.wins}</td></tr>`).join('')}</table></div>`;
  return layout({ title: 'Misijos/Top', body, p, active: 'missions', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Misijos/Top', href: '/missions' }], flash });
}

// ── Areštinė ──
export function jailPage({ p, jail, flash }) {
  const body = jail
    ? `<h1>🚔 Areštinė</h1><div class="card">Liko: <b>${jail.minutes} min.</b><div class="mute">Kol sėdi, vietovių veiksmai užblokuoti. Laikas eina ir tau neprisijungus.</div></div>
      <div class="opt"><form method="post" action="/jail/bail"><div class="hd"><span><b>Sumokėti užstatą</b><div class="mute">Išeini iš karto.</div></span>
      <button ${p.cash < jail.bail ? 'disabled' : ''}>Mokėti</button></div><div class="chips"><span class="chip cash">$ ${jail.bail}</span></div>
      ${p.cash < jail.bail ? `<div class="reason">Trūksta $ (${p.cash}/${jail.bail})</div>` : ''}</form></div>`
    : '<h1>🚔 Areštinė</h1><div class="card mute">Tu laisvas. Kol kas.</div>';
  return layout({ title: 'Areštinė', body, p, active: 'map', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Areštinė', href: '/jail' }], flash });
}

// ── Kaip žaisti ──
export function helpPage({ p, flash }) {
  const F = p.features ?? {};
  const open = FEATURES.filter((f) => F[f.id]);
  const locked = FEATURES.filter((f) => !F[f.id]);
  const body = `<h1>❓ Kaip žaisti</h1>
    <div class="card help">
      <div class="hs"><span class="hn">1</span><div><b>Sek siužetą.</b> Žemėlapio viršuje – „Kelias į Karūną“: vienas tikslas, aiškiai parašyta, ką daryti. Įvykdei – atsiimk atlygį.</div></div>
      <div class="hs"><span class="hn">2</span><div><b>Kovok arenoje.</b> Kova – kas ėjimą renkiesi veiksmą. Žiūrėk, ką priešas ketina (ženklas virš jo), ir atsakyk: 🛡 Skydas sustabdo 👊 Smūgį, 👊 Smūgis nutraukia 💥 Galingą, 💥 Galingas pramuša 🛡 Skydą.</div></div>
      <div class="hs"><span class="hn">3</span><div><b>Gauk ★ Reputaciją ir $.</b> ★ kelia lygį (+2 stato taškai „Veikėjas“), $ – įrangai Lombarde.</div></div>
      <div class="hs"><span class="hn">4</span><div><b>Įveik bosą</b> – atsivers kitas rajonas. Iš viso 4 rajonai, viršuje – Karūna.</div></div>
      <div class="hs"><span class="hn">5</span><div><b>Pavargai?</b> ❤ HP ir ⚡ AP atsistato patys (HP +1% kas 2 min., AP +1 kas 3 min.). Greičiau – Klinika${F.life ? ' arba 🏠 Kasdienybė (miegas +8 AP)' : ''}.</div></div>
    </div>
    <h2>Skaičiai viršuje</h2><div class="card grid2 legend">
      <div>❤ <b>HP</b> – gyvybė. Mažiau nei 25% – kovoti negalima.</div>
      <div>⚡ <b>AP</b> – energija veiksmams (kova 2–4, sukimas 1–3).</div>
      <div>$ <b>Pinigai</b> – įranga, gydymas, statymai.</div>
      <div>★ <b>Reputacija</b> – kelia lygį ir atrakina rajonus.</div>
      <div>🔥 <b>Heat</b> – policijos dėmesys. Daug nusikaltimų → baudos, areštas.</div>
      <div>Lv <b>Lygis</b> – juosta rodo, kiek ★ liko iki kito.</div>
    </div>
    ${open.length ? `<h2>Atsivėrė</h2>${open.map((f) => `<a class="loc" href="${f.href}"><span>${f.icon} <b>${esc(f.name)}</b><div class="mute">${esc(f.text)}</div></span><span>›</span></a>`).join('')}` : ''}
    ${locked.length ? `<h2>Dar laukia</h2><div class="card">${locked.map((f) => `<div class="mute">🔒 ${esc(f.name)} – atsivers: „${esc(STORY.find((s) => s.id === f.after)?.title ?? '')}“</div>`).join('')}</div>` : ''}`;
  return layout({ title: 'Kaip žaisti', body, p, active: 'help', crumbs: [{ label: 'Miestas', href: '/map' }, { label: 'Kaip žaisti', href: '/help' }], flash });
}
