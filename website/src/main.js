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
    description: 'See your tracked balance, cash flow snapshot, upcoming commitments, and recent activity in one calm view.',
  },
  sources: {
    index: 'SCREEN 02',
    title: 'Sources',
    description: 'Keep bank accounts, everyday cash, and wallets separated so each rupee has a clear place.',
  },
  activity: {
    index: 'SCREEN 03',
    title: 'Activity',
    description: 'Log expenses and transfers against the right source with clean filters to find anything quickly.',
  },
  emis: {
    index: 'SCREEN 04',
    title: 'EMIs',
    description: 'Track upcoming EMI commitments over the next 30 days and see what remains available after them.',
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
      'You spend ₹180 from everyday cash. Your cash balance goes down, and the expense has a place in your history.',
    label: 'Everyday cash',
    value: '₹3,200 → ₹3,020',
    footnote: 'Spending is recorded once, against the right source.',
  },
  transfer: {
    icon: 'transfer',
    delta: 'Total unchanged',
    title: 'Same money. A different pocket.',
    description:
      'You withdraw ₹2,000 from your bank account. Your bank balance goes down and your cash goes up. Your total stays the same.',
    label: 'Total tracked balance',
    value: '₹45,700 → ₹45,700',
    footnote: 'Moving your own money is a transfer, not an expense.',
  },
  commitment: {
    icon: 'commitment',
    delta: '₹4,000 reserved',
    title: 'Keep a little room for later.',
    description:
      'A ₹4,000 laptop EMI is due in the next 30 days. See it as an upcoming commitment; record an expense when payment is made.',
    label: 'Available after this commitment · next 30 days',
    value: '₹41,700',
    footnote: 'Illustration: ₹45,700 tracked balance minus this ₹4,000 commitment.',
  },
};

const EASE = 'cubic-bezier(.22,1,.36,1)';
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
          opacity: 0.3,
          transform: 'translateY(3px)',
          ...(blur ? { filter: 'blur(3px)' } : {}),
        },
        {
          opacity: 1,
          transform: 'none',
          ...(blur ? { filter: 'blur(0px)' } : {}),
        },
      ],
      { duration: 260, delay: index * stagger, fill: 'backwards' }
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
      duration: 1.05,
      delay: 0.28 + index * 0.06,
      ease: 'power3.out',
      onUpdate: () => formatAmountText(element, counter.val),
    });
  });
}

function animateScenarioChange() {
  if (!canAnimate()) return;
  const card = document.querySelector('.scenario-card');
  if (!card) return;
  const gsap = window.gsap;
  const parts = [
    card.querySelector('.scenario-delta'),
    card.querySelector('.scenario-symbol'),
    card.querySelector('#scenario-title'),
    card.querySelector('#scenario-description'),
    card.querySelector('.scenario-detail'),
    card.querySelector('#scenario-footnote'),
  ].filter(Boolean);

  if (gsap) {
    gsap.killTweensOf(parts);
    gsap.fromTo(
      card.querySelector('.scenario-symbol'),
      { opacity: 0, scale: 0.82, rotate: -8 },
      { opacity: 1, scale: 1, rotate: 0, duration: 0.38, ease: 'back.out(1.7)' }
    );
    gsap.fromTo(
      parts.filter((el) => !el.classList.contains('scenario-symbol')),
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.36, stagger: 0.04, ease: 'power3.out' }
    );
    return;
  }

  parts.forEach((part, index) => {
    playMotion(
      part,
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 300, delay: index * 32, fill: 'backwards' }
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
    privacyButton.setAttribute('aria-label', `${hidden ? 'Show' : 'Hide'} sample balances`);
    privacyButton.textContent = hidden ? 'Show balances' : 'Hide balances';
    const amounts = document.querySelectorAll('[data-amount]');
    for (const amount of amounts) {
      if (hidden) {
        amount.textContent = '••••••';
      } else {
        formatAmountText(amount, Number(amount.dataset.amount));
      }
    }
    animateSubtlePulse(amounts, { stagger: 35, blur: true });
  });
}

