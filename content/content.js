const API_BASE = 'https://prix-kc.reisrodrigo.com/api';

(async function initTracker() {
  // 1. Extraire le Handle du produit depuis l'URL
  const pathname = window.location.pathname;
  const match = pathname.match(/\/products\/([^\/\?]+)/);
  if (!match) return;
  const handle = match[1];

  const site = window.location.hostname.includes('fulllife') || window.location.hostname.includes('full.life')
    ? 'fulllife'
    : 'karmine';

  try {
    // 2. Récupérer les données du produit depuis notre API Homelab
    const res = await fetch(`${API_BASE}/products/lookup?site=${site}&handle=${handle}`);
    if (!res.ok) return; // Produit non encore indexé par le scraper
    const product = await res.json();

    // 3. Récupérer l'historique des prix
    const histRes = await fetch(`${API_BASE}/products/${product.id}/history`);
    const history = await histRes.json();

    renderTrackerWidget(product, history);
  } catch (e) {
    console.error('[KCorp Tracker]', e);
  }
})();

function renderTrackerWidget(product, history) {
  // Trouver un emplacement cible dans la page (près du bouton Ajouter au panier)
  const targetForm = document.querySelector('form[action*="/cart/add"]') || document.body;

  const box = document.createElement('div');
  box.id = 'kc-tracker-box';

  // Génération d'une courbe SVG simple et ultra-légère sans librairie externe
  const chartSvg = generateSvgChart(history);

  box.innerHTML = `
    <h4>📊 Historique des Prix (Homelab Tracker)</h4>
    <div class="kc-chart-container">
      ${chartSvg}
    </div>
    <div style="display: flex; align-items: center; margin-top: 10px;">
      <input type="number" id="kc-target-price" class="kc-input" placeholder="Prix visé" />
      <button id="kc-fav-btn" class="kc-btn">🔔 Suivre le prix</button>
      <span id="kc-fav-msg" style="margin-left: 10px; font-size: 12px;"></span>
    </div>
  `;

  targetForm.parentNode.insertBefore(box, targetForm);

  document.getElementById('kc-fav-btn').addEventListener('click', async () => {
    const { token } = await chrome.storage.local.get('token');
    const msg = document.getElementById('kc-fav-msg');
    
    if (!token) {
      msg.style.color = '#f87171';
      msg.textContent = 'Ouvrez l’extension pour vous connecter.';
      return;
    }

    const targetPrice = document.getElementById('kc-target-price').value || null;

    try {
      const resp = await fetch(`${API_BASE}/favorites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ productId: product.id, targetPrice })
      });

      if (resp.ok) {
        msg.style.color = '#4ade80';
        msg.textContent = 'Produit suivi avec succès !';
      }
    } catch (err) {
      msg.style.color = '#f87171';
      msg.textContent = 'Erreur lors de l’ajout.';
    }
  });
}

function generateSvgChart(history) {
  if (!history || history.length < 2) {
    return `<div style="padding:10px;text-align:center;color:#94a3b8;font-size:12px;">Historique en cours de constitution...</div>`;
  }

  const width = 300;
  const height = 80;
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
    <svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" style="overflow:visible;">
      <polyline fill="none" stroke="#38bdf8" stroke-width="2" points="${points}" />
      <text x="10" y="15" fill="#94a3b8" font-size="10">Max: ${max}€</text>
      <text x="10" y="${height - 2}" fill="#94a3b8" font-size="10">Min: ${min}€</text>
    </svg>
  `;
}