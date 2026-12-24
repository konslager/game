# 👑 Asfalto Karūna

WAP stiliaus naršyklinis turn-based kovų RPG. Kyli nuo kiemo narvo iki Sindikato bokšto.
**Node.js 22 + Express + įmontuotas SQLite (`node:sqlite`)**, serverio pusėje generuojamas HTML
(be kliento JS, be build žingsnio): greita, veikia telefone ir desktope.

```bash
cd asfalto-karuna
npm install
npm start            # http://localhost:3000  (DB failas: asfalto.db)
npm test             # 56 unit / simuliacijos / HTTP testai
npm run sim          # balanso lentelė: AI vs atsitiktinis priešas, kiekvienam priešui
npm run tune         # balanso derintuvas (siūlo priešų status pagal tikslinį win %)
```
Kintamieji: `PORT`, `DB_FILE`. Reikia Node ≥ 22.5.

## Folderių struktūra

```
asfalto-karuna/
├─ db/schema.sql              SQLite schema (žaidėjų būsena)
├─ public/style.css           tamsus WAP kortelių dizainas, mobile-first
├─ scripts/
│  ├─ simulate.js             balanso simuliacija (npm run sim)
│  └─ tune.js                 priešų statų derintuvas (npm run tune)
├─ src/
│  ├─ server.js               paleidimas
│  ├─ db.js, auth.js          SQLite + scrypt slaptažodžiai, sesijos (HttpOnly cookie)
│  ├─ engine/                 ← grynas kovos variklis (be DB / UI)
│  │  ├─ rules.js             visos kovos konstantos (formulės, kainos)
│  │  ├─ effects.js           bendra Effect/Buff/Debuff hook sistema
│  │  ├─ builtinEffects.js    Skydas, Kontrataka, Gydymo nuovargis, Kraujavimas, bruožai...
│  │  ├─ actions.js           Attack / Shield / Heal (registruojami duomenys + resolve)
│  │  ├─ formulas.js          žala, gydymas, ištvermė (naudoja ir variklis, ir AI)
│  │  ├─ combat.js            createBattle / resolveTurn / useConsumable
│  │  ├─ ai.js                EnemyAISystem (vienas visiems priešams)
│  │  ├─ policies.js          žaidėjo strategijos simuliacijoms ir UI tikimybėms
│  │  └─ rng.js               deterministinis RNG (serializuojamas)
│  ├─ data/                   ← statinis turinys (versijuojamas su kodu)
│  │  ├─ locations.js         Miestas → 4 rajonai → 16 vietovių, breadcrumb
│  │  ├─ enemies.js           15 priešų + 4 pasalos + apiplėšimų apsauga/policija
│  │  ├─ life.js              poilsis (AP/HP), 8 legalios darbo vietos, labdara, šešėlio lygiai
│  │  ├─ gangs.js             4 varžovų gaujos, 12 teritorijų (po 3 rajone)
│  │  ├─ npcs.js              16 NPC (po vieną vietovėje): replikos, patarimai, užduotys, nauda
│  │  ├─ heists.js            4 planuoti apiplėšimai (po vieną Tier)
│  │  ├─ activities.js        sukimai, kontraktai, įtakos veiklos
│  │  ├─ items.js             įranga, consumable, modų kainos
│  │  └─ missions.js          dienos misijų šablonai
│  ├─ game/
│  │  ├─ economy.js           Heat lygiai, kainos, rangai, AP/Heat/HP laikas
│  │  └─ game.js              servisas: vietovių mygtukai, kovų pabaiga, misijos
│  └─ web/
│     ├─ app.js               Express maršrutai
│     └─ views.js             HTML šablonai
└─ test/                      node:test
```

## DB schema (`db/schema.sql`)

