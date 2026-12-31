// Website-only demo data. No imports from the Expo application.
const THEME_STORAGE_KEY = 'arthika-theme';
const themeToggle = document.getElementById('theme-toggle');
const themeMeta = document.querySelector('meta[name="theme-color"]');
const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function getStoredTheme() {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  if (themeMeta) {
    themeMeta.setAttribute('content', resolved === 'dark' ? '#0A0E0C' : '#F7FBF9');
  }
  if (themeToggle) {
    const isDark = resolved === 'dark';
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    themeToggle.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  }
}

applyTheme(getStoredTheme() ?? (systemDarkQuery.matches ? 'dark' : 'light'));

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
    applyTheme(nextTheme);
  });
}

if (typeof systemDarkQuery.addEventListener === 'function') {
  systemDarkQuery.addEventListener('change', (event) => {
    if (!getStoredTheme()) {
      applyTheme(event.matches ? 'dark' : 'light');
    }
  });
}

const screenMeta = {
  home: {
    index: 'SCREEN 01',
    title: 'Home',
    description:
      'Total balance, 30-day safe to spend, optional Monthly budget, Cash Flow bars, Recent Activity, and Spending by category donut chart.',
  },
  sources: {
    index: 'SCREEN 02',
    title: 'Sources',
    description:
      'Exact v1.3.0 Sources screen: Total balance with icon stack, Income, Transfer, Sort, Bank/Card/Wallet/Cash rows, and Sources breakdown donut chart below.',
  },
  activity: {
    index: 'SCREEN 03',
    title: 'Activity',
    description:
      'Title row with Source & Date pills, Search beside Type filter, category chips, and rich entries including Income Added, EMI Paid, Food, Transfer, and Voided reversals.',
  },
  due: {
    index: 'SCREEN 04',
    title: 'Due',
    description:
      'Unified Due tab for recurring EMIs and one-time Collect/Pay reminders, backed by local on-device notifications and shortfall checks.',
  },
};

const scenarioIcons = {
  expense:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></svg>',
  transfer:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3-3" /><path d="M20 16H6l3 3" /></svg>',
  income:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>',
};

