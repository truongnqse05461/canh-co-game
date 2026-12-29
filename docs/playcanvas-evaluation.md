# Đánh giá: chuyển model của game sang PlayCanvas

Ngày 29/12/2026. Đây là báo cáo, **chưa sửa gì trong game**. Bản PlayCanvas đã xem: 2.25.0, giấy phép MIT.

## Kết luận

| Câu hỏi | Trả lời |
|---|---|
| Đưa 22 file model hiện có sang PlayCanvas được không? | **Được, 1-1.** Giữ nguyên file, không phải sinh lại |
| Đưa các model dựng bằng code sang được không? | Được, nhưng phải viết lại phần dựng hình |
| Trông giống hệt bản hiện tại ngay không? | **Không.** Hình dáng và động tác khớp, màu và độ bóng phải chỉnh lại |
| Chỉ đổi model, giữ Three.js cho phần còn lại được không? | Không nên. Hai engine không dùng chung cảnh, bóng đổ và chiều sâu. Đổi thì phải đổi cả phần vẽ |
| Thay bằng model có sẵn trong kho của PlayCanvas được không? | Không có cơ sở để thay 1-1 |

**Đề xuất: giữ Three.js.** Model không phải là vật cản, nhưng chuyển sang không làm model đẹp hơn, mà phải viết lại khoảng 2.100 dòng code vẽ. Chỉ nên chuyển nếu PlayCanvas là yêu cầu bắt buộc, hoặc bạn cần trình soạn thảo cảnh của nó.

## Đã thử thật

Tôi nạp cả 22 file GLB vào hai engine trên một trang nháp, cùng góc máy, rồi so kết quả.

![Mỗi cặp: trái là Three.js, phải là PlayCanvas](images/playcanvas-models.jpg)

*Mỗi cặp: trái là Three.js, phải là PlayCanvas. Đốm sáng ở bản PlayCanvas là do chưa chỉnh độ bóng.*

| Kiểm tra | Kết quả |
|---|---|
| Nạp file nén (meshopt, WebP, số nguyên) | 22/22. Chỉ cần khai báo bộ giải nén một lần |
| Số đỉnh, số mặt | 22/22 bằng nhau |
| Kích thước, vị trí | 14/14 model tĩnh trùng khớp |
| Đường viền trên ảnh | 38/38 ảnh trùng từ 99,99% trở lên, gồm hai động tác Wave và Fly của 8 phi công |
| Xương và động tác | 8/8 phi công: 11 xương, đủ Idle, Wave, Fly, đúng độ dài |
| 8 phi công cùng lúc, mỗi con một nhịp | Được |
| Làm mờ (chiêu của Cú Mèo) | Được |
| Bản ít mặt trong `lod.json` | 5/5 model khớp số đỉnh và số mặt; vẽ thử bản thấp nhất của bụi cây được |
| Vẽ hàng loạt | Được, thử 400 bụi cây |
| Màu | Lệch trung bình 12–20 trên thang 255, khi chưa chỉnh ánh sáng và độ bóng |

## Từng nhóm model

| Nhóm | Số lượng | Chuyển thế nào |
|---|---|---|
| Máy bay | 8 file | Dùng nguyên file. Vị trí ghế và mũi trong `manifest.json` vẫn dùng được |
| Phi công | 8 file | Dùng nguyên file. Viết lại phần chuyển động tác |
| Nấm, chậu, bình tưới, ốc sên, bụi cây, hộp quà | 6 file | Dùng nguyên file. Viết lại phần vẽ hàng loạt và chọn bản ít mặt |
| Hoa, lá sen, cỏ nến, sao, hàng rào, cổng, đèn lồng, vòng gió, hầm gỗ | Dựng bằng code | Viết lại. PlayCanvas không có sẵn công cụ đùn khối từ hình 2D, mà sao và hàng rào đang dùng |
| Cánh quạt, bong bóng khiên, đạn, hạt | Dựng bằng code | Viết lại, gồm cả shader |

Một điểm dễ vấp: PlayCanvas trả về tọa độ đỉnh dạng số nguyên đã nén. Code đo kích thước hoặc gộp hình phải tự đổi về số thực.

## Phải viết lại những gì

