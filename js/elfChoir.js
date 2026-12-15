/*
 * Tiny Chibi Santa Handbell Choir
 * Appears in the bottom-right snow corner when background music is off.
 * 11 minimalist chibi Santas run in from the right edge and line up in a 3-3-5
 * formation matching "Jingle bells, jingle bells, jingle all the way".
 * Sweeping the mouse left-to-right across all 11 within 4 seconds triggers a celebration.
 */
(function (global) {
  'use strict';

  const NOTES = Object.freeze([
    'E5', 'E5', 'E5',
    'E5', 'E5', 'E5',
    'E5', 'G5', 'C5', 'D5', 'E5',
  ]);

  const STATES = Object.freeze({
    HIDDEN: 'HIDDEN',
    ENTERING: 'ENTERING',
    READY: 'READY',
    CELEBRATING: 'CELEBRATING',
    EXITING: 'EXITING',
  });

  // Cumulative spacing units for 3-3-5 phrasing (1.65x gap after index 2 and 5)
  const UNIT_OFFSETS = [];
  (function buildUnitOffsets() {
    let acc = 0;
    for (let i = 0; i < NOTES.length; i += 1) {
      if (i > 0) {
        acc += i === 3 || i === 6 ? 1.65 : 1.0;
      }
      UNIT_OFFSETS.push(acc);
    }
  })();
  const TOTAL_UNITS = UNIT_OFFSETS[UNIT_OFFSETS.length - 1];

  const SEQUENCE_WINDOW_MS = 4000;
  const RING_COOLDOWN_MS = 120;
  const CELEBRATION_MS = 2100;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOutCubic = (t) => {
    const u = clamp(t, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  };

  function evalQuadBezierXY(p0, p1, p2, t) {
    const u = clamp(t, 0, 1);
    const inv = 1 - u;
    return {
      x: inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
      y: inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
    };
  }

  function isEligibleViewport() {
    if (typeof global.matchMedia !== 'function') return false;
    return global.matchMedia('(hover: hover) and (pointer: fine)').matches && global.innerWidth > 768;
  }

  /**
   * Shared minimalist Chibi Santa renderer used by both the bottom-right choir
   * and the 5-elf Star Gazing group around the Christmas tree.
   */
  function drawChibiSantaActor(ctx, elf, params) {
    const s = params.scale;
    const groundY = params.footBaseY;
    const isRunning = params.isRunning;
    const isCelebrating = params.isCelebrating;
    const reducedMotion = params.reducedMotion;
    const nowSec = params.nowSec;
    const gazeAmount = params.gazeAmount !== undefined
      ? clamp(params.gazeAmount, 0, 1)
      : (params.gazingUp ? 1 : 0);
    const gazeDir = params.gazeDir !== undefined ? params.gazeDir : -1;
    const turnScaleX = params.turnScaleX !== undefined ? params.turnScaleX : 1;
    const alpha = params.alpha !== undefined ? params.alpha : 1;

    const ringBoost = elf.ringLevel || 0;
    const bob = isRunning
      ? Math.abs(Math.sin(elf.stridePhase)) * 3.5 * s
      : reducedMotion
        ? 0
        : Math.sin(nowSec * 2.5 + elf.idlePhase) * 1.1 * s;

    const jump = isCelebrating && !reducedMotion
      ? Math.abs(Math.sin((elf.jumpPhase * Math.PI * 2) * 2.2 - elf.index * 0.25)) * 13 * s
      : ringBoost > 0 && !reducedMotion
        ? Math.sin(ringBoost * Math.PI) * 7.5 * s
        : 0;

    const cx = elf.x;
    const footY = groundY - bob - jump;

    ctx.save();
    ctx.globalAlpha = alpha;
    const shadowScale = clamp(1 - jump / (28 * s), 0.55, 1);
    ctx.fillStyle = `rgba(7, 20, 38, ${(0.44 * shadowScale).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 1.5 * s, 9.5 * s * shadowScale, 3.1 * s * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (ringBoost > 0.05 || isCelebrating) {
      const glowAlpha = isCelebrating ? 0.26 : 0.34 * ringBoost;
      const grad = ctx.createRadialGradient(cx, footY - 22 * s, 2 * s, cx, footY - 22 * s, 21 * s);
      grad.addColorStop(0, `rgba(255, 224, 146, ${glowAlpha.toFixed(2)})`);
      grad.addColorStop(1, 'rgba(255, 224, 146, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, footY - 22 * s, 21 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(cx, footY);
    const lean = isRunning ? elf.facing * 0.11 : ringBoost > 0 ? Math.sin(elf.ringPhase * 16) * 0.06 * ringBoost : 0;
    ctx.rotate(lean);
    if (turnScaleX !== 1) {
      ctx.scale(turnScaleX, 1);
    }

    // Boots
    const stride = isRunning ? Math.sin(elf.stridePhase) * 4.2 * s : 0;
    ctx.fillStyle = '#1b1d26';
    ctx.beginPath();
    ctx.ellipse(-3.6 * s + stride, -2.1 * s, 3.1 * s, 2.2 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(3.6 * s - stride, -2.1 * s, 3.1 * s, 2.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Plump chibi crimson coat
    ctx.fillStyle = '#c82936';
    ctx.beginPath();
    ctx.moveTo(-8.8 * s, -4.5 * s);
    ctx.quadraticCurveTo(-9.6 * s, -17.5 * s, -5.2 * s, -20.5 * s);
    ctx.lineTo(5.2 * s, -20.5 * s);
    ctx.quadraticCurveTo(9.6 * s, -17.5 * s, 8.8 * s, -4.5 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(72, 10, 18, 0.22)';
    ctx.beginPath();
    ctx.moveTo(2 * s, -20.5 * s);
    ctx.lineTo(5.2 * s, -20.5 * s);
    ctx.quadraticCurveTo(9.6 * s, -17.5 * s, 8.8 * s, -4.5 * s);
    ctx.lineTo(3.5 * s, -4.5 * s);
    ctx.closePath();
    ctx.fill();

    // Fluffy white coat bottom trim
    ctx.fillStyle = '#f8f4ec';
    ctx.beginPath();
    ctx.roundRect(-9.2 * s, -6.5 * s, 18.4 * s, 3.4 * s, 1.7 * s);
    ctx.fill();

    // Black belt & antique-gold buckle
    ctx.fillStyle = '#1d1c24';
    ctx.fillRect(-8.4 * s, -12.2 * s, 16.8 * s, 2.6 * s);
    ctx.fillStyle = '#e7bd73';
    ctx.beginPath();
    ctx.roundRect(-2.4 * s, -12.7 * s, 4.8 * s, 3.6 * s, 0.8 * s);
    ctx.fill();
    ctx.fillStyle = '#1d1c24';
    ctx.fillRect(-1.1 * s, -11.7 * s, 2.2 * s, 1.6 * s);

    // Left arm
    ctx.save();
    ctx.translate(-8.2 * s, -17.2 * s);
    const leftArmAngle = isCelebrating && !reducedMotion
      ? -2.1 + Math.sin(nowSec * 11 + elf.index) * 0.45
      : isRunning
        ? Math.sin(elf.stridePhase) * 0.5
        : lerp(0.25, 0.45, gazeAmount);
    ctx.rotate(leftArmAngle);
    ctx.fillStyle = '#c82936';
    ctx.beginPath();
    ctx.roundRect(-2 * s, 0, 4 * s, 6.8 * s, 2 * s);
    ctx.fill();
    ctx.fillStyle = '#f8f4ec';
    ctx.beginPath();
    ctx.arc(0, 7.2 * s, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Head + hat (tilted smoothly up toward the tree top when gazing)
    ctx.save();
    if (gazeAmount > 0.001) {
      ctx.translate(0, -20.5 * s);
      ctx.rotate(-gazeDir * 0.16 * gazeAmount);
      ctx.translate(0, 20.5 * s);
    }

    const headY = -27.5 * s;
    ctx.fillStyle = '#ffdfc4';
    ctx.beginPath();
    ctx.arc(0, headY, 8.6 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(235, 118, 124, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-4.4 * s, headY + 1.5 * s, 2.1 * s, 1.3 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(4.4 * s, headY + 1.5 * s, 2.1 * s, 1.3 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy cloud beard
    ctx.fillStyle = '#faf7f1';
    ctx.beginPath();
    ctx.arc(-4.0 * s, headY + 4.8 * s, 3.6 * s, 0, Math.PI * 2);
    ctx.arc(0, headY + 5.8 * s, 4.1 * s, 0, Math.PI * 2);
    ctx.arc(4.0 * s, headY + 4.8 * s, 3.6 * s, 0, Math.PI * 2);
    ctx.fill();

    // Mustache
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-2.1 * s, headY + 2.8 * s, 2.6 * s, 1.4 * s, -0.15, 0, Math.PI * 2);
    ctx.ellipse(2.1 * s, headY + 2.8 * s, 2.6 * s, 1.4 * s, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Tiny button nose
    ctx.fillStyle = '#eba08a';
    ctx.beginPath();
    ctx.arc(0, headY + 1.4 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    const isBlinking = elf.blinkTimer < 0.12;
    ctx.fillStyle = '#1f2330';
    ctx.strokeStyle = '#1f2330';
    ctx.lineWidth = 1.35 * s;
    ctx.lineCap = 'round';
    if (isCelebrating) {
      ctx.beginPath();
      ctx.arc(-3.0 * s, headY - 0.3 * s, 1.6 * s, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3.0 * s, headY - 0.3 * s, 1.6 * s, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (isBlinking) {
      ctx.beginPath();
      ctx.moveTo(-4.1 * s, headY - 0.6 * s);
      ctx.lineTo(-1.9 * s, headY - 0.6 * s);
      ctx.moveTo(1.9 * s, headY - 0.6 * s);
      ctx.lineTo(4.1 * s, headY - 0.6 * s);
      ctx.stroke();
    } else {
      const eyeOffX = gazeDir * 0.85 * s * gazeAmount;
      const eyeOffY = lerp(-0.7 * s, -1.55 * s, gazeAmount);
      ctx.beginPath();
      ctx.arc(-3.0 * s + eyeOffX, headY + eyeOffY, 1.25 * s, 0, Math.PI * 2);
      ctx.arc(3.0 * s + eyeOffX, headY + eyeOffY, 1.25 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Red Santa hat with bouncy tip & white pom-pom
    const idlePom = Math.sin(nowSec * 3.1 + elf.idlePhase) * 0.9 * s;
    const pomLag = isRunning
      ? -elf.facing * 2.5 * s
      : lerp(idlePom, -gazeDir * 2.1 * s, gazeAmount);
    ctx.fillStyle = '#cf2a38';
    ctx.beginPath();
    ctx.moveTo(-8.8 * s, headY - 4.2 * s);
    ctx.quadraticCurveTo(-4 * s, headY - 15.5 * s, 2.5 * s + pomLag, headY - 16.8 * s);
    ctx.quadraticCurveTo(8.5 * s, headY - 11 * s, 8.8 * s, headY - 4.2 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#faf7f1';
    ctx.beginPath();
    ctx.roundRect(-9.4 * s, headY - 6.4 * s, 18.8 * s, 3.6 * s, 1.8 * s);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(4.0 * s + pomLag, headY - 16.0 * s, 2.8 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore(); // head

    // Right arm + gleaming antique-gold handbell
    ctx.save();
    ctx.translate(8.0 * s, -17.0 * s);
    const bellSwing = ringBoost > 0
      ? -0.95 + Math.sin(elf.ringPhase * 22) * 0.65 * ringBoost
      : isCelebrating && !reducedMotion
        ? -1.1 + Math.sin(nowSec * 12 + elf.index) * 0.55
        : isRunning
          ? -Math.sin(elf.stridePhase) * 0.45
          : -0.22;
    ctx.rotate(bellSwing);

    ctx.fillStyle = '#c82936';
    ctx.beginPath();
    ctx.roundRect(-1.8 * s, 0, 3.8 * s, 6.5 * s, 1.9 * s);
    ctx.fill();
    ctx.fillStyle = '#f8f4ec';
    ctx.beginPath();
    ctx.arc(0, 6.8 * s, 2.1 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0.5 * s, 7.2 * s);
    ctx.fillStyle = '#5c361e';
    ctx.fillRect(-0.8 * s, -1.5 * s, 1.6 * s, 2.8 * s);

    ctx.fillStyle = '#f1ca78';
    ctx.beginPath();
    ctx.moveTo(-2.6 * s, 1.2 * s);
    ctx.quadraticCurveTo(-2.4 * s, -2.8 * s, 0, -3.2 * s);
    ctx.quadraticCurveTo(2.4 * s, -2.8 * s, 2.6 * s, 1.2 * s);
    ctx.lineTo(3.4 * s, 2.4 * s);
    ctx.lineTo(-3.4 * s, 2.4 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#b9832e';
    ctx.fillRect(-3.4 * s, 2.0 * s, 6.8 * s, 0.9 * s);
    ctx.fillStyle = '#fff3ca';
    ctx.beginPath();
    ctx.ellipse(-0.9 * s, -0.4 * s, 0.7 * s, 1.5 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  /**
   * Initialize the chibi Santa choir controller.
   */
  function init(options) {
    const opts = options || {};
    const container = opts.container;
    const canvas = opts.canvas;
    const reducedMotion = Boolean(opts.reducedMotion);
    const onNote = typeof opts.onNote === 'function' ? opts.onNote : () => {};
    const onCelebrate = typeof opts.onCelebrate === 'function' ? opts.onCelebrate : () => {};

    if (!container || !canvas) {
      return {
        setActive: () => {},
        setSuppressed: () => {},
        relayout: () => {},
        getState: () => STATES.HIDDEN,
        getSlots: () => [],
      };
    }

    const ctx = canvas.getContext('2d');
    const hitstrip = container.querySelector('.elf-choir-hitstrip');

    let state = STATES.HIDDEN;
    let desiredActive = false;
    let suppressed = false;
    let rafId = 0;
    let lastTs = 0;

    let canvasW = 360;
    let canvasH = 155;
    let dpr = 1;
    let groundY = 126;
    let elfScale = 1;
    let elfHeightPx = 44;
    let hitHalfW = 13;

    let celebrateRemainingSec = 0;
    let seqNext = 0;
    let seqStartMs = 0;

    let prevPtr = null;
    let activeSlot = -1;

    // 11 chibi Santa elf actors
    const elves = NOTES.map((note, idx) => ({
      index: idx,
      note,
      x: 420,
      targetX: 0,
      yOffset: 0,
      facing: -1, // -1 left, 1 right, 0 front
      stridePhase: idx * 0.65,
      idlePhase: idx * 0.55,
      blinkTimer: 1.5 + idx * 0.47,
      ringLevel: 0,
      ringPhase: 0,
      lastRingMs: -Infinity,
      settled: false,
      exited: true,
      exitDelay: 0,
      jumpPhase: 0,
      runSpeed: 245 + (idx % 3) * 8,
    }));

    const particles = [];

    function resetSequence() {
      seqNext = 0;
      seqStartMs = 0;
    }

    function computeLayout() {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasW = rect.width;
        canvasH = rect.height;
      }
      dpr = Math.min(2, global.devicePixelRatio || 1);
      canvas.width = Math.round(canvasW * dpr);
      canvas.height = Math.round(canvasH * dpr);

      elfScale = clamp(canvasW / 370, 0.88, 1.16);
      elfHeightPx = 44 * elfScale;
      groundY = canvasH - Math.round(28 * elfScale);

      const leftPad = Math.round(24 * elfScale);
      const rightPad = Math.round(20 * elfScale);
      const usableW = Math.max(120, canvasW - leftPad - rightPad);
      const unitPx = usableW / TOTAL_UNITS;
      hitHalfW = clamp(unitPx * 0.48, 10, 17);

      for (let i = 0; i < elves.length; i += 1) {
        elves[i].targetX = leftPad + (UNIT_OFFSETS[i] / TOTAL_UNITS) * usableW;
        if (state === STATES.READY || state === STATES.CELEBRATING) {
          elves[i].x = elves[i].targetX;
        }
      }

      if (hitstrip && elves.length > 0) {
        const minX = Math.max(0, elves[0].targetX - hitHalfW - 6);
        const maxX = Math.min(canvasW, elves[elves.length - 1].targetX + hitHalfW + 6);
        const topY = Math.max(0, groundY - elfHeightPx - 14);
        const botY = Math.min(canvasH, groundY + 12);
        hitstrip.style.left = `${minX.toFixed(1)}px`;
        hitstrip.style.top = `${topY.toFixed(1)}px`;
        hitstrip.style.width = `${Math.max(10, maxX - minX).toFixed(1)}px`;
        hitstrip.style.height = `${Math.max(10, botY - topY).toFixed(1)}px`;
      }
    }

    function syncClasses() {
      const visible = state !== STATES.HIDDEN && isEligibleViewport();
      const interactive = (state === STATES.READY || state === STATES.CELEBRATING) && !suppressed && isEligibleViewport();
      container.classList.toggle('is-visible', visible);
      container.classList.toggle('is-interactive', interactive);
      container.classList.toggle('is-suppressed', suppressed);
    }

    function spawnNoteParticle(x, y, symbol, isGoldBurst) {
      if (particles.length > 65) particles.shift();
      particles.push({
        kind: symbol ? 'note' : 'spark',
        symbol: symbol || '',
        x: x + (Math.random() - 0.5) * 10,
        y,
        vx: (Math.random() - 0.5) * (isGoldBurst ? 38 : 18),
        vy: -(isGoldBurst ? 38 + Math.random() * 40 : 28 + Math.random() * 20),
        life: 0,
        maxLife: isGoldBurst ? 1.15 + Math.random() * 0.45 : 0.85 + Math.random() * 0.25,
        size: isGoldBurst ? 11 + Math.random() * 4 : 11,
        swayPhase: Math.random() * Math.PI * 2,
      });
    }

    function spawnSnowPuff(x, y, dir) {
      if (reducedMotion || particles.length > 65) return;
      particles.push({
        kind: 'puff',
        symbol: '',
        x,
        y: y - 2,
        vx: -dir * (14 + Math.random() * 18),
        vy: -(8 + Math.random() * 12),
        life: 0,
        maxLife: 0.35 + Math.random() * 0.15,
        size: 2.2 + Math.random() * 1.6,
        swayPhase: 0,
      });
    }

    function startLoop() {
      if (rafId) return;
      lastTs = 0;
      rafId = global.requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function enterChoir() {
      if (!isEligibleViewport()) return;
      computeLayout();
      resetSequence();
      prevPtr = null;
      activeSlot = -1;

      if (reducedMotion) {
        for (let i = 0; i < elves.length; i += 1) {
          elves[i].x = elves[i].targetX;
          elves[i].yOffset = 0;
          elves[i].facing = 0;
          elves[i].settled = true;
          elves[i].exited = false;
        }
        state = STATES.READY;
        syncClasses();
        startLoop();
        return;
      }

      if (state === STATES.HIDDEN) {
        for (let i = 0; i < elves.length; i += 1) {
          elves[i].x = canvasW + 26 + i * 24 * elfScale;
          elves[i].yOffset = 0;
          elves[i].facing = -1;
          elves[i].settled = false;
          elves[i].exited = false;
          elves[i].ringLevel = 0;
        }
      } else if (state === STATES.EXITING) {
        for (let i = 0; i < elves.length; i += 1) {
          elves[i].facing = -1;
          elves[i].settled = false;
          elves[i].exited = false;
        }
      }
      state = STATES.ENTERING;
      syncClasses();
      startLoop();
    }

    function exitChoir() {
      resetSequence();
      prevPtr = null;
      activeSlot = -1;

      if (state === STATES.HIDDEN) return;

      if (reducedMotion) {
        state = STATES.HIDDEN;
        particles.length = 0;
        syncClasses();
        stopLoop();
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      for (let i = 0; i < elves.length; i += 1) {
        elves[i].facing = 1;
        elves[i].settled = false;
        elves[i].exitDelay = (elves.length - 1 - i) * 0.045;
        elves[i].exited = elves[i].x > canvasW + 38;
      }
      state = STATES.EXITING;
      syncClasses();
      startLoop();
    }

    function setActive(active) {
      desiredActive = Boolean(active);
      if (!isEligibleViewport()) {
        if (state !== STATES.HIDDEN) {
          state = STATES.HIDDEN;
          particles.length = 0;
          syncClasses();
          stopLoop();
          if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        return;
      }

      if (desiredActive) {
        if (state === STATES.HIDDEN || state === STATES.EXITING) {
          enterChoir();
        }
      } else if (state === STATES.ENTERING || state === STATES.READY || state === STATES.CELEBRATING) {
        exitChoir();
      }
    }

    function setSuppressed(nextSuppressed) {
      const flag = Boolean(nextSuppressed);
      if (suppressed === flag) return;
      suppressed = flag;
      resetSequence();
      prevPtr = null;
      activeSlot = -1;
      syncClasses();
    }

    function startCelebration() {
      state = STATES.CELEBRATING;
      celebrateRemainingSec = CELEBRATION_MS / 1000;
      onCelebrate();
      syncClasses();

      const symbols = ['♪', '♫', '♩'];
      for (let i = 0; i < elves.length; i += 1) {
        const elf = elves[i];
        elf.ringLevel = 1;
        elf.ringPhase = i * 0.35;
        elf.jumpPhase = 0;
        spawnNoteParticle(elf.x, groundY - elfHeightPx - 4, symbols[i % symbols.length], true);
        spawnNoteParticle(elf.x, groundY - elfHeightPx * 0.7, '', true);
      }
      startLoop();
    }

    function ringElf(elf, nowMs) {
      if (nowMs - elf.lastRingMs < RING_COOLDOWN_MS) return;
      elf.lastRingMs = nowMs;
      elf.ringLevel = 1;
      elf.ringPhase = 0;

      onNote(elf.note, elf.index, elves.length);

      const noteSymbols = ['♪', '♫'];
      spawnNoteParticle(
        elf.x + 4 * elfScale,
        groundY - elfHeightPx - 2,
        noteSymbols[elf.index % noteSymbols.length],
        false
      );
      if (!reducedMotion) {
        spawnNoteParticle(elf.x, groundY - elfHeightPx * 0.65, '', false);
      }

      if (state === STATES.READY) {
        if (elf.index === 0) {
          seqNext = 1;
          seqStartMs = nowMs;
        } else if (seqNext > 0 && elf.index === seqNext && nowMs - seqStartMs <= SEQUENCE_WINDOW_MS) {
          seqNext += 1;
          if (seqNext === elves.length) {
            resetSequence();
            startCelebration();
          }
        } else {
          resetSequence();
        }
      }
    }

    function handlePointerMove(event) {
      if (event.pointerType === 'touch') return;
      if (suppressed || !isEligibleViewport()) return;
      if (state !== STATES.READY && state !== STATES.CELEBRATING) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = ((event.clientX - rect.left) / rect.width) * canvasW;
      const y = ((event.clientY - rect.top) / rect.height) * canvasH;

      const bandTop = groundY - elfHeightPx - 14;
      const bandBot = groundY + 12;
      const inBand = y >= bandTop && y <= bandBot && x >= 0 && x <= canvasW;

      if (!inBand) {
        prevPtr = null;
        activeSlot = -1;
        return;
      }

      const nowMs = global.performance ? global.performance.now() : Date.now();
      let containingSlot = -1;
      for (let i = 0; i < elves.length; i += 1) {
        if (Math.abs(x - elves[i].targetX) <= hitHalfW) {
          containingSlot = i;
          break;
        }
      }

      if (!prevPtr) {
        if (containingSlot !== -1 && containingSlot !== activeSlot) {
          ringElf(elves[containingSlot], nowMs);
        }
        activeSlot = containingSlot;
        prevPtr = { x, y };
        return;
      }

      const dx = x - prevPtr.x;
      const segMin = Math.min(prevPtr.x, x);
      const segMax = Math.max(prevPtr.x, x);

      if (dx >= 0) {
        for (let i = 0; i < elves.length; i += 1) {
          const l = elves[i].targetX - hitHalfW;
          const r = elves[i].targetX + hitHalfW;
          if (r >= segMin && l <= segMax && i !== activeSlot) {
            ringElf(elves[i], nowMs);
          }
        }
      } else {
        for (let i = elves.length - 1; i >= 0; i -= 1) {
          const l = elves[i].targetX - hitHalfW;
          const r = elves[i].targetX + hitHalfW;
          if (r >= segMin && l <= segMax && i !== activeSlot) {
            ringElf(elves[i], nowMs);
          }
        }
      }

      activeSlot = containingSlot;
      prevPtr = { x, y };
    }

    function clearPointerTracking() {
      prevPtr = null;
      activeSlot = -1;
    }

    /* ------------------------------------------------------------------
     * Minimalist Chibi Santa Canvas Renderer
     * ---------------------------------------------------------------- */
    function drawChibiSanta(elf, nowSec) {
      drawChibiSantaActor(ctx, elf, {
        scale: elfScale,
        footBaseY: groundY,
        isRunning:
          (state === STATES.ENTERING && !elf.settled) ||
          (state === STATES.EXITING && !elf.exited && elf.exitDelay <= 0),
        isCelebrating: state === STATES.CELEBRATING,
        reducedMotion,
        nowSec,
        gazingUp: false,
      });
    }

    function drawParticles() {
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const t = p.life / p.maxLife;
        const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);

        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.kind === 'note') {
          const sway = Math.sin(p.life * 5 + p.swayPhase) * 4;
          ctx.font = `600 ${Math.round(p.size * elfScale)}px "Cormorant Garamond", Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffe59c';
          ctx.shadowColor = 'rgba(231, 189, 115, 0.85)';
          ctx.shadowBlur = 8;
          ctx.fillText(p.symbol, p.x + sway, p.y);
        } else if (p.kind === 'spark') {
          ctx.fillStyle = '#ffdf88';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.8 * elfScale, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'puff') {
          ctx.fillStyle = 'rgba(232, 240, 250, 0.65)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * elfScale * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function tick(ts) {
      rafId = 0;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const nowSec = ts / 1000;

      if (!isEligibleViewport() || state === STATES.HIDDEN) {
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      // Update actors
      let allSettled = true;
      let allExited = true;

      for (let i = 0; i < elves.length; i += 1) {
        const elf = elves[i];
        elf.blinkTimer -= dt;
        if (elf.blinkTimer <= 0) {
          elf.blinkTimer = 2.4 + Math.random() * 3.8;
        }

        if (elf.ringLevel > 0) {
          elf.ringLevel = Math.max(0, elf.ringLevel - dt * 1.9);
          elf.ringPhase += dt;
        }

        if (state === STATES.ENTERING) {
          const dx = elf.targetX - elf.x;
          const dist = Math.abs(dx);
          if (dist <= 1.2) {
            elf.x = elf.targetX;
            elf.facing = 0;
            elf.settled = true;
          } else {
            allSettled = false;
            const speed = Math.min(elf.runSpeed, Math.max(85, dist * 5.2)) * elfScale;
            const step = Math.min(dist, speed * dt);
            elf.x += Math.sign(dx) * step;
            elf.facing = Math.sign(dx) || -1;
            elf.stridePhase += (step / (12 * elfScale)) * Math.PI;
            if (Math.random() < dt * 7) {
              spawnSnowPuff(elf.x + 4 * elfScale, groundY, elf.facing);
            }
          }
        } else if (state === STATES.EXITING) {
          // Rightmost elves depart first; slight stagger keeps single-file spacing
          const exitThreshold = canvasW + 38 * elfScale;
          if (elf.x >= exitThreshold) {
            elf.exited = true;
          } else {
            allExited = false;
            if (elf.exitDelay > 0) {
              elf.exitDelay -= dt;
            } else {
              const speed = (265 + (elves.length - 1 - i) * 6) * elfScale;
              const step = speed * dt;
              elf.x += step;
              elf.facing = 1;
              elf.stridePhase += (step / (12 * elfScale)) * Math.PI;
              if (Math.random() < dt * 7) {
                spawnSnowPuff(elf.x - 4 * elfScale, groundY, 1);
              }
            }
          }
        } else if (state === STATES.CELEBRATING) {
          elf.jumpPhase += dt;
          elf.facing = 0;
        }
      }

      if (state === STATES.CELEBRATING) {
        celebrateRemainingSec -= dt;
      }

      if (state === STATES.ENTERING && allSettled) {
        state = STATES.READY;
        syncClasses();
      } else if (state === STATES.CELEBRATING && celebrateRemainingSec <= 0) {
        state = STATES.READY;
        celebrateRemainingSec = 0;
        for (let i = 0; i < elves.length; i += 1) {
          elves[i].jumpPhase = 0;
        }
        syncClasses();
      } else if (state === STATES.EXITING && allExited) {
        state = STATES.HIDDEN;
        particles.length = 0;
        syncClasses();
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy *= 0.985;
      }

      // Render frame
      if (ctx) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, canvasW, canvasH);
        for (let i = 0; i < elves.length; i += 1) {
          drawChibiSanta(elves[i], nowSec);
        }
        drawParticles();
        ctx.restore();
      }

      rafId = global.requestAnimationFrame(tick);
    }

    function relayout() {
      if (!isEligibleViewport()) {
        if (state !== STATES.HIDDEN) {
          state = STATES.HIDDEN;
          particles.length = 0;
          syncClasses();
          stopLoop();
          if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        return;
      }
      computeLayout();
      if (desiredActive && state === STATES.HIDDEN) {
        enterChoir();
      }
    }

    global.addEventListener('pointermove', handlePointerMove, { passive: true });
    global.addEventListener('blur', clearPointerTracking);
    if (typeof global.document !== 'undefined') {
      global.document.addEventListener('mouseleave', clearPointerTracking);
    }

    if (typeof global.matchMedia === 'function') {
      const mql = global.matchMedia('(hover: hover) and (pointer: fine)');
      const onMqlChange = () => relayout();
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onMqlChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onMqlChange);
      }
    }

    computeLayout();
    syncClasses();

    return {
      setActive,
      setSuppressed,
      relayout,
      getState: () => state,
      getSlots: () => {
        const rect = canvas.getBoundingClientRect();
        return elves.map((elf) => ({
          index: elf.index,
          note: elf.note,
          localX: Number(elf.targetX.toFixed(1)),
          clientX: Number((rect.left + (elf.targetX / Math.max(1, canvasW)) * rect.width).toFixed(1)),
          clientY: Number((rect.top + ((groundY - elfHeightPx * 0.45) / Math.max(1, canvasH)) * rect.height).toFixed(1)),
        }));
      },
    };
  }

  /**
   * 5 miniature chibi Santas that enter from both left and right viewport edges
   * with staggered timing, walk along curved snow paths to layered spots around
   * the Christmas tree, pause and gaze up ~4.5-5s, then turn and walk off-screen.
   */
  function createGazeGroup(options) {
    const opts = options || {};
    const clusterEl = opts.clusterEl;
    const frontCanvas = opts.frontCanvas || opts.canvas;
    const backCanvas = opts.backCanvas || null;
    const stageEl = opts.stageEl || (frontCanvas && frontCanvas.parentElement) || clusterEl;
    const reducedMotion = Boolean(opts.reducedMotion);

    const PHASES = Object.freeze({
      HIDDEN: 'HIDDEN',
      ENTER: 'ENTER',
      APPROACH: 'APPROACH',
      LOOK_UP: 'LOOK_UP',
      WAIT: 'WAIT',
      EXIT: 'EXIT',
      RESET: 'RESET',
    });

    if (!clusterEl || !frontCanvas || !stageEl) {
      return {
        PHASES,
        startCycle: (cfg) => {
          if (cfg && typeof cfg.onComplete === 'function') cfg.onComplete();
        },
        requestEarlyExit: () => {},
        setGazing: () => {},
        isFinished: () => true,
        relayout: () => {},
        getPhase: () => PHASES.HIDDEN,
        getState: () => PHASES.HIDDEN,
        getDebugActors: () => [],
      };
    }

    const frontCtx = frontCanvas.getContext('2d');
    const backCtx = backCanvas ? backCanvas.getContext('2d') : null;

    // 5 non-linear slots split across LEFT (2) and RIGHT (3), with wide independent stagger
    const ELF_DEFS = [
      {
        side: -1, layer: 'back', scaleMult: 0.82, gazeDir: 1,
        desktop: { u: 0.16, v: 0.855 }, mobile: { u: 0.13, v: 0.858 },
        delay: 0.15, enterDur: 1.80, approachDur: 1.80, lookUpDur: 0.65,
        waitDur: 4.9, exitDelay: 1.65, exitBeat: 0.28, turnDur: 0.28, exitDur: 2.80,
        curveLift: 16, arcHeight: 22,
      },
      {
        side: -1, layer: 'front', scaleMult: 1.00, gazeDir: 1,
        desktop: { u: 0.27, v: 0.968 }, mobile: { u: 0.25, v: 0.968 },
        delay: 1.85, enterDur: 1.80, approachDur: 1.80, lookUpDur: 0.65,
        waitDur: 4.6, exitDelay: 0.45, exitBeat: 0.28, turnDur: 0.28, exitDur: 2.70,
        curveLift: -10, arcHeight: 16,
      },
      {
        side: 1, layer: 'back', scaleMult: 0.83, gazeDir: -1,
        desktop: { u: 0.84, v: 0.858 }, mobile: { u: 0.86, v: 0.860 },
        delay: 1.05, enterDur: 1.85, approachDur: 1.85, lookUpDur: 0.65,
        waitDur: 4.7, exitDelay: 2.05, exitBeat: 0.28, turnDur: 0.28, exitDur: 2.85,
        curveLift: 14, arcHeight: 20,
      },
      {
        side: 1, layer: 'front', scaleMult: 0.96, gazeDir: -1,
        desktop: { u: 0.79, v: 0.936 }, mobile: { u: 0.76, v: 0.938 },
        delay: 2.55, enterDur: 1.75, approachDur: 1.75, lookUpDur: 0.65,
        waitDur: 4.5, exitDelay: 1.05, exitBeat: 0.28, turnDur: 0.28, exitDur: 2.70,
        curveLift: 6, arcHeight: 15,
      },
      {
        side: 1, layer: 'front', scaleMult: 1.04, gazeDir: -1,
        desktop: { u: 0.72, v: 0.972 }, mobile: { u: 0.67, v: 0.972 },
        delay: 3.65, enterDur: 1.65, approachDur: 1.65, lookUpDur: 0.65,
        waitDur: 4.4, exitDelay: 0.0, exitBeat: 0.25, turnDur: 0.28, exitDur: 2.60,
        curveLift: -12, arcHeight: 18,
      },
    ];

    let groupPhase = PHASES.HIDDEN;
    let rafId = 0;
    let lastTs = 0;
    let stageW = 1280;
    let stageH = 720;
    let stageLeft = 0;
    let dpr = 1;
    let baseScale = 1;
    let finished = true;
    let holdUntilExit = true;
    let cycleCompleteCb = null;

    const elves = ELF_DEFS.map((def, idx) => ({
      index: idx,
      def,
      phase: PHASES.HIDDEN,
      subPhase: 'idle',
      subElapsed: 0,
      travelElapsed: 0,
      x: def.side < 0 ? -60 : 1400,
      y: 400,
      startPt: { x: 0, y: 0 },
      ctrlPt: { x: 0, y: 0 },
      targetPt: { x: 0, y: 0 },
      exitStartPt: { x: 0, y: 0 },
      exitCtrlPt: { x: 0, y: 0 },
      exitEndPt: { x: 0, y: 0 },
      activeExitDur: def.exitDur,
      exitDelayRemaining: 0,
      facing: def.side < 0 ? 1 : -1,
      turnScaleX: 1,
      gazeAmount: 0,
      opacity: 1,
      stridePhase: idx * 0.85,
      idlePhase: idx * 0.7,
      blinkTimer: 1.8 + idx * 0.55,
      ringLevel: 0,
      ringPhase: 0,
      jumpPhase: 0,
      settled: false,
      exited: true,
    }));

    function measure() {
      const vw = global.innerWidth || 1280;
      const vh = global.innerHeight || 720;
      const sRect = typeof stageEl.getBoundingClientRect === 'function'
        ? stageEl.getBoundingClientRect()
        : { left: 0, top: 0, width: vw, height: vh };
      stageW = sRect.width > 0 ? sRect.width : (stageEl.clientWidth || vw);
      stageH = sRect.height > 0 ? sRect.height : (stageEl.clientHeight || vh);
      stageLeft = sRect.width > 0 ? sRect.left : 0;

      const cRect = typeof clusterEl.getBoundingClientRect === 'function'
        ? clusterEl.getBoundingClientRect()
        : { left: (stageW - (clusterEl.clientWidth || 400)) / 2, top: stageH - (clusterEl.clientHeight || 440) - 28, width: clusterEl.clientWidth || 400, height: clusterEl.clientHeight || 440 };

      const clusterW = cRect.width > 0 ? cRect.width : (clusterEl.clientWidth || 400);
      const clusterH = cRect.height > 0 ? cRect.height : (clusterEl.clientHeight || 440);
      const offsetX = cRect.width > 0 && sRect.width > 0 ? cRect.left - sRect.left : (stageW - clusterW) / 2;
      const offsetY = cRect.height > 0 && sRect.height > 0 ? cRect.top - sRect.top : stageH - clusterH - 28;

      dpr = Math.min(2, global.devicePixelRatio || 1);
      frontCanvas.width = Math.max(1, Math.round(stageW * dpr));
      frontCanvas.height = Math.max(1, Math.round(stageH * dpr));
      if (backCanvas) {
        backCanvas.width = frontCanvas.width;
        backCanvas.height = frontCanvas.height;
      }

      const treeH = clusterH / 1.1;
      const elfH = clamp(treeH * 0.088, 30, 56);
      baseScale = elfH / 44;
      const isMobile = vw <= 768;

      for (let i = 0; i < elves.length; i += 1) {
        const elf = elves[i];
        const def = elf.def;
        const slot = isMobile ? def.mobile : def.desktop;
        const s = baseScale * def.scaleMult;
        const edgeMargin = 48 * s;

        const targetX = offsetX + slot.u * clusterW;
        const targetY = offsetY + slot.v * clusterH;
        const startX = def.side < 0 ? -edgeMargin : stageW + edgeMargin;
        const startY = clamp(targetY - def.curveLift * s, 40, stageH - 12);

        elf.targetPt = { x: targetX, y: targetY };
        elf.startPt = { x: startX, y: startY };
        elf.ctrlPt = {
          x: lerp(startX, targetX, 0.56),
          y: lerp(startY, targetY, 0.35) - def.arcHeight * s,
        };
        elf.exitEndPt = {
          x: startX,
          y: clamp(targetY - def.curveLift * 0.5 * s, 40, stageH - 12),
        };
        elf.exitCtrlPt = {
          x: lerp(elf.exitStartPt.x, elf.exitEndPt.x, 0.5),
          y: lerp(elf.exitStartPt.y, elf.exitEndPt.y, 0.5) - def.arcHeight * 0.75 * s,
        };

        if (elf.phase === PHASES.LOOK_UP || elf.phase === PHASES.WAIT) {
          elf.x = targetX;
          elf.y = targetY;
        }
      }
    }

    function startLoop() {
      if (rafId) return;
      lastTs = 0;
      rafId = global.requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function clearCanvases() {
      if (frontCtx) frontCtx.clearRect(0, 0, frontCanvas.width, frontCanvas.height);
      if (backCtx && backCanvas) backCtx.clearRect(0, 0, backCanvas.width, backCanvas.height);
    }

    function drawLayerList(ctx, list, nowSec) {
      if (!ctx || list.length === 0) return;
      list.sort((a, b) => a.y - b.y);
      for (let i = 0; i < list.length; i += 1) {
        const elf = list[i];
        if (elf.phase === PHASES.HIDDEN || elf.opacity <= 0.01) continue;
        drawChibiSantaActor(ctx, elf, {
          scale: baseScale * elf.def.scaleMult,
          footBaseY: elf.y,
          isRunning: (elf.phase === PHASES.ENTER && elf.subPhase === 'travel') ||
            elf.phase === PHASES.APPROACH ||
            (elf.phase === PHASES.EXIT && elf.subPhase === 'exit_walk'),
          isCelebrating: false,
          reducedMotion,
          nowSec,
          gazeAmount: elf.gazeAmount,
          gazeDir: elf.def.gazeDir,
          turnScaleX: elf.turnScaleX,
          alpha: elf.opacity,
        });
      }
    }

    function drawAll(nowSec) {
      if (frontCtx) {
        frontCtx.save();
        frontCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        frontCtx.clearRect(0, 0, stageW, stageH);
      }
      if (backCtx) {
        backCtx.save();
        backCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        backCtx.clearRect(0, 0, stageW, stageH);
      }

      const backList = [];
      const frontList = [];
      for (let i = 0; i < elves.length; i += 1) {
        if (elves[i].def.layer === 'back') backList.push(elves[i]);
        else frontList.push(elves[i]);
      }

      if (backCtx) {
        drawLayerList(backCtx, backList, nowSec);
        drawLayerList(frontCtx, frontList, nowSec);
      } else {
        drawLayerList(frontCtx, backList.concat(frontList), nowSec);
      }

      if (frontCtx) frontCtx.restore();
      if (backCtx) backCtx.restore();
    }

    function computeGroupPhase() {
      let hasEnter = false;
      let hasApproach = false;
      let hasLookUp = false;
      let hasWait = false;
      let hasExit = false;
      let activeCount = 0;

      for (let i = 0; i < elves.length; i += 1) {
        const p = elves[i].phase;
        if (p === PHASES.HIDDEN || p === PHASES.RESET) continue;
        activeCount += 1;
        if (p === PHASES.ENTER) hasEnter = true;
        else if (p === PHASES.APPROACH) hasApproach = true;
        else if (p === PHASES.LOOK_UP) hasLookUp = true;
        else if (p === PHASES.WAIT) hasWait = true;
        else if (p === PHASES.EXIT) hasExit = true;
      }

      if (activeCount === 0) return PHASES.HIDDEN;
      if (hasExit && !hasEnter && !hasApproach && !hasLookUp && !hasWait) return PHASES.EXIT;
      if (hasApproach) return PHASES.APPROACH;
      if (hasEnter) return PHASES.ENTER;
      if (hasLookUp) return PHASES.LOOK_UP;
      if (hasWait) return PHASES.WAIT;
      return PHASES.EXIT;
    }

    function performReset(notify) {
      stopLoop();
      groupPhase = PHASES.HIDDEN;
      finished = true;
      for (let i = 0; i < elves.length; i += 1) {
        const elf = elves[i];
        elf.phase = PHASES.HIDDEN;
        elf.subPhase = 'idle';
        elf.subElapsed = 0;
        elf.travelElapsed = 0;
        elf.gazeAmount = 0;
        elf.turnScaleX = 1;
        elf.exitDelayRemaining = 0;
        elf.opacity = 0;
        elf.settled = false;
        elf.exited = true;
        elf.x = elf.startPt.x;
        elf.y = elf.startPt.y;
      }
      clearCanvases();
      const cb = cycleCompleteCb;
      cycleCompleteCb = null;
      if (notify && typeof cb === 'function') {
        cb();
      }
    }

    function startCycle(cfg) {
      const optionsObj = typeof cfg === 'function' ? { onComplete: cfg } : (cfg || {});
      measure();
      cycleCompleteCb = typeof optionsObj.onComplete === 'function' ? optionsObj.onComplete : null;
      holdUntilExit = optionsObj.holdUntilExit !== undefined ? Boolean(optionsObj.holdUntilExit) : true;
      finished = false;

      for (let i = 0; i < elves.length; i += 1) {
        const elf = elves[i];
        const def = elf.def;
        elf.subElapsed = 0;
        elf.travelElapsed = 0;
        elf.turnScaleX = 1;
        elf.stridePhase = i * 0.85;

        if (reducedMotion) {
          elf.x = elf.targetPt.x;
          elf.y = elf.targetPt.y;
          elf.facing = def.gazeDir;
          elf.gazeAmount = 1;
          elf.opacity = 0;
          elf.settled = true;
          elf.exited = false;
          elf.phase = PHASES.LOOK_UP;
          elf.subPhase = 'reduced_in';
        } else {
          elf.x = elf.startPt.x;
          elf.y = elf.startPt.y;
          elf.facing = def.side < 0 ? 1 : -1;
          elf.gazeAmount = 0;
          elf.opacity = 1;
          elf.settled = false;
          elf.exited = false;
          elf.phase = PHASES.ENTER;
          elf.subPhase = 'delay';
        }
      }

      groupPhase = reducedMotion ? PHASES.LOOK_UP : PHASES.ENTER;
      drawAll(0);
      startLoop();
    }

    function requestEarlyExit() {
      if (groupPhase === PHASES.HIDDEN || groupPhase === PHASES.RESET) return;
      let anyVisibleExiting = false;

      for (let i = 0; i < elves.length; i += 1) {
        const elf = elves[i];
        const def = elf.def;
        if (elf.phase === PHASES.HIDDEN || elf.phase === PHASES.EXIT) {
          if (elf.phase === PHASES.EXIT) anyVisibleExiting = true;
          continue;
        }
        if (reducedMotion) {
          elf.phase = PHASES.EXIT;
          elf.subPhase = 'reduced_out';
          elf.subElapsed = 0;
          elf.exitDelayRemaining = 0;
          anyVisibleExiting = true;
          continue;
        }
        if (elf.phase === PHASES.ENTER && elf.subPhase === 'delay') {
          // Still off-screen waiting to enter: retire silently
          elf.phase = PHASES.HIDDEN;
          elf.subPhase = 'idle';
          elf.exited = true;
          continue;
        }

        const wasGazing = elf.phase === PHASES.LOOK_UP || elf.phase === PHASES.WAIT;
        const s = baseScale * def.scaleMult;
        elf.exitStartPt = { x: elf.x, y: elf.y };
        elf.exitCtrlPt = {
          x: lerp(elf.x, elf.exitEndPt.x, 0.5),
          y: lerp(elf.y, elf.exitEndPt.y, 0.5) - def.arcHeight * 0.75 * s,
        };
        const fullSpan = Math.max(40, Math.abs(elf.exitEndPt.x - elf.targetPt.x));
        const curSpan = Math.abs(elf.exitEndPt.x - elf.x);
        elf.activeExitDur = clamp((curSpan / fullSpan) * def.exitDur, 1.2, def.exitDur + 0.25);
        elf.exitDelayRemaining = wasGazing ? (def.exitDelay || 0) : 0;

        elf.phase = PHASES.EXIT;
        elf.subElapsed = 0;
        if (elf.gazeAmount > 0.05) {
          elf.subPhase = 'beat';
        } else if (elf.facing !== def.side) {
          elf.subPhase = 'turn';
        } else {
          elf.subPhase = 'exit_walk';
        }
        anyVisibleExiting = true;
      }

      if (!anyVisibleExiting) {
        performReset(true);
      } else {
        groupPhase = PHASES.EXIT;
        startLoop();
      }
    }

    function setGazing(active) {
      if (active) startCycle();
      else requestEarlyExit();
    }

    function tick(ts) {
      rafId = 0;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      const nowSec = ts / 1000;

      if (groupPhase === PHASES.HIDDEN) {
        clearCanvases();
        return;
      }

      let allHidden = true;

      for (let i = 0; i < elves.length; i += 1) {
        const elf = elves[i];
        const def = elf.def;
        const s = baseScale * def.scaleMult;

        if (elf.phase === PHASES.HIDDEN) continue;
        allHidden = false;

        elf.blinkTimer -= dt;
        if (elf.blinkTimer <= 0) {
          elf.blinkTimer = 2.6 + Math.random() * 3.6;
        }

        if (reducedMotion) {
          elf.subElapsed += dt;
          if (elf.subPhase === 'reduced_in') {
            const u = clamp(elf.subElapsed / 0.45, 0, 1);
            elf.opacity = easeInOutCubic(u);
            if (u >= 1) {
              elf.phase = PHASES.WAIT;
              elf.subPhase = 'reduced_wait';
              elf.subElapsed = 0;
            }
          } else if (elf.subPhase === 'reduced_wait') {
            elf.opacity = 1;
            if (!holdUntilExit && elf.subElapsed >= 4.5) {
              elf.phase = PHASES.EXIT;
              elf.subPhase = 'reduced_out';
              elf.subElapsed = 0;
            }
          } else if (elf.subPhase === 'reduced_out') {
            const u = clamp(elf.subElapsed / 0.45, 0, 1);
            elf.opacity = 1 - easeInOutCubic(u);
            if (u >= 1) {
              elf.phase = PHASES.HIDDEN;
              elf.exited = true;
            }
          }
          continue;
        }

        if (elf.phase === PHASES.ENTER || elf.phase === PHASES.APPROACH) {
          if (elf.subPhase === 'delay') {
            elf.subElapsed += dt;
            if (elf.subElapsed >= def.delay) {
              elf.subPhase = 'travel';
              elf.travelElapsed = 0;
            }
          } else {
            elf.travelElapsed += dt;
            const totalDur = def.enterDur + def.approachDur;
            const rawU = clamp(elf.travelElapsed / totalDur, 0, 1);
            const easedU = easeInOutCubic(rawU);

            const prevX = elf.x;
            const prevY = elf.y;
            const pt = evalQuadBezierXY(elf.startPt, elf.ctrlPt, elf.targetPt, easedU);
            elf.x = pt.x;
            elf.y = pt.y;
            const stepPx = Math.hypot(elf.x - prevX, elf.y - prevY);
            elf.facing = def.side < 0 ? 1 : -1;
            elf.stridePhase += (stepPx / Math.max(6, 12 * s)) * Math.PI;
            elf.phase = elf.travelElapsed < def.enterDur ? PHASES.ENTER : PHASES.APPROACH;

            if (rawU >= 1) {
              elf.x = elf.targetPt.x;
              elf.y = elf.targetPt.y;
              elf.settled = true;
              elf.phase = PHASES.LOOK_UP;
              elf.subPhase = 'look_up';
              elf.subElapsed = 0;
            }
          }
        } else if (elf.phase === PHASES.LOOK_UP) {
          elf.subElapsed += dt;
          const u = clamp(elf.subElapsed / def.lookUpDur, 0, 1);
          elf.gazeAmount = easeInOutCubic(u);
          if (u >= 1) {
            elf.gazeAmount = 1;
            elf.phase = PHASES.WAIT;
            elf.subPhase = 'wait';
            elf.subElapsed = 0;
          }
        } else if (elf.phase === PHASES.WAIT) {
          elf.subElapsed += dt;
          elf.gazeAmount = 1;
          if (!holdUntilExit && elf.subElapsed >= def.waitDur) {
            elf.exitStartPt = { x: elf.x, y: elf.y };
            elf.exitCtrlPt = {
              x: lerp(elf.x, elf.exitEndPt.x, 0.5),
              y: lerp(elf.y, elf.exitEndPt.y, 0.5) - def.arcHeight * 0.75 * s,
            };
            elf.activeExitDur = def.exitDur;
            elf.exitDelayRemaining = 0;
            elf.phase = PHASES.EXIT;
            elf.subPhase = 'beat';
            elf.subElapsed = 0;
          }
        } else if (elf.phase === PHASES.EXIT) {
          if (elf.exitDelayRemaining > 0) {
            elf.exitDelayRemaining = Math.max(0, elf.exitDelayRemaining - dt);
            continue;
          }
          elf.subElapsed += dt;
          if (elf.subPhase === 'beat') {
            const u = clamp(elf.subElapsed / def.exitBeat, 0, 1);
            elf.gazeAmount = 1 - easeInOutCubic(u);
            if (u >= 1) {
              elf.gazeAmount = 0;
              elf.subPhase = 'turn';
              elf.subElapsed = 0;
            }
          } else if (elf.subPhase === 'turn') {
            const u = clamp(elf.subElapsed / def.turnDur, 0, 1);
            if (u < 0.5) {
              elf.turnScaleX = lerp(1, 0.24, easeInOutCubic(u * 2));
              elf.facing = def.side < 0 ? 1 : -1;
            } else {
              elf.facing = def.side;
              elf.turnScaleX = lerp(0.24, 1, easeInOutCubic((u - 0.5) * 2));
            }
            if (u >= 1) {
              elf.turnScaleX = 1;
              elf.facing = def.side;
              elf.subPhase = 'exit_walk';
              elf.subElapsed = 0;
            }
          } else if (elf.subPhase === 'exit_walk') {
            const u = clamp(elf.subElapsed / elf.activeExitDur, 0, 1);
            const e = easeInOutCubic(u);
            const prevX = elf.x;
            const prevY = elf.y;
            const pt = evalQuadBezierXY(elf.exitStartPt, elf.exitCtrlPt, elf.exitEndPt, e);
            elf.x = pt.x;
            elf.y = pt.y;
            const stepPx = Math.hypot(elf.x - prevX, elf.y - prevY);
            elf.stridePhase += (stepPx / Math.max(6, 12 * s)) * Math.PI;

            const offLeft = def.side < 0 && elf.x <= -32 * s;
            const offRight = def.side > 0 && elf.x >= stageW + 32 * s;
            if (u >= 1 && (offLeft || offRight)) {
              elf.phase = PHASES.HIDDEN;
              elf.exited = true;
            }
          }
        }
      }

      const nextGroupPhase = computeGroupPhase();
      if (allHidden || nextGroupPhase === PHASES.HIDDEN) {
        groupPhase = PHASES.RESET;
        performReset(true);
        return;
      }

      groupPhase = nextGroupPhase;
      drawAll(nowSec);
      rafId = global.requestAnimationFrame(tick);
    }

    function relayout() {
      measure();
      if (groupPhase !== PHASES.HIDDEN) {
        drawAll(0);
      }
    }

    return {
      PHASES,
      startCycle,
      requestEarlyExit,
      setGazing,
      relayout,
      isFinished: () => finished && groupPhase === PHASES.HIDDEN,
      getPhase: () => groupPhase,
      getState: () => groupPhase,
      getDebugActors: () =>
        elves.map((elf) => ({
          index: elf.index,
          side: elf.def.side < 0 ? 'left' : 'right',
          layer: elf.def.layer,
          phase: elf.phase,
          subPhase: elf.subPhase,
          x: Number((stageLeft + elf.x).toFixed(1)),
          stageX: Number(elf.x.toFixed(1)),
          y: Number(elf.y.toFixed(1)),
          gazeAmount: Number(elf.gazeAmount.toFixed(2)),
          facing: elf.facing,
        })),
    };
  }

  global.ElfChoir = { init, createGazeGroup };
})(window);
