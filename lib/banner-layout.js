/**
 * Pure helpers for sorting, reordering, and interspersing homepage banners between products.
 */

export function sortBannersByPosition(banners = []) {
  if (!Array.isArray(banners)) return [];
  return [...banners].sort((a, b) => {
    const orderA = Number.isFinite(Number(a?.display_order)) ? Number(a.display_order) : 0;
    const orderB = Number.isFinite(Number(b?.display_order)) ? Number(b.display_order) : 0;
    if (orderA !== orderB) return orderA - orderB;
    return (Number(a?.id) || 0) - (Number(b?.id) || 0);
  });
}

export function computeBannerReorderUpdates(banners = [], targetBannerId, newPosition, overrideFields = null) {
  const sorted = sortBannersByPosition(banners);
  const currentIndex = sorted.findIndex((b) => String(b.id) === String(targetBannerId));
  if (currentIndex === -1) return [];

  const parsedPos = parseInt(newPosition, 10);
  const clampedPos = Math.max(1, Math.min(sorted.length, Number.isNaN(parsedPos) ? currentIndex + 1 : parsedPos));

  const reordered = [...sorted];
  const [moved] = reordered.splice(currentIndex, 1);
  reordered.splice(clampedPos - 1, 0, moved);

  const updates = [];
  reordered.forEach((bn, idx) => {
    const nextOrder = idx + 1;
    const isTarget = String(bn.id) === String(targetBannerId);
    const currentOrder = Number.isFinite(Number(bn.display_order)) ? Number(bn.display_order) : 0;

    if (isTarget || currentOrder !== nextOrder) {
      const merged = isTarget && overrideFields ? { ...bn, ...overrideFields } : bn;
      updates.push({
        id: bn.id,
        title: merged.title,
        image_url: merged.image_url,
        link_url: merged.link_url || '/',
        display_order: nextOrder,
        status: merged.status !== undefined ? Number(merged.status) : 1,
      });
    }
  });

  return updates;
}

export function buildInterspersedProductSections(products = [], banners = [], chunkSize = 4) {
  const safeProducts = Array.isArray(products) ? products : [];
  const sortedBanners = sortBannersByPosition(banners);
  const size = Math.max(1, Number(chunkSize) || 4);

  const chunks = [];
  for (let i = 0; i < safeProducts.length; i += size) {
    chunks.push(safeProducts.slice(i, i + size));
  }

  const sections = chunks.map((chunk, idx) => ({
    index: idx,
    products: chunk,
    banner: sortedBanners[idx] || null,
  }));

  const trailingBanners = sortedBanners.slice(chunks.length);
  return { sections, trailingBanners };
}