const SCENARIO_ORDER = ['expense', 'transfer', 'income'];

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
  income: {
    icon: 'income',
    delta: 'Bank +₹45,000',
    title: 'Payday arrives.',
    description:
      'You log your monthly salary directly from Sources → Income. Your bank balance updates immediately and appears neatly in Activity and Cash Flow.',
    label: 'Primary bank',
    value: '₹37,500 → ₹82,500',
    footnote: 'Income categories are customizable—kept separate from expenses and transfers.',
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

let activeScenarioKey = 'expense';
let closerScrollTrigger = null;

function setActiveScenario(key, { animate = true } = {}) {
  const example = scenarios[key];
  if (!example || key === activeScenarioKey) return;
  activeScenarioKey = key;
  for (const choice of document.querySelectorAll('[data-scenario]')) {
    choice.setAttribute('aria-pressed', String(choice.dataset.scenario === key));
  }
  document.getElementById('scenario-symbol').innerHTML = scenarioIcons[example.icon];
  document.getElementById('scenario-delta').textContent = example.delta;
  document.getElementById('scenario-title').textContent = example.title;
  document.getElementById('scenario-description').textContent = example.description;
  document.getElementById('scenario-detail-label').textContent = example.label;
  document.getElementById('scenario-detail-value').textContent = example.value;
  document.getElementById('scenario-footnote').textContent = example.footnote;
  if (animate) animateScenarioChange();
}

for (const button of document.querySelectorAll('[data-scenario]')) {
  button.addEventListener('click', () => {
    const key = button.dataset.scenario;
    setActiveScenario(key);
    if (closerScrollTrigger) {
      const idx = SCENARIO_ORDER.indexOf(key);
      if (idx !== -1) {
        const progress = idx === 0 ? 0.08 : idx === 1 ? 0.5 : 0.9;
        const targetY =
          closerScrollTrigger.start +
          (closerScrollTrigger.end - closerScrollTrigger.start) * progress;
        window.scrollTo({
          top: targetY,
          behavior: canAnimate() ? 'smooth' : 'auto',
        });
      }
    }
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
const versionDropdown = document.getElementById('version-dropdown');
const versionTrigger = document.getElementById('version-select-trigger');
const versionValue = document.getElementById('version-select-value');
const versionMenu = document.getElementById('version-select-list');

const FALLBACK_RELEASES = [
  {
    version: 'v1.5.0',
    url: 'https://github.com/AvatarN03/Arthika-Expense/releases/download/v1.5.0/ARTHIKA-v1.5.0.apk',
    publishedAt: null,
  },
  {
    version: 'v1.4.0',
    url: 'https://github.com/AvatarN03/Arthika-Expense/releases/download/v1.4.0/ARTHIKA-v1.4.0.apk',
    publishedAt: null,
  },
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
let selectedReleaseIndex = 0;
let activeOptionIndex = 0;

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

function createCheckIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'release-option-check');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'm3.5 8.5 3 3 6-6.5');
  svg.appendChild(path);
  return svg;
}

function updateTriggerContent(entry, isLatest) {
  if (!versionValue || !entry) return;
  versionValue.replaceChildren();
  const tag = document.createElement('span');
  tag.className = 'release-version-tag';
  tag.textContent = entry.version;
  versionValue.appendChild(tag);
  if (isLatest) {
    const badge = document.createElement('span');
    badge.className = 'release-version-badge';
    badge.textContent = 'Latest';
    versionValue.appendChild(badge);
  }
}

function applySelectedRelease(entry, isLatest) {
  if (!entry) return;
  updateTriggerContent(entry, isLatest);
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

function getDropdownOptions() {
  return versionMenu ? Array.from(versionMenu.querySelectorAll('.release-dropdown-option')) : [];
}

function setActiveOption(index, { scroll = true } = {}) {
  const options = getDropdownOptions();
  if (!options.length || !versionMenu) return;
  activeOptionIndex = (index + options.length) % options.length;
  options.forEach((opt, i) => opt.classList.toggle('is-active', i === activeOptionIndex));
  const activeEl = options[activeOptionIndex];
  versionMenu.setAttribute('aria-activedescendant', activeEl.id);
  if (scroll && typeof activeEl.scrollIntoView === 'function') {
    activeEl.scrollIntoView({ block: 'nearest' });
  }
}

function syncSelectedOptionState(index) {
  selectedReleaseIndex = index;
  const options = getDropdownOptions();
  options.forEach((opt, i) => {
    const selected = i === index;
    opt.classList.toggle('is-selected', selected);
    opt.setAttribute('aria-selected', String(selected));
  });
}

function positionReleaseMenu() {
  if (!versionDropdown || !versionTrigger) return;
  const rect = versionTrigger.getBoundingClientRect();
  const estimatedHeight = Math.min(248, availableReleases.length * 46 + 14);
  const spaceAbove = rect.top;
  const spaceBelow = window.innerHeight - rect.bottom;
  // Prefer opening upward inside the footer unless space above is tighter than below.
  const openDown = spaceAbove < estimatedHeight && spaceBelow > spaceAbove;
  versionDropdown.classList.toggle('is-open-down', openDown);
}

function openReleaseMenu(focusIndex = selectedReleaseIndex) {
  if (!versionDropdown || !versionTrigger || !versionMenu) return;
  positionReleaseMenu();
  versionMenu.hidden = false;
  versionDropdown.classList.add('is-open');
  versionTrigger.setAttribute('aria-expanded', 'true');
  setActiveOption(focusIndex);
  versionMenu.focus({ preventScroll: true });
}

function closeReleaseMenu({ returnFocus = false } = {}) {
  if (!versionDropdown || !versionTrigger || !versionMenu) return;
  versionMenu.hidden = true;
  versionDropdown.classList.remove('is-open', 'is-open-down');
  versionTrigger.setAttribute('aria-expanded', 'false');
  versionMenu.removeAttribute('aria-activedescendant');
  getDropdownOptions().forEach((opt) => opt.classList.remove('is-active'));
  if (returnFocus) versionTrigger.focus();
}

function selectReleaseByIndex(index, { close = true, returnFocus = false } = {}) {
  const entry = availableReleases[index];
  if (!entry) return;
  syncSelectedOptionState(index);
  applySelectedRelease(entry, index === 0);
  if (close) closeReleaseMenu({ returnFocus });
}

function renderReleaseOptions(releases) {
  if (!versionMenu) return;
  versionMenu.replaceChildren();
  releases.forEach((entry, index) => {
    const li = document.createElement('li');
    li.className = 'release-dropdown-option';
    li.id = `version-option-${index}`;
    li.setAttribute('role', 'option');
    li.dataset.version = entry.version;
    const isSelected = index === selectedReleaseIndex;
    li.classList.toggle('is-selected', isSelected);
    li.setAttribute('aria-selected', String(isSelected));

    const main = document.createElement('span');
    main.className = 'release-option-main';
    const tag = document.createElement('span');
    tag.className = 'release-version-tag';
    tag.textContent = entry.version;
    main.appendChild(tag);

    if (index === 0) {
      const badge = document.createElement('span');
      badge.className = 'release-version-badge';
      badge.textContent = 'Latest';
      main.appendChild(badge);
    }

    const dateLabel = formatReleaseDate(entry.publishedAt);
    if (dateLabel) {
      const dateEl = document.createElement('span');
      dateEl.className = 'release-option-date';
      dateEl.textContent = dateLabel;
      main.appendChild(dateEl);
    }

    li.append(main, createCheckIcon());
    versionMenu.appendChild(li);
  });
}

if (versionDropdown && versionTrigger && versionMenu) {
  versionTrigger.addEventListener('click', () => {
    if (versionMenu.hidden) {
      openReleaseMenu(selectedReleaseIndex);
    } else {
      closeReleaseMenu();
    }
  });

  versionTrigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openReleaseMenu(selectedReleaseIndex);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openReleaseMenu(availableReleases.length - 1);
    }
  });

  versionMenu.addEventListener('click', (event) => {
    const option = event.target.closest('.release-dropdown-option');
    if (!option) return;
    const idx = getDropdownOptions().indexOf(option);
    if (idx !== -1) selectReleaseByIndex(idx, { returnFocus: true });
  });

  versionMenu.addEventListener('pointermove', (event) => {
    const option = event.target.closest('.release-dropdown-option');
    if (!option) return;
    const idx = getDropdownOptions().indexOf(option);
    if (idx !== -1 && idx !== activeOptionIndex) {
      setActiveOption(idx, { scroll: false });
    }
  });

  versionMenu.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveOption(activeOptionIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveOption(activeOptionIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveOption(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveOption(availableReleases.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectReleaseByIndex(activeOptionIndex, { returnFocus: true });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeReleaseMenu({ returnFocus: true });
    } else if (event.key === 'Tab') {
      closeReleaseMenu();
    }
  });

  document.addEventListener('click', (event) => {
    if (!versionMenu.hidden && !versionDropdown.contains(event.target)) {
      closeReleaseMenu();
    }
  });

  window.addEventListener('resize', () => {
    if (!versionMenu.hidden) positionReleaseMenu();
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
      selectedReleaseIndex = 0;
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

let isPageScrollLocked = false;
let lockedScrollY = 0;
let lockedScrollX = 0;
let isScrollPinned = false;

// Scroll progress hairline & elevated sticky header.
const updateScrollState = () => {
  if (isPageScrollLocked) return;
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

// Crisp v1.3.0 ARTHIKA mobile UI screens (single source of truth for 3D stage, mobile fallback, and lightbox).
const APP_ICONS = {
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.41 1.09H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 5H3l9-5Z"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12.5h2"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  upRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg>',
  downLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7 7 17M17 17H7V7"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3-3M20 16H6l3 3"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
  chevDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
};

function renderDonutSVG(segments) {
  const r = 26;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return segments
    .map((seg) => {
      const len = (seg.pct / 100) * c;
      const gap = Math.min(2, len * 0.15);
      const dash = `${Math.max(0, len - gap).toFixed(2)} ${(c - Math.max(0, len - gap)).toFixed(2)}`;
      const el = `<circle cx="34" cy="34" r="${r}" fill="none" stroke="${seg.color}" stroke-width="9" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt"/>`;
      offset += len;
      return el;
    })
    .join('');
}

function renderAddExpenseDrawerHTML() {
  return `
    <div class="app-scrim" data-scrim="expense"></div>
    <div class="app-drawer" data-drawer="expense">
      <div class="app-drawer-handle"></div>
      <div class="app-drawer-head">
        <span class="app-drawer-title">Add expense</span>
        <span class="app-drawer-close">Close</span>
      </div>
      <div class="app-amount-box"><small>₹</small><strong>380</strong></div>
      <div class="app-drawer-grid">
        <div>
          <div class="app-field-label">Category</div>
          <div class="app-select-fake"><span>Food</span>${APP_ICONS.chevDown}</div>
        </div>
        <div>
          <div class="app-field-label">Source</div>
          <div class="app-select-fake"><span>Everyday Cash</span>${APP_ICONS.chevDown}</div>
        </div>
      </div>
      <div class="app-drawer-grid">
        <div>
          <div class="app-field-label">Payment method</div>
          <div class="app-select-fake"><span>UPI</span>${APP_ICONS.chevDown}</div>
        </div>
        <div>
          <div class="app-field-label">Date</div>
          <div class="app-select-fake"><span>Today</span>${APP_ICONS.cal}</div>
        </div>
      </div>
      <div>
        <div class="app-field-label">Note (optional)</div>
        <div class="app-select-fake"><span style="color:#5b7168;font-weight:500;">Lunch near office</span></div>
      </div>
      <div class="app-save-btn">Save expense</div>
    </div>
  `;
}

function renderNotificationsDrawerHTML() {
  return `
    <div class="app-scrim" data-scrim="notifs"></div>
    <div class="app-drawer" data-drawer="notifs">
      <div class="app-drawer-handle"></div>
      <div class="app-drawer-head">
        <span class="app-drawer-title">Notifications</span>
        <span class="app-drawer-close" style="color:#077352;">Mark all seen</span>
      </div>
      <div class="app-notif-item">
        <span class="app-item-icon is-inc">${APP_ICONS.bell}</span>
        <div class="app-item-info">
          <div class="app-item-title">Laptop EMI due in 2 days</div>
          <div class="app-item-sub">Primary Bank · ₹4,000 scheduled</div>
          <div class="app-notif-meta">Local alert · 9:00 AM</div>
        </div>
      </div>
      <div class="app-notif-item">
        <span class="app-item-icon is-xfer">${APP_ICONS.downLeft}</span>
        <div class="app-item-info">
          <div class="app-item-title">Collect ₹2,500 from Rahul</div>
          <div class="app-item-sub">Dinner split · Personal reminder</div>
          <div class="app-notif-meta">Due 30 Dec · On-device only</div>
        </div>
      </div>
      <div class="app-notif-item">
        <span class="app-item-icon" style="background:#fef3c7;color:#b45309;">${APP_ICONS.cal}</span>
        <div class="app-item-info">
          <div class="app-item-title">Pay Rent deposit · ₹6,000</div>
          <div class="app-item-sub">Primary Bank · Reminder set for 5 Jan</div>
          <div class="app-notif-meta">Upcoming reminder</div>
        </div>
      </div>
    </div>
  `;
}

function renderAppHeader() {
  return `
    <div class="app-header">
      <div class="app-brand">
        <img src="./assets/brand/symbol.svg" width="14" height="14" alt="" />
        <span>ARTHIKA</span>
      </div>
      <div class="app-header-icons">
        <span class="app-bell-wrap">${APP_ICONS.bell}<span class="app-bell-badge">2</span></span>
        ${APP_ICONS.eye}
        ${APP_ICONS.gear}
      </div>
    </div>
  `;
}

function renderAppTabbar(active) {
  const item = (key, label, icon) => `
    <div class="app-tab ${active === key ? 'is-active' : ''}">
      <span class="app-tab-icon">${icon}</span>
      <span>${label}</span>
    </div>
  `;
  return `
    <div class="app-tabbar">
      ${item('home', 'Home', APP_ICONS.home)}
      ${item('sources', 'Sources', APP_ICONS.bank)}
      <div class="app-tab-add"><span class="app-fab">+</span></div>
      ${item('activity', 'Activity', APP_ICONS.list)}
      ${item('due', 'Due', APP_ICONS.cal)}
    </div>
  `;
}

function renderAppScreenHTML(key) {
  if (key === 'home') {
    const insightSegs = [
      { label: 'EMI', pct: 68, val: '₹4.0K', color: '#077352' },
      { label: 'Food', pct: 20, val: '₹1.2K', color: '#d97706' },
      { label: 'Bills', pct: 12, val: '₹700', color: '#2563eb' },
    ];
    return `
      <div class="app-screen" data-app-screen="home">
        ${renderAppHeader()}
        <div class="app-body">
          <div class="app-home-scroll" id="home-scroll-inner">
            <div class="app-hero-card" data-focus="home-hero">
              <div class="app-hero-top">
                <div>
                  <div class="app-hero-label">Total balance</div>
                  <div class="app-hero-amt">₹49,700</div>
                </div>
                <span class="app-hero-pill">Sources ›</span>
              </div>
              <div class="app-hero-divider"></div>
              <div class="app-hero-stats">
                <div>
                  <div class="app-hero-label">Safe to spend (30d)</div>
                  <div class="app-hero-stat-val">₹45,700</div>
                </div>
                <span class="app-hero-vdiv"></span>
                <div>
                  <div class="app-hero-label is-right">Spent this month</div>
                  <div class="app-hero-stat-val is-right">₹5.9K</div>
                </div>
              </div>
            </div>

            <!-- Monthly budget sits between Total balance and Cash Flow when configured in Settings -->
            <div class="app-card">
              <div class="app-budget-head">
                <span>Monthly budget</span>
                <span class="app-txt-green">Edit</span>
              </div>
              <div class="app-budget-track"><div class="app-budget-fill" style="width:39%;"></div></div>
              <div class="app-budget-foot">
                <span>₹5,900 of ₹15,000</span>
                <span class="app-txt-green"><b>₹9,100 left</b></span>
              </div>
            </div>

            <div data-focus="home-flow" style="display:flex;flex-direction:column;gap:5px;">
              <div class="app-sec-head">
                <span class="app-sec-title">Cash Flow</span>
                <span class="app-drop-pill">Last 7 days ▾</span>
              </div>
              <div class="app-card">
                <div class="app-cf-top">
                  <div>
                    <div class="app-cf-title">Last 7 days</div>
                    <div class="app-cf-sub">Tap any bar for details</div>
                  </div>
                  <div class="app-cf-legend">
                    <span><i class="app-dot-red"></i>Exp <b class="app-txt-red">₹5.9K</b></span>
                    <span><i class="app-dot-green"></i>Inc <b class="app-txt-green">₹45.0K</b></span>
                  </div>
                </div>
                <div class="app-cf-bars">
                  <div class="app-cf-row"><span>13</span><div class="app-cf-track"><span class="app-cf-exp" style="width:14%"></span></div></div>
                  <div class="app-cf-row"><span>14</span><div class="app-cf-track"><span class="app-cf-exp" style="width:9%"></span></div></div>
                  <div class="app-cf-row"><span>15</span><div class="app-cf-track"><span class="app-cf-exp" style="width:22%"></span></div></div>
                  <div class="app-cf-row"><span>16</span><div class="app-cf-track"><span class="app-cf-exp" style="width:12%"></span></div></div>
                  <div class="app-cf-row"><span>17</span><div class="app-cf-track"><span class="app-cf-exp" style="width:46%"></span></div></div>
                  <div class="app-cf-row"><span>18</span><div class="app-cf-track"><span class="app-cf-exp" style="width:18%"></span></div></div>
                  <div class="app-cf-row"><span>19</span><div class="app-cf-track"><span class="app-cf-exp" style="width:7%"></span><span class="app-cf-inc" style="width:88%"></span></div></div>
                </div>
                <div class="app-cf-footer">
                  <span>${APP_ICONS.bell}Upcoming <small>· 1 EMI · 2 reminders</small></span>
                  <b>₹4,000 ›</b>
                </div>
              </div>
            </div>

            <!-- Scrolled Home content: Recent Activity + Insights Donut Chart -->
            <div class="app-sec-head" style="margin-top:2px;">
              <span class="app-sec-title">Recent activity</span>
              <span class="app-page-sub" style="color:#077352;font-weight:700;">See all ›</span>
            </div>
            <div class="app-card app-list-card">
              <div class="app-item-row">
                <span class="app-item-icon is-inc">${APP_ICONS.downLeft}</span>
                <div class="app-item-info"><div class="app-item-title">Income Added</div><div class="app-item-sub">Monthly Salary · Primary Bank</div></div>
                <div class="app-item-right"><div class="app-item-amt app-txt-green">+₹45,000</div></div>
              </div>
              <div class="app-item-row">
                <span class="app-item-icon is-exp">${APP_ICONS.upRight}</span>
                <div class="app-item-info"><div class="app-item-title">EMI Paid</div><div class="app-item-sub">Laptop EMI · Primary Bank</div></div>
                <div class="app-item-right"><div class="app-item-amt app-txt-red">-₹4,000</div></div>
              </div>
              <div class="app-item-row">
                <span class="app-item-icon is-exp">${APP_ICONS.upRight}</span>
                <div class="app-item-info"><div class="app-item-title">Food Paid</div><div class="app-item-sub">Lunch · Everyday Cash</div></div>
                <div class="app-item-right"><div class="app-item-amt app-txt-red">-₹380</div></div>
              </div>
            </div>

            <div class="app-sec-head" style="margin-top:2px;">
              <span class="app-sec-title">Insights</span>
            </div>
            <div class="app-card app-donut-card">
              <div class="app-alloc-title" style="margin:0;">Spending by category</div>
              <div class="app-donut-layout">
                <div class="app-donut-wrap">
                  <svg viewBox="0 0 68 68">${renderDonutSVG(insightSegs)}</svg>
                  <div class="app-donut-center"><small>Spent</small><strong>₹5.9K</strong></div>
                </div>
                <div class="app-donut-legend">
                  ${insightSegs.map((s) => `<div class="app-alloc-row"><span class="app-alloc-swatch" style="background:${s.color};"></span><span>${s.label}</span><span class="app-alloc-pct">${s.pct}%</span><span class="app-alloc-val">${s.val}</span></div>`).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
        ${renderAddExpenseDrawerHTML()}
        ${renderAppTabbar('home')}
      </div>
    `;
  }

  if (key === 'sources') {
    const sourceSegs = [
      { label: 'Bank', pct: 75.5, val: '₹37.5K', color: '#077352' },
      { label: 'Card', pct: 10.1, val: '₹5.0K', color: '#7c3aed' },
      { label: 'Wallet', pct: 8.0, val: '₹4.0K', color: '#2563eb' },
      { label: 'Cash', pct: 6.4, val: '₹3.2K', color: '#d97706' },
    ];
    return `
      <div class="app-screen" data-app-screen="sources">
        ${renderAppHeader()}
        <div class="app-body">
          <div class="app-page-head">
            <h4 class="app-page-title">Sources</h4>
            <span class="app-btn-primary">+ Add</span>
          </div>

          <div class="app-total-strip">
            <div class="app-total-left">
              <span>Total balance</span>
              <div class="app-avatar-stack">
                <span class="app-avatar-bubble">${APP_ICONS.bank}</span>
                <span class="app-avatar-bubble">${APP_ICONS.card}</span>
                <span class="app-avatar-bubble">${APP_ICONS.wallet}</span>
                <span class="app-avatar-bubble">${APP_ICONS.cash}</span>
              </div>
            </div>
            <strong class="app-total-amt">₹49,700</strong>
          </div>

          <div class="app-utility-row">
            <div class="app-utility-left">
              <span class="app-utility-pill app-txt-green">${APP_ICONS.downLeft}Income</span>
              <span class="app-utility-pill" style="color:#077352;">${APP_ICONS.swap}Transfer</span>
            </div>
            <span class="app-sort-link">${APP_ICONS.filter}Sort</span>
          </div>

          <div class="app-card app-list-card" data-focus="sources-list">
            <div class="app-item-row">
              <span class="app-item-icon">${APP_ICONS.bank}</span>
              <div class="app-item-info"><div class="app-item-title">Primary Bank</div><div class="app-item-sub">Bank</div></div>
              <div class="app-item-right"><div class="app-item-amt">₹37,500</div></div>
            </div>
            <div class="app-item-row">
              <span class="app-item-icon is-card">${APP_ICONS.card}</span>
              <div class="app-item-info"><div class="app-item-title">Everyday Card</div><div class="app-item-sub">Card</div></div>
              <div class="app-item-right"><div class="app-item-amt">₹5,000</div></div>
            </div>
            <div class="app-item-row">
              <span class="app-item-icon is-xfer">${APP_ICONS.wallet}</span>
              <div class="app-item-info"><div class="app-item-title">Reserve Wallet</div><div class="app-item-sub">Wallet</div></div>
              <div class="app-item-right"><div class="app-item-amt">₹4,000</div></div>
            </div>
            <div class="app-item-row">
              <span class="app-item-icon">${APP_ICONS.cash}</span>
              <div class="app-item-info"><div class="app-item-title">Everyday Cash</div><div class="app-item-sub">Cash</div></div>
              <div class="app-item-right"><div class="app-item-amt">₹3,200</div></div>
            </div>
          </div>

          <!-- Exact v1.3.0: DonutChart ("Sources breakdown") sits BELOW the source rows -->
          <div class="app-card app-donut-card">
            <div class="app-alloc-title" style="margin:0;">Sources breakdown</div>
            <div class="app-donut-layout">
              <div class="app-donut-wrap">
                <svg viewBox="0 0 68 68">${renderDonutSVG(sourceSegs)}</svg>
                <div class="app-donut-center"><small>Total</small><strong>₹49.7K</strong></div>
              </div>
              <div class="app-donut-legend">
                ${sourceSegs.map((s) => `<div class="app-alloc-row"><span class="app-alloc-swatch" style="background:${s.color};"></span><span>${s.label}</span><span class="app-alloc-pct">${Math.round(s.pct)}%</span><span class="app-alloc-val">${s.val}</span></div>`).join('')}
              </div>
            </div>
          </div>
        </div>
        ${renderAppTabbar('sources')}
      </div>
    `;
  }

  if (key === 'activity') {
    return `
      <div class="app-screen" data-app-screen="activity">
        ${renderAppHeader()}
        <div class="app-body">
          <!-- Exact v1.3.0 title row: Activity + Source pill + Date pill -->
          <div class="app-page-head" data-focus="activity-filters">
            <h4 class="app-page-title">Activity</h4>
            <div class="app-act-pills">
              <span class="app-source-pill">${APP_ICONS.bank}Source${APP_ICONS.chevDown}</span>
              <span class="app-date-pill">${APP_ICONS.cal}This month${APP_ICONS.chevDown}</span>
            </div>
          </div>

          <!-- Exact v1.3.0 search row: Search input beside Type filter button -->
          <div class="app-search-row">
            <div class="app-search">${APP_ICONS.search}<span>Search notes, category...</span></div>
            <span class="app-type-btn">${APP_ICONS.filter}All${APP_ICONS.chevDown}</span>
          </div>

          <!-- Horizontal category chips -->
          <div class="app-cat-row">
            <span class="app-cat-chip is-active">All</span>
            <span class="app-cat-chip">Food</span>
            <span class="app-cat-chip">EMI</span>
            <span class="app-cat-chip">Bills</span>
            <span class="app-cat-chip">Transport</span>
          </div>

          <div data-focus="activity-list" style="display:flex;flex-direction:column;gap:5px;">
            <div class="app-day-label"><span>Today</span><span>3</span></div>
            <div class="app-card app-list-card">
              <div class="app-item-row">
                <span class="app-item-icon is-inc">${APP_ICONS.downLeft}</span>
                <div class="app-item-info"><div class="app-item-title">Income Added<span class="app-tag-mini">Salary</span></div><div class="app-item-sub">Primary Bank · Bank transfer</div></div>
                <div class="app-item-right"><div class="app-item-amt app-txt-green">+₹45,000</div></div>
              </div>
              <div class="app-item-row">
                <span class="app-item-icon is-exp">${APP_ICONS.upRight}</span>
                <div class="app-item-info"><div class="app-item-title">EMI Paid<span class="app-tag-mini">EMI</span></div><div class="app-item-sub">Laptop EMI · Primary Bank</div></div>
                <div class="app-item-right"><div class="app-item-amt app-txt-red">-₹4,000</div></div>
              </div>
              <div class="app-item-row">
                <span class="app-item-icon is-exp">${APP_ICONS.upRight}</span>
                <div class="app-item-info"><div class="app-item-title">Food Paid</div><div class="app-item-sub">Lunch · UPI · Everyday Cash</div></div>
                <div class="app-item-right"><div class="app-item-amt app-txt-red">-₹380</div></div>
              </div>
            </div>

            <div class="app-day-label"><span>Yesterday</span><span>2</span></div>
            <div class="app-card app-list-card">
              <div class="app-item-row">
                <span class="app-item-icon is-xfer">${APP_ICONS.swap}</span>
                <div class="app-item-info"><div class="app-item-title">Transfer</div><div class="app-item-sub">Primary Bank → Everyday Cash</div></div>
                <div class="app-item-right"><div class="app-item-amt app-txt-blue">₹2,000</div></div>
              </div>
              <div class="app-item-row">
                <span class="app-item-icon is-void">${APP_ICONS.undo}</span>
                <div class="app-item-info"><div class="app-item-title">EMI Loan Void</div><div class="app-item-sub">Reversal · Primary Bank</div></div>
                <div class="app-item-right">
                  <div class="app-item-amt is-strike">₹4,000</div>
                  <span class="app-void-badge">Voided</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        ${renderAppTabbar('activity')}
      </div>
    `;
  }

  // Due tab (renamed from EMIs in v1.3.0) + Notification Centre drawer
  return `
    <div class="app-screen" data-app-screen="due">
      ${renderAppHeader()}
      <div class="app-body">
        <div class="app-page-head">
          <div>
            <h4 class="app-page-title">Due</h4>
            <div class="app-page-sub">Next 30d · 1 EMI · 2 reminders</div>
          </div>
          <span class="app-btn-primary">+ Add</span>
        </div>

        <div class="app-filter-chips">
          <span class="app-fchip is-active">All</span>
          <span class="app-fchip">EMIs</span>
          <span class="app-fchip">Collect</span>
          <span class="app-fchip">Pay</span>
        </div>

        <div data-focus="due-upcoming" style="display:flex;flex-direction:column;gap:5.5px;">
          <div class="app-notif-banner">
            ${APP_ICONS.bell}
            <span>Local reminders active · 2d before · 9:00 AM</span>
          </div>

          <div class="app-sec-head">
            <span class="app-sec-title">Upcoming</span>
            <span class="app-page-sub">3 due (30d)</span>
          </div>

          <div class="app-card app-due-card">
            <div class="app-due-left">
              <div class="app-due-title"><span class="app-due-dot"></span>Laptop EMI</div>
              <div class="app-due-sub">Primary Bank · #1 · Due 28 Dec</div>
            </div>
            <div class="app-due-right">
              <div class="app-item-amt">₹4,000</div>
              <span class="app-mark-btn">Mark paid</span>
            </div>
          </div>

          <div class="app-card app-due-card">
            <div class="app-due-left">
              <div class="app-due-title">Rahul<span class="app-tag-mini is-collect">Collect</span></div>
              <div class="app-due-sub">Dinner split · Alert 30 Dec</div>
            </div>
            <div class="app-due-right">
              <div class="app-item-amt app-txt-green">+₹2,500</div>
              <span class="app-mark-btn">Received</span>
            </div>
          </div>

          <div class="app-card app-due-card">
            <div class="app-due-left">
              <div class="app-due-title"><span class="app-due-dot is-amber"></span>Rent deposit<span class="app-tag-mini is-pay">Pay</span></div>
              <div class="app-due-sub">Primary Bank · Alert 5 Jan</div>
            </div>
            <div class="app-due-right">
              <div class="app-item-amt app-txt-amber">₹6,000</div>
              <span class="app-mark-btn">Mark paid</span>
            </div>
          </div>
        </div>

        <div class="app-sec-head" style="margin-top:1px;">
          <span class="app-sec-title">Schedules</span>
          <span class="app-page-sub">1</span>
        </div>
        <div class="app-card">
          <div class="app-due-title">Laptop EMI <span style="margin-left:auto;font-variant-numeric:tabular-nums;">₹4,000</span></div>
          <div class="app-schedule-mini">
            <span>Monthly · 12 instalments</span>
            <span class="app-sched-bell">${APP_ICONS.bell}Alert on</span>
          </div>
        </div>
      </div>
      ${renderNotificationsDrawerHTML()}
      ${renderAppTabbar('due')}
    </div>
  `;
}

// Hydrate every [data-screen-slot] (3D phone slides + mobile fallback cards).
for (const slot of document.querySelectorAll('[data-screen-slot]')) {
  const key = slot.dataset.screenSlot;
  if (key) slot.innerHTML = renderAppScreenHTML(key);
}

// Scroll-scrubbed 3D perspective showcase (single smooth track + exact focus measurement).
const cinemaStage = document.getElementById('cinema-stage');
const cinemaPhone = document.getElementById('cinema-phone');
const cinemaScreenTrack = document.getElementById('cinema-screen-track');
const cinemaShadow = document.getElementById('cinema-phone-shadow');
const cinemaGlow = document.getElementById('cinema-glow');
const cinemaSheen = document.getElementById('phone-sheen');
const cinemaFocusBand = document.getElementById('cinema-focus-band');
const cinemaArrivalPill = document.getElementById('cinema-arrival-pill');
const cinemaCallouts = Array.from(document.querySelectorAll('.cinema-callout'));
const cinemaTabs = Array.from(document.querySelectorAll('.cinema-tab'));
const cinemaPhoneTrigger = document.getElementById('cinema-phone-trigger');

const CHAPTER_KEYS = ['home', 'sources', 'activity', 'due'];
// Normalized progress positions along the pinned timeline for clicking HUD chapters.
const CHAPTER_PROGRESS = [0.1, 0.5, 0.65, 0.8];

let activeChapterIndex = 0;
let cinemaScrollTrigger = null;

function setActiveChapter(index) {
  if (index < 0 || index >= CHAPTER_KEYS.length) return;
  activeChapterIndex = index;
  cinemaTabs.forEach((tab, i) => {
    const active = i === index;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-current', active ? 'step' : 'false');
  });
}

// Compute exact unscaled percentage box for [data-focus] inside .app-screen (immune to 3D tilt!).
function measureFocusBox(focusKey) {
  const target = cinemaScreenTrack?.querySelector(`[data-focus="${focusKey}"]`);
  const screen = target?.closest('.app-screen');
  if (!target || !screen) return null;
  const sw = screen.offsetWidth;
  const sh = screen.offsetHeight;
  if (!sw || !sh) return null;

  let top = 0;
  let left = 0;
  let node = target;
  while (node && node !== screen) {
    top += node.offsetTop;
    left += node.offsetLeft;
    node = node.offsetParent;
  }

  const padX = 5;
  const padY = 5;
  const clampedLeft = Math.max(2, left - padX);
  const clampedTop = Math.max(2, top - padY);
  const right = Math.min(sw - 2, left + target.offsetWidth + padX);
  const bottom = Math.min(sh - 2, top + target.offsetHeight + padY);

  return {
    left: `${((clampedLeft / sw) * 100).toFixed(2)}%`,
    width: `${(((right - clampedLeft) / sw) * 100).toFixed(2)}%`,
    top: `${((clampedTop / sh) * 100).toFixed(2)}%`,
    height: `${(((bottom - clampedTop) / sh) * 100).toFixed(2)}%`,
  };
}

function initCinemaShowcase() {
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const isDesktop = window.matchMedia('(min-width: 861px)').matches;

  if (!cinemaStage || !cinemaPhone || !cinemaScreenTrack) return;
  if (!gsap || !ScrollTrigger) {
    document.getElementById('app-preview')?.classList.add('is-fallback');
    return;
  }
  if (!canAnimate() || !isDesktop) return;

  const calloutByBeat = (beat) => cinemaCallouts.find((el) => Number(el.dataset.callout) === beat);
  const c1 = calloutByBeat(1);
  const c2 = calloutByBeat(2);
  const c3 = calloutByBeat(3);
  const c4 = calloutByBeat(4);
  const c5 = calloutByBeat(5);
  const c6 = calloutByBeat(6);
  const c7 = calloutByBeat(7);

  const homeScrollInner = cinemaScreenTrack.querySelector('#home-scroll-inner');
  const expenseScrim = cinemaScreenTrack.querySelector('[data-scrim="expense"]');
  const expenseDrawer = cinemaScreenTrack.querySelector('[data-drawer="expense"]');
  const notifScrim = cinemaScreenTrack.querySelector('[data-scrim="notifs"]');
  const notifDrawer = cinemaScreenTrack.querySelector('[data-drawer="notifs"]');

  const fHomeHero = measureFocusBox('home-hero') ?? { left: '2.5%', width: '95%', top: '8%', height: '21%' };
  const fSources = measureFocusBox('sources-list') ?? { left: '2.5%', width: '95%', top: '28%', height: '42%' };
  const fActivity = measureFocusBox('activity-list') ?? { left: '2.5%', width: '95%', top: '30%', height: '54%' };
  const fDue = measureFocusBox('due-upcoming') ?? { left: '2.5%', width: '95%', top: '22%', height: '48%' };

  // Initial resting positions (Beat 0: dramatic angled arrival)
  gsap.set(cinemaPhone, {
    rotationX: 20,
    rotationY: -24,
    rotationZ: -3.5,
    scale: 0.85,
    y: 40,
    x: 0,
  });
  gsap.set(cinemaScreenTrack, { xPercent: 0 });
  if (homeScrollInner) gsap.set(homeScrollInner, { y: 0 });
  if (expenseScrim) gsap.set(expenseScrim, { opacity: 0 });
  if (expenseDrawer) gsap.set(expenseDrawer, { y: 0, yPercent: 112 });
  if (notifScrim) gsap.set(notifScrim, { opacity: 0 });
  if (notifDrawer) gsap.set(notifDrawer, { y: 0, yPercent: 112 });
  gsap.set(cinemaShadow, { xPercent: -42, scaleX: 0.92, opacity: 0.55 });
  gsap.set(cinemaGlow, { xPercent: -50, yPercent: -50, opacity: 0.8 });
  gsap.set(cinemaSheen, { xPercent: -48, opacity: 0.34 });
  gsap.set(cinemaFocusBand, { ...fHomeHero, opacity: 0 });
  gsap.set(cinemaArrivalPill, { opacity: 1, y: 0 });
  gsap.set(cinemaCallouts, { opacity: 0, y: 20 });

  // Calm, unhurried linear scrub across 7 distinct story beats (+=700% runway)
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: cinemaStage,
      start: 'top top+=68',
      end: '+=700%',
      pin: true,
      scrub: 0.9,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        const p = self.progress;
        if (p < 0.43) {
          setActiveChapter(0);
        } else if (p < 0.58) {
          setActiveChapter(1);
        } else if (p < 0.72) {
          setActiveChapter(2);
        } else {
          setActiveChapter(3);
        }
      },
    },
  });

  cinemaScrollTrigger = tl.scrollTrigger;

  // Beat 1: Arrival -> Home (Hero + Budget + Cash Flow)
  tl.addLabel('home-top', 0)
    .to(cinemaArrivalPill, { opacity: 0, y: -14, duration: 0.35 }, 0.08)
    .to(cinemaPhone, { rotationX: 6, rotationY: -13, rotationZ: -1, scale: 1.03, x: 118, y: 4, duration: 1 }, 0)
    .to(cinemaShadow, { xPercent: -12, scaleX: 1.04, opacity: 0.7, duration: 1 }, 0)
    .to(cinemaGlow, { xPercent: -36, opacity: 1, duration: 1 }, 0)
    .to(cinemaSheen, { xPercent: -16, opacity: 0.5, duration: 1 }, 0)
    .to(cinemaFocusBand, { ...fHomeHero, opacity: 1, duration: 0.3 }, 0.65)
    .to(c1, { opacity: 1, y: 0, duration: 0.38 }, 0.62)
    .to({}, { duration: 0.85 });

  // Beat 2: Smoothly scroll inside Home down to Recent Activity + Insights Donut Chart
  tl.addLabel('home-scroll')
    .to(c1, { opacity: 0, y: -14, duration: 0.32 }, 'home-scroll')
    .to(cinemaFocusBand, { opacity: 0, duration: 0.25 }, 'home-scroll')
    .to(cinemaPhone, { rotationX: 4, rotationY: 12, rotationZ: 1, scale: 1.04, x: -118, y: -2, duration: 1 }, 'home-scroll')
    .to(cinemaShadow, { xPercent: -82, duration: 1 }, 'home-scroll')
    .to(cinemaGlow, { xPercent: -64, duration: 1 }, 'home-scroll')
    .to(cinemaSheen, { xPercent: 18, opacity: 0.56, duration: 1 }, 'home-scroll');
  if (homeScrollInner) {
    const maxPan = Math.max(0, homeScrollInner.scrollHeight - (homeScrollInner.parentElement?.clientHeight ?? 0) + 10);
    if (maxPan > 0) {
      tl.to(homeScrollInner, { y: -maxPan, duration: 0.95 }, 'home-scroll+=0.05');
    }
  }
  tl.to(c2, { opacity: 1, y: 0, duration: 0.38 }, 'home-scroll+=0.62')
    .to({}, { duration: 0.9 });

  // Beat 3: Add Expense bottom-sheet drawer pops cleanly over Home
  tl.addLabel('expense-modal')
    .to(c2, { opacity: 0, y: -14, duration: 0.3 }, 'expense-modal')
    .to(cinemaPhone, { rotationX: 7, rotationY: -10, rotationZ: -0.6, scale: 1.05, x: 118, y: 2, duration: 0.85 }, 'expense-modal')
    .to(cinemaShadow, { xPercent: -16, duration: 0.85 }, 'expense-modal')
    .to(cinemaGlow, { xPercent: -38, duration: 0.85 }, 'expense-modal')
    .to(expenseScrim, { opacity: 1, duration: 0.45 }, 'expense-modal+=0.15')
    .to(expenseDrawer, { y: 0, yPercent: 0, duration: 0.65 }, 'expense-modal+=0.15')
    .to(c3, { opacity: 1, y: 0, duration: 0.38 }, 'expense-modal+=0.55')
    .to({}, { duration: 0.95 });

  // Beat 4: Dismiss drawer, slide single track to Sources (exact TSX order)
  tl.addLabel('sources')
    .to(c3, { opacity: 0, y: -14, duration: 0.28 }, 'sources')
    .to(expenseDrawer, { y: 0, yPercent: 112, duration: 0.38 }, 'sources')
    .to(expenseScrim, { opacity: 0, duration: 0.32 }, 'sources')
    .to(cinemaScreenTrack, { xPercent: -25, duration: 0.9 }, 'sources+=0.22')
    .to(cinemaPhone, { rotationX: 5, rotationY: 13, rotationZ: 1, scale: 1.04, x: -118, y: 0, duration: 1.05 }, 'sources+=0.1')
    .to(cinemaShadow, { xPercent: -82, duration: 1.05 }, 'sources+=0.1')
    .to(cinemaGlow, { xPercent: -64, duration: 1.05 }, 'sources+=0.1')
    .to(cinemaSheen, { xPercent: 16, opacity: 0.52, duration: 1.05 }, 'sources+=0.1')
    .to(cinemaFocusBand, { ...fSources, opacity: 1, duration: 0.3 }, 'sources+=0.9')
    .to(c4, { opacity: 1, y: 0, duration: 0.38 }, 'sources+=0.82')
    .to({}, { duration: 0.95 });

  // Beat 5: Slide single track to Activity (exact TSX order + varied entries)
  tl.addLabel('activity')
    .to(c4, { opacity: 0, y: -14, duration: 0.3 }, 'activity')
    .to(cinemaFocusBand, { opacity: 0, duration: 0.2 }, 'activity')
    .to(cinemaScreenTrack, { xPercent: -50, duration: 0.9 }, 'activity+=0.06')
    .to(cinemaPhone, { rotationX: 7, rotationY: -13, rotationZ: -1, scale: 1.05, x: 118, y: 0, duration: 1 }, 'activity')
    .to(cinemaShadow, { xPercent: -12, duration: 1 }, 'activity')
    .to(cinemaGlow, { xPercent: -36, duration: 1 }, 'activity')
    .to(cinemaSheen, { xPercent: -16, opacity: 0.54, duration: 1 }, 'activity')
    .to(cinemaFocusBand, { ...fActivity, opacity: 1, duration: 0.3 }, 'activity+=0.74')
    .to(c5, { opacity: 1, y: 0, duration: 0.38 }, 'activity+=0.68')
    .to({}, { duration: 0.95 });

  // Beat 6: Slide single track to Due (exact v1.3.0 Due header + reminders)
  tl.addLabel('due')
    .to(c5, { opacity: 0, y: -14, duration: 0.3 }, 'due')
    .to(cinemaFocusBand, { opacity: 0, duration: 0.2 }, 'due')
    .to(cinemaScreenTrack, { xPercent: -75, duration: 0.9 }, 'due+=0.06')
    .to(cinemaPhone, { rotationX: 5, rotationY: 13, rotationZ: 1, scale: 1.04, x: -118, y: 0, duration: 1 }, 'due')
    .to(cinemaShadow, { xPercent: -82, duration: 1 }, 'due')
    .to(cinemaGlow, { xPercent: -64, duration: 1 }, 'due')
    .to(cinemaSheen, { xPercent: 18, opacity: 0.52, duration: 1 }, 'due')
    .to(cinemaFocusBand, { ...fDue, opacity: 1, duration: 0.3 }, 'due+=0.74')
    .to(c6, { opacity: 1, y: 0, duration: 0.38 }, 'due+=0.68')
    .to({}, { duration: 0.9 });

  // Beat 7: Notification Centre drawer slides up over Due
  tl.addLabel('notif-modal')
    .to(c6, { opacity: 0, y: -14, duration: 0.3 }, 'notif-modal')
    .to(cinemaFocusBand, { opacity: 0, duration: 0.2 }, 'notif-modal')
    .to(cinemaPhone, { rotationX: 7, rotationY: -10, rotationZ: -0.6, scale: 1.05, x: 118, y: 2, duration: 0.85 }, 'notif-modal')
    .to(cinemaShadow, { xPercent: -16, duration: 0.85 }, 'notif-modal')
    .to(cinemaGlow, { xPercent: -38, duration: 0.85 }, 'notif-modal')
    .to(notifScrim, { opacity: 1, duration: 0.45 }, 'notif-modal+=0.15')
    .to(notifDrawer, { y: 0, yPercent: 0, duration: 0.65 }, 'notif-modal+=0.15')
    .to(c7, { opacity: 1, y: 0, duration: 0.38 }, 'notif-modal+=0.55')
    .to({}, { duration: 0.95 });

  // Closing pull-back wide shot before unpinning into Install
  tl.addLabel('closing')
    .to(c7, { opacity: 0, y: -14, duration: 0.32 }, 'closing')
    .to(notifDrawer, { y: 0, yPercent: 112, duration: 0.4 }, 'closing')
    .to(notifScrim, { opacity: 0, duration: 0.34 }, 'closing')
    .to(cinemaPhone, { rotationX: 4, rotationY: -6, rotationZ: 0, scale: 0.94, x: 0, y: 4, duration: 0.9 }, 'closing')
    .to(cinemaShadow, { xPercent: -50, scaleX: 0.96, opacity: 0.6, duration: 0.9 }, 'closing')
    .to(cinemaGlow, { xPercent: -50, opacity: 0.85, duration: 0.9 }, 'closing')
    .to(cinemaSheen, { xPercent: 8, opacity: 0.38, duration: 0.9 }, 'closing');
}

for (const tab of cinemaTabs) {
  tab.addEventListener('click', () => {
    const idx = Number(tab.dataset.chapter);
    if (!cinemaScrollTrigger || Number.isNaN(idx)) return;
    const progress = CHAPTER_PROGRESS[idx] ?? 0;
    const targetY =
      cinemaScrollTrigger.start +
      (cinemaScrollTrigger.end - cinemaScrollTrigger.start) * progress;
    window.scrollTo({
      top: targetY,
      behavior: canAnimate() ? 'smooth' : 'auto',
    });
  });
}

function initCloserShowcase() {
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const closerPin = document.querySelector('.closer-pin-section');
  const scenarioFill = document.getElementById('scenario-scroll-fill');
  const isDesktop = window.matchMedia('(min-width: 861px)').matches;

  if (!closerPin || !gsap || !ScrollTrigger || !canAnimate() || !isDesktop) return;

  closerScrollTrigger = ScrollTrigger.create({
    trigger: closerPin,
    start: 'top top+=68',
    end: '+=210%',
    pin: true,
    scrub: 0.2,
    invalidateOnRefresh: true,
    onUpdate: (self) => {
      const p = self.progress;
      if (scenarioFill) {
        const fill = Math.max(0.12, Math.min(1, p));
        scenarioFill.style.transform = `scaleX(${fill.toFixed(4)})`;
      }
      const idx = p < 0.34 ? 0 : p < 0.67 ? 1 : 2;
      setActiveScenario(SCENARIO_ORDER[idx]);
    },
  });
}

function initScrollChoreography() {
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (gsap && ScrollTrigger && canAnimate()) {
    gsap.registerPlugin(ScrollTrigger);

    // 1. Hero rupee count-up
    runHeroCountUp();

    // 2. Keep static editorial sections permanently visible (no opacity-hide / skip glitches).
    // 3. Scroll-driven third section (Expense -> Transfer -> Income)
    initCloserShowcase();

    // 4. Full-width pinned 3D scroll-scrubbed showcase (desktop)
    initCinemaShowcase();

    // Recompute exact pin/spacer heights after fonts and layout settle.
    ScrollTrigger.refresh();
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => ScrollTrigger.refresh());
    }
    window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  }
}

