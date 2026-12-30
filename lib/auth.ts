import type { NextAuthOptions, Session } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import {
  BACKEND_URL,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
} from '@/utils/environments';
import { frontendKeyHeaders } from '@/utils/frontend-key';
import { isBackendTokenExpired } from './backend-token';

// Exchange the Google id_token for a backend-issued session JWT. The backend
// verifies the id_token against Google, provisions the user on first sign-in,
// and returns { accessToken, user }. Runs once per sign-in (server-side).
async function exchangeGoogleIdToken(idToken: string) {
  try {
    const res = await fetch(`${BACKEND_URL}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...frontendKeyHeaders() },
      body: JSON.stringify({ idToken }),
      cache: 'no-store',
    });
    if (!res.ok) {
      console.error(
        '[auth] backend google login failed:',
        res.status,
        await res.text()
      );
      return null;
    }
    return (await res.json()) as {
      accessToken: string;
      user: Record<string, unknown>;
    };
  } catch (err) {
    console.error('[auth] backend google login error:', err);
    return null;
  }
}

// Authoritative re-read of the logged-in user, used when the client calls
// `update()` on the session (e.g. after saving the profile) so changes show
// up without re-login. Server-side only; never trusts client-sent data.
async function fetchBackendUser(backendToken: string) {
  try {
    const res = await fetch(`${BACKEND_URL}/api/users/me`, {
      headers: {
        Authorization: `Bearer ${backendToken}`,
        ...frontendKeyHeaders(),
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch (err) {
    console.error('[auth] backend user refresh error:', err);
    return null;
  }
}

const IS_PROD = process.env.NODE_ENV === 'production';

/**
 * The admin panel lives on admin.legasmuebles.com and shares this app, so the
 * session cookie is scoped to the whole domain: logging in on the storefront
 * also authenticates the panel. Unset in development (default cookies).
 */
const COOKIE_DOMAIN = process.env.NEXTAUTH_COOKIE_DOMAIN;

export const authOptions: NextAuthOptions = {
  // Stateless JWT sessions: the backend token + user are persisted on the
  // (encrypted, httpOnly) NextAuth token via the jwt callback below.
  session: { strategy: 'jwt' },
  // The default NextAuth screen was confusing (it looked like the admin
  // panel). Both the shop and the panel sign in from /login.
  pages: {
    signIn: '/login',
    error: '/login',
  },
  ...(IS_PROD && COOKIE_DOMAIN
    ? {
        cookies: {
          sessionToken: {
            name: '__Secure-next-auth.session-token',
            options: {
              httpOnly: true,
              sameSite: 'lax' as const,
              path: '/',
              secure: true,
              domain: COOKIE_DOMAIN,
            },
          },
          callbackUrl: {
            name: '__Secure-next-auth.callback-url',
            options: {
              sameSite: 'lax' as const,
              path: '/',
              secure: true,
              domain: COOKIE_DOMAIN,
            },
          },
        },
      }
    : {}),
  providers: [
    GoogleProvider({
      clientId: GOOGLE_CLIENT_ID!,
      clientSecret: GOOGLE_CLIENT_SECRET!,
    }),
  ],
  callbacks: {
    /**
     * Allow callbacks to any *.legasmuebles.com host. The panel is a separate
     * app on admin.legasmuebles.com, and NextAuth only accepts same-host
     * callbacks by default.
     */
    async redirect({ url, baseUrl }) {
      if (url.startsWith('/')) return `${baseUrl}${url}`;
      try {
        const target = new URL(url);
        const base = new URL(baseUrl);
        const root = base.hostname.replace(/^www\./, '');
        const sameHost =
          target.hostname === base.hostname ||
          target.hostname.endsWith(`.${root}`);
        if (sameHost) return url;
      } catch {
        // fall through to the base URL
      }
      return baseUrl;
    },
    // Runs server-side. On initial sign-in `account` carries the Google
    // id_token; we exchange it for a backend session JWT once and cache both
    // the token and the backend user on the NextAuth token.
    async jwt({ token, account, trigger }) {
      if (account?.id_token) {
        const result = await exchangeGoogleIdToken(account.id_token);
        if (!result) {
          // Without the backend token the session would look signed in but
          // every server call (orders, profile) would be anonymous. Fail the
          // sign-in instead, so the login page can explain what happened.
          throw new Error('backend-login-failed');
        }
        token.backendToken = result.accessToken;
        token.backendUser = result.user as typeof token.backendUser;
      }

      // Drop an expired backend token instead of forwarding it: a stale
      // Bearer makes the backend treat the caller as anonymous.
      if (
        token.backendToken &&
        isBackendTokenExpired(token.backendToken as string)
      ) {
        delete token.backendToken;
        delete token.backendUser;
      }

      if (trigger === 'update' && token.backendToken) {
        // Client called session.update() (e.g. after a profile save):
        // re-read the authoritative user so the cached copy stays fresh.
        const fresh = await fetchBackendUser(token.backendToken as string);
        if (fresh) {
          token.backendUser = fresh as typeof token.backendUser;
        }
      }
      return token;
    },
    // Runs on every session read. Copies the cached backend user into the
    // client-visible session. The backendToken is intentionally NOT exposed
    // here — server code reads it from the NextAuth token (see server-auth.ts).
    // Allowlist the fields the UI actually needs (profile prefill, checkout,
    // greeting) so a new internal field on the backend user DTO can't leak to
    // the browser by accident.
    async session({ session, token }) {
      // No valid backend token: there is no usable session. Returning an
      // empty object makes both getServerSession (returns null) and the
      // /api/auth/session client fetch treat the caller as unauthenticated,
      // instead of advertising a login the backend silently rejects.
      if (!token.backendToken) {
        return {} as Session;
      }
      const u = (token.backendUser ?? {}) as Record<string, unknown>;
      const pick = <K extends string>(keys: K[]) =>
        Object.fromEntries(
          keys.filter((k) => u[k] !== undefined).map((k) => [k, u[k]])
        );
      return {
        ...session,
        user: {
          ...session.user,
          ...pick([
            'id',
            'role',
            'firstName',
            'lastName',
            'phoneNumber',
            'dni',
            'address',
            'city',
            'state',
            'zipCode',
            'country',
          ]),
        },
      };
    },
  },
};
