/**
 * Quản lý vòng đời tự động của chương trình khuyến mãi (theo giờ Việt Nam UTC+7):
 * - status = 0: Đã dừng (Tạm dừng thủ công hoặc Đã hết hạn)
 * - status = 1: Đang áp dụng (start_date <= now <= end_date)
 * - status = 2: Chờ bắt đầu (Chưa tới start_date, sẽ tự kích hoạt khi đến hạn)
 */

const VIETNAM_OFFSET = '+07:00';

/**
 * Chuẩn hóa giá trị ngày từ client (`YYYY-MM-DD` hoặc ISO datetime) thành `Date`.
 * Với chuỗi chỉ có ngày (`YYYY-MM-DD`), `start_date` lấy 00:00:00+07:00
 * và `end_date` (`endOfDay: true`) lấy 23:59:59+07:00.
 */
export function parsePromotionDateInput(value, { endOfDay = false } = {}) {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const timePart = endOfDay ? '23:59:59' : '00:00:00';
      return new Date(`${trimmed}T${timePart}${VIETNAM_OFFSET}`);
    }
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Định dạng `Date` thành chuỗi MySQL `YYYY-MM-DD HH:MM:SS` theo giờ local của process Node
 * (khớp với `timezone: 'local'` mặc định của pool mysql2).
 */
export function formatMysqlDate(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Xác định trạng thái thực tế và có được phép áp dụng `discount_price` hay không.
 */
export function resolvePromotionLifecycleStatus({ desiredStatus, startDate, endDate, now = new Date() }) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const startMs = startDate ? new Date(startDate).getTime() : NaN;
  const endMs = endDate ? new Date(endDate).getTime() : NaN;

  if (Number(desiredStatus) === 0) {
    const expired = !isNaN(endMs) && nowMs > endMs;
    return {
      effectiveStatus: 0,
      shouldApplyDiscount: false,
      phase: expired ? 'expired' : 'paused',
    };
  }

  if (!isNaN(endMs) && nowMs > endMs) {
    return {
      effectiveStatus: 0,
      shouldApplyDiscount: false,
      phase: 'expired',
    };
  }

  if (!isNaN(startMs) && nowMs < startMs) {
    return {
      effectiveStatus: 2,
      shouldApplyDiscount: false,
      phase: 'scheduled',
    };
  }

  return {
    effectiveStatus: 1,
    shouldApplyDiscount: true,
    phase: 'active',
  };
}

/**
 * Xóa `discount_price` của các sản phẩm thuộc danh sách khuyến mãi truyền vào,
 * nhưng giữ nguyên nếu sản phẩm đó còn thuộc khuyến mãi khác đang chạy
 * và KHÔNG đụng vào sản phẩm giảm giá thủ công (không có trong `promotion_products`).
 */
export async function clearPromotionDiscounts(queryFn, promotionIds, nowStr) {
  if (!Array.isArray(promotionIds) || promotionIds.length === 0) return;
  const placeholders = promotionIds.map(() => '?').join(',');
  await queryFn(
    `UPDATE products p
     JOIN promotion_products pp ON p.id = pp.product_id
     SET p.discount_price = NULL
     WHERE pp.promotion_id IN (${placeholders})
       AND NOT EXISTS (
         SELECT 1
         FROM promotion_products pp2
         JOIN promotions pr2 ON pp2.promotion_id = pr2.id
         WHERE pp2.product_id = p.id
           AND pr2.id NOT IN (${placeholders})
           AND pr2.status = 1
           AND pr2.start_date <= ?
           AND pr2.end_date >= ?
       )`,
    [...promotionIds, ...promotionIds, nowStr, nowStr]
  );
}

/**
 * Đồng bộ vòng đời khuyến mãi theo thời gian thực:
 * 1. Quá `end_date` -> tự chuyển `status = 0` và xóa `discount_price` của SP thuộc KM đó.
 * 2. Chưa tới `start_date` nhưng đang `status = 1` -> chuyển sang `status = 2` (Chờ bắt đầu) và bỏ `discount_price`.
 * 3. Đến `start_date` (đang `status = 2` và chưa qua `end_date`) -> tự bật `status = 1` và áp `discount_price`.
 */
