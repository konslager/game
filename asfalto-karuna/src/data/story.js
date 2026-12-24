// ─── Siužetas „Kelias į Karūną“ ─────────────────────────────────────────────
// Vienas tikslas vienu metu. Kiekvienas žingsnis: įžangos scena (dialogas), tikslas, užuomina,
// nuoroda „Eiti“ ir atlygis. Tikslai:
//   { type: 'count', event, target } – skaičiuojama per tuos pačius įvykius kaip misijos
//       (win_fight, hustle_success, counter, heist, territory, contract, beat:<priešas>)
//   { type: 'state', stat, target }  – tikrinama iš žaidėjo būsenos (weapon, level, tier)
// Tekstai neatskleidžia aukštesnių Tier detalių, kol žaidėjas ten nenuėjo.

const S = (icon, who, text) => ({ icon, who, text });
const ZIOGAS = ['🦗', 'Žiogas'], KAZYS = ['🧓', 'Senis Kazys'], ELIJUS = ['🧐', 'Lombardininkas Elijus'];

export const CHAPTERS = [
  { id: 1, name: 'I. Niekas', tier: 1 },
  { id: 2, name: 'II. Rūdys', tier: 2 },
  { id: 3, name: 'III. Neonas', tier: 3 },
  { id: 4, name: 'IV. Karūna', tier: 4 },
];

