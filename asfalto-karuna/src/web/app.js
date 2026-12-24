import express from 'express';
import { createSession, destroySession, userFromSession } from '../auth.js';
import { getDistrict, getLocation } from '../data/locations.js';
import { GameError } from '../game/game.js';
import { getHeist } from '../data/heists.js';
import { getNpc, npcAt } from '../data/npcs.js';
import { getTerritory, territoriesIn, getRivalGang } from '../data/gangs.js';
import { WORKPLACES } from '../data/life.js';
import { ROUTE_FEATURE, getFeature } from '../data/features.js';
import * as V from './views.js';

const COOKIE = 'ak_sid';
const PUBLIC_DIR = new URL('../../public/', import.meta.url).pathname;

function parseCookies(header = '') {
  return Object.fromEntries(
    header.split(';').map((c) => c.trim().split('=')).filter(([k]) => k).map(([k, v]) => [k, decodeURIComponent(v ?? '')]),
  );
}

const back = (res, to, flash = {}) => {
  const q = new URLSearchParams(Object.entries(flash).filter(([, v]) => v)).toString();
  res.redirect(303, q ? `${to}${to.includes('?') ? '&' : '?'}${q}` : to);
};
const safeRet = (r) => (typeof r === 'string' && /^\/[a-z0-9/_-]*$/i.test(r) ? r : null);
const refPath = (req) => safeRet((req.get('referer') ?? '').replace(/^https?:\/\/[^/]+/, '').split('?')[0]);
const notFound = (p, what) => V.layout({ title: '404', p, body: `<h1>${what}</h1>`, crumbs: [{ label: 'Miestas', href: '/map' }, { label: '404', href: '/map' }] });

