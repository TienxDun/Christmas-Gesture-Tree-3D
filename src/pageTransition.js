// Fade overlay for full-page transitions between the tree page and the photobooth.

const EXIT_DELAY_MS = 320;
const COVER_MS = 300;
let coverTimer = null;
let revealTimer = null;

function prefersReducedMotion() {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

export function fadeThrough(action, { holdMs = 60 } = {}) {
  const overlay = document.getElementById("page-fade");
  if (!overlay || prefersReducedMotion()) {
    action();
    return;
  }
  if (coverTimer !== null) {
    clearTimeout(coverTimer);
    coverTimer = null;
  }
  if (revealTimer !== null) {
    clearTimeout(revealTimer);
    revealTimer = null;
  }
  overlay.classList.remove("is-cover");
  overlay.classList.add("is-active");
  coverTimer = window.setTimeout(() => {
    coverTimer = null;
    action();
    revealTimer = window.setTimeout(() => {
      revealTimer = null;
      overlay.classList.remove("is-active");
    }, Math.max(0, Number(holdMs) || 0));
  }, COVER_MS);
}

export function initPageTransition() {
  const overlay = document.getElementById("page-fade");
  if (!overlay) return;

  const reveal = () => overlay.classList.remove("is-cover", "is-active");
  if (overlay.classList.contains("is-cover")) {
    requestAnimationFrame(() => requestAnimationFrame(reveal));
  } else {
    reveal();
  }

  let navigating = false;

  document.addEventListener("click", (event) => {
    if (navigating || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
    let url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;
    if (!/\.html?$/i.test(url.pathname)) return;

    event.preventDefault();
    navigating = true;
    overlay.classList.remove("is-cover");
    overlay.classList.add("is-active");
    const delay = prefersReducedMotion() ? 0 : EXIT_DELAY_MS;
    window.setTimeout(() => {
      window.location.href = url.href;
    }, delay);
    window.setTimeout(() => {
      navigating = false;
      overlay.classList.remove("is-active");
    }, delay + 4000);
  });

  window.addEventListener("pageshow", (event) => {
    navigating = false;
    if (event.persisted) {
      if (coverTimer !== null) {
        clearTimeout(coverTimer);
        coverTimer = null;
      }
      if (revealTimer !== null) {
        clearTimeout(revealTimer);
        revealTimer = null;
      }
      reveal();
    }
  });
}
