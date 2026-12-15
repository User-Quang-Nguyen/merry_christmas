/*
 * Storybook Christmas Reindeer Actor (Star Gazing Mode — Story-Driven Timeline)
 * Phases: HIDDEN -> ENTER -> APPROACH -> LOOK_UP -> WAIT -> EXIT -> RESET (HIDDEN)
 *
 * Enters from strictly outside the right viewport edge along a gentle curved snow path,
 * decelerates softly beside the Christmas tree, smoothly lifts its head/antlers above
 * the crimson collar toward the tree top for ~4.7s, turns naturally around, and walks
 * all the way off-screen before resetting cleanly.
 *
 * Exposes window.ReindeerActor = { init }
 */
(function (global) {
  'use strict';

  const PHASES = Object.freeze({
    HIDDEN: 'HIDDEN',
    ENTER: 'ENTER',
    APPROACH: 'APPROACH',
    LOOK_UP: 'LOOK_UP',
    WAIT: 'WAIT',
    EXIT: 'EXIT',
    RESET: 'RESET',
  });

  const DEG = Math.PI / 180;
  const COLLAR_PIVOT_X = 104;
  const COLLAR_PIVOT_Y = 162;

  const TIMING = Object.freeze({
    enterDelay: 1.45,
    enterDur: 2.50,
    approachDur: 2.60,
    lookUpDur: 0.75,
    waitDur: 4.70,
    exitDelay: 2.35,
    exitBeatDur: 0.35,
    turnDur: 0.35,
    exitWalkDur: 3.30,
    reducedFadeIn: 0.50,
    reducedWait: 4.50,
    reducedFadeOut: 0.50,
  });

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOutCubic = (t) => {
    const u = clamp(t, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  };

  function evalQuadBezier(p0, p1, p2, t) {
    const u = clamp(t, 0, 1);
    const inv = 1 - u;
    return {
      u: inv * inv * p0.u + 2 * inv * u * p1.u + u * u * p2.u,
      v: inv * inv * p0.v + 2 * inv * u * p1.v + u * u * p2.v,
    };
  }

  function loadImage(src) {
    const img = new global.Image();
    img.decoding = 'async';
    img.src = src;
    return img;
  }

  function ready(img) {
    return Boolean(img && img.complete && img.naturalWidth > 0);
  }

  function clipReindeerBodyBelowCollar(ctx, w, h) {
    ctx.beginPath();
    ctx.moveTo(0, 174);
    ctx.lineTo(68, 172);
    ctx.lineTo(108, 152);
    ctx.lineTo(146, 136);
    ctx.lineTo(w, 136);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
  }

  function clipReindeerHeadAboveCollar(ctx, w) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 146);
    ctx.lineTo(138, 152);
    ctx.lineTo(104, 180);
    ctx.lineTo(62, 184);
    ctx.lineTo(0, 184);
    ctx.closePath();
  }

  function init(options) {
    const opts = options || {};
    const clusterEl = opts.clusterEl;
    const actorEl = opts.actorEl;
    const canvas = opts.canvas;
    const art = opts.art || {};
    const reducedMotion = Boolean(opts.reducedMotion);

    if (!clusterEl || !actorEl || !canvas) {
      return {
        startCycle: (cfg) => {
          if (cfg && typeof cfg.onComplete === 'function') cfg.onComplete();
        },
        requestEarlyExit: () => {},
        setGazing: () => {},
        isFinished: () => true,
        relayout: () => {},
        getPhase: () => PHASES.HIDDEN,
        getState: () => PHASES.HIDDEN,
        getDebugPose: () => ({ phase: PHASES.HIDDEN }),
      };
    }

    const ctx = canvas.getContext('2d');
    const frames = {
      walk1: loadImage(art.walk1 || 'assets/reindeer/walk1.png'),
      walk2: loadImage(art.walk2 || 'assets/reindeer/walk2.png'),
      gaze: loadImage(art.gaze || 'assets/reindeer/gaze.png'),
    };

    const refHeight = art.refHeight || 320;
    const anchor = Array.isArray(art.anchor) ? art.anchor : [160, 326];

    let phase = PHASES.HIDDEN;
    let subPhase = 'idle'; // 'delay' | 'travel' | 'look_up' | 'wait' | 'beat' | 'turn' | 'exit_walk' | 'reduced_*'
    let subElapsed = 0;
    let totalTravelElapsed = 0;
    let waitElapsed = 0;
    let clock = 0;

    let pose = 'walk1';
    let gazeBlend = 0;
    let facing = -1; // -1 left (toward tree), +1 right (offscreen exit)
    let turnScaleX = 1;
    let headLiftDeg = 0;
    let walkDist = 0;
    let opacity = 0;
    let hop = 0;

    let pos = { u: 1.5, v: 0.885 };
    let prevPos = { u: 1.5, v: 0.885 };
    let pathP0 = { u: 1.5, v: 0.855 };
    let pathP1 = { u: 1.18, v: 0.865 };
    let pathP2 = { u: 0.855, v: 0.885 };
    let exitP0 = { u: 0.855, v: 0.885 };
    let exitP1 = { u: 1.18, v: 0.87 };
    let exitP2 = { u: 1.5, v: 0.865 };
    let activeExitWalkDur = TIMING.exitWalkDur;

    let cycleCompleteCb = null;
    let holdUntilExit = true;
    let exitDelayRemaining = 0;
    let finished = true;
    let rafId = 0;
    let lastTs = 0;

    const metrics = {
      W: 1,
      Hc: 1,
      H: 120,
      cw: 200,
      ch: 180,
      pad: 14,
      dpr: 1,
      clusterLeft: 0,
      vw: 1280,
      uRightOff: 1.6,
    };

    function isMobileWidth() {
      return (global.innerWidth || 1280) <= 768;
    }

    function targetSpot() {
      return isMobileWidth()
        ? { u: 0.82, v: 0.895 }
        : { u: 0.855, v: 0.885 };
    }

    function measure() {
      const W = clusterEl.clientWidth || 1;
      const Hc = clusterEl.clientHeight || 1;
      const styles = global.getComputedStyle(clusterEl);
      const treeH = parseFloat(styles.getPropertyValue('--tree-h')) || Hc / 1.1;
      const H = Math.max(64, treeH * 0.225);
      const cw = Math.round(H * 1.42);
      const ch = Math.round(H * 1.32);
      const pad = Math.round(H * 0.14);
      const dpr = Math.min(global.devicePixelRatio || 1, 2);

      const vw = global.innerWidth || 1280;
      const rect = typeof clusterEl.getBoundingClientRect === 'function'
        ? clusterEl.getBoundingClientRect()
        : { left: (vw - W) / 2, width: W };
      const clusterLeft = rect.width > 0 ? rect.left : (vw - W) / 2;
      const uRightOff = (vw - clusterLeft + cw * 0.72) / W;

      Object.assign(metrics, { W, Hc, H, cw, ch, pad, dpr, clusterLeft, vw, uRightOff });
      actorEl.style.width = `${cw}px`;
      actorEl.style.height = `${ch}px`;
      canvas.width = Math.max(1, Math.round(cw * dpr));
      canvas.height = Math.max(1, Math.round(ch * dpr));
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;

      const tgt = targetSpot();
      pathP0 = { u: uRightOff, v: tgt.v - 0.032 };
      pathP1 = { u: lerp(uRightOff, tgt.u, 0.55), v: tgt.v - 0.022 };
      pathP2 = { u: tgt.u, v: tgt.v };
      exitP2 = { u: uRightOff, v: tgt.v - 0.02 };
      exitP1 = { u: lerp(exitP0.u, uRightOff, 0.5), v: lerp(exitP0.v, exitP2.v, 0.5) - 0.015 };
    }

    function currentClientX() {
      return metrics.clusterLeft + pos.u * metrics.W;
    }

    function place() {
      const { W, Hc, cw, ch, pad } = metrics;
      const x = pos.u * W - cw / 2;
      const y = pos.v * Hc - (ch - pad);
      actorEl.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      actorEl.style.zIndex = String(100 + Math.round(pos.v * 1000) + 4);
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

    function drawSingleSprite(img, imgAlpha, s, breathe, headAngleRad) {
      if (!ready(img) || imgAlpha <= 0.005) return;
      ctx.save();
      ctx.globalAlpha = opacity * imgAlpha;
      ctx.translate(metrics.cw / 2, metrics.ch - metrics.pad - hop * metrics.H);
      ctx.scale(facing * -1 * turnScaleX * (1 - breathe * 0.45), 1 + breathe);
      ctx.rotate(headAngleRad);
      ctx.drawImage(
        img,
        -anchor[0] * s,
        -anchor[1] * s,
        img.naturalWidth * s,
        img.naturalHeight * s
      );
      ctx.restore();
    }

    function drawArticulatedGaze(img, imgAlpha, s, breathe, headAngleRad) {
      if (!ready(img) || imgAlpha <= 0.005) return;
      const nw = img.naturalWidth || 320;
      const nh = img.naturalHeight || 340;
      const footX = metrics.cw / 2;
      const footY = metrics.ch - metrics.pad - hop * metrics.H;
      const px = (COLLAR_PIVOT_X - anchor[0]) * s;
      const py = (COLLAR_PIVOT_Y - anchor[1]) * s;

      // Pass 1: Steady body & four hooves below crimson collar
      ctx.save();
      ctx.globalAlpha = opacity * imgAlpha;
      ctx.translate(footX, footY);
      ctx.scale(facing * -1 * turnScaleX * (1 - breathe * 0.35), 1 + breathe);
      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-anchor[0], -anchor[1]);
      clipReindeerBodyBelowCollar(ctx, nw, nh);
      ctx.clip();
      ctx.drawImage(img, 0, 0, nw, nh);
      ctx.restore();
      ctx.restore();

      // Pass 2: Head, neck, antlers & crimson collar rotating smoothly upward
      ctx.save();
      ctx.globalAlpha = opacity * imgAlpha;
      ctx.translate(footX, footY);
      ctx.scale(facing * -1 * turnScaleX * (1 - breathe * 0.35), 1 + breathe);
      ctx.translate(px, py);
      ctx.rotate(headAngleRad);
      ctx.translate(-px, -py);
      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-anchor[0], -anchor[1]);
      clipReindeerHeadAboveCollar(ctx, nw);
      ctx.clip();
      ctx.drawImage(img, 0, 0, nw, nh);
      ctx.restore();
      ctx.restore();
    }

    function drawFrame() {
      if (!ctx) return;
      const { cw, ch, H, pad, dpr } = metrics;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      if (opacity <= 0.01 || phase === PHASES.HIDDEN) {
        ctx.restore();
        return;
      }

      const footX = cw / 2;
      const footY = ch - pad;
      const shadowScale = clamp(1 - hop * 2.5, 0.72, 1);

      ctx.save();
      ctx.globalAlpha = opacity * 0.56 * shadowScale;
      const sg = ctx.createRadialGradient(footX, footY, 2, footX, footY, H * 0.44 * shadowScale);
      sg.addColorStop(0, 'rgba(6, 17, 32, 0.72)');
      sg.addColorStop(0.55, 'rgba(10, 26, 46, 0.34)');
      sg.addColorStop(1, 'rgba(10, 26, 46, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(footX, footY, H * 0.44 * shadowScale, H * 0.11 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const s = H / refHeight;
      const isGazeIdle = phase === PHASES.WAIT || phase === PHASES.LOOK_UP;
      const breathe = isGazeIdle && !reducedMotion ? Math.sin(clock * 1.75) * 0.008 : 0;
      const walkImg = ready(frames[pose]) ? frames[pose] : frames.walk1;
      const gazeImg = ready(frames.gaze) ? frames.gaze : walkImg;

      if (gazeBlend <= 0.01) {
        drawSingleSprite(walkImg, 1, s, breathe, 0);
      } else if (gazeBlend >= 0.99 || !ready(frames.gaze)) {
        drawArticulatedGaze(gazeImg, 1, s, breathe, headLiftDeg * DEG);
      } else {
        drawSingleSprite(walkImg, 1 - gazeBlend, s, breathe, 0);
        drawArticulatedGaze(gazeImg, gazeBlend, s, breathe, headLiftDeg * DEG);
      }

      ctx.restore();
    }

    function performReset(notify) {
      stopLoop();
      phase = PHASES.HIDDEN;
      subPhase = 'idle';
      subElapsed = 0;
      totalTravelElapsed = 0;
      waitElapsed = 0;
      exitDelayRemaining = 0;
      opacity = 0;
      hop = 0;
      gazeBlend = 0;
      headLiftDeg = 0;
      turnScaleX = 1;
      facing = -1;
      pose = 'walk1';
      walkDist = 0;
      finished = true;
      pos = { u: metrics.uRightOff, v: pathP0.v };
      prevPos = { ...pos };
      drawFrame();
      actorEl.classList.add('hidden');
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

      actorEl.classList.remove('hidden');
      subElapsed = 0;
      totalTravelElapsed = 0;
      waitElapsed = 0;
      exitDelayRemaining = 0;
      walkDist = 0;
      turnScaleX = 1;
      hop = 0;

      if (reducedMotion) {
        pos = { ...pathP2 };
        prevPos = { ...pos };
        facing = -1;
        pose = 'gaze';
        gazeBlend = 1;
        headLiftDeg = 2.8;
        opacity = 0;
        phase = PHASES.LOOK_UP;
        subPhase = 'reduced_in';
        place();
        drawFrame();
        startLoop();
        return;
      }

      pos = { ...pathP0 };
      prevPos = { ...pos };
      facing = -1;
      pose = 'walk1';
      gazeBlend = 0;
      headLiftDeg = -5.5;
      opacity = 1;
      phase = PHASES.ENTER;
      subPhase = 'delay';
      place();
      drawFrame();
      startLoop();
    }

    function requestEarlyExit() {
      if (phase === PHASES.HIDDEN || phase === PHASES.RESET || phase === PHASES.EXIT) return;
      if (reducedMotion) {
        if (subPhase !== 'reduced_out') {
          phase = PHASES.EXIT;
          subPhase = 'reduced_out';
          subElapsed = 0;
        }
        return;
      }

      // If still waiting outside the viewport in initial stagger delay, reset cleanly right away
      if (phase === PHASES.ENTER && subPhase === 'delay') {
        performReset(true);
        return;
      }

      const prevPhaseWasGazing = phase === PHASES.LOOK_UP || phase === PHASES.WAIT;
      exitP0 = { u: pos.u, v: pos.v };
      exitP2 = { u: metrics.uRightOff, v: pathP2.v - 0.02 };
      exitP1 = { u: lerp(exitP0.u, exitP2.u, 0.5), v: lerp(exitP0.v, exitP2.v, 0.5) - 0.015 };
      const fullSpan = Math.max(0.05, Math.abs(metrics.uRightOff - pathP2.u));
      const curSpan = Math.max(0, metrics.uRightOff - pos.u);
      activeExitWalkDur = clamp((curSpan / fullSpan) * TIMING.exitWalkDur, 1.4, TIMING.exitWalkDur + 0.35);

      phase = PHASES.EXIT;
      exitDelayRemaining = prevPhaseWasGazing ? TIMING.exitDelay : 0;
      subElapsed = 0;
      if (gazeBlend > 0.05) {
        subPhase = 'beat';
      } else if (facing !== 1) {
        subPhase = 'turn';
      } else {
        subPhase = 'exit_walk';
      }
      startLoop();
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
      clock += dt;

      if (phase === PHASES.HIDDEN) {
        stopLoop();
        return;
      }

      if (reducedMotion) {
        subElapsed += dt;
        if (subPhase === 'reduced_in') {
          const u = clamp(subElapsed / TIMING.reducedFadeIn, 0, 1);
          opacity = easeInOutCubic(u);
          if (u >= 1) {
            phase = PHASES.WAIT;
            subPhase = 'reduced_wait';
            subElapsed = 0;
          }
        } else if (subPhase === 'reduced_wait') {
          opacity = 1;
          if (!holdUntilExit && subElapsed >= TIMING.reducedWait) {
            phase = PHASES.EXIT;
            subPhase = 'reduced_out';
            subElapsed = 0;
          }
        } else if (subPhase === 'reduced_out') {
          const u = clamp(subElapsed / TIMING.reducedFadeOut, 0, 1);
          opacity = 1 - easeInOutCubic(u);
          if (u >= 1) {
            phase = PHASES.RESET;
            performReset(true);
            return;
          }
        }
        place();
        drawFrame();
        rafId = global.requestAnimationFrame(tick);
        return;
      }

      if (phase === PHASES.ENTER || phase === PHASES.APPROACH) {
        if (subPhase === 'delay') {
          subElapsed += dt;
          if (subElapsed >= TIMING.enterDelay) {
            subPhase = 'travel';
            totalTravelElapsed = 0;
          }
        } else {
          totalTravelElapsed += dt;
          const totalDur = TIMING.enterDur + TIMING.approachDur;
          const rawU = clamp(totalTravelElapsed / totalDur, 0, 1);
          const easedU = easeInOutCubic(rawU);

          prevPos = { ...pos };
          pos = evalQuadBezier(pathP0, pathP1, pathP2, easedU);

          const dxPx = (pos.u - prevPos.u) * metrics.W;
          const dyPx = (pos.v - prevPos.v) * metrics.Hc;
          const stepPx = Math.hypot(dxPx, dyPx);
          walkDist += stepPx / metrics.H;
          const stepPhase = (walkDist * 2.2) % 2;
          pose = stepPhase < 1 ? 'walk1' : 'walk2';
          const hopEnvelope = Math.sin(rawU * Math.PI);
          hop = Math.abs(Math.sin(walkDist * Math.PI * 2.2)) * 0.028 * hopEnvelope;

          phase = totalTravelElapsed < TIMING.enterDur ? PHASES.ENTER : PHASES.APPROACH;

          if (rawU >= 1) {
            pos = { ...pathP2 };
            hop = 0;
            pose = 'walk1';
            phase = PHASES.LOOK_UP;
            subPhase = 'look_up';
            subElapsed = 0;
          }
        }
      } else if (phase === PHASES.LOOK_UP) {
        subElapsed += dt;
        const u = clamp(subElapsed / TIMING.lookUpDur, 0, 1);
        const e = easeInOutCubic(u);
        gazeBlend = clamp(u / 0.42, 0, 1);
        headLiftDeg = lerp(-5.5, 2.8, e);
        pose = 'gaze';
        if (u >= 1) {
          gazeBlend = 1;
          headLiftDeg = 2.8;
          phase = PHASES.WAIT;
          subPhase = 'wait';
          waitElapsed = 0;
        }
      } else if (phase === PHASES.WAIT) {
        waitElapsed += dt;
        gazeBlend = 1;
        headLiftDeg = 2.8 + Math.sin(waitElapsed * 1.1) * 1.2;
        if (!holdUntilExit && waitElapsed >= TIMING.waitDur) {
          exitP0 = { ...pos };
          exitP2 = { u: metrics.uRightOff, v: pathP2.v - 0.02 };
          exitP1 = { u: lerp(exitP0.u, exitP2.u, 0.5), v: lerp(exitP0.v, exitP2.v, 0.5) - 0.015 };
          activeExitWalkDur = TIMING.exitWalkDur;
          phase = PHASES.EXIT;
          subPhase = 'beat';
          subElapsed = 0;
        }
      } else if (phase === PHASES.EXIT) {
        if (exitDelayRemaining > 0) {
          exitDelayRemaining = Math.max(0, exitDelayRemaining - dt);
          waitElapsed += dt;
          headLiftDeg = 2.8 + Math.sin(waitElapsed * 1.1) * 1.2;
          place();
          drawFrame();
          rafId = global.requestAnimationFrame(tick);
          return;
        }
        subElapsed += dt;
        if (subPhase === 'beat') {
          const u = clamp(subElapsed / TIMING.exitBeatDur, 0, 1);
          const e = easeInOutCubic(u);
          headLiftDeg = lerp(2.8, -2.0, e);
          gazeBlend = 1 - clamp((u - 0.45) / 0.55, 0, 1);
          if (u >= 1) {
            gazeBlend = 0;
            pose = 'walk1';
            subPhase = 'turn';
            subElapsed = 0;
          }
        } else if (subPhase === 'turn') {
          const u = clamp(subElapsed / TIMING.turnDur, 0, 1);
          if (u < 0.5) {
            turnScaleX = lerp(1, 0.22, easeInOutCubic(u * 2));
            facing = -1;
          } else {
            facing = 1;
            turnScaleX = lerp(0.22, 1, easeInOutCubic((u - 0.5) * 2));
          }
          if (u >= 1) {
            turnScaleX = 1;
            facing = 1;
            pose = 'walk1';
            subPhase = 'exit_walk';
            subElapsed = 0;
          }
        } else if (subPhase === 'exit_walk') {
          const u = clamp(subElapsed / activeExitWalkDur, 0, 1);
          const e = easeInOutCubic(u);
          prevPos = { ...pos };
          pos = evalQuadBezier(exitP0, exitP1, exitP2, e);
          const stepPx = Math.hypot((pos.u - prevPos.u) * metrics.W, (pos.v - prevPos.v) * metrics.Hc);
          walkDist += stepPx / metrics.H;
          const stepPhase = (walkDist * 2.2) % 2;
          pose = stepPhase < 1 ? 'walk1' : 'walk2';
          hop = Math.abs(Math.sin(walkDist * Math.PI * 2.2)) * 0.028 * Math.sin(u * Math.PI);

          if (u >= 1 && pos.u >= metrics.uRightOff - 0.005) {
            phase = PHASES.RESET;
            performReset(true);
            return;
          }
        }
      }

      place();
      drawFrame();
      rafId = global.requestAnimationFrame(tick);
    }

    function relayout() {
      measure();
      if (phase === PHASES.LOOK_UP || phase === PHASES.WAIT) {
        pos = { ...pathP2 };
      }
      if (phase !== PHASES.HIDDEN) {
        place();
        drawFrame();
      }
    }

    return {
      PHASES,
      startCycle,
      requestEarlyExit,
      setGazing,
      relayout,
      isFinished: () => finished && phase === PHASES.HIDDEN,
      getPhase: () => phase,
      getState: () => phase,
      getDebugPose: () => ({
        phase,
        subPhase,
        u: Number(pos.u.toFixed(4)),
        v: Number(pos.v.toFixed(4)),
        clientX: Number(currentClientX().toFixed(1)),
        viewportW: metrics.vw,
        facing,
        turnScaleX: Number(turnScaleX.toFixed(2)),
        headLiftDeg: Number(headLiftDeg.toFixed(2)),
        gazeBlend: Number(gazeBlend.toFixed(2)),
      }),
    };
  }

  global.ReindeerActor = { init };
})(window);
