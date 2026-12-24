// ─── Sistemų atsivėrimas ────────────────────────────────────────────────────
// Pradžioje žaidėjas mato tik pagrindą: Arena, Kioskų taškas, Lombardas, Klinika ir siužetas.
// Kitos sistemos atsiveria įvykdžius siužeto žingsnį (`after`) ARBA pasiekus Tier (`tier`) –
// kas pirmiau. Atsivėrus parodomas vienas ekranas „kas tai ir kam“.
import { STORY } from './story.js';

export const FEATURES = [
  { id: 'missions', icon: '🏆', name: 'Dienos misijos', after: 'atvykimas', tier: 2, href: '/missions',
    text: 'Kasdien 3 užduotys su atlygiu. Atsinaujina kas parą. Čia ir miesto Top.' },
  { id: 'daily', icon: '🎁', name: 'Dienos prizas', after: 'atvykimas', tier: 2, href: '/map',
    text: 'Užeik kasdien ir atsiimk prizą žemėlapyje. 7 dienų serija – 7-ą dieną daiktas.' },
  { id: 'life', icon: '🏠', name: 'Kasdienybė', after: 'pinigai', tier: 2, href: '/life',
    text: 'Baigėsi AP? Pamiegok (+8 AP, nemokamai), suvalgyk kebabą ar išgerk energetiką. Atstato ir HP.' },
  { id: 'npcs', icon: '🗣', name: 'Žmonės', after: 'skaitymas', tier: 2, href: '/l/kiosku-taskas',
    text: 'Kiekvienoje vietoje yra žmogus. Kalbėk ir vykdyk jų užduotis – jie atsilygins nuolaidomis ir patarimais.' },
  { id: 'inv', icon: '🎒', name: 'Daiktų gerinimas', after: 'gelezinis', tier: 2, href: '/inv',
    text: 'Gerink ginklus ir šarvus už $ ir Scrap. Senus daiktus išardyk – gausi Scrap.' },
  { id: 'work', icon: '💼', name: 'Darbo vietos', after: 'gelezinis', tier: 2, href: '/work',
    text: 'Legalus darbas: švarūs pinigai ir mažesnis Heat. Kuo daugiau pamainų – tuo didesnės pareigos ir alga.' },
  { id: 'heists', icon: '🎯', name: 'Apiplėšimai', after: 'i-dokus', tier: 2, href: '/hustles',
    text: 'Didelis darbas: pasiruoši, tada etapai – patikrinimai ir kovos. Didelis grobis, bet nepavykus – areštas.' },
  { id: 'gang', icon: '🏴', name: 'Gauja ir teritorijos', after: 'sandelis', tier: 3, href: '/g',
    text: 'Įkurk gaują ir užimk teritorijas. Jos moka pinigus kas valandą, bet konkurentai bandys jas atimti.' },
  { id: 'shadow', icon: '🎭', name: 'Vardas ir Šešėlis', after: 'i-centra', tier: 3, href: '/life',
    text: 'Centre svarbu, kaip tave mato. Nusikaltimai kaupia Šešėlį – per didelis sukelia skandalą. Legalūs darbai kelia Vardą ir jį dengia.' },
];

const stepIndex = (id) => STORY.findIndex((s) => s.id === id);

/** Atrakintų sistemų žemėlapis { id: true|false } pagal siužeto žingsnį ir Tier. */
export function featuresOf(storyStep, tier) {
  const out = {};
  for (const f of FEATURES) out[f.id] = storyStep > stepIndex(f.after) || tier >= f.tier;
  return out;
}
export const getFeature = (id) => FEATURES.find((f) => f.id === id);

/** Kuris puslapio segmentas kokiai sistemai priklauso (/life → life). */
export const ROUTE_FEATURE = { life: 'life', work: 'work', g: 'gang', t: 'gang', missions: 'missions' };
