// Naršyklinis "serveris": tie patys maršrutai kaip src/web/app.js, bet be HTTP.
// Nuorodos ir formos perimamos, views.js HTML įdedamas į puslapį.
import { initSql, openBrowserDb } from './db.js';
import { Game, GameError } from '../src/game/game.js';
import { getDistrict, getLocation } from '../src/data/locations.js';
import { getHeist } from '../src/data/heists.js';
import { getNpc, npcAt } from '../src/data/npcs.js';
import { getTerritory, territoriesIn, getRivalGang } from '../src/data/gangs.js';
import { WORKPLACES } from '../src/data/life.js';
import { ROUTE_FEATURE, getFeature } from '../src/data/features.js';
import * as V from '../src/web/views.js';
import schema from './schema.js';

const KEY_DB = 'asfalto-karuna:db:v1';
const KEY_USER = 'asfalto-karuna:user:v1';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* be atminties – žaidžiam sesijoje */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
};
const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

let game, db, userId = null, path = '/', flash = {};

function save() {
  if (!db.dirty) return;
  store.set(KEY_DB, toB64(db.export()));
  db.dirty = false;
}

function render(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  document.title = doc.title;
  document.getElementById('app').innerHTML = doc.body.innerHTML;
  window.scrollTo(0, 0);
}

const notFound = (p, what) => V.layout({ title: '404', p, body: `<h1>${what}</h1>`, crumbs: [{ label: 'Miestas', href: '/map' }, { label: '404', href: '/map' }] });

// Vietinė versija: vienas žaidėjas šioje naršyklėje – be slaptažodžio.
function startPage() {
  const existing = db.prepare('SELECT id, username FROM users ORDER BY id').all();
  return V.layout({ title: 'Pradžia', flash, body: `
    <h1 style="margin-top:24px">👑 Asfalto Karūna</h1>
    <p class="mute">Nuo kiemo narvo iki Sindikato bokšto. Turn-based gatvės kovos, sukimai ir Heat. Progresas saugomas šioje naršyklėje.</p>
    ${existing.map((u) => `<div class="card"><form method="post" action="/continue"><input type="hidden" name="id" value="${u.id}">
      <div class="t"><b>${V.esc(u.username)}</b><button>Tęsti</button></div></form></div>`).join('')}
    <div class="card"><h2>Naujas veikėjas</h2><form method="post" action="/register">
      <input name="username" id="username" placeholder="Vardas (3–16 raidžių)" required minlength="3" maxlength="16" autocomplete="off">
      <input type="hidden" name="password" value="local"><button>Pradėti</button></form></div>` });
}