| Lentelė | Paskirtis |
|---|---|
| `users` | vardas, scrypt hash + salt |
| `sessions` | sesijos token → user, galiojimas |
| `players` | HP, STR/DEF/AGI/VIT, $, bankas, Rep, Heat, AP, Scrap, įveikti bosai (JSON), nuosavybės (baras, arena), Velvet serijos etapas, karūna, W/L, debug, tingaus regen laikai |
| `inventory` | įranga: `item_id`, `level` (+0…+10), `quality` (0–3), `equipped`, `locked` |
| `consumables` | kovos daiktų kiekiai |
| `battles` | pilna variklio būsena JSON; unikalus indeksas – maks. 1 aktyvi kova žaidėjui |
| `missions` | dienos misijos (user, diena, šablonas, progresas, atsiimta) |
| `player_daily` | dienos limitai (maistas, gėrimai, labdara) |
| `player_jobs` | pamainos kiekvienoje darbo vietoje (karjera) |
| `player_fx` | vienkartiniai pranešimai ekrane (scenos, lygis, grobis, naujas rajonas) |
| `gangs` | žaidėjo gauja: pavadinimas, kovotojai, išlaikymo laikas |
| `player_territories` | užimti kvartalai: įtvirtinimas, duoklės ir kitos kontratakos laikai |
| `npc_rel` | NPC pažintis (pasitikėjimas), užduočių grandinės etapas ir progresas, paskutinis pokalbis |
| `player_heists` | apiplėšimų pasiruošimas (JSON), eigos etapas (-1 = nevyksta), atvėsimas |
| `events` | naujienų srautas žemėlapyje |

Statinis turinys (`src/data`) DB nelaikomas – keičiamas kartu su kodu ir validuojamas testais.

## Navigacija ir vietovės

- **Status bar** (visada viršuje): ❤ HP, ⚡ AP, $, ★ Rep, 🔥 Heat %, rangas.
- **5 mygtukų meniu** (apačioje): Žemėlapis · Kovos · Sukimai · Veikėjas · Misijos/Top.
- **Breadcrumb + „← Atgal“** kiekviename ekrane: `Miestas › 1. Skersgatviai › Kiemų narvas › Kova`.
- Matomi tik atrakinti rajonai ir **vienas kitas** – tik pavadinimas ir atrakinimo sąlyga (vietovės, priešai, sukimai neatskleidžiami); tolimesni Tier nerodomi visai. Pvz. („Reikia 500 Rep (turi 120) ir įveikti bosą „Geležinis““).
  Legalios vietovės užsidaro esant Heat ≥ 70%.

| Tier | Rajonas | Atrakinimas | Vietovės |
|---|---|---|---|
| 1 | Skersgatviai | – | 🥊 Kiemų narvas (kovos 2 AP, bosas **Geležinis**) · 💍 Lombardas (įranga, pardavimas; legali) · 💉 Nelegali klinika (+40 HP / pilnas) · 🚬 Kioskų taškas (2 sukimai) |
| 2 | Dokai ir Sandėliai | 500 Rep + Geležinis | 🎲 Klubas „Rūdys“ (statymai, bosas **Kapitonas**) · 🔧 Chop-Shop ($ + Scrap) · 🕶 Juodoji rinka (consumable, įranga, išardymas į Scrap) · 🏋 Bokso salė (STR/DEF/AGI/VIT už AP + $) |
| 3 | Naktinis Centras | 3300 Rep + Kapitonas | 🍸 VIP Ringas „Velvet“ (3 kovų serija, tarp kovų +30% HP; bosas **Šešėlis**) · 🥃 Klubo baras ($2500 nuosavybė → Heat -25%) · ⚙ Modų dirbtuvės (įranga +lvl už Scrap) · 📋 Apsaugos biuras (legalūs kontraktai, Heat ↓; legali) |
| 4 | Sindikato Bokštas | 9600 Rep + Šešėlis | 👑 Čempionų Arena (galutinis bosas **Asfalto Karalius** → Karūna) · 🏛 Tarybos kambarys (kyšis: Heat → 0; įtakos veiklos) · 🏟 Nuosava Arena ($250/val. × lygis, kaupiasi iki 24 val.) · 🏦 Šešėlinis Bankas (5% mokestis, saugo nuo reidų) |

