// Utilitaires partagés par le widget, le popup, la page historique et le service worker.
// API_URL et prixKcApi viennent de config.js.

/* ---------- DOM ---------- */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const ICON_PATHS = {
  bell: ['M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9', 'M10 20a2.2 2.2 0 0 0 4 0'],
  chart: ['M4 4v16h16', 'M8 15l4-5 3 3 5-7'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6.5 7l1 13h9l1-13', 'M10 11v5', 'M14 11v5'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  tag: ['M4 4h8l8 8-8 8-8-8z', 'M8.5 8.5h.01']
};

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const attributes = {
    viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor',
    'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'icon'
  };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, value);
  for (const d of ICON_PATHS[name]) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/* ---------- Prix et dates ---------- */

const hasPrice = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));

function formatPrice(value) {
  return hasPrice(value) ? `${Number(value).toFixed(2).replace('.', ',')} €` : '—';
}

// Accepte « 22 », « 22,5 », « 22.50 » ou « 22,50 € ». Renvoie null si la saisie n'est pas un prix.
function parsePrice(text) {
  const clean = String(text).replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const value = Number(clean);
  return value > 0 && value <= 100000 ? value : null;
}

const toInputPrice = (value) => Number(value).toFixed(2).replace('.', ',');

const formatDate = (value) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(value));
const formatDateTime = (value) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function daysSince(value) {
  const start = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.max(0, Math.round((start(new Date()) - start(new Date(value))) / 86_400_000));
}

function formatAgo(value) {
  const days = daysSince(value);
  if (days === 0) return "aujourd'hui";
  return days === 1 ? 'hier' : `il y a ${days} jours`;
}

// Au-delà de ce délai, on signale que le prix affiché peut être dépassé.
const STALE_AFTER_DAYS = 3;

/* ---------- Historique ---------- */

function normalizeHistory(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => hasPrice(row.price))
    .map((row) => ({
      price: Number(row.price),
      compareAt: hasPrice(row.compare_at_price) ? Number(row.compare_at_price) : null,
      onSale: Boolean(row.is_on_sale),
      time: new Date(row.checked_at).getTime()
    }))
    .filter((entry) => Number.isFinite(entry.time))
    .sort((a, b) => a.time - b.time);
}

// Résume en une phrase si le prix actuel est intéressant par rapport aux relevés.
function priceVerdict(currentPrice, entries) {
  if (!entries.length) return { kind: 'none', text: 'Pas encore de relevé pour cet article.' };

  const prices = entries.map((entry) => entry.price);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const lowEntry = entries[prices.lastIndexOf(low)];

  if (low === high && currentPrice === low) {
    return { kind: 'stable', text: `Prix inchangé depuis le premier relevé (${formatDate(entries[0].time)}).` };
  }
  if (currentPrice <= low) return { kind: 'good', text: 'Au plus bas depuis le début du suivi.' };
  const gap = `${formatPrice(currentPrice - low)} de plus que le plus bas (${formatPrice(low)} le ${formatDate(lowEntry.time)}).`;
  return { kind: currentPrice >= high ? 'high' : 'mid', text: gap };
}

/* ---------- Produits ---------- */

function productImage(url, width) {
  const absolute = String(url || '').replace(/^\/\//, 'https://');
  if (!absolute.startsWith('https://')) return '';
  if (!width || !absolute.startsWith('https://cdn.shopify.com/')) return absolute;
  const sized = new URL(absolute);
  sized.searchParams.set('width', String(width));
  return sized.href;
}

function historyQuery({ productId, title, url, image }) {
  return new URLSearchParams({ productId, title, url, image: productImage(image) }).toString();
}

/* ---------- Session et favoris ---------- */

// Appel authentifié. Si la session a expiré, le jeton est effacé et toutes les vues en sont
// informées par chrome.storage.onChanged.
async function authApi(path, options = {}) {
  const { token } = await chrome.storage.local.get('token');
  if (!token) return { ok: false, status: 401, data: null, error: 'Connexion nécessaire.' };

  const res = await prixKcApi(path, { ...options, token });
  if (res.status === 401) {
    const latest = await chrome.storage.local.get('token');
    if (latest.token === token) {
      await chrome.storage.local.set({ sessionExpired: true });
      await chrome.storage.local.remove(['token', 'favoritesCache']);
    }
    return { ...res, error: 'Session expirée, reconnectez-vous.' };
  }
  return res;
}

// Charge les favoris et les garde en cache : le popup s'affiche ainsi immédiatement,
// et le widget comme la page historique suivent les changements faits ailleurs.
async function fetchFavorites() {
  const res = await authApi('/api/favorites');
  if (!res.ok) return res;
  if (!Array.isArray(res.data)) return { ...res, ok: false, error: 'Réponse inattendue du serveur.' };

  const { token } = await chrome.storage.local.get('token');
  if (token) await chrome.storage.local.set({ favoritesCache: { items: res.data, at: Date.now() } });
  return res;
}

const saveFavorite = (body) => authApi('/api/favorites', { method: 'POST', body });
const removeFavorite = (productId) => authApi(`/api/favorites/${encodeURIComponent(productId)}`, { method: 'DELETE' });

// Demande au service worker de relire les favoris (badge, notifications, cache).
function requestRefresh() {
  chrome.runtime.sendMessage({ type: 'prix-kc-refresh' }).catch(() => {});
}
