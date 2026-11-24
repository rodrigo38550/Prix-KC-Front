// Widget injecté sur les pages produit (API_URL, prixKcApi et formatPrice viennent de config.js).
const siteKey = window.location.hostname.includes('karminecorp.fr') ? 'karmine' : 'fulllife';

(async function initTracker() {
  if (document.querySelector('.kcorp-tracker-box')) return;

  // Shopify expose les données du produit via l'URL + .js
  const productHandle = window.location.pathname.split('/products/')[1]?.split('/')[0]?.split('?')[0];
  if (!productHandle) return;

  try {
    const shopifyData = await fetch(`/products/${productHandle}.js`).then(r => r.json());
    if (!shopifyData || !shopifyData.id) return;

    const productId = `${siteKey}_${shopifyData.id}`;
    const { token } = await chrome.storage.local.get('token');

    const [historyRes, favoritesRes] = await Promise.all([
      prixKcApi(`/api/products/${encodeURIComponent(productId)}/history`),
      token ? prixKcApi('/api/favorites', { token }) : Promise.resolve(null)
    ]);

    const history = historyRes.ok && Array.isArray(historyRes.data) ? historyRes.data : [];
    const favorite = favoritesRes?.ok && Array.isArray(favoritesRes.data)
      ? favoritesRes.data.find(fav => fav.external_id === productId)
      : null;

    injectWidget({ product: shopifyData, productId, handle: productHandle, history, favorite });
  } catch (err) {
    console.error('[Prix KC] Erreur chargement produit:', err);
  }
})();

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function injectWidget({ product, productId, handle, history, favorite }) {
  // Trouver la zone d'achat du site marchand
  const form = document.querySelector('form[action*="/cart/add"]') || document.querySelector('.product-form');
  if (!form) return;

  const currentPrice = product.price / 100;
  let targetPrice = favorite?.target_price != null ? Number(favorite.target_price) : null;

  const widget = el('div', 'kcorp-tracker-box');

  // En-tête
  const header = el('div', 'kcorp-header');
  header.append(el('span', 'kcorp-tag', '⚡ Prix KC'), el('span', 'kcorp-price', formatPrice(currentPrice)));

  // Résumé historique
  const prices = history.map(h => Number(h.price)).filter(Number.isFinite);
  const summary = el('div', 'kcorp-summary');
  if (prices.length >= 2) {
    const low = Math.min(...prices);
    summary.textContent = currentPrice <= low
      ? '🟢 Prix le plus bas jamais relevé'
      : `Plus bas relevé : ${formatPrice(low)}`;
  }

  // Graphique + lien historique
  const chartRow = el('div', 'kcorp-chart-row');
  const chart = el('div', 'kcorp-chart');
  const historyLink = el('a', 'kcorp-history-btn', 'Historique complet');
  historyLink.target = '_blank';
  historyLink.rel = 'noopener noreferrer';
  chartRow.append(chart, historyLink);

  // Actions
  const actions = el('div', 'kcorp-actions');
  const input = el('input');
  input.type = 'number';
  input.min = '0';
  input.step = '0.5';
  input.placeholder = 'Prix alerte (€)';
  input.setAttribute('aria-label', 'Prix cible pour l\'alerte');
  input.value = (targetPrice ?? Math.floor(currentPrice * 0.9)).toFixed(2);
  const button = el('button', 'kcorp-btn');
  button.type = 'button';
  actions.append(input, button);

  const statusMsg = el('div', 'kcorp-status-msg');

  widget.append(header, summary, chartRow, actions, statusMsg);
  form.parentNode.insertBefore(widget, form.nextSibling);

  function refresh() {
    chart.innerHTML = generateSvgChart(history, targetPrice);
    button.textContent = targetPrice !== null ? '🔔 Mettre à jour l\'alerte' : '⭐ Suivre le prix';
    const params = new URLSearchParams({
      productId,
      title: product.title,
      url: window.location.href.split('?')[0],
      image: (product.featured_image || product.images?.[0] || '').replace(/^\/\//, 'https://')
    });
    if (targetPrice !== null) params.set('target', String(targetPrice));
    historyLink.href = chrome.runtime.getURL(`popup/graph.html?${params}`);
  }

  function setStatus(text, kind) {
    statusMsg.textContent = text;
    statusMsg.className = `kcorp-status-msg ${kind || ''}`;
  }

  button.addEventListener('click', async () => {
    const value = parseFloat(String(input.value).replace(',', '.'));
    if (!Number.isFinite(value) || value < 0) {
      setStatus('Saisissez un prix cible valide.', 'error');
      return;
    }

    const { token } = await chrome.storage.local.get('token');
    if (!token) {
      setStatus("Connectez-vous via l'icône de l'extension pour suivre cet article.", 'error');
      return;
    }

    button.disabled = true;
    setStatus('Enregistrement…');
    const res = await prixKcApi('/api/favorites', {
      token,
      method: 'POST',
      body: {
        productId,
        site: siteKey,
        handle,
        url: window.location.href.split('?')[0],
        targetPrice: value
      }
    });
    button.disabled = false;

    if (res.ok) {
      targetPrice = value;
      refresh();
      setStatus(value >= currentPrice
        ? `✅ Alerte enregistrée : le prix actuel est déjà sous ${formatPrice(value)} !`
        : `✅ Alerte enregistrée sous ${formatPrice(value)}.`, 'ok');
      chrome.runtime.sendMessage({ type: 'prix-kc-refresh' }).catch(() => {});
    } else if (res.status === 401) {
      await chrome.storage.local.remove(['token', 'userEmail']);
      setStatus('Session expirée : reconnectez-vous via l\'icône de l\'extension.', 'error');
    } else {
      setStatus(res.error || "Erreur lors de l'enregistrement.", 'error');
    }
  });

  refresh();
  if (targetPrice !== null) setStatus(`✅ Suivi · alerte sous ${formatPrice(targetPrice)}`, 'ok');
}

function generateSvgChart(history, targetPrice) {
  const entries = (history || [])
    .map(h => ({ price: Number(h.price), time: new Date(h.checked_at).getTime() }))
    .filter(e => Number.isFinite(e.price) && Number.isFinite(e.time));

  if (entries.length < 2) {
    return '<div class="kcorp-chart-empty">Historique en cours de collecte…</div>';
  }

  const width = 280;
  const height = 70;
  const prices = entries.map(e => e.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const t0 = entries[0].time;
  const tSpan = entries.at(-1).time - t0 || 1;

  const x = t => ((t - t0) / tSpan) * (width - 20) + 10;
  const y = p => height - 10 - ((p - min) / range) * (height - 20);

  const points = entries.map(e => `${x(e.time).toFixed(1)},${y(e.price).toFixed(1)}`).join(' ');

  let targetLine = '';
  if (targetPrice !== null && targetPrice >= min && targetPrice <= max) {
    const ty = y(targetPrice).toFixed(1);
    targetLine = `<line x1="10" x2="${width - 10}" y1="${ty}" y2="${ty}" stroke="#22c55e" stroke-width="1" stroke-dasharray="4 3"/>`;
  }

  return `
    <svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Évolution du prix">
      ${targetLine}
      <polyline fill="none" stroke="#0284c7" stroke-width="2" points="${points}" />
      <text x="10" y="12" fill="#64748b" font-size="10">Max : ${formatPrice(max)}</text>
      <text x="10" y="${height - 2}" fill="#64748b" font-size="10">Min : ${formatPrice(min)}</text>
    </svg>
  `;
}
