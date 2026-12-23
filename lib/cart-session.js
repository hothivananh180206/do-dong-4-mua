export const CART_STORAGE_KEY = 'dodong4mua_cart';
export const CHECKOUT_DRAFT_STORAGE_KEY = 'dodong4mua_checkout_draft';

/**
 * Normalize a session object's user ID to a non-empty string or null.
 * @param {object|null|undefined} session
 * @returns {string|null}
 */
export function getSessionUserId(session) {
  if (!session || session.id === undefined || session.id === null || session.id === '') {
    return null;
  }
  return String(session.id);
}

/**
 * Determine whether the cart should be cleared across an auth transition.
 * - Authenticated user -> Logged out (null): reset cart to empty.
 * - Authenticated user A -> Different authenticated user B: reset cart to empty.
 * - Guest (null) -> Logged-in user: keep guest cart items for seamless checkout.
 * @param {string|number|null|undefined} prevUserId
 * @param {string|number|null|undefined} nextUserId
 * @returns {boolean}
 */
export function shouldResetCartOnAuthTransition(prevUserId, nextUserId) {
  const prev = prevUserId !== undefined && prevUserId !== null && prevUserId !== '' ? String(prevUserId) : null;
  const next = nextUserId !== undefined && nextUserId !== null && nextUserId !== '' ? String(nextUserId) : null;
  if (!prev) return false;
  if (!next) return true;
  return prev !== next;
}

/**
 * Synchronously clear persisted cart and checkout draft from browser storage.
 * @param {Storage|undefined} storage
 * @param {Storage|undefined} sessStorage
 */
export function clearPersistedCartStorage(
  storage = typeof window !== 'undefined' ? window.localStorage : undefined,
  sessStorage = typeof window !== 'undefined' ? window.sessionStorage : undefined
) {
  try {
    storage?.removeItem?.(CART_STORAGE_KEY);
  } catch (e) {
    // Ignore storage removal errors
  }
  try {
    sessStorage?.removeItem?.(CHECKOUT_DRAFT_STORAGE_KEY);
  } catch (e) {
    // Ignore storage removal errors
  }
}
