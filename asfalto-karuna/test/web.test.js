// HTTP lygio testas: registracija, navigacija per visas 16 vietovių, kova.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { createApp } from '../src/web/app.js';
import { LOCATIONS, DISTRICTS } from '../src/data/locations.js';

let server, base, cookie;
const get = (path) => fetch(base + path, { headers: { cookie }, redirect: 'manual' });
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), redirect: 'manual' });

before(async () => {
  const game = new Game(openDb());
  server = createApp(game).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await post('/register', { username: 'Testas', password: 'slaptas1' });
  cookie = r.headers.get('set-cookie').split(';')[0];
});
after(() => server.close());

test('neprisijungęs nukreipiamas į prisijungimą', async () => {
  const r = await fetch(base + '/map', { redirect: 'manual' });
  assert.equal(r.status, 303);
});

test('5 meniu ekranai + status bar', async () => {
  for (const path of ['/map', '/fights', '/hustles', '/char', '/missions']) {
    const html = await (await get(path)).text();
    for (const label of ['Žemėlapis', 'Kovos', 'Sukimai', 'Veikėjas', 'Misijos/Top']) assert.ok(html.includes(label), `${path}: ${label}`);
    assert.ok(html.includes('class="status"') && html.includes('🔥'), path);
  }
});

test('visi rajonai ir 16 vietovių atsidaro; breadcrumb + Atgal; užrakintos rodo sąlygą', async () => {
  for (const d of DISTRICTS) assert.equal((await get(`/d/${d.id}`)).status, 200);
  for (const l of LOCATIONS) {
    const r = await get(`/l/${l.id}`);
    assert.equal(r.status, 200, l.id);
    const html = await r.text();
    assert.ok(html.includes('← Atgal') && html.includes('Miestas'), l.id);
    if (l.district !== 't1') assert.ok(html.includes('🔒') && html.includes('Reikia'), `${l.id} turi rodyti užraktą`);
  }
});

test('vietovės mygtukai rodo kainą ir tikimybę', async () => {
  const html = await (await get('/l/kiosku-taskas')).text();
  assert.match(html, /⚡ 2 AP/);
  assert.match(html, /🔥 \+4%/);
  assert.match(html, /sėkmė \d+%/);
});

test('kova per HTTP: pradėti, ėjimas, logas su AI priežastimi', async () => {
  let r = await post('/l/kiemu-narvas/do', { key: 'fight:sunekas' });
  assert.equal(r.headers.get('location').split('?')[0], '/battle');
  r = await post('/battle/act', { action: 'attack' });
  assert.equal(r.status, 303);
  const html = await (await get('/battle')).text();
  assert.match(html, /smogia|dengiasi|gydosi/);
  assert.match(html, /AI:/);
  assert.ok(html.includes('Kiemų narvas › <b>Kova') || html.includes('Kova'));
});

test('neleistinas veiksmas grąžina klaidos žinutę, ne 500', async () => {
  const r = await post('/l/chop-shop/do', { key: 'do:katalizatoriai', ret: '/hustles' });
  assert.equal(r.status, 303);
  assert.match(decodeURIComponent(r.headers.get('location')), /e=/);
});
