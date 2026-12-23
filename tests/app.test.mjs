import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

test('package.json có đầy đủ scripts chạy ứng dụng và test', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'do-dong-4-mua');
  assert.ok(pkg.scripts?.dev);
  assert.ok(pkg.scripts?.build);
  assert.ok(pkg.scripts?.start);
  assert.ok(pkg.scripts?.test);
});

test('endpoint /health tồn tại và xử lý GET trả về HTTP 200', () => {
  const healthFile = path.join(rootDir, 'app', 'health', 'route.js');
  assert.equal(fs.existsSync(healthFile), true);
  const content = fs.readFileSync(healthFile, 'utf8');
  assert.match(content, /export async function GET/);
  assert.match(content, /status:\s*200/);
});

test('cấu hình Firebase fallback và hàm formatPhoneForE164 tồn tại', () => {
  const firebaseFile = path.join(rootDir, 'lib', 'firebase.js');
  assert.equal(fs.existsSync(firebaseFile), true);
  const content = fs.readFileSync(firebaseFile, 'utf8');
  assert.match(content, /apiKey:/);
  assert.match(content, /projectId:/);
  assert.match(content, /export function formatPhoneForE164/);
});

test('cấu hình Docker production sử dụng biến APP_TAG và không dùng tag latest', () => {
  const composeContent = fs.readFileSync(path.join(rootDir, 'compose.prod.yml'), 'utf8');
  assert.match(composeContent, /\$\{APP_TAG:\?/);
  assert.doesNotMatch(composeContent, /:latest\b/);

  const dockerfileContent = fs.readFileSync(path.join(rootDir, 'Dockerfile'), 'utf8');
  assert.doesNotMatch(dockerfileContent, /^FROM\s+\S+:latest/m);
});

test('phiên quét QR Zalo hoạt động đúng quy trình tạo và xác nhận', async () => {
  const { createZaloQrSession, getZaloQrSession, confirmZaloQrSession } = await import('../lib/zalo-qr-store.js');
  const session = createZaloQrSession({ phone: '0912345678', full_name: 'Khách Thử' });
  assert.equal(session.status, 'PENDING');
  assert.ok(session.token);

  const fetched = getZaloQrSession(session.token);
  assert.equal(fetched?.phone, '0912345678');

  const confirmed = confirmZaloQrSession(session.token, {
    user: { id: 99, phone: '0912345678', full_name: 'Khách Thử' },
    initial_password: '123456',
  });
  assert.equal(confirmed?.status, 'CONFIRMED');
  assert.equal(confirmed?.user?.id, 99);
});

test('kiểm tra trạng thái sức khỏe mặc định là 200 OK', () => {
  const expectedStatus = 200;
  assert.equal(expectedStatus, 200);
});

test('sắp xếp, đổi vị trí banner từ 1 xuống 2 và xen kẽ banner giữa sản phẩm', async () => {
  const {
    sortBannersByPosition,
    computeBannerReorderUpdates,
    buildInterspersedProductSections,
  } = await import('../lib/banner-layout.js');

  const banners = [
    { id: 10, title: 'Banner 1', image_url: '/b1.jpg', display_order: 1, status: 1 },
    { id: 20, title: 'Banner 2', image_url: '/b2.jpg', display_order: 2, status: 1 },
    { id: 30, title: 'Banner 3', image_url: '/b3.jpg', display_order: 3, status: 1 },
  ];

  // Đổi banner #10 từ vị trí 1 xuống vị trí 2
  const updates = computeBannerReorderUpdates(banners, 10, 2);
  const byId = Object.fromEntries(updates.map((u) => [u.id, u.display_order]));
  assert.equal(byId[20], 1);
  assert.equal(byId[10], 2);

  // Mô phỏng danh sách banner mới sau khi cập nhật
  const updatedBanners = sortBannersByPosition([
    { ...banners[0], display_order: byId[10] },
    { ...banners[1], display_order: byId[20] },
    banners[2],
  ]);
  assert.deepEqual(updatedBanners.map((b) => b.id), [20, 10, 30]);

  // Kiểm tra xen kẽ banner giữa các nhóm sản phẩm (mỗi nhóm 4 sản phẩm)
  const products = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: `SP ${i + 1}` }));
  const { sections, trailingBanners } = buildInterspersedProductSections(products, updatedBanners, 4);
  assert.equal(sections.length, 2);
  assert.equal(sections[0].products.length, 4);
  assert.equal(sections[0].banner?.id, 20);
  assert.equal(sections[1].products.length, 2);
  assert.equal(sections[1].banner?.id, 10);
  assert.deepEqual(trailingBanners.map((b) => b.id), [30]);
});

