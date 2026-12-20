// Gaujos ir teritorijos. Kiekvienas rajonas – 3 kvartalai, kuriuos iš pradžių valdo to rajono varžovų gauja.
// Užėmimas: kova su gaujos smogiku (tas pats variklis ir EnemyAISystem). Tavo gauja prieš kovą „nuslopina“ dalį jo HP.
// Užimta teritorija neša $/val., bet varžovai periodiškai bando ją atsiimti.

export const RIVAL_GANGS = [
  { id: 'vilkai', tier: 1, name: 'Kiemų vilkai', color: '#9aa4b2', enforcer: 'vilku-vadas' },
  { id: 'ziurkes', tier: 2, name: 'Dokų žiurkės', color: '#c98b4a', enforcer: 'ziurkiu-kirvis' },
  { id: 'gyvates', tier: 3, name: 'Neoninės gyvatės', color: '#d14fd1', enforcer: 'gyvaciu-geluonis' },
  { id: 'sindikatas', tier: 4, name: 'Sindikatas', color: '#e0b84a', enforcer: 'sindikato-rankos' },
];

// defense – gaujos stiprumas kvartale; income – $/val.; hpMult – smogiko HP daugiklis šiame kvartale
export const TERRITORIES = [
  { id: 'garazai', district: 't1', gang: 'vilkai', name: 'Garažų eilės', defense: 16, income: 30, hpMult: 1.0 },
  { id: 'laiptines', district: 't1', gang: 'vilkai', name: 'Devynaukščių laiptinės', defense: 30, income: 40, hpMult: 1.05 },
  { id: 'turgus', district: 't1', gang: 'vilkai', name: 'Senasis turgus', defense: 40, income: 55, hpMult: 1.1 },
  { id: 'krantine', district: 't2', gang: 'ziurkes', name: 'Krantinė', defense: 60, income: 100, hpMult: 1.0 },
  { id: 'konteineriai', district: 't2', gang: 'ziurkes', name: 'Konteinerių labirintas', defense: 75, income: 130, hpMult: 1.05 },
  { id: 'elevatorius', district: 't2', gang: 'ziurkes', name: 'Grūdų elevatorius', defense: 90, income: 160, hpMult: 1.1 },
  { id: 'neonas', district: 't3', gang: 'gyvates', name: 'Neono gatvė', defense: 120, income: 250, hpMult: 1.0 },
  { id: 'kazino', district: 't3', gang: 'gyvates', name: 'Kazino kvartalas', defense: 145, income: 320, hpMult: 1.05 },
  { id: 'prieplauka', district: 't3', gang: 'gyvates', name: 'Jachtų prieplauka', defense: 170, income: 400, hpMult: 1.1 },
  { id: 'biurai', district: 't4', gang: 'sindikatas', name: 'Biurų kvartalas', defense: 220, income: 650, hpMult: 1.0 },
  { id: 'uostas', district: 't4', gang: 'sindikatas', name: 'Krovininis uostas', defense: 260, income: 800, hpMult: 1.05 },
  { id: 'bokstas', district: 't4', gang: 'sindikatas', name: 'Bokšto papėdė', defense: 300, income: 1000, hpMult: 1.1 },
];

export const getRivalGang = (id) => RIVAL_GANGS.find((g) => g.id === id);
export const getTerritory = (id) => TERRITORIES.find((t) => t.id === id);
export const territoriesIn = (districtId) => TERRITORIES.filter((t) => t.district === districtId);
