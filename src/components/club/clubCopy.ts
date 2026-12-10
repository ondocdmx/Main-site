// Textos de las páginas del club (src/content/club.json) con sus {tokens} llenos desde la configuración,
// para que un precio nunca se quede viejo en la copy. Puro.
import club from '../../content/club.json';
import { formatMXN } from '../../commerce/cartCopy';
import { minGiftTotal, minPerSoup, minSoupsFreeShipping, PLANS } from '../../commerce/plans';
import { fillTokens } from '../home/homeCopy';
import type { Bilingual, Lang } from './ClubParts';

export const CLUB = club;

export function clubTokens(): Record<string, string> {
  const shipping = PLANS.find(p => p.shippingPerDelivery > 0)?.shippingPerDelivery ?? 0;
  return {
    porSopa: formatMXN(minPerSoup()),
    sopasEnvioGratis: String(minSoupsFreeShipping()),
    envio: formatMXN(shipping * 100),
    desdeRegalo: formatMXN(minGiftTotal()),
  };
}

// t(CLUB.gift.title) o t(CLUB.gift.title, { nombre: 'Carolina' })
export function makeT(lang: Lang) {
  const base = clubTokens();
  return (field: Bilingual, extra: Record<string, string> = {}) =>
    fillTokens(field?.[lang] || field?.es || '', { ...base, ...extra });
}
