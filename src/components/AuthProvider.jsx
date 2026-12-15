'use client';

import { createCsrfFetch } from '@/utils/csrfClientUtils';
import { useRouter } from 'next/navigation';
import { createContext, useEffect, useState } from 'react';
import { expiresWithinAMinute } from '@/utils/tokenExpiry';

/**
 * Renews the session's tokens when the access token runs out within a minute. One window at a time: the browser's
 * windows share the cookies, and each refresh token works once, so a window that renewed them leaves the next one
 * nothing to do; windows renewing at once (waking from sleep together) could otherwise present a token two
 * generations old, which ends the session. Without Web Locks (a page not served over HTTPS or from localhost), each
 * window on its own.
 */
async function refreshTokenIfNeeded(csrfFetch, router, setAccessToken) {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('erp-session-refresh',
      () => checkAndRefreshToken(csrfFetch, router, setAccessToken));
  }
  return checkAndRefreshToken(csrfFetch, router, setAccessToken);
}

async function checkAndRefreshToken(csrfFetch, router, setAccessToken) {
  const verifyResponse = await csrfFetch('/api/login/verify', {
    method: 'POST',
    credentials: 'include',
  });

  if (verifyResponse.ok) {
    const data = await verifyResponse.json();
    if (data && data.accessToken) {
      if (!expiresWithinAMinute(data.accessToken)) {
        return;
      }
    }
  }

  // Token is invalid or expired or will expire soon, refresh it
  const refreshResponse = await csrfFetch('/api/login/refresh', {
    method: 'POST',
    credentials: 'include',
  });

  if (refreshResponse.ok) {
    const data = await refreshResponse.json();
    if (data && data.accessToken) {
      setAccessToken(data.accessToken);
      return;
    } else {
      setAccessToken(null);
    }
  } else if (refreshResponse.status !== 401) {
    // Not a refused session but a server that couldn't answer (restarting, down behind the proxy: 5xx): the check
    // runs again a minute later, and the user keeps their open windows and unsaved work
    throw new Error(`Session refresh failed (${refreshResponse.status})`);
  }

  // Back to this page after signing in again, with its open windows (in the URL), as the proxy's redirect does
  const here = `${window.location.pathname}${window.location.search}`;
  router.push(`/login?${new URLSearchParams({ callbackUrl: here })}`);
}

async function loadMe(csrfFetch, setAccessToken) {
  const response = await csrfFetch('/api/login/verify', {
    method: 'POST',
    credentials: 'include',
  });

  if (!response.ok) {
    setAccessToken(null);
  } else {
    const data = await response.json();
    if (data && data.accessToken) {
      setAccessToken(data.accessToken);
    } else {
      setAccessToken(null);
    }
  }
}

/**
 * accessToken: the logged-in user's token (for the username), null until loaded.
 * csrfFetch: fetch for requests that change something; adds the CSRF token (see createCsrfFetch).
 */
export const AuthContext = createContext({
  accessToken: null,
  csrfFetch: createCsrfFetch(),
});

export default function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(null);
  // One for the whole page, so every component shares one token
  const [csrfFetch] = useState(() => createCsrfFetch());
  const router = useRouter();

  // Background checks: if the server can't be reached (network failure, no CSRF token), log it and keep the user
  // where they are. The check runs again a minute later; sending them to the login page would lose their work.
  useEffect(() => {
    const interval = setInterval(() => {
      refreshTokenIfNeeded(csrfFetch, router, setAccessToken)
        .catch((error) => console.warn('Session check failed; trying again in a minute', error));
    }, 60 * 1000);
    return () => clearInterval(interval);
  }, [csrfFetch, router]);

  useEffect(() => {
    loadMe(csrfFetch, setAccessToken)
      .catch((error) => console.warn('Loading the logged-in user failed', error));
  }, [csrfFetch]);

  return (
    <AuthContext value={{ accessToken, csrfFetch }}>
      {children}
    </AuthContext>
  );
}