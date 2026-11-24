// Configuration partagée par le popup, la page historique, le widget et le service worker.
// Pour tester avec une API locale : remplacer par 'http://localhost:3000'
// (et ajouter "http://localhost:3000/*" dans host_permissions du manifest).
const API_URL = 'https://prix-kc.reisrodrigo.com';

// Appel à l'API avec gestion uniforme des erreurs.
// Renvoie { ok, status, data, error } sans jamais lever d'exception.
async function prixKcApi(path, { token, method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch { /* réponse vide */ }
    return {
      ok: res.ok,
      status: res.status,
      data,
      error: res.ok ? null : (data?.error || data?.message || `Erreur ${res.status}`)
    };
  } catch {
    return { ok: false, status: 0, data: null, error: 'Serveur injoignable. Vérifiez votre connexion.' };
  }
}

function formatPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) ? `${n.toFixed(2).replace('.', ',')} €` : '—';
}
