import test from "node:test";
import assert from "node:assert/strict";
import {
  dataUrlToBlob,
  uploadSharePhoto,
  uploadShareAlbum,
  createShareAlbum,
  fetchShareAlbum,
  fetchShareRecord,
  memoryFromSharePayload,
} from "../src/photoShare.js";
import { SHARE_UPLOAD_ENDPOINT } from "../src/shareConfig.js";

const ENDPOINT = "https://christmas-photo-share.example.workers.dev";
const ORIGIN = new URL(SHARE_UPLOAD_ENDPOINT).origin;
const STORED_URL = `${ORIGIN}/i/0123456789abcdef0123456789abcdef`;
const SECOND_URL = `${ORIGIN}/i/${"b".repeat(32)}`;
const SHARE_CODE = "bdcd08eaa617";

test("dataUrlToBlob decodes base64 and URI-encoded payloads", async () => {
  const b64 = Buffer.from("hello-photo").toString("base64");
  const blob = dataUrlToBlob(`data:image/jpeg;base64,${b64}`);
  assert.equal(blob.type, "image/jpeg");
  assert.equal(Buffer.from(await blob.arrayBuffer()).toString("utf8"), "hello-photo");

  const uriBlob = dataUrlToBlob("data:text/plain,hello%20world");
  assert.equal(uriBlob.type, "text/plain");
  assert.equal(await uriBlob.text(), "hello world");

  assert.throws(() => dataUrlToBlob("not-a-data-url"));
  assert.throws(() => dataUrlToBlob(null));
});

test("uploadSharePhoto posts the image as multipart form data and returns the hosted URL", async () => {
  let captured = null;
  const fetchImpl = async (url, init) => {
    captured = { url, init };
    return { ok: true, json: async () => ({ url: STORED_URL }) };
  };
  const dataUrl = `data:image/jpeg;base64,${Buffer.from("photo-bytes").toString("base64")}`;
  const result = await uploadSharePhoto(dataUrl, ENDPOINT, fetchImpl);

  assert.equal(result, STORED_URL);
  assert.equal(captured.url, ENDPOINT);
  assert.equal(captured.init.method, "POST");
  assert.ok(captured.init.body instanceof FormData);
  const file = captured.init.body.get("file");
  assert.ok(file);
  assert.equal(file.type, "image/jpeg");
  assert.equal(file.name, "ky-niem-giang-sinh.jpg");
  assert.equal(Buffer.from(await file.arrayBuffer()).toString("utf8"), "photo-bytes");
});

test("uploadSharePhoto accepts https or localhost endpoints only", async () => {
  const dataUrl = `data:image/jpeg;base64,${Buffer.from("x").toString("base64")}`;
  await assert.rejects(() => uploadSharePhoto(dataUrl, "", async () => ({ ok: true })), /Chưa bật chia sẻ/);
  await assert.rejects(
    () => uploadSharePhoto(dataUrl, "http://insecure.example/upload", async () => ({ ok: true })),
    /Chưa bật chia sẻ/
  );

  const result = await uploadSharePhoto(
    dataUrl,
    "http://localhost:8787/",
    async () => ({ ok: true, json: async () => ({ url: STORED_URL }) })
  );
  assert.equal(result, STORED_URL);
});

test("uploadSharePhoto reports network, server, and invalid-response failures", async () => {
  const dataUrl = `data:image/jpeg;base64,${Buffer.from("x").toString("base64")}`;

  await assert.rejects(
    () => uploadSharePhoto(dataUrl, ENDPOINT, async () => { throw new Error("offline"); }),
    /Không kết nối được máy chủ chia sẻ/
  );

  await assert.rejects(
    () => uploadSharePhoto(dataUrl, ENDPOINT, async () => ({ ok: false, json: async () => ({ error: "upstream_failed" }) })),
    /Máy chủ chia sẻ chưa tải được ảnh lên/
  );

  await assert.rejects(
    () => uploadSharePhoto(dataUrl, ENDPOINT, async () => ({ ok: true, json: async () => ({ url: "https://evil.example/x.jpg" }) })),
    /Máy chủ chia sẻ chưa tải được ảnh lên/
  );

  await assert.rejects(
    () => uploadSharePhoto(dataUrl, ENDPOINT, async () => ({ ok: true, json: async () => { throw new Error("bad json"); } })),
    /Máy chủ chia sẻ chưa tải được ảnh lên/
  );
});

