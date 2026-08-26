const API_URL = 'https://prix-kc.reisrodrigo.com/api';
let isRegisterMode = false;

document.addEventListener('DOMContentLoaded', async () => {
  const { token, user } = await chrome.storage.local.get(['token', 'user']);
  if (token) {
    showDashboard(user);
  } else {
    showAuth();
  }
});

// Gestion des onglets Login / Register
document.getElementById('tab-login').addEventListener('click', () => setAuthMode(false));
document.getElementById('tab-register').addEventListener('click', () => setAuthMode(true));

function setAuthMode(register) {
  isRegisterMode = register;
  document.getElementById('tab-login').classList.toggle('active', !register);
  document.getElementById('tab-register').classList.toggle('active', register);
  document.getElementById('auth-submit').textContent = register ? "S'inscrire" : "Se connecter";
}

// Formulaire Auth
document.getElementById('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const errDiv = document.getElementById('auth-error');
  errDiv.textContent = '';

  const endpoint = isRegisterMode ? '/auth/register' : '/auth/login';

  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erreur d’authentification');

    await chrome.storage.local.set({ token: data.token, user: data.user });
    showDashboard(data.user);
  } catch (err) {
    errDiv.textContent = err.message;
  }
});

// Déconnexion
document.getElementById('btn-logout').addEventListener('click', async () => {
  await chrome.storage.local.remove(['token', 'user']);
  showAuth();
});

function showAuth() {
  document.getElementById('auth-section').classList.remove('hidden');
  document.getElementById('dashboard-section').classList.add('hidden');
  document.getElementById('user-display').textContent = '';
}

async function showDashboard(user) {
  document.getElementById('auth-section').classList.add('hidden');
  document.getElementById('dashboard-section').classList.remove('hidden');
  document.getElementById('user-display').textContent = user?.email || '';

  loadFavorites();
}

async function loadFavorites() {
  const { token } = await chrome.storage.local.get('token');
  const listContainer = document.getElementById('favorites-list');

  try {
    const res = await fetch(`${API_URL}/favorites`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const items = await res.json();

    if (items.length === 0) {
      listContainer.innerHTML = '<p style="font-size:12px;color:#94a3b8;">Aucun article suivi.</p>';
      return;
    }

    listContainer.innerHTML = items.map(item => `
      <div class="fav-card">
        <strong>${item.title}</strong><br/>
        Prix actuel: <span>${item.current_price || '?'} €</span><br/>
        Alerte si < <span>${item.target_price ? item.target_price + ' €' : 'Toute baisse'}</span>
      </div>
    `).join('');
  } catch (err) {
    listContainer.innerHTML = '<p class="error">Impossible de charger les favoris</p>';
  }
}