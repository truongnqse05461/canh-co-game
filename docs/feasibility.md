# Tính khả thi: chạy model trên máy này

Đo ngày 25/12/2026. Mục nào ghi **ước tính** là tôi chưa chạy.

## Kết luận

**Làm được, không tốn tiền.** Máy này chạy trọn chuỗi ảnh → model 3D → gắn xương → nhạc → tiếng động. Bộ nhớ card đồ họa (VRAM) sát trần, nên mỗi lần chỉ chạy một model và phải dùng bản nén.

Hai điều cần biết trước:

1. **Qwen-Image 2.1 và YuE 2 cấm dùng thương mại.** Định bán hoặc kiếm tiền từ game thì phải đổi model vẽ hoặc xin giấy phép.
2. **Bộ tô màu chính thức của Hunyuan3D 2.1 cần 21 GB VRAM**, máy này không đủ. Tôi thay bằng cách cho Qwen-Image tô 6 góc nhìn rồi dán lại lên model.

## Máy hiện tại

| Phần | Cấu hình |
|---|---|
| Card đồ họa | NVIDIA RTX 3060, 12 GB VRAM (màn hình và ứng dụng khác chiếm sẵn 0,7–1,7 GB) |
| CPU | Intel i5-14600KF, 14 nhân |
| RAM | 32 GB, lúc bắt đầu còn trống khoảng 12 GB |
| Ổ đĩa | Ổ D trống 320 GB, ổ C chỉ trống 24 GB |
| Hệ điều hành | Windows 11 Pro |

## Từng model trên máy này

