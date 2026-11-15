const API_URL = 'https://prix-kc.reisrodrigo.com';
const siteKey = window.location.hostname.includes('karminecorp.fr') ? 'karmine' : 'fulllife';

(async function initTracker() {
  // Shopify expose les données du produit via l'URL + .js
  const productHandle = window.location.pathname.split('/products/')[1]?.split('/')[0]?.split('?')[0];
  if (!productHandle) return;

  try {
    const shopifyData = await fetch(`/products/${productHandle}.js`).then(r => r.json());
    if (!shopifyData || !shopifyData.id) return;

    // Récupérer l'historique depuis notre API Homelab
    const historyRes = await fetch(`${API_URL}/api/products/${siteKey}_${shopifyData.id}/history`);
    const historyData = historyRes.ok ? await historyRes.json() : [];

    injectWidget(shopifyData, historyData);
  } catch (err) {
    console.error('[KCorp Tracker] Erreur chargement produit:', err);
  }
})();

function injectWidget(product, history) {
  // Trouver la zone d'achat du site marchand
  const form = document.querySelector('form[action*="/cart/add"]') || document.querySelector('.product-form');
  if (!form) return;

  const widget = document.createElement('div');
  widget.className = 'kcorp-tracker-box';
  
  const currentPrice = (product.price / 100).toFixed(2);
  const historyParams = new URLSearchParams({
    productId: `${siteKey}_${product.id}`,
    title: product.title,
    url: window.location.href,
    image: (product.featured_image || product.images?.[0] || '').replace(/^\/\//, 'https://')
  });
  const historyUrl = chrome.runtime.getURL(`popup/graph.html?${historyParams}`);

  widget.innerHTML = `
    <div class="kcorp-header">
      <span class="kcorp-tag">⚡ Tracker KCorp</span>
      <span class="kcorp-price">${currentPrice} €</span>
    </div>
    
    <div class="kcorp-chart-row">
      <div class="kcorp-chart">
        ${generateSvgChart(history)}
      </div>
      <a class="kcorp-history-btn" href="${historyUrl}" target="_blank" rel="noopener noreferrer">
        Historique complet
      </a>
    </div>

    <div class="kcorp-actions">
      <input type="number" id="kcorp-target-price" placeholder="Prix alerte (€)" step="0.5" value="${currentPrice}">
      <button id="kcorp-fav-btn" class="kcorp-btn">⭐ Suivre le prix</button>
    </div>
    <div id="kcorp-status-msg"></div>
  `;

  form.parentNode.insertBefore(widget, form.nextSibling);

  // Gestion du clic Favori
  document.getElementById('kcorp-fav-btn').addEventListener('click', async () => {
    const statusMsg = document.getElementById('kcorp-status-msg');
    const targetPrice = parseFloat(document.getElementById('kcorp-target-price').value);

    const { token } = await chrome.storage.local.get('token');
    if (!token) {
      statusMsg.style.color = '#ef4444';
      statusMsg.textContent = "Connectez-vous via l'extension pour suivre cet article.";
      return;
    }

    try {
      const resp = await fetch(`${API_URL}/api/favorites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          productId: `${siteKey}_${product.id}`,
          title: product.title,
          url: window.location.href,
          targetPrice: targetPrice,
          currentPrice: parseFloat(currentPrice)
        })
      });

      if (resp.ok) {
        statusMsg.style.color = '#22c55e';
        statusMsg.textContent = '✅ Produit ajouté à vos alertes !';
      } else {
        throw new Error();
      }
    } catch {
      statusMsg.style.color = '#ef4444';
      statusMsg.textContent = "Erreur lors de l'enregistrement.";
    }
  });
}

function generateSvgChart(history) {
  if (!history || history.length < 2) {
    return `<div style="text-align:center;color:#888;font-size:12px;padding:12px;">Historique en cours de collecte...</div>`;
  }

  const width = 280;
  const height = 70;
  const prices = history.map(h => parseFloat(h.price));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const points = prices.map((p, index) => {
    const x = (index / (prices.length - 1)) * (width - 20) + 10;
    const y = height - 10 - ((p - min) / range) * (height - 20);
    return `${x},${y}`;
  }).join(' ');

  return `
    <svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}">
      <polyline fill="none" stroke="#0284c7" stroke-width="2" points="${points}" />
      <text x="10" y="12" fill="#64748b" font-size="10">Max: ${max}€</text>
      <text x="10" y="${height - 2}" fill="#64748b" font-size="10">Min: ${min}€</text>
    </svg>
  `;
}