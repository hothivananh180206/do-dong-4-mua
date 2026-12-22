import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  formatMysqlDate,
  parsePromotionDateInput,
  resolvePromotionLifecycleStatus,
  syncPromotionLifecycle,
} from '@/lib/promotion-lifecycle';

export async function GET(request) {
  try {
    await syncPromotionLifecycle(query);

    const { searchParams } = new URL(request.url);
    const all = searchParams.get('all') === '1' || searchParams.get('all') === 'true';
    const nowStr = formatMysqlDate(new Date());

    let sql = `
      SELECT p.*,
             (SELECT COUNT(*) FROM promotion_products pp WHERE pp.promotion_id = p.id) as product_count
      FROM promotions p
    `;
    const params = [];
    if (!all) {
      sql += ` WHERE p.status = 1 AND p.start_date <= ? AND p.end_date >= ?`;
      params.push(nowStr, nowStr);
    }
    sql += ` ORDER BY p.id DESC`;

    const promotions = await query(sql, params);
    return NextResponse.json({ success: true, count: promotions.length, data: promotions });
  } catch (error) {
    console.error('Error fetching promotions:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const title = (body.title || body.name || '').trim();
    const discount_percent = parseFloat(body.discount_percent || body.discount_rate);
    const description = (body.description || '').trim();
    const now = new Date();
    const start_date = body.start_date
      ? parsePromotionDateInput(body.start_date, { endOfDay: false })
      : now;
    const end_date = body.end_date
      ? parsePromotionDateInput(body.end_date, { endOfDay: true })
      : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    if (!title) {
      return NextResponse.json({ success: false, message: 'Vui lòng nhập tên chương trình khuyến mãi!' }, { status: 400 });
    }

    if (isNaN(discount_percent) || discount_percent <= 0 || discount_percent > 100) {
      return NextResponse.json({ success: false, message: 'Phần trăm giảm giá phải từ 1% đến 100%!' }, { status: 400 });
    }

    if (!start_date || !end_date) {
      return NextResponse.json({ success: false, message: 'Định dạng ngày bắt đầu hoặc ngày kết thúc không hợp lệ!' }, { status: 400 });
    }

    if (end_date < start_date) {
      return NextResponse.json({ success: false, message: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu!' }, { status: 400 });
    }

    const lifecycle = resolvePromotionLifecycleStatus({
      desiredStatus: 1,
      startDate: start_date,
      endDate: end_date,
      now,
    });

    const result = await query(
      `INSERT INTO promotions (title, description, discount_percent, start_date, end_date, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        title,
        description,
        discount_percent,
        formatMysqlDate(start_date),
        formatMysqlDate(end_date),
        lifecycle.effectiveStatus,
      ]
    );

    // Ghi nhật ký hệ thống
    await query(
      'INSERT INTO system_logs (user_id, action, module, description) VALUES (1, ?, ?, ?)',
      ['CREATE_PROMOTION', 'PROMOTION', `Tạo chương trình khuyến mãi mới: "${title}" (Giảm ${discount_percent}%)`]
    );

    const statusMessage =
      lifecycle.phase === 'scheduled'
        ? 'Tạo khuyến mãi thành công! Chương trình sẽ tự động bật và giảm giá khi đến ngày bắt đầu.'
        : lifecycle.phase === 'expired'
          ? 'Đã tạo chương trình khuyến mãi ở trạng thái Đã dừng do ngày kết thúc đã qua.'
          : 'Tạo chương trình khuyến mãi thành công!';

    return NextResponse.json({
      success: true,
      message: statusMessage,
      id: result.insertId,
      status: lifecycle.effectiveStatus,
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating promotion:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