// ── GET maršrutai ──
function view(route) {
  if (!userId) return startPage();
  const p = game.getPlayer(userId);
  const [, a, b] = route.split('/');
  const fid = ROUTE_FEATURE[a];
  if (fid && !p.features[fid]) { const f = getFeature(fid); flash = { e: `${f.icon} ${f.name} dar neatsivėrė – sek siužetą.` }; return view('/map'); }
  switch (a) {
    case 'help':
      return V.helpPage({ p, flash });
    case '': case 'map':
      return V.mapPage({ p, map: game.mapView(p), flash, events: game.events(userId), battle: game.activeBattleRow(userId), heist: game.activeHeist(userId), gang: game.gangBanner(p), story: game.storyView(p), daily: game.dailyPrize(p), missions: game.missions(p) });
    case 'story':
      return V.storyPage({ p, v: game.storyView(p), flash });
    case 'd': {
      const d = game.mapView(p).find((x) => x.id === b);
      return d ? V.districtPage({ p, d, flash, turf: d.lock ? [] : game.turfOf(p, d.id), work: d.lock ? [] : WORKPLACES.filter((w) => w.district === d.id) }) : notFound(p, 'Tokio rajono nėra');
    }
    case 'l': {
      const loc = getLocation(b);
      if (!loc || !game.isVisible(p, loc.district)) return notFound(p, 'Tokios vietovės nėra');
      if (game.districtLock(p, getDistrict(loc.district))) return view(`/d/${loc.district}`);
      const lock = game.locationLock(p, loc);
      const extra = {
        bank: `<div class="card">Banke: <b>$${p.bank}</b> · grynieji: <b>$${p.cash}</b></div>`,
        modShop: `<div class="card">Scrap: <b>${p.scrap}</b></div>`,
        clinic: V.hpRegenNote(p),
        gym: `<div class="card mute">Treniruočių atlikta: ${p.trains}. Kaina kyla ~15% po kiekvienos.</div>`,
        betArena: '<div class="card mute">Statymas nuskaičiuojamas prieš kovą. Laimėjus – statymas × koeficientas + įprastas atlygis.</div>',
        ownArena: p.arena_level ? `<div class="card">Arenos lygis: <b>${p.arena_level}</b></div>` : '',
      }[loc.type] ?? '';
      const heists = lock ? '' : V.heistLinks(game.heistList(p, loc.id));
    const npc = p.features.npcs ? npcAt(loc.id) : null;
    const npcHtml = npc ? V.npcCard(game.npcSummary(p, npc)) : '';
      return V.locationPage({ p, loc, lock, opts: lock ? [] : game.options(p, loc), flash, extra: npcHtml + (heists ? `<h2>🎯 Apiplėšimas</h2>${heists}` : '') + extra });
    }
    case 'inv':
      return V.inventoryPage({ p, v: game.inventoryView(p), flash });
    case 'life':
      return V.lifePage({ p, options: game.lifeOptions(p), flash });
    case 'work':
      return V.workPage({ p, options: game.workOptions(p), flash });
    case 'g':
      return V.gangPage({ p, v: game.gangView(p), flash });
    case 't': {
      const t = getTerritory(b);
      if (!t || !game.territoryVisible(p, t)) return notFound(p, 'Tokios teritorijos nėra');
      return V.territoryPage({ p, v: game.territoryView(p, t), flash });
    }
    case 'n': {
      const n = getNpc(b);
      if (!n || !game.npcVisible(p, n)) return notFound(p, 'Tokio žmogaus nėra');
      return V.npcPage({ p, v: game.npcView(p, n), flash });
    }
    case 'h': {
      const h = getHeist(b);
      if (!h || !game.heistsFor(p).includes(h)) return notFound(p, 'Tokio apiplėšimo nėra');
      return V.heistPage({ p, v: game.heistView(p, h), flash });
    }
    case 'fights': {
      const sections = game.sections(p, ['arena', 'betArena', 'survivalArena', 'championArena'], { hideBetRows: true });
      const active = game.activeBattleRow(userId);
      return V.hubListPage({ p, title: 'Kovos', active: 'fights', sections, flash,
        intro: active ? '<a class="loc" href="/battle" style="border-color:var(--red)"><span>⚔ Vyksta kova – grįžk</span><span>›</span></a>'
          : '<div class="mute">Laimėjimo tikimybė – greita simuliacija pagal tavo dabartinius status (pilnu HP).</div>' });
    }
    case 'hustles': {
      const sections = game.sections(p, ['hustle', 'contracts', 'council']);
      return V.hubListPage({ p, title: 'Sukimai', active: 'hustles', sections, flash,
        intro: `${p.features.work ? '<a class="loc" href="/work"><span>💼 Švarūs darbai – Darbo vietos</span><span>›</span></a>' : ''}<div class="card mute">Heat ${p.heat}% (${p.heatLevel.name}). ${p.heatLevel.rules.join(', ') || 'Jokių baudų.'}</div>${(() => { const l = V.heistLinks(game.heistList(p)); return l ? `<h2>🎯 Planuoti apiplėšimai</h2>${l}` : ''; })()}` });
    }
    case 'char':
      return V.charPage({ p, gear: game.gearOf(userId), consumables: game.consumablesOf(userId), flash }).replace(
        '<form method="post" action="/logout"><button class="ghost">Atsijungti</button></form>',
        '<form method="post" action="/logout"><button class="ghost">Keisti veikėją</button></form><form method="post" action="/reset"><button class="ghost">Ištrinti progresą</button></form>');
    case 'jail':
      return V.jailPage({ p, jail: game.jailInfo(p), flash });
    case 'missions':
      return V.missionsPage({ p, missions: game.missions(p), ranking: game.ranking(), npcQuests: game.npcQuestList(p), flash });
    case 'battle': {
      const row = game.activeBattleRow(userId) ?? game.lastBattleRow(userId);
      if (!row) { flash = { e: 'Kovos nėra – išsirink priešą.' }; return view('/fights'); }
      const battle = JSON.parse(row.state);
      return V.battlePage({ p, battle, consumables: game.consumablesOf(userId), flash, debug: !!p.debug, next: game.nextFights(p, battle) });
    }
    default:
      return notFound(p, 'Tokio puslapio nėra');
  }
}

