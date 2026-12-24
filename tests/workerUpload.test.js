import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/photo-share.js";

const SITE_ORIGIN = "https://tienxdun.github.io";
const ENDPOINT = "https://christmas-photo-share.example.workers.dev";
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function makeKv() {
  const entries = new Map();
  return {
    entries,
    async put(key, value, options) {
      entries.set(key, { value, metadata: options && options.metadata ? options.metadata : null });
    },
    async getWithMetadata(key) {
      const hit = entries.get(key);
      if (!hit) return { value: null, metadata: null };
      return { value: hit.value, metadata: hit.metadata };
    },
  };
}

function makeEnv() {
  return { PHOTOS: makeKv() };
}

function makeImageForm(bytes = JPEG_BYTES, type = "image/jpeg", name = "photo.jpg") {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), name);
  return form;
}

function postRequest(form, origin = SITE_ORIGIN, path = "/") {
  return new Request(ENDPOINT + path, { method: "POST", headers: { Origin: origin }, body: form });
}

test("worker preflight, method, and origin guards", async () => {
  const env = makeEnv();
  let res = await worker.fetch(
    new Request(ENDPOINT + "/", { method: "OPTIONS", headers: { Origin: "http://localhost:5173" } }),
    env
  );
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173");

  res = await worker.fetch(new Request(ENDPOINT + "/", { method: "GET", headers: { Origin: SITE_ORIGIN } }), env);
  assert.equal(res.status, 405);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), SITE_ORIGIN);
  assert.equal((await res.json()).error, "method_not_allowed");

  res = await worker.fetch(postRequest(makeImageForm(), "https://evil.example"), env);
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, "origin_not_allowed");

  res = await worker.fetch(postRequest(makeImageForm()), {});
  assert.equal(res.status, 500);
  assert.equal((await res.json()).error, "storage_unavailable");

  res = await worker.fetch(new Request(`${ENDPOINT}/i/${"a".repeat(32)}`), {});
  assert.equal(res.status, 500);
  assert.equal((await res.json()).error, "storage_unavailable");
});

test("worker validates the uploaded form file", async () => {
  const env = makeEnv();
  let res = await worker.fetch(postRequest(new FormData()), env);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "missing_file");

  res = await worker.fetch(postRequest(makeImageForm("hello", "text/plain", "a.txt")), env);
  assert.equal(res.status, 415);
  assert.equal((await res.json()).error, "not_an_image");

  res = await worker.fetch(postRequest(makeImageForm("not really a jpeg", "image/jpeg")), env);
  assert.equal(res.status, 415);
  assert.equal((await res.json()).error, "not_an_image");

  res = await worker.fetch(postRequest(makeImageForm("", "image/jpeg")), env);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "empty_file");

  const big = new Uint8Array(8 * 1024 * 1024 + 1);
  big.set(JPEG_BYTES);
  res = await worker.fetch(postRequest(makeImageForm(big, "image/jpeg")), env);
  assert.equal(res.status, 413);
  assert.equal((await res.json()).error, "file_too_large");

  assert.equal(env.PHOTOS.entries.size, 0);
});

test("worker stores the photo in KV and serves it back publicly", async () => {
  const env = makeEnv();
  let res = await worker.fetch(postRequest(makeImageForm(JPEG_BYTES), "http://localhost:5173"), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173");
  const body = await res.json();
  assert.match(body.url, /^https:\/\/christmas-photo-share\.example\.workers\.dev\/i\/[a-f0-9]{32}$/);

  assert.equal(env.PHOTOS.entries.size, 1);
  const id = body.url.split("/i/")[1];
  const stored = env.PHOTOS.entries.get(`photo:${id}`);
  assert.deepEqual(stored.metadata, { type: "image/jpeg" });
  assert.ok(stored.value instanceof Uint8Array);
  assert.equal(stored.value.length, JPEG_BYTES.length);

  res = await worker.fetch(new Request(body.url, { headers: { Origin: SITE_ORIGIN } }), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Content-Type"), "image/jpeg");
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(res.headers.get("Cache-Control"), /immutable/);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), JPEG_BYTES);

  res = await worker.fetch(new Request(body.url, { method: "HEAD" }), env);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "");

  res = await worker.fetch(postRequest(makeImageForm(), SITE_ORIGIN, `/i/${id}`), env);
  assert.equal(res.status, 405);
  assert.equal((await res.json()).error, "method_not_allowed");

  res = await worker.fetch(new Request(`${ENDPOINT}/i/${"0".repeat(32)}`), env);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, "not_found");
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
});

test("worker detects the image type from its bytes", async () => {
  const env = makeEnv();
  let res = await worker.fetch(postRequest(makeImageForm(PNG_BYTES, "image/jpeg", "photo.jpg")), env);
  assert.equal(res.status, 200);
  const url = (await res.json()).url;
  const [entry] = [...env.PHOTOS.entries.values()];
  assert.deepEqual(entry.metadata, { type: "image/png" });

  res = await worker.fetch(new Request(url), env);
  assert.equal(res.headers.get("Content-Type"), "image/png");
});

