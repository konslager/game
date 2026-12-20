// Įranga (weapon → WeaponBonus prie žalos; armor → +DEF) ir kovos consumable.
// shop: kur parduodama. upgrade (Modų dirbtuvės): bonusas × (1 + 0.25·lvl), max +5.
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

export const UPGRADE = { maxLevel: 5, perLevel: 0.25, scrapCost: (tier, lvl) => 5 * tier * (lvl + 1) };
export const itemBonus = (gear, lvl = 0) => Math.round(gear.bonus * (1 + UPGRADE.perLevel * lvl));
export const sellPrice = (gear, lvl = 0) => Math.round(gear.price * 0.4 * (1 + 0.15 * lvl));
export const scrapValue = (gear, lvl = 0) => gear.tier * 4 + lvl * 3;

export const getGear = (id) => GEAR.find((g) => g.id === id);
export const getConsumable = (id) => CONSUMABLES.find((c) => c.id === id);