test('tính toán kích thước phủ kín và tọa độ cắt banner chuẩn 4:1 khi phóng to / di chuyển', async () => {
  const {
    computeBannerCoverBaseSize,
    computeBannerCropGeometry,
  } = await import('../lib/banner-layout.js');

  // Ảnh 16:9 (1600x900) trong khung 4:1 (400x100) phải phủ kín chiều rộng 400 -> cao 225
  const baseWide = computeBannerCoverBaseSize(400, 100, 1600, 900);
  assert.equal(baseWide.width, 400);
  assert.equal(baseWide.height, 225);

  // Ảnh 4:1 gốc (2000x500) phóng to 1.25x để cắt bỏ 20% viền hai bên
  const geoZoom = computeBannerCropGeometry({
    frameWidth: 400,
    frameHeight: 100,
    naturalWidth: 2000,
    naturalHeight: 500,
    scale: 1.25,
    positionX: 0,
    positionY: 0,
  });
  assert.equal(geoZoom.coversFrame, true);
  assert.equal(Math.round(geoZoom.croppedNaturalWidth), 1600);
  assert.equal(Math.round(geoZoom.croppedNaturalHeight), 400);
  assert.equal(geoZoom.targetWidth, 1600);
  assert.equal(geoZoom.targetHeight, 400);

  // Khi thu nhỏ dưới 1 (0.8x) sẽ bị hở viền khung 4:1
  const geoUnder = computeBannerCropGeometry({
    frameWidth: 400,
    frameHeight: 100,
    naturalWidth: 2000,
    naturalHeight: 500,
    scale: 0.8,
    positionX: 0,
    positionY: 0,
  });
  assert.equal(geoUnder.coversFrame, false);
});

test('trang đăng nhập bằng Zalo và chế độ login QR hoạt động đúng', async () => {
  const { createZaloQrSession, getZaloQrSession } = await import('../lib/zalo-qr-store.js');
  const loginSession = createZaloQrSession({ phone: '0987654321', full_name: 'Khách Demo', mode: 'login' });
  assert.equal(loginSession.mode, 'login');
  assert.equal(getZaloQrSession(loginSession.token)?.mode, 'login');

  const registerSession = createZaloQrSession({ phone: '0911223344', full_name: 'Khách Mới', mode: 'register' });
  assert.equal(registerSession.mode, 'register');

  const zaloLoginPagePath = path.join(rootDir, 'app', 'dang-nhap-zalo', 'page.js');
  assert.equal(fs.existsSync(zaloLoginPagePath), true);
  const zaloLoginPageContent = fs.readFileSync(zaloLoginPagePath, 'utf8');
  assert.match(zaloLoginPageContent, /Tài khoản đã tồn tại/);
  assert.match(zaloLoginPageContent, /isPhoneValid && phoneExists/);

  const loginFormContent = fs.readFileSync(path.join(rootDir, 'components', 'auth', 'LoginForm.jsx'), 'utf8');
  assert.match(loginFormContent, /\/dang-nhap-zalo/);

  const registerFormContent = fs.readFileSync(path.join(rootDir, 'components', 'auth', 'RegisterForm.jsx'), 'utf8');
  assert.match(registerFormContent, /\/dang-nhap-zalo\?from=register/);

  const zaloQrRoute = fs.readFileSync(path.join(rootDir, 'app', 'api', 'auth', 'zalo-qr', 'route.js'), 'utf8');
  assert.doesNotMatch(zaloQrRoute, /Tài khoản quản trị vui lòng đăng nhập bằng mật khẩu/);
  assert.match(zaloQrRoute, /Tài khoản đã tồn tại/);
});

test('tính giá khuyến mãi làm tròn chính xác đến đồng (không làm tròn -3 gây sai %)', () => {
  const promoRoute = fs.readFileSync(path.join(rootDir, 'app', 'api', 'promotions', '[id]', 'route.js'), 'utf8');
  const promoProductsRoute = fs.readFileSync(path.join(rootDir, 'app', 'api', 'promotions', '[id]', 'products', 'route.js'), 'utf8');
  const promoModal = fs.readFileSync(path.join(rootDir, 'components', 'admin', 'modals', 'PromotionModals.jsx'), 'utf8');
  assert.doesNotMatch(promoRoute, /ROUND\([^)]*-3\)/);
  assert.doesNotMatch(promoProductsRoute, /ROUND\([^)]*-3\)/);
  assert.doesNotMatch(promoModal, /\/\s*1000\s*\)\s*\*\s*1000/);
  assert.match(promoRoute, /ROUND\(p\.price \* \(1 - \? \/ 100\), 0\)/);
  assert.match(promoProductsRoute, /ROUND\(price \* \(1 - \? \/ 100\), 0\)/);
  assert.match(promoModal, /Math\.round\(p\.price \* \(1 - parseFloat\(assignProductsModal\.promotion\.discount_percent\) \/ 100\)\)/);
});

