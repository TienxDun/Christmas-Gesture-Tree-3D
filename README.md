# Cây Thông Ký Ức — 3D Interactive Christmas Tree

[![CI/CD](https://github.com/TienxDun/Christmas-Gesture-Tree-3D/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/TienxDun/Christmas-Gesture-Tree-3D/actions/workflows/ci-cd.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-success)](https://tienxdun.github.io/Christmas-Gesture-Tree-3D/)

> **Demo trực tiếp:** https://tienxdun.github.io/Christmas-Gesture-Tree-3D/

Ứng dụng web cây thông Noel 3D tương tác chạy hoàn toàn trên trình duyệt (không cần backend hay bước build), kết hợp **Three.js**, **MediaPipe HandLandmarker**, **Web Audio API**, **Lucide Icons** và **IndexedDB**. Riêng tính năng chia sẻ ảnh qua link dùng thêm một Cloudflare Worker nhỏ (tùy chọn) — xem [`worker/README.md`](./worker/README.md).

![Cây Thông Ký Ức — Ký Ức Ấm Áp & Giao diện Liquid Glass](./docs/screenshots/preview-hero.png)

## Xem trước giao diện

| Bắc Cực Quang (`aurora-frost`) | Tinh vân Quả cầu (`luxury-gold`) | Quản lý Ảnh & Lời chúc |
| :---: | :---: | :---: |
| ![Bắc Cực Quang](./docs/screenshots/preview-aurora.png) | ![Tinh vân Quả cầu 3D](./docs/screenshots/preview-nebula.png) | ![Ảnh & Lời chúc](./docs/screenshots/preview-album.png) |

## Tính năng nổi bật

- **4 phong cách nghệ thuật** chuyển đổi tức thì (đồng bộ màu hạt, châu trang trí, khung ảnh, ánh sáng, bầu trời và mặt hồ):
  1. **Hoàng Kim** (`luxury-gold`) — Ngọc lục bảo & vàng champagne sang trọng.
  2. **Thạch Anh Hồng** (`rose-crystal`) — Pha lê hồng phấn ánh ngọc trai & vàng hồng.
  3. **Bắc Cực Quang** (`aurora-frost`) — Quả cầu tuyết Fresnel giữa cực quang xanh ngọc – tím lam.
  4. **Ký Ức Ấm Áp** (`cozy-polaroid`) — Đèn dây ấm áp, đỏ nhung & khung Polaroid cổ điển.
- **Nền 360° & mặt hồ băng tương tác**: Vòm trời chạng vạng procedural (2 dải cực quang, mặt trăng, sao nhấp nháy, sao băng, núi tuyết mờ), mặt hồ phản chiếu tạo sóng khi click, 24 bông tuyết lớn tiền cảnh và hiệu ứng `UnrealBloomPass` đã cân chỉnh chống chói.
- **Vòng quay ngựa gỗ tuần lộc 3D** phong cách Baroque lơ lửng phía trên đỉnh cây (có thể bật/tắt).
- **5 quỹ đạo tinh vân 3D**: Chọn trực tiếp 4 quỹ đạo trong Menu (**Thiên hà**, **Sao Thổ**, **Xoắn kép**, **Quả cầu** với ảnh xếp gọn trên dải xích đạo ±14°); quỹ đạo **Trái tim** kích hoạt riêng bằng cử chỉ chữ V.
- **Trình quản lý `Ảnh & Lời chúc`**: Kéo-thả hoặc chọn nhiều ảnh cùng lúc, tự nén ảnh nhẹ (`≤ 960px`), tự lưu cục bộ bằng **IndexedDB**, chỉnh **tên – ngày (kèm lịch) – lời chúc mặt sau** (6 câu gợi ý nhanh 1 chạm), xem trước trực tiếp 2 mặt thiệp, sắp xếp/đổi ảnh/xóa có **Hoàn tác**, công tắc **`Chỉ hiện ảnh của tôi`** và nút **`Sửa`** ngay khi xem ảnh 3D.
- **Chia sẻ cây thông qua link ngắn + thiệp mời + mã QR**: Bấm nút **`Chia sẻ cây`** ở góc dưới trái màn hình chính — hộp thoại **soạn thiệp mời** hiện ra để bạn viết **Gửi + Tiêu đề + Lời mời + Ký tên** và chọn 1 trong 4 kiểu thiệp (Đỏ Nhung & Sáp Vàng, Xanh Ngọc & Vàng Champagne, Hồng Pha Lê, Cực Quang Băng), xem trước trực tiếp rồi tạo link. Toàn bộ ảnh bạn đã thêm (kèm tên – ngày – lời chúc) cùng nội dung thiệp được tải lên một Cloudflare Worker nhỏ trong [`worker/`](./worker/README.md) và lưu trong Workers KV; album nằm dưới một mã 12 ký tự nên link chỉ còn dạng `#s=<mã>` (~69 ký tự) kèm **thiệp quà có dây treo** in sẵn mã QR tạo ngay trên máy và tải về thành PNG 640×960 để gửi tặng. Người nhận mở link sẽ thấy **phong bì niêm phong** — chạm để mở (tiếng mở thiệp điện tử — whoosh ánh sáng + đàn hộp celesta, nắp mở, thiệp trượt ra, chữ hiện dần, nhạc thiệp *Adeste Fideles Waltz* bắt đầu ngay sau khi tiếng mở kết thúc, có nút tắt tiếng) rồi bấm **`Mở cây thông ký ức →`** để vào cây thông 3D ở chế độ chỉ xem (không thêm/sửa/xóa được, vẫn bấm ảnh để lật xem lời chúc và chuyển ảnh trước/sau) kèm nút **`Xem lại thiệp`** và **`Tạo cây của bạn`**. Link kiểu cũ `#share=…` (nhúng toàn bộ dữ liệu trong link, không có thiệp) vẫn mở được bình thường. Tính năng tự ẩn cho tới khi điền URL Worker vào `src/shareConfig.js`.
- **Playlist Giáng sinh & Âm thanh**: 6 bản nhạc hộp nhạc (Web Audio API synth), hỗ trợ thêm file nhạc từ máy (`MP3`, `WAV`, `M4A`, `OGG`…), phát nhạc trực tiếp từ **link YouTube** (YouTube IFrame API, tự lưu danh sách), chỉnh âm lượng và công tắc bật/tắt **Tiếng cử chỉ** (lưu qua `localStorage`).
- **Bảng điều khiển 3 tab gọn gàng** (`Cây thông` · `Nhạc` · `Cử chỉ`): Khi mở Menu trên desktop, cây thông tự trượt mượt sang giữa khoảng trống bên trái; có chế độ **Cao / Mượt** (tự tối ưu FPS khi cần) và hỗ trợ mở song song Camera + Menu.
- **Tập trung không che khuất**: Thẻ ảnh đang phóng to render trên lớp `focusScene` riêng (xóa depth buffer), đảm bảo không bao giờ bị quả châu hay vật thể 3D khác che mất mặt trước lẫn mặt sau.
- **Giao diện Apple Liquid Glass & Favicon 3D**: Toàn bộ bảng điều khiển, nút bấm, tab, playlist và modal dùng hệ vật liệu kính lỏng nhiều lớp (dual specular rim, phản chiếu sáng theo con trỏ chuột và bộ lọc quang học SVG không làm mờ chữ), đi kèm favicon **Liquid Glass Tree**.

## Cách chạy trên máy

Do trình duyệt chặn ES Module và webcam trên giao thức `file://`, hãy khởi chạy một HTTP server cục bộ:

```bash
# Cách 1: Python
python -m http.server 4173

# Cách 2: Node.js
npx serve -l 4173 .
```

Sau đó mở trình duyệt tại `http://localhost:4173`. *(Toàn bộ ảnh và nhạc người dùng thêm đều chỉ xử lý & lưu cục bộ trong trình duyệt.)*

**Bật tính năng chia sẻ link**: triển khai Cloudflare Worker theo [`worker/README.md`](./worker/README.md) rồi dán URL `https://<tên-worker>.<tài-khoản>.workers.dev` vào `SHARE_UPLOAD_ENDPOINT` trong `src/shareConfig.js`.

**Photobooth (`photobooth.html`)**: trang chụp ảnh riêng với 6 bố cục (Thanh dài, Lưới 2×2, Lưới 2×3, Dải 2×4, Phim 35mm, Ảnh đơn), 10 tông màu (Ấm áp, Rừng thông, Tuyết bạc, Đêm sao, Đỏ Nhung, Kẹo Bạc Hà, Vườn Hồng, Tím Mộng, Ca-rô Đỏ, Phim 35mm) cùng nền họa tiết (rèm nhung, kẹo sọc, hoa, ca-rô, lỗ phim 35mm, mây sao), dây treo (bóng đèn, chùm châu, cờ tam giác, chuỗi hạt), khung viền và góc trang trí (nhánh nhựa ruồi, kẹo gậy, hoa, trăng sao), 12 bộ lọc, chọn chụp **4, 6, 8 hoặc 10 kiểu mỗi lượt**, bấm vào ảnh trong khung hoặc kho ảnh để xem lớn (lăn chuột phóng to/thu nhỏ, kéo để xem từng phần, chuyển ảnh trước/sau — có thể vuốt trái/phải trên mobile kèm hiệu ứng trượt, đổi ảnh cho ô khung bằng ảnh khác trong Ảnh đã chụp ngay trong màn xem lớn), bấm vào bản xem trước để mở toàn màn hình, phóng to xem từng phần hoặc tải ảnh nhanh, chọn thời gian đếm ngược **3, 5 hoặc 10 giây** trước mỗi kiểu chụp, tải ảnh thay thế khi không có camera và xuất PNG / chia sẻ ngay trên máy — mở tại `http://localhost:4173/photobooth.html`.

## Điều khiển

### Cử chỉ tay (bấm **Bật camera** ở góc trên phải)

| Cử chỉ | Thao tác | Tác dụng |
| :--- | :--- | :--- |
| 👋 | Di tay trái / phải / lên / xuống | Xoay & nghiêng góc nhìn (để tay giữa khung là dừng) |
| 🔍 | Đưa tay lại gần / ra xa cam | Phóng to / thu nhỏ cây thông |
| 👌 | Giơ tay hình OK (giữ yên) | Mở xem ảnh gần nhất (tự ẩn Menu; thả tay để đóng) |
| 🔄 | Lật bàn tay (khi đang giữ hình OK) | Xoay cổ tay úp/ngửa để lật xem lời chúc mặt sau |
| 🖐️ | Xòe rộng cả bàn tay (giữ yên) | Tách cây thông thành bầu trời tinh vân |
| ✊ | Nắm chặt tay lại (giữ yên) | Gom lại thành cây thông & đóng ảnh |
| 💖 | Tạo chữ V ngón cái + trỏ (giữ yên) | Hiện quỹ đạo Trái tim (thả ra quay về như cũ) |
| ✌️ | Giơ 2 ngón kiểu Say Hi (giữ yên) | Đổi phong cách cây thông |
| 🤙 | Giơ ngón cái & ngón út (giữ yên) | Chuyển đổi qua lại các quỹ đạo tinh vân |
| 👍 | Giơ ngón cái Like (giữ yên) | Bật / tắt nhạc Giáng sinh |
| 🤟 | Giơ ngón trỏ & ngón út (giữ yên) | Hiện / ẩn vòng quay ngựa gỗ |

### Chuột & Bàn phím

- **Kéo chuột / cảm ứng**: Xoay cây thông có quán tính.
- **Cuộn chuột**: Phóng to / thu nhỏ.
- **Click ảnh**: Phóng to xem ảnh; click lại để lật mặt sau lời chúc.
- **Click mặt hồ băng**: Tạo sóng nước lan tỏa.
- **Phím tắt**: `M` mở/đóng Menu · `Space` bung/thu tinh vân · `F` lật thiệp · `←` / `→` chuyển ảnh · `Esc` đóng modal / ảnh / Menu.

## Kiểm thử

Yêu cầu Node.js có sẵn `node:test`:

```bash
node --test tests/*.test.js
```

## Cấu trúc dự án

```text
Christmas/
├── index.html
├── photobooth.html
├── src/
│   ├── main.js             # Kết nối UI, scene, camera tay, album & âm thanh
│   ├── treeScene.js        # Cảnh 3D Three.js, bloom, focusScene, view offset
│   ├── backdrop.js         # Vòm trời 360°, cực quang, núi tuyết, hồ băng & tuyết lớn
│   ├── carouselBuilder.js  # Vòng quay ngựa gỗ tuần lộc 3D Baroque
│   ├── nebulaLayouts.js    # 5 quỹ đạo tinh vân (thiên hà, sao thổ, tim, xoắn kép, cầu)
│   ├── themes.js           # Cấu hình 4 phong cách & bảng màu backdrop
│   ├── photoGenerator.js   # Vẽ thiệp mặt trước/sau & nén ảnh upload
│   ├── memoryStore.js      # Chuẩn hóa dữ liệu, lời chúc mẫu & lưu IndexedDB
│   ├── albumModal.js       # Modal Ảnh & Lời chúc (live preview, kéo-thả, Undo)
│   ├── shareCodec.js       # Mã hóa/giải mã link chia sẻ (#s= mã ngắn, #share= kiểu cũ)
│   ├── photoShare.js       # Tải ảnh/album chia sẻ lên Worker & nạp ảnh từ link
│   ├── shareDialog.js      # Hộp thoại link chia sẻ (sao chép / chia sẻ gốc / thiệp QR)
│   ├── shareQrCard.js      # Vẽ thiệp quà có dây treo 640×960 kèm mã QR lên canvas
│   ├── shareConfig.js      # URL Cloudflare Worker dùng để tải ảnh chia sẻ
│   ├── invitation.js       # Chuẩn hóa & giới hạn thiệp mời (4 kiểu thiệp, nội dung)
│   ├── inviteCard.js       # Vẽ nội dung thiệp mời lên card (4 kiểu)
│   ├── inviteComposer.js   # Hộp thoại soạn thiệp (chọn kiểu, xem trước, tạo link)
│   ├── inviteExperience.js # Màn người nhận: phong bì niêm phong → mở thiệp → cây thông
│   ├── musicBox.js         # Âm thanh mở thiệp: whoosh ánh sáng + celesta rồi mới tới nhạc Adeste Fideles Waltz (Web Audio)
│   ├── datePicker.js       # Lịch chọn ngày tùy chỉnh cho thiệp
│   ├── handTracker.js      # MediaPipe HandLandmarker & vẽ overlay PIP
│   ├── gestureMath.js      # Thuật toán nhận diện cử chỉ, zoom & lật cổ tay
│   ├── audioEngine.js      # Web Audio API music-box, file nhạc, YouTube IFrame & chuông cử chỉ
│   ├── youtubeUtils.js     # Parse link YouTube, lấy tên oEmbed & lưu danh sách YouTube
│   ├── cameraDevices.js    # Chuẩn hóa & chọn camera cho PIP
│   ├── orientationGuard.js # Nhắc xoay ngang trên điện thoại
│   ├── settingsStore.js    # Lưu thiết lập người dùng (localStorage)
│   ├── perfConfig.js       # Nhận diện thiết bị & chọn mức chất lượng mặc định
│   ├── musicPlaylist.js    # Danh sách 6 bản nhạc Giáng sinh tích hợp
│   ├── icons.js            # Helper Lucide Icons
│   ├── liquidGlass.js      # Ánh sáng phản chiếu Liquid Glass theo con trỏ chuột
│   ├── assets/
│   │   ├── favicon.svg     # Favicon Liquid Glass Tree
│   │   ├── invite-music.mp3 # Nhạc mở thiệp: "Adeste Fideles Waltz" (Kevin MacLeod, CC BY 4.0)
│   │   ├── invite-open.mp3 # Tiếng mở thiệp điện tử: whoosh ánh sáng + celesta (CC0 Freesound, xem Ghi công)
│   │   └── shutter.wav     # Tiếng màn trập cho Photobooth
│   ├── vendor/
│   │   └── qrcode-generator.js # Thư viện tạo mã QR (MIT)
│   ├── photobooth/
│   │   ├── app.js          # Trạng thái máy Photobooth, chụp/tải ảnh, xuất PNG
│   │   ├── crop.js         # Tự động cắt viền đen (pillar/letterbox) của camera
│   │   ├── presets.js      # Bố cục, tông màu, bộ lọc (thuần, có test)
│   │   ├── slots.js        # Kho ảnh phiên chụp & xếp ảnh vào ô khung (thuần, có test)
│   │   └── render.js       # Vẽ khung photostrip/canvas, chữ, hiệu ứng
│   └── styles/
│       ├── main.css        # Hệ thống giao diện responsive 4 theme
│       ├── liquidGlass.css # Lớp vật liệu Apple Liquid Glass cho toàn bộ UI
│       ├── invitation.css  # Giao diện 4 kiểu thiệp, phong bì, màn mở thiệp & hộp soạn
│       └── photobooth.css  # Giao diện riêng cho trang Photobooth
├── worker/
│   ├── photo-share.js      # Cloudflare Worker lưu ảnh chia sẻ vào Workers KV (có CORS)
│   ├── wrangler.toml       # Cấu hình deploy bằng wrangler
│   └── README.md           # Hướng dẫn triển khai Worker
└── tests/
    ├── audioEngine.test.js
    ├── cameraDevices.test.js
    ├── gestureMath.test.js
    ├── invitation.test.js
    ├── memoryStore.test.js
    ├── musicPlaylist.test.js
    ├── nebulaLayouts.test.js
    ├── orientationGuard.test.js
    ├── perfConfig.test.js
    ├── photoShare.test.js
    ├── photoboothCrop.test.js
    ├── photoboothPresets.test.js
    ├── photoboothSlots.test.js
    ├── settingsStore.test.js
    ├── shareCodec.test.js
    ├── workerUpload.test.js
    └── youtubeUtils.test.js
```

## Âm thanh & ghi công

- **Nhạc mở thiệp** (`src/assets/invite-music.mp3`): *"Adeste Fideles Waltz"* — Kevin MacLeod ([incompetech.com](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN2100021)), giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Đã cắt đoạn im lặng đầu/cuối và nén lại ở 128 kbps.
- **Tiếng mở thiệp** (`src/assets/invite-open.mp3`): *Whoosh ánh sáng + celesta* — ghép từ hai mẫu CC0 1.0 trên Freesound: *Soft Magic Spell Cast Whoosh (Fantasy RPG)* của Assetsmith ([#876167](https://freesound.org/s/876167/)) và *glissando_celesta* của HappyPizzaBread ([#823181](https://freesound.org/s/823181/)); đã cân âm lượng, lọc bớt dải cao cho ấm và cắt gọn còn 1,95 giây. Nhạc thiệp chỉ bắt đầu sau khi tiếng mở kết thúc.
- **Tiếng màn trập Photobooth** (`src/assets/shutter.wav`): *camera shutter.wav* của mywhats ([Freesound #175517](https://freesound.org/s/175517/)), CC0 1.0.
