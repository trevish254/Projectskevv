const initSmoothScroll = () => {
  const finePointer = window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let touching = false;
  let paused = false;
  let wheelListening = false;
  let wheelFrame = null;
  let current = window.scrollY;
  let target = current;
  let velocity = 0;
  let lastFrameTime = 0;
  if (typeof window.Lenis !== 'function') return;

  const canSmoothScroll = () => finePointer.matches && !reducedMotion.matches && !touching && !paused && document.visibilityState === 'visible';
  const preventNativeScroll = (element) => {
    if (!(element instanceof HTMLElement)) return false;
    if (element.matches('input, textarea, select, [role="textbox"], [data-native-scroll]') || element.isContentEditable) return true;
    if (element.closest('dialog[open]')) return true;
    const overflowY = window.getComputedStyle(element).overflowY;
    return /(auto|scroll|overlay)/.test(overflowY) && element.scrollHeight > element.clientHeight + 1;
  };
  const lenis = new window.Lenis({
    autoRaf: true,
    smoothWheel: false,
    syncTouch: false,
    respectReducedMotion: true,
    stopInertiaOnNavigate: true,
    prevent: preventNativeScroll
  });
  const easeInOutCubic = (progress) => progress < 0.5
    ? 4 * progress ** 3
    : 1 - ((-2 * progress + 2) ** 3) / 2;
  const stopWheelMotion = () => {
    if (wheelFrame !== null) window.cancelAnimationFrame(wheelFrame);
    wheelFrame = null;
    current = window.scrollY;
    target = current;
    velocity = 0;
  };
  const renderWheelMotion = (time) => {
    if (!canSmoothScroll()) {
      stopWheelMotion();
      return;
    }

    const delta = Math.min(0.032, Math.max(0, (time - lastFrameTime) / 1000));
    lastFrameTime = time;
    // A critically damped spring eases into the motion and settles at the target without overshooting.
    const stiffness = 150;
    const damping = 2 * Math.sqrt(stiffness);
    const distance = target - current;
    velocity += (distance * stiffness - velocity * damping) * delta;
    current += velocity * delta;

    if (Math.abs(target - current) < 0.5 && Math.abs(velocity) < 4) {
      current = target;
      velocity = 0;
      wheelFrame = null;
    } else {
      wheelFrame = window.requestAnimationFrame(renderWheelMotion);
    }
    window.scrollTo({ top: current, behavior: 'instant' });
  };
  const isNativeWheelTarget = (event) => event.composedPath().some((element) => (
    element instanceof HTMLElement &&
    element !== document.body &&
    element !== document.documentElement &&
    preventNativeScroll(element)
  ));
  const handleWheel = (event) => {
    if (!canSmoothScroll() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.deltaY === 0 || isNativeWheelTarget(event)) return;

    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 100 / 6
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? window.innerHeight
        : 1;
    const movement = event.deltaY * multiplier;
    if (!Number.isFinite(movement) || movement === 0) return;

    event.preventDefault();
    if (wheelFrame === null) {
      current = window.scrollY;
      target = current;
      velocity = 0;
      lastFrameTime = performance.now();
    }
    target = Math.max(0, Math.min(lenis.limit, target + movement));
    if (wheelFrame === null) wheelFrame = window.requestAnimationFrame(renderWheelMotion);
  };
  const syncInputMode = () => {
    const shouldListen = canSmoothScroll();
    if (shouldListen && !wheelListening) {
      window.addEventListener('wheel', handleWheel, { passive: false });
      wheelListening = true;
    } else if (!shouldListen && wheelListening) {
      window.removeEventListener('wheel', handleWheel);
      wheelListening = false;
      stopWheelMotion();
    }
  };
  const syncNativeScroll = () => {
    if (wheelFrame !== null && Math.abs(window.scrollY - current) > 1.5) {
      stopWheelMotion();
    } else if (wheelFrame === null && !paused) {
      current = window.scrollY;
      target = current;
      velocity = 0;
    }
  };
  const readTop = (value) => {
    if (typeof value === 'number') return Math.max(0, value);
    try {
      return document.querySelector(value) || 0;
    } catch {
      return 0;
    }
  };
  const handleTouchStart = () => {
    touching = true;
    syncInputMode();
  };
  const handleTouchEnd = () => {
    touching = false;
    syncInputMode();
  };

  window.addEventListener('resize', syncInputMode, { passive: true });
  window.addEventListener('scroll', syncNativeScroll, { passive: true });
  window.addEventListener('touchstart', handleTouchStart, { passive: true });
  window.addEventListener('touchend', handleTouchEnd, { passive: true });
  window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  document.addEventListener('visibilitychange', syncInputMode);
  finePointer.addEventListener?.('change', syncInputMode);
  reducedMotion.addEventListener?.('change', syncInputMode);
  window.addEventListener('pageshow', syncInputMode);
  syncInputMode();

  window.projectskevvLenis = {
    pause: () => {
      paused = true;
      syncInputMode();
      stopWheelMotion();
      lenis.stop();
    },
    resume: (position = window.scrollY) => {
      lenis.start();
      paused = false;
      syncInputMode();
      lenis.scrollTo(Math.max(0, Number(position) || 0), { immediate: true });
    },
    scrollTo: (value) => {
      if (paused) return;
      if (!canSmoothScroll()) {
        lenis.scrollTo(readTop(value), { immediate: true });
        return;
      }
      stopWheelMotion();
      lenis.scrollTo(readTop(value), { duration: 0.72, easing: easeInOutCubic });
    }
  };
};

initSmoothScroll();

const initMissionHorizontalScroll = () => {
  const section = document.querySelector('.mission-scroll');
  const stage = section?.querySelector('.mission-scroll-stage');
  const viewport = section?.querySelector('.mission-services-window');
  const track = section?.querySelector('.mission-services-track');
  const cards = Array.from(track?.querySelectorAll('.mission-service-card') || []);
  if (!section || !stage || !viewport || !track) return;

  let horizontalDistance = 0;
  let frame = null;
  let sectionActive = !('IntersectionObserver' in window);
  const isMobile = () => window.matchMedia('(max-width: 760px)').matches;
  const setActiveImage = (index) => {
    section.querySelectorAll('.mission-feature-image').forEach((media, mediaIndex) => media.classList.toggle('is-active', mediaIndex === index));
  };

  const updatePosition = () => {
    frame = null;
    const cardWidth = cards[0]?.getBoundingClientRect().width || viewport.clientWidth;
    if (isMobile()) {
      setActiveImage(Math.min(cards.length - 1, Math.round(viewport.scrollLeft / cardWidth)));
      return;
    }
    const progress = Math.max(0, Math.min(horizontalDistance, -section.getBoundingClientRect().top));
    track.style.transform = `translate3d(${-progress}px, 0, 0)`;
    setActiveImage(Math.min(cards.length - 1, Math.round(progress / cardWidth)));
  };

  const schedulePositionUpdate = () => {
    if (frame === null) frame = window.requestAnimationFrame(updatePosition);
  };

  const measure = () => {
    horizontalDistance = Math.max(0, track.scrollWidth - viewport.clientWidth);
    if (isMobile()) {
      section.style.height = 'auto';
      track.style.transform = 'none';
    } else {
      section.style.height = `${stage.offsetHeight + horizontalDistance}px`;
    }
    updatePosition();
  };

  window.addEventListener('scroll', () => {
    if (sectionActive && !isMobile()) schedulePositionUpdate();
  }, { passive: true });
  window.addEventListener('resize', measure, { passive: true });
  window.addEventListener('load', measure, { once: true });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      sectionActive = entries.some((entry) => entry.isIntersecting);
      if (sectionActive) schedulePositionUpdate();
    });
    observer.observe(section);
  }
  setActiveImage(0);
  measure();
};

initMissionHorizontalScroll();

const initScrollMilestones = () => {
  const section = document.querySelector('.milestone-section');
  const pin = section?.querySelector('.milestone-inner');
  const map = section?.querySelector('.milestone-map');
  const svg = map?.querySelector('.milestone-path');
  const paths = Array.from(svg?.querySelectorAll('path') || []);
  const progressPaths = paths.filter((path) => path.classList.contains('milestone-path-progress'));
  const nodes = Array.from(map?.querySelectorAll('.milestone-node') || []);
  const steps = Array.from(map?.querySelectorAll('.milestone-step') || []);
  if (!section || !pin || !map || !svg || !progressPaths.length || !steps.length) return;

  const desktopPath = 'M60 300 C170 220 300 105 420 125 C540 145 675 355 780 270 C885 185 1030 75 1140 60';
  const mobilePath = 'M190 84 C390 150 50 260 190 360 C390 460 50 570 190 648 C390 760 50 950 190 1080';
  const mobileNodeY = [7, 30, 54, 90];
  const desktopX = [5, 35, 65, 95];
  const desktopY = [68.2, 28.4, 61.4, 13.6];
  let pathLength = 0;
  let frame = null;
  let sectionActive = !('IntersectionObserver' in window);
  let mobile = window.matchMedia('(max-width: 760px)').matches;

  const setGeometry = () => {
    mobile = window.matchMedia('(max-width: 760px)').matches;
    svg.setAttribute('viewBox', mobile ? '0 0 1200 1200' : '0 0 1200 440');
    paths.forEach((path) => path.setAttribute('d', mobile ? mobilePath : desktopPath));
    if (mobile) {
      nodes.forEach((item, index) => {
        item.style.setProperty('--milestone-x', '16%');
        item.style.setProperty('--milestone-y', `${mobileNodeY[index]}%`);
      });
      steps.forEach((item, index) => {
        item.style.setProperty('--milestone-x', '27%');
        item.style.setProperty('--milestone-y', `${mobileNodeY[index]}%`);
      });
    } else {
      nodes.forEach((item, index) => {
        item.style.setProperty('--milestone-x', `${desktopX[index]}%`);
        item.style.setProperty('--milestone-y', `${desktopY[index]}%`);
      });
      steps.forEach((item, index) => {
        item.style.setProperty('--milestone-x', `${desktopX[index]}%`);
        item.style.setProperty('--milestone-y', `${desktopY[index]}%`);
      });
    }
    pathLength = paths[0].getTotalLength();
    progressPaths.forEach((path) => {
      path.style.strokeDasharray = `${pathLength} ${pathLength}`;
      path.style.strokeDashoffset = String(pathLength);
    });
    update();
  };

  steps.forEach((step) => {
    const paragraph = step.querySelector('p');
    if (!paragraph) return;
    const words = paragraph.textContent.trim().split(/\s+/);
    paragraph.replaceChildren(...words.map((text, index) => {
      const word = document.createElement('span');
      word.className = 'milestone-word';
      word.dataset.wordIndex = String(index);
      word.textContent = `${index ? ' ' : ''}${text}`;
      return word;
    }));
  });

  const clamp01 = (value) => Math.max(0, Math.min(1, value));
  const update = () => {
    frame = null;
    if (!pathLength) return;
    if (mobile) {
      progressPaths.forEach((path) => { path.style.strokeDashoffset = '0'; });
      nodes.forEach((node) => node.classList.add('is-lit'));
      steps.forEach((step) => {
        step.classList.add('is-active');
        step.querySelectorAll('.milestone-word').forEach((word) => word.classList.add('is-revealed'));
      });
      return;
    }
    const rect = section.getBoundingClientRect();
    const stickyTravel = Math.max(1, section.offsetHeight - pin.offsetHeight);
    const progress = clamp01(-rect.top / stickyTravel);
    progressPaths.forEach((path) => { path.style.strokeDashoffset = String(pathLength * (1 - progress)); });
    nodes.forEach((node) => {
      node.classList.toggle('is-lit', progress > 0 && progress >= Number(node.dataset.nodeProgress || 0));
    });
    steps.forEach((step) => {
      const milestone = Number(step.dataset.milestoneProgress || 0);
      const pointDistance = 1 / Math.max(1, steps.length - 1);
      const revealProgress = progress > 0 ? clamp01((progress - (milestone - pointDistance)) / pointDistance) : 0;
      step.classList.toggle('is-active', progress > 0 && progress >= milestone - .025);
      const words = Array.from(step.querySelectorAll('.milestone-word'));
      words.forEach((word, index) => {
        word.classList.toggle('is-revealed', revealProgress >= (index + 1) / words.length);
      });
    });
  };

  const scheduleUpdate = () => {
    if (sectionActive && !mobile && frame === null) frame = window.requestAnimationFrame(update);
  };
  window.addEventListener('scroll', () => scheduleUpdate(), { passive: true });
  window.addEventListener('resize', setGeometry, { passive: true });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      sectionActive = entries.some((entry) => entry.isIntersecting);
      if (sectionActive) scheduleUpdate();
    });
    observer.observe(section);
  }
  setGeometry();
};

initScrollMilestones();

const initStickyWorkGrid = () => {
  const section = document.querySelector('[data-sticky-work-grid]');
  const pin = section?.querySelector('.sticky-work-grid__pin');
  const grid = section?.querySelector('.sticky-work-grid__gallery');
  const items = Array.from(section?.querySelectorAll('.sticky-work-grid__item') || []);
  const title = section?.querySelector('#sticky-work-grid-title');
  const description = section?.querySelector('.sticky-work-grid__description');
  const link = section?.querySelector('.sticky-work-grid__link');
  if (!section || !pin || !grid || !items.length || !title) return;
  const motionScale = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? .58 : 1;

  let frame = null;
  let sectionActive = !('IntersectionObserver' in window);
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const ease = (value) => value * value * (3 - 2 * value);
  const update = () => {
    frame = null;
    const bounds = section.getBoundingClientRect();
    const scrollLength = Math.max(1, section.offsetHeight - pin.offsetHeight);
    // Progress follows the sticky element's actual travel, from its top pin
    // point to the point where the section releases it.
    const progress = ease(clamp(-bounds.top / scrollLength));
    const zoomProgress = ease(clamp(progress / .88)) * motionScale;
    const scale = .92 + zoomProgress * 1.75;
    const columns = 3;
    const rows = Math.ceil(items.length / columns);

    grid.style.transform = `translate3d(0, ${-zoomProgress * 5}vh, 0) scale(${scale})`;
    items.forEach((item, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const direction = column === 1 ? 1 : -1;
      const stagger = (row / Math.max(1, rows - 1)) * 13;
      const travel = (column === 1 ? 118 : 88) * direction;
      const translateY = zoomProgress * (travel + (row % 2 ? -stagger : stagger));
      const translateX = column === 0 ? -zoomProgress * 16 : column === 2 ? zoomProgress * 16 : 0;
      item.style.transform = `translate3d(${translateX}vw, ${translateY}vh, 0)`;
      item.style.opacity = String(1 - zoomProgress * .14);
    });

    const contentProgress = ease(clamp((progress - .53) / .24));
    title.style.opacity = String(contentProgress);
    title.style.transform = `translate3d(0, ${(1 - contentProgress) * 5}vh, 0)`;
    if (description) {
      description.style.opacity = String(contentProgress);
      description.style.transform = `translate3d(0, ${(1 - contentProgress) * 14}px, 0)`;
    }
    if (link) {
      link.style.opacity = String(contentProgress);
      link.style.visibility = contentProgress > .92 ? 'visible' : 'hidden';
      link.style.transform = `translate3d(0, ${(1 - contentProgress) * 14}px, 0)`;
    }
  };
  const scheduleUpdate = (force = false) => {
    if (!force && !sectionActive) return;
    if (frame === null) frame = window.requestAnimationFrame(update);
  };
  window.addEventListener('scroll', () => scheduleUpdate(), { passive: true });
  window.addEventListener('resize', () => scheduleUpdate(true), { passive: true });
  window.addEventListener('load', () => scheduleUpdate(true), { once: true });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      sectionActive = entries.some((entry) => entry.isIntersecting);
      if (sectionActive) scheduleUpdate(true);
    });
    observer.observe(section);
  }
  scheduleUpdate(true);
};

initStickyWorkGrid();

if (window.location.protocol === 'file:') {
  const filePath = decodeURIComponent(window.location.pathname).replace(/\\/g, '/');
  const marker = '/Projectskevv/';
  const projectPath = filePath.includes(marker) ? filePath.split(marker)[1] : '';
  if (projectPath) window.location.replace(`http://127.0.0.1:4173/${projectPath}${window.location.search}`);
}

const revealDbContent = (element) => { if (element) element.classList.add('db-content-ready'); };

// Supabase browser client.
// Only the publishable key belongs in client-side code. Never put the service
// role key here: it bypasses Row Level Security and must stay server-side.
const SUPABASE_URL = 'https://afixydlauedkpgplqzbc.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_5uotdJcv0WqSC5YCIiDEdw_kW9jHYOV';

const createSupabaseRestClient = ({ url, apiKey }) => {
  const request = async (path, options = {}) => {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      ...options,
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        ...(options.headers || {})
      }
    });

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`Supabase request failed (${response.status}): ${message}`);
    }

    return response.status === 204 ? null : response.json();
  };

  return {
    from: (table) => ({
      select: (columns = '*', query = '') => request(`${table}?select=${encodeURIComponent(columns)}${query ? `&${query}` : ''}`),
      insert: (rows) => request(table, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(rows)
      })
    }),
    request
  };
};

window.projectskevvDb = createSupabaseRestClient({
  url: SUPABASE_URL,
  apiKey: SUPABASE_PUBLISHABLE_KEY
});

const isHomepage = Boolean(document.querySelector('.hero-container'));
let homepagePricingSettings = null;
const homepageCustomMediaSelector = '.menu-grid-section [data-home-media-key], .swatch-showcase [data-home-media-key]';
const isHomepageLockedMedia = (media) => {
  if (isHomepage && media.matches(homepageCustomMediaSelector)) return false;
  if (isHomepage) return Boolean(media.closest('#projects, #services, #journal, .home-project-showcase, .footer-services, .project-detail-page, .projects-page, .service-detail-page, .services-page, .journal-page, .journal-article-page, [data-project-post], [data-service-post], [data-journal-post]'));
  return Boolean(media.closest('.hero-side-panel, .mission-scroll, .footer-services, [class*="projects"], [class*="services"], [class*="journal"], a[href*="projects"], a[href*="services"], a[href*="journal"]'));
};
const homepageMediaKey = (media) => {
  if (!media) return '';
  if (media.matches('header .brand-mark img')) return (media.dataset.homeMediaKey ||= 'home-header-logo');
  if (media.dataset.homeMediaKey) return media.dataset.homeMediaKey;
  if (!media.dataset.homeMediaKey) {
    const editableMedia = [...document.querySelectorAll('main img, main video')].filter((item) => !String(item.dataset.homeMediaKey || '').startsWith('home-service-') && !String(item.dataset.homeMediaKey || '').startsWith('home-hero-') && !String(item.dataset.homeMediaKey || '').startsWith('home-mission-') && !isHomepageLockedMedia(item));
    media.dataset.homeMediaKey = `home-media-${Math.max(0, editableMedia.indexOf(media)) + 1}`;
  }
  return media.dataset.homeMediaKey;
};
const homepageMediaElements = () => [...new Set([
  ...document.querySelectorAll('main img, main video'),
  ...document.querySelectorAll('header .brand-mark img'),
  ...document.querySelectorAll(homepageCustomMediaSelector)
])].filter((media) => !isHomepageLockedMedia(media));
const setCmsMediaSource = (media, source) => {
  if (media.matches('.menu-grid-thumbs i')) {
    media.style.setProperty('--thumb', `url("${source.replace(/["\\]/g, '\\$&')}")`);
    media.dataset.cmsMediaUrl = source;
    return;
  }
  if (media.matches('.swa-panel')) {
    media.style.setProperty('--swa-image', `url("${source.replace(/["\\]/g, '\\$&')}")`);
    media.dataset.cmsMediaUrl = source;
    return;
  }
  media.src = source;
};
const applyHomepageMedia = (key, source) => {
  const matchingMedia = homepageMediaElements().filter((media) => homepageMediaKey(media) === key);
  if (!matchingMedia.length || !source) return;
  const isVideo = /\.(mp4|webm|ogg|mov|m4v)(?:[?#].*)?$/i.test(source);
  matchingMedia.forEach((current) => {
    if (current.matches('.menu-grid-thumbs i, .swa-panel')) {
      setCmsMediaSource(current, source);
      return;
    }
    const currentIsVideo = current.tagName.toLowerCase() === 'video';
    let media = current;
    if (isVideo !== currentIsVideo) {
      media = document.createElement(isVideo ? 'video' : 'img');
      media.className = current.className;
      media.alt = current.alt || '';
      media.dataset.homeMediaKey = key;
      if (current.dataset.missionImage) media.dataset.missionImage = current.dataset.missionImage;
      current.replaceWith(media);
    }
    media.src = source;
    if (isVideo) { media.autoplay = true; media.muted = true; media.loop = true; media.playsInline = true; }
  });
};
const homepageContentSelector = 'header .header-studio-note, header .site-nav a, main h1, main h2, main h3, main h4, main h5, main h6, main p, main a, main button, main span, main li, main label, main summary, footer h1, footer h2, footer h3, footer h4, footer h5, footer h6, footer p, footer a, footer button, footer span, footer li, footer label, footer summary';
const homepageContentTargets = () => [...document.querySelectorAll(homepageContentSelector)].filter((element) => !element.closest('#projects, #services, #journal, .home-project-showcase, .project-detail-page, .projects-page, .service-detail-page, .services-page, .journal-page, .journal-article-page, .footer-services, .footer-socials, script, style') && !element.parentElement?.closest(homepageContentSelector));
const safeHomepageHref = (value) => {
  const href = String(value || '').trim();
  try {
    const protocol = new URL(href, window.location.origin).protocol;
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(protocol) ? href : '#contact';
  } catch { return '#contact'; }
};
const assignHomepageContentKeys = () => {
  const occurrences = new Map();
  homepageContentTargets().forEach((element) => {
    if (element.dataset.homeContentKey) return;
    const root = element.closest('header, main > section, footer') || element.parentElement;
    const slug = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
    const sectionKey = slug(root?.id || root?.classList?.[0] || root?.tagName);
    const elementKey = slug(`${element.tagName}-${[...element.classList].filter((name) => !name.startsWith('cms-')).join('-')}`);
    const countKey = `${sectionKey}-${elementKey}`;
    const occurrence = (occurrences.get(countKey) || 0) + 1;
    occurrences.set(countKey, occurrence);
    element.dataset.homeContentKey = `${countKey}-${occurrence}`;
  });
};
const applyHomepageContent = (content) => {
  if (!content || typeof content !== 'object') return;
  assignHomepageContentKeys();
  homepageContentTargets().forEach((element) => {
    const value = content[element.dataset.homeContentKey];
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value.lines) && ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(element.tagName)) {
      element.replaceChildren(...value.lines.flatMap((line, index) => index ? [document.createElement('br'), document.createTextNode(String(line))] : [document.createTextNode(String(line))]));
    } else if (typeof value.text === 'string') {
      if (element.matches('a') && element.children.length) {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let textNode = walker.nextNode();
        let wroteText = false;
        while (textNode) {
          if (!textNode.parentElement?.closest('[aria-hidden="true"]')) {
            textNode.textContent = wroteText ? '' : value.text;
            wroteText = true;
          }
          textNode = walker.nextNode();
        }
      } else element.textContent = value.text;
    }
    if (element.matches('a') && typeof value.href === 'string') element.setAttribute('href', safeHomepageHref(value.href));
  });
};
const loadHomepageMedia = async () => {
  if (!isHomepage) return;
  try {
    assignHomepageContentKeys();
    const results = await Promise.race([
      Promise.allSettled([
        window.projectskevvDb.from('home_media').select('id,media_url', 'status=eq.published'),
        window.projectskevvDb.from('home_content').select('content', 'id=eq.homepage&status=eq.published'),
        window.projectskevvDb.from('home_settings').select('logo_text,social_links,status', 'id=eq.global&status=eq.published')
      ]),
      new Promise((resolve) => window.setTimeout(() => resolve(null), 5000))
    ]);
    if (!results) return;
    const [mediaResult, contentResult, settingsResult] = results;
    if (mediaResult.status === 'fulfilled') mediaResult.value.forEach((row) => applyHomepageMedia(row.id, row.media_url));
    else console.error(mediaResult.reason);
    if (contentResult.status === 'fulfilled' && contentResult.value[0]?.content) applyHomepageContent(contentResult.value[0].content);
    else if (contentResult.status === 'rejected') console.error(contentResult.reason);
    if (settingsResult.status === 'fulfilled' && settingsResult.value[0]) applyHomepageSettings(settingsResult.value[0]);
    else if (settingsResult.status === 'rejected') console.error(settingsResult.reason);
  } catch (error) { console.error(error); }
};
loadHomepageMedia();

