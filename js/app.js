(() => {
  'use strict';

  // --- Preserved Core Business State ---
  let previousGiftId = null;
  let previousWish = null;
  let isOpeningGift = false;
  let openTimerId = null;
  let copyToastTimerId = null;
  let userToggledMute = false;
  let hasPlayedEntrance = false;

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Exact normalized (x, y, intensity) coordinates of the 58 painted fairy-light bulbs
  // plus the top Bethlehem star (last item: 0.493, 0.070), sorted bottom-to-top for cascade ignition!
  const TREE_BULB_COORDS = [
    [0.6927, 0.8852, 0.9], [0.3838, 0.8762, 0.88], [0.2485, 0.8601, 0.86],
    [0.7739, 0.8479, 0.85], [0.3197, 0.8378, 1.05], [0.6660, 0.8335, 0.94],
    [0.5308, 0.8220, 0.78], [0.4615, 0.8140, 0.94], [0.1705, 0.7950, 0.9],
    [0.6967, 0.7881, 0.95], [0.8138, 0.7550, 0.9], [0.7499, 0.7400, 1.04],
    [0.2353, 0.7377, 1.1], [0.4255, 0.7211, 1.02], [0.3282, 0.7197, 0.86],
    [0.5393, 0.6945, 0.85], [0.6031, 0.6930, 0.92], [0.7936, 0.6573, 0.8],
    [0.7221, 0.6494, 0.76], [0.3529, 0.6463, 0.9], [0.1895, 0.6457, 0.85],
    [0.5597, 0.6453, 0.9], [0.2380, 0.6111, 0.78], [0.4526, 0.6056, 0.84],
    [0.6708, 0.6053, 0.76], [0.7176, 0.5960, 0.74], [0.6159, 0.5397, 0.95],
    [0.4911, 0.5278, 0.92], [0.3552, 0.5060, 0.84], [0.4463, 0.4896, 0.9],
    [0.7299, 0.4879, 0.84], [0.2897, 0.4860, 0.9], [0.6166, 0.4724, 0.96],
    [0.3175, 0.4637, 0.78], [0.3754, 0.4550, 0.82], [0.2631, 0.4414, 1.0],
    [0.5114, 0.4289, 0.88], [0.4564, 0.4028, 0.75], [0.5903, 0.3990, 0.78],
    [0.6419, 0.3853, 0.82], [0.3914, 0.3799, 0.8], [0.3527, 0.3744, 0.88],
    [0.6111, 0.3492, 0.9], [0.4369, 0.3420, 0.92], [0.5069, 0.3044, 0.9],
    [0.4058, 0.2778, 0.85], [0.5357, 0.2730, 0.82], [0.4425, 0.2689, 0.86],
    [0.5744, 0.2672, 0.88], [0.3805, 0.2476, 0.8], [0.6197, 0.2445, 0.76],
    [0.5111, 0.2323, 0.86], [0.5396, 0.2169, 0.8], [0.4643, 0.2161, 0.9],
    [0.5749, 0.1938, 0.82], [0.5290, 0.1554, 0.86], [0.4680, 0.1463, 0.86],
    [0.4930, 0.0700, 1.85], // Top Bethlehem Star
  ];

  // --- Helpers ---
  function pickRandomExcluding(items, getKey, lastKey) {
    if (!Array.isArray(items) || items.length === 0) return null;
    if (items.length === 1) return items[0];

    const candidates = items.filter((item) => getKey(item) !== lastKey);
    const pool = candidates.length > 0 ? candidates : items;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function resizeCanvasToElement(canvas, ctx, targetEl) {
    // Full-screen effect canvases are layered; capping at 1.5 DPR cuts their
    // backing-store memory and fill cost by ~44% versus DPR 2 with little
    // visible difference at normal viewing distances.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rect = targetEl ? targetEl.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    const width = Math.max(1, Math.round(rect.width || window.innerWidth));
    const height = Math.max(1, Math.round(rect.height || window.innerHeight));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  // --- 1. Background Forest Snowfall (#snow-canvas behind the Hero Tree) ---
  function initBackSnowfall(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let { width, height } = resizeCanvasToElement(canvas, ctx, null);

    const LAYERS = [
      { weight: 0.56, rMin: 0.7, rMax: 1.45, vyMin: 0.2, vyMax: 0.45, swayMin: 0.08, swayMax: 0.22, aMin: 0.16, aMax: 0.36 },
      { weight: 0.44, rMin: 1.5, rMax: 2.65, vyMin: 0.48, vyMax: 0.88, swayMin: 0.22, swayMax: 0.5, aMin: 0.3, aMax: 0.58 },
    ];

    function makeFlake(randomY = true) {
      const layer = Math.random() < LAYERS[0].weight ? LAYERS[0] : LAYERS[1];
      const rand = (a, b) => a + Math.random() * (b - a);
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10,
        r: rand(layer.rMin, layer.rMax),
        vy: rand(layer.vyMin, layer.vyMax),
        sway: rand(layer.swayMin, layer.swayMax),
        freq: 0.004 + Math.random() * 0.009,
        phase: Math.random() * Math.PI * 2,
        alpha: rand(layer.aMin, layer.aMax),
      };
    }

    const count = Math.min(145, Math.max(55, Math.floor((width * height) / 13000)));
    const flakes = Array.from({ length: count }, () => makeFlake(true));

    let tick = 0;
    function frame() {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        if (!prefersReducedMotion) {
          f.y += f.vy;
          f.x += Math.sin(tick * f.freq + f.phase) * f.sway;
          if (f.y > height + 10) {
            f.y = -10;
            f.x = Math.random() * width;
          }
          if (f.x > width + 10) f.x = -10;
          else if (f.x < -10) f.x = width + 10;
        }

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245, 239, 227, ${f.alpha})`;
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        window.requestAnimationFrame(frame);
      }
    }

    window.addEventListener('resize', () => {
      const pw = width || 1;
      const ph = height || 1;
      ({ width, height } = resizeCanvasToElement(canvas, ctx, null));
      for (let i = 0; i < flakes.length; i += 1) {
        flakes[i].x *= width / pw;
        flakes[i].y *= height / ph;
      }
      if (prefersReducedMotion) frame();
    });

    frame();
  }

  // --- 2. Real-Time Sub-Pixel Mapped Fairy-Light & Star Bloom (#tree-lights-canvas) ---
  function createTreeLightsController(canvas, treeWrapEl) {
    if (!canvas || !treeWrapEl) {
      return { triggerCascade: () => {}, sparkle: () => {} };
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { triggerCascade: () => {}, sparkle: () => {} };
    }

    let width = 1;
    let height = 1;
    let treeW = 1;
    let treeH = 1;
    let padX = 0;
    let padY = 0;

    function syncTreeCanvasMetrics() {
      ({ width, height } = resizeCanvasToElement(canvas, ctx, canvas));
      const treeRect = treeWrapEl.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      if (treeRect.width > 0 && treeRect.height > 0 && canvasRect.width > 0) {
        treeW = treeRect.width;
        treeH = treeRect.height;
        padX = treeRect.left - canvasRect.left;
        padY = treeRect.top - canvasRect.top;
      } else {
        treeW = width / 1.36;
        treeH = height / 1.26;
        padX = width * (18 / 136);
        padY = height * (16 / 126);
      }
    }

    syncTreeCanvasMetrics();
    let cascadeProgress = prefersReducedMotion ? 1.2 : 0.18;
    let cascading = false;
    let cascadeStartMs = 0;
    const CASCADE_DURATION_MS = 2150;

    const JEWEL_PALETTE = [
      { core: [255, 215, 220], mid: [228, 62, 82] },   // Ruby red
      { core: [218, 255, 232], mid: [56, 196, 128] },  // Emerald green
      { core: [222, 244, 255], mid: [74, 168, 242] },  // Ice sapphire blue
      { core: [255, 246, 206], mid: [242, 186, 82] },  // Warm amber gold
      { core: [250, 224, 255], mid: [196, 118, 228] }, // Soft lavender rose
    ];

    let multicolorTarget = 0;
    let multicolorMix = 0;
    let brightBoostTarget = 0;
    let brightBoostMix = 0;
    function setMulticolor(enabled) {
      multicolorTarget = enabled ? 1 : 0;
      if (prefersReducedMotion) {
        multicolorMix = multicolorTarget;
        renderLights(performance.now());
      }
    }
    function setBrightBoost(enabled) {
      brightBoostTarget = enabled ? 1 : 0;
      if (prefersReducedMotion) {
        brightBoostMix = brightBoostTarget;
        renderLights(performance.now());
      }
    }

    const bulbs = TREE_BULB_COORDS.map(([nx, ny, weight], idx) => ({
      nx,
      ny,
      weight,
      isStar: idx === TREE_BULB_COORDS.length - 1,
      jewel: JEWEL_PALETTE[idx % JEWEL_PALETTE.length],
      order: idx / Math.max(1, TREE_BULB_COORDS.length - 1),
      phase: Math.random() * Math.PI * 2,
      speed: 0.022 + Math.random() * 0.028,
    }));

    function triggerCascade() {
      if (prefersReducedMotion) {
        cascadeProgress = 1.2;
        return;
      }
      cascadeStartMs = performance.now();
      cascading = true;
    }

    // Brief, gentle celebratory sparkle (no strobing): a soft swell that travels up the tree.
    let sparkleStartMs = -Infinity;
    const SPARKLE_DURATION_MS = 2600;
    function sparkle() {
      sparkleStartMs = performance.now();
      if (prefersReducedMotion) renderLights(performance.now());
    }

    let starWaveStartMs = -Infinity;
    const STAR_WAVE_DURATION_MS = 2400;
    function triggerStarWave() {
      starWaveStartMs = performance.now();
      if (prefersReducedMotion) renderLights(performance.now());
    }

    function sparkleBoost(nowMs, order) {
      let total = 0;
      const k = (nowMs - sparkleStartMs) / SPARKLE_DURATION_MS;
      if (k >= 0 && k <= 1) {
        total += Math.exp(-Math.pow((k * 1.5 - order) * 4.2, 2)) * (1 - k * 0.5);
      }
      const wk = (nowMs - starWaveStartMs) / STAR_WAVE_DURATION_MS;
      if (wk >= 0 && wk <= 1) {
        // Sweeps down from Bethlehem Star (order = 1) to lower boughs (order = 0)
        const waveFront = 1.15 - wk * 1.35;
        total += Math.exp(-Math.pow((order - waveFront) * 4.6, 2)) * (1 - wk * 0.32) * 1.25;
      }
      return total;
    }

    let tick = 0;
    function renderLights(nowMs) {
      tick += 1;
      if (cascading) {
        const elapsed = Math.max(0, nowMs - cascadeStartMs);
        const t = Math.min(1, elapsed / CASCADE_DURATION_MS);
        // Smooth ease-out cubic cascade from bottom branches to top star
        cascadeProgress = 1.18 * (1 - Math.pow(1 - t, 2.6));
        if (t >= 1) {
          cascading = false;
          cascadeProgress = 1.2;
        }
      }

      if (!prefersReducedMotion) {
        const diff = multicolorTarget - multicolorMix;
        if (Math.abs(diff) < 0.004) multicolorMix = multicolorTarget;
        else multicolorMix += diff * 0.045;

        const bDiff = brightBoostTarget - brightBoostMix;
        if (Math.abs(bDiff) < 0.004) brightBoostMix = brightBoostTarget;
        else brightBoostMix += bDiff * 0.045;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      const baseScale = Math.min(treeW, treeH) / 520;

      for (let i = 0; i < bulbs.length; i += 1) {
        const b = bulbs[i];
        const activation = Math.max(0, Math.min(1, (cascadeProgress - b.order * 0.92) / 0.18));
        if (activation <= 0.01) continue;

        const x = padX + b.nx * treeW;
        const y = padY + b.ny * treeH;
        const baseShimmer = prefersReducedMotion
          ? 0.88
          : 0.72 + 0.28 * Math.sin(tick * b.speed + b.phase);
        const jewelShimmer = prefersReducedMotion
          ? 0.94
          : 0.68 + 0.34 * Math.sin(tick * b.speed * 1.45 + b.phase);
        const shimmer = baseShimmer + (jewelShimmer - baseShimmer) * multicolorMix;

        const boost = sparkleBoost(nowMs, b.order);
        const alpha = Math.min(1.9, activation * shimmer * (1 + boost * 0.75 + multicolorMix * 0.18 + brightBoostMix * 0.62));

        if (b.isStar) {
          // Radiant Bethlehem Star Bloom + Subtle Cross Diffraction Rays
          const haloR = (46 + 10 * multicolorMix + 24 * brightBoostMix) * baseScale;
          const starGrad = ctx.createRadialGradient(x, y, 0, x, y, haloR);
          starGrad.addColorStop(0, `rgba(255, 250, 226, ${Math.min(1, (0.72 + 0.24 * brightBoostMix) * alpha)})`);
          starGrad.addColorStop(0.28, `rgba(231, 189, 115, ${Math.min(1, (0.42 + 0.24 * brightBoostMix) * alpha)})`);
          starGrad.addColorStop(1, 'rgba(231, 189, 115, 0)');
          ctx.fillStyle = starGrad;
          ctx.beginPath();
          ctx.arc(x, y, haloR, 0, Math.PI * 2);
          ctx.fill();

          // Fine cross rays
          ctx.save();
          ctx.translate(x, y);
          ctx.strokeStyle = `rgba(255, 246, 212, ${Math.min(1, (0.42 + 0.32 * brightBoostMix) * alpha)})`;
          ctx.lineWidth = Math.max(1, (1.3 + 0.45 * brightBoostMix) * baseScale);
          const rayLen = (32 + 6 * multicolorMix + 18 * brightBoostMix) * baseScale * (0.92 + 0.08 * shimmer);
          ctx.beginPath();
          ctx.moveTo(-rayLen, 0);
          ctx.lineTo(rayLen, 0);
          ctx.moveTo(0, -rayLen * 1.15);
          ctx.lineTo(0, rayLen * 1.15);
          ctx.stroke();
          ctx.restore();
        } else {
          // Warm tungsten fairy bulb bloom -> storybook jewel-tone multicolor
          const r = ((13.5 + 3.3 * multicolorMix + 6.2 * brightBoostMix) * b.weight) * baseScale;
          const cr = Math.round(255 + (b.jewel.core[0] - 255) * multicolorMix);
          const cg = Math.round(248 + (b.jewel.core[1] - 248) * multicolorMix);
          const cb = Math.round(218 + (b.jewel.core[2] - 218) * multicolorMix);
          const mr = Math.round(231 + (b.jewel.mid[0] - 231) * multicolorMix);
          const mg = Math.round(189 + (b.jewel.mid[1] - 189) * multicolorMix);
          const mb = Math.round(115 + (b.jewel.mid[2] - 115) * multicolorMix);
          const coreA = Math.min(1, (0.66 + 0.16 * multicolorMix + 0.24 * brightBoostMix) * alpha);
          const midA = Math.min(1, (0.34 + 0.24 * multicolorMix + 0.30 * brightBoostMix) * alpha);

          const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${coreA})`);
          grad.addColorStop(0.34, `rgba(${mr}, ${mg}, ${mb}, ${midA})`);
          grad.addColorStop(1, `rgba(${mr}, ${mg}, ${mb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();

          if (brightBoostMix > 0.02) {
            const pinA = Math.min(1, 0.55 * brightBoostMix * shimmer * activation);
            ctx.fillStyle = `rgba(255, 253, 245, ${pinA})`;
            ctx.beginPath();
            ctx.arc(x, y, Math.max(1.2, r * 0.28), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (!prefersReducedMotion) {
        window.requestAnimationFrame(renderLights);
      }
    }

    window.addEventListener('resize', () => {
      syncTreeCanvasMetrics();
      if (prefersReducedMotion) renderLights(performance.now());
    });

    // Re-measure once hero tree image finishes decoding so dimensions are exact
    const treeImg = document.getElementById('hero-tree-img');
    if (treeImg && !treeImg.complete) {
      treeImg.addEventListener('load', () => {
        syncTreeCanvasMetrics();
      });
    }

    window.requestAnimationFrame(renderLights);
    return { triggerCascade, sparkle, triggerStarWave, setMulticolor, setBrightBoost };
  }

  // --- 3. Foreground Atmosphere & Magical Golden Miracle Vortex (#confetti-canvas) ---
  function createForegroundFXController(canvas) {
    if (!canvas) {
      return { burstMiracle: () => {}, emitHoverSparks: () => {}, emitSnowPuff: () => {}, emitStarBurst: () => {} };
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { burstMiracle: () => {}, emitHoverSparks: () => {}, emitSnowPuff: () => {}, emitStarBurst: () => {} };
    }

    let { width, height } = resizeCanvasToElement(canvas, ctx, null);

    // Out-of-focus foreground snow crystals
    const fgFlakeCount = Math.min(28, Math.max(12, Math.floor((width * height) / 55000)));
    const fgFlakes = Array.from({ length: fgFlakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 3.4 + Math.random() * 3.2,
      vy: 0.95 + Math.random() * 0.75,
      sway: 0.4 + Math.random() * 0.55,
      freq: 0.006 + Math.random() * 0.008,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.11 + Math.random() * 0.16,
    }));

    // Ambient golden miracle dust motes near the clearing
    const moteCount = 20;
    const ambientMotes = Array.from({ length: moteCount }, () => ({
      x: width * (0.14 + Math.random() * 0.72),
      y: height * (0.36 + Math.random() * 0.56),
      vx: (Math.random() - 0.5) * 0.18,
      vy: -0.1 - Math.random() * 0.18,
      r: 2.6 + Math.random() * 4.4,
      alpha: 0.2 + Math.random() * 0.32,
      phase: Math.random() * Math.PI * 2,
      speed: 0.018 + Math.random() * 0.022,
    }));

    let miracleSparks = [];
    let snowPuffs = [];
    let lightFlares = [];

    const SPARK_PALETTE = [
      '255, 248, 220', // Warm starlight core
      '231, 189, 115', // Antique gold (#E7BD73)
      '247, 223, 176', // Pale champagne gold
      '245, 239, 227', // Ivory sparkle (#F5EFE3)
      '181, 55, 61',   // Subtle crimson ember (#B5373D)
    ];

    function emitSnowPuff(originX, originY) {
      if (prefersReducedMotion) return;
      for (let i = 0; i < 16; i += 1) {
        const angle = -Math.PI + Math.random() * Math.PI * 2;
        const speed = 0.65 + Math.random() * 1.45;
        snowPuffs.push({
          x: originX + (Math.random() - 0.5) * 34,
          y: originY + (Math.random() - 0.5) * 26,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.7 - 0.35,
          r: 1.8 + Math.random() * 2.4,
          alpha: 0.88,
          fade: 0.015 + Math.random() * 0.01,
          gravity: 0.032,
          drag: 0.975,
        });
      }
    }

    function emitStarBurst(originX, originY) {
      lightFlares.push({
        x: originX,
        y: originY,
        r: 10,
        maxR: Math.min(width, height) * 0.19,
        alpha: 0.72,
      });
      const count = prefersReducedMotion ? 10 : 28;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = 1.1 + Math.random() * 2.9;
        miracleSparks.push({
          x: originX + (Math.random() - 0.5) * 8,
          y: originY + (Math.random() - 0.5) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 1.5 + Math.random() * 2.4,
          rgb: SPARK_PALETTE[i % 4],
          alpha: 0.98,
          fade: 0.014 + Math.random() * 0.01,
          gravity: 0.012,
          drag: 0.968,
          swirl: (Math.random() - 0.5) * 0.08,
          isStar: i % 2 === 0,
        });
      }
    }

    function emitHoverSparks(originX, originY) {
      if (prefersReducedMotion) return;
      for (let i = 0; i < 7; i += 1) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.3;
        const speed = 0.7 + Math.random() * 1.5;
        miracleSparks.push({
          x: originX + (Math.random() - 0.5) * 44,
          y: originY + (Math.random() - 0.5) * 18,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.5,
          r: 1.8 + Math.random() * 2.6,
          rgb: SPARK_PALETTE[i % 4],
          alpha: 0.9,
          fade: 0.018 + Math.random() * 0.012,
          gravity: -0.012,
          drag: 0.985,
          swirl: (Math.random() - 0.5) * 0.06,
          isStar: i % 3 === 0,
        });
      }
    }

    function burstMiracle(originX = width / 2, originY = height * 0.72) {
      // Expanding golden light bloom flare from the opened parcel
      lightFlares.push({
        x: originX,
        y: originY,
        r: 18,
        maxR: Math.min(width, height) * 0.44,
        alpha: 0.85,
      });

      const count = prefersReducedMotion ? 24 : 115;
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.45;
        const speed = 2.4 + Math.random() * 8.2;
        const rgb =
          Math.random() < 0.86
            ? SPARK_PALETTE[Math.floor(Math.random() * 4)]
            : SPARK_PALETTE[4];
        miracleSparks.push({
          x: originX + (Math.random() - 0.5) * 34,
          y: originY + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.8,
          r: 2.0 + Math.random() * 4.2,
          rgb,
          alpha: 1,
          fade: 0.0085 + Math.random() * 0.0075,
          gravity: 0.055 + Math.random() * 0.045,
          drag: 0.978,
          swirl: (Math.random() - 0.5) * 0.14,
          isStar: Math.random() < 0.34,
        });
      }
    }

    let tick = 0;
    function renderFX() {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      // 1. Soft out-of-focus foreground snow
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < fgFlakes.length; i += 1) {
        const f = fgFlakes[i];
        if (!prefersReducedMotion) {
          f.y += f.vy;
          f.x += Math.sin(tick * f.freq + f.phase) * f.sway;
          if (f.y > height + 14) {
            f.y = -14;
            f.x = Math.random() * width;
          }
          if (f.x > width + 14) f.x = -14;
          else if (f.x < -14) f.x = width + 14;
        }
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        g.addColorStop(0, `rgba(245, 239, 227, ${f.alpha})`);
        g.addColorStop(0.55, `rgba(245, 239, 227, ${f.alpha * 0.45})`);
        g.addColorStop(1, 'rgba(245, 239, 227, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1b. Powdery soft snow puffs (Snowman interaction)
      if (snowPuffs.length) {
        const nextPuffs = [];
        for (let i = 0; i < snowPuffs.length; i += 1) {
          const sp = snowPuffs[i];
          sp.vy += sp.gravity;
          sp.vx *= sp.drag;
          sp.vy *= sp.drag;
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.alpha -= sp.fade;
          if (sp.alpha > 0.02) {
            nextPuffs.push(sp);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(245, 248, 255, ${sp.alpha.toFixed(3)})`;
            ctx.fill();
          }
        }
        snowPuffs = nextPuffs;
      }

      // 2. Ambient warm golden miracle motes (additive glow)
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ambientMotes.length; i += 1) {
        const m = ambientMotes[i];
        if (!prefersReducedMotion) {
          m.x += m.vx + Math.sin(tick * 0.012 + m.phase) * 0.15;
          m.y += m.vy;
          if (m.y < height * 0.28) {
            m.y = height * 0.93;
            m.x = width * (0.14 + Math.random() * 0.72);
          }
        }
        const pulse = 0.45 + 0.55 * Math.sin(tick * m.speed + m.phase);
        const a = m.alpha * pulse;
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
        g.addColorStop(0, `rgba(255, 248, 218, ${Math.min(1, a * 1.3)})`);
        g.addColorStop(0.45, `rgba(231, 189, 115, ${a * 0.65})`);
        g.addColorStop(1, 'rgba(231, 189, 115, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Expanding golden gift-opening light blooms
      const activeFlares = [];
      for (let i = 0; i < lightFlares.length; i += 1) {
        const fl = lightFlares[i];
        fl.r += (fl.maxR - fl.r) * 0.11;
        fl.alpha *= 0.91;
        if (fl.alpha > 0.015) {
          activeFlares.push(fl);
          const fg = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.r);
          fg.addColorStop(0, `rgba(255, 250, 226, ${fl.alpha})`);
          fg.addColorStop(0.38, `rgba(231, 189, 115, ${fl.alpha * 0.52})`);
          fg.addColorStop(1, 'rgba(231, 189, 115, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      lightFlares = activeFlares;

      // 4. Magical Golden Sparks & Star Motes
      const nextSparks = [];
      for (let i = 0; i < miracleSparks.length; i += 1) {
        const p = miracleSparks[i];
        p.vy += p.gravity;
        p.vx = p.vx * p.drag + Math.cos(tick * 0.08 + i) * p.swirl;
        p.vy *= p.drag;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.fade;

        if (p.alpha > 0.02 && p.y < height + 30 && p.y > -30) {
          nextSparks.push(p);
          const sg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.3);
          sg.addColorStop(0, `rgba(255, 252, 236, ${p.alpha})`);
          sg.addColorStop(0.38, `rgba(${p.rgb}, ${p.alpha * 0.75})`);
          sg.addColorStop(1, `rgba(${p.rgb}, 0)`);
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.3, 0, Math.PI * 2);
          ctx.fill();

          if (p.isStar) {
            ctx.strokeStyle = `rgba(255, 250, 228, ${p.alpha * 0.75})`;
            ctx.lineWidth = 1;
            const arm = p.r * 2.1;
            ctx.beginPath();
            ctx.moveTo(p.x - arm, p.y);
            ctx.lineTo(p.x + arm, p.y);
            ctx.moveTo(p.x, p.y - arm);
            ctx.lineTo(p.x, p.y + arm);
            ctx.stroke();
          }
        }
      }
      miracleSparks = nextSparks;

      window.requestAnimationFrame(renderFX);
    }

    window.addEventListener('resize', () => {
      const pw = width || 1;
      const ph = height || 1;
      ({ width, height } = resizeCanvasToElement(canvas, ctx, null));
      for (let i = 0; i < fgFlakes.length; i += 1) {
        fgFlakes[i].x *= width / pw;
        fgFlakes[i].y *= height / ph;
      }
      for (let i = 0; i < ambientMotes.length; i += 1) {
        ambientMotes[i].x *= width / pw;
        ambientMotes[i].y *= height / ph;
      }
    });

    window.requestAnimationFrame(renderFX);
    return { burstMiracle, emitHoverSparks, emitSnowPuff, emitStarBurst };
  }

  // --- 4. Gentle Camera Drift & Multi-Layer Damped Parallax ---
  function initCameraAndParallax(cameraRig, layers) {
    if (!cameraRig || prefersReducedMotion) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    window.addEventListener(
      'pointermove',
      (e) => {
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        targetX = Math.max(-1, Math.min(1, nx));
        targetY = Math.max(-1, Math.min(1, ny));
      },
      { passive: true },
    );

    const parsedLayers = layers.map((el) => ({
      el,
      depth: parseFloat(el.getAttribute('data-depth') || '0.03'),
      isCenteredMasthead: el.classList.contains('postcard-masthead'),
    }));

    let startMs = performance.now();
    function updateParallax(nowMs) {
      currentX += (targetX - currentX) * 0.055;
      currentY += (targetY - currentY) * 0.055;

      const t = (nowMs - startMs) * 0.001;
      // Subtle cinema camera breathing & slow drift
      const driftX = Math.sin(t * 0.38) * 3.5;
      const driftY = Math.cos(t * 0.29) * 2.5;

      const maxShiftX = Math.min(42, window.innerWidth * 0.032);
      const maxShiftY = Math.min(26, window.innerHeight * 0.024);

      for (let i = 0; i < parsedLayers.length; i += 1) {
        const item = parsedLayers[i];
        const px = (-currentX * maxShiftX + driftX) * (item.depth / 0.05);
        const py = (-currentY * maxShiftY + driftY) * (item.depth / 0.05);
        if (item.isCenteredMasthead) {
          item.el.style.transform = `translate3d(calc(-50% + ${px.toFixed(2)}px), ${py.toFixed(2)}px, 0)`;
        } else {
          item.el.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0)`;
        }
      }

      window.requestAnimationFrame(updateParallax);
    }

    window.requestAnimationFrame(updateParallax);
  }

  // --- 5. Cinematic Entrance Sequence (GSAP 3 with Native Fallback) ---
  const entranceHooks = [];

  function playCinematicEntrance(treeLights) {
    if (hasPlayedEntrance) return;
    hasPlayedEntrance = true;
    document.body.classList.remove('is-loading');

    treeLights.triggerCascade();
    entranceHooks.forEach((fn) => {
      try {
        fn();
      } catch (_) {
        // Ignore entrance hook errors
      }
    });

    if (prefersReducedMotion) return;

    const gsap = window.gsap;
    if (gsap) {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.fromTo(
        '#camera-rig',
        { scale: 1.075 },
        { scale: 1, duration: 2.6, clearProps: 'transform' },
        0,
      )
        .fromTo(
          '.fg-bough--left',
          { x: -28, y: -18, opacity: 0.55 },
          { x: 0, y: 0, opacity: 1, duration: 2.2 },
          0,
        )
        .fromTo(
          '.fg-bough--right',
          { x: 28, y: -18, opacity: 0.55 },
          { x: 0, y: 0, opacity: 1, duration: 2.2 },
          0,
        );

      const availableParcels = document.querySelectorAll('.gift-box:not(.is-delivered)');
      if (availableParcels.length > 0) {
        tl.fromTo(
          availableParcels,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 1.05,
            stagger: 0.09,
            clearProps: 'opacity,transform',
          },
          0.45,
        );
      }
    } else {
      const rig = document.getElementById('camera-rig');
      if (rig && typeof rig.animate === 'function') {
        rig.animate(
          [{ transform: 'scale(1.065)' }, { transform: 'scale(1)' }],
          { duration: 2300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
    }
  }

  // --- Preserved Clipboard Helper ---
  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fallback below
      }
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (_) {
      copied = false;
    }
    document.body.removeChild(textarea);
    return copied;
  }

  // --- Main App Initialization ---
  document.addEventListener('DOMContentLoaded', () => {
    const snowCanvas = document.getElementById('snow-canvas');
    const confettiCanvas = document.getElementById('confetti-canvas');
    const treeLightsCanvas = document.getElementById('tree-lights-canvas');
    const heroTreeWrap = document.getElementById('hero-tree-wrap');
    const cameraRig = document.getElementById('camera-rig');
    const parallaxLayers = Array.from(document.querySelectorAll('.parallax-layer'));

    const welcomeOverlay = document.getElementById('welcome-overlay');
    const startPartyBtn = document.getElementById('start-party-btn');
    const enterMutedBtn = document.getElementById('enter-muted-btn');
    const musicToggleBtn = document.getElementById('music-toggle');
    const musicLabel = musicToggleBtn ? musicToggleBtn.querySelector('.music-label') : null;

    const giftBoxes = Array.from(document.querySelectorAll('.gift-box'));
    const giftModal = document.getElementById('gift-modal');
    const modalBackdrop = giftModal ? giftModal.querySelector('.modal-backdrop') : null;
    const closeModalBtn = document.getElementById('close-modal-btn');
    const anotherGiftBtn = document.getElementById('another-gift-btn');
    const copyWishBtn = document.getElementById('copy-wish-btn');
    const copyToast = document.getElementById('copy-toast');

    const giftImage = document.getElementById('gift-image');
    const giftName = document.getElementById('gift-name');
    const giftDescription = document.getElementById('gift-description');
    const giftWish = document.getElementById('gift-wish');
    const letterArticle = document.getElementById('christmas-letter');
    const keepsakeKicker = document.getElementById('keepsake-kicker');
    const postmarkLeft = document.getElementById('postmark-left');
    const postmarkRight = document.getElementById('postmark-right');
    const letterSalutation = document.getElementById('letter-salutation');
    const signoffLine = document.getElementById('signoff-line');
    const signoffMark = document.getElementById('signoff-mark');

    initBackSnowfall(snowCanvas);
    const treeLights = createTreeLightsController(treeLightsCanvas, heroTreeWrap);
    const frontFX = createForegroundFXController(confettiCanvas);
    initCameraAndParallax(cameraRig, parallaxLayers);

    function syncMusicButton(isPlaying) {
      if (!musicToggleBtn) return;
      musicToggleBtn.classList.toggle('is-playing', isPlaying);
      musicToggleBtn.classList.toggle('is-muted', !isPlaying);
      musicToggleBtn.setAttribute('aria-pressed', String(isPlaying));

      if (musicLabel) {
        musicLabel.textContent = isPlaying ? 'Hộp nhạc: Bật' : 'Hộp nhạc: Tắt';
      }
    }

    function hideWelcomeOverlay() {
      if (welcomeOverlay) {
        welcomeOverlay.classList.add('hidden');
      }
    }

    function showWelcomeOverlay() {
      if (welcomeOverlay) {
        welcomeOverlay.classList.remove('hidden');
      }
    }

    const musicBox = window.MusicBox;
    let userInteractedWithMusic = false;
    let cabinPeekCtrl = null;
    let wishingStarsCtrl = null;
    let starGazingActive = false;

    const elfChoir =
      window.ElfChoir &&
      window.ElfChoir.init({
        container: document.getElementById('elf-choir'),
        canvas: document.getElementById('elf-choir-canvas'),
        reducedMotion: prefersReducedMotion,
        onNote: (note, index, total) => playSfx('playChoirBell', note, index, total),
        onCelebrate: () => playSfx('playChoirFinaleChord'),
      });

    function syncElfChoirActive() {
      if (!elfChoir) return;
      const welcomeClosed = !welcomeOverlay || welcomeOverlay.classList.contains('hidden');
      const bgmPlaying = Boolean(
        musicBox && typeof musicBox.isPlaying === 'function' && musicBox.isPlaying(),
      );
      elfChoir.setActive(welcomeClosed && !bgmPlaying);
    }

    function syncElfChoirSuppressed() {
      if (!elfChoir) return;
      const suppressed =
        starGazingActive ||
        Boolean(giftModal && !giftModal.classList.contains('hidden')) ||
        Boolean(cabinPeekCtrl && cabinPeekCtrl.isOpen()) ||
        Boolean(wishingStarsCtrl && wishingStarsCtrl.isOpen());
      elfChoir.setSuppressed(suppressed);
    }

    async function handleEnterWithMusic() {
      userInteractedWithMusic = true;
      userToggledMute = false;
      hideWelcomeOverlay();
      playCinematicEntrance(treeLights);

      if (musicBox && typeof musicBox.start === 'function') {
        try {
          await musicBox.start();
        } catch (_) {
          // Ignore audio start errors
        }
        const playing = typeof musicBox.isPlaying === 'function' ? musicBox.isPlaying() : true;
        syncMusicButton(playing);
      }
      syncElfChoirActive();
    }

    function handleEnterQuietly(event) {
      if (event) event.stopPropagation();
      userInteractedWithMusic = true;
      userToggledMute = true;
      if (musicBox && typeof musicBox.pause === 'function') {
        musicBox.pause();
      }
      if (musicBox && typeof musicBox.unlockAudio === 'function') {
        musicBox.unlockAudio();
      }
      syncMusicButton(false);
      hideWelcomeOverlay();
      playCinematicEntrance(treeLights);
      window.setTimeout(() => {
        syncElfChoirActive();
      }, prefersReducedMotion ? 50 : 380);
    }

    if (startPartyBtn) {
      startPartyBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        handleEnterWithMusic();
      });
    }

    if (enterMutedBtn) {
      enterMutedBtn.addEventListener('click', handleEnterQuietly);
    }

    if (welcomeOverlay) {
      welcomeOverlay.addEventListener('click', () => {
        handleEnterWithMusic();
      });
    }

    // Floating music-box control
    if (musicToggleBtn) {
      musicToggleBtn.addEventListener('click', async () => {
        userInteractedWithMusic = true;
        if (!musicBox || typeof musicBox.toggle !== 'function') return;
        try {
          const playing = await musicBox.toggle();
          const resolvedPlaying =
            typeof playing === 'boolean'
              ? playing
              : typeof musicBox.isPlaying === 'function'
                ? musicBox.isPlaying()
                : false;
          userToggledMute = !resolvedPlaying;
          syncMusicButton(resolvedPlaying);
          if (!resolvedPlaying && musicBox && typeof musicBox.unlockAudio === 'function') {
            musicBox.unlockAudio();
          }
          syncElfChoirActive();
        } catch (_) {
          syncMusicButton(false);
          syncElfChoirActive();
        }
      });
    }

    // Letter Reveal Helpers
    function showCopyToast() {
      if (!copyToast) return;
      if (copyToastTimerId) {
        window.clearTimeout(copyToastTimerId);
      }
      copyToast.classList.remove('hidden');
      copyToastTimerId = window.setTimeout(() => {
        copyToast.classList.add('hidden');
        copyToastTimerId = null;
      }, 2200);
    }

    function getThemeById(id) {
      const themes = Array.isArray(window.CARD_THEMES) ? window.CARD_THEMES : [];
      return themes.find((t) => t.id === id) || themes[0] || null;
    }

    function openGiftModal(gift, wish, options = {}) {
      if (!giftModal) return;
      const mode = options.mode || 'gift';
      const themeObj = getThemeById(options.theme || 'wax-crimson');

      if (letterArticle && themeObj) {
        letterArticle.setAttribute('data-theme', themeObj.id);
      }
      if (keepsakeKicker && themeObj) {
        keepsakeKicker.textContent =
          mode === 'hanging-card' ? 'THIỆP CHÚC TREO CÀNH THÔNG' : themeObj.kicker;
      }
      if (postmarkLeft && themeObj) postmarkLeft.textContent = themeObj.postmarkLeft;
      if (postmarkRight && themeObj) postmarkRight.textContent = themeObj.postmarkRight;
      if (letterSalutation && themeObj) letterSalutation.textContent = themeObj.salutation;
      if (signoffLine && themeObj) signoffLine.textContent = themeObj.signoff;
      if (signoffMark && themeObj) signoffMark.textContent = themeObj.signature;

      if (giftImage && gift) {
        giftImage.src = gift.image;
        giftImage.alt = gift.name || 'Món quà Giáng Sinh';
      }
      if (giftName && gift) {
        giftName.textContent = gift.name;
      }
      if (giftDescription && gift) {
        giftDescription.textContent = gift.description || '';
      }
      if (giftWish) {
        giftWish.textContent = wish || '';
      }
      if (anotherGiftBtn) {
        anotherGiftBtn.classList.remove('hidden');
        if (anotherGiftLabel) {
          anotherGiftLabel.textContent =
            mode === 'hanging-card'
              ? 'Khép tấm thiệp'
              : availableBoxes().length > 0
                ? 'Chọn gói quà khác'
                : 'Khép lá thư';
        }
      }
      if (copyToast) {
        copyToast.classList.add('hidden');
      }
      giftModal.classList.remove('hidden');
      syncElfChoirSuppressed();

      if (!prefersReducedMotion && window.gsap) {
        window.gsap.fromTo(
          '.christmas-letter',
          { opacity: 0, y: 28, scale: 0.94 },
          { opacity: 1, y: 0, scale: 1, duration: 0.62, ease: 'power3.out' },
        );
      }
      if (closeModalBtn) {
        window.requestAnimationFrame(() => closeModalBtn.focus({ preventScroll: true }));
      }
    }

    /* ======================================================================
     * Character-driven gift delivery & independent gift state management
     *   Gift states:  AVAILABLE -> SELECTED -> PICKED_UP -> DELIVERING -> DELIVERED
     *   Santa states: see js/santa.js (IDLE_SITTING ... SIT_DOWN)
     * ==================================================================== */
    const GIFT_STATES = Object.freeze({
      AVAILABLE: 'AVAILABLE',
      SELECTED: 'SELECTED',
      PICKED_UP: 'PICKED_UP',
      DELIVERING: 'DELIVERING',
      DELIVERED: 'DELIVERED',
    });
    const GIFT_TRANSITIONS = Object.freeze({
      AVAILABLE: ['SELECTED'],
      SELECTED: ['PICKED_UP', 'AVAILABLE'],
      PICKED_UP: ['DELIVERING'],
      DELIVERING: ['DELIVERED'],
      DELIVERED: [],
    });
    const STORAGE_KEY = 'phep-mau-nho:delivered:v1';

    const giftStates = new Map();
    const parcelsCluster = document.querySelector('.parcels-cluster');
    const cabinLayer = document.getElementById('cabin-layer');
    const cabinImg = document.getElementById('cabin-img');
    const smokeCanvas = document.getElementById('smoke-canvas');
    const santaLog = document.getElementById('santa-log');
    const santaLogImg = document.getElementById('santa-log-img');
    const santaActorEl = document.getElementById('santa-actor');
    const deliveryLayer = document.getElementById('delivery-layer');
    const mastheadSubtitle = document.querySelector('.masthead-subtitle');
    const mastheadFinale = document.getElementById('masthead-finale');
    const anotherGiftLabel = anotherGiftBtn ? anotherGiftBtn.querySelector('span') : null;

    // Activate Cozy Wooden Cabin layer when CABIN_ART is available
    if (window.CABIN_ART && window.CABIN_ART.src && cabinLayer && cabinImg) {
      cabinImg.src = window.CABIN_ART.src;
      if (Array.isArray(window.CABIN_ART.chimney) && smokeCanvas) {
        smokeCanvas.style.setProperty('--chimney-x', `${(window.CABIN_ART.chimney[0] * 100).toFixed(1)}%`);
        smokeCanvas.style.setProperty('--chimney-y', `${((1 - window.CABIN_ART.chimney[1]) * 100).toFixed(1)}%`);
      }
      cabinLayer.classList.remove('hidden');
      if (window.SkyAmbience) {
        window.SkyAmbience.createChimneySmoke({
          canvas: smokeCanvas,
          reducedMotion: prefersReducedMotion,
        });
      }
    }

    // Activate Tiny Santa & Log Bench when SANTA_ART is available
    let santa = null;
    if (window.TinySanta && window.SANTA_ART && window.SANTA_ART.frames && parcelsCluster && santaLog && santaActorEl) {
      if (window.SANTA_ART.logBenchSrc && santaLogImg) {
        santaLogImg.src = window.SANTA_ART.logBenchSrc;
      }
      santaLog.classList.remove('hidden');
      santaActorEl.classList.remove('hidden');
      santa = window.TinySanta.createSantaActor({
        cluster: parcelsCluster,
        actorEl: santaActorEl,
        seatEl: santaLog,
        art: window.SANTA_ART,
        reducedMotion: prefersReducedMotion,
      });
    }

    function readDelivered() {
      try {
        const parsed = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || '{}');
        return {
          boxes: Array.isArray(parsed.boxes) ? parsed.boxes.map(String) : [],
          gifts: Array.isArray(parsed.gifts) ? parsed.gifts.map(String) : [],
          cards: parsed.cards && typeof parsed.cards === 'object' ? parsed.cards : {},
        };
      } catch (_) {
        return { boxes: [], gifts: [], cards: {} };
      }
    }

    function writeDelivered(data) {
      try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (_) {
        // Storage unavailable (e.g. restricted private browsing)
      }
    }

    const deliveredRecord = readDelivered();
    const hangingCardBtns = Array.from(document.querySelectorAll('.tree-hanging-card'));
    const hangingCardByBoxId = new Map();
    hangingCardBtns.forEach((btn) => {
      const forBox = String(btn.getAttribute('data-for-box') || '');
      if (forBox) hangingCardByBoxId.set(forBox, btn);
    });

    function getHangingCard(id) {
      return hangingCardByBoxId.get(String(id)) || null;
    }

    function boxId(box) {
      return String(box.getAttribute('data-box-id') || '');
    }

    function getGiftState(box) {
      return giftStates.get(boxId(box)) || GIFT_STATES.AVAILABLE;
    }

    function setGiftState(box, next) {
      const id = boxId(box);
      const current = giftStates.get(id) || GIFT_STATES.AVAILABLE;
      if (current === next) return;
      if (!(GIFT_TRANSITIONS[current] || []).includes(next)) {
        throw new Error(`[Gift ${id}] Invalid transition ${current} -> ${next}`);
      }
      giftStates.set(id, next);
      box.dataset.giftState = next;
      box.classList.toggle('is-selected', next === GIFT_STATES.SELECTED);
      box.classList.toggle('is-picked', next === GIFT_STATES.PICKED_UP || next === GIFT_STATES.DELIVERING);
      box.classList.toggle('is-delivered', next === GIFT_STATES.DELIVERED);
      if (next === GIFT_STATES.DELIVERED || next === GIFT_STATES.PICKED_UP) {
        box.disabled = true;
        box.setAttribute('aria-hidden', 'true');
        box.tabIndex = -1;
      }
    }

    // Restore sessionStorage state so refreshing never brings back delivered gifts
    giftBoxes.forEach((box) => {
      const id = boxId(box);
      const pairedCard = getHangingCard(id);
      if (deliveredRecord.boxes.includes(id)) {
        giftStates.set(id, GIFT_STATES.DELIVERED);
        box.dataset.giftState = GIFT_STATES.DELIVERED;
        box.classList.add('is-delivered');
        box.disabled = true;
        box.setAttribute('aria-hidden', 'true');
        box.tabIndex = -1;
        if (pairedCard) pairedCard.classList.add('is-revealed');
      } else {
        giftStates.set(id, GIFT_STATES.AVAILABLE);
        box.dataset.giftState = GIFT_STATES.AVAILABLE;
      }
    });

    function availableBoxes() {
      return giftBoxes.filter((b) => getGiftState(b) === GIFT_STATES.AVAILABLE);
    }

    function allDelivered() {
      return giftBoxes.every((b) => getGiftState(b) === GIFT_STATES.DELIVERED);
    }

    // Depth sort parcels and log bench by their snow-ground contact Y
    function layoutDepth() {
      if (!parcelsCluster) return;
      const Hc = parcelsCluster.clientHeight || 1;
      giftBoxes.forEach((box) => {
        const img = box.querySelector('.parcel-img');
        const bottom = box.offsetTop + (img ? img.offsetTop + img.offsetHeight * 0.96 : box.offsetHeight);
        box.style.zIndex = String(100 + Math.round((bottom / Hc) * 1000));
      });
      if (santaLog && !santaLog.classList.contains('hidden')) {
        const seatGround = (window.SANTA_ART && window.SANTA_ART.seat && window.SANTA_ART.seat.ground) || 0.88;
        const bottom = santaLog.offsetTop + santaLog.offsetHeight * seatGround;
        santaLog.style.zIndex = String(100 + Math.round((bottom / Hc) * 1000));
      }
    }

    function giftRectPx(box) {
      const img = box.querySelector('.parcel-img') || box;
      const l = box.offsetLeft + (img === box ? 0 : img.offsetLeft);
      const t = box.offsetTop + (img === box ? 0 : img.offsetTop);
      return { l, t, r: l + img.offsetWidth, b: t + img.offsetHeight, w: img.offsetWidth, h: img.offsetHeight };
    }

    function restTiltRad(box) {
      const tilt = parseFloat(getComputedStyle(box).getPropertyValue('--rest-tilt')) || 0;
      return (tilt * Math.PI) / 180;
    }

    function obstacleFootprints(excludeBox) {
      const H = santa ? santa.sizePx() : 110;
      const halfBody = H * 0.14;
      const rects = [];
      giftBoxes.forEach((box) => {
        if (box === excludeBox) return;
        const st = getGiftState(box);
        if (st === GIFT_STATES.DELIVERED || st === GIFT_STATES.PICKED_UP || st === GIFT_STATES.DELIVERING) return;
        const r = giftRectPx(box);
        rects.push({ l: r.l - halfBody, r: r.r + halfBody, t: r.t + r.h * 0.66, b: r.b + 2 });
      });
      if (heroTreeWrap) {
        const cx = heroTreeWrap.offsetLeft + heroTreeWrap.offsetWidth / 2;
        const base = heroTreeWrap.offsetTop + heroTreeWrap.offsetHeight * 0.985;
        rects.push({ l: cx - H * 0.28, r: cx + H * 0.28, t: base - H * 0.22, b: base + 2 });
      }
      if (santaLog && !santaLog.classList.contains('hidden')) {
        rects.push({
          l: santaLog.offsetLeft - halfBody,
          r: santaLog.offsetLeft + santaLog.offsetWidth + halfBody,
          t: santaLog.offsetTop + santaLog.offsetHeight * 0.45,
          b: santaLog.offsetTop + santaLog.offsetHeight * 0.88,
        });
      }
      return rects;
    }

    function insideAny(x, y, rects) {
      return rects.some((r) => x > r.l && x < r.r && y > r.t && y < r.b);
    }

    function planDelivery(box) {
      const { W, Hc } = santa.clusterSize();
      const H = santa.sizePx();
      const geo = santa.seatGeometry();
      const start = { x: geo.stand.u * W, y: geo.stand.v * Hc };
      const g = giftRectPx(box);
      const gcx = (g.l + g.r) / 2;
      const groundY = g.b - g.h * 0.03 + 2;
      const reach = Math.max(santa.handReach('bend') * H, g.w / 2 + H * 0.1);
      const obstacles = obstacleFootprints(box);
      const preferred = start.x <= gcx ? -1 : 1;
      let goal = null;
      [preferred, -preferred].some((side) => {
        const x = gcx + side * reach;
        const ok = x > W * 0.03 && x < W * 0.97 && !insideAny(x, groundY - 1, obstacles);
        if (ok) goal = { x, y: groundY };
        return ok;
      });
      if (!goal) goal = { x: gcx + preferred * reach, y: Math.min(Hc * 0.995, g.b + H * 0.12) };
      const path = window.TinySanta.planPath(start, goal, obstacles, Hc * 0.995);
      return {
        dir: gcx >= geo.seat.u * W ? 1 : -1,
        pathN: path.map((p) => ({ u: p.x / W, v: p.y / Hc })),
      };
    }

    function planReturn() {
      const { W, Hc } = santa.clusterSize();
      const geo = santa.seatGeometry();
      const from = santa.feetPx();
      const goal = { x: geo.stand.u * W, y: geo.stand.v * Hc };
      const path = window.TinySanta.planPath(from, goal, obstacleFootprints(null), Hc * 0.995);
      return path.map((p) => ({ u: p.x / W, v: p.y / Hc }));
    }

    function setGiftsLocked(locked) {
      document.body.classList.toggle('is-delivering', locked);
      giftBoxes.forEach((box) => {
        if (getGiftState(box) === GIFT_STATES.AVAILABLE) {
          box.setAttribute('aria-disabled', locked ? 'true' : 'false');
        }
      });
    }

    function playSfx(fn, ...args) {
      if (!musicBox || typeof musicBox[fn] !== 'function') return;
      try {
        musicBox[fn](...args);
      } catch (_) {
        // Ignore audio errors
      }
    }

    function maybeStartMusicOnFirstGift() {
      if (
        musicBox &&
        !userToggledMute &&
        typeof musicBox.isPlaying === 'function' &&
        !musicBox.isPlaying() &&
        (!welcomeOverlay || welcomeOverlay.classList.contains('hidden')) &&
        typeof musicBox.start === 'function'
      ) {
        Promise.resolve(musicBox.start())
          .then(() => {
            syncMusicButton(musicBox.isPlaying());
            syncElfChoirActive();
          })
          .catch(() => {});
      }
    }

    // Preserved business logic: non-repeating random keepsake + wish.
    // Keepsakes already received in this session are skipped while fresh ones remain.
    function chooseGiftAndWish() {
      const gifts = Array.isArray(window.GIFT_ITEMS) ? window.GIFT_ITEMS : [];
      const wishes = Array.isArray(window.CHRISTMAS_WISHES) ? window.CHRISTMAS_WISHES : [];
      const fresh = gifts.filter((g) => !deliveredRecord.gifts.includes(g.id));
      const pool = fresh.length > 0 ? fresh : gifts;

      const chosenGift = pickRandomExcluding(pool, (item) => item.id, previousGiftId);
      const chosenWish = pickRandomExcluding(wishes, (item) => item, previousWish);

      if (chosenGift) previousGiftId = chosenGift.id;
      if (chosenWish) previousWish = chosenWish;
      return { chosenGift, chosenWish };
    }

    function flyGiftToViewer(rect) {
      return new Promise((resolve) => {
        if (!rect || !deliveryLayer || !rect.img) {
          resolve();
          return;
        }
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const flyer = document.createElement('img');
        flyer.src = rect.img.src;
        flyer.alt = '';
        flyer.className = 'delivery-flyer';
        flyer.style.left = `${rect.left}px`;
        flyer.style.top = `${rect.top}px`;
        flyer.style.width = `${rect.width}px`;
        flyer.style.height = `${rect.height}px`;
        deliveryLayer.appendChild(flyer);

        const dx = (window.innerWidth / 2 - cx) * 0.34;
        const dy = -Math.min(110, window.innerHeight * 0.11);
        const duration = prefersReducedMotion ? 220 : 820;
        let burstDone = false;
        const burst = () => {
          if (burstDone) return;
          burstDone = true;
          frontFX.burstMiracle(cx + dx * 0.65, cy + dy * 0.65);
          playSfx('playGiftOpenChime');
        };

        if (typeof flyer.animate === 'function') {
          const anim = flyer.animate(
            [
              { transform: 'translate(0, 0) scale(1)', opacity: 1, filter: 'brightness(1)' },
              { transform: `translate(${dx * 0.55}px, ${dy * 0.55}px) scale(1.48)`, opacity: 1, filter: 'brightness(1.32)', offset: 0.56 },
              { transform: `translate(${dx}px, ${dy}px) scale(2.05)`, opacity: 0, filter: 'brightness(1.75)' },
            ],
            { duration, easing: 'cubic-bezier(0.33, 1, 0.68, 1)', fill: 'forwards' },
          );
          window.setTimeout(burst, duration * 0.52);
          anim.onfinish = () => {
            burst();
            flyer.remove();
            resolve();
          };
        } else {
          burst();
          flyer.remove();
          resolve();
        }
      });
    }

    let finaleShown = false;
    let finaleQueued = false;

    function showFinaleGreeting() {
      if (finaleShown) return;
      finaleShown = true;
      document.body.classList.add('is-finale');
      if (mastheadSubtitle) mastheadSubtitle.setAttribute('aria-hidden', 'true');
      if (mastheadFinale) {
        mastheadFinale.hidden = false;
        window.requestAnimationFrame(() => mastheadFinale.classList.add('is-visible'));
      }
    }

    async function runFinale() {
      if (finaleShown || !finaleQueued) return;
      if (giftModal && !giftModal.classList.contains('hidden')) return;
      if (santa && !santa.isIdle()) return;
      finaleQueued = false;
      treeLights.sparkle();
      playSfx('playFinaleSparkle');
      showFinaleGreeting();
      if (santa) {
        try {
          await santa.seatedWave(1700);
        } catch (_) {
          santa.sitAtSeat();
        }
      }
    }

    function updateAnotherGiftLabel() {
      if (!anotherGiftLabel) return;
      anotherGiftLabel.textContent = availableBoxes().length > 0 ? 'Chọn gói quà khác' : 'Khép lá thư';
    }

    function closeGiftModal() {
      if (!giftModal || giftModal.classList.contains('hidden')) return;
      giftModal.classList.add('hidden');
      syncElfChoirSuppressed();
      if (copyToastTimerId) {
        window.clearTimeout(copyToastTimerId);
        copyToastTimerId = null;
      }
      if (copyToast) {
        copyToast.classList.add('hidden');
      }
      runFinale();
    }

    // Gently awaken & illuminate the corresponding hanging greeting card on the tree
    async function awakenHangingCard(id) {
      const cardEl = getHangingCard(id);
      if (!cardEl) return;
      cardEl.classList.remove('is-awakening');
      void cardEl.offsetWidth;
      cardEl.classList.add('is-awakening');
      const rect = cardEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.64;
      frontFX.emitHoverSparks(cx, cy);
      frontFX.emitHoverSparks(cx, cy);
      treeLights.sparkle();
      await new Promise((resolve) => window.setTimeout(resolve, prefersReducedMotion ? 110 : 540));
      cardEl.classList.remove('is-awakening');
      cardEl.classList.add('is-revealed');
    }

    let deliveryActive = false;

    async function deliverGift(box) {
      if (deliveryActive || starGazingActive) return;
      if (getGiftState(box) !== GIFT_STATES.AVAILABLE) return;
      if (santa && !santa.isIdle()) return;

      deliveryActive = true;
      isOpeningGift = true;
      setGiftsLocked(true);
      setGiftState(box, GIFT_STATES.SELECTED);
      maybeStartMusicOnFirstGift();

      const id = boxId(box);
      const parcelImg = box.querySelector('.parcel-img');
      const pairedCard = getHangingCard(id);
      if (pairedCard) pairedCard.classList.add('is-linked-hover');

      try {
        if (santa) {
          const plan = planDelivery(box);
          await santa.lookAt(plan.dir);
          await santa.standUp();
          await santa.walkTo(plan.pathN);

          const { W, Hc } = santa.clusterSize();
          const g = giftRectPx(box);
          await santa.pickUp({
            img: parcelImg,
            rectN: { l: g.l / W, t: g.t / Hc, r: g.r / W, b: g.b / Hc },
            rot: restTiltRad(box),
            onGrab: () => {
              setGiftState(box, GIFT_STATES.PICKED_UP);
              playSfx('playPickupSparkle');
            },
          });
          await santa.turnToViewer();
          await santa.present();
          setGiftState(box, GIFT_STATES.DELIVERING);
          await flyGiftToViewer(santa.releaseGift());
        } else {
          // Graceful transition when Santa art assets are pending generation
          playSfx('playPickupSparkle');
          await new Promise((resolve) => window.setTimeout(resolve, prefersReducedMotion ? 80 : 340));
          const r = parcelImg ? parcelImg.getBoundingClientRect() : box.getBoundingClientRect();
          setGiftState(box, GIFT_STATES.PICKED_UP);
          setGiftState(box, GIFT_STATES.DELIVERING);
          await flyGiftToViewer({ left: r.left, top: r.top, width: r.width, height: r.height, img: parcelImg });
        }

        // Step 2: Illuminate & gently animate the paired hanging card on the tree
        await awakenHangingCard(id);

        // Step 3 & 4: Persist delivered gift & reveal the greeting card modal
        const { chosenGift, chosenWish } = chooseGiftAndWish();
        const themePool = Array.isArray(window.CARD_THEMES) ? window.CARD_THEMES : [];
        const cardTheme =
          (pairedCard && pairedCard.getAttribute('data-theme')) ||
          (themePool.length
            ? themePool[(Math.max(1, Number(id) || 1) - 1) % themePool.length].id
            : 'wax-crimson');
        setGiftState(box, GIFT_STATES.DELIVERED);
        deliveredRecord.boxes = Array.from(new Set([...deliveredRecord.boxes, id]));
        if (chosenGift) deliveredRecord.gifts = Array.from(new Set([...deliveredRecord.gifts, chosenGift.id]));
        if (!deliveredRecord.cards || typeof deliveredRecord.cards !== 'object') deliveredRecord.cards = {};
        deliveredRecord.cards[id] = { gift: chosenGift, wish: chosenWish, theme: cardTheme };
        writeDelivered(deliveredRecord);
        if (allDelivered()) finaleQueued = true;
        updateAnotherGiftLabel();
        openGiftModal(chosenGift, chosenWish, { mode: 'gift', theme: cardTheme });

        // Santa waves and returns to his log seat while the visitor enjoys the letter
        if (santa) {
          await santa.wave(950);
          await santa.walkBack(planReturn());
          await santa.sitDown();
          santa.finishSeated();
        }
      } catch (err) {
        console.error(err);
        if (getGiftState(box) === GIFT_STATES.SELECTED) setGiftState(box, GIFT_STATES.AVAILABLE);
        if (santa) {
          santa.releaseGift();
          santa.sitAtSeat();
        }
      } finally {
        box.classList.remove('is-selected');
        if (pairedCard) pairedCard.classList.remove('is-linked-hover');
        deliveryActive = false;
        isOpeningGift = false;
        setGiftsLocked(false);
        runFinale();
      }
    }

    // Interactive Parcels: hover glow + Santa glance + linked hanging-card shimmer
    giftBoxes.forEach((box) => {
      const id = boxId(box);
      const pairedCard = getHangingCard(id);

      const glanceAt = () => {
        if (deliveryActive || getGiftState(box) !== GIFT_STATES.AVAILABLE) return;
        box.classList.add('is-highlighted');
        if (pairedCard) pairedCard.classList.add('is-linked-hover');
        if (santa && santa.isIdle()) {
          const geo = santa.seatGeometry();
          const g = giftRectPx(box);
          santa.setGlance((g.l + g.r) / 2 >= geo.seat.u * santa.clusterSize().W ? 1 : -1);
        }
      };

      const glanceAway = () => {
        box.classList.remove('is-highlighted');
        if (pairedCard && !deliveryActive) pairedCard.classList.remove('is-linked-hover');
        if (santa && santa.isIdle()) santa.setGlance(0);
      };

      box.addEventListener('pointerenter', (event) => {
        glanceAt();
        if (deliveryActive || getGiftState(box) !== GIFT_STATES.AVAILABLE) return;
        if (event.pointerType === 'mouse') {
          const rect = box.getBoundingClientRect();
          frontFX.emitHoverSparks(rect.left + rect.width / 2, rect.top + rect.height * 0.34);
          playSfx('playHoverTine', id);
        }
      });
      box.addEventListener('pointerleave', glanceAway);
      box.addEventListener('focus', glanceAt);
      box.addEventListener('blur', glanceAway);

      box.addEventListener('click', () => {
        box.classList.remove('is-highlighted');
        deliverGift(box);
      });
    });

    // Interactive Tree-Hanging Greeting Cards:
    // Clicking a hanging card opens that greeting card directly on the spot
    // (independent from Santa fetching a gift box on the snow).
    const groundCardsPool = Array.isArray(window.GROUND_CARDS) ? window.GROUND_CARDS : [];
    const findGroundCard = (gid) => groundCardsPool.find((g) => g.id === gid) || null;
    const HANGING_CARD_ENTRIES = {
      '1': {
        theme: 'wax-crimson',
        title: 'Thiệp Sáp Đỏ Đêm Đông',
        image: 'assets/gifts/candy-cane.png',
        description: 'Phong thư giấy ngà đóng dấu sáp đỏ treo nhẹ trên cành thông phủ tuyết.',
        wish: 'Chúc bạn một đêm Giáng Sinh dịu êm: ngoài trời tuyết rơi khe khẽ, còn trong lòng lúc nào cũng ấm áp và bình an.',
      },
      '2': (() => {
        const g = findGroundCard('g3');
        return g
          ? { theme: g.theme, title: g.title, image: g.image, description: g.description, wish: g.wish }
          : {
              theme: 'pine-kraft',
              title: 'Lá Thư Giấy Kraft Hương Quế',
              image: 'assets/gifts/gingerbread.png',
              description: 'Một phong thư giấy nâu buộc sợi gai mộc mạc, thoang thoảng mùi bánh gừng mới nướng.',
              wish: 'Chúc bạn một đêm Giáng Sinh thật thảnh thơi, giữ lại nụ cười và những người thương yêu bên cạnh.',
            };
      })(),
      '3': (() => {
        const g = findGroundCard('g1');
        return g
          ? { theme: g.theme, title: g.title, image: g.image, description: g.description, wish: g.wish }
          : {
              theme: 'midnight-star',
              title: 'Bưu Thiếp Dưới Ánh Trăng',
              image: 'assets/gifts/snow-globe.png',
              description: 'Tấm bưu thiếp xanh đêm lấp lánh bụi sao vàng, đung đưa nhẹ giữa tán thông.',
              wish: 'Có những phép màu nhỏ lặng lẽ tỏa sáng ngay trên cành thông trước mắt bạn. Ánh đèn bên căn nhà gỗ kia cũng đang chờ bạn ghé thăm đấy!',
            };
      })(),
      '4': (() => {
        const g = findGroundCard('g5');
        return g
          ? { theme: g.theme, title: g.title, image: g.image, description: g.description, wish: g.wish }
          : {
              theme: 'royal-velvet',
              title: 'Thiệp Nhung Bí Mật Bên Nhà Gỗ',
              image: 'assets/gifts/hot-cocoa.png',
              description: 'Tấm thiệp nhung đỏ ánh vàng dường như vừa được gửi từ căn nhà gỗ ấm áp bên đồi tuyết.',
              wish: 'Ánh lửa bập bùng sau khung cửa sổ căn nhà gỗ bên kia đồi tuyết ấm áp lạ thường — hãy thử ghé lại gần nhìn qua ô cửa kính xem bên trong có điều kỳ diệu gì nhé!',
            };
      })(),
      '5': {
        theme: 'wax-crimson',
        title: 'Bưu Thiếp Nhành Thông Tuyết',
        image: 'assets/gifts/stocking.png',
        description: 'Tấm thiệp nhỏ treo bằng sợi chỉ vàng mảnh, lưu giữ lời chúc an lành cho mùa lễ hội.',
        wish: 'Mong mọi điều ước nhỏ bé bạn gửi gắm đêm Giáng Sinh này sẽ dịu dàng nở hoa trong năm mới sắp tới.',
      },
      '6': {
        theme: 'midnight-star',
        title: 'Lá Thư Ánh Sao Đêm Đông',
        image: 'assets/gifts/teddy-bear.png',
        description: 'Phong thư màu trời đêm viền chỉ vàng, gói gọn một cái ôm ấm áp giữa mùa đông.',
        wish: 'Chúc bạn luôn giữ được nụ cười rạng rỡ, trái tim dịu dàng và thật nhiều khoảnh khắc đáng nhớ bên người thương.',
      },
    };

    const HANGING_OPENED_KEY = 'phep-mau-nho:hanging-opened:v1';
    const hangingOpenedSet = new Set(
      (() => {
        try {
          const parsed = JSON.parse(window.sessionStorage.getItem(HANGING_OPENED_KEY) || '[]');
          return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch (_) {
          return [];
        }
      })(),
    );

    hangingCardBtns.forEach((cardBtn) => {
      const id = String(cardBtn.getAttribute('data-for-box') || '');
      if (hangingOpenedSet.has(id)) {
        cardBtn.classList.add('is-revealed');
      }

      cardBtn.addEventListener('pointerenter', (event) => {
        if (deliveryActive) return;
        if (event.pointerType === 'mouse') {
          const rect = cardBtn.getBoundingClientRect();
          frontFX.emitHoverSparks(rect.left + rect.width / 2, rect.top + rect.height * 0.65);
          playSfx('playHoverTine', id);
        }
      });

      cardBtn.addEventListener('click', () => {
        if (deliveryActive || starGazingActive) return;
        maybeStartMusicOnFirstGift();
        playSfx('playGiftOpenChime');

        const rect = cardBtn.getBoundingClientRect();
        frontFX.emitHoverSparks(rect.left + rect.width / 2, rect.top + rect.height * 0.65);

        cardBtn.classList.remove('is-awakening');
        void cardBtn.offsetWidth;
        cardBtn.classList.add('is-awakening');
        window.setTimeout(() => {
          cardBtn.classList.remove('is-awakening');
          cardBtn.classList.add('is-revealed');
        }, prefersReducedMotion ? 80 : 480);

        hangingOpenedSet.add(id);
        try {
          window.sessionStorage.setItem(HANGING_OPENED_KEY, JSON.stringify(Array.from(hangingOpenedSet)));
        } catch (_) {}

        const entry = HANGING_CARD_ENTRIES[id] || HANGING_CARD_ENTRIES['1'];
        openGiftModal(
          {
            name: entry.title,
            image: entry.image,
            description: entry.description,
          },
          entry.wish,
          { mode: 'hanging-card', theme: entry.theme || cardBtn.getAttribute('data-theme') || 'wax-crimson' },
        );
      });
    });

    layoutDepth();
    updateAnotherGiftLabel();
    if (allDelivered()) {
      finaleQueued = true;
    }

    // Re-sync ground depth & Santa seat once all scene images finish loading
    window.addEventListener('load', () => {
      layoutDepth();
      if (santa) santa.relayout();
    });

    // Sky Ambience: Santa sleigh & reindeer flyby
    const sky =
      window.SkyAmbience && window.SKY_ART && window.SKY_ART.sleigh
        ? window.SkyAmbience.createSleighFlyby({
            canvas: document.getElementById('sky-canvas'),
            moonEl: document.getElementById('sky-moon'),
            mastheadEl: document.querySelector('.postcard-masthead'),
            art: window.SKY_ART.sleigh,
            reducedMotion: prefersReducedMotion,
          })
        : null;

    // Secret Easter Egg #1: Bethlehem Star 3-Click Interactive Mode (Stage 1 -> Stage 2 -> Exit/Reset)
    const treeStarTrigger = document.getElementById('tree-star-trigger');
    const parcelsClusterEl = document.querySelector('.parcels-cluster');
    const DEFAULT_STAR_TITLE = treeStarTrigger ? (treeStarTrigger.getAttribute('title') || '') : '';

    const reindeerCtrl =
      window.ReindeerActor &&
      parcelsClusterEl &&
      window.ReindeerActor.init({
        clusterEl: parcelsClusterEl,
        actorEl: document.getElementById('reindeer-actor'),
        canvas: document.getElementById('reindeer-canvas'),
        art: window.REINDEER_ART || {},
        reducedMotion: prefersReducedMotion,
      });

    const clearingStageEl = document.querySelector('.clearing-stage');
    const gazeElvesCtrl =
      window.ElfChoir &&
      typeof window.ElfChoir.createGazeGroup === 'function' &&
      parcelsClusterEl &&
      window.ElfChoir.createGazeGroup({
        stageEl: clearingStageEl,
        clusterEl: parcelsClusterEl,
        frontCanvas: document.getElementById('gaze-elves-canvas'),
        backCanvas: document.getElementById('gaze-elves-back-canvas'),
        reducedMotion: prefersReducedMotion,
      });

    let starBlessTimer = null;
    let starGazingStage = 0; // 0 = idle, 1 = gazing, 2 = deep night + bright tree
    let starGazingExiting = false;
    let starGazingRunId = 0;
    let starGazingWatchdog = 0;

    function pulseStarBlessing() {
      if (heroTreeWrap) {
        heroTreeWrap.classList.remove('is-star-blessed');
        void heroTreeWrap.offsetWidth;
        heroTreeWrap.classList.add('is-star-blessed');
        if (starBlessTimer) window.clearTimeout(starBlessTimer);
        starBlessTimer = window.setTimeout(() => {
          heroTreeWrap.classList.remove('is-star-blessed');
        }, 1600);
      }
      if (treeStarTrigger) {
        const r = treeStarTrigger.getBoundingClientRect();
        frontFX.emitStarBurst(r.left + r.width / 2, r.top + r.height / 2);
      }
    }

    function completeStarGazingReset(runId) {
      if (runId !== starGazingRunId || !starGazingActive) return false;
      if (starGazingWatchdog) {
        window.clearTimeout(starGazingWatchdog);
        starGazingWatchdog = 0;
      }
      starGazingActive = false;
      starGazingStage = 0;
      starGazingExiting = false;
      document.body.classList.remove('is-star-gazing');
      document.body.classList.remove('is-star-gazing-deep');

      if (typeof treeLights.setBrightBoost === 'function') treeLights.setBrightBoost(false);
      if (typeof treeLights.setMulticolor === 'function') treeLights.setMulticolor(false);
      if (treeStarTrigger) treeStarTrigger.setAttribute('title', DEFAULT_STAR_TITLE);
      playSfx('playStarGazingExit');
      syncElfChoirSuppressed();
      return true;
    }

    function enterStarGazing() {
      if (starGazingActive || starGazingStage !== 0) return false;
      if (
        deliveryActive ||
        (giftModal && !giftModal.classList.contains('hidden')) ||
        (cabinPeekCtrl && cabinPeekCtrl.isOpen()) ||
        (wishingStarsCtrl && wishingStarsCtrl.isOpen()) ||
        (snowmanCtrl && snowmanCtrl.isBusy()) ||
        (santa && !santa.isIdle())
      ) {
        return false;
      }

      const myRun = ++starGazingRunId;
      starGazingActive = true;
      starGazingStage = 1;
      starGazingExiting = false;
      document.body.classList.add('is-star-gazing');
      syncElfChoirSuppressed();

      if (typeof treeLights.setMulticolor === 'function') treeLights.setMulticolor(true);
      if (typeof treeLights.setBrightBoost === 'function') treeLights.setBrightBoost(false);
      if (treeStarTrigger) treeStarTrigger.setAttribute('title', 'Chạm thêm lần nữa để thắp cây thông rực rỡ hơn...');
      treeLights.triggerStarWave();
      playSfx('playStarWaveChime');
      playSfx('playStarGazingEnter');
      pulseStarBlessing();

      const isMobile = window.innerWidth <= 768;
      const runners = [];
      if (santa && typeof santa.startGazeCycle === 'function') {
        runners.push((done) =>
          santa.startGazeCycle({
            targetN: isMobile ? { u: 0.22, v: 0.945 } : { u: 0.25, v: 0.945 },
            holdUntilExit: true,
            onComplete: done,
          }),
        );
      }
      if (snowmanCtrl && typeof snowmanCtrl.startGazeCycle === 'function') {
        runners.push((done) => snowmanCtrl.startGazeCycle({ holdUntilExit: true, onComplete: done }));
      }
      if (reindeerCtrl && typeof reindeerCtrl.startCycle === 'function') {
        runners.push((done) => reindeerCtrl.startCycle({ holdUntilExit: true, onComplete: done }));
      }
      if (gazeElvesCtrl && typeof gazeElvesCtrl.startCycle === 'function') {
        runners.push((done) => gazeElvesCtrl.startCycle({ holdUntilExit: true, onComplete: done }));
      }

      let pending = runners.length;
      if (pending === 0) {
        completeStarGazingReset(myRun);
        return true;
      }

      const onActorDone = () => {
        if (myRun !== starGazingRunId || !starGazingActive) return;
        pending -= 1;
        if (pending <= 0) {
          completeStarGazingReset(myRun);
        }
      };

      for (let i = 0; i < runners.length; i += 1) {
        runners[i](onActorDone);
      }
      return true;
    }

    function deepenStarGazing() {
      if (!starGazingActive || starGazingStage !== 1 || starGazingExiting) return false;
      starGazingStage = 2;
      document.body.classList.add('is-star-gazing-deep');

      if (typeof treeLights.setBrightBoost === 'function') treeLights.setBrightBoost(true);
      treeLights.triggerStarWave();
      treeLights.sparkle();
      playSfx('playStarWaveChime');
      pulseStarBlessing();
      if (treeStarTrigger) treeStarTrigger.setAttribute('title', 'Chạm vào ngôi sao một lần nữa để trở về...');
      return true;
    }

    function exitStarGazing() {
      if (!starGazingActive || starGazingExiting) return false;
      const myRun = starGazingRunId;
      starGazingExiting = true;
      document.body.classList.remove('is-star-gazing-deep');
      if (typeof treeLights.setBrightBoost === 'function') treeLights.setBrightBoost(false);

      if (starGazingWatchdog) window.clearTimeout(starGazingWatchdog);
      starGazingWatchdog = window.setTimeout(() => {
        if (myRun === starGazingRunId && starGazingActive) {
          completeStarGazingReset(myRun);
        }
      }, prefersReducedMotion ? 4000 : 12000);

      if (santa && typeof santa.requestEarlyGazeExit === 'function') {
        santa.requestEarlyGazeExit();
      }
      if (snowmanCtrl && typeof snowmanCtrl.requestEarlyGazeExit === 'function') {
        snowmanCtrl.requestEarlyGazeExit();
      }
      if (reindeerCtrl && typeof reindeerCtrl.requestEarlyExit === 'function') {
        reindeerCtrl.requestEarlyExit();
      }
      if (gazeElvesCtrl && typeof gazeElvesCtrl.requestEarlyExit === 'function') {
        gazeElvesCtrl.requestEarlyExit();
      }
      return true;
    }

    function handleStarClick() {
      if (starGazingStage === 0) return enterStarGazing();
      if (starGazingStage === 1 && !starGazingExiting) return deepenStarGazing();
      if (starGazingStage === 2 && !starGazingExiting) return exitStarGazing();
      return false;
    }

    function toggleStarGazing() {
      return starGazingActive ? exitStarGazing() : enterStarGazing();
    }

    if (treeStarTrigger) {
      treeStarTrigger.addEventListener('click', (ev) => {
        ev.preventDefault();
        handleStarClick();
      });
    }

    // Secret Easter Egg #2: Touch the Full Moon to summon Santa's Sleigh & Shooting Star
    const moonWrap = document.getElementById('sky-moon');
    const moonTrigger = document.getElementById('moon-trigger');
    let moonSummonTimer = null;
    function summonMoonSleigh() {
      if (starGazingActive) return;
      maybeStartMusicOnFirstGift();
      playSfx('playSleighBells');
      if (sky) {
        sky.flyNow({ force: true });
        if (typeof sky.triggerShootingStar === 'function') sky.triggerShootingStar();
      }
      if (moonWrap) {
        moonWrap.classList.remove('is-summoning');
        void moonWrap.offsetWidth;
        moonWrap.classList.add('is-summoning');
        if (moonSummonTimer) window.clearTimeout(moonSummonTimer);
        moonSummonTimer = window.setTimeout(() => {
          moonWrap.classList.remove('is-summoning');
        }, 1400);
        const mr = moonWrap.getBoundingClientRect();
        frontFX.emitHoverSparks(mr.left + mr.width / 2, mr.top + mr.height / 2);
      }
    }
    if (moonTrigger) {
      moonTrigger.addEventListener('click', (ev) => {
        ev.preventDefault();
        summonMoonSleigh();
      });
    }

    // Secret Easter Egg #3: Interactive Magical Snowman (full-screen snowflake fireworks)
    const snowmanTrigger = document.getElementById('snowman-trigger');
    const snowdriftWarmSpill = document.querySelector('.snowdrift-warm-spill');
    let landscapeGlowTimer = null;
    const snowmanCtrl =
      window.SnowmanController &&
      snowmanTrigger &&
      window.SnowmanController.init({
        triggerEl: snowmanTrigger,
        imgEl: snowmanTrigger.querySelector('.prop-art-img'),
        rigCanvas: document.getElementById('snowman-rig-canvas'),
        fxCanvas: document.getElementById('snowman-fx-canvas'),
        treeWrapEl: heroTreeWrap,
        reducedMotion: prefersReducedMotion,
        isBusy: () =>
          starGazingActive ||
          Boolean(giftModal && !giftModal.classList.contains('hidden')) ||
          Boolean(cabinPeekCtrl && cabinPeekCtrl.isOpen()) ||
          Boolean(wishingStarsCtrl && wishingStarsCtrl.isOpen()),
        onInteract: maybeStartMusicOnFirstGift,
        onPackSound: () => playSfx('playSnowballPack'),
        onThrowSound: () => playSfx('playSnowballWhoosh'),
        onBurst: () => {
          treeLights.sparkle();
          playSfx('playSnowmanBurstBell');
          if (snowdriftWarmSpill) {
            snowdriftWarmSpill.classList.add('is-fireworks-glow');
            if (landscapeGlowTimer) window.clearTimeout(landscapeGlowTimer);
            landscapeGlowTimer = window.setTimeout(() => {
              snowdriftWarmSpill.classList.remove('is-fireworks-glow');
              landscapeGlowTimer = null;
            }, 1600);
          }
        },
        onFireworkTwinkle: (pan, idx) => playSfx('playFireworkTwinkle', pan, idx),
      });

    // Secret Easter Egg #4: North Pole Wishing Postbox -> Sky Wishing Stars
    const wishModalEl = document.getElementById('wish-modal');
    wishingStarsCtrl =
      window.WishingStars &&
      window.WishingStars.init({
        triggerEl: document.getElementById('postbox-trigger'),
        modalEl: wishModalEl,
        starsLayerEl: document.getElementById('wishing-stars-layer'),
        moonEl: moonWrap,
        toastEl: document.getElementById('wish-toast'),
        frontFX,
        playSfx,
        onInteract: maybeStartMusicOnFirstGift,
        reducedMotion: prefersReducedMotion,
        isBusy: () =>
          starGazingActive ||
          deliveryActive ||
          Boolean(giftModal && !giftModal.classList.contains('hidden')) ||
          Boolean(cabinPeekCtrl && cabinPeekCtrl.isOpen()),
      });

    if (wishModalEl && typeof window.MutationObserver === 'function') {
      new window.MutationObserver(syncElfChoirSuppressed).observe(wishModalEl, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    entranceHooks.push(() => {
      if (sky) sky.schedule(3600);
      window.setTimeout(runFinale, 2400);
    });

    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      window.cancelAnimationFrame(resizeRaf);
      resizeRaf = window.requestAnimationFrame(() => {
        layoutDepth();
        if (santa) santa.relayout();
        if (elfChoir) elfChoir.relayout();
        if (snowmanCtrl) snowmanCtrl.relayout();
        if (reindeerCtrl) reindeerCtrl.relayout();
        if (gazeElvesCtrl) gazeElvesCtrl.relayout();
      });
    });

    // Cozy Cabin Storytelling Interaction -> Camera Zoom to Window & Cozy Interior Peek
    cabinPeekCtrl =
      window.CabinPeek &&
      window.CabinPeek.init({
        cabinTrigger: document.getElementById('cabin-trigger'),
        cabinImg,
        cameraRig,
        peekSection: document.getElementById('cabin-peek'),
        returnBtn: document.getElementById('cabin-return-btn'),
        reducedMotion: prefersReducedMotion,
        isBusy: () =>
          starGazingActive ||
          deliveryActive ||
          Boolean(giftModal && !giftModal.classList.contains('hidden')) ||
          Boolean(wishingStarsCtrl && wishingStarsCtrl.isOpen()),
        onEnter: () => {
          syncElfChoirSuppressed();
          maybeStartMusicOnFirstGift();
          playSfx('playPickupSparkle');
          playSfx('startHearthAmbience');
        },
        onLeave: () => {
          if (musicBox && typeof musicBox.stopHearthAmbience === 'function') {
            musicBox.stopHearthAmbience();
          }
          playSfx('playHoverTine', 3);
          syncElfChoirSuppressed();
        },
      });

    // Read-only QA / debug inspection hook
    window.__christmasMiracle = {
      santaState: () => (santa ? santa.state : null),
      giftStates: () => Object.fromEntries(giftStates),
      isDelivering: () => deliveryActive,
      flySleigh: () => sky && sky.flyNow(),
      allDelivered,
      hangingCardStates: () =>
        Object.fromEntries(
          hangingCardBtns.map((b) => [
            b.getAttribute('data-for-box'),
            b.classList.contains('is-revealed') ? 'REVEALED' : 'HANGING',
          ]),
        ),
      isPeekingCabin: () => (cabinPeekCtrl ? cabinPeekCtrl.isOpen() : false),
      openCabinPeek: () => cabinPeekCtrl && cabinPeekCtrl.open(),
      closeCabinPeek: () => cabinPeekCtrl && cabinPeekCtrl.close(),
      triggerStarWave: handleStarClick,
      advanceStarGazing: handleStarClick,
      exitStarGazing,
      starGazingStage: () => starGazingStage,
      isStarGazing: () => starGazingActive,
      starGazingExiting: () => starGazingExiting,
      toggleStarGazing,
      reindeerState: () => (reindeerCtrl ? reindeerCtrl.getState() : null),
      gazeElvesState: () => (gazeElvesCtrl ? gazeElvesCtrl.getState() : null),
      characterPhases: () => ({
        santa: santa && typeof santa.getGazePhase === 'function' ? santa.getGazePhase() : null,
        snowman: snowmanCtrl && typeof snowmanCtrl.getGazePhase === 'function' ? snowmanCtrl.getGazePhase() : null,
        reindeer: reindeerCtrl && typeof reindeerCtrl.getPhase === 'function' ? reindeerCtrl.getPhase() : null,
        gazeElves: gazeElvesCtrl && typeof gazeElvesCtrl.getPhase === 'function' ? gazeElvesCtrl.getPhase() : null,
      }),
      reindeerDebug: () => (reindeerCtrl && typeof reindeerCtrl.getDebugPose === 'function' ? reindeerCtrl.getDebugPose() : null),
      gazeElvesDebug: () => (gazeElvesCtrl && typeof gazeElvesCtrl.getDebugActors === 'function' ? gazeElvesCtrl.getDebugActors() : []),
      summonMoonSleigh,
      wishCount: () => (wishingStarsCtrl ? wishingStarsCtrl.count() : 0),
      elfChoirState: () => (elfChoir ? elfChoir.getState() : null),
      elfChoirSlots: () => (elfChoir ? elfChoir.getSlots() : []),
      snowmanState: () => (snowmanCtrl ? snowmanCtrl.getState() : null),
      snowmanPhase: () => (snowmanCtrl ? snowmanCtrl.getPhase() : null),
      snowmanFxMetrics: () => (snowmanCtrl ? snowmanCtrl.getFxMetrics() : null),
      triggerSnowman: () => snowmanCtrl && snowmanCtrl.trigger(),
    };

    // Letter Actions
    if (copyWishBtn) {
      copyWishBtn.addEventListener('click', async () => {
        const wishText = giftWish ? giftWish.textContent.trim() : '';
        if (!wishText) return;
        const ok = await copyText(wishText);
        if (ok) {
          showCopyToast();
        }
      });
    }

    if (anotherGiftBtn) {
      anotherGiftBtn.addEventListener('click', closeGiftModal);
    }

    if (closeModalBtn) {
      closeModalBtn.addEventListener('click', closeGiftModal);
    }

    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', closeGiftModal);
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (starGazingActive) {
          exitStarGazing();
        } else if (wishingStarsCtrl && wishingStarsCtrl.isOpen()) {
          wishingStarsCtrl.close();
        } else if (giftModal && !giftModal.classList.contains('hidden')) {
          closeGiftModal();
        } else if (cabinPeekCtrl && cabinPeekCtrl.isOpen()) {
          cabinPeekCtrl.close();
        }
      }
    });

    // Autoplay Gate (runs after all event listeners are attached)
    if (musicBox && typeof musicBox.tryAutoplay === 'function') {
      Promise.resolve(musicBox.tryAutoplay())
        .then((autoplayed) => {
          if (userInteractedWithMusic) return;
          if (autoplayed) {
            hideWelcomeOverlay();
            syncMusicButton(true);
            playCinematicEntrance(treeLights);
            syncElfChoirActive();
          } else {
            showWelcomeOverlay();
            syncMusicButton(false);
            syncElfChoirActive();
          }
        })
        .catch(() => {
          if (userInteractedWithMusic) return;
          showWelcomeOverlay();
          syncMusicButton(false);
          syncElfChoirActive();
        });
    } else {
      syncMusicButton(false);
      playCinematicEntrance(treeLights);
      syncElfChoirActive();
    }
  });
})();
