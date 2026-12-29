# Spec: chạy mượt trên máy yếu

Ngày 26/12/2026. **Trạng thái: đã duyệt và làm xong 28/12/2026.** Kết quả ở cuối file. Thuộc giai đoạn 2 của [roadmap](../../roadmap.md).

## Vì sao làm

Game chạy tốt trên RTX 3060, nhưng mức đồ họa Thấp gần như không nhẹ hơn mức Cao, nên máy có card tích hợp không có cách nào để chơi mượt. Mục tiêu: máy yếu tự về được mức chơi mượt, máy mạnh vẫn đẹp như bây giờ.

## Số đo làm căn cứ

RTX 3060, cửa sổ 1920×1080 với tỉ lệ điểm ảnh 1,5 (2880×1620), GPU chạy 99%. Trung bình 3 vị trí trên đường Vườn, cùng một khung hình cho mọi cách. Hai lần đo mốc gốc lệch nhau 6%.

| Cách | GPU mỗi khung | So với Cao |
|---|---|---|
| Cao, như hiện tại | 4,88 ms | |
| Bỏ khử răng cưa (MSAA 4x) | 2,93 ms | **−40%** |
| MSAA 2x thay cho 4x | 4,40 ms | −10% |
| Vẽ ở 66% độ phân giải | 2,84 ms | **−42%** |
| Bụi cây còn 840 mặt | 4,55 ms | −7% |
| Mức Thấp hiện tại, vẽ ở 66% | 2,41 ms | −51% |
| Thấp mới, vẽ ở 66% | 1,57 ms | **−68%** |
| Thấp mới, vẽ ở 50%, không vẽ lại bóng | 0,70 ms | −86% |

Đo riêng ở 1920×1080: bỏ hiệu ứng lóa sáng (bloom) giảm 12%, bỏ lớp nhòe tốc độ 7%, cỏ còn 30% giảm 8%, bóng 1024 giảm 3%. Không vẽ lại bóng giảm 8% GPU và **khoảng một phần ba thời gian CPU** (1,47 xuống 1,00 ms).

Ba kết luận:

1. **Khử răng cưa và độ phân giải mới là phần tốn nhất**, không phải bụi cây như roadmap từng đoán. Bụi cây chiếm nửa số tam giác nhưng chỉ khoảng 7–11% thời gian GPU trên máy này. Card yếu có thể nhạy với số tam giác hơn, nên vẫn làm, nhưng xếp sau.
2. **Bóng đổ tốn nhiều CPU nhất** trong các phần đã thử, vì phải vẽ lại cảnh lần nữa.
3. **Khung khựng 50–140 ms** rơi vào lúc đạn và hộp quà xuất hiện lần đầu, khi card phải nạp hình và shader mới. Đã gặp đúng lỗi này ở chiêu Màn Đêm và chữa được bằng cách vẽ thử trước.

## Làm gì

### 1. Ba mức đồ họa khác nhau thật sự

| | Thấp | Vừa | Cao |
|---|---|---|---|
| Độ phân giải | 66% | 100% | 100%, tối đa 1,5 lần trên màn hình nét cao |
| Khử răng cưa | Không | FXAA (lớp lọc nhẹ) | MSAA 4x như hiện tại |
| Lóa sáng | Tắt | Bật | Bật |
| Bóng đổ | 1024, vẽ lại mỗi 2 khung | 2048 | 3072 |
| Cỏ | 30% | 60% | 100% |
| Bụi cây gần / xa | 840 / 350 mặt | 2.100 / 840 | 2.100 / 840 |

Chữ và nút là HTML nên vẫn nét ở mọi mức. Đổi mức trong Cài đặt có tác dụng ngay, không tải lại trang như hiện nay.

### 2. Chế độ Tự động (mặc định cho người chơi mới)

- Bắt đầu ở mức Cao. Màn hình chính có cảnh đua chạy nền: nếu cảnh này không theo kịp màn hình thì hạ xuống Vừa, rồi Thấp, trước khi vào đua.
- **Trong lúc đua chỉ đổi độ phân giải**, theo các nấc 100, 85, 70, 55% của mức đang dùng. Không đổi thứ khác giữa chặng, vì sẽ gây khựng.
- Hạ một nấc khi trong 2 giây có hơn 10% số khung bị trễ. Tăng một nấc sau 20 giây chạy tốt; nếu tăng mà lại trễ thì giữ nấc thấp tới hết chặng.
- Hạ nấc mà không khá hơn thì dừng, vì lúc đó nghẽn ở CPU, giảm hình chỉ làm xấu đi.
- Không tính lúc tạm dừng hoặc chuyển tab. Nhịp màn hình 60, 120 hay 144 Hz đều dùng mục tiêu 60 FPS.
- Người đã tự chọn mức thì giữ đúng mức đó, không tự đổi.

### 3. Hết khựng khi đồ vật xuất hiện lần đầu

Trong màn giới thiệu đường đua, vẽ thử vài khung có đủ đạn, hộp quà, sao và khiên. Dùng lại cách đã làm cho Màn Đêm.

### 4. Bụi cây và đạo cụ ít mặt hơn