Kiekvienos vietovės veiksmai yra **„options“** (`Game.options()`): mygtukas su kaina (⚡AP / $ / ⚙Scrap / 🔥Heat pokytis),
sėkmės arba laimėjimo tikimybe ir atlygiu. Tas pats sąrašas naudojamas validacijai, tad UI ir logika nesiskiria.
Kovų laimėjimo tikimybė – greita Monte Carlo simuliacija tavo dabartiniais statais.

## Lygiai, Reputacija ir statai

- **Vienas progreso skaičius – ★ Reputacija.** Ji kelia lygį ir atrakina rajonus (atskiro XP nebėra).
- Rep: pergalės, sukimai, kontraktai, misijos, siužetas; pralaimėjus – 20% priešo Rep (pamoka).
- Lygio kreivė tokia pati kaip seniau (XP = Rep × 2): 2 lygis – 30 Rep, 5 – ~510 Rep (~30 T1 pergalių), 10 – ~3330, 15 – ~9600.
- Kiekvienas lygis – **2 stato taškai**, paskirstomi „Veikėjas“ ekrane (STR / DEF / AGI / VIT). Lygis HP neatstato.
- Papildomai: Bokso salė (Tier 2) – +1 statas už 3 AP + $; įranga ir jos modai.
- Rajonai: Tier 2 – **500 Rep** + Geležinis; Tier 3 – **3300 Rep** + Kapitonas; Tier 4 – **9600 Rep** + Šešėlis (= senieji 5/10/15 lygio reikalavimai).

## Sistemų atsivėrimas (`src/data/features.js`)

Pradžioje matosi tik pagrindas: Arena, Kioskų taškas, Lombardas, Klinika, inventorius (tik užsidėti) ir siužetas. Kitos sistemos atsiveria įvykdžius siužeto žingsnį **arba** pasiekus Tier – su vienu ekranu „kas tai ir kam“. Kol neatsivėrė – meniu ir žemėlapyje jų nėra, tiesioginė nuoroda grąžina į žemėlapį, Šešėlis nekaupiamas.

| Sistema | Atsiveria po žingsnio | arba Tier |
|---|---|---|
| Dienos misijos, dienos prizas | Pirmas kraujas | 2 |
| Kasdienybė (AP/HP poilsis) | Gatvės pinigai | 2 |
| Žmonės (NPC) | Skaityk akis | 2 |
| Daiktų gerinimas/ardymas, Darbo vietos | Geležinis | 2 |
| Apiplėšimai | Pinigų pėdsakas | 2 |
| Gauja ir teritorijos | Sandėlis prie krantinės | 3 |
| Vardas ir Šešėlis | Neonas šaukia | 3 |

Kol misijos neatsivėrė, 5-as meniu mygtukas – **❓ Kaip žaisti** (5 žingsniai, skaičių reikšmės, kas atsivėrė ir kas dar laukia). Testams `new Game(db, { allFeatures: true })` atveria viską.
- Statų sumos ties šiais lygiais atitinka balanso simuliacijos build'us, todėl priešai nesusilpnėja.

## Heat

| Heat | Poveikis |
|---|---|
| 0–39% | normalu |
| 40–69% | -10% sukimų sėkmė, +25% gydymo kaina |
| 70–99% | + legalios vietovės (Lombardas, Apsaugos biuras) uždarytos, 20% pasala po sukimo (priverstinė kova) |
| 100% | **REIDAS**: -30% grynųjų (bankas saugus), AP = 0, Heat → 25% |

**Areštai**: nepavykus nelegaliam sukimui – areštas su tikimybe `10% + Heat/2` (maks. 60%, rodoma prie mygtuko): 5/10/15/20 min. areštinėje (pagal Tier), Heat -20%, vietovių veiksmai užblokuoti; galima sumokėti užstatą `100·Tier + 5·Heat`.

## Inventorius ir daiktų gerinimas (`src/data/items.js`, `/inv`)

Veikėjas → 🎒 Inventorius. Talpa `8 + 4·Tier` (T1 – 12).

