// A lightweight per-browser identity for presence; there are no accounts.
const KEY = "syncboard:user";

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

export function getUser() {
  return read();
}

export function saveUser(name) {
  const user = { id: read()?.id || crypto.randomUUID(), name: name.trim().slice(0, 40) };
  try {
    localStorage.setItem(KEY, JSON.stringify(user));
  } catch {
    // storage unavailable: identity lasts for this tab only
  }
  return user;
}
