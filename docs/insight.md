# Rút ra được gì từ việc làm game này

Ghi ngày 25/12/2026. Số liệu thô từng lần gen: [generation-log.csv](generation-log.csv).

## Những điều quan trọng nhất

1. **Làm được trên máy tầm trung.** RTX 3060 12 GB chạy đủ các khâu: vẽ, dựng 3D, tô màu, nhạc, tiếng động. Không tốn tiền thuê hay gọi API.
2. **Vẽ và âm thanh nhanh, 3D chậm.** Một ảnh mất 10–13 giây, một bản nhạc 9–16 giây, một tiếng động 3–6 giây. Một model 3D có màu mất hơn 3 phút.
3. **Phần tốn công là nối các bước với nhau.** Từng model AI chạy ổn. Lỗi nằm ở chỗ giao nhau: model quay sai hướng, màu dán lệch, lưới bị thủng.
4. **Máy phải tự chấm được kết quả.** Tôi viết phép đo độ khớp giữa màu và hình; món nào lệch thì tự tô lại. Cách này bắt được phần lớn lỗi, nhưng mặt gấu trúc tô lệch vẫn lọt qua, nên vẫn cần người nhìn lại.
5. **Cài đúng bản phần mềm quan trọng ngang card mạnh.** Đổi một bản PyTorch, cùng card, tốc độ vẽ tăng gần 4 lần.
6. **VRAM 12 GB đủ, nhưng RAM 32 GB hơi chật.** Có lúc máy chỉ còn trống 2,1 GB RAM. Nếu nâng cấp, tôi sẽ thêm RAM lên 64 GB trước khi đổi card.
7. **AI không làm hết.** Cỏ, nước, trời, hiệu ứng, luật chơi, giao diện đều là code. Đây mới là phần làm khung hình trông giống video.
8. **Coi chừng giấy phép.** Qwen-Image 2.1 và YuE 2 không cho dùng thương mại. Muốn bán game thì phải thay hai model này.
9. **Phải nhìn lại từng nhân vật.** Lần vẽ đầu, con vịt ra quá giống một nhân vật nổi tiếng nên tôi phải đổi trang phục.

## A. Game trong bài post

Nguồn: bài post, 21/70 bình luận đọc được khi không đăng nhập, và video. Tôi không mở link chơi thử của tác giả.

### Techstack

| Khâu | Tác giả nêu | Tôi suy ra từ video |
|---|---|---|
| Code | Claude Opus 5.6 | |
| Ảnh | QwenImage, không nêu phiên bản | Dùng cho ảnh bìa, chân dung, icon |
| 3D | Hunyuan3D, không nêu phiên bản | Dùng cho máy bay, nhân vật, đạo cụ lớn |
| Gắn xương, animation | Không nêu, chỉ có hashtag Blender | Phi công vẫy tay nên có xương; làm bằng Blender là suy đoán |
| VFX | Chỉ có hashtag VFX | Vệt cánh, khói, khiên, nhòe tốc độ; nhiều khả năng viết bằng code |
| Nhạc | ACE-Step 1.5 và YuE 2, không nêu bài nào của model nào | |
| SFX | Chỉ có hashtag SFX, không nêu công cụ | |
| Game engine | Không nêu | Chạy trong trình duyệt ở `localhost:5190`; Three.js là suy đoán |

### Cấu hình, thời gian, quy trình

| Hạng mục | Tác giả nói gì |
|---|---|
| Máy | Mac M1 Max, 64 GB RAM |
| Tổng thời gian làm game | Khoảng 5 giờ, từ con số 0 |
| Thời gian gen từng model | Không nêu |
| Mức dùng GPU, bộ nhớ | Không nêu |
| Thứ tự các bước | Không nêu |
| Chỗ phải sửa tay | Không nêu. Có người hỏi trong bình luận, tôi không thấy câu trả lời |
| Sửa sau khi đăng | Game tải chậm trên điện thoại, tác giả đã tối ưu hiệu năng và bộ nhớ đệm |
| Mục đích | Bản demo để thử sức các model, chưa phải game đầy đủ |

## B. Lần làm trên máy này

Máy: RTX 3060 12 GB, i5-14600KF, 32 GB RAM, Windows 11. Tất cả chạy qua ComfyUI 0.50.0, PyTorch 2.14 cu130, mỗi lần một việc.

### Đường đi của một món đồ

