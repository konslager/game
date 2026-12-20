// ─── Vietovių ir navigacijos duomenų modelis ────────────────────────────────
// Miestas → Rajonas (Tier) → Vietovė. Breadcrumb ir "Atgal" generuojami iš šio medžio.
//
// District: { id, tier, name, short, blurb, unlock: { level, rep, boss } }
// Location: { id, district, name, type, legal, icon, blurb, unlock?: { rep?, owns?, cash? } }
//   type → kuris ekranas/veiksmai: arena | betArena | survivalArena | championArena |
//          hustle | clinic | pawnshop | gym | blackMarket | bar | modShop | contracts |
//          council | ownArena | bank
//   legal: true → užsidaro, kai Heat ≥ 70% (Lombardas, Apsaugos biuras)

export const CITY = { id: 'city', name: 'Miestas' };

export const DISTRICTS = [
  { id: 't1', tier: 1, name: 'Skersgatviai', short: 'Gatvė', blurb: 'Kiemai, laiptinės ir kioskai. Čia visi pradeda.', unlock: null },
  { id: 't2', tier: 2, name: 'Dokai ir Sandėliai', short: 'Rūsiai', blurb: 'Rūdys, konteineriai ir kovos iš pinigų.', unlock: { level: 5, rep: 300, boss: 'gelezinis' } },
  { id: 't3', tier: 3, name: 'Naktinis Centras', short: 'Elitas', blurb: 'Neonas, VIP ringai ir brangūs draugai.', unlock: { level: 10, rep: 900, boss: 'kapitonas' } },
  { id: 't4', tier: 4, name: 'Sindikato Bokštas', short: 'Sindikatas', blurb: 'Viršūnė. Čia sprendžiama, kam priklauso miestas.', unlock: { level: 15, rep: 2000, boss: 'seselis' } },
];

export const LOCATIONS = [
  // ── Tier 1 – Skersgatviai ──
  { id: 'kiemu-narvas', district: 't1', name: 'Kiemų narvas', type: 'arena', legal: false, icon: '🥊', blurb: '1v1 kovos tarp garažų. Bosas „Geležinis“ saugo kelią į Dokus.', apCost: 2 },
  { id: 'lombardas', district: 't1', name: 'Lombardas', type: 'pawnshop', legal: true, icon: '💍', blurb: 'Bazinė įranga ir daiktų supirkimas.' },
  { id: 'nelegali-klinika', district: 't1', name: 'Nelegali klinika', type: 'clinic', legal: false, icon: '💉', blurb: 'Klausimų neužduoda. Tik ima grynus.' },
  { id: 'kiosku-taskas', district: 't1', name: 'Kioskų taškas', type: 'hustle', legal: false, icon: '🚬', blurb: 'Smulkūs sukimai prie stotelės.' },

  // ── Tier 2 – Dokai ir Sandėliai ──
  { id: 'klubas-rudys', district: 't2', name: 'Požeminis klubas „Rūdys“', type: 'betArena', legal: false, icon: '🎲', blurb: 'Kovos su statymais. Bosas „Kapitonas“.', apCost: 3 },
  { id: 'chop-shop', district: 't2', name: 'Chop-Shop garažas', type: 'hustle', legal: false, icon: '🔧', blurb: 'Mašinos įvažiuoja sveikos, išvažiuoja dalimis. $ + Scrap.' },
  { id: 'juodoji-rinka', district: 't2', name: 'Juodoji rinka', type: 'blackMarket', legal: false, icon: '🕶', blurb: 'Kovos consumable, rimtesnė įranga, išardymas į Scrap.' },
  { id: 'bokso-sale', district: 't2', name: 'Bokso salė', type: 'gym', legal: false, icon: '🏋', blurb: 'Nuolatinis STR / DEF / AGI / VIT tobulinimas.' },

  // ── Tier 3 – Naktinis Centras ──
  { id: 'velvet', district: 't3', name: 'VIP Ringas „Velvet“', type: 'survivalArena', legal: false, icon: '🍸', blurb: '3 kovų išlikimo serija (tarp kovų tik +30% HP). Bosas „Šešėlis“.', apCost: 5 },
  { id: 'klubo-baras', district: 't3', name: 'Klubo baras', type: 'bar', legal: false, icon: '🥃', blurb: 'Legali priedanga. Nusipirk nuosavybę – plauk Heat.' },
  { id: 'modu-dirbtuves', district: 't3', name: 'Modų dirbtuvės', type: 'modShop', legal: false, icon: '⚙', blurb: 'Įrangos tobulinimas už Scrap.' },
  { id: 'apsaugos-biuras', district: 't3', name: 'Apsaugos biuras', type: 'contracts', legal: true, icon: '📋', blurb: 'Legalūs kontraktai: $ + Rep, Heat mažėja.' },

  // ── Tier 4 – Sindikato Bokštas ──
  { id: 'cempionu-arena', district: 't4', name: 'Čempionų Arena', type: 'championArena', legal: false, icon: '👑', blurb: 'Paskutinė kova dėl Asfalto Karūnos.', apCost: 4 },
  { id: 'tarybos-kambarys', district: 't4', name: 'Tarybos kambarys', type: 'council', legal: false, icon: '🏛', blurb: 'Kyšiai, Heat nulinimas ir įtakos veiklos.' },
  { id: 'nuosava-arena', district: 't4', name: 'Nuosava Arena', type: 'ownArena', legal: false, icon: '🏟', blurb: 'Tavo arena – pasyvios $/val. pajamos.' },
  { id: 'seselinis-bankas', district: 't4', name: 'Šešėlinis Bankas', type: 'bank', legal: false, icon: '🏦', blurb: 'Pinigai banke nedingsta per reidus.' },
];

export const getDistrict = (id) => DISTRICTS.find((d) => d.id === id);
export const getLocation = (id) => LOCATIONS.find((l) => l.id === id);
export const locationsOf = (districtId) => LOCATIONS.filter((l) => l.district === districtId);

/** Breadcrumb: [{label, href}] nuo Miesto iki dabartinio mazgo. */
export function breadcrumb(node) {
  const crumbs = [{ label: CITY.name, href: '/map' }];
  if (!node) return crumbs;
  const loc = getLocation(node);
  const district = loc ? getDistrict(loc.district) : getDistrict(node);
  if (district) crumbs.push({ label: `${district.tier}. ${district.name}`, href: `/d/${district.id}` });
  if (loc) crumbs.push({ label: loc.name, href: `/l/${loc.id}` });
  return crumbs;
}
