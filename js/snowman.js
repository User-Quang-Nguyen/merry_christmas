/*
 * Interactive Magical Snowman Controller — Full-Screen Christmas Snowflake Fireworks
 *
 * Preserves the single PNG illustration (assets/scene/prop-snowman.png, 420x520)
 * by slicing it onto offscreen canvases into 7 articulated layers:
 *   lowerBase, upperTorso, head, leftArm, rightArm, leftTail, rightTail.
 *
 * Sequence (~3.3s character animation + 700ms cooldown, independent snowfall):
 *   Phase 1 (0 - 1200ms):    CREATING  - anticipation + icy snowball grows in front of chest
 *   Phase 2 (1200 - 1900ms): LAUNCHING - throw motion + parabolic launch to upper-center sky
 *   Phase 3 (1900 - 2800ms): FIREWORKS - 3-layer full-viewport snowflake fireworks spectacle
 *   Recovery (2800 - 3300ms):RECOVERY  - celebratory arm raise, bounce & exact pose restoration
 *   Snowfall (2650ms+):      5 vector crystalline snowflake designs falling across viewport
 */
(function (global) {
  'use strict';

  const SPRITE_W = 420;
  const SPRITE_H = 520;

  // Rig canvas CSS box relative to #snowman-trigger: left:-45% top:-38% width:190% height:150%
  const RIG_LEFT_RATIO = 45 / 190;
  const RIG_TOP_RATIO = 38 / 150;
  const RIG_INNER_W_RATIO = 100 / 190;
  const RIG_INNER_H_RATIO = 100 / 150;

  const STATES = Object.freeze({
    IDLE: 'IDLE',
    PLAYING: 'PLAYING',
    COOLDOWN: 'COOLDOWN',
  });

  const PHASES = Object.freeze({
    IDLE: 'IDLE',
    CREATING: 'CREATING',
    LAUNCHING: 'LAUNCHING',
    FIREWORKS: 'FIREWORKS',
    RECOVERY: 'RECOVERY',
    COOLDOWN: 'COOLDOWN',
  });

  const GAZE_PHASES = Object.freeze({
    IDLE: 'IDLE',
    ENTER: 'ENTER',
    APPROACH: 'APPROACH',
    LOOK_UP: 'LOOK_UP',
    WAIT: 'WAIT',
    EXIT: 'EXIT',
    RESET: 'RESET',
  });

  const GAZE_TIMING = Object.freeze({
    delay: 0.65,
    enterDur: 1.25,
    approachDur: 1.35,
    lookUpDur: 0.70,
    waitDur: 4.90,
    exitDelay: 0.70,
    exitBeat: 0.30,
    exitWalkDur: 2.30,
    reducedWait: 4.50,
  });

  const T_ANTICIPATION_END = 360;
  const T_PACK_SFX = 480;
  const T_CREATE_END = 1200;
  const T_LAUNCH_RELEASE = 1320;
  const T_LAUNCH_END = 1900;
  const T_SNOWFALL_START = 2650;
  const T_FIREWORKS_END = 2800;
  const T_RECOVERY_END = 3300;
  const COOLDOWN_MS = 700;

  const REDUCED_TOTAL_MS = 900;
  const REDUCED_COOLDOWN_MS = 1400;
  const SNOWFALL_DURATION_MS = 9000;
  const SNOWFALL_TAPER_START_MS = 5200;

  const MAX_FX_PARTICLES = 240;
  const SNOWFLAKE_TYPES = ['crystalDot', 'sixPoint', 'dendrite', 'decorative', 'glowing'];

  // 7 secondary sky-firework regions distributed across upper, side & mid viewport
  const SECONDARY_BURST_DEFS = [
    { nx: 0.18, ny: 0.22, delayMs: 100, size: 1.00, twinkle: true },
    { nx: 0.82, ny: 0.20, delayMs: 185, size: 1.05, twinkle: false },
    { nx: 0.34, ny: 0.14, delayMs: 275, size: 0.92, twinkle: true },
    { nx: 0.70, ny: 0.35, delayMs: 365, size: 0.96, twinkle: false },
    { nx: 0.14, ny: 0.44, delayMs: 455, size: 0.88, twinkle: true },
    { nx: 0.86, ny: 0.42, delayMs: 550, size: 0.90, twinkle: false },
    { nx: 0.52, ny: 0.15, delayMs: 645, size: 1.08, twinkle: false },
  ];

  const SPARK_PALETTE = [
    '244, 251, 255', // Crystalline white
    '184, 228, 255', // Icy blue
    '215, 229, 242', // Silver frost
    '244, 210, 132', // Warm antique gold
    '255, 239, 192', // Champagne starlight
  ];

  const DEG = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOutCubic = (t) => {
    const u = clamp(t, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  };
  const easeOutBack = (t) => {
    const u = clamp(t, 0, 1);
    const c1 = 1.45;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  };

  function makeOffscreen(w, h) {
    const c = global.document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function applyVerticalFeather(ctx, x, yStart, yEnd, width, fadeOutBottom) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const g = ctx.createLinearGradient(0, yStart, 0, yEnd);
    if (fadeOutBottom) {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,1)');
    } else {
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x, yStart, width, yEnd - yStart);
    ctx.restore();
  }

  function clipHeadCurve(ctx, keepAbove) {
    ctx.beginPath();
    if (keepAbove) {
      ctx.moveTo(0, 0);
      ctx.lineTo(SPRITE_W, 0);
      ctx.lineTo(SPRITE_W, 184);
      ctx.lineTo(282, 180);
      ctx.quadraticCurveTo(245, 174, 210, 180);
      ctx.quadraticCurveTo(175, 175, 138, 182);
      ctx.lineTo(0, 184);
    } else {
      ctx.moveTo(0, 182);
      ctx.lineTo(138, 180);
      ctx.quadraticCurveTo(175, 173, 210, 178);
      ctx.quadraticCurveTo(245, 172, 282, 178);
      ctx.lineTo(SPRITE_W, 182);
      ctx.lineTo(SPRITE_W, SPRITE_H);
      ctx.lineTo(0, SPRITE_H);
    }
    ctx.closePath();
  }

  // Exact arm polygon clearing the hanging left scarf tail (x=120..144, y=268..312)
  function clipLeftArmPolygon(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, 222);
    ctx.lineTo(125, 222);
    ctx.lineTo(125, 260);
    ctx.lineTo(113, 265);
    ctx.lineTo(113, 305);
    ctx.lineTo(0, 305);
    ctx.closePath();
  }

  // Exact arm polygon preserving the right white torso contour (y=236..264)
  function clipRightArmPolygon(ctx) {
    ctx.beginPath();
    ctx.moveTo(291, 130);
    ctx.lineTo(420, 130);
    ctx.lineTo(420, 246);
    ctx.lineTo(300, 246);
    ctx.lineTo(296, 234);
    ctx.lineTo(292, 224);
    ctx.lineTo(291, 212);
    ctx.closePath();
  }

  /**
   * Separate red/yellow scarf tails from torso canvas when pixel readback is allowed.
   * Falls back silently on tainted/file:// origins.
   */
  function extractScarfTails(torsoCanvas) {
    const tCtx = torsoCanvas.getContext('2d');
    if (!tCtx || typeof tCtx.getImageData !== 'function') return null;

    let imgData;
    try {
      imgData = tCtx.getImageData(0, 0, SPRITE_W, SPRITE_H);
    } catch (_) {
      return null;
    }

    const src = imgData.data;
    const leftCanvas = makeOffscreen(SPRITE_W, SPRITE_H);
    const rightCanvas = makeOffscreen(SPRITE_W, SPRITE_H);
    const lCtx = leftCanvas.getContext('2d');
    const rCtx = rightCanvas.getContext('2d');
    const lData = lCtx.createImageData(SPRITE_W, SPRITE_H);
    const rData = rCtx.createImageData(SPRITE_W, SPRITE_H);

    const mask = new Uint8Array(SPRITE_W * SPRITE_H);

    for (let y = 206; y <= 316; y += 1) {
      const minX = y >= 268 ? 115 : 123;
      for (let x = minX; x <= 242; x += 1) {
        const idx = (y * SPRITE_W + x) * 4;
        const a = src[idx + 3];
        if (a < 32) continue;
        const r = src[idx];
        const b = src[idx + 2];
        if (r - b > 24 && r > 120) {
          const tag = x < 185 ? 1 : 2;
          mask[y * SPRITE_W + x] = tag;
          const target = tag === 1 ? lData.data : rData.data;
          target[idx] = src[idx];
          target[idx + 1] = src[idx + 1];
          target[idx + 2] = src[idx + 2];
          target[idx + 3] = a;
        }
      }
    }

    for (let y = 206; y <= 316; y += 1) {
      let x = 115;
      while (x <= 242) {
        if (mask[y * SPRITE_W + x] === 0) {
          x += 1;
          continue;
        }
        const spanStart = x;
        while (x <= 242 && mask[y * SPRITE_W + x] !== 0) {
          x += 1;
        }
        const spanEnd = x - 1;
        const spanLen = spanEnd - spanStart + 1;

        let lx = spanStart - 1;
        while (lx >= 110 && (mask[y * SPRITE_W + lx] !== 0 || src[(y * SPRITE_W + lx) * 4 + 3] < 160)) {
          lx -= 1;
        }
        let rx = spanEnd + 1;
        while (rx <= 275 && (mask[y * SPRITE_W + rx] !== 0 || src[(y * SPRITE_W + rx) * 4 + 3] < 160)) {
          rx += 1;
        }

        const hasLeft = lx >= 110 && (spanStart - lx) <= 12 && src[(y * SPRITE_W + lx) * 4 + 3] >= 160;
        const hasRight = rx <= 275 && (rx - spanEnd) <= 12 && src[(y * SPRITE_W + rx) * 4 + 3] >= 160;

        if (hasLeft && hasRight && spanLen <= 44) {
          const li = (y * SPRITE_W + lx) * 4;
          const ri = (y * SPRITE_W + rx) * 4;
          for (let px = spanStart; px <= spanEnd; px += 1) {
            const t = (px - lx) / (rx - lx);
            const pi = (y * SPRITE_W + px) * 4;
            src[pi] = Math.round(lerp(src[li], src[ri], t));
            src[pi + 1] = Math.round(lerp(src[li + 1], src[ri + 1], t));
            src[pi + 2] = Math.round(lerp(src[li + 2], src[ri + 2], t));
            src[pi + 3] = Math.round(lerp(src[li + 3], src[ri + 3], t));
          }
        } else {
          for (let px = spanStart; px <= spanEnd; px += 1) {
            src[(y * SPRITE_W + px) * 4 + 3] = 0;
          }
        }
      }
    }

    tCtx.putImageData(imgData, 0, 0);
    lCtx.putImageData(lData, 0, 0);
    rCtx.putImageData(rData, 0, 0);

    return { leftTail: leftCanvas, rightTail: rightCanvas };
  }

  function buildArticulatedLayers(sourceImg) {
    // 1. Lower Base (y = 330..520, top 14px feathered)
    const lowerBase = makeOffscreen(SPRITE_W, SPRITE_H);
    const lbCtx = lowerBase.getContext('2d');
    lbCtx.drawImage(sourceImg, 0, 330, SPRITE_W, SPRITE_H - 330, 0, 330, SPRITE_W, SPRITE_H - 330);
    applyVerticalFeather(lbCtx, 0, 330, 344, SPRITE_W, false);

    // 2. Upper Torso + Scarf Collar (polygon-erased arms, head erased above collar, bottom feathered)
    const upperTorso = makeOffscreen(SPRITE_W, SPRITE_H);
    const utCtx = upperTorso.getContext('2d');
    utCtx.save();
    clipHeadCurve(utCtx, false);
    utCtx.clip();
    utCtx.drawImage(sourceImg, 0, 0);
    utCtx.restore();
    utCtx.clearRect(0, 0, SPRITE_W, 170);
    utCtx.clearRect(0, 346, SPRITE_W, SPRITE_H - 346);

    utCtx.save();
    utCtx.globalCompositeOperation = 'destination-out';
    clipLeftArmPolygon(utCtx);
    utCtx.fill();
    clipRightArmPolygon(utCtx);
    utCtx.fill();
    utCtx.restore();

    applyVerticalFeather(utCtx, 0, 332, 346, SPRITE_W, true);

    const scarfTails = extractScarfTails(upperTorso);

    // 3. Head + Hat (above scarf collar curve, plus shaded chin cap behind collar)
    const head = makeOffscreen(SPRITE_W, SPRITE_H);
    const hCtx = head.getContext('2d');
    hCtx.save();
    const chinGrad = hCtx.createRadialGradient(208, 175, 6, 208, 180, 44);
    chinGrad.addColorStop(0, '#eef2f7');
    chinGrad.addColorStop(0.7, '#d8e0ec');
    chinGrad.addColorStop(1, 'rgba(216, 224, 236, 0)');
    hCtx.fillStyle = chinGrad;
    hCtx.beginPath();
    hCtx.ellipse(208, 178, 42, 16, 0, 0, Math.PI * 2);
    hCtx.fill();
    hCtx.restore();

    hCtx.save();
    clipHeadCurve(hCtx, true);
    hCtx.clip();
    hCtx.drawImage(sourceImg, 0, 0);
    hCtx.restore();

    // 4. Left Twig Arm (exact polygon + embedded inward socket)
    const leftArm = makeOffscreen(SPRITE_W, SPRITE_H);
    const laCtx = leftArm.getContext('2d');
    laCtx.save();
    laCtx.strokeStyle = '#7e654d';
    laCtx.lineWidth = 10.5;
    laCtx.lineCap = 'round';
    laCtx.beginPath();
    laCtx.moveTo(124, 249);
    laCtx.lineTo(144, 244);
    laCtx.stroke();
    laCtx.strokeStyle = '#9c8064';
    laCtx.lineWidth = 4;
    laCtx.beginPath();
    laCtx.moveTo(124, 246.5);
    laCtx.lineTo(143, 242);
    laCtx.stroke();
    laCtx.restore();

    laCtx.save();
    clipLeftArmPolygon(laCtx);
    laCtx.clip();
    laCtx.drawImage(sourceImg, 0, 0);
    laCtx.restore();

    // 5. Right Twig Arm (exact polygon + embedded inward socket)
    const rightArm = makeOffscreen(SPRITE_W, SPRITE_H);
    const raCtx = rightArm.getContext('2d');
    raCtx.save();
    raCtx.strokeStyle = '#7e654d';
    raCtx.lineWidth = 10.5;
    raCtx.lineCap = 'round';
    raCtx.beginPath();
    raCtx.moveTo(296, 232);
    raCtx.lineTo(276, 241);
    raCtx.stroke();
    raCtx.strokeStyle = '#9c8064';
    raCtx.lineWidth = 4;
    raCtx.beginPath();
    raCtx.moveTo(296, 229.5);
    raCtx.lineTo(277, 238.5);
    raCtx.stroke();
    raCtx.restore();

    raCtx.save();
    clipRightArmPolygon(raCtx);
    raCtx.clip();
    raCtx.drawImage(sourceImg, 0, 0);
    raCtx.restore();

    return {
      lowerBase,
      upperTorso,
      head,
      leftArm,
      rightArm,
      leftTail: scarfTails ? scarfTails.leftTail : null,
      rightTail: scarfTails ? scarfTails.rightTail : null,
    };
  }

  /**
   * Pre-render 5 visually distinct crystalline vector snowflake stamps once.
   */
  function buildSnowflakeStamps() {
    const stamps = {};

    // 1. crystalDot: crisp 4-point faceted frost star/diamond
    {
      const s = 24;
      const c = makeOffscreen(s, s);
      const ctx = c.getContext('2d');
      const cx = s * 0.5;
      ctx.translate(cx, cx);
      ctx.fillStyle = 'rgba(238, 248, 255, 0.96)';
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const r = i % 2 === 0 ? 8.5 : 2.3;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(184, 228, 255, 0.75)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      stamps.crystalDot = c;
    }

    // 2. sixPoint: classic sharp 6-point snowflake with forked V-tips
    {
      const s = 36;
      const c = makeOffscreen(s, s);
      const ctx = c.getContext('2d');
      const cx = s * 0.5;
      ctx.translate(cx, cx);
      ctx.strokeStyle = 'rgba(242, 250, 255, 0.96)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.65;
      for (let i = 0; i < 6; i += 1) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -14.5);
        ctx.moveTo(0, -9.8);
        ctx.lineTo(-3.6, -13.2);
        ctx.moveTo(0, -9.8);
        ctx.lineTo(3.6, -13.2);
        ctx.stroke();
        ctx.restore();
      }
      stamps.sixPoint = c;
    }

    // 3. dendrite: intricate 6-branched frost dendrite with dual side-branches & hex center
    {
      const s = 48;
      const c = makeOffscreen(s, s);
      const ctx = c.getContext('2d');
      const cx = s * 0.5;
      ctx.translate(cx, cx);
      ctx.strokeStyle = 'rgba(235, 247, 255, 0.95)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i += 1) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(0, -20);
        ctx.moveTo(0, -8.5);
        ctx.lineTo(-4.8, -12.8);
        ctx.moveTo(0, -8.5);
        ctx.lineTo(4.8, -12.8);
        ctx.moveTo(0, -14.2);
        ctx.lineTo(-3.6, -17.8);
        ctx.moveTo(0, -14.2);
        ctx.lineTo(3.6, -17.8);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * 3.5;
        const py = Math.sin(a) * 3.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      stamps.dendrite = c;
    }

    // 4. decorative: larger ornate geometric snowflake with inner hex filigree & feathered tips
    {
      const s = 64;
      const c = makeOffscreen(s, s);
      const ctx = c.getContext('2d');
      const cx = s * 0.5;
      ctx.translate(cx, cx);
      ctx.strokeStyle = 'rgba(245, 251, 255, 0.94)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.65;
      for (let i = 0; i < 6; i += 1) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -27.5);
        ctx.moveTo(0, -11);
        ctx.lineTo(-5.5, -16);
        ctx.moveTo(0, -11);
        ctx.lineTo(5.5, -16);
        ctx.moveTo(0, -18.5);
        ctx.lineTo(-6.2, -23.5);
        ctx.moveTo(0, -18.5);
        ctx.lineTo(6.2, -23.5);
        ctx.moveTo(0, -23.5);
        ctx.lineTo(-2.8, -26.5);
        ctx.moveTo(0, -23.5);
        ctx.lineTo(2.8, -26.5);
        ctx.stroke();
        ctx.restore();
      }
      // Inner hexagonal filigree ring
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * 8.2;
        const py = Math.sin(a) * 8.2;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      stamps.decorative = c;
    }

    // 5. glowing: delicate 6-point frost crystal wrapped in soft icy-blue / pale-gold halo
    {
      const s = 56;
      const c = makeOffscreen(s, s);
      const ctx = c.getContext('2d');
      const cx = s * 0.5;
      ctx.translate(cx, cx);
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      g.addColorStop(0, 'rgba(255, 250, 224, 0.72)');
      g.addColorStop(0.42, 'rgba(184, 228, 255, 0.34)');
      g.addColorStop(1, 'rgba(184, 228, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 252, 240, 0.96)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i += 1) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -15);
        ctx.moveTo(0, -9);
        ctx.lineTo(-4, -13);
        ctx.moveTo(0, -9);
        ctx.lineTo(4, -13);
        ctx.stroke();
        ctx.restore();
      }
      stamps.glowing = c;
    }

    return stamps;
  }

  function init(options) {
    const opts = options || {};
    const triggerEl = opts.triggerEl;
    const imgEl = opts.imgEl;
    const rigCanvas = opts.rigCanvas;
    const fxCanvas = opts.fxCanvas;
    const treeWrapEl = opts.treeWrapEl;
    const reducedMotion = Boolean(opts.reducedMotion);
    const isBusyFn = typeof opts.isBusy === 'function' ? opts.isBusy : () => false;
    const onInteract = typeof opts.onInteract === 'function' ? opts.onInteract : () => {};
    const onPackSound = typeof opts.onPackSound === 'function' ? opts.onPackSound : () => {};
    const onThrowSound = typeof opts.onThrowSound === 'function' ? opts.onThrowSound : () => {};
    const onBurst = typeof opts.onBurst === 'function' ? opts.onBurst : () => {};
    const onFireworkTwinkle = typeof opts.onFireworkTwinkle === 'function' ? opts.onFireworkTwinkle : () => {};

    if (!triggerEl || !rigCanvas || !fxCanvas) {
      return {
        trigger: () => false,
        startGazeCycle: (cfg) => {
          if (cfg && typeof cfg.onComplete === 'function') cfg.onComplete();
        },
        requestEarlyGazeExit: () => {},
        setGazing: () => {},
        isGazing: () => false,
        getGazePhase: () => GAZE_PHASES.IDLE,
        relayout: () => {},
        destroy: () => {},
        getState: () => STATES.IDLE,
        getPhase: () => PHASES.IDLE,
        getFxMetrics: () => ({
          burstCount: 0,
          fireworkCount: 0,
          snowflakeCount: 0,
          snowflakeTypesSeen: [],
          viewportCovered: null,
        }),
        isBusy: () => false,
      };
    }

    const rigCtx = rigCanvas.getContext('2d');
    const fxCtx = fxCanvas.getContext('2d');
    const stamps = buildSnowflakeStamps();

    let layers = null;
    let destroyed = false;
    let state = STATES.IDLE;
    let phase = PHASES.IDLE;
    let hovered = false;
    let rafId = 0;
    let lastTs = 0;

    let rigW = 190;
    let rigH = 190;
    let rigDpr = 1;
    let fxW = 1280;
    let fxH = 720;
    let fxDpr = 1;

    // Character sequence state
    let seqElapsedMs = 0;
    let cooldownRemainingMs = 0;
    let packSfxFired = false;
    let throwSfxFired = false;
    let centralBurstFired = false;
    let snowfallTriggeredForRun = false;
    let secondaryBursts = [];
    let snowmanOnLeft = true;
    let arcPoints = null;
    let trailAccMs = 0;

    // Idle state
    let idleClock = 0;
    let idleBlend = 1;
    let nextBlinkIn = 4.2;
    let blinkTimer = 0;
    let nextTiltIn = 6.5;
    let tiltTimer = 0;
    let tiltDir = 1;

    // Star Gazing Mode state (synchronized JS story timeline)
    let gazingMode = false;
    let gazePhase = GAZE_PHASES.IDLE;
    let gazeSubPhase = 'idle';
    let gazeSubElapsed = 0;
    let gazeTravelElapsed = 0;
    let gazeTravelT = 0;
    let gazeExitStartT = 0;
    let gazeActiveExitDur = GAZE_TIMING.exitWalkDur;
    let gazeHopSpeed = 0;
    let gazeBlend = 0;
    let gazeHopClock = 0;
    let gazeHoldUntilExit = true;
    let gazeExitDelayRemaining = 0;
    let gazeCompleteCb = null;

    // Rig local particles
    const hoverSparks = [];
    let hoverSpawnAcc = 0;
    const collectSparks = [];
    let collectSpawnAcc = 0;
    let reducedHaloAlpha = 0;

    // Full-screen viewport FX state
    const fxParticles = [];
    const fxFlashes = [];
    const fxRings = [];

    // Independent extended snowfall state
    let snowfallActive = false;
    let snowfallElapsedMs = 0;
    let snowfallSpawnAcc = 0;
    const snowflakes = [];

    // Metrics for verification
    let metricBursts = 0;
    let metricFireworks = 0;
    let metricPeakSnowflakes = 0;
    const metricTypesSeen = new Set();
    let metricBounds = null;

    const desktopHoverMql =
      typeof global.matchMedia === 'function'
        ? global.matchMedia('(hover: hover) and (pointer: fine)')
        : null;

    function isDesktopHover() {
      return Boolean(desktopHoverMql && desktopHoverMql.matches);
    }

    function recordViewportPoint(x, y) {
      if (fxW <= 0 || fxH <= 0) return;
      const nx = clamp(x / fxW, 0, 1);
      const ny = clamp(y / fxH, 0, 1);
      if (!metricBounds) {
        metricBounds = { minNx: nx, maxNx: nx, minNy: ny, maxNy: ny };
      } else {
        metricBounds.minNx = Math.min(metricBounds.minNx, nx);
        metricBounds.maxNx = Math.max(metricBounds.maxNx, nx);
        metricBounds.minNy = Math.min(metricBounds.minNy, ny);
        metricBounds.maxNy = Math.max(metricBounds.maxNy, ny);
      }
    }

    function relayout() {
      if (destroyed) return;
      rigDpr = Math.min(2, global.devicePixelRatio || 1);
      const rRect = rigCanvas.getBoundingClientRect();
      if (rRect.width > 0 && rRect.height > 0) {
        rigW = rRect.width;
        rigH = rRect.height;
      }
      const targetRW = Math.max(1, Math.round(rigW * rigDpr));
      const targetRH = Math.max(1, Math.round(rigH * rigDpr));
      if (rigCanvas.width !== targetRW || rigCanvas.height !== targetRH) {
        rigCanvas.width = targetRW;
        rigCanvas.height = targetRH;
      }

      fxDpr = Math.min(2, global.devicePixelRatio || 1);
      const fRect = fxCanvas.getBoundingClientRect();
      if (fRect.width > 0 && fRect.height > 0) {
        fxW = fRect.width;
        fxH = fRect.height;
      } else {
        fxW = global.innerWidth || 1280;
        fxH = global.innerHeight || 720;
      }
      const targetFW = Math.max(1, Math.round(fxW * fxDpr));
      const targetFH = Math.max(1, Math.round(fxH * fxDpr));
      if (fxCanvas.width !== targetFW || fxCanvas.height !== targetFH) {
        fxCanvas.width = targetFW;
        fxCanvas.height = targetFH;
      }
      if (gazePhase !== GAZE_PHASES.IDLE) {
        applyGazeTransform();
      }
    }

    function computeGazeOffset() {
      const tr = treeWrapEl ? treeWrapEl.getBoundingClientRect() : null;
      const vw = global.innerWidth || 1280;
      const vh = global.innerHeight || 720;
      const treeH = tr && tr.height > 40 ? tr.height : Math.min(vh * 0.7, 710);
      if (vw <= 768) {
        return { dx: -vw * 0.10, dy: vh * 0.022 };
      }
      return { dx: treeH * 0.30, dy: treeH * 0.025 };
    }

    function applyGazeTransform() {
      if (gazePhase === GAZE_PHASES.IDLE && gazeTravelT <= 0.0005) {
        triggerEl.style.transform = '';
        return;
      }
      const off = computeGazeOffset();
      const x = off.dx * gazeTravelT;
      const y = off.dy * gazeTravelT;
      triggerEl.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }

    function computeTrajectory() {
      const sr = triggerEl.getBoundingClientRect();
      const fxRect = fxCanvas.getBoundingClientRect();
      const offX = fxRect.width > 0 ? fxRect.left : 0;
      const offY = fxRect.height > 0 ? fxRect.top : 0;

      const startX = (sr.left + sr.width * (snowmanOnLeft ? 0.56 : 0.44)) - offX;
      const startY = (sr.top + sr.height * 0.42) - offY;

      const endX = fxW * 0.50;
      const endY = fxH * 0.24;

      const arcLift = Math.min(150, Math.max(70, fxH * 0.17));
      const ctrlX = (startX + endX) * 0.5;
      const ctrlY = Math.min(startY, endY) - arcLift;

      return { startX, startY, ctrlX, ctrlY, endX, endY };
    }

    function evalBezier(pts, t) {
      const u = clamp(t, 0, 1);
      const inv = 1 - u;
      return {
        x: inv * inv * pts.startX + 2 * inv * u * pts.ctrlX + u * u * pts.endX,
        y: inv * inv * pts.startY + 2 * inv * u * pts.ctrlY + u * u * pts.endY,
      };
    }

    function pushFxParticle(p) {
      if (fxParticles.length >= MAX_FX_PARTICLES) {
        fxParticles.shift();
      }
      fxParticles.push(p);
    }

    function spawnCentralBurst(x, y) {
      metricBursts += 1;
      recordViewportPoint(x, y);

      const minDim = Math.min(fxW, fxH);
      fxFlashes.push({
        x,
        y,
        r: 12,
        maxR: minDim * 0.17,
        alpha: 0.48,
        rgbCore: '255, 252, 240',
        rgbMid: '184, 228, 255',
        life: 0,
        maxLife: 0.62,
      });

      fxRings.push({
        x,
        y,
        r: 12,
        maxR: Math.min(135, minDim * 0.22),
        alpha: 0.42,
        life: 0,
        maxLife: 0.72,
      });

      // 24 radial icy white & blue light sparks with soft streaks
      for (let i = 0; i < 24; i += 1) {
        const angle = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
        const speed = 110 + Math.random() * 145;
        pushFxParticle({
          kind: 'spark',
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 1.8 + Math.random() * 1.9,
          rgb: SPARK_PALETTE[i % 3],
          alpha: 0.96,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35,
          gravity: 55,
          drag: 0.94,
          canBranch: i % 5 === 0,
          branched: false,
        });
      }

      // 14 crystalline snowflake fragments bursting radially
      for (let i = 0; i < 14; i += 1) {
        const angle = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = 68 + Math.random() * 105;
        const type = i % 2 === 0 ? 'sixPoint' : 'dendrite';
        metricTypesSeen.add(type);
        pushFxParticle({
          kind: 'flakeBurst',
          stampType: type,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 10,
          r: 5.5 + Math.random() * 4.5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 2.6,
          life: 0,
          maxLife: 0.95 + Math.random() * 0.45,
          gravity: 48,
          drag: 0.945,
        });
      }

      // Layer C: Atmospheric sparkles across entire viewport + subtle falling light trails
      for (let i = 0; i < 28; i += 1) {
        pushFxParticle({
          kind: 'ambientStar',
          x: fxW * (0.05 + Math.random() * 0.90),
          y: fxH * (0.08 + Math.random() * 0.77),
          vx: (Math.random() - 0.5) * 18,
          vy: -(8 + Math.random() * 16),
          r: 1.6 + Math.random() * 2.0,
          rgb: i % 2 === 0 ? SPARK_PALETTE[3] : SPARK_PALETTE[0],
          rot: Math.random() * 0.8,
          vRot: (Math.random() - 0.5) * 0.9,
          life: 0,
          maxLife: 1.4 + Math.random() * 1.1,
          gravity: 0,
          drag: 0.985,
          twinklePhase: Math.random() * Math.PI * 2,
        });
      }

      for (let i = 0; i < 5; i += 1) {
        const lx = fxW * (0.12 + i * 0.19 + (Math.random() - 0.5) * 0.06);
        const ly = fxH * (0.08 + Math.random() * 0.24);
        pushFxParticle({
          kind: 'lightTrail',
          x: lx,
          y: ly,
          prevX: lx,
          prevY: ly,
          vx: (Math.random() - 0.5) * 28,
          vy: 58 + Math.random() * 42,
          r: 2.0,
          rgb: i % 2 === 0 ? SPARK_PALETTE[4] : SPARK_PALETTE[1],
          life: 0,
          maxLife: 1.0 + Math.random() * 0.45,
          gravity: 22,
          drag: 0.985,
        });
      }
    }

    function spawnSecondaryFirework(def, index) {
      metricFireworks += 1;
      const jitterX = (Math.random() - 0.5) * 0.05;
      const jitterY = (Math.random() - 0.5) * 0.04;
      const x = fxW * clamp(def.nx + jitterX, 0.08, 0.92);
      const y = fxH * clamp(def.ny + jitterY, 0.08, 0.56);
      recordViewportPoint(x, y);

      const scale = def.size * clamp(Math.min(fxW, fxH) / 760, 0.72, 1.25);

      fxFlashes.push({
        x,
        y,
        r: 8,
        maxR: (68 + Math.random() * 34) * scale,
        alpha: 0.30 + Math.random() * 0.08,
        rgbCore: index % 2 === 0 ? '255, 246, 212' : '240, 250, 255',
        rgbMid: index % 2 === 0 ? '244, 210, 132' : '184, 228, 255',
        life: 0,
        maxLife: 0.55,
      });

      const sparkCount = 16 + (index % 3) * 3;
      for (let i = 0; i < sparkCount; i += 1) {
        const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const speed = (75 + Math.random() * 115) * scale;
        const palIdx = (index + i) % SPARK_PALETTE.length;
        pushFxParticle({
          kind: 'spark',
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: (1.6 + Math.random() * 1.7) * clamp(scale, 0.85, 1.15),
          rgb: SPARK_PALETTE[palIdx],
          alpha: 0.92,
          life: 0,
          maxLife: 0.62 + Math.random() * 0.36,
          gravity: 48,
          drag: 0.94,
          canBranch: i % 4 === 0,
          branched: false,
        });
      }

      const flakeCount = 5 + (index % 4);
      for (let i = 0; i < flakeCount; i += 1) {
        const angle = (i / flakeCount) * Math.PI * 2 + Math.random() * 0.4;
        const speed = (52 + Math.random() * 78) * scale;
        const type = SNOWFLAKE_TYPES[1 + ((index + i) % 4)]; // sixPoint..glowing
        metricTypesSeen.add(type);
        pushFxParticle({
          kind: 'flakeBurst',
          stampType: type,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 8,
          r: (5.0 + Math.random() * 4.5) * clamp(scale, 0.85, 1.15),
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 2.4,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.42,
          gravity: 42,
          drag: 0.945,
        });
      }

      if (def.twinkle) {
        const pan = clamp((x / Math.max(1, fxW) - 0.5) * 1.1, -0.55, 0.55);
        onFireworkTwinkle(pan, index);
      }
    }

    function spawnSnowflake(initialUpperBand) {
      const isMobile = fxW <= 768;
      const cap = isMobile ? 52 : 90;
      if (snowflakes.length >= cap) return;

      const depth = Math.floor(Math.random() * 3); // 0 far, 1 mid, 2 near
      let type;
      let r;
      let fallSpeed;
      let baseAlpha;

      if (depth === 0) {
        type = Math.random() < 0.72 ? 'crystalDot' : 'sixPoint';
        r = 2.4 + Math.random() * 2.4;
        fallSpeed = 32 + Math.random() * 18;
        baseAlpha = 0.52 + Math.random() * 0.24;
      } else if (depth === 1) {
        const rPick = Math.random();
        type = rPick < 0.42 ? 'sixPoint' : rPick < 0.82 ? 'dendrite' : 'glowing';
        r = 5.4 + Math.random() * 4.6;
        fallSpeed = 52 + Math.random() * 26;
        baseAlpha = 0.68 + Math.random() * 0.24;
      } else {
        const rPick = Math.random();
        type = rPick < 0.45 ? 'dendrite' : rPick < 0.80 ? 'decorative' : 'glowing';
        r = 9.5 + Math.random() * 5.8;
        fallSpeed = 76 + Math.random() * 32;
        baseAlpha = 0.78 + Math.random() * 0.20;
      }

      metricTypesSeen.add(type);

      snowflakes.push({
        type,
        x: Math.random() * fxW,
        y: initialUpperBand ? Math.random() * fxH * 0.38 : -16 - Math.random() * 22,
        r,
        vy: fallSpeed,
        windAmp: 8 + depth * 6 + Math.random() * 10,
        windFreq: 0.75 + Math.random() * 0.85,
        windPhase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * (0.45 + depth * 0.25),
        alpha: 0,
        targetAlpha: baseAlpha,
        life: 0,
        maxLife: 4.8 + Math.random() * 3.4,
      });

      if (snowflakes.length > metricPeakSnowflakes) {
        metricPeakSnowflakes = snowflakes.length;
      }
    }

    function beginExtendedSnowfall() {
      snowfallActive = true;
      snowfallElapsedMs = 0;
      snowfallSpawnAcc = 0;
      // Ensure every snowflake design is represented right away as fireworks dissolve
      for (let i = 0; i < 18; i += 1) {
        spawnSnowflake(true);
      }
    }

    function spawnReducedBurst(x, y) {
      metricBursts += 1;
      recordViewportPoint(x, y);
      fxFlashes.push({
        x,
        y,
        r: 12,
        maxR: Math.min(fxW, fxH) * 0.14,
        alpha: 0.34,
        rgbCore: '255, 250, 232',
        rgbMid: '184, 228, 255',
        life: 0,
        maxLife: 0.85,
      });
      for (let i = 0; i < 12; i += 1) {
        const type = SNOWFLAKE_TYPES[i % SNOWFLAKE_TYPES.length];
        metricTypesSeen.add(type);
        snowflakes.push({
          type,
          x: fxW * (0.14 + (i / 11) * 0.72),
          y: fxH * (0.14 + (i % 3) * 0.16),
          r: 5 + (i % 4) * 2.2,
          vy: 14,
          windAmp: 0,
          windFreq: 0,
          windPhase: 0,
          rot: 0,
          vRot: 0,
          alpha: 0,
          targetAlpha: 0.72,
          life: 0,
          maxLife: 1.6,
        });
      }
      if (snowflakes.length > metricPeakSnowflakes) {
        metricPeakSnowflakes = snowflakes.length;
      }
    }

    function evaluatePose() {
      const pose = {
        bodyY: 0,
        scaleX: 1,
        scaleY: 1,
        torsoRot: 0,
        headRot: 0,
        leftArmRot: 0,
        rightArmRot: 0,
        armGather: 0,
        leftTailRot: 0,
        rightTailRot: 0,
        blink: 0,
        happyBlink: false,
        snowballRadius: 0,
        snowballSqueeze: 0,
        snowballGlow: 0,
      };

      const bendSign = snowmanOnLeft ? 1 : -1;

      if (idleBlend > 0.001 && !reducedMotion) {
        const b = idleBlend;
        const breath = Math.sin(idleClock * 1.35);
        pose.scaleY += breath * 0.0065 * b;
        pose.scaleX -= breath * 0.004 * b;
        pose.torsoRot += Math.sin(idleClock * 0.72) * 0.65 * DEG * b;
        pose.leftTailRot += Math.sin(idleClock * 1.65) * 1.8 * DEG * b;
        pose.rightTailRot += Math.sin(idleClock * 1.65 + 1.1) * 1.8 * DEG * b;

        if (tiltTimer > 0) {
          const u = 1 - tiltTimer / 2.2;
          pose.headRot += Math.sin(Math.PI * u) * 2.6 * DEG * tiltDir * b;
        }
        if (blinkTimer > 0) {
          const u = 1 - blinkTimer / 0.14;
          pose.blink = Math.max(pose.blink, Math.sin(Math.PI * u));
        }
      }

      if ((gazeBlend > 0.001 || gazeHopSpeed > 0.005) && state === STATES.IDLE) {
        const g = gazeBlend;
        const gazeDir = snowmanOnLeft ? 1 : -1;
        if (gazeHopSpeed > 0.005 && !reducedMotion) {
          pose.bodyY -= Math.abs(Math.sin(gazeHopClock * Math.PI * 3.0)) * 7.5 * gazeHopSpeed;
        }
        pose.headRot = lerp(pose.headRot, 11.0 * DEG * gazeDir, g);
        pose.torsoRot -= 2.0 * DEG * gazeDir * g;
        pose.leftArmRot += 13 * DEG * g;
        pose.rightArmRot -= 13 * DEG * g;
        if (pose.blink > 0.05) {
          pose.happyBlink = true;
        }
      }

      if (state !== STATES.PLAYING || reducedMotion) {
        return pose;
      }

      const t = seqElapsedMs;

      if (t < T_CREATE_END) {
        // Phase 1: Snowball creation (0 - 1200ms)
        if (t < T_ANTICIPATION_END) {
          const u = t / T_ANTICIPATION_END;
          const bounce = Math.sin(Math.PI * u);
          pose.bodyY = -9 * bounce;
          pose.scaleY = 1 - 0.04 * Math.sin(Math.PI * clamp(u * 2.1, 0, 1)) + 0.03 * bounce;
          pose.scaleX = 1 + (1 - pose.scaleY) * 0.7;
          pose.headRot = 5.0 * DEG * bendSign * Math.sin(Math.PI * easeOutBack(u));
          pose.leftArmRot = 18 * DEG * bounce;
          pose.rightArmRot = -18 * DEG * bounce;
          if (t >= 80 && t <= 210) {
            pose.blink = Math.sin(Math.PI * ((t - 80) / 130));
            pose.happyBlink = true;
          }
        } else {
          const u = (t - T_ANTICIPATION_END) / (T_CREATE_END - T_ANTICIPATION_END);
          const crouchIn = easeInOutCubic(clamp(u / 0.35, 0, 1));
          const gather = easeInOutCubic(clamp((u - 0.05) / 0.42, 0, 1));
          const pat = u > 0.25 ? Math.sin((u - 0.25) * Math.PI * 4) * 0.08 : 0;

          pose.bodyY = 4 * crouchIn;
          pose.scaleY = lerp(1, 0.96, crouchIn);
          pose.scaleX = lerp(1, 1.03, crouchIn);
          pose.torsoRot = 5.8 * DEG * bendSign * crouchIn;
          pose.headRot = -3.8 * DEG * bendSign * crouchIn;
          pose.armGather = gather;
          pose.leftArmRot = (-22 + pat * 22) * DEG * gather;
          pose.rightArmRot = (22 - pat * 22) * DEG * gather;
          pose.leftTailRot = 4.5 * DEG * bendSign * crouchIn;
          pose.rightTailRot = 3.5 * DEG * bendSign * crouchIn;

          const ballGrow = easeOutCubic(clamp((t - 460) / 680, 0, 1));
          pose.snowballRadius = 17.0 * ballGrow;
          pose.snowballSqueeze = Math.abs(pat) * 1.25;
          pose.snowballGlow = ballGrow;
        }
      } else if (t < T_LAUNCH_END) {
        // Phase 2: Snowball launch (1200 - 1900ms)
        const u = (t - T_CREATE_END) / (T_LAUNCH_END - T_CREATE_END);
        const throwSwing = easeOutBack(clamp(u / 0.30, 0, 1));
        const relax = easeInOutCubic(clamp((u - 0.34) / 0.66, 0, 1));
        const swingStrength = throwSwing * (1 - relax * 0.55);

        pose.bodyY = -6 * Math.sin(Math.PI * clamp(u / 0.45, 0, 1));
        pose.scaleY = lerp(0.96, 1.04, clamp(u / 0.25, 0, 1));
        pose.scaleY = lerp(pose.scaleY, 1, relax);
        pose.scaleX = 1 - (pose.scaleY - 1) * 0.65;

        pose.torsoRot = lerp(5.8 * bendSign, -5.2 * bendSign, throwSwing) * DEG * (1 - relax * 0.45);
        pose.headRot = lerp(-3.8 * bendSign, 5.2 * bendSign, throwSwing) * DEG * (1 - relax * 0.35);
        pose.armGather = 1 - easeOutCubic(clamp(u / 0.24, 0, 1));
        pose.leftArmRot = lerp(-22, 32, swingStrength) * DEG;
        pose.rightArmRot = lerp(22, -32, swingStrength) * DEG;

        const whip = Math.sin(clamp(u / 0.55, 0, 1) * Math.PI) * (1 - relax * 0.4);
        pose.leftTailRot = -10 * DEG * bendSign * whip;
        pose.rightTailRot = -8 * DEG * bendSign * whip;

        if (t < T_LAUNCH_RELEASE) {
          const pre = (t - T_CREATE_END) / (T_LAUNCH_RELEASE - T_CREATE_END);
          pose.snowballRadius = 17.0 * (1 - pre * 0.14);
          pose.snowballGlow = 1;
        }
      } else if (t < T_FIREWORKS_END) {
        // Phase 3: Watching full-screen fireworks (1900 - 2800ms)
        const u = (t - T_LAUNCH_END) / (T_FIREWORKS_END - T_LAUNCH_END);
        const settle = easeInOutCubic(u);
        pose.torsoRot = lerp(-2.8 * bendSign, 0, settle) * DEG;
        pose.headRot = lerp(3.4 * bendSign, 2.2 * bendSign, settle) * DEG;
        pose.leftArmRot = lerp(15, 11, settle) * DEG;
        pose.rightArmRot = lerp(-16, -12, settle) * DEG;
        pose.leftTailRot = -3.2 * DEG * bendSign * (1 - settle);
        pose.rightTailRot = -2.6 * DEG * bendSign * (1 - settle);
      } else {
        // Recovery (2800 - 3300ms) -> exact neutral pose
        const u = clamp((t - T_FIREWORKS_END) / (T_RECOVERY_END - T_FIREWORKS_END), 0, 1);
        const cheer = Math.sin(Math.PI * clamp(u / 0.72, 0, 1));
        const endEase = 1 - easeInOutCubic(clamp((u - 0.52) / 0.48, 0, 1));

        pose.bodyY = -10 * Math.sin(Math.PI * clamp(u / 0.65, 0, 1)) * endEase;
        pose.scaleY = 1 + 0.028 * cheer * endEase;
        pose.scaleX = 1 - (pose.scaleY - 1) * 0.6;
        pose.headRot = 2.2 * DEG * bendSign * endEase;
        pose.leftArmRot = 24 * DEG * cheer * endEase;
        pose.rightArmRot = -24 * DEG * cheer * endEase;
        pose.leftTailRot = -2.8 * DEG * cheer * bendSign * endEase;
        pose.rightTailRot = 2.0 * DEG * cheer * bendSign * endEase;

        if (t >= 2850 && t <= 3010) {
          pose.blink = Math.sin(Math.PI * ((t - 2850) / 160));
          pose.happyBlink = true;
        }
      }

      return pose;
    }

    // Arms stay strictly positive scaleX and tucked behind upperTorso (zero detachment/inversion)
    function drawArmLayer(ctx, img, pivotX, pivotY, rotRad, gather) {
      const scaleX = lerp(1, 0.80, gather);
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(rotRad);
      ctx.scale(scaleX, 1);
      ctx.translate(-pivotX, -pivotY);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    }

    function drawSnowball(ctx, x, y, r, glowAlpha, squeeze) {
      if (r <= 0.4) return;
      ctx.save();
      const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.4);
      g.addColorStop(0, `rgba(255, 255, 255, ${(0.78 * glowAlpha).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(188, 228, 255, ${(0.46 * glowAlpha).toFixed(3)})`);
      g.addColorStop(1, 'rgba(175, 222, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(x, y);
      ctx.scale(1 - squeeze, 1 + squeeze * 0.8);
      const ballGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.1, 0, 0, r);
      ballGrad.addColorStop(0, '#ffffff');
      ballGrad.addColorStop(0.62, '#eef7ff');
      ballGrad.addColorStop(1, '#c9dff3');
      ctx.fillStyle = ballGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawRig() {
      if (!rigCtx || !layers) return;
      rigCtx.save();
      rigCtx.setTransform(rigDpr, 0, 0, rigDpr, 0, 0);
      rigCtx.clearRect(0, 0, rigW, rigH);

      const ox = rigW * RIG_LEFT_RATIO;
      const oy = rigH * RIG_TOP_RATIO;
      const boxW = rigW * RIG_INNER_W_RATIO;
      const boxH = rigH * RIG_INNER_H_RATIO;
      const s = Math.min(boxW / SPRITE_W, boxH / SPRITE_H);
      const fitW = SPRITE_W * s;
      const fitH = SPRITE_H * s;
      const fitX = ox + (boxW - fitW) * 0.5;
      const fitY = oy + (boxH - fitH) * 0.5;

      rigCtx.translate(fitX, fitY);
      rigCtx.scale(s, s);

      const pose = evaluatePose();

      if (reducedHaloAlpha > 0.01) {
        const hg = rigCtx.createRadialGradient(210, 265, 20, 210, 265, 195);
        hg.addColorStop(0, `rgba(222, 242, 255, ${(0.36 * reducedHaloAlpha).toFixed(3)})`);
        hg.addColorStop(0.55, `rgba(231, 189, 115, ${(0.18 * reducedHaloAlpha).toFixed(3)})`);
        hg.addColorStop(1, 'rgba(222, 242, 255, 0)');
        rigCtx.fillStyle = hg;
        rigCtx.beginPath();
        rigCtx.arc(210, 265, 195, 0, Math.PI * 2);
        rigCtx.fill();
      }

      // Whole-body bounce / squash anchored at ground base (210, 502)
      rigCtx.save();
      rigCtx.translate(210, 502 + pose.bodyY);
      rigCtx.scale(pose.scaleX, pose.scaleY);
      rigCtx.translate(-210, -502);

      // 1. Lower Snowball Base
      rigCtx.drawImage(layers.lowerBase, 0, 0);

      // 2. Upper Torso + Head + Arms + Scarf Tails pivoting at waist (210, 338)
      rigCtx.save();
      rigCtx.translate(210, 338);
      rigCtx.rotate(pose.torsoRot);
      rigCtx.translate(-210, -338);

      // Both arms tucked seamlessly behind torso at shoulder sockets
      drawArmLayer(rigCtx, layers.leftArm, 125, 250, pose.leftArmRot, pose.armGather);
      drawArmLayer(rigCtx, layers.rightArm, 295, 232, pose.rightArmRot, pose.armGather);

      // Head behind scarf collar pivoting at neck (210, 178)
      rigCtx.save();
      rigCtx.translate(210, 178);
      rigCtx.rotate(pose.headRot);
      rigCtx.translate(-210, -178);
      rigCtx.drawImage(layers.head, 0, 0);

      if (pose.blink > 0.04) {
        const eyes = [
          { cx: 176.5, cy: 115, rx: 8.2, ry: 8.2 },
          { cx: 221.0, cy: 113.5, rx: 8.4, ry: 8.0 },
        ];
        for (let i = 0; i < eyes.length; i += 1) {
          const e = eyes[i];
          rigCtx.save();
          rigCtx.fillStyle = '#e7ecf3';
          rigCtx.beginPath();
          rigCtx.ellipse(e.cx, e.cy, e.rx, e.ry * clamp(pose.blink, 0, 1.05), 0, 0, Math.PI * 2);
          rigCtx.fill();

          if (pose.happyBlink && pose.blink > 0.35) {
            rigCtx.strokeStyle = '#3c434e';
            rigCtx.lineWidth = 2.4;
            rigCtx.lineCap = 'round';
            rigCtx.beginPath();
            rigCtx.arc(e.cx, e.cy + 1.5, 5.4, Math.PI * 1.15, Math.PI * 1.85);
            rigCtx.stroke();
          } else if (pose.blink > 0.55) {
            rigCtx.strokeStyle = '#606875';
            rigCtx.lineWidth = 1.6;
            rigCtx.lineCap = 'round';
            rigCtx.beginPath();
            rigCtx.moveTo(e.cx - 4.8, e.cy + 0.8);
            rigCtx.quadraticCurveTo(e.cx, e.cy + 2.4, e.cx + 4.8, e.cy + 0.8);
            rigCtx.stroke();
          }
          rigCtx.restore();
        }
      }
      rigCtx.restore();

      // Upper torso + collar
      rigCtx.drawImage(layers.upperTorso, 0, 0);

      // Separated scarf tails
      if (layers.leftTail && layers.rightTail) {
        rigCtx.save();
        rigCtx.translate(168, 206);
        rigCtx.rotate(pose.leftTailRot);
        rigCtx.translate(-168, -206);
        rigCtx.drawImage(layers.leftTail, 0, 0);
        rigCtx.restore();

        rigCtx.save();
        rigCtx.translate(216, 206);
        rigCtx.rotate(pose.rightTailRot);
        rigCtx.translate(-216, -206);
        rigCtx.drawImage(layers.rightTail, 0, 0);
        rigCtx.restore();
      }

      // Glowing snowball in front of snowman chest during creation & pre-release
      if (pose.snowballRadius > 0.4) {
        drawSnowball(rigCtx, 210, 252, pose.snowballRadius, pose.snowballGlow, pose.snowballSqueeze);
      }

      for (let i = 0; i < collectSparks.length; i += 1) {
        const p = collectSparks[i];
        const a = Math.sin((p.life / p.maxLife) * Math.PI) * 0.85;
        rigCtx.fillStyle = p.gold
          ? `rgba(255, 240, 194, ${a.toFixed(3)})`
          : `rgba(218, 241, 255, ${a.toFixed(3)})`;
        rigCtx.beginPath();
        rigCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        rigCtx.fill();
      }

      rigCtx.restore(); // waist
      rigCtx.restore(); // base

      for (let i = 0; i < hoverSparks.length; i += 1) {
        const hs = hoverSparks[i];
        const a = Math.sin((hs.life / hs.maxLife) * Math.PI) * 0.72;
        rigCtx.save();
        rigCtx.fillStyle = hs.gold
          ? `rgba(255, 242, 198, ${a.toFixed(3)})`
          : `rgba(220, 242, 255, ${a.toFixed(3)})`;
        rigCtx.beginPath();
        rigCtx.arc(hs.x, hs.y, hs.r, 0, Math.PI * 2);
        rigCtx.fill();
        if (hs.star) {
          rigCtx.strokeStyle = `rgba(255, 252, 240, ${(a * 0.7).toFixed(3)})`;
          rigCtx.lineWidth = 1.2;
          rigCtx.beginPath();
          rigCtx.moveTo(hs.x - hs.r * 2.1, hs.y);
          rigCtx.lineTo(hs.x + hs.r * 2.1, hs.y);
          rigCtx.moveTo(hs.x, hs.y - hs.r * 2.1);
          rigCtx.lineTo(hs.x, hs.y + hs.r * 2.1);
          rigCtx.stroke();
        }
        rigCtx.restore();
      }

      rigCtx.restore();
    }

    function drawFourPointStar(ctx, x, y, r, rot, rgb, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const inner = r * 0.34;
      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const rad = i % 2 === 0 ? r * 1.45 : inner;
        const ang = (i * Math.PI) / 4;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawStamp(ctx, type, x, y, r, rot, alpha) {
      const stamp = stamps[type];
      if (!stamp || alpha <= 0.01) return;
      const size = r * 2.1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(stamp, -size * 0.5, -size * 0.5, size, size);
      ctx.restore();
    }

    function drawFx() {
      if (!fxCtx) return;
      fxCtx.save();
      fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
      fxCtx.clearRect(0, 0, fxW, fxH);

      // Brief, elegant translucent radial flashes (never opaque)
      for (let i = 0; i < fxFlashes.length; i += 1) {
        const fl = fxFlashes[i];
        const u = easeOutCubic(fl.life / fl.maxLife);
        const alpha = fl.alpha * (1 - u);
        const r = lerp(fl.r, fl.maxR, u);
        if (alpha > 0.008) {
          const g = fxCtx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, r);
          g.addColorStop(0, `rgba(${fl.rgbCore}, ${alpha.toFixed(3)})`);
          g.addColorStop(0.42, `rgba(${fl.rgbMid}, ${(alpha * 0.54).toFixed(3)})`);
          g.addColorStop(1, `rgba(${fl.rgbMid}, 0)`);
          fxCtx.fillStyle = g;
          fxCtx.beginPath();
          fxCtx.arc(fl.x, fl.y, r, 0, Math.PI * 2);
          fxCtx.fill();
        }
      }

      // Delicate expanding frost shimmer rings
      for (let i = 0; i < fxRings.length; i += 1) {
        const rg = fxRings[i];
        const u = easeOutCubic(rg.life / rg.maxLife);
        const alpha = rg.alpha * (1 - u);
        const r = lerp(rg.r, rg.maxR, u);
        if (alpha > 0.01) {
          fxCtx.strokeStyle = `rgba(210, 240, 255, ${alpha.toFixed(3)})`;
          fxCtx.lineWidth = Math.max(0.8, 2.2 * (1 - u));
          fxCtx.beginPath();
          fxCtx.arc(rg.x, rg.y, r, 0, Math.PI * 2);
          fxCtx.stroke();
        }
      }

      // Flying snowball during Phase 2 launch arc
      if (
        !reducedMotion &&
        state === STATES.PLAYING &&
        seqElapsedMs >= T_LAUNCH_RELEASE &&
        seqElapsedMs < T_LAUNCH_END &&
        arcPoints
      ) {
        const u = clamp((seqElapsedMs - T_LAUNCH_RELEASE) / (T_LAUNCH_END - T_LAUNCH_RELEASE), 0, 1);
        const pos = evalBezier(arcPoints, u);
        const r = lerp(7.8, 6.0, u);
        drawSnowball(fxCtx, pos.x, pos.y, r, 0.96, 0);
      }

      // Fireworks sparks, snowflake bursts, atmospheric stars, light trails
      for (let i = 0; i < fxParticles.length; i += 1) {
        const p = fxParticles[i];
        const t = p.life / p.maxLife;
        const alpha = t < 0.14 ? t / 0.14 : Math.max(0, 1 - (t - 0.14) / 0.86);

        if (p.kind === 'trail') {
          fxCtx.fillStyle = p.gold
            ? `rgba(255, 240, 192, ${(alpha * 0.78).toFixed(3)})`
            : `rgba(214, 240, 255, ${(alpha * 0.82).toFixed(3)})`;
          fxCtx.beginPath();
          fxCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          fxCtx.fill();
        } else if (p.kind === 'spark') {
          const a = alpha * (p.alpha || 1);
          fxCtx.strokeStyle = `rgba(${p.rgb}, ${(a * 0.72).toFixed(3)})`;
          fxCtx.lineWidth = Math.max(0.9, p.r * 0.85);
          fxCtx.lineCap = 'round';
          fxCtx.beginPath();
          fxCtx.moveTo(p.prevX, p.prevY);
          fxCtx.lineTo(p.x, p.y);
          fxCtx.stroke();

          fxCtx.fillStyle = `rgba(${p.rgb}, ${a.toFixed(3)})`;
          fxCtx.beginPath();
          fxCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          fxCtx.fill();
        } else if (p.kind === 'flakeBurst') {
          drawStamp(fxCtx, p.stampType, p.x, p.y, p.r, p.rot, alpha * 0.94);
        } else if (p.kind === 'ambientStar') {
          const twinkle = 0.6 + 0.4 * Math.sin(p.life * 9 + p.twinklePhase);
          drawFourPointStar(fxCtx, p.x, p.y, p.r, p.rot, p.rgb, alpha * twinkle * 0.88);
        } else if (p.kind === 'lightTrail') {
          const grad = fxCtx.createLinearGradient(p.prevX, p.prevY, p.x, p.y);
          grad.addColorStop(0, `rgba(${p.rgb}, 0)`);
          grad.addColorStop(1, `rgba(${p.rgb}, ${(alpha * 0.65).toFixed(3)})`);
          fxCtx.strokeStyle = grad;
          fxCtx.lineWidth = p.r;
          fxCtx.lineCap = 'round';
          fxCtx.beginPath();
          fxCtx.moveTo(p.prevX, p.prevY);
          fxCtx.lineTo(p.x, p.y);
          fxCtx.stroke();
        }
      }

      // Independent multi-design snowfall across entire viewport
      for (let i = 0; i < snowflakes.length; i += 1) {
        const sf = snowflakes[i];
        drawStamp(fxCtx, sf.type, sf.x, sf.y, sf.r, sf.rot, sf.alpha);
      }

      fxCtx.restore();
    }

    function needsLoop() {
      if (destroyed) return false;
      if (gazePhase !== GAZE_PHASES.IDLE || gazeBlend > 0.001) return true;
      if (!layers) return false;
      if (state !== STATES.IDLE) return true;
      if (snowfallActive || snowflakes.length > 0) return true;
      if (fxParticles.length > 0 || fxFlashes.length > 0 || fxRings.length > 0) return true;
      if (hovered && !reducedMotion) return true;
      if (hoverSparks.length > 0 || collectSparks.length > 0) return true;
      if (!reducedMotion) return true;
      return false;
    }

    function ensureLoop() {
      if (!rafId && needsLoop()) {
        lastTs = 0;
        rafId = global.requestAnimationFrame(tick);
      }
    }

    function updatePhaseLabel() {
      if (state === STATES.IDLE) {
        phase = PHASES.IDLE;
      } else if (state === STATES.COOLDOWN) {
        phase = PHASES.COOLDOWN;
      } else if (reducedMotion) {
        phase = PHASES.FIREWORKS;
      } else if (seqElapsedMs < T_CREATE_END) {
        phase = PHASES.CREATING;
      } else if (seqElapsedMs < T_LAUNCH_END) {
        phase = PHASES.LAUNCHING;
      } else if (seqElapsedMs < T_FIREWORKS_END) {
        phase = PHASES.FIREWORKS;
      } else {
        phase = PHASES.RECOVERY;
      }
    }

    function tick(ts) {
      rafId = 0;
      if (destroyed) return;
      if (!lastTs) lastTs = ts;
      const dtMs = Math.min(50, Math.max(0, ts - lastTs));
      const dt = dtMs / 1000;
      lastTs = ts;

      if (state === STATES.IDLE && !reducedMotion) {
        idleClock += dt;
        idleBlend = Math.min(1, idleBlend + dt * 2.5);

        if (blinkTimer > 0) blinkTimer = Math.max(0, blinkTimer - dt);
        nextBlinkIn -= dt;
        if (nextBlinkIn <= 0) {
          blinkTimer = 0.14;
          nextBlinkIn = 4.5 + Math.random() * 4.0;
        }

        if (tiltTimer > 0) tiltTimer = Math.max(0, tiltTimer - dt);
        nextTiltIn -= dt;
        if (nextTiltIn <= 0) {
          tiltTimer = 2.2;
          tiltDir = Math.random() < 0.5 ? -1 : 1;
          nextTiltIn = 6.5 + Math.random() * 4.5;
        }
      } else {
        idleBlend = Math.max(0, idleBlend - dt * 5);
      }

      if (gazePhase !== GAZE_PHASES.IDLE) {
        if (reducedMotion) {
          gazeSubElapsed += dt;
          if (gazeSubPhase === 'reduced_wait') {
            gazeBlend = 1;
            gazePhase = GAZE_PHASES.WAIT;
            if (!gazeHoldUntilExit && gazeSubElapsed >= GAZE_TIMING.reducedWait) {
              gazePhase = GAZE_PHASES.RESET;
              resetGazeState(true);
            }
          }
        } else if (gazePhase === GAZE_PHASES.ENTER || gazePhase === GAZE_PHASES.APPROACH) {
          if (gazeSubPhase === 'delay') {
            gazeSubElapsed += dt;
            gazeTravelT = 0;
            gazeHopSpeed = 0;
            if (gazeSubElapsed >= GAZE_TIMING.delay) {
              gazeSubPhase = 'travel';
              gazeTravelElapsed = 0;
              gazeHopClock = 0;
            }
          } else {
            gazeTravelElapsed += dt;
            gazeHopClock += dt;
            const totalDur = GAZE_TIMING.enterDur + GAZE_TIMING.approachDur;
            const rawU = clamp(gazeTravelElapsed / totalDur, 0, 1);
            gazeTravelT = easeInOutCubic(rawU);
            gazeHopSpeed = Math.sin(rawU * Math.PI);
            gazePhase = gazeTravelElapsed < GAZE_TIMING.enterDur
              ? GAZE_PHASES.ENTER
              : GAZE_PHASES.APPROACH;
            applyGazeTransform();
            if (rawU >= 1) {
              gazeTravelT = 1;
              gazeHopSpeed = 0;
              applyGazeTransform();
              gazePhase = GAZE_PHASES.LOOK_UP;
              gazeSubPhase = 'look_up';
              gazeSubElapsed = 0;
            }
          }
        } else if (gazePhase === GAZE_PHASES.LOOK_UP) {
          gazeSubElapsed += dt;
          gazeHopSpeed = 0;
          const u = clamp(gazeSubElapsed / GAZE_TIMING.lookUpDur, 0, 1);
          gazeBlend = easeInOutCubic(u);
          if (u >= 1) {
            gazeBlend = 1;
            gazePhase = GAZE_PHASES.WAIT;
            gazeSubPhase = 'wait';
            gazeSubElapsed = 0;
          }
        } else if (gazePhase === GAZE_PHASES.WAIT) {
          gazeSubElapsed += dt;
          gazeBlend = 1;
          gazeHopSpeed = 0;
          if (!gazeHoldUntilExit && gazeSubElapsed >= GAZE_TIMING.waitDur) {
            gazeExitStartT = gazeTravelT;
            gazeActiveExitDur = GAZE_TIMING.exitWalkDur;
            gazePhase = GAZE_PHASES.EXIT;
            gazeSubPhase = 'beat';
            gazeSubElapsed = 0;
          }
        } else if (gazePhase === GAZE_PHASES.EXIT) {
          if (gazeExitDelayRemaining > 0) {
            gazeExitDelayRemaining = Math.max(0, gazeExitDelayRemaining - dt);
            gazeBlend = 1;
            gazeHopSpeed = 0;
          } else {
            gazeSubElapsed += dt;
            if (gazeSubPhase === 'beat') {
              const u = clamp(gazeSubElapsed / GAZE_TIMING.exitBeat, 0, 1);
              gazeBlend = 1 - easeInOutCubic(u);
              gazeHopSpeed = 0;
              if (u >= 1) {
                gazeBlend = 0;
                gazeSubPhase = 'exit_walk';
                gazeSubElapsed = 0;
                gazeHopClock = 0;
              }
            } else if (gazeSubPhase === 'exit_walk') {
              gazeHopClock += dt;
              const u = clamp(gazeSubElapsed / gazeActiveExitDur, 0, 1);
              const e = easeInOutCubic(u);
              gazeTravelT = lerp(gazeExitStartT, 0, e);
              gazeHopSpeed = Math.sin(u * Math.PI) * 0.85;
              applyGazeTransform();
              if (u >= 1) {
                gazePhase = GAZE_PHASES.RESET;
                resetGazeState(true);
              }
            }
          }
        }
      }

      // Desktop hover sparkles
      if (hovered && !reducedMotion && isDesktopHover()) {
        hoverSpawnAcc += dt;
        if (hoverSpawnAcc >= 0.2 && hoverSparks.length < 7) {
          hoverSpawnAcc = 0;
          const angle = Math.random() * Math.PI * 2;
          hoverSparks.push({
            x: 210 + Math.cos(angle) * (88 + Math.random() * 68),
            y: 250 + Math.sin(angle) * (115 + Math.random() * 85),
            vy: -(12 + Math.random() * 14),
            r: 2.1 + Math.random() * 1.9,
            gold: Math.random() < 0.35,
            star: Math.random() < 0.45,
            life: 0,
            maxLife: 0.9 + Math.random() * 0.45,
          });
        }
      }

      for (let i = hoverSparks.length - 1; i >= 0; i -= 1) {
        const hs = hoverSparks[i];
        hs.life += dt;
        hs.y += hs.vy * dt;
        if (hs.life >= hs.maxLife) hoverSparks.splice(i, 1);
      }

      // Character & fireworks sequence progression
      if (state === STATES.PLAYING) {
        seqElapsedMs += dtMs;

        if (reducedMotion) {
          const u = clamp(seqElapsedMs / REDUCED_TOTAL_MS, 0, 1);
          reducedHaloAlpha = Math.sin(Math.PI * u);
          if (!centralBurstFired && seqElapsedMs >= 80) {
            centralBurstFired = true;
            const pts = computeTrajectory();
            spawnReducedBurst(pts.endX, pts.endY);
            onBurst();
          }
          if (seqElapsedMs >= REDUCED_TOTAL_MS) {
            reducedHaloAlpha = 0;
            state = STATES.COOLDOWN;
            cooldownRemainingMs = REDUCED_COOLDOWN_MS;
          }
        } else {
          if (!packSfxFired && seqElapsedMs >= T_PACK_SFX) {
            packSfxFired = true;
            onPackSound();
          }

          if (seqElapsedMs >= 460 && seqElapsedMs < T_CREATE_END) {
            collectSpawnAcc += dt;
            if (collectSpawnAcc >= 0.07 && collectSparks.length < 11) {
              collectSpawnAcc = 0;
              const ang = Math.random() * Math.PI * 2;
              const rad = 24 + Math.random() * 26;
              collectSparks.push({
                x: 210 + Math.cos(ang) * rad,
                y: 252 + Math.sin(ang) * rad,
                vx: -Math.cos(ang) * 26,
                vy: -Math.sin(ang) * 26 - 6,
                r: 2.0 + Math.random() * 1.8,
                gold: Math.random() < 0.25,
                life: 0,
                maxLife: 0.42 + Math.random() * 0.18,
              });
            }
          }

          if (!throwSfxFired && seqElapsedMs >= T_LAUNCH_RELEASE) {
            throwSfxFired = true;
            arcPoints = computeTrajectory();
            trailAccMs = 0;
            onThrowSound();
          }

          if (seqElapsedMs >= T_LAUNCH_RELEASE && seqElapsedMs < T_LAUNCH_END && arcPoints) {
            trailAccMs += dtMs;
            if (trailAccMs >= 24) {
              trailAccMs = 0;
              const u = clamp((seqElapsedMs - T_LAUNCH_RELEASE) / (T_LAUNCH_END - T_LAUNCH_RELEASE), 0, 1);
              const pos = evalBezier(arcPoints, u);
              pushFxParticle({
                kind: 'trail',
                x: pos.x + (Math.random() - 0.5) * 4,
                y: pos.y + (Math.random() - 0.5) * 4,
                vx: (Math.random() - 0.5) * 16,
                vy: 12 + Math.random() * 14,
                r: 1.6 + Math.random() * 1.6,
                gold: Math.random() < 0.35,
                life: 0,
                maxLife: 0.40 + Math.random() * 0.16,
                gravity: 16,
                drag: 0.96,
              });
            }
          }

          // Phase 3: Central burst at T_LAUNCH_END (1900ms) + staggered secondary bursts
          if (!centralBurstFired && seqElapsedMs >= T_LAUNCH_END) {
            centralBurstFired = true;
            const pts = arcPoints || computeTrajectory();
            spawnCentralBurst(pts.endX, pts.endY);
            onBurst();
          }

          for (let i = 0; i < secondaryBursts.length; i += 1) {
            const sb = secondaryBursts[i];
            if (!sb.fired && seqElapsedMs >= T_LAUNCH_END + sb.def.delayMs) {
              sb.fired = true;
              spawnSecondaryFirework(sb.def, i);
            }
          }

          if (!snowfallTriggeredForRun && seqElapsedMs >= T_SNOWFALL_START) {
            snowfallTriggeredForRun = true;
            beginExtendedSnowfall();
          }

          if (seqElapsedMs >= T_RECOVERY_END) {
            state = STATES.COOLDOWN;
            cooldownRemainingMs = COOLDOWN_MS;
          }
        }
      } else if (state === STATES.COOLDOWN) {
        cooldownRemainingMs -= dtMs;
        if (cooldownRemainingMs <= 0) {
          cooldownRemainingMs = 0;
          state = STATES.IDLE;
        }
      }

      updatePhaseLabel();

      // Update local collect sparks
      for (let i = collectSparks.length - 1; i >= 0; i -= 1) {
        const p = collectSparks[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life >= p.maxLife) collectSparks.splice(i, 1);
      }

      // Update flashes & rings
      for (let i = fxFlashes.length - 1; i >= 0; i -= 1) {
        fxFlashes[i].life += dt;
        if (fxFlashes[i].life >= fxFlashes[i].maxLife) fxFlashes.splice(i, 1);
      }
      for (let i = fxRings.length - 1; i >= 0; i -= 1) {
        fxRings[i].life += dt;
        if (fxRings[i].life >= fxRings[i].maxLife) fxRings.splice(i, 1);
      }

      // Update fireworks & atmospheric FX particles (including branching trajectories)
      for (let i = fxParticles.length - 1; i >= 0; i -= 1) {
        const p = fxParticles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          fxParticles.splice(i, 1);
          continue;
        }

        if (p.kind === 'spark' && p.canBranch && !p.branched && p.life >= p.maxLife * 0.44) {
          p.branched = true;
          const baseAng = Math.atan2(p.vy, p.vx);
          const baseSpeed = Math.hypot(p.vx, p.vy) * 0.72;
          for (let b = -1; b <= 1; b += 2) {
            const ang = baseAng + b * (0.42 + Math.random() * 0.22);
            pushFxParticle({
              kind: 'spark',
              x: p.x,
              y: p.y,
              prevX: p.x,
              prevY: p.y,
              vx: Math.cos(ang) * baseSpeed,
              vy: Math.sin(ang) * baseSpeed,
              r: Math.max(1.1, p.r * 0.72),
              rgb: p.rgb,
              alpha: 0.86,
              life: 0,
              maxLife: 0.34 + Math.random() * 0.16,
              gravity: 40,
              drag: 0.93,
              canBranch: false,
              branched: true,
            });
          }
        }

        if (p.prevX !== undefined) {
          p.prevX = p.x;
          p.prevY = p.y;
        }
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.vRot) p.rot += p.vRot * dt;
      }

      // Update independent extended snowfall & gradual taper to ambient night
      if (snowfallActive) {
        snowfallElapsedMs += dtMs;
        if (snowfallElapsedMs < SNOWFALL_TAPER_START_MS) {
          snowfallSpawnAcc += dt;
          const interval = fxW <= 768 ? 0.085 : 0.055;
          while (snowfallSpawnAcc >= interval) {
            snowfallSpawnAcc -= interval;
            spawnSnowflake(false);
          }
        } else if (snowfallElapsedMs < SNOWFALL_DURATION_MS) {
          const taper = 1 - (snowfallElapsedMs - SNOWFALL_TAPER_START_MS) / (SNOWFALL_DURATION_MS - SNOWFALL_TAPER_START_MS);
          snowfallSpawnAcc += dt * Math.max(0, taper);
          const interval = fxW <= 768 ? 0.12 : 0.09;
          if (snowfallSpawnAcc >= interval) {
            snowfallSpawnAcc -= interval;
            spawnSnowflake(false);
          }
        } else {
          snowfallActive = false;
        }
      }

      for (let i = snowflakes.length - 1; i >= 0; i -= 1) {
        const sf = snowflakes[i];
        sf.life += dt;
        if (sf.life >= sf.maxLife || sf.y > fxH + 28) {
          snowflakes.splice(i, 1);
          continue;
        }
        const fadeIn = clamp(sf.life / 0.55, 0, 1);
        const fadeOut = clamp((sf.maxLife - sf.life) / 1.15, 0, 1);
        const bottomFade = clamp((fxH - sf.y) / 70, 0, 1);
        sf.alpha = sf.targetAlpha * fadeIn * fadeOut * (sf.y > fxH - 70 ? bottomFade : 1);

        sf.y += sf.vy * dt;
        sf.x += Math.sin(sf.life * sf.windFreq + sf.windPhase) * sf.windAmp * dt;
        sf.rot += sf.vRot * dt;
      }

      drawRig();
      drawFx();

      if (needsLoop()) {
        rafId = global.requestAnimationFrame(tick);
      }
    }

    function trigger() {
      if (destroyed || state !== STATES.IDLE || gazingMode) return false;
      if (isBusyFn()) return false;

      onInteract();
      relayout();

      const sr = triggerEl.getBoundingClientRect();
      const tr = treeWrapEl ? treeWrapEl.getBoundingClientRect() : null;
      snowmanOnLeft = !(tr && tr.width > 0) || (sr.left + sr.width * 0.5) <= (tr.left + tr.width * 0.5);

      state = STATES.PLAYING;
      seqElapsedMs = 0;
      packSfxFired = false;
      throwSfxFired = false;
      centralBurstFired = false;
      snowfallTriggeredForRun = false;
      secondaryBursts = SECONDARY_BURST_DEFS.map((def) => ({ def, fired: false }));
      arcPoints = null;
      collectSparks.length = 0;
      updatePhaseLabel();

      ensureLoop();
      return true;
    }

    function mountSprite(srcImg) {
      if (destroyed || layers) return;
      try {
        layers = buildArticulatedLayers(srcImg);
      } catch (_) {
        return;
      }
      relayout();
      drawRig();
      triggerEl.classList.add('has-rig');
      ensureLoop();
    }

    function onTriggerClick(ev) {
      ev.preventDefault();
      trigger();
    }

    function onTriggerEnter() {
      if (!isDesktopHover()) return;
      hovered = true;
      triggerEl.classList.add('is-hovered');
      ensureLoop();
    }

    function onTriggerLeave() {
      hovered = false;
      triggerEl.classList.remove('is-hovered');
    }

    triggerEl.addEventListener('click', onTriggerClick);
    triggerEl.addEventListener('pointerenter', onTriggerEnter);
    triggerEl.addEventListener('pointerleave', onTriggerLeave);
    global.addEventListener('resize', relayout);

    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      mountSprite(imgEl);
    } else if (imgEl) {
      imgEl.addEventListener('load', () => mountSprite(imgEl), { once: true });
    } else {
      const fallbackImg = new global.Image();
      fallbackImg.decoding = 'async';
      fallbackImg.addEventListener('load', () => mountSprite(fallbackImg), { once: true });
      fallbackImg.src = 'assets/scene/prop-snowman.png';
    }

    relayout();

    function destroy() {
      destroyed = true;
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      triggerEl.removeEventListener('click', onTriggerClick);
      triggerEl.removeEventListener('pointerenter', onTriggerEnter);
      triggerEl.removeEventListener('pointerleave', onTriggerLeave);
      global.removeEventListener('resize', relayout);
      fxParticles.length = 0;
      fxFlashes.length = 0;
      fxRings.length = 0;
      snowflakes.length = 0;
    }

    function resetGazeState(notify) {
      gazingMode = false;
      gazePhase = GAZE_PHASES.IDLE;
      gazeSubPhase = 'idle';
      gazeSubElapsed = 0;
      gazeTravelElapsed = 0;
      gazeTravelT = 0;
      gazeExitStartT = 0;
      gazeHopSpeed = 0;
      gazeBlend = 0;
      gazeExitDelayRemaining = 0;
      triggerEl.classList.remove('is-gazing');
      triggerEl.style.transform = '';
      drawRig();
      const cb = gazeCompleteCb;
      gazeCompleteCb = null;
      if (notify && typeof cb === 'function') {
        cb();
      }
    }

    function startGazeCycle(cfg) {
      if (destroyed) {
        if (cfg && typeof cfg.onComplete === 'function') cfg.onComplete();
        return;
      }
      const optionsObj = typeof cfg === 'function' ? { onComplete: cfg } : (cfg || {});
      gazeCompleteCb = typeof optionsObj.onComplete === 'function' ? optionsObj.onComplete : null;
      gazeHoldUntilExit = optionsObj.holdUntilExit !== undefined ? Boolean(optionsObj.holdUntilExit) : true;
      gazingMode = true;

      const sr = triggerEl.getBoundingClientRect();
      const tr = treeWrapEl ? treeWrapEl.getBoundingClientRect() : null;
      snowmanOnLeft = !(tr && tr.width > 0) || (sr.left + sr.width * 0.5) <= (tr.left + tr.width * 0.5);

      triggerEl.classList.add('is-gazing');
      gazeSubElapsed = 0;
      gazeTravelElapsed = 0;
      gazeTravelT = 0;
      gazeHopSpeed = 0;
      gazeHopClock = 0;
      gazeExitDelayRemaining = 0;

      if (reducedMotion) {
        gazeBlend = 1;
        gazePhase = GAZE_PHASES.WAIT;
        gazeSubPhase = 'reduced_wait';
        drawRig();
        ensureLoop();
        return;
      }

      gazeBlend = 0;
      gazePhase = GAZE_PHASES.ENTER;
      gazeSubPhase = 'delay';
      applyGazeTransform();
      drawRig();
      ensureLoop();
    }

    function requestEarlyGazeExit() {
      if (destroyed || gazePhase === GAZE_PHASES.IDLE || gazePhase === GAZE_PHASES.EXIT || gazePhase === GAZE_PHASES.RESET) {
        return;
      }
      if (reducedMotion) {
        gazePhase = GAZE_PHASES.RESET;
        resetGazeState(true);
        return;
      }
      if (gazePhase === GAZE_PHASES.ENTER && gazeSubPhase === 'delay') {
        resetGazeState(true);
        return;
      }
      const wasGazing = gazePhase === GAZE_PHASES.LOOK_UP || gazePhase === GAZE_PHASES.WAIT;
      gazeExitStartT = gazeTravelT;
      gazeActiveExitDur = clamp(gazeTravelT * GAZE_TIMING.exitWalkDur, 1.0, GAZE_TIMING.exitWalkDur + 0.25);
      gazeExitDelayRemaining = wasGazing ? GAZE_TIMING.exitDelay : 0;
      gazePhase = GAZE_PHASES.EXIT;
      gazeSubElapsed = 0;
      gazeSubPhase = gazeBlend > 0.05 ? 'beat' : 'exit_walk';
      ensureLoop();
    }

    function setGazing(active) {
      if (active) startGazeCycle();
      else requestEarlyGazeExit();
    }

    return {
      GAZE_PHASES,
      trigger,
      startGazeCycle,
      requestEarlyGazeExit,
      setGazing,
      isGazing: () => gazePhase !== GAZE_PHASES.IDLE,
      getGazePhase: () => gazePhase,
      relayout,
      destroy,
      getState: () => state,
      getPhase: () => phase,
      getFxMetrics: () => ({
        burstCount: metricBursts,
        fireworkCount: metricFireworks,
        snowflakeCount: snowflakes.length,
        peakSnowflakes: metricPeakSnowflakes,
        snowflakeTypesSeen: Array.from(metricTypesSeen),
        viewportCovered: metricBounds ? { ...metricBounds } : null,
      }),
      isBusy: () => state !== STATES.IDLE || gazePhase !== GAZE_PHASES.IDLE,
    };
  }

  global.SnowmanController = { init };
})(window);
