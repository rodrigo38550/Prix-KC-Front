// prixKcApi vient de ../config.js, createPriceChart de ../shared/chart.js, le reste de ../shared/utils.js
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const productId = params.get('productId');
const productUrl = /^https:\/\//.test(params.get('url') || '') ? params.get('url') : '';

const chart = createPriceChart($('price-chart'));
let entries = [];
let range = '30';
let favorite = null; // null = non suivi
let connected = false;
let pendingTarget = null; // alerte à créer dès que la connexion est faite

const target = () => (hasPrice(favorite?.target_price) ? Number(favorite.target_price) : null);
const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`;

/* ---------- Produit et résumé ---------- */

function setupProduct() {
  const title = params.get('title') || 'Produit suivi';
  document.title = `${title} | Prix KC`;
  $('product-title').textContent = title;
  $('product-link').hidden = !productUrl;
  if (productUrl) $('product-link').href = productUrl;

  const source = productImage(params.get('image'), 296);
  if (source) {
    $('product-image').addEventListener('error', () => { $('product-image').hidden = true; });
    $('product-image').src = source;
    $('product-image').hidden = false;
  }
}

function renderStats() {
  const prices = entries.map((entry) => entry.price);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const current = prices.at(-1);
  const change = current - prices[0];
  const lastTime = entries.at(-1).time;

  $('current-price').textContent = formatPrice(current);
  $('last-checked').textContent = `Relevé ${formatAgo(lastTime)}`;
  $('last-checked').title = formatDateTime(lastTime);
  $('last-checked').className = daysSince(lastTime) >= STALE_AFTER_DAYS ? 'stale' : '';
  $('lowest-price').textContent = formatPrice(low);
  $('lowest-date').textContent = `Le ${formatDate(entries[prices.lastIndexOf(low)].time)}`;
  $('highest-price').textContent = formatPrice(high);
  $('highest-date').textContent = `Le ${formatDate(entries[prices.lastIndexOf(high)].time)}`;
  $('price-change').textContent = change === 0 ? 'Aucune'
    : `${change > 0 ? '+' : '−'}${formatPrice(Math.abs(change))}`;
  $('change-since').textContent = `Depuis le ${formatDate(entries[0].time)}`;

  const verdict = priceVerdict(current, entries);
  $('verdict').textContent = verdict.text;
  $('verdict').className = `verdict ${verdict.kind}`;
}

/* ---------- Graphique ---------- */

function entriesIn(period) {
  if (period === 'all') return entries;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - Number(period) + 1);
  return entries.filter((entry) => entry.time >= start.getTime());
}

function renderChart() {
  document.querySelectorAll('.range-tabs button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.range === range));
  });
  const visible = entriesIn(range);
  $('range-label').textContent = plural(visible.length, 'relevé');
  $('price-chart').hidden = !visible.length;
  $('chart-legend').hidden = !visible.some((entry) => entry.onSale);
  $('chart-empty').hidden = visible.length > 0;
  $('retry').hidden = true;
  if (!visible.length) $('chart-message').textContent = `Aucun relevé sur les ${range} derniers jours. Essayez une période plus longue.`;
  chart.update({ entries: visible, target: target() });
}

// Une ligne par période où le prix n'a pas bougé : des centaines de relevés identiques n'apprennent rien.
function renderTable() {
  const periods = [];
  for (const entry of entries) {
    const last = periods.at(-1);
    if (last && last.price === entry.price && last.compareAt === entry.compareAt) {
      last.to = entry.time;
      last.count += 1;
    } else {
      periods.push({ price: entry.price, compareAt: entry.compareAt, from: entry.time, to: entry.time, count: 1 });
    }
  }
  $('readings-body').replaceChildren(...periods.reverse().map((period) => {
    const row = el('tr');
    row.append(
      el('td', '', formatDateTime(period.from)),
      el('td', '', formatDateTime(period.to)),
      el('td', 'num', formatPrice(period.price)),
      el('td', 'num', formatPrice(period.compareAt)),
      el('td', 'num', String(period.count))
    );
    return row;
  }));
  $('readings').hidden = false;
}

async function loadHistory() {
  $('chart-empty').hidden = true;
  $('price-chart').hidden = false;
  $('price-chart').classList.add('loading');
  const res = productId
    ? await prixKcApi(`/api/products/${encodeURIComponent(productId)}/history`)
    : { ok: false, status: 0, error: "Ouvrez l'historique depuis un article suivi ou une fiche produit." };
  $('price-chart').classList.remove('loading');

  entries = res.ok ? normalizeHistory(res.data) : [];
  if (!entries.length) {
    const noReading = res.ok || res.status === 404;
    $('price-chart').hidden = true;
    $('chart-empty').hidden = false;
    $('chart-message').textContent = noReading
      ? 'Pas encore de relevé pour cet article. Le premier arrivera au prochain passage du robot.'
      : res.error;
    $('retry').hidden = noReading || !productId;
    document.querySelector('.range-tabs').hidden = true;
    return;
  }

  document.querySelector('.range-tabs').hidden = false;
  // Période de départ : la plus courte, à partir de 30 jours, qui montre au moins deux relevés.
  range = ['30', '90'].find((period) => entriesIn(period).length > 1) || 'all';
  renderStats();
  renderChart();
  renderTable();
  renderAlert();
}

/* ---------- Alerte ---------- */

function setAlertStatus(text, kind = '') {
  $('alert-status').textContent = text;
  $('alert-status').className = `alert-status ${kind}`;
}

function renderAlert() {
  const current = entries.at(-1)?.price ?? null;
  const value = target();
  let text = connected ? 'Aucune alerte sur cet article.' : 'Connectez-vous pour recevoir une notification quand le prix baisse.';
  if (value !== null) {
    text = `Vous serez prévenu sous ${formatPrice(value)}`;
    if (current !== null) text = current <= value ? `Le prix est passé sous ${formatPrice(value)}.` : `${text}, soit ${formatPrice(current - value)} de moins que le prix actuel.`;
  }
  $('alert-title').textContent = value !== null && current !== null && current <= value ? 'Alerte atteinte' : 'Alerte de prix';
  $('alert-text').textContent = text;
  $('alert-save').textContent = value === null ? "Créer l'alerte" : 'Modifier';
  $('alert-remove').hidden = value === null;

  if (document.activeElement !== $('alert-input')) {
    const suggestion = value ?? (current === null ? null : Math.max(0.5, Math.floor(current * 0.9)));
    $('alert-input').value = suggestion === null ? '' : toInputPrice(suggestion);
  }
  if (entries.length) chart.update({ entries: entriesIn(range), target: value });
}

async function askLogin(value) {
  pendingTarget = value;
  setAlertStatus("Connectez-vous dans la fenêtre Prix KC : l'alerte sera créée aussitôt.");
  await chrome.runtime.sendMessage({ type: 'prix-kc-open-popup' });
}

async function saveAlert(value) {
  if (!connected) return askLogin(value);
  $('alert-save').disabled = true;
  const res = await saveFavorite({ productId, url: productUrl, targetPrice: value });
  $('alert-save').disabled = false;
  if (res.status === 401) return askLogin(value);
  if (!res.ok) return setAlertStatus(res.error, 'error');

  favorite = { ...favorite, external_id: productId, target_price: value };
  $('alert-input').blur();
  renderAlert();
  setAlertStatus(value === null ? 'Alerte retirée. Vous suivez toujours cet article.' : 'Alerte enregistrée.', 'ok');
  requestRefresh();
}

$('alert-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const value = parsePrice($('alert-input').value);
  if (value === null) {
    setAlertStatus('Saisissez un prix, par exemple 22,50.', 'error');
    $('alert-input').focus();
    return;
  }
  saveAlert(value);
});
$('alert-remove').addEventListener('click', () => saveAlert(null));

async function readSession() {
  const { token, favoritesCache } = await chrome.storage.local.get(['token', 'favoritesCache']);
  connected = Boolean(token);
  favorite = favoritesCache?.items.find((item) => item.external_id === productId) || null;
  renderAlert();
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !(changes.token || changes.favoritesCache)) return;
  await readSession();
  if (changes.token?.newValue && pendingTarget !== null) {
    const value = pendingTarget;
    pendingTarget = null;
    await saveAlert(value);
  }
});

/* ---------- Démarrage ---------- */

document.querySelectorAll('.range-tabs button').forEach((button) => button.addEventListener('click', () => {
  range = button.dataset.range;
  renderChart();
}));
$('retry').addEventListener('click', loadHistory);

setupProduct();
readSession();
fetchFavorites();
loadHistory();
