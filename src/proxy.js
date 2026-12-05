import { NextResponse } from "next/server";
import { CSRF_HEADER_NAME, CSRF_REJECTED_HEADER, CSRF_SECRET_COOKIE_NAME } from "@/constants";
import { createCsrfSecret, csrfSecretCookieOptions, isValidCsrfToken, needsCsrfToken } from "./utils/csrfTokens";
import { BACKEND_URL, browserHeaders } from "./utils/backend";
import { loginUrlWithoutCredentials } from "./utils/loginRedirect";
import { expiresWithinAMinute } from "./utils/tokenExpiry";

// Secure cookies are only sent over HTTPS. Set COOKIE_SECURE=true wherever the app is served over HTTPS
// (together with app.cookies.secure=true in the backend); leave unset for local development over HTTP.
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';

/** Rejects a changing request whose token wasn't made from this browser's secret (see utils/csrfTokens.js). */
function csrfProtection(request) {
  if (!needsCsrfToken(request.method, request.headers.has('next-action'))) {
    return;
  }
  const secret = request.cookies.get(CSRF_SECRET_COOKIE_NAME)?.value;
  if (!isValidCsrfToken(secret, request.headers.get(CSRF_HEADER_NAME))) {
    // The header tells the browser's csrfFetch to get a new token and try once more (utils/csrfClientUtils.js)
    return new NextResponse("Invalid CSRF token", { status: 403, headers: { [CSRF_REJECTED_HEADER]: 'true' } });
  }
}

/**
 * Gives a browser without a CSRF secret one with this response: in practice its first page load, so the secret is
 * there before the page's JavaScript asks /csrf for a token. Not on /csrf, which creates the secret itself when it's
 * missing: both doing it would send two different secrets.
 */
function giveCsrfSecretIfMissing(request, response) {
  if (request.cookies.has(CSRF_SECRET_COOKIE_NAME) || request.nextUrl.pathname === '/csrf') {
    return;
  }
  response.cookies.set(CSRF_SECRET_COOKIE_NAME, createCsrfSecret(), csrfSecretCookieOptions());
}

/** Sends the login page to its URL without a username or password in it, so they don't stay in the address bar. */
function removeCredentialsFromLoginUrl(request) {
  const cleaned = loginUrlWithoutCredentials(new URL(request.url));
  if (cleaned) {
    return NextResponse.redirect(cleaned);
  }
}

/**
 * A request to the backend's login endpoints: its answer, or null when the backend couldn't give one (not reachable,
 * restarting, or too busy: 5xx, e.g. 503 SERVER_BUSY). That isn't a refused session, so nobody is sent to the login
 * page for it.
 */
async function askAuthServer(request, path, body) {
  try {
    const response = await fetch(`${BACKEND_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...browserHeaders(request.headers),
      },
      body: JSON.stringify(body)
    });
    return response.status >= 500 ? null : response;
  } catch (error) {
    console.warn(`${path}: the backend couldn't be reached`, error);
    return null;
  }
}

/** Whether the backend accepts the access token: 'valid', 'invalid', or 'unanswered' (askAuthServer). */
async function verifyAccessTokenWithAuthServer(request, accessToken) {
  const response = await askAuthServer(request, '/api/login/verify', { accessToken });
  if (!response) {
    return 'unanswered';
  }
  return response.ok ? 'valid' : 'invalid';
}

/**
 * The renewed tokens, { accessToken, refreshToken }; 'refused' when the session can't be renewed, 'unanswered' when
 * the backend couldn't say (askAuthServer).
 */
async function refreshAccessTokenWithAuthServer(request) {
  const refreshToken = request.cookies.get('refresh_token')?.value;
  // Nothing to refresh with: not worth a request
  if (!refreshToken) {
    return 'refused';
  }
  const response = await askAuthServer(request, '/api/login/refresh', { refreshToken });
  if (!response) {
    return 'unanswered';
  }
  if (!response.ok) {
    return 'refused';
  }
  const data = await response.json();
  return { accessToken: data.accessToken, refreshToken: data.refreshToken };
}

async function verifyAccessToken(request) {
  const { pathname, search } = request.nextUrl;

  // Check if the current route is /dashboard or a sub-route (/dashboard/*), or a printed document (/print/*)
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/') || pathname.startsWith('/print/')) {
    const accessToken = request.cookies.get('access_token')?.value;
    // No cookie: nothing for the backend to verify
    const verified = accessToken ? await verifyAccessTokenWithAuthServer(request, accessToken) : 'invalid';
    // The backend couldn't say: the page loads, and its own check tries again (AuthProvider), keeping the user's open
    // windows; the backend still refuses its data requests without a good token
    if (verified === 'unanswered') {
      return undefined;
    }

    // Renewed when it runs out within a minute too: the page's requests would fail with 401 before the page's own
    // check renews it (a minute after loading, and never on a printout)
    if (verified === 'invalid' || expiresWithinAMinute(accessToken)) {
      const refreshed = await refreshAccessTokenWithAuthServer(request);
      if (refreshed !== 'refused' && refreshed !== 'unanswered') {
        const response = NextResponse.next();
        response.cookies.set('access_token', refreshed.accessToken,
          { httpOnly: true, secure: COOKIE_SECURE, path: '/', maxAge: 24 * 60 * 60, sameSite: 'strict' }
        );
        response.cookies.set('refresh_token', refreshed.refreshToken,
          { httpOnly: true, secure: COOKIE_SECURE, path: '/', maxAge: 24 * 60 * 60, sameSite: 'strict' });
        return response;
      }
      // Not renewed, but still good for now, or the backend couldn't say: the page's own check takes over
      if (verified === 'valid' || refreshed === 'unanswered') {
        return undefined;
      }

      const currentPath = pathname + search;
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('callbackUrl', currentPath);

      return NextResponse.redirect(loginUrl);
    }
  }
}

export async function proxy(request) {
  const csrfInvalidResponse = csrfProtection(request);
  if (csrfInvalidResponse) {
    return csrfInvalidResponse;
  }

  const response = removeCredentialsFromLoginUrl(request) ?? (await verifyAccessToken(request)) ?? NextResponse.next();
  giveCsrfSecretIfMissing(request, response);
  return response;
}

export const config = {
  // This matcher allows filtering middleware to run on specific paths.
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     */
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
  ],
}