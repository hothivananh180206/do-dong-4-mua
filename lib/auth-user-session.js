import { query } from '@/lib/db';

/**
 * Resolve role permissions and build the canonical client auth session payload.
 * Shared across password login and Zalo QR login so Admin Tổng, Admin Chi Nhánh,
 * and customers receive identical session fields and permissions.
 */
export async function buildAuthUserSession(user) {
  const roleId = Number(user.role_id);
  let permissions = [];

  if (roleId === 1) {
    permissions = ['*'];
  } else if (roleId === 2) {
    const userPerms = await query(
      `SELECT p.permission_name FROM user_permissions up
       JOIN permissions p ON up.permission_id = p.id
       WHERE up.user_id = ?`,
      [user.id]
    );
    if (userPerms && userPerms.length > 0) {
      permissions = userPerms.map((p) => p.permission_name);
    } else {
      const rolePerms = await query(
        `SELECT p.permission_name FROM role_permissions rp
         JOIN permissions p ON rp.permission_id = p.id
         WHERE rp.role_id = ?`,
        [roleId]
      );
      permissions = rolePerms.map((p) => p.permission_name);
    }
  }

  return {
    id: user.id,
    full_name: user.full_name,
    phone: user.phone,
    address: user.address || '',
    role_id: roleId,
    role_name:
      user.role_name ||
      (roleId === 1 ? 'Admin Tổng' : roleId === 2 ? 'Admin Chi Nhánh' : 'Khách hàng'),
    branch_id: user.branch_id ?? null,
    isAdmin: roleId === 1 || roleId === 2,
    permissions,
  };
}