1. Qwen-Image vẽ ảnh concept (nhân vật đứng dang tay, máy bay chụp chéo).
2. Hunyuan3D dựng hình khối từ ảnh, chưa có màu.
3. Dựng lại lưới cho kín, giảm còn 14.000–20.000 mặt, xoay về hướng chuẩn, trải phẳng bề mặt.
4. Chụp model xám từ 6 góc, ghép thành một tờ, đưa Qwen-Image tô theo concept.
5. Chấm độ khớp từng góc. Lệch thì tô lại, đạt thì dán màu lên model.
6. Nhân vật: Blender tự gắn 11 xương và tạo 3 động tác (đứng, vẫy tay, lái).
7. Script tự đo vị trí mũi và buồng lái, nén, đưa vào game.

### Số đo

| Việc | Model, bản nén | Thiết lập | Tổng | Nạp | Gen | Đọc đề, giải mã, xử lý khác | GPU trung bình | VRAM đỉnh | RAM đỉnh |
|---|---|---|---|---|---|---|---|---|---|
| Ảnh concept | Qwen-Image 2.1 Turbo, int8 | 1024×1024, 8 bước | 9,6 giây; 12–13 giây khi đổi lời nhắc | 0,1–0,7 giây | 8,1 giây | 1,4–3,6 giây | 84–95% | 11,7 GB | 23,8 GB |
| Icon | Như trên | 512×512, 8 bước | 2,5 giây; khoảng 4,6 giây khi đổi lời nhắc | 0,1–0,6 giây | 1,9 giây | 0,4–2,9 giây | 67–83% | 11,5 GB | 24,6 GB |
| Model 3D có màu | Hunyuan3D 2.1 fp16, rồi Qwen-Image int8 | Dựng 30 bước, tô 8 bước | 188 giây (184–200) | 5 giây | 102 giây | 81 giây | 88–93% | 11,8 GB | 29,7 GB |
| Nhạc 60 giây | ACE-Step 1.5 turbo 2B | 8 bước | 8,5–8,9 giây; lần đầu 15,4 giây | 0,6–4,2 giây | 1,6 giây | 6–10 giây | 50–83% | 11,0 GB | 25,0 GB |
| Tiếng động 6 giây | Stable Audio Open 1.0 | 50 bước | 5,6–5,8 giây; lần đầu 9,8 giây | 0–2,8 giây | 5,4–6,1 giây | 0,1–0,9 giây | 25–44% | 4,0 GB | 25,0 GB |

Card ăn khoảng 170 W khi vẽ và dựng 3D, 138 W khi làm nhạc, 80 W khi làm tiếng động. Lúc sinh hàng loạt, mỗi tiếng động chỉ mất khoảng 3,2 giây, nhanh hơn lúc đo riêng; tôi chưa rõ vì sao.

Thời gian tổng, VRAM và RAM được ghi ở mọi dòng trong file CSV. Phần tách nạp/gen và % GPU chỉ có ở 16 model 3D cuối, 1 ảnh concept và 12 lần đo riêng, vì tôi thêm bộ đo này giữa chừng. Các ô trống trong CSV là chưa đo.

"Nạp" là thời gian đưa model vào card. "Đọc đề" là bước hiểu lời nhắc và ảnh mẫu, gồm cả nạp bộ đọc chữ. ComfyUI nạp model theo kiểu cuốn chiếu nên hai phần này không tách tuyệt đối được. VRAM và RAM là của cả máy, gồm khoảng 0,7–1,7 GB VRAM của màn hình.

Trong một model 3D: dựng hình 51 giây, chuyển hình khối thành lưới 42 giây, Qwen đọc concept và 6 góc xám 33 giây, tô màu 51 giây, còn lại là nạp model, dán màu và xử lý lưới. Phần của Qwen chiếm gần một nửa.

### Phải làm lại bao nhiêu lần

Tổng thời gian máy gen được ghi lại là 129 phút, trong đó 117 phút dành cho 3D.

| Nhóm | Kết quả |
|---|---|
| Ảnh concept | 19 trong 22 món đạt ngay lần đầu. Vịt, bụi cây và thỏ phải vẽ lại một lần |
| Model 3D | 14 trong 22 món dùng kết quả lần đầu |
| Ếch và máy bay ếch | 5 và 4 lần. Đây là món mẫu để dò lỗi cả quy trình |
| Máy bay cá chép | 6 lần, gồm 3 lần chỉ tô lại. Lỗi do model quay sai hướng |
| Máy bay cáo, máy bay thỏ, bụi cây, thỏ, gấu trúc | 2 lần mỗi món |
| Ảnh 2D, nhạc, tiếng động | Dùng luôn lần đầu. Riêng âm thanh thì chưa có ai nghe duyệt |

