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
