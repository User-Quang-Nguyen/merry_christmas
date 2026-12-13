/*
 * North Pole Wishing Postbox & Sky Wishing Stars
 * Lets visitors drop a short Christmas wish into the snow-covered postbox;
 * the letter rises as a golden comet into clear night sky and becomes a lasting twinkling star.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'phep-mau-nho:wishes:v1';
  const MAX_STARS = 18;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function readWishes() {
    try {
      const raw = JSON.parse(global.localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((item) => item && typeof item.text === 'string' && item.text.trim())
        .slice(-MAX_STARS);
    } catch (_) {
      return [];
    }
  }

  function writeWishes(list) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-MAX_STARS)));
    } catch (_) {
      // Ignore storage failures in restricted modes
    }
  }

  function init(options) {
    const {
      triggerEl,
      modalEl,
      starsLayerEl,
      moonEl,
      toastEl,
      frontFX,
      playSfx,
      onInteract,
      reducedMotion = false,
      isBusy,
    } = options || {};

    if (!triggerEl || !modalEl || !starsLayerEl) {
      return { isOpen: () => false, open: () => {}, close: () => {}, count: () => 0 };
    }

    const backdropEl = modalEl.querySelector('.wish-modal-backdrop');
    const closeBtn = modalEl.querySelector('#close-wish-modal-btn');
    const cancelBtn = modalEl.querySelector('#cancel-wish-btn');
    const formEl = modalEl.querySelector('#wish-form');
    const textInput = modalEl.querySelector('#wish-text-input');
    const authorInput = modalEl.querySelector('#wish-author-input');
    const chips = Array.from(modalEl.querySelectorAll('.wish-chip'));

    let open = false;
    let toastTimer = null;
    let wishes = readWishes();
    let pinnedStarId = null;

    // Shared midnight-gold floating popover displaying a wishing star's message
    const popoverEl = document.createElement('div');
    popoverEl.className = 'wishing-star-popover hidden';
    popoverEl.setAttribute('role', 'status');
    const popoverQuote = document.createElement('p');
    popoverQuote.className = 'wish-popover-quote';
    const popoverAuthor = document.createElement('p');
    popoverAuthor.className = 'wish-popover-author';
    popoverEl.appendChild(popoverQuote);
    popoverEl.appendChild(popoverAuthor);
    starsLayerEl.appendChild(popoverEl);

    function hidePopover() {
      pinnedStarId = null;
      popoverEl.classList.add('hidden');
    }

    function showPopover(starBtn, wish, pin = false) {
      if (!starBtn || !wish) return;
      if (pin) pinnedStarId = wish.id;
      popoverQuote.textContent = `“${wish.text}”`;
      if (wish.author) {
        popoverAuthor.textContent = `— ${wish.author}`;
        popoverAuthor.classList.remove('hidden');
      } else {
        popoverAuthor.textContent = '';
        popoverAuthor.classList.add('hidden');
      }

      const layerRect = starsLayerEl.getBoundingClientRect();
      const btnRect = starBtn.getBoundingClientRect();
      const cx = btnRect.left + btnRect.width / 2 - layerRect.left;
      const cy = btnRect.top + btnRect.height / 2 - layerRect.top;

      // Keep popover safely inside horizontal layer bounds
      const halfMax = Math.min(140, layerRect.width * 0.42);
      const clampedX = clamp(cx, halfMax + 14, Math.max(halfMax + 14, layerRect.width - halfMax - 14));
      const placeBelow = cy < layerRect.height * 0.22;

      popoverEl.style.left = `${clampedX.toFixed(1)}px`;
      popoverEl.style.top = `${(placeBelow ? cy + 20 : cy - 18).toFixed(1)}px`;
      popoverEl.classList.toggle('is-below', placeBelow);
      popoverEl.classList.remove('hidden');
    }

    function getMoonBoxPct() {
      const layerRect = starsLayerEl.getBoundingClientRect();
      if (moonEl && layerRect.width > 0 && layerRect.height > 0) {
        const mr = moonEl.getBoundingClientRect();
        return {
          x0: ((mr.left - layerRect.left) / layerRect.width) * 100 - 4,
          x1: ((mr.right - layerRect.left) / layerRect.width) * 100 + 4,
          y0: ((mr.top - layerRect.top) / layerRect.height) * 100 - 4,
          y1: ((mr.bottom - layerRect.top) / layerRect.height) * 100 + 4,
        };
      }
      return { x0: 14, x1: 28, y0: 8, y1: 28 };
    }

    function isSafeSkyPoint(x, y, moonBox) {
      // Corner pine boughs
      if (x < 12 || x > 88) return false;
      // Central masthead typography band
      if (x > 26 && x < 74 && y < 27) return false;
      // Moon & halo
      if (x >= moonBox.x0 && x <= moonBox.x1 && y >= moonBox.y0 && y <= moonBox.y1) return false;
      // Tree topper star & upper crown clearance
      if (x > 42 && x < 58 && y > 22) return false;
      return true;
    }

    function pickStarCoords() {
      const moonBox = getMoonBoxPct();
      const vw = global.innerWidth || 1200;
      const yMin = vw <= 768 ? 17 : 11;
      const yMax = vw <= 768 ? 41 : 43;
      let best = { x: 76, y: 20 };
      let bestDist = -1;

      for (let attempt = 0; attempt < 56; attempt += 1) {
        const x = 13 + Math.random() * 74;
        const y = yMin + Math.random() * (yMax - yMin);
        if (!isSafeSkyPoint(x, y, moonBox)) continue;
        let minD = 999;
        for (let i = 0; i < wishes.length; i += 1) {
          const dx = x - wishes[i].x;
          const dy = (y - wishes[i].y) * 1.35;
          const d = Math.hypot(dx, dy);
          if (d < minD) minD = d;
        }
        if (minD > bestDist) {
          bestDist = minD;
          best = { x, y };
        }
        if (minD >= 11) break;
      }
      return {
        x: Number(best.x.toFixed(2)),
        y: Number(best.y.toFixed(2)),
      };
    }

    function createStarNode(wish, isNew = false) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wishing-star' + (isNew ? ' is-new' : '');
      btn.setAttribute('data-wish-id', wish.id);
      btn.style.left = `${wish.x}%`;
      btn.style.top = `${wish.y}%`;
      btn.style.setProperty('--ws-delay', `${(wish.phase || 0).toFixed(2)}s`);
      btn.style.setProperty('--ws-scale', `${(wish.size || 1).toFixed(2)}`);
      btn.setAttribute('aria-label', `Ngôi sao điều ước: ${wish.text}`);

      btn.innerHTML =
        '<span class="wishing-star-halo" aria-hidden="true"></span>' +
        '<svg class="wishing-star-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
        '<path d="M12 1.5L14.3 9.7L22.5 12L14.3 14.3L12 22.5L9.7 14.3L1.5 12L9.7 9.7L12 1.5Z" fill="#F7DFB0"/>' +
        '</svg>';

      btn.addEventListener('pointerenter', () => {
        showPopover(btn, wish, false);
        if (typeof playSfx === 'function') playSfx('playHoverTine', 6);
      });
      btn.addEventListener('pointerleave', () => {
        if (pinnedStarId !== wish.id) hidePopover();
      });
      btn.addEventListener('focus', () => showPopover(btn, wish, false));
      btn.addEventListener('blur', () => {
        if (pinnedStarId !== wish.id) hidePopover();
      });
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (pinnedStarId === wish.id && !popoverEl.classList.contains('hidden')) {
          hidePopover();
        } else {
          showPopover(btn, wish, true);
          if (typeof playSfx === 'function') playSfx('playHoverTine', 5);
        }
      });

      if (isNew) {
        global.setTimeout(() => btn.classList.remove('is-new'), 1400);
      }
      return btn;
    }

    function renderAllStars() {
      const existing = Array.from(starsLayerEl.querySelectorAll('.wishing-star'));
      existing.forEach((node) => node.remove());
      wishes.forEach((w) => {
        starsLayerEl.insertBefore(createStarNode(w, false), popoverEl);
      });
    }

    function showToast(message) {
      if (!toastEl) return;
      if (message) toastEl.textContent = message;
      toastEl.classList.remove('hidden');
      if (toastTimer) global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(() => {
        toastEl.classList.add('hidden');
        toastTimer = null;
      }, 3400);
    }

    function launchCometToSky(wish) {
      const postRect = triggerEl.getBoundingClientRect();
      const layerRect = starsLayerEl.getBoundingClientRect();
      const sx = postRect.left + postRect.width * 0.5;
      const sy = postRect.top + postRect.height * 0.28;
      const tx = layerRect.left + (wish.x / 100) * layerRect.width;
      const ty = layerRect.top + (wish.y / 100) * layerRect.height;

      const finalizeStar = () => {
        wishes.push(wish);
        if (wishes.length > MAX_STARS) {
          wishes = wishes.slice(wishes.length - MAX_STARS);
          renderAllStars();
        } else {
          starsLayerEl.insertBefore(createStarNode(wish, true), popoverEl);
        }
        writeWishes(wishes);
        if (frontFX && typeof frontFX.emitStarBurst === 'function') {
          frontFX.emitStarBurst(tx, ty);
        }
        showToast('Điều ước của bạn đã hóa thành một ngôi sao trên bầu trời đêm');
      };

      if (reducedMotion) {
        finalizeStar();
        return;
      }

      const comet = document.createElement('div');
      comet.className = 'wish-comet';
      comet.setAttribute('aria-hidden', 'true');
      document.body.appendChild(comet);

      // Gentle upward arc control point curving softly across the winter night sky
      const cx = (sx + tx) * 0.5 + (tx >= sx ? -48 : 48);
      const cy = Math.min(sy, ty) - Math.max(70, Math.abs(sx - tx) * 0.22);
      const duration = 940;
      const startMs = performance.now();
      let lastSparkMs = 0;

      function step(nowMs) {
        const rawT = clamp((nowMs - startMs) / duration, 0, 1);
        // Smooth easeOutCubic
        const t = 1 - Math.pow(1 - rawT, 2.4);
        const u = 1 - t;
        const x = u * u * sx + 2 * u * t * cx + t * t * tx;
        const y = u * u * sy + 2 * u * t * cy + t * t * ty;

        comet.style.transform = `translate3d(${(x - 10).toFixed(1)}px, ${(y - 10).toFixed(1)}px, 0) scale(${(1.15 - t * 0.45).toFixed(3)})`;
        comet.style.opacity = rawT > 0.88 ? ((1 - rawT) / 0.12).toFixed(2) : '1';

        if (frontFX && typeof frontFX.emitHoverSparks === 'function' && nowMs - lastSparkMs > 48) {
          frontFX.emitHoverSparks(x, y);
          lastSparkMs = nowMs;
        }

        if (rawT < 1) {
          global.requestAnimationFrame(step);
        } else {
          comet.remove();
          finalizeStar();
        }
      }

      global.requestAnimationFrame(step);
    }

    function openModal() {
      if (open) return;
      if (typeof isBusy === 'function' && isBusy()) return;
      if (typeof onInteract === 'function') onInteract();
      hidePopover();
      open = true;
      modalEl.classList.remove('hidden');
      if (textInput) {
        global.requestAnimationFrame(() => textInput.focus({ preventScroll: true }));
      }
    }

    function closeModal() {
      if (!open) return;
      open = false;
      modalEl.classList.add('hidden');
      triggerEl.focus({ preventScroll: true });
    }

    triggerEl.addEventListener('click', (ev) => {
      ev.preventDefault();
      openModal();
    });

    if (backdropEl) backdropEl.addEventListener('click', closeModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const sample = chip.getAttribute('data-wish') || chip.textContent.trim();
        if (textInput && sample) {
          textInput.value = sample;
          textInput.focus({ preventScroll: true });
        }
      });
    });

    if (formEl) {
      formEl.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const rawText = textInput ? textInput.value.trim() : '';
        if (!rawText) {
          if (textInput) textInput.focus({ preventScroll: true });
          return;
        }
        const safeText = rawText.slice(0, 110);
        const safeAuthor = authorInput ? authorInput.value.trim().slice(0, 36) : '';
        const coords = pickStarCoords();
        const wish = {
          id: `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          text: safeText,
          author: safeAuthor,
          x: coords.x,
          y: coords.y,
          size: 0.92 + Math.random() * 0.28,
          phase: Math.random() * 4.5,
        };

        if (textInput) textInput.value = '';
        if (authorInput) authorInput.value = '';
        open = false;
        modalEl.classList.add('hidden');

        if (typeof onInteract === 'function') onInteract();
        if (typeof playSfx === 'function') playSfx('playWishLaunchChime');
        launchCometToSky(wish);
      });
    }

    document.addEventListener('click', (ev) => {
      if (!popoverEl.classList.contains('hidden') && !starsLayerEl.contains(ev.target)) {
        hidePopover();
      }
    });

    renderAllStars();

    return {
      isOpen: () => open,
      open: openModal,
      close: closeModal,
      count: () => wishes.length,
    };
  }

  global.WishingStars = { init };
})(window);