export function createApp(game) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.urlencoded({ extended: false }));
  app.use(express.static(PUBLIC_DIR, { maxAge: '1h' }));

  app.use((req, res, next) => {
    req.token = parseCookies(req.headers.cookie)[COOKIE];
    req.user = userFromSession(game.db, req.token, game.now());
    req.flash = { m: req.query.m, e: req.query.e };
    next();
  });
  const auth = (req, res, next) => {
    if (!req.user) return res.redirect(303, '/');
    // Neatsivėrusios sistemos: tiesioginė nuoroda → žemėlapis su paaiškinimu
    const fid = ROUTE_FEATURE[req.path.split('/')[1]];
    if (fid && req.method === 'GET') {
      const p = game.getPlayer(req.user.id);
      if (!p.features[fid]) { const f = getFeature(fid); return back(res, '/map', { e: `${f.icon} ${f.name} dar neatsivėrė – sek siužetą.` }); }
    }
    next();
  };
  const login = (res, userId) => {
    const token = createSession(game.db, userId, game.now());
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}`);
    res.redirect(303, '/map');
  };
  /** Žaidimo klaidos (GameError ir variklio validacija) → flash žinutė, ne 500. */
  const act = (fn) => (req, res, next) => {
    try {
      fn(req, res);
    } catch (e) {
      if (e instanceof GameError || e.userFacing || /ištvermės|baigta|panaudojai|Nežinomas veiksmas/.test(e.message)) {
        return back(res, safeRet(req.body?.ret) ?? refPath(req) ?? '/map', { e: e.message });
      }
      next(e);
    }
  };

  // ── Auth ──
  app.get('/', (req, res) => (req.user ? res.redirect(303, '/map') : res.send(V.loginPage(req.flash))));
  app.post('/register', act((req, res) => login(res, game.register(req.body.username?.trim(), req.body.password))));
  app.post('/login', act((req, res) => login(res, game.login(req.body.username?.trim(), req.body.password))));
  app.post('/logout', (req, res) => {
    if (req.token) destroySession(game.db, req.token);
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0`);
    res.redirect(303, '/');
  });

  // ── Navigacija: Miestas → Rajonas → Vietovė ──
  app.get('/map', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.mapPage({ p, map: game.mapView(p), flash: req.flash, events: game.events(p.user_id), battle: game.activeBattleRow(p.user_id), heist: game.activeHeist(p.user_id), gang: game.gangBanner(p), story: game.storyView(p), daily: game.dailyPrize(p), missions: game.missions(p) }));
  });
  app.get('/story', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.storyPage({ p, v: game.storyView(p), flash: req.flash }));
  });
  app.post('/story/claim', auth, act((req, res) => back(res, safeRet(req.body.ret) ?? '/map', { m: game.claimStory(req.user.id).msg })));
  app.post('/daily/claim', auth, act((req, res) => back(res, '/map', { m: game.claimDaily(req.user.id).msg })));

  app.get('/d/:id', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const d = game.mapView(p).find((x) => x.id === req.params.id); // nematomi rajonai → 404
    if (!d) return res.status(404).send(notFound(p, 'Tokio rajono nėra'));
    res.send(V.districtPage({ p, d, flash: req.flash, turf: d.lock ? [] : game.turfOf(p, d.id), work: d.lock ? [] : WORKPLACES.filter((w) => w.district === d.id) }));
  });

  app.get('/l/:id', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const loc = getLocation(req.params.id);
    if (!loc || !game.isVisible(p, loc.district)) return res.status(404).send(notFound(p, 'Tokios vietovės nėra'));
    if (game.districtLock(p, getDistrict(loc.district))) return res.redirect(303, `/d/${loc.district}`);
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
    res.send(V.locationPage({ p, loc, lock, opts: lock ? [] : game.options(p, loc), flash: req.flash, extra: npcHtml + (heists ? `<h2>🎯 Apiplėšimas</h2>${heists}` : '') + extra }));
  });

  app.post('/l/:id/do', auth, act((req, res) => {
    const r = game.perform(req.user.id, req.params.id, String(req.body.key ?? ''));
    back(res, r.redirect ?? safeRet(req.body.ret) ?? `/l/${req.params.id}`, { m: r.msg });
  }));

  app.get('/h/:id', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const h = getHeist(req.params.id);
    if (!h || !game.heistsFor(p).includes(h)) return res.status(404).send(notFound(p, 'Tokio apiplėšimo nėra'));
    res.send(V.heistPage({ p, v: game.heistView(p, h), flash: req.flash }));
  });
  app.post('/h/:id/do', auth, act((req, res) => {
    const r = game.heistPerform(req.user.id, req.params.id, String(req.body.key ?? ''));
    back(res, r.redirect ?? `/h/${req.params.id}`, { m: r.msg });
  }));

  app.get('/n/:id', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const n = getNpc(req.params.id);
    if (!n || !game.npcVisible(p, n)) return res.status(404).send(notFound(p, 'Tokio žmogaus nėra'));
    res.send(V.npcPage({ p, v: game.npcView(p, n), flash: req.flash }));
  });
  app.post('/n/:id/do', auth, act((req, res) => {
    const r = game.npcPerform(req.user.id, req.params.id, String(req.body.key ?? ''));
    back(res, r.redirect ?? `/n/${req.params.id}`, { m: r.msg });
  }));

  app.get('/inv', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.inventoryPage({ p, v: game.inventoryView(p), flash: req.flash }));
  });
  app.post('/inv/do', auth, act((req, res) => back(res, '/inv', { m: game.inventoryPerform(req.user.id, String(req.body.key ?? '')).msg })));
  app.get('/life', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.lifePage({ p, options: game.lifeOptions(p), flash: req.flash }));
  });
  app.post('/life/do', auth, act((req, res) => back(res, '/life', { m: game.lifePerform(req.user.id, String(req.body.key ?? '')).msg })));
  app.get('/work', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.workPage({ p, options: game.workOptions(p), flash: req.flash }));
  });
  app.post('/work/do', auth, act((req, res) => back(res, '/work', { m: game.workPerform(req.user.id, String(req.body.key ?? '')).msg })));
  app.get('/g', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.gangPage({ p, v: game.gangView(p), flash: req.flash }));
  });
  app.post('/g/found', auth, act((req, res) => back(res, '/g', { m: game.foundGang(req.user.id, req.body.name).msg })));
  app.post('/g/do', auth, act((req, res) => back(res, '/g', { m: game.gangPerform(req.user.id, String(req.body.key ?? '')).msg })));
  app.get('/t/:id', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const t = getTerritory(req.params.id);
    if (!t || !game.territoryVisible(p, t)) return res.status(404).send(notFound(p, 'Tokios teritorijos nėra'));
    res.send(V.territoryPage({ p, v: game.territoryView(p, t), flash: req.flash }));
  });
  app.post('/t/:id/do', auth, act((req, res) => {
    const r = game.territoryPerform(req.user.id, req.params.id, String(req.body.key ?? ''));
    back(res, r.redirect ?? `/t/${req.params.id}`, { m: r.msg });
  }));

  // ── 5 meniu ekranai ──
  app.get('/fights', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const sections = game.sections(p, ['arena', 'betArena', 'survivalArena', 'championArena'], { hideBetRows: true });
    const active = game.activeBattleRow(p.user_id);
    res.send(V.hubListPage({
      p, title: 'Kovos', active: 'fights', sections, flash: req.flash,
      intro: active
        ? '<a class="loc" href="/battle" style="border-color:var(--red)"><span>⚔ Vyksta kova – grįžk</span><span>›</span></a>'
        : '<div class="mute">Laimėjimo tikimybė – greita simuliacija pagal tavo dabartinius status (pilnu HP).</div>',
    }));
  });

  app.get('/hustles', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const sections = game.sections(p, ['hustle', 'contracts', 'council']);
    res.send(V.hubListPage({
      p, title: 'Sukimai', active: 'hustles', sections, flash: req.flash,
      intro: `${p.features.work ? '<a class="loc" href="/work"><span>💼 Švarūs darbai – Darbo vietos</span><span>›</span></a>' : ''}<div class="card mute">Heat ${p.heat}% (${p.heatLevel.name}). ${p.heatLevel.rules.join(', ') || 'Jokių baudų.'}</div>${(() => { const l = V.heistLinks(game.heistList(p)); return l ? `<h2>🎯 Planuoti apiplėšimai</h2>${l}` : ''; })()}`,
    }));
  });

  app.get('/help', auth, (req, res) => res.send(V.helpPage({ p: game.getPlayer(req.user.id), flash: req.flash })));

  app.get('/char', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.charPage({ p, gear: game.gearOf(p.user_id), consumables: game.consumablesOf(p.user_id), flash: req.flash }));
  });
  app.post('/char/equip', auth, act((req, res) => back(res, '/char', { m: game.equip(req.user.id, Number(req.body.id)).msg })));
  app.post('/char/stat', auth, act((req, res) => back(res, '/char', { m: game.spendStatPoint(req.user.id, String(req.body.stat)).msg })));
  app.post('/char/debug', auth, (req, res) => { game.toggleDebug(req.user.id); back(res, '/char'); });

  app.get('/missions', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.missionsPage({ p, missions: game.missions(p), ranking: game.ranking(), npcQuests: game.npcQuestList(p), flash: req.flash }));
  });
  app.post('/missions/claim', auth, act((req, res) => back(res, '/missions', { m: game.claimMission(req.user.id, String(req.body.id)).msg })));

  // ── Areštinė ──
  app.get('/jail', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    res.send(V.jailPage({ p, jail: game.jailInfo(p), flash: req.flash }));
  });
  app.post('/jail/bail', auth, act((req, res) => back(res, '/map', { m: game.bail(req.user.id).msg })));

  // ── Kova ──
  app.get('/battle', auth, (req, res) => {
    const p = game.getPlayer(req.user.id);
    const row = game.activeBattleRow(p.user_id) ?? game.lastBattleRow(p.user_id);
    if (!row) return back(res, '/fights', { e: 'Kovos nėra – išsirink priešą.' });
    const battle = JSON.parse(row.state);
    res.send(V.battlePage({ p, battle, consumables: game.consumablesOf(p.user_id), flash: req.flash, debug: !!p.debug, next: game.nextFights(p, battle) }));
  });
  app.post('/battle/act', auth, act((req, res) => { game.battleAct(req.user.id, String(req.body.action)); back(res, '/battle'); }));
  app.post('/battle/item', auth, act((req, res) => { game.battleItem(req.user.id, String(req.body.item)); back(res, '/battle'); }));

  app.use((err, req, res, _next) => {
    console.error(err);
    res.status(500).send(V.layout({ title: 'Klaida', body: `<h1>Klaida</h1><p class="mute">${V.esc(err.message)}</p><a href="/map">← Žemėlapis</a>` }));
  });
  return app;
}
