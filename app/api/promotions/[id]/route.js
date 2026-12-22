import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  clearPromotionDiscounts,
  formatMysqlDate,
  parsePromotionDateInput,
  resolvePromotionLifecycleStatus,
  syncPromotionLifecycle,
} from '@/lib/promotion-lifecycle';

export async function GET(request, { params }) {
  try {
    await syncPromotionLifecycle(query);
    const { id } = await params;
    const promos = await query('SELECT * FROM promotions WHERE id = ?', [id]);
    if (!promos || promos.length === 0) {
      return NextResponse.json({ success: false, message: 'Chương trình khuyến mãi không tồn tại' }, { status: 404 });
    }

    const promotion = promos[0];

    // Lấy danh sách sản phẩm đang được áp dụng chương trình này
    const products = await query(`
      SELECT p.id, p.name, p.price, p.discount_price, p.thumbnail, p.unit, p.stock, c.name as category_name
      FROM promotion_products pp
      JOIN products p ON pp.product_id = p.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE pp.promotion_id = ?
      ORDER BY p.name ASC
    `, [id]);

    promotion.products = products;
    return NextResponse.json({ success: true, data: promotion });
  } catch (error) {
    console.error('Error fetching promotion detail:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const existingPromos = await query('SELECT * FROM promotions WHERE id = ?', [id]);
    if (!existingPromos || existingPromos.length === 0) {
      return NextResponse.json({ success: false, message: 'Khuyến mãi không tồn tại' }, { status: 404 });
    }
    const existingPromo = existingPromos[0];

    const body = await request.json();
    const title = (body.title || body.name || '').trim();
    const discount_percent = parseFloat(body.discount_percent);
    const description = (body.description || '').trim();
    const start_date = body.start_date
      ? parsePromotionDateInput(body.start_date, { endOfDay: false })
      : new Date(existingPromo.start_date);
    const end_date = body.end_date
      ? parsePromotionDateInput(body.end_date, { endOfDay: true })
      : new Date(existingPromo.end_date);
    const desiredStatus = body.status !== undefined
      ? (Number(body.status) === 0 ? 0 : 1)
      : (Number(existingPromo.status) === 0 ? 0 : 1);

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

    const now = new Date();
    const lifecycle = resolvePromotionLifecycleStatus({
      desiredStatus,
      startDate: start_date,
      endDate: end_date,
      now,
    });

    await query(`
      UPDATE promotions 
      SET title = ?,
          description = ?,
          discount_percent = ?,
          start_date = ?,
          end_date = ?,
          status = ?
      WHERE id = ?
    `, [
      title,
      description,
      discount_percent,
      formatMysqlDate(start_date),
      formatMysqlDate(end_date),
      lifecycle.effectiveStatus,
      id
    ]);

    // Chỉ áp giá giảm khi status = 1 và đang trong khoảng [start_date, end_date]
    if (lifecycle.shouldApplyDiscount) {
      await query(`
        UPDATE products p
        JOIN promotion_products pp ON p.id = pp.product_id
        SET p.discount_price = ROUND(p.price * (1 - ? / 100), 0)
        WHERE pp.promotion_id = ?
      `, [discount_percent, id]);
    } else {
      await clearPromotionDiscounts(query, [id], formatMysqlDate(now));
    }

    await query(
      'INSERT INTO system_logs (user_id, action, module, description) VALUES (1, ?, ?, ?)',
      ['UPDATE_PROMOTION', 'PROMOTION', `Cập nhật chương trình khuyến mãi ID #${id}: "${title}" (Giảm ${discount_percent}%)`]
    );

    const message =
      lifecycle.phase === 'scheduled'
        ? 'Cập nhật thành công! Chương trình sẽ tự động bật và áp giá giảm khi đến ngày bắt đầu.'
        : lifecycle.phase === 'expired' && desiredStatus === 1
          ? 'Đã lưu khuyến mãi! Vì ngày kết thúc đã qua nên hệ thống tự tắt khuyến mãi và bỏ giảm giá sản phẩm.'
          : 'Cập nhật chương trình khuyến mãi thành công!';

    return NextResponse.json({ success: true, message, status: lifecycle.effectiveStatus });
  } catch (error) {
    console.error('Error updating promotion:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    await syncPromotionLifecycle(query);
    const { id } = await params;
    const body = await request.json();

    const promos = await query('SELECT * FROM promotions WHERE id = ?', [id]);
    if (!promos || promos.length === 0) {
      return NextResponse.json({ success: false, message: 'Khuyến mãi không tồn tại' }, { status: 404 });
    }
    const promo = promos[0];

    let desiredStatus = promo.status === 0 ? 1 : 0;
    if (body.status !== undefined) {
      desiredStatus = Number(body.status) === 0 ? 0 : 1;
    }

    const now = new Date();
    const lifecycle = resolvePromotionLifecycleStatus({
      desiredStatus,
      startDate: promo.start_date,
      endDate: promo.end_date,
      now,
    });

    if (desiredStatus === 1 && lifecycle.phase === 'expired') {
      return NextResponse.json({
        success: false,
        message: 'Chương trình khuyến mãi đã hết hạn. Vui lòng gia hạn ngày kết thúc trước khi bật lại!'
      }, { status: 400 });
    }

    await query('UPDATE promotions SET status = ? WHERE id = ?', [lifecycle.effectiveStatus, id]);

    if (lifecycle.shouldApplyDiscount) {
      await query(`
        UPDATE products p
        JOIN promotion_products pp ON p.id = pp.product_id
        SET p.discount_price = ROUND(p.price * (1 - ? / 100), 0)
        WHERE pp.promotion_id = ?
      `, [promo.discount_percent, id]);
    } else {
      await clearPromotionDiscounts(query, [id], formatMysqlDate(now));
    }

    const statusText =
      lifecycle.effectiveStatus === 1
        ? 'Đang áp dụng'
        : lifecycle.effectiveStatus === 2
          ? 'Chờ bắt đầu'
          : 'Đã dừng';

    await query(
      'INSERT INTO system_logs (user_id, action, module, description) VALUES (1, ?, ?, ?)',
      ['TOGGLE_PROMOTION', 'PROMOTION', `Chuyển trạng thái khuyến mãi #${id} ("${promo.title}") sang: ${statusText}`]
    );

    const message =
      lifecycle.effectiveStatus === 1
        ? 'Đã kích hoạt chương trình khuyến mãi!'
        : lifecycle.effectiveStatus === 2
          ? 'Chương trình chưa tới ngày bắt đầu — đã đặt Chờ bắt đầu và sẽ tự bật khi tới ngày!'
          : 'Đã tạm dừng chương trình khuyến mãi!';

    return NextResponse.json({
      success: true,
      message,
      status: lifecycle.effectiveStatus
    });
  } catch (error) {
    console.error('Error patching promotion:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;

    const promos = await query('SELECT title FROM promotions WHERE id = ?', [id]);
    if (!promos || promos.length === 0) {
      return NextResponse.json({ success: false, message: 'Khuyến mãi không tồn tại' }, { status: 404 });
    }
    const title = promos[0].title;

    // 1. Hủy giá giảm trên các sản phẩm đang áp dụng
    await clearPromotionDiscounts(query, [id], formatMysqlDate(new Date()));

    // 2. Xóa liên kết sản phẩm - khuyến mãi
    await query('DELETE FROM promotion_products WHERE promotion_id = ?', [id]);

    // 3. Xóa chương trình khuyến mãi
    await query('DELETE FROM promotions WHERE id = ?', [id]);

    await query(
      'INSERT INTO system_logs (user_id, action, module, description) VALUES (1, ?, ?, ?)',
      ['DELETE_PROMOTION', 'PROMOTION', `Xóa chương trình khuyến mãi: "${title}" (ID #${id})`]
    );

    return NextResponse.json({ success: true, message: `Đã xóa chương trình khuyến mãi "${title}" thành công!` });
  } catch (error) {
    console.error('Error deleting promotion:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
