// /soupscripciones: landing de la soupscripción con el armador en la misma página (diseño del 10 dic 2026).
// Reemplaza al funnel de pasos en un modal. Pago: api/create-subscription-checkout.ts (cobro cada 4 semanas).
import React, { useState } from 'react';
import { formatMXN } from '../../commerce/cartCopy';
import { findPlan, PLANS, pricePlan, upgradeNudge, type Frequency } from '../../commerce/plans';
import Faq, { type FaqItem } from '../home/Faq';
import {
  BuilderStep, ChoiceCards, ClubHero, CrossSellBand, HowItWorks, INPUT, LABEL, Pills, PostalField, PriceTable,
  Producers, SummaryCard, checkPostal, type Lang, type PostalStatus, H2,
} from './ClubParts';
import { CLUB, makeT } from './clubCopy';
import ClubThanks, { returnedFromStripe } from './ClubThanks';
import { openClubCheckout } from './clubCheckout';
import { SoupPicker, pickDone, pickItems, pickTotal, pickableSoups, type Pick } from './SoupPicker';
import { usePostalLog } from '../usePostalLog';

const C = CLUB.soupscription;
const S = CLUB.shared;
const SOUP_SIZES = [...new Set(PLANS.map(p => p.soups))].sort((a, b) => a - b);

export const BUILDER_ID = 'arma-tu-soupscripcion';