Có hai lần chạy model 3D không kịp ghi số đo: hộp quà và một lần của máy bay cáo.

### Game engine và hiệu năng

**Three.js 0.188 + Vite.** Lý do: video gốc cũng chạy trong trình duyệt, không phải cài phần mềm làm game, mở là chơi, và dễ cho máy tự chơi thử, tự chụp ảnh.

Đo trên chính máy này, đã tắt ComfyUI, Chrome chạy ẩn, 8 máy bay cùng đua:

| Độ phân giải | FPS | GPU | VRAM cả máy |
|---|---|---|---|
| Chưa mở game | | 2% | 0,8 GB |
| 1280×720, khóa 60 FPS | 59 | 17% | 1,3 GB |
| 1920×1080, khóa 60 FPS | 60 | 25% | 1,5 GB |
| 1920×1080, không khóa | 290 | 99% | 1,6 GB |

Mỗi khung hình vẽ khoảng 3,1 triệu tam giác, cao nhất 3,9 triệu, qua chừng 182 lệnh vẽ. Toàn bộ ảnh, model và âm thanh nặng 8,9 MB. Tôi chưa đo trên điện thoại hay máy yếu hơn.

### Kỹ thuật hiệu quả

| Kỹ thuật | Kết quả |
|---|---|
| Đổi PyTorch cu128 sang cu130 | Ảnh 1024: 48 giây xuống 12–13 giây |
| Tô 6 góc trên cùng một tờ ảnh | Màu đồng nhất giữa các mặt, không cần bộ tô màu gốc đòi 21 GB VRAM |
| Dựng lại lưới thành khối kín trước khi giảm mặt | Thêm khoảng 1 giây; số mảnh bề mặt của máy bay ếch từ khoảng 15.000 xuống 528 |
| Xoay model về hướng chuẩn trước khi tô | Độ khớp máy bay cáo từ 0,42 lên 0,98 (tối đa là 1) |
| Co giãn từng góc tô cho khít khung hình | Cứu được các góc Qwen vẽ to hoặc nhỏ hơn vài phần trăm |
| Kéo màu ra ngoài viền trước khi dán | Hết viền trắng ở tay chân |
| Hàn đỉnh trước khi gắn xương | Blender tự tính được trọng số cho toàn bộ đỉnh; trước đó thất bại 100% |
| Tự dò và cắt tấm đế Hunyuan3D hay thêm dưới chân nhân vật | Thỏ đứng thẳng trên khúc gỗ, không còn đế trắng |
| Cắt nhạc tròn ô nhịp rồi hòa đuôi vào đầu | Điểm nối vòng lặp rơi đúng nhịp |

### Kỹ thuật thất bại

| Đã thử | Vì sao hỏng |
|---|---|
| Lặp lại mặt trước ở ô thứ 6 của tờ tô màu | Qwen chỉ tô đúng ô đó, năm ô kia để xám |
| Dán màu cho mặt đáy | Qwen hay vẽ nhầm thành mặt trên hoặc mặt sau, nên tôi bỏ góc này |
| Trải bề mặt thẳng từ lưới gốc | Lưới có vỏ kép, vỡ thành hàng chục nghìn mảnh |
| Đổi kiểu trải bề mặt, hàn đỉnh lúc trải | Không giúp gì, vì lỗi nằm ở lưới gốc |
| Concept bụi cây nhiều lá nhỏ | Giảm mặt xong thành cục đá nhăn; đổi sang khối tròn mượt |
| Đoán đầu và đuôi máy bay theo chỗ cao nhất | Sai với cá chép vì có vây lưng; chuyển sang tìm trục đối xứng |

### Nút thắt

- **Đổi model trong VRAM.** Một món 3D phải nạp lần lượt Hunyuan3D rồi Qwen-Image. Nếu dựng hình hết một lượt rồi mới tô màu một lượt thì sẽ nhanh hơn; tôi chưa làm.
- **RAM.** ComfyUI giữ sẵn model trong RAM để nạp lại cho nhanh, nên dễ chạm trần 32 GB.
- **Không nghe được âm thanh.** Tôi chỉ kiểm tra nhạc và tiếng động qua phổ âm và âm lượng. Cần người nghe lại.

### Mẹo dùng lại được

