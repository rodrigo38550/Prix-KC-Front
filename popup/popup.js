// prixKcApi vient de ../config.js, le reste de ../shared/utils.js
const $ = (id) => document.getElementById(id);

const SHOPS = [
  { name: 'Karmine Corp', url: 'https://www.karminecorp.fr' },
  { name: 'Fulllife', url: 'https://full.life' }
];
// En dessous, la liste tient à l'écran : la recherche et le tri n'apporteraient rien.
const TOOLS_FROM = 6;
const TOAST_MS = 7000;

let items = null; // null = pas encore chargé
let editingId = null;
let undoAction = null;
let toastTimer = null;
let isRegister = false;

/* ---------- Connexion ---------- */

function setMode(register) {
  isRegister = register;
  $('mode-login').setAttribute('aria-pressed', String(!register));
  $('mode-register').setAttribute('aria-pressed', String(register));
  $('auth-submit').textContent = register ? 'Créer mon compte' : 'Se connecter';
  $('password').autocomplete = register ? 'new-password' : 'current-password';
  $('password').minLength = register ? 8 : 0;
  $('password-hint').hidden = !register;
  $('auth-error').textContent = '';
}

async function showAuth() {
  const [{ sessionExpired, userEmail }, { emailDraft }] = await Promise.all([
    chrome.storage.local.get(['sessionExpired', 'userEmail']),
    chrome.storage.session.get('emailDraft')
  ]);
  items = null;
  editingId = null;
  hideToast();
  $('user-section').hidden = true;
  $('auth-section').hidden = false;
  $('summary').textContent = '';
  $('auth-notice').hidden = !sessionExpired;
  $('auth-notice').textContent = 'Votre session a expiré. Reconnectez-vous pour continuer à recevoir vos alertes.';
  $('email').value = emailDraft || userEmail || '';
  $($('email').value ? 'password' : 'email').focus();
}

$('mode-login').addEventListener('click', () => setMode(false));
$('mode-register').addEventListener('click', () => setMode(true));

// Le popup se ferme dès qu'on clique ailleurs (gestionnaire de mots de passe…) : on garde l'email saisi.
$('email').addEventListener('input', () => chrome.storage.session.set({ emailDraft: $('email').value }));

$('toggle-password').addEventListener('click', () => {
  const visible = $('password').type === 'password';
  $('password').type = visible ? 'text' : 'password';
  $('toggle-password').textContent = visible ? 'Masquer' : 'Afficher';
  $('toggle-password').setAttribute('aria-pressed', String(visible));
  $('password').focus();
});

$('auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;

  $('auth-submit').disabled = true;
  $('auth-error').textContent = '';
  const res = await prixKcApi(isRegister ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body: { email, password } });
  $('auth-submit').disabled = false;

  if (!res.ok || !res.data?.token) {
    $('auth-error').textContent = res.error || 'La connexion a échoué. Réessayez.';
    return;
  }

  $('password').value = '';
  await chrome.storage.session.remove('emailDraft');
  await chrome.storage.local.remove(['sessionExpired', 'favoritesCache']);
  await chrome.storage.local.set({ token: res.data.token, userEmail: email }); // déclenche showDashboard
});

$('logout-btn').addEventListener('click', () => {
  chrome.storage.local.remove(['token', 'userEmail', 'notified', 'favoritesCache', 'sessionExpired']);
});

/* ---------- Chargement ---------- */

async function showDashboard() {
  const { userEmail, favoritesCache } = await chrome.storage.local.get(['userEmail', 'favoritesCache']);
  $('auth-section').hidden = true;
  $('user-section').hidden = false;
  $('user-email').textContent = userEmail || '';
  // La dernière liste connue s'affiche tout de suite, puis elle est mise à jour.
  if (favoritesCache) items = favoritesCache.items;
  render();
  await load();
}

async function load() {
  $('retry').disabled = true;
  const res = await fetchFavorites();
  $('retry').disabled = false;
  if (res.status === 401) return; // l'écran de connexion s'affiche via chrome.storage.onChanged
  showError(res.ok ? '' : res.error);
  if (res.ok) items = res.data;
  render();
}

function showError(message) {
  $('banner').hidden = !message;
  $('banner-text').textContent = message;
}

$('retry').addEventListener('click', load);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.token) {
    if (changes.token.newValue) showDashboard(); else showAuth();
  } else if (changes.favoritesCache?.newValue) {
    items = changes.favoritesCache.newValue.items;
    render();
  }
});

/* ---------- Liste ---------- */

$('search').addEventListener('input', renderList);
$('sort').addEventListener('change', renderList);