const initMediaViewer = () => {
  const dialog = document.createElement('dialog');
  dialog.className = 'media-viewer';
  dialog.setAttribute('aria-label', 'Media viewer');
  dialog.setAttribute('tabindex', '-1');
  dialog.setAttribute('autofocus', '');
  dialog.innerHTML = '<button class="media-viewer-close" type="button" aria-label="Close media viewer">×</button><div class="media-viewer-stage"></div>';
  document.body.appendChild(dialog);
  const stage = dialog.querySelector('.media-viewer-stage');
  const closeButton = dialog.querySelector('.media-viewer-close');

  const clearMedia = () => {
    stage.replaceChildren();
  };
  let returnScrollPosition = 0;
  const resumePageScroll = () => {
    const restore = () => {
      window.projectskevvLenis?.resume(returnScrollPosition);
      window.requestAnimationFrame(() => window.projectskevvLenis?.resume(returnScrollPosition));
    };
    window.setTimeout(restore, 0);
  };
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    clearMedia();
    resumePageScroll();
  });

  document.querySelectorAll('.studio-media-image').forEach((container) => {
    const video = container.querySelector('.studio-media-video');
    const trigger = container.querySelector('.play-button');
    if (!video || !trigger) return;
    const updatePlaybackState = (isPlaying) => {
      container.classList.toggle('is-playing', isPlaying);
      trigger.setAttribute('aria-label', `${isPlaying ? 'Pause' : 'Play'} featured studio film`);
      const label = trigger.querySelector('span');
      if (label) label.textContent = isPlaying ? 'PAUSE FILM' : 'PLAY FILM';
    };
    video.addEventListener('play', () => updatePlaybackState(true));
    video.addEventListener('pause', () => updatePlaybackState(false));
    video.addEventListener('ended', () => {
      video.currentTime = 0;
      updatePlaybackState(false);
    });
  });

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('.play-button, .brands-play');
    if (!trigger) return;
    event.preventDefault();
    const studioVideo = trigger.closest('.studio-media-image')?.querySelector('.studio-media-video');
    if (studioVideo) {
      if (studioVideo.paused) studioVideo.play().catch(() => {});
      else studioVideo.pause();
      return;
    }
    const source = trigger.closest('.brands-featured-card')?.querySelector('video, img');
    if (!source) return;

    const sourceUrl = source.currentSrc || source.src;
    if (!sourceUrl) return;
    clearMedia();
    const youtube = sourceUrl.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/i);
    const vimeo = sourceUrl.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    let media;
    if (youtube || vimeo) {
      media = document.createElement('iframe');
      media.src = youtube
        ? `https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1&rel=0`
        : `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1`;
      media.title = 'Video player';
      media.allow = 'autoplay; fullscreen; picture-in-picture';
      media.allowFullscreen = true;
    } else if (source.tagName.toLowerCase() === 'video' || /\.(mp4|webm|ogg|mov|m4v)(?:[?#].*)?$/i.test(sourceUrl)) {
      media = document.createElement('video');
      media.src = sourceUrl;
      media.controls = true;
      media.autoplay = true;
      media.playsInline = true;
      media.preload = 'auto';
    } else {
      media = document.createElement('img');
      media.src = sourceUrl;
      media.alt = source.alt || 'Featured media';
    }
    stage.appendChild(media);
    if (!dialog.open) {
      returnScrollPosition = window.scrollY;
      window.projectskevvLenis?.pause();
      try {
        dialog.showModal();
        dialog.focus({ preventScroll: true });
      } catch (error) {
        window.projectskevvLenis?.resume(returnScrollPosition);
        console.error('Could not open media viewer:', error);
        return;
      }
    }
    if (media.tagName === 'VIDEO') media.play().catch(() => {});
  });
};
initMediaViewer();

const renderHomepagePricing = (plans) => {
  const container = document.querySelector('#pricing .pricing-cards');
  if (!container || !Array.isArray(plans)) return;
  container.innerHTML = '';
  const visiblePlans = plans.slice(0, 3);
  if (visiblePlans.length < 3) {
    visiblePlans.push({
      id: 'enterprise-custom',
      title: 'ENTERPRISE',
      eyebrow: 'CUSTOM',
      description: 'For bespoke creative partnerships and larger scopes.',
      price: 'Custom',
      price_unit: '',
      features: ['Flexible scope and timeline', 'Dedicated creative direction', 'Custom project pricing'],
      cta_label: 'INQUIRE ABOUT A PROJECT',
      is_popular: false,
    });
  }
  visiblePlans.forEach((plan, index) => {
    const card = document.createElement('article');
    card.className = `pricing-card${plan.is_popular ? ' popular' : ''}`;
    card.dataset.pricingId = plan.id || `pricing-plan-${index + 1}`;
    const header = document.createElement('div');
    header.className = 'pricing-card-header';
    const titleRow = document.createElement('div');
    titleRow.className = 'plan-title-row';
    const title = document.createElement('h3'); title.textContent = plan.title || 'Untitled plan'; titleRow.appendChild(title);
    if (plan.is_popular) { const eyebrow = document.createElement('span'); eyebrow.className = 'availability-label'; eyebrow.textContent = 'POPULAR'; titleRow.appendChild(eyebrow); }
    header.appendChild(titleRow);
    const price = document.createElement('div'); price.className = 'card-price';
    const amount = document.createElement('strong'); amount.textContent = plan.price || 'Custom';
    const unit = document.createElement('span'); unit.textContent = plan.price_unit || '';
    price.append(amount, unit); card.appendChild(price);
    header.appendChild(price);
    const description = document.createElement('p'); description.textContent = plan.description || ''; header.appendChild(description); card.appendChild(header);
    const features = document.createElement('ul'); features.className = 'features';
    (Array.isArray(plan.features) ? plan.features : []).forEach((feature) => { const item = document.createElement('li'); item.textContent = feature; features.appendChild(item); });
    card.appendChild(features);
    const cta = document.createElement('a'); cta.className = 'pricing-cta'; cta.href = '#contact'; cta.textContent = plan.cta_label || 'START PROJECT';
    const arrow = document.createElement('span'); arrow.textContent = '↗'; cta.appendChild(arrow); card.appendChild(cta);
    container.appendChild(card);
  });
  const count = document.querySelector('#pricing .pricing-title-row span');
  if (count) count.textContent = `(${visiblePlans.length})`;
  document.dispatchEvent(new CustomEvent('projectskevv:pricing-updated'));
};
const loadHomepagePricing = async () => {
  if (!isHomepage) return;
  try {
    const plans = await window.projectskevvDb.from('home_pricing').select('id,title,eyebrow,description,price,price_unit,features,cta_label,is_popular,sort_order,status', 'status=eq.published&order=sort_order.asc,created_at.asc');
    if (plans.length) renderHomepagePricing(plans);
  } catch (error) { console.error(error); }
};
loadHomepagePricing();

const applyHomepagePricingSettings = (settings) => {
  if (!settings) return;
  homepagePricingSettings = settings;
  const title = document.querySelector('#pricing .pricing-title-row h2');
  const description = document.querySelector('#pricing .pricing-header > p');
  const count = document.querySelector('#pricing .pricing-title-row span');
  if (title) title.textContent = settings.title || 'PRICING';
  if (description) description.textContent = settings.description || '';
  if (count) count.textContent = `(${Number.isInteger(Number(settings.item_count)) ? settings.item_count : 0})`;
};
const loadHomepagePricingSettings = async () => {
  if (!isHomepage) return;
  try {
    const rows = await window.projectskevvDb.from('home_pricing_settings').select('id,title,description,item_count,status', 'id=eq.global&status=eq.published');
    if (rows[0]) applyHomepagePricingSettings(rows[0]);
  } catch (error) { console.error(error); }
};
loadHomepagePricingSettings();

const applyHomepageSettings = (settings) => {
  const logoText = String(settings?.logo_text || '').trim() || 'Projectskevv';
  document.querySelectorAll('.brand-mark').forEach((logo) => {
    logo.setAttribute('aria-label', `${logoText} home`);
    logo.setAttribute('title', logoText);
  });
  const socialLinks = Array.isArray(settings?.social_links) ? settings.social_links : [];
  document.querySelectorAll('.footer-socials').forEach((list) => {
    list.innerHTML = '';
    socialLinks.forEach((item) => {
      const link = document.createElement('a');
      link.href = item?.url || '#contact';
      link.textContent = item?.label || '';
      list.appendChild(link);
    });
  });
};
const loadHomepageSettings = async () => {
  if (!document.querySelector('.brand-mark, .footer-socials')) return;
  try {
    const rows = await window.projectskevvDb.from('home_settings').select('logo_text,social_links,status', 'id=eq.global&status=eq.published');
    if (rows[0]) applyHomepageSettings(rows[0]);
  } catch (error) { console.error(error); }
};
if (!isHomepage) loadHomepageSettings();

const journalListing = document.querySelector('.journal-page #journal-articles');
if (journalListing) {
  const journalMedia = (url, title) => {
    if (!url) return '<div class="article-image article-image-empty" aria-hidden="true"></div>';
    const cleanUrl = String(url).trim();
    const isVideo = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(cleanUrl);
    return isVideo
      ? `<div class="article-image"><video src="${cleanUrl}" autoplay muted loop playsinline aria-label="${title}"></video></div>`
      : `<div class="article-image"><img src="${cleanUrl}" alt="${title}" loading="lazy" decoding="async" /></div>`;
  };
  const renderJournalListing = async () => {
    try {
      const posts = await window.projectskevvDb.from('journal_posts').select('id,title,slug,description,cover_image_url,tag,minutes_read,status,published_at,created_at', 'status=eq.published&order=published_at.desc.nullslast,created_at.desc');
      journalListing.innerHTML = '';
      if (!posts.length) {
        journalListing.innerHTML = '<p class="journal-empty-state">No journal articles published yet.</p>';
        return;
      }
      posts.forEach((post) => {
        const title = post.title || 'Untitled journal';
        const slug = encodeURIComponent(post.slug || post.id);
        const card = document.createElement('a');
        card.className = 'article-card';
        // Journal rows are database records, not folders on disk. Reuse the
        // stable article template and pass the row slug to it.
        card.href = `./texture-as-a-design-decision/?slug=${slug}`;
        card.innerHTML = `${journalMedia(post.cover_image_url, title)}<div class="article-content"><span class="read-time">${post.minutes_read || 1} min read</span><h2>${title}</h2><span class="read-link">READ ARTICLE <span aria-hidden="true">↗</span></span></div>`;
        journalListing.appendChild(card);
      });
      revealDbContent(journalListing);
    } catch (error) {
      journalListing.innerHTML = '<p class="journal-empty-state">Journal articles are unavailable right now.</p>';
      revealDbContent(journalListing);
      console.error(error);
    }
  };
  renderJournalListing();
}

const projectListing = document.querySelector('.projects-page .project-page-grid');
if (projectListing) {
  const projectCount = document.querySelector('.projects-page .project-page-count strong');
  const projectMedia = (url, title) => {
    if (!url) return '<div class="project-card-media project-card-media-empty"></div>';
    const cleanUrl = String(url).trim();
    return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(cleanUrl)
      ? `<div class="project-card-media"><video src="${cleanUrl}" autoplay muted loop playsinline aria-label="${title}"></video><span></span></div>`
      : `<div class="project-card-media"><img src="${cleanUrl}" alt="${title}" loading="lazy" decoding="async" /><span></span></div>`;
  };
  const renderProjectListing = async () => {
    try {
      const projects = await window.projectskevvDb.from('project_posts').select('id,title,slug,description,cover_image_url,tag,duration,status,published_at,created_at', 'status=eq.published&order=published_at.desc.nullslast,created_at.desc');
      projectListing.innerHTML = '';
      if (projectCount) projectCount.textContent = String(projects.length);
      if (!projects.length) {
        projectListing.innerHTML = '<p class="project-empty-state">No projects published yet.</p>';
        return;
      }
      projects.forEach((project) => {
        const title = project.title || 'Untitled project';
        const card = document.createElement('a');
        card.className = 'framer-1xqid2a project-card';
        card.href = `./beach-shoot/?slug=${encodeURIComponent(project.slug || project.id)}`;
        card.innerHTML = `${projectMedia(project.cover_image_url, title)}<div class="project-card-meta"><div><p>${project.duration || ''}</p><h3>${title}</h3></div><span>↗</span></div>`;
        const label = card.querySelector('.project-card-media span');
        if (label) label.textContent = project.tag || '';
        projectListing.appendChild(card);
      });
      revealDbContent(projectListing);
    } catch (error) {
      console.error(error);
      projectListing.innerHTML = '<p class="project-empty-state">Projects are unavailable right now.</p>';
      revealDbContent(projectListing);
    }
  };
  renderProjectListing();
}

