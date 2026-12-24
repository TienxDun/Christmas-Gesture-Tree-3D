# Worker chia sẻ ảnh (Cloudflare Worker + Workers KV)

Vì site là static (GitHub Pages), Worker này làm hai việc:
nhận 1 file ảnh từ trình duyệt của người A, lưu vào **Workers KV** (binding `PHOTOS`), rồi trả về URL ảnh
để người B mở link xem (ảnh nằm trong tài khoản Cloudflare của bạn, không qua dịch vụ ngoài).
Ngoài ra Worker lưu danh sách album (các URL ảnh + tên – ngày – lời chúc) dưới một mã ngắn 12 ký tự,
nhờ vậy link chia sẻ chỉ còn dạng `#s=<mã>` thay vì nhúng toàn bộ dữ liệu vào link.

## Endpoint

| Method | Đường dẫn | Chức năng |
| :--- | :--- | :--- |
| `POST` | `/` | Upload 1 ảnh (multipart, field `file`) → `{ url: "<origin>/i/<32 hex>" }` |
| `GET`/`HEAD` | `/i/<32 hex>` | Trả ảnh đã lưu (cache 1 năm, `Access-Control-Allow-Origin: *`) |
| `POST` | `/s` | Body JSON `{ v: 2, p: [{ i, t, d, w }], inv? }` (1–40 ảnh, ≤ 64 KB) → `{ code }` 12 ký tự hex |
| `GET`/`HEAD` | `/s/<12 hex>` | Trả album JSON đã lưu theo mã (`404 not_found` nếu mã không tồn tại) |

`inv` là khối thiệp mời tùy chọn `{ style, to, title, message, from }` — `style` thuộc
`velvet | emerald | rose | aurora` (giá trị khác quy về `velvet`), chữ được cắt còn tối đa
24 / 40 / 180 / 24 ký tự. Nếu mọi trường chữ đều rỗng thì `inv` không được lưu; album cũ không có `inv` vẫn trả về nguyên vẹn.

## Triển khai (1 lần, dùng dashboard — không cần cài gì)

1. Vào https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Create Worker** →
   đặt tên `christmas-photo-share` → **Deploy**.
2. **Edit code** → xoá toàn bộ nội dung mẫu → dán nội dung file [`photo-share.js`](./photo-share.js) → **Deploy**.
3. Vào **Storage & databases → Workers KV** → **Create a KV namespace** → đặt tên (vd `christmas-photo-share-photos`) → tạo.
4. Mở Worker `christmas-photo-share` → **Settings → Bindings → Add binding → KV namespace** →
   Variable name `PHOTOS` → chọn namespace vừa tạo → **Add Binding**.
5. Copy URL dạng `https://christmas-photo-share.<tài-khoản>.workers.dev` rồi điền vào
   `SHARE_UPLOAD_ENDPOINT` trong `src/shareConfig.js`.

Cách khác (nếu có wrangler): `cd worker && npx wrangler kv namespace create PHOTOS`, điền id vào
`wrangler.toml`, rồi `npx wrangler deploy`.
Muốn thử trước trên máy: `cd worker && npx wrangler dev` rồi tạm đặt
`SHARE_UPLOAD_ENDPOINT = "http://localhost:8787/"` trong `src/shareConfig.js`.

## Vì sao lưu trong KV?

- Workers KV miễn phí 1 GB, 1.000 lần ghi/ngày — quá đủ cho ảnh chia sẻ cá nhân (ảnh đã nén ≤ 960px).
- Ảnh nằm gọn trong tài khoản Cloudflare của bạn, không phụ thuộc host ảnh bên thứ ba.
  (Catbox — phương án ban đầu — chặn IP của Cloudflare Worker với lỗi `412 Invalid uploader`.)

## Chặn lạm dụng cơ bản

- Chỉ nhận `POST` multipart 1 file ảnh (`image/*`, ≤ 8 MB), field tên `file`; kiểm tra thêm magic bytes
  (JPEG/PNG/GIF/WebP) chứ không tin mỗi `Content-Type`.
- `POST /s` chỉ nhận album 1–40 ảnh, mỗi URL ảnh phải trỏ đúng `/i/<32 hex>` của chính Worker này; chữ được cắt ngắn
  (tên ≤ 80, ngày ≤ 32, lời chúc ≤ 240 ký tự) và body tối đa 64 KB; khối thiệp `inv` cũng bị cắt ngắn như trên.
- Chỉ nhận upload từ origin `https://tienxdun.github.io` và localhost (dev).
- Ảnh trả về qua `GET /i/<id>` công khai (`Access-Control-Allow-Origin: *`), id ngẫu nhiên 128-bit
  (`crypto.randomUUID`) nên link khó đoán.
