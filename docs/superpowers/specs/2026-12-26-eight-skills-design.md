# Spec: 8 tuyệt chiêu khác nhau

Ngày 26/12/2026. **Trạng thái: đã duyệt và đã làm xong.** Thuộc giai đoạn 1 của [roadmap](../../roadmap.md).

## Vì sao làm

Màn chọn máy bay hứa mỗi chiếc một chiêu riêng, nhưng cả 8 đang chạy cùng một đoạn code: miễn đòn và tăng tốc 2,6 giây. Mục tiêu là chọn máy bay khác thì phải chơi khác.

## Tám chiêu

| Máy bay | Chiêu | Làm gì | Điểm yếu | Thời gian | Tăng tốc |
|---|---|---|---|---|---|
| Lá Sen (Ộp) | Nhảy Cóc | Bật lên cao, lướt qua đầu máy bay khác. Không trúng đòn, không va chạm khi đang nhảy | Ngắn; vẫn phải tránh vật cản | 2,0 s | +23 |
| Lá Phong (Vàng) | Đuôi Lửa | Để lại vệt lửa. Đối thủ chạm vào bị chậm 1 giây | Không miễn đòn | 2,8 s | +20 |
| Cá Chép (Mướp) | Vượt Vũ Môn | Lao nhanh nhất trong 8 chiêu | Bẻ lái còn 45%, không miễn đòn | 1,6 s | +24 |
| Cà Rốt (Bông) | Phóng Củ | Đạt tốc độ tối đa ngay. Dùng được cả khi đang xoay vì trúng đòn hoặc đang bị chậm, và gỡ luôn hai trạng thái đó | Không miễn đòn | 2,0 s | +18 |
| Trăng Khuya (Cú Mèo) | Màn Đêm | Tàng hình: không bị ngắm, đạn đang đuổi mất dấu, không trúng đòn | Tăng tốc ít | 4,5 s | +9 |
| Hạt Dẻ (Nhím) | Cuộn Gai | Chạm ai người đó trúng đòn và văng ra. Bản thân không trúng đòn | Phải áp sát mới có lợi | 3,0 s | +13 |
| Thuyền Giấy (Vịt) | Sóng Đẩy | Ngay lúc bấm, trong 16 m: đẩy dạt đối thủ sang bên, xóa đạn và phấn hoa của người khác | Không miễn đòn sau cú đẩy | 3,2 s | +21 |
| Ống Tre (Trúc) | Rừng Trúc | Tăng tốc lâu nhất. Trúng đòn vẫn xoay, nhưng phần tăng tốc còn lại không mất | Tăng chậm, không miễn đòn | 5,5 s | +9 |

Bảng ghi số cuối cùng. Ba chiêu đã chỉnh sau khi đo: Nhảy Cóc (từ 1,3 s, +22), Đuôi Lửa (từ 2,6 s, +15), Sóng Đẩy (từ 2,8 s, +15).

## Luật chung

- Nạp chiêu, nút bấm (Q, Y trên tay cầm) và vòng tím giữ như hiện tại.
- Đang xoay thì không dùng được chiêu, trừ Cà Rốt.
- Khiên Bong Bóng chặn được Cuộn Gai và Đuôi Lửa, rồi vỡ. Lộn vòng né được Cuộn Gai.
- Mỗi lần dùng Cuộn Gai chỉ hạ một đối thủ tối đa một lần.
- Lửa không hại người thả. Mỗi đốm cháy 3,5 giây, chạm một lần là tắt.
- Trong hầm, Nhảy Cóc vẫn bị trần chặn như bình thường.
- Tính giờ (bay một mình): chiêu vẫn dùng được, chỉ còn phần tăng tốc và phần gỡ trạng thái.
- **Tăng tốc của chiêu có đồng hồ riêng.** Hiện `addBoost` lấy số lớn nhất của cả thời gian lẫn sức mạnh, nên Mật Ong (+17) cộng Rừng Trúc (5,5 s) sẽ thành +17 suốt 5,5 s. Khi hai nguồn cùng chạy, chỉ lấy nguồn mạnh hơn.

## Máy lái dùng chiêu khi nào

Vẫn phải đầy vòng tím. Ngoài ra:

| Chiêu | Điều kiện |
|---|---|
| Vượt Vũ Môn, Rừng Trúc | Đoạn đường phía trước thẳng |
| Phóng Củ | Đang xoay hoặc bị chậm, hoặc đường thẳng |
| Đuôi Lửa | Có đối thủ ở sau trong 40 m |
| Cuộn Gai, Sóng Đẩy | Có đối thủ trong 16 m |
| Màn Đêm | Có đạn đang đuổi, hoặc đường thẳng |
| Nhảy Cóc | Có đối thủ ở trước trong 25 m, hoặc đường thẳng |

