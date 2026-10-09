const API_URL = 'https://prix-kc.reisrodrigo.com';
const params = new URLSearchParams(window.location.search);
const productId = params.get('productId');
const historyState = { all: [], visible: [], range: '30' };

const money = value => `${Number(value).toFixed(2).replace('.', ',')} €`;
const dateLabel = value => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(value));
const dateTimeLabel = value => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function setupProduct() {
  const title = params.get('title') || 'Produit suivi';
  document.title = `${title} | KC Tracker`;
  document.getElementById('product-title').textContent = title;
  const link = document.getElementById('product-link');
  link.href = params.get('url') || '#';
  const image = document.getElementById('product-image');
  if (params.get('image')) { image.src = params.get('image'); image.hidden = false; } else image.hidden = true;
}

async function loadHistory() {
  if (!productId) throw new Error('Produit introuvable');
  const response = await fetch(`${API_URL}/api/products/${encodeURIComponent(productId)}/history`);
  if (!response.ok) throw new Error('Historique indisponible');
  historyState.all = (await response.json()).filter(entry => Number.isFinite(Number(entry.price)));
  renderStats();
  renderChart();
}

function renderStats() {
  const entries = historyState.all;
  if (!entries.length) return;
  const prices = entries.map(entry => Number(entry.price));
  const low = Math.min(...prices); const high = Math.max(...prices);
  const first = prices[0]; const current = prices[prices.length - 1];
  const lowEntry = entries[prices.indexOf(low)]; const highEntry = entries[prices.indexOf(high)];
  document.getElementById('current-price').textContent = money(current);
  document.getElementById('last-checked').textContent = `Relevé ${dateTimeLabel(entries.at(-1).checked_at)}`;
  document.getElementById('lowest-price').textContent = money(low);
  document.getElementById('lowest-date').textContent = dateLabel(lowEntry.checked_at);
  document.getElementById('highest-price').textContent = money(high);
  document.getElementById('highest-date').textContent = dateLabel(highEntry.checked_at);
  const change = current - first; const changeNode = document.getElementById('price-change');
  changeNode.textContent = `${change > 0 ? '+' : ''}${change.toFixed(2).replace('.', ',')} €`;
  changeNode.style.color = change > 0 ? '#d55d4d' : change < 0 ? '#c9f36b' : '';
  document.getElementById('reading-count').textContent = `${entries.length} relevé${entries.length > 1 ? 's' : ''}`;
  document.getElementById('sale-note').textContent = entries.filter(entry => entry.is_on_sale).length ? 'Prix soldé détecté sur la période' : '';
}

function renderChart() {
  let entries = historyState.all;
  if (historyState.range !== 'all') {
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    startDate.setDate(startDate.getDate() - Number(historyState.range) + 1);
    entries = historyState.all.filter(entry => new Date(entry.checked_at) >= startDate);
  }
  historyState.visible = entries;
  const chart = document.getElementById('price-chart'); const empty = document.getElementById('chart-empty');
  if (!entries.length) { chart.innerHTML = ''; empty.hidden = false; return; } empty.hidden = true;
  const width = 1000, height = 430, left = 58, right = 18, top = 28, bottom = 48;
  const prices = entries.map(entry => Number(entry.price)); const min = Math.min(...prices); const max = Math.max(...prices); const range = max - min || 1;
  const x = index => left + (index / Math.max(entries.length - 1, 1)) * (width - left - right);
  const y = price => top + (1 - (price - min) / range) * (height - top - bottom);
  const points = entries.map((entry, index) => `${x(index)},${y(Number(entry.price))}`).join(' ');
  const area = `${left},${height - bottom} ${points} ${x(entries.length - 1)},${height - bottom}`;
  const ticks = Array.from({ length: 5 }, (_, index) => min + (range * index / 4));
  chart.innerHTML = `${ticks.map(tick => `<line class="grid-line" x1="${left}" x2="${width - right}" y1="${y(tick)}" y2="${y(tick)}"/><text class="axis-label" x="0" y="${y(tick) + 4}">${money(tick)}</text>`).join('')}<polygon class="area" points="${area}"/><polyline class="price-line" points="${points}"/>${entries.map((entry, index) => `<circle class="point" cx="${x(index)}" cy="${y(Number(entry.price))}" r="${entries.length < 80 ? 5 : 3}" data-index="${index}"/>`).join('')}<text class="axis-label" x="${left}" y="${height - 12}">${dateLabel(entries[0].checked_at)}</text><text class="axis-label" text-anchor="end" x="${width - right}" y="${height - 12}">${dateLabel(entries.at(-1).checked_at)}</text>`;
  chart.querySelectorAll('.point').forEach(point => point.addEventListener('mouseenter', showTooltip));
  chart.querySelectorAll('.point').forEach(point => point.addEventListener('mouseleave', () => { document.getElementById('chart-tooltip').style.display = 'none'; }));
  document.getElementById('range-label').textContent = historyState.range === 'all'
    ? `${entries.length} relevés au total`
    : `${historyState.range} derniers jours · ${entries.length} relevé${entries.length > 1 ? 's' : ''}`;
}

function showTooltip(event) {
  const entry = historyState.visible[Number(event.target.dataset.index)]; const tooltip = document.getElementById('chart-tooltip');
  const bounds = document.getElementById('price-chart').getBoundingClientRect(); const pointBounds = event.target.getBoundingClientRect();
  tooltip.innerHTML = `<strong>${money(entry.price)}</strong><br>${dateTimeLabel(entry.checked_at)}${entry.is_on_sale ? '<br>Prix soldé' : ''}`;
  tooltip.style.left = `${pointBounds.left - bounds.left + pointBounds.width / 2}px`; tooltip.style.top = `${pointBounds.top - bounds.top}px`; tooltip.style.display = 'block';
}

document.querySelectorAll('.range-tabs button').forEach(button => button.addEventListener('click', () => { document.querySelector('.range-tabs .active').classList.remove('active'); button.classList.add('active'); historyState.range = button.dataset.range; renderChart(); }));
setupProduct();
loadHistory().catch(error => { document.getElementById('chart-empty').hidden = false; document.getElementById('chart-empty').textContent = error.message; document.getElementById('page-status').textContent = 'Le service historique ne répond pas actuellement.'; document.getElementById('page-status').classList.add('error'); });
