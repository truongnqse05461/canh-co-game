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

### Theo mức chất lượng, không khóa FPS

| Chất lượng | Độ phân giải | FPS |
|---|---|---|
| Cao | 1920×1080 | 279 |
| Vừa | 1920×1080 | 306 |
| Thấp | 1920×1080 | 290 |
| Thấp | 1280×720 | 275 |

Các số gần như bằng nhau, nghĩa là **mức chất lượng thấp chưa giúp được nhiều**. Nó giảm cỏ, nhưng 312 bụi cây, phần nặng nhất của cảnh, vẫn vẽ đủ 7.000 mặt mỗi bụi.

### Giả lập CPU yếu, khóa 60 FPS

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
| Sinh lại ảnh, model 3D, nhạc bằng AI | Card NVIDIA 12 GB VRAM, 32 GB RAM, xem [kha-thi.md](kha-thi.md) | Script viết cho Windows. Linux phải sửa đường dẫn, Mac cần cách cài khác |
