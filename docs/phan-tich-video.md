# Phân tích bài post và video

Nguồn: [bài post trong nhóm Facebook](https://www.facebook.com/groups/1385451906420187/permalink/1715114446787263/), đăng 23/12/2026, đọc được không cần đăng nhập. Tôi đọc được 21/70 bình luận; phần còn lại Facebook đòi đăng nhập nên không đọc.

Video dài 3 phút 24 giây, 1576×1080, 30 khung/giây. Khung hình gốc nằm ở `private/khung-hinh/` và không đưa vào git.

## Tóm tắt

Đây là game **đua máy bay arcade kiểu kart**, chạy ngay trong trình duyệt. Người chơi cỡ bằng ngọn cỏ, bay thấp qua khu vườn khổng lồ, đua 3 vòng với 7 đối thủ máy, vừa đua vừa nhặt và dùng bảo bối.

## Tác giả nói rõ gì

| Nội dung | Nguồn |
|---|---|
| Làm trong khoảng 5 giờ, từ con số 0 | Bài post |
| Code viết bằng Claude Opus 5.6 | Bài post |
| Hình ảnh, 3D, âm thanh, nhạc đều dùng model chạy local | Bài post |
| Máy của tác giả: **Mac M1 Max, 64 GB RAM** | Bài post |
| Hashtag: ACE-Step 1.5, YuE 2, SFX, VFX, Blender, QwenImage, Hunyuan3D | Bài post |
| Đây là bản demo để thử sức model, không phải game hoàn chỉnh | Bình luận của tác giả |
| Bản đầu tải chậm trên điện thoại, sau đó đã tối ưu | Bình luận của tác giả |

Tác giả có để link chơi thử trong bình luận. Tôi chưa mở trang đó, mọi nhận xét dưới đây chỉ dựa trên video.

## Đối chiếu lời nhắn của bạn owner

| Lời nhắn | Kết quả đối chiếu |
|---|---|
| "Qwen Image 2.1" | Model này có thật, ra tháng 9/2026. Nhưng bài post **chỉ ghi "QwenImage", không ghi số phiên bản**. |
| "Dùng Hunyuan chuyển ảnh sang 3D" | Khớp hashtag Hunyuan3D. Bài không ghi phiên bản; bản mới nhất có trọng số mở là 2.1. |
| "Gắn khung xương" | Bài không nói. Chỉ có hashtag Blender, nên gắn xương bằng Blender là **suy đoán**. |

## Game trong video

| Mục | Quan sát |
|---|---|
| Camera | Góc nhìn thứ ba, bám sau máy bay, nghiêng theo cua, mở rộng góc nhìn khi tăng tốc |
| Vòng chơi | Menu → chọn máy bay → chọn chặng → giới thiệu chặng → đếm ngược → 3 vòng → hạng → bảng điểm → chặng sau |
| Thời lượng | Một vòng khoảng 33 giây; người chơi về đích sau khoảng 1 phút 38 giây |
| Điều khiển | Space khi bẻ lái để lượn gắt, F bắn, E bảo bối, Shift lộn vòng, Q tuyệt chiêu |
| Chế độ | 8 chế độ: Hành Trình, Giải, Đua một chặng, Loại Dần, Đua với bóng mình, Đoạt Sao, Đấu Đội, Đánh Trùm. Video chỉ chơi **Giải**. |
| Nhân vật | 8 cặp máy bay và phi công, mỗi máy bay có 5 chỉ số và một nội tại |
| Môi trường | 4 chặng. Video chơi trọn chặng vườn và vài giây chặng phòng trẻ em |
| Đạo cụ vườn | Cỏ dày, hoa khổng lồ, nấm, gốc cây rỗng, bình tưới, ao sen, cỏ nến, chậu cây, hàng rào |
| Animation | Phi công vẫy tay ở màn chọn, cánh quạt quay, máy bay nghiêng và lộn vòng, cỏ và nước chuyển động |
| VFX | Vệt cánh, lửa đẩy, nhòe tốc độ, vòng tăng tốc, khói, khiên hoa sen, tia sao, màn hình bạc màu khi có người dùng Đồng Hồ Cát |
| UI | Hạng lớn ở góc trái dưới, bản đồ nhỏ góc phải dưới, ô bảo bối, thứ tự 8 tay đua, lời trêu của đối thủ, nhật ký hạ gục |

## Âm thanh

Tôi không nghe được trực tiếp, chỉ đọc phổ tần số:

- Nhạc bắt đầu ở khoảng giây thứ 4,5. Nhạc menu nhẹ, có nốt rời rõ.
- Khi vào đua (khoảng giây 76) xuất hiện một dải âm trầm liên tục, cao độ trượt lên xuống. Khả năng cao là tiếng động cơ đổi theo tốc độ.
- Các dải nhiễu rộng ngắn trùng với lúc tăng tốc, giống tiếng gió vút.

## Techstack: phần nào là suy đoán

| Hạng mục | Nhận định | Độ chắc |
|---|---|---|
| Chạy trên web | Thanh địa chỉ hiện `localhost:5190` | Thấy rõ |
| Engine Three.js | Cổng kiểu Vite, cỏ instanced, hậu kỳ kiểu web | Suy đoán |
| Qwen-Image làm ảnh concept, chân dung, icon, ảnh bìa | Phong cách ảnh đồng nhất | Suy đoán, hợp hashtag |
| Hunyuan3D làm máy bay, nhân vật, đạo cụ lớn | Bề mặt mềm, chi tiết hơi chảy, đúng kiểu mesh sinh bằng AI | Suy đoán, hợp hashtag |
| Cỏ, nước, thân hoa, hàng rào làm bằng code | Hình khối đều, lặp lại | Suy đoán |
| ACE-Step hoặc YuE 2 làm nhạc | Không biết bài nào của model nào | Không rõ |
| Công cụ SFX | Chỉ có chữ "SFX", không nêu tên | Không rõ |
