/*
 * Client-side Chibi / Storybook Portrait Stylizer & Postcard PNG Exporter.
 * Runs 100% in the browser via HTML5 Canvas (no backend or API key required).
 */
(function (global) {
  'use strict';

  const PORTRAIT_SIZE = 220;

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  /**
   * Fast edge-preserving bilateral-like smoothing pass so skin and hair
   * become painterly flat-shaded regions while keeping eyes/mouth crisp.
   */
  function bilateralPass(src, w, h, radius, sigmaColor) {
    const dst = new Uint8ClampedArray(src.length);
    const invTwoSigma2 = 1 / (2 * sigmaColor * sigmaColor);

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        const r0 = src[idx];
        const g0 = src[idx + 1];
        const b0 = src[idx + 2];

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let wSum = 0;

        const y0 = Math.max(0, y - radius);
        const y1 = Math.min(h - 1, y + radius);
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(w - 1, x + radius);

        for (let ny = y0; ny <= y1; ny += 1) {
          for (let nx = x0; nx <= x1; nx += 1) {
            const nIdx = (ny * w + nx) * 4;
            const dr = src[nIdx] - r0;
            const dg = src[nIdx + 1] - g0;
            const db = src[nIdx + 2] - b0;
            const colorDist2 = dr * dr + dg * dg + db * db;
            const spatialDist2 = (nx - x) * (nx - x) + (ny - y) * (ny - y);
            const weight = Math.exp(-colorDist2 * invTwoSigma2 - spatialDist2 * 0.14);
            sumR += src[nIdx] * weight;
            sumG += src[nIdx + 1] * weight;
            sumB += src[nIdx + 2] * weight;
            wSum += weight;
          }
        }

        const inv = wSum > 0 ? 1 / wSum : 1;
        dst[idx] = clamp(Math.round(sumR * inv), 0, 255);
        dst[idx + 1] = clamp(Math.round(sumG * inv), 0, 255);
        dst[idx + 2] = clamp(Math.round(sumB * inv), 0, 255);
        dst[idx + 3] = src[idx + 3];
      }
    }
    return dst;
  }

  /**
   * Warm cel-shading quantization + soft Sobel ink contour overlay.
   */
  function celShadeAndInk(smoothed, w, h, intensity) {
    const out = new Uint8ClampedArray(smoothed.length);
    const levels = Math.round(clamp(10 - intensity * 4.5, 4, 10));
    const step = 255 / levels;
    const edgeStrength = 0.25 + intensity * 0.52;

    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i += 1) {
      const idx = i * 4;
      lum[i] = 0.299 * smoothed[idx] + 0.587 * smoothed[idx + 1] + 0.114 * smoothed[idx + 2];
    }

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        const idx = i * 4;

        let r = smoothed[idx];
        let g = smoothed[idx + 1];
        let b = smoothed[idx + 2];

        // Soft cel quantization blended with original smoothed color
        const qr = Math.round(r / step) * step;
        const qg = Math.round(g / step) * step;
        const qb = Math.round(b / step) * step;
        const blend = 0.35 + intensity * 0.45;
        r = r * (1 - blend) + qr * blend;
        g = g * (1 - blend) + qg * blend;
        b = b * (1 - blend) + qb * blend;

        // Gentle storybook warmth & vibrance
        const avg = (r + g + b) / 3;
        const satBoost = 1.12 + intensity * 0.14;
        r = clamp(avg + (r - avg) * satBoost + 5, 0, 255);
        g = clamp(avg + (g - avg) * satBoost + 2, 0, 255);
        b = clamp(avg + (b - avg) * satBoost - 3, 0, 255);

        // Sobel ink edge detection
        if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
          const tl = lum[(y - 1) * w + (x - 1)];
          const tc = lum[(y - 1) * w + x];
          const tr = lum[(y - 1) * w + (x + 1)];
          const ml = lum[y * w + (x - 1)];
          const mr = lum[y * w + (x + 1)];
          const bl = lum[(y + 1) * w + (x - 1)];
          const bc = lum[(y + 1) * w + x];
          const br = lum[(y + 1) * w + (x + 1)];

          const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
          const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
          const mag = Math.hypot(gx, gy);
          const ink = clamp((mag - 38) / 110, 0, 1) * edgeStrength;
          if (ink > 0.02) {
            r = r * (1 - ink) + 42 * ink;
            g = g * (1 - ink) + 26 * ink;
            b = b * (1 - ink) + 23 * ink;
          }
        }

        out[idx] = clamp(Math.round(r), 0, 255);
        out[idx + 1] = clamp(Math.round(g), 0, 255);
        out[idx + 2] = clamp(Math.round(b), 0, 255);
        out[idx + 3] = 255;
      }
    }
    return out;
  }

  function drawChibiCostumeUnder(ctx, s, costume) {
    // Soft winter-sky medallion backdrop
    const bgGrad = ctx.createRadialGradient(s * 0.5, s * 0.42, s * 0.08, s * 0.5, s * 0.5, s * 0.52);
    bgGrad.addColorStop(0, '#1B3A54');
    bgGrad.addColorStop(1, '#091829');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, s, s);

    // Subtle snow speckles in backdrop
    ctx.fillStyle = 'rgba(245, 239, 227, 0.45)';
    const dots = [
      [0.16, 0.22, 1.8], [0.84, 0.24, 2.1], [0.22, 0.72, 1.5],
      [0.79, 0.68, 1.6], [0.12, 0.48, 1.3], [0.88, 0.46, 1.4],
    ];
    dots.forEach(([dx, dy, r]) => {
      ctx.beginPath();
      ctx.arc(s * dx, s * dy, r, 0, Math.PI * 2);
      ctx.fill();
    });

    if (costume === 'elf') {
      // Cute pointed elf ears behind head circle
      ctx.fillStyle = '#F2C6A7';
      ctx.strokeStyle = '#3B251E';
      ctx.lineWidth = 2.2;
      [
        [0.2, 0.54, 0.08, 0.44, 0.23, 0.44],
        [0.8, 0.54, 0.92, 0.44, 0.77, 0.44],
      ].forEach(([x1, y1, x2, y2, x3, y3]) => {
        ctx.beginPath();
        ctx.moveTo(s * x1, s * y1);
        ctx.quadraticCurveTo(s * x2, s * y2, s * x3, s * y3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    } else if (costume === 'reindeer') {
      // Cozy antlers behind head
      ctx.strokeStyle = '#6D452B';
      ctx.lineCap = 'round';
      ctx.lineWidth = 6.5;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.moveTo(s * (0.5 + dir * 0.14), s * 0.34);
        ctx.quadraticCurveTo(s * (0.5 + dir * 0.24), s * 0.18, s * (0.5 + dir * 0.28), s * 0.08);
        ctx.moveTo(s * (0.5 + dir * 0.21), s * 0.22);
        ctx.lineTo(s * (0.5 + dir * 0.14), s * 0.13);
        ctx.moveTo(s * (0.5 + dir * 0.25), s * 0.16);
        ctx.lineTo(s * (0.5 + dir * 0.34), s * 0.15);
        ctx.stroke();
      });
    }

    // Chubby little Chibi torso shoulders at bottom
    const coatColor =
      costume === 'elf' ? '#123D32' : costume === 'reindeer' ? '#7B4F32' : '#B5373D';
    ctx.fillStyle = coatColor;
    ctx.strokeStyle = '#2B1C19';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(s * 0.5, s * 0.96, s * 0.28, s * 0.2, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fluffy ivory collar trim
    ctx.fillStyle = '#F5EFE3';
    ctx.beginPath();
    ctx.ellipse(s * 0.5, s * 0.81, s * 0.18, s * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawChibiCostumeOver(ctx, s, costume) {
    ctx.strokeStyle = '#2B1C19';
    ctx.lineWidth = 2.4;

    if (costume === 'santa') {
      // Velvet crimson Santa hat with fluffy trim & ivory pom-pom
      ctx.fillStyle = '#B5373D';
      ctx.beginPath();
      ctx.moveTo(s * 0.24, s * 0.34);
      ctx.quadraticCurveTo(s * 0.45, s * 0.03, s * 0.77, s * 0.18);
      ctx.quadraticCurveTo(s * 0.84, s * 0.24, s * 0.79, s * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ivory fur brim
      ctx.fillStyle = '#F5EFE3';
      ctx.beginPath();
      ctx.roundRect(s * 0.21, s * 0.28, s * 0.58, s * 0.095, 12);
      ctx.fill();
      ctx.stroke();

      // Pom-pom
      ctx.beginPath();
      ctx.arc(s * 0.81, s * 0.26, s * 0.058, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (costume === 'elf') {
      // Deep pine green elf cap with gold trim & jingle bell
      ctx.fillStyle = '#123D32';
      ctx.beginPath();
      ctx.moveTo(s * 0.24, s * 0.34);
      ctx.quadraticCurveTo(s * 0.46, s * 0.04, s * 0.78, s * 0.14);
      ctx.quadraticCurveTo(s * 0.73, s * 0.28, s * 0.75, s * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#E7BD73';
      ctx.beginPath();
      ctx.roundRect(s * 0.22, s * 0.29, s * 0.55, s * 0.075, 10);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(s * 0.8, s * 0.16, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (costume === 'reindeer') {
      // Warm knitted red headband & holly berry
      ctx.fillStyle = '#B5373D';
      ctx.beginPath();
      ctx.ellipse(s * 0.5, s * 0.29, s * 0.24, s * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E7BD73';
      ctx.beginPath();
      ctx.arc(s * 0.66, s * 0.28, s * 0.036, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Classic antique-gold laurel & holly medallion ring
      ctx.strokeStyle = '#E7BD73';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.54, s * 0.28, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny holly leaves at top-right
      ctx.fillStyle = '#123D32';
      ctx.beginPath();
      ctx.ellipse(s * 0.68, s * 0.26, s * 0.055, s * 0.025, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#B5373D';
      ctx.beginPath();
      ctx.arc(s * 0.64, s * 0.28, s * 0.026, 0, Math.PI * 2);
      ctx.arc(s * 0.69, s * 0.3, s * 0.024, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer antique gold frame ring
    ctx.strokeStyle = 'rgba(231, 189, 115, 0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.48, 0, Math.PI * 2);
    ctx.stroke();
  }

  /**
   * Transform an HTMLImageElement or HTMLCanvasElement into a stylized Chibi avatar DataURL.
   */
  function stylizePortrait(imageSource, options = {}) {
    const intensity = clamp(Number(options.intensity ?? 0.68), 0, 1);
    const costume = options.costume || 'santa';
    const s = PORTRAIT_SIZE;

    // 1. Crop center square of portrait
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = s;
    srcCanvas.height = s;
    const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });

    const iw = imageSource.naturalWidth || imageSource.width || s;
    const ih = imageSource.naturalHeight || imageSource.height || s;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2;
    const sy = Math.max(0, (ih - side) * 0.32); // slightly bias upper-center for faces
    sCtx.drawImage(imageSource, sx, sy, side, side, 0, 0, s, s);

    // 2. Stylize via bilateral smoothing + cel-shading + Sobel ink contour
    const imgData = sCtx.getImageData(0, 0, s, s);
    let data = imgData.data;
    if (intensity > 0.04) {
      const pass1 = bilateralPass(data, s, s, 2, 26 + intensity * 18);
      const pass2 = bilateralPass(pass1, s, s, 2, 22 + intensity * 14);
      data = celShadeAndInk(pass2, s, s, intensity);
    }
    const styledCanvas = document.createElement('canvas');
    styledCanvas.width = s;
    styledCanvas.height = s;
    styledCanvas.getContext('2d').putImageData(new ImageData(data, s, s), 0, 0);

    // 3. Composite Chibi costume frame
    const outCanvas = document.createElement('canvas');
    outCanvas.width = s;
    outCanvas.height = s;
    const ctx = outCanvas.getContext('2d');

    // Clip whole avatar to clean circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.49, 0, Math.PI * 2);
    ctx.clip();

    drawChibiCostumeUnder(ctx, s, costume);

    // Draw Chibi head (big cute round proportion centered at 0.5, 0.55)
    const headR = costume === 'classic' ? s * 0.27 : s * 0.26;
    const headCx = s * 0.5;
    const headCy = s * 0.54;
    ctx.save();
    ctx.beginPath();
    ctx.arc(headCx, headCy, headR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(styledCanvas, headCx - headR, headCy - headR, headR * 2, headR * 2);

    // Subtle rosy Chibi cheeks overlay
    [-1, 1].forEach((dir) => {
      const cg = ctx.createRadialGradient(
        headCx + dir * headR * 0.44,
        headCy + headR * 0.22,
        0,
        headCx + dir * headR * 0.44,
        headCy + headR * 0.22,
        headR * 0.26,
      );
      cg.addColorStop(0, 'rgba(220, 92, 92, 0.24)');
      cg.addColorStop(1, 'rgba(220, 92, 92, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(headCx + dir * headR * 0.44, headCy + headR * 0.22, headR * 0.26, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // Soft contour around Chibi face circle
    ctx.strokeStyle = '#2B1C19';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(headCx, headCy, headR, 0, Math.PI * 2);
    ctx.stroke();

    drawChibiCostumeOver(ctx, s, costume);
    ctx.restore();

    return outCanvas.toDataURL('image/png');
  }

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || '').trim().split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i += 1) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  /**
   * Render a finished 960x640 heirloom Christmas postcard PNG for download.
   */
  function renderCardToPngDataUrl(cardData, themeObj) {
    return new Promise((resolve) => {
      const W = 960;
      const H = 640;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      const theme = themeObj || (global.CARD_THEMES && global.CARD_THEMES[0]) || {
        bg: '#F5EFE3',
        bgGradient: '#EFE6D2',
        ink: '#2E1E17',
        accent: '#B5373D',
        gold: '#E7BD73',
        border: 'rgba(181, 55, 61, 0.34)',
        postmarkLeft: '24 · XII · ĐÊM GIÁNG SINH',
        postmarkRight: 'BƯU THIẾP RỪNG THÔNG',
        salutation: 'Gửi bạn thương mến,',
        signoff: 'Thương chúc bạn một mùa Noel bình yên & diệu kỳ,',
      };

      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, theme.bg);
      bg.addColorStop(1, theme.bgGradient || theme.bg);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Outer & inner postal frames
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.strokeStyle = theme.gold;
      ctx.globalAlpha = 0.55;
      ctx.strokeRect(32, 32, W - 64, H - 64);
      ctx.globalAlpha = 1;

      // Divider
      ctx.strokeStyle = theme.border;
      ctx.beginPath();
      ctx.moveTo(356, 78);
      ctx.lineTo(356, H - 78);
      ctx.stroke();

      // Left medallion ring
      ctx.strokeStyle = theme.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(192, 260, 120, 0, Math.PI * 2);
      ctx.stroke();

      // Kicker & Sender name
      ctx.fillStyle = theme.accent;
      ctx.font = '600 14px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('THIỆP TREO CÂY THÔNG NOEL', 192, 424);

      ctx.fillStyle = theme.ink;
      ctx.font = '600 28px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(cardData.title || 'Món Quà Từ Trái Tim', 192, 466);

      // Right epistle column
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.accent;
      ctx.font = '600 13px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`${theme.postmarkLeft}  •  ${theme.postmarkRight}`, 404, 108);

      ctx.fillStyle = theme.ink;
      ctx.font = 'italic 30px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(theme.salutation, 404, 174);

      ctx.font = 'italic 27px "Cormorant Garamond", Georgia, serif';
      const lines = wrapLines(ctx, `“${cardData.wish || 'Chúc bạn một mùa Giáng Sinh an lành và thật nhiều phép màu.'}”`, 492);
      lines.slice(0, 6).forEach((line, i) => {
        ctx.fillText(line, 404, 242 + i * 40);
      });

      ctx.fillStyle = theme.ink;
      ctx.globalAlpha = 0.78;
      ctx.font = 'italic 21px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(theme.signoff, 404, 514);
      ctx.globalAlpha = 1;

      ctx.fillStyle = theme.accent;
      ctx.font = '600 26px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(`— ${cardData.sender || 'Người gửi bí mật'}`, 404, 554);

      if (!cardData.avatar) {
        resolve(canvas.toDataURL('image/png'));
        return;
      }

      const im = new Image();
      im.onload = () => {
        ctx.drawImage(im, 192 - 108, 260 - 108, 216, 216);
        resolve(canvas.toDataURL('image/png'));
      };
      im.onerror = () => resolve(canvas.toDataURL('image/png'));
      im.src = cardData.avatar;
    });
  }

  global.ChibiStylizer = {
    stylizePortrait,
    renderCardToPngDataUrl,
  };
})(window);
