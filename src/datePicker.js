// Themed popover calendar (replaces the browser-native date input popup)

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const MONTH_NAMES = [
  "Tháng 1",
  "Tháng 2",
  "Tháng 3",
  "Tháng 4",
  "Tháng 5",
  "Tháng 6",
  "Tháng 7",
  "Tháng 8",
  "Tháng 9",
  "Tháng 10",
  "Tháng 11",
  "Tháng 12",
];

const pad2 = (n) => String(n).padStart(2, "0");
const toIso = (y, m, d) => `${String(y).padStart(4, "0")}-${pad2(m + 1)}-${pad2(d)}`;

function fromIso(iso) {
  if (typeof iso !== "string") return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  if (m < 0 || m > 11 || d < 1) return null;
  if (d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

function todayParts() {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
}

function daysInMonth(y, m) {
  return new Date(y, m + 1, 0).getDate();
}

export class DatePicker {
  constructor({ anchorEl, onSelect, onClear }) {
    this.anchorEl = anchorEl;
    this.onSelect = onSelect || (() => {});
    this.onClear = onClear || (() => {});

    this.el = null;
    this.isOpen = false;
    this.view = "days";
    this.viewYear = 2025;
    this.viewMonth = 11;
    this.selectedIso = "";
    this.focusIso = "";

    this._onDocPointerDown = (e) => {
      if (!this.isOpen) return;
      if (this.el && this.el.contains(e.target)) return;
      if (this.anchorEl.contains(e.target)) return;
      this.close();
    };
    this._onKeyDown = (e) => this._handleKeyDown(e);
    this._onReposition = () => {
      if (this.isOpen) this._position();
    };

    document.addEventListener("pointerdown", this._onDocPointerDown, true);
    window.addEventListener("resize", this._onReposition);
    window.addEventListener("scroll", this._onReposition, true);
  }

  toggle(iso = "") {
    if (this.isOpen) {
      this.close();
    } else {
      this.open(iso);
    }
  }

  open(iso = "") {
    this._ensureEl();
    const valid = fromIso(iso);
    const base = valid || todayParts();
    this.selectedIso = valid ? iso : "";
    this.viewYear = base.y;
    this.viewMonth = base.m;
    this.view = "days";
    this.focusIso = valid ? iso : toIso(base.y, base.m, base.d);
    this.isOpen = true;
    this.el.hidden = false;
    this.anchorEl.setAttribute("aria-expanded", "true");
    this._render();
    this._position();
    document.addEventListener("keydown", this._onKeyDown, true);
    const target = this.el.querySelector(".dp-day.is-focus");
    if (target) target.focus({ preventScroll: true });
  }

  close(returnFocus = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.el) this.el.hidden = true;
    this.anchorEl.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", this._onKeyDown, true);
    if (returnFocus) this.anchorEl.focus({ preventScroll: true });
  }

  _ensureEl() {
    if (this.el) return;
    const el = document.createElement("div");
    el.className = "date-picker-pop";
    el.hidden = true;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Chọn ngày");
    el.addEventListener("click", (e) => this._onClick(e));
    document.body.appendChild(el);
    this.el = el;
  }

  _onClick(e) {
    const dayBtn = e.target.closest(".dp-day");
    if (dayBtn) {
      this._select(dayBtn.dataset.iso);
      return;
    }
    const monthBtn = e.target.closest(".dp-month");
    if (monthBtn) {
      this.viewMonth = Number(monthBtn.dataset.month);
      this.view = "days";
      const selected = fromIso(this.selectedIso);
      if (selected && selected.y === this.viewYear && selected.m === this.viewMonth) {
        this.focusIso = this.selectedIso;
      } else {
        const today = todayParts();
        const day =
          today.y === this.viewYear && today.m === this.viewMonth
            ? today.d
            : 1;
        this.focusIso = toIso(this.viewYear, this.viewMonth, day);
      }
      this._render();
      this._position();
      const target = this.el.querySelector(".dp-day.is-focus");
      if (target) target.focus({ preventScroll: true });
      return;
    }
    const actBtn = e.target.closest("[data-act]");
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    if (act === "prev" || act === "next") {
      const step = act === "next" ? 1 : -1;
      if (this.view === "days") {
        this.viewMonth += step;
        if (this.viewMonth > 11) {
          this.viewMonth = 0;
          this.viewYear += 1;
        } else if (this.viewMonth < 0) {
          this.viewMonth = 11;
          this.viewYear -= 1;
        }
      } else {
        this.viewYear += step;
      }
      this._syncFocusToView();
      this._render();
      this._position();
    } else if (act === "toggle-view") {
      this.view = this.view === "days" ? "months" : "days";
      if (this.view === "days") {
        const selected = fromIso(this.selectedIso);
        if (selected && selected.y !== this.viewYear) {
          this.viewYear = selected.y;
          this.viewMonth = selected.m;
        }
      }
      this._syncFocusToView();
      this._render();
      this._position();
    } else if (act === "today") {
      const t = todayParts();
      this._select(toIso(t.y, t.m, t.d));
    } else if (act === "clear") {
      this.selectedIso = "";
      this.close(true);
      this.onClear();
    }
  }

  _syncFocusToView() {
    const focus = fromIso(this.focusIso);
    if (!focus || focus.y !== this.viewYear || focus.m !== this.viewMonth) {
      const t = todayParts();
      const day =
        t.y === this.viewYear && t.m === this.viewMonth ? t.d : 1;
      this.focusIso = toIso(this.viewYear, this.viewMonth, day);
    }
  }

  _select(iso) {
    const parts = fromIso(iso);
    if (!parts) return;
    this.selectedIso = iso;
    this.close();
    this.onSelect(iso);
  }

  _handleKeyDown(e) {
    if (!this.isOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.close(true);
      return;
    }
    if (this.view !== "days") return;
    const dayBtn = e.target.closest?.(".dp-day");
    if (!dayBtn) return;
    const parts = fromIso(dayBtn.dataset.iso);
    if (!parts) return;

    let target = null;
    if (e.key === "ArrowLeft") target = new Date(parts.y, parts.m, parts.d - 1);
    else if (e.key === "ArrowRight") target = new Date(parts.y, parts.m, parts.d + 1);
    else if (e.key === "ArrowUp") target = new Date(parts.y, parts.m, parts.d - 7);
    else if (e.key === "ArrowDown") target = new Date(parts.y, parts.m, parts.d + 7);
    else if (e.key === "PageUp" || e.key === "PageDown") {
      const step = e.key === "PageDown" ? 1 : -1;
      const ty = parts.y;
      const tm = parts.m + step;
      const first = new Date(ty, tm, 1);
      const day = Math.min(parts.d, daysInMonth(first.getFullYear(), first.getMonth()));
      target = new Date(first.getFullYear(), first.getMonth(), day);
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const ty = target.getFullYear();
    const tm = target.getMonth();
    const td = target.getDate();
    this.viewYear = ty;
    this.viewMonth = tm;
    this.focusIso = toIso(ty, tm, td);
    this._render();
    this._position();
    const targetEl = this.el.querySelector(".dp-day.is-focus");
    if (targetEl) targetEl.focus({ preventScroll: true });
  }

  _render() {
    const today = todayParts();
    const todayIso = toIso(today.y, today.m, today.d);
    const selected = fromIso(this.selectedIso);

    let title;
    if (this.view === "days") {
      title = `Tháng ${this.viewMonth + 1}, ${this.viewYear}`;
    } else {
      title = String(this.viewYear);
    }
    const navPrevLabel = this.view === "days" ? "Tháng trước" : "Năm trước";
    const navNextLabel = this.view === "days" ? "Tháng sau" : "Năm sau";
    const titleLabel = this.view === "days" ? "Chọn tháng và năm" : "Quay lại chọn ngày";

    let head = `
      <div class="dp-head">
        <button type="button" class="dp-nav" data-act="prev" aria-label="${navPrevLabel}">
          <i data-lucide="chevron-left" class="ui-icon" aria-hidden="true"></i>
        </button>
        <button type="button" class="dp-title" data-act="toggle-view" aria-label="${titleLabel}">
          <span>${title}</span>
          <i data-lucide="${this.view === "days" ? "chevron-down" : "chevron-up"}" class="ui-icon" aria-hidden="true"></i>
        </button>
        <button type="button" class="dp-nav" data-act="next" aria-label="${navNextLabel}">
          <i data-lucide="chevron-right" class="ui-icon" aria-hidden="true"></i>
        </button>
      </div>`;

    let body;
    if (this.view === "days") {
      const y = this.viewYear;
      const m = this.viewMonth;
      const firstOffset = (new Date(y, m, 1).getDay() + 6) % 7;
      const total = daysInMonth(y, m);
      const cellCount = Math.ceil((firstOffset + total) / 7) * 7;
      const focusIso = this.focusIso || this.selectedIso || todayIso;
      let cells = "";
      for (let i = 0; i < cellCount; i += 1) {
        const date = new Date(y, m, 1 - firstOffset + i);
        const cy = date.getFullYear();
        const cm = date.getMonth();
        const cd = date.getDate();
        const iso = toIso(cy, cm, cd);
        const cls = ["dp-day"];
        if (cm !== m) cls.push("is-outside");
        if (iso === this.selectedIso) cls.push("is-selected");
        if (iso === todayIso) cls.push("is-today");
        if (iso === focusIso) cls.push("is-focus");
        cells += `<button type="button" class="${cls.join(" ")}" data-iso="${iso}" tabindex="${
          iso === focusIso ? "0" : "-1"
        }" aria-label="${cd} tháng ${cm + 1}, ${cy}"${
          iso === todayIso ? ' aria-current="date"' : ""
        }${iso === this.selectedIso ? ' aria-pressed="true"' : ""}>${cd}</button>`;
      }
      body = `
        <div class="dp-weekdays" aria-hidden="true">${WEEKDAYS.map((d) => `<span>${d}</span>`).join("")}</div>
        <div class="dp-grid">${cells}</div>`;
    } else {
      let months = "";
      for (let m = 0; m < 12; m += 1) {
        const cls = ["dp-month"];
        if (selected && selected.y === this.viewYear && selected.m === m) cls.push("is-selected");
        if (today.y === this.viewYear && today.m === m) cls.push("is-current");
        months += `<button type="button" class="${cls.join(" ")}" data-month="${m}" aria-label="${
          MONTH_NAMES[m]
        } ${this.viewYear}"${selected && selected.y === this.viewYear && selected.m === m ? ' aria-pressed="true"' : ""}>${
          MONTH_NAMES[m]
        }</button>`;
      }
      body = `<div class="dp-months">${months}</div>`;
    }

    const foot = `
      <div class="dp-foot">
        <button type="button" class="dp-link" data-act="clear">Xóa</button>
        <button type="button" class="dp-link dp-link-primary" data-act="today">Hôm nay</button>
      </div>`;

    this.el.innerHTML = head + body + foot;
    if (typeof window !== "undefined" && window.lucide?.createIcons) {
      window.lucide.createIcons({ attrs: { "stroke-width": 1.8 } });
    }
  }

  _position() {
    if (!this.el) return;
    if (this.el.hidden) return;
    const rect = this.anchorEl.getBoundingClientRect();
    const pop = this.el;
    pop.style.maxHeight = "";
    pop.style.left = "0px";
    pop.style.top = "0px";
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 6;

    let left = rect.right - pw;
    left = Math.max(margin, Math.min(left, vw - pw - margin));

    let top = rect.bottom + gap;
    if (top + ph > vh - margin) {
      const above = rect.top - gap - ph;
      if (above >= margin) {
        top = above;
      } else {
        const maxH = vh - margin * 2;
        pop.style.maxHeight = `${maxH}px`;
        top = Math.max(margin, Math.min(top, vh - maxH - margin));
      }
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  destroy() {
    this.close();
    document.removeEventListener("pointerdown", this._onDocPointerDown, true);
    window.removeEventListener("resize", this._onReposition);
    window.removeEventListener("scroll", this._onReposition, true);
    if (this.el) {
      this.el.remove();
      this.el = null;
    }
  }
}