| | Số dòng | Tỉ lệ |
|---|---|---|
| 18 file gắn chặt với Three.js | 2.079 | 37% |
| Camera, HUD, máy bay đang đua, `warm-up.js`, `race.js`, `main.js` | Sửa một phần | |
| Mô phỏng, máy tự lái, vật phẩm, luật đua, âm thanh, menu | Giữ nguyên | |

Con số "khoảng 70%, 6 trong 10 file" trong [roadmap](roadmap.md) là trước khi tách file, nay đã cũ.

Phần khó, theo thứ tự:

1. **Cỏ, đất, cánh hoa:** đang chèn code vào shader của Three.js. PlayCanvas có cơ chế tương tự nhưng tên và cấu trúc khác hẳn.
2. **Ánh sáng và màu:** PlayCanvas không có đèn bầu trời và mặt đất (hemisphere light) như game đang dùng, phải làm cách khác rồi chỉnh màu lại từ đầu.
3. **Hậu kỳ:** có sẵn bloom, nhưng thuật toán khác. FXAA chỉ có bản script kiểu cũ; bản mới dùng SMAA hoặc TAA.
4. **8 shader viết riêng:** trời, nước, hạt, bụi bay, vệt gió, cánh quạt, khiên, hiệu ứng tốc độ. Phần tính toán giữ được, phần khai báo phải sửa.

## Được và mất

| Được | Mất hoặc rủi ro |
|---|---|
| Có trình soạn thảo cảnh trên web | Dự án dựng cảnh bằng code, nên ít dùng tới |
| Có sẵn WebGPU, SMAA, TAA | Muốn chạy WebGPU tốt thì nên viết thêm shader WGSL |
| Có sẵn cách giảm nhịp động tác của nhân vật ở xa | Mất kết quả tối ưu đã đo, phải đo và chỉnh lại |
| | File JS nặng hơn: riêng engine tối thiểu đã 367 KB sau nén, cả game hiện tại là 222 KB |

**Tốc độ: chưa đo.** Tôi không có số liệu nào cho thấy PlayCanvas sẽ nhanh hay chậm hơn với game này.

## Kho model của PlayCanvas

[Kho này](https://developer.playcanvas.com/user-manual/editor/assets/asset-store/) miễn phí, gồm model do PlayCanvas chọn và model từ Sketchfab. Tôi chỉ đọc tài liệu, chưa vào kho tìm từng món vì phải mở trong trình soạn thảo. Dù vậy, khó thay 1-1 vì:

- Game cần 8 con vật và 8 máy bay cùng một phong cách, vừa ghế với nhau.
- Phi công cần đúng ba động tác Idle, Wave, Fly.
- Mỗi model có giấy phép riêng, có loại bắt buộc ghi tên tác giả.

Kho này đáng xem cho đạo cụ lẻ, và model dạng GLB lấy từ đó cũng dùng được với Three.js.

Đổi engine **không** gỡ được chuyện Qwen-Image 2.1 cấm dùng thương mại, vì ảnh và màu trên model vẫn từ đó mà ra.

## Nếu vẫn muốn chuyển

| Bước | Việc | Dừng lại nếu |
|---|---|---|
| 1 | Bản thử: một đoạn đường, 8 máy bay, cỏ, bóng đổ, bụi cây. Đo tốc độ và so hình với bản hiện tại | Chậm hơn hoặc xấu hơn rõ rệt |
| 2 | Chuyển model, đạo cụ, ánh sáng, đất, trời, nước | |
| 3 | Chuyển hạt, đạn, hậu kỳ, ba mức đồ họa | |
| 4 | Chạy lại toàn bộ phép thử, chỉnh màu, bỏ Three.js | |

Mô phỏng không đổi nên cách bay và độ khó giữ nguyên.

## Nguồn

- [Vẽ hàng loạt](https://developer.playcanvas.com/user-manual/graphics/advanced-rendering/hardware-instancing/), [hậu kỳ](https://developer.playcanvas.com/user-manual/graphics/posteffects/cameraframe/), [shader](https://developer.playcanvas.com/user-manual/graphics/shaders/), [hướng dẫn tối ưu](https://developer.playcanvas.com/user-manual/optimization/guidelines/)
- Khả năng đọc file nén, danh sách khối hình và đèn: đọc từ mã nguồn gói `playcanvas` 2.25.0