// ── POST maršrutai: grąžina [kelias, flash] ──
function action(route, body) {
  const m = route.match(/^\/l\/([^/]+)\/do$/);
  if (m) {
    const r = game.perform(userId, m[1], String(body.key ?? ''));
    return [r.redirect ?? body.ret ?? `/l/${m[1]}`, { m: r.msg }];
  }
  const tm = route.match(/^\/t\/([^/]+)\/do$/);
  if (tm) {
    const r = game.territoryPerform(userId, tm[1], String(body.key ?? ''));
    return [r.redirect ?? `/t/${tm[1]}`, { m: r.msg }];
  }
  const nm = route.match(/^\/n\/([^/]+)\/do$/);
  if (nm) {
    const r = game.npcPerform(userId, nm[1], String(body.key ?? ''));
    return [r.redirect ?? `/n/${nm[1]}`, { m: r.msg }];
  }
  const hm = route.match(/^\/h\/([^/]+)\/do$/);
  if (hm) {
    const r = game.heistPerform(userId, hm[1], String(body.key ?? ''));
    return [r.redirect ?? `/h/${hm[1]}`, { m: r.msg }];
  }
  switch (route) {
    case '/register': userId = game.register(body.username?.trim(), body.password); store.set(KEY_USER, String(userId)); return ['/map', {}];
    case '/login': userId = game.login(body.username?.trim(), body.password); store.set(KEY_USER, String(userId)); return ['/map', {}];
    case '/logout': userId = null; store.del(KEY_USER); return ['/', {}];
    case '/continue': userId = Number(body.id); store.set(KEY_USER, String(userId)); return ['/map', {}];
    case '/reset': return confirmReset();
    case '/inv/do': return ['/inv', { m: game.inventoryPerform(userId, String(body.key ?? '')).msg }];
    case '/life/do': return ['/life', { m: game.lifePerform(userId, String(body.key ?? '')).msg }];
    case '/work/do': return ['/work', { m: game.workPerform(userId, String(body.key ?? '')).msg }];
    case '/g/found': return ['/g', { m: game.foundGang(userId, body.name).msg }];
    case '/g/do': return ['/g', { m: game.gangPerform(userId, String(body.key ?? '')).msg }];
    case '/jail/bail': return ['/map', { m: game.bail(userId).msg }];
    case '/char/equip': return ['/char', { m: game.equip(userId, Number(body.id)).msg }];
    case '/char/stat': return ['/char', { m: game.spendStatPoint(userId, String(body.stat)).msg }];
    case '/char/debug': game.toggleDebug(userId); return ['/char', {}];
    case '/missions/claim': return ['/missions', { m: game.claimMission(userId, String(body.id)).msg }];
    case '/story/claim': return [body.ret ?? '/map', { m: game.claimStory(userId).msg }];
    case '/daily/claim': return ['/map', { m: game.claimDaily(userId).msg }];
    case '/battle/act': game.battleAct(userId, String(body.action)); return ['/battle', {}];
    case '/battle/item': game.battleItem(userId, String(body.item)); return ['/battle', {}];
    default: throw new GameError('Nežinomas veiksmas');
  }
}

let resetArmed = false;
function confirmReset() {
  if (!resetArmed) { resetArmed = true; return ['/char', { e: 'Spausk „Ištrinti progresą“ dar kartą – visas progresas bus ištrintas.' }]; }
  resetArmed = false;
  store.del(KEY_DB); store.del(KEY_USER);
  location.reload();
  return ['/', {}];
}

function go(route, fl = {}) {
  path = route; flash = fl;
  try { render(view(route)); } catch (e) { console.error(e); render(V.layout({ title: 'Klaida', body: `<h1>Klaida</h1><p class="mute">${V.esc(e.message)}</p><a href="/map">← Žemėlapis</a>` })); }
  flash = {};
  save();
}

function submit(route, body) {
  if (route !== '/reset') resetArmed = false;
  try {
    const [to, fl] = action(route, body);
    go(to, fl);
  } catch (e) {
    if (!(e instanceof GameError) && !/ištvermės|baigta|panaudojai|Nežinomas veiksmas/.test(e.message)) console.error(e);
    try { db.exec('ROLLBACK'); } catch { /* jau atšaukta */ }
    go(body.ret ?? (/^\/[lhnt]\//.test(route) || route.startsWith('/g/') ? route.replace(/\/do$/, '') : path), { e: e.message });
  }
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="/"]');
  if (!a) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const body = Object.fromEntries(new FormData(form));
  if (e.submitter?.name) body[e.submitter.name] = e.submitter.value;
  submit(form.getAttribute('action'), body);
});

async function boot() {
  const status = document.getElementById('boot');
  try {
    status.textContent = 'Kraunamas SQLite…';
    await initSql('vendor/sql-wasm.wasm');
    const saved = store.get(KEY_DB);
    db = openBrowserDb(schema, saved ? fromB64(saved) : null);
    game = new Game(db);
    const u = Number(store.get(KEY_USER));
    userId = u && db.prepare('SELECT 1 FROM users WHERE id = ?').get(u) ? u : null;
    go(userId ? '/map' : '/');
  } catch (e) {
    console.error(e);
    status.textContent = `Nepavyko paleisti: ${e.message}`;
  }
}
boot();
