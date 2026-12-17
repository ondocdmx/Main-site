// Registra cada código postal que alguien escribe en el sitio (carrito, soupscripción, regalo, activación),
// para saber a qué zonas conviene llegar después. Solo el código, sin datos personales: api/log-postal.ts
// lo suma en la pestaña "Códigos postales" de la hoja. Una vez por código y lugar en cada visita.
import { useEffect, useRef } from 'react';

export type PostalOrigin = 'carrito' | 'soupscripción' | 'regalo' | 'activación';

const sent = new Set<string>();

export function usePostalLog(postal: string, origin: PostalOrigin): void {
  // El código guardado de una visita anterior (carrito, soupscripción) no cuenta: solo lo que se escribe.
  const initial = useRef(postal);
  useEffect(() => {
    if (!/^\d{5}$/.test(postal) || postal === initial.current) return;
    initial.current = '';
    const key = `${origin}|${postal}`;
    // Espera a que deje de escribir; si cambia el código antes, no se manda.
    const id = setTimeout(() => {
      try {
        if (sent.has(key) || sessionStorage.getItem(`ondo_cp_${key}`)) return;
        sessionStorage.setItem(`ondo_cp_${key}`, '1');
      } catch { if (sent.has(key)) return; }
      sent.add(key);
      fetch('/api/log-postal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postal, origin }),
        keepalive: true,
      }).catch(() => { /* no bloquea nada */ });
    }, 800);
    return () => clearTimeout(id);
  }, [postal, origin]);
}