initScrollChoreography();

// Lightbox preview dialog for inspecting the active screenshot.
const lightbox = document.getElementById('screen-lightbox');
const lightboxMedia = document.getElementById('lightbox-media');
const lightboxScroll = lightbox?.querySelector('.lightbox-scroll');
const lightboxIndex = document.getElementById('lightbox-index');
const lightboxIndexMobile = lightbox?.querySelector('.lightbox-index-mobile');
const lightboxTitle = document.getElementById('lightbox-title');
const lightboxDescription = document.getElementById('lightbox-description');
const lightboxNote = document.getElementById('lightbox-note');
const lightboxClose = document.getElementById('lightbox-close');

let lastLightboxTrigger = null;

function lockPageScroll() {
  if (isPageScrollLocked) return;
  isPageScrollLocked = true;
  lockedScrollY = window.scrollY;
  lockedScrollX = window.scrollX;

  const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  if (scrollbarWidth > 0) {
    document.body.style.paddingRight = `${scrollbarWidth}px`;
  }

  document.documentElement.classList.add('is-modal-open');
  document.body.classList.add('is-modal-open');

  // Pin body on non-ScrollTrigger viewports (mobile/tablet) to stop iOS Safari background rubber-banding.
  if (!cinemaScrollTrigger?.pin || !window.matchMedia('(min-width: 861px)').matches) {
    isScrollPinned = true;
    document.body.classList.add('is-scroll-pinned');
    document.body.style.top = `-${lockedScrollY}px`;
    document.body.style.left = `-${lockedScrollX}px`;
  }
}

