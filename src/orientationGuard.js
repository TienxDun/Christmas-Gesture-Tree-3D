export const PHONE_PORTRAIT_MAX_WIDTH = 600;

const MOBILE_UA_RE = /Android.*Mobile|iPhone|iPod|Windows Phone|Mobile/i;

export function shouldShowPortraitGuard(env = {}) {
  const width = Number(env.width);
  const height = Number(env.height);

  if (!(width > 0 && height > 0)) return false;
  if (height <= width) return false;
  if (width > PHONE_PORTRAIT_MAX_WIDTH) return false;

  const isPhoneDevice =
    Boolean(env.coarsePointer) ||
    (Boolean(env.noHover) && (Boolean(env.anyCoarsePointer) || (Number(env.maxTouchPoints) || 0) > 0)) ||
    MOBILE_UA_RE.test(String(env.userAgent || ""));

  return isPhoneDevice;
}

function safeMatchMedia(win, query) {
  try {
    return Boolean(win?.matchMedia?.(query)?.matches);
  } catch {
    return false;
  }
}

export function readOrientationEnv(win = window, nav = navigator) {
  return {
    width: win?.innerWidth ?? 0,
    height: win?.innerHeight ?? 0,
    coarsePointer: safeMatchMedia(win, "(pointer: coarse)"),
    anyCoarsePointer: safeMatchMedia(win, "(any-pointer: coarse)"),
    noHover: safeMatchMedia(win, "(hover: none)"),
    maxTouchPoints: nav?.maxTouchPoints ?? 0,
    userAgent: nav?.userAgent ?? "",
  };
}

export function initOrientationGuard({ overlayEl = null, onChange = null } = {}) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      isBlocked: () => false,
      sync: () => false,
      destroy: () => {},
    };
  }

  let blocked = false;
  let initialized = false;

  document.body.classList.add("is-orientation-ready");

  const sync = () => {
    const nextBlocked = shouldShowPortraitGuard(readOrientationEnv());
    const changed = initialized && nextBlocked !== blocked;
    blocked = nextBlocked;
    initialized = true;

    document.body.classList.toggle("is-portrait-blocked", blocked);
    if (overlayEl) {
      overlayEl.setAttribute("aria-hidden", String(!blocked));
    }
    if (changed && typeof onChange === "function") {
      onChange(blocked);
    }
    return blocked;
  };

  window.addEventListener("resize", sync);
  window.addEventListener("orientationchange", sync);

  const screenOrientation = window.screen?.orientation;
  if (screenOrientation && typeof screenOrientation.addEventListener === "function") {
    screenOrientation.addEventListener("change", sync);
  }

  let portraitMql = null;
  try {
    portraitMql = window.matchMedia?.("(orientation: portrait)") || null;
  } catch {
    portraitMql = null;
  }
  if (portraitMql && typeof portraitMql.addEventListener === "function") {
    portraitMql.addEventListener("change", sync);
  }

  sync();

  const destroy = () => {
    window.removeEventListener("resize", sync);
    window.removeEventListener("orientationchange", sync);
    if (screenOrientation && typeof screenOrientation.removeEventListener === "function") {
      screenOrientation.removeEventListener("change", sync);
    }
    if (portraitMql && typeof portraitMql.removeEventListener === "function") {
      portraitMql.removeEventListener("change", sync);
    }
  };

  return {
    isBlocked: () => blocked,
    sync,
    destroy,
  };
}
