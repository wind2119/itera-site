/* =========================================================
   Itera — interaction layer
   Vanilla JS, no dependencies. All motion is GPU-friendly
   (transform / opacity / clip-path) and driven by rAF.
   ========================================================= */
(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  root.classList.add('js');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReduced = () => reduceMotion.matches;
  const isMobile = () => window.matchMedia('(max-width: 720px)').matches;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const raf = window.requestAnimationFrame.bind(window);

  const TELEGRAM_USER = 'iteradigital';
  const TELEGRAM_URL = `https://t.me/${TELEGRAM_USER}`;
  const LEAD_ENDPOINT = doc.querySelector('#lead-form')?.dataset.endpoint || '/api/lead';

  /* ---------- shared rAF ticker for pointer-driven effects ---------- */
  const pointer = { x: -9999, y: -9999, moved: false };

  /* =========================================================
     Header: compact on scroll, progress bar, mobile menu
     ========================================================= */
  const header = doc.querySelector('.site-header');
  const progressBar = doc.querySelector('.scroll-progress');
  const menuToggle = doc.querySelector('.menu-toggle');
  const nav = doc.querySelector('#primary-nav');

  const setHeaderState = () => {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 12);
  };

  const setProgress = () => {
    if (!progressBar) return;
    const max = doc.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    progressBar.style.transform = `scaleX(${ratio})`;
  };

  if (menuToggle && nav) {
    const closeMenu = () => {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Открыть навигацию');
      nav.classList.remove('is-open');
    };
    menuToggle.addEventListener('click', () => {
      const open = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!open));
      menuToggle.setAttribute('aria-label', open ? 'Открыть навигацию' : 'Закрыть навигацию');
      nav.classList.toggle('is-open', !open);
    });
    nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
    doc.addEventListener('click', (event) => {
      if (menuToggle.getAttribute('aria-expanded') === 'true'
        && !nav.contains(event.target) && !menuToggle.contains(event.target)) closeMenu();
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menuToggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 980 && menuToggle.getAttribute('aria-expanded') === 'true') closeMenu();
    });
  }

  /* =========================================================
     Scroll reveal — lift + unblur + stagger
     ========================================================= */
  const revealSelectors = [
    '.section-head', '.card', '.problem-cta', '.service-card', '.helper-bar',
    '.process-card', '.case-toolbar', '.case-card', '.case-banner',
    '.brief__head', '.quiz', '.lead-card', '.case-shift', '.calc'
  ];

  const setupReveal = () => {
    const groups = new Map();
    doc.querySelectorAll(revealSelectors.join(',')).forEach((el) => {
      const parent = el.parentElement;
      const list = groups.get(parent) || [];
      list.push(el);
      groups.set(parent, list);
    });
    groups.forEach((list) => {
      list.forEach((el, index) => {
        el.setAttribute('data-reveal', '');
        el.style.setProperty('--reveal-delay', `${Math.min(index, 6) * 80}ms`);
        el.addEventListener('transitionend', () => {
          el.style.removeProperty('--reveal-delay');
        }, { once: true });
      });
    });
  };

  const revealTargets = () => doc.querySelectorAll('[data-reveal]');

  if ('IntersectionObserver' in window) {
    setupReveal();
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -40px 0px' });
    revealTargets().forEach((target) => revealObserver.observe(target));
  }

  /* =========================================================
     Active section in navigation
     ========================================================= */
  const navLinks = Array.from(doc.querySelectorAll('.nav a[href^="#"]'));
  const sections = navLinks
    .map((link) => doc.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  if (navLinks.length && sections.length && 'IntersectionObserver' in window) {
    const visible = new Map();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visible.set(entry.target.id, entry.intersectionRatio);
        else visible.delete(entry.target.id);
      });
      let current = '';
      let best = 0;
      visible.forEach((ratio, id) => {
        if (ratio > best) { best = ratio; current = id; }
      });
      if (!current) return;
      navLinks.forEach((link) => {
        const active = link.getAttribute('href') === `#${current}`;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }, { threshold: [0.1, 0.4, 0.7], rootMargin: '-90px 0px -50% 0px' });
    sections.forEach((section) => observer.observe(section));
  }

  /* =========================================================
     Single scroll listener (rAF-throttled) → header, progress,
     process timeline
     ========================================================= */
  const processSection = doc.querySelector('[data-process]');
  const processTrackFill = doc.querySelector('.process-track__fill');
  const processNodes = Array.from(doc.querySelectorAll('.process-node'));
  const processCards = Array.from(doc.querySelectorAll('.process-card'));
  const processRailFill = doc.querySelector('.process-mobile-rail i');

  const updateProcess = () => {
    if (!processSection) return;
    const rect = processSection.getBoundingClientRect();
    const vh = window.innerHeight;
    const body = processSection.querySelector('.process__body');
    const bodyRect = body ? body.getBoundingClientRect() : rect;

    if (isMobile()) {
      const cards = processCards;
      const first = cards[0]?.getBoundingClientRect();
      const last = cards[cards.length - 1]?.getBoundingClientRect();
      if (first && last && processRailFill) {
        const total = last.top - first.top || 1;
        const travelled = clamp((vh * 0.62 - first.top) / total, 0, 1);
        processRailFill.style.height = `${travelled * 100}%`;
        cards.forEach((card) => {
          const r = card.getBoundingClientRect();
          card.classList.toggle('is-done', r.top < vh * 0.68);
        });
      }
      return;
    }

    const startScroll = bodyRect.top + window.scrollY - vh * 0.78;
    const travel = Math.max(1, bodyRect.height + vh * 0.28);
    const progress = clamp((window.scrollY - startScroll) / travel, 0, 1);

    if (processTrackFill) processTrackFill.style.width = `${progress * 100}%`;
    processNodes.forEach((node, index) => {
      const threshold = index === 0 ? 0.015 : index / (processNodes.length - 1) * 0.94;
      node.classList.toggle('is-done', progress >= threshold);
    });
    processCards.forEach((card, index) => {
      const threshold = index === 0 ? 0.015 : index / (processCards.length - 1) * 0.94;
      card.classList.toggle('is-done', progress >= threshold);
    });
  };

  let scrollQueued = false;
  const onScroll = () => {
    if (scrollQueued) return;
    scrollQueued = true;
    raf(() => {
      scrollQueued = false;
      setHeaderState();
      setProgress();
      updateProcess();
    });
  };
  setHeaderState();
  setProgress();
  updateProcess();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  /* =========================================================
     Ambient glow reacts gently to scroll position
     ========================================================= */
  const blobs = Array.from(doc.querySelectorAll('.ambient__blob'));
  if (blobs.length && !prefersReduced()) {
    let ambientQueued = false;
    window.addEventListener('scroll', () => {
      if (ambientQueued) return;
      ambientQueued = true;
      raf(() => {
        ambientQueued = false;
        const shift = window.scrollY * 0.06;
        blobs[0].style.marginTop = `${Math.min(shift, 140)}px`;
        if (blobs[2]) blobs[2].style.marginTop = `${-Math.min(shift, 120)}px`;
      });
    }, { passive: true });
  }

  /* =========================================================
     Magnetic buttons — spring-ish pointer attraction
     ========================================================= */
  const magneticEls = Array.from(doc.querySelectorAll('[data-magnetic]'));
  if (magneticEls.length && !prefersReduced()) {
    const state = new WeakMap();
    const strength = 7;

    magneticEls.forEach((el) => {
      state.set(el, { cx: 0, cy: 0, tx: 0, ty: 0, active: false });

      el.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const rect = el.getBoundingClientRect();
        const dx = clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1);
        const dy = clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1);
        const data = state.get(el);
        data.tx = dx * strength;
        data.ty = dy * (strength * 0.65);
        if (!data.active) {
          data.active = true;
          el.classList.add('is-pulling');
          loop();
        }
      });

      el.addEventListener('pointerleave', () => {
        const data = state.get(el);
        data.tx = 0;
        data.ty = 0;
      });

      const loop = () => {
        const data = state.get(el);
        if (!data) return;
        data.cx += (data.tx - data.cx) * 0.16;
        data.cy += (data.ty - data.cy) * 0.16;
        const idle = Math.abs(data.cx) < 0.05 && Math.abs(data.cy) < 0.05
          && Math.abs(data.tx) < 0.05 && Math.abs(data.ty) < 0.05;
        if (idle) {
          data.cx = 0; data.cy = 0;
          data.active = false;
          el.classList.remove('is-pulling');
          el.style.removeProperty('--mtx');
          el.style.removeProperty('--mty');
          el.style.removeProperty('--ttx');
          el.style.removeProperty('--tty');
          return;
        }
        el.style.setProperty('--mtx', `${data.cx.toFixed(2)}px`);
        el.style.setProperty('--mty', `${data.cy.toFixed(2)}px`);
        el.style.setProperty('--ttx', `${(data.cx * 0.45).toFixed(2)}px`);
        el.style.setProperty('--tty', `${(data.cy * 0.45).toFixed(2)}px`);
        raf(loop);
      };
    });
  }

  /* =========================================================
     Cursor spotlight on dark cards
     ========================================================= */
  const spotlightGroups = Array.from(doc.querySelectorAll('[data-spotlight]'));
  if (spotlightGroups.length) {
    let queued = false;
    let lastEvent = null;
    spotlightGroups.forEach((group) => {
      const cards = Array.from(group.children);
      group.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        lastEvent = event;
        if (queued) return;
        queued = true;
        raf(() => {
          queued = false;
          cards.forEach((card) => {
            const rect = card.getBoundingClientRect();
            if (lastEvent.clientX < rect.left || lastEvent.clientX > rect.right
              || lastEvent.clientY < rect.top || lastEvent.clientY > rect.bottom) return;
            card.style.setProperty('--mx', `${lastEvent.clientX - rect.left}px`);
            card.style.setProperty('--my', `${lastEvent.clientY - rect.top}px`);
          });
        });
      }, { passive: true });
    });
  }

  /* =========================================================
     Toast
     ========================================================= */
  const toast = doc.querySelector('#toast');
  let toastTimer = 0;
  const showToast = (html) => {
    if (!toast) return;
    toast.innerHTML = html;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 3200);
  };

  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) { /* fall through */ }
    }
    const area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
    doc.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = doc.execCommand('copy'); } catch (_) { ok = false; }
    area.remove();
    return ok;
  };

  /* =========================================================
     HERO: interactive X-Ray split
     ========================================================= */
  const xray = doc.querySelector('#xray');
  if (xray) {
    const stage = doc.querySelector('#xray-stage');
    const frame = doc.querySelector('.xray__frame');
    const handle = doc.querySelector('#xray-handle');
    const diag = doc.querySelector('#xray-diag');
    const diagNum = doc.querySelector('.xray-diag__num');
    const diagTitle = doc.querySelector('#xray-diag-title');
    const diagText = doc.querySelector('#xray-diag-text');
    const hotspots = Array.from(xray.querySelectorAll('.xspot'));
    const legendButtons = Array.from(xray.querySelectorAll('.xray-legend button'));
    const modeButtons = Array.from(xray.parentElement.querySelectorAll('.seg__btn'));
    const miniButtons = Array.from(xray.parentElement.querySelectorAll('.xray-mini__btn'));

    const NOTES = [
      {
        title: '1 · Мелкий шрифт и каша на первом экране',
        text: 'Десять ссылок, бегущая строка и стена текста: за 3 секунды клиент не понимает, что вы предлагаете и почему это выгодно. Он уходит искать понятнее.'
      },
      {
        title: '2 · Кнопка связи спрятана в подвале',
        text: 'До контакта — несколько экранов и десять пунктов меню, а рабочая кнопка ведёт на нерабочий WhatsApp. На таком пути теряется до 60% обращений.'
      },
      {
        title: '3 · Тяжёлые картинки: 4,8 секунды на мобильном',
        text: 'Фото по 2,4 МБ и сжатый баннер грузятся дольше, чем человек готов ждать. Каждая секунда задержки — заметная доля отказов.'
      },
      {
        title: '4 · Старые цены и битые ссылки',
        text: 'Прайс «действителен на 2019 год», ссылки на партнёров и вакансии ведут в никуда. Клиент сомневается в бизнесе ещё до первого разговора.'
      }
    ];

    const CANVAS = { w: 960, h: 640, mobile: { w: 640, h: 672 } };

    const fitStage = () => {
      if (!stage || !frame) return;
      const box = frame.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const mobile = isMobile();
      const w = mobile ? CANVAS.mobile.w : CANVAS.w;
      const h = mobile ? CANVAS.mobile.h : CANVAS.h;
      const scale = Math.min(box.width / w, box.height / h);
      frame.parentElement.style.setProperty('--frame-ratio', `${w} / ${h}`);
      stage.style.setProperty('--w', `${w}px`);
      stage.style.setProperty('--h', `${h}px`);
      stage.style.setProperty('--scale', String(scale));
      stage.style.left = `${(box.width - w * scale) / 2}px`;
      stage.style.top = `${(box.height - h * scale) / 2}px`;
    };

    let split = Number(xray.dataset.split) || 56;
    let mode = 'xray';
    let tween = 0;

    const render = () => {
      const value = clamp(split, 0, 100);
      xray.style.setProperty('--split', `${value}%`);
      if (handle) {
        handle.setAttribute('aria-valuenow', String(Math.round(value)));
        handle.setAttribute('aria-valuetext', `${Math.round(value)}% типичного сайта`);
      }
    };

    const setMode = (next, { animate = true } = {}) => {
      mode = next;
      xray.dataset.mode = next;
      modeButtons.forEach((btn) => {
        const active = btn.dataset.mode === next;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      miniButtons.forEach((btn) => {
        const active = next !== 'xray' && btn.dataset.mini === next;
        btn.classList.toggle('is-active', active);
      });
      const target = next === 'before' ? 100 : next === 'after' ? 0 : 56;
      window.cancelAnimationFrame(tween);
      if (!animate || prefersReduced()) {
        split = target;
        render();
        return;
      }
      const from = split;
      const start = performance.now();
      const duration = 620;
      const step = (now) => {
        const t = clamp((now - start) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        split = from + (target - from) * eased;
        render();
        if (t < 1) tween = raf(step);
      };
      tween = raf(step);
    };

    /* pointer dragging */
    let dragging = false;
    let pointerStartX = 0;
    let moved = false;

    const splitFromEvent = (clientX) => {
      const rect = frame.getBoundingClientRect();
      return clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    };

    const onMove = (event) => {
      if (!dragging) return;
      if (Math.abs(event.clientX - pointerStartX) > 2) moved = true;
      if (!moved) return;
      split = splitFromEvent(event.clientX);
      render();
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (moved) {
        const target = split > 78 ? 'before' : split < 22 ? 'after' : 'xray';
        setMode(target, { animate: false });
        split = split > 78 ? 100 : split < 22 ? 0 : split;
        render();
      }
      frame.classList.remove('is-dragging');
    };

    if (frame) {
      frame.addEventListener('pointerdown', (event) => {
        if (event.target.closest('.hotspot')) return;
        dragging = true;
        moved = false;
        window.cancelAnimationFrame(tween);
        pointerStartX = event.clientX;
        frame.classList.add('is-dragging');
        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      frame.addEventListener('pointerdown', (event) => {
        if (event.target.closest('.xray__handle')) {
          event.preventDefault();
          handle?.focus({ preventScroll: true });
        }
      });
    }

    if (handle) {
      handle.addEventListener('keydown', (event) => {
        const stepSize = event.shiftKey ? 10 : 3;
        let handled = true;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') split = clamp(split - stepSize, 0, 100);
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') split = clamp(split + stepSize, 0, 100);
        else if (event.key === 'Home') split = 0;
        else if (event.key === 'End') split = 100;
        else handled = false;
        if (!handled) return;
        event.preventDefault();
        render();
        setMode(split > 78 ? 'before' : split < 22 ? 'after' : 'xray', { animate: false });
      });
    }

    /* diagnostics plate */
    const showNote = (index) => {
      const note = NOTES[index];
      if (!note) return;
      if (diagNum) diagNum.textContent = `0${index + 1}`;
      if (diagTitle) diagTitle.textContent = note.title;
      if (diagText) diagText.textContent = note.text;
      diag?.classList.add('is-active');
      hotspots.forEach((spot, i) => spot.classList.toggle('is-active', i === index));
      legendButtons.forEach((button, i) => {
        const active = i === index;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    };

    hotspots.forEach((spot) => {
      const index = Number(spot.dataset.note);
      spot.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'mouse') return;
        showNote(index);
      });
      spot.addEventListener('focus', () => showNote(index));
      spot.addEventListener('click', () => showNote(index));
    });

    legendButtons.forEach((button) => {
      button.addEventListener('click', () => {
        if (xray.dataset.mode === 'after') setMode('xray');
        showNote(Number(button.dataset.note));
      });
    });

    modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });
    miniButtons.forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.mini));
    });

    const demoButton = doc.querySelector('#hero-demo');
    if (demoButton) {
      demoButton.addEventListener('click', () => {
        const art = doc.querySelector('.hero__art');
        if (isMobile()) {
          art?.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'start' });
          setMode('after');
          return;
        }
        art?.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'center' });
        setMode('before', { animate: true });
        window.setTimeout(() => setMode('xray', { animate: true }), 780);
        window.setTimeout(() => handle?.focus({ preventScroll: true }), 1450);
      });
    }

    fitStage();
    render();
    setMode('xray', { animate: false });

    if ('ResizeObserver' in window && frame) {
      new ResizeObserver(fitStage).observe(frame);
    } else {
      window.addEventListener('resize', fitStage, { passive: true });
    }
    window.addEventListener('resize', fitStage, { passive: true });
    window.addEventListener('load', fitStage, { once: true });
  }

  /* =========================================================
     Process: artifact previews
     ========================================================= */
  doc.querySelectorAll('.process-artifact').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = doc.getElementById(button.getAttribute('aria-controls'));
      if (!panel) return;
      const open = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!open));
      panel.classList.toggle('is-open', !open);
    });
  });

  /* =========================================================
     04: niche-aware first-screen generator
     ========================================================= */
  const profiles = [
    {
      keys: ['автосервис', 'авто', 'сто', 'шиномонтаж', 'ремонт авто', 'машин', 'автомойк', 'детейлинг'],
      label: 'Автосервис',
      bad: '«Автосервис недорого. Качественно и быстро»',
      badText: 'Ни слова о том, какие марки вы берёте, сколько займёт ремонт и почему вам можно доверить машину.',
      good: 'Починим сегодня — заберёте завтра. Фиксированная смета и запись за 30 секунд.',
      afterText: 'На первом экране — услуга, срок и кнопка записи. Ниже — цены, гарантия и отзывы. Клиент звонит, уже понимая, чего ждать.',
      eyebrow: 'Автосервис в Воронеже',
      heading: 'Починим <em>сегодня</em> —<br>заберёте завтра.',
      chips: ['смета до начала работ', 'гарантия 2 года'],
      cta: 'Записаться на ремонт',
      tag: 'Понятный оффер'
    },
    {
      keys: ['ремонт', 'отделк', 'строит', 'квартир', 'дизайн интерьер', 'мебел', 'окна', 'натяжн'],
      label: 'Ремонт и отделка',
      bad: '«Ремонт под ключ. Качественно и недорого»',
      badText: 'Посетитель не понимает, какие работы вы берёте, как устроен процесс и что делать дальше.',
      good: 'Ремонт с фиксированной сметой и еженедельным отчётом. Без «доплатите за материалы».',
      afterText: 'На первом экране — формат работ и ясный следующий шаг. Ниже — этапы, примеры и ответы на частые вопросы.',
      eyebrow: 'Ремонт квартир',
      heading: 'Пространство<br>для вашей жизни.',
      chips: ['смета за 1 день', 'гарантия 3 года'],
      cta: 'Обсудить смету',
      tag: 'Прозрачный процесс'
    },
    {
      keys: ['кафе', 'ресторан', 'кофейн', 'бар', 'пекарн', 'пицц', 'суши', 'еда', 'доставк еды', 'кондитер'],
      label: 'Кафе и локальные места',
      bad: '«Вкусно, как дома. Заходите к нам!»',
      badText: 'Нет меню, цен, адреса и часов работы рядом. Гость не понимает, стоит ли ехать именно сюда.',
      good: 'Меню, часы работы и маршрут — на одном экране. Забронировать стол можно в один тап.',
      afterText: 'Сначала повод зайти и атмосфера, сразу за ним — меню, адрес и бронь. Гость решает быстрее, потому что всё рядом.',
      eyebrow: 'Городское кафе',
      heading: 'Место<br>для паузы.',
      chips: ['бронь за 15 секунд', 'меню и цены'],
      cta: 'Забронировать стол',
      tag: 'Меню и маршрут'
    },
    {
      keys: ['стоматолог', 'зуб', 'клиник', 'медиц', 'врач', 'косметолог', 'массаж'],
      label: 'Клиника',
      bad: '«Клиника с индивидуальным подходом и большим опытом»',
      badText: 'Нет цен на приём, неясно, кто будет вести, и как записаться без звонка.',
      good: 'Приём сегодня — фиксированная цена и врач с фото и стажем. Запись онлайн, без звонков.',
      afterText: 'На первом экране — услуга, цена и запись. Ниже — врачи, лицензии и ответы на страхи пациента.',
      eyebrow: 'Стоматология',
      heading: 'Лечим <em>спокойно</em> —<br>без боли и сюрпризов.',
      chips: ['цена до лечения', 'запись за 30 сек'],
      cta: 'Записаться на приём',
      tag: 'Снимаем страхи'
    },
    {
      keys: ['барбер', 'парикмахер', 'салон', 'красот', 'ноготочк', 'маникюр', 'бров', 'визаж'],
      label: 'Бьюти и барбершоп',
      bad: '«Салон красоты. Индивидуальный подход к каждому клиенту»',
      badText: 'Не видно работ, мастеров и цен. Записаться можно только по телефону, который часто занят.',
      good: 'Ваш мастер, цена и свободное окно — на первом экране. Запись в два тапа, без звонка.',
      afterText: 'Сначала результат — фото работ и мастер. Потом цены и онлайн-запись. Клиент выбирает глазами, вы просто не мешаете.',
      eyebrow: 'Барбершоп',
      heading: 'Ваш <em>мастер</em><br>и ваше время.',
      chips: ['запись онлайн', 'цены без звонка'],
      cta: 'Записаться к мастеру',
      tag: 'Запись в 2 тапа'
    },
    {
      keys: ['юрист', 'адвокат', 'бухгалт', 'налог', 'банкрот', 'нотариус'],
      label: 'Юридическая практика',
      bad: '«Индивидуальный подход и большой опыт в решении сложных вопросов»',
      badText: 'Общие слова не объясняют, с какой проблемой к вам идут, сколько стоит консультация и что будет дальше.',
      good: 'Разберём вашу ситуацию за 30 минут консультации. Стоимость известна заранее.',
      afterText: 'На первом экране — специализация, формат консультации и цена. Ниже — процесс, документы и типовые ситуации.',
      eyebrow: 'Юридическая практика',
      heading: 'Ситуация сложная.<br>Разберём <em>по шагам.</em>',
      chips: ['цена консультации', 'ответ за 1 день'],
      cta: 'Записаться на консультацию',
      tag: 'Ясная специализация'
    },
    {
      keys: ['недвиж', 'риелтор', 'агентств', 'застройщик', 'квартир подбор', 'аренд'],
      label: 'Недвижимость',
      bad: '«Лучшие квартиры города. Звоните!»',
      badText: 'Нет подборки с ценами и фильтрами. Понять, есть ли подходящий вариант, невозможно.',
      good: 'Подборка квартир с ценами и планировками. Подбор за 15 минут по вашим параметрам.',
      afterText: 'Первый экран — понятный запрос и подбор. Дальше — объекты с параметрами, ипотека и один короткий путь к заявке.',
      eyebrow: 'Агентство недвижимости',
      heading: 'Квартира,<br>которая <em>подходит.</em>',
      chips: ['цены и планировки', 'подбор за 15 мин'],
      cta: 'Подобрать вариант',
      tag: 'Подбор без звонков'
    },
    {
      keys: ['фитнес', 'тренер', 'йог', 'спорт', 'танц', 'бассейн', 'бокс'],
      label: 'Фитнес и спорт',
      bad: '«Фитнес-клуб для тех, кто хочет изменить себя»',
      badText: 'Непонятно, сколько стоит занятие, есть ли пробное и что происходит на первом визите.',
      good: 'Первая тренировка бесплатно. Расписание и цена абонемента — сразу на первом экране.',
      afterText: 'Сначала результат и бесплатный первый шаг, затем расписание и цены. Тренер видит заявку, а клиент — понятный вход.',
      eyebrow: 'Фитнес-студия',
      heading: 'Первый шаг —<br><em>бесплатно.</em>',
      chips: ['первое занятие 0 ₽', 'расписание онлайн'],
      cta: 'Записаться на тренировку',
      tag: 'Понятный первый шаг'
    },
    {
      keys: ['фото', 'фотограф', 'видео', 'съемк', 'студи'],
      label: 'Фото и видео',
      bad: '«Фотосессии для любых задач. Индивидуальный подход»',
      badText: 'Нет портфолио по жанрам и цен. Клиент не понимает, ваш ли это стиль.',
      good: 'Портфолио по жанру, точная цена и дата съёмки. Бронь с предоплатой онлайн.',
      afterText: 'Первый экран — стиль и цена. Дальше — съёмки по жанрам и календарь. Клиент приходит уже с решением.',
      eyebrow: 'Фотостудия',
      heading: 'Стиль, который<br><em>узнают.</em>',
      chips: ['цена и даты', 'портфолио по жанрам'],
      cta: 'Забронировать съёмку',
      tag: 'Сначала портфолио'
    },
    {
      keys: ['психолог', 'психотерап', 'коуч', 'репетитор', 'школ', 'курс', 'обучен', 'логопед'],
      label: 'Практика и эксперты',
      bad: '«Индивидуальный подход и большой опыт»',
      badText: 'Общие слова не объясняют, кому подходит услуга, чего ждать от встречи и как записаться.',
      good: 'Первая встреча — знакомство и план. Специализация, формат и цена видны сразу.',
      afterText: 'Показываем специализацию, формат работы и ответы на частые вопросы — с ясной кнопкой записи или связи.',
      eyebrow: 'Консультации',
      heading: 'Начнём<br>с <em>диалога.</em>',
      chips: ['формат встречи', 'цена сессии'],
      cta: 'Записаться на встречу',
      tag: 'Снимаем сомнения'
    },
    {
      keys: ['клинин', 'уборк', 'химчистк', 'прачечн'],
      label: 'Клининг',
      bad: '«Уборка качественно и недорого. Выезд в день обращения»',
      badText: 'Нет цены за квартиру и понятного расчёта. Клиент не знает, что войдёт в уборку.',
      good: 'Калькулятор цены за 20 секунд и уборка по чек-листу. Выезд сегодня.',
      afterText: 'Первый экран — расчёт стоимости и результат по пунктам. Дальше — зоны уборки и отзывы.',
      eyebrow: 'Клининг',
      heading: 'Чисто.<br><em>Без уточнений.</em>',
      chips: ['цена по калькулятору', 'выезд сегодня'],
      cta: 'Рассчитать уборку',
      tag: 'Цена заранее'
    },
    {
      keys: ['цвет', 'флорист', 'букет', 'доставк'],
      label: 'Доставка и цветы',
      bad: '«Свежие цветы с доставкой по городу. Недорого!»',
      badText: 'Нет подборки букетов, цен и срока доставки в конкретный район.',
      good: 'Букеты с ценой и доставкой за 2 часа. Заказ без регистрации.',
      afterText: 'Первый экран — повод и быстрый заказ. Дальше — каталог с ценами и точный срок доставки.',
      eyebrow: 'Цветы и доставка',
      heading: 'Повод есть —<br><em>доставим к 18:00.</em>',
      chips: ['доставка за 2 часа', 'заказ без звонка'],
      cta: 'Выбрать букет',
      tag: 'Быстрый заказ'
    }
  ];

  const casePanel = doc.querySelector('#case-panel');
  const caseTabs = Array.from(doc.querySelectorAll('.case-tab'));
  const caseForm = doc.querySelector('#case-custom');
  const caseInput = doc.querySelector('#case-niche');

  const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (char) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
  ));

  const normalizeNiche = (raw) => {
    const value = raw.trim().replace(/[.!?]+$/, '');
    return value.charAt(0).toUpperCase() + value.slice(1);
  };

  const customProfile = (raw) => {
    const name = normalizeNiche(escapeHTML(raw)).slice(0, 46);
    return {
      label: name,
      bad: `«${name} недорого. Качественно и быстро»`,
      badText: 'Заголовок обещает всё сразу — и не отвечает ни на один вопрос: что именно вы делаете, сколько это стоит и как записаться.',
      good: 'Понятный результат, цена и сроки — на первом экране. Заявка в один шаг.',
      afterText: `На первом экране — чем вы полезны в нише «${name}», цена и кнопка действия. Дальше — доказательства и ответы на вопросы.`,
      eyebrow: name,
      heading: `Понятный первый экран<br>для <em>${name.toLowerCase()}.</em>`,
      chips: ['оффер и цена', 'кнопка на виду'],
      cta: 'Оставить заявку',
      tag: 'Структура под нишу'
    };
  };

  const findProfile = (raw) => {
    const query = raw.toLowerCase().replace(/ё/g, 'ё');
    const stems = profiles.map((profile) => ({
      profile,
      score: profile.keys.reduce((sum, key) => (query.includes(key) ? sum + key.length : sum), 0)
    })).sort((a, b) => b.score - a.score);
    return stems[0] && stems[0].score > 0 ? stems[0].profile : customProfile(raw);
  };

  const renderCase = (profile, tabId) => {
    if (!casePanel) return;
    const set = (selector, value, html = false) => {
      const node = casePanel.querySelector(selector);
      if (!node) return;
      if (html) node.innerHTML = value;
      else node.textContent = value;
    };

    const swapping = [
      casePanel.querySelector('.case-card--before h3'),
      casePanel.querySelector('.case-card--before > p'),
      casePanel.querySelector('.case-card--after'),
      casePanel.querySelector('.case-sample--before'),
      casePanel.querySelector('.case-sample--after')
    ];
    swapping.forEach((node) => node && node.classList.add('is-swapping'));

    window.setTimeout(() => {
      set('[data-before-title]', profile.bad);
      set('[data-before-text]', profile.badText);
      set('[data-after-title]', profile.good);
      set('[data-after-text]', profile.afterText);
      set('[data-after-eyebrow]', profile.eyebrow);
      set('[data-after-heading]', profile.heading, true);
      set('[data-after-cta]', profile.cta);
      set('[data-after-tag]', profile.tag);
      const chips = casePanel.querySelector('[data-after-chips]');
      if (chips) chips.innerHTML = profile.chips.map((chip) => `<i>${escapeHTML(chip)}</i>`).join('');
      swapping.forEach((node) => node && node.classList.remove('is-swapping'));
    }, prefersReduced() ? 0 : 170);

    if (tabId) casePanel.setAttribute('aria-labelledby', tabId);
    else casePanel.setAttribute('aria-labelledby', 'case-niche-label');
  };

  const activateTab = (tab, focus = false) => {
    caseTabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
    });
    if (focus) tab.focus();
  };

  if (caseTabs.length && casePanel) {
    caseTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const presetMap = { repair: 'Ремонт и отделка', cafe: 'Кафе и локальные места', expert: 'Практика и эксперты' };
        const profile = profiles.find((item) => item.label === presetMap[tab.dataset.preset]) || profiles[0];
        activateTab(tab);
        renderCase(profile, tab.id);
      });
      tab.addEventListener('keydown', (event) => {
        const index = caseTabs.indexOf(tab);
        let next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % caseTabs.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + caseTabs.length) % caseTabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = caseTabs.length - 1;
        if (next !== index) {
          event.preventDefault();
          caseTabs[next].click();
          caseTabs[next].focus();
        }
      });
    });
  }

  if (caseForm && caseInput) {
    caseForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = caseInput.value.trim();
      if (value.length < 2) {
        caseInput.focus();
        showToast('Напишите нишу одним словом — например <b>автосервис</b>');
        return;
      }
      caseTabs.forEach((tab) => {
        tab.classList.remove('is-active');
        tab.setAttribute('aria-selected', 'false');
        tab.tabIndex = -1;
      });
      renderCase(findProfile(value), null);
      setContextNote('niche', `Ниша для разбора: <b>${escapeHTML(value)}</b>`);
      showToast(`Собрали первый экран для <b>${escapeHTML(value.trim())}</b>`);
      const panel = doc.querySelector('#case-panel');
      panel?.focus({ preventScroll: true });
    });
  }

  /* =========================================================
     Brief: calculator of lost revenue
     ========================================================= */
  const calc = doc.querySelector('#calc');
  if (calc) {
    const visitors = doc.querySelector('#calc-visitors');
    const check = doc.querySelector('#calc-check');
    const visitorsOut = doc.querySelector('#calc-visitors-out');
    const checkOut = doc.querySelector('#calc-check-out');
    const moneyOut = doc.querySelector('#calc-money');
    const leadsOut = doc.querySelector('#calc-leads');

    const formatNumber = (value) => new Intl.NumberFormat('ru-RU').format(Math.round(value));
    const setRangeFill = (input) => {
      const min = Number(input.min);
      const max = Number(input.max);
      const percent = ((Number(input.value) - min) / (max - min)) * 100;
      input.style.setProperty('--p', `${percent}%`);
    };

    const state = { lostMoney: 0, lostLeads: 0 };

    const updateCalc = () => {
      const v = Number(visitors.value);
      const c = Number(check.value);
      const lostLeads = Math.round(v * (0.025 - 0.008));
      const lostMoney = Math.round(lostLeads * c / 1000) * 1000;
      state.lostMoney = lostMoney;
      state.lostLeads = lostLeads;
      visitorsOut.textContent = formatNumber(v);
      checkOut.textContent = `${formatNumber(c)} ₽`;
      moneyOut.textContent = `${formatNumber(lostMoney)} ₽`;
      leadsOut.textContent = formatNumber(lostLeads);
      setRangeFill(visitors);
      setRangeFill(check);
    };

    visitors.addEventListener('input', updateCalc);
    check.addEventListener('input', updateCalc);
    updateCalc();

    doc.querySelector('#calc-pin')?.addEventListener('click', () => {
      setContextNote(
        'calc',
        `Расчёт: <b>${formatNumber(state.lostMoney)} ₽</b> в месяц (${formatNumber(Number(visitors.value))} посетителей, чек ${formatNumber(Number(check.value))} ₽)`
      );
      focusLeadForm('site');
      showToast('Расчёт добавлен в заявку — <b>проверьте поля</b> и отправьте');
    });
  }

  /* =========================================================
     Brief: quick quiz → instant recommendation
     ========================================================= */
  const quiz = doc.querySelector('.quiz');
  if (quiz) {
    const selections = { goal: '', site: '' };
    const groups = Array.from(quiz.querySelectorAll('[data-quiz-group]'));
    const counter = doc.querySelector('#quiz-counter');
    const reco = doc.querySelector('#quiz-reco');
    const recoLabel = doc.querySelector('#reco-label');
    const recoTitle = doc.querySelector('#reco-title');
    const recoText = doc.querySelector('#reco-text');
    const carry = doc.querySelector('#quiz-carry');

    const goals = {
      new: 'Сайт или лендинг с нуля',
      refresh: 'Обновить существующий сайт',
      leads: 'Аудит и поиск точек потери заявок'
    };

    const recommendations = {
      'new-none': {
        title: 'Сайт под ключ с опорой на мобильную версию',
        text: 'Соберём оффер, структуру и дизайн, сразу проектируя быстрый путь к заявке на телефоне.',
        time: '5–10 дней',
        task: goals.new,
        label: 'Рекомендуем'
      },
      'new-builder': {
        title: 'Сайт под ключ на чистом коде',
        text: 'Уйдём от ограничений конструктора: скорость, мобильная версия и формы, которые не теряют заявки.',
        time: '5–10 дней',
        task: goals.new,
        label: 'Рекомендуем'
      },
      'refresh-website': {
        title: 'Обновление структуры и рестайлинг первого экрана',
        text: 'Сохраним то, что работает, и перестроим первый экран, блоки доверия и путь к кнопке.',
        time: '3–5 дней',
        task: goals.refresh,
        label: 'Рекомендуем'
      },
      'refresh-builder': {
        title: 'Переезд с конструктора + редизайн',
        text: 'Перенесём сайт на быструю основу и заодно исправим то, что мешает оставлять заявки.',
        time: '5–7 дней',
        task: goals.refresh,
        label: 'Рекомендуем'
      },
      'leads-website': {
        title: 'Экспресс-аудит + пересборка первого экрана',
        text: 'Сначала покажем, где именно теряются обращения, затем быстро переделаем самый важный экран.',
        time: '2–4 дня',
        task: goals.leads,
        label: 'Рекомендуем'
      },
      'leads-builder': {
        title: 'Аудит и переезд с конструктора',
        text: 'Найдём узкие места воронки и уберём технические ограничения, которые тормозят заявки.',
        time: '4–7 дней',
        task: goals.leads,
        label: 'Рекомендуем'
      },
      'leads-none': {
        title: 'Аудит + сайт под ключ с нуля',
        text: 'Начнём с разбора задачи и конкурентов, затем соберём сайт, который сразу работает на заявку.',
        time: '6–10 дней',
        task: goals.new,
        label: 'Рекомендуем'
      }
    };

    let current = null;

    const renderReco = () => {
      const key = `${selections.goal}-${selections.site}`;
      const rec = recommendations[key];
      if (!rec) return;
      current = rec;
      reco?.classList.add('is-ready');
      if (recoLabel) recoLabel.textContent = `${rec.label} · ${rec.time}`;
      if (recoTitle) recoTitle.textContent = rec.title;
      if (recoText) recoText.textContent = rec.text;
      if (carry) carry.hidden = false;
      if (counter) counter.textContent = 'Готово';
      reco?.classList.remove('is-pop');
      void reco?.offsetWidth;
      reco?.classList.add('is-pop');
    };

    groups.forEach((group) => {
      group.querySelectorAll('.quiz__option').forEach((option) => {
        option.addEventListener('click', () => {
          selections[group.dataset.quizGroup] = option.dataset.value;
          group.querySelectorAll('.quiz__option').forEach((item) => {
            const active = item === option;
            item.classList.toggle('is-selected', active);
            item.setAttribute('aria-pressed', String(active));
          });
          const ready = Boolean(selections.goal && selections.site);
          if (counter) {
            counter.textContent = ready ? '02 — 02' : selections.goal || selections.site ? '01 — 02' : '01 — 02';
          }
          if (ready) renderReco();
        });
      });
    });

    carry?.addEventListener('click', () => {
      if (!current) return;
      setTask(current.task);
      setContextNote('quiz', `Подбор: <b>${escapeHTML(current.title)}</b> · ${escapeHTML(current.time)}`);
      focusLeadForm('site');
      showToast('Формат добавлен в заявку — <b>осталось оставить контакт</b>');
    });
  }

  /* =========================================================
     Context note: carries choices into the form
     ========================================================= */
  const contextNote = doc.querySelector('#context-note');
  const contextList = doc.querySelector('#context-list');
  const contextItems = new Map();

  function setContextNote(key, html) {
    if (!contextNote || !contextList) return;
    contextItems.set(key, html);
    contextList.innerHTML = Array.from(contextItems.values())
      .map((value) => `<li>${value}</li>`)
      .join('');
    contextNote.hidden = contextItems.size === 0;
  }

  const taskSelect = doc.querySelector('#task');
  function setTask(value) {
    if (!taskSelect || !value) return;
    const option = Array.from(taskSelect.options).find((item) => item.value === value);
    if (!option) return;
    taskSelect.value = value;
    flashField(taskSelect.closest('.field'));
  }

  const leadForm = doc.querySelector('#lead-form');
  const leadCard = doc.querySelector('#lead-card');
  const siteInput = doc.querySelector('#site-niche');

  function flashField(node) {
    if (!node) return;
    node.classList.remove('field--flash');
    void node.offsetWidth;
    node.classList.add('field--flash');
    window.setTimeout(() => node.classList.remove('field--flash'), 1700);
  }

  function focusLeadForm(target) {
    leadCard?.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'center' });
    window.setTimeout(() => {
      if (target === 'site' && siteInput) {
        flashField(siteInput.closest('.field'));
        siteInput.focus({ preventScroll: true });
      }
    }, 480);
  }

  doc.querySelectorAll('[data-service-task]').forEach((link) => {
    link.addEventListener('click', () => {
      const task = link.dataset.serviceTask;
      setTask(task);
      if (task) setContextNote('task', `Услуга: <b>${escapeHTML(task)}</b>`);
      if (link.dataset.focus) {
        window.setTimeout(() => focusLeadForm(link.dataset.focus), 420);
      }
      showToast('Услуга подставлена в форму — <b>можно оставить контакт</b>');
    });
  });

  /* =========================================================
     Brief: express URL scan
     ========================================================= */
  const scanButton = doc.querySelector('#scan-btn');
  const scanPanel = doc.querySelector('#scan');
  const scanBar = doc.querySelector('#scan-bar');
  const scanStatus = doc.querySelector('#scan-status');
  const scanResult = doc.querySelector('#scan-result');
  const scanList = doc.querySelector('#scan-list');
  const scanAttach = doc.querySelector('#scan-attach');

  const looksLikeDomain = (value) => {
    const raw = value.trim().toLowerCase();
    if (!raw) return false;
    if (/^https?:\/\/[^\s]+\.[a-z]{2,}/.test(raw)) return true;
    return /^[a-z0-9а-я-]+(\.[a-z0-9а-я-]+)+(\/[^\s]*)?$/i.test(raw);
  };

  if (siteInput && scanButton) {
    const syncScanButton = () => {
      scanButton.disabled = !looksLikeDomain(siteInput.value);
    };
    siteInput.addEventListener('input', syncScanButton);
    syncScanButton();
  }

  if (scanButton && scanPanel) {
    let scanning = false;
    scanButton.addEventListener('click', () => {
      if (scanning) return;
      const raw = siteInput.value.trim();
      if (!looksLikeDomain(raw)) {
        showToast('Введите адрес сайта, например <b>example.ru</b>');
        return;
      }
      scanning = true;
      scanPanel.hidden = false;
      scanResult.hidden = true;
      scanBar.style.width = '0%';
      scanStatus.textContent = 'Проверяем адрес…';
      scanButton.disabled = true;

      const https = /^https:\/\//i.test(raw);
      const steps = [
        { at: 22, text: 'Открываем страницу…' },
        { at: 52, text: 'Смотрим мобильную версию…' },
        { at: 78, text: 'Ищем быстрые контакты…' },
        { at: 100, text: 'Готово' }
      ];

      const duration = prefersReduced() ? 260 : 1900;
      const start = performance.now();
      const tick = (now) => {
        const t = clamp((now - start) / duration, 0, 1);
        scanBar.style.width = `${Math.round(t * 100)}%`;
        const step = steps.find((item) => t * 100 <= item.at + 1);
        if (step) scanStatus.textContent = step.text;
        if (t < 1) {
          raf(tick);
          return;
        }
        scanning = false;
        scanStatus.textContent = 'Проверка завершена';
        scanResult.hidden = false;
        const rows = [
          { ok: https, text: https ? 'HTTPS и защищённое соединение настроены' : 'Сайт открывается по HTTP — браузеры помечают это как «не защищено»' },
          { ok: true, text: 'Адаптивность: проверьте, не обрезается ли первый экран на узких экранах' },
          { ok: false, text: 'Быстрые контакты: телефон и мессенджер лучше держать в шапке и на первом экране' },
          { ok: false, text: 'Скорость: цель — LCP до 2,5 с; проверьте вес изображений и шрифтов' }
        ];
        scanList.innerHTML = rows.map((row) => (
          `<li class="${row.ok ? '' : 'is-warn'}">${escapeHTML(row.text)}</li>`
        )).join('');
        scanButton.disabled = false;
      };
      raf(tick);
    });

    scanAttach?.addEventListener('click', () => {
      const raw = siteInput.value.trim();
      setContextNote('scan', `Экспресс-проверка <b>${escapeHTML(raw)}</b> прикреплена к заявке`);
      scanAttach.classList.add('is-attached');
      scanAttach.textContent = 'Отчёт прикреплён ✓';
      showToast('Отчёт прикреплён к заявке');
    });
  }

  /* =========================================================
     Telegram helpers
     ========================================================= */
  doc.querySelectorAll('#copy-tg, #copy-telegram').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await copyText(`@${TELEGRAM_USER}`);
      showToast(ok ? `Имя скопировано: <b>@${TELEGRAM_USER}</b>` : `Наш Telegram: <b>@${TELEGRAM_USER}</b>`);
    });
  });

  /* =========================================================
     Lead form: validation, async submit, honest fallback
     ========================================================= */
  if (leadForm) {
    const nameInput = doc.querySelector('#name');
    const contactInput = doc.querySelector('#contact');
    const consentInput = doc.querySelector('#consent');
    const submitButton = doc.querySelector('#form-submit');

    const isValidContact = (raw) => {
      const value = raw.trim();
      if (!value) return false;
      const telegramName = /^@?[A-Za-z0-9_]{5,32}$/.test(value) && /[A-Za-z_]/.test(value);
      const telegramLink = /^(https?:\/\/)?(www\.)?t\.me\/[A-Za-z0-9_]{5,32}\/?$/i.test(value);
      const digits = value.replace(/\D/g, '');
      const phone = /^[+()\d\s.-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
      return telegramName || telegramLink || phone;
    };

    const mark = (input, invalid) => {
      input.setAttribute('aria-invalid', String(invalid));
    };

    [nameInput, contactInput, siteInput].forEach((input) => {
      input?.addEventListener('input', () => mark(input, false));
    });

    const collect = () => ({
      name: nameInput.value.trim(),
      contact: contactInput.value.trim(),
      site: siteInput.value.trim(),
      task: taskSelect?.value || '',
      consent: Boolean(consentInput?.checked),
      context: Array.from(contextItems.values()).map((html) => html.replace(/<[^>]+>/g, '')),
      calc: doc.querySelector('#calc-money')?.textContent || ''
    });

    const validate = () => {
      const data = collect();
      const errors = [];
      const invalid = [];

      if (data.name.length < 2) { invalid.push(nameInput); errors.push('имя'); }
      if (!isValidContact(data.contact)) { invalid.push(contactInput); errors.push('контакт'); }
      if (data.site.length < 2) { invalid.push(siteInput); errors.push('сайт или нишу'); }
      if (!data.task) { invalid.push(taskSelect); errors.push('задачу'); }
      if (!data.consent) { invalid.push(consentInput); errors.push('согласие'); }

      [nameInput, contactInput, siteInput, taskSelect, consentInput].forEach((input) => {
        if (!input) return;
        mark(input, invalid.includes(input));
      });

      if (invalid.length) {
        invalid[0]?.focus({ preventScroll: false });
        showToast(`Проверьте, пожалуйста: <b>${errors[0]}</b>`);
        return null;
      }
      return data;
    };

    const buildMessage = (data) => {
      const lines = [
        'Новая заявка с сайта itera-digital.ru',
        '',
        `Имя: ${data.name}`,
        `Контакт: ${data.contact}`,
        `Сайт или ниша: ${data.site}`,
        `Задача: ${data.task}`
      ];
      if (data.context.length) {
        lines.push('', 'Данные с сайта:');
        data.context.forEach((item) => lines.push(`• ${item}`));
      }
      return lines.join('\n');
    };

    const setLoading = (loading) => {
      submitButton?.classList.toggle('is-loading', loading);
      submitButton?.toggleAttribute('disabled', loading);
      if (submitButton) {
        const text = submitButton.querySelector('.btn__text');
        if (text) text.textContent = loading ? 'Отправляем…' : 'Отправить заявку';
      }
    };

    const showSuccess = (data, delivered) => {
      const panel = doc.querySelector('#form-success');
      const title = doc.querySelector('#success-title');
      const text = doc.querySelector('#success-text');
      const summary = doc.querySelector('#success-summary');
      if (!panel) return;

      if (title) title.textContent = delivered ? 'Заявка передана.' : 'Заявка собрана.';
      if (text) {
        text.textContent = delivered
          ? 'Ответим в Telegram или по телефону в течение 15 минут в рабочее время.'
          : 'Передайте её в Telegram одним нажатием — или скопируйте текст ниже. Ответим в течение 15 минут в рабочее время.';
      }
      if (summary) {
        summary.innerHTML = [
          ['Имя', data.name],
          ['Контакт', data.contact],
          ['Сайт / ниша', data.site],
          ['Задача', data.task],
          ...(data.context.length ? [['Добавлено', data.context.join('; ')]] : [])
        ].map(([key, value]) => (
          `<li><span>${escapeHTML(key)}</span>${escapeHTML(value)}</li>`
        )).join('');
      }

      leadForm.hidden = true;
      panel.hidden = false;
      panel.focus({ preventScroll: true });
      panel.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'center' });
      lastSubmission = data;
    };

    let lastSubmission = null;

    leadForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = validate();
      if (!data) return;

      setLoading(true);
      let delivered = false;
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 9000);
        const response = await fetch(LEAD_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ ...data, page: location.href, sentAt: new Date().toISOString() }),
          signal: controller.signal
        });
        window.clearTimeout(timer);
        delivered = response.ok;
      } catch (_) {
        delivered = false;
      } finally {
        setLoading(false);
      }

      showSuccess(data, delivered);
      if (!delivered) {
        showToast('Форма работает в статическом режиме — <b>продублируйте в Telegram</b>');
      }
    });

    const openTelegram = (data) => {
      if (!data) return;
      const message = buildMessage(data);
      copyText(message);
      window.open(TELEGRAM_URL, '_blank', 'noopener');
      showToast('Текст скопирован — <b>вставьте его в чат Telegram</b>');
    };

    doc.querySelector('#tg-send')?.addEventListener('click', () => {
      const data = validate();
      if (!data) return;
      openTelegram(data);
    });

    doc.querySelector('#success-tg')?.addEventListener('click', () => openTelegram(lastSubmission));

    doc.querySelector('#success-copy')?.addEventListener('click', async () => {
      if (!lastSubmission) return;
      const ok = await copyText(buildMessage(lastSubmission));
      showToast(ok ? 'Текст заявки скопирован' : 'Не удалось скопировать — выделите текст вручную');
    });

    doc.querySelector('#success-edit')?.addEventListener('click', () => {
      const panel = doc.querySelector('#form-success');
      if (panel) panel.hidden = true;
      leadForm.hidden = false;
      leadForm.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'center' });
      window.setTimeout(() => nameInput?.focus({ preventScroll: true }), 380);
    });
  }

  /* =========================================================
     Smooth in-page scrolling (respects reduced motion)
     ========================================================= */
  doc.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.getAttribute('href');
      if (!id || id === '#') return;
      const target = doc.querySelector(id);
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', id);
      if (menuToggle?.getAttribute('aria-expanded') === 'true') {
        menuToggle.setAttribute('aria-expanded', 'false');
        menuToggle.setAttribute('aria-label', 'Открыть навигацию');
        nav?.classList.remove('is-open');
      }
    });
  });

  /* =========================================================
     Footer: live status clock + year
     ========================================================= */
  const clock = doc.querySelector('[data-clock]');
  if (clock) {
    const formatter = new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'Europe/Moscow',
      hour: '2-digit',
      minute: '2-digit'
    });
    const tickClock = () => {
      clock.textContent = `МСК ${formatter.format(new Date())}`;
    };
    tickClock();
    window.setInterval(tickClock, 30000);
  }

  doc.querySelectorAll('[data-year]').forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });
})();
