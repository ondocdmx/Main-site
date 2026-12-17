import { describe, expect, it } from 'vitest';
import settings from '../../content/settings.json';
import faq from '../../content/faq.json';
import { fillTokens, homeTokens, minPricePerSoup } from './homeCopy';

describe('homeCopy', () => {
  it('precio por sopa más bajo de las soupscripciones: $110', () => {
    expect(minPricePerSoup(settings)).toBe(110);
    expect(minPricePerSoup({})).toBe(0);
  });

  it('llena la copy con la configuración', () => {
    const tokens = homeTokens('2026-11-02', 'es', settings);
    expect(tokens).toMatchObject({
      entrega: 'lunes 2 de noviembre', dias: 'lunes, miércoles y viernes', franjas: '10–14 h y 14–18 h',
      corteDia: 'domingo', corteHora: '23:59', envio: '$50', envioGratis: '$725', llevas: '11', pagas: '10', porSopa: '$110',
    });
    expect(fillTokens('Desde {porSopa} por sopa, cada {dias}. {nada}', tokens)).toBe('Desde $110 por sopa, cada lunes, miércoles y viernes. {nada}');
  });

  it('las preguntas frecuentes no dejan claves sin llenar', () => {
    for (const lang of ['es', 'en'] as const) {
      const tokens = homeTokens('2026-11-02', lang, settings);
      for (const item of faq.preguntas) expect(fillTokens(item.respuesta[lang], tokens)).not.toMatch(/\{\w+\}/);
    }
  });
});
