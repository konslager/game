// NPC: po vieną kiekvienoje vietovėje. Replikos priklauso nuo žaidėjo būsenos, pokalbis kartą per dieną
// duoda patarimą ir pasitikėjimo (maks. TALK_TRUST_CAP), užduočių grandinė – daugiau pasitikėjimo ir atlygio.
// Pasitikėjimas ≥ PERK_TRUST atrakina NPC naudą (perk).
//
// quest: { id, name, text, kind, target, reward:{cash,rep,scrap,heat,trust}, deliver?:{cash,scrap} }
//   kind – tas pats įvykių kanalas kaip dienos misijų: win_fight, beat:<priešas>, hustle_success, block, earn,
//          train, scrap, contract, heist; 'deliver' – atneši daiktą/pinigus (nuskaičiuojama atsiimant).
// perk: { type: 'clinic'|'train'|'shop'|'hustle'|'heist', value, target?, text }
// lines: būsenos → replikos (pirma tinkama pagal LINE_ORDER), default – rotuojama kas dieną.

export const PERK_TRUST = 4;
export const TALK_TRUST_CAP = 2;
export const MAX_TRUST = 10;
export const LINE_ORDER = ['jailFresh', 'heatHigh', 'hpLow', 'broke', 'rich', 'friend', 'newbie'];

const N = (o) => ({ perk: null, lines: {}, tips: [], quests: [], ...o });