function unlockPageScroll() {
  if (!isPageScrollLocked) return;
  const restoreY = lockedScrollY;
  const restoreX = lockedScrollX;
  const wasPinned = isScrollPinned;

  isPageScrollLocked = false;
  isScrollPinned = false;

  document.documentElement.classList.remove('is-modal-open');
  document.body.classList.remove('is-modal-open', 'is-scroll-pinned');
  document.body.style.paddingRight = '';
  document.body.style.top = '';
  document.body.style.left = '';

  if (wasPinned) {
    const prevBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(restoreX, restoreY);
    document.documentElement.style.scrollBehavior = prevBehavior;
  }

  updateScrollState();
}

function preventBackdropScroll(event) {
  if (!lightbox?.open) return;
  if (!lightboxScroll || !lightboxScroll.contains(event.target)) {
    event.preventDefault();
    return;
  }
  const canScroll = lightboxScroll.scrollHeight > lightboxScroll.clientHeight + 1;
  if (!canScroll) {
    event.preventDefault();
    return;
  }
  if (event.type === 'wheel') {
    const atTop = lightboxScroll.scrollTop <= 0 && event.deltaY < 0;
    const atBottom =
      lightboxScroll.scrollTop + lightboxScroll.clientHeight >= lightboxScroll.scrollHeight - 1 &&
      event.deltaY > 0;
    if (atTop || atBottom) {
      event.preventDefault();
    }
  }
}