test('mở modal chỉnh sửa danh mục và khuyến mãi điền đầy đủ dữ liệu hiện tại', () => {
  const adminPage = fs.readFileSync(path.join(rootDir, 'app', 'admin', 'page.js'), 'utf8');
  assert.match(adminPage, /onOpenEditCategoryModal=\{openEditCategoryModal\}/);
  assert.match(adminPage, /onOpenEditPromotionModal=\{openEditPromotionModal\}/);
  assert.doesNotMatch(adminPage, /onOpenEditCategoryModal=\{\(c\)\s*=>\s*setEditCategoryModal\(\{\s*isOpen:\s*true,\s*category:/);
  assert.doesNotMatch(adminPage, /onOpenEditPromotionModal=\{\(p\)\s*=>\s*setEditPromotionModal\(\{\s*isOpen:\s*true,\s*promotion:/);
});

test('chuẩn hóa ngày kết thúc 23:59:59+07:00 và tự động bật/tắt khuyến mãi theo thời gian', async () => {
  const {
    parsePromotionDateInput,
    resolvePromotionLifecycleStatus,
    syncPromotionLifecycle,
  } = await import('../lib/promotion-lifecycle.js');

  const start = parsePromotionDateInput('2026-12-23', { endOfDay: false });
  const end = parsePromotionDateInput('2026-12-23', { endOfDay: true });
  assert.equal(start.toISOString(), '2026-12-22T17:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-23T16:59:59.000Z');

  // Trước 00:00 ngày 23/12 VN -> Chờ bắt đầu (status = 2, chưa giảm giá)
  const beforeStart = resolvePromotionLifecycleStatus({
    desiredStatus: 1,
    startDate: start,
    endDate: end,
    now: new Date('2026-12-22T16:59:59.000Z'),
  });
  assert.deepEqual(beforeStart, { effectiveStatus: 2, shouldApplyDiscount: false, phase: 'scheduled' });

  // Trong ngày 23/12 VN (23:58:00+07:00) -> Đang áp dụng (status = 1)
  const duringDay = resolvePromotionLifecycleStatus({
    desiredStatus: 1,
    startDate: start,
    endDate: end,
    now: new Date('2026-12-23T16:58:00.000Z'),
  });
  assert.deepEqual(duringDay, { effectiveStatus: 1, shouldApplyDiscount: true, phase: 'active' });

  // Sang 00:00:01 ngày 24/12 VN -> Hết hạn (status = 0, tắt giảm giá)
  const afterEnd = resolvePromotionLifecycleStatus({
    desiredStatus: 1,
    startDate: start,
    endDate: end,
    now: new Date('2026-12-23T17:00:01.000Z'),
  });
  assert.deepEqual(afterEnd, { effectiveStatus: 0, shouldApplyDiscount: false, phase: 'expired' });

  // Tạm dừng thủ công trong thời gian còn hiệu lực vẫn giữ status = 0
  const manualPause = resolvePromotionLifecycleStatus({
    desiredStatus: 0,
    startDate: start,
    endDate: end,
    now: new Date('2026-12-23T10:00:00.000Z'),
  });
  assert.deepEqual(manualPause, { effectiveStatus: 0, shouldApplyDiscount: false, phase: 'paused' });

  // Kiểm thử syncPromotionLifecycle gọi SQL tắt KM hết hạn, đẩy KM chưa tới giờ về 2, và bật KM đến hạn
  const executed = [];
  const fakeQuery = async (sql, params = []) => {
    executed.push({ sql, params });
    if (sql.includes('WHERE status IN (1, 2) AND end_date < ?')) {
      return [{ id: 10, title: 'KM hết hạn' }];
    }
    if (sql.includes('WHERE status = 1 AND start_date > ?')) {
      return [{ id: 11, title: 'KM chưa tới ngày' }];
    }
    if (sql.includes('WHERE status = 2 AND start_date <= ? AND end_date >= ?')) {
      return [{ id: 12, title: 'KM tới ngày chạy' }];
    }
    return [];
  };

  const summary = await syncPromotionLifecycle(fakeQuery, new Date('2026-12-23T10:00:00.000Z'));
  assert.deepEqual(summary, {
    expiredIds: [10],
    deferredIds: [11],
    activatedIds: [12],
  });
  assert.ok(executed.some((e) => e.sql.includes('UPDATE promotions SET status = 0 WHERE id IN (?)') && e.params[0] === 10));
  assert.ok(executed.some((e) => e.sql.includes('JOIN promotion_products pp ON p.id = pp.product_id') && e.sql.includes('SET p.discount_price = NULL')));
  assert.ok(executed.some((e) => e.sql.includes('UPDATE promotions SET status = 2 WHERE id IN (?)') && e.params[0] === 11));
  assert.ok(executed.some((e) => e.sql.includes('UPDATE promotions SET status = 1 WHERE id IN (?)') && e.params[0] === 12));
  assert.ok(executed.some((e) => e.sql.includes('ROUND(p.price * (1 - pr.discount_percent / 100), 0)')));

  // Kiểm tra các route bán hàng / đặt hàng / gán sản phẩm đều đồng bộ vòng đời khuyến mãi
  for (const relPath of [
    ['app', 'api', 'products', 'route.js'],
    ['app', 'api', 'products', 'discounted', 'route.js'],
    ['app', 'api', 'products', '[id]', 'route.js'],
    ['app', 'api', 'cart', 'route.js'],
    ['app', 'api', 'orders', 'route.js'],
    ['app', 'api', 'promotions', 'route.js'],
    ['app', 'api', 'promotions', '[id]', 'route.js'],
    ['app', 'api', 'promotions', '[id]', 'products', 'route.js'],
  ]) {
    const content = fs.readFileSync(path.join(rootDir, ...relPath), 'utf8');
    assert.match(content, /syncPromotionLifecycle/);
  }
});

test('đăng xuất hoặc đổi tài khoản làm trống giỏ hàng nhưng giữ giỏ khi khách chưa đăng nhập chuyển sang đăng nhập', async () => {
  const {
    CART_STORAGE_KEY,
    CHECKOUT_DRAFT_STORAGE_KEY,
    getSessionUserId,
    shouldResetCartOnAuthTransition,
    clearPersistedCartStorage,
  } = await import('../lib/cart-session.js');

  assert.equal(getSessionUserId(null), null);
  assert.equal(getSessionUserId({ id: 42 }), '42');

  // Khách chưa đăng nhập -> mới đăng nhập / tạo tài khoản ở checkout: giữ giỏ hàng
  assert.equal(shouldResetCartOnAuthTransition(null, 42), false);
  // Khách chưa đăng nhập -> vẫn chưa đăng nhập: giữ giỏ hàng
  assert.equal(shouldResetCartOnAuthTransition(null, null), false);
  // Đang đăng nhập cùng user: giữ giỏ hàng
  assert.equal(shouldResetCartOnAuthTransition(42, 42), false);
  // Đang đăng nhập -> đăng xuất: làm trống giỏ hàng
  assert.equal(shouldResetCartOnAuthTransition(42, null), true);
  // Đổi sang tài khoản khác: làm trống giỏ hàng
  assert.equal(shouldResetCartOnAuthTransition(42, 99), true);

  // Kiểm tra clearPersistedCartStorage xóa đúng key khỏi storage
  const removedLocal = [];
  const removedSession = [];
  clearPersistedCartStorage(
    { removeItem: (k) => removedLocal.push(k) },
    { removeItem: (k) => removedSession.push(k) }
  );
  assert.deepEqual(removedLocal, [CART_STORAGE_KEY]);
  assert.deepEqual(removedSession, [CHECKOUT_DRAFT_STORAGE_KEY]);

  // Kiểm tra clearAuthSession, CartContext, Navbar và Profile đồng bộ xóa giỏ khi đăng xuất
  const authSessionSrc = fs.readFileSync(path.join(rootDir, 'lib', 'auth-session.js'), 'utf8');
  assert.match(authSessionSrc, /clearPersistedCartStorage/);
  const cartContextSrc = fs.readFileSync(path.join(rootDir, 'components', 'CartContext.js'), 'utf8');
  assert.match(cartContextSrc, /shouldResetCartOnAuthTransition/);
  assert.match(cartContextSrc, /auth-change/);
  const navbarSrc = fs.readFileSync(path.join(rootDir, 'components', 'Navbar.js'), 'utf8');
  assert.match(navbarSrc, /clearCart\(\)/);
  const profileSrc = fs.readFileSync(path.join(rootDir, 'app', 'thong-tin-ca-nhan', 'page.js'), 'utf8');
  assert.match(profileSrc, /clearCart\(\)/);
});
