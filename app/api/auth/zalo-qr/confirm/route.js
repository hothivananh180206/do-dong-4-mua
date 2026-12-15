import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { hashPassword } from '@/lib/auth-passwords';
import { confirmZaloQrSession, getZaloQrSession } from '@/lib/zalo-qr-store';

export async function POST(request) {
  try {
    const body = await request.json();
    const token = (body.token || '').trim();
    const inputName = (body.full_name || '').trim();
    const inputPassword = (body.password || '').trim();

    if (!token) {
      return NextResponse.json({ success: false, message: 'Thiếu mã xác thực QR.' }, { status: 400 });
    }

    const session = getZaloQrSession(token);
    if (!session) {
      return NextResponse.json({ success: false, message: 'Mã QR không tồn tại hoặc đã hết hạn.' }, { status: 404 });
    }

    if (session.status === 'EXPIRED') {
      return NextResponse.json({ success: false, message: 'Mã QR đã hết hạn (quá 5 phút). Vui lòng tạo lại mã QR mới.' }, { status: 410 });
    }

    if (session.status === 'CONFIRMED' && session.user) {
      return NextResponse.json({
        success: true,
        alreadyConfirmed: true,
        message: 'Tài khoản đã được xác nhận qua Zalo!',
        data: {
          user: session.user,
          initial_password: session.initial_password,
        },
      });
    }

    if (inputPassword && inputPassword.length < 6) {
      return NextResponse.json({ success: false, message: 'Mật khẩu phải có tối thiểu 6 ký tự.' }, { status: 400 });
    }

    const cleanPhone = session.phone;
    const finalName = inputName || session.full_name || `Khách Zalo ${cleanPhone.slice(-4)}`;
    const initialPassword = inputPassword.length >= 6 ? inputPassword : '123456';

    const existing = await query('SELECT id, role_id, full_name, phone, address FROM users WHERE phone = ? LIMIT 1', [cleanPhone]);
    if (existing.length > 0) {
      return NextResponse.json(
        { success: false, message: 'Số điện thoại này đã có tài khoản trên hệ thống. Vui lòng đăng nhập trực tiếp.' },
        { status: 409 }
      );
    }

    const hashedPassword = await hashPassword(initialPassword);
    const result = await query(
      `INSERT INTO users (role_id, full_name, phone, password, address, status)
       VALUES (3, ?, ?, ?, ?, 1)`,
      [finalName, cleanPhone, hashedPassword, session.address || '']
    );

    const newUserId = result.insertId;
    const userRecord = {
      id: newUserId,
      role_id: 3,
      role_name: 'Khách hàng',
      full_name: finalName,
      phone: cleanPhone,
      address: session.address || '',
      isAdmin: false,
      permissions: [],
    };

    await query(
      `INSERT INTO system_logs (user_id, action, module, description)
       VALUES (?, 'ZALO_QR_REGISTER', 'USER', ?)`,
      [newUserId, `Tự động tạo tài khoản khách hàng qua quét mã QR Zalo: ${cleanPhone}`]
    );

    confirmZaloQrSession(token, { user: userRecord, initial_password: initialPassword });

    return NextResponse.json({
      success: true,
      message: 'Xác thực Zalo và tạo tài khoản thành công!',
      data: {
        user: userRecord,
        initial_password: initialPassword,
      },
    });
  } catch (error) {
    console.error('Confirm Zalo QR error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