- **Kokybė**: įprasta / gera ✦ / reta ✦✦ / legendinė ✦✦✦ (bonusas ×1 / ×1.05 / ×1.12 / ×1.2). Parduotuvėse – tik įprasta.
- **Iškritimas**: kova 12%, teritorijos užėmimas 30%, apiplėšimas 60%, bosas 100% (bent gera). Kokybė: 60 / 28 / 10 / 2%. Pilnas inventorius – daiktas paliekamas.
- **Gerinimas** (Scrap `5·Tier·(lvl+1)` + $ `20·Tier·(lvl+1)`): +1…+5 – darbastalis inventoriuje bet kur, +6…+10 – tik Modų dirbtuvėse. Sėkmė 100/100/100/85/70/65/55/45/35/25%. Nepavykus medžiagos prarandamos, nuo +5 dar ir lygis -1. Prieaugis: +25% bonuso iki +5, po to +10%.
- **Išardymas** bet kur (ne užsidėto, ne užrakinto): `Tier·4 + 40% gerinimams išleisto Scrap + kokybė·Tier·3`. „Išardyti visą šlamštą“ – visi įprastos kokybės nenaudojami daiktai vienu mygtuku. 🔒 užraktas saugo nuo išardymo ir pardavimo.

## Kasdienybė, darbo vietos, Vardas ir Šešėlis (`src/data/life.js`)

**🏠 Kasdienybė** (`/life`, žemėlapyje) – AP ir HP ne tik per laiką ir kliniką:

| Veikla | Kaina | Duoda | Riba |
|---|---|---|---|
| 🛏 Pamiegoti | nemokamai, bet 20 min. nieko negali daryti | +8 AP, +50% HP | kas 3 val. |
| 🌯 Kebabas | $20·Tier | +2 AP, +20% HP | 3 / d. |
| ⚡ Energinis gėrimas | $35·Tier | +5 AP | 2 / d. |
| 🧖 Pirtis (nuo T2) | $120·Tier | +4 AP, +60% HP, +2 Vardas | 1 / d. |
| 🎗 Labdara | $100·Tier | +12 Vardas | 1 / d. |

HP atstatymas uždarytas vykstant apiplėšimui ar Velvet serijai.

**💼 Darbo vietos** (`/work`, Sukimai ir rajono puslapis) – po 2 kiekviename rajone: Picerija, Gyvūnų prieglauda, Uosto terminalas, Jaunimo sporto klubas, Restoranas, Labdaros fondas, Konsultacijų biuras, Miesto taryba. Pamaina visada pavyksta, kainuoja AP, moka $, kelia Vardą ir mažina Heat. Po 10 ir 25 pamainų – paaukštinimas (alga ×1.25 / ×1.5). Aukštesnės vietos reikalauja Vardo (30–300).

**Dviguba reputacija:**
- **Vardas** (0–1000) – kaip tave mato miestas: darbai, labdara, legalūs kontraktai. Duoda **priedangą**: iki -30% Heat ir arešto tikimybės už nusikaltimus.
- **Šešėlis** (crime) – matai tik tu: sukimai +2/+3, apiplėšimai +10…+15, teritorijų puolimai, gaujos įkūrimas. Blėsta -1 kas 20 min. Lygiai: Švarus → Gandai (50) → Šešėlis (150) → Gatvės legenda (300).
- **Skandalas**: tik kai šešėlis ≥150, kiekvienas nusikaltimas turi `(šešėlis − Vardas)/1000` (maks. 20%) riziką atsiskleisti: Vardas perpus, Heat +25%, 3 val. legalios vietos nepriima, darbai moka perpus, priedangos nėra. Jei Vardas ≥ šešėlis – rizikos nėra. Rizika rodoma prie mygtuko ir būsenos juostoje.

## Gaujos ir teritorijos (`src/data/gangs.js`)

Žemėlapis → „🏴 Gauja“ (`/g`), rajono puslapyje – jo kvartalai (`/t/:id`). Matomi tik atrakintų rajonų kvartalai.

