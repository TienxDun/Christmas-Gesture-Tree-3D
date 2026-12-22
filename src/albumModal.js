import { createMemoryCanvas, createCardBackCanvas, invalidateMemoryCache } from "./photoGenerator.js?v=album1";
import { createIconEl, refreshIcons } from "./icons.js?v=lucide1";
import {
  WISH_PRESETS,
  MAX_WISH_LEN,
  formatDateInputToDisplay,
  parseDisplayDateToInput,
} from "./memoryStore.js?v=album1";

export class AlbumModal {
  constructor({
    modalEl,
    getMemories,
    getHideDefaults,
    hasUserPhotos,
    getFrameStyle,
    onAddFiles,
    onReplaceImage,
    onUpdateMemory,
    onMoveMemory,
    onDeleteMemory,
    onToggleHideDefaults,
    onResetDefaults,
  }) {
    this.modalEl = modalEl;
    this.getMemories = getMemories;
    this.getHideDefaults = getHideDefaults;
    this.hasUserPhotos = hasUserPhotos || (() => getMemories().some((m) => m.isUser));
    this.getFrameStyle = getFrameStyle;
    this.onAddFiles = onAddFiles;
    this.onReplaceImage = onReplaceImage;
    this.onUpdateMemory = onUpdateMemory;
    this.onMoveMemory = onMoveMemory;
    this.onDeleteMemory = onDeleteMemory;
    this.onToggleHideDefaults = onToggleHideDefaults;
    this.onResetDefaults = onResetDefaults;

    this.selectedId = null;
    this.previewBack = false;
    this.updateTimer = null;
    this.pendingUpdate = null;

    this.btnClose = modalEl.querySelector("#btn-album-close");
    this.saveStatus = modalEl.querySelector("#album-save-status");
    this.dropzone = modalEl.querySelector("#album-dropzone");
    this.btnPickFiles = modalEl.querySelector("#btn-album-pick");
    this.fileInput = modalEl.querySelector("#album-file-input");
    this.replaceInput = modalEl.querySelector("#album-replace-input");
    this.hideDefaultsWrap = modalEl.querySelector("#album-hide-defaults-wrap");
    this.hideDefaultsToggle = modalEl.querySelector("#album-hide-defaults");
    this.btnReset = modalEl.querySelector("#btn-album-reset");
    this.listEl = modalEl.querySelector("#album-list");
    this.countEl = modalEl.querySelector("#album-count");

    this.previewCanvas = modalEl.querySelector("#album-preview-canvas");
    this.btnPrev = modalEl.querySelector("#btn-album-prev");
    this.btnNext = modalEl.querySelector("#btn-album-next");
    this.btnFlipPreview = modalEl.querySelector("#btn-album-flip-preview");
    this.btnReplacePhoto = modalEl.querySelector("#btn-album-replace-photo");

    this.inputTitle = modalEl.querySelector("#album-input-title");
    this.inputDate = modalEl.querySelector("#album-input-date");
    this.datePickerWrap = modalEl.querySelector("#btn-album-date-picker");
    this.inputDatePicker = modalEl.querySelector("#album-input-date-picker");
    this.inputWish = modalEl.querySelector("#album-input-wish");
    this.wishCounter = modalEl.querySelector("#album-wish-counter");
    this.wishChipsEl = modalEl.querySelector("#album-wish-chips");

    this._renderWishPresets();
    this._bindEvents();
  }

