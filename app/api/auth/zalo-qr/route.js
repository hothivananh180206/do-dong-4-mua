import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { query } from '@/lib/db';
import { createZaloQrSession, getZaloQrSession } from '@/lib/zalo-qr-store';

function resolvePublicOrigin(request) {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = forwardedHost || request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || (host && !host.includes('localhost') && !host.startsWith('127.0.0.1') ? 'https' : 'http');
  if (host) {
    return `${proto}://${host.split(',')[0].trim()}`;
  }
  return new URL(request.url).origin;
}

export async function POST(request) {
  try {
    const body = await request.json();
    const cleanPhone = (body.phone || '').trim().replace(/[\s\.\-]+/g, '');
    const fullName = (body.full_name || '').trim();
    const address = (body.address || '').trim();
    const allowExisting = body.mode === 'login';

    const phoneRegex = /^(0|\+84)[0-9]{9}$/;
    if (!phoneRegex.test(cleanPhone)) {
      return NextResponse.json(
        { success: false, message: 'Số điện thoại không đúng định dạng (yêu cầu 10 chữ số).' },
        { status: 400 }
      );
    }

    const existing = await query('SELECT id, role_id, full_name, status FROM users WHERE phone = ? LIMIT 1', [cleanPhone]);
    if (existing.length > 0) {
      const found = existing[0];
      if (!allowExisting) {
        return NextResponse.json(
          { success: false, exists: true, message: 'Tài khoản đã tồn tại! Số điện thoại này đã có trên hệ thống, vui lòng đăng nhập.' },
          { status: 409 }
        );
      }
      if (found.status === 0) {
        return NextResponse.json(
          { success: false, message: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.' },
          { status: 403 }
        );
      }
    }

    const sessionMode = existing.length > 0 && allowExisting ? 'login' : 'register';
    const session = createZaloQrSession({
      phone: cleanPhone,
      full_name: fullName || existing[0]?.full_name || '',
      address,
      mode: sessionMode,
    });

    const origin = resolvePublicOrigin(request);
    const verifyUrl = `${origin}/zalo-xac-thuc?token=${session.token}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#005BE0',
        light: '#FFFFFF',
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        token: session.token,
        phone: session.phone,
        mode: session.mode,
        verifyUrl,
        qrDataUrl,
        expiresAt: session.expiresAt,
      },
    });
  } catch (error) {
    console.error('Create Zalo QR session error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = (searchParams.get('token') || '').trim();

    if (!token) {
      return NextResponse.json({ success: false, message: 'Thiếu mã phiên QR.' }, { status: 400 });
    }

    const session = getZaloQrSession(token);
    if (!session) {
      return NextResponse.json({ success: false, status: 'NOT_FOUND', message: 'Mã QR không tồn tại hoặc đã hết hạn.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        token: session.token,
        status: session.status,
        mode: session.mode || 'register',
        phone: session.phone,
        full_name: session.full_name,
        expiresAt: session.expiresAt,
        user: session.status === 'CONFIRMED' ? session.user : null,
        initial_password: session.status === 'CONFIRMED' ? session.initial_password : null,
      },
    });
  } catch (error) {
    console.error('Get Zalo QR session error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