- **Įkūrimas**: nuo 3 lygio, $300, pats pasirenki pavadinimą. Pradžioje – 1 kovotojas.
- **Kovotojai**: verbavimas 2 AP + `60·1.3^n` $, maks. `3 + lygis/2`, išlaikymas $4/val. kiekvienam. **Galia** = kovotojai × (5 + lygis).
- **Varžovai**: Kiemų vilkai (T1), Dokų žiurkės (T2), Neoninės gyvatės (T3), Sindikatas (T4) – po 3 kvartalus su gynyba (16–300) ir pajamomis ($30–1000/val.).
- **Puolimas**: 4 AP, Heat +15%, reikia galios ≥ 50% kvartalo gynybos. Kova su gaujos smogiku (tas pats variklis ir AI); gauja prieš kovą nuslopina iki 20% jo HP. Laimėjus – kvartalas tavo, +30·Tier Rep; pralaimėjus – žūsta kovotojas.
- **Duoklė**: pajamos kaupiasi iki 12 val., surenkamos gaujos ekrane minus išlaikymas.
- **Kontratakos** kas 4–8 val. (apdorojamos tingiai): atmušimo šansas `gynybinė galia / (gynybinė galia + 0.8·gynyba)` (10–95%), gynybinė galia = gaujos galia + įtvirtinimai (po +25% gynybos, maks. 3). Atmušus +Rep, neatmušus – kvartalas prarandamas ir žūsta kovotojas.
- **Visas rajonas tavo**: +10% pajamų ir +5% sukimų sėkmė tame rajone.

## NPC (`src/data/npcs.js`)

Kiekvienoje vietovėje – savas žmogus (vietovės puslapio viršuje, `/n/:id`); matomi tik atrakintų rajonų žmonės.

- **Replikos** keičiasi pagal būseną: ką tik iš areštinės, Heat ≥70%, mažai HP, be pinigų, turtingas, draugas, naujokas; kitaip – kasdien kita.
- **Pokalbis** kartą per dieną: patarimas apie mechaniką ir +1 pažintis, bet pokalbiais daugiausia 2 – toliau tik užduotimis.
- **Užduočių grandinė** (2–3 kiekvienam): priimi → progresas skaičiuojamas tik po priėmimo (kovos, konkretus priešas, sukimai, blokai, uždarbis, treniruotės, Scrap, kontraktai, apiplėšimai) arba „atnešk“ ($ / Scrap). Atlygis: $, Rep, kartais -Heat, +pažintis. Aktyvios matomos Misijos/Top ekrane.
- **Nauda nuo 4 pažinties**: Rūta -20% gydymas, Algis -15% treniruotės, Elijus / Šešiapirštis -10% įranga, Žiogas / Ramūnas +5% sukimams savo vietoje, Greta / Vaitkus +5% atitinkamo apiplėšimo patikrinimams.

## Planuoti apiplėšimai (`src/data/heists.js`)

Po vieną kiekviename Tier; matomi tik atrakintuose rajonuose (Sukimai → „Planuoti apiplėšimai“ ir vietovės puslapis, `/h/:id`).

| Tier | Apiplėšimas | Vieta | Būtina | Etapai | Grobis | Atvėsimas |
|---|---|---|---|---|---|---|
| 1 | ⛽ Degalinė prie žiedo | Kioskų taškas | Kaukės $60 | patikrinimas → apsaugininkas → patikrinimas | $250–400, +40 Rep | 3 val. |
| 2 | 📦 Sandėlio seifas | Chop-shop | Grąžtas 8 Scrap | patikrinimas → sargai → seifas → pabėgimas | $1200–1800, +120 Rep | 4 val. |
| 3 | 💎 Velvet kasa | Modų dirbtuvės | EMP 20 Scrap | patikrinimas → durų apsauga → kasa → Kobra | $4000–6000, +260 Rep | 6 val. |
| 4 | 🚚 Banko furgonas | Tarybos kambarys | Džipas 40 Scrap | sustabdymas → inkasatoriai → seifas → pabėgimas | $12–18k, +500 Rep | 8 val. |

