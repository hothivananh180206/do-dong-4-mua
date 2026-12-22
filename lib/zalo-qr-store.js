import crypto from 'crypto';

const ZALO_QR_TTL_MS = 5 * 60 * 1000; // 5 phút
const CONFIRMED_KEEP_MS = 15 * 60 * 1000; // Giữ thêm 15 phút sau khi xác nhận

function getStore() {
  if (!global.__zaloQrSessions) {
    global.__zaloQrSessions = new Map();
  }
  return global.__zaloQrSessions;
}

export function cleanupExpiredSessions() {
  const store = getStore();
  const now = Date.now();
  for (const [token, session] of store.entries()) {
    const limit = session.status === 'CONFIRMED' ? session.confirmedAt + CONFIRMED_KEEP_MS : session.expiresAt + 60 * 1000;
    if (now > limit) {
      store.delete(token);
    }
  }
}

export function createZaloQrSession({ phone, full_name = '', address = '', mode = 'register' }) {
  cleanupExpiredSessions();
  const store = getStore();
  const token = crypto.randomBytes(16).toString('hex');
  const now = Date.now();
  const session = {
    token,
    phone,
    full_name: full_name.trim(),
    address: address.trim(),
    mode: mode === 'login' ? 'login' : 'register',
    status: 'PENDING',
    user: null,
    initial_password: null,
    createdAt: now,
    expiresAt: now + ZALO_QR_TTL_MS,
    confirmedAt: null,
  };
  store.set(token, session);
  return session;
}

export function getZaloQrSession(token) {
  if (!token) return null;
  cleanupExpiredSessions();
  const store = getStore();
  const session = store.get(token);
  if (!session) return null;

  if (session.status === 'PENDING' && Date.now() > session.expiresAt) {
    session.status = 'EXPIRED';
  }
  return session;
}

export function confirmZaloQrSession(token, { user, initial_password }) {
  const session = getZaloQrSession(token);
  if (!session) return null;

  session.status = 'CONFIRMED';
  session.user = user;
  session.initial_password = initial_password;
  session.confirmedAt = Date.now();
  return session;
}