test("uploadShareAlbum uploads every photo in order and reports progress", async () => {
  const seen = [];
  const origin = new URL(SHARE_UPLOAD_ENDPOINT).origin;
  const fetchImpl = async (url, init) => {
    const file = init.body.get("file");
    seen.push(Buffer.from(await file.arrayBuffer()).toString("utf8"));
    const id = seen.length.toString(16).padStart(32, "0");
    return { ok: true, json: async () => ({ url: `${origin}/i/${id}` }) };
  };
  const dataUrl = (text) => `data:image/jpeg;base64,${Buffer.from(text).toString("base64")}`;
  const progress = [];
  const result = await uploadShareAlbum(
    [
      { imageDataUrl: dataUrl("first"), title: "Một", date: "24.12.2025", wish: "Chúc vui" },
      { imageDataUrl: dataUrl("second"), title: "Hai", date: "", wish: "" },
    ],
    { endpoint: ENDPOINT, fetchImpl, onProgress: (done, total) => progress.push(`${done}/${total}`) }
  );

  assert.deepEqual(seen, ["first", "second"]);
  assert.deepEqual(progress, ["1/2", "2/2"]);
  assert.deepEqual(result, [
    { imageUrl: `${origin}/i/${"1".padStart(32, "0")}`, title: "Một", date: "24.12.2025", wish: "Chúc vui" },
    { imageUrl: `${origin}/i/${"2".padStart(32, "0")}`, title: "Hai", date: "", wish: "" },
  ]);
});

test("uploadShareAlbum rejects empty albums and stops on the first failed upload", async () => {
  const dataUrl = `data:image/jpeg;base64,${Buffer.from("x").toString("base64")}`;
  const item = { imageDataUrl: dataUrl, title: "Ảnh", date: "", wish: "" };

  await assert.rejects(
    () => uploadShareAlbum([], { endpoint: ENDPOINT, fetchImpl: async () => { throw new Error("should not upload"); } }),
    /Chưa có ảnh nào/
  );

  let calls = 0;
  const failing = async () => {
    calls += 1;
    if (calls === 2) return { ok: false, json: async () => ({ error: "boom" }) };
    return { ok: true, json: async () => ({ url: STORED_URL }) };
  };
  await assert.rejects(
    () => uploadShareAlbum([item, item, item], { endpoint: ENDPOINT, fetchImpl: failing }),
    /Máy chủ chia sẻ chưa tải được ảnh lên/
  );
  assert.equal(calls, 2);
});

test("memoryFromSharePayload builds a display-ready memory with a unique id per photo", () => {
  const fakeImg = { width: 800, height: 600 };
  const payload = { title: "Kỷ niệm", date: "24.12.2025", wish: "Chúc mừng Giáng sinh" };
  assert.deepEqual(memoryFromSharePayload(payload, fakeImg), {
    id: "shared-photo-0",
    title: "Kỷ niệm",
    date: "24.12.2025",
    wish: "Chúc mừng Giáng sinh",
    img: fakeImg,
    isUser: true,
  });
  assert.equal(memoryFromSharePayload(payload, fakeImg, 2).id, "shared-photo-2");
});

