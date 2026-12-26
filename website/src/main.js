// Website-only demo data. No imports from the Expo application.
const screenshotFiles = {
  home: './assets/screenshots/home.png',
  sources: './assets/screenshots/sources.png',
  activity: './assets/screenshots/activity.png',
  emis: './assets/screenshots/emis.png',
};

const screenMeta = {
  home: {
    index: 'SCREEN 01',
    title: 'Home',
    description:
      'See your tracked balance, 30-day safe-to-spend figure, cash flow snapshot, and recent activity in one calm view.',
  },
  sources: {
    index: 'SCREEN 02',
    title: 'Sources',
    description:
      'Keep bank accounts, cards, everyday cash (with denomination counting), and wallets separated so nothing is buried in one total.',
  },
  activity: {
    index: 'SCREEN 03',
    title: 'Activity',
    description:
      'Search expenses, income, transfers, and adjustments with date-range filters and a void-and-reverse audit trail.',
  },
  emis: {
    index: 'SCREEN 04',
    title: 'EMIs',
    description:
      'Track upcoming EMI instalments over 30 and 90 days, mark them paid against a source, and catch potential shortfalls early.',
  },
};

const scenarioIcons = {
  expense:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></svg>',
  transfer:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3-3" /><path d="M20 16H6l3 3" /></svg>',
  commitment:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>',
};

const scenarios = {
  expense: {
    icon: 'expense',
    delta: 'Cash −₹180',
    title: 'Coffee on the way.',
    description:
      'You spend ₹180 from everyday cash. Your cash balance updates immediately, and the entry stays in your history with its payment method and note.',
    label: 'Everyday cash',
    value: '₹3,200 → ₹3,020',
    footnote: 'Mistakes are reversed, not erased—so the history stays intact.',
  },
  transfer: {
    icon: 'transfer',
    delta: 'Total unchanged',
    title: 'Same money. A different pocket.',
    description:
      'You withdraw ₹2,000 from your bank account. Your bank balance goes down and your cash goes up, while your total tracked balance stays unchanged.',
    label: 'Total tracked balance',
    value: '₹49,700 → ₹49,700',
    footnote: 'Moving your own money is recorded as a transfer, never as spending.',
  },
  commitment: {
    icon: 'commitment',
    delta: '₹4,000 reserved',
    title: 'Keep a little room for later.',
    description:
      'A ₹4,000 laptop EMI is due within the next 30 days. ARTHIKA reserves it in your Safe to spend view and logs the expense only when you mark it paid.',
    label: 'Safe to spend · next 30 days',
    value: '₹45,700',
    footnote: '₹49,700 tracked balance minus this ₹4,000 commitment.',
  },
};

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const canAnimate = () => !reduceMotion.matches;

function formatAmountText(element, numericValue) {
  const formatted = Math.round(numericValue).toLocaleString('en-IN');
  if (element.classList.contains('big-balance')) {
    element.textContent = `₹${formatted}`;
    const decimals = document.createElement('span');
    decimals.textContent = '.00';
    element.append(decimals);
  } else {
    element.textContent = `₹${formatted}`;
  }
}

function playMotion(element, keyframes, options) {
  if (!element || !canAnimate() || typeof element.animate !== 'function') return;
  for (const animation of element.getAnimations()) {
    animation.cancel();
  }
  element.animate(keyframes, { easing: EASE, ...options });
}

function animateSubtlePulse(elements, { stagger = 0, blur = false } = {}) {
  if (!canAnimate()) return;
  Array.from(elements).forEach((element, index) => {
    playMotion(
      element,
      [
        {
          opacity: 0.35,
          transform: 'translateY(2px)',
          ...(blur ? { filter: 'blur(2px)' } : {}),
        },
        {
          opacity: 1,
          transform: 'none',
          ...(blur ? { filter: 'blur(0px)' } : {}),
        },
      ],
      { duration: 240, delay: index * stagger, fill: 'backwards' }
    );
  });
}

// Count up hero sample rupee amounts smoothly on first paint.
let heroCountTweens = [];
function runHeroCountUp() {
  const gsap = window.gsap;
  if (!gsap || !canAnimate()) return;
  const amounts = document.querySelectorAll('.hero-visual [data-amount]');
  heroCountTweens = Array.from(amounts).map((element, index) => {
    const target = Number(element.dataset.amount);
    const counter = { val: 0 };
    return gsap.to(counter, {
      val: target,
      duration: 0.95,
      delay: 0.2 + index * 0.05,
      ease: 'power4.out',
      onUpdate: () => formatAmountText(element, counter.val),
    });
  });
}

