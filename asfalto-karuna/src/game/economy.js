// ─── Ekonomikos, Heat ir progresijos taisyklės ─────────────────────────────
export const START = { str: 10, def: 5, agi: 5, vit: 5, cash: 150, ap: 20 };

export const AP_MAX = 20;
export const AP_REGEN_MS = 3 * 60_000;     // +1 AP / 3 min
export const HEAT_DECAY_MS = 3 * 60_000;   // -1% Heat / 3 min
export const HP_REGEN_MS = 2 * 60_000;     // +1% MaxHP / 2 min
export const MIN_FIGHT_HP = 0.25;          // kovai reikia ≥25% HP

export const maxHp = (vit) => 60 + vit * 10;

// ── Lygiai ──
// XP ≠ Rep: XP kelia lygį (statų taškai), Rep – reputacija (rangas, rajonų atrakinimas).
// Sąmoningai lėta: 2 taškai per lygį; statų sumos atitinka balanso build'us
// (T2 įėjimas ~5 lvl, T3 ~10, T4 ~15), tad priešai nesusilpnėja.
export const XP_PER_REP = 2;            // kovų / sukimų / misijų XP = Rep × 2
export const LOSS_XP_SHARE = 0.2;       // pralaimėjus – 20% XP
export const STAT_POINTS_PER_LEVEL = 2;
export const MAX_LEVEL = 30;
export const xpToNext = (level) => Math.round(60 * level ** 1.5);

// ── Heat lygiai ──
export const HEAT_LEVELS = [
  { min: 0, max: 39, id: 'normal', name: 'Ramu', rules: [] },
  { min: 40, max: 69, id: 'warm', name: 'Šilta', rules: ['-10% sukimų sėkmė', '+25% gydymo kaina'] },
  { min: 70, max: 99, id: 'hot', name: 'Karšta', rules: ['-10% sukimų sėkmė', '+25% gydymo kaina', 'legalios vietovės uždarytos', '20% pasala po sukimo'] },
  { min: 100, max: 100, id: 'raid', name: 'REIDAS', rules: ['-30% grynųjų (ne banke)', 'AP = 0', 'Heat → 25%'] },
];
export const heatLevel = (heat) => HEAT_LEVELS.find((l) => heat >= l.min && heat <= l.max) ?? HEAT_LEVELS[0];
export const heatSuccessPenalty = (heat) => (heat >= 40 ? 0.1 : 0);
export const healPriceMult = (heat) => (heat >= 40 ? 1.25 : 1);
export const legalBlocked = (heat) => heat >= 70;
export const AMBUSH_CHANCE = 0.2;
export const ambushChance = (heat) => (heat >= 70 && heat < 100 ? AMBUSH_CHANCE : 0);
export const RAID = { cashLoss: 0.3, heatAfter: 25 };

// ── Areštai: nepavykus nelegaliam sukimui ──
export const arrestChance = (heat) => Math.min(0.6, 0.1 + heat / 200);   // 10% + Heat/2 (maks. 60%)
export const JAIL = { minutes: (tier) => 5 * tier, heatDrop: 20 };      // T1 5 min … T4 20 min, Heat -20
export const bailCost = (tier, heat) => 100 * tier + 5 * heat;

// Planuoti apiplėšimai
export const HEIST = {
  agiBonus: 0.005,                                             // +0.5% patikrinimui už AGI tašką
  alarmHeat: 10,                                               // atsikovojus nuo signalizacijos ekipažo
  arrestChance: (heat) => Math.min(0.8, 0.4 + heat / 200),     // nepavykus: 40% + Heat/2 (maks. 80%)
};
/** Apiplėšimo patikrinimo tikimybė: bazė + pasiruošimas + AGI − Heat bauda. */
export function heistCheckChance(base, prepBonus, player) {
  const p = base + prepBonus + player.agi * HEIST.agiBonus - heatSuccessPenalty(player.heat);
  return Math.max(0.05, Math.min(0.95, p));
}

/** Sukimo sėkmės tikimybė, kurią žaidėjas mato PRIEŠ spausdamas. */
export function successChance(activity, player) {
  let p = activity.baseSuccess + player.agi * 0.005;
  if (!activity.legal) p -= heatSuccessPenalty(player.heat);
  return Math.max(0.05, Math.min(0.95, p));
}

// ── Klinika ──
export const clinicPartial = (heat) => ({ hp: 40, cash: Math.round(30 * healPriceMult(heat)) });
export const clinicFull = (missing, heat) => Math.round((15 + missing * 0.8) * healPriceMult(heat));

// ── Bokso salė ──
export const TRAIN_STATS = { str: 'STR (jėga)', def: 'DEF (gynyba)', agi: 'AGI (vikrumas)', vit: 'VIT (gyvybė)' };
export const trainCost = (trains) => ({ ap: 3, cash: Math.round(60 * 1.15 ** trains) });

// ── Klubo baras / Taryba / Nuosava arena / Bankas ──
export const BAR = { price: 2500, coverHeat: 25, coverCash: 300, coverAp: 3 };
export const bribeCost = (heat) => ({ cash: Math.max(200, heat * 40), ap: 2 });
export const OWN_ARENA = { maxLevel: 3, price: (lvl) => 10_000 * (lvl + 1), incomePerHour: (lvl) => 250 * lvl, capHours: 24 };
export const BANK = { depositFee: 0.05 };

// ── Arenos ──
export const BET_OPTIONS = [0, 50, 200, 500, 1000];
export const VELVET = { series: 3, healBetween: 0.3, bonus: { cash: 800, rep: 150 } };
export const LOSS_CASH_PENALTY = 0.1;

// ── Rangai pagal reputaciją ──
export const RANKS = [
  { rep: 0, name: 'Naujokas' },
  { rep: 150, name: 'Kiemo vardas' },
  { rep: 400, name: 'Gatvės vilkas' },
  { rep: 900, name: 'Dokų kietas' },
  { rep: 1600, name: 'Nakties elitas' },
  { rep: 2600, name: 'Sindikato narys' },
];
export function rankOf(rep, crowned = false) {
  if (crowned) return 'Asfalto Karūna';
  return [...RANKS].reverse().find((r) => rep >= r.rep).name;
}