test("createShareAlbum posts the album JSON to /s and returns the short code", async () => {
  let captured = null;
  const fetchImpl = async (url, init) => {
    captured = { url, init };
    return { ok: true, status: 200, json: async () => ({ code: SHARE_CODE }) };
  };
  const items = [
    { imageUrl: STORED_URL, title: "Một", date: "24.12.2025", wish: "Chúc vui" },
    { imageUrl: SECOND_URL, title: "Hai", date: "", wish: "" },
  ];
  const code = await createShareAlbum(items, { endpoint: `${ENDPOINT}/`, fetchImpl });
  assert.equal(code, SHARE_CODE);
  assert.equal(captured.url, `${ENDPOINT}/s`);
  assert.equal(captured.init.method, "POST");
  assert.equal(captured.init.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(captured.init.body), {
    v: 2,
    p: [
      { i: STORED_URL, t: "Một", d: "24.12.2025", w: "Chúc vui" },
      { i: SECOND_URL, t: "Hai", d: "", w: "" },
    ],
  });
});

test("createShareAlbum rejects bad input and server failures", async () => {
  const good = { imageUrl: STORED_URL, title: "Ảnh", date: "", wish: "" };
  let called = false;
  const fetchImpl = async () => {
    called = true;
    return { ok: true, json: async () => ({ code: SHARE_CODE }) };
  };

  await assert.rejects(() => createShareAlbum([], { endpoint: ENDPOINT, fetchImpl }), /Chưa có ảnh nào/);
  await assert.rejects(
    () => createShareAlbum([good, { imageUrl: "https://evil.example/x.jpg" }], { endpoint: ENDPOINT, fetchImpl }),
    /Ảnh chia sẻ không hợp lệ/
  );
  await assert.rejects(
    () => createShareAlbum(Array.from({ length: 41 }, () => good), { endpoint: ENDPOINT, fetchImpl }),
    /tối đa/
  );
  await assert.rejects(() => createShareAlbum([good], { endpoint: "", fetchImpl }), /Chưa bật chia sẻ/);
  assert.equal(called, false);

  await assert.rejects(
    () => createShareAlbum([good], { endpoint: ENDPOINT, fetchImpl: async () => { throw new Error("offline"); } }),
    /Không kết nối được máy chủ chia sẻ/
  );
  await assert.rejects(
    () => createShareAlbum([good], { endpoint: ENDPOINT, fetchImpl: async () => ({ ok: false, json: async () => ({ error: "invalid_album" }) }) }),
    /chưa tạo được link ngắn/
  );
  await assert.rejects(
    () => createShareAlbum([good], { endpoint: ENDPOINT, fetchImpl: async () => ({ ok: true, json: async () => ({ code: "short" }) }) }),
    /chưa tạo được link ngắn/
  );
  await assert.rejects(
    () => createShareAlbum([good], { endpoint: ENDPOINT, fetchImpl: async () => ({ ok: true, json: async () => { throw new Error("bad json"); } }) }),
    /chưa tạo được link ngắn/
  );
});

test("fetchShareAlbum loads and validates an album by its short code", async () => {
  let captured = null;
  const album = { v: 2, p: [{ i: STORED_URL, t: "Thư", d: "24.12.2025", w: "Chúc vui" }, { i: SECOND_URL, t: "Hai", d: "", w: "" }] };
  const result = await fetchShareAlbum(SHARE_CODE, {
    endpoint: `${ENDPOINT}/`,
    fetchImpl: async (url, init) => {
      captured = { url, init };
      return { ok: true, status: 200, json: async () => album };
    },
  });
  assert.equal(captured.url, `${ENDPOINT}/s/${SHARE_CODE}`);
  assert.equal(captured.init.method, "GET");
  assert.deepEqual(result, [
    { imageUrl: STORED_URL, title: "Thư", date: "24.12.2025", wish: "Chúc vui" },
    { imageUrl: SECOND_URL, title: "Hai", date: "", wish: "" },
  ]);
});

