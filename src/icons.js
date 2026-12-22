// Lightweight Lucide icon helper (monochrome crisp SVGs inheriting currentColor)

export function refreshIcons() {
  if (typeof window !== "undefined" && window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons({
      attrs: { "stroke-width": 1.8 },
    });
  }
}

export function createIconEl(name, cls = "ui-icon") {
  const el = document.createElement("i");
  el.setAttribute("data-lucide", name);
  el.setAttribute("aria-hidden", "true");
  if (cls) el.className = cls;
  return el;
}

export function setIcon(containerEl, name, cls = "ui-icon") {
  if (!containerEl) return;
  containerEl.replaceChildren(createIconEl(name, cls));
  refreshIcons();
}