const homeProjectGrid = document.querySelector('#projects .framer-1oykw2t');
if (homeProjectGrid) {
  const renderHomeProjectMedia = (url, title) => {
    const media = document.createElement(url && /\.(mp4|webm|ogg|mov|m4v)(?:[?#].*)?$/i.test(url) ? 'video' : 'img');
    if (!url) return media;
    media.src = url;
    media.alt = title;
    if (media.tagName === 'VIDEO') { media.autoplay = true; media.muted = true; media.loop = true; media.playsInline = true; }
    else { media.loading = 'lazy'; media.decoding = 'async'; }
    return media;
  };
  const renderHomeProjects = async () => {
    try {
      const projects = await window.projectskevvDb.from('project_posts').select('id,title,slug,description,cover_image_url,tag,status,published_at,created_at', 'status=eq.published&order=published_at.desc.nullslast,created_at.desc');
      homeProjectGrid.innerHTML = '';
      const count = document.querySelector('#projects .projects-title p');
      if (count) count.textContent = `(${projects.length})`;
      if (!projects.length) { homeProjectGrid.innerHTML = '<p class="project-empty-state">No projects published yet.</p>'; return; }
      projects.forEach((project, index) => {
        const title = project.title || 'Untitled project';
        const card = document.createElement('a');
        card.className = 'framer-1xqid2a project-card';
        card.href = `./projects/beach-shoot/?slug=${encodeURIComponent(project.slug || project.id)}`;
        const media = document.createElement('div');
        media.className = 'project-card-media';
        media.append(renderHomeProjectMedia(project.cover_image_url, title));
        const label = document.createElement('span');
        label.textContent = String(index + 1).padStart(2, '0');
        media.appendChild(label);
        const meta = document.createElement('div');
        meta.className = 'project-card-meta';
        meta.innerHTML = `<div><h3></h3><p></p></div><span aria-hidden="true">↗</span>`;
        meta.querySelector('h3').textContent = title;
        meta.querySelector('p').textContent = project.tag || project.description || '';
        card.append(media, meta);
        homeProjectGrid.appendChild(card);
      });
      revealDbContent(homeProjectGrid);
    } catch (error) {
      homeProjectGrid.innerHTML = '<p class="project-empty-state">Projects are unavailable right now.</p>';
      revealDbContent(homeProjectGrid);
      console.error(error);
    }
  };
  renderHomeProjects();
}

const initHomeProjectShowcase = () => {
  const section = document.querySelector('[data-home-project-showcase]');
  const pin = section?.querySelector('[data-home-project-pin]');
  const slides = section?.querySelector('.home-project-slides');
  const copyCount = section?.querySelector('[data-home-project-count]');
  const copyTitle = section?.querySelector('[data-home-project-title]');
  const copyDescription = section?.querySelector('[data-home-project-description]');
  const previewSlot = section?.querySelector('[data-home-project-preview]');
  const viewLink = section?.querySelector('[data-home-project-link]');
  const status = section?.querySelector('[data-home-project-status]');
  const dial = section?.querySelector('.home-project-dial');
  if (!section || !pin || !slides || !copyTitle || !previewSlot || !viewLink || !dial) return;

  let frame = null;
  let cardCount = 0;
  let activeIndex = -1;
  let sectionActive = !('IntersectionObserver' in window);
  let cachedCards = null;
  let currentPreview = previewSlot;
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const getCards = () => {
    if (cachedCards === null) {
      cachedCards = [...slides.querySelectorAll(':scope > .project-card')]
        .filter((card) => getComputedStyle(card).display !== 'none');
    }
    return cachedCards;
  };

  const updateActiveCopy = (cards, index) => {
    const card = cards[index];
    if (!card) return;
    const title = card.querySelector('.project-card-meta h3')?.textContent.trim() || 'Selected project';
    const description = card.querySelector('.project-card-meta p')?.textContent.trim() || '';
    const media = card.querySelector('.project-card-media img, .project-card-media video');
    const source = media?.currentSrc || media?.src || '';
    if (copyCount) copyCount.textContent = `${String(index + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
    copyTitle.textContent = title;
    if (copyDescription) copyDescription.textContent = description;
    viewLink.href = card.href;
    viewLink.setAttribute('aria-label', `View ${title} project`);
    if (status) status.textContent = `${title}, project ${index + 1} of ${cards.length}`;

    if (media?.tagName === 'VIDEO' && currentPreview.tagName !== 'VIDEO') {
      const video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.autoplay = false;
      video.preload = 'none';
      video.playsInline = true;
      video.setAttribute('aria-hidden', 'true');
      currentPreview.replaceWith(video);
      currentPreview = video;
    } else if (media?.tagName !== 'VIDEO' && currentPreview.tagName !== 'IMG') {
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.setAttribute('aria-hidden', 'true');
      currentPreview.replaceWith(image);
      currentPreview = image;
    }
    if (source && currentPreview.src !== source) currentPreview.src = source;
    if (currentPreview.tagName === 'VIDEO') {
      if (sectionActive) currentPreview.play().catch(() => {});
      else currentPreview.pause();
    }
    activeIndex = index;
  };

  const update = () => {
    frame = null;
    const cards = getCards();
    const count = cards.length;
    if (count !== cardCount) {
      cardCount = count;
      section.style.height = `${count > 1 ? (count + 1) * 100 : 100}svh`;
      section.dataset.showcaseReady = 'true';
      const totalLabel = section.querySelector('.projects-title p');
      if (totalLabel) totalLabel.textContent = `(${count})`;
      activeIndex = -1;
    }
    if (!count) return;

    const sectionTop = section.getBoundingClientRect().top;
    const scrollRange = Math.max(1, section.offsetHeight - pin.offsetHeight);
    const progress = clamp(-sectionTop / scrollRange);
    const projectPosition = Math.min(count - 1, progress * count);
    const fromIndex = Math.min(count - 1, Math.floor(projectPosition));
    const toIndex = Math.min(count - 1, fromIndex + 1);
    const revealProgress = toIndex === fromIndex ? 0 : projectPosition - fromIndex;
    const selectedIndex = revealProgress < .5 ? fromIndex : toIndex;
    const revealRadius = revealProgress * 155;

    cards.forEach((card, index) => {
      const isCurrent = index === fromIndex;
      const isRevealing = index === toIndex && toIndex !== fromIndex;
      const visible = isCurrent || isRevealing;
      const opacity = visible ? '1' : '0';
      const zIndex = isRevealing ? '2' : isCurrent ? '1' : '0';
      const clipPath = isRevealing ? `circle(${revealRadius.toFixed(2)}% at 50% 50%)` : isCurrent ? 'circle(155% at 50% 50%)' : 'circle(0% at 50% 50%)';
      const inactive = index !== selectedIndex;
      if (card.style.opacity !== opacity) card.style.opacity = opacity;
      if (card.style.zIndex !== zIndex) card.style.zIndex = zIndex;
      if (card.style.clipPath !== clipPath) card.style.clipPath = clipPath;
      if (card.inert !== inactive) card.inert = inactive;
      if (card.getAttribute('aria-hidden') !== String(inactive)) card.setAttribute('aria-hidden', String(inactive));
    });

    dial.style.setProperty('--home-project-progress', `${progress * 360}deg`);
    if (selectedIndex !== activeIndex) updateActiveCopy(cards, selectedIndex);
  };

  const scheduleUpdate = (force = false) => {
    if (!force && !sectionActive) return;
    if (frame === null) frame = window.requestAnimationFrame(update);
  };
  const observer = new MutationObserver(() => {
    cachedCards = null;
    scheduleUpdate(true);
  });
  observer.observe(slides, { childList: true });
  document.addEventListener('input', (event) => {
    if (event.target.matches?.('[data-cms-project-range]')) scheduleUpdate(true);
  });
  window.addEventListener('scroll', () => scheduleUpdate(), { passive: true });
  window.addEventListener('resize', () => {
    cachedCards = null;
    scheduleUpdate(true);
  }, { passive: true });
  window.addEventListener('load', () => scheduleUpdate(true), { once: true });
  if ('IntersectionObserver' in window) {
    const visibilityObserver = new IntersectionObserver((entries) => {
      sectionActive = entries.some((entry) => entry.isIntersecting);
      if (sectionActive) {
        scheduleUpdate(true);
        if (activeIndex >= 0) updateActiveCopy(getCards(), activeIndex);
      } else if (currentPreview.tagName === 'VIDEO') currentPreview.pause();
    });
    visibilityObserver.observe(section);
  }
  scheduleUpdate(true);
};

initHomeProjectShowcase();

const initTestimonialDrawer = () => {
  const drawer = document.querySelector('[data-testimonial-drawer]');
  const carousel = drawer?.querySelector('[data-testimonial-carousel]');
  const tabs = Array.from(drawer?.querySelectorAll('[role="tab"]') || []);
  if (!drawer || !carousel || !tabs.length) return;

  const fields = {
    name: drawer.querySelector('[data-testimonial-name]'),
    number: drawer.querySelector('[data-testimonial-number]'),
    category: drawer.querySelector('[data-testimonial-category]'),
    quote: drawer.querySelector('[data-testimonial-quote]'),
    cite: drawer.querySelector('[data-testimonial-cite]'),
    role: drawer.querySelector('[data-testimonial-role]'),
    image: drawer.querySelector('[data-testimonial-image]')
  };

  const selectTestimonial = (selectedTab, moveFocus = false) => {
    const index = tabs.indexOf(selectedTab);
    if (index < 0) return;
    const number = String(index + 1).padStart(2, '0');
    tabs.forEach((tab, tabIndex) => {
      const selected = tabIndex === index;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });

    fields.name.textContent = selectedTab.dataset.name;
    fields.number.textContent = number;
    fields.category.textContent = `No. ${number} · ${selectedTab.dataset.category}`;
    fields.quote.textContent = `“${selectedTab.dataset.quote}”`;
    fields.cite.textContent = selectedTab.dataset.name;
    fields.role.textContent = selectedTab.dataset.role;
    fields.image.src = selectedTab.dataset.image;
    fields.image.alt = `Sample portrait for ${selectedTab.dataset.name}`;
    drawer.querySelector('[role="tabpanel"]')?.setAttribute('aria-labelledby', selectedTab.id);
    drawer.dataset.activeTestimonial = String(index + 1);
    if (moveFocus) selectedTab.focus();
  };

  tabs.forEach((tab) => tab.addEventListener('click', () => selectTestimonial(tab)));
  carousel.addEventListener('keydown', (event) => {
    const currentIndex = tabs.indexOf(document.activeElement);
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    selectTestimonial(tabs[nextIndex], true);
  });
};

initTestimonialDrawer();

const journalGrids = [
  { element: document.querySelector('.journal-grid'), prefix: './journal/' },
  { element: document.querySelector('.journal-related-grid'), prefix: '../' }
].filter((entry) => entry.element);
if (journalGrids.length) {
  const journalGridMedia = (url, title) => {
    if (!url) return '<div class="article-image article-image-empty" aria-hidden="true"></div>';
    const cleanUrl = String(url).trim();
    return /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(cleanUrl)
      ? `<div class="article-image"><video src="${cleanUrl}" autoplay muted loop playsinline aria-label="${title}"></video></div>`
      : `<div class="article-image"><img src="${cleanUrl}" alt="${title}" loading="lazy" decoding="async" /></div>`;
  };
  const renderDatabaseJournalCards = async (entry) => {
    try {
      const posts = await window.projectskevvDb.from('journal_posts').select('id,title,slug,cover_image_url,minutes_read,status,published_at,created_at', 'status=eq.published&order=published_at.desc.nullslast,created_at.desc');
      entry.element.innerHTML = '';
      if (!posts.length) {
        entry.element.innerHTML = '<p class="journal-empty-state">No journal articles published yet.</p>';
        return;
      }
      const visiblePosts = posts.slice(0, 2);
      visiblePosts.forEach((post) => {
        const title = post.title || 'Untitled journal';
        const card = document.createElement('a');
        card.className = 'article-card';
        card.href = `${entry.prefix}texture-as-a-design-decision/?slug=${encodeURIComponent(post.slug || post.id)}`;
        card.innerHTML = `${journalGridMedia(post.cover_image_url, title)}<div class="article-content"><span class="read-time">${post.minutes_read || 1} min read</span><h3>${title}</h3><span class="read-link">READ ARTICLE <span aria-hidden="true">↗</span></span></div>`;
        entry.element.appendChild(card);
      });
      revealDbContent(entry.element);
    } catch (error) {
      revealDbContent(entry.element);
      console.error(error);
    }
  };
  journalGrids.forEach(renderDatabaseJournalCards);
}

const projectDetail = document.querySelector('.project-detail-page');
const isPublicProjectDetail = projectDetail && !document.body.classList.contains('service-detail-page') && !new URLSearchParams(window.location.search).has('cms');
if (isPublicProjectDetail) {
  const projectPath = window.location.pathname.split('/').filter(Boolean);
  const projectSlug = new URLSearchParams(window.location.search).get('slug') || (projectPath.at(-1) === 'index.html' ? projectPath.at(-2) : projectPath.at(-1));
  const renderProjectDetail = async () => {
    try {
      const rows = await window.projectskevvDb.from('project_posts').select('title,slug,description,body_text,key_insights,overview_image_url,design_challenge,notable_achievements,cover_image_url,tag,duration,client,website_url,gallery_urls,published_at', `status=eq.published&slug=eq.${encodeURIComponent(projectSlug)}`);
      const project = rows[0];
      if (!project) { document.querySelector('main').innerHTML = '<section class="project-empty-state"><p>This project is not published.</p></section>'; revealDbContent(document.querySelector('.project-detail-page main')); return; }
      const setText = (selector, value) => { const element = document.querySelector(selector); if (element) element.textContent = value || ''; };
      setText('.project-detail-title-wrap h1', (project.title || 'Untitled project').toUpperCase());
      setText('.project-detail-description', project.description);
      const overview = document.querySelector('.project-summary');
      if (overview) overview.textContent = project.body_text || '';
      const overviewMedia = document.querySelector('.project-overview-media img');
      if (overviewMedia) {
        overviewMedia.src = project.overview_image_url || '';
        overviewMedia.closest('figure').hidden = !project.overview_image_url;
      }
      const insightList = document.querySelector('.project-insight-list');
      if (insightList && Array.isArray(project.key_insights)) {
        insightList.replaceChildren(...project.key_insights.map((insight) => {
          const row = document.createElement('div'); row.className = 'project-insight-item';
          const subtitle = document.createElement('p'); subtitle.className = 'project-insight-title'; subtitle.textContent = insight.subtitle || '';
          const copy = document.createElement('p'); copy.className = 'project-insight-copy'; copy.textContent = insight.text || '';
          row.append(subtitle, copy); return row;
        }));
      }
      const challenge = project.design_challenge && typeof project.design_challenge === 'object' ? project.design_challenge : {};
      const challengeTitle = document.querySelector('#project-challenge-title');
      const challengePrompt = document.querySelector('.project-challenge-prompt');
      const challengeQuestions = document.querySelector('.project-challenge-questions');
      if (challengeTitle) {
        const [firstWord, ...remainingWords] = String(challenge.title || 'Design Challenge').split(' ');
        challengeTitle.replaceChildren(document.createTextNode(firstWord));
        if (remainingWords.length) challengeTitle.append(document.createElement('br'), document.createTextNode(remainingWords.join(' ')));
      }
      if (challengePrompt) challengePrompt.textContent = challenge.prompt || '';
      if (challengeQuestions && Array.isArray(challenge.questions)) challengeQuestions.replaceChildren(...challenge.questions.map((question) => {
        const item = document.createElement('li'); item.textContent = question || ''; return item;
      }));
      const challengeImages = document.querySelectorAll('.project-challenge-images img');
      challengeImages.forEach((image, index) => {
        image.src = challenge.images?.[index] || '';
        image.closest('figure').hidden = !challenge.images?.[index];
      });
      const achievements = project.notable_achievements && typeof project.notable_achievements === 'object' ? project.notable_achievements : {};
      const achievementsTitle = document.querySelector('#project-achievements-title');
      const achievementRows = document.querySelector('.project-achievement-rows');
      const achievementsMedia = document.querySelector('.project-achievements-media img');
      if (achievementsTitle) {
        const [firstWord, ...remainingWords] = String(achievements.title || 'Notable Achievements').split(' ');
        achievementsTitle.replaceChildren(document.createTextNode(firstWord));
        if (remainingWords.length) achievementsTitle.append(document.createElement('br'), document.createTextNode(remainingWords.join(' ')));
      }
      if (achievementRows && Array.isArray(achievements.rows)) achievementRows.replaceChildren(...achievements.rows.map((achievement) => {
        const row = document.createElement('div'); row.className = 'project-achievement-row';
        const subtitle = document.createElement('p'); subtitle.className = 'project-achievement-name'; subtitle.textContent = achievement.subtitle || '';
        const copy = document.createElement('p'); copy.textContent = achievement.text || '';
        row.append(subtitle, copy); return row;
      }));
      if (achievementsMedia) {
        achievementsMedia.src = achievements.image || '';
        achievementsMedia.closest('figure').hidden = !achievements.image;
      }
      setText('.project-detail-meta dd:nth-of-type(1)', project.duration);
      setText('.project-detail-meta dd:nth-of-type(2)', project.client);
      const website = document.querySelector('.project-detail-button-primary');
      if (website) { website.href = project.website_url || '#'; website.hidden = !project.website_url; }
      const setMedia = (container, source, alt) => {
        if (!container) return;
        const cleanSource = String(source || '').trim();
        const isVideo = /\.(mp4|webm|ogg|mov|m4v)(?:[?#].*)?$/i.test(cleanSource);
        let media = container.querySelector('img, video');
        if (media && ((isVideo && media.tagName.toLowerCase() !== 'video') || (!isVideo && media.tagName.toLowerCase() !== 'img'))) { media.remove(); media = null; }
        if (!media) { media = document.createElement(isVideo ? 'video' : 'img'); container.innerHTML = ''; container.appendChild(media); }
        media.src = cleanSource; media.alt = alt || '';
        if (isVideo) { media.autoplay = true; media.muted = true; media.loop = true; media.playsInline = true; media.controls = true; media.load(); }
        else { media.loading = 'lazy'; media.decoding = 'async'; }
      };
      setMedia(document.querySelector('.project-detail-lead-image'), project.cover_image_url, project.title);
      const gallery = document.querySelector('.image-gallery');
      if (gallery) {
        gallery.innerHTML = '';
        const columns = [document.createElement('div'), document.createElement('div')];
        columns.forEach((column) => { column.className = 'gallery-column'; gallery.appendChild(column); });
        (Array.isArray(project.gallery_urls) ? project.gallery_urls : []).forEach((source, index) => {
          const figure = document.createElement('figure');
          figure.className = `gallery-item ${index === 0 ? 'gallery-item-large' : 'gallery-item-medium'}`;
          setMedia(figure, source, `${project.title || 'Project'} gallery media ${index + 1}`);
          columns[index % 2].appendChild(figure);
        });
      }
      const relatedGrid = document.querySelector('.project-related-grid');
      if (relatedGrid) {
        const relatedRows = await window.projectskevvDb.from('project_posts').select('id,title,slug,cover_image_url,tag,duration,status,published_at,created_at', 'status=eq.published&order=published_at.desc.nullslast,created_at.desc');
        const related = relatedRows.filter((item) => item.slug !== project.slug).slice(0, 2);
        relatedGrid.innerHTML = '';
        if (!related.length) relatedGrid.innerHTML = '<p class="project-empty-state">More projects coming soon.</p>';
        related.forEach((item) => {
          const card = document.createElement('a');
          card.className = 'article-card';
          card.href = `../beach-shoot/?slug=${encodeURIComponent(item.slug || item.id)}`;
          const media = /\.(mp4|webm|ogg|mov|m4v)(?:[?#].*)?$/i.test(String(item.cover_image_url || '').trim())
            ? `<div class="article-image"><video src="${item.cover_image_url}" autoplay muted loop playsinline aria-label="${item.title || ''}"></video></div>`
            : `<div class="article-image"><img src="${item.cover_image_url || ''}" alt="${item.title || ''}" loading="lazy" decoding="async" /></div>`;
          card.innerHTML = `${media}<div class="article-content"><span class="read-time">${item.duration || ''}</span><h3>${item.title || 'Untitled project'}</h3><span class="read-link">VIEW PROJECT <span aria-hidden="true">↗</span></span></div>`;
          relatedGrid.appendChild(card);
        });
      }
      revealDbContent(document.querySelector('.project-detail-page main'));
    } catch (error) { document.querySelector('main').innerHTML = '<section class="project-empty-state"><p>Project unavailable right now.</p></section>'; revealDbContent(document.querySelector('.project-detail-page main')); console.error(error); }
  };
  renderProjectDetail();
}

const initMobileServiceStack = () => {
  const list = document.querySelector('#services .services-list');
  if (!list) return;

  let frame = null;
  let listActive = !('IntersectionObserver' in window);
  let mobileStackApplied = false;
  const isMobile = () => window.matchMedia('(max-width: 760px)').matches;
  const updateStack = () => {
    frame = null;
    if (!isMobile()) {
      if (mobileStackApplied) {
        list.querySelectorAll('.service-item').forEach((card) => card.style.removeProperty('--mobile-stack-offset'));
        mobileStackApplied = false;
      }
      return;
    }

    const stickyTop = 82;
    const scrollY = window.scrollY;
    const cards = Array.from(list.querySelectorAll('.service-item'));
    const offsets = cards.map((card) => {
      const priorOffset = Number.parseFloat(card.style.getPropertyValue('--mobile-stack-offset')) || 0;
      const cardTop = card.getBoundingClientRect().top + scrollY - priorOffset;
      return Math.max(0, scrollY + stickyTop - cardTop);
    });
    mobileStackApplied = true;
    cards.forEach((card, index) => card.style.setProperty('--mobile-stack-offset', `${offsets[index]}px`));
  };
  const scheduleStackUpdate = () => {
    if (!isMobile() || !listActive) return;
    if (frame === null) frame = window.requestAnimationFrame(updateStack);
  };

  window.addEventListener('scroll', scheduleStackUpdate, { passive: true });
  window.addEventListener('resize', () => {
    if (!isMobile() && mobileStackApplied) updateStack();
    else scheduleStackUpdate();
  }, { passive: true });
  new MutationObserver(scheduleStackUpdate).observe(list, { childList: true });
  window.addEventListener('load', scheduleStackUpdate, { once: true });
  window.addEventListener('pageshow', scheduleStackUpdate);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      listActive = entries.some((entry) => entry.isIntersecting);
      if (listActive) scheduleStackUpdate();
    });
    observer.observe(list);
  } else {
    scheduleStackUpdate();
  }
};

initMobileServiceStack();

const initSwatchAccordion = () => {
  const section = document.querySelector('.swatch-showcase');
  const accordion = section?.querySelector('.swa');
  if (!section || !accordion) return;
  const panels = Array.from(accordion.querySelectorAll('.swa-panel'));
  const about = document.querySelector('#about');
  const testimonials = document.querySelector('.brands-repositioned');
  if (about && testimonials) testimonials.after(section, about);

  let selectedIndex = Math.max(0, panels.findIndex((panel) => panel.classList.contains('is-active')));
  const setActive = (index) => {
    panels.forEach((panel, panelIndex) => {
      const active = panelIndex === index;
      panel.classList.toggle('is-active', active);
      panel.querySelector('.swa-trigger')?.setAttribute('aria-expanded', String(active));
    });
  };
  panels.forEach((panel, index) => {
    const trigger = panel.querySelector('.swa-trigger');
    trigger?.addEventListener('click', () => {
      selectedIndex = index;
      setActive(index);
    });
    panel.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') setActive(index);
    });
    trigger?.addEventListener('focus', () => setActive(index));
  });
  accordion.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') setActive(selectedIndex);
  });
  accordion.addEventListener('focusout', (event) => {
    if (!accordion.contains(event.relatedTarget)) setActive(selectedIndex);
  });
};
initSwatchAccordion();

document.querySelectorAll('.menu-grid-section').forEach((section) => {
  section.addEventListener('click', (event) => {
    const button = event.target.closest('.menu-grid-row');
    if (!button) return;
    const item = button.closest('.menu-grid-item');
    const shouldOpen = !item.classList.contains('is-open');
    section.querySelectorAll('.menu-grid-item.is-open').forEach((openItem) => {
      openItem.classList.remove('is-open');
      openItem.querySelector('.menu-grid-row')?.setAttribute('aria-expanded', 'false');
    });
    if (shouldOpen) {
      item.classList.add('is-open');
      button.setAttribute('aria-expanded', 'true');
    }
  });
});

const serviceListing = document.querySelector('.services-page .services-list');
const serviceDetailHref = (slug) => `/services/branding/?slug=${encodeURIComponent(slug || '')}`;
if (serviceListing) {
  const createServiceListingCard = (service) => {
    const title = service.title || 'Untitled service';
    const slug = service.slug || service.id;
    const link = document.createElement('a');
    link.className = 'service-item';
    link.dataset.serviceSlug = slug;
    link.href = serviceDetailHref(slug);
    link.setAttribute('aria-label', `Explore ${title}`);
    const row = document.createElement('div');
    row.className = 'service-row';
    const info = document.createElement('div');
    info.className = 'service-info';
    const media = document.createElement('div');
    media.className = 'service-image';
    const image = document.createElement('img');
    image.src = service.image || '';
    image.alt = title;
    image.loading = 'lazy';
    image.decoding = 'async';
    media.appendChild(image);
    const name = document.createElement('span');
    name.className = 'service-name';
    name.textContent = title;
    info.append(media, name);
    const action = document.createElement('div');
    action.className = 'service-action';
    action.innerHTML = '<span>EXPLORE SERVICE</span><span class="arrow-icon" aria-hidden="true">→</span>';
    row.append(info, action);
    link.appendChild(row);
    return link;
  };
  const renderServiceListing = async () => {
    try {
      const services = await window.projectskevvDb.from('service_posts').select('id,title,slug,description,scope,timeline,image,status,published_at,created_at', 'status=eq.published&order=published_at.desc.nullslast,created_at.desc');
      if (services.length) {
        serviceListing.replaceChildren(...services.map(createServiceListingCard));
        const count = document.querySelector('.services-page-title-row > span');
        if (count) count.textContent = `(${services.length})`;
      } else {
        serviceListing.querySelectorAll('.service-item[data-service-slug]').forEach((link) => {
          link.href = serviceDetailHref(link.dataset.serviceSlug);
        });
      }
      revealDbContent(serviceListing);
    } catch (error) { revealDbContent(serviceListing); console.error(error); }
  };
  renderServiceListing();
}

const homeServicesList = document.querySelector('#services .services-list');
if (homeServicesList) {
  const renderHomeServiceMedia = (url, title) => {
    const media = document.createElement(url && /\.(mp4|webm|ogg|mov|m4v)(?:[?#].*)?$/i.test(url) ? 'video' : 'img');
    if (media.tagName === 'VIDEO') {
      media.src = url;
      media.setAttribute('aria-label', title);
      media.autoplay = true;
      media.muted = true;
      media.loop = true;
      media.playsInline = true;
    } else {
      media.src = url || '';
      media.alt = title;
      media.loading = 'lazy';
      media.decoding = 'async';
    }
    return media;
  };
  const renderHomeServices = async () => {
    try {
      const services = await window.projectskevvDb.from('service_posts').select(
        'id,title,slug,description,scope,image,application_title,detail1_title,detail2_title,detail3_title,feature_title,status,published_at,created_at',
        'status=eq.published&order=published_at.desc.nullslast,created_at.desc'
      );
      if (!services.length) { revealDbContent(homeServicesList); return; }

      const fragment = document.createDocumentFragment();
      services.forEach((service, index) => {
        const title = service.title || 'Untitled service';
        const slug = service.slug || service.id;
        const link = document.createElement('a');
        link.className = 'service-item';
        link.dataset.serviceSlug = slug;
        link.href = `./services/branding/?slug=${encodeURIComponent(slug)}`;
        link.setAttribute('aria-label', `Explore ${title}`);

        const number = document.createElement('span');
        number.className = 'service-card-index';
        number.setAttribute('aria-hidden', 'true');
        number.textContent = String(index + 1);
        const category = document.createElement('span');
        category.className = 'service-card-category';
        category.textContent = title;

        const content = document.createElement('div');
        content.className = 'service-card-content';
        const description = document.createElement('h3');
        description.className = 'service-name';
        description.textContent = service.description || `${title} for brands ready to stand apart.`;
        const figure = document.createElement('figure');
        figure.className = 'service-image';
        figure.appendChild(renderHomeServiceMedia(service.image, title));
        const divider = document.createElement('div');
        divider.className = 'service-card-divider';
        const capabilities = document.createElement('div');
        capabilities.className = 'service-capabilities';
        [
          [service.scope, service.detail1_title],
          [service.detail2_title, service.detail3_title],
          [service.application_title, service.feature_title]
        ].forEach((items) => {
          const group = document.createElement('div');
          group.className = 'service-capability-group';
          items.filter(Boolean).forEach((item) => {
            const label = document.createElement('span');
            const text = String(item);
            label.textContent = text === text.toLocaleUpperCase()
              ? text.toLocaleLowerCase().replace(/\b[a-z]/g, (letter) => letter.toLocaleUpperCase())
              : text;
            group.appendChild(label);
          });
          if (group.childElementCount) capabilities.appendChild(group);
        });

        content.append(description, figure, divider, capabilities);
        link.append(number, category, content);
        fragment.appendChild(link);
      });
      homeServicesList.replaceChildren(fragment);
      const count = document.querySelector('#services .services-count');
      if (count) count.textContent = `(${services.length})`;
      revealDbContent(homeServicesList);
    } catch (error) {
      revealDbContent(homeServicesList);
      console.error(error);
    }
  };
  renderHomeServices();
}
const footerServiceLists = [...document.querySelectorAll('.footer-services')];
if (footerServiceLists.length) {
  const renderFooterServices = async () => {
    try {
      const services = await window.projectskevvDb.from('service_posts').select('id,title,slug,image,status,published_at,created_at', 'status=eq.published&order=published_at.desc.nullslast,created_at.desc');
      footerServiceLists.forEach((list) => {
        list.innerHTML = '';
        services.slice(0, 3).forEach((service) => {
          const link = document.createElement('a');
          link.href = `/services/branding/?slug=${encodeURIComponent(service.slug || service.id)}`;
          const image = document.createElement('img');
          image.src = service.image || '';
          image.alt = service.title || '';
          image.loading = 'lazy';
          image.decoding = 'async';
          const title = document.createElement('span');
          title.textContent = service.title || 'Untitled service';
          const action = document.createElement('b');
          action.textContent = 'VIEW PORTAL →';
          link.append(image, title, action);
          list.appendChild(link);
        });
      });
    } catch (error) { console.error(error); }
  };
  renderFooterServices();
}

const serviceDetail = document.querySelector('.service-detail-page');
const isPublicServiceDetail = serviceDetail && !new URLSearchParams(window.location.search).has('cms');
if (isPublicServiceDetail) {
  const servicePath = window.location.pathname.split('/').filter(Boolean);
  const serviceSlug = new URLSearchParams(window.location.search).get('slug') || (servicePath.at(-1) === 'index.html' ? servicePath.at(-2) : servicePath.at(-1));
  const renderServiceDetail = async () => {
    try {
      const rows = await window.projectskevvDb.from('service_posts').select('title,slug,description,scope,timeline,image,application_title,application_description,application_visuals,detail1_title,detail1_description,detail1_image,detail2_title,detail2_description,detail2_image,detail3_title,detail3_description,detail3_image,feature_title,feature_text,feature_image,website_image,status,published_at', `status=eq.published&slug=eq.${encodeURIComponent(serviceSlug)}`);
      const service = rows[0];
      if (!service) { document.querySelector('main').innerHTML = '<section class="project-empty-state"><p>This service is not published.</p></section>'; revealDbContent(document.querySelector('.service-detail-page main')); return; }
      const setText = (selector, value) => { const element = document.querySelector(selector); if (element) element.textContent = value || ''; };
      setText('#service-title', (service.title || 'Untitled service').toUpperCase());
      setText('.project-detail-description', service.description);
      setText('.project-detail-meta dd:nth-of-type(1)', service.scope);
      setText('.project-detail-meta dd:nth-of-type(2)', service.timeline);
      setText('#service-showcase-title', service.application_title);
      setText('.service-showcase-intro > p', service.application_description);
      [['detail1', 1], ['detail2', 2], ['detail3', 3]].forEach(([key, index]) => { setText(`.service-showcase-detail:nth-of-type(${index}) h3`, service[`${key}_title`]); setText(`.service-showcase-detail:nth-of-type(${index}) p`, service[`${key}_description`]); });
      setText('.service-showcase-feature h3', service.feature_title);
      setText('.service-showcase-feature p', service.feature_text);
      const setImage = (selectorOrElement, source, alt) => { const image = typeof selectorOrElement === 'string' ? document.querySelector(selectorOrElement) : selectorOrElement; if (image && source) { image.src = source; image.alt = alt || ''; image.loading = 'lazy'; image.decoding = 'async'; } };
      const setSectionVisibility = (selector, visible) => {
        const element = document.querySelector(selector);
        if (element) element.hidden = !visible;
      };
      setImage('.project-detail-lead-image img', service.image, service.title);
      setSectionVisibility('.project-detail-media', Boolean(service.image));
      const metaRows = [...document.querySelectorAll('.project-detail-meta > div')];
      [service.scope, service.timeline].forEach((value, index) => { if (metaRows[index]) metaRows[index].hidden = !value; });
      setSectionVisibility('.project-detail-meta', Boolean(service.scope || service.timeline));
      setImage('.service-showcase-detail:nth-of-type(1) figure img', service.detail1_image, service.detail1_title);
      setImage('.service-showcase-detail:nth-of-type(2) figure img', service.detail2_image, service.detail2_title);
      setImage('.service-showcase-detail:nth-of-type(3) figure img', service.detail3_image, service.detail3_title);
      [['detail1', 1], ['detail2', 2], ['detail3', 3]].forEach(([key, index]) => {
        const item = document.querySelector(`.service-showcase-detail:nth-of-type(${index})`);
        if (item) {
          const figure = item.querySelector('figure');
          if (figure) figure.hidden = !service[`${key}_image`];
          item.classList.toggle('is-copy-only', !service[`${key}_image`]);
        }
      });
      setImage('.service-showcase-feature figure img', service.feature_image, service.feature_title);
      const featureFigure = document.querySelector('.service-showcase-feature figure');
      if (featureFigure) featureFigure.hidden = !service.feature_image;
      document.querySelector('.service-showcase-feature')?.classList.toggle('is-copy-only', !service.feature_image);
      setImage('.service-website-card img', service.website_image, service.title);

      setSectionVisibility('.service-showcase-intro', Boolean(service.application_title || service.application_description || service.application_visuals?.length));
      const hasCapabilities = ['detail1', 'detail2', 'detail3'].some((key) => service[`${key}_title`] || service[`${key}_description`] || service[`${key}_image`]);
      setSectionVisibility('.service-capabilities-heading', hasCapabilities);
      setSectionVisibility('.service-capabilities-list', hasCapabilities);
      setSectionVisibility('.service-showcase-feature', Boolean(service.feature_title || service.feature_text || service.feature_image));
      setSectionVisibility('.service-website-card', Boolean(service.website_image));
      setSectionVisibility('.service-showcase-card', Boolean(service.application_title || service.application_description || service.application_visuals?.length || hasCapabilities || service.feature_title || service.feature_text || service.feature_image || service.website_image));
      const showcaseImages = [...document.querySelectorAll('.service-showcase-visuals figure')];
      (Array.isArray(service.application_visuals) ? service.application_visuals : []).slice(0, 3).forEach((source, index) => {
        if (source) setImage(showcaseImages[index]?.querySelector('img'), source, service.title);
        if (showcaseImages[index]) showcaseImages[index].hidden = !source;
      });

      const relatedGrid = document.querySelector('.service-related-grid');
      if (relatedGrid) {
        const relatedServices = await window.projectskevvDb.from('service_posts').select('id,title,slug,description,scope,timeline,image,status,published_at,created_at', `status=eq.published&slug=neq.${encodeURIComponent(service.slug)}&order=published_at.desc.nullslast,created_at.desc`);
        relatedGrid.replaceChildren(...relatedServices.slice(0, 2).map((related) => {
          const card = document.createElement('a');
          card.className = 'service-related-card';
          card.href = serviceDetailHref(related.slug || related.id);
          const media = document.createElement('div');
          media.className = 'service-related-media';
          const image = document.createElement('img');
          image.src = related.image || '';
          image.alt = related.title || '';
          image.loading = 'lazy';
          image.decoding = 'async';
          const view = document.createElement('span');
          view.className = 'service-related-view';
          view.textContent = 'VIEW SERVICE';
          const tag = document.createElement('span');
          tag.className = 'service-related-tag';
          tag.textContent = related.scope || 'CREATIVE SERVICE';
          media.append(image, view, tag);
          const meta = document.createElement('div');
          meta.className = 'service-related-meta';
          const copy = document.createElement('div');
          const timeline = document.createElement('span');
          timeline.textContent = related.timeline || '';
          const title = document.createElement('h3');
          title.textContent = (related.title || 'Untitled service').toUpperCase();
          const description = document.createElement('p');
          description.textContent = related.description || '';
          copy.append(timeline, title, description);
          const arrow = document.createElement('span');
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '↗';
          meta.append(copy, arrow);
          card.append(media, meta);
          return card;
        }));
        setSectionVisibility('.service-related-section', relatedGrid.childElementCount > 0);
      }
      revealDbContent(document.querySelector('.service-detail-page main'));
    } catch (error) { document.querySelector('main').innerHTML = '<section class="project-empty-state"><p>Service unavailable right now.</p></section>'; revealDbContent(document.querySelector('.service-detail-page main')); console.error(error); }
  };
  renderServiceDetail();
}

const journalArticle = document.querySelector('.journal-article-page');
const isPublicJournalArticle = journalArticle && !new URLSearchParams(window.location.search).has('cms');
if (isPublicJournalArticle) {
  const articlePath = window.location.pathname.split('/').filter(Boolean);
  const articleSlug = new URLSearchParams(window.location.search).get('slug') || (articlePath.at(-1) === 'index.html' ? articlePath.at(-2) : articlePath.at(-1));
  const renderJournalArticle = async () => {
    try {
      const posts = await window.projectskevvDb.from('journal_posts').select('title,slug,description,content_html,cover_image_url,tag,minutes_read,author_name,author_role,author_image_url,published_at', `status=eq.published&slug=eq.${encodeURIComponent(articleSlug)}`);
      const post = posts[0];
      if (!post) {
        document.querySelector('main').innerHTML = '<section class="journal-empty-state"><p>This journal article is not published.</p></section>';
        revealDbContent(document.querySelector('.journal-article-page main'));
        return;
      }
      const setText = (selector, value) => { const element = document.querySelector(selector); if (element) element.textContent = value || ''; };
      setText('.journal-article-hero h1', (post.title || 'Untitled journal').toUpperCase());
      setText('.journal-article-hero p', post.description);
      setText('.journal-article-read-time', `${post.minutes_read || 1} MIN READ`);
      setText('.journal-article-meta span:first-child strong', post.tag);
      setText('.journal-author strong', post.author_name);
      setText('.journal-author span', post.author_role);
      const cover = document.querySelector('.journal-article-feature figure');
      if (cover && post.cover_image_url) cover.innerHTML = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(post.cover_image_url) ? `<video src="${post.cover_image_url}" autoplay muted loop playsinline></video>` : `<img src="${post.cover_image_url}" alt="${post.title || ''}" decoding="async" fetchpriority="high" />`;
      const authorImage = document.querySelector('.journal-author img'); if (authorImage && post.author_image_url) authorImage.src = post.author_image_url;
      const copy = document.querySelector('.journal-article-copy'); if (copy) copy.innerHTML = post.content_html || '';
      revealDbContent(document.querySelector('.journal-article-page main'));
    } catch (error) {
      document.querySelector('main').innerHTML = '<section class="journal-empty-state"><p>Journal article unavailable right now.</p></section>';
      revealDbContent(document.querySelector('.journal-article-page main'));
      console.error(error);
    }
  };
  renderJournalArticle();
}

const hero = document.querySelector('.hero-container');
const background = document.querySelector('.background-wrapper img, .background-wrapper video');
const siteHeader = document.querySelector('.site-header');

const initHeroRipple = () => {
  const finePointer = window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!hero || !background || !finePointer.matches || reducedMotion.matches || !('IntersectionObserver' in window)) return;

  const loadScript = (src) => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
  let surface = null;
  let heroVisible = false;
  let scrolling = false;
  let pointerActive = false;
  let ripplePlaying = false;
  let initializing = false;
  let scrollTimer = null;
  let pointerTimer = null;

  const syncRipplePlayback = () => {
    if (!surface) return;
    const shouldPlay = !document.hidden && heroVisible && !scrolling && pointerActive;
    if (shouldPlay === ripplePlaying) return;
    ripplePlaying = shouldPlay;
    surface.ripples(shouldPlay ? 'play' : 'pause');
  };
  const initializeWhenIdle = () => {
    if (initializing || surface || !heroVisible) return;
    initializing = true;
    const initialize = async () => {
      if (!heroVisible || document.hidden) {
        initializing = false;
        return;
      }
      try {
        if (!window.jQuery) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jquery/3.4.1/jquery.min.js');
        if (!window.jQuery?.fn?.ripples) await loadScript('https://cdn.jsdelivr.net/npm/jquery.ripples@0.6.3/dist/jquery.ripples.min.js');
        if (!heroVisible || document.hidden || !window.jQuery?.fn?.ripples) return;

        surface = window.jQuery('.background-wrapper');
        const imageSource = background.currentSrc || background.src;
        surface.css({
          backgroundImage: `url("${imageSource}")`,
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          backgroundSize: 'cover'
        });
        surface.ripples({
          crossOrigin: 'anonymous',
          resolution: 256,
          dropRadius: 20,
          imageUrl: imageSource,
          perturbance: 0.04,
          interactive: true
        });
        ripplePlaying = true;
        syncRipplePlayback();
      } catch (error) {
        // Keep the static hero available when WebGL or a third-party script is unavailable.
      } finally {
        initializing = false;
      }
    };

    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(initialize, { timeout: 1200 });
    } else {
      window.setTimeout(initialize, 350);
    }
  };

  const heroObserver = new IntersectionObserver((entries) => {
    heroVisible = entries.some((entry) => entry.isIntersecting);
    if (heroVisible) initializeWhenIdle();
    syncRipplePlayback();
  });
  heroObserver.observe(hero);

  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    pointerActive = true;
    syncRipplePlayback();
    window.clearTimeout(pointerTimer);
    pointerTimer = window.setTimeout(() => {
      pointerActive = false;
      syncRipplePlayback();
    }, 500);
  }, { passive: true });
  hero.addEventListener('pointerleave', () => {
    pointerActive = false;
    window.clearTimeout(pointerTimer);
    syncRipplePlayback();
  }, { passive: true });
  window.addEventListener('scroll', () => {
    scrolling = true;
    pointerActive = false;
    window.clearTimeout(pointerTimer);
    syncRipplePlayback();
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      scrolling = false;
      syncRipplePlayback();
    }, 180);
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    syncRipplePlayback();
    if (!document.hidden && heroVisible) initializeWhenIdle();
  });
};

initHeroRipple();

const serviceRoutes = {
  branding: './branding/index.html'
};

const initTheme = () => {
  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem('projectskevv-theme') || 'dark'; } catch (error) { /* Storage can be unavailable in private contexts. */ }
  document.body.dataset.theme = savedTheme === 'dark' ? 'dark' : 'light';
};

initTheme();

document.querySelectorAll('.services-page .service-item').forEach((serviceItem) => {
  const serviceName = serviceItem.querySelector('.service-name')?.textContent.trim().toLowerCase();
  if (serviceName && serviceRoutes[serviceName]) serviceItem.href = serviceRoutes[serviceName];
});

if (siteHeader) {
  const desktopNav = siteHeader.querySelector('.site-nav');
  const navCaptions = {
    projects: 'Selected work',
    journal: 'Notes & ideas',
    about: 'Meet the studio',
    services: 'Work with us',
    contact: 'Get in touch',
  };
  if (!siteHeader.querySelector('.header-studio-note')) {
    const studioNote = document.createElement('p');
    studioNote.className = 'header-studio-note';
    studioNote.textContent = 'A Nairobi studio crafting thoughtful brands and digital experiences.';
    siteHeader.insertBefore(studioNote, desktopNav || null);
  }
  if (desktopNav) {
    const currentPath = (path) => path.replace(/index\.html$/i, '').replace(/\/+$/, '') || '/';
    desktopNav.querySelectorAll('a').forEach((link) => {
      const existingTitle = link.querySelector('.nav-main > span:first-child');
      const label = (existingTitle?.textContent || link.textContent).replace(/[→↗]/g, '').trim();
      const key = label.toLowerCase();
      if (!existingTitle) {
        const caption = document.createElement('span');
        caption.className = 'nav-caption';
        caption.textContent = navCaptions[key] || '';
        const main = document.createElement('span');
        main.className = 'nav-main';
        const title = document.createElement('span');
        title.textContent = label;
        const arrow = document.createElement('span');
        arrow.className = 'nav-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';
        main.append(title, arrow);
        link.replaceChildren(caption, main);
      }
      const isCurrent = currentPath(new URL(link.href, location.href).pathname) === currentPath(location.pathname);
      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
        link.classList.add('is-current');
      } else {
        link.removeAttribute('aria-current');
        link.classList.remove('is-current');
      }
    });
  }
  const themeButton = document.createElement('button');
  themeButton.className = 'theme-toggle';
  themeButton.type = 'button';
  themeButton.setAttribute('aria-label', 'Switch to dark mode');
  themeButton.innerHTML = '<span class="theme-toggle-icon" aria-hidden="true">◐</span><span class="theme-toggle-label">DARK</span>';
  siteHeader.appendChild(themeButton);

  const setTheme = (theme) => {
    const isDark = theme === 'dark';
    document.body.dataset.theme = isDark ? 'dark' : 'light';
    themeButton.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    themeButton.querySelector('.theme-toggle-icon').textContent = isDark ? '◑' : '◐';
    themeButton.querySelector('.theme-toggle-label').textContent = isDark ? 'LIGHT' : 'DARK';
    try { localStorage.setItem('projectskevv-theme', isDark ? 'dark' : 'light'); } catch (error) { /* Storage can be unavailable in private contexts. */ }
  };

  setTheme(document.body.dataset.theme);
  themeButton.addEventListener('click', () => setTheme(document.body.dataset.theme === 'dark' ? 'light' : 'dark'));

  const menuButton = document.createElement('button');
  menuButton.className = 'mobile-menu-toggle';
  menuButton.type = 'button';
  menuButton.setAttribute('aria-label', 'Open navigation menu');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.innerHTML = '<span></span><span></span><span></span>';
  siteHeader.appendChild(menuButton);

  const backdrop = document.createElement('button');
  backdrop.className = 'mobile-sidebar-backdrop';
  backdrop.type = 'button';
  backdrop.setAttribute('aria-label', 'Close navigation menu');

  const sidebar = document.createElement('aside');
  sidebar.className = 'mobile-sidebar';
  sidebar.id = 'mobile-navigation';
  sidebar.setAttribute('aria-label', 'Mobile navigation');
  sidebar.setAttribute('aria-hidden', 'true');
  sidebar.innerHTML = '<div class="mobile-sidebar-header"><span>MENU</span><button class="mobile-sidebar-close" type="button" aria-label="Close navigation menu">×</button></div>';
  const mobileNav = desktopNav?.cloneNode(true);
  if (mobileNav) {
    mobileNav.className = 'mobile-sidebar-nav';
    mobileNav.querySelectorAll('a').forEach((link) => {
      const title = link.querySelector('.nav-main > span:first-child');
      const descriptor = link.querySelector('.nav-caption');
      const arrow = link.querySelector('.nav-arrow');
      const label = title?.textContent.trim() || link.textContent.trim().replace(/[→↗].*$/, '').trim();
      const detail = descriptor?.textContent.trim();
      link.replaceChildren();
      const copy = document.createElement('span');
      copy.className = 'mobile-nav-copy';
      if (detail) {
        const eyebrow = document.createElement('span');
        eyebrow.className = 'mobile-nav-eyebrow';
        eyebrow.textContent = detail;
        copy.appendChild(eyebrow);
      }
      const heading = document.createElement('span');
      heading.className = 'mobile-nav-title';
      heading.textContent = label;
      copy.appendChild(heading);
      const linkArrow = document.createElement('span');
      linkArrow.className = 'mobile-nav-arrow';
      linkArrow.setAttribute('aria-hidden', 'true');
      linkArrow.textContent = arrow?.textContent.trim() || '→';
      link.append(copy, linkArrow);
    });
    sidebar.appendChild(mobileNav);
  }
  document.body.append(backdrop, sidebar);

  const setMenuOpen = (isOpen) => {
    document.body.classList.toggle('mobile-menu-open', isOpen);
    sidebar.setAttribute('aria-hidden', String(!isOpen));
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    if (isOpen) sidebar.querySelector('.mobile-sidebar-close')?.focus();
  };

  menuButton.addEventListener('click', () => setMenuOpen(!document.body.classList.contains('mobile-menu-open')));
  backdrop.addEventListener('click', () => setMenuOpen(false));
  sidebar.querySelector('.mobile-sidebar-close')?.addEventListener('click', () => setMenuOpen(false));
  sidebar.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setMenuOpen(false)));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('mobile-menu-open')) setMenuOpen(false);
  });

  let previousScroll = window.scrollY;
  let ticking = false;

  const updateHeader = () => {
    const currentScroll = window.scrollY;
    if (currentScroll <= 24) {
      siteHeader.classList.remove('is-hidden');
    } else if (currentScroll > previousScroll) {
      siteHeader.classList.add('is-hidden');
    } else if (currentScroll < previousScroll) {
      siteHeader.classList.remove('is-hidden');
    }
    previousScroll = currentScroll;
    ticking = false;
  };

  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(updateHeader);
      ticking = true;
    }
  }, { passive: true });

  window.addEventListener('pointermove', (event) => {
    if (event.clientY < 90) siteHeader.classList.remove('is-hidden');
  }, { passive: true });

  siteHeader.addEventListener('focusin', () => siteHeader.classList.remove('is-hidden'));
}

if (hero && background) {
  hero.addEventListener('pointermove', (event) => {
    const bounds = hero.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 10;
    const y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 10;
    background.style.transform = `scale(1.04) translate(${x}px, ${y}px)`;
  });

  hero.addEventListener('pointerleave', () => {
    background.style.transform = 'scale(1.04) translate(0, 0)';
  });
}

const imageTrack = document.querySelector('.framer-1p3njx7-container');

if (imageTrack) {
  [...imageTrack.children].forEach((figure) => {
    const sourceMedia = figure.querySelector('img, video');
    const mediaKey = sourceMedia ? homepageMediaKey(sourceMedia) : '';
    const clone = figure.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    clone.querySelectorAll('button').forEach((button) => button.remove());
    clone.querySelector('img')?.setAttribute('alt', '');
    const cloneMedia = clone.querySelector('img, video');
    if (cloneMedia && mediaKey) cloneMedia.dataset.homeMediaKey = mediaKey;
    imageTrack.appendChild(clone);
  });
}

document.querySelectorAll('.service-item, .footer-services a').forEach((serviceItem) => {
  const sourceImage = serviceItem.querySelector('.service-image img');
  if (!sourceImage) return;

  let preview;

  serviceItem.addEventListener('pointerenter', (event) => {
    preview = document.createElement('div');
    preview.className = 'service-cursor-preview';
    preview.innerHTML = `<img src="${sourceImage.currentSrc || sourceImage.src}" alt="" />`;
    document.body.appendChild(preview);
    window.requestAnimationFrame(() => preview?.classList.add('is-visible'));
    serviceItem.classList.add('is-hovered');
    preview.style.left = `${event.clientX + 24}px`;
    preview.style.top = `${event.clientY - 100}px`;
  });

  serviceItem.addEventListener('pointermove', (event) => {
    if (!preview) return;
    const offsetX = event.clientX > window.innerWidth - 260 ? -224 : 24;
    preview.style.left = `${event.clientX + offsetX}px`;
    preview.style.top = `${Math.max(18, event.clientY - 100)}px`;
  });

  serviceItem.addEventListener('pointerleave', () => {
    serviceItem.classList.remove('is-hovered');
    preview?.remove();
    preview = null;
  });
});

// A negative-exposure lens follows the pointer over selected homepage sections.
// Re-check on scroll so it activates as a section moves under a still pointer.
const lensSections = document.querySelectorAll('#projects, #journal');
if (lensSections.length && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const lens = document.createElement('div');
  lens.className = 'negative-lens-cursor';
  lens.setAttribute('aria-hidden', 'true');
  document.body.appendChild(lens);

  let pointerX = -1;
  let pointerY = -1;
  let lensActive = false;
  let scrollCheckQueued = false;

  const setLensActive = (active) => {
    if (lensActive === active) return;
    lensActive = active;
    lens.classList.toggle('is-visible', active);
    document.body.classList.toggle('has-negative-lens', active);
  };

  const updateLensPosition = (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    lens.style.left = `${pointerX}px`;
    lens.style.top = `${pointerY}px`;
    setLensActive(Boolean(event.target.closest?.('#projects, #journal')));
  };

  lensSections.forEach((section) => {
    section.addEventListener('pointerenter', updateLensPosition);
    section.addEventListener('pointermove', updateLensPosition);
    section.addEventListener('pointerleave', () => setLensActive(false));
  });

  window.addEventListener('scroll', () => {
    if (scrollCheckQueued || pointerX < 0 || pointerY < 0) return;
    scrollCheckQueued = true;
    window.requestAnimationFrame(() => {
      scrollCheckQueued = false;
      setLensActive(Boolean(document.elementFromPoint(pointerX, pointerY)?.closest('#projects, #journal')));
    });
  }, { passive: true });
}

const countElements = document.querySelectorAll('[data-count]');
const countSection = document.querySelector('.studio-section, .contact-stats-section, .about-team-section');

if (countElements.length && countSection) {
  const animateCounts = () => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    countElements.forEach((element) => {
      const target = Number(element.dataset.count);
      const prefix = element.dataset.prefix || '';
      const suffix = element.dataset.suffix || '';
      if (reducedMotion) {
        element.textContent = `${prefix}${target}${suffix}`;
        return;
      }

      const start = performance.now();
      const duration = 1100;
      const tick = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        element.textContent = `${prefix}${Math.floor(target * eased)}${suffix}`;
        if (progress < 1) window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);
    });
  };

  const countObserver = new IntersectionObserver((entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    animateCounts();
    observer.disconnect();
  }, { threshold: 0.35 });

  countObserver.observe(countSection);
}

document.querySelectorAll('.about-studio-play').forEach((button) => {
  button.addEventListener('click', () => {
    const video = button.closest('.about-studio-video')?.querySelector('video');
    if (!video) return;
    if (video.paused) {
      video.play();
      button.textContent = '❚❚';
    } else {
      video.pause();
      button.textContent = '▶';
    }
  });
});

const heroPanelVideo = document.querySelector('.hero-side-panel-video');
if (heroPanelVideo) {
  heroPanelVideo.autoplay = true;
  heroPanelVideo.muted = true;
  heroPanelVideo.play().catch(() => {});
}

document.querySelectorAll('.service-accordion-header').forEach((header) => {
  header.addEventListener('click', () => {
    const item = header.closest('.service-accordion-item');
    const isOpen = item.classList.contains('is-open');

    document.querySelectorAll('.service-accordion-item').forEach((otherItem) => {
      otherItem.classList.remove('is-open');
      otherItem.querySelector('.service-accordion-header').setAttribute('aria-expanded', 'false');
      otherItem.querySelector('.accordion-icon').textContent = '+';
    });

    if (!isOpen) {
      item.classList.add('is-open');
      header.setAttribute('aria-expanded', 'true');
      item.querySelector('.accordion-icon').textContent = '−';
    }
  });
});

const featuredProject = document.querySelector('.featured-project');

if (featuredProject) {
  const slides = [...featuredProject.querySelectorAll('.featured-project-slide')];
  const index = featuredProject.querySelector('.featured-index');
  const previous = featuredProject.querySelector('.featured-project-prev');
  const next = featuredProject.querySelector('.featured-project-next');
  let activeSlide = 0;
  let timer;

  const showSlide = (nextIndex) => {
    activeSlide = (nextIndex + slides.length) % slides.length;
    slides.forEach((slide, slideIndex) => slide.classList.toggle('is-active', slideIndex === activeSlide));
    if (index) index.textContent = `${String(activeSlide + 1).padStart(2, '0')}/${String(slides.length).padStart(2, '0')}`;
  };

  const restartTimer = () => {
    window.clearInterval(timer);
    timer = window.setInterval(() => showSlide(activeSlide + 1), 5000);
  };

  previous?.addEventListener('click', () => { showSlide(activeSlide - 1); restartTimer(); });
  next?.addEventListener('click', () => { showSlide(activeSlide + 1); restartTimer(); });
  featuredProject.addEventListener('mouseenter', () => window.clearInterval(timer));
  featuredProject.addEventListener('mouseleave', restartTimer);
  restartTimer();
}

// CMS preview editing mode. This runs inside the previewed page itself so it
// also works when the admin shell and page are served from different origins.
const cmsPreview = new URLSearchParams(window.location.search).get('cms') === '1';
const isLegalPage = document.body.classList.contains('contact-page');
const loadPublishedLegalPage = async () => {
  if (!isLegalPage || cmsPreview) return;
  try {
    const rows = await window.projectskevvDb.from('legal_pages').select('content_html,status', 'id=eq.global&status=eq.published');
    const html = rows[0]?.content_html;
    if (!html) return;
    const template = document.createElement('template');
    template.innerHTML = html;
    const main = template.content.querySelector('main');
    const footer = template.content.querySelector('footer');
    if (main) document.querySelector('body > main')?.replaceWith(main);
    if (footer) document.querySelector('body > footer')?.replaceWith(footer);
  } catch (error) { console.error(error); }
};
loadPublishedLegalPage();

if (cmsPreview) {
  const isCmsServiceDetail = document.body.classList.contains('service-detail-page');
  const isCmsJournalDetail = document.body.classList.contains('journal-article-page');
  const isCmsProjectDetail = document.body.classList.contains('project-detail-page') && !isCmsServiceDetail;
  const postCmsProjectChange = (payload) => {
    if (isCmsProjectDetail && window.parent !== window) window.parent.postMessage({ source: 'projectskevv-cms-project', ...payload }, '*');
  };
  const postCmsServiceChange = (payload) => {
    if (isCmsServiceDetail && window.parent !== window) window.parent.postMessage({ source: 'projectskevv-cms-service', ...payload }, '*');
  };
  const postCmsJournalChange = (payload) => {
    if (isCmsJournalDetail && window.parent !== window) window.parent.postMessage({ source: 'projectskevv-cms-journal', ...payload }, '*');
  };
  const postCmsHomeChange = (payload) => {
    if (isHomepage && window.parent !== window) window.parent.postMessage({ source: 'projectskevv-cms-home', ...payload }, '*');
  };
  const postCmsLegalChange = () => {
    if (!isLegalPage || window.parent === window) return;
    const main = document.querySelector('body > main');
    const footer = document.querySelector('body > footer');
    const clean = (element) => {
      if (!element) return '';
      const clone = element.cloneNode(true);
      clone.querySelectorAll('[contenteditable], [data-editor-label], .cms-editor-target, .cms-editor-selected').forEach((node) => {
        node.removeAttribute('contenteditable');
        node.removeAttribute('data-editor-label');
        node.classList.remove('cms-editor-target', 'cms-editor-selected');
      });
      return clone.outerHTML;
    };
    window.parent.postMessage({ source: 'projectskevv-cms-legal', type: 'html-change', html: `${clean(main)}${clean(footer)}` }, '*');
  };
  if (isCmsJournalDetail) {
    const journalEditorMediaStyle = document.createElement('style');
    journalEditorMediaStyle.textContent = '.journal-article-copy img, .journal-article-copy video { display:block; height:auto; max-width:100%; } .journal-article-copy figure { margin: 18px 0; max-width:100%; }';
    document.head.appendChild(journalEditorMediaStyle);
  }
  const applyCmsProjectDraft = (project) => {
    if (!isCmsProjectDetail || !project) return;
    const title = document.querySelector('.project-detail-title-wrap h1');
    const description = document.querySelector('.project-detail-description');
    const website = document.querySelector('.project-detail-button-primary');
    const summary = document.querySelector('.project-summary');
    const overviewMedia = document.querySelector('.project-overview-media img');
    const challengeImages = document.querySelectorAll('.project-challenge-images img');
    const achievementsMedia = document.querySelector('.project-achievements-media img');
    const meta = [...document.querySelectorAll('.project-detail-meta dd')];
    if (title) title.textContent = (project.title || 'Untitled project').toUpperCase();
    if (description) description.textContent = project.description || 'Add a project description.';
    if (website) website.href = project.website || '#';
    if (summary) summary.textContent = project.text || 'Add a project overview.';
    if (overviewMedia) {
      overviewMedia.src = project.overviewImage || '';
      overviewMedia.closest('figure').hidden = !project.overviewImage;
    }
    const insightList = document.querySelector('.project-insight-list');
    if (insightList && Array.isArray(project.keyInsights)) {
      insightList.replaceChildren(...project.keyInsights.map((insight) => {
        const row = document.createElement('div'); row.className = 'project-insight-item';
        const subtitle = document.createElement('p'); subtitle.className = 'project-insight-title'; subtitle.textContent = insight.subtitle || '';
        const copy = document.createElement('p'); copy.className = 'project-insight-copy'; copy.textContent = insight.text || '';
        row.append(subtitle, copy); return row;
      }));
    }
    const challenge = project.designChallenge && typeof project.designChallenge === 'object' ? project.designChallenge : {};
    const challengeTitle = document.querySelector('#project-challenge-title');
    const challengePrompt = document.querySelector('.project-challenge-prompt');
    const challengeQuestions = document.querySelector('.project-challenge-questions');
    if (challengeTitle) {
      const [firstWord, ...remainingWords] = String(challenge.title || 'Design Challenge').split(' ');
      challengeTitle.replaceChildren(document.createTextNode(firstWord));
      if (remainingWords.length) challengeTitle.append(document.createElement('br'), document.createTextNode(remainingWords.join(' ')));
    }
    if (challengePrompt) challengePrompt.textContent = challenge.prompt || '';
    if (challengeQuestions && Array.isArray(challenge.questions)) challengeQuestions.replaceChildren(...challenge.questions.map((question) => {
      const item = document.createElement('li'); item.textContent = question || ''; return item;
    }));
    challengeImages.forEach((image, index) => {
      image.src = challenge.images?.[index] || '';
      image.closest('figure').hidden = !challenge.images?.[index];
    });
    const achievements = project.notableAchievements && typeof project.notableAchievements === 'object' ? project.notableAchievements : {};
    const achievementsTitle = document.querySelector('#project-achievements-title');
    const achievementRows = document.querySelector('.project-achievement-rows');
    if (achievementsTitle) {
      const [firstWord, ...remainingWords] = String(achievements.title || 'Notable Achievements').split(' ');
      achievementsTitle.replaceChildren(document.createTextNode(firstWord));
      if (remainingWords.length) achievementsTitle.append(document.createElement('br'), document.createTextNode(remainingWords.join(' ')));
    }
    if (achievementRows && Array.isArray(achievements.rows)) achievementRows.replaceChildren(...achievements.rows.map((achievement) => {
      const row = document.createElement('div'); row.className = 'project-achievement-row';
      const subtitle = document.createElement('p'); subtitle.className = 'project-achievement-name'; subtitle.textContent = achievement.subtitle || '';
      const copy = document.createElement('p'); copy.textContent = achievement.text || '';
      row.append(subtitle, copy); return row;
    }));
    if (achievementsMedia) {
      achievementsMedia.src = achievements.image || '';
      achievementsMedia.closest('figure').hidden = !achievements.image;
    }
    if (meta[0]) meta[0].textContent = project.duration || 'Add duration';
    if (meta[1]) meta[1].textContent = project.client || 'Add client';
    const setProjectMedia = (container, source, alt) => {
      if (!container) return;
      const videoSource = /\.(mp4|webm|ogg|mov)(?:[?#].*)?$/i.test(String(source || '').trim());
      let media = container.querySelector('img, video');
      if (media && ((videoSource && media.tagName.toLowerCase() !== 'video') || (!videoSource && media.tagName.toLowerCase() !== 'img'))) { media.remove(); media = null; }
      if (!media) { media = document.createElement(videoSource ? 'video' : 'img'); container.appendChild(media); }
      media.src = source || '';
      media.alt = alt || '';
      media.classList.add('cms-editor-target');
      media.dataset.editorLabel = videoSource ? 'Video' : 'Image';
      if (videoSource) { media.controls = true; media.muted = true; media.playsInline = true; media.load(); }
    };
    setProjectMedia(document.querySelector('.project-detail-lead-image'), project.image, project.title);
    const gallery = document.querySelector('.image-gallery');
    if (gallery) {
      gallery.innerHTML = '';
      const columns = [document.createElement('div'), document.createElement('div')];
      columns.forEach((column) => { column.className = 'gallery-column'; gallery.appendChild(column); });
      (project.gallery || []).forEach((source, index) => {
        const figure = document.createElement('figure');
        figure.className = `gallery-item ${index === 0 ? 'gallery-item-large' : 'gallery-item-medium'}`;
        setProjectMedia(figure, source, `${project.title || 'Project'} gallery media ${index + 1}`);
        columns[index % 2].appendChild(figure);
      });
    }
  };
  const applyCmsServiceDraft = (service) => {
    if (!isCmsServiceDetail || !service) return;
    const setText = (selector, value) => { const element = document.querySelector(selector); if (element) element.textContent = value || ''; };
    setText('#service-title', (service.title || 'Untitled service').toUpperCase());
    setText('.project-detail-description', service.description);
    setText('.project-detail-meta dd:nth-of-type(1)', service.scope);
    setText('.project-detail-meta dd:nth-of-type(2)', service.timeline);
    setText('#service-showcase-title', service.applicationTitle);
    setText('.service-showcase-intro > p', service.applicationDescription);
    ['detail1', 'detail2', 'detail3'].forEach((key, index) => { setText(`.service-showcase-detail:nth-of-type(${index + 1}) h3`, service[`${key}Title`]); setText(`.service-showcase-detail:nth-of-type(${index + 1}) p`, service[`${key}Description`]); });
    setText('.service-showcase-feature h3', service.featureTitle);
    setText('.service-showcase-feature p', service.featureText);
    const hero = document.querySelector('.project-detail-lead-image img'); if (hero) hero.src = service.image || '';
    [...document.querySelectorAll('.service-showcase-visuals img')].forEach((image, index) => { if (service.applicationVisuals?.[index]) image.src = service.applicationVisuals[index]; });
    [service.detail1Image, service.detail2Image, service.detail3Image].forEach((source, index) => { const image = document.querySelectorAll('.service-showcase-detail figure img')[index]; if (image && source) image.src = source; });
    const feature = document.querySelector('.service-showcase-feature figure img'); if (feature) feature.src = service.featureImage || '';
    const website = document.querySelector('.service-website-card img'); if (website) website.src = service.websiteImage || '';
  };
  const applyCmsJournalDraft = (journal) => {
    if (!isCmsJournalDetail || !journal) return;
    const setText = (selector, value) => { const element = document.querySelector(selector); if (element) element.textContent = value || ''; };
    setText('.journal-article-hero h1', (journal.title || 'Untitled journal').toUpperCase());
    setText('.journal-article-hero p', journal.description);
    setText('.journal-article-read-time', `${journal.minutesRead || '0'} MIN READ`);
    setText('.journal-article-meta span:first-child strong', journal.tag);
    setText('.journal-author strong', journal.authorName);
    setText('.journal-author span', journal.authorRole);
    const image = document.querySelector('.journal-article-feature figure img'); if (image) image.src = journal.image || '';
    const authorImage = document.querySelector('.journal-author img'); if (authorImage) authorImage.src = journal.authorImage || '';
    const copy = document.querySelector('.journal-article-copy'); if (copy) copy.innerHTML = journal.content || '';
  };
  window.addEventListener('message', (event) => {
    if (event.data?.source === 'projectskevv-cms-project' && event.data.type === 'draft-sync') applyCmsProjectDraft(event.data.project);
    if (event.data?.source === 'projectskevv-cms-service' && event.data.type === 'draft-sync') applyCmsServiceDraft(event.data.service);
    if (event.data?.source === 'projectskevv-cms-journal' && event.data.type === 'draft-sync') applyCmsJournalDraft(event.data.journal);
  });
  const cmsEditableSelector = [
    'header', 'main > section', 'main > section > *', 'footer', 'footer > *',
    'section', 'article', 'aside', 'figure', 'form',
    'h1', 'h2', 'h3', 'h4', 'p', 'a', 'button', 'img', '.menu-grid-thumbs i[data-home-media-key]',
    '[class*="card"]', '[class*="item"]', '[class*="tile"]', '[class*="panel"]', '[class*="container"]'
  ].join(', ');
  const cmsEditorStyle = document.createElement('style');
  cmsEditorStyle.textContent = `
    .cms-editor-target { cursor: text !important; }
    .cms-editor-target:hover { outline: 1px dashed rgba(8, 126, 245, .9) !important; outline-offset: 4px !important; }
    .cms-editor-target.cms-editor-selected { outline: 2px solid #087ef5 !important; outline-offset: 4px !important; z-index: 21 !important; }
    .cms-editor-target[contenteditable="true"]:focus { outline: 2px solid #f59e0b !important; outline-offset: 4px !important; }
    .cms-editor-badge { background: #087ef5; border-radius: 3px; color: #fff; font: 500 10px/1 Inter, Arial, sans-serif; padding: 4px 6px; pointer-events: none; position: fixed; white-space: nowrap; z-index: 2147483647; }
    .cms-media-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; padding: 13px; position: fixed; right: 18px; max-width: calc(100vw - 32px); width: 285px; z-index: 2147483646; }
    .cms-media-editor.is-drop-ready { border: 2px dashed #087ef5; background: #f2f8ff; }
    .cms-media-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-media-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-media-editor-name { color: #777; font-size: 11px; margin: 10px 0; }
    .cms-media-file { background: #087ef5; border-radius: 5px; color: #fff; cursor: pointer; display: block; font-size: 11px; padding: 9px 10px; text-align: center; }
    .cms-media-file input { display: none; }
    .cms-media-url-row { display: flex; gap: 6px; margin-top: 8px; }
    .cms-media-url-row input { border: 1px solid #ddd; border-radius: 4px; min-width: 0; padding: 7px; width: 100%; }
    .cms-media-url-row button { background: #222; border: 0; border-radius: 4px; color: #fff; cursor: pointer; padding: 0 9px; }
    .cms-media-editor small { color: #999; display: block; font-size: 10px; margin-top: 10px; }
    .cms-project-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; padding: 13px; position: fixed; right: 18px; width: 285px; z-index: 2147483645; }
    .cms-project-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-project-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-project-editor p { color: #777; font-size: 11px; margin: 10px 0; }
    .cms-project-count { align-items: center; display: flex; gap: 8px; }
    .cms-project-count input { accent-color: #087ef5; flex: 1; }
    .cms-project-count output { font-weight: 600; min-width: 22px; text-align: right; }
    .cms-project-editor small { color: #999; display: block; font-size: 10px; margin-top: 10px; }
    .cms-service-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; padding: 13px; position: fixed; right: 18px; width: 285px; z-index: 2147483645; }
    .cms-service-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-service-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-service-editor p { color: #777; font-size: 11px; margin: 10px 0; }
    .cms-service-count { align-items: center; display: flex; gap: 8px; }
    .cms-service-count input { accent-color: #087ef5; flex: 1; }
    .cms-service-count output { font-weight: 600; min-width: 22px; text-align: right; }
    .cms-service-editor small { color: #999; display: block; font-size: 10px; margin-top: 10px; }
    .cms-journal-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; padding: 13px; position: fixed; right: 18px; width: 285px; z-index: 2147483645; }
    .cms-journal-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-journal-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-journal-editor p { color: #777; font-size: 11px; margin: 10px 0; }
    .cms-journal-count { align-items: center; display: flex; gap: 8px; }
    .cms-journal-count input { accent-color: #087ef5; flex: 1; }
    .cms-journal-count output { font-weight: 600; min-width: 22px; text-align: right; }
    .cms-journal-editor small { color: #999; display: block; font-size: 10px; margin-top: 10px; }
    .cms-accordion-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; max-height: min(620px, calc(100vh - 36px)); overflow: auto; padding: 13px; position: fixed; right: 18px; width: 330px; z-index: 2147483644; }
    .cms-accordion-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-accordion-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-accordion-editor > p { color: #777; font-size: 11px; margin: 10px 0; }
    .cms-accordion-add { background: #087ef5; border: 0; border-radius: 4px; color: #fff; cursor: pointer; font-size: 11px; margin-bottom: 10px; padding: 8px 10px; width: 100%; }
    .cms-accordion-editor-list { display: grid; gap: 6px; list-style: none; margin: 0; padding: 0; }
    .cms-accordion-row { background: #f6f6f6; border: 1px solid #e2e2e2; border-radius: 5px; cursor: grab; padding: 7px; }
    .cms-accordion-row.is-dragging { border-color: #087ef5; opacity: .55; }
    .cms-accordion-row-top { align-items: center; display: flex; gap: 6px; }
    .cms-accordion-row-number { color: #087ef5; font-size: 10px; font-weight: 600; min-width: 18px; }
    .cms-accordion-row input { background: #fff; border: 1px solid #ddd; border-radius: 3px; min-width: 0; padding: 5px; width: 100%; }
    .cms-accordion-row-description { margin: 5px 0 0 24px; width: calc(100% - 24px) !important; }
    .cms-accordion-row-actions { display: flex; gap: 4px; margin: 6px 0 0 24px; }
    .cms-accordion-row-actions button { background: #fff; border: 1px solid #ddd; border-radius: 3px; color: #555; cursor: pointer; font-size: 10px; padding: 4px 7px; }
    .cms-accordion-editor small { color: #999; display: block; font-size: 10px; margin-top: 10px; }
    .cms-pricing-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; max-height: min(620px, calc(100vh - 36px)); overflow: auto; padding: 13px; position: fixed; right: 18px; width: 330px; z-index: 2147483643; }
    .cms-pricing-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-pricing-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-pricing-editor > p { color: #777; font-size: 11px; margin: 10px 0; }
    .cms-pricing-editor select { background: #fff; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 10px; padding: 7px; width: 100%; }
    .cms-pricing-feature-list { display: grid; gap: 6px; }
    .cms-pricing-feature-row { align-items: center; display: flex; gap: 5px; }
    .cms-pricing-feature-row input { border: 1px solid #ddd; border-radius: 4px; min-width: 0; padding: 7px; width: 100%; }
    .cms-pricing-feature-row button { background: #fff; border: 1px solid #ddd; border-radius: 4px; color: #777; cursor: pointer; padding: 6px 8px; }
    .cms-pricing-add { background: #087ef5; border: 0; border-radius: 4px; color: #fff; cursor: pointer; font-size: 11px; margin-top: 10px; padding: 8px 10px; width: 100%; }
    .cms-pricing-add-card { background: #222; border: 0; border-radius: 4px; color: #fff; cursor: pointer; font-size: 11px; margin-top: 6px; padding: 8px 10px; width: 100%; }
    .cms-pricing-remove-card { background: #fff; border: 1px solid #d9d9d9; border-radius: 4px; color: #777; cursor: pointer; font-size: 11px; margin-top: 6px; padding: 8px 10px; width: 100%; }
    .cms-pricing-editor small { color: #999; display: block; font-size: 10px; margin-top: 10px; }
    .cms-home-settings-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; max-height: min(620px, calc(100vh - 36px)); overflow: auto; padding: 13px; position: fixed; right: 18px; width: 330px; z-index: 2147483642; }
    .cms-home-settings-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-home-settings-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-home-settings-editor > p { color: #777; font-size: 11px; margin: 10px 0; }
    .cms-home-settings-editor label { color: #555; display: block; font-size: 11px; margin: 9px 0 4px; }
    .cms-home-settings-editor input { background: #fff; border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box; padding: 7px; width: 100%; }
    .cms-home-social-row { display: grid; gap: 5px; grid-template-columns: 62px 1fr; margin-bottom: 6px; }
    .cms-home-settings-apply { background: #087ef5; border: 0; border-radius: 4px; color: #fff; cursor: pointer; font-size: 11px; margin-top: 8px; padding: 8px 10px; width: 100%; }
    .cms-home-settings-editor small { color: #999; display: block; font-size: 10px; margin-top: 10px; }
    .cms-link-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; padding: 13px; position: fixed; right: 18px; width: 285px; z-index: 2147483646; }
    .cms-link-editor label { color: #555; display: block; font-size: 11px; }
    .cms-link-editor input { border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box; display: block; margin-top: 5px; padding: 8px; width: 100%; }
    .cms-link-editor button { background: #087ef5; border: 0; border-radius: 4px; color: #fff; cursor: pointer; margin-top: 8px; padding: 8px 10px; width: 100%; }
    .cms-featured-project-editor, .cms-mission-cards-editor { background: #fff; border: 1px solid #d9d9d9; border-radius: 8px; bottom: 18px; box-shadow: 0 12px 35px rgba(0,0,0,.18); color: #222; font: 13px/1.35 Inter, Arial, sans-serif; left: 18px; max-height: calc(100vh - 36px); max-width: calc(100vw - 36px); overflow: auto; padding: 14px; position: fixed; width: 330px; z-index: 2147483646; }
    .cms-featured-project-editor-header, .cms-mission-cards-editor-header { align-items: center; display: flex; justify-content: space-between; }
    .cms-featured-project-editor-header button { background: none; border: 0; color: #777; cursor: pointer; font-size: 20px; line-height: 1; padding: 0; }
    .cms-featured-project-editor > p, .cms-mission-cards-editor > p { color: #777; font-size: 11px; margin: 7px 0 14px; }
    .cms-featured-project-slide-row { border-top: 1px solid #eee; display: grid; gap: 7px; padding: 10px 0; }
    .cms-featured-project-slide-row > strong { color: #777; font-size: 10px; }
    .cms-featured-project-slide-row label { color: #555; display: grid; font-size: 11px; gap: 4px; }
    .cms-featured-project-slide-row input, .cms-featured-project-slide-row textarea { border: 1px solid #ddd; border-radius: 4px; box-sizing: border-box; font: 12px/1.4 Inter, Arial, sans-serif; padding: 7px; resize: vertical; width: 100%; }
    .cms-home-media-actions { display: flex; gap: 7px; margin: 10px 0 4px; }
    .cms-home-media-actions button, .cms-mission-media-button { background: #f3f5f8; border: 1px solid #d9dfe8; border-radius: 4px; color: #333; cursor: pointer; font: 11px Inter, Arial, sans-serif; padding: 8px; }
    .cms-home-media-actions button { flex: 1; }
    .cms-mission-media-button { justify-self: start; }
    .cms-featured-project-save { background: #087ef5; border: 0; border-radius: 4px; color: #fff; cursor: pointer; margin-top: 4px; padding: 9px 10px; width: 100%; }
    .cms-featured-project-editor small, .cms-mission-cards-editor small { color: #999; display: block; font-size: 10px; margin-top: 8px; }
  `;
  document.head.appendChild(cmsEditorStyle);

  const cmsEditorLabel = (element) => {
    const tagName = element.tagName.toLowerCase();
    if (tagName === 'img') return 'Image';
    if (tagName === 'a') return 'Link';
    if (tagName === 'button') return 'Button';
    if (tagName === 'section') return 'Section';
    if (tagName === 'footer') return 'Footer';
    if (tagName === 'header') return 'Header';
    if (tagName === 'figure' || /card|item|tile|panel/i.test(String(element.className))) return 'Card';
    if (/container/i.test(String(element.className))) return 'Component';
    return 'Text';
  };

  document.querySelectorAll(cmsEditableSelector).forEach((element) => {
    if (element.closest('script, style')) return;
    element.classList.add('cms-editor-target');
    element.dataset.editorLabel = cmsEditorLabel(element);
  });
  document.querySelectorAll('.hero-side-panel-poster, .hero-side-panel-video').forEach((element) => {
    element.classList.add('cms-editor-target');
    element.dataset.editorLabel = element.matches('video') ? 'Side panel video' : 'Side panel image';
  });

  const cmsLockedMedia = (element) => isHomepage ? isHomepageLockedMedia(element) : isLegalPage ? false : Boolean(element.closest('.hero-side-panel, .mission-scroll, .footer-services, [class*="projects"], [class*="services"], [class*="journal"], a[href*="projects"], a[href*="services"], a[href*="journal"]'));
  const cmsLockedContent = (element) => isHomepage ? Boolean(element.closest('#projects, #services, #journal, .home-project-showcase, .project-detail-page, .projects-page, .service-detail-page, .services-page, .journal-page, .journal-article-page, .footer-services')) : isLegalPage ? false : Boolean(element.closest('#projects, #services, #journal, .featured-project, .footer-services, [class*="projects"], [class*="services"], [class*="journal"], a[href*="projects"], a[href*="services"], a[href*="journal"]'));
  const cmsTextSelector = 'h1, h2, h3, h4, h5, h6, p, span, a, button, li, label, summary, dd';
  const cmsMediaEditor = document.createElement('aside');
  cmsMediaEditor.className = 'cms-media-editor';
  cmsMediaEditor.hidden = true;
  cmsMediaEditor.innerHTML = `
    <div class="cms-media-editor-header">
      <strong>Change media</strong>
      <button type="button" data-cms-media-close aria-label="Close media editor">×</button>
    </div>
    <p class="cms-media-editor-name" data-cms-media-name></p>
    <label class="cms-media-file">Choose or drop an image or video<input type="file" accept="image/*,video/mp4,video/webm" data-cms-media-file /></label>
    <div class="cms-media-url-row"><input type="url" placeholder="Paste media URL" data-cms-media-url /><button type="button" data-cms-media-apply>Apply</button></div>
    <small data-cms-media-status>Paste a URL, then use Publish in the CMS bar to save it.</small>
  `;
  document.body.appendChild(cmsMediaEditor);

  const cmsHomeSettingsEditor = document.createElement('aside');
  cmsHomeSettingsEditor.className = 'cms-home-settings-editor';
  cmsHomeSettingsEditor.hidden = true;
  cmsHomeSettingsEditor.innerHTML = `
    <div class="cms-home-settings-editor-header"><strong>Home brand settings</strong><button type="button" data-cms-home-settings-close aria-label="Close settings">×</button></div>
    <p>Update the shared navbar logo and footer social links.</p>
    <label for="cms-home-logo">Navbar logo</label>
    <input id="cms-home-logo" type="text" data-cms-home-logo />
    <label>Footer social links</label>
    <div data-cms-home-social-list></div>
    <button class="cms-home-settings-apply" type="button" data-cms-home-settings-apply>Apply changes</button>
    <small>Use Publish in the CMS bar to save these settings.</small>
  `;
  document.body.appendChild(cmsHomeSettingsEditor);
  const cmsHomeLogo = cmsHomeSettingsEditor.querySelector('[data-cms-home-logo]');
  const cmsHomeSocialList = cmsHomeSettingsEditor.querySelector('[data-cms-home-social-list]');
  const cmsHomeSettingsClose = cmsHomeSettingsEditor.querySelector('[data-cms-home-settings-close]');
  const cmsHomeSettingsApply = cmsHomeSettingsEditor.querySelector('[data-cms-home-settings-apply]');
  const closeCmsHomeSettingsEditor = () => { cmsHomeSettingsEditor.hidden = true; };
  const openCmsHomeSettingsEditor = () => {
    if (!isHomepage) return;
    cmsHomeLogo.value = (document.querySelector('.brand-mark')?.getAttribute('aria-label') || 'Projectskevv home').replace(/ home$/i, '') || 'Projectskevv';
    cmsHomeSocialList.innerHTML = '';
    const links = [...document.querySelectorAll('.footer-socials a')];
    (links.length ? links : [{ textContent: 'Be', href: '#contact' }, { textContent: '◉', href: '#contact' }, { textContent: '𝕏', href: '#contact' }, { textContent: 'in', href: '#contact' }]).forEach((link) => {
      const row = document.createElement('div');
      row.className = 'cms-home-social-row';
      row.innerHTML = `<input type="text" aria-label="Social label" value="${String(link.textContent || '').replace(/"/g, '&quot;')}" /><input type="url" aria-label="Social URL" value="${String(link.getAttribute?.('href') || link.href || '').replace(/"/g, '&quot;')}" />`;
      cmsHomeSocialList.appendChild(row);
    });
    cmsHomeSettingsEditor.hidden = false;
  };
  cmsHomeSettingsApply.addEventListener('click', () => {
    const socialLinks = [...cmsHomeSocialList.querySelectorAll('.cms-home-social-row')].map((row) => {
      const inputs = row.querySelectorAll('input');
      return { label: inputs[0].value.trim(), url: inputs[1].value.trim() || '#contact' };
    }).filter((item) => item.label);
    const settings = { logo_text: cmsHomeLogo.value.trim() || 'Projectskevv', social_links: socialLinks };
    applyHomepageSettings(settings);
    postCmsHomeChange({ type: 'settings-change', settings });
    closeCmsHomeSettingsEditor();
  });
  cmsHomeSettingsClose.addEventListener('click', closeCmsHomeSettingsEditor);

  let cmsActiveMedia = null;
  let cmsActiveObjectUrl = null;
  let cmsMediaEditorOpen = false;
  let cmsHoveredTarget = null;
  const cmsMediaName = cmsMediaEditor.querySelector('[data-cms-media-name]');
  const cmsMediaFile = cmsMediaEditor.querySelector('[data-cms-media-file]');
  const cmsMediaUrl = cmsMediaEditor.querySelector('[data-cms-media-url]');
  const cmsMediaApply = cmsMediaEditor.querySelector('[data-cms-media-apply]');
  const cmsMediaClose = cmsMediaEditor.querySelector('[data-cms-media-close]');
  const cmsMediaStatus = cmsMediaEditor.querySelector('[data-cms-media-status]');
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data?.source !== 'projectskevv-cms-home-admin' || event.data.type !== 'media-saved') return;
    cmsMediaStatus.textContent = event.data.ok ? 'Saved and published on Home.' : `Upload succeeded, but the Supabase save failed: ${event.data.message || 'unknown error'}`;
  });
  const cmsLinkEditor = document.createElement('aside');
  cmsLinkEditor.className = 'cms-link-editor';
  cmsLinkEditor.hidden = true;
  cmsLinkEditor.innerHTML = '<label>Link destination<input type="url" data-cms-link-url placeholder="https://example.com" /></label><button type="button" data-cms-link-save>Save link</button>';
  document.body.appendChild(cmsLinkEditor);
  const cmsLinkUrl = cmsLinkEditor.querySelector('[data-cms-link-url]');
  let cmsActiveLink = null;
  cmsLinkEditor.querySelector('[data-cms-link-save]').addEventListener('click', () => {
    if (!cmsActiveLink) return;
    cmsActiveLink.setAttribute('href', safeHomepageHref(cmsLinkUrl.value));
    const key = cmsActiveLink.dataset.homeContentKey;
    if (key) postCmsHomeChange({ type: 'content-change', key, text: cmsActiveLink.textContent.trim(), href: cmsActiveLink.getAttribute('href') });
    cmsLinkEditor.hidden = true;
  });
  const cmsFeaturedProjectEditor = document.createElement('aside');
  cmsFeaturedProjectEditor.className = 'cms-featured-project-editor';
  cmsFeaturedProjectEditor.hidden = true;
  cmsFeaturedProjectEditor.innerHTML = '<div class="cms-featured-project-editor-header"><strong>Hero side panel</strong><button type="button" data-cms-featured-close aria-label="Close featured cards editor">×</button></div><p>Change the panel image and film, then edit its rotating card copy.</p><div class="cms-home-media-actions"><button type="button" data-cms-side-poster>Edit panel image</button><button type="button" data-cms-side-video>Edit panel video</button></div><div data-cms-featured-slides></div><button class="cms-featured-project-save" type="button" data-cms-featured-save>Save card text</button><small>Media saves immediately. Choose Publish to keep text changes on Home.</small>';
  document.body.appendChild(cmsFeaturedProjectEditor);
  const cmsFeaturedSlides = cmsFeaturedProjectEditor.querySelector('[data-cms-featured-slides]');
  const cmsFeaturedClose = cmsFeaturedProjectEditor.querySelector('[data-cms-featured-close]');
  const cmsFeaturedSave = cmsFeaturedProjectEditor.querySelector('[data-cms-featured-save]');
  const cmsFeaturedPoster = cmsFeaturedProjectEditor.querySelector('[data-cms-side-poster]');
  const cmsFeaturedVideo = cmsFeaturedProjectEditor.querySelector('[data-cms-side-video]');
  const closeCmsFeaturedProjectEditor = () => { cmsFeaturedProjectEditor.hidden = true; };
  const openCmsFeaturedProjectEditor = () => {
    const slides = [...document.querySelectorAll('.featured-project-slide')];
    assignHomepageContentKeys();
    cmsFeaturedSlides.replaceChildren();
    slides.forEach((slide, index) => {
      const title = slide.querySelector('h3');
      const description = slide.querySelector('p:not(.featured-index)');
      const row = document.createElement('div');
      row.className = 'cms-featured-project-slide-row';
      row.innerHTML = `<strong>Card ${index + 1}</strong><label>Title<input type="text" data-featured-title /></label><label>Description<textarea rows="2" data-featured-description></textarea></label>`;
      row.querySelector('[data-featured-title]').value = title?.textContent.trim() || '';
      row.querySelector('[data-featured-description]').value = description?.textContent.trim() || '';
      cmsFeaturedSlides.appendChild(row);
    });
    cmsFeaturedProjectEditor.hidden = false;
    cmsMissionCardsEditor.hidden = true;
    cmsLinkEditor.hidden = true;
  };
  cmsFeaturedClose.addEventListener('click', closeCmsFeaturedProjectEditor);
  cmsFeaturedSave.addEventListener('click', () => {
    const slides = [...document.querySelectorAll('.featured-project-slide')];
    [...cmsFeaturedSlides.querySelectorAll('.cms-featured-project-slide-row')].forEach((row, index) => {
      const slide = slides[index];
      if (!slide) return;
      const title = slide.querySelector('h3');
      const description = slide.querySelector('p:not(.featured-index)');
      const titleValue = row.querySelector('[data-featured-title]').value.trim();
      const descriptionValue = row.querySelector('[data-featured-description]').value.trim();
      if (title) {
        title.textContent = titleValue;
        postCmsHomeChange({ type: 'content-change', key: title.dataset.homeContentKey, text: titleValue });
      }
      if (description) {
        description.textContent = descriptionValue;
        postCmsHomeChange({ type: 'content-change', key: description.dataset.homeContentKey, text: descriptionValue });
      }
    });
    closeCmsFeaturedProjectEditor();
  });
  const cmsMissionCardsEditor = document.createElement('aside');
  cmsMissionCardsEditor.className = 'cms-mission-cards-editor';
  cmsMissionCardsEditor.hidden = true;
  cmsMissionCardsEditor.innerHTML = '<div class="cms-featured-project-editor-header"><strong>Mission service cards</strong><button type="button" data-cms-mission-close aria-label="Close mission cards editor">×</button></div><p>Edit each card title and description.</p><div data-cms-mission-cards></div><button class="cms-featured-project-save" type="button" data-cms-mission-save>Save changes</button><small>Choose Publish in the CMS bar to keep these changes on Home.</small>';
  document.body.appendChild(cmsMissionCardsEditor);
  const cmsMissionCards = cmsMissionCardsEditor.querySelector('[data-cms-mission-cards]');
  const cmsMissionClose = cmsMissionCardsEditor.querySelector('[data-cms-mission-close]');
  const cmsMissionSave = cmsMissionCardsEditor.querySelector('[data-cms-mission-save]');
  const closeCmsMissionCardsEditor = () => { cmsMissionCardsEditor.hidden = true; };
  const openCmsMissionCardsEditor = () => {
    const cards = [...document.querySelectorAll('.mission-service-card')];
    assignHomepageContentKeys();
    cmsMissionCards.replaceChildren();
    cards.forEach((card, index) => {
      const title = card.querySelector('h3');
      const description = card.querySelector('p');
      const row = document.createElement('div');
      row.className = 'cms-featured-project-slide-row';
      row.innerHTML = `<strong>Card ${index + 1}</strong><label>Title<textarea rows="2" data-mission-title></textarea></label><label>Description<textarea rows="3" data-mission-description></textarea></label><button class="cms-mission-media-button" type="button" data-mission-media="${index}">Change card image or video</button>`;
      row.querySelector('[data-mission-title]').value = title?.innerText.trim() || '';
      row.querySelector('[data-mission-description]').value = description?.textContent.trim() || '';
      cmsMissionCards.appendChild(row);
    });
    cmsMissionCardsEditor.hidden = false;
    cmsFeaturedProjectEditor.hidden = true;
    cmsLinkEditor.hidden = true;
  };
  cmsMissionClose.addEventListener('click', closeCmsMissionCardsEditor);
  cmsMissionSave.addEventListener('click', () => {
    const cards = [...document.querySelectorAll('.mission-service-card')];
    [...cmsMissionCards.querySelectorAll('.cms-featured-project-slide-row')].forEach((row, index) => {
      const card = cards[index];
      if (!card) return;
      const title = card.querySelector('h3');
      const description = card.querySelector('p');
      const lines = row.querySelector('[data-mission-title]').value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const titleText = lines.join(' ');
      const descriptionText = row.querySelector('[data-mission-description]').value.trim();
      if (title) {
        title.replaceChildren(...lines.flatMap((line, lineIndex) => lineIndex ? [document.createElement('br'), document.createTextNode(line)] : [document.createTextNode(line)]));
        postCmsHomeChange({ type: 'content-change', key: title.dataset.homeContentKey, text: titleText, lines });
      }
      if (description) {
        description.textContent = descriptionText;
        postCmsHomeChange({ type: 'content-change', key: description.dataset.homeContentKey, text: descriptionText });
      }
    });
    closeCmsMissionCardsEditor();
  });
  const cmsMediaSource = (media) => {
    if (media.dataset.cmsMediaUrl) return media.dataset.cmsMediaUrl;
    const property = media.matches('.menu-grid-thumbs i') ? '--thumb' : media.matches('.swa-panel') ? '--swa-image' : '';
    if (!property) return media.currentSrc || media.src || '';
    const value = media.style.getPropertyValue(property).trim();
    const match = value.match(/^url\(["']?(.*?)["']?\)$/i);
    return match?.[1] || '';
  };
  const uploadCmsHomeMedia = async (file) => {
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'video/mp4', 'video/webm']);
    if (!allowedTypes.has(file.type)) throw new Error('Choose a JPG, PNG, WebP, GIF, AVIF, MP4, or WebM file.');
    if (file.size > 100 * 1024 * 1024) throw new Error('Files must be 100 MB or smaller.');
    const extension = file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || (file.type.startsWith('video/') ? 'mp4' : 'jpg');
    const uniqueId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const objectPath = `home/${homepageMediaKey(cmsActiveMedia)}/${uniqueId}.${extension}`;
    const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
    const accessToken = window.parent !== window ? window.parent.projectskevvAdminAccessToken : '';
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/projectskevv-media/${encodedPath}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${accessToken || SUPABASE_PUBLISHABLE_KEY}`, 'Content-Type': file.type, 'x-upsert': 'false' },
      body: file
    });
    if (!response.ok) {
      const details = await response.text();
      if (/bucket.*not found|not found.*bucket/i.test(details)) throw new Error('The projectskevv-media bucket is missing. Run supabase/012_create_projectskevv_media_bucket.sql in Supabase first.');
      throw new Error(details || `Supabase Storage upload failed (${response.status}).`);
    }
    return `${SUPABASE_URL}/storage/v1/object/public/projectskevv-media/${encodedPath}`;
  };

  const openCmsMediaEditor = (media) => {
    if (cmsLockedMedia(media)) return;
    cmsActiveMedia = media;
    cmsMediaEditorOpen = true;
    cmsMediaEditor.hidden = false;
    cmsMediaName.textContent = `${media.tagName.toLowerCase() === 'video' ? 'Video' : 'Image'} selected`;
    cmsMediaFile.accept = media.matches('.hero-background-video, .hero-side-panel-video') ? 'video/mp4,video/webm' : media.matches('.hero-side-panel-poster') ? 'image/*' : 'image/*,video/mp4,video/webm';
    cmsMediaUrl.value = cmsMediaSource(media);
    cmsMediaStatus.textContent = isHomepage ? 'Upload to Supabase Storage or paste a media URL. Home media saves automatically.' : 'Paste a URL, then use Publish in the CMS bar to save it.';
    const bounds = media.getBoundingClientRect();
    const panelWidth = cmsMediaEditor.offsetWidth || 285;
    const panelHeight = cmsMediaEditor.offsetHeight || 180;
    const left = Math.min(Math.max(8, bounds.right + 12), window.innerWidth - panelWidth - 8);
    const top = Math.min(Math.max(8, bounds.top), window.innerHeight - panelHeight - 8);
    cmsMediaEditor.style.left = `${left}px`;
    cmsMediaEditor.style.top = `${top}px`;
    cmsMediaEditor.style.right = 'auto';
    cmsMediaEditor.style.bottom = 'auto';
    cmsEditorBadge.hidden = true;
    document.querySelectorAll('.cms-editor-selected').forEach((element) => element.classList.remove('cms-editor-selected'));
    media.classList.add('cms-editor-selected');
  };
  cmsFeaturedPoster.addEventListener('click', () => { cmsFeaturedProjectEditor.hidden = true; openCmsMediaEditor(document.querySelector('.hero-side-panel-poster')); });
  cmsFeaturedVideo.addEventListener('click', () => { cmsFeaturedProjectEditor.hidden = true; openCmsMediaEditor(document.querySelector('.hero-side-panel-video')); });
  cmsMissionCards.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-mission-media]');
    if (!button) return;
    const imageIndex = button.dataset.missionMedia;
    cmsMissionCardsEditor.hidden = true;
    openCmsMediaEditor(document.querySelector(`.mission-feature-image[data-mission-image="${imageIndex}"]`));
  });

  const applyCmsMedia = (source) => {
    if (!cmsActiveMedia || !source) return;
    const sourceIsVideo = /\.(mp4|webm|ogg|mov|m4v)(?:[?#].*)?$/i.test(source);
    if (cmsActiveMedia.matches('.hero-background-video, .hero-side-panel-video') && !sourceIsVideo) {
      cmsMediaStatus.textContent = 'Choose a video URL or upload a video for this hero slot.';
      return;
    }
    if (cmsActiveMedia.matches('.hero-side-panel-poster') && sourceIsVideo) {
      cmsMediaStatus.textContent = 'Choose an image URL or upload an image for the side panel poster.';
      return;
    }
    const homeMediaId = isHomepage && !cmsLockedMedia(cmsActiveMedia) ? homepageMediaKey(cmsActiveMedia) : '';
    if (homeMediaId && cmsActiveMedia.matches(homepageCustomMediaSelector)) {
      setCmsMediaSource(cmsActiveMedia, source);
      if (window.parent !== window) window.parent.postMessage({ source: 'projectskevv-cms-home', type: 'media-change', id: homeMediaId, value: source }, '*');
      cmsMediaStatus.textContent = 'Saving media to Supabase…';
      return;
    }
    if (cmsActiveObjectUrl) URL.revokeObjectURL(cmsActiveObjectUrl);
    cmsActiveObjectUrl = source;
    const mediaIsVideo = cmsActiveMedia.tagName.toLowerCase() === 'video';
    if (sourceIsVideo !== mediaIsVideo) {
      const replacement = document.createElement(sourceIsVideo ? 'video' : 'img');
      replacement.className = cmsActiveMedia.className;
      replacement.dataset.editorLabel = sourceIsVideo ? 'Video' : 'Image';
      if (homeMediaId) replacement.dataset.homeMediaKey = homeMediaId;
      if (cmsActiveMedia.dataset.missionImage) replacement.dataset.missionImage = cmsActiveMedia.dataset.missionImage;
      replacement.alt = cmsActiveMedia.alt || '';
      cmsActiveMedia.replaceWith(replacement);
      cmsActiveMedia = replacement;
    }
    if (homeMediaId) applyHomepageMedia(homeMediaId, source);
    cmsActiveMedia.src = source;
    if (sourceIsVideo) {
      cmsActiveMedia.controls = true;
      cmsActiveMedia.muted = true;
      cmsActiveMedia.playsInline = true;
      cmsActiveMedia.load();
    }
    if (isCmsProjectDetail) {
      const galleryImages = [...document.querySelectorAll('.image-gallery img, .image-gallery video')];
      const galleryIndex = galleryImages.indexOf(cmsActiveMedia);
      postCmsProjectChange(galleryIndex >= 0 ? { type: 'media-change', field: 'gallery', index: galleryIndex, value: source } : { type: 'media-change', field: 'image', value: source });
    }
    if (isCmsServiceDetail) postCmsServiceChange({ type: 'media-change', field: 'image', value: source });
    if (isCmsJournalDetail) postCmsJournalChange({ type: 'media-change', field: cmsActiveMedia?.closest('.journal-author') ? 'authorImage' : 'image', value: source });
    if (isLegalPage) postCmsLegalChange();
    if (homeMediaId && window.parent !== window) window.parent.postMessage({ source: 'projectskevv-cms-home', type: 'media-change', id: homeMediaId, value: source }, '*');
    cmsMediaStatus.textContent = homeMediaId ? 'Saving media to Supabase…' : cmsMediaStatus.textContent;
    cmsMediaEditor.hidden = !homeMediaId;
    cmsMediaEditorOpen = Boolean(homeMediaId);
  };

  cmsMediaFile.addEventListener('change', async () => {
    const file = cmsMediaFile.files?.[0];
    if (!file) return;
    if (isHomepage && cmsActiveMedia && !cmsLockedMedia(cmsActiveMedia)) {
      cmsMediaFile.disabled = true;
      cmsMediaStatus.textContent = 'Uploading to Supabase Storage...';
      try {
        const source = await uploadCmsHomeMedia(file);
        applyCmsMedia(source);
        cmsMediaStatus.textContent = 'Uploaded to Storage. Saving the media link...';
      } catch (error) {
        cmsMediaStatus.textContent = `Upload failed: ${error.message}`;
        console.error('Unable to upload Home media', error);
      } finally {
        cmsMediaFile.disabled = false;
        cmsMediaFile.value = '';
      }
      return;
    }
    applyCmsMedia(URL.createObjectURL(file));
  });
  ['dragenter', 'dragover'].forEach((type) => cmsMediaEditor.addEventListener(type, (event) => { event.preventDefault(); cmsMediaEditor.classList.add('is-drop-ready'); }));
  ['dragleave', 'drop'].forEach((type) => cmsMediaEditor.addEventListener(type, (event) => { event.preventDefault(); cmsMediaEditor.classList.remove('is-drop-ready'); }));
  cmsMediaEditor.addEventListener('drop', async (event) => {
    const requiresVideo = cmsActiveMedia?.matches('.hero-background-video, .hero-side-panel-video');
    const requiresImage = cmsActiveMedia?.matches('.hero-side-panel-poster');
    const file = [...(event.dataTransfer?.files || [])].find((item) => (requiresVideo ? item.type.startsWith('video/') : requiresImage ? item.type.startsWith('image/') : item.type.startsWith('image/') || item.type.startsWith('video/')) && (!requiresVideo || ['video/mp4', 'video/webm'].includes(item.type)));
    if (!file || !cmsActiveMedia || !isHomepage) return;
    cmsMediaFile.disabled = true;
    cmsMediaStatus.textContent = 'Uploading to Supabase Storage...';
    try { applyCmsMedia(await uploadCmsHomeMedia(file)); cmsMediaStatus.textContent = 'Uploaded to Storage. Saving the media link...'; }
    catch (error) { cmsMediaStatus.textContent = `Upload failed: ${error.message}`; }
    finally { cmsMediaFile.disabled = false; }
  });
  cmsMediaApply.addEventListener('click', () => applyCmsMedia(cmsMediaUrl.value.trim()));
  cmsMediaClose.addEventListener('click', () => {
    cmsMediaEditor.hidden = true;
    cmsMediaEditorOpen = false;
  });

  const cmsProjectSection = document.querySelector('#projects');
  const cmsProjectCards = [...document.querySelectorAll('#projects .project-card')];
  const cmsProjectEditor = document.createElement('aside');
  cmsProjectEditor.className = 'cms-project-editor';
  cmsProjectEditor.hidden = true;
  cmsProjectEditor.innerHTML = `
    <div class="cms-project-editor-header"><strong>Home projects</strong><button type="button" data-cms-project-close aria-label="Close project settings">×</button></div>
    <p>Choose how many project cards appear on Home. Available projects: <b data-cms-project-available></b></p>
    <label class="cms-project-count"><span>Display</span><input type="range" min="1" data-cms-project-range /><output data-cms-project-output></output></label>
    <small>This only changes the Home preview. Project records stay unchanged.</small>
  `;
  document.body.appendChild(cmsProjectEditor);

  let cmsProjectEditorOpen = false;
  const cmsProjectRange = cmsProjectEditor.querySelector('[data-cms-project-range]');
  const cmsProjectOutput = cmsProjectEditor.querySelector('[data-cms-project-output]');
  const cmsProjectAvailable = cmsProjectEditor.querySelector('[data-cms-project-available]');
  const cmsProjectClose = cmsProjectEditor.querySelector('[data-cms-project-close]');
  const openCmsProjectEditor = () => {
    if (!cmsProjectSection || !cmsProjectCards.length) return;
    cmsProjectEditorOpen = true;
    cmsProjectEditor.hidden = false;
    cmsMediaEditor.hidden = true;
    cmsMediaEditorOpen = false;
    cmsProjectRange.max = String(cmsProjectCards.length);
    if (!cmsProjectRange.value || Number(cmsProjectRange.value) > cmsProjectCards.length) cmsProjectRange.value = String(cmsProjectCards.length);
    cmsProjectAvailable.textContent = String(cmsProjectCards.length);
    cmsProjectOutput.value = cmsProjectRange.value;
    const bounds = cmsProjectSection.getBoundingClientRect();
    const panelWidth = cmsProjectEditor.offsetWidth || 285;
    const panelHeight = cmsProjectEditor.offsetHeight || 180;
    cmsProjectEditor.style.left = `${Math.min(Math.max(8, bounds.right - panelWidth), window.innerWidth - panelWidth - 8)}px`;
    cmsProjectEditor.style.top = `${Math.min(Math.max(8, bounds.top), window.innerHeight - panelHeight - 8)}px`;
    cmsProjectEditor.style.right = 'auto';
    cmsProjectEditor.style.bottom = 'auto';
  };
  const closeCmsProjectEditor = () => {
    cmsProjectEditor.hidden = true;
    cmsProjectEditorOpen = false;
  };
  cmsProjectRange.addEventListener('input', () => {
    const visibleCount = Math.min(Number(cmsProjectRange.value), cmsProjectCards.length);
    cmsProjectOutput.value = String(visibleCount);
    cmsProjectCards.forEach((card, index) => { card.style.display = index < visibleCount ? '' : 'none'; });
  });
  cmsProjectClose.addEventListener('click', closeCmsProjectEditor);

  const cmsServiceSection = document.querySelector('#services');
  const getCmsServiceItems = () => [...document.querySelectorAll('#services .service-item')];
  const cmsServiceEditor = document.createElement('aside');
  cmsServiceEditor.className = 'cms-service-editor';
  cmsServiceEditor.hidden = true;
  cmsServiceEditor.innerHTML = `
    <div class="cms-service-editor-header"><strong>Home services</strong><button type="button" data-cms-service-close aria-label="Close service settings">×</button></div>
    <p>Choose how many service items appear on Home. Available services: <b data-cms-service-available></b></p>
    <label class="cms-service-count"><span>Display</span><input type="range" min="1" data-cms-service-range /><output data-cms-service-output></output></label>
    <small>This only changes the Home preview. Service records stay unchanged.</small>
  `;
  document.body.appendChild(cmsServiceEditor);

  const cmsServiceRange = cmsServiceEditor.querySelector('[data-cms-service-range]');
  const cmsServiceOutput = cmsServiceEditor.querySelector('[data-cms-service-output]');
  const cmsServiceAvailable = cmsServiceEditor.querySelector('[data-cms-service-available]');
  const cmsServiceClose = cmsServiceEditor.querySelector('[data-cms-service-close]');
  const openCmsServiceEditor = () => {
    const cmsServiceItems = getCmsServiceItems();
    if (!cmsServiceSection || !cmsServiceItems.length) return;
    cmsServiceEditor.hidden = false;
    closeCmsProjectEditor();
    cmsMediaEditor.hidden = true;
    cmsMediaEditorOpen = false;
    cmsServiceRange.max = String(cmsServiceItems.length);
    if (!cmsServiceRange.value || Number(cmsServiceRange.value) > cmsServiceItems.length) cmsServiceRange.value = String(cmsServiceItems.length);
    cmsServiceAvailable.textContent = String(cmsServiceItems.length);
    cmsServiceOutput.value = cmsServiceRange.value;
    const bounds = cmsServiceSection.getBoundingClientRect();
    const panelWidth = cmsServiceEditor.offsetWidth || 285;
    const panelHeight = cmsServiceEditor.offsetHeight || 180;
    cmsServiceEditor.style.left = `${Math.min(Math.max(8, bounds.right - panelWidth), window.innerWidth - panelWidth - 8)}px`;
    cmsServiceEditor.style.top = `${Math.min(Math.max(8, bounds.top), window.innerHeight - panelHeight - 8)}px`;
    cmsServiceEditor.style.right = 'auto';
    cmsServiceEditor.style.bottom = 'auto';
  };
  const closeCmsServiceEditor = () => { cmsServiceEditor.hidden = true; };
  cmsServiceRange.addEventListener('input', () => {
    const cmsServiceItems = getCmsServiceItems();
    const visibleCount = Math.min(Number(cmsServiceRange.value), cmsServiceItems.length);
    cmsServiceOutput.value = String(visibleCount);
    cmsServiceItems.forEach((item, index) => { item.style.display = index < visibleCount ? '' : 'none'; });
  });
  cmsServiceClose.addEventListener('click', closeCmsServiceEditor);

  const cmsJournalSection = document.querySelector('#journal');
  const cmsJournalItems = [...document.querySelectorAll('#journal .article-card')];
  const cmsJournalEditor = document.createElement('aside');
  cmsJournalEditor.className = 'cms-journal-editor';
  cmsJournalEditor.hidden = true;
  cmsJournalEditor.innerHTML = `
    <div class="cms-journal-editor-header"><strong>Home journal</strong><button type="button" data-cms-journal-close aria-label="Close journal settings">×</button></div>
    <p>Choose how many articles appear on Home. Available articles: <b data-cms-journal-available></b></p>
    <label class="cms-journal-count"><span>Display</span><input type="range" min="1" data-cms-journal-range /><output data-cms-journal-output></output></label>
    <small>This only changes the Home preview. Journal content stays managed by its own page.</small>
  `;
  document.body.appendChild(cmsJournalEditor);

  const cmsJournalRange = cmsJournalEditor.querySelector('[data-cms-journal-range]');
  const cmsJournalOutput = cmsJournalEditor.querySelector('[data-cms-journal-output]');
  const cmsJournalAvailable = cmsJournalEditor.querySelector('[data-cms-journal-available]');
  const cmsJournalClose = cmsJournalEditor.querySelector('[data-cms-journal-close]');
  const openCmsJournalEditor = () => {
    if (!cmsJournalSection || !cmsJournalItems.length) return;
    cmsJournalEditor.hidden = false;
    closeCmsProjectEditor();
    closeCmsServiceEditor();
    cmsMediaEditor.hidden = true;
    cmsMediaEditorOpen = false;
    cmsJournalRange.max = String(cmsJournalItems.length);
    if (!cmsJournalRange.value || Number(cmsJournalRange.value) > cmsJournalItems.length) cmsJournalRange.value = String(cmsJournalItems.length);
    cmsJournalAvailable.textContent = String(cmsJournalItems.length);
    cmsJournalOutput.value = cmsJournalRange.value;
    const bounds = cmsJournalSection.getBoundingClientRect();
    const panelWidth = cmsJournalEditor.offsetWidth || 285;
    const panelHeight = cmsJournalEditor.offsetHeight || 180;
    cmsJournalEditor.style.left = `${Math.min(Math.max(8, bounds.right - panelWidth), window.innerWidth - panelWidth - 8)}px`;
    cmsJournalEditor.style.top = `${Math.min(Math.max(8, bounds.top), window.innerHeight - panelHeight - 8)}px`;
    cmsJournalEditor.style.right = 'auto';
    cmsJournalEditor.style.bottom = 'auto';
  };
  const closeCmsJournalEditor = () => { cmsJournalEditor.hidden = true; };
  cmsJournalRange.addEventListener('input', () => {
    const visibleCount = Math.min(Number(cmsJournalRange.value), cmsJournalItems.length);
    cmsJournalOutput.value = String(visibleCount);
    cmsJournalItems.forEach((item, index) => { item.style.display = index < visibleCount ? '' : 'none'; });
  });
  cmsJournalClose.addEventListener('click', closeCmsJournalEditor);

  const cmsAccordionSection = document.querySelector('.service-accordion-section');
  const cmsAccordionItems = () => [...document.querySelectorAll('.service-accordion-section .service-accordion-item')];
  const cmsAccordionEditor = document.createElement('aside');
  cmsAccordionEditor.className = 'cms-accordion-editor';
  cmsAccordionEditor.hidden = true;
  cmsAccordionEditor.innerHTML = `
    <div class="cms-accordion-editor-header"><strong>Service categories</strong><button type="button" data-cms-accordion-close aria-label="Close service category settings">×</button></div>
    <p>Drag rows to rearrange them, or use the arrows. Numbers follow the order automatically.</p>
    <button class="cms-accordion-add" type="button" data-cms-accordion-add>+ Add mock row</button>
    <ol class="cms-accordion-editor-list" data-cms-accordion-list></ol>
    <small>Preview only. This does not change the Services collection.</small>
  `;
  document.body.appendChild(cmsAccordionEditor);

  const cmsAccordionList = cmsAccordionEditor.querySelector('[data-cms-accordion-list]');
  const cmsAccordionAdd = cmsAccordionEditor.querySelector('[data-cms-accordion-add]');
  const cmsAccordionClose = cmsAccordionEditor.querySelector('[data-cms-accordion-close]');
  let cmsDraggedAccordionItem = null;

  const updateCmsAccordionNumbers = () => {
    cmsAccordionItems().forEach((item, index) => {
      const number = item.querySelector('.accordion-number');
      if (number) number.textContent = String(index + 1).padStart(2, '0');
    });
  };

  const renderCmsAccordionEditor = () => {
    cmsAccordionList.innerHTML = '';
    cmsAccordionItems().forEach((item, index) => {
      const row = document.createElement('li');
      row.className = 'cms-accordion-row';
      row.draggable = true;
      row.dataset.index = String(index);
      const title = item.querySelector('.accordion-title')?.textContent.trim() || 'UNTITLED';
      const description = item.querySelector('.service-accordion-content p')?.textContent.trim() || '';
      row.innerHTML = `
        <div class="cms-accordion-row-top"><span class="cms-accordion-row-number">${String(index + 1).padStart(2, '0')}</span><input data-row-title value="${title.replaceAll('"', '&quot;')}" aria-label="Category title" /></div>
        <input class="cms-accordion-row-description" data-row-description value="${description.replaceAll('"', '&quot;')}" aria-label="Category description" />
        <div class="cms-accordion-row-actions"><button type="button" data-row-up>↑ Up</button><button type="button" data-row-down>↓ Down</button></div>
      `;
      row.querySelector('[data-row-title]').addEventListener('input', (event) => {
        const target = item.querySelector('.accordion-title');
        if (target) target.textContent = event.target.value;
      });
      row.querySelector('[data-row-description]').addEventListener('input', (event) => {
        const target = item.querySelector('.service-accordion-content p');
        if (target) target.textContent = event.target.value;
      });
      row.querySelector('[data-row-up]').addEventListener('click', () => {
        const previous = item.previousElementSibling;
        if (previous) item.parentElement.insertBefore(item, previous);
        updateCmsAccordionNumbers();
        renderCmsAccordionEditor();
      });
      row.querySelector('[data-row-down]').addEventListener('click', () => {
        const next = item.nextElementSibling;
        if (next) item.parentElement.insertBefore(next, item);
        updateCmsAccordionNumbers();
        renderCmsAccordionEditor();
      });
      row.addEventListener('dragstart', () => { cmsDraggedAccordionItem = item; row.classList.add('is-dragging'); });
      row.addEventListener('dragend', () => { cmsDraggedAccordionItem = null; row.classList.remove('is-dragging'); });
      row.addEventListener('dragover', (event) => event.preventDefault());
      row.addEventListener('drop', (event) => {
        event.preventDefault();
        if (!cmsDraggedAccordionItem || cmsDraggedAccordionItem === item) return;
        const bounds = row.getBoundingClientRect();
        const insertBefore = event.clientY < bounds.top + bounds.height / 2;
        item.parentElement.insertBefore(cmsDraggedAccordionItem, insertBefore ? item : item.nextSibling);
        updateCmsAccordionNumbers();
        renderCmsAccordionEditor();
      });
      cmsAccordionList.appendChild(row);
    });
  };

  const openCmsAccordionEditor = () => {
    if (!cmsAccordionSection) return;
    cmsAccordionEditor.hidden = false;
    closeCmsProjectEditor();
    closeCmsServiceEditor();
    closeCmsJournalEditor();
    cmsMediaEditor.hidden = true;
    cmsMediaEditorOpen = false;
    renderCmsAccordionEditor();
    const bounds = cmsAccordionSection.getBoundingClientRect();
    const panelWidth = cmsAccordionEditor.offsetWidth || 330;
    const panelHeight = Math.min(cmsAccordionEditor.offsetHeight || 420, window.innerHeight - 36);
    cmsAccordionEditor.style.left = `${Math.min(Math.max(8, bounds.right - panelWidth), window.innerWidth - panelWidth - 8)}px`;
    cmsAccordionEditor.style.top = `${Math.min(Math.max(8, bounds.top), window.innerHeight - panelHeight - 8)}px`;
    cmsAccordionEditor.style.right = 'auto';
    cmsAccordionEditor.style.bottom = 'auto';
  };
  const closeCmsAccordionEditor = () => { cmsAccordionEditor.hidden = true; };
  cmsAccordionAdd.addEventListener('click', () => {
    const source = cmsAccordionItems()[0];
    if (!source) return;
    const mock = source.cloneNode(true);
    mock.classList.remove('is-open');
    mock.querySelector('.accordion-title').textContent = 'NEW SERVICE CATEGORY';
    mock.querySelector('.service-accordion-content p').textContent = 'Add a description for this new category.';
    mock.querySelector('.service-accordion-header')?.setAttribute('aria-expanded', 'false');
    mock.querySelector('.accordion-icon').textContent = '+';
    source.parentElement.appendChild(mock);
    updateCmsAccordionNumbers();
    renderCmsAccordionEditor();
  });
  cmsAccordionClose.addEventListener('click', closeCmsAccordionEditor);

  const cmsPricingSection = document.querySelector('#pricing');
  let cmsPricingCards = [...document.querySelectorAll('#pricing .pricing-card')];
  const cmsPricingEditor = document.createElement('aside');
  cmsPricingEditor.className = 'cms-pricing-editor';
  cmsPricingEditor.hidden = true;
  cmsPricingEditor.innerHTML = `
    <div class="cms-pricing-editor-header"><strong>Pricing content</strong><button type="button" data-cms-pricing-close aria-label="Close pricing editor">×</button></div>
    <p>Edit the pricing section and its cards, then use Publish to save everything.</p>
    <label>Section title<input type="text" data-cms-pricing-title /></label>
    <label>Section description<textarea data-cms-pricing-description rows="3"></textarea></label>
    <label>Displayed count<input type="number" min="0" step="1" data-cms-pricing-count /></label>
    <select data-cms-pricing-plan aria-label="Choose pricing plan"></select>
    <div class="cms-pricing-feature-list" data-cms-pricing-features></div>
    <button class="cms-pricing-add" type="button" data-cms-pricing-add>+ Add mock feature</button>
    <button class="cms-pricing-add-card" type="button" data-cms-pricing-add-card>+ Add pricing card</button>
    <small>Preview only for now. Pricing plans stay independent from the Projects, Services, and Journal collections.</small>
  `;
  document.body.appendChild(cmsPricingEditor);

  const cmsPricingPlan = cmsPricingEditor.querySelector('[data-cms-pricing-plan]');
  const cmsPricingTitle = cmsPricingEditor.querySelector('[data-cms-pricing-title]');
  const cmsPricingDescription = cmsPricingEditor.querySelector('[data-cms-pricing-description]');
  const cmsPricingCount = cmsPricingEditor.querySelector('[data-cms-pricing-count]');
  const cmsPricingFeatures = cmsPricingEditor.querySelector('[data-cms-pricing-features]');
  const cmsPricingAdd = cmsPricingEditor.querySelector('[data-cms-pricing-add]');
  const cmsPricingAddCard = cmsPricingEditor.querySelector('[data-cms-pricing-add-card]');
  const cmsPricingClose = cmsPricingEditor.querySelector('[data-cms-pricing-close]');
  const cmsPricingRemoveCard = document.createElement('button');
  cmsPricingRemoveCard.className = 'cms-pricing-remove-card';
  cmsPricingRemoveCard.type = 'button';
  cmsPricingRemoveCard.textContent = 'Remove selected card';
  cmsPricingEditor.insertBefore(cmsPricingRemoveCard, cmsPricingEditor.querySelector('small'));
  let cmsPricingActiveIndex = 0;

  const ensureCmsPricingIds = () => {
    cmsPricingCards.forEach((card, index) => {
      if (!card.dataset.pricingId) card.dataset.pricingId = `pricing-plan-${index + 1}`;
    });
  };
  const cmsPricingPlanData = () => cmsPricingCards.map((card, index) => ({
    id: card.dataset.pricingId || `pricing-plan-${index + 1}`,
    title: card.querySelector('.plan-title-row h3, .pricing-card-header h3')?.textContent.trim() || 'Untitled plan',
    eyebrow: card.querySelector('.availability-label')?.textContent.trim() || '',
    description: card.querySelector('.pricing-card-header p')?.textContent.trim() || '',
    price: card.querySelector('.card-price strong')?.textContent.trim() || '$0',
    price_unit: card.querySelector('.card-price span')?.textContent.trim() || '/project',
    features: [...card.querySelectorAll('.features li')].map((feature) => feature.textContent.trim()).filter(Boolean),
    cta_label: [...(card.querySelector('.pricing-cta')?.childNodes || [])].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join('').trim() || 'START PROJECT',
    is_popular: card.classList.contains('popular'),
    sort_order: index,
    status: 'published'
  }));
  const cmsPricingSettingsData = () => ({
    title: document.querySelector('#pricing .pricing-title-row h2')?.textContent.trim() || 'PRICING',
    description: document.querySelector('#pricing .pricing-header > p')?.textContent.trim() || '',
    item_count: Math.max(0, Number.parseInt(document.querySelector('#pricing .pricing-title-row span')?.textContent.replace(/[^0-9]/g, '') || String(cmsPricingCards.length), 10) || 0)
  });
  const postCmsPricingDraft = () => {
    ensureCmsPricingIds();
    if (window.parent !== window) window.parent.postMessage({ source: 'projectskevv-cms-home', type: 'pricing-change', plans: cmsPricingPlanData(), settings: cmsPricingSettingsData() }, '*');
  };
  ensureCmsPricingIds();
  document.addEventListener('projectskevv:pricing-updated', () => {
    cmsPricingCards = [...document.querySelectorAll('#pricing .pricing-card')];
    ensureCmsPricingIds();
    if (!cmsPricingEditor.hidden) renderCmsPricingPlans();
    postCmsPricingDraft();
  });

  const renderCmsPricingFeatures = () => {
    const card = cmsPricingCards[cmsPricingActiveIndex];
    if (!card) return;
    cmsPricingFeatures.innerHTML = '';
    card.querySelectorAll('.features li').forEach((feature) => {
      const row = document.createElement('div');
      row.className = 'cms-pricing-feature-row';
      const input = document.createElement('input');
      input.type = 'text';
      input.value = feature.textContent.trim();
      input.setAttribute('aria-label', 'Pricing feature');
      input.addEventListener('input', () => { feature.textContent = input.value; postCmsPricingDraft(); });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
        remove.addEventListener('click', () => { feature.remove(); renderCmsPricingFeatures(); postCmsPricingDraft(); });
      row.append(input, remove);
      cmsPricingFeatures.appendChild(row);
    });
  };

  const renderCmsPricingPlans = () => {
    cmsPricingTitle.value = document.querySelector('#pricing .pricing-title-row h2')?.textContent.trim() || 'PRICING';
    cmsPricingDescription.value = document.querySelector('#pricing .pricing-header > p')?.textContent.trim() || '';
    cmsPricingCount.value = document.querySelector('#pricing .pricing-title-row span')?.textContent.replace(/[^0-9]/g, '') || String(cmsPricingCards.length);
    cmsPricingPlan.innerHTML = '';
    cmsPricingCards.forEach((card, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = card.querySelector('.plan-title-row h3, .pricing-card-header h3')?.textContent.trim() || `Plan ${index + 1}`;
      cmsPricingPlan.appendChild(option);
    });
    cmsPricingPlan.value = String(cmsPricingActiveIndex);
    renderCmsPricingFeatures();
  };

  const openCmsPricingEditor = () => {
    if (!cmsPricingSection || !cmsPricingCards.length) return;
    cmsPricingEditor.hidden = false;
    closeCmsProjectEditor();
    closeCmsServiceEditor();
    closeCmsJournalEditor();
    closeCmsAccordionEditor();
    cmsMediaEditor.hidden = true;
    cmsMediaEditorOpen = false;
    renderCmsPricingPlans();
    const bounds = cmsPricingSection.getBoundingClientRect();
    const panelWidth = cmsPricingEditor.offsetWidth || 330;
    const panelHeight = Math.min(cmsPricingEditor.offsetHeight || 360, window.innerHeight - 36);
    cmsPricingEditor.style.left = `${Math.min(Math.max(8, bounds.right - panelWidth), window.innerWidth - panelWidth - 8)}px`;
    cmsPricingEditor.style.top = `${Math.min(Math.max(8, bounds.top), window.innerHeight - panelHeight - 8)}px`;
    cmsPricingEditor.style.right = 'auto';
    cmsPricingEditor.style.bottom = 'auto';
  };
  const closeCmsPricingEditor = () => { cmsPricingEditor.hidden = true; };
  cmsPricingTitle.addEventListener('input', () => {
    const title = document.querySelector('#pricing .pricing-title-row h2');
    if (title) title.textContent = cmsPricingTitle.value;
    postCmsPricingDraft();
  });
  cmsPricingDescription.addEventListener('input', () => {
    const description = document.querySelector('#pricing .pricing-header > p');
    if (description) description.textContent = cmsPricingDescription.value;
    postCmsPricingDraft();
  });
  cmsPricingCount.addEventListener('input', () => {
    const count = document.querySelector('#pricing .pricing-title-row span');
    const value = Math.max(0, Number.parseInt(cmsPricingCount.value || '0', 10) || 0);
    cmsPricingCount.value = String(value);
    if (count) count.textContent = `(${value})`;
    postCmsPricingDraft();
  });
  cmsPricingPlan.addEventListener('change', () => {
    cmsPricingActiveIndex = Number(cmsPricingPlan.value);
    renderCmsPricingFeatures();
  });
  cmsPricingAdd.addEventListener('click', () => {
    const card = cmsPricingCards[cmsPricingActiveIndex];
    if (!card) return;
    const feature = document.createElement('li');
    feature.textContent = 'New pricing feature';
    card.querySelector('.features')?.appendChild(feature);
    renderCmsPricingFeatures();
    postCmsPricingDraft();
  });
  cmsPricingAddCard.addEventListener('click', () => {
    const source = cmsPricingCards[0];
    if (!source) return;
    const card = source.cloneNode(true);
    card.classList.remove('popular');
    card.querySelector('.popular-tag')?.remove();
    const title = card.querySelector('.plan-title-row h3, .pricing-card-header h3');
    if (title) title.textContent = 'NEW PRICING PLAN';
    const description = card.querySelector('.pricing-card-header p');
    if (description) description.textContent = 'Add a short description for this plan.';
    const price = card.querySelector('.card-price strong');
    if (price) price.textContent = '$0';
    const priceUnit = card.querySelector('.card-price span');
    if (priceUnit) priceUnit.textContent = '/project';
    card.querySelectorAll('.features li').forEach((feature, index) => { feature.textContent = index === 0 ? 'Add your first feature' : 'Add another feature'; });
    card.querySelector('.pricing-cta')?.replaceChildren(document.createTextNode('START PROJECT '), Object.assign(document.createElement('span'), { textContent: '↗' }));
    card.querySelectorAll(cmsEditableSelector).forEach((element) => { element.classList.add('cms-editor-target'); element.dataset.editorLabel = cmsEditorLabel(element); });
    source.parentElement.appendChild(card);
    cmsPricingCards = [...document.querySelectorAll('#pricing .pricing-card')];
    const count = document.querySelector('#pricing .pricing-title-row span');
    if (count) count.textContent = `(${cmsPricingCards.length})`;
    cmsPricingActiveIndex = cmsPricingCards.length - 1;
    renderCmsPricingPlans();
    postCmsPricingDraft();
  });
  cmsPricingRemoveCard.addEventListener('click', () => {
    if (cmsPricingCards.length <= 1) return;
    const card = cmsPricingCards[cmsPricingActiveIndex];
    if (!card) return;
    card.remove();
    cmsPricingCards = [...document.querySelectorAll('#pricing .pricing-card')];
    cmsPricingActiveIndex = Math.max(0, Math.min(cmsPricingActiveIndex, cmsPricingCards.length - 1));
    const count = document.querySelector('#pricing .pricing-title-row span');
    if (count) count.textContent = `(${cmsPricingCards.length})`;
    renderCmsPricingPlans();
    postCmsPricingDraft();
  });
  cmsPricingClose.addEventListener('click', closeCmsPricingEditor);

  const cmsEditorBadge = document.createElement('span');
  cmsEditorBadge.className = 'cms-editor-badge';
  cmsEditorBadge.hidden = true;
  document.body.appendChild(cmsEditorBadge);

  const showEditorBadge = (element) => {
    if (cmsMediaEditorOpen) return;
    const bounds = element.getBoundingClientRect();
    cmsEditorBadge.textContent = element.dataset.editorLabel || 'Component';
    cmsEditorBadge.style.left = `${Math.max(4, bounds.left)}px`;
    cmsEditorBadge.style.top = `${Math.max(4, bounds.top - 23)}px`;
    cmsEditorBadge.hidden = false;
  };

  document.addEventListener('mouseover', (event) => {
    const target = event.target.closest?.(cmsEditableSelector);
    if (target && !target.closest('script, style')) {
      cmsHoveredTarget = target;
      showEditorBadge(target);
    }
  }, true);

  document.addEventListener('mousemove', (event) => {
    const target = event.target.closest?.(cmsEditableSelector);
    if (target && !target.closest('script, style')) {
      cmsHoveredTarget = target;
      showEditorBadge(target);
    }
  }, true);

  document.addEventListener('mouseout', (event) => {
    const nextTarget = event.relatedTarget?.closest?.(cmsEditableSelector);
    if (!nextTarget || nextTarget !== cmsHoveredTarget) {
      cmsHoveredTarget = nextTarget || null;
      if (!cmsMediaEditorOpen) {
        if (nextTarget) showEditorBadge(nextTarget);
        else cmsEditorBadge.hidden = true;
      }
    }
  }, true);

  document.addEventListener('click', (event) => {
    if (event.target.closest?.('.cms-media-editor')) return;
    if (event.target.closest?.('.cms-featured-project-editor')) return;
    if (event.target.closest?.('.cms-mission-cards-editor')) return;
    if (event.target.closest?.('.cms-home-settings-editor')) return;
    if (event.target.closest?.('.cms-project-editor')) return;
    if (event.target.closest?.('.cms-service-editor')) return;
    if (event.target.closest?.('.cms-journal-editor')) return;
    if (event.target.closest?.('.cms-accordion-editor')) return;
    if (event.target.closest?.('.cms-pricing-editor')) return;
    if (isHomepage && event.target.closest?.('.brand-mark, .footer-socials') && !event.target.closest?.('.brand-mark img')) {
      event.preventDefault();
      event.stopPropagation();
      closeCmsProjectEditor();
      closeCmsServiceEditor();
      closeCmsJournalEditor();
      closeCmsAccordionEditor();
      closeCmsPricingEditor();
      openCmsHomeSettingsEditor();
      return;
    }
    if (isHomepage && event.target.closest?.('.mission-service-card')) {
      event.preventDefault();
      event.stopPropagation();
      if (cmsMediaEditorOpen) { cmsMediaEditor.hidden = true; cmsMediaEditorOpen = false; }
      closeCmsProjectEditor();
      closeCmsServiceEditor();
      closeCmsJournalEditor();
      closeCmsAccordionEditor();
      closeCmsPricingEditor();
      closeCmsFeaturedProjectEditor();
      openCmsMissionCardsEditor();
      return;
    }
    if (isHomepage && event.target.closest?.('.featured-project')) {
      if (event.target.closest('.featured-project-controls')) return;
      event.preventDefault();
      event.stopPropagation();
      if (cmsMediaEditorOpen) { cmsMediaEditor.hidden = true; cmsMediaEditorOpen = false; }
      closeCmsProjectEditor();
      closeCmsServiceEditor();
      closeCmsJournalEditor();
      closeCmsAccordionEditor();
      closeCmsPricingEditor();
      openCmsFeaturedProjectEditor();
      return;
    }
    const media = event.target.closest?.('img, video, .menu-grid-thumbs i[data-home-media-key], .swa-panel[data-home-media-key]');
    if (media && !cmsLockedMedia(media)) {
      event.preventDefault();
      event.stopPropagation();
      openCmsMediaEditor(media);
      return;
    }
    if (cmsProjectSection && event.target.closest?.('#projects')) {
      event.preventDefault();
      event.stopPropagation();
      openCmsProjectEditor();
      return;
    }
    if (cmsServiceSection && event.target.closest?.('#services')) {
      event.preventDefault();
      event.stopPropagation();
      openCmsServiceEditor();
      return;
    }
    if (cmsJournalSection && event.target.closest?.('#journal')) {
      event.preventDefault();
      event.stopPropagation();
      openCmsJournalEditor();
      return;
    }
    if (cmsAccordionSection && event.target.closest?.('.service-accordion-section')) {
      event.preventDefault();
      event.stopPropagation();
      openCmsAccordionEditor();
      return;
    }
    if (cmsPricingSection && event.target.closest?.('#pricing')) {
      event.preventDefault();
      event.stopPropagation();
      openCmsPricingEditor();
      return;
    }
    const target = event.target.closest?.(cmsEditableSelector);
    if (!target || target.closest('script, style')) return;
    event.preventDefault();
    event.stopPropagation();
    if (cmsMediaEditorOpen) {
      cmsMediaEditor.hidden = true;
      cmsMediaEditorOpen = false;
    }
    closeCmsProjectEditor();
    closeCmsServiceEditor();
    closeCmsJournalEditor();
    closeCmsAccordionEditor();
    closeCmsPricingEditor();
    document.querySelectorAll('.cms-editor-selected').forEach((element) => element.classList.remove('cms-editor-selected'));
    target.classList.add('cms-editor-selected');
    const textTarget = event.target.closest?.('a') || event.target.closest?.(cmsTextSelector);
    if (textTarget && !cmsLockedContent(textTarget) && textTarget.textContent.trim()) {
      textTarget.contentEditable = 'true';
      textTarget.spellcheck = true;
      textTarget.focus();
      if ((isCmsProjectDetail || isCmsServiceDetail || isHomepage || isLegalPage) && !textTarget.dataset.cmsProjectInputBound) {
        textTarget.dataset.cmsProjectInputBound = 'true';
        textTarget.addEventListener('input', () => {
          if (isHomepage && textTarget.dataset.homeContentKey) postCmsHomeChange({ type: 'content-change', key: textTarget.dataset.homeContentKey, text: textTarget.textContent.trim(), ...(textTarget.matches('a') ? { href: textTarget.getAttribute('href') || '' } : {}) });
          const field = textTarget.matches('.journal-article-hero h1') ? 'title'
            : textTarget.matches('.journal-article-hero p') ? 'description'
              : textTarget.matches('.journal-article-meta span:first-child strong') ? 'tag'
                : textTarget.matches('.journal-author strong') ? 'authorName'
                  : textTarget.matches('.journal-author span') ? 'authorRole'
                    : textTarget.closest('.journal-article-copy') ? 'content'
            : textTarget.matches('#service-title, .project-detail-title-wrap h1') ? 'title'
            : textTarget.matches('.project-detail-description') ? 'description'
            : textTarget.matches('.project-summary') ? 'text'
              : textTarget.matches('.project-insight-copy') ? 'text'
              : textTarget.matches('#service-showcase-title') ? 'applicationTitle'
                : textTarget.matches('.service-showcase-intro > p') ? 'applicationDescription'
                  : textTarget.matches('.service-showcase-feature h3') ? 'featureTitle'
                    : textTarget.matches('.service-showcase-feature p') ? 'featureText'
              : textTarget.matches('.project-insight-title') ? 'tag'
                : textTarget.matches('.project-detail-meta dd:nth-of-type(1)') ? 'duration'
                    : textTarget.matches('.project-detail-meta dd:nth-of-type(2)') ? 'client' : null;
          if (field) {
            if (isCmsJournalDetail) postCmsJournalChange({ type: 'field-change', field, value: field === 'content' ? document.querySelector('.journal-article-copy')?.innerHTML || '' : textTarget.textContent.trim() });
            else (isCmsServiceDetail ? postCmsServiceChange : postCmsProjectChange)({ type: 'field-change', field, value: textTarget.textContent.trim() });
          }
          if (isHomepage && textTarget.closest('.pricing-card')) postCmsPricingDraft();
          if (isLegalPage) postCmsLegalChange();
        });
      }
      if (isHomepage && textTarget.matches('a') && !cmsLockedContent(textTarget)) {
        cmsActiveLink = textTarget;
        cmsLinkUrl.value = textTarget.getAttribute('href') || '';
        cmsLinkEditor.hidden = false;
        const bounds = textTarget.getBoundingClientRect();
        cmsLinkEditor.style.left = `${Math.min(Math.max(8, bounds.left), window.innerWidth - 305)}px`;
        cmsLinkEditor.style.top = `${Math.min(Math.max(8, bounds.bottom + 8), window.innerHeight - 110)}px`;
        cmsLinkEditor.style.right = 'auto';
        cmsLinkEditor.style.bottom = 'auto';
      } else cmsLinkEditor.hidden = true;
    }
    showEditorBadge(target);
  }, true);
}