test("fetchShareAlbum reports invalid codes, missing albums, and failures", async () => {
  let called = false;
  const spy = async () => {
    called = true;
    return { ok: true, status: 200, json: async () => ({}) };
  };
  await assert.rejects(() => fetchShareAlbum("short", { endpoint: ENDPOINT, fetchImpl: spy }), /Link chia sẻ không hợp lệ/);
  await assert.rejects(() => fetchShareAlbum(null, { endpoint: ENDPOINT, fetchImpl: spy }), /Link chia sẻ không hợp lệ/);
  await assert.rejects(() => fetchShareAlbum(SHARE_CODE, { endpoint: "", fetchImpl: spy }), /Chưa bật chia sẻ/);
  assert.equal(called, false);

  await assert.rejects(
    () => fetchShareAlbum(SHARE_CODE, { endpoint: ENDPOINT, fetchImpl: async () => { throw new Error("offline"); } }),
    /Không kết nối được máy chủ chia sẻ/
  );
  await assert.rejects(
    () => fetchShareAlbum(SHARE_CODE, { endpoint: ENDPOINT, fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({ error: "not_found" }) }) }),
    /không tồn tại/
  );
  await assert.rejects(
    () => fetchShareAlbum(SHARE_CODE, { endpoint: ENDPOINT, fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({ error: "storage_unavailable" }) }) }),
    /Không tải được nội dung chia sẻ/
  );
  await assert.rejects(
    () => fetchShareAlbum(SHARE_CODE, { endpoint: ENDPOINT, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ v: 2, p: [{ i: "https://evil.example/x.jpg" }] }) }) }),
    /Link chia sẻ không hợp lệ/
  );
  await assert.rejects(
    () => fetchShareAlbum(SHARE_CODE, { endpoint: ENDPOINT, fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error("bad json"); } }) }),
    /Link chia sẻ không hợp lệ/
  );
});

test("createShareAlbum attaches a normalized invitation when provided", async () => {
  let captured = null;
  const fetchImpl = async (url, init) => {
    captured = { url, init };
    return { ok: true, status: 200, json: async () => ({ code: SHARE_CODE }) };
  };
  const good = { imageUrl: STORED_URL, title: "Một", date: "", wish: "" };
  const code = await createShareAlbum([good], {
    endpoint: ENDPOINT,
    fetchImpl,
    invitation: {
      style: "emerald",
      to: "  Minh ",
      title: "Giáng Sinh An Lành",
      message: "Mời bạn ghé cây thông nhé",
      from: "An",
    },
  });
  assert.equal(code, SHARE_CODE);
  assert.deepEqual(JSON.parse(captured.init.body), {
    v: 2,
    p: [{ i: STORED_URL, t: "Một", d: "", w: "" }],
    inv: {
      style: "emerald",
      to: "Minh",
      title: "Giáng Sinh An Lành",
      message: "Mời bạn ghé cây thông nhé",
      from: "An",
    },
  });

  await createShareAlbum([good], { endpoint: ENDPOINT, fetchImpl, invitation: { to: "   " } });
  assert.equal("inv" in JSON.parse(captured.init.body), false);
});

test("fetchShareRecord returns photos together with the invitation and fetchShareAlbum keeps its shape", async () => {
  const album = {
    v: 2,
    p: [{ i: STORED_URL, t: "Thư", d: "24.12.2025", w: "Chúc vui" }],
    inv: { style: "velvet", to: "Minh", title: "Mời", message: "Ghé chơi", from: "An" },
  };
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => album });
  const record = await fetchShareRecord(SHARE_CODE, { endpoint: ENDPOINT, fetchImpl });
  assert.equal(record.items.length, 1);
  assert.deepEqual(record.invitation, {
    style: "velvet",
    to: "Minh",
    title: "Mời",
    message: "Ghé chơi",
    from: "An",
  });
  const items = await fetchShareAlbum(SHARE_CODE, { endpoint: ENDPOINT, fetchImpl });
  assert.deepEqual(items, record.items);
  await assert.rejects(() => fetchShareRecord("short", { endpoint: ENDPOINT, fetchImpl }), /Link chia sẻ không hợp lệ/);
});

test("share upload endpoint is either empty or an https Worker URL", () => {
  assert.equal(typeof SHARE_UPLOAD_ENDPOINT, "string");
  assert.match(SHARE_UPLOAD_ENDPOINT, /^(|https:\/\/.+)$/);
});