| Model | Dùng để | Giấy phép | Kích thước đã tải | Kết quả |
|---|---|---|---|---|
| [Qwen-Image 2.1 Turbo](https://huggingface.co/Qwen/Qwen-Image-2.1) bản nén 8 bit | Ảnh concept, icon, tô màu model | **Chỉ phi thương mại** | 14,3 GB (bản đầy đủ khoảng 33 GB) | **Chạy được** |
| [Hunyuan3D 2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1), phần dựng hình | Ảnh → model 3D | Cho thương mại, trừ EU, Anh, Hàn Quốc; trên 1 triệu người dùng/tháng phải xin phép | 7,4 GB | **Chạy được** |
| Hunyuan3D 2.1, phần tô màu | Texture | Như trên | Không tải | **Không chạy được** ở bản gốc: README chính thức ghi cần 21 GB VRAM |
| [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) turbo | Nhạc | MIT, dùng thương mại được | 10 GB | **Chạy được** |
| [Stable Audio Open 1.0](https://huggingface.co/stabilityai/stable-audio-open-1.0) | Tiếng động | Miễn phí nếu doanh thu dưới 1 triệu USD/năm | 5,7 GB | **Chạy được** |
| [Blender 5.2](https://www.blender.org) + script | Gắn 11 xương, 3 động tác | GPL, sản phẩm làm ra không bị ràng buộc | 0,4 GB | **Chạy được**, dưới 3 giây mỗi nhân vật |
| [YuE 2](https://huggingface.co/m-a-p/YuE2-3B) | Nhạc có lời | Trọng số **phi thương mại** (CC BY-NC 4.0) | Không tải (7,3 GB) | **Ước tính: chạy được nhưng chậm.** Yêu cầu chính thức là Linux và 24 GB VRAM; có báo cáo thử nghiệm chạy trên Windows 8 GB |
| [UniRig](https://github.com/VAST-AI-Research/UniRig) | Gắn xương tự động | MIT | Không tải (khoảng 6,4 GB) | **Chưa thử.** Script Blender đã đủ dùng cho nhân vật đứng dang tay |

Tôi chọn ACE-Step thay cho YuE 2 vì game chỉ cần nhạc không lời, mà ACE-Step nhẹ hơn và được dùng thương mại.

## Số đo thật

| Việc | Thời gian | VRAM cao nhất (cả máy) | RAM cao nhất (cả máy) |
|---|---|---|---|
| Ảnh 1024×1024, 8 bước, lần đầu | 16,2 giây | 11,4 GB | 23 GB |
| Ảnh 1024×1024, các lần sau | 12–13 giây; 9,6 giây nếu giữ nguyên lời nhắc | 11,7 GB | 24 GB |
| Icon nhỏ nền trong suốt | 4,6 giây | 11,1 GB | 23 GB |
| Ảnh → model 3D có màu, trọn chuỗi | Khoảng 3 phút 10 giây | 11,8 GB | 29,7 GB |
| Nhạc 60 giây | 9 giây, lần đầu 15–16 giây | 11,0 GB | 25 GB |
| Tiếng động | 3–6 giây, lần đầu 9–10 giây | 4,0 GB | 25 GB |

Trong một model 3D: dựng hình 51 giây, xuất lưới 42 giây, Qwen đọc ảnh mẫu 33 giây rồi tô 6 góc 51 giây, còn lại là nạp model và dán màu. Số đo chi tiết nằm ở [insight.md](insight.md).

**Bản PyTorch ảnh hưởng rất lớn.** Với bản cu128, ComfyUI tắt phần tăng tốc và mỗi ảnh mất khoảng 48 giây. Đổi sang bản cu130 còn 12–13 giây, nhanh gần 4 lần trên cùng máy.

## Cấu hình cần để làm visual như video

| Mức | Card đồ họa | RAM | Ổ trống | Làm được gì | Căn cứ |
|---|---|---|---|---|---|
| Tối thiểu | NVIDIA 12 GB VRAM | 32 GB | 80 GB | Trọn chuỗi như dự án này, dùng bản nén | Đo thật trên máy này |
| Khuyến nghị | NVIDIA 24 GB (RTX 3090, 4090) | 64 GB | 150 GB | Thêm bộ tô màu gốc của Hunyuan3D, YuE 2, giữ nhiều model cùng lúc | Ước tính theo yêu cầu chính thức |
| Máy tác giả | Mac M1 Max, bộ nhớ chung | 64 GB | Không rõ | Video trong bài post | Bài post |

Để **chơi** game thì nhẹ hơn nhiều, không cần các model trên. Trên máy này game đạt 60 FPS ở 1920×1080, dùng 25% GPU và khoảng 0,7 GB VRAM. Tôi chưa thử trên máy yếu hơn.

Nếu nâng cấp máy này, nên ưu tiên RAM lên 64 GB trước: lúc dựng 3D, RAM trống có lần chỉ còn 2,1 GB. Card 24 GB chỉ cần khi muốn dùng bộ tô màu gốc.

## Phương án khác

| Phương án | Giá | Khi nào nên dùng |
|---|---|---|
| Thuê máy [RunPod](https://www.runpod.io/pricing) | RTX 3090 24 GB: 0,50 USD/giờ. RTX 4090: 0,89 USD/giờ | Cần bộ tô màu gốc hoặc YuE 2 |
| API [Hunyuan3D v2 trên fal](https://fal.ai/models/fal-ai/hunyuan3d/v2) | 0,16 USD model trắng, 0,48 USD có màu | Cần ít model, không muốn cài |
| API [Hunyuan3D v3 trên fal](https://fal.ai/models/fal-ai/hunyuan3d-v3/image-to-3d) | 0,30–0,60 USD mỗi model, tùy chọn thêm 0,20 USD | Muốn chất lượng cao hơn bản mở |
| API Qwen-Image 2.1 | 0,02–0,055 USD mỗi ảnh 1K (**theo trang tổng hợp bên thứ ba, tôi chưa kiểm chứng được ở trang gốc**) | Cần rất nhiều ảnh |
| Đổi sang Qwen-Image đời trước (2512) | Miễn phí, Apache 2.0 | **Khi muốn bán game.** Đã thử trên máy này, cần thêm Edit 2511 để tô màu, xem [insight.md phần D](insight.md#d-thử-model-bán-được-qwen-image-2512-và-edit-2511). Dựng khối thì thay Hunyuan3D bằng TripoSG (MIT), xem [phần E](insight.md#e-thử-thay-hunyuan3d-bằng-triposg) |

Giá xem tháng 12/2026. Ví dụ 22 model 3D như game này: khoảng 11 USD nếu gọi API v2 có màu, hoặc miễn phí nếu chạy trên máy này.

Tôi chưa trả tiền hay tạo tài khoản ở dịch vụ nào.
