/** Where the login page goes when callbackUrl is missing or isn't a page of this site. */
export const DEFAULT_AFTER_LOGIN = '/dashboard';

/** The login form's fields, which a GET of the form by the browser itself put in the URL. */
const CREDENTIAL_PARAMS = ['username', 'password'];

/**
 * The login page's URL without a username or password in its query, or null when it's another page or has neither.
 * The form is a POST and waits for the page's JavaScript (LoginFormClient), but before that the browser could send it
 * as a GET, and an old URL of that kind can still come back from the browser's history.
 *
 * @param {URL} url the requested URL
 * @returns {URL|null} the same URL with only its other params (callbackUrl), or null when there's nothing to remove
 */
export function loginUrlWithoutCredentials(url) {
  if (url.pathname !== '/login' || !CREDENTIAL_PARAMS.some(param => url.searchParams.has(param))) {
    return null;
  }
  const cleaned = new URL(url);
  CREDENTIAL_PARAMS.forEach(param => cleaned.searchParams.delete(param));
  return cleaned;
}

/**
 * The page to go to after signing in: callbackUrl when it's a page of this site, else the dashboard. Read as the
 * browser would read it, against the site's origin, so no spelling of another site gets through: "//evil.com",
 * "/\evil.com" (browsers take a backslash for a slash), a tab or line break inside (browsers drop them).
 *
 * @param {string|null} callbackUrl the login page's callbackUrl param
 * @param {string} origin           the site's, e.g. window.location.origin
 * @returns {string} a path on the site, with its query and hash
 */
export function afterLoginPath(callbackUrl, origin) {
  if (!callbackUrl || !callbackUrl.startsWith('/')) {
    return DEFAULT_AFTER_LOGIN;
  }
  try {
    const target = new URL(callbackUrl, origin);
    return target.origin === origin ? `${target.pathname}${target.search}${target.hash}` : DEFAULT_AFTER_LOGIN;
  } catch {
    return DEFAULT_AFTER_LOGIN;
  }
}
