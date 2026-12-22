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

/**
 * Compute base display size (width, height) so an image with (naturalWidth, naturalHeight)
 * covers (frameWidth, frameHeight) at scale = 1 while preserving aspect ratio.
 */
export function computeBannerCoverBaseSize(frameWidth, frameHeight, naturalWidth, naturalHeight) {
  const fw = Number(frameWidth) || 0;
  const fh = Number(frameHeight) || 0;
  const nw = Number(naturalWidth) || 0;
  const nh = Number(naturalHeight) || 0;

  if (fw <= 0 || fh <= 0 || nw <= 0 || nh <= 0) {
    return { width: fw, height: fh };
  }

  const frameAspect = fw / fh;
  const imgAspect = nw / nh;

  if (imgAspect >= frameAspect) {
    return {
      width: fh * imgAspect,
      height: fh,
    };
  }
  return {
    width: fw,
    height: fw / imgAspect,
  };
}

/**
 * Compute exact crop & export geometry for a banner inside a target frame.
 */
export function computeBannerCropGeometry({
  frameWidth,
  frameHeight,
  naturalWidth,
  naturalHeight,
  scale = 1,
  positionX = 0,
  positionY = 0,
  maxOutputWidth = 2560,
  minOutputWidth = 1280,
}) {
  const fw = Number(frameWidth) || 0;
  const fh = Number(frameHeight) || 0;
  const nw = Number(naturalWidth) || 0;
  const nh = Number(naturalHeight) || 0;
  const safeScale = Math.max(0.1, Number(scale) || 1);
  const px = Number(positionX) || 0;
  const py = Number(positionY) || 0;

  if (fw <= 0 || fh <= 0 || nw <= 0 || nh <= 0) {
    return null;
  }

  const base = computeBannerCoverBaseSize(fw, fh, nw, nh);
  const dispW = base.width * safeScale;
  const dispH = base.height * safeScale;
  const dxScreen = (fw - dispW) / 2 + px;
  const dyScreen = (fh - dispH) / 2 + py;

  const coversFrame =
    dxScreen <= 0.5 &&
    dyScreen <= 0.5 &&
    dxScreen + dispW >= fw - 0.5 &&
    dyScreen + dispH >= fh - 0.5;

  const srcRatio = nw / dispW;
  const sx = -dxScreen * srcRatio;
  const sy = -dyScreen * srcRatio;
  const sw = fw * srcRatio;
  const sh = fh * srcRatio;

  const visibleLeft = Math.max(0, sx);
  const visibleTop = Math.max(0, sy);
  const visibleRight = Math.min(nw, sx + sw);
  const visibleBottom = Math.min(nh, sy + sh);
  const croppedNaturalWidth = Math.max(0, visibleRight - visibleLeft);
  const croppedNaturalHeight = Math.max(0, visibleBottom - visibleTop);

  const frameAspect = fw / fh;
  const desiredWidth = Math.round(sw);
  const targetWidth = Math.min(maxOutputWidth, Math.max(minOutputWidth, desiredWidth));
  const targetHeight = Math.max(1, Math.round(targetWidth / frameAspect));

  const outScale = targetWidth / fw;
  const dxOut = dxScreen * outScale;
  const dyOut = dyScreen * outScale;
  const dwOut = dispW * outScale;
  const dhOut = dispH * outScale;

  return {
    baseWidth: base.width,
    baseHeight: base.height,
    dispW,
    dispH,
    dxScreen,
    dyScreen,
    coversFrame,
    sx,
    sy,
    sw,
    sh,
    croppedNaturalWidth,
    croppedNaturalHeight,
    targetWidth,
    targetHeight,
    dxOut,
    dyOut,
    dwOut,
    dhOut,
  };
}