function render() {
  const count = items?.length || 0;
  const reached = (items || []).filter((item) => item.target_reached).length;
  $('summary').className = `summary${reached ? ' reached' : ''}`;
  $('summary').textContent = reached
    ? `${reached} alerte${reached > 1 ? 's' : ''} atteinte${reached > 1 ? 's' : ''}`
    : count ? `${count} article${count > 1 ? 's' : ''} suivi${count > 1 ? 's' : ''}` : '';

  $('tools').hidden = count < TOOLS_FROM;
  if (count < TOOLS_FROM) $('search').value = '';

  const checks = (items || []).filter((item) => item.last_checked_at).map((item) => new Date(item.last_checked_at).getTime());
  const latest = checks.length ? Math.max(...checks) : null;
  const stale = latest !== null && daysSince(latest) >= STALE_AFTER_DAYS;
  $('freshness').className = `freshness${stale ? ' stale' : ''}`;
  $('freshness').textContent = latest === null ? ''
    : `Prix relevés ${formatAgo(latest)}${stale ? ' : vérifiez sur la boutique.' : '.'}`;

  renderList();
}

function renderList() {
  // Une mise à jour en arrière-plan ne doit pas effacer un prix en cours de saisie.
  if (editingId !== null && $('favorites-list').querySelector('.alert-form')) return;

  const list = $('favorites-list');
  if (items === null) {
    const failed = !$('banner').hidden;
    list.replaceChildren(...(failed ? [] : [0, 1, 2].map(() => el('li', 'skeleton'))));
    return;
  }
  if (!items.length) {
    list.replaceChildren(renderEmpty());
    return;
  }

  const shown = sortItems(items.filter(matchesSearch));
  const scroll = list.scrollTop;
  list.replaceChildren(...(shown.length ? shown.map(renderItem) : [el('li', 'empty', 'Aucun article ne correspond à cette recherche.')]));
  list.scrollTop = scroll;
}

const plain = (text) => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const matchesSearch = (item) => plain(item.title).includes(plain($('search').value.trim()));

function sortItems(source) {
  const distance = (item) => (hasPrice(item.target_price) && hasPrice(item.current_price)
    ? (item.current_price - item.target_price) / item.current_price
    : Infinity);
  const sorted = [...source];
  if ($('sort').value === 'near') sorted.sort((a, b) => (distance(a) === distance(b) ? 0 : distance(a) - distance(b)));
  if ($('sort').value === 'name') sorted.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  return sorted;
}

function renderEmpty() {
  const empty = el('li', 'empty');
  const shops = el('div', 'shops');
  for (const shop of SHOPS) shops.append(Object.assign(el('a', '', shop.name), { href: shop.url, target: '_blank', rel: 'noopener' }));
  empty.append(
    el('h2', '', 'Aucun article suivi'),
    el('p', '', "Ouvrez la fiche d'un article : le suivi du prix se trouve sous le bouton d'achat."),
    shops
  );
  return empty;
}

function renderItem(item) {
  const li = el('li', `fav-item${item.target_reached ? ' reached' : ''}`);
  li.dataset.id = item.favorite_id;

  const thumb = el('div', 'thumb');
  const source = productImage(item.image_url, 104);
  if (source) {
    const image = Object.assign(el('img'), { src: source, alt: '', loading: 'lazy' });
    image.addEventListener('error', () => thumb.replaceChildren(icon('tag')));
    thumb.append(image);
  } else {
    thumb.append(icon('tag'));
  }

  const info = el('div', 'fav-info');
  info.append(
    Object.assign(el('a', 'fav-title', item.title), { href: item.url, target: '_blank', rel: 'noopener', title: item.title }),
    renderPrice(item)
  );

  const actions = el('div', 'fav-actions');
  const historyUrl = `popup/graph.html?${historyQuery({ productId: item.external_id, title: item.title, url: item.url, image: item.image_url })}`;
  actions.append(
    iconButton('chart', "Voir l'historique", item, () => chrome.tabs.create({ url: chrome.runtime.getURL(historyUrl) })),
    iconButton('trash', 'Ne plus suivre', item, (event) => remove(item, event.currentTarget))
  );

  li.append(thumb, info, actions, renderAlertButton(item));
  return li;
}

function iconButton(name, label, item, onClick) {
  const button = Object.assign(el('button', 'icon-btn'), { type: 'button', title: label });
  button.setAttribute('aria-label', `${label} : ${item.title}`);
  button.append(icon(name));
  button.addEventListener('click', onClick);
  return button;
}

function renderPrice(item) {
  const line = el('div', 'fav-price');
  if (!hasPrice(item.current_price)) {
    line.append(el('span', 'none', 'Premier relevé à venir'));
    return line;
  }
  const price = Number(item.current_price);
  const before = Number(item.compare_at_price);
  line.append(el('strong', '', formatPrice(price)));
  if (before > price) line.append(el('s', '', formatPrice(before)), el('span', 'sale', `−${Math.round((1 - price / before) * 100)} %`));
  else if (item.is_on_sale) line.append(el('span', 'sale', 'En solde'));
  return line;
}

