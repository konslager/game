// Priešai. Visi naudoja tą patį EnemyAISystem – skiriasi tik statai, bruožai (traits) ir AI profilis.
// ai: { aggression, caution, healPriority, randomness }
// tellHonesty – kaip dažnai priešas parodo tikrą ketinimą (bosai blefuoja dažniau)
const E = (o) => ({ agi: 5, weaponBonus: 0, traits: [], boss: false, ...o, ai: { tellHonesty: o.boss ? 0.55 : 0.65, ...o.ai } });

export const ENEMIES = [
  // ── Tier 1: Kiemų narvas ──
  E({ id: 'sunekas', arena: 'kiemu-narvas', tier: 1, name: 'Kiemo Šunėkas', maxHp: 60, weaponBonus: 5, str: 9, def: 2, agi: 4,
      ai: { aggression: 0.85, caution: 0.2, healPriority: 0.2, randomness: 0.35 }, reward: { cash: 35, rep: 12 }, blurb: 'Loja garsiau nei kanda.' }),
  E({ id: 'petras', arena: 'kiemu-narvas', tier: 1, name: 'Laiptinės Petras', maxHp: 90, weaponBonus: 9, str: 11, def: 4,
      ai: { aggression: 0.5, caution: 0.5, healPriority: 0.5, randomness: 0.25 }, reward: { cash: 50, rep: 18 }, blurb: 'Subalansuotas, skaito tavo ėjimus.' }),
  E({ id: 'vytas', arena: 'kiemu-narvas', tier: 1, name: 'Turgaus Vytas', maxHp: 90, weaponBonus: 8, str: 12, def: 5, agi: 3, traits: ['medic'],
      ai: { aggression: 0.35, caution: 0.75, healPriority: 0.7, randomness: 0.2 }, reward: { cash: 65, rep: 24 }, blurb: 'Atsargus, mėgsta tvarstytis.' }),
  E({ id: 'gelezinis', arena: 'kiemu-narvas', tier: 1, name: 'Geležinis', maxHp: 150, weaponBonus: 8, str: 11, def: 8, agi: 6, traits: ['ironJaw'], boss: true,
      ai: { aggression: 0.6, caution: 0.6, healPriority: 0.5, randomness: 0.15 }, reward: { cash: 250, rep: 120 }, blurb: 'RAJONO BOSAS. Įveik – atsivers Dokai.' }),

  // ── Tier 2: Klubas „Rūdys“ (odds – lažybų koeficientas) ──
  E({ id: 'krovikas', arena: 'klubas-rudys', tier: 2, name: 'Doko Krovikas', maxHp: 160, weaponBonus: 13, str: 16, def: 9, traits: ['brawler'], odds: 1.6,
      ai: { aggression: 0.75, caution: 0.35, healPriority: 0.3, randomness: 0.3 }, reward: { cash: 90, rep: 35 }, blurb: 'Kumščiai kaip kabliai.' }),
  E({ id: 'lape', arena: 'klubas-rudys', tier: 2, name: 'Rūdžių Lapė', maxHp: 150, weaponBonus: 11, str: 14, def: 7, agi: 12, traits: ['bleeder'], odds: 1.9,
      ai: { aggression: 0.7, caution: 0.55, healPriority: 0.4, randomness: 0.3 }, reward: { cash: 100, rep: 40 }, blurb: 'Greita, su peiliuku rankovėje.' }),
  E({ id: 'brolis', arena: 'klubas-rudys', tier: 2, name: 'Konteinerių Brolis', maxHp: 180, weaponBonus: 10, str: 15, def: 12, traits: ['spiked'], odds: 2.1,
      ai: { aggression: 0.4, caution: 0.75, healPriority: 0.5, randomness: 0.2 }, reward: { cash: 110, rep: 45 }, blurb: 'Spygliuota striukė – mušk atsargiai.' }),
  E({ id: 'kapitonas', arena: 'klubas-rudys', tier: 2, name: 'Kapitonas', maxHp: 170, weaponBonus: 6, str: 14, def: 14, agi: 9, traits: ['medic', 'lastStand'], boss: true, odds: 2.5,
      ai: { aggression: 0.6, caution: 0.65, healPriority: 0.6, randomness: 0.15 }, reward: { cash: 600, rep: 250 }, blurb: 'RAJONO BOSAS. Dokų šeimininkas.' }),

  // ── Tier 3: VIP Ringas „Velvet“ (series – serijos eilė) ──
  E({ id: 'velvet-apsauga', arena: 'velvet', tier: 3, series: 1, name: 'Velvet Apsaugininkas', maxHp: 245, weaponBonus: 13, str: 23, def: 16, traits: ['ironJaw'],
      ai: { aggression: 0.45, caution: 0.7, healPriority: 0.45, randomness: 0.2 }, reward: { cash: 180, rep: 50 }, blurb: 'Durys – jo teritorija.' }),
  E({ id: 'kobra', arena: 'velvet', tier: 3, series: 2, name: 'Neoninė Kobra', maxHp: 205, weaponBonus: 13, str: 23, def: 13, agi: 18, traits: ['bleeder'],
      ai: { aggression: 0.8, caution: 0.5, healPriority: 0.35, randomness: 0.3 }, reward: { cash: 220, rep: 60 }, blurb: 'Kerta greitai ir giliai.' }),
  E({ id: 'daktaras', arena: 'velvet', tier: 3, series: 3, name: 'Kumščių Daktaras', maxHp: 260, weaponBonus: 13, str: 25, def: 18, traits: ['medic'],
      ai: { aggression: 0.5, caution: 0.6, healPriority: 0.75, randomness: 0.2 }, reward: { cash: 300, rep: 80 }, blurb: 'Pats save „operuoja“ ringe.' }),
  E({ id: 'seselis', arena: 'velvet', tier: 3, name: 'Šešėlis', maxHp: 230, weaponBonus: 8, str: 20, def: 20, agi: 20, traits: ['bleeder', 'lastStand'], boss: true,
      ai: { aggression: 0.65, caution: 0.6, healPriority: 0.5, randomness: 0.15 }, reward: { cash: 1200, rep: 450 }, blurb: 'RAJONO BOSAS. Niekas nematė jo veido.' }),

  // ── Tier 4: Čempionų Arena ──
  E({ id: 'titanas', arena: 'cempionu-arena', tier: 4, name: 'Uosto Titanas', maxHp: 280, weaponBonus: 17, str: 27, def: 24, traits: ['brawler', 'ironJaw'],
      ai: { aggression: 0.7, caution: 0.45, healPriority: 0.4, randomness: 0.25 }, reward: { cash: 500, rep: 90 }, blurb: 'Kalnas su kumščiais.' }),
  E({ id: 'egzekutorius', arena: 'cempionu-arena', tier: 4, name: 'Sindikato Egzekutorius', maxHp: 250, weaponBonus: 12, str: 28, def: 22, agi: 20, traits: ['spiked', 'bleeder'],
      ai: { aggression: 0.6, caution: 0.6, healPriority: 0.5, randomness: 0.2 }, reward: { cash: 600, rep: 110 }, blurb: 'Tvarkingas. Šaltas. Pavojingas.' }),
  E({ id: 'karalius', arena: 'cempionu-arena', tier: 4, name: 'Asfalto Karalius', maxHp: 290, weaponBonus: 8, str: 24, def: 28, agi: 22, traits: ['medic', 'lastStand', 'spiked', 'conditioned'], boss: true,
      ai: { aggression: 0.6, caution: 0.65, healPriority: 0.6, randomness: 0.1 }, reward: { cash: 5000, rep: 1000 }, blurb: 'GALUTINIS BOSAS. Laimėk – Karūna tavo.' }),
];