export const NPCS = [
  // ── Tier 1: Skersgatviai ──
  N({ id: 'kazys', location: 'kiemu-narvas', icon: '🧓', name: 'Senis Kazys', role: 'narvo organizatorius',
    lines: {
      default: ['Narvas nemeluoja. Arba tu, arba tave.', 'Vėl atėjai? Gerai. Kiemui reikia naujų veidų.', 'Matei, kaip Petras skaito ėjimus? Mokykis iš jo.'],
      hpLow: ['Tu vos stovi. Eik pas Rūtą, kol dar vaikštai.'],
      newbie: ['Naujokas? Pradėk nuo Šunėko. Jis tik loja.'],
      friend: ['Tavo vardas jau girdisi už garažų. Man tai patinka.'],
    },
    tips: ['Kas daug kartų iš eilės dengiasi – tam skydas silpsta. Spausk tada.', 'Geležinis kietas žandikauliu – kritiniai jo taip neima. Ilga kova.', 'Gydytis du kartus iš eilės – pusė naudos. Išmok pertraukti.'],
    quests: [
      { id: 'kazys-1', name: 'Pirmas kraujas', text: 'Parodyk, kad moki kumščiuotis – įveik Kiemo Šunėką.', kind: 'beat:sunekas', target: 1, reward: { cash: 40, rep: 10, trust: 2 } },
      { id: 'kazys-2', name: 'Petras per daug kalba', text: 'Laiptinės Petras pasakoja, kad tave sutraiškys. Užčiaupk jį.', kind: 'beat:petras', target: 1, reward: { cash: 90, rep: 25, trust: 2 } },
      { id: 'kazys-3', name: 'Kiemo vardas', text: 'Laimėk 5 kovas – kiemas turi tave įsiminti.', kind: 'win_fight', target: 5, reward: { cash: 150, rep: 40, trust: 2 } },
    ] }),
  N({ id: 'elijus', location: 'lombardas', icon: '🧐', name: 'Lombardininkas Elijus', role: 'supirkėjas',
    perk: { type: 'shop', target: 'lombardas', value: 0.1, text: '-10% įrangos kainos Lombarde' },
    lines: {
      default: ['Viskas turi kainą. Ypač tai, ko tau labiausiai reikia.', 'Neklausiu, iš kur. Klausiu – kiek.', 'Kastetas ar lazda? Abu parduoda save patys.'],
      broke: ['Be pinigų čia tik žiūri. Žiūrėti – nemokamai.'],
      rich: ['O, kokia piniginė. Pažiūrėk į striukes – jos gelbsti gyvybes.'],
      heatHigh: ['Tu man atsivedi policiją. Grįžk, kai atvėsi.'],
    },
    tips: ['Šarvai mažina kiekvieną smūgį. Prieš bosą DEF verta daugiau už STR.', 'Juodoji rinka išardo seną įrangą į Scrap. Neišmesk.'],
    quests: [
      { id: 'elijus-1', name: 'Metalo laužas', text: 'Atnešk 3 Scrap – turiu klientą.', kind: 'deliver', target: 1, deliver: { scrap: 3 }, reward: { cash: 90, rep: 10, trust: 2 } },
      { id: 'elijus-2', name: 'Rimtas klientas', text: 'Uždirbk $400 – tada kalbėsimės kaip partneriai.', kind: 'earn', target: 400, reward: { cash: 120, rep: 20, trust: 2 } },
    ] }),
  N({ id: 'ruta', location: 'nelegali-klinika', icon: '👩‍⚕️', name: 'Daktarė Rūta', role: 'gydytoja be licencijos',
    perk: { type: 'clinic', value: 0.2, text: '-20% gydymo kainos klinikoje' },
    lines: {
      default: ['Atsisėsk. Nesiskųsk. Nemokėsi – nesiūsiu.', 'Siūlės kaip ant futbolo kamuolio. Gražu.', 'Vėl tu. Bent jau nuspėjamas.'],
      hpLow: ['Dieve. Gulkis. Dabar pat.'],
      jailFresh: ['Iš areštinės? Ten gydo tik aspirinu. Ateik.'],
      friend: ['Tau – kaip savam. Bet tik tau.'],
    },
    tips: ['HP pats atsistato po 1% kas 2 min., bet kovai reikia bent ketvirčio.', 'Velvet serijoje ir apiplėšimo metu aš nedirbu – ateik prieš tai.', 'Heat virš 40% – kainos +25%. Policija stebi ir mano duris.'],
    quests: [
      { id: 'ruta-1', name: 'Išmok dengtis', text: 'Sublokuok 5 smūgius skydu. Man mažiau darbo.', kind: 'block', target: 5, reward: { cash: 60, rep: 10, trust: 2 } },
      { id: 'ruta-2', name: 'Vaistų siunta', text: 'Sumokėk $100 už siuntą iš uosto – atsilyginsiu.', kind: 'deliver', target: 1, deliver: { cash: 100 }, reward: { rep: 20, trust: 2, heat: -10 } },
    ] }),
  N({ id: 'ziogas', location: 'kiosku-taskas', icon: '🦗', name: 'Žiogas', role: 'gatvės fikseris',
    perk: { type: 'hustle', target: 'kiosku-taskas', value: 0.05, text: '+5% sukimų sėkmė Kioskų taške' },
    lines: {
      default: ['Ša. Ne čia. Ten, už kiosko.', 'Telefonai, cigaretės – smulkmė. Aš galvoju apie degalinę.', 'Kas daug klausia – mažai uždirba.'],
      heatHigh: ['Tu degi. Visa stotelė mato. Nusiramink kelioms valandoms.'],
      broke: ['Tuščios kišenės? Turiu darbelį. Rizikingą, bet greitą.'],
      friend: ['Tau duodu geriausius taškus. Nepamiršk, kas tau padėjo.'],
    },
    tips: ['Heat 40%+ – sukimų sėkmė -10 p.p. Palauk arba plauk per barą.', 'Degalinei kaukės būtinos, bet žvalgyba duoda daugiausiai.', 'Nepavykus sukimui gali nuvežti į areštinę. Kuo karščiau, tuo dažniau.'],
    quests: [
      { id: 'ziogas-1', name: 'Trys taškai', text: 'Sėkmingai atlik 3 sukimus.', kind: 'hustle_success', target: 3, reward: { cash: 80, rep: 15, trust: 2 } },
      { id: 'ziogas-2', name: 'Didelis žaidimas', text: 'Įvykdyk apiplėšimą. Degalinė laukia.', kind: 'heist', target: 1, reward: { cash: 150, rep: 30, trust: 2 } },
    ] }),

  // ── Tier 2: Dokai ir Sandėliai ──
  N({ id: 'lola', location: 'klubas-rudys', icon: '💋', name: 'Bukmekerė Lola', role: 'priima statymus',
    lines: {
      default: ['Koeficientai nemeluoja. Žmonės – taip.', 'Statai ant savęs? Drąsu. Ar kvaila.', 'Krovikas šiandien piktas. Gera diena statymams.'],
      rich: ['Su tokiais pinigais aš statyčiau. Ant tavęs – galbūt.'],
      broke: ['Be statymo – be malonumo.'],
    },
    tips: ['Lapė greita – ji smogs pirma. Turėk HP rezervą.', 'Konteinerių Broliui spygliai – kiekvienas tavo smūgis jam kainuoja ir tau.', 'Kapitonas pats save tvarsto. Nesitęsk – spausk, kai jis gydosi.'],
    quests: [
      { id: 'lola-1', name: 'Rūdžių debiutas', text: 'Laimėk 3 kovas.', kind: 'win_fight', target: 3, reward: { cash: 200, rep: 30, trust: 2 } },
      { id: 'lola-2', name: 'Spygliuota problema', text: 'Konteinerių Brolis per ilgai neturi pralaimėjimų. Pakeisk tai.', kind: 'beat:brolis', target: 1, reward: { cash: 350, rep: 50, trust: 2 } },
    ] }),
  N({ id: 'ramunas', location: 'chop-shop', icon: '🔧', name: 'Mechanikas Ramūnas', role: 'garažo šeimininkas',
    perk: { type: 'hustle', target: 'chop-shop', value: 0.05, text: '+5% sukimų sėkmė Chop-Shop garaže' },
    lines: {
      default: ['Atvažiuoja „Audi“, išvažiuoja dėžės. Magija.', 'Nekišk pirštų – čia viskas karšta.', 'Grąžtą seifui sukonstruočiau. Jei atneši metalo.'],
      heatHigh: ['Mano garažas – ne tavo slėptuvė. Lauk.'],
      friend: ['Sandėlio sargų pamainas žinau minutės tikslumu.'],
    },
    tips: ['Katalizatoriai duoda Scrap – o Scrap reikia grąžtui ir modams.', 'Sandėlio seifui papirktas sargas = viena kova mažiau.'],
    quests: [
      { id: 'ramunas-1', name: 'Detalės', text: 'Surink 10 Scrap.', kind: 'scrap', target: 10, reward: { cash: 250, rep: 30, trust: 2 } },
      { id: 'ramunas-2', name: 'Sandėlio darbas', text: 'Įvykdyk apiplėšimą.', kind: 'heist', target: 1, reward: { cash: 400, rep: 60, trust: 2 } },
    ] }),
  N({ id: 'sesiapirstis', location: 'juodoji-rinka', icon: '🕶', name: 'Šešiapirštis', role: 'juodosios rinkos prekeivis',
    perk: { type: 'shop', target: 'juodoji-rinka', value: 0.1, text: '-10% įrangos kainos Juodojoje rinkoje' },
    lines: {
      default: ['Nežiūrėk į rankas. Žiūrėk į prekę.', 'Adrenalinas, skausmo malšikliai, peiliai. Ko geidžia širdis?', 'Senų daiktų nemėtau. Išardau.'],
      rich: ['Turiu kai ką ypatingo. Ne visiems rodau.'],
      heatHigh: ['Šiandien prekyba užsidarė. Tau – tikrai.'],
    },
    tips: ['Consumable kovoje neužima ėjimo – bet tik vienas per ėjimą.', 'Adrenalinas prieš boso paskutinį trečdalį – geriausia investicija.'],
    quests: [
      { id: 'sesiapirstis-1', name: 'Žaliava', text: 'Atnešk 15 Scrap.', kind: 'deliver', target: 1, deliver: { scrap: 15 }, reward: { cash: 400, rep: 30, trust: 2 } },
      { id: 'sesiapirstis-2', name: 'Apyvarta', text: 'Uždirbk $1500.', kind: 'earn', target: 1500, reward: { cash: 300, rep: 50, trust: 2 } },
    ] }),
  N({ id: 'algis', location: 'bokso-sale', icon: '🥊', name: 'Treneris Algis', role: 'senas boksininkas',
    perk: { type: 'train', value: 0.15, text: '-15% treniruočių kaina' },
    lines: {
      default: ['Kojos. Visada kojos. Kumščiai – paskui.', 'Prakaitas pigesnis už kraują.', 'Kas netreniruoja – tas tvarstosi.'],
      hpLow: ['Su tokiu veidu į ringą? Pirma sugyk.'],
      friend: ['Tu man primeni mane. Jaunesnį. Kvailesnį.'],
    },
    tips: ['VIT – daugiau HP ir lėtesnis pralaimėjimas. Bosams pravers.', 'AGI didina kritinio smūgio šansą ir pirmumą ėjime.', 'Kiekviena treniruotė brangsta ~15%. Lygių taškai – nemokami.'],
    quests: [
      { id: 'algis-1', name: 'Pradžia', text: 'Pasitreniruok 2 kartus.', kind: 'train', target: 2, reward: { cash: 150, rep: 20, trust: 2 } },
      { id: 'algis-2', name: 'Gynybos pamoka', text: 'Sublokuok 10 smūgių skydu.', kind: 'block', target: 10, reward: { cash: 250, rep: 40, trust: 2 } },
    ] }),

  // ── Tier 3: Naktinis Centras ──
  N({ id: 'vivienne', location: 'velvet', icon: '🎤', name: 'Konferansjė Vivienne', role: 'Velvet balsas',
    lines: {
      default: ['Ponai ir ponios… ir tu.', 'Velvet nemyli silpnų. Bet myli kraują.', 'Trys kovos. Viena naktis. Jokių daktarų.'],
      hpLow: ['Mieloji, su tokiu HP į seriją neisi. Nebent nori būti šou dalimi.'],
      friend: ['Publika šaukia tavo vardą. Aš irgi.'],
    },
    tips: ['Serijoje tarp kovų gauni tik +30% HP – pirmas priešas turi būti greitas.', 'Kobra kraujuoja. Ilga kova jai naudinga.'],
    quests: [
      { id: 'vivienne-1', name: 'Pro duris', text: 'Įveik Velvet Apsaugininką.', kind: 'beat:velvet-apsauga', target: 1, reward: { cash: 400, rep: 60, trust: 2 } },
      { id: 'vivienne-2', name: 'Daktaro diagnozė', text: 'Įveik Kumščių Daktarą.', kind: 'beat:daktaras', target: 1, reward: { cash: 700, rep: 100, trust: 2 } },
    ] }),
  N({ id: 'greta', location: 'klubo-baras', icon: '🍸', name: 'Barmenė Greta', role: 'žino visas paslaptis',
    perk: { type: 'heist', target: 'velvet-kasa', value: 0.05, text: '+5% patikrinimams apiplėšime „Velvet kasa“' },
    lines: {
      default: ['Ką pilti? Ir – ką girdėjai?', 'Kasa kas penktadienį pilna. Bet aš to nesakiau.', 'Apsaugininkai geria nemokamai. Todėl lėti.'],
      heatHigh: ['Tu degi kaip neonas. Sėsk į kampą ir tylėk.'],
      friend: ['Tarnybinės durys atsidaro iš vidaus. Jei kas nors jas atidaro.'],
    },
    tips: ['Baro nuosavybė leidžia plauti Heat – kiekvienas plovimas mažina karštį.', 'Velvet kasai EMP būtinas. Volteris jį surinks iš Scrap.'],
    quests: [
      { id: 'greta-1', name: 'Švarus vardas', text: 'Įvykdyk 2 kontraktus Apsaugos biure – reikia švarios legendos.', kind: 'contract', target: 2, reward: { cash: 500, rep: 60, trust: 2 } },
      { id: 'greta-2', name: 'Penktadienio kasa', text: 'Įvykdyk apiplėšimą.', kind: 'heist', target: 1, reward: { cash: 800, rep: 100, trust: 2 } },
    ] }),
  N({ id: 'volteris', location: 'modu-dirbtuves', icon: '⚡', name: 'Volteris', role: 'elektronikos meistras',
    lines: {
      default: ['Viskas, kas turi laidą, gali būti ginklu.', 'Tavo kastetas? Primityvu. Bet pataisoma.', 'Ozono kvapas – sėkmės kvapas.'],
      broke: ['Scrap arba pinigai. Geriau – abu.'],
      friend: ['Tau padarysiu EMP su garantija. Trijų minučių.'],
    },
    tips: ['Modai didina WeaponBonus be lygio – Scrap čia vertingesnis už pinigus.', 'Kuo aukštesnis modas, tuo daugiau Scrap gausi išardęs.'],
    quests: [
      { id: 'volteris-1', name: 'Laidai ir lustai', text: 'Surink 25 Scrap.', kind: 'scrap', target: 25, reward: { cash: 600, rep: 60, trust: 2 } },
      { id: 'volteris-2', name: 'Prototipas', text: 'Atnešk 20 Scrap eksperimentui.', kind: 'deliver', target: 1, deliver: { scrap: 20 }, reward: { cash: 1200, rep: 80, trust: 2 } },
    ] }),
  N({ id: 'stasys', location: 'apsaugos-biuras', icon: '🎖', name: 'Majoras Stasys', role: 'buvęs policininkas',
    lines: {
      default: ['Legalus darbas – nuobodus. Bet niekas nebeldžia į duris.', 'Pasirašyk čia. Ir čia. Ir nesakyk, kuo vardu.', 'Kontraktai – švarūs. Beveik.'],
      heatHigh: ['Su tokiu Heat aš tavęs net nematau. Išeik.'],
      jailFresh: ['Girdėjau, buvai pas mano buvusius kolegas. Nekartok.'],
      friend: ['Kai kurie protokolai pasimeta. Ypač draugų.'],
    },
    tips: ['Legalūs kontraktai mažina Heat – tai ir uždarbis, ir priedanga.', 'Heat 70%+ uždaro ir mano biurą, ir Lombardą.'],
    quests: [
      { id: 'stasys-1', name: 'Švari biografija', text: 'Įvykdyk 3 kontraktus.', kind: 'contract', target: 3, reward: { cash: 600, rep: 60, trust: 2 } },
      { id: 'stasys-2', name: 'Labdara fondui', text: 'Paaukok $1000 „policijos veteranų fondui“. Protokolai pasimes.', kind: 'deliver', target: 1, deliver: { cash: 1000 }, reward: { rep: 80, trust: 2, heat: -30 } },
    ] }),

  // ── Tier 4: Sindikato Bokštas ──
  N({ id: 'dzdz', location: 'cempionu-arena', icon: '🎩', name: 'Promouteris Dž. Dž.', role: 'Čempionų arenos šeimininkas',
    lines: {
      default: ['Bilietai išparduoti. Tavo veidas – ant plakatų. Nesuvilk.', 'Karalius nemėgsta laukti. Bet mėgsta laimėti.', 'Čia nėra antrų vietų. Yra tik ligoninė.'],
      friend: ['Su tavim uždirbu daugiau nei su Karaliumi. Tik tarp mūsų.'],
    },
    tips: ['Karalius turi viską: gydosi, spygliai, paskutinis atsikvėpimas. Ilga kova – jo kova.', 'Egzekutorius kraujuoja ir dygsta – geriau puolimas trumpais pliūpsniais.'],
    quests: [
      { id: 'dzdz-1', name: 'Plakato veidas', text: 'Laimėk 5 kovas.', kind: 'win_fight', target: 5, reward: { cash: 1500, rep: 100, trust: 2 } },
      { id: 'dzdz-2', name: 'Egzekucija', text: 'Įveik Sindikato Egzekutorių.', kind: 'beat:egzekutorius', target: 1, reward: { cash: 2500, rep: 150, trust: 2 } },
    ] }),
  N({ id: 'vaitkus', location: 'tarybos-kambarys', icon: '🏛', name: 'Patarėjas Vaitkus', role: 'tarybos pilkasis kardinolas',
    perk: { type: 'heist', target: 'furgonas', value: 0.05, text: '+5% patikrinimams apiplėšime „Banko furgonas“' },
    lines: {
      default: ['Miestas – tai sutartys. Kai kurios – parašytos.', 'Tenderiai laimimi ne aukcione, o vakarienėje.', 'Inkasatorių maršrutai keičiasi kas savaitę. Beveik.'],
      rich: ['Matau, kad supranti, kaip veikia miestas.'],
      friend: ['Ketvirtadienio maršrutas – per pramonės rajoną. Atsitiktinai žinau.'],
    },
    tips: ['Kyšis Tarybai numuša Heat greičiau nei bet kas kitas.', 'Furgonui snaiperis praleidžia sunkiausią kovą – brangu, bet verta.'],
    quests: [
      { id: 'vaitkus-1', name: 'Rinkimų kasa', text: 'Uždirbk $5000.', kind: 'earn', target: 5000, reward: { cash: 2000, rep: 120, trust: 2 } },
      { id: 'vaitkus-2', name: 'Inkasatorių problema', text: 'Įvykdyk apiplėšimą.', kind: 'heist', target: 1, reward: { cash: 3000, rep: 200, trust: 2 } },
    ] }),
  N({ id: 'inga', location: 'nuosava-arena', icon: '📈', name: 'Vadybininkė Inga', role: 'tvarko tavo verslą',
    lines: {
      default: ['Skaičiai geri. Galėtų būti geresni.', 'Arena uždirba ir tau miegant. Bet ne tau besėdint areštinėje.', 'Renovacija – investicija, ne išlaidos.'],
      broke: ['Tavo sąskaita mane gąsdina.'],
      friend: ['Su tavim smagu dirbti. Kol moki laiku.'],
    },
    tips: ['Arenos pajamos kaupiasi kas valandą – neužmiršk atsiimti.', 'Aukštesnis arenos lygis – daugiau $/val., bet ir brangesnis.'],
    quests: [
      { id: 'inga-1', name: 'Reklama', text: 'Laimėk 3 kovas – žiūrovai mėgsta nugalėtojus.', kind: 'win_fight', target: 3, reward: { cash: 1500, rep: 80, trust: 2 } },
      { id: 'inga-2', name: 'Renovacija', text: 'Investuok $3000 į tribūnas.', kind: 'deliver', target: 1, deliver: { cash: 3000 }, reward: { rep: 250, trust: 2 } },
    ] }),
  N({ id: 'klemensas', location: 'seselinis-bankas', icon: '🎩', name: 'Bankininkas Klemensas', role: 'šešėlinių sąskaitų valdytojas',
    lines: {
      default: ['Pinigai neturi kvapo. Bet turi istoriją. Mes ją ištriname.', 'Indėliai saugūs. Nuo policijos – tikrai.', 'Palūkanos? Saugumas – jūsų palūkanos.'],
      rich: ['Su tokia suma rekomenduoju indėlį. Reidai – nemalonūs.'],
      heatHigh: ['Heat aukštas? Tuo labiau – pinigus į banką.'],
    },
    tips: ['Reidas atima 30% grynųjų, bet bankas nepaliečiamas.', 'Prieš rizikingą apiplėšimą – pinigus į banką.'],
    quests: [
      { id: 'klemensas-1', name: 'Apyvarta', text: 'Uždirbk $8000.', kind: 'earn', target: 8000, reward: { cash: 2500, rep: 150, trust: 2 } },
      { id: 'klemensas-2', name: 'Patikimas klientas', text: 'Pervesk $5000 „administravimo mokesčio“.', kind: 'deliver', target: 1, deliver: { cash: 5000 }, reward: { rep: 350, trust: 3 } },
    ] }),
];

export const getNpc = (id) => NPCS.find((n) => n.id === id);
export const npcAt = (locationId) => NPCS.find((n) => n.location === locationId) ?? null;