function renderAlertButton(item) {
  const button = Object.assign(el('button', 'alert-edit'), { type: 'button' });
  let text = 'Ajouter une alerte';
  if (hasPrice(item.target_price)) {
    text = `Alerte sous ${formatPrice(item.target_price)}`;
    if (item.target_reached) text += ' : atteinte';
    else if (hasPrice(item.current_price)) text += `, encore ${formatPrice(item.current_price - item.target_price)}`;
  }
  button.append(icon(item.target_reached ? 'check' : 'bell'), el('span', '', text));
  button.addEventListener('click', () => openEditor(item));
  return button;
}

const rowOf = (item) => $('favorites-list').querySelector(`[data-id="${item.favorite_id}"]`);

/* ---------- Modification d'une alerte ---------- */

function openEditor(item) {
  closeEditor();
  editingId = item.favorite_id;

  const form = el('form', 'alert-form');
  form.noValidate = true;
  const input = Object.assign(el('input'), { type: 'text', inputMode: 'decimal', autocomplete: 'off', id: 'alert-input' });
  const suggested = hasPrice(item.target_price) ? item.target_price : hasPrice(item.current_price) ? Math.floor(item.current_price * 0.9) : null;
  input.value = suggested ? toInputPrice(suggested) : '';
  const save = Object.assign(el('button', 'primary', 'Enregistrer'), { type: 'submit' });
  const row = el('div', 'alert-row');
  row.append(input, save);

  const more = el('div', 'alert-more');
  const cancel = Object.assign(el('button', 'link', 'Annuler'), { type: 'button' });
  cancel.addEventListener('click', () => closeEditor(item));
  more.append(cancel);
  if (hasPrice(item.target_price)) {
    const clear = Object.assign(el('button', 'link', "Retirer l'alerte"), { type: 'button' });
    clear.addEventListener('click', () => submit(null, clear));
    more.append(clear);
  }

  const error = el('p', 'error');
  error.setAttribute('role', 'alert');
  form.append(Object.assign(el('label', '', 'Me prévenir sous (€)'), { htmlFor: 'alert-input' }), row, error, more);
  rowOf(item).append(form);
  form.scrollIntoView({ block: 'nearest' });
  input.focus();
  input.select();

  async function submit(value, button) {
    button.disabled = true;
    const res = await saveFavorite({ productId: item.external_id, targetPrice: value });
    button.disabled = false;
    if (res.status === 401) return;
    if (!res.ok) {
      error.textContent = res.error;
      return;
    }
    const reached = value !== null && hasPrice(item.current_price) && Number(item.current_price) <= value;
    items = items.map((other) => (other.favorite_id === item.favorite_id ? { ...other, target_price: value, target_reached: reached } : other));
    closeEditor(item);
    requestRefresh();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = parsePrice(input.value);
    if (value === null) {
      error.textContent = 'Saisissez un prix, par exemple 22,50.';
      input.focus();
      return;
    }
    submit(value, save);
  });
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault(); // sinon Échap ferme tout le popup
    closeEditor(item);
  });
}

function closeEditor(focusItem) {
  if (editingId === null) return;
  editingId = null;
  render();
  if (focusItem) rowOf(focusItem)?.querySelector('.alert-edit').focus();
}

/* ---------- Suppression, avec annulation ---------- */

async function remove(item, button) {
  button.disabled = true;
  const { notified = {} } = await chrome.storage.local.get('notified');
  const res = await removeFavorite(item.external_id);
  if (res.status === 401) return;
  if (!res.ok && res.status !== 404) {
    button.disabled = false;
    showError(res.error);
    return;
  }

  if (editingId === item.favorite_id) editingId = null;
  items = items.filter((other) => other.favorite_id !== item.favorite_id);
  render();
  requestRefresh();
  showToast(`« ${item.title} » retiré`, () => restore(item, notified[item.favorite_id]));
}

async function restore(item, notifiedPrice) {
  const res = await saveFavorite({ productId: item.external_id, targetPrice: hasPrice(item.target_price) ? Number(item.target_price) : null });
  if (!res.ok) {
    if (res.status !== 401) showError(res.error);
    return;
  }
  // Le favori revient avec un nouvel identifiant : on évite de notifier deux fois la même baisse.
  if (notifiedPrice !== undefined) {
    const { notified = {} } = await chrome.storage.local.get('notified');
    await chrome.storage.local.set({ notified: { ...notified, [res.data.favorite.favoriteId]: notifiedPrice } });
  }
  requestRefresh();
  await load();
}

function showToast(text, onUndo) {
  undoAction = onUndo;
  $('toast-text').textContent = text;
  $('toast').hidden = false;
  $('undo').focus({ preventScroll: true });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  clearTimeout(toastTimer);
  undoAction = null;
  $('toast').hidden = true;
}

$('undo').addEventListener('click', () => {
  const action = undoAction;
  hideToast();
  action?.();
});

/* ---------- Démarrage ---------- */

chrome.storage.local.get('token').then(({ token }) => (token ? showDashboard() : showAuth()));