function postAlbum(payload, origin = SITE_ORIGIN) {
  return new Request(ENDPOINT + "/s", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

function sampleAlbum(count = 2) {
  return {
    v: 2,
    p: Array.from({ length: count }, (_, idx) => ({
      i: `${ENDPOINT}/i/${(idx + 1).toString(16).padStart(32, "0")}`,
      t: `Ảnh ${idx + 1}`,
      d: "24.12.2025",
      w: "Chúc mừng Giáng sinh",
    })),
  };
}

test("worker stores a share album under a short code and serves it back", async () => {
  const env = makeEnv();
  let res = await worker.fetch(postAlbum(sampleAlbum()), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), SITE_ORIGIN);
  const { code } = await res.json();
  assert.match(code, /^[a-f0-9]{12}$/);
  assert.equal(env.PHOTOS.entries.size, 1);
  const stored = env.PHOTOS.entries.get(`share:${code}`);
  assert.equal(typeof stored.value, "string");

  res = await worker.fetch(new Request(`${ENDPOINT}/s/${code}`, { headers: { Origin: "https://tienxdun.github.io" } }), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Content-Type"), "application/json; charset=utf-8");
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(res.headers.get("Cache-Control"), /immutable/);
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.deepEqual(await res.json(), sampleAlbum());

  res = await worker.fetch(new Request(`${ENDPOINT}/s/${code}`, { method: "HEAD" }), env);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "");

  res = await worker.fetch(postRequest(makeImageForm(), SITE_ORIGIN, `/s/${code}`), env);
  assert.equal(res.status, 405);

  res = await worker.fetch(new Request(`${ENDPOINT}/s/${"0".repeat(12)}`), env);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, "not_found");
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
});

test("worker rejects bad share albums and records nothing", async () => {
  const env = makeEnv();
  const bad = [
    { v: 2, p: [] },
    { v: 2, p: "nope" },
    { v: 2, p: [null] },
    { v: 2, p: [{ i: "https://evil.example/i/" + "a".repeat(32), t: "", d: "", w: "" }] },
    { v: 2, p: [{ i: `${ENDPOINT}/i/short`, t: "", d: "", w: "" }] },
    { v: 2, p: [{ i: `${ENDPOINT}/i/${"a".repeat(32)}?x=1`, t: "", d: "", w: "" }] },
    { v: 2, p: Array.from({ length: 41 }, () => ({ i: `${ENDPOINT}/i/${"a".repeat(32)}`, t: "", d: "", w: "" })) },
  ];
  for (const payload of bad) {
    const res = await worker.fetch(postAlbum(payload), env);
    assert.equal(res.status, 400, JSON.stringify(payload).slice(0, 80));
    assert.equal((await res.json()).error, "invalid_album");
  }

  let res = await worker.fetch(postAlbum("not json"), env);
  assert.equal(res.status, 400);

  res = await worker.fetch(postAlbum(sampleAlbum()), env);
  assert.equal(res.status, 200);

  const huge = JSON.stringify({ v: 2, p: [{ i: `${ENDPOINT}/i/${"a".repeat(32)}`, t: "x", d: "", w: "y".repeat(70000) }] });
  res = await worker.fetch(postAlbum(huge), env);
  assert.equal(res.status, 413);

  res = await worker.fetch(postAlbum(sampleAlbum(), "https://evil.example"), env);
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, "origin_not_allowed");

  res = await worker.fetch(new Request(ENDPOINT + "/s", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sampleAlbum()) }), env);
  assert.equal(res.status, 403);
  assert.equal(env.PHOTOS.entries.size, 1);

  res = await worker.fetch(postAlbum(sampleAlbum()), {});
  assert.equal(res.status, 500);
  assert.equal((await res.json()).error, "storage_unavailable");

  res = await worker.fetch(new Request(`${ENDPOINT}/s`, { method: "GET", headers: { Origin: SITE_ORIGIN } }), env);
  assert.equal(res.status, 405);
});

test("worker stores and clamps an optional invitation block", async () => {
  const env = makeEnv();
  const album = {
    ...sampleAlbum(1),
    inv: {
      style: "rose",
      to: "T".repeat(80),
      title: "Tiêu đề rất dài ".repeat(10),
      message: "Lời mời ".repeat(60),
      from: "Người gửi ".repeat(10),
    },
  };
  let res = await worker.fetch(postAlbum(album), env);
  assert.equal(res.status, 200);
  const { code } = await res.json();
  const stored = JSON.parse(env.PHOTOS.entries.get(`share:${code}`).value);
  assert.equal(stored.inv.style, "rose");
  assert.equal(stored.inv.to.length, 24);
  assert.equal(stored.inv.title.length, 40);
  assert.equal(stored.inv.message.length, 180);
  assert.equal(stored.inv.from.length, 24);

  res = await worker.fetch(new Request(`${ENDPOINT}/s/${code}`), env);
  const body = await res.json();
  assert.deepEqual(body.inv, stored.inv);

  res = await worker.fetch(postAlbum({ ...sampleAlbum(1), inv: { style: "plaid", to: "Minh", title: "Mời", message: "Ghé nhé", from: "An" } }), env);
  assert.equal(res.status, 200);
  const second = await res.json();
  const secondStored = JSON.parse(env.PHOTOS.entries.get(`share:${second.code}`).value);
  assert.equal(secondStored.inv.style, "velvet");

  res = await worker.fetch(postAlbum({ ...sampleAlbum(1), inv: { to: "   ", title: "", message: "", from: "" } }), env);
  assert.equal(res.status, 200);
  const third = await res.json();
  const thirdStored = JSON.parse(env.PHOTOS.entries.get(`share:${third.code}`).value);
  assert.equal("inv" in thirdStored, false);
});

test("worker clamps long album text before storing", async () => {
  const env = makeEnv();
  const album = {
    v: 2,
    p: [{ i: `${ENDPOINT}/i/${"c".repeat(32)}`, t: "T".repeat(200), d: "D".repeat(80), w: "W".repeat(500) }],
  };
  const res = await worker.fetch(postAlbum(album), env);
  assert.equal(res.status, 200);
  const { code } = await res.json();
  const read = await worker.fetch(new Request(`${ENDPOINT}/s/${code}`), env);
  const body = await read.json();
  assert.equal(body.p[0].t.length, 80);
  assert.equal(body.p[0].d.length, 32);
  assert.equal(body.p[0].w.length, 240);
});

