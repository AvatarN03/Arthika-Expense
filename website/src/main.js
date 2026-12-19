// Website-only demo data. No imports from the Expo application.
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
    title: 'Coffee on the way.',
    description:
      'You spend ₹180 from everyday cash. Your cash balance goes down, and the expense has a place in your history.',
    label: 'Everyday cash',
    value: '₹3,200 → ₹3,020',
    footnote: 'Spending is recorded once, against the right source.',
  },
  transfer: {
    icon: 'transfer',
    title: 'Same money. A different pocket.',
    description:
      'You withdraw ₹2,000 from your bank account. Your bank balance goes down and your cash goes up. Your total stays the same.',
    label: 'Total tracked balance',
    value: '₹45,700 → ₹45,700',
    footnote: 'Moving your own money is a transfer, not an expense.',
  },
  commitment: {
    icon: 'commitment',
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
const canAnimate = () => !reduceMotion.matches && typeof Element.prototype.animate === 'function';

function playMotion(element, keyframes, options) {
  if (!element || !canAnimate()) return;
  for (const animation of element.getAnimations()) {
    animation.cancel();
  }
  element.animate(keyframes, { easing: EASE, ...options });
}

function animateReveal(element, delay = 0) {
  element.classList.add('is-revealed');
  playMotion(
    element,
    [
      { opacity: 0, transform: 'translateY(20px)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 650, delay, fill: 'backwards' }
  );
}

function animateScenarioChange() {
  if (!canAnimate()) return;
  const card = document.querySelector('.scenario-card');
  if (!card) return;
  const symbol = card.querySelector('.scenario-symbol');
  if (symbol) {
    playMotion(
      symbol,
      [
        { opacity: 0, transform: 'scale(0.86) rotate(-6deg)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 360, fill: 'backwards' }
    );
  }
  const parts = [
    card.querySelector('#scenario-title'),
    card.querySelector('#scenario-description'),
    card.querySelector('.scenario-detail'),
    card.querySelector('#scenario-footnote'),
  ];
  parts.forEach((part, index) => {
    playMotion(
      part,
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, delay: 40 + index * 32, fill: 'backwards' }
    );
  });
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

for (const button of document.querySelectorAll('[data-scenario]')) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const example = scenarios[button.dataset.scenario];
    if (!example) return;
    for (const choice of document.querySelectorAll('[data-scenario]')) {
      choice.setAttribute('aria-pressed', String(choice === button));
    }
    document.getElementById('scenario-symbol').innerHTML = scenarioIcons[example.icon];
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
    const hidden = privacyButton.getAttribute('aria-pressed') !== 'true';
    privacyButton.setAttribute('aria-pressed', String(hidden));
    privacyButton.setAttribute('aria-label', `${hidden ? 'Show' : 'Hide'} sample balances`);
    privacyButton.textContent = hidden ? 'Show balances' : 'Hide balances';
    const amounts = document.querySelectorAll('[data-amount]');
    for (const amount of amounts) {
      const value = Number(amount.dataset.amount).toLocaleString('en-IN');
      amount.textContent = hidden ? '••••••' : `₹${value}`;
      if (!hidden && amount.classList.contains('big-balance')) {
        const decimals = document.createElement('span');
        decimals.textContent = '.00';
        amount.append(decimals);
      }
    }
    animateSubtlePulse(amounts, { stagger: 35, blur: true });
  });
}

const downloadButton = document.getElementById('download-button');
const downloadStatus = document.getElementById('download-status');
if (downloadButton && downloadStatus) {
  downloadButton.addEventListener('click', () => {
    downloadStatus.textContent =
      'Still in development. A download link will appear here when an APK is released.';
    animateSubtlePulse([downloadStatus]);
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

function initReveals() {
  if (!canAnimate() || !('IntersectionObserver' in window)) return;

  const revealTargets = [
    { selector: '.idea-margin', step: 0 },
    { selector: '.idea-story > *', step: 55 },
    { selector: '.closer-copy > *', step: 55 },
    { selector: '.scenario-card', step: 0, baseDelay: 90 },
    { selector: '.footer-intro', step: 0 },
    { selector: '.release-note', step: 0, baseDelay: 80 },
    { selector: '.footer-meta', step: 0, baseDelay: 50 },
    { selector: '.footer-signature svg', step: 0, baseDelay: 90 },
  ];

  const elements = [];
  for (const group of revealTargets) {
    const matched = document.querySelectorAll(group.selector);
    matched.forEach((element, index) => {
      element.setAttribute('data-reveal', '');
      element.dataset.revealDelay = String((group.baseDelay || 0) + index * group.step);
      elements.push(element);
    });
  }

  document.documentElement.classList.add('js-reveal');

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const delay = Number(entry.target.dataset.revealDelay || 0);
        animateReveal(entry.target, delay);
      }
    },
    { rootMargin: '0px 0px -4% 0px', threshold: 0.08 }
  );

  for (const element of elements) {
    observer.observe(element);
  }
}

initReveals();

// Subtle header elevation and scroll progress line when scrolled.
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