  _renderWishPresets() {
    this.wishChipsEl.innerHTML = "";
    WISH_PRESETS.forEach((text) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wish-chip";
      btn.textContent = text;
      btn.addEventListener("click", () => {
        if (!this.selectedId) return;
        this.inputWish.value = text;
        this.previewBack = true;
        this._syncFlipLabel();
        this._updateWishCounter();
        this._scheduleUpdate({ wish: text });
      });
      this.wishChipsEl.appendChild(btn);
    });
  }

  _bindEvents() {
    this.btnClose.addEventListener("click", () => this.close());
    this.modalEl.addEventListener("click", (e) => {
      if (e.target === this.modalEl) this.close();
    });

    this.btnPickFiles.addEventListener("click", () => this.fileInput.click());
    this.fileInput.addEventListener("change", async () => {
      const files = Array.from(this.fileInput.files || []).filter((f) => f.type.startsWith("image/"));
      this.fileInput.value = "";
      if (files.length === 0) return;
      const firstId = await this.onAddFiles(files);
      if (firstId) this.selectedId = firstId;
      this.refresh();
    });

    // Drag & Drop multi-photo upload
    ["dragenter", "dragover"].forEach((evt) => {
      this.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dropzone.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      this.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dropzone.classList.remove("is-dragover");
      });
    });
    this.dropzone.addEventListener("drop", async (e) => {
      const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith("image/"));
      if (files.length === 0) return;
      const firstId = await this.onAddFiles(files);
      if (firstId) this.selectedId = firstId;
      this.refresh();
    });

    this.hideDefaultsToggle.addEventListener("change", () => {
      this._flushPendingUpdate();
      this.onToggleHideDefaults(this.hideDefaultsToggle.checked);
      this.refresh();
    });

    this.btnReset.addEventListener("click", () => {
      if (window.confirm("Bạn có chắc muốn quay về 8 ảnh mẫu ban đầu?")) {
        this._flushPendingUpdate();
        this.selectedId = null;
        this.previewBack = false;
        this.onResetDefaults();
        this.refresh();
      }
    });

    this.btnPrev.addEventListener("click", () => this._stepSelection(-1));
    this.btnNext.addEventListener("click", () => this._stepSelection(1));

    this.btnFlipPreview.addEventListener("click", () => {
      this.previewBack = !this.previewBack;
      this._syncFlipLabel();
      this._renderPreview();
    });

    this.btnReplacePhoto.addEventListener("click", () => {
      if (!this.selectedId) return;
      this.replaceInput.click();
    });
    this.replaceInput.addEventListener("change", async () => {
      const file = this.replaceInput.files?.[0];
      this.replaceInput.value = "";
      if (!file || !file.type.startsWith("image/") || !this.selectedId) return;
      await this.onReplaceImage(this.selectedId, file);
      this.refresh();
    });

    this.inputTitle.addEventListener("input", () => {
      if (!this.selectedId) return;
      this.previewBack = false;
      this._syncFlipLabel();
      this._scheduleUpdate({ title: this.inputTitle.value });
    });

    this.inputDate.addEventListener("input", () => {
      if (!this.selectedId) return;
      this.previewBack = false;
      this._syncFlipLabel();
      const iso = parseDisplayDateToInput(this.inputDate.value);
      if (iso) this.inputDatePicker.value = iso;
      this._scheduleUpdate({ date: this.inputDate.value });
    });

    this.datePickerWrap.addEventListener("click", () => {
      if (this.inputDatePicker.disabled) return;
      if (typeof this.inputDatePicker.showPicker === "function") {
        try {
          this.inputDatePicker.showPicker();
        } catch {
          // Overlaid native input handles click automatically as fallback
        }
      }
    });

    this.inputDatePicker.addEventListener("change", () => {
      if (!this.selectedId || !this.inputDatePicker.value) return;
      const display = formatDateInputToDisplay(this.inputDatePicker.value);
      if (display) {
        this.previewBack = false;
        this._syncFlipLabel();
        this.inputDate.value = display;
        this._scheduleUpdate({ date: display });
      }
    });

    this.inputWish.addEventListener("input", () => {
      if (!this.selectedId) return;
      this.previewBack = true;
      this._syncFlipLabel();
      this._updateWishCounter();
      this._scheduleUpdate({ wish: this.inputWish.value });
    });
  }

  _stepSelection(delta) {
    const memories = this.getMemories();
    if (memories.length <= 1) return;
    this._flushPendingUpdate();
    const cur = memories.findIndex((m) => m.id === this.selectedId);
    const next = (cur + delta + memories.length) % memories.length;
    this.selectedId = memories[next].id;
    this.previewBack = false;
    this.refresh(true);
  }

  _flushPendingUpdate() {
    clearTimeout(this.updateTimer);
    this.updateTimer = null;
    if (!this.pendingUpdate) return;
    const { id, patch } = this.pendingUpdate;
    this.pendingUpdate = null;
    this.onUpdateMemory(id, patch);
  }

  _scheduleUpdate(patch) {
    const id = this.selectedId;
    const memories = this.getMemories();
    const target = memories.find((m) => m.id === id);
    if (!target) return;

    // Update preview immediately for snappy typing feedback
    Object.assign(target, patch);
    invalidateMemoryCache(id);
    this._renderPreview(target);
    this._updateListItemText(id, target);
    this.setSaveStatus("Đang lưu…");

    const mergedPatch =
      this.pendingUpdate && this.pendingUpdate.id === id
        ? { ...this.pendingUpdate.patch, ...patch }
        : { ...patch };
    if (this.pendingUpdate && this.pendingUpdate.id !== id) {
      this._flushPendingUpdate();
    }
    this.pendingUpdate = { id, patch: mergedPatch };

    clearTimeout(this.updateTimer);
    this.updateTimer = setTimeout(() => {
      this._flushPendingUpdate();
    }, 120);
  }

  _updateListItemText(id, mem) {
    const itemEl = this.listEl.querySelector(`.album-item[data-id="${CSS.escape(id)}"]`);
    if (!itemEl) return;
    const tEl = itemEl.querySelector(".album-item-title");
    const dEl = itemEl.querySelector(".album-item-date");
    if (tEl) tEl.textContent = mem.title || "Chưa đặt tên";
    if (dEl) dEl.textContent = mem.date || "Không ghi ngày";
  }

  _updateWishCounter() {
    this.wishCounter.textContent = `${this.inputWish.value.length}/${MAX_WISH_LEN}`;
  }

  _syncFlipLabel() {
    const labelEl = this.btnFlipPreview.querySelector(".btn-text");
    if (labelEl) {
      labelEl.textContent = this.previewBack ? "Xem mặt trước" : "Lật xem mặt sau";
    } else {
      this.btnFlipPreview.textContent = this.previewBack ? "Xem mặt trước" : "Lật xem mặt sau";
    }
    this.btnFlipPreview.setAttribute("aria-pressed", String(this.previewBack));
  }

  setSaveStatus(text) {
    if (this.saveStatus) {
      this.saveStatus.textContent = text;
    }
  }

  isOpen() {
    return !this.modalEl.hidden;
  }

  open(focusMemoryId = null) {
    this.modalEl.hidden = false;
    document.body.classList.add("is-album-open");
    if (focusMemoryId) {
      this.selectedId = focusMemoryId;
    }
    this.previewBack = false;
    this.refresh(true);
  }

  close() {
    this._flushPendingUpdate();
    this.modalEl.hidden = true;
    document.body.classList.remove("is-album-open");
  }

  refresh(scrollSelected = false) {
    const memories = this.getMemories();
    const hasUser = Boolean(this.hasUserPhotos());
    const hideDefaults = Boolean(this.getHideDefaults());
    this.hideDefaultsWrap.hidden = !hasUser;
    this.hideDefaultsToggle.checked = hideDefaults;
    this.countEl.textContent = hideDefaults && hasUser
      ? `${memories.length} ảnh của tôi`
      : `${memories.length} tấm ảnh`;

    if (!this.selectedId || !memories.some((m) => m.id === this.selectedId)) {
      this.selectedId = memories[0]?.id || null;
    }

    const canStep = memories.length > 1;
    this.btnPrev.disabled = !canStep;
    this.btnNext.disabled = !canStep;

    this._renderList(memories, hasUser);
    this._syncEditorFields(memories);
    this._syncFlipLabel();
    this._renderPreview();

    if (scrollSelected && this.selectedId) {
      const selEl = this.listEl.querySelector(`.album-item[data-id="${CSS.escape(this.selectedId)}"]`);
      if (selEl) {
        selEl.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  }

  _renderList(memories, showSampleBadge = false) {
    const frameStyle = this.getFrameStyle();
    this.listEl.innerHTML = "";
    memories.forEach((mem, idx) => {
      const li = document.createElement("li");
      li.className = "album-item" + (mem.id === this.selectedId ? " is-selected" : "");
      li.dataset.id = mem.id;

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "album-item-main";
      selectBtn.addEventListener("click", () => {
        this._flushPendingUpdate();
        this.selectedId = mem.id;
        this.previewBack = false;
        this.refresh();
      });

      const thumb = document.createElement("img");
      thumb.className = "album-item-thumb";
      thumb.alt = mem.title || "Ảnh kỷ niệm";
      if (mem.imageDataUrl) {
        thumb.src = mem.imageDataUrl;
      } else {
        const preview = createMemoryCanvas(mem, frameStyle);
        thumb.src = preview.toDataURL("image/jpeg", 0.6);
      }

      const info = document.createElement("span");
      info.className = "album-item-info";
      const title = document.createElement("strong");
      title.className = "album-item-title";
      title.textContent = mem.title || "Chưa đặt tên";
      const meta = document.createElement("span");
      meta.className = "album-item-meta";
      const date = document.createElement("span");
      date.className = "album-item-date";
      date.textContent = mem.date || "Không ghi ngày";
      meta.appendChild(date);
      if (showSampleBadge && !mem.isUser) {
        const badge = document.createElement("span");
        badge.className = "album-badge-sample";
        badge.textContent = "Mẫu";
        meta.appendChild(badge);
      }
      info.append(title, meta);

      selectBtn.append(thumb, info);

      const actions = document.createElement("span");
      actions.className = "album-item-actions";

      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "album-icon-btn";
      upBtn.title = "Đưa lên trước";
      upBtn.setAttribute("aria-label", "Đưa ảnh lên trước");
      upBtn.appendChild(createIconEl("arrow-up"));
      upBtn.disabled = idx === 0;
      upBtn.addEventListener("click", () => {
        this._flushPendingUpdate();
        this.onMoveMemory(mem.id, -1);
        this.refresh(true);
      });

      const downBtn = document.createElement("button");
      downBtn.type = "button";
      downBtn.className = "album-icon-btn";
      downBtn.title = "Đưa xuống sau";
      downBtn.setAttribute("aria-label", "Đưa ảnh xuống sau");
      downBtn.appendChild(createIconEl("arrow-down"));
      downBtn.disabled = idx === memories.length - 1;
      downBtn.addEventListener("click", () => {
        this._flushPendingUpdate();
        this.onMoveMemory(mem.id, 1);
        this.refresh(true);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "album-icon-btn is-danger";
      delBtn.title = "Xóa tấm ảnh này";
      delBtn.setAttribute("aria-label", "Xóa tấm ảnh này");
      delBtn.appendChild(createIconEl("trash-2"));
      delBtn.disabled = memories.length <= 1;
      delBtn.addEventListener("click", () => {
        this._flushPendingUpdate();
        this.onDeleteMemory(mem.id);
        this.refresh();
      });

      actions.append(upBtn, downBtn, delBtn);
      li.append(selectBtn, actions);
      this.listEl.appendChild(li);
    });
    refreshIcons();
  }

  _syncEditorFields(memories) {
    const active = memories.find((m) => m.id === this.selectedId);
    const disabled = !active;
    this.inputTitle.disabled = disabled;
    this.inputDate.disabled = disabled;
    this.inputDatePicker.disabled = disabled;
    this.inputWish.disabled = disabled;
    this.btnReplacePhoto.disabled = disabled;
    this.btnFlipPreview.disabled = disabled;

    if (!active) {
      this.inputTitle.value = "";
      this.inputDate.value = "";
      this.inputDatePicker.value = "";
      this.inputWish.value = "";
      this._updateWishCounter();
      return;
    }

    this.inputTitle.value = active.title || "";
    this.inputDate.value = active.date || "";
    this.inputDatePicker.value = parseDisplayDateToInput(active.date || "");
    this.inputWish.value = active.wish || "";
    this._updateWishCounter();
  }

  _renderPreview(overrideMem = null) {
    const active = overrideMem || this.getMemories().find((m) => m.id === this.selectedId);
    const ctx = this.previewCanvas.getContext("2d");
    const cw = this.previewCanvas.width;
    const ch = this.previewCanvas.height;
    ctx.clearRect(0, 0, cw, ch);
    if (!active) return;

    const frameStyle = this.getFrameStyle();
    const src = this.previewBack
      ? createCardBackCanvas(active, frameStyle)
      : createMemoryCanvas(active, frameStyle);
    ctx.drawImage(src, 0, 0, cw, ch);
  }
}