const downloadButton = document.getElementById('download-button');
const downloadStatus = document.getElementById('download-status');
if (downloadButton) {
  fetch('https://api.github.com/repos/AvatarN03/Arthika-Expense/releases/latest', {
    headers: { Accept: 'application/vnd.github+json' },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((release) => {
      if (!release || !Array.isArray(release.assets)) return;
      const apk = release.assets.find(
        (asset) =>
          typeof asset?.name === 'string' &&
          asset.name.toLowerCase().endsWith('.apk') &&
          typeof asset?.browser_download_url === 'string',
      );
      if (!apk) return;
      downloadButton.href = apk.browser_download_url;
      const version = typeof release.tag_name === 'string' ? release.tag_name : 'Latest';
      const arrow = downloadButton.querySelector('.release-arrow');
      downloadButton.textContent = `Download APK (${version})`;
      if (arrow) downloadButton.appendChild(arrow);
      if (downloadStatus) {
        downloadStatus.textContent = `${version} · Direct APK download · Updates preserve your local data.`;
      }
    })
    .catch(() => {
      // Keep the hardcoded direct APK fallback URL if GitHub API is unreachable.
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
if (commitmentDay && commitmentMonth) {
  commitmentDay.textContent = String(commitmentDate.getDate());
  commitmentMonth.textContent = commitmentDate
    .toLocaleString('en-US', { month: 'short' })
    .toUpperCase();
}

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

// Scroll progress line & elevated sticky header.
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

// Subtle pointer depth inside the hero preview card on hover-capable pointers.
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
    targetX = nx * 10;
    targetY = ny * 8;
    if (!frame) frame = requestAnimationFrame(commitDepth);
  });
  heroVisual.addEventListener('pointerleave', () => {
    targetX = 0;
    targetY = 0;
    if (!frame) frame = requestAnimationFrame(commitDepth);
  });
}

// Unified GSAP ScrollTrigger choreography for section entrances and the sticky app preview.
const storyStepsData = [
  {
    key: 'home',
    callout: 'Safe to spend · ₹44,130',
    zoomOrigin: '50% 18%',
    zoomScale: 1.06,
    ringTop: '8.2%',
    ringHeight: '20.5%',
  },
  {
    key: 'sources',
    callout: '86% Bank · 8% Wallet · 6% Cash',
    zoomOrigin: '50% 27%',
    zoomScale: 1.06,
    ringTop: '15.8%',
    ringHeight: '21.8%',
  },
  {
    key: 'activity',
    callout: 'Instant filters · Daily timeline',
    zoomOrigin: '50% 34%',
    zoomScale: 1.05,
    ringTop: '23%',
    ringHeight: '28%',
  },
  {
    key: 'emis',
    callout: 'Laptop EMI · ₹4,000 due 28 Dec',
    zoomOrigin: '50% 26%',
    zoomScale: 1.06,
    ringTop: '20%',
    ringHeight: '12.2%',
  },
];

const storyShowcase = document.getElementById('story-showcase');
const storySteps = Array.from(document.querySelectorAll('.story-step'));
const storyShots = Array.from(document.querySelectorAll('.story-shot'));
const storyDots = Array.from(document.querySelectorAll('.story-dot'));
const storyPhone = document.querySelector('.story-phone');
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
  }
  if (storyZoomLayer) {
    storyZoomLayer.style.transformOrigin = config.zoomOrigin;
  }

  const gsap = window.gsap;
  if (!gsap || !canAnimate() || instant) return;

  if (changed) {
    storyShots.forEach((shot, i) => {
      gsap.to(shot, {
        opacity: i === index ? 1 : 0,
        duration: i === index ? 0.45 : 0.28,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    });

    if (storyCallout) {
      gsap.fromTo(
        storyCallout,
        { opacity: 0.4, y: 6, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'back.out(1.6)', overwrite: true }
      );
    }

    const activeStep = storySteps[index];
    const points = activeStep?.querySelectorAll('.story-points li');
    if (points?.length) {
      gsap.fromTo(
        points,
        { opacity: 0.35, x: -10 },
        { opacity: 1, x: 0, duration: 0.42, stagger: 0.06, ease: 'power3.out', overwrite: true }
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

    // 2. Editorial section entrances
    const revealGroups = [
      { trigger: '.idea-section', targets: '.idea-margin, .idea-story > *', stagger: 0.08 },
      { trigger: '.closer-section', targets: '.closer-copy > *, .scenario-card', stagger: 0.08 },
      { trigger: '.showcase-section', targets: '.showcase-header > *', stagger: 0.08 },
      { trigger: '.site-footer', targets: '.footer-intro, .release-note, .footer-meta, .footer-signature svg', stagger: 0.08 },
    ];

    for (const group of revealGroups) {
      const triggerEl = document.querySelector(group.trigger);
      const targets = document.querySelectorAll(group.targets);
      if (!triggerEl || !targets.length) continue;
      gsap.from(targets, {
        opacity: 0,
        y: 22,
        duration: 0.72,
        stagger: group.stagger,
        ease: 'power3.out',
        clearProps: 'opacity,transform',
        scrollTrigger: {
          trigger: triggerEl,
          start: 'top 82%',
          once: true,
        },
      });
    }

    // 3. Sticky scrollytelling stage (desktop)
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
              start: 'top 65%',
              end: 'bottom 75%',
              scrub: 0.35,
            },
          }
        );
      }

      // Continuous master timeline scrubbed smoothly across all 4 steps (zero overlap).
      if (storyPhone && storyZoomLayer && storyFocusRing) {
        gsap.set(storyPhone, { scale: 0.93, rotateY: -5 });
        const master = gsap.timeline({
          scrollTrigger: {
            trigger: storyShowcase,
            start: 'top 70%',
            end: 'bottom 55%',
            scrub: 0.45,
            onUpdate: (self) => {
              const stepIdx = Math.min(
                storyStepsData.length - 1,
                Math.max(0, Math.floor(self.progress * storyStepsData.length))
              );
              if (stepIdx !== activeStepIndex) {
                setActiveStep(stepIdx);
              }
            },
          },
        });

        storyStepsData.forEach((config, index) => {
          const t = index;
          master
            .set(storyZoomLayer, { transformOrigin: config.zoomOrigin }, t)
            .set(storyFocusRing, { top: config.ringTop, height: config.ringHeight }, t)
            .fromTo(
              storyPhone,
              { scale: 0.9, rotateY: -6 },
              { scale: 1.06, rotateY: 0, duration: 0.25, ease: 'power2.out', immediateRender: false },
              t
            )
            .fromTo(
              storyZoomLayer,
              { scale: 1 },
              { scale: config.zoomScale, duration: 0.25, ease: 'power2.inOut', immediateRender: false },
              t + 0.22
            )
            .fromTo(
              storyFocusRing,
              { opacity: 0, scale: 0.96 },
              { opacity: 1, scale: 1, duration: 0.2, ease: 'power2.out', immediateRender: false },
              t + 0.25
            )
            // Hold focus cleanly while reading the points
            .to(storyZoomLayer, { scale: config.zoomScale, duration: 0.28 }, t + 0.47)
            // Zoom back out & settle slightly smaller before next screen
            .to(storyFocusRing, { opacity: 0, duration: 0.16, ease: 'power2.in' }, t + 0.75)
            .to(storyZoomLayer, { scale: 1, duration: 0.22, ease: 'power2.inOut' }, t + 0.75)
            .to(storyPhone, { scale: 0.91, rotateY: 5, duration: 0.22, ease: 'power2.in' }, t + 0.75);
        });
      }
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
  lightboxNote.textContent = 'Captured from the app · Sample data';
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