function openLightboxForScreen(key, trigger = null) {
  if (!lightbox || typeof lightbox.showModal !== 'function' || lightbox.open) return;
  const meta = screenMeta[key];
  if (!meta) return;
  lastLightboxTrigger = trigger;
  const frame = document.createElement('div');
  frame.className = 'device-frame';
  const screen = document.createElement('div');
  screen.className = 'device-screen';
  screen.innerHTML = renderAppScreenHTML(key);
  frame.append(screen);
  lightboxMedia.replaceChildren(frame);
  lightboxIndex.textContent = meta.index;
  if (lightboxIndexMobile) lightboxIndexMobile.textContent = meta.index;
  lightboxTitle.textContent = meta.title;
  lightboxDescription.textContent = meta.description;
  lightboxNote.textContent = 'Interactive v1.3.0 preview · Sample data';
  if (lightboxScroll) lightboxScroll.scrollTop = 0;
  lockPageScroll();
  lightbox.showModal();
  lightbox.focus({ preventScroll: true });
}

if (cinemaPhoneTrigger) {
  cinemaPhoneTrigger.addEventListener('click', () => {
    const key = CHAPTER_KEYS[activeChapterIndex];
    if (key) openLightboxForScreen(key, cinemaPhoneTrigger);
  });
}

for (const btn of document.querySelectorAll('[data-open-screen]')) {
  btn.addEventListener('click', () => {
    const key = btn.dataset.openScreen;
    if (key) openLightboxForScreen(key, btn);
  });
}

if (lightbox) {
  lightboxClose?.addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener('wheel', preventBackdropScroll, { passive: false });
  lightbox.addEventListener('touchmove', preventBackdropScroll, { passive: false });
  lightbox.addEventListener('close', () => {
    unlockPageScroll();
    lastLightboxTrigger?.focus({ preventScroll: true });
    lastLightboxTrigger = null;
  });
}
