const API_URL = 'https://prix-kc.reisrodrigo.com';

document.addEventListener('DOMContentLoaded', async () => {
  const authSection = document.getElementById('auth-section');
  const userSection = document.getElementById('user-section');
  const authForm = document.getElementById('auth-form');
  const toggleAuthBtn = document.getElementById('toggle-auth');
  const logoutBtn = document.getElementById('logout-btn');
  const favoritesList = document.getElementById('favorites-list');
  const authTitle = document.getElementById('auth-title');
  const authSubmit = document.getElementById('auth-submit');

  let isRegister = false;

  // 1. Vérifier si un token existe
  const { token, userEmail } = await chrome.storage.local.get(['token', 'userEmail']);
  if (token) {
    showDashboard(token, userEmail);
  } else {
    showAuth();
  }

  // 2. Bascule Inscription / Connexion
  toggleAuthBtn.addEventListener('click', () => {
    isRegister = !isRegister;
    authTitle.textContent = isRegister ? 'Créer un compte' : 'Connexion';
    authSubmit.textContent = isRegister ? "S'inscrire" : 'Se connecter';
    toggleAuthBtn.textContent = isRegister ? 'Déjà un compte ? Se connecter' : 'Pas de compte ? Créer un compte';
  });

  // 3. Soumission Connexion / Inscription
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Une erreur est survenue');

      await chrome.storage.local.set({ token: data.token, userEmail: email });
      showDashboard(data.token, email);
    } catch (err) {
      alert(err.message);
    }
  });

  // 4. Déconnexion
  logoutBtn.addEventListener('click', async () => {
    await chrome.storage.local.remove(['token', 'userEmail']);
    showAuth();
  });

  function showAuth() {
    authSection.style.display = 'block';
    userSection.style.display = 'none';
  }

  async function showDashboard(jwtToken, email) {
    authSection.style.display = 'none';
    userSection.style.display = 'block';
    document.getElementById('user-email').textContent = email;
    await loadFavorites(jwtToken);
  }

  // 5. Récupérer et afficher les favoris
  async function loadFavorites(jwtToken) {
    try {
      const res = await fetch(`${API_URL}/api/favorites`, {
        headers: { 'Authorization': `Bearer ${jwtToken}` }
      });
      const items = await res.json();

      favoritesList.innerHTML = '';
      if (!items || items.length === 0) {
        favoritesList.innerHTML = '<li class="empty">Aucun favori suivi pour l\'instant.</li>';
        return;
      }

      items.forEach(item => {
        const li = document.createElement('li');
        li.className = 'fav-item';
        li.innerHTML = `
          <div class="fav-info">
            <a href="${item.url}" target="_blank" class="fav-title">${item.title}</a>
            <span class="fav-price">Actuel: ${item.current_price}€ | Alerte: < ${item.target_price}€</span>
          </div>
          <div class="fav-actions">
            <button class="graph-btn" title="Ouvrir l'historique" aria-label="Ouvrir l'historique" data-product-id="${item.external_id}" data-title="${item.title}" data-url="${item.url}" data-image="${item.image_url || ''}">↗</button>
            <button class="delete-btn" title="Supprimer le favori" aria-label="Supprimer le favori" data-id="${item.favorite_id}">&times;</button>
          </div>
        `;
        favoritesList.appendChild(li);
      });

      document.querySelectorAll('.graph-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const params = new URLSearchParams({
            productId: btn.dataset.productId,
            title: btn.dataset.title,
            url: btn.dataset.url,
            image: (btn.dataset.image || '').replace(/^\/\//, 'https://')
          });
          chrome.tabs.create({ url: chrome.runtime.getURL(`popup/graph.html?${params}`) });
        });
      });

      // Gestion de la suppression
      document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const favId = e.target.getAttribute('data-id');
          await fetch(`${API_URL}/api/favorites/by-id/${favId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${jwtToken}` }
          });
          loadFavorites(jwtToken);
        });
      });
    } catch (e) {
      favoritesList.innerHTML = '<li class="empty">Erreur de chargement.</li>';
    }
  }
});