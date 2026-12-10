/*
 * Hidden Cabin Portal, Chibi Card Studio & Tree-Canopy Drag-and-Drop Ornaments.
 * Persists user-created cards in localStorage (phep-mau-nho:tree-cards:v1).
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'phep-mau-nho:tree-cards:v1';
  const MAX_TREE_CARDS = 8;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /**
   * Keep ornaments cleanly inside the painted Christmas tree's triangular canopy.
   * Normalized coordinates relative to #hero-tree-wrap (0..1).
   */
  function clampToTreeCanopy(u, v) {
    const cv = clamp(v, 0.2, 0.84);
    const t = (cv - 0.18) / (0.86 - 0.18); // 0 near star, 1 near lower boughs
    const halfSpan = 0.065 + t * 0.295;
    const cu = clamp(u, 0.5 - halfSpan, 0.5 + halfSpan);
    return { u: Number(cu.toFixed(4)), v: Number(cv.toFixed(4)) };
  }

  function makeDefaultAvatar(costume) {
    // Soft winter-star Chibi placeholder portrait if user creates a card before uploading a photo
    const c = document.createElement('canvas');
    c.width = 220;
    c.height = 220;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(110, 90, 12, 110, 110, 110);
    g.addColorStop(0, '#F7DFB0');
    g.addColorStop(1, '#D8A85A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 220, 220);

    // Cute rosy cheeks & smiling eyes
    ctx.fillStyle = '#3B251E';
    ctx.beginPath();
    ctx.arc(82, 108, 6, 0, Math.PI * 2);
    ctx.arc(138, 108, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3B251E';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(110, 118, 14, 0.2, Math.PI - 0.2);
    ctx.stroke();

    return global.ChibiStylizer
      ? global.ChibiStylizer.stylizePortrait(c, { intensity: 0.2, costume })
      : c.toDataURL('image/png');
  }

  function readSavedCards() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, MAX_TREE_CARDS) : [];
    } catch (_) {
      return [];
    }
  }

  function writeSavedCards(cards) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(cards.slice(0, MAX_TREE_CARDS)));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function init(options) {
    const {
      cabinTrigger,
      treeWrap,
      ornamentsLayer,
      studioModal,
      dragProxy,
      onInspectCard,
      onHangSound,
      onOpenStudioSound,
      onBurstTree,
    } = options;

    if (!studioModal || !treeWrap || !ornamentsLayer) {
      return { getCards: () => [], openStudio: () => {}, removeCard: () => {} };
    }

    const themeListEl = document.getElementById('studio-theme-list');
    const costumeListEl = document.getElementById('studio-costume-list');
    const photoInput = document.getElementById('studio-photo-input');
    const intensityInput = document.getElementById('studio-intensity');
    const previewImg = document.getElementById('studio-preview-img');
    const previewCard = document.getElementById('studio-preview-card');
    const previewWish = document.getElementById('studio-preview-wish');
    const previewSender = document.getElementById('studio-preview-sender');
    const senderInput = document.getElementById('studio-sender');
    const wishInput = document.getElementById('studio-wish');
    const dragStartBtn = document.getElementById('studio-drag-btn');
    const closeStudioBtn = document.getElementById('close-studio-btn');
    const studioBackdrop = studioModal.querySelector('.modal-backdrop');
    const studioLimitNote = document.getElementById('studio-limit-note');

    const themes = Array.isArray(global.CARD_THEMES) ? global.CARD_THEMES : [];
    const costumes = Array.isArray(global.CHIBI_COSTUMES) ? global.CHIBI_COSTUMES : [];

    let savedCards = readSavedCards();
    let uploadedSourceImg = null;
    let draft = {
      theme: themes[0] ? themes[0].id : 'wax-crimson',
      costume: costumes[0] ? costumes[0].id : 'santa',
      intensity: 0.7,
      sender: '',
      wish: '',
      avatar: '',
    };

    function refreshPreviewAvatar() {
      if (uploadedSourceImg && global.ChibiStylizer) {
        draft.avatar = global.ChibiStylizer.stylizePortrait(uploadedSourceImg, {
          intensity: draft.intensity,
          costume: draft.costume,
        });
      } else {
        draft.avatar = makeDefaultAvatar(draft.costume);
      }
      if (previewImg) previewImg.src = draft.avatar;
    }

    function refreshPreviewCard() {
      if (previewCard) previewCard.setAttribute('data-theme', draft.theme);
      if (previewWish) {
        previewWish.textContent =
          (wishInput && wishInput.value.trim()) ||
          'Chúc bạn một đêm Giáng Sinh an lành và thật nhiều điều ước thành hiện thực!';
      }
      if (previewSender) {
        const s = (senderInput && senderInput.value.trim()) || 'Người gửi bí mật';
        previewSender.textContent = `— ${s}`;
      }
      if (studioLimitNote) {
        const full = savedCards.length >= MAX_TREE_CARDS;
        studioLimitNote.classList.toggle('hidden', !full);
        if (dragStartBtn) dragStartBtn.disabled = full;
      }
    }

    // Build theme & costume selector pills
    if (themeListEl && themes.length) {
      themeListEl.innerHTML = '';
      themes.forEach((th) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'studio-pill' + (th.id === draft.theme ? ' is-active' : '');
        btn.dataset.themeId = th.id;
        btn.innerHTML = `<span class="pill-swatch" style="background:${th.bg};border-color:${th.gold}"></span><span>${th.shortName}</span>`;
        btn.addEventListener('click', () => {
          draft.theme = th.id;
          themeListEl.querySelectorAll('.studio-pill').forEach((b) => b.classList.toggle('is-active', b === btn));
          refreshPreviewCard();
        });
        themeListEl.appendChild(btn);
      });
    }

    if (costumeListEl && costumes.length) {
      costumeListEl.innerHTML = '';
      costumes.forEach((c) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'studio-pill' + (c.id === draft.costume ? ' is-active' : '');
        btn.dataset.costumeId = c.id;
        btn.textContent = c.name;
        btn.addEventListener('click', () => {
          draft.costume = c.id;
          costumeListEl.querySelectorAll('.studio-pill').forEach((b) => b.classList.toggle('is-active', b === btn));
          refreshPreviewAvatar();
        });
        costumeListEl.appendChild(btn);
      });
    }

    if (photoInput) {
      photoInput.addEventListener('change', () => {
        const file = photoInput.files && photoInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const im = new Image();
          im.onload = () => {
            uploadedSourceImg = im;
            refreshPreviewAvatar();
          };
          im.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });
    }

    if (intensityInput) {
      intensityInput.addEventListener('input', () => {
        draft.intensity = clamp(Number(intensityInput.value) / 100, 0, 1);
        refreshPreviewAvatar();
      });
    }

    if (senderInput) senderInput.addEventListener('input', refreshPreviewCard);
    if (wishInput) wishInput.addEventListener('input', refreshPreviewCard);

    function openStudio() {
      if (!draft.avatar) refreshPreviewAvatar();
      refreshPreviewCard();
      studioModal.classList.remove('hidden');
      if (typeof onOpenStudioSound === 'function') onOpenStudioSound();
      if (closeStudioBtn) {
        global.requestAnimationFrame(() => closeStudioBtn.focus({ preventScroll: true }));
      }
    }

    function closeStudio() {
      studioModal.classList.add('hidden');
    }

    if (cabinTrigger) {
      cabinTrigger.addEventListener('click', openStudio);
      cabinTrigger.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openStudio();
        }
      });
    }

    if (closeStudioBtn) closeStudioBtn.addEventListener('click', closeStudio);
    if (studioBackdrop) studioBackdrop.addEventListener('click', closeStudio);

    function renderOrnaments() {
      ornamentsLayer.innerHTML = '';
      savedCards.forEach((card, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tree-ornament-card';
        btn.setAttribute('data-theme', card.theme || 'wax-crimson');
        btn.setAttribute('data-card-id', card.id);
        btn.style.left = `${(card.u * 100).toFixed(2)}%`;
        btn.style.top = `${(card.v * 100).toFixed(2)}%`;
        btn.style.setProperty('--sway-delay', `${(index * 0.45).toFixed(2)}s`);
        btn.setAttribute('aria-label', `Xem thiệp treo cây của ${card.sender || 'bạn'}`);

        const hook = document.createElement('span');
        hook.className = 'ornament-hook';
        hook.setAttribute('aria-hidden', 'true');

        const thumb = document.createElement('img');
        thumb.className = 'ornament-avatar';
        thumb.src = card.avatar;
        thumb.alt = '';
        thumb.decoding = 'async';

        btn.appendChild(hook);
        btn.appendChild(thumb);
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (typeof onInspectCard === 'function') onInspectCard(card);
        });
        ornamentsLayer.appendChild(btn);
      });
    }

    function addCardAt(u, v) {
      if (savedCards.length >= MAX_TREE_CARDS) return null;
      const clamped = clampToTreeCanopy(u, v);
      const card = {
        id: `tc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        theme: draft.theme,
        costume: draft.costume,
        sender: (senderInput && senderInput.value.trim()) || 'Người gửi bí mật',
        wish:
          (wishInput && wishInput.value.trim()) ||
          'Chúc bạn một đêm Giáng Sinh an lành và thật nhiều phép màu nhỏ!',
        avatar: draft.avatar || makeDefaultAvatar(draft.costume),
        u: clamped.u,
        v: clamped.v,
        createdAt: Date.now(),
      };
      savedCards.push(card);
      writeSavedCards(savedCards);
      renderOrnaments();
      if (typeof onHangSound === 'function') onHangSound();
      if (typeof onBurstTree === 'function') {
        const rect = treeWrap.getBoundingClientRect();
        onBurstTree(rect.left + rect.width * clamped.u, rect.top + rect.height * clamped.v);
      }
      return card;
    }

    function removeCard(cardId) {
      savedCards = savedCards.filter((c) => c.id !== cardId);
      writeSavedCards(savedCards);
      renderOrnaments();
    }

    // Drag-and-drop placement onto #hero-tree-wrap
    let dragging = false;

    function updateProxyPosition(clientX, clientY) {
      if (!dragProxy) return;
      dragProxy.style.transform = `translate3d(${clientX - 34}px, ${clientY - 42}px, 0)`;
    }

    function finishDrag(clientX, clientY) {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('is-hanging-card');
      treeWrap.classList.remove('is-drop-ready');
      if (dragProxy) dragProxy.classList.add('hidden');
      global.removeEventListener('pointermove', onDragMove);
      global.removeEventListener('pointerup', onDragUp);
      global.removeEventListener('pointercancel', onDragCancel);

      const rect = treeWrap.getBoundingClientRect();
      const u = (clientX - rect.left) / Math.max(1, rect.width);
      const v = (clientY - rect.top) / Math.max(1, rect.height);
      addCardAt(u, v);
    }

    function onDragMove(ev) {
      if (!dragging) return;
      updateProxyPosition(ev.clientX, ev.clientY);
    }

    function onDragUp(ev) {
      finishDrag(ev.clientX, ev.clientY);
    }

    function onDragCancel() {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('is-hanging-card');
      treeWrap.classList.remove('is-drop-ready');
      if (dragProxy) dragProxy.classList.add('hidden');
      global.removeEventListener('pointermove', onDragMove);
      global.removeEventListener('pointerup', onDragUp);
      global.removeEventListener('pointercancel', onDragCancel);
    }

    if (dragStartBtn) {
      dragStartBtn.addEventListener('pointerdown', (ev) => {
        if (savedCards.length >= MAX_TREE_CARDS) return;
        ev.preventDefault();
        if (!draft.avatar) refreshPreviewAvatar();
        closeStudio();
        dragging = true;
        document.body.classList.add('is-hanging-card');
        treeWrap.classList.add('is-drop-ready');
        if (dragProxy) {
          dragProxy.setAttribute('data-theme', draft.theme);
          const proxyImg = dragProxy.querySelector('img');
          if (proxyImg) proxyImg.src = draft.avatar;
          dragProxy.classList.remove('hidden');
          updateProxyPosition(ev.clientX, ev.clientY);
        }
        global.addEventListener('pointermove', onDragMove);
        global.addEventListener('pointerup', onDragUp);
        global.addEventListener('pointercancel', onDragCancel);
      });

      // Keyboard fallback: pressing Enter/Space on the button hangs the card on a scenic spot
      dragStartBtn.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          if (savedCards.length >= MAX_TREE_CARDS) return;
          if (!draft.avatar) refreshPreviewAvatar();
          closeStudio();
          const idx = savedCards.length;
          addCardAt(0.42 + (idx % 3) * 0.08, 0.38 + Math.floor(idx / 3) * 0.14);
        }
      });
    }

    // Initial render of any persisted ornaments
    renderOrnaments();

    return {
      openStudio,
      closeStudio,
      getCards: () => savedCards.slice(),
      addCardAt,
      removeCard,
      clampToTreeCanopy,
      loadSourceImage: (img) => {
        uploadedSourceImg = img;
        refreshPreviewAvatar();
      },
    };
  }

  global.TreeCards = {
    init,
    clampToTreeCanopy,
  };
})(window);
