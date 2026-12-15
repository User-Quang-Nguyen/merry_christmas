/*
 * Tiny Santa — character rig, animation state machine and path planner.
 *
 * Rendering technique: hybrid cut-out sprite rig drawn on a small per-actor canvas.
 *   - Painted pose frames (front-facing sit / stand / present / wave, side-profile
 *     walk cycle / bend / carry) are swapped by the state machine.
 *   - Secondary motion is procedural: breathing, blinking (eyelid frames),
 *     swinging lower-leg layer while seated, wave sway, anticipation squash,
 *     turn-around squash, contact shadow.
 *   - Walk frames advance by distance travelled (not by time), so the feet stay
 *     planted on the snow at any speed or viewport size.
 *   - The carried gift is drawn between the body layer and the mitten overlay,
 *     so Santa physically holds the exact parcel the visitor selected.
 *
 * All positions are stored in normalized cluster coordinates (u, v), so the
 * sequence stays consistent if the viewport is resized mid-animation.
 */
(function (global) {
  'use strict';

  const STATES = Object.freeze({
    IDLE_SITTING: 'IDLE_SITTING',
    LOOK_AT_GIFT: 'LOOK_AT_GIFT',
    STAND_UP: 'STAND_UP',
    WALK_TO_GIFT: 'WALK_TO_GIFT',
    PICK_UP_GIFT: 'PICK_UP_GIFT',
    CARRY_GIFT: 'CARRY_GIFT',
    PRESENT_GIFT: 'PRESENT_GIFT',
    WAVE: 'WAVE',
    GAZE_TREE: 'GAZE_TREE',
    WALK_BACK: 'WALK_BACK',
    SIT_DOWN: 'SIT_DOWN',
  });

  const TRANSITIONS = Object.freeze({
    IDLE_SITTING: ['LOOK_AT_GIFT', 'STAND_UP', 'WAVE'],
    LOOK_AT_GIFT: ['IDLE_SITTING', 'STAND_UP'],
    STAND_UP: ['WALK_TO_GIFT', 'GAZE_TREE', 'WALK_BACK', 'SIT_DOWN'],
    WALK_TO_GIFT: ['PICK_UP_GIFT', 'GAZE_TREE', 'WALK_BACK', 'SIT_DOWN'],
    PICK_UP_GIFT: ['CARRY_GIFT'],
    CARRY_GIFT: ['PRESENT_GIFT'],
    PRESENT_GIFT: ['WAVE'],
    WAVE: ['WALK_BACK', 'IDLE_SITTING'],
    GAZE_TREE: ['WALK_BACK', 'SIT_DOWN'],
    WALK_BACK: ['SIT_DOWN', 'WALK_TO_GIFT'],
    SIT_DOWN: ['IDLE_SITTING', 'WAVE'],
  });

  const SEATED_POSES = new Set(['sit', 'sitLook', 'sitWave']);

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeIn = (t) => t * t * t;

  function loadImage(src) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    return img;
  }

  function ready(img) {
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  /* ------------------------------------------------------------------------
   * Path planner: keeps Santa's feet out of every remaining parcel footprint
   * and away from the tree trunk zone. Works in cluster pixel space.
   * ---------------------------------------------------------------------- */
  function segmentHitsRect(ax, ay, bx, by, r) {
    // Sample the segment; cheap and robust for a handful of rectangles.
    const len = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(2, Math.ceil(len / 6));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      if (x > r.l && x < r.r && y > r.t && y < r.b) return true;
    }
    return false;
  }

  function pathIsClear(points, rects) {
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      for (let k = 0; k < rects.length; k += 1) {
        if (segmentHitsRect(a.x, a.y, b.x, b.y, rects[k])) return false;
      }
    }
    return true;
  }

  function pathLength(points) {
    let d = 0;
    for (let i = 0; i < points.length - 1; i += 1) {
      d += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    }
    return d;
  }

  function simplify(points) {
    const out = [points[0]];
    for (let i = 1; i < points.length; i += 1) {
      const p = points[i];
      const q = out[out.length - 1];
      if (Math.hypot(p.x - q.x, p.y - q.y) > 1.5) out.push(p);
    }
    return out;
  }

  /**
   * @param {{x:number,y:number}} start   feet position (px)
   * @param {{x:number,y:number}} goal    feet position (px)
   * @param {Array<{l:number,t:number,r:number,b:number}>} footprints  inflated ground footprints (px)
   * @param {number} bottomLimit  maximum y the feet may use (px)
   */
  function planPath(start, goal, footprints, bottomLimit) {
    const lanes = new Set([start.y, goal.y]);
    const edges = [];
    footprints.forEach((r) => {
      edges.push(r.t - 3, r.b + 3);
    });
    edges.forEach((y) => lanes.add(y));
    const sortedEdges = edges.slice().sort((a, b) => a - b);
    for (let i = 0; i < sortedEdges.length - 1; i += 1) {
      lanes.add((sortedEdges[i] + sortedEdges[i + 1]) / 2);
    }

    const candidates = [];
    candidates.push([start, goal]);
    lanes.forEach((laneY) => {
      if (laneY > bottomLimit || laneY < Math.min(start.y, goal.y) - 400) return;
      candidates.push(simplify([start, { x: start.x, y: laneY }, { x: goal.x, y: laneY }, goal]));
    });

    let best = null;
    let bestLen = Infinity;
    candidates.forEach((pts) => {
      if (!pathIsClear(pts, footprints)) return;
      const len = pathLength(pts) + (pts.length - 2) * 6; // prefer fewer corners
      if (len < bestLen) {
        best = pts;
        bestLen = len;
      }
    });
    return best || simplify([start, { x: start.x, y: bottomLimit }, { x: goal.x, y: bottomLimit }, goal]);
  }

  /* ------------------------------------------------------------------------
   * Actor
   * ---------------------------------------------------------------------- */
  function createSantaActor(options) {
    const { cluster, actorEl, seatEl, art, reducedMotion = false, onStateChange } = options;
    const canvas = actorEl.querySelector('canvas');
    const ctx = canvas.getContext('2d');

    const frames = {};
    Object.keys(art.frames).forEach((key) => {
      frames[key] = loadImage(art.frames[key]);
    });
    const blinkFrames = {};
    Object.keys(art.blink || {}).forEach((key) => {
      blinkFrames[key] = loadImage(art.blink[key]);
    });
    const handOverlays = {};
    Object.keys(art.handOverlays || {}).forEach((key) => {
      const o = art.handOverlays[key];
      handOverlays[key] = { img: loadImage(o.src), x: o.x, y: o.y };
    });
    const sitLegs = art.sitLegs
      ? { img: loadImage(art.sitLegs.src), x: art.sitLegs.x, y: art.sitLegs.y, pivot: art.sitLegs.pivot, poses: new Set(art.sitLegs.poses || ['sit']) }
      : null;

    let state = STATES.IDLE_SITTING;
    let pose = 'sit';
    let facing = 1; // +1 faces viewer-right, -1 mirrored
    let squashX = 1;
    let squashY = 1;
    let hop = 0; // in H units
    let lean = 0; // radians
    let opacity = 1;
    let walkDistance = 0; // in H units
    let breathingOn = true;
    let legSwingOn = true;

    let glance = 0; // -1 left, +1 right, 0 none (hover-driven)
    let idleLookUntil = 0;
    let nextIdleLookAt = 0;
    let idleLookDir = 1;
    let blinkUntil = 0;
    let nextBlinkAt = 0;
    let waveSwayOn = false;

    let carried = null;

    const pos = { u: 0.2, v: 0.9 }; // anchor point (seat point when seated, feet when standing)
    let groundV = 0.92;

    const metrics = { W: 1, Hc: 1, H: 100, cw: 200, ch: 160, pad: 14, dpr: 1 };
    const tweens = [];
    let clock = 0;
    let lastNow = 0;
    let destroyed = false;
    let gazeStoryPhase = 'IDLE';
    let gazeEarlyExit = false;
    let activeWaitCancel = null;

    /* ----------------------------- state ----------------------------- */
    function setState(next) {
      if (state === next) return;
      const allowed = TRANSITIONS[state] || [];
      if (!allowed.includes(next)) {
        throw new Error(`[Santa] Invalid transition ${state} -> ${next}`);
      }
      state = next;
      actorEl.dataset.state = next;
      if (typeof onStateChange === 'function') onStateChange(next);
    }

    function forceState(next) {
      state = next;
      actorEl.dataset.state = next;
      if (typeof onStateChange === 'function') onStateChange(next);
    }

    /* ----------------------------- timing ---------------------------- */
    function tween(durationMs, update, ease = easeInOut, shouldAbort = null) {
      return new Promise((resolve) => {
        const duration = Math.max(1, reducedMotion ? Math.min(durationMs, 160) : durationMs);
        tweens.push({ elapsed: 0, duration, update, ease, shouldAbort, resolve });
      });
    }

    function wait(ms) {
      return tween(ms, () => {}, (t) => t);
    }

    function waitCancellable(ms) {
      return new Promise((resolve) => {
        let done = false;
        const tw = {
          elapsed: 0,
          duration: Math.max(1, ms),
          update: () => {},
          ease: (t) => t,
          shouldAbort: null,
          resolve: () => {
            if (done) return;
            done = true;
            if (activeWaitCancel === cancel) activeWaitCancel = null;
            resolve();
          },
        };
        const cancel = () => {
          if (done) return;
          const idx = tweens.indexOf(tw);
          if (idx !== -1) tweens.splice(idx, 1);
          tw.resolve();
        };
        activeWaitCancel = cancel;
        tweens.push(tw);
      });
    }

    function waitUntilExit() {
      if (gazeEarlyExit || destroyed) return Promise.resolve();
      return new Promise((resolve) => {
        let done = false;
        const cancel = () => {
          if (done) return;
          done = true;
          if (activeWaitCancel === cancel) activeWaitCancel = null;
          resolve();
        };
        activeWaitCancel = cancel;
      });
    }

    /* ---------------------------- geometry --------------------------- */
    function measure() {
      const W = cluster.clientWidth || 1;
      const Hc = cluster.clientHeight || 1;
      const styles = getComputedStyle(cluster);
      const ratio = parseFloat(styles.getPropertyValue('--santa-h')) || 0.17;
      const H = Math.max(48, Hc * ratio);
      const cw = Math.round(H * 2.3);
      const ch = Math.round(H * 1.75);
      const pad = Math.round(H * 0.16);
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      Object.assign(metrics, { W, Hc, H, cw, ch, pad, dpr });
      actorEl.style.width = `${cw}px`;
      actorEl.style.height = `${ch}px`;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
    }

    function seatGeometry() {
      // Normalized log-bench geometry; the seat point sits on the snow cushion.
      const W = metrics.W;
      const Hc = metrics.Hc;
      const l = seatEl.offsetLeft;
      const t = seatEl.offsetTop;
      const w = seatEl.offsetWidth;
      const h = seatEl.offsetHeight;
      const seat = art.seat || { x: 0.5, y: 0.3 };
      const seatU = (l + w * seat.x) / W;
      const seatV = (t + h * seat.y) / Hc;
      const baseV = (t + h * (art.seat && art.seat.ground ? art.seat.ground : 0.92)) / Hc;
      const standOffset = art.seat && art.seat.standOffsetX ? art.seat.standOffsetX : 0;
      return {
        seat: { u: seatU, v: seatV },
        ground: baseV,
        stand: { u: seatU + standOffset * (metrics.H / W), v: baseV + (metrics.H * 0.07) / Hc },
      };
    }

    function anchorFor(name) {
      if (art.anchors && art.anchors[name]) return art.anchors[name];
      return SEATED_POSES.has(name) ? art.anchorSit : art.anchorStand;
    }

    function handOffset(name, side) {
      const hand = art.hands && art.hands[name];
      if (!hand) return { x: 0.3 * side, y: -0.5 };
      const [ax, ay] = anchorFor(name);
      return {
        x: ((hand[0] - ax) / art.refHeight) * side,
        y: (hand[1] - ay) / art.refHeight,
      };
    }

    function feetPx() {
      return { x: pos.u * metrics.W, y: pos.v * metrics.Hc };
    }

    function place() {
      const { W, Hc, cw, ch, pad } = metrics;
      const x = pos.u * W - cw / 2;
      const y = pos.v * Hc - (ch - pad);
      actorEl.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      const seated = SEATED_POSES.has(pose);
      const gv = seated ? groundV : pos.v;
      let z = 100 + Math.round(gv * 1000) + 2;
      if (seated && seatEl) {
        const seatZ = parseInt(seatEl.style.zIndex, 10) || 120;
        z = Math.max(z, seatZ + 4);
      }
      const foregroundMoment =
        state === STATES.PICK_UP_GIFT ||
        state === STATES.CARRY_GIFT ||
        state === STATES.PRESENT_GIFT ||
        (state === STATES.WAVE && !seated);
      actorEl.style.zIndex = String(foregroundMoment ? Math.max(z, 1180) : z);
    }

    /* ----------------------------- render ---------------------------- */
    function currentFrame() {
      let name = pose;
      if (pose === 'walk') {
        const cycle = art.walkFrames || ['walk1', 'walk2', 'walk3', 'walk4'];
        const stride = (art.strideCycle || 0.6);
        const phase = ((walkDistance / stride) % 1 + 1) % 1;
        name = cycle[Math.floor(phase * cycle.length) % cycle.length];
      }
      const blinking = clock < blinkUntil;
      if (blinking && blinkFrames[name] && ready(blinkFrames[name])) {
        return { img: blinkFrames[name], name };
      }
      if (name === 'gaze' && !ready(frames.gaze)) {
        return { img: frames.stand, name: 'stand' };
      }
      return { img: frames[name], name };
    }

    function drawShadow(baseX, baseY, H) {
      const seated = SEATED_POSES.has(pose);
      const groundOffset = seated ? ((art.sitGroundY || art.anchorSit[1]) - art.anchorSit[1]) / art.refHeight : 0;
      const gy = baseY + groundOffset * H;
      const rx = H * (seated ? 0.26 : 0.24) * (pose === 'bend' ? 1.2 : 1);
      const ry = H * 0.055;
      const g = ctx.createRadialGradient(baseX, gy, 0, baseX, gy, rx);
      g.addColorStop(0, 'rgba(6, 16, 30, 0.58)');
      g.addColorStop(0.55, 'rgba(10, 26, 44, 0.26)');
      g.addColorStop(1, 'rgba(10, 26, 44, 0)');
      ctx.save();
      ctx.translate(baseX, gy);
      ctx.scale(1, ry / rx);
      ctx.translate(-baseX, -gy);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(baseX, gy, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function render(now) {
      if (destroyed) return;
      const dt = Math.min(64, lastNow ? now - lastNow : 16);
      lastNow = now;
      clock += dt;

      // Advance tweens
      for (let i = tweens.length - 1; i >= 0; i -= 1) {
        const tw = tweens[i];
        if (typeof tw.shouldAbort === 'function' && tw.shouldAbort()) {
          tweens.splice(i, 1);
          tw.resolve();
          continue;
        }
        tw.elapsed += dt;
        const rawT = clamp(tw.elapsed / tw.duration, 0, 1);
        tw.update(tw.ease(rawT), dt, rawT);
        if (rawT >= 1) {
          tweens.splice(i, 1);
          tw.resolve();
        }
      }

      updateIdle();
      place();

      const { cw, ch, pad, H, dpr } = metrics;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      const baseX = cw / 2;
      const baseY = ch - pad;
      const fr = currentFrame();
      const s = H / art.refHeight;
      const [ax, ay] = anchorFor(fr.name.replace(/Blink$/, ''));
      const seated = SEATED_POSES.has(pose);
      const breath = breathingOn && !reducedMotion ? Math.sin((clock / 3400) * Math.PI * 2) : 0;
      const sy = squashY * (1 + breath * 0.011);
      const sx = squashX * (1 - breath * 0.004);

      ctx.globalAlpha = opacity;
      drawShadow(baseX, baseY, H);

      const swayLean = waveSwayOn && !reducedMotion ? Math.sin(clock / 170) * 0.035 : 0;

      ctx.save();
      ctx.translate(baseX, baseY - hop * H);
      ctx.rotate(lean + swayLean);
      ctx.scale(facing * sx * s, sy * s);

      // Swinging lower legs (drawn behind the coat while seated)
      if (sitLegs && seated && sitLegs.poses.has(pose) && ready(sitLegs.img)) {
        const swing = legSwingOn && !reducedMotion ? Math.sin(clock / 900) * 0.07 : 0;
        ctx.save();
        ctx.translate(sitLegs.pivot[0] - ax, sitLegs.pivot[1] - ay);
        ctx.rotate(swing);
        ctx.drawImage(sitLegs.img, sitLegs.x - sitLegs.pivot[0], sitLegs.y - sitLegs.pivot[1]);
        ctx.restore();
      }

      if (ready(fr.img)) {
        ctx.drawImage(fr.img, -ax, -ay);
      }
      ctx.restore();

      // Carried parcel (unmirrored, between body and mittens)
      if (carried && ready(carried.img)) {
        const gw = carried.wN * metrics.W * carried.scale;
        const gh = gw / carried.aspect;
        const gx = baseX + carried.offX * H;
        const gy = baseY + carried.offY * H - hop * H;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(carried.rot);
        ctx.shadowColor = 'rgba(6, 14, 26, 0.45)';
        ctx.shadowBlur = H * 0.06;
        ctx.shadowOffsetY = H * 0.03;
        ctx.drawImage(carried.img, -gw / 2, -gh / 2, gw, gh);
        ctx.restore();

        const ov = handOverlays[pose];
        if (ov && ready(ov.img)) {
          ctx.save();
          ctx.translate(baseX, baseY - hop * H);
          ctx.scale(facing * sx * s, sy * s);
          ctx.drawImage(ov.img, ov.x - ax, ov.y - ay);
          ctx.restore();
        }
      }

      ctx.globalAlpha = 1;
      global.requestAnimationFrame(render);
    }

    function updateIdle() {
      if (clock > nextBlinkAt) {
        blinkUntil = clock + 130;
        nextBlinkAt = clock + 2400 + Math.random() * 3200;
      }
      if (state === STATES.IDLE_SITTING) {
        if (!reducedMotion && clock > nextIdleLookAt && clock > idleLookUntil) {
          idleLookDir = Math.random() < 0.6 ? 1 : -1;
          idleLookUntil = clock + 1300 + Math.random() * 900;
          nextIdleLookAt = idleLookUntil + 5200 + Math.random() * 4800;
        }
        const looking = clock < idleLookUntil;
        pose = looking ? 'sitLook' : 'sit';
        facing = looking ? idleLookDir : 1;
      } else if (state === STATES.LOOK_AT_GIFT) {
        pose = 'sitLook';
        facing = glance < 0 ? -1 : 1;
      }
    }

    /* --------------------------- primitives -------------------------- */
    async function turnTo(nextPose, nextFacing, duration = 200) {
      if (pose === nextPose && facing === nextFacing) return;
      await tween(duration / 2, (t) => { squashX = lerp(1, 0.18, t); }, easeIn);
      pose = nextPose;
      facing = nextFacing;
      await tween(duration / 2, (t) => { squashX = lerp(0.18, 1, t); }, easeOut);
      squashX = 1;
    }

    let gazeToken = 0;
    let gazeChain = Promise.resolve();

    async function walkPathN(pointsN, walkState, shouldAbort, walkOpts = null) {
      setState(walkState);
      const { W, Hc, H } = metrics;
      const pts = pointsN.map((p) => ({ x: p.u * W, y: p.v * Hc }));
      const total = pathLength(pts) / H;
      if (total < 0.02) return true;

      if (reducedMotion) {
        await tween(160, (t) => { opacity = 1 - t; });
        const last = pointsN[pointsN.length - 1];
        pos.u = last.u;
        pos.v = last.v;
        await tween(160, (t) => { opacity = t; });
        opacity = 1;
        return true;
      }

      if (walkOpts && walkOpts.durationMs) {
        // Continuous eased travel across the whole polyline for smooth story pacing
        const segLens = [];
        let totalPx = 0;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
          segLens.push(d);
          totalPx += d;
        }
        if (totalPx < 1) return true;

        const firstDx = pts[1].x - pts[0].x;
        const initDir = Math.abs(firstDx) > metrics.H * 0.05 ? Math.sign(firstDx) : facing;
        if (pose !== 'walk' || initDir !== facing) {
          await turnTo('walk', initDir, pose === 'walk' ? 200 : 240);
          if (typeof shouldAbort === 'function' && shouldAbort()) {
            hop = 0;
            return false;
          }
        }

        let prevU = pos.u;
        let prevV = pos.v;
        const easeFn = typeof walkOpts.easing === 'function' ? walkOpts.easing : easeInOut;
        await tween(
          walkOpts.durationMs,
          (easedT, _dt, rawT) => {
            const targetDist = clamp(easedT, 0, 1) * totalPx;
            let acc = 0;
            let segIdx = segLens.length - 1;
            let segT = 1;
            for (let i = 0; i < segLens.length; i += 1) {
              const sLen = segLens[i];
              if (acc + sLen >= targetDist || i === segLens.length - 1) {
                segIdx = i;
                segT = sLen > 0 ? clamp((targetDist - acc) / sLen, 0, 1) : 1;
                break;
              }
              acc += sLen;
            }
            const a = pointsN[segIdx];
            const b = pointsN[segIdx + 1];
            const nextU = lerp(a.u, b.u, segT);
            const nextV = lerp(a.v, b.v, segT);
            const stepDxPx = (nextU - prevU) * metrics.W;
            const stepDyPx = (nextV - prevV) * metrics.Hc;
            if (Math.abs(stepDxPx) > 0.35) {
              facing = Math.sign(stepDxPx);
            }
            walkDistance += Math.hypot(stepDxPx, stepDyPx) / Math.max(1, metrics.H);
            pos.u = nextU;
            pos.v = nextV;
            prevU = nextU;
            prevV = nextV;
            const stride = art.strideCycle || 0.6;
            const hopEnv = Math.sin(clamp(rawT || 0, 0, 1) * Math.PI);
            hop = Math.abs(Math.sin((walkDistance / stride) * Math.PI * 2)) * 0.011 * hopEnv;
          },
          easeFn,
          shouldAbort,
        );
        hop = 0;
        return !(typeof shouldAbort === 'function' && shouldAbort());
      }

      // Brisk little trot for parcel pickup/delivery: kept snappy for gift flow.
      const duration = clamp(total / 1.35, 0.55, 2.2) * 1000;
      const speed = total / duration; // H per ms

      for (let i = 0; i < pointsN.length - 1; i += 1) {
        if (typeof shouldAbort === 'function' && shouldAbort()) {
          hop = 0;
          return false;
        }
        const a = pointsN[i];
        const b = pointsN[i + 1];
        const dxPx = (b.u - a.u) * metrics.W;
        const dyPx = (b.v - a.v) * metrics.Hc;
        const segLen = Math.hypot(dxPx, dyPx) / metrics.H;
        if (segLen < 0.01) continue;
        const dir = Math.abs(dxPx) > metrics.H * 0.05 ? Math.sign(dxPx) : facing;
        if (pose !== 'walk' || dir !== facing) {
          await turnTo('walk', dir, pose === 'walk' ? 150 : 180);
          if (typeof shouldAbort === 'function' && shouldAbort()) {
            hop = 0;
            return false;
          }
        }
        const segMs = segLen / speed;
        let prevT = 0;
        await tween(
          segMs,
          (t) => {
            pos.u = lerp(a.u, b.u, t);
            pos.v = lerp(a.v, b.v, t);
            walkDistance += (t - prevT) * segLen;
            prevT = t;
            // vertical bob synced to the step cycle
            const stride = art.strideCycle || 0.6;
            hop = Math.abs(Math.sin((walkDistance / stride) * Math.PI * 2)) * 0.012;
          },
          (t) => t,
        );
      }
      hop = 0;
      return !(typeof shouldAbort === 'function' && shouldAbort());
    }

    /* ---------------------------- public API -------------------------- */
    const api = {
      STATES,
      get state() {
        return state;
      },
      isIdle() {
        return state === STATES.IDLE_SITTING || state === STATES.LOOK_AT_GIFT;
      },
      sizePx() {
        return metrics.H;
      },
      clusterSize() {
        return { W: metrics.W, Hc: metrics.Hc };
      },
      feetPx,
      seatGeometry,
      handReach(name = 'bend') {
        return Math.abs(handOffset(name, 1).x);
      },

      sitAtSeat() {
        const g = seatGeometry();
        pos.u = g.seat.u;
        pos.v = g.seat.v;
        groundV = g.ground;
        pose = 'sit';
        facing = 1;
        carried = null;
        squashX = 1;
        squashY = 1;
        hop = 0;
        lean = 0;
        opacity = 1;
        waveSwayOn = false;
        tweens.length = 0;
        forceState(STATES.IDLE_SITTING);
      },

      setGlance(dir) {
        if (state === STATES.IDLE_SITTING && dir) {
          setState(STATES.LOOK_AT_GIFT);
          glance = dir;
        } else if (state === STATES.LOOK_AT_GIFT) {
          if (dir) glance = dir;
          else {
            glance = 0;
            setState(STATES.IDLE_SITTING);
          }
        }
      },

      async lookAt(dir) {
        if (state === STATES.IDLE_SITTING) setState(STATES.LOOK_AT_GIFT);
        glance = dir || 1;
        await wait(reducedMotion ? 60 : 260);
      },

      async standUp() {
        setState(STATES.STAND_UP);
        breathingOn = false;
        await tween(140, (t) => { squashY = lerp(1, 0.93, t); }, easeOut);
        const g = seatGeometry();
        pose = 'stand';
        facing = 1;
        pos.u = g.stand.u;
        pos.v = g.stand.v;
        await tween(240, (t) => {
          squashY = lerp(1.06, 1, t);
          hop = Math.sin(t * Math.PI) * 0.03;
        }, easeOut);
        squashY = 1;
        hop = 0;
        breathingOn = true;
      },

      walkTo(pointsN) {
        return walkPathN(pointsN, STATES.WALK_TO_GIFT);
      },

      walkBack(pointsN) {
        return walkPathN(pointsN, STATES.WALK_BACK);
      },

      /**
       * @param {{img:HTMLImageElement, rectN:{l:number,t:number,r:number,b:number}, rot:number, onGrab:Function}} gift
       */
      async pickUp(gift) {
        setState(STATES.PICK_UP_GIFT);
        const { W, Hc, H } = metrics;
        const gcx = ((gift.rectN.l + gift.rectN.r) / 2) * W;
        const gcy = ((gift.rectN.t + gift.rectN.b) / 2) * Hc;
        const side = gcx >= pos.u * W ? 1 : -1;
        if (pose !== 'walk' || facing !== side) await turnTo('walk', side, 150);

        // Bend down, reaching with both mittens
        pose = 'bend';
        await tween(260, (t) => { squashY = lerp(1, 0.985, t); }, easeOut);

        const aspect = gift.img.naturalWidth / Math.max(1, gift.img.naturalHeight) || 1;
        carried = {
          img: gift.img,
          wN: gift.rectN.r - gift.rectN.l,
          aspect,
          offX: (gcx - pos.u * W) / H,
          offY: (gcy - pos.v * Hc) / H,
          scale: 1,
          rot: gift.rot || 0,
        };
        if (typeof gift.onGrab === 'function') gift.onGrab();

        // Lift a touch off the snow while still bent
        const sOff = { x: carried.offX, y: carried.offY, r: carried.rot };
        await tween(200, (t) => {
          carried.offY = lerp(sOff.y, sOff.y - 0.05, t);
          carried.rot = lerp(sOff.r, 0, t);
        }, easeOut);

        // Straighten up into the carry pose, gift travelling into the arms
        setState(STATES.CARRY_GIFT);
        pose = 'carry';
        squashY = 1;
        const from = { x: carried.offX, y: carried.offY };
        const to = handOffset('carry', side);
        await tween(340, (t) => {
          carried.offX = lerp(from.x, to.x, t);
          carried.offY = lerp(from.y, to.y, t);
          carried.scale = lerp(1, art.carryScale || 0.92, t);
          hop = Math.sin(t * Math.PI) * 0.02;
        });
        hop = 0;
      },

      async turnToViewer() {
        if (state !== STATES.CARRY_GIFT) throw new Error('[Santa] turnToViewer requires CARRY_GIFT');
        const from = carried ? { x: carried.offX, y: carried.offY } : null;
        const to = handOffset('present', 1);
        await tween(110, (t) => {
          squashX = lerp(1, 0.18, t);
          if (from) carried.offX = lerp(from.x, from.x * 0.4, t);
        }, easeIn);
        pose = 'present';
        facing = 1;
        await tween(150, (t) => {
          squashX = lerp(0.18, 1, t);
          if (from) {
            carried.offX = lerp(from.x * 0.4, to.x, t);
            carried.offY = lerp(from.y, to.y, t);
          }
        }, easeOut);
        squashX = 1;
      },

      async present() {
        setState(STATES.PRESENT_GIFT);
        const startY = carried ? carried.offY : 0;
        const startS = carried ? carried.scale : 1;
        await tween(460, (t) => {
          hop = Math.sin(t * Math.PI) * 0.035;
          squashY = 1 + Math.sin(t * Math.PI) * 0.025;
          if (carried) {
            carried.offY = lerp(startY, startY - 0.06, t);
            carried.scale = lerp(startS, startS * 1.12, t);
          }
        });
        hop = 0;
        squashY = 1;
      },

      /** Detaches the parcel and returns its viewport rect so it can fly toward the viewer. */
      releaseGift() {
        if (!carried) return null;
        const rect = actorEl.getBoundingClientRect();
        const { cw, ch, pad, H } = metrics;
        const scaleX = rect.width / cw || 1;
        const gw = carried.wN * metrics.W * carried.scale;
        const gh = gw / carried.aspect;
        const cx = rect.left + (cw / 2 + carried.offX * H) * scaleX;
        const cy = rect.top + (ch - pad + carried.offY * H) * scaleX;
        const out = { left: cx - (gw * scaleX) / 2, top: cy - (gh * scaleX) / 2, width: gw * scaleX, height: gh * scaleX, img: carried.img };
        carried = null;
        return out;
      },

      async wave(durationMs = 1100) {
        const seated = SEATED_POSES.has(pose);
        setState(STATES.WAVE);
        pose = seated ? 'sitWave' : 'wave';
        facing = 1;
        waveSwayOn = true;
        await wait(durationMs);
        waveSwayOn = false;
        lean = 0;
      },

      async sitDown() {
        setState(STATES.SIT_DOWN);
        await turnTo('stand', 1, 200);
        await tween(150, (t) => { squashY = lerp(1, 0.94, t); }, easeIn);
        const g = seatGeometry();
        pose = 'sit';
        facing = 1;
        pos.u = g.seat.u;
        pos.v = g.seat.v;
        groundV = g.ground;
        await tween(260, (t) => { squashY = lerp(1.04, 1, t); }, easeOut);
        squashY = 1;
      },

      finishSeated() {
        if (state === STATES.WAVE) {
          pose = 'sit';
          setState(STATES.IDLE_SITTING);
        } else if (state === STATES.SIT_DOWN) {
          setState(STATES.IDLE_SITTING);
        }
        nextIdleLookAt = clock + 4000;
      },

      async seatedWave(durationMs = 1500) {
        if (state === STATES.SIT_DOWN || state === STATES.IDLE_SITTING || state === STATES.LOOK_AT_GIFT) {
          if (state === STATES.LOOK_AT_GIFT) setState(STATES.IDLE_SITTING);
          setState(STATES.WAVE);
          pose = 'sitWave';
          facing = 1;
          waveSwayOn = true;
          await wait(durationMs);
          waveSwayOn = false;
          pose = 'sit';
          setState(STATES.IDLE_SITTING);
        }
      },

      /**
       * Full story-driven Star Gazing cycle:
       * ENTER (delay + standUp) -> APPROACH (slow curved walk) -> LOOK_UP -> WAIT (4.9s) -> EXIT -> RESET
       */
      startGazeCycle(cfg) {
        const optionsObj = typeof cfg === 'function' ? { onComplete: cfg } : (cfg || {});
        const targetN = optionsObj.targetN || { u: 0.25, v: 0.945 };
        const onComplete = typeof optionsObj.onComplete === 'function' ? optionsObj.onComplete : null;
        const holdUntilExit = optionsObj.holdUntilExit !== undefined ? Boolean(optionsObj.holdUntilExit) : true;
        const myToken = ++gazeToken;
        gazeEarlyExit = false;

        gazeChain = gazeChain.then(async () => {
          const aborted = () => myToken !== gazeToken || destroyed || gazeEarlyExit;
          const finishReset = () => {
            gazeStoryPhase = 'IDLE';
            gazeEarlyExit = false;
            if (onComplete) onComplete();
          };

          if (myToken !== gazeToken || destroyed) {
            finishReset();
            return;
          }

          gazeStoryPhase = 'ENTER';
          if (!reducedMotion) {
            // Brief glance toward the star while still seated on the log bench
            if (state === STATES.IDLE_SITTING) {
              setState(STATES.LOOK_AT_GIFT);
              glance = 1;
            }
            await waitCancellable(250);
          }

          if (aborted()) {
            if (state === STATES.LOOK_AT_GIFT) {
              glance = 0;
              setState(STATES.IDLE_SITTING);
            }
            finishReset();
            return;
          }

          if (state === STATES.LOOK_AT_GIFT) {
            glance = 0;
            setState(STATES.IDLE_SITTING);
          }
          if (state === STATES.IDLE_SITTING) {
            await api.standUp();
          }
          if (myToken !== gazeToken || destroyed) {
            finishReset();
            return;
          }

          if (gazeEarlyExit) {
            gazeStoryPhase = 'EXIT';
            await api.sitDown();
            api.finishSeated();
            gazeStoryPhase = 'RESET';
            finishReset();
            return;
          }

          gazeStoryPhase = 'APPROACH';
          const startN = { u: pos.u, v: pos.v };
          const midN = {
            u: lerp(startN.u, targetN.u, 0.52),
            v: Math.max(startN.v, targetN.v) + 0.015,
          };
          const approached = await walkPathN(
            [startN, midN, targetN],
            STATES.WALK_TO_GIFT,
            aborted,
            { durationMs: reducedMotion ? 160 : 1850, easing: easeInOut },
          );

          if (!aborted() && approached) {
            gazeStoryPhase = 'LOOK_UP';
            await turnTo('gaze', 1, reducedMotion ? 100 : 280);
            if (!aborted()) {
              setState(STATES.GAZE_TREE);
              breathingOn = true;
              if (!reducedMotion) {
                await waitCancellable(220);
              }
            }
            if (!aborted()) {
              gazeStoryPhase = 'WAIT';
              if (holdUntilExit) {
                await waitUntilExit();
              } else {
                await waitCancellable(reducedMotion ? 4500 : 4900);
              }
            }
          }

          if (myToken !== gazeToken || destroyed) {
            finishReset();
            return;
          }

          gazeStoryPhase = 'EXIT';
          if (!reducedMotion && state === STATES.GAZE_TREE) {
            await wait(1350);
          }
          const g = seatGeometry();
          const curN = { u: pos.u, v: pos.v };
          const fullDist = Math.max(0.02, Math.hypot((targetN.u - g.stand.u) * metrics.W, (targetN.v - g.stand.v) * metrics.Hc));
          const curDist = Math.hypot((curN.u - g.stand.u) * metrics.W, (curN.v - g.stand.v) * metrics.Hc);
          const exitWalkMs = reducedMotion ? 160 : clamp((curDist / fullDist) * 1900, 900, 2100);

          if (curDist > metrics.H * 0.08 && (state === STATES.GAZE_TREE || state === STATES.WALK_TO_GIFT || state === STATES.STAND_UP)) {
            const retMidN = {
              u: lerp(curN.u, g.stand.u, 0.5),
              v: Math.max(curN.v, g.stand.v) + 0.014,
            };
            await walkPathN(
              [curN, retMidN, g.stand],
              STATES.WALK_BACK,
              () => myToken !== gazeToken || destroyed,
              { durationMs: exitWalkMs, easing: easeInOut },
            );
          }

          if (myToken !== gazeToken || destroyed) {
            finishReset();
            return;
          }

          if (state === STATES.WALK_BACK || state === STATES.STAND_UP || state === STATES.GAZE_TREE || state === STATES.WALK_TO_GIFT) {
            await api.sitDown();
            api.finishSeated();
          }
          gazeStoryPhase = 'RESET';
          finishReset();
        });
        return gazeChain;
      },

      requestEarlyGazeExit() {
        if (gazeStoryPhase === 'IDLE' || gazeStoryPhase === 'EXIT' || gazeStoryPhase === 'RESET') return;
        gazeEarlyExit = true;
        if (typeof activeWaitCancel === 'function') {
          activeWaitCancel();
        }
      },

      getGazePhase() {
        return gazeStoryPhase;
      },

      /**
       * Stand up from the log bench, walk to targetN near the tree, and gaze upward.
       */
      enterGaze(targetN = { u: 0.23, v: 0.92 }) {
        const myToken = ++gazeToken;
        gazeChain = gazeChain.then(async () => {
          if (myToken !== gazeToken || destroyed) return;
          if (state === STATES.LOOK_AT_GIFT) setState(STATES.IDLE_SITTING);
          if (state === STATES.IDLE_SITTING) {
            await api.standUp();
          }
          if (myToken !== gazeToken || destroyed) return;

          const startN = { u: pos.u, v: pos.v };
          const completed = await walkPathN(
            [startN, targetN],
            STATES.WALK_TO_GIFT,
            () => myToken !== gazeToken || destroyed,
          );
          if (!completed || myToken !== gazeToken || destroyed) return;

          await turnTo('gaze', 1, reducedMotion ? 100 : 180);
          if (myToken !== gazeToken || destroyed) return;
          setState(STATES.GAZE_TREE);
          breathingOn = true;
        });
        return gazeChain;
      },

      /**
       * Leave Star Gazing Mode: walk back to the log bench and sit down cleanly.
       */
      exitGaze() {
        const myToken = ++gazeToken;
        gazeChain = gazeChain.then(async () => {
          if (myToken !== gazeToken || destroyed) return;
          if (state === STATES.IDLE_SITTING) return;
          const g = seatGeometry();
          const curN = { u: pos.u, v: pos.v };
          if (state === STATES.GAZE_TREE || state === STATES.WALK_TO_GIFT || state === STATES.STAND_UP) {
            await walkPathN(
              [curN, g.stand],
              STATES.WALK_BACK,
              () => myToken !== gazeToken || destroyed,
            );
          }
          if (myToken !== gazeToken || destroyed) return;
          if (state === STATES.WALK_BACK) {
            await api.sitDown();
            api.finishSeated();
          }
        });
        return gazeChain;
      },

      /** Re-anchor after a resize (positions are normalized, only size changes). */
      relayout() {
        measure();
        if (SEATED_POSES.has(pose) && (state === STATES.IDLE_SITTING || state === STATES.LOOK_AT_GIFT)) {
          const g = seatGeometry();
          pos.u = g.seat.u;
          pos.v = g.seat.v;
          groundV = g.ground;
        }
      },

      destroy() {
        destroyed = true;
        if (typeof activeWaitCancel === 'function') activeWaitCancel();
        tweens.length = 0;
      },
    };

    measure();
    api.sitAtSeat();
    nextBlinkAt = 1800;
    nextIdleLookAt = 4500;
    global.requestAnimationFrame(render);
    return api;
  }

  global.TinySanta = { STATES, TRANSITIONS, createSantaActor, planPath };
})(window);
