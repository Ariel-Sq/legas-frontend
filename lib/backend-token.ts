/**
 * Read the expiry (`exp`) claim of a backend-issued JWT.
 *
 * The signature is NOT verified here — the backend remains the only authority
 * for authentication. This is only used to stop sending an already-expired
 * token and to avoid presenting a session that the backend will treat as
 * anonymous.
 */
export function isBackendTokenExpired(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!token) return true;
  const segment = token.split('.')[1];
  if (!segment) return true;

  try {
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    // No numeric exp: let the backend decide (it rejects tokens without exp).
    if (typeof payload.exp !== 'number') return false;
    // 30s safety margin so a request never carries a token about to expire.
    return payload.exp * 1000 <= nowMs + 30_000;
  } catch {
    return true;
  }
}
