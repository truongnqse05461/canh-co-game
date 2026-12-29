# Cấu hình để chơi game

Đo ngày 25/12/2026. Mục nào ghi **ước tính** là tôi chưa chạy trên máy như vậy.

## Tóm tắt

- Game chạy trong trình duyệt, không có phần nào riêng cho Windows, nên **chơi được trên macOS và Linux** về mặt kỹ thuật. Tôi mới chạy thật bằng Chrome trên Windows 11.
- Không cần card đồ họa mạnh như lúc sinh tài nguyên bằng AI.
- Điện thoại chưa chơi được vì chưa có nút cảm ứng.

## Cấu hình

| | Tối thiểu (ước tính) | Đề xuất (ước tính) | Máy đã thử (đo thật) |
|---|---|---|---|
| Mục tiêu | 1280×720, chất lượng thấp | 1920×1080, chất lượng cao, 60 FPS | 1920×1080, chất lượng cao, 60 FPS |
| Card đồ họa | Card tích hợp đời mới: Intel Iris Xe, AMD Radeon tích hợp, Apple M1 | Card rời từ GTX 1650 | RTX 3060 12 GB, dùng khoảng 25% |
| VRAM | Dùng chung RAM được | 2 GB | Game dùng khoảng 0,7 GB |
| CPU | 4 nhân | 6 nhân | Intel i5-14600KF |
| RAM | 8 GB | 16 GB | 32 GB |
| Trình duyệt | Hỗ trợ WebGL 2 | Chrome hoặc Edge bản mới | Chrome |
| Điều khiển | Bàn phím | Bàn phím | Bàn phím (tay cầm có hỗ trợ trong code, chưa thử) |

Lần đầu mở game tải khoảng 9 MB tài nguyên.

## Số đo

Tất cả đo trên RTX 3060, Chrome chạy ẩn, 8 máy bay cùng đua ở Vườn Sớm Mai.

### Theo mức đồ họa

Đo ngày 28/12/2026, cửa sổ 1920×1080 với tỉ lệ điểm ảnh 1,5, trung bình 3 vị trí trên đường Vườn, mỗi mức đo hai lần.

| Mức | Vẽ thật ở | GPU mỗi khung | So với mức Cao trước khi tối ưu |
|---|---|---|---|
| Cao, trước khi tối ưu | 2880×1620 | 5,3 ms | |
| Cao | 2880×1620 | 5,0 ms | 95% |
| Vừa | 1920×1080 | 1,7 ms | 32% |
| Thấp | 1267×712 | 0,6 ms | 12% |

Mức **Tự động** là mặc định cho người chơi mới: ở màn hình chính tự chọn mức, trong lúc đua chỉ tăng giảm độ phân giải. Thử với card yếu giả (vẽ mỗi khung nhiều lần): từ 25 lên 60 FPS ở màn hình chính, từ 41 lên 60 FPS khi đang đua.

### Muốn đo trên máy khác

Mở game với `?fps` ở cuối địa chỉ. Góc trên hiện FPS, khung chậm nhất, thời gian CPU, mức đồ họa, độ phân giải thật và tên card. Số chỉ hiện trên màn hình, không gửi đi đâu.

### Giả lập CPU yếu, khóa 60 FPS (đo 25/12, trước khi tối ưu)

| CPU chậm đi | Thiết lập | FPS | 99% khung hình vẽ trong |
|---|---|---|---|
| 4 lần | 1920×1080, chất lượng cao | 59 | 33 ms, thỉnh thoảng hơi khựng |
| 6 lần | 1280×720, chất lượng thấp | 51 | 50 ms, giật thấy rõ hơn |

Phép thử này chỉ làm chậm CPU, card vẫn là RTX 3060. Vì vậy card đồ họa yếu vẫn là phần chưa có số đo.

## Theo hệ điều hành

| Hệ điều hành | Tình trạng | Lưu ý |
|---|---|---|
| Windows | Đã thử bằng Chrome | |
| macOS | Chưa thử | Nên dùng Chrome. Safari cần bản 18.4 trở lên trên macOS 15.4, vì nhạc và tiếng động là file OGG và [Safari mới hỗ trợ từ bản đó](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/). Bản cũ hơn có thể mất nhạc |
| Linux | Chưa thử | Dùng Chrome hoặc Firefox. Cần driver card đồ họa đầy đủ, nếu không trình duyệt vẽ bằng CPU và rất chậm |
| Điện thoại | Chưa chơi được | Chưa có nút cảm ứng |

## Chạy server game và sinh tài nguyên

| Việc | Cần gì | Hệ điều hành |
|---|---|---|
| Chạy server game | Node.js 20.19 trở lên, hoặc từ 22.12 | Windows, macOS, Linux (mới thử trên Windows) |
| Sinh lại ảnh, model 3D, nhạc bằng AI | Card NVIDIA 12 GB VRAM, 32 GB RAM, xem [feasibility.md](feasibility.md) | Script viết cho Windows. Linux phải sửa đường dẫn, Mac cần cách cài khác |
