// /regala: el regalo de sopa (spec "Regala sopa", 10 dic 2026). Misma estructura y piezas que /soupscripciones;
// pago único que no se renueva. Pago: api/create-gift-checkout.ts (crea el código de regalo).
import React, { useState } from 'react';
import { formatMXN } from '../../commerce/cartCopy';
import { formatDeliveryDate, upcomingDeliveryDates } from '../../commerce/delivery';
import { GIFT_OPTIONS, PLANS, findPlan, priceGift, pricePlan, type Frequency } from '../../commerce/plans';
import Faq, { type FaqItem } from '../home/Faq';
import {
  BuilderStep, ChoiceCards, ClubHero, CrossSellBand, H2, HowItWorks, INPUT, LABEL, Pills, PostalField, PriceTable,
  Producers, SummaryCard, checkPostal, type Lang, type PostalStatus,
} from './ClubParts';
import { CLUB, makeT } from './clubCopy';
import ClubThanks, { returnedFromStripe } from './ClubThanks';
import { openClubCheckout } from './clubCheckout';
import { whatsappLink } from '../../commerce/whatsapp';
import { usePostalLog } from '../usePostalLog';

const C = CLUB.gift;
const S = CLUB.shared;
export const GIFT_BUILDER_ID = 'arma-tu-regalo';

// "Lun 28 dic" / "Mon, Dec 28"
function shortMonday(iso: string, lang: Lang): string {
  const [day, ...rest] = formatDeliveryDate(iso, lang, true).replace(' de ', ' ').split(' ');
  const cap = day.charAt(0).toUpperCase() + day.slice(1, 3);
  return lang === 'es' ? `${cap} ${rest.join(' ')}` : `${cap}, ${rest.join(' ')}`;
}

