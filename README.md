# Cây Thông Ký Ức — 3D Interactive Christmas Tree

[![CI/CD](https://github.com/TienxDun/Christmas-Gesture-Tree-3D/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/TienxDun/Christmas-Gesture-Tree-3D/actions/workflows/ci-cd.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-success)](https://tienxdun.github.io/Christmas-Gesture-Tree-3D/)

> **Demo trực tiếp:** https://tienxdun.github.io/Christmas-Gesture-Tree-3D/

Ứng dụng web cây thông Noel 3D tương tác chạy hoàn toàn trên trình duyệt (không cần backend hay bước build), kết hợp **Three.js**, **MediaPipe HandLandmarker**, **Web Audio API**, **Lucide Icons** và **IndexedDB**.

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

**Photobooth (`photobooth.html`)**: trang chụp ảnh riêng với 3 bố cục (Thanh dài, Lưới 2×2, Ảnh đơn), 4 tông màu, 12 bộ lọc, chọn chụp **4, 6, 8 hoặc 10 kiểu mỗi lượt** rồi tự xếp ảnh vào từng ô khung theo thứ tự mong muốn (chạm ô khung → chạm ảnh trong kho; ảnh đã nằm trong khung sẽ đổi chỗ), đếm ngược 3-2-1, tải ảnh thay thế khi không có camera và xuất PNG / chia sẻ ngay trên máy — mở tại `http://localhost:4173/photobooth.html`.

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
│   ├── handTracker.js      # MediaPipe HandLandmarker & vẽ overlay PIP
│   ├── gestureMath.js      # Thuật toán nhận diện cử chỉ, zoom & lật cổ tay
│   ├── audioEngine.js      # Web Audio API music-box, file nhạc, YouTube IFrame & chuông cử chỉ
│   ├── youtubeUtils.js     # Parse link YouTube, lấy tên oEmbed & lưu danh sách YouTube
│   ├── musicPlaylist.js    # Danh sách 6 bản nhạc Giáng sinh tích hợp
│   ├── icons.js            # Helper Lucide Icons
│   ├── liquidGlass.js      # Ánh sáng phản chiếu Liquid Glass theo con trỏ chuột
│   ├── assets/
│   │   └── favicon.svg     # Favicon Liquid Glass Tree
│   ├── photobooth/
│   │   ├── app.js          # Trạng thái máy Photobooth, chụp/tải ảnh, xuất PNG
│   │   ├── crop.js         # Tự động cắt viền đen (pillar/letterbox) của camera
│   │   ├── presets.js      # Bố cục, tông màu, bộ lọc (thuần, có test)
│   │   ├── slots.js        # Kho ảnh phiên chụp & xếp ảnh vào ô khung (thuần, có test)
│   │   └── render.js       # Vẽ khung photostrip/canvas, chữ, hiệu ứng
│   └── styles/
│       ├── main.css        # Hệ thống giao diện responsive 4 theme
│       ├── liquidGlass.css # Lớp vật liệu Apple Liquid Glass cho toàn bộ UI
│       └── photobooth.css  # Giao diện riêng cho trang Photobooth
└── tests/
    ├── audioEngine.test.js
    ├── gestureMath.test.js
    ├── memoryStore.test.js
    ├── musicPlaylist.test.js
    ├── nebulaLayouts.test.js
    ├── photoboothCrop.test.js
    ├── photoboothPresets.test.js
    └── photoboothSlots.test.js
```
