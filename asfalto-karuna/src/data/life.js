// Kasdienybė: poilsis (AP/HP), legalios darbo vietos su karjera, labdara.
// Vardas (viešas įvaizdis) – kaip tave mato miestas. Šešėlis (crime) – ką darai iš tikrųjų.

// ── Poilsis: AP ir HP atstatymas ne klinikoje ──
// limit – kartų per dieną; tierMult – kaina dauginama iš Tier; hpPct – % MaxHP; sleepMin – užblokuoja veiksmus
export const RECOVERY = [
  { id: 'miegas', icon: '🛏', name: 'Pamiegoti guolyje', sub: 'Užmiegi 20 min. – nieko negali daryti, bet atsibundi pailsėjęs.',
    cost: {}, ap: 8, hpPct: 0.5, sleepMin: 20, cooldownH: 3 },
  { id: 'kebabas', icon: '🌯', name: 'Kebabas su viskuo', sub: 'Riebu, bet stato ant kojų.', cost: { cash: 20 }, tierMult: true, ap: 2, hpPct: 0.2, limit: 3 },
  { id: 'energetikas', icon: '⚡', name: 'Energinis gėrimas', sub: 'Širdis plaka, akys plačios.', cost: { cash: 35 }, tierMult: true, ap: 5, hpPct: 0, limit: 2 },
  { id: 'pirtis', icon: '🧖', name: 'Pirtis ir masažas', sub: 'Legalu, brangu, veiksminga. Žmonės mato – gerai atrodai.', cost: { cash: 120 }, tierMult: true, ap: 4, hpPct: 0.6, limit: 1, vardas: 2, minTier: 2 },
];

// ── Legalios darbo vietos (po 2 kiekviename rajone) ──
// ranks: [pavadinimas, pamainų nuo, atlyginimo daugiklis]
const RANKS = (a, b, c) => [[a, 0, 1], [b, 10, 1.25], [c, 25, 1.5]];
export const WORKPLACES = [
  { id: 'picerija', district: 't1', icon: '🍕', name: 'Picerija „Kampas“', blurb: 'Pica per 30 min. arba nemokamai.',
    ap: 3, pay: 25, vardas: 3, heat: -2, ranks: RANKS('Kurjeris', 'Vyr. kurjeris', 'Pamainos vadovas') },
  { id: 'prieglauda', district: 't1', icon: '🐕', name: 'Gyvūnų prieglauda', blurb: 'Savanorystė. Pinigų mažai, bet visi tave mato.',
    ap: 2, pay: 5, vardas: 7, heat: -3, ranks: RANKS('Savanoris', 'Globėjas', 'Prieglaudos veidas') },
  { id: 'uosto-krova', district: 't2', icon: '⚓', name: 'Uosto krovos terminalas', blurb: 'Sunku, bet sąžininga.',
    ap: 4, pay: 90, vardas: 4, heat: -2, ranks: RANKS('Krovikas', 'Krano operatorius', 'Brigadininkas') },
  { id: 'jaunimo-sale', district: 't2', icon: '🥋', name: 'Jaunimo sporto klubas', blurb: 'Treniruoji kiemo vaikus, kad nepasuktų tavo keliu.',
    ap: 3, pay: 50, vardas: 9, heat: -3, req: { vardas: 30 }, ranks: RANKS('Treneris padėjėjas', 'Treneris', 'Klubo vadovas') },
  { id: 'restoranas', district: 't3', icon: '🍽', name: 'Restoranas „Neonas“', blurb: 'Elitas vakarieniauja, tu tvarkai salę.',
    ap: 4, pay: 220, vardas: 5, heat: -2, ranks: RANKS('Administratorius', 'Salės vadovas', 'Restorano direktorius') },
  { id: 'labdaros-fondas', district: 't3', icon: '🎗', name: 'Labdaros fondas „Šviesa“', blurb: 'Vakarėliai, aukcionai, nuotraukos laikraščiuose.',
    ap: 3, pay: 120, vardas: 14, heat: -4, req: { vardas: 100 }, ranks: RANKS('Koordinatorius', 'Projektų vadovas', 'Fondo direktorius') },
  { id: 'konsultacijos', district: 't4', icon: '💼', name: 'Konsultacijų biuras', blurb: 'Verslas, kuriame niekas neklausia, iš kur tavo patirtis.',
    ap: 5, pay: 650, vardas: 6, heat: -2, req: { vardas: 150 }, ranks: RANKS('Konsultantas', 'Partneris', 'Valdybos narys') },
  { id: 'miesto-taryba', district: 't4', icon: '🏛', name: 'Miesto taryba (viešoji)', blurb: 'Posėdžiai, juostelių kirpimas, rankų paspaudimai.',
    ap: 4, pay: 350, vardas: 20, heat: -5, req: { vardas: 300 }, ranks: RANKS('Patarėjo padėjėjas', 'Tarybos narys', 'Vicemeras') },
];

// ── Labdara: viešas įvaizdis už pinigus (1 kartą per dieną) ──
export const CHARITY = { cash: (tier) => 100 * tier, vardas: 12, limit: 1 };

// ── Šešėlio (crime) lygiai ──
export const SHADOW_LEVELS = [
  { min: 0, name: 'Švarus', text: 'Niekas nieko neįtaria.' },
  { min: 50, name: 'Gandai', text: 'Kieme šnabždasi, bet įrodymų nėra.' },
  { min: 150, name: 'Šešėlis', text: 'Policija turi aplanką. Jei Vardas per silpnas – gali atsiskleisti.' },
  { min: 300, name: 'Gatvės legenda', text: 'Visi žino, bet bijo pasakyti. Kol kas.' },
];

export const getWorkplace = (id) => WORKPLACES.find((w) => w.id === id);
export const getRecovery = (id) => RECOVERY.find((r) => r.id === id);
