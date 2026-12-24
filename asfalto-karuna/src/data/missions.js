// Dienos misijų šablonai. Kas dieną žaidėjui parenkamos 3 (pagal Tier).
export const MISSION_TEMPLATES = [
  { id: 'win3', kind: 'win_fight', name: 'Laimėk 3 kovas', target: 3, reward: { cash: 120, rep: 15 }, minTier: 1 },
  { id: 'hustle3', kind: 'hustle_success', name: 'Sėkmingai atlik 3 sukimus', target: 3, reward: { cash: 100, rep: 10 }, minTier: 1 },
  { id: 'read4', kind: 'counter', name: 'Perskaityk priešą 4 kartus', target: 4, reward: { cash: 100, rep: 12 }, minTier: 1 },
  { id: 'block5', kind: 'block', name: 'Sublokuok 5 smūgius skydu', target: 5, reward: { cash: 80, rep: 10 }, minTier: 1 },
  { id: 'earn500', kind: 'earn', name: 'Uždirbk $500', target: 500, reward: { cash: 150, rep: 20 }, minTier: 1 },
  { id: 'train2', kind: 'train', name: 'Pasitreniruok 2 kartus', target: 2, reward: { cash: 150, rep: 15 }, minTier: 2 },
  { id: 'scrap10', kind: 'scrap', name: 'Surink 10 Scrap', target: 10, reward: { cash: 200, rep: 20 }, minTier: 2 },
  { id: 'heist1', kind: 'heist', name: 'Įvykdyk apiplėšimą', target: 1, reward: { cash: 300, rep: 30 }, minTier: 2 },
  { id: 'turf1', kind: 'territory', name: 'Užimk teritoriją', target: 1, reward: { cash: 250, rep: 30 }, minTier: 2 },
  { id: 'contract2', kind: 'contract', name: 'Įvykdyk 2 kontraktus', target: 2, reward: { cash: 400, rep: 40 }, minTier: 3 },
];
