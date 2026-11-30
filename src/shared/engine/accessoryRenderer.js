// Dibuja un accesorio. Hay dos tipos:
//  - Vectorial: la definición trae `draw(ctx, anchors, pose, cat)`.
//  - Imagen (PNG/SVG): la definición trae `image`, `anchor`, `width`, ... (sin código).
// Los accesorios nunca modifican al gato: sólo se pintan encima/detrás de él.

const failed = new Set();

export function drawAccessory(ctx, acc, anchors, pose, cat, images) {
  ctx.save();
  try {
    if (typeof acc.draw === 'function') {
      acc.draw(ctx, anchors, pose, cat);
    } else if (acc.image) {
      drawImageAccessory(ctx, acc, anchors, images);
    }
  } catch (err) {
    // Un accesorio roto no debe tumbar la animación: se avisa una vez y se omite.
    if (!failed.has(acc.id)) {
      failed.add(acc.id);
      console.error(`[sunnycast] El accesorio "${acc.id}" falló al dibujarse:`, err);
    }
  } finally {
    ctx.restore();
  }
}

function drawImageAccessory(ctx, acc, anchors, images) {
  const img = images?.get(acc.image);
  if (!img || !img.complete || !img.naturalWidth) return; // aún cargando o falló
  const anchor = anchors[acc.anchor] || anchors.top;
  const w = acc.width || 40;
  const h = acc.height || (w * img.naturalHeight) / img.naturalWidth;
  const [ox, oy] = acc.offset || [0, 0];
  ctx.translate(anchor.x, anchor.y);
  ctx.rotate((anchor.angle || 0) + ((acc.rotation || 0) * Math.PI) / 180);
  ctx.drawImage(img, ox - w / 2, oy - h / 2, w, h);
}