function animateScenarioChange() {
  if (!canAnimate()) return;
  const card = document.querySelector('.scenario-card');
  if (!card) return;
  const gsap = window.gsap;
  const symbol = card.querySelector('.scenario-symbol');
  const textParts = [
    card.querySelector('.scenario-delta'),
    card.querySelector('#scenario-title'),
    card.querySelector('#scenario-description'),
    card.querySelector('.scenario-detail'),
    card.querySelector('#scenario-footnote'),
  ].filter(Boolean);

  if (gsap) {
    gsap.killTweensOf([symbol, ...textParts]);
    if (symbol) {
      gsap.fromTo(
        symbol,
        { opacity: 0, scale: 0.94 },
        { opacity: 1, scale: 1, duration: 0.28, ease: 'power3.out' }
      );
    }
    gsap.fromTo(
      textParts,
      { opacity: 0, y: 6 },
      { opacity: 1, y: 0, duration: 0.3, stagger: 0.03, ease: 'power3.out' }
    );
    return;
  }

  textParts.forEach((part, index) => {
    playMotion(
      part,
      [
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 260, delay: index * 24, fill: 'backwards' }
    );
  });
}

for (const button of document.querySelectorAll('[data-scenario]')) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const example = scenarios[button.dataset.scenario];
    if (!example) return;
    for (const choice of document.querySelectorAll('[data-scenario]')) {
      choice.setAttribute('aria-pressed', String(choice === button));
    }
    document.getElementById('scenario-symbol').innerHTML = scenarioIcons[example.icon];
    document.getElementById('scenario-delta').textContent = example.delta;
    document.getElementById('scenario-title').textContent = example.title;
    document.getElementById('scenario-description').textContent = example.description;
    document.getElementById('scenario-detail-label').textContent = example.label;
    document.getElementById('scenario-detail-value').textContent = example.value;
    document.getElementById('scenario-footnote').textContent = example.footnote;
    animateScenarioChange();
  });
}

const privacyButton = document.querySelector('.privacy-toggle');
if (privacyButton) {
  privacyButton.addEventListener('click', () => {
    heroCountTweens.forEach((tween) => tween.kill());
    heroCountTweens = [];
    const hidden = privacyButton.getAttribute('aria-pressed') !== 'true';
    privacyButton.setAttribute('aria-pressed', String(hidden));
    privacyButton.setAttribute('aria-label', `${hidden ? 'Show' : 'Hide'} balances`);
    privacyButton.textContent = hidden ? 'Show balances' : 'Hide balances';
    const amounts = document.querySelectorAll('[data-amount]');
    for (const amount of amounts) {
      if (hidden) {
        amount.textContent = '••••••';
      } else {
        formatAmountText(amount, Number(amount.dataset.amount));
      }
    }
    animateSubtlePulse(amounts, { stagger: 30, blur: true });
  });
}

const downloadLinks = document.querySelectorAll('[data-apk-download]');
const downloadButton = document.getElementById('download-button');
const downloadStatus = document.getElementById('download-status');
const versionSelect = document.getElementById('version-select');

const FALLBACK_RELEASES = [
  {
    version: 'v1.3.0',
    url: 'https://github.com/AvatarN03/Arthika-Expense/releases/download/v1.3.0/ARTHIKA-v1.3.0.apk',
    publishedAt: null,
  },
  {
    version: 'v1.2.0',
    url: 'https://github.com/AvatarN03/Arthika-Expense/releases/download/v1.2.0/ARTHIKA-v1.2.0.apk',
    publishedAt: null,
  },
  {
    version: 'v1.1.0',
    url: 'https://github.com/AvatarN03/Arthika-Expense/releases/download/v1.1.0/ARTHIKA-v1.1.0.apk',
    publishedAt: null,
  },
];

let availableReleases = [...FALLBACK_RELEASES];

