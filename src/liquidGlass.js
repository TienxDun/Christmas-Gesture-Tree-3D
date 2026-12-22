// Pointer-reactive specular sheen for Liquid Glass UI surfaces (zero layout thrash, rAF batched)

const GLASS_SELECTOR = [
  ".control-drawer",
  ".album-modal",
  ".photo-controls",
  ".btn",
  ".style-chip",
  ".nebula-chip",
  ".playlist-player",
  ".playlist-item-btn",
  ".playlist-ctrl-btn",
  ".drawer-tab",
  ".gesture-hud-item",
  ".wish-chip",
  ".album-item",
].join(", ");

export function initLiquidGlass() {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};

  const finePointer = window.matchMedia?.("(pointer: fine)")?.matches;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!finePointer || reducedMotion) return () => {};

  let rafId = 0;
  let pendingEvent = null;

  const update = () => {
    rafId = 0;
    const evt = pendingEvent;
    pendingEvent = null;
    if (!evt || !(evt.target instanceof Element)) return;

    const target = evt.target.closest(GLASS_SELECTOR);
    if (!target) return;

    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const xPct = Math.max(0, Math.min(100, ((evt.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((evt.clientY - rect.top) / rect.height) * 100));
    target.style.setProperty("--lg-x", `${xPct.toFixed(1)}%`);
    target.style.setProperty("--lg-y", `${yPct.toFixed(1)}%`);

    // Also keep parent floating panel lightly aware of cursor light angle
    const panel = target.closest(".control-drawer, .album-modal, .photo-controls");
    if (panel && panel !== target) {
      const pRect = panel.getBoundingClientRect();
      if (pRect.width > 0 && pRect.height > 0) {
        const px = Math.max(0, Math.min(100, ((evt.clientX - pRect.left) / pRect.width) * 100));
        const py = Math.max(0, Math.min(100, ((evt.clientY - pRect.top) / pRect.height) * 100));
        panel.style.setProperty("--lg-x", `${px.toFixed(1)}%`);
        panel.style.setProperty("--lg-y", `${py.toFixed(1)}%`);
      }
    }
  };

  const onPointerMove = (evt) => {
    pendingEvent = evt;
    if (!rafId) {
      rafId = window.requestAnimationFrame(update);
    }
  };

  document.addEventListener("pointermove", onPointerMove, { passive: true });

  return () => {
    document.removeEventListener("pointermove", onPointerMove);
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
}
