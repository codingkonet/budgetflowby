// ─── AUTH — localStorage-backed user accounts ──────────────────────────────
const Auth = (() => {
  const KEYS = { users: 'bm_users_v1', session: 'bm_session_v1' };

  function getUsers()        { try { return JSON.parse(localStorage.getItem(KEYS.users)  || '[]');  } catch { return []; } }
  function saveUsers(u)      { localStorage.setItem(KEYS.users,   JSON.stringify(u)); }
  function getSession()      { try { return JSON.parse(localStorage.getItem(KEYS.session) || 'null'); } catch { return null; } }
  function saveSession(s)    { localStorage.setItem(KEYS.session, JSON.stringify(s)); }
  function clearSession()    { localStorage.removeItem(KEYS.session); }

  // Very lightweight obfuscation (not cryptographic — data is local)
  function encode(str) { return btoa(unescape(encodeURIComponent(str))); }
  function matches(stored, plain) { return stored === encode(plain); }

  function signup(name, email, password) {
    name  = name.trim();
    email = email.trim().toLowerCase();
    if (!name)                      return { error: 'Name is required.' };
    if (!/\S+@\S+\.\S+/.test(email)) return { error: 'Enter a valid email.' };
    if (password.length < 6)        return { error: 'Password must be at least 6 characters.' };

    const users = getUsers();
    if (users.find(u => u.email === email)) return { error: 'This email is already registered. Please log in.' };

    const user = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name, email,
      password: encode(password),
      avatar: name.charAt(0).toUpperCase(),
      createdAt: new Date().toISOString(),
    };
    saveUsers([...users, user]);

    const session = buildSession(user);
    saveSession(session);
    return { success: true, session };
  }

  function login(email, password) {
    email = email.trim().toLowerCase();
    const users = getUsers();
    const user  = users.find(u => u.email === email);
    if (!user || !matches(user.password, password)) {
      return { error: 'Incorrect email or password.' };
    }
    const session = buildSession(user);
    saveSession(session);
    return { success: true, session };
  }

  function logout() {
    clearSession();
    window.location.href = 'index.html';
  }

  function requireAuth() {
    const s = getSession();
    if (!s) { window.location.href = 'index.html'; return null; }
    return s;
  }

  function buildSession(user) {
    return { userId: user.id, name: user.name, email: user.email, avatar: user.avatar, loggedInAt: new Date().toISOString() };
  }

  function updateProfile(name) {
    const s = getSession();
    if (!s) return;
    const users = getUsers();
    const idx   = users.findIndex(u => u.id === s.userId);
    if (idx < 0) return;
    users[idx].name   = name.trim();
    users[idx].avatar = name.trim().charAt(0).toUpperCase();
    saveUsers(users);
    saveSession({ ...s, name: users[idx].name, avatar: users[idx].avatar });
  }

  return { signup, login, logout, getSession, requireAuth, updateProfile };
})();
