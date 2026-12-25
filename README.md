# Cánh Cỏ

Game đua máy bay arcade chạy trên trình duyệt. Bạn nhỏ bằng ngọn cỏ, bay thấp qua một khu vườn khổng lồ và đua với 7 đối thủ máy.

Đây là bản thử làm lại kiểu game trong một video, với hình ảnh, model 3D, nhạc và tiếng động sinh bằng AI chạy ngay trên máy. Tên, nhân vật, logo và tài nguyên đều làm mới, không lấy của tác giả gốc.

@@ANH@@

## Chơi

Cần [Node.js](https://nodejs.org) 22 và trình duyệt Chrome hoặc Edge.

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

## Có gì trong game

- 2 đường đua: Vườn Sớm Mai (ban ngày) và Vườn Đom Đóm (ban đêm)
- 8 máy bay, mỗi chiếc có chỉ số và tuyệt chiêu riêng
- 5 bảo bối, hộp quà, sao, vòng gió tăng tốc, hầm gỗ, ao sen
- 3 chế độ: đua một chặng, tính giờ, giải hai chặng cộng điểm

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

Cần card NVIDIA 12 GB VRAM, 32 GB RAM. Chi tiết và số đo ở [docs/kha-thi.md](docs/kha-thi.md). Model, ComfyUI và Blender nằm trong `models/` và `.tools/`, không đưa vào git.

Máy mới thì chạy `bash pipeline/cai-dat.sh` trước (tải khoảng 40 GB). Script này gom lại các bước tôi đã làm tay, chưa chạy thử trọn vẹn trên máy trống.

```
.venv130/Scripts/python pipeline/gen.py concept    # ảnh concept
.venv130/Scripts/python pipeline/gen.py image      # ảnh 2D
.venv130/Scripts/python pipeline/gen.py model      # ảnh -> model 3D có màu
.venv130/Scripts/python pipeline/gen.py music
.venv130/Scripts/python pipeline/gen.py sfx
bash pipeline/gan-xuong.sh                         # gắn xương, đo chỗ ngồi, đóng gói vào game
```

Muốn làm lại một món, thêm tên và `--lai`, ví dụ `gen.py model plane_fox --lai --seed 5`. Lời mô tả của từng món nằm trong `pipeline/assets.py`.

## Kiểm tra

```
cd game && npm test && npm run build
node pipeline/choi-thu.mjs http://127.0.0.1:5199/ work/play race 3    # tự lái bằng phím thật, chụp ảnh
node pipeline/thu-giao-dien.mjs                                       # cài đặt, tạm dừng, màn nhỏ
```

## Giấy phép cần nhớ

Ảnh và màu của model dùng Qwen-Image 2.1, **chỉ được dùng phi thương mại**. Muốn bán game thì phải xin giấy phép hoặc sinh lại bằng model khác.

## Tài liệu

- [Phân tích video](docs/phan-tich-video.md)
- [Tính khả thi và số đo trên máy này](docs/kha-thi.md)
