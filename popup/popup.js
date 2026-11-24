// API_URL, prixKcApi et formatPrice viennent de ../config.js
document.addEventListener('DOMContentLoaded', async () => {
  const authSection = document.getElementById('auth-section');
  const userSection = document.getElementById('user-section');
  const authForm = document.getElementById('auth-form');
  const toggleAuthBtn = document.getElementById('toggle-auth');
  const logoutBtn = document.getElementById('logout-btn');
  const favoritesList = document.getElementById('favorites-list');
  const favoritesHint = document.getElementById('favorites-hint');
  const authTitle = document.getElementById('auth-title');
  const authSubmit = document.getElementById('auth-submit');
  const authError = document.getElementById('auth-error');
  const listError = document.getElementById('list-error');
  const passwordInput = document.getElementById('password');

  let isRegister = false;
  let token = null;

  const stored = await chrome.storage.local.get(['token', 'userEmail']);
  if (stored.token) {
    token = stored.token;
    showDashboard(stored.userEmail);
  } else {
    showAuth();
  }

  // Bascule Inscription / Connexion
  toggleAuthBtn.addEventListener('click', (e) => {
    e.preventDefault();
    isRegister = !isRegister;
    authTitle.textContent = isRegister ? 'Créer un compte' : 'Connexion';
    authSubmit.textContent = isRegister ? "S'inscrire" : 'Se connecter';
    toggleAuthBtn.textContent = isRegister ? 'Déjà un compte ? Se connecter' : 'Pas de compte ? Créer un compte';
    passwordInput.placeholder = isRegister ? 'Mot de passe (8 caractères min.)' : 'Mot de passe';
    passwordInput.autocomplete = isRegister ? 'new-password' : 'current-password';
    authError.textContent = '';
  });

  // Soumission Connexion / Inscription
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = passwordInput.value;
    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';

    authSubmit.disabled = true;
    authError.textContent = '';
    const res = await prixKcApi(endpoint, { method: 'POST', body: { email, password } });
    authSubmit.disabled = false;

    if (!res.ok || !res.data?.token) {
      authError.textContent = res.error || 'Une erreur est survenue.';
      return;
    }

    token = res.data.token;
    await chrome.storage.local.set({ token, userEmail: email });
    passwordInput.value = '';
    showDashboard(email);
  });

  // Déconnexion
  logoutBtn.addEventListener('click', async () => {
    await chrome.storage.local.remove(['token', 'userEmail', 'notified']);
    token = null;
    showAuth();
  });

  function showAuth(message = '') {
    authSection.hidden = false;
    userSection.hidden = true;
    authError.textContent = message;
  }

  async function showDashboard(email) {
    authSection.hidden = true;
    userSection.hidden = false;
    document.getElementById('user-email').textContent = email || '';
    await loadFavorites();
  }

  async function handleExpiredSession() {
    await chrome.storage.local.remove(['token', 'userEmail']);
    token = null;
    showAuth('Session expirée, reconnectez-vous.');
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Récupérer et afficher les favoris
  async function loadFavorites() {
    listError.textContent = '';
    const res = await prixKcApi('/api/favorites', { token });
    if (res.status === 401) return handleExpiredSession();

    favoritesList.replaceChildren();
    if (!res.ok || !Array.isArray(res.data)) {
      favoritesList.append(el('li', 'empty', res.error || 'Erreur de chargement.'));
      return;
    }

    const items = res.data;
    const reachedCount = items.filter(item => item.target_reached).length;
    favoritesHint.textContent = reachedCount
      ? `🎯 ${reachedCount} alerte${reachedCount > 1 ? 's' : ''} atteinte${reachedCount > 1 ? 's' : ''}`
      : (items.length ? `${items.length} article${items.length > 1 ? 's' : ''}` : '');

    if (items.length === 0) {
      favoritesList.append(el('li', 'empty', 'Aucun article suivi. Ouvrez une fiche produit KC ou Fulllife pour en ajouter un.'));
      return;
    }

    items.forEach(item => favoritesList.append(renderItem(item)));
  }

  function renderItem(item) {
    const li = el('li', `fav-item${item.target_reached ? ' reached' : ''}`);

    // Infos
    const info = el('div', 'fav-info');
    const title = el('a', 'fav-title', item.title);
    title.href = item.url;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
    title.title = item.title;

    const priceLine = el('div', 'fav-price');
    priceLine.append(`Actuel : ${formatPrice(item.current_price)}`);
    if (item.is_on_sale) priceLine.append(' ', el('span', 'tag tag-sale', 'Solde'));
    if (item.target_reached) priceLine.append(' ', el('span', 'tag tag-reached', '🎯 Atteint'));

    const alertBtn = el('button', 'alert-edit', item.target_price != null
      ? `Alerte sous ${formatPrice(item.target_price)} ✎`
      : 'Définir une alerte ✎');
    alertBtn.type = 'button';
    alertBtn.title = 'Modifier le prix cible';
    alertBtn.addEventListener('click', () => openEditor(info, alertBtn, item));

    info.append(title, priceLine, alertBtn);

    // Actions
    const actions = el('div', 'fav-actions');

    const params = new URLSearchParams({
      productId: item.external_id,
      title: item.title,
      url: item.url,
      image: (item.image_url || '').replace(/^\/\//, 'https://')
    });
    if (item.target_price != null) params.set('target', String(item.target_price));
    const graphBtn = el('button', 'graph-btn', '↗');
    graphBtn.type = 'button';
    graphBtn.title = "Ouvrir l'historique";
    graphBtn.setAttribute('aria-label', "Ouvrir l'historique");
    graphBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL(`popup/graph.html?${params}`) });
    });

    const deleteBtn = el('button', 'delete-btn', '×');
    deleteBtn.type = 'button';
    deleteBtn.title = 'Supprimer le favori';
    deleteBtn.setAttribute('aria-label', 'Supprimer le favori');
    let confirmTimer = null;
    deleteBtn.addEventListener('click', async () => {
      // Double clic de confirmation pour éviter les suppressions accidentelles.
      if (!deleteBtn.classList.contains('confirm')) {
        deleteBtn.classList.add('confirm');
        deleteBtn.textContent = '?';
        deleteBtn.title = 'Cliquer à nouveau pour supprimer';
        confirmTimer = setTimeout(() => {
          deleteBtn.classList.remove('confirm');
          deleteBtn.textContent = '×';
          deleteBtn.title = 'Supprimer le favori';
        }, 3000);
        return;
      }
      clearTimeout(confirmTimer);
      deleteBtn.disabled = true;
      const res = await prixKcApi(`/api/favorites/by-id/${encodeURIComponent(item.favorite_id)}`, { token, method: 'DELETE' });
      if (res.status === 401) return handleExpiredSession();
      if (!res.ok) listError.textContent = res.error;
      await loadFavorites();
      chrome.runtime.sendMessage({ type: 'prix-kc-refresh' }).catch(() => {});
    });

    actions.append(graphBtn, deleteBtn);
    li.append(info, actions);
    return li;
  }

  function openEditor(info, alertBtn, item) {
    const form = el('form', 'alert-form');
    const input = el('input');
    input.type = 'number';
    input.min = '0';
    input.step = '0.5';
    input.required = true;
    input.value = item.target_price != null ? Number(item.target_price).toFixed(2) : Number(item.current_price || 0).toFixed(2);
    input.setAttribute('aria-label', 'Nouveau prix cible');
    const save = el('button', 'alert-save', 'OK');
    save.type = 'submit';
    const cancel = el('button', 'alert-cancel', 'Annuler');
    cancel.type = 'button';
    form.append(input, save, cancel);

    alertBtn.replaceWith(form);
    input.focus();
    input.select();

    cancel.addEventListener('click', () => form.replaceWith(alertBtn));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const value = parseFloat(String(input.value).replace(',', '.'));
      if (!Number.isFinite(value) || value < 0) return;
      save.disabled = true;
      const res = await prixKcApi('/api/favorites', {
        token,
        method: 'POST',
        body: { productId: item.external_id, targetPrice: value }
      });
      if (res.status === 401) return handleExpiredSession();
      if (!res.ok) {
        listError.textContent = res.error;
        save.disabled = false;
        return;
      }
      await loadFavorites();
      chrome.runtime.sendMessage({ type: 'prix-kc-refresh' }).catch(() => {});
    });
  }
});