// Pasalos (Heat ≥ 70% po sukimo) – sugeneruojamos pagal aukščiausią atrakintą Tier.
export const AMBUSHERS = {
  1: E({ id: 'ambush-1', tier: 1, name: 'Pasalininkas su lazda', maxHp: 80, weaponBonus: 5, str: 11, def: 4, ai: { aggression: 0.8, caution: 0.3, healPriority: 0.2 }, reward: { cash: 20, rep: 8 } }),
  2: E({ id: 'ambush-2', tier: 2, name: 'Dokų gauja', maxHp: 150, weaponBonus: 12, str: 17, def: 9, ai: { aggression: 0.8, caution: 0.3, healPriority: 0.2 }, reward: { cash: 60, rep: 20 } }),
  3: E({ id: 'ambush-3', tier: 3, name: 'Samdytas smogikas', maxHp: 220, weaponBonus: 15, str: 25, def: 15, traits: ['bleeder'], ai: { aggression: 0.8, caution: 0.35, healPriority: 0.3 }, reward: { cash: 150, rep: 35 } }),
  4: E({ id: 'ambush-4', tier: 4, name: 'Konkurentų brigada', maxHp: 320, weaponBonus: 22, str: 33, def: 22, traits: ['brawler'], ai: { aggression: 0.8, caution: 0.35, healPriority: 0.3 }, reward: { cash: 300, rep: 60 } }),
};