1. **Pasiruošimas** (AP/$/Scrap): žvalgyba ir pagalbininkai duoda +10–15 p.p. patikrinimams; papirkimas / vidinis žmogus / snaiperis visai praleidžia etapą. Sunaudojamas po bandymo.
2. **Pradžia**: AP + Heat (+25…+40%), reikia ≥25% HP. Vienu metu – vienas apiplėšimas; klinika uždaryta, HP tarp etapų neatsistato.
3. **Patikrinimas**: `bazė + pasiruošimas + AGI·0.5% − Heat bauda` (5–95%). Nepavyko → **signalizacija**: kova su policija (laimėjus tęsiama, Heat +10%).
4. **Kova** – įprasta kova su tuo pačiu EnemyAISystem. Pralaimėjus – apiplėšimas žlunga.
5. **Žlugimas**: Heat +35…+50%, areštas `40% + Heat/2` (maks. 80%), areštinėje 3× ilgiau nei po sukimo. **Atsitraukti** galima bet kada tarp etapų: Heat +5%, pasiruošimas prarandamas.
6. Bendra sėkmė rodoma iš anksto (patikrinimai su signalizacijos šansu × kovų Monte Carlo). Pradžios žaidėjui (be įrangos) T1 apsauga ~0% – pirma reikia sustiprėti.

Heat savaime krenta 1% / 3 min. AP +1 / 3 min (maks. 20). HP +1% / 2 min ne kovoje.

## Siužetas, dienos prizas ir pranešimai (`src/data/story.js`)

- **Kelias į Karūną** – 19 žingsnių per 4 skyrius. Tomo brolis atvyksta į Skersgatvius atgauti garažo iš Karaliaus žmonių.
  Kiekvienas žingsnis: įžangos scena (dialogas su NPC), vienas tikslas, užuomina, mygtukas „Eiti →“ ir atlygis.
  Tikslai – tie patys įvykiai kaip misijų (`win_fight`, `hustle_success`, `counter`, `heist`, `territory`, `contract`, `beat:<priešas>`)
  arba būsena (ginklas, lygis, Tier). Pirmas skyrius veda per visus pagrindus: kova → sukimai → įranga → ketinimų skaitymas → lygis → bosas.
  Kortelė – žemėlapio viršuje; **Dienoraštis** (`/story`) rodo tik įvykdytus ir dabartinį žingsnį (ateities neatskleidžia).
- **Dienos prizas**: 7 dienų serija (pinigai × Tier, daiktai, Scrap, AP; 7-ą dieną – ✦ geros kokybės daiktas). Praleidus dieną – iš naujo.
- **Pranešimai ekrane (FX)**: siužeto scenos, įvykdytas žingsnis su atlygio čipais, naujas lygis, naujas rajonas (su panorama), grobis, dienos prizas.
  Laikomi `player_fx` ir parodomi kartą per kitą puslapį (be JS – CSS langas su „Tęsti“).

## Kovos formulės (`src/engine/rules.js`)

- **Žala** = `max(1, (STR × ActionMultiplier + WeaponBonus) − DEF × 0.6) × CritMultiplier`
  - ActionMultiplier = 1.0 × ritinys 0.9–1.1; kritas `5% + 1%·AGI` (maks. 40%), ×1.6.
  - Šarvų bonusas pridedamas prie DEF.
- **Shield**: -65% gaunamos žalos. Jei priešas puolė į skydą – +8 ištvermės ir **Kontrataka** (kitas smūgis +25%).
  Kiekvienas Shield iš eilės -20 p.p. (min 25%), kad nebūtų begalinio „turtle“.
- **Heal**: 25% MaxHP; **Gydymo nuovargis** – antras iš eilės ×0.5, trečias ×0.25.
- **Galingas smūgis**: ×1.5 žalos, 25 ištvermės, vykdomas po greito smūgio. Skydas jį sulaiko tik 30% įprasto ir gynėjas **išmuštas** (+25% gaunamos žalos kitą ėjimą, be kontratakos).
  Jei tame pačiame ėjime gauni greitą smūgį – **pertrauktas**, galingas nepavyksta.