function formatReleaseDate(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function applySelectedRelease(entry, isLatest) {
  if (!entry) return;
  for (const link of downloadLinks) {
    link.href = entry.url;
  }
  for (const versionEl of document.querySelectorAll('[data-release-version]')) {
    versionEl.textContent = entry.version;
  }
  if (downloadButton) {
    const arrow = downloadButton.querySelector('.release-arrow');
    downloadButton.textContent = `Download APK (${entry.version})`;
    if (arrow) downloadButton.appendChild(arrow);
  }
  if (downloadStatus) {
    const dateLabel = formatReleaseDate(entry.publishedAt);
    const meta = [
      isLatest ? `${entry.version} (Latest)` : entry.version,
      dateLabel ? `Released ${dateLabel}` : '',
      'Android 7+',
      'In-place updates keep your local data.',
    ].filter(Boolean);
    downloadStatus.textContent = meta.join(' · ');
  }
}

function renderReleaseOptions(releases) {
  if (!versionSelect) return;
  versionSelect.replaceChildren();
  releases.forEach((entry, index) => {
    const option = document.createElement('option');
    option.value = entry.version;
    option.textContent = index === 0 ? `${entry.version} (Latest)` : entry.version;
    versionSelect.appendChild(option);
  });
  versionSelect.value = releases[0]?.version ?? '';
}

if (versionSelect) {
  versionSelect.addEventListener('change', () => {
    const idx = availableReleases.findIndex((item) => item.version === versionSelect.value);
    if (idx !== -1) {
      applySelectedRelease(availableReleases[idx], idx === 0);
    }
  });
}

if (downloadLinks.length) {
  fetch('https://api.github.com/repos/AvatarN03/Arthika-Expense/releases?per_page=20', {
    headers: { Accept: 'application/vnd.github+json' },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((releases) => {
      if (!Array.isArray(releases)) return;
      const parsed = [];
      for (const release of releases) {
        if (!release || release.draft || release.prerelease || !Array.isArray(release.assets)) {
          continue;
        }
        const apk = release.assets.find(
          (asset) =>
            typeof asset?.name === 'string' &&
            asset.name.toLowerCase().endsWith('.apk') &&
            typeof asset?.browser_download_url === 'string' &&
            asset.browser_download_url.startsWith('https://')
        );
        const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : '';
        if (!apk || !tag) continue;
        parsed.push({
          version: tag,
          url: apk.browser_download_url,
          publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
        });
      }
      if (!parsed.length) return;
      availableReleases = parsed;
      renderReleaseOptions(availableReleases);
      applySelectedRelease(availableReleases[0], true);
    })
    .catch(() => {
      // Keep the fallback release list if GitHub API is unreachable.
    });
}

const yearEl = document.getElementById('year');
if (yearEl) {
  yearEl.textContent = String(new Date().getFullYear());
}

// Keep the sample commitment date plausible without changing the illustrated day.
const today = new Date();
today.setHours(0, 0, 0, 0);
let commitmentDate = new Date(today.getFullYear(), today.getMonth(), 28);
if (commitmentDate < today) {
  commitmentDate = new Date(today.getFullYear(), today.getMonth() + 1, 28);
}
const commitmentDay = document.getElementById('commitment-day');
const commitmentMonth = document.getElementById('commitment-month');
const commitmentMonthLabel = commitmentDate
  .toLocaleString('en-US', { month: 'short' })
  .toUpperCase();
if (commitmentDay && commitmentMonth) {
  commitmentDay.textContent = String(commitmentDate.getDate());
  commitmentMonth.textContent = commitmentMonthLabel;
}
const commitmentShortLabel = `${commitmentDate.getDate()} ${commitmentMonthLabel.charAt(0)}${commitmentMonthLabel.slice(1).toLowerCase()}`;

// Compact mobile navigation: close on link choice, outside click, or Escape.
const navMenu = document.querySelector('.nav-menu');
if (navMenu) {
  navMenu.addEventListener('click', (event) => {
    if (event.target.closest('a')) navMenu.open = false;
  });
  document.addEventListener('click', (event) => {
    if (navMenu.open && !navMenu.contains(event.target)) navMenu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navMenu.open) {
      navMenu.open = false;
      navMenu.querySelector('summary').focus();
    }
  });
}

// Scroll progress hairline & elevated sticky header.
const updateScrollState = () => {
  const scrollTop = window.scrollY;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
  document.body.classList.toggle('is-scrolled', scrollTop > 8);
  document.documentElement.style.setProperty('--scroll-progress', progress.toFixed(4));
};
updateScrollState();
window.addEventListener('scroll', updateScrollState, { passive: true });
window.addEventListener('resize', updateScrollState, { passive: true });

// Subtle tactile pointer depth inside the hero preview card on hover-capable pointers.
const heroVisual = document.querySelector('.hero-visual');
if (heroVisual && window.matchMedia('(hover: hover)').matches) {
  let frame = 0;
  let targetX = 0;
  let targetY = 0;
  const commitDepth = () => {
    frame = 0;
    heroVisual.style.setProperty('--px', `${targetX.toFixed(2)}px`);
    heroVisual.style.setProperty('--py', `${targetY.toFixed(2)}px`);
  };
  heroVisual.addEventListener('pointermove', (event) => {
    if (!canAnimate()) return;
    const rect = heroVisual.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    targetX = nx * 7;
    targetY = ny * 5;
    if (!frame) frame = requestAnimationFrame(commitDepth);
  });
  heroVisual.addEventListener('pointerleave', () => {
    targetX = 0;
    targetY = 0;
    if (!frame) frame = requestAnimationFrame(commitDepth);
  });
}

// Grounded GSAP ScrollTrigger choreography for section entrances and the sticky app preview.
const storyStepsData = [
  {
    key: 'home',
    callout: 'Safe to spend · ₹44,130',
    zoomOrigin: '50% 18%',
    zoomScale: 1.035,
    ringTop: '8.2%',
    ringHeight: '20.5%',
  },
  {
    key: 'sources',
    callout: '86% Bank · 8% Wallet · 6% Cash',
    zoomOrigin: '50% 27%',
    zoomScale: 1.035,
    ringTop: '15.8%',
    ringHeight: '21.8%',
  },
  {
    key: 'activity',
    callout: 'Date filters · Void-and-reverse trail',
    zoomOrigin: '50% 34%',
    zoomScale: 1.03,
    ringTop: '23%',
    ringHeight: '28%',
  },
  {
    key: 'emis',
    callout: `Laptop EMI · ₹4,000 due ${commitmentShortLabel}`,
    zoomOrigin: '50% 26%',
    zoomScale: 1.035,
    ringTop: '20%',
    ringHeight: '12.2%',
  },
];

const storyShowcase = document.getElementById('story-showcase');
const storySteps = Array.from(document.querySelectorAll('.story-step'));
const storyShots = Array.from(document.querySelectorAll('.story-shot'));
const storyDots = Array.from(document.querySelectorAll('.story-dot'));
const storyZoomLayer = document.getElementById('story-zoom-layer');
const storyFocusRing = document.getElementById('story-focus-ring');
const storyRailFill = document.getElementById('story-rail-fill');
const storyCaptionTitle = document.getElementById('story-caption-title');
const storyCallout = document.getElementById('story-callout');
const storyCalloutText = document.getElementById('story-callout-text');
const storyPhoneTrigger = document.getElementById('story-phone-trigger');

let activeStepIndex = 0;

function setActiveStep(index, { instant = false } = {}) {
  if (index < 0 || index >= storyStepsData.length) return;
  const changed = index !== activeStepIndex;
  activeStepIndex = index;
  const config = storyStepsData[index];
  const meta = screenMeta[config.key];

  storySteps.forEach((el, i) => el.classList.toggle('is-active', i === index));
  storyDots.forEach((el, i) => el.classList.toggle('is-active', i === index));
  storyShots.forEach((el, i) => el.classList.toggle('is-active', i === index));

  if (storyCaptionTitle && meta) storyCaptionTitle.textContent = meta.title;
  if (storyCalloutText) storyCalloutText.textContent = config.callout;

  if (storyFocusRing) {
    storyFocusRing.style.top = config.ringTop;
    storyFocusRing.style.height = config.ringHeight;
    storyFocusRing.style.opacity = '1';
  }

  const gsap = window.gsap;
  if (!gsap || !canAnimate() || instant) {
    if (storyZoomLayer) {
      storyZoomLayer.style.transformOrigin = config.zoomOrigin;
      storyZoomLayer.style.transform = `scale(${config.zoomScale})`;
    }
    return;
  }

  if (changed) {
    storyShots.forEach((shot, i) => {
      gsap.to(shot, {
        opacity: i === index ? 1 : 0,
        duration: i === index ? 0.36 : 0.24,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    });

    if (storyZoomLayer) {
      gsap.to(storyZoomLayer, {
        scale: config.zoomScale,
        transformOrigin: config.zoomOrigin,
        duration: 0.55,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    }

    if (storyCallout) {
      gsap.fromTo(
        storyCallout,
        { opacity: 0.55, y: 4 },
        { opacity: 1, y: 0, duration: 0.32, ease: 'power3.out', overwrite: true }
      );
    }

    const activeStep = storySteps[index];
    const points = activeStep?.querySelectorAll('.story-points li');
    if (points?.length) {
      gsap.fromTo(
        points,
        { opacity: 0.45, y: 6 },
        { opacity: 1, y: 0, duration: 0.36, stagger: 0.05, ease: 'power3.out', overwrite: true }
      );
    }
  }
}

for (const dot of storyDots) {
  dot.addEventListener('click', () => {
    const idx = Number(dot.dataset.jumpStep);
    const target = storySteps[idx];
    if (target) {
      target.scrollIntoView({ behavior: canAnimate() ? 'smooth' : 'auto', block: 'center' });
    }
  });
}

function initScrollChoreography() {
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const isDesktopStory = window.matchMedia('(min-width: 801px)').matches;

  if (storyShowcase && storySteps.length) {
    setActiveStep(0, { instant: true });
  }

  if (gsap && ScrollTrigger && canAnimate()) {
    gsap.registerPlugin(ScrollTrigger);

    // 1. Hero rupee count-up
    runHeroCountUp();

    // 2. Editorial section entrances (quiet, grounded vertical settle)
    const revealGroups = [
      { trigger: '.idea-section', targets: '.idea-margin, .idea-story > *', stagger: 0.06 },
      { trigger: '.closer-section', targets: '.closer-copy > *, .scenario-card', stagger: 0.06 },
      { trigger: '.showcase-section', targets: '.showcase-header > *', stagger: 0.06 },
      {
        trigger: '.install-section',
        targets: '.install-header > *, .install-steps li, .install-trust',
        stagger: 0.05,
      },
      {
        trigger: '.site-footer',
        targets: '.footer-intro, .release-note, .footer-meta, .footer-signature svg',
        stagger: 0.06,
      },
    ];

    for (const group of revealGroups) {
      const triggerEl = document.querySelector(group.trigger);
      const targets = document.querySelectorAll(group.targets);
      if (!triggerEl || !targets.length) continue;
      gsap.from(targets, {
        opacity: 0,
        y: 16,
        duration: 0.62,
        stagger: group.stagger,
        ease: 'power3.out',
        clearProps: 'opacity,transform',
        scrollTrigger: {
          trigger: triggerEl,
          start: 'top 84%',
          once: true,
        },
      });
    }

    // 3. Sticky scrollytelling stage (desktop): steady device frame, crisp step transitions
    if (storyShowcase && storySteps.length && isDesktopStory) {
      if (storyRailFill) {
        gsap.fromTo(
          storyRailFill,
          { scaleY: 0.08 },
          {
            scaleY: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: storyShowcase,
              start: 'top 60%',
              end: 'bottom 70%',
              scrub: 0.3,
            },
          }
        );
      }

      storySteps.forEach((step, index) => {
        ScrollTrigger.create({
          trigger: step,
          start: 'top 56%',
          end: 'bottom 44%',
          onEnter: () => setActiveStep(index),
          onEnterBack: () => setActiveStep(index),
        });
      });
    }
    return;
  }

  // Graceful fallback when GSAP or motion is unavailable.
  if (storyShowcase && storySteps.length && 'IntersectionObserver' in window) {
    const stepObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveStep(Number(entry.target.dataset.step), { instant: true });
          }
        }
      },
      { rootMargin: '-35% 0px -35% 0px', threshold: 0.05 }
    );
    storySteps.forEach((step) => stepObserver.observe(step));
  }
}

initScrollChoreography();

// Lightbox preview dialog for inspecting the active screenshot.
const lightbox = document.getElementById('screen-lightbox');
const lightboxMedia = document.getElementById('lightbox-media');
const lightboxIndex = document.getElementById('lightbox-index');
const lightboxTitle = document.getElementById('lightbox-title');
const lightboxDescription = document.getElementById('lightbox-description');
const lightboxNote = document.getElementById('lightbox-note');
const lightboxClose = document.getElementById('lightbox-close');

function openLightboxForScreen(key) {
  if (!lightbox || typeof lightbox.showModal !== 'function') return;
  const meta = screenMeta[key];
  const src = screenshotFiles[key];
  if (!meta || !src) return;
  const frame = document.createElement('div');
  frame.className = 'device-frame';
  const screen = document.createElement('div');
  screen.className = 'device-screen';
  const img = document.createElement('img');
  img.src = src;
  img.alt = `ARTHIKA ${meta.title} screen`;
  img.width = 390;
  img.height = 844;
  screen.append(img);
  frame.append(screen);
  lightboxMedia.replaceChildren(frame);
  lightboxIndex.textContent = meta.index;
  lightboxTitle.textContent = meta.title;
  lightboxDescription.textContent = meta.description;
  lightboxNote.textContent = 'Captured from ARTHIKA';
  lightbox.showModal();
}

if (storyPhoneTrigger) {
  storyPhoneTrigger.addEventListener('click', () => {
    const config = storyStepsData[activeStepIndex];
    if (config) openLightboxForScreen(config.key);
  });
}

if (lightbox) {
  lightboxClose?.addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) lightbox.close();
  });
}
