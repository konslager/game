// Planuoti apiplėšimai: pasiruošimas (prep) → etapai (patikrinimai ir kovos) → grobis arba areštas.
// prep: { id, name, sub, cost:{ap,cash,scrap}, bonus (+patikrinimų tikimybė), skip (praleidžia etapą pagal indeksą), required }
// stages: { type:'check', name, chance } | { type:'fight', name, enemy }
// Nepavykęs patikrinimas = signalizacija → kova su `alarm` priešu. HP tarp etapų neatsistato.
export const HEISTS = [
  {
    id: 'degaline', location: 'kiosku-taskas', tier: 1, icon: '⛽', name: 'Degalinė prie žiedo',
    blurb: 'Naktinė pamaina, viena kasa, vienas apsaugininkas. Klasika.',
    entryAp: 4, alarm: 'police-1', cooldownH: 3, jailMult: 3,
    reward: { cash: [250, 400], rep: 40 }, heat: { success: 25, fail: 35 },
    prep: [
      { id: 'zvalgyba', name: 'Žvalgyba', sub: 'Išsiaiškini kamerų kampus ir pamainas', cost: { ap: 2 }, bonus: 0.15 },
      { id: 'kaukes', name: 'Kaukės ir pirštinės', sub: 'Be jų – net neik', cost: { cash: 60 }, required: true },
      { id: 'pagalbininkas', name: 'Pagalbininkas prie durų', sub: 'Saugo gatvę ir praneša', cost: { cash: 100 }, bonus: 0.1 },
    ],
    stages: [
      { type: 'check', name: 'Įeiti nepastebėtam', chance: 0.6 },
      { type: 'fight', name: 'Apsaugininkas', enemy: 'guard-1' },
      { type: 'check', name: 'Ištuštinti kasą ir dingti', chance: 0.65 },
    ],
  },
  {
    id: 'sandelis', location: 'chop-shop', tier: 2, icon: '📦', name: 'Sandėlio seifas',
    blurb: 'Dokų sandėlis, kuriame kontrabandininkai laiko grynuosius.',
    entryAp: 5, alarm: 'police-2', cooldownH: 4, jailMult: 3,
    reward: { cash: [1200, 1800], rep: 120 }, heat: { success: 30, fail: 40 },
    prep: [
      { id: 'zvalgyba', name: 'Žvalgyba', sub: 'Sargų maršrutai ir kameros', cost: { ap: 3 }, bonus: 0.15 },
      { id: 'grastas', name: 'Grąžtas seifui', sub: 'Surenkamas iš detalių', cost: { scrap: 8 }, required: true },
      { id: 'papirktas', name: 'Papirktas sargas', sub: 'Sargai „nemato“ – kovos nebus', cost: { cash: 450 }, skip: 1 },
      { id: 'vairuotojas', name: 'Vairuotojas', sub: 'Laukia su užvestu varikliu', cost: { cash: 250 }, bonus: 0.1 },
    ],
    stages: [
      { type: 'check', name: 'Įsibrauti per krovos rampą', chance: 0.55 },
      { type: 'fight', name: 'Sandėlio sargai', enemy: 'guard-2' },
      { type: 'check', name: 'Išgręžti seifą', chance: 0.5 },
      { type: 'check', name: 'Pabėgti iš dokų', chance: 0.6 },
    ],
  },
  {
    id: 'velvet-kasa', location: 'modu-dirbtuves', tier: 3, icon: '💎', name: 'Velvet kasa',
    blurb: 'Klubo „Velvet“ savaitgalio pelnas – dar nespėtas nunešti į banką.',
    entryAp: 6, alarm: 'police-3', cooldownH: 6, jailMult: 3,
    reward: { cash: [4000, 6000], rep: 260 }, heat: { success: 35, fail: 45 },
    prep: [
      { id: 'zvalgyba', name: 'Žvalgyba', sub: 'Svečių sąrašai, apsaugos pamainos', cost: { ap: 3 }, bonus: 0.15 },
      { id: 'emp', name: 'EMP prietaisas', sub: 'Išjungia kameras ir užraktus', cost: { scrap: 20 }, required: true, bonus: 0.1 },
      { id: 'vidinis', name: 'Vidinis žmogus', sub: 'Barmenė įleidžia pro tarnybines duris', cost: { cash: 1200 }, skip: 0 },
      { id: 'kostiumai', name: 'Kostiumai', sub: 'Atrodai kaip VIP svečias', cost: { cash: 500 }, bonus: 0.1 },
    ],
    stages: [
      { type: 'check', name: 'Patekti į tarnybines patalpas', chance: 0.5 },
      { type: 'fight', name: 'Durų apsauga', enemy: 'velvet-apsauga' },
      { type: 'check', name: 'Atidaryti kasą', chance: 0.5 },
      { type: 'fight', name: 'Kobra pastebi', enemy: 'kobra' },
    ],
  },
  {
    id: 'furgonas', location: 'tarybos-kambarys', tier: 4, icon: '🚚', name: 'Banko furgonas',
    blurb: 'Šarvuotas inkasatorių furgonas. Didžiausias grobis mieste.',
    entryAp: 8, alarm: 'police-4', cooldownH: 8, jailMult: 3,
    reward: { cash: [12000, 18000], rep: 500 }, heat: { success: 40, fail: 50 },
    prep: [
      { id: 'zvalgyba', name: 'Žvalgyba', sub: 'Maršrutas, laikai, sustojimai', cost: { ap: 4 }, bonus: 0.15 },
      { id: 'dzipas', name: 'Šarvuotas džipas', sub: 'Užtveria kelią furgonui', cost: { scrap: 40 }, required: true },
      { id: 'daznis', name: 'Policijos dažnis', sub: 'Girdi, kur važiuoja ekipažai', cost: { cash: 1500 }, bonus: 0.15 },
      { id: 'snaiperis', name: 'Snaiperis ant stogo', sub: 'Apsauga išvedama iš rikiuotės – kovos nebus', cost: { cash: 3000 }, skip: 1 },
    ],
    stages: [
      { type: 'check', name: 'Sustabdyti furgoną', chance: 0.5 },
      { type: 'fight', name: 'Inkasatorių apsauga', enemy: 'guard-4' },
      { type: 'check', name: 'Atidaryti seifą', chance: 0.45 },
      { type: 'check', name: 'Dingti iki užtvarų', chance: 0.5 },
    ],
  },
];

export const getHeist = (id) => HEISTS.find((h) => h.id === id);
export const heistsAt = (locationId) => HEISTS.filter((h) => h.location === locationId);