- **Trikampis**: 👊 Smūgis sužlugdo 💥 Galingą · 💥 Galingas pramuša 🛡 Skydą · 🛡 Skydas atremia 👊 Smūgį. ✚ Gydymą baudžia visi puolimai.
- **Priešo ketinimas (tell)**: priešas nusprendžia kitą veiksmą iš anksto (tik iš tavo istorijos) ir jį „parodo“.
  Su tikimybe **Nuojauta** = 65% (bosai 55%) + (tavo AGI − priešo AGI) × 1%, ribose 45–90%, parodo tikrą veiksmą, kitaip – blefuoja.
  Po ėjimo rodoma „✔ PERSKAITEI!“, „✖ TAVE PERSKAITĖ“ arba „🎭 Blefas!“. Teisingi atsakai skaičiuojami misijoms ir siužetui (`counter`).
- **Ištvermė**: 100, +10/ėj.; Attack 10, Heavy 25, Shield 5, Heal 25.
- **Iniciatyva**: abu renkasi vienu metu; fazės `guard → attack → heavy → recover`; toje pačioje fazėje didesnis AGI veikia pirmas, parkritęs nebeveikia.
- **Anti-stall**: nuo 12 ėjimo „Minios įniršis“ (+10% žalos/ėj., gydymas silpsta); maks. 30 ėjimų.

## Effect / Buff / Debuff sistema

Variklis nežino jokio konkretaus efekto – tik kviečia hook'us:
`onApply, onTurnStart, modifyOutgoingDamage, modifyIncomingDamage, modifyCritChance, modifyHeal,
modifyStaminaCost, modifyStaminaRegen, onDealDamage, onDamageTaken, onActionUsed, onTurnEnd, onExpire`.

```js
registerEffect({
  id: 'poison', name: 'Nuodai', kind: 'debuff', stacking: 'stack', maxStacks: 3, defaultTurns: 3,
  describe: (e) => `-${3 * e.stacks} HP/ėj.`,
  hooks: { onTurnStart: ({ fighter, effect }) => { fighter.hp -= 3 * effect.stacks; } },
});
```
Efektai gali būti laikini (`turns`), nuolatiniai bruožai (`turns: null`), sukrauti (`stack`) arba atnaujinami (`refresh`).
Consumable (`items.js`) aprašomi bendromis operacijomis `{op:'effect'|'heal'|'stamina'|'cleanse'}`.
Nauji veiksmai – `registerAction({ id, phase, cost, resolve })`.

## EnemyAISystem (`src/engine/ai.js`)

Viena klasė visiems priešams (ir net žaidėjo pusei simuliacijose). Elgesį lemia tik profilis
`{ aggression, caution, healPriority, randomness, memory, counterSense, tellHonesty }` ir kovos būsena.
Žaidėjo pusės „skaitantis“ variantas (`readerPolicy`) mato ketinimą ir jo tikslumą, o prognozę atnaujina pagal Bayes taisyklę.

1. **Stebėjimas**: savo/priešininko HP %, ištvermė, efektai (kontrataka, gydymo nuovargis), įvertinta abiejų žala (ta pati formulė kaip variklio), iniciatyva, Heat.
2. **Žaidėjo prognozė**: paskutinių `memory` ėjimų dažnis (naujesni sveria daugiau) + serijos (kartoja tą patį → tikimybė auga), su pasitikėjimu pagal istorijos ilgį.
3. **Balai**: kiekvienam veiksmui – tikėtina HP apykaita prieš prognozuojamą žaidėjo veiksmą
   (padaryta žala × aggression, gauta žala × caution, atgautas HP × healPriority; svoriai auga mažėjant HP),
   „gali pribaigti“ / „rizika parkristi“, plius taktiniai termai (žaidėjo puolimo serija, užsidaręs žaidėjas, ištvermės rezervas, laikrodis, Heat).
4. **Triukšmas**: `± randomness` prie kiekvieno balo → laimi didžiausias.
5. **Paaiškinimas**: 1–2 stipriausi teigiami termai rodomi kovos loge („↳ AI: žaidėjas puola 3x iš eilės, numatoma gaunama žala“).
   **Veikėjas → AI debug** rodo visų veiksmų balus, prognozę ir visus termus.

### Simuliacijos rezultatai (`npm run sim -- 300`)

