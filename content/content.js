// Widget injecté sur les pages produit.
// Dépend de config.js, shared/utils.js, shared/chart.js et content/styles.js (voir manifest.json).
(async function initPrixKc() {
  const TAG = 'prix-kc-widget';
  if (document.querySelector(TAG)) return;

  // Shopify expose les données du produit via l'URL + .js
  const handle = window.location.pathname.split('/products/')[1]?.split('/')[0];
  if (!handle) return;

  let product;
  try {
    const res = await fetch(`/products/${handle}.js`);
    product = await res.json();
  } catch (err) {
    console.error('[Prix KC] Produit illisible :', err);
    return;
  }
  if (!product?.id) return;

  const site = window.location.hostname.includes('karminecorp.fr') ? 'karmine' : 'fulllife';
  const info = {
    productId: `${site}_${product.id}`,
    title: product.title,
    url: window.location.origin + window.location.pathname,
    image: product.featured_image || product.images?.[0] || ''
  };
  const { price: currentPrice, varies } = readPrice(product);

  const host = document.createElement(TAG);
  if (!placeWidget(host)) return;
  const ui = buildWidget(host);

  /* ---------- État ---------- */

  let entries = [];
  let favorite = null; // null = non suivi
  let editing = false;
  let pendingTarget = null; // alerte à créer dès que la connexion est faite

  const target = () => (hasPrice(favorite?.target_price) ? Number(favorite.target_price) : null);

  function readFavorites(cache) {
    const items = cache?.items;
    favorite = Array.isArray(items) ? items.find((item) => item.external_id === info.productId) || null : null;
  }

  /* ---------- Affichage ---------- */

  function setStatus(text, kind = '') {
    ui.status.textContent = text;
    ui.status.className = `status ${kind}`;
  }

  function renderAlert() {
    const current = target();
    const followed = favorite !== null && !editing;
    ui.followed.hidden = !followed;
    ui.form.hidden = followed;
    ui.cancel.hidden = !editing;
    ui.submit.textContent = editing ? 'Enregistrer' : "Créer l'alerte";
    ui.followedText.textContent = current === null ? 'Article suivi, sans alerte de prix' : `Alerte sous ${formatPrice(current)}`;
    ui.edit.textContent = current === null ? 'Ajouter une alerte' : 'Modifier';
    ui.chart.update({ entries, target: current });
  }

  function renderHistory(res) {
    ui.chartBox.classList.remove('loading');
    // 404 : article pas encore relevé. Ce n'est pas une panne.
    if (!res.ok && res.status !== 404) {
      ui.chartBox.hidden = true;
      ui.verdict.textContent = "L'historique est indisponible pour le moment.";
      return;
    }

    const history = normalizeHistory(res.data);
    const verdict = priceVerdict(currentPrice, history);
    ui.verdict.textContent = verdict.text;
    ui.verdict.className = `verdict ${verdict.kind}`;
    ui.chartBox.hidden = !history.length;
    ui.underChart.hidden = !history.length;
    if (!history.length) return;

    // Le prix lu sur la page complète les relevés du robot.
    entries = [...history, { price: currentPrice, compareAt: null, onSale: false, time: Date.now(), live: true }];
    ui.lastCheck.textContent = `Dernier relevé ${formatAgo(history.at(-1).time)}`;

    const low = Math.min(...history.map((entry) => entry.price));
    if (low < currentPrice) addChip(`Plus bas relevé : ${formatPrice(low)}`, low);
  }

  function addChip(text, value) {
    const chip = el('button', 'chip', text);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      ui.input.value = toInputPrice(value);
      setStatus('');
      ui.input.focus();
    });
    ui.chips.append(chip);
  }

  /* ---------- Actions ---------- */

  // Après une mise à jour de l'extension, l'ancien script reste dans la page mais ne peut plus rien faire.
  async function guarded(action) {
    try {
      await action();
    } catch (err) {
      if (chrome.runtime?.id) throw err;
      setStatus("L'extension vient d'être mise à jour. Rechargez la page pour continuer.", 'error');
    }
  }

  async function askLogin(value) {
    pendingTarget = value;
    setStatus(`Connectez-vous dans la fenêtre Prix KC : l'alerte sous ${formatPrice(value)} sera créée aussitôt.`);
    await chrome.runtime.sendMessage({ type: 'prix-kc-open-popup' });
  }

  async function save(value) {
    const { token } = await chrome.storage.local.get('token');
    if (!token) return askLogin(value);

    ui.submit.disabled = true;
    setStatus('Enregistrement…');
    const res = await saveFavorite({ productId: info.productId, site, handle, url: info.url, targetPrice: value });
    ui.submit.disabled = false;

    if (res.status === 401) return askLogin(value);
    if (!res.ok) return setStatus(res.error || "L'alerte n'a pas pu être enregistrée.", 'error');

    favorite = { ...favorite, external_id: info.productId, target_price: value };
    editing = false;
    renderAlert();
    ui.edit.focus({ preventScroll: true });
    setStatus(currentPrice <= value
      ? `Le prix est déjà sous ${formatPrice(value)} : c'est le moment.`
      : 'Vous recevrez une notification Chrome dès que le prix passe sous ce seuil.', 'ok');
    requestRefresh();
  }

  ui.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = parsePrice(ui.input.value);
    if (value === null) {
      setStatus('Saisissez un prix, par exemple 22,50.', 'error');
      ui.input.focus();
      return;
    }
    guarded(() => save(value));
  });

  ui.edit.addEventListener('click', () => {
    editing = true;
    setStatus('');
    if (target() !== null) ui.input.value = toInputPrice(target());
    renderAlert();
    ui.input.focus();
    ui.input.select();
  });

  ui.cancel.addEventListener('click', () => {
    editing = false;
    setStatus('');
    renderAlert();
    ui.edit.focus();
  });

  ui.unfollow.addEventListener('click', () => guarded(async () => {
    ui.unfollow.disabled = true;
    const res = await removeFavorite(info.productId);
    ui.unfollow.disabled = false;
    // 404 : déjà retiré ailleurs, le résultat est le même.
    if (!res.ok && res.status !== 404) return setStatus(res.error, 'error');
    if (target() !== null) ui.input.value = toInputPrice(target());
    favorite = null;
    renderAlert();
    ui.input.focus({ preventScroll: true });
    setStatus("Vous ne suivez plus cet article.");
    requestRefresh();
  }));

  ui.history.addEventListener('click', () => guarded(() => chrome.runtime.sendMessage({
    type: 'prix-kc-open-history', query: historyQuery(info)
  })));

  // Reflète ce qui est fait dans le popup ou un autre onglet : connexion, modification, suppression.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.favoritesCache) {
      readFavorites(changes.favoritesCache.newValue);
      renderAlert();
    }
    if (changes.token?.newValue && pendingTarget !== null) {
      const value = pendingTarget;
      pendingTarget = null;
      guarded(() => save(value));
    }
  });

  // Certains thèmes redessinent le bloc d'achat au changement de taille : on remet le widget en place.
  let replacing = null;
  new MutationObserver(() => {
    if (host.isConnected || replacing) return;
    replacing = setTimeout(() => {
      replacing = null;
      if (!host.isConnected) placeWidget(host);
    }, 150);
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- Premier affichage ---------- */

  ui.price.append(...(varies ? [el('small', '', 'dès '), formatPrice(currentPrice)] : [formatPrice(currentPrice)]));
  ui.input.value = toInputPrice(Math.max(0.5, Math.floor(currentPrice * 0.9)));
  addChip('−10 %', currentPrice * 0.9);
  addChip('−20 %', currentPrice * 0.8);
  readFavorites((await chrome.storage.local.get('favoritesCache')).favoritesCache);
  renderAlert();

  fetchFavorites(); // le résultat arrive par chrome.storage.onChanged
  renderHistory(await prixKcApi(`/api/products/${encodeURIComponent(info.productId)}/history`));
  renderAlert();

  /* ---------- Construction ---------- */

  // Même règle que l'API : la variante disponible la moins chère.
  function readPrice({ variants = [], price }) {
    const available = variants.filter((variant) => variant.available);
    const prices = (available.length ? available : variants).map((variant) => variant.price);
    if (!prices.length) return { price: price / 100, varies: false };
    return { price: Math.min(...prices) / 100, varies: new Set(prices).size > 1 };
  }

  // Une page contient plusieurs formulaires « panier » (paiement en plusieurs fois, produits
  // suggérés) : on retient le premier qui est visible, large, et qui a un bouton d'achat.
  function placeWidget(node) {
    const forms = [...document.querySelectorAll('form[action*="/cart/add"]')];
    const isMain = (form) => {
      const { width, height } = form.getBoundingClientRect();
      return width > 200 && height > 20 && form.querySelector('button, input[type="submit"]');
    };
    const anchor = forms.find(isMain) || forms[0] || document.querySelector('.product-form') || document.querySelector('main h1');
    if (!anchor) return false;
    anchor.after(node);
    return true;
  }

  function buildWidget(node) {
    const button = (className, text) => Object.assign(el('button', className, text), { type: 'button' });

    const price = el('span', 'price');
    const head = el('div', 'head');
    head.append(el('span', 'brand', 'Prix KC'), price);
    const verdict = el('p', 'verdict', "Chargement de l'historique…");

    const chartBox = el('div', 'chart loading');
    const lastCheck = el('span');
    const history = button('link', "Voir l'historique");
    const underChart = el('div', 'under-chart');
    underChart.append(lastCheck, history);

    const followedText = el('span');
    const label = el('span', 'label');
    label.append(icon('bell'), followedText);
    const edit = button('link', 'Modifier');
    const unfollow = button('link', 'Ne plus suivre');
    const followed = el('div', 'followed');
    followed.append(label, edit, unfollow);

    const input = Object.assign(el('input'), { type: 'text', inputMode: 'decimal', autocomplete: 'off', id: 'target' });
    const field = el('div', 'field');
    field.append(input);
    const submit = Object.assign(el('button', 'primary'), { type: 'submit' });
    const row = el('div', 'row');
    row.append(field, submit);
    const chips = el('div', 'chips');
    const cancel = button('link cancel', 'Annuler');
    const form = el('form');
    form.noValidate = true;
    form.append(Object.assign(el('label', '', 'Me prévenir quand le prix passe sous'), { htmlFor: 'target' }), row, chips, cancel);

    const status = el('p', 'status');
    status.setAttribute('role', 'status');
    const alertBox = el('div', 'alert');
    alertBox.append(followed, form, status);

    const card = el('section', 'card');
    card.setAttribute('aria-label', 'Suivi du prix par Prix KC');
    card.append(head, verdict, chartBox, underChart, alertBox);
    node.attachShadow({ mode: 'open' }).append(el('style', '', PRIX_KC_WIDGET_CSS), card);

    // Les raccourcis clavier de la boutique ne doivent pas réagir à la saisie dans le widget.
    for (const type of ['keydown', 'keyup', 'keypress']) card.addEventListener(type, (event) => event.stopPropagation());

    return {
      price, verdict, chartBox, underChart, lastCheck, history, followed, followedText, edit, unfollow,
      form, input, submit, chips, cancel, status, chart: createPriceChart(chartBox, { compact: true })
    };
  }
})();
