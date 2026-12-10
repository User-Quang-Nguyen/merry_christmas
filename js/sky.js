/*
 * Night-sky ambience: Santa's sleigh flyby (with a restrained golden trail)
 * and the cabin chimney smoke. Everything runs inside requestAnimationFrame
 * with dt-based timing, so hidden tabs never stack up flybys.
 */
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function bezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  }

  function sizeCanvas(canvas, ctx, w, h) {
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------------------------------------------------------------------- */
  function createSleighFlyby({ canvas, moonEl, mastheadEl, art, reducedMotion }) {
    if (!canvas || !art || !art.src) return { schedule() {}, flyNow() {} };
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.decoding = 'async';
    img.src = art.src;

    let W = global.innerWidth;
    let H = global.innerHeight;
    sizeCanvas(canvas, ctx, W, H);

    let flight = null; // { t, duration, p0..p3, width }
    let countdown = Infinity;
    let particles = [];
    let last = 0;
    let running = false;
    let sleighPose = null;

    function planFlight() {
      const vw = global.innerWidth;
      const vh = global.innerHeight;
      const m = moonEl ? moonEl.getBoundingClientRect() : { left: vw * 0.12, top: vh * 0.08, width: 120, height: 120 };
      const R = Math.max(18, m.width / 2);
      const M = { x: m.left + m.width / 2, y: m.top + m.height / 2 };
      const head = mastheadEl ? mastheadEl.getBoundingClientRect() : { left: vw * 0.3, right: vw * 0.7, bottom: vh * 0.18 };
      const width = clamp(vw * 0.095, 92, 190);
      const aspect = img.naturalWidth && img.naturalHeight ? img.naturalHeight / img.naturalWidth : 0.36;

      let p0;
      let p1;
      let p2;
      let p3;
      const desktopClear = vw >= 769 && M.x + R * 1.1 < head.left;
      if (desktopClear) {
        // Desktop / Laptop: rise smoothly from the left sky, cross directly across the full moon,
        // and arc upward out of the upper-left sky without touching the masthead text.
        const exitX = Math.min(M.x + R * 2.7, head.left - width * 0.2);
        p0 = { x: -width * 1.15, y: M.y + R * 2.5 };
        p1 = { x: M.x - R * 1.8, y: M.y + R * 1.45 };
        p2 = { x: M.x + R * 0.55, y: M.y + R * 0.05 };
        p3 = { x: exitX, y: -width * aspect * 1.6 };
      } else {
        // Narrow / Mobile screens: gentle arc right across the moon below the masthead.
        const bandY = Math.max(M.y, head.bottom + width * aspect * 0.72);
        p0 = { x: -width * 1.2, y: bandY + R * 1.25 };
        p1 = { x: vw * 0.16, y: bandY + R * 0.1 };
        p2 = { x: vw * 0.62, y: bandY - R * 0.55 };
        p3 = { x: vw + width * 1.25, y: bandY - R * 1.4 };
      }
      return { t: 0, duration: vw < 768 ? 6400 : 7600, p0, p1, p2, p3, width, aspect };
    }

    function flyNow() {
      if (reducedMotion || !img.complete || !img.naturalWidth) return;
      flight = planFlight();
      ensureRunning();
    }

    function schedule(firstDelayMs) {
      countdown = firstDelayMs;
      ensureRunning();
    }

    function ensureRunning() {
      if (running) return;
      running = true;
      last = 0;
      global.requestAnimationFrame(frame);
    }

    function drawSleigh(pos, angle, width, aspect, time) {
      const h = width * aspect;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(angle);
      const parts = art.parts && art.parts.length ? art.parts : [{ x0: 0, x1: 1, phase: 0, amp: 0 }];
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      parts.forEach((p) => {
        const sx = p.x0 * iw;
        const sw = (p.x1 - p.x0) * iw;
        const dx = -width / 2 + p.x0 * width;
        const dw = (p.x1 - p.x0) * width;
        const bob = Math.sin(time / 155 + (p.phase || 0)) * (p.amp || 0) * h;
        ctx.drawImage(img, sx, 0, sw, ih, dx, -h / 2 + bob, dw + 0.6, h);
      });
      ctx.restore();
    }

    function frame(now) {
      const dt = Math.min(64, last ? now - last : 16);
      last = now;
      ctx.clearRect(0, 0, W, H);

      if (!flight && Number.isFinite(countdown)) {
        countdown -= dt;
        if (countdown <= 0) {
          countdown = 25000 + Math.random() * 10000;
          flyNow();
        }
      }

      if (flight) {
        flight.t += dt / flight.duration;
        const t = clamp(flight.t, 0, 1);
        const pos = bezier(flight.p0, flight.p1, flight.p2, flight.p3, t);
        const ahead = bezier(flight.p0, flight.p1, flight.p2, flight.p3, clamp(t + 0.01, 0, 1));
        const angle = clamp(Math.atan2(ahead.y - pos.y, ahead.x - pos.x), -0.5, 0.5);
        const floatY = Math.sin(now / 520) * flight.width * 0.02;
        const p = { x: pos.x, y: pos.y + floatY };

        // Restrained golden trail emitted right from the rear tip of the sleigh runners
        const tail = art.trail || [0.05, 0.85];
        const ldx = (tail[0] - 0.5) * flight.width;
        const ldy = (tail[1] - 0.5) * flight.width * flight.aspect;
        const tx = p.x + Math.cos(angle) * ldx - Math.sin(angle) * ldy;
        const ty = p.y + Math.sin(angle) * ldx + Math.cos(angle) * ldy;
        for (let i = 0; i < 2; i += 1) {
          particles.push({
            x: tx + (Math.random() - 0.5) * 6,
            y: ty + (Math.random() - 0.5) * 4,
            vx: -0.012 + (Math.random() - 0.5) * 0.02,
            vy: 0.006 + Math.random() * 0.012,
            r: 0.8 + Math.random() * 1.6,
            life: 1,
            decay: 1 / (900 + Math.random() * 900),
          });
        }
        sleighPose = { p, angle, width: flight.width, aspect: flight.aspect };
        if (flight.t >= 1) flight = null;
      }

      if (particles.length) {
        ctx.globalCompositeOperation = 'lighter';
        const next = [];
        for (let i = 0; i < particles.length; i += 1) {
          const q = particles[i];
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.life -= q.decay * dt;
          if (q.life <= 0) continue;
          next.push(q);
          const a = q.life * 0.75;
          const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r * 3);
          g.addColorStop(0, `rgba(255, 244, 210, ${a})`);
          g.addColorStop(0.4, `rgba(231, 189, 115, ${a * 0.6})`);
          g.addColorStop(1, 'rgba(231, 189, 115, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        particles = next.length > 140 ? next.slice(next.length - 140) : next;
        ctx.globalCompositeOperation = 'source-over';
      }

      // The sleigh is painted after its trail so the sparkles stay behind the runners
      if (sleighPose) {
        drawSleigh(sleighPose.p, sleighPose.angle, sleighPose.width, sleighPose.aspect, now);
        sleighPose = null;
      }

      global.requestAnimationFrame(frame);
    }

    global.addEventListener('resize', () => {
      W = global.innerWidth;
      H = global.innerHeight;
      sizeCanvas(canvas, ctx, W, H);
      if (flight) {
        const t = flight.t;
        flight = planFlight();
        flight.t = t;
      }
    });

    return { schedule, flyNow, isFlying: () => !!flight };
  }

  /* ---------------------------------------------------------------------- */
  function createChimneySmoke({ canvas, reducedMotion }) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = canvas.clientWidth || 120;
    let h = canvas.clientHeight || 200;
    sizeCanvas(canvas, ctx, w, h);
    const puffs = [];
    let spawn = 0;
    let last = 0;

    function addPuff(age = 0) {
      puffs.push({
        x: w * 0.5 + (Math.random() - 0.5) * 3,
        y: h - 2,
        r: w * 0.05,
        life: 0,
        maxLife: 5200 + Math.random() * 2200,
        drift: 0.004 + Math.random() * 0.004,
        rise: 0.018 + Math.random() * 0.008,
        wobble: Math.random() * Math.PI * 2,
      });
      if (age) {
        const p = puffs[puffs.length - 1];
        for (let i = 0; i < age; i += 16) step(p, 16);
      }
    }

    function step(p, dt) {
      p.life += dt;
      p.y -= p.rise * dt * (h / 200);
      p.x += p.drift * dt * (w / 120) + Math.sin(p.life / 900 + p.wobble) * 0.04;
      p.r += 0.0042 * dt * (w / 120);
    }

    // Pre-warm so the smoke column already exists on first paint
    for (let i = 0; i < 9; i += 1) addPuff(i * 650);

    function frame(now) {
      const dt = Math.min(64, last ? now - last : 16);
      last = now;
      spawn += dt;
      if (spawn > 620) {
        spawn = 0;
        addPuff();
      }
      ctx.clearRect(0, 0, w, h);
      for (let i = puffs.length - 1; i >= 0; i -= 1) {
        const p = puffs[i];
        step(p, dt);
        const k = p.life / p.maxLife;
        if (k >= 1) {
          puffs.splice(i, 1);
          continue;
        }
        const a = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 0.2 * (1 - k * 0.4);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, `rgba(214, 222, 234, ${a})`);
        g.addColorStop(0.55, `rgba(178, 192, 212, ${a * 0.55})`);
        g.addColorStop(1, 'rgba(160, 176, 200, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reducedMotion) global.requestAnimationFrame(frame);
    }

    global.addEventListener('resize', () => {
      w = canvas.clientWidth || w;
      h = canvas.clientHeight || h;
      sizeCanvas(canvas, ctx, w, h);
    });

    global.requestAnimationFrame(frame);
  }

  global.SkyAmbience = { createSleighFlyby, createChimneySmoke };
})(window);