Chờ quá 8 giây chưa gặp điều kiện thì dùng luôn khi đường thẳng, để máy không ôm chiêu cả chặng.

## Người chơi thấy gì

Mỗi chiêu có dấu hiệu nhìn ra được **trong suốt thời gian chạy**, không chỉ lúc bấm:

- Nhảy Cóc: vòng nước lúc bật, máy bay chúi lên rồi xuống
- Đuôi Lửa: đốm lửa nằm lại trên đường
- Vượt Vũ Môn: tia nước vàng đỏ hai bên cánh
- Phóng Củ: chùm lửa cam lớn lúc bấm
- Màn Đêm: máy bay mờ đi, có sao tím quanh thân
- Cuộn Gai: vòng gai xoay quanh máy bay
- Sóng Đẩy: vòng sóng loang ra
- Rừng Trúc: lá tre bay phía sau

Dùng hạt và vệt khói có sẵn, không sinh thêm model, ảnh hay âm thanh. Khi bị dính chiêu, người chơi thấy dòng báo ngắn, ví dụ "Bỏng đuôi rồi!". Phần mô tả ở màn chọn máy bay sửa lại cho khớp bảng trên.

## Các cách làm đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **1. File riêng `skills.js`, mỗi chiêu một mục (chọn)** | Mỗi chiêu nằm một chỗ, dễ chỉnh và test; dùng lại được khi làm chơi nhiều người | Phải thêm vài điểm nối trong `sim.js` |
| 2. Viết thẳng vào `sim.js` | Ít file | 8 nhánh `if` rải khắp hàm bay, va chạm, trúng đòn |
| 3. Chỉ đổi thời gian và tốc độ | Nhanh nhất | Vẫn là một chiêu với 8 bộ số, không đạt mục tiêu |

File dự kiến đổi: `skills.js` (mới, không dùng Three.js), `sim.js`, `roster.js` (mô tả), `main.js` (hiệu ứng, thông báo), `test/`.

## Cân bằng

Số đo trước khi sửa: 192 chặng, 2 đường đua, độ khó thường, cả 8 đều do máy lái.

| | Lá Sen | Lá Phong | Cá Chép | Cà Rốt | Trăng Khuya | Hạt Dẻ | Thuyền Giấy | Ống Tre |
|---|---|---|---|---|---|---|---|---|
| Tỉ lệ thắng | 6,8% | 6,8% | **28,6%** | 11,5% | 10,9% | 13,0% | 5,2% | 16,1% |

- Chia đều là 12,5%. Cá Chép đã vượt trội sẵn vì tốc độ tối đa cao nhất, không phải do chiêu.
- Một lần dùng chiêu cũ lợi thêm trung bình 51 m so với không dùng. Chiêu mới nhắm khoảng 25–60 m; chiêu có tác dụng lên đối thủ thì nằm ở nửa dưới.
- Thử nhanh cho thấy +32 trong 1,8 s lợi tới 96 m, nên Vượt Vũ Môn đã hạ xuống +24.

Sau khi sửa, đo bằng `node game/tools/balance-sim.mjs` trên ba bộ hạt giống (1, 101, 201), gộp 576 chặng:

| | Lá Sen | Lá Phong | Cá Chép | Cà Rốt | Trăng Khuya | Hạt Dẻ | Thuyền Giấy | Ống Tre |
|---|---|---|---|---|---|---|---|---|
| Tỉ lệ thắng | 5,8% | 13,4% | 18,9% | 9,9% | 18,6% | 14,2% | 9,7% | 9,4% |

Từng bộ 192 chặng dao động vài phần trăm; Lá Sen thấp nhất, có một bộ xuống 4,7%. Mỗi máy bay dùng chiêu 3,1–3,6 lần một chặng. Đây là máy lái đấu với nhau, chưa phải người chơi thật.

## Xong khi

1. Mỗi chiêu có ít nhất một test cho điểm riêng của nó, và có test cho khiên, lộn vòng, cộng dồn với Mật Ong.
2. 7 test cũ vẫn đạt; cùng hạt giống thì kết quả vẫn giống hệt.
3. Đo lại 192 chặng: không máy bay nào thắng quá 25%, không máy bay nào dưới 5%.
4. Mỗi máy bay dùng chiêu trung bình ít nhất 2 lần một chặng (hiện khoảng 3).
5. Chạy game thật, chụp cả 8 chiêu, không lỗi console, vẫn 60 FPS trên máy này.
6. `docs/spec.md` và `docs/roadmap.md` được cập nhật.

## Không làm trong đợt này

Đổi 5 chỉ số máy bay, đổi vật phẩm, sinh tài nguyên mới, và các việc khác của giai đoạn 1 (âm thanh, tay cầm, macOS/Linux, script cài đặt). Nếu chỉnh chiêu mà Cá Chép vẫn thắng quá 25%, tôi sẽ báo lại thay vì tự sửa chỉ số.
