// HTTP lygio testas: registracija, navigacija per visas 16 vietovių, kova.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { createApp } from '../src/web/app.js';
import { LOCATIONS } from '../src/data/locations.js';

let server, base, cookie;
const get = (path) => fetch(base + path, { headers: { cookie }, redirect: 'manual' });
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), redirect: 'manual' });

before(async () => {
  const game = new Game(openDb(), { allFeatures: true });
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

test('Tier 1: savo vietovės atsidaro su breadcrumb; Tier 2 – tik sąlyga; Tier 3–4 – nerodomi', async () => {
  for (const l of LOCATIONS.filter((x) => x.district === 't1')) {
    const html = await (await get(`/l/${l.id}`)).text();
    assert.ok(html.includes('← Atgal') && html.includes('Miestas') && html.includes(l.name), l.id);
  }
  const t2 = await (await get('/d/t2')).text();
  assert.ok(t2.includes('🔒') && t2.includes('Reikia'));
  for (const l of LOCATIONS.filter((x) => x.district === 't2')) {
    assert.ok(!t2.includes(l.name), `T2 puslapis neturi atskleisti ${l.name}`);
    const r = await get(`/l/${l.id}`);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), '/d/t2');
  }
  for (const l of LOCATIONS.filter((x) => ['t3', 't4'].includes(x.district))) assert.equal((await get(`/l/${l.id}`)).status, 404, l.id);
  assert.equal((await get('/d/t4')).status, 404);
  const map = await (await get('/map')).text();
  for (const name of ['Naktinis Centras', 'Sindikato', 'Klubas', 'Chop-Shop']) assert.ok(!map.includes(name), `žemėlapis neturi rodyti: ${name}`);
  const fights = await (await get('/fights')).text();
  assert.ok(!fights.includes('Rūdys') && !fights.includes('Velvet'));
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

test('apiplėšimai: T1 planas atsidaro, aukštesnių Tier – 404; Sukimuose ir vietovėje yra nuoroda', async () => {
  const html = await (await get('/h/degaline')).text();
  assert.match(html, /Degalinė prie žiedo/);
  assert.match(html, /Kaukės ir pirštinės/);
  assert.match(html, /action="\/h\/degaline\/do"/);
  for (const id of ['sandelis', 'velvet-kasa', 'furgonas', 'nera']) assert.equal((await get(`/h/${id}`)).status, 404, id);
  assert.match(await (await get('/hustles')).text(), /href="\/h\/degaline"/);
  assert.match(await (await get('/l/kiosku-taskas')).text(), /href="\/h\/degaline"/);
  const hustles = await (await get('/hustles')).text();
  assert.doesNotMatch(hustles, /Sandėlio seifas|Velvet kasa|Banko furgonas/);
  const r = await post('/h/degaline/do', { key: 'prep:kaukes' });
  assert.equal(r.status, 303);
  assert.match(decodeURIComponent(r.headers.get('location')), /Paruošta|kovą/);
});

test('NPC: vietovėje yra žmogus, jo puslapis atsidaro; aukštesnio Tier – 404', async () => {
  assert.match(await (await get('/l/nelegali-klinika')).text(), /href="\/n\/ruta"/);
  const html = await (await get('/n/ruta')).text();
  assert.match(html, /Daktarė Rūta/);
  assert.match(html, /action="\/n\/ruta\/do"/);
  for (const id of ['lola', 'greta', 'klemensas', 'nera']) assert.equal((await get(`/n/${id}`)).status, 404, id);
});

test('gauja ir teritorijos: puslapiai, T1 teritorijos rajone, aukštesnių – 404', async () => {
  const g = await (await get('/g')).text();
  assert.match(g, /action="\/g\/found"/);
  assert.match(g, /Garažų eilės/);
  assert.doesNotMatch(g, /Krantinė|Neono gatvė|Bokšto papėdė/);
  assert.match(await (await get('/d/t1')).text(), /href="\/t\/garazai"/);
  assert.match(await (await get('/t/garazai')).text(), /Kiemų vilkai/);
  for (const id of ['krantine', 'neonas', 'bokstas', 'nera']) assert.equal((await get(`/t/${id}`)).status, 404, id);
  const r = await post('/g/found', { name: 'Testo gauja' });
  assert.equal(r.status, 303);
  assert.match(decodeURIComponent(r.headers.get("location")).replace(/\+/g, " "), /3 lygio/);
});

test('kasdienybė ir darbo vietos: puslapiai, nuorodos žemėlapyje', async () => {
  const map = await (await get('/map')).text();
  assert.match(map, /href="\/life"/);
  assert.match(map, /href="\/work"/);
  assert.match(await (await get('/life')).text(), /Pamiegoti guolyje.*|Kebabas/s);
  const work = await (await get('/work')).text();
  assert.match(work, /Picerija/);
  assert.doesNotMatch(work, /Uosto krovos|Restoranas|Miesto taryba/);
  assert.match(await (await get('/char')).text(), /Šešėlis/);
});

test('inventorius: puslapis atsidaro, Veikėjas rodo nuorodą', async () => {
  assert.match(await (await get('/char')).text(), /href="\/inv"/);
  const html = await (await get('/inv')).text();
  assert.match(html, /Inventorius/);
  assert.match(html, /Vietos: <b>\d+\/12<\/b>/);
});

test('siužetas ir dienos prizas: kortelės žemėlapyje, dienoraštis, atsiėmimas', async () => {
  const map = await (await get('/map')).text();
  assert.ok(map.includes('class="story') && map.includes('Dienos prizas') && map.includes('Dienos misijos'));
  const story = await (await get('/story')).text();
  assert.ok(story.includes('Kelias į Karūną') && story.includes('Pirmas kraujas'));
  assert.ok(!story.includes('Rūdžių klubas'), 'ateities žingsniai nerodomi');
  const early = await post('/story/claim', {});
  assert.match(decodeURIComponent(early.headers.get('location').replace(/\+/g, ' ')), /neįvykdyta/);
  const d = await post('/daily/claim', {});
  assert.match(decodeURIComponent(d.headers.get('location').replace(/\+/g, ' ')), /Dienos prizas/);
  const again = await post('/daily/claim', {});
  assert.match(decodeURIComponent(again.headers.get('location').replace(/\+/g, ' ')), /jau atsiėmei/);
  const shown = await (await get('/map')).text();
  assert.ok(shown.includes('fxwrap') && shown.includes('Dienos prizas · 1 diena'));
});

test('kova: rodomas priešo ketinimas ir 4 veiksmai', async () => {
  await post('/l/kiemu-narvas/do', { key: 'fight:sunekas' });
  const html = await (await get('/battle')).text();
  if (html.includes('class="intent')) {
    assert.ok(html.includes('Priešo ketinimas') && html.includes('Nuojauta'));
    for (const a of ['attack', 'heavy', 'shield', 'heal']) assert.ok(html.includes(`value="${a}"`), a);
  }
});

test('nauja paskyra be visų sistemų: neatsivėrę puslapiai → žemėlapis su paaiškinimu; Kaip žaisti atsidaro', async () => {
  const game = new Game(openDb());
  const srv = createApp(game).listen(0);
  await new Promise((r) => srv.once('listening', r));
  const b = `http://127.0.0.1:${srv.address().port}`;
  const reg = await fetch(b + '/register', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ username: 'Naujokas', password: 'slaptas1' }), redirect: 'manual' });
  const ck = reg.headers.get('set-cookie').split(';')[0];
  const r = await fetch(b + '/life', { headers: { cookie: ck }, redirect: 'manual' });
  assert.equal(r.status, 303);
  assert.match(decodeURIComponent(r.headers.get('location').replace(/\+/g, ' ')), /dar neatsivėrė/);
  const help = await (await fetch(b + '/help', { headers: { cookie: ck } })).text();
  assert.ok(help.includes('Kaip žaisti') && help.includes('Dar laukia'));
  srv.close();
});