Žaidėjo pergalių % su tipiniu to Tier build'u. **AI-win** – aklas protingas žaidėjas prieš EnemyAISystem, **Rnd-win** – prieš atsitiktinį sprendėją,
**Naive** – beveik visada puola, **Reader** – žaidėjas, kuris skaito ketinimus (taip žaidžia žmogus ekrane; balansas derintas pagal šį stulpelį).

```
Priešas                    Tier  Build          AI-win  Rnd-win  Draw  Ėjimai  Naive  Reader
  Kiemo Šunėkas               1  T1 build        100%    100%     0%    9.2    100%   100%
  Laiptinės Petras            1  T1 build         79%     95%     0%   19.2      3%    71%
  Turgaus Vytas               1  T1 build         46%     87%     0%   20.0      0%    59%
☠ Geležinis                   1  T1 boss build    44%     84%     0%   21.4      1%    32%
  Doko Krovikas               2  T2 build         88%     93%     0%   13.9     39%    98%
  Rūdžių Lapė                 2  T2 build         52%     99%     0%   18.0     55%    73%
  Konteinerių Brolis          2  T2 build         48%     88%    10%   20.6      1%    73%
☠ Kapitonas                   2  T2 build         37%     95%     0%   21.8      5%    57%
  Velvet Apsaugininkas        3  T3 build         77%     98%     0%   20.4      6%    87%
  Neoninė Kobra               3  T3 build         76%     99%     0%   16.5     61%    80%
  Kumščių Daktaras            3  T3 build         53%     94%     0%   20.2      0%    70%
☠ Šešėlis                     3  T3 build         54%     98%     0%   19.0     25%    50%
  Uosto Titanas               4  T4 build         82%     99%     0%   18.4     10%    94%
  Sindikato Egzekutorius      4  T4 build         75%    100%     4%   16.7     51%    85%
☠ Asfalto Karalius            4  T4 build         49%     99%    10%   20.5     38%    51%
```

## Testai (`npm test`)

- `effects.test.js` – hook pipeline, naujas efektas be variklio keitimo, stacking/refresh, trukmė, DoT, bruožai.
- `combat.test.js` – žalos formulė, kritas, Shield -65% + kontrataka, skydo silpnėjimas, Heal 25% / ×0.5, ištvermė, iniciatyva, determinizmas, eskalacija, consumable, galingas smūgis (pramuša skydą, pertraukiamas), ketinimai ir jų tikslumas.
- `story.test.js` – siužeto įvykiai ir atsiėmimas, būsenos tikslai, įžangos scena, dienos prizo serija, FX (lygis, naujas rajonas), „perskaitymo“ skaitiklis.
- `ai.test.js` – prognozė, gydymasis, pribaigimas, gynyba nuo serijos, „nepulti į sieną“, profilių įtaka, triukšmas, visi priešai su ta pačia sistema.
- `simulation.test.js` – AI ženkliai stipresnis už atsitiktinį, balanso ribos, AI baudžia „spam“.
- `game.test.js` – užraktai, kainos/tikimybės, Heat lygiai, pasala, reidas, bankas, salė, modai, lažybos, Velvet serija, baras, Taryba, Nuosava arena, misijos.
- `inventory.test.js` – kokybė/lygiai, užsidėjimas, darbastalis ir dirbtuvės, nesėkmės ir lygio kritimas, išardymas, užraktas, šlamštas, talpa, iškritimas.
- `life.test.js` – maistas/gėrimai ir limitai, miegas su blokavimu, darbo karjera, Vardo reikalavimai, šešėlio kaupimas ir blėsimas, priedanga, skandalas, labdara.
- `gangs.test.js` – įkūrimas, verbavimas, galios riba, nuslopinimas, užėmimas/pralaimėjimas, duoklė ir išlaikymas, kontratakos, įtvirtinimai, rajono kontrolė.
- `npcs.test.js` – duomenys, matomumas, replikos pagal būseną, pokalbio limitai, užduočių eiga, „atnešk“, perk'ai.
- `heists.test.js` – pasiruošimas, etapai, signalizacija, grobis, žlugimas + areštas, etapo praleidimas, atvėsimas, vienas vienu metu.
- `web.test.js` – registracija, 5 meniu, visi 16 vietovių ekranai su breadcrumb, kova per HTTP.
