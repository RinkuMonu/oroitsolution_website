const USERS_STORAGE_KEY = 'apphany_users_json';
const SESSION_STORAGE_KEY = 'apphany_current_user_json';

/**
 * Safely parse JSON from localStorage.
 */
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Safely write JSON to localStorage.
 */
function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * Return all registered users stored as JSON.
 */
export function getRegisteredUsers() {
  const users = readJson(USERS_STORAGE_KEY, []);
  return Array.isArray(users) ? users : [];
}

/**
 * Return the currently logged-in user session JSON, or null.
 */
export function getCurrentUser() {
  const session = readJson(SESSION_STORAGE_KEY, null);
  if (session && typeof session === 'object' && session.email) {
    return session;
  }
  return null;
}

/**
 * Build a safe public user object (without password) for session storage & UI.
 */
function toPublicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone || '',
    accountType: user.accountType || 'personal',
    address: user.address || '',
    state: user.state || '',
    city: user.city || '',
    pincode: user.pincode || '',
    loggedInAt: new Date().toISOString(),
  };
}

/**
 * Register a new user into the JSON store and start a session.
 */
export function registerUserJson(userData) {
  const users = getRegisteredUsers();
  const normalizedEmail = userData.email.trim().toLowerCase();

  const existing = users.find(
    (u) => typeof u.email === 'string' && u.email.toLowerCase() === normalizedEmail
  );

  if (existing) {
    return {
      ok: false,
      error: 'An account with this email already exists. Please log in.',
    };
  }

  const newUser = {
    id: `usr_${Date.now()}`,
    fullName: userData.fullName.trim(),
    email: normalizedEmail,
    phone: (userData.phone || '').trim(),
    accountType: userData.accountType || 'personal',
    address: (userData.address || '').trim(),
    state: (userData.state || '').trim(),
    city: (userData.city || '').trim(),
    pincode: (userData.pincode || '').trim(),
    password: userData.password,
    createdAt: new Date().toISOString(),
  };

  const updatedUsers = [...users, newUser];
  writeJson(USERS_STORAGE_KEY, updatedUsers);

  const sessionUser = toPublicUser(newUser);
  writeJson(SESSION_STORAGE_KEY, sessionUser);

  return { ok: true, user: sessionUser };
}

/**
 * Authenticate a user against the JSON store and persist session JSON.
 */
export function loginUserJson({ email, password }) {
  const users = getRegisteredUsers();
  const normalizedEmail = email.trim().toLowerCase();

  const matchedUser = users.find(
    (u) => typeof u.email === 'string' && u.email.toLowerCase() === normalizedEmail
  );

  if (!matchedUser) {
    return {
      ok: false,
      error: 'No account found with this email. Please register first.',
    };
  }

  if (matchedUser.password !== password) {
    return {
      ok: false,
      error: 'Incorrect password. Please try again.',
    };
  }

  const sessionUser = toPublicUser(matchedUser);
  writeJson(SESSION_STORAGE_KEY, sessionUser);

  return { ok: true, user: sessionUser };
}

/**
 * Clear the active JSON session.
 */
export function logoutUserJson() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}