- Script `game/tools/build-lod.mjs` rút gọn bụi cây, nấm, chậu, bình tưới và ốc sên, xuất **danh sách mặt mới dùng chung đỉnh với model gốc**. Không cần sinh lại model hay ảnh, file thêm rất nhỏ.
- Cảnh đã chia sẵn thành ô 110 m. Mỗi ô chọn bản gần hoặc xa theo khoảng cách tới camera, có khoảng đệm để không nhấp nháy ở ranh giới.
- Sai lệch hình dáng đo được: bụi 2.100 mặt 0,4%, 840 mặt 1,1%, 350 mặt 2,8%. Nấm và chậu dừng ở khoảng 30% số mặt vì giảm sâu hơn thì lệch 5–8%.

### 5. Xem FPS và đo máy

Thêm `?fps` vào địa chỉ để hiện FPS, thời gian khung chậm nhất, mức đồ họa, độ phân giải thật và tên card. Tự viết, không cần thêm stats-gl. Dữ liệu chỉ hiện trên màn hình, không gửi đi đâu.

## Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **1. Tự viết trên phần có sẵn (chọn)** | Không thêm thư viện, đã thử được từng phần bằng cách bật tắt lúc chạy | Phải tự chỉnh ngưỡng tự động |
| 2. Dùng InstancedMesh2 cho bụi cây | Chọn bản xa gần theo từng cây | Thêm thư viện để lấy về 7–11%; chia ô có sẵn đã đủ |
| 3. Chuyển sang WebGPU | Có thể giảm tải CPU | Phải viết lại các shader cỏ, nước, trời; máy yếu và trình duyệt cũ hỗ trợ kém hơn |

## File dự kiến đổi

`quality.js` (mới: bảng mức và bộ tự động, phần tính toán không dùng Three.js để test được), `world.js`, `post.js`, `main.js`, `game/tools/build-lod.mjs` và `game/tools/bench-frame-cost.mjs` (mới, giữ lại script đo ở trên), `test/`.

## Thứ tự làm

1. Script đo và `?fps`, để có mốc so sánh
2. Ba mức đồ họa
3. Vẽ thử trước, hết khựng
4. Chế độ Tự động
5. Bụi cây và đạo cụ

Mỗi bước đo trước và sau, commit riêng. Bước nào không nhanh hơn thì bỏ và ghi lại.

## Xong khi

Đo trên máy này, cùng cách với bảng ở trên:

1. Mức Thấp dùng không quá **35%** thời gian GPU và **80%** thời gian CPU của mức Cao hiện tại.
2. Mức Vừa không quá **70%** thời gian GPU của mức Cao hiện tại.
3. Mức Cao không chậm hơn hiện tại, và ảnh chụp trước sau nhìn không khác.
4. Từ lúc xuất phát tới hết một vòng không có khung nào quá 50 ms, thử 3 lần với trình duyệt mới mở, trên cả hai đường đua.
5. Bộ tự động có test: hạ khi trễ, tăng khi khỏe, không dao động qua lại, dừng khi nghẽn CPU, bỏ qua lúc tạm dừng.
6. 19 test cũ vẫn đạt; luật chơi không đổi.
7. Cập nhật `spec.md`, `system-requirements.md`, `roadmap.md` bằng số đo mới.

## Giới hạn

Máy này không có card yếu để thử, nên các mục tiêu trên chỉ chứng minh game **nhẹ đi bao nhiêu**, không chứng minh card tích hợp nào đạt 60 FPS. Muốn biết chắc cần mở `?fps` trên một máy yếu thật.

## Không làm trong đợt này

Nút cảm ứng, nén ảnh KTX2, PWA (giai đoạn 3), WebGPU, đổi thiết kế cảnh.

## Kết quả

| Tiêu chí | Kết quả |
|---|---|
| 1. Thấp ≤ 35% GPU, ≤ 80% CPU | 12% GPU; CPU khoảng 20–25%, số CPU nhiễu nhiều giữa các lần đo |
| 2. Vừa ≤ 70% GPU | 32% |
| 3. Cao không chậm hơn, nhìn không khác | 95% GPU; ảnh so sánh cùng cảnh ở hai đường không thấy khác |
| 4. Không khung nào quá 50 ms | Lần đo cuối đạt 6/6. Lần ngay trước đó 5/6: một lần có cụm khung 60–365 ms, chưa rõ nguyên nhân và không lặp lại khi ghi vết 6 lần |
| 5. Test bộ tự động | 11 test đạt |
| 6. Test cũ | 19 test đạt, luật chơi không đổi |
| 7. Tài liệu | Đã cập nhật |

Khác với dự kiến:

- Vừa và Thấp chỉ vẽ tối đa 1 điểm ảnh cho mỗi điểm CSS, nên trên màn hình nét cao tỉ lệ giảm lớn hơn. Phần giảm trong bảng gồm cả điều này (đo ở tỉ lệ điểm ảnh 1,5).
- Một khung khựng lớn khác nằm ở bảng thông tin HTML, không phải cảnh 3D: chữ viền dày vẽ lần đầu mất khoảng 60 ms. Giờ được vẽ sẵn trong màn giới thiệu. Bấm Space sau 0,7 giây: trước khựng 106–174 ms, giờ không.
- Bộ tự động có thêm luật: trễ hơn 5% số khung trong 6 giây cũng hạ một nấc, vì nếu chỉ dùng ngưỡng 10% thì game kẹt ở 52–56 FPS. Hai nấc liền không khá hơn thì dừng và trả lại độ nét.
- Các bước 2 đến 5 nằm chung một commit vì sửa cùng những dòng code.
