// Abre el pago de Stripe de la soupscripción o del regalo. El servidor pone el precio.
export async function openClubCheckout(endpoint: string, body: Record<string, unknown>): Promise<{ error?: string; choices?: string[] }> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin: window.location.origin, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.url) {
      window.location.href = data.url;
      return {};
    }
    return { error: data.error || 'error', choices: data.choices };
  } catch {
    return { error: 'error' };
  }
}