// Apiplėšimų apsauga ir signalizacijos ekipažai (arenose nekovoja; atlygis menkas – grobis apiplėšimo gale).
export const HEIST_ENEMIES = [
  E({ id: 'guard-1', tier: 1, name: 'Degalinės apsaugininkas', maxHp: 95, weaponBonus: 8, str: 11, def: 4, agi: 4,
      ai: { aggression: 0.55, caution: 0.5, healPriority: 0.4, randomness: 0.25 }, reward: { cash: 0, rep: 8 }, blurb: 'Pensininkas su elektrošoku.' }),
  E({ id: 'police-1', tier: 1, name: 'Patrulių ekipažas', maxHp: 80, weaponBonus: 6, str: 11, def: 4,
      ai: { aggression: 0.8, caution: 0.3, healPriority: 0.2, randomness: 0.3 }, reward: { cash: 0, rep: 6 }, blurb: 'Signalizacija suveikė.' }),
  E({ id: 'guard-2', tier: 2, name: 'Sandėlio sargai', maxHp: 155, weaponBonus: 12, str: 16, def: 9, traits: ['brawler'],
      ai: { aggression: 0.6, caution: 0.5, healPriority: 0.4, randomness: 0.25 }, reward: { cash: 0, rep: 20 }, blurb: 'Du broliai su armatūra.' }),
  E({ id: 'police-2', tier: 2, name: 'Greitojo reagavimo ekipažas', maxHp: 150, weaponBonus: 12, str: 17, def: 9,
      ai: { aggression: 0.8, caution: 0.3, healPriority: 0.2, randomness: 0.3 }, reward: { cash: 0, rep: 15 }, blurb: 'Atvažiavo per 4 minutes.' }),
  E({ id: 'police-3', tier: 3, name: 'Specialiosios pajėgos', maxHp: 220, weaponBonus: 15, str: 25, def: 15, traits: ['ironJaw'],
      ai: { aggression: 0.75, caution: 0.4, healPriority: 0.3, randomness: 0.25 }, reward: { cash: 0, rep: 30 }, blurb: 'Skydai ir šalmai.' }),
  E({ id: 'guard-4', tier: 4, name: 'Inkasatorių apsauga', maxHp: 270, weaponBonus: 15, str: 27, def: 22, agi: 16, traits: ['ironJaw'],
      ai: { aggression: 0.55, caution: 0.6, healPriority: 0.45, randomness: 0.2 }, reward: { cash: 0, rep: 60 }, blurb: 'Šarvai, ginklai, nuobodulys.' }),
  E({ id: 'police-4', tier: 4, name: 'ARAS', maxHp: 300, weaponBonus: 20, str: 31, def: 22, traits: ['brawler'],
      ai: { aggression: 0.8, caution: 0.35, healPriority: 0.3, randomness: 0.25 }, reward: { cash: 0, rep: 50 }, blurb: 'Šįkart rimtai.' }),
];

// Varžovų gaujų smogikai (teritorijų užėmimas). HP dar dauginamas pagal kvartalą ir mažinamas tavo gaujos.
export const GANG_ENEMIES = [
  E({ id: 'vilku-vadas', tier: 1, name: 'Vilkų vadas', maxHp: 90, weaponBonus: 8, str: 12, def: 5, agi: 4,
      ai: { aggression: 0.6, caution: 0.5, healPriority: 0.45, randomness: 0.25 }, reward: { cash: 30, rep: 15 }, blurb: 'Kiemų vilkų smogikas.' }),
  E({ id: 'ziurkiu-kirvis', tier: 2, name: 'Žiurkių Kirvis', maxHp: 165, weaponBonus: 11, str: 15, def: 11, traits: ['brawler'],
      ai: { aggression: 0.65, caution: 0.5, healPriority: 0.4, randomness: 0.25 }, reward: { cash: 80, rep: 35 }, blurb: 'Dokų žiurkių smogikas.' }),
  E({ id: 'gyvaciu-geluonis', tier: 3, name: 'Gyvačių Geluonis', maxHp: 200, weaponBonus: 13, str: 23, def: 14, agi: 16, traits: ['bleeder'],
      ai: { aggression: 0.75, caution: 0.4, healPriority: 0.35, randomness: 0.25 }, reward: { cash: 200, rep: 60 }, blurb: 'Neoninių gyvačių smogikas.' }),
  E({ id: 'sindikato-rankos', tier: 4, name: 'Sindikato Rankos', maxHp: 260, weaponBonus: 13, str: 28, def: 22, agi: 18, traits: ['spiked'],
      ai: { aggression: 0.6, caution: 0.6, healPriority: 0.5, randomness: 0.2 }, reward: { cash: 500, rep: 100 }, blurb: 'Sindikato smogikas.' }),
];

export const getEnemy = (id) => ENEMIES.find((e) => e.id === id) ?? Object.values(AMBUSHERS).find((e) => e.id === id) ?? HEIST_ENEMIES.find((e) => e.id === id) ?? GANG_ENEMIES.find((e) => e.id === id);
export const enemiesAt = (locationId) => ENEMIES.filter((e) => e.arena === locationId);
