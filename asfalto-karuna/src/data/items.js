// Įranga (weapon → WeaponBonus prie žalos; armor → +DEF) ir kovos consumable.
// shop: kur parduodama. Gerinimas, kokybė ir išardymas – žr. UPGRADE / QUALITY / scrapValue.
export const GEAR = [
  { id: 'kastetas', name: 'Kastetas', slot: 'weapon', tier: 1, bonus: 3, price: 120, shop: 'lombardas' },
  { id: 'beisbolo-lazda', name: 'Beisbolo lazda', slot: 'weapon', tier: 1, bonus: 6, price: 350, shop: 'lombardas' },
  { id: 'odine-striuke', name: 'Odinė striukė', slot: 'armor', tier: 1, bonus: 3, price: 150, shop: 'lombardas' },
  { id: 'kevlaro-liemene', name: 'Kevlaro liemenė', slot: 'armor', tier: 1, bonus: 6, price: 450, shop: 'lombardas' },
  { id: 'grandine', name: 'Grandinė', slot: 'weapon', tier: 2, bonus: 10, price: 1200, shop: 'juodoji-rinka' },
  { id: 'taktine-liemene', name: 'Taktinė liemenė', slot: 'armor', tier: 2, bonus: 10, price: 1300, shop: 'juodoji-rinka' },
  { id: 'teleskopine', name: 'Teleskopinė lazda', slot: 'weapon', tier: 3, bonus: 15, price: 3000, shop: 'juodoji-rinka' },
  { id: 'keramika', name: 'Keramikos plokštės', slot: 'armor', tier: 3, bonus: 15, price: 3200, shop: 'juodoji-rinka' },
  { id: 'karunos-kastetai', name: 'Karūnos kastetai', slot: 'weapon', tier: 4, bonus: 22, price: 8000, shop: 'juodoji-rinka' },
  { id: 'seselio-sarvai', name: 'Šešėlio šarvai', slot: 'armor', tier: 4, bonus: 22, price: 8500, shop: 'juodoji-rinka' },
];

export const CONSUMABLES = [
  { id: 'tvarstis', name: 'Tvarstis', price: 60, desc: '+35 HP kovoje', use: [{ op: 'heal', amount: 35 }] },
  { id: 'energetinis', name: 'Energetinis', price: 50, desc: '+40 ištvermės', use: [{ op: 'stamina', amount: 40 }] },
  { id: 'adrenalinas', name: 'Adrenalinas', price: 120, desc: '+30% žalos 3 ėj.', use: [{ op: 'effect', id: 'adrenaline', turns: 3 }] },
  { id: 'nuskausminamieji', name: 'Nuskausminamieji', price: 150, desc: '-20% žalos 3 ėj., nuima kraujavimą', use: [{ op: 'effect', id: 'painkiller', turns: 3 }, { op: 'cleanse', id: 'bleed' }] },
];

// Kokybė (iškrenta iš kovų/apiplėšimų; parduotuvėse – tik įprasta): bonuso daugiklis
export const QUALITY = [
  { id: 0, name: 'įprasta', mark: '', mult: 1, color: 'var(--mute, #9aa4b2)' },
  { id: 1, name: 'gera', mark: '✦', mult: 1.05, color: '#5fbf6f' },
  { id: 2, name: 'reta', mark: '✦✦', mult: 1.12, color: '#4f9fe0' },
  { id: 3, name: 'legendinė', mark: '✦✦✦', mult: 1.2, color: '#e0a83a' },
];
export const qualityOf = (q = 0) => QUALITY[Math.max(0, Math.min(3, q))];

// Gerinimas: +1…+5 – darbastalis inventoriuje (bet kur), +6…+10 – tik Modų dirbtuvėse.
// +1…+5 duoda po +25% bonuso, +6…+10 – po +10%. Nuo +4 gali nepavykti; nuo +6 nepavykus lygis krenta -1.
export const UPGRADE = {
  maxLevel: 10, benchMax: 5, perLevel: 0.25, perLevelHigh: 0.1,
  scrapCost: (tier, lvl) => 5 * tier * (lvl + 1),
  cashCost: (tier, lvl) => 20 * tier * (lvl + 1),
  chance: (lvl) => [1, 1, 1, 0.85, 0.7, 0.65, 0.55, 0.45, 0.35, 0.25][lvl] ?? 0,
  downgradeFrom: 5,                 // tobulinant iš +5 ir aukščiau nesėkmė numuša lygį
};
export const itemBonus = (gear, lvl = 0, q = 0) =>
  Math.round(gear.bonus * (1 + UPGRADE.perLevel * Math.min(lvl, 5) + UPGRADE.perLevelHigh * Math.max(0, lvl - 5)) * qualityOf(q).mult);
export const sellPrice = (gear, lvl = 0, q = 0) => Math.round(gear.price * 0.4 * (1 + 0.15 * lvl) * qualityOf(q).mult);
// Išardžius grįžta dalis įdėto Scrap: bazė + 40% gerinimams išleisto Scrap + kokybės premija
export const scrapValue = (gear, lvl = 0, q = 0) => {
  let invested = 0;
  for (let l = 0; l < lvl; l++) invested += UPGRADE.scrapCost(gear.tier, l);
  return gear.tier * 4 + Math.floor(invested * 0.4) + q * gear.tier * 3;
};

// Iškritimas (loot): tikimybė pagal šaltinį; kokybės svoriai
export const DROPS = {
  chance: { fight: 0.12, boss: 1, heist: 0.6, territory: 0.3 },
  quality: [0.6, 0.28, 0.1, 0.02],
  bossMinQuality: 1,
};
export const invCapacity = (tier) => 8 + 4 * tier;

export const getGear = (id) => GEAR.find((g) => g.id === id);
export const getConsumable = (id) => CONSUMABLES.find((c) => c.id === id);
