// Rizikingos veiklos (sukimai), legalūs kontraktai ir įtakos veiklos.
// reward.cash/scrap – [min, max]; heat.success/fail – Heat pokytis (%); fail.fine/hp – [min, max]
export const ACTIVITIES = [
  // Kioskų taškas (T1)
  { id: 'cigaretes', location: 'kiosku-taskas', name: 'Cigaretės be akcizo', risk: 'žema', ap: 2, baseSuccess: 0.85,
    reward: { cash: [40, 70], rep: 6 }, heat: { success: 4, fail: 8 }, fail: { fine: [20, 40], hp: [0, 0] } },
  { id: 'telefonai', location: 'kiosku-taskas', name: '„Pamesti“ telefonai', risk: 'vidutinė', ap: 3, baseSuccess: 0.65,
    reward: { cash: [90, 160], rep: 14 }, heat: { success: 8, fail: 14 }, fail: { fine: [50, 90], hp: [10, 20] } },
  // Chop-Shop (T2)
  { id: 'katalizatoriai', location: 'chop-shop', name: 'Katalizatorių medžioklė', risk: 'vidutinė', ap: 3, baseSuccess: 0.7,
    reward: { cash: [120, 200], rep: 18, scrap: [3, 6] }, heat: { success: 7, fail: 12 }, fail: { fine: [80, 140], hp: [10, 25] } },
  { id: 'pagal-sarasa', location: 'chop-shop', name: 'Užsakymas „pagal sąrašą“', risk: 'aukšta', ap: 5, baseSuccess: 0.5,
    reward: { cash: [350, 550], rep: 35, scrap: [8, 14] }, heat: { success: 14, fail: 22 }, fail: { fine: [200, 300], hp: [20, 40] } },
  // Apsaugos biuras (T3) – legalūs kontraktai, Heat mažėja
  { id: 'renginys', location: 'apsaugos-biuras', name: 'Renginio apsauga', risk: 'legalu', ap: 4, baseSuccess: 0.9, legal: true,
    reward: { cash: [200, 300], rep: 20 }, heat: { success: -6, fail: -2 }, fail: { fine: [0, 0], hp: [10, 30] } },
  { id: 'vip-palyda', location: 'apsaugos-biuras', name: 'VIP palyda', risk: 'legalu', ap: 6, baseSuccess: 0.75, legal: true,
    reward: { cash: [450, 650], rep: 45 }, heat: { success: -10, fail: -3 }, fail: { fine: [0, 0], hp: [25, 50] } },
  // Tarybos kambarys (T4) – įtakos veiklos
  { id: 'tenderis', location: 'tarybos-kambarys', name: 'Tenderio „konsultacija“', risk: 'aukšta', ap: 6, baseSuccess: 0.6,
    reward: { cash: [1200, 2000], rep: 80 }, heat: { success: 15, fail: 25 }, fail: { fine: [600, 900], hp: [0, 0] } },
  { id: 'rinkimai', location: 'tarybos-kambarys', name: 'Rinkimų „parama“', risk: 'vidutinė', ap: 5, baseSuccess: 0.7,
    reward: { cash: [700, 1000], rep: 120 }, heat: { success: 10, fail: 18 }, fail: { fine: [400, 600], hp: [0, 0] } },
];

export const activitiesAt = (locationId) => ACTIVITIES.filter((a) => a.location === locationId);
export const getActivity = (id) => ACTIVITIES.find((a) => a.id === id);