export default function SoupscriptionPage({ lang, onNavigate, giftRoute, activationRoute, products, resolveText }: {
  lang: Lang;
  activationRoute: string;
  products: any[];
  resolveText: (v: any) => string;
  onNavigate: (href: string) => void;
  giftRoute: string;
}) {
  const t = makeT(lang);
  const [soups, setSoupsRaw] = useState(6);
  // Sopas de la primera entrega: "Ondo escoge" de entrada (Ondo confirma el pedido con el cliente); "Yo escojo" abre la lista.
  const [pick, setPick] = useState<Pick>(() => ({ counts: {}, ondo: true }));
  const pickable = pickableSoups(products);
  // Si baja el tamaño por debajo de lo ya escogido, se vuelve a escoger.
  const setSoups = (n: number) => {
    setSoupsRaw(n);
    if (pickTotal(pick) > n) setPick({ counts: {}, ondo: pick.ondo });
  };
  const [frequency, setFrequency] = useState<Frequency>('mensual');
  const [taste, setTaste] = useState<string>('todo');
  const [otherOpen, setOtherOpen] = useState(false);
  const [other, setOther] = useState('');
  const [postal, setPostal] = useState(() => localStorage.getItem('ondo_cart_postal') || '');
  usePostalLog(postal, 'soupscripción');
  const [postalStatus, setPostalStatus] = useState<PostalStatus>('idle');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [paidSession] = useState(returnedFromStripe);

  const plan = findPlan(frequency, soups)!;
  const priced = pricePlan(plan);
  const nudge = upgradeNudge(plan);
  const freqLabel = (f: Frequency) => t(f === 'mensual' ? S.mensual : S.quincenal);

  const scrollToBuilder = () => document.getElementById(BUILDER_ID)?.scrollIntoView({ behavior: 'smooth' });
  const onPay = async () => {
    if (postalStatus !== 'ok') {
      const status = checkPostal(postal);
      setPostalStatus(status);
      if (status !== 'ok') { setNotice(t(S.postalFirst)); return; }
    }
    if (!pickDone(pick, plan.soups)) { setNotice(t(C.pickFirst, { sopas: String(plan.soups) })); return; }
    setNotice('');
    setBusy(true);
    const result = await openClubCheckout('/api/create-subscription-checkout', {
      planId: plan.id,
      ondoChooses: pick.ondo,
      firstSoups: pick.ondo ? [] : pickItems(pick),
      taste,
      notes: otherOpen ? other : '',
      postal,
    });
    // Si abrió, el navegador ya se va a Stripe; si no, se explica y se puede volver a intentar.
    if (result.error) {
      setBusy(false);
      setNotice(t(S.payError));
    }
  };

  const cell = (f: Frequency, n: number) => {
    const p = findPlan(f, n);
    if (!p) return '–';
    return `${formatMXN(p.pricePerSoup * 100)}${p.shippingPerDelivery ? ` ${t(C.tablePlusShipping)}` : ''}`;
  };
  // La celda más barata de la tabla va en naranja (como en el diseño).
  const cheapest = PLANS.reduce((a, b) => (b.pricePerSoup < a.pricePerSoup ? b : a));

  return (
    <main id="contenido">
      {paidSession && <ClubThanks lang={lang} sessionId={paidSession} activationRoute={activationRoute} />}
      <ClubHero
        kicker={t(C.kicker)}
        title={t(C.title)}
        body={t(C.body)}
        primary={{ label: t(C.ctaPrimary), href: `#${BUILDER_ID}`, onClick: scrollToBuilder }}
        link={{ label: t(C.giftLink), href: giftRoute, onClick: () => onNavigate(giftRoute) }}
        badge={{ top: t(C.badgeTop), price: t(C.badgePrice), unit: t(C.badgeUnit) }}
        image={{ name: 'club-soupscripcion', position: '50% 15%', alt: lang === 'es' ? 'Una mujer sonríe frente a una cucharada de sopa verde' : 'A woman smiles at a spoonful of green soup' }}
      />
      <HowItWorks title={t(C.stepsTitle)} steps={C.steps.map(s => ({ title: t(s.title), desc: t(s.desc) }))} />

      <section id={BUILDER_ID} className="bg-brand-cream px-4 md:px-6 py-12 md:py-20 scroll-mt-16 md:scroll-mt-24" aria-labelledby="club-armador">
        <div className="max-w-7xl mx-auto">
          <p className="font-body font-semibold text-[14px] tracking-[0.12em] uppercase text-brand-deep">{t(S.builderKicker)}</p>
          <h2 id="club-armador" className={`mt-2 ${H2}`}>{t(C.builderTitle)}</h2>

          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12 lg:items-start">
            <div>
              <BuilderStep n={1} title={t(S.stepSoups)}>
                <ChoiceCards name="sopas" columns={3} value={soups} onChange={setSoups}
                  options={SOUP_SIZES.map(n => ({
                    value: n, big: String(n), small: t(S.soupsLabel),
                    badge: PLANS.filter(p => p.soups === n).every(p => p.shippingPerDelivery === 0)
                      ? { text: t(C.freeBadge), label: t(C.freeBadgeLabel) } : undefined,
                  }))} />
              </BuilderStep>
              <BuilderStep n={2} title={t(S.stepFrequency)}>
                <ChoiceCards name="frecuencia" columns={2} value={frequency} onChange={setFrequency}
                  options={[
                    { value: 'mensual' as Frequency, big: t(S.mensual), small: t(S.mensualHint) },
                    { value: 'quincenal' as Frequency, big: t(S.quincenal), small: t(S.quincenalHint) },
                  ]} />
              </BuilderStep>
              <BuilderStep n={3} title={t(C.stepPick)} as="div">
                <p className="mb-3 font-body text-[15px] text-brand-ink/85">{t(C.pickIntro, { sopas: String(soups) })}</p>
                <SoupPicker lang={lang} soups={pickable} resolveText={resolveText} size={soups} pick={pick}
                  select={{ label: t(C.pickModeLabel), ondo: t(C.pickModeOndo), me: t(C.pickModeMe) }}
                  onChange={(p) => { setPick(p); setNotice(''); }} />
              </BuilderStep>
              <BuilderStep n={4} title={t(C.stepTaste)}>
                <div className="flex flex-wrap gap-2">
                  <Pills name="gustos" value={taste} onChange={setTaste}
                    options={C.tastes.map(o => ({ value: o.id, label: t(o.label) }))} />
                  <button type="button" aria-expanded={otherOpen} aria-controls="otras-restricciones" onClick={() => setOtherOpen(o => !o)}
                    className={`min-h-[44px] px-4 inline-flex items-center rounded-full border font-body font-semibold text-[15px] ${otherOpen ? 'bg-brand-deep border-brand-deep text-white' : 'bg-brand-card border-brand-ink/25 text-brand-ink hover:border-brand-ink'}`}>
                    {t(C.tasteOther)}
                  </button>
                </div>
                {otherOpen && (
                  <div id="otras-restricciones" className="mt-3">
                    <label htmlFor="otras" className={LABEL}>{t(C.tasteOtherLabel)}</label>
                    <input id="otras" value={other} onChange={(e) => setOther(e.target.value.slice(0, 200))} placeholder={t(C.tasteOtherPlaceholder)} className={INPUT} />
                  </div>
                )}
                <p className="mt-3 font-body text-[15px] text-brand-ink/85">{t(C.tasteHint)}</p>
              </BuilderStep>
              <BuilderStep n={5} title={t(C.stepPostal)} as="div">
                <PostalField
                  label={t(C.stepPostal)} hideLabel value={postal} status={postalStatus}
                  onChange={(v) => { setPostal(v); setPostalStatus('idle'); setNotice(''); }}
                  onCheck={() => setPostalStatus(checkPostal(postal))}
                  okText={t(C.postalOk)} noText={t(C.postalNo)} invalidText={t(S.postalInvalid)} checkLabel={t(S.postalCheck)}
                  whatsappMessage={lang === 'es' ? `Hola Ondo, quiero una soupscripción y mi código postal es ${postal}.` : `Hi Ondo, I'd like a soupscription and my postal code is ${postal}.`}
                />
              </BuilderStep>

              <div className="hidden lg:block">
                <PlansTable lang={lang} cell={cell} cheapest={cheapest} />
              </div>
            </div>

            <div className="lg:sticky lg:top-28">
              <SummaryCard
                kicker={t(C.summaryKicker)}
                price={formatMXN(priced.perSoup)}
                unit={plan.shippingPerDelivery ? t(C.summaryUnitShipping) : t(C.summaryUnitFree)}
                rows={[
                  [t(C.rowSoups), String(plan.soups)],
                  [t(C.rowFrequency), freqLabel(frequency)],
                  [t(C.rowPerMonth), String(priced.soupsPerCycle)],
                  [t(C.rowPerDelivery), formatMXN(priced.perDelivery)],
                  [t(C.rowFirstSoups), pick.ondo ? t(C.rowOndoChooses) : `${pickTotal(pick)}/${plan.soups}`],
                ]}
                upgrade={nudge && (
                  <div className="mt-4 rounded-xl bg-white/10 px-4 py-3 font-body text-[14px] leading-snug">
                    <p>{t(C.upgrade, { sopas: String(nudge.to.soups), extra: formatMXN(nudge.extraPerDelivery), masSopas: String(nudge.extraSoups) })}</p>
                    <button type="button" onClick={() => setSoups(nudge.to.soups)}
                      className="mt-2 min-h-[44px] font-semibold underline underline-offset-4">
                      {t(C.upgradeCta, { sopas: String(nudge.to.soups) })}
                    </button>
                  </div>
                )}
                boxLabel={t(C.rowCycle)}
                boxValue={formatMXN(priced.perCycle)}
                payLabel={t(C.pay)}
                onPay={onPay}
                busy={busy ? t(S.paying) : ''}
                note={t(C.payNote)}
                notice={notice}
              />
            </div>

            <div className="lg:hidden">
              <PlansTable lang={lang} cell={cell} cheapest={cheapest} />
            </div>
          </div>
        </div>
      </section>

      <Producers title={t(S.producersTitle)} names={S.producers} lang={lang} />
      <Faq id="preguntas-club" columns={2} title={t(S.faqTitle)} items={C.faq as FaqItem[]} lang={lang} tokens={{}} />
      <CrossSellBand lang={lang} title={t(C.bandTitle)} text={t(C.bandText)}
        cta={{ label: t(C.bandCta), href: giftRoute, onClick: () => onNavigate(giftRoute) }} />
    </main>
  );
}

function PlansTable({ lang, cell, cheapest }: { lang: Lang; cell: (f: Frequency, n: number) => string; cheapest: { frequency: Frequency; soups: number } }) {
  const t = makeT(lang);
  return (
    <PriceTable
      title={t(C.tableTitle)}
      head={[t(C.tableSoups), t(S.mensual), t(S.quincenal)]}
      rows={SOUP_SIZES.map(n => [`${n} ${t(S.soupsLabel)}`, cell('mensual', n), cell('quincenal', n)])}
      highlight={[SOUP_SIZES.indexOf(cheapest.soups), cheapest.frequency === 'mensual' ? 1 : 2]}
      note={t(C.tableNote)}
    />
  );
}
