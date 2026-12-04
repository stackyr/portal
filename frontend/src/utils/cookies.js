/**
 * Browser cookie helpers for STACKYR Phase 1 session management.
 * Note: In Phase 2, the Express backend issues HttpOnly refresh/access cookies.
 */

export function setCookie(name, value, maxAgeSeconds = 60 * 60 * 24) {
  if (typeof document === 'undefined') return;
  const secureFlag = typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax${secureFlag}`;
}

export function getCookie(name) {
  if (typeof document === 'undefined') return null;
  const target = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(target)) {
      return decodeURIComponent(trimmed.slice(target.length));
    }
  }
  return null;
}

export function deleteCookie(name) {
  if (typeof document === 'undefined') return;
  document.cookie = `${encodeURIComponent(name)}=; Max-Age=0; Path=/; SameSite=Lax`;
}

export function createSessionCookies(user) {
  const payload = btoa(
    JSON.stringify({
      uid: user.id,
      eid: user.employeeId,
      role: user.role,
      div: user.division,
      iat: Date.now(),
    })
  );
  const token = `stk_sess_${payload}`;
  setCookie('stackyr_auth_token', token, 60 * 60 * 24);
  setCookie('stackyr_session_uid', user.id, 60 * 60 * 24);
  setCookie('stackyr_role', user.role, 60 * 60 * 24);
  setCookie('stackyr_division', user.division, 60 * 60 * 24);
  return token;
}

export function clearSessionCookies() {
  deleteCookie('stackyr_auth_token');
  deleteCookie('stackyr_session_uid');
  deleteCookie('stackyr_role');
  deleteCookie('stackyr_division');
}
