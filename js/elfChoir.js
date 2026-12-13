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

  function isEligibleViewport() {
    if (typeof global.matchMedia !== 'function') return false;
    return global.matchMedia('(hover: hover) and (pointer: fine)').matches && global.innerWidth > 768;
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
      const s = elfScale;
      const isRunning =
        (state === STATES.ENTERING && !elf.settled) ||
        (state === STATES.EXITING && !elf.exited && elf.exitDelay <= 0);
      const isCelebrating = state === STATES.CELEBRATING;

      const ringBoost = elf.ringLevel;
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

      // Ground contact snow shadow
      ctx.save();
      const shadowScale = clamp(1 - jump / (28 * s), 0.55, 1);
      ctx.fillStyle = `rgba(7, 20, 38, ${(0.44 * shadowScale).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 1.5 * s, 9.5 * s * shadowScale, 3.1 * s * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm gold glow when ringing or celebrating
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

      // Subtle coat shading on right side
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

      // Left arm (waves during celebration)
      ctx.save();
      ctx.translate(-8.2 * s, -17.2 * s);
      const leftArmAngle = isCelebrating && !reducedMotion
        ? -2.1 + Math.sin(nowSec * 11 + elf.index) * 0.45
        : isRunning
          ? Math.sin(elf.stridePhase) * 0.5
          : 0.25;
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

      // Round rosy chibi head
      const headY = -27.5 * s;
      ctx.fillStyle = '#ffdfc4';
      ctx.beginPath();
      ctx.arc(0, headY, 8.6 * s, 0, Math.PI * 2);
      ctx.fill();

      // Rosy cheeks
      ctx.fillStyle = 'rgba(235, 118, 124, 0.48)';
      ctx.beginPath();
      ctx.ellipse(-4.4 * s, headY + 1.5 * s, 2.1 * s, 1.3 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(4.4 * s, headY + 1.5 * s, 2.1 * s, 1.3 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute fluffy cloud beard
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

      // Crisp dot eyes (or cheerful ^ ^ eyes during celebration / natural blink)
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
        ctx.beginPath();
        ctx.arc(-3.0 * s, headY - 0.7 * s, 1.25 * s, 0, Math.PI * 2);
        ctx.arc(3.0 * s, headY - 0.7 * s, 1.25 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Red Santa hat with bouncy tip & white pom-pom
      const pomLag = isRunning ? -elf.facing * 2.5 * s : Math.sin(nowSec * 3.1 + elf.idlePhase) * 0.9 * s;
      ctx.fillStyle = '#cf2a38';
      ctx.beginPath();
      ctx.moveTo(-8.8 * s, headY - 4.2 * s);
      ctx.quadraticCurveTo(-4 * s, headY - 15.5 * s, 2.5 * s + pomLag, headY - 16.8 * s);
      ctx.quadraticCurveTo(8.5 * s, headY - 11 * s, 8.8 * s, headY - 4.2 * s);
      ctx.closePath();
      ctx.fill();

      // White hat fur brim
      ctx.fillStyle = '#faf7f1';
      ctx.beginPath();
      ctx.roundRect(-9.4 * s, headY - 6.4 * s, 18.8 * s, 3.6 * s, 1.8 * s);
      ctx.fill();

      // White pom-pom
      ctx.beginPath();
      ctx.arc(4.0 * s + pomLag, headY - 16.0 * s, 2.8 * s, 0, Math.PI * 2);
      ctx.fill();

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

      // Handbell handle + brass bell dome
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

      // Bell rim & specular highlight
      ctx.fillStyle = '#b9832e';
      ctx.fillRect(-3.4 * s, 2.0 * s, 6.8 * s, 0.9 * s);
      ctx.fillStyle = '#fff3ca';
      ctx.beginPath();
      ctx.ellipse(-0.9 * s, -0.4 * s, 0.7 * s, 1.5 * s, -0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      ctx.restore();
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

  global.ElfChoir = { init };
})(window);