async function runLifecycleSync(queryFn, now = new Date()) {
  const nowStr = formatMysqlDate(now);
  const summary = { expiredIds: [], deferredIds: [], activatedIds: [] };

  // 1. Tự tắt khuyến mãi đã hết hạn
  const expiredPromos = await queryFn(
    'SELECT id, title FROM promotions WHERE status IN (1, 2) AND end_date < ?',
    [nowStr]
  );
  if (expiredPromos.length > 0) {
    const expiredIds = expiredPromos.map((p) => p.id);
    const placeholders = expiredIds.map(() => '?').join(',');
    await clearPromotionDiscounts(queryFn, expiredIds, nowStr);
    await queryFn(`UPDATE promotions SET status = 0 WHERE id IN (${placeholders})`, expiredIds);
    summary.expiredIds = expiredIds;

    try {
      const titles = expiredPromos.map((p) => `#${p.id} "${p.title}"`).join(', ');
      await queryFn(
        'INSERT INTO system_logs (user_id, action, module, description) VALUES (1, ?, ?, ?)',
        ['AUTO_EXPIRE_PROMOTION', 'PROMOTION', `Tự động kết thúc khuyến mãi hết hạn: ${titles}`]
      );
    } catch {
      // Bỏ qua lỗi ghi log nếu hệ thống chưa có user #1
    }
  }

  // 2. Chưa tới start_date nhưng đang bật -> chuyển về Chờ bắt đầu (status = 2)
  const prematurePromos = await queryFn(
    'SELECT id, title FROM promotions WHERE status = 1 AND start_date > ?',
    [nowStr]
  );
  if (prematurePromos.length > 0) {
    const deferredIds = prematurePromos.map((p) => p.id);
    const placeholders = deferredIds.map(() => '?').join(',');
    await clearPromotionDiscounts(queryFn, deferredIds, nowStr);
    await queryFn(`UPDATE promotions SET status = 2 WHERE id IN (${placeholders})`, deferredIds);
    summary.deferredIds = deferredIds;
  }

  // 3. Đến ngày bắt đầu -> tự bật status = 1 và áp dụng discount_price cho SP đã gán
  const readyPromos = await queryFn(
    'SELECT id, title FROM promotions WHERE status = 2 AND start_date <= ? AND end_date >= ?',
    [nowStr, nowStr]
  );
  if (readyPromos.length > 0) {
    const activatedIds = readyPromos.map((p) => p.id);
    const placeholders = activatedIds.map(() => '?').join(',');
    await queryFn(`UPDATE promotions SET status = 1 WHERE id IN (${placeholders})`, activatedIds);
    await queryFn(
      `UPDATE products p
       JOIN promotion_products pp ON p.id = pp.product_id
       JOIN promotions pr ON pp.promotion_id = pr.id
       SET p.discount_price = ROUND(p.price * (1 - pr.discount_percent / 100), 0)
       WHERE pr.id IN (${placeholders})`,
      activatedIds
    );
    summary.activatedIds = activatedIds;

    try {
      const titles = readyPromos.map((p) => `#${p.id} "${p.title}"`).join(', ');
      await queryFn(
        'INSERT INTO system_logs (user_id, action, module, description) VALUES (1, ?, ?, ?)',
        ['AUTO_ACTIVATE_PROMOTION', 'PROMOTION', `Tự động kích hoạt khuyến mãi đến ngày bắt đầu: ${titles}`]
      );
    } catch {
      // Bỏ qua lỗi ghi log nếu hệ thống chưa có user #1
    }
  }

  return summary;
}

export async function syncPromotionLifecycle(queryFn, customNow) {
  if (customNow !== undefined) {
    return runLifecycleSync(queryFn, customNow);
  }
  if (!global.__promoLifecycleSyncPromise) {
    global.__promoLifecycleSyncPromise = runLifecycleSync(queryFn, new Date()).finally(() => {
      global.__promoLifecycleSyncPromise = null;
    });
  }
  return global.__promoLifecycleSyncPromise;
}
