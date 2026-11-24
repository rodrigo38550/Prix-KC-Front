// API_URL et prixKcApi viennent de ../config.js
const params = new URLSearchParams(window.location.search);
const productId = params.get('productId');
const targetParam = params.get('target');
const targetPrice = targetParam !== null && targetParam !== '' && Number.isFinite(Number(targetParam)) ? Number(targetParam) : null;
const historyState = { all: [], visible: [], range: '30' };

const money = value => `${Number(value).toFixed(2).replace('.', ',')} €`;
const dateLabel = value => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(value));
const dateTimeLabel = value => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function setupProduct() {
  const title = params.get('title') || 'Produit suivi';
  document.title = `${title} | Prix KC`;
  document.getElementById('product-title').textContent = title;
  const link = document.getElementById('product-link');
  const url = params.get('url') || '';
  link.href = /^https:\/\//.test(url) ? url : '#';
  const image = document.getElementById('product-image');
  const imageUrl = params.get('image') || '';
  if (/^https:\/\//.test(imageUrl)) { image.src = imageUrl; image.hidden = false; } else image.hidden = true;
}

async function loadHistory() {
  if (!productId) throw new Error('Produit introuvable');
  const res = await prixKcApi(`/api/products/${encodeURIComponent(productId)}/history`);
  if (res.status === 404) throw Object.assign(new Error("Pas encore d'historique : le premier relevé arrive au prochain passage du robot."), { soft: true });
  if (!res.ok || !Array.isArray(res.data)) throw new Error(res.error || 'Historique indisponible');
  historyState.all = res.data.filter(entry => Number.isFinite(Number(entry.price)));
  renderStats();
  renderChart();
}

function renderStats() {
  const entries = historyState.all;
  if (!entries.length) return;
  const prices = entries.map(entry => Number(entry.price));
  const low = Math.min(...prices); const high = Math.max(...prices);
  const first = prices[0]; const current = prices[prices.length - 1];
  const lowEntry = entries[prices.lastIndexOf(low)]; const highEntry = entries[prices.lastIndexOf(high)];
  document.getElementById('current-price').textContent = money(current);
  document.getElementById('last-checked').textContent = `Relevé ${dateTimeLabel(entries.at(-1).checked_at)}`;
  document.getElementById('lowest-price').textContent = money(low);
  document.getElementById('lowest-date').textContent = dateLabel(lowEntry.checked_at);
  document.getElementById('highest-price').textContent = money(high);
  document.getElementById('highest-date').textContent = dateLabel(highEntry.checked_at);
  const change = current - first; const changeNode = document.getElementById('price-change');
  changeNode.textContent = `${change > 0 ? '+' : ''}${change.toFixed(2).replace('.', ',')} €`;
  changeNode.style.color = change > 0 ? '#d55d4d' : change < 0 ? '#1b7f61' : '';
  document.getElementById('reading-count').textContent = `${entries.length} relevé${entries.length > 1 ? 's' : ''}`;

  const notes = [];
  if (entries.some(entry => entry.is_on_sale)) notes.push('Prix soldé détecté sur la période');
  if (targetPrice !== null) {
    notes.push(current <= targetPrice
      ? `🎯 Prix cible atteint (${money(targetPrice)})`
      : `Alerte à ${money(targetPrice)} · encore ${money(current - targetPrice)}`);
  }
  document.getElementById('sale-note').textContent = notes.join(' · ');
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
  if (!entries.length) { chart.innerHTML = ''; empty.hidden = false; empty.textContent = 'Aucun relevé sur cette période.'; return; } empty.hidden = true;

  const width = 1000, height = 430, left = 58, right = 18, top = 28, bottom = 48;
  const prices = entries.map(entry => Number(entry.price));
  // La ligne cible est incluse dans l'échelle si elle reste raisonnablement proche des prix.
  const showTarget = targetPrice !== null && targetPrice >= Math.min(...prices) * 0.6;
  const scalePrices = showTarget ? [...prices, targetPrice] : prices;
  let min = Math.min(...scalePrices); let max = Math.max(...scalePrices);
  if (min === max) { min -= 1; max += 1; }
  const range = max - min;

  // Axe X proportionnel au temps : un trou de 3 jours se voit comme tel.
  const times = entries.map(entry => new Date(entry.checked_at).getTime());
  const t0 = times[0]; const tSpan = times.at(-1) - t0 || 1;
  const x = index => entries.length === 1 ? (left + width - right) / 2 : left + ((times[index] - t0) / tSpan) * (width - left - right);
  const y = price => top + (1 - (price - min) / range) * (height - top - bottom);

  const points = entries.map((entry, index) => `${x(index).toFixed(1)},${y(Number(entry.price)).toFixed(1)}`).join(' ');
  const area = `${x(0).toFixed(1)},${height - bottom} ${points} ${x(entries.length - 1).toFixed(1)},${height - bottom}`;
  const ticks = Array.from({ length: 5 }, (_, index) => min + (range * index / 4));
  const targetSvg = showTarget
    ? `<line class="target-line" x1="${left}" x2="${width - right}" y1="${y(targetPrice)}" y2="${y(targetPrice)}"/><text class="target-label" text-anchor="end" x="${width - right}" y="${y(targetPrice) - 6}">Alerte ${money(targetPrice)}</text>`
    : '';

  chart.innerHTML = `${ticks.map(tick => `<line class="grid-line" x1="${left}" x2="${width - right}" y1="${y(tick)}" y2="${y(tick)}"/><text class="axis-label" x="0" y="${y(tick) + 4}">${money(tick)}</text>`).join('')}${targetSvg}<polygon class="area" points="${area}"/><polyline class="price-line" points="${points}"/>${entries.map((entry, index) => `<circle class="point${entry.is_on_sale ? ' sale' : ''}" cx="${x(index).toFixed(1)}" cy="${y(Number(entry.price)).toFixed(1)}" r="${entries.length < 80 ? 5 : 3}" data-index="${index}"/>`).join('')}<text class="axis-label" x="${left}" y="${height - 12}">${dateLabel(entries[0].checked_at)}</text><text class="axis-label" text-anchor="end" x="${width - right}" y="${height - 12}">${dateLabel(entries.at(-1).checked_at)}</text>`;
  chart.querySelectorAll('.point').forEach(point => point.addEventListener('mouseenter', showTooltip));
  chart.querySelectorAll('.point').forEach(point => point.addEventListener('mouseleave', () => { document.getElementById('chart-tooltip').style.display = 'none'; }));
  document.getElementById('range-label').textContent = historyState.range === 'all'
    ? `${entries.length} relevés au total`
    : `${historyState.range} derniers jours · ${entries.length} relevé${entries.length > 1 ? 's' : ''}`;
}

function showTooltip(event) {
  const entry = historyState.visible[Number(event.target.dataset.index)]; const tooltip = document.getElementById('chart-tooltip');
  const bounds = document.getElementById('price-chart').getBoundingClientRect(); const pointBounds = event.target.getBoundingClientRect();
  tooltip.replaceChildren();
  const strong = document.createElement('strong'); strong.textContent = money(entry.price);
  tooltip.append(strong, document.createElement('br'), dateTimeLabel(entry.checked_at));
  if (entry.is_on_sale) {
    tooltip.append(document.createElement('br'), entry.compare_at_price ? `Soldé (au lieu de ${money(entry.compare_at_price)})` : 'Prix soldé');
  }
  tooltip.style.left = `${pointBounds.left - bounds.left + pointBounds.width / 2}px`; tooltip.style.top = `${pointBounds.top - bounds.top}px`; tooltip.style.display = 'block';
}

document.querySelectorAll('.range-tabs button').forEach(button => button.addEventListener('click', () => { document.querySelector('.range-tabs .active').classList.remove('active'); button.classList.add('active'); historyState.range = button.dataset.range; renderChart(); }));
setupProduct();
loadHistory().catch(error => { document.getElementById('chart-empty').hidden = false; document.getElementById('chart-empty').textContent = error.message; if (error.soft) return; document.getElementById('page-status').textContent = 'Le service historique ne répond pas actuellement.'; document.getElementById('page-status').classList.add('error'); });
