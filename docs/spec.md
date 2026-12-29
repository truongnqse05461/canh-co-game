# Spec: game Cánh Cỏ (bản đang chạy)

Ngày 25/12/2026. Tài liệu này ghi lại **những gì đã làm và đang chạy**, đối chiếu từ code, không phải kế hoạch. Chỗ nào còn thiếu nằm ở [mục 8](#8-giới-hạn-đã-biết).

## 1. Tổng quan

Game đua máy bay arcade chạy trong trình duyệt. Người chơi nhỏ bằng ngọn cỏ, đua 3 vòng quanh vườn với 7 đối thủ máy, vừa đua vừa nhặt và dùng bảo bối.

```mermaid
flowchart LR
  A[prompts.py<br/>lời mô tả] --> B[Qwen-Image<br/>ảnh concept, ảnh 2D]
  B --> C[Hunyuan3D<br/>dựng hình]
  C --> D[Xử lý lưới<br/>và tô màu bằng Qwen]
  D -->|nhân vật| E[Blender<br/>gắn xương]
  D -->|máy bay| F[Đo mũi, ghế lái]
  G[ACE-Step, Stable Audio<br/>nhạc, tiếng động] --> H
  B --> H
  D --> H
  E --> H[export_prompts.py<br/>đóng gói]
  F --> H
  H --> I[game/public/assets<br/>+ manifest.json]
  I --> J[Game Three.js]
```

| Phần | Công nghệ | Nơi chứa |
|---|---|---|
| Sinh tài nguyên | ComfyUI 0.50.0, Python 3.12, PyTorch 2.14 cu130 | `pipeline/` |
| Gắn xương | Blender 5.2.6 LTS chạy không cửa sổ | `pipeline/rig.py` |
| Đóng gói | glTF-Transform, FFmpeg, Pillow | `pipeline/export_assets.py` |
| Game | JavaScript, Three.js 0.188, Vite 8 | `game/` |

Nguyên tắc chung:

- Phần sinh tài nguyên và game chỉ nối với nhau qua `game/public/assets`. Chơi game không cần card NVIDIA hay ComfyUI.
- Thiếu model hay tiếng động nào thì game dùng khối tạm hoặc âm tổng hợp, không dừng lại.
- Luật chơi không phụ thuộc phần đồ họa.

## 2. Sinh ảnh, nhạc, tiếng động

### 2.1 Cách chạy

`gen.py` gửi graph tới ComfyUI ở `127.0.0.1:8199`, tự bật ComfyUI nếu chưa chạy. ComfyUI chừa 2 GB VRAM cho màn hình và chạy ở mức ưu tiên thấp. Món nào đã có file thì bỏ qua.

| Tham số | Tác dụng |
|---|---|
| `concept`, `image`, `model`, `music`, `sfx` | Loại tài nguyên cần sinh |
| tên món | Chỉ làm món đó |
| `--redo` | Làm lại dù đã có |
| `--seed N` | Đổi hạt giống (mặc định 1) |
| `--paint-seed N` | Chỉ đổi hạt giống tô màu, giữ nguyên hình |

Mỗi lần gen ghi thời gian, VRAM, RAM, %GPU vào `work/do-dac.jsonl`.

### 2.2 Thông số từng model

| Việc | Model | Thông số |
|---|---|---|
| Ảnh | Qwen-Image 2.1 Turbo int8, text encoder Qwen3-VL 8B w4a8 | 8 bước, CFG 1, euler, lịch sigma riêng của bản Turbo |
| Dựng hình | Hunyuan3D 2.1 | 30 bước, CFG 5, euler, lưới 256³, 4096 token |
| Tô màu | Qwen-Image 2.1 Turbo, 2 ảnh tham chiếu | 1536×1024, 8 bước, CFG 1 |
| Nhạc | ACE-Step 1.5 turbo | 8 bước, CFG 1, không lời |
| Tiếng động | Stable Audio Open 1.0 | 50 bước, CFG 5, dpmpp_3m_sde |

### 2.3 Danh sách tài nguyên

| Loại | Số lượng | Quy cách |
|---|---|---|
| Ảnh concept | 22 | 1024×1024, nền trắng |
| Ảnh bìa | 1 | 1536×864 |
| Ảnh đường đua | 2 | 1024×768 |
| Mây | 3 | Nền trong suốt |
| Icon bảo bối và cúp | 6 | Sinh 512×512, vào game tối đa 256 |
| Vỏ cây | 1 | 1024×1024, lặp liền mạch |
| Chân dung phi công | 8 | 192×192, cắt từ ảnh concept, không sinh riêng |
| Nhạc | 2 | Menu 104 nhịp/phút, đua 160 nhịp/phút |
| Tiếng động | 12 | Sao, hộp quà, bắn, tăng tốc, trúng đòn, va chạm, vỡ bong bóng, vòng gió, lộn vòng, tuyệt chiêu, thắng, qua vòng |

Quy tắc concept:

- **Nhân vật:** nhìn chính diện, đứng dang tay hình chữ T, đầu to, thân ngắn.
- **Máy bay:** chụp chéo từ phía trước, cánh ngắn dày, **có lỗ buồng lái trống**, không vẽ phi công, cánh quạt hay bánh xe.
- **Đạo cụ:** một vật duy nhất ở giữa, khối tròn mượt, không chi tiết mảnh.

## 3. Từ ảnh ra model 3D có màu

Mỗi món là một graph chạy liền một mạch (`graphs.py`, hàm `model3d`).

| # | Bước | Chi tiết | Vì sao |
|---|---|---|---|
| 1 | Dựng hình | Hunyuan3D 2.1 từ ảnh concept | |
| 2 | Dựng lại lưới | Khối kín, làm mượt 2 lần, bỏ mảnh vụn dưới 1% | Lưới gốc có vỏ kép, trải bề mặt bị vỡ vụn |
| 3 | Xoay chuẩn (chỉ máy bay) | Tìm trục đối xứng, đưa mũi về +Z | Hunyuan3D dựng mũi lúc về +Z, lúc về −X |
| 4 | Giảm mặt | Máy bay 20.000, phi công 14.000, đạo cụ 4.000–9.000 | |
| 5 | Trải bề mặt | Texture 1024, làm mượt cạnh dưới 50° | |
| 6 | Chụp model xám | 6 góc 768×768: trước, trái, sau, phải, trên, dưới; ghép tờ 3×2 | Tô cả tờ một lần thì màu đồng nhất |
| 7 | Tô màu | Qwen nhận tờ xám và ảnh concept | Bộ tô gốc cần 21 GB VRAM |
| 8 | Căn khung | Co giãn từng góc cho khít bóng model xám | Qwen hay vẽ lệch vài phần trăm |
| 9 | Kéo màu ra viền | Node `ColorBleed`, co viền 4 px rồi loang | Tránh viền trắng |
| 10 | Dán màu | 5 góc, **bỏ góc dưới**, tự lấp chỗ khuất | Góc dưới hay bị vẽ sai |

### Tự chấm và tô lại

- **Điểm:** với mỗi góc trong 5 góc dùng để dán, lấy độ trùng giữa bóng model xám và bóng ảnh đã tô (0 đến 1). Góc xám hơn hẳn các góc khác thì bị trừ điểm vì có thể quên tô.
- **Điểm của món** là điểm của góc thấp nhất.
- **Ngưỡng đạt: 0,72.** Dưới ngưỡng thì tô lại tối đa 2 lần với hạt giống +100 và +200, rồi giữ lần điểm cao nhất.
- **Hạn chế:** phép đo chỉ so đường viền. Mặt tô lệch bên trong đường viền vẫn lọt, phải nhìn bằng mắt.

### Hạt giống của bản đang dùng

Mọi món dùng hạt giống 1, tức hình 1 và tô màu 8, trừ:

| Món | Concept | Hình | Tô màu | Lệnh |
|---|---|---|---|---|
| Phi công thỏ | 2 | 2 | 9 | `--redo --seed 2` |
| Phi công gấu trúc | 1 | 1 | 408 | `--redo --paint-seed 400` |

Một số món được sinh trước khi các bước xử lý hoàn thiện, nên chạy lại cùng hạt giống có thể ra kết quả hơi khác.

## 4. Gắn xương và gắn model vào game

### 4.1 Gắn xương phi công (`rig.py`)

1. Hàn các đỉnh trùng nhau.
2. Nếu dưới chân có tấm đế thừa thì cắt bỏ, giữ khối lớn nhất. Trong bản hiện tại chỉ phi công thỏ bị cắt, còn 5.363 mặt.
3. Chuẩn hóa chiều cao về 1, chân ở mặt đất.
4. Đo sải tay, độ cao tay, bề rộng thân để đặt khớp.
5. Tạo **11 xương**: hông, ngực, đầu, và mỗi bên có cánh tay, cẳng tay, đùi, bàn chân.
6. Blender tự tính trọng số. Nếu hơn 1% số đỉnh không được gán thì chuyển sang tính theo khoảng cách tới xương.
7. Tạo 3 động tác bằng công thức, 24 hình/giây:

| Động tác | Dài | Dùng ở |
|---|---|---|
| `Idle` | 3 giây | Màn chọn máy bay |
| `Wave` | 2,4 giây | Chào khi vừa chọn, rồi chuyển về `Idle` |
| `Fly` | 1,6 giây | Ngồi lái khi đua |

### 4.2 Đo chỗ gắn trên máy bay (`measure_seats.py`)

Script nhìn máy bay từ trên xuống, dựng bản đồ độ cao rồi tìm chỗ lõm nhất làm buồng lái. Kết quả ghi vào `pipeline/meta.json`, đơn vị là tỉ lệ so với cạnh dài nhất, gốc ở tâm máy bay:

| Trường | Nghĩa |
|---|---|
| `nose` | Vị trí mũi, chỗ đặt cánh quạt |
| `seat` | Vị trí phi công ngồi |
| `pilotScale` | Cỡ phi công, từ 0,30 đến 0,44 |
| `prop` | Cỡ cánh quạt, cố định 0,17 |
| `override` | Chỉnh tay, được ưu tiên hơn số đo tự động. Hiện chưa món nào cần |

### 4.3 Đóng gói (`export_assets.py`)

| Tài nguyên | Xử lý |
|---|---|
| Model | Nén meshopt, ảnh WebP tối đa 1024 |
| Ảnh | WebP chất lượng 86, cắt viền trong suốt (trừ mây) |
| Tiếng động | Cắt khoảng lặng đầu, giới hạn độ dài, chuẩn hóa âm lượng |
| Nhạc | Cắt tròn ô nhịp, hòa 2 giây cuối vào đầu để lặp liền mạch |
| `manifest.json` | Danh sách model kèm số đo ở 4.2, ảnh, âm thanh |

Kết quả: 22 model, 21 ảnh, 14 file âm thanh, tổng 8,9 MB.

### 4.4 Lắp ráp trong game (`assets.js`, `planes.js`)

- Mọi model được đưa về cùng cỡ: đạo cụ cao 1, máy bay có cạnh dài nhất bằng 1 rồi phóng lên 4.
- Một máy bay gồm thân, cánh quạt ở `nose`, phi công ở `seat` với động tác `Fly`, và khiên bong bóng ẩn sẵn.
- Cánh quạt là một đĩa mờ vẽ bằng shader, không phải model.
- Đạo cụ lặp lại (nấm, bụi cây, chậu) được vẽ gộp, chia theo ô 110 đơn vị để bỏ qua ô ngoài khung hình. Mỗi ô dùng bản nhiều mặt khi ở gần, ít mặt khi ở xa; các bản dùng chung đỉnh, danh sách mặt nằm trong `lod.json` (89 KB) do `game/tools/build-lod.mjs` tạo.

## 5. Game engine

### 5.1 Các file

| File | Việc |
|---|---|
| `track.js` | Hình dạng đường đua, độ cao mặt đất, vị trí mọi vật |
| `roster.js` | 8 máy bay, 5 bảo bối |
| `track-objects.js` | Rải hoa, nấm, bụi cây, hộp quà, sao, vòng gió |
| `sim.js` | Cuộc đua: gọi các phần dưới, va chạm, xếp hạng, phát sự kiện |
| `racer.js`, `flight.js` | Trạng thái và cách bay của một máy bay |
| `ai.js` | Đối thủ máy |
| `items.js` | Bảo bối, đạn, sao, vòng gió |
| `skills.js` | 8 tuyệt chiêu và lúc nào máy lái dùng chiêu |
| `math.js` | Hàm toán, số ngẫu nhiên có hạt giống |
| `main.js` | Khởi động, vòng lặp khung hình |
| `game-state.js` | Trạng thái dùng chung |
| `race.js`, `warm-up.js` | Dựng cuộc đua, nạp sẵn hình để không khựng |
| `screens/` | Menu, chọn máy bay, chọn đường, kết quả, hộp thoại |
| `hud.js` | Thông tin khi đua, bản đồ nhỏ |
| `input.js`, `camera.js` | Bàn phím và tay cầm, camera |
| `race-events.js` | Biến sự kiện thành tiếng, hạt, chữ |
| `race-view.js`, `shot-view.js`, `skill-effects.js` | Hình máy bay, đạn, tuyệt chiêu |
| `stage.js`, `planes.js` | Sân khấu chọn máy bay, ghép máy bay và phi công |
| `world/` | Cảnh: trời, đất, cỏ, nước, hầm, hoa, hàng rào |
| `graphics.js`, `post.js` | Bộ vẽ, hậu kỳ |
| `settings.js`, `quality.js` | Mức đồ họa, bộ tự động |
| `fps.js` | Bảng FPS khi thêm `?fps` |
| `fx.js` | Hạt và vệt cánh |
| `audio.js` | Nhạc, tiếng động, tiếng động cơ |
| `assets.js` | Nạp tài nguyên, khối tạm |
| `dom.js`, `three-utils.js` | Tiện ích nhỏ |

Mười file luật chơi (từ `track.js` tới `math.js` trong bảng) không dùng Three.js hay trình duyệt nên chạy được trong Node.

### 5.2 Vòng lặp

1. Mô phỏng chạy bước cố định 1/60 giây, độc lập với tốc độ vẽ.
2. `sim.step(input)` cập nhật trạng thái và phát sự kiện như `hit`, `star`, `lap`.
3. `race-events.js` đọc sự kiện để phát tiếng, tạo hạt và hiện chữ.
4. Cập nhật vị trí máy bay, camera, cảnh, rồi vẽ.

Cùng hạt giống và cùng thao tác thì `sim.js` cho kết quả giống nhau.

### 5.3 Dựng hình

| Phần | Cách làm |
|---|---|
| Cỏ | 34.000 ngọn gần và 62.000 ngọn xa, quấn quanh camera, đung đưa và rạp xuống khi máy bay lướt qua |
| Ánh sáng | Một mặt trời có bóng đổ 3072 px, ánh sáng trời, môi trường phòng mô phỏng |
| Nước, trời, sao, đom đóm | Shader tự viết |
| Hạt | Hồ cố định 2.600 hạt |
| Hậu kỳ | Phát sáng, nhòe tốc độ, vệt gió, tối góc, bạc màu khi trúng đòn, khử răng cưa 4× |
| Mức đồ họa | **Cao:** tối đa 1,5 điểm ảnh, khử răng cưa 4×, bóng 3072, đủ cỏ. **Vừa:** 1 điểm ảnh, FXAA, bóng 2048, cỏ 60%. **Thấp:** 66% độ phân giải, không khử răng cưa, không phát sáng, bóng 1024 vẽ lại mỗi 2 khung, cỏ 30%, bụi cây ít mặt nhất. Đổi có tác dụng ngay |
| Tự động (mặc định) | Ngoài cuộc đua hạ mức; trong cuộc đua chỉ đổi độ phân giải 100, 85, 70, 55%; nghẽn CPU thì dừng |

### 5.4 Camera

Bám sau đuôi 8,4 đơn vị, nghiêng nhẹ theo cua. Khi tăng tốc thì lùi xa thêm và góc nhìn mở từ 64° lên 81°. Có màn bay giới thiệu trước khi đua và xoay quanh máy bay khi về đích.

## 6. Luật chơi

### 6.1 Chế độ

| Chế độ | Nội dung |
|---|---|
| Đua một chặng | 8 máy bay, 3 vòng, 3 độ khó |
| Tính giờ | Một mình, 3 vòng, lưu kỷ lục trong trình duyệt |
| Giải Vườn Nhà | Vườn ngày rồi vườn đêm, cộng điểm 15, 12, 10, 8, 6, 4, 2, 1 |

| Đường đua | Độ dài một vòng | Đặc điểm |
|---|---|---|
| Vườn Sớm Mai | 1.439 đơn vị | Rừng hoa, hầm gỗ, ao sen |
| Vườn Đom Đóm | 1.526 đơn vị | Ban đêm, đèn lồng, đom đóm |

Mỗi đường có 16 hộp quà, 60 sao, 5 vòng gió. Đi ra khỏi hành lang bay thì bị kéo nhẹ về, không có tường cứng.

### 6.2 Điều khiển

| Hành động | Bàn phím | Tay cầm (chưa thử) |
|---|---|---|
| Bẻ lái, lên xuống | Phím mũi tên hoặc WASD | Cần trái |
| Lượn gắt | Space | A hoặc RT |
| Bắn | F | B |
| Bảo bối | E | X |
| Tuyệt chiêu | Q | Y |
| Lộn vòng | Shift | RB |
| Phanh | X | Không có |
| Tạm dừng | Esc | Không có |

### 6.3 Cơ chế chính

- **Lượn gắt:** giữ khi bẻ lái để nạp, thả ra khi nạp quá 45% thì được đẩy tới.
- **Bắn:** trúng 6 phát thì đối thủ xoay vòng 1 giây và mất 2 sao.
- **Sao:** tối đa 10, mỗi sao tăng 0,8% tốc độ và nạp thêm tuyệt chiêu.
- **Lộn vòng:** né mọi đòn trong 0,62 giây, chờ 1,3 giây mới dùng lại được.
- **Tuyệt chiêu:** mỗi máy bay một chiêu riêng, nằm trong `game/src/skills.js`. Chi tiết và số đo cân bằng ở [spec tuyệt chiêu](superpowers/specs/2026-12-26-eight-skills-design.md).

| Bảo bối | Tác dụng | Tỉ lệ khi dẫn trước | Tỉ lệ khi ở phía sau |
|---|---|---|---|
| Mật Ong | Tăng tốc 1,9 giây | 20% | 40% |
| Hạt Dẻ Ba Nhịp | 3 phát tự tìm mục tiêu | 30% | 30% |
| Khiên Bong Bóng | Chặn một đòn trong 7 giây | 25% | 10% |
| Bom Phấn Hoa | Thả phía sau, ai dính bị chậm 1,6 giây | 25% | Không có |
| Gió Lốc | Đuổi theo người đang đứng ngay trước | Không có | 20% |

"Phía sau" là hạng 5 trở xuống khi có 8 máy bay. Chế độ tính giờ luôn cho Mật Ong.

### 6.4 Đối thủ máy

Nhắm một điểm phía trước trên đường, tự tránh vật cản, tự lượn gắt, dùng bảo bối và bắn. Tốc độ theo độ khó: 90%, 97,5%, 103%. Ai dẫn quá xa người chơi thì chậm lại tối đa 7%, ai tụt xa thì nhanh lên tối đa 10%.

## 7. Kiểm tra

| Cách kiểm tra | Nội dung | Kết quả gần nhất |
|---|---|---|
| `npm test` | 8 máy hoàn thành 3 vòng ở 2 đường × 2 độ khó; thả tay không kẹt; bay ngược không tính vòng; khiên và lộn vòng chặn đòn; 12 test cho tuyệt chiêu; 11 test cho bộ đồ họa tự động | 30/30 đạt |
| `play-test.mjs` | Tự lái bằng phím thật cả 3 chế độ, chụp ảnh | Không lỗi, 60 FPS |
| `ui-test.mjs` | Âm lượng, tạm dừng, đua lại, cửa sổ nhỏ | Đạt |
| `bench-overview.mjs` | FPS, GPU, VRAM | 60 FPS ở 1080p, 25% GPU trên RTX 3060 |
| `bench-frame-cost.mjs` | GPU, CPU mỗi khung theo mức đồ họa | Vừa 32%, Thấp 12% GPU so với mức Cao cũ |
| `bench-hitches.mjs` | Khung khựng trong một vòng đua | Lần đo cuối 6/6 vòng không có khung nào quá 50 ms; lần trước đó 5/6 |
| `auto-quality-test.mjs` | Nút đổi mức, bộ tự động với máy khỏe, card yếu giả, CPU nghẽn | Đạt |

Địa chỉ game nhận tham số để thử nhanh, ví dụ `?go=garden&skip&auto&p=0&q=2`: vào thẳng đường đua, bỏ giới thiệu, tự lái, máy bay số 0, chất lượng cao. Thêm `?fps` để hiện FPS.

## 8. Giới hạn đã biết

| Giới hạn | Ghi chú |
|---|---|
| Chưa đo trên card yếu thật | Chỉ biết game nhẹ đi bao nhiêu trên RTX 3060 |
| Mức Thấp mất quầng sáng của đèn ban đêm | Do tắt hiệu ứng lóa sáng |
| Chưa có nút cảm ứng, chưa chơi mạng | |
| Tay cầm có code nhưng chưa thử | |
| Âm thanh chưa có người nghe duyệt | Mới kiểm tra bằng phổ âm và âm lượng |
| Script cài đặt chưa chạy trên máy trống | `pipeline/setup.sh` |
| Qwen-Image 2.1 cấm dùng thương mại | Ảnh và màu của mọi model đều dùng model này |
| Ít nội dung hơn video mẫu | 2/4 đường đua, 3/8 chế độ, chưa có trùm |

## Tài liệu liên quan

- [Roadmap](roadmap.md)
- [Số đo thời gian gen và mức dùng GPU](insight.md)
- [Tính khả thi và giấy phép](feasibility.md)
- [Cấu hình để chơi](system-requirements.md)
- [Phân tích video mẫu](video-analysis.md)
