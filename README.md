# Cánh Cỏ

Game đua máy bay arcade chạy trên trình duyệt. Bạn nhỏ bằng ngọn cỏ, bay thấp qua một khu vườn khổng lồ và đua với 7 đối thủ máy.

Đây là bản thử làm lại kiểu game trong một video, với hình ảnh, model 3D, nhạc và tiếng động sinh bằng AI chạy ngay trên máy. Tên, nhân vật, logo và tài nguyên đều làm mới, không lấy của tác giả gốc.

| | |
|---|---|
| ![Menu](docs/images/menu.jpg) | ![Chọn máy bay](docs/images/plane-select.jpg) |
| ![Đua ban ngày](docs/images/race-garden.jpg) | ![Đua ban đêm](docs/images/race-night.jpg) |
| ![Hầm gỗ](docs/images/log-tunnel.jpg) | ![Kết quả](docs/images/results.jpg) |

## Chơi

Cần [Node.js](https://nodejs.org) từ 22.12 (hoặc 20.19) và trình duyệt Chrome hoặc Edge.

```
cd game
npm install
npm run dev
```

Mở http://127.0.0.1:5199.

| Phím | Tác dụng |
|---|---|
| ← → hoặc A D | Bẻ lái |
| ↑ ↓ hoặc W S | Bay lên, bay xuống |
| Space | Giữ khi bẻ lái để lượn gắt, thả ra để vọt lên |
| F | Bắn |
| E | Dùng bảo bối |
| Q | Tuyệt chiêu khi vòng tím đầy |
| Shift | Lộn vòng né đòn |
| Esc | Tạm dừng |

## Cấu hình máy để chơi

| | Tối thiểu | Đề xuất |
|---|---|---|
| Mục tiêu | 720p, chất lượng thấp | 1080p, chất lượng cao, 60 FPS |
| Card đồ họa | Tích hợp đời mới: Intel Iris Xe, AMD Radeon tích hợp, Apple M1 | Card rời từ GTX 1650, 2 GB VRAM |
| CPU | 4 nhân | 6 nhân |
| RAM | 8 GB | 16 GB |
| Trình duyệt | Hỗ trợ WebGL 2 | Chrome hoặc Edge bản mới |

Hai cột trên là **ước tính**. Máy đã đo thật là RTX 3060: 60 FPS ở 1080p, dùng khoảng 25% GPU. Đồ họa mặc định là **Tự động**: máy đuối thì game tự giảm. Thêm `?fps` vào cuối địa chỉ để xem FPS trên máy bạn.

Game chạy trong trình duyệt nên dùng được trên Windows, macOS và Linux, nhưng mới thử thật trên Windows. Cần bàn phím (tay cầm có hỗ trợ nhưng chưa thử); điện thoại chưa chơi được. Số đo và lưu ý từng hệ điều hành: [docs/system-requirements.md](docs/system-requirements.md).

## Có gì trong game

- 2 đường đua: Vườn Sớm Mai (ban ngày) và Vườn Đom Đóm (ban đêm)
- 8 máy bay, mỗi chiếc có chỉ số và tuyệt chiêu riêng
- 5 bảo bối, hộp quà, sao, vòng gió tăng tốc, hầm gỗ, ao sen
- 3 chế độ: đua một chặng, tính giờ, giải hai chặng cộng điểm

## Giống video đến đâu

| | So với video |
|---|---|
| Giống | Góc nhìn sau đuôi máy bay, cỏ cao rậm, bố cục menu, màn chọn máy bay, thông tin khi đua, bảo bối, hầm gỗ, ao sen, bảng kết quả |
| Gần giống | Ánh sáng và màu: bản này tươi và phẳng hơn, video có sương và chiều sâu hơn. Đường đua của bản này thưa vật thể hơn |
| Chưa có | 2 trong 4 đường đua, 5 trong 8 chế độ, chế độ hành trình có trùm, bối cảnh phòng của bé, lời thoại nhân vật khi đua |

Không còn khối tạm nào trong game. Nhạc và tiếng động mới được kiểm tra bằng máy, chưa có người nghe duyệt.

## Vì sao làm game web

Video gốc cho thấy game chạy trong tab trình duyệt ở địa chỉ máy cục bộ. Tôi dùng Three.js và Vite: không phải cài phần mềm làm game nào, mở là chơi, dễ chụp ảnh và chạy thử tự động.

## Phần nào do AI, phần nào do code

| Phần | Cách làm |
|---|---|
| Ảnh bìa, icon, mây, vỏ cây, chân dung | Qwen-Image 2.1 |
| 8 máy bay, 8 phi công, nấm, chậu cây, bình tưới, ốc sên, bụi cây, hộp quà | Hunyuan3D 2.1 dựng hình, Qwen-Image tô màu |
| Khung xương và 3 động tác của phi công | Blender, bằng script `pipeline/rig.py` |
| Nhạc menu và nhạc đua | ACE-Step 1.5 |
| 12 tiếng động | Stable Audio Open |
| Cỏ, hoa, nước, trời, hàng rào, đèn lồng, hoa sen, sao, hiệu ứng | Viết bằng code |
| Tiếng động cơ, tiếng đếm ngược, tiếng bấm nút | Tổng hợp bằng code |

## Tạo lại tài nguyên

Cần card NVIDIA 12 GB VRAM, 32 GB RAM. Chi tiết và số đo ở [docs/feasibility.md](docs/feasibility.md). Model, ComfyUI và Blender nằm trong `models/` và `.tools/`, không đưa vào git.

Máy mới thì chạy `bash pipeline/setup.sh` trước (tải khoảng 40 GB). Script này gom lại các bước tôi đã làm tay, chưa chạy thử trọn vẹn trên máy trống.

```
.venv130/Scripts/python pipeline/gen.py concept    # ảnh concept
.venv130/Scripts/python pipeline/gen.py image      # ảnh 2D
.venv130/Scripts/python pipeline/gen.py model      # ảnh -> model 3D có màu
.venv130/Scripts/python pipeline/gen.py music
.venv130/Scripts/python pipeline/gen.py sfx
bash pipeline/rig-all.sh                         # gắn xương, đo chỗ ngồi, đóng gói vào game
```

Muốn làm lại một món, thêm tên và `--redo`, ví dụ `gen.py model plane_fox --redo --seed 5`. Lời mô tả của từng món nằm trong `pipeline/prompts.py`.

## Kiểm tra

```
cd game && npm test && npm run lint && npm run build
node game/tools/play-test.mjs http://127.0.0.1:5199/ work/play race 3    # tự lái bằng phím thật, chụp ảnh
node game/tools/ui-test.mjs                                       # cài đặt, tạm dừng, màn nhỏ
node game/tools/bench-overview.mjs                                             # FPS, GPU, VRAM
node game/tools/bench-frame-cost.mjs Cao=http://127.0.0.1:5199/?q=2 Thấp=http://127.0.0.1:5199/?q=0   # GPU, CPU mỗi khung
node game/tools/bench-hitches.mjs                                            # tìm khung khựng
node game/tools/auto-quality-test.mjs http://127.0.0.1:5199/ race             # chế độ đồ họa Tự động
node game/tools/build-lod.mjs                                             # chạy lại sau khi sinh lại bụi cây, đạo cụ
```

## Giấy phép cần nhớ

Ảnh và màu của model dùng Qwen-Image 2.1, **chỉ được dùng phi thương mại**. Muốn bán game thì phải xin giấy phép hoặc sinh lại bằng model khác. Đã thử Qwen-Image 2512 và Edit 2511 (Apache 2.0), dùng được, xem [insight.md phần D](docs/insight.md#d-thử-model-bán-được-qwen-image-2512-và-edit-2511). Hunyuan3D 2.1 không cho dùng ở EU, Anh và Hàn Quốc; đã thử TripoSG (MIT) thay thế, dùng được, xem [phần E](docs/insight.md#e-thử-thay-hunyuan3d-bằng-triposg).

## Tài liệu

- [Quy ước code](docs/code-convention.md)
- [Spec: từ sinh model đến gắn model và game engine](docs/spec.md)
- [Roadmap: việc cần cải thiện và techstack](docs/roadmap.md)
- [Đánh giá: chuyển model sang PlayCanvas](docs/playcanvas-evaluation.md)
- [Rút ra được gì: techstack, kỹ thuật, thời gian gen, mức dùng GPU](docs/insight.md)
- [Cấu hình để chơi, theo từng hệ điều hành](docs/system-requirements.md)
- [Phân tích video](docs/video-analysis.md)
- [Tính khả thi và số đo trên máy này](docs/feasibility.md)
