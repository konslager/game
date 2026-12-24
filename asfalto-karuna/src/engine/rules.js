// Kovos balanso konstantos – viena vieta visoms rankenėlėms.
export const COMBAT = Object.freeze({
  maxTurns: 30,
  maxStamina: 100,
  staminaRegen: 10,
  cost: { attack: 10, heavy: 25, shield: 5, heal: 25 },
  // Galingas smūgis: ×1.5 žalos; skydas sulaiko tik 30% įprasto; pertrauktas greitu smūgiu – nepavyksta
  heavyMultiplier: 1.5,
  heavyPierce: 0.7,
  interruptMult: 0,
  staggerMult: 1.25,         // pramuštas skydas: kitą ėjimą gauna +25% žalos
  // Ketinimai (tell): priešas parodo pasiruošimą; tikslumas = bazė + (žaidėjo AGI − priešo AGI) × 1%
  tellHonesty: 0.7,
  tellPerAgi: 0.01,
  tellMin: 0.45,
  tellMax: 0.9,
  // Žala = max(1, (STR * ActionMultiplier + WeaponBonus) - DEF * 0.6) * CritMultiplier
  attackMultiplier: 1.0,
  variance: 0.1,             // ActionMultiplier ritinys ±10%
  defFactor: 0.6,
  critBase: 0.05,
  critPerAgi: 0.01,
  critCap: 0.4,
  critMultiplier: 1.6,
  // Shield: -65% gaunamos žalos; kiekvienas paskesnis Shield iš eilės silpnesnis
  guardReduction: 0.65,
  guardFatiguePerStreak: 0.2,
  guardMinReduction: 0.25,
  guardStaminaRefund: 8,     // jei puolė į skydą – grąžinama ištvermė
  counterBonus: 0.25,        // ...ir kitas smūgis +25%
  // Heal: 25% MaxHP; kiekvienas Heal iš eilės ×0.5
  healRatio: 0.25,
  healConsecutiveMult: 0.5,
  // Anti-stall: nuo šio ėjimo abiem kas ėjimą uždedamas eskalacijos efektas (stack)
  escalation: { fromTurn: 12, effect: 'crowdFury' },
});

export const critChance = (agi) => Math.min(COMBAT.critCap, COMBAT.critBase + COMBAT.critPerAgi * agi);