export default function GiftPage({ lang, onNavigate, subscriptionRoute, activationRoute }: {
  lang: Lang;
  activationRoute: string;
  onNavigate: (href: string) => void;
  subscriptionRoute: string;
}) {
  const t = makeT(lang);
  const [firstDates, setFirstDates] = useState(() => upcomingDeliveryDates(GIFT_OPTIONS.firstDeliveryChoices));
  const defaultSoups = GIFT_OPTIONS.soups[GIFT_OPTIONS.soups.length - 1];
  const defaultMonths = GIFT_OPTIONS.months[GIFT_OPTIONS.months.length - 1];
  const [soups, setSoups] = useState(defaultSoups);
  const [frequency, setFrequency] = useState<Frequency>('mensual');
  const [months, setMonths] = useState(defaultMonths);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [postal, setPostal] = useState('');
  usePostalLog(postal, 'regalo');
  const [postalStatus, setPostalStatus] = useState<PostalStatus>('idle');
  const [message, setMessage] = useState(() => t(C.messageDefault));
  const [tastes, setTastes] = useState('');
  const [first, setFirst] = useState(firstDates[0]);
  const [notice, setNotice] = useState('');
  const [giver, setGiver] = useState('');
  const [busy, setBusy] = useState(false);
  const [paidSession] = useState(returnedFromStripe);

  const gift = priceGift(frequency, soups, months);
  const perSoupLine = (f: Frequency, n: number) => {
    const p = pricePlan(findPlan(f, n)!);
    const precio = formatMXN(p.perSoup);
    return p.shippingPerDelivery ? t(C.perSoupShipping, { precio }) : t(C.perSoupFree, { precio });
  };
  const monthsLabel = (n: number) => `${n} ${n === 1 ? t(C.monthOne) : t(C.monthMany)}`;
  const deliveriesLabel = (n: number) => `${n} ${n === 1 ? t(C.deliveriesOne) : t(C.deliveriesMany)}`;
  const freqLabel = (f: Frequency) => t(f === 'mensual' ? S.mensual : S.quincenal);
  const phoneDigits = phone.replace(/\D/g, '');

  const scrollToBuilder = () => document.getElementById(GIFT_BUILDER_ID)?.scrollIntoView({ behavior: 'smooth' });
  const onPay = async () => {
    // El regalo no se cobra sin destinatario ni fuera de zona (lo promete la FAQ).
    const status = postalStatus === 'ok' ? 'ok' : checkPostal(postal);
    setPostalStatus(status);
    if (!name.trim() || phoneDigits.length < 10 || status !== 'ok') { setNotice(t(C.recipientFirst)); return; }
    setNotice('');
    setBusy(true);
    const result = await openClubCheckout('/api/create-gift-checkout', {
      frequency, soups, months,
      recipientName: name, recipientPhone: phone, recipientEmail: email, postal,
      message, tastes, firstDelivery: first, giverName: giver,
    });
    if (!result.error) return; // el navegador ya se va a Stripe
    setBusy(false);
    if (result.choices?.length) {
      // Pasó un corte con la página abierta: nuevas fechas, se elige otra vez.
      setFirstDates(result.choices);
      setFirst(result.choices[0]);
    }
    setNotice(t(S.payError));
  };

  const tableRows = (['mensual', 'quincenal'] as const).flatMap(f => GIFT_OPTIONS.soups
    .filter(n => findPlan(f, n))
    .map(n => [
      `${t(C.tableRow, { sopas: String(n), frecuencia: freqLabel(f).toLowerCase() })}\n${t(C.tablePerSoup, { precio: formatMXN(pricePlan(findPlan(f, n)!).perSoup) })}${findPlan(f, n)!.shippingPerDelivery ? ` ${t(C.tablePlusShipping)}` : ''}`,
      ...GIFT_OPTIONS.months.map(m => formatMXN(priceGift(f, n, m).total)),
    ]));

  const table = (
    <PriceTable
      title={t(C.tableTitle)}
      head={[t(C.tableGift), ...GIFT_OPTIONS.months.map(monthsLabel)]}
      rows={tableRows}
      note={t(C.tableNote)}
    />
  );

  return (
    <main id="contenido">
      {paidSession && <ClubThanks lang={lang} sessionId={paidSession} activationRoute={activationRoute} />}
      <ClubHero
        kicker={t(C.kicker)}
        title={t(C.title)}
        body={t(C.body)}
        primary={{ label: t(C.ctaPrimary), href: `#${GIFT_BUILDER_ID}`, onClick: scrollToBuilder }}
        badge={{ top: t(C.badgeTop), price: t(C.badgePrice), unit: t(C.badgeUnit) }}
        image={{ name: 'club-regalo', position: '50% 20%', alt: lang === 'es' ? 'Una persona sostiene una bolsa de sopa Mega verde de Ondo' : 'Someone holds a pouch of Ondo Mega verde soup' }}
      />
      <HowItWorks title={t(C.stepsTitle)} steps={C.steps.map(s => ({ title: t(s.title), desc: t(s.desc) }))} />

      <section id={GIFT_BUILDER_ID} className="bg-brand-cream px-4 md:px-6 py-12 md:py-20 scroll-mt-16 md:scroll-mt-24" aria-labelledby="club-armador">
        <div className="max-w-7xl mx-auto">
          <p className="font-body font-semibold text-[14px] tracking-[0.12em] uppercase text-brand-deep">{t(S.builderKicker)}</p>
          <h2 id="club-armador" className={`mt-2 ${H2}`}>{t(C.builderTitle)}</h2>

          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12 lg:items-start">
            <div>
              <BuilderStep n={1} title={t(S.stepSoups)}>
                <ChoiceCards name="sopas" columns={2} value={soups} onChange={setSoups}
                  options={GIFT_OPTIONS.soups.map(n => ({
                    value: n, big: String(n), small: t(S.soupsLabel),
                    // Mismo sello que la soupscripción: ese número de sopas va con envío gratis en todos los planes.
                    badge: PLANS.filter(p => p.soups === n).every(p => p.shippingPerDelivery === 0)
                      ? { text: t(CLUB.soupscription.freeBadge), label: t(CLUB.soupscription.freeBadgeLabel) } : undefined,
                  }))} />
              </BuilderStep>
              <BuilderStep n={2} title={t(S.stepFrequency)}>
                <ChoiceCards name="frecuencia" columns={2} value={frequency} onChange={setFrequency}
                  options={[
                    { value: 'mensual' as Frequency, big: t(S.mensual), small: t(S.mensualHint) },
                    { value: 'quincenal' as Frequency, big: t(S.quincenal), small: t(S.quincenalHint) },
                  ]} />
              </BuilderStep>
              <BuilderStep n={3} title={t(C.stepMonths)}>
                <ChoiceCards name="meses" columns={GIFT_OPTIONS.months.length === 3 ? 3 : 2} value={months} onChange={setMonths}
                  options={GIFT_OPTIONS.months.map(m => ({ value: m, big: String(m), small: m === 1 ? t(C.monthOne) : t(C.monthMany) }))} />
              </BuilderStep>
              <BuilderStep n={4} title={t(C.stepRecipient)} as="div">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="regalo-nombre" className={LABEL}>{t(C.recipientName)}</label>
                    <input id="regalo-nombre" autoComplete="off" value={name} onChange={(e) => { setName(e.target.value.slice(0, 80)); setNotice(''); }}
                      placeholder={t(C.recipientNamePlaceholder)} className={INPUT} />
                  </div>
                  <div>
                    <label htmlFor="regalo-whatsapp" className={LABEL}>{t(C.recipientPhone)}</label>
                    <input id="regalo-whatsapp" type="tel" inputMode="tel" autoComplete="off" value={phone}
                      onChange={(e) => { setPhone(e.target.value.replace(/[^\d\s+()-]/g, '').slice(0, 20)); setNotice(''); }}
                      placeholder={t(C.recipientPhonePlaceholder)} className={INPUT} />
                  </div>
                </div>
                <div className="mt-4">
                  <label htmlFor="regalo-correo" className={LABEL}>{t(C.recipientEmail)}</label>
                  <input id="regalo-correo" type="email" inputMode="email" autoComplete="off" value={email}
                    onChange={(e) => setEmail(e.target.value.slice(0, 120))} placeholder={t(C.recipientEmailPlaceholder)} className={INPUT} />
                </div>
                <div className="mt-4">
                  <PostalField
                    label={t(C.recipientPostal)} value={postal} status={postalStatus}
                    onChange={(v) => { setPostal(v); setPostalStatus('idle'); setNotice(''); }}
                    onCheck={() => setPostalStatus(checkPostal(postal))}
                    okText={t(C.postalOk)} noText={t(C.postalNo)} invalidText={t(S.postalInvalid)} checkLabel={t(S.postalCheck)}
                    whatsappMessage={lang === 'es' ? `Hola Ondo, quiero regalar sopa a alguien en el código postal ${postal}.` : `Hi Ondo, I'd like to give soup to someone in postal code ${postal}.`}
                  />
                </div>
                <p className="mt-2 font-body text-[15px] text-brand-ink/85">{t(C.recipientNote)}</p>
              </BuilderStep>
              <BuilderStep n={5} title={t(C.stepMessage)} as="div">
                <label htmlFor="regalo-mensaje" className={LABEL}>{t(C.messageLabel)}</label>
                <textarea id="regalo-mensaje" rows={3} value={message} maxLength={GIFT_OPTIONS.messageMaxLength}
                  onChange={(e) => setMessage(e.target.value.slice(0, GIFT_OPTIONS.messageMaxLength))}
                  aria-describedby="regalo-mensaje-cuenta"
                  className={`${INPUT} py-3 resize-y`} />
                <p id="regalo-mensaje-cuenta" className="mt-1 text-right font-body text-[13px] text-brand-ink/80">
                  {message.length}/{GIFT_OPTIONS.messageMaxLength}
                </p>
                <label htmlFor="regalo-de" className={`${LABEL} mt-3`}>{t(C.giverLabel)}</label>
                <input id="regalo-de" value={giver} onChange={(e) => setGiver(e.target.value.slice(0, 80))}
                  autoComplete="name" placeholder={t(C.giverPlaceholder)} className={INPUT} />
                <label htmlFor="regalo-gustos" className={`${LABEL} mt-3`}>{t(C.tastesLabel)}</label>
                <input id="regalo-gustos" value={tastes} onChange={(e) => setTastes(e.target.value.slice(0, 200))}
                  placeholder={t(C.tastesPlaceholder)} className={INPUT} />
                <fieldset className="mt-5">
                  <legend className={LABEL}>{t(C.firstDelivery)}</legend>
                  <Pills name="primera-entrega" value={first} onChange={setFirst}
                    options={firstDates.map(d => ({ value: d, label: shortMonday(d, lang) }))} />
                  <p className="mt-2 font-body text-[15px] text-brand-ink/85">{t(C.firstDeliveryHint)}</p>
                </fieldset>
              </BuilderStep>

              <div className="hidden lg:block">{table}</div>
            </div>

            <div className="lg:sticky lg:top-28">
              <SummaryCard
                kicker={t(C.summaryKicker)}
                price={formatMXN(gift.total)}
                unit={`${t(C.summaryUnit)} · ${perSoupLine(frequency, soups)}`}
                rows={[
                  [t(C.rowSoups), String(soups)],
                  [t(C.rowFrequency), freqLabel(frequency)],
                  [t(C.rowMonths), monthsLabel(months)],
                  [t(C.rowFirst), shortMonday(first, lang)],
                ]}
                boxLabel={deliveriesLabel(gift.deliveries)}
                boxValue={`${gift.totalSoups} ${t(S.soupsLabel)}`}
                payLabel={t(C.pay)}
                onPay={onPay}
                busy={busy ? t(S.paying) : ''}
                note={t(C.payNote)}
                notice={notice}
              />
            </div>

            <div className="lg:hidden">{table}</div>
          </div>
        </div>
      </section>

      <Producers title={t(S.producersTitle)} names={S.producers} lang={lang} />
      <Faq id="preguntas-regalo" columns={2} title={t(S.faqTitle)} items={C.faq as FaqItem[]} lang={lang} tokens={{}} />
      <CrossSellBand lang={lang} title={t(C.bandTitle)} text={t(C.bandText)}
        cta={{ label: t(C.bandCta), href: whatsappLink(t(C.bandMessage)) }} />
    </main>
  );
}
