(() => {
  'use strict';

  document.documentElement.classList.add('js');

  const CONTACT_EMAIL = 'hello@itera-digital.ru';
  const header = document.querySelector('.site-header');
  const menuToggle = document.querySelector('.menu-toggle');
  const primaryNav = document.querySelector('#primary-nav');

  // Compact mobile navigation with keyboard and outside-click support.
  if (menuToggle && primaryNav) {
    const closeMenu = () => {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Открыть навигацию');
      primaryNav.classList.remove('is-open');
    };

    menuToggle.addEventListener('click', () => {
      const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!isOpen));
      menuToggle.setAttribute('aria-label', isOpen ? 'Открыть навигацию' : 'Закрыть навигацию');
      primaryNav.classList.toggle('is-open', !isOpen);
    });

    primaryNav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));

    document.addEventListener('click', (event) => {
      if (menuToggle.getAttribute('aria-expanded') === 'true' && !primaryNav.contains(event.target) && !menuToggle.contains(event.target)) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menuToggle.focus();
      }
    });

    // Reset state when the layout switches back to the desktop header.
    window.addEventListener('resize', () => {
      if (window.innerWidth > 680 && menuToggle.getAttribute('aria-expanded') === 'true') closeMenu();
    });
  }

  // Highlight the section currently being read in the navigation.
  const navLinks = Array.from(document.querySelectorAll('.primary-nav a[href^="#"]'));
  const trackedSections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);
  if (navLinks.length && trackedSections.length && 'IntersectionObserver' in window) {
    const setActiveLink = (sectionId) => {
      navLinks.forEach((link) => {
        const active = link.getAttribute('href') === `#${sectionId}`;
        link.classList.toggle('is-active', active);
        if (active) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    };

    const visibleSections = new Map();
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          visibleSections.set(entry.target.id, entry.intersectionRatio);
        } else {
          visibleSections.delete(entry.target.id);
        }
      });
      let current = '';
      let bestRatio = 0;
      visibleSections.forEach((ratio, id) => {
        if (ratio > bestRatio) {
          bestRatio = ratio;
          current = id;
        }
      });
      if (current) setActiveLink(current);
    }, { threshold: [0.12, 0.3, 0.5], rootMargin: '-82px 0px -45% 0px' });

    trackedSections.forEach((section) => sectionObserver.observe(section));
  }

  // Keep the sticky header subtle once the page starts moving.
  const updateHeader = () => {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 12);
  };
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  // Current year stays correct without a maintenance pass.
  document.querySelectorAll('[data-year]').forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });

  // Restrained entrance motion; all content remains available without JavaScript.
  const revealTargets = document.querySelectorAll(
    '.section-heading, .problem-card, .service-card, .process-card, .case-comparison, .case-bottom-note, .quiz-card, .contact-card'
  );
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -28px 0px' });
    revealTargets.forEach((target) => {
      target.setAttribute('data-reveal', '');
      revealObserver.observe(target);
    });
  }

  // Before / after concept switcher. These are illustrative scenarios, not client claims.
  const caseExamples = {
    repair: {
      beforeTitle: '«Ремонт под ключ. Качественно и недорого»',
      beforeText: 'Посетитель не понимает, какие работы вы берёте, как устроен процесс и что делать дальше.',
      afterTitle: 'Сначала результат. Затем — как вы его обеспечиваете.',
      afterText: 'На первом экране — формат работ и ясный следующий шаг. Ниже — этапы, примеры и ответы на частые вопросы.',
      eyebrow: 'РЕМОНТ КВАРТИР',
      heading: 'Пространство\nдля вашей жизни.',
      action: 'Обсудить смету'
    },
    cafe: {
      beforeTitle: 'Меню есть. А как найти адрес и часы работы?',
      beforeText: 'Посетителю приходится искать меню, график и адрес по разным страницам или карточкам.',
      afterTitle: 'Повод зайти, меню и маршрут — на виду.',
      afterText: 'На первом экране — формат места и короткий путь к адресу. Дальше — меню, часы работы и удобные способы связи.',
      eyebrow: 'ГОРОДСКОЕ КАФЕ',
      heading: 'Место\nдля паузы.',
      action: 'Построить маршрут'
    },
    expert: {
      beforeTitle: '«Индивидуальный подход и большой опыт»',
      beforeText: 'Общие слова не объясняют, кому подходит услуга, чего ждать от встречи и как записаться.',
      afterTitle: 'Снимаем вопросы до первого разговора.',
      afterText: 'Показываем специализацию, формат работы и ответы на частые вопросы — с ясной кнопкой записи или связи.',
      eyebrow: 'КОНСУЛЬТАЦИИ',
      heading: 'Начнём\nс диалога.',
      action: 'Записаться на встречу'
    }
  };

  const caseTabs = Array.from(document.querySelectorAll('.case-tab[data-case]'));
  const casePanel = document.querySelector('#case-content');
  if (caseTabs.length && casePanel) {
    const setCase = (tab, moveFocus = false) => {
      const example = caseExamples[tab.dataset.case];
      if (!example) return;

      caseTabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
        item.tabIndex = active ? 0 : -1;
      });

      casePanel.setAttribute('aria-labelledby', tab.id);
      const setText = (selector, value) => {
        const node = document.querySelector(selector);
        if (node) node.textContent = value;
      };
      setText('[data-case-before-title]', example.beforeTitle);
      setText('[data-case-before-text]', example.beforeText);
      setText('[data-case-after-title]', example.afterTitle);
      setText('[data-case-after-text]', example.afterText);
      setText('[data-case-example-eyebrow]', example.eyebrow);
      setText('[data-case-example-heading]', example.heading);
      setText('[data-case-example-action]', example.action);

      if (moveFocus) tab.focus();
    };

    caseTabs.forEach((tab) => {
      tab.addEventListener('click', () => setCase(tab));
      tab.addEventListener('keydown', (event) => {
        const currentIndex = caseTabs.indexOf(tab);
        let nextIndex = currentIndex;
        if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % caseTabs.length;
        if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + caseTabs.length) % caseTabs.length;
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = caseTabs.length - 1;
        if (nextIndex !== currentIndex) {
          event.preventDefault();
          setCase(caseTabs[nextIndex], true);
        }
      });
    });
  }

  // The quiz recommends a useful first step without inventing a price or result.
  const quizSelections = { goal: '', site: '' };
  const quizGroups = document.querySelectorAll('.quiz-group[data-quiz-group]');
  const quizSubmit = document.querySelector('#quiz-submit');
  const quizResult = document.querySelector('#quiz-result');
  const quizCarry = document.querySelector('#quiz-carry');
  const quizCounter = document.querySelector('#quiz-counter');
  const taskSelect = document.querySelector('#task');
  let quizBrief = '';
  let quizTaskValue = '';

  const quizRecommendations = {
    new: {
      title: 'Сайт или лендинг под ключ',
      task: 'Сайт или лендинг с нуля',
      text: 'Начнём с оффера и структуры, затем соберём адаптивный сайт, подготовим SEO-основу и подключим путь к обращению.'
    },
    refresh: {
      title: 'Обновление сайта с коротким аудитом',
      task: 'Обновить существующий сайт',
      text: 'Сначала отделим важные улучшения от косметики. Затем обновим структуру и дизайн, сохранив то, что уже работает.'
    },
    leads: {
      title: 'Аудит точек потери заявок',
      task: 'Аудит и поиск точек потери заявок',
      text: 'Проверим первый экран, мобильную версию, скорость, формы и контакты — и расставим изменения по приоритету.'
    }
  };

  const updateQuizState = () => {
    const ready = Boolean(quizSelections.goal && quizSelections.site);
    if (quizSubmit) quizSubmit.disabled = !ready;
    if (quizCounter) quizCounter.textContent = ready ? '02 — 02' : '01 — 02';
  };

  quizGroups.forEach((group) => {
    group.querySelectorAll('.quiz-option[data-value]').forEach((option) => {
      option.addEventListener('click', () => {
        const key = group.dataset.quizGroup;
        quizSelections[key] = option.dataset.value;
        group.querySelectorAll('.quiz-option').forEach((item) => {
          const selected = item === option;
          item.classList.toggle('is-selected', selected);
          item.setAttribute('aria-pressed', String(selected));
        });
        updateQuizState();
      });
    });
  });

  if (quizSubmit && quizResult) {
    quizSubmit.addEventListener('click', () => {
      if (!quizSelections.goal || !quizSelections.site) return;

      let recommendationKey = quizSelections.goal;
      if (quizSelections.site === 'none') recommendationKey = 'new';
      if (quizSelections.goal === 'leads' && quizSelections.site === 'none') recommendationKey = 'new';
      const recommendation = quizRecommendations[recommendationKey];
      if (!recommendation) return;

      quizResult.classList.add('is-ready');
      quizResult.querySelector('b').textContent = `Рекомендуем начать: ${recommendation.title}`;
      quizResult.querySelector('p').textContent = `${recommendation.text} Состав и стоимость обсудим до начала работ.`;
      quizBrief = `${recommendation.title}. ${recommendation.text}`;
      quizTaskValue = recommendation.task;
      if (quizCarry) quizCarry.hidden = false;
      if (quizCounter) quizCounter.textContent = 'ГОТОВО';
    });
  }

  if (quizCarry) {
    quizCarry.addEventListener('click', () => {
      if (taskSelect && quizTaskValue) taskSelect.value = quizTaskValue;
      const nameInput = document.querySelector('#name');
      const contactCard = document.querySelector('#contact-card');
      if (contactCard) contactCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => nameInput?.focus({ preventScroll: true }), 450);
    });
  }

  // Form validation and a transparent static-host fallback: the user reviews the email draft.
  const form = document.querySelector('#lead-form');
  const successPanel = document.querySelector('#form-success');
  const sendEmailLink = document.querySelector('#send-email');
  const copyRequestButton = document.querySelector('#copy-request');
  const copyFeedback = document.querySelector('#copy-feedback');
  let requestText = '';

  const isValidContact = (rawValue) => {
    const value = rawValue.trim();
    if (!value) return false;

    const telegramName = /^@?[A-Za-z0-9_]{5,32}$/.test(value) && /[A-Za-z_]/.test(value);
    const telegramLink = /^(https?:\/\/)?(www\.)?t\.me\/[A-Za-z0-9_]{5,32}\/?$/i.test(value);
    const phoneDigits = value.replace(/\D/g, '');
    const phone = /^[+()\d\s.-]+$/.test(value) && phoneDigits.length >= 7 && phoneDigits.length <= 15;
    return telegramName || telegramLink || phone;
  };

  const nameInput = document.querySelector('#name');
  const siteNicheInput = document.querySelector('#site-niche');
  const contactInput = document.querySelector('#contact');
  const validateNonEmptyText = (input, message) => {
    if (!input) return;
    input.setCustomValidity(input.value.trim().length >= 2 ? '' : message);
  };

  [nameInput, siteNicheInput].forEach((input) => {
    if (!input) return;
    input.addEventListener('input', () => input.setCustomValidity(''));
    input.addEventListener('blur', () => validateNonEmptyText(input, 'Пожалуйста, заполните это поле.'));
  });

  if (contactInput) {
    contactInput.addEventListener('input', () => contactInput.setCustomValidity(''));
    contactInput.addEventListener('blur', () => {
      if (contactInput.value.trim() && !isValidContact(contactInput.value)) {
        contactInput.setCustomValidity('Укажите телефон с кодом страны или имя в Telegram, например @username.');
      } else {
        contactInput.setCustomValidity('');
      }
    });
  }

  if (form && successPanel && sendEmailLink) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      validateNonEmptyText(nameInput, 'Введите имя (не менее двух символов).');
      validateNonEmptyText(siteNicheInput, 'Укажите ссылку на сайт или вашу нишу.');
      if (contactInput) {
        contactInput.setCustomValidity(isValidContact(contactInput.value) ? '' : 'Укажите телефон с кодом страны или имя в Telegram, например @username.');
      }
      if (!form.reportValidity()) return;

      const data = new FormData(form);
      const name = String(data.get('Имя') || '').trim();
      const contact = String(data.get('Контакт') || '').trim();
      const siteNiche = String(data.get('Сайт или ниша') || '').trim();
      const task = String(data.get('Задача') || '').trim();
      const lines = [
        'Новая заявка на сайт Itera',
        '',
        `Имя: ${name}`,
        `Контакт для ответа: ${contact}`,
        `Сайт или ниша: ${siteNiche}`,
        `Задача: ${task}`
      ];
      if (quizBrief) lines.push('', `Подбор по квизу: ${quizBrief}`);
      lines.push('', 'Сообщение подготовлено на сайте itera-digital.ru.');
      requestText = lines.join('\n');

      const subject = encodeURIComponent(`Заявка на сайт — ${name}`);
      const body = encodeURIComponent(requestText);
      sendEmailLink.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
      form.hidden = true;
      successPanel.hidden = false;
      successPanel.focus({ preventScroll: true });
      successPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const temporaryInput = document.createElement('textarea');
    temporaryInput.value = text;
    temporaryInput.setAttribute('readonly', '');
    temporaryInput.style.position = 'fixed';
    temporaryInput.style.opacity = '0';
    temporaryInput.style.pointerEvents = 'none';
    document.body.appendChild(temporaryInput);
    temporaryInput.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (_) {
      copied = false;
    }
    temporaryInput.remove();
    return copied;
  };

  if (copyRequestButton) {
    copyRequestButton.addEventListener('click', async () => {
      if (!requestText || !copyFeedback) return;
      copyRequestButton.disabled = true;
      try {
        const copied = await copyText(requestText);
        copyFeedback.textContent = copied ? 'Текст заявки скопирован.' : 'Не удалось скопировать автоматически — выделите текст в письме.';
      } catch (_) {
        copyFeedback.textContent = 'Не удалось скопировать автоматически — попробуйте открыть письмо.';
      } finally {
        copyRequestButton.disabled = false;
      }
    });
  }

  // Let the visitor return to the form without losing previously entered values.
  const editRequestButton = document.querySelector('#edit-request');
  if (editRequestButton && form && successPanel) {
    editRequestButton.addEventListener('click', () => {
      successPanel.hidden = true;
      form.hidden = false;
      copyFeedback && (copyFeedback.textContent = '');
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => nameInput?.focus({ preventScroll: true }), 350);
    });
  }
})();