- Làm trọn một nhân vật từ đầu đến khi vào game rồi mới chạy hàng loạt. Gần như mọi lỗi đều lộ ra ở nhân vật đầu tiên.
- Game phải chạy được bằng khối tạm trước, tài nguyên AI thay vào dần.
- Khi mô tả ảnh nhiều góc cho Qwen, nói rõ từng ô là mặt nào và mũi quay về đâu.
- Concept cho Hunyuan3D nên là khối tròn, mượt, nền trắng, không có chi tiết mảnh.
- Lưu số đo từng lần chạy ngay từ đầu, đừng để đến cuối.

## C. Thời gian gen theo GPU

Cách đọc: **Đo thật** là tôi chạy trên máy này. **Công bố** là số người khác đăng, tôi không chạy lại. **Ước tính** là số suy ra, không ai đo.

### Qwen-Image 2.1 Turbo, 1024×1024, 8 bước

| GPU | Thời gian một ảnh | Loại số | Cấu hình và nguồn |
|---|---|---|---|
| RTX 3060 12 GB | 9,6 giây; 12–13 giây khi đổi lời nhắc | Đo thật | ComfyUI 0.50, int8, PyTorch cu130 |
| RTX 3060 12 GB | 15,0 giây | Công bố | ComfyUI, [trang workflow trên Civitai](https://civitai.com/models/2995369/qwen-image-21-turbo-8-steps-comfyui-workflow) |
| RTX 3090 24 GB | 12,2 giây; 3,55 giây với bộ tăng tốc riêng | Công bố | **Khác model:** bản "Fast" 6 bước, 992 px, Linux, [comfyui-qwen-image-2.1-fast](https://huggingface.co/iamasifnawaz/comfyui-qwen-image-2.1-fast) |
| RTX 4090 24 GB | 1,7–2,1 giây với bộ tăng tốc riêng | Ước tính | Cùng nguồn, tác giả ghi là suy ra từ số đo RTX 3090 |
| RTX 5090 32 GB | 2,17 giây | Công bố | ComfyUI 0.45, cùng file int8 như máy này, [BennyDaBall](https://huggingface.co/BennyDaBall/Qwen-Image-2.1-Turbo-NVFP4) |
| Mac M1 Max 64 GB | Không tìm thấy | | Tác giả bài post không nêu |

### Hunyuan3D 2.1, ảnh → model 3D có màu

| GPU | Dựng hình | Tô màu | Loại số | Cấu hình và nguồn |
|---|---|---|---|---|
| RTX 3060 12 GB | 93 giây, gồm 42 giây chuyển thành lưới | 84 giây, gồm 33 giây đọc ảnh mẫu | Đo thật | 30 bước, lưới 256³; tô bằng Qwen-Image chứ không phải bộ tô gốc |
| RTX 4090 24 GB | Khoảng 40 giây | Khoảng 23 giây | Công bố | 50 bước, tô 10 bước đã tối ưu, không tính nạp model, [Hunyuan3D-Tools](https://github.com/WizardsForgeGames/Hunyuan3D-Tools) |
| RTX 5090 32 GB | Khoảng 53 giây | Khoảng 42 giây | Công bố, trích lại | [VFXRendering](https://vfxrendering.com/hunyuan3d/) dẫn số của ai-muninn, không tính nạp model |

Ba dòng này khác số bước và khác cách tô màu, nên chỉ so được độ lớn. RTX 5090 trông chậm hơn RTX 4090 là do cấu hình chạy khác nhau.

### Nhạc: ACE-Step 1.5

| GPU | Thời gian | Loại số | Nguồn |
|---|---|---|---|
| RTX 3060 12 GB | 8,5–8,9 giây cho 60 giây nhạc; 15 giây cho 100 giây nhạc | Đo thật | Bản turbo 2B, 8 bước |
| RTX 3090 | Dưới 10 giây một bài | Công bố | [README của ACE-Step](https://github.com/ace-step/ACE-Step-1.5) |
| A100 | Dưới 2 giây một bài | Công bố | Cùng nguồn |

### Tiếng động: Stable Audio Open 1.0

| GPU | Tốc độ | Loại số | Nguồn |
|---|---|---|---|
| RTX 3060 12 GB | Khoảng 9 bước/giây | Đo thật | 50 bước, đoạn 6 giây |
| RTX 3090 | 8 bước/giây | Công bố | [Bài báo Stable Audio Open](https://arxiv.org/html/2407.14358v2), mục 5.4 |
| RTX A6000 | 11 bước/giây | Công bố | Cùng nguồn |
| H100 | 20 bước/giây | Công bố | Cùng nguồn |

Bài báo đo trên đoạn âm thanh dài hơn (model tạo tối đa 47 giây), nên không so trực tiếp với số của máy này.
