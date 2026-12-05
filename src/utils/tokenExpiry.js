import { jwtDecode } from 'jwt-decode';

/**
 * Whether an access token runs out within a minute (or can't be read, or carries no expiry): it's renewed before a
 * page uses it, so its requests don't fail with 401 halfway.
 *
 * @param nowInSeconds the time now, for tests
 */
export function expiresWithinAMinute(token, nowInSeconds = Math.floor(Date.now() / 1000)) {
  try {
    const { exp } = jwtDecode(token);
    if (typeof exp !== 'number') {
      return true;
    }
    return nowInSeconds >= exp - 60;
  } catch {
    return true;
  }
}
