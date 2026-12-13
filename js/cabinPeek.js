/*
 * "Santa's Home — The Warmth Behind the Window"
 * Full-Viewport 2.5D Layered Cottage Window Engine.
 *
 * Strictly avoids primitive CSS/vector room geometry or artificial geometric flames.
 * Loads cohesive painterly environment & window assets defined in CABIN_ART.interior
 * (with graceful heavy-frosted glass hearth-glow silhouette if assets are pending),
 * and adds slow, relaxing ambient animations:
 *   - Painterly fire sprite loop (if fireStripSrc is present) & gentle rising hearth embers
 *   - Subtle dynamic firelight reflected locally on nearby wooden floor surfaces
 *   - Delicate translucent steam rising from the hot cocoa cup
 *   - Gentle fairy-light twinkling on the indoor Christmas tree & mantel garland
 *   - Slow swirling snow motes strictly inside the glass dome of the snow globe
 *   - Exterior-only winter snowfall outside the windowpane
 *   - Multi-plane 2.5D foreground/background pointer parallax
 *   - GPU-safe cinematic zoom in/out centered on the cabin's illuminated window
 */
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function probeOptionalImage(src, onReady) {
    if (!src) return;
    const probe = new Image();
    probe.decoding = 'async';
    probe.onload = () => {
      if (probe.naturalWidth > 0) onReady(probe);
    };
    probe.onerror = () => {
      // Asset not dropped into assets/scene/ yet; stay quietly in frosted-glass silhouette mode
    };
    probe.src = src;
  }

  function init(options) {
    const {
      cabinTrigger,
      cabinImg,
      cameraRig,
      peekSection,
      returnBtn,
      reducedMotion = false,
      onEnter,
      onLeave,
      isBusy,
    } = options;

    if (!cabinTrigger || !peekSection || !cameraRig) {
      return { isOpen: () => false, open: () => {}, close: () => {}, hasInteriorArt: () => false };
    }

    const interiorCfg = (global.CABIN_ART && global.CABIN_ART.interior) || {};
    const anchors = interiorCfg.anchors || {
      hearth: { u: 0.48, v: 0.59, w: 0.16, h: 0.21 },
      cocoaSteam: { u: 0.77, v: 0.67 },
      snowGlobe: { u: 0.835, v: 0.685, r: 0.042 },
      treeLights: [],
      mantelLights: [],
    };

    const interiorImgEl = document.getElementById('cabin-interior-img');
    const frostedFallbackEl = document.getElementById('cabin-frosted-fallback');
    const windowFrameImgEl = document.getElementById('cabin-window-frame-img');
    const naturalSillEl = document.getElementById('cabin-natural-sill');
    const localizedLightEl = document.getElementById('hearth-localized-light');
    const interiorFxCanvas = document.getElementById('cabin-interior-fx');
    const exteriorSnowCanvas = document.getElementById('cabin-exterior-snow');
    const planes = Array.from(peekSection.querySelectorAll('.peek-plane'));

    const fxCtx = interiorFxCanvas ? interiorFxCanvas.getContext('2d') : null;
    const snowCtx = exteriorSnowCanvas ? exteriorSnowCanvas.getContext('2d') : null;

    let hasRoomArt = false;
    let fireStripImg = null;
    const fireFrameCount = Math.max(1, Number(interiorCfg.fireStripFrames) || 6);

    // The room artwork is large and only used after the visitor opens the cabin.
    // Keep it out of the initial page-load/decode burst and request it once on demand.
    let interiorAssetsRequested = false;
    function loadInteriorAssets() {
      if (interiorAssetsRequested) return;
      interiorAssetsRequested = true;

      probeOptionalImage(interiorCfg.roomSrc, (img) => {
        hasRoomArt = true;
        if (interiorImgEl) {
          interiorImgEl.src = img.src;
          interiorImgEl.classList.remove('hidden');
        }
        if (frostedFallbackEl) {
          frostedFallbackEl.classList.add('hidden');
        }
      });

      probeOptionalImage(interiorCfg.windowFrameSrc, (img) => {
        if (windowFrameImgEl) {
          windowFrameImgEl.src = img.src;
          windowFrameImgEl.classList.remove('hidden');
        }
        if (naturalSillEl) {
          naturalSillEl.classList.add('hidden');
        }
      });

      probeOptionalImage(interiorCfg.fireStripSrc, (img) => {
        fireStripImg = img;
      });
    }

    let open = false;
    let transitioning = false;
    let rafId = 0;
    let lastMs = 0;
    let elapsedSec = 0;

    let fxW = 1;
    let fxH = 1;
    let snowW = 1;
    let snowH = 1;
    let dpr = 1;

    // Gentle interior & exterior ambient particle pools
    const embers = [];
    const steamWisps = [];
    const globeSnow = Array.from({ length: 22 }, (_, i) => ({
      angle: (i / 22) * Math.PI * 2,
      rad: 0.14 + (i % 6) * 0.14,
      speed: 0.22 + (i % 4) * 0.08,
      phase: i * 1.13,
      size: 0.9 + (i % 3) * 0.45,
    }));
    const twinklePoints = [
      ...(anchors.treeLights || []).map(([u, v], i) => ({ u, v, phase: i * 0.85, speed: 0.9 + (i % 3) * 0.28, r: 9 })),
      ...(anchors.mantelLights || []).map(([u, v], i) => ({ u, v, phase: 2.1 + i * 0.95, speed: 0.8 + (i % 3) * 0.24, r: 7.5 })),
    ];
    let exteriorFlakes = [];

    // 2.5D foreground/background pointer parallax + portrait touch look-around
    let targetPX = 0;
    let targetPY = 0;
    let curPX = 0;
    let curPY = 0;
    let mobileFocusX = 0.54;
    let targetMobileFocusX = 0.54;
    let touchDragStartX = null;
    let touchStartFocusX = 0.54;

    function resizeCanvases() {
      dpr = Math.min(global.devicePixelRatio || 1, 2);

      if (interiorFxCanvas && fxCtx) {
        const r = interiorFxCanvas.getBoundingClientRect();
        fxW = Math.max(320, Math.round(r.width || global.innerWidth));
        fxH = Math.max(240, Math.round(r.height || global.innerHeight));
        interiorFxCanvas.width = Math.round(fxW * dpr);
        interiorFxCanvas.height = Math.round(fxH * dpr);
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      if (exteriorSnowCanvas && snowCtx) {
        const sr = exteriorSnowCanvas.getBoundingClientRect();
        snowW = Math.max(320, Math.round(sr.width || global.innerWidth));
        snowH = Math.max(240, Math.round(sr.height || global.innerHeight));
        exteriorSnowCanvas.width = Math.round(snowW * dpr);
        exteriorSnowCanvas.height = Math.round(snowH * dpr);
        snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const count = Math.min(72, Math.max(34, Math.floor((snowW * snowH) / 26000)));
        exteriorFlakes = Array.from({ length: count }, () => ({
          x: Math.random() * snowW,
          y: Math.random() * snowH,
          r: 1.1 + Math.random() * 2.5,
          vy: 18 + Math.random() * 28,
          swayAmp: 8 + Math.random() * 14,
          swayFreq: 0.45 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.18 + Math.random() * 0.34,
        }));
      }
    }

    /**
     * Computes cover-fit mapping for normalized (0..1) artwork coordinates onto (fxW, fxH)
     * so interior ambient details stay locked to the illustration at any aspect ratio.
     */
    function artToCanvas(u, v) {
      const artAspect =
        hasRoomArt && interiorImgEl && interiorImgEl.naturalWidth > 0
          ? interiorImgEl.naturalWidth / interiorImgEl.naturalHeight
          : 16 / 9;
      const viewAspect = fxW / Math.max(1, fxH);
      let drawW = fxW;
      let drawH = fxH;
      let offX = 0;
      let offY = 0;
      const focusX = fxW <= 768 ? mobileFocusX : 0.5;
      const focusY = 0.54;

      if (viewAspect > artAspect) {
        drawW = fxW;
        drawH = fxW / artAspect;
        offY = (fxH - drawH) * focusY;
      } else {
        drawH = fxH;
        drawW = fxH * artAspect;
        offX = (fxW - drawW) * focusX;
      }
      return {
        x: offX + u * drawW,
        y: offY + v * drawH,
        scale: drawH,
      };
    }

    function renderFrame(nowMs) {
      const dt = Math.min(0.05, lastMs ? (nowMs - lastMs) * 0.001 : 0.016);
      lastMs = nowMs;
      elapsedSec += dt;

      // 1. Subtle dynamic firelight flicker on nearby room surfaces
      if (localizedLightEl && !reducedMotion) {
        const flicker =
          0.84 +
          0.09 * Math.sin(elapsedSec * 4.3) +
          0.05 * Math.sin(elapsedSec * 7.9 + 1.2) +
          0.03 * Math.cos(elapsedSec * 12.4);
        localizedLightEl.style.opacity = clamp(flicker, 0.68, 1).toFixed(3);
      }

      // 2. Interior Ambient Animations (active in full clarity when room art is present;
      //    softly restrained hearth ember shimmer when in frosted-glass fallback)
      if (fxCtx) {
        fxCtx.clearRect(0, 0, fxW, fxH);

        const hearthPos = artToCanvas(anchors.hearth.u, anchors.hearth.v);
        const hearthW = anchors.hearth.w * hearthPos.scale * (16 / 9);
        const hearthH = anchors.hearth.h * hearthPos.scale;

        // Optional painterly fire sprite strip cross-fade (zero geometric shapes)
        if (hasRoomArt && fireStripImg) {
          const fps = 9;
          const exact = elapsedSec * fps;
          const f0 = Math.floor(exact) % fireFrameCount;
          const f1 = (f0 + 1) % fireFrameCount;
          const blend = exact - Math.floor(exact);
          const sw = fireStripImg.naturalWidth / fireFrameCount;
          const sh = fireStripImg.naturalHeight;
          const dx = hearthPos.x - hearthW / 2;
          const dy = hearthPos.y - hearthH * 0.62;

          fxCtx.save();
          fxCtx.globalCompositeOperation = 'lighter';
          fxCtx.globalAlpha = 0.36 * (1 - blend);
          fxCtx.drawImage(fireStripImg, f0 * sw, 0, sw, sh, dx, dy, hearthW, hearthH);
          fxCtx.globalAlpha = 0.36 * blend;
          fxCtx.drawImage(fireStripImg, f1 * sw, 0, sw, sh, dx, dy, hearthW, hearthH);
          fxCtx.restore();
        }

        if (hasRoomArt) {
          // Delicate rising hearth micro-embers strictly inside the firebox
          if (!reducedMotion && embers.length < 14 && Math.random() < dt * 9) {
            embers.push({
              x: hearthPos.x + (Math.random() - 0.5) * hearthW * 0.55,
              y: hearthPos.y + hearthH * 0.16,
              vx: (Math.random() - 0.5) * 8,
              vy: 14 + Math.random() * 20,
              r: 1.0 + Math.random() * 1.5,
              life: 0,
              maxLife: 1.3 + Math.random() * 1.1,
              phase: Math.random() * Math.PI * 2,
            });
          }

          fxCtx.save();
          fxCtx.globalCompositeOperation = 'lighter';
          for (let i = embers.length - 1; i >= 0; i -= 1) {
            const e = embers[i];
            e.life += dt;
            if (e.life >= e.maxLife) {
              embers.splice(i, 1);
              continue;
            }
            e.y -= e.vy * dt;
            e.x += (e.vx + Math.sin(elapsedSec * 3 + e.phase) * 6) * dt;
            const k = e.life / e.maxLife;
            const alpha = Math.sin(k * Math.PI) * 0.72;
            const eg = fxCtx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 2.4);
            eg.addColorStop(0, `rgba(255, 238, 188, ${alpha})`);
            eg.addColorStop(0.5, `rgba(236, 134, 42, ${alpha * 0.65})`);
            eg.addColorStop(1, 'rgba(220, 96, 24, 0)');
            fxCtx.fillStyle = eg;
            fxCtx.beginPath();
            fxCtx.arc(e.x, e.y, e.r * 2.4, 0, Math.PI * 2);
            fxCtx.fill();
          }

          // Gentle Christmas tree & mantel light twinkling
          for (let i = 0; i < twinklePoints.length; i += 1) {
            const tp = twinklePoints[i];
            const p = artToCanvas(tp.u, tp.v);
            const tw = reducedMotion ? 0.65 : 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(elapsedSec * tp.speed + tp.phase));
            const rad = tp.r * (p.scale / 900);
            const tg = fxCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(4, rad));
            tg.addColorStop(0, `rgba(255, 244, 208, ${0.46 * tw})`);
            tg.addColorStop(0.45, `rgba(235, 184, 96, ${0.2 * tw})`);
            tg.addColorStop(1, 'rgba(235, 184, 96, 0)');
            fxCtx.fillStyle = tg;
            fxCtx.beginPath();
            fxCtx.arc(p.x, p.y, Math.max(4, rad), 0, Math.PI * 2);
            fxCtx.fill();
          }
          fxCtx.restore();

          // Soft steam rising slowly from the hot cocoa cup
          const cocoaPos = artToCanvas(anchors.cocoaSteam.u, anchors.cocoaSteam.v);
          if (!reducedMotion && steamWisps.length < 14 && Math.random() < dt * 4.2) {
            steamWisps.push({
              x: cocoaPos.x + (Math.random() - 0.5) * 10,
              y: cocoaPos.y,
              r: 5 + Math.random() * 5,
              vy: 9 + Math.random() * 7,
              life: 0,
              maxLife: 3.4 + Math.random() * 1.2,
              phase: Math.random() * Math.PI * 2,
            });
          }
          for (let i = steamWisps.length - 1; i >= 0; i -= 1) {
            const s = steamWisps[i];
            s.life += dt;
            if (s.life >= s.maxLife) {
              steamWisps.splice(i, 1);
              continue;
            }
            s.y -= s.vy * dt;
            s.x += Math.sin(s.life * 1.5 + s.phase) * 5 * dt;
            s.r += 3.2 * dt;
            const k = s.life / s.maxLife;
            const sa = Math.sin(k * Math.PI) * 0.12;
            const sg = fxCtx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
            sg.addColorStop(0, `rgba(255, 248, 238, ${sa})`);
            sg.addColorStop(1, 'rgba(255, 248, 238, 0)');
            fxCtx.fillStyle = sg;
            fxCtx.beginPath();
            fxCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            fxCtx.fill();
          }

          // Snow moving gently strictly inside the snow globe dome
          const globePos = artToCanvas(anchors.snowGlobe.u, anchors.snowGlobe.v);
          const globeRadius = Math.max(12, anchors.snowGlobe.r * globePos.scale);
          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.arc(globePos.x, globePos.y, globeRadius, 0, Math.PI * 2);
          fxCtx.clip();
          for (let i = 0; i < globeSnow.length; i += 1) {
            const gs = globeSnow[i];
            if (!reducedMotion) gs.angle += gs.speed * dt;
            const mx = globePos.x + Math.cos(gs.angle + gs.phase) * globeRadius * gs.rad;
            const my = globePos.y + Math.sin(gs.angle * 1.25 + gs.phase) * globeRadius * gs.rad * 0.88;
            const ma = 0.24 + 0.32 * (0.5 + 0.5 * Math.sin(elapsedSec * 1.4 + gs.phase));
            fxCtx.fillStyle = `rgba(255, 250, 238, ${ma})`;
            fxCtx.beginPath();
            fxCtx.arc(mx, my, gs.size, 0, Math.PI * 2);
            fxCtx.fill();
          }
          fxCtx.restore();
        }
      }

      // 3. Exterior-Only Snowfall (strictly outside the cottage window)
      if (snowCtx && exteriorFlakes.length) {
        snowCtx.clearRect(0, 0, snowW, snowH);
        for (let i = 0; i < exteriorFlakes.length; i += 1) {
          const f = exteriorFlakes[i];
          if (!reducedMotion) {
            f.y += f.vy * dt;
            if (f.y > snowH + 10) {
              f.y = -10;
              f.x = Math.random() * snowW;
            }
          }
          const drawX = f.x + (reducedMotion ? 0 : Math.sin(elapsedSec * f.swayFreq + f.phase) * f.swayAmp);
          const fg = snowCtx.createRadialGradient(drawX, f.y, 0, drawX, f.y, f.r * 1.9);
          fg.addColorStop(0, `rgba(224, 238, 255, ${f.alpha})`);
          fg.addColorStop(0.55, `rgba(196, 220, 246, ${f.alpha * 0.45})`);
          fg.addColorStop(1, 'rgba(180, 210, 240, 0)');
          snowCtx.fillStyle = fg;
          snowCtx.beginPath();
          snowCtx.arc(drawX, f.y, f.r * 1.9, 0, Math.PI * 2);
          snowCtx.fill();
        }
      }

      // 4. Subtle Foreground & Background 2.5D Parallax (+ smooth portrait window pan)
      if (fxW <= 768 && interiorImgEl) {
        mobileFocusX += (targetMobileFocusX - mobileFocusX) * (reducedMotion ? 1 : 0.1);
        interiorImgEl.style.objectPosition = `${(mobileFocusX * 100).toFixed(2)}% 54%`;
      } else if (interiorImgEl && interiorImgEl.style.objectPosition) {
        interiorImgEl.style.objectPosition = '';
      }

      if (!reducedMotion) {
        curPX += (targetPX - curPX) * 0.055;
        curPY += (targetPY - curPY) * 0.055;
        const maxShiftX = Math.min(24, fxW * 0.018);
        const maxShiftY = Math.min(14, fxH * 0.015);
        for (let i = 0; i < planes.length; i += 1) {
          const pl = planes[i];
          const d = parseFloat(pl.getAttribute('data-peek-depth') || '0.04');
          const rel = (0.048 - d) / 0.032;
          const px = curPX * maxShiftX * rel;
          const py = curPY * maxShiftY * rel;
          pl.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0)`;
        }
      }
    }

    function loop(nowMs) {
      if (!open && !transitioning) return;
      renderFrame(nowMs);
      if (!reducedMotion) {
        rafId = global.requestAnimationFrame(loop);
      }
    }

    function resetCameraRigTransform() {
      if (global.gsap) {
        global.gsap.killTweensOf(cameraRig);
        global.gsap.set(cameraRig, { clearProps: 'transform,transformOrigin' });
      }
      cameraRig.style.transition = '';
      cameraRig.style.transform = '';
      cameraRig.style.transformOrigin = '';
    }

    function computeWindowZoomTarget() {
      const vw = Math.max(1, global.innerWidth);
      const vh = Math.max(1, global.innerHeight);
      const targetEl = cabinImg && cabinImg.clientWidth > 0 ? cabinImg : cabinTrigger;
      const rect = targetEl.getBoundingClientRect();
      const wc =
        global.CABIN_ART && Array.isArray(global.CABIN_ART.windowCenter)
          ? global.CABIN_ART.windowCenter
          : [0.7224, 0.5947];
      const wx = rect.left + rect.width * wc[0];
      const wy = rect.top + rect.height * wc[1];
      const scale = vw <= 768 ? 3.4 : 3.9;
      return {
        wx,
        wy,
        dx: vw / 2 - wx,
        dy: vh / 2 - wy,
        scale,
      };
    }

    function enterCabin() {
      if (open || transitioning) return;
      if (typeof isBusy === 'function' && isBusy()) return;

      loadInteriorAssets();
      transitioning = true;
      open = true;
      if (typeof onEnter === 'function') onEnter();

      resetCameraRigTransform();
      const z = computeWindowZoomTarget();
      document.body.classList.add('is-peeking-cabin', 'is-zooming-cabin');

      peekSection.classList.remove('hidden');
      resizeCanvases();
      lastMs = 0;
      renderFrame(performance.now());
      global.cancelAnimationFrame(rafId);
      if (!reducedMotion) rafId = global.requestAnimationFrame(loop);

      if (reducedMotion) {
        peekSection.classList.add('is-active');
        transitioning = false;
        if (returnBtn) global.requestAnimationFrame(() => returnBtn.focus({ preventScroll: true }));
        return;
      }

      cameraRig.style.transformOrigin = `${z.wx.toFixed(1)}px ${z.wy.toFixed(1)}px`;

      if (global.gsap) {
        global.gsap.fromTo(
          cameraRig,
          { x: 0, y: 0, scale: 1 },
          {
            x: z.dx,
            y: z.dy,
            scale: z.scale,
            duration: 1.08,
            ease: 'power3.inOut',
          },
        );
      } else {
        cameraRig.style.transition = 'transform 1060ms cubic-bezier(0.32, 0.04, 0.18, 1)';
        cameraRig.style.transform = `translate3d(${z.dx.toFixed(1)}px, ${z.dy.toFixed(1)}px, 0) scale(${z.scale.toFixed(3)})`;
      }

      global.setTimeout(() => {
        if (!open) return;
        peekSection.classList.add('is-active');
      }, 460);

      global.setTimeout(() => {
        if (!open) return;
        resetCameraRigTransform();
        transitioning = false;
        if (returnBtn) returnBtn.focus({ preventScroll: true });
      }, 1140);
    }

    function leaveCabin() {
      if (!open || transitioning) return;
      transitioning = true;
      open = false;
      if (typeof onLeave === 'function') onLeave();

      document.body.classList.remove('is-zooming-cabin');

      if (reducedMotion) {
        peekSection.classList.remove('is-active');
        peekSection.classList.add('hidden');
        document.body.classList.remove('is-peeking-cabin');
        resetCameraRigTransform();
        transitioning = false;
        cabinTrigger.focus({ preventScroll: true });
        return;
      }

      resetCameraRigTransform();
      const z = computeWindowZoomTarget();
      cameraRig.style.transformOrigin = `${z.wx.toFixed(1)}px ${z.wy.toFixed(1)}px`;

      if (global.gsap) {
        global.gsap.set(cameraRig, { x: z.dx, y: z.dy, scale: z.scale });
        peekSection.classList.remove('is-active');
        global.gsap.to(cameraRig, {
          x: 0,
          y: 0,
          scale: 1,
          duration: 0.94,
          ease: 'power3.out',
          onComplete: () => {
            resetCameraRigTransform();
          },
        });
      } else {
        cameraRig.style.transition = 'none';
        cameraRig.style.transform = `translate3d(${z.dx.toFixed(1)}px, ${z.dy.toFixed(1)}px, 0) scale(${z.scale.toFixed(3)})`;
        void cameraRig.offsetWidth;
        peekSection.classList.remove('is-active');
        cameraRig.style.transition = 'transform 920ms cubic-bezier(0.22, 1, 0.36, 1)';
        cameraRig.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
      }

      global.setTimeout(() => {
        document.body.classList.remove('is-peeking-cabin');
      }, 360);

      global.setTimeout(() => {
        if (open) return;
        peekSection.classList.add('hidden');
        resetCameraRigTransform();
        global.cancelAnimationFrame(rafId);
        transitioning = false;
        cabinTrigger.focus({ preventScroll: true });
      }, 970);
    }

    cabinTrigger.addEventListener('click', (ev) => {
      ev.preventDefault();
      enterCabin();
    });

    if (returnBtn) {
      returnBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        leaveCabin();
      });
    }

    global.addEventListener(
      'pointermove',
      (ev) => {
        if (!open || reducedMotion) return;
        targetPX = clamp((ev.clientX / Math.max(1, global.innerWidth) - 0.5) * 2, -1, 1);
        targetPY = clamp((ev.clientY / Math.max(1, global.innerHeight) - 0.5) * 2, -1, 1);
      },
      { passive: true },
    );

    peekSection.addEventListener(
      'touchstart',
      (ev) => {
        if (!open || global.innerWidth > 768 || !ev.touches || !ev.touches.length) return;
        touchDragStartX = ev.touches[0].clientX;
        touchStartFocusX = targetMobileFocusX;
      },
      { passive: true },
    );

    peekSection.addEventListener(
      'touchmove',
      (ev) => {
        if (!open || touchDragStartX === null || global.innerWidth > 768 || !ev.touches || !ev.touches.length) return;
        const dx = ev.touches[0].clientX - touchDragStartX;
        targetMobileFocusX = clamp(touchStartFocusX - dx / Math.max(260, global.innerWidth * 1.35), 0.16, 0.84);
      },
      { passive: true },
    );

    peekSection.addEventListener(
      'touchend',
      () => {
        touchDragStartX = null;
      },
      { passive: true },
    );

    global.addEventListener('resize', () => {
      if (!open) return;
      resizeCanvases();
      renderFrame(performance.now());
    });

    return {
      isOpen: () => open,
      open: enterCabin,
      close: leaveCabin,
      hasInteriorArt: () => hasRoomArt,
    };
  }

  global.CabinPeek = { init };
})(window);
