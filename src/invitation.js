// Pure invitation helpers shared by the composer, share codec, and receiver experience.

export const INVITATION_STYLES = [
  {
    id: "velvet",
    name: "Đỏ Nhung & Sáp Vàng",
    note: "Nhung đỏ · sáp vàng nổi · chữ serif cổ điển",
    swatches: ["#8c1a20", "#b98a4a", "#fbf3e5"],
  },
  {
    id: "emerald",
    name: "Xanh Ngọc & Vàng Champagne",
    note: "Giấy lục bảo · khung viền đôi · hoạ tiết thông",
    swatches: ["#16493b", "#dcbf82", "#f1e7d2"],
  },
  {
    id: "rose",
    name: "Hồng Pha Lê",
    note: "Hồng sugarplum · nhũ bạc · bông tuyết pha lê",
    swatches: ["#a13f60", "#cf8fa8", "#fff8fa"],
  },
  {
    id: "aurora",
    name: "Cực Quang Băng",
    note: "Xanh băng – tím lam · tuyết bạc · kính mờ",
    swatches: ["#aee8e0", "#5f7fb8", "#0d2335"],
  },
];

export const INVITATION_LIMITS = {
  to: 24,
  title: 40,
  message: 180,
  from: 24,
};

export const INVITATION_DEFAULTS = {
  style: "velvet",
  to: "",
  title: "Giáng Sinh An Lành",
  message:
    "Mình trân trọng mời bạn ghé thăm cây thông ký ức — nơi lưu giữ những khoảnh khắc ấm áp của mùa Noel này.",
  from: "",
};

export function isInvitationStyle(value) {
  return INVITATION_STYLES.some((style) => style.id === value);
}

export function clampInvitationText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function normalizeInvitation(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const invitation = {
    style: isInvitationStyle(raw.style) ? raw.style : "velvet",
    to: clampInvitationText(raw.to, INVITATION_LIMITS.to),
    title: clampInvitationText(raw.title, INVITATION_LIMITS.title),
    message: clampInvitationText(raw.message, INVITATION_LIMITS.message),
    from: clampInvitationText(raw.from, INVITATION_LIMITS.from),
  };
  if (!invitation.to && !invitation.title && !invitation.message && !invitation.from) return null;
  return invitation;
}

// Display-ready invitation: fills empty fields with gentle defaults so a card is never blank.
export function invitationForDisplay(raw) {
  const style =
    raw && typeof raw === "object" && isInvitationStyle(raw.style) ? raw.style : INVITATION_DEFAULTS.style;
  const invitation = normalizeInvitation(raw) || { ...INVITATION_DEFAULTS };
  return {
    style,
    to: invitation.to || "bạn",
    title: invitation.title || INVITATION_DEFAULTS.title,
    message: invitation.message || INVITATION_DEFAULTS.message,
    from: invitation.from || "Một người bạn",
  };
}