export const STORY = [
  // ── I skyrius: Skersgatviai ──
  { id: 'atvykimas', chapter: 1, title: 'Pirmas kraujas',
    scene: [
      S(...ZIOGAS, '„Tu – Tomo brolis? Tas, kurio brolis liko skolingas Karaliui?“'),
      S(...ZIOGAS, '„Garažą jie jau pasiėmė. Tomas guli ligoninėj. O tu čia – niekas.“'),
      S(...ZIOGAS, '„Nori atgauti, kas tavo? Pradėk nuo narvo prie garažų. Senis Kazys ieško naujų veidų.“'),
    ],
    goal: { type: 'count', event: 'win_fight', target: 1 }, goalText: 'Laimėk kovą Kiemų narve',
    hint: 'Kovoje žiūrėk į priešo ketinimą virš mygtukų – jis išduoda, ką darys.', href: '/l/kiemu-narvas',
    reward: { cash: 40, rep: 5, items: { tvarstis: 1 } } },
  { id: 'pinigai', chapter: 1, title: 'Gatvės pinigai',
    scene: [
      S(...KAZYS, '„Neblogai, naujoke. Bet kumščiai be pinigų – tik kumščiai.“'),
      S(...ZIOGAS, '„Kioskų taške visada yra darbo. Tik nekaitink Heat – policija čia neužmiega.“'),
    ],
    goal: { type: 'count', event: 'hustle_success', target: 3 }, goalText: 'Sėkmingai atlik 3 sukimus',
    hint: 'Heat aukštas? Palauk – jis vėsta pats. Per 70% – pasalos.', href: '/l/kiosku-taskas',
    reward: { cash: 60, items: { energetinis: 1 } } },
  { id: 'gelezis', chapter: 1, title: 'Geležis rankoje',
    scene: [
      S(...ELIJUS, '„Plikom rankom prieš Karaliaus vyrus? Drąsu. Ir kvaila.“'),
      S(...ELIJUS, '„Užeik. Turiu kastetą tavo dydžio – ir nedaug klausimų.“'),
    ],
    goal: { type: 'state', stat: 'weapon', target: 1 }, goalText: 'Nusipirk ir užsidėk ginklą',
    hint: 'Lombarde: ginklas didina žalą, šarvai – gynybą. Užsideda iškart.', href: '/l/lombardas',
    reward: { cash: 50, items: { tvarstis: 2 } } },
  { id: 'skaitymas', chapter: 1, title: 'Skaityk akis',
    scene: [
      S(...KAZYS, '„Kiekvienas prieš smūgį kažką išduoda. Petys, kvėpavimas, žvilgsnis.“'),
      S(...KAZYS, '„Smūgis sužlugdo galingą. Galingas pramuša skydą. Skydas atremia smūgį. Įsimink.“'),
      S(...KAZYS, '„Ir nepamiršk – kai kurie blefuoja. Nuojauta parodo, kiek gali tikėti.“'),
    ],
    goal: { type: 'count', event: 'counter', target: 4 }, goalText: 'Perskaityk priešą 4 kartus (atsakyk teisingu veiksmu)',
    hint: 'Ketinimas 👊 → 🛡 Skydas · 💥 → 👊 Smūgis · 🛡 → 💥 Galingas · ✚ → 💥 Galingas.', href: '/l/kiemu-narvas',
    reward: { cash: 80, rep: 10, items: { adrenalinas: 1 } } },
  { id: 'vardas', chapter: 1, title: 'Vardas kieme',
    scene: [
      S(...ZIOGAS, '„Apie tave jau šnabžda prie kioskų. Bet Geležinis tavęs dar nemato.“'),
      S(...ZIOGAS, '„Užaugink raumenis. Kiekvienas lygis – 2 taškai „Veikėjo“ ekrane. Nepamiršk jų išdalinti.“'),
    ],
    goal: { type: 'state', stat: 'level', target: 3 }, goalText: 'Pasiek 3 lygį',
    hint: 'XP: pergalės (Rep × 2), sukimai, misijos. Laisvus taškus dalink „Veikėjas“.', href: '/char',
    reward: { cash: 100, rep: 15 } },
  { id: 'gelezinis', chapter: 1, title: 'Geležinis',
    scene: [
      S('🦾', 'Geležinis', '„Tomo brolis? Tavo brolis irgi buvo drąsus. Dabar valgo per šiaudelį.“'),
      S(...KAZYS, '„Jis blefuoja dažniau nei kiti. Netikėk kiekvienu jo judesiu – ir neik pusiau sveikas.“'),
    ],
    goal: { type: 'count', event: 'beat:gelezinis', target: 1 }, goalText: 'Įveik Geležinį',
    hint: 'Bosas: pilnas HP, Tvarsčiai ir Adrenalinas kovoje nekainuoja ėjimo.', href: '/l/kiemu-narvas',
    reward: { cash: 200, rep: 40, items: { tvarstis: 2, adrenalinas: 1 } } },
  { id: 'i-dokus', chapter: 1, title: 'Pinigų pėdsakas',
    scene: [
      S('🦾', 'Geležinis', '„Manai, aš čia kažkas? Aš tik renku. Pinigai plaukia toliau – į Dokus.“'),
      S(...ZIOGAS, '„Dokuose tavęs nepažįsta. Kol neturi vardo, ten neįleis.“'),
    ],
    goal: { type: 'state', stat: 'tier', target: 2 }, goalText: 'Atsirakink Dokus ir Sandėlius',
    hint: 'Reikia 5 lygio ir 300 Rep (žr. žemėlapį).', href: '/map',
    reward: { cash: 150, scrap: 5 } },

  // ── II skyrius: Dokai ──
  { id: 'rudys', chapter: 2, title: 'Rūdžių klubas',
    scene: [
      S('💋', 'Bukmekerė Lola', '„Naujas veidas Rūdžiuose – geri koeficientai. Laimėk ir sau, ir man.“'),
      S('💋', 'Bukmekerė Lola', '„Doko Krovikas puola kaip traukinys. Bet traukiniai nesuka.“'),
    ],
    goal: { type: 'count', event: 'beat:krovikas', target: 1 }, goalText: 'Įveik Doko Kroviką klube „Rūdys“',
    hint: 'Galingas smūgis jį baudžia, kai jis gydosi ar dengiasi.', href: '/l/klubas-rudys',
    reward: { cash: 200, rep: 20 } },
  { id: 'sandelis', chapter: 2, title: 'Sandėlis prie krantinės',
    scene: [
      S('🕶', 'Šešiapirštis', '„Sandėlis prie krantinės. Sargai tingūs, signalizacija – ne.“'),
      S('🕶', 'Šešiapirštis', '„Pasiruošk – ir pusė darbo padaryta. Nepasiruošęs – sėdėsi.“'),
    ],
    goal: { type: 'count', event: 'heist', target: 1 }, goalText: 'Įvykdyk planuotą apiplėšimą',
    hint: 'Sukimai → Planuoti apiplėšimai. Pasiruošimas didina sėkmę.', href: '/hustles',
    reward: { cash: 300, rep: 25, scrap: 10 } },
  { id: 'kampas', chapter: 2, title: 'Savo kampas',
    scene: [
      S('🔧', 'Mechanikas Ramūnas', '„Gauja be teritorijos – tik kompanija prie alaus.“'),
      S('🔧', 'Mechanikas Ramūnas', '„Užimk kampą, imk duoklę. Tada su tavim kalbės kitaip.“'),
    ],
    goal: { type: 'count', event: 'territory', target: 1 }, goalText: 'Įkurk gaują ir užimk teritoriją',
    hint: 'Žemėlapis → Gauja. Teritorijos duoda pajamas kas valandą.', href: '/g',
    reward: { cash: 250, rep: 25 } },
  { id: 'kapitonas', chapter: 2, title: 'Kapitonas',
    scene: [
      S('⚓', 'Kapitonas', '„Tomo skola auga, vaike. Su palūkanom. Atėjai jos sumokėti kumščiais?“'),
      S('🥊', 'Treneris Algis', '„Jis gydosi kaip pasiutęs. Kai atsitraukia – trenk galingai.“'),
    ],
    goal: { type: 'count', event: 'beat:kapitonas', target: 1 }, goalText: 'Įveik Kapitoną',
    hint: 'Kai Kapitonas silpnas, jis muša stipriau (Paskutinis atodūsis).', href: '/l/klubas-rudys',
    reward: { cash: 500, rep: 60, items: { nuskausminamieji: 2 } } },
  { id: 'i-centra', chapter: 2, title: 'Neonas šaukia',
    scene: [
      S('⚓', 'Kapitonas', '„Dokai – tik vamzdis. Pinigai skalbiami ten, kur šviesu.“'),
      S(...ZIOGAS, '„Centre tavęs nepažįsta. Dar ne.“'),
    ],
    goal: { type: 'state', stat: 'tier', target: 3 }, goalText: 'Atsirakink Naktinį Centrą',
    hint: 'Reikia 10 lygio ir 900 Rep.', href: '/map',
    reward: { cash: 400, scrap: 15 } },

  // ── III skyrius: Naktinis Centras ──
  { id: 'velvet', chapter: 3, title: 'Velvet serija',
    scene: [
      S('🎤', 'Konferansjė Vivienne', '„Trys kovos be pertraukos. Publika nori kraujo, ne pasiteisinimų.“'),
    ],
    goal: { type: 'count', event: 'beat:daktaras', target: 1 }, goalText: 'Įveik visą Velvet seriją (iki Kumščių Daktaro)',
    hint: 'Tarp kovų atgauni dalį HP. Taupyk daiktus trečiai kovai.', href: '/l/velvet',
    reward: { cash: 600, rep: 50 } },
  { id: 'marskiniai', chapter: 3, title: 'Švarūs marškiniai',
    scene: [
      S('🍸', 'Barmenė Greta', '„Centre kumščiais toli nenueisi. Čia reikia Vardo – ir švarių rankų, bent iš toli.“'),
    ],
    goal: { type: 'count', event: 'contract', target: 2 }, goalText: 'Įvykdyk 2 apsaugos kontraktus',
    hint: 'Apsaugos biuras: legalūs kontraktai kelia Vardą ir dengia Šešėlį.', href: '/l/apsaugos-biuras',
    reward: { cash: 500, rep: 40 } },
  { id: 'seselis', chapter: 3, title: 'Šešėlis',
    scene: [
      S('🍸', 'Barmenė Greta', '„Šešėlis – Karaliaus akys. Jis jau žino, kad ateini.“'),
      S('🕶', 'Šešėlis', '„…“'),
    ],
    goal: { type: 'count', event: 'beat:seselis', target: 1 }, goalText: 'Įveik Šešėlį',
    hint: 'Greitas ir kraujuojantis. Nuskausminamieji nuima kraujavimą.', href: '/l/velvet',
    reward: { cash: 1000, rep: 100, items: { adrenalinas: 2, nuskausminamieji: 2 } } },
  { id: 'i-bokstą', chapter: 3, title: 'Bokšto šešėlyje',
    scene: [
      S('🕶', 'Šešėlis', '„Jis… lauks tavęs… viršuje.“'),
    ],
    goal: { type: 'state', stat: 'tier', target: 4 }, goalText: 'Atsirakink Sindikato Bokštą',
    hint: 'Reikia 15 lygio ir 2000 Rep.', href: '/map',
    reward: { cash: 800, scrap: 25 } },

  // ── IV skyrius: Bokštas ──
  { id: 'titanas', chapter: 4, title: 'Čempionų arena',
    scene: [
      S('🎩', 'Promouteris Dž. Dž.', '„Čia kovoja ne dėl pinigų, mielasis. Dėl vietos istorijoje.“'),
    ],
    goal: { type: 'count', event: 'beat:titanas', target: 1 }, goalText: 'Įveik Uosto Titaną',
    hint: 'Kalnas lėtas – bet jo galingas smūgis skauda.', href: '/l/cempionu-arena',
    reward: { cash: 1000, rep: 60 } },
  { id: 'egzekutorius', chapter: 4, title: 'Paskutinė siena',
    scene: [
      S('🏛', 'Patarėjas Vaitkus', '„Egzekutorius – paskutinė siena tarp tavęs ir Karaliaus. Spygliai ir peilis.“'),
    ],
    goal: { type: 'count', event: 'beat:egzekutorius', target: 1 }, goalText: 'Įveik Sindikato Egzekutorių',
    hint: 'Spygliai atmuša žalą – galingi smūgiai skauda ir tau.', href: '/l/cempionu-arena',
    reward: { cash: 1500, rep: 80 } },
  { id: 'karuna', chapter: 4, title: 'Asfalto Karūna',
    scene: [
      S('👑', 'Asfalto Karalius', '„Tomo brolis. Pagaliau. Atėjai sumokėti skolos?“'),
      S('👑', 'Asfalto Karalius', '„Šitas miestas manęs nepaleis. Ir tavęs – taip pat.“'),
    ],
    goal: { type: 'count', event: 'beat:karalius', target: 1 }, goalText: 'Įveik Asfalto Karalių',
    hint: 'Jis skaito tave geriausiai ir blefuoja dažniausiai. Pilnas HP, pilna kuprinė.', href: '/l/cempionu-arena',
    reward: { cash: 3000, rep: 200 } },
];

export const EPILOGUE = [
  S('🧑', 'Tomas', '„Garažas vėl mūsų. Sakė, kad tu pats nuėmei Karaliui karūną…“'),
  S('🦗', 'Žiogas', '„Dabar visi ateis jos atimti. Sveikas atvykęs į viršūnę.“'),
];

export const chapterOf = (id) => CHAPTERS.find((c) => c.id === id);

// Dienos prizas už prisijungimą: 7 dienų ciklas, mastelis pagal Tier. Praleidus dieną – iš naujo.
export const DAILY_PRIZES = [
  { cash: 50 },
  { items: { tvarstis: 1, energetinis: 1 } },
  { cash: 100, scrap: 5 },
  { ap: 6, items: { adrenalinas: 1 } },
  { cash: 150, items: { nuskausminamieji: 1 } },
  { scrap: 12, items: { tvarstis: 2 } },
  { cash: 300, drop: 1 },
];
