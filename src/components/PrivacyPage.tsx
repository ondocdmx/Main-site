// Aviso de privacidad (/privacidad). El texto vive en src/content/privacy.json.
import privacy from '../content/privacy.json';

type Lang = 'es' | 'en';
type Body = (string | string[])[];

export default function PrivacyPage({ lang }: { lang: Lang }) {
  const t = (v: { es: string; en: string }) => v[lang] || v.es;
  return (
    <main id="contenido" className="px-4 md:px-6 py-10 md:py-16">
      <article className="max-w-2xl mx-auto bg-brand-card text-brand-ink rounded-3xl px-5 md:px-10 py-8 md:py-12">
        <h1 className="font-title font-extrabold text-[36px] md:text-[48px] leading-tight">{t(privacy.title)}</h1>
        <p className="mt-2 font-body text-[14px] text-brand-ink/80">{t(privacy.updated)}</p>
        <p className="mt-6 font-body text-[17px] leading-relaxed">{t(privacy.intro)}</p>
        {privacy.sections.map((s, i) => (
          <section key={i} className="mt-8" aria-labelledby={`privacidad-${i}`}>
            <h2 id={`privacidad-${i}`} className="font-title font-bold text-[22px] md:text-[26px] leading-snug">{t(s.heading)}</h2>
            {((s.body as Record<Lang, Body>)[lang] || (s.body as Record<Lang, Body>).es).map((block, j) => (
              Array.isArray(block) ? (
                <ul key={j} className="mt-3 list-disc pl-6 space-y-1.5 font-body text-[16px] leading-relaxed">
                  {block.map((item, k) => <li key={k}>{item}</li>)}
                </ul>
              ) : (
                <p key={j} className="mt-3 font-body text-[16px] leading-relaxed">{block}</p>
              )
            ))}
          </section>
        ))}
      </article>
    </main>
  );
}
