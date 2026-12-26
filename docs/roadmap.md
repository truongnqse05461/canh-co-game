# Roadmap: game Cánh Cỏ

Ngày 25/12/2026. Đây là **đề xuất**. Việc đã làm có ghi "Đã xong". Hiện trạng nằm ở [spec.md](spec.md).

## Tóm tắt

| Giai đoạn | Mục tiêu | Thêm công nghệ gì |
|---|---|---|
| 1. Sửa phần chưa đúng | Game làm đúng những gì nó hứa | Không |
| 2. Chạy mượt trên máy yếu | Chơi được trên card tích hợp | InstancedMesh2 (hoặc tự viết), stats-gl |
| 3. Chơi trên điện thoại và đưa lên mạng | Gửi link là chơi được | KTX2, vite-plugin-pwa, CDN |
| 4. Thêm nội dung | Gần với video mẫu hơn | Không |
| 5. Chơi nhiều người | Đua với bạn bè | Node.js, Colyseus, TypeScript |
| 6. Mở rộng | Tài khoản, bảng xếp hạng chung | PostgreSQL, Docker, Redis |

Giai đoạn 1 và 2 nên làm trước. Giai đoạn 4 và 5 độc lập với nhau, làm cái nào trước cũng được. Giai đoạn 6 chỉ làm khi có người chơi thật.

## Cần quyết định trước

| Câu hỏi | Ảnh hưởng | Đề xuất |
|---|---|---|
| Có định bán hoặc kiếm tiền từ game không? | Qwen-Image 2.1 cấm dùng thương mại. Nếu có, phải sinh lại toàn bộ ảnh và màu model | Quyết định **trước giai đoạn 4**, để khỏi làm nội dung mới rồi bỏ |
| Có bắt buộc dùng PlayCanvas không? | Phải viết lại 6 trong 10 file, khoảng 70% lượng code | Giữ Three.js |
| Ưu tiên điện thoại hay chơi nhiều người? | Thứ tự giai đoạn 3 và 5 | Điện thoại trước, vì dễ gửi cho nhiều người thử |

## Giai đoạn 1: Sửa phần chưa đúng

| Việc | Hiện trạng | Xong khi |
|---|---|---|
| Làm 8 tuyệt chiêu khác nhau | **Đã xong 26/12/2026**, xem [spec](superpowers/specs/2026-12-26-tam-tuyet-chieu-design.md) | Mỗi chiêu làm đúng mô tả, có test riêng, không chiêu nào thắng áp đảo khi 8 máy tự đua |
| Nghe duyệt âm thanh | Mới kiểm tra bằng máy | Có người nghe 2 bản nhạc, 12 tiếng động và chốt cái nào cần sinh lại |
| Thử tay cầm | Có code, chưa thử; chưa có nút phanh và tạm dừng | Chơi trọn một chặng bằng tay cầm |
| Thử trên macOS và Linux | Mới chạy trên Windows | Có số FPS thật, cập nhật [cau-hinh.md](cau-hinh.md) |
| Chạy thử script cài đặt | `cai-dat.sh` chưa chạy trên máy trống | Cài xong và sinh được một model từ đầu |

## Giai đoạn 2: Chạy mượt trên máy yếu

| # | Việc | Vì sao | Công nghệ | Xong khi |
|---|---|---|---|---|
| 1 | Bụi cây và nấm ở xa dùng bản ít mặt hơn (LOD) | 312 bụi × 7.000 mặt, bằng nửa cảnh | [InstancedMesh2](https://github.com/agargaro/instanced-mesh) hoặc tự viết trên phần chia ô; glTF-Transform để giảm mặt | Mỗi khung bớt ít nhất 1 triệu tam giác, nhìn không thấy khác |
| 2 | Tự hạ độ phân giải và chất lượng khi FPS tụt | Ba mức chất lượng hiện cho FPS gần như nhau | Tự viết | Mức Thấp nhanh hơn rõ rệt mức Cao |
| 3 | Chuẩn bị shader và ảnh ở màn chờ | Từng có khung hình 100 ms, chưa rõ nguyên nhân | `compileAsync`, `initTexture` của Three.js | Không có khung nào quá 50 ms khi vào đua |
| 4 | Hiện FPS khi thử nghiệm | Cần số đo trên máy người khác | [stats-gl](https://www.npmjs.com/package/stats-gl) | Bật được bằng tham số trên địa chỉ |

Mỗi việc đo trước và sau bằng `pipeline/do-game.mjs`. Việc nào không nhanh hơn thì bỏ.

## Giai đoạn 3: Điện thoại và đưa lên mạng

| Việc | Công nghệ | Xong khi |
|---|---|---|
| Nút cảm ứng: lái, lượn gắt, bắn, bảo bối, tuyệt chiêu | HTML, CSS, pointer events | Chơi trọn một chặng trên điện thoại |
| Giao diện cho màn hình nhỏ | CSS | Chữ và nút không đè nhau khi xoay ngang |
| Giảm bộ nhớ ảnh, hiện khoảng 123 MB | KTX2, `KTX2Loader` có sẵn | Bộ nhớ ảnh còn dưới 40 MB, ảnh không xấu đi rõ rệt |
| Mở lại nhanh, chơi khi mất mạng | [vite-plugin-pwa](https://www.npmjs.com/package/vite-plugin-pwa) | Lần mở thứ hai không tải lại tài nguyên |
| Đưa lên mạng | Dịch vụ chứa file tĩnh có CDN và HTTPS | Có link chơi được từ mạng ngoài |

Đưa lên mạng là công khai game, nên cần chủ dự án đồng ý và xem lại giấy phép trước.

## Giai đoạn 4: Thêm nội dung

| Việc | Hiện có | Video mẫu |
|---|---|---|
| Đường đua | 2 | 4 |
| Chế độ chơi | 3 | 8 |
| Trùm | Chưa có | Có chế độ Đánh Trùm |

Thứ tự đề xuất:

1. **Tách `main.js`** thành màn hình, giao diện khi đua, camera và điều khiển. File này đang ôm quá nhiều việc.
2. **Chế độ mới dùng lại đường đua cũ:** Loại Dần, Đua với bóng mình, Đoạt Sao. Rẻ nhất vì không cần model mới.
3. **Đường đua thứ ba** với bối cảnh mới.
4. **Đánh Trùm**, làm sau cùng vì cần luật chơi và model riêng.

Chi phí sinh tài nguyên trên RTX 3060, tính theo số đo thật: mỗi model 3D khoảng 3 phút 10 giây, mỗi ảnh 10–13 giây. Một đường đua mới cần 8 model thì máy chạy khoảng 25 phút, cộng thêm các lần phải làm lại. Tên, nhân vật và bối cảnh vẫn tự thiết kế, không chép của tác giả gốc.

### Cải thiện quy trình sinh model

| Việc | Lợi ích |
|---|---|
| Dựng hình hết một lượt rồi mới tô màu một lượt | Bớt thời gian đổi model trong VRAM |
| Chấm cả phần bên trong đường viền, nhất là mặt nhân vật | Bắt được lỗi như mặt gấu trúc từng bị tô lệch |
| Ghi hạt giống vào `do-dac.jsonl` | Làm lại được đúng kết quả mà không phải tìm trong file ảnh |
| Nếu cần dùng thương mại: thử Qwen-Image 2512 (Apache 2.0) | Gỡ giới hạn giấy phép. Chưa thử trên máy này |

## Giai đoạn 5: Chơi nhiều người

| # | Việc | Công nghệ | Xong khi |
|---|---|---|---|
| 1 | Chuyển luật chơi sang TypeScript | TypeScript | `sim`, `track`, `roster` có kiểu dữ liệu, 7 test vẫn đạt |
| 2 | Cho luật chơi nhận nhiều người | Sửa `sim.js`, hiện chỉ nhận một người | Test với 2 đến 8 người, chỗ trống do máy lái |
| 3 | Server nắm quyền quyết định | Node.js, [Colyseus](https://docs.colyseus.io) | Hai máy đua chung một phòng qua Tailscale |
| 4 | Bù trễ mạng | Phần có sẵn của Colyseus | Vẫn lái mượt khi trễ 100 ms |
| 5 | Phòng chờ, mời bạn, vào lại khi rớt mạng | Colyseus | Mất mạng 5 giây vẫn vào lại được |

Nền tảng đã thuận lợi: luật chơi chạy được trong Node, mỗi bước mất khoảng 0,03 ms, và cho kết quả giống nhau khi cùng đầu vào.

## Giai đoạn 6: Mở rộng

| Việc | Công nghệ | Chỉ làm khi |
|---|---|---|
| Đóng gói server | Docker | Đưa server ra ngoài máy này |
| Tài khoản, bảng xếp hạng chung | PostgreSQL | Người chơi cần giữ thành tích giữa các máy |
| Nhiều server cùng lúc | Redis | Một server không còn đủ |

Có tài khoản là có dữ liệu cá nhân, nên lúc đó cần thêm phần bảo mật và quyền riêng tư.

## Techstack

| Phần | Đang dùng | Sẽ thêm | Giai đoạn |
|---|---|---|---|
| Hiển thị | Three.js 0.188, WebGL 2 | InstancedMesh2 | 2 |
| Ngôn ngữ | JavaScript | TypeScript, chuyển dần | 5 |
| Đóng gói | Vite 8 | vite-plugin-pwa | 3 |
| Ảnh trong model | WebP | KTX2 | 3 |
| Lưới | Meshopt, glTF-Transform | Các bản ít mặt (LOD) | 2 |
| Âm thanh | Web Audio | Không | |
| Kiểm tra | node:test, Playwright | stats-gl | 2 |
| Server | Chưa có | Node.js, Colyseus | 5 |
| Dữ liệu | Lưu trong trình duyệt | PostgreSQL, Redis | 6 |
| Vận hành | Chạy trên máy cá nhân | CDN, HTTPS; sau đó Docker | 3, 6 |
| Sinh tài nguyên | Qwen-Image 2.1, Hunyuan3D 2.1, ACE-Step 1.5, Stable Audio Open, Blender | Qwen-Image 2512 nếu cần thương mại | 4 |

### Chưa dùng, và khi nào xem lại

| Công nghệ | Lý do chưa dùng | Xem lại khi |
|---|---|---|
| WebGPU | [Three.js còn ghi là thử nghiệm](https://threejs.org/manual/pages/webgpurenderer.html); phải viết lại shader cỏ, nước, hậu kỳ | Three.js bỏ nhãn thử nghiệm, hoặc WebGL thành nút thắt |
| PlayCanvas | Viết lại khoảng 70% code mà không tự giải quyết chỗ nặng nhất | Bắt buộc theo yêu cầu, hoặc làm game mới |
| pmndrs/postprocessing | Bản 6.39.6 chỉ khai báo hỗ trợ Three.js dưới 0.188 | Có bản hỗ trợ 0.188 |
| Rapier, three-mesh-bvh | Va chạm hiện tại đơn giản | Có vật thể đổ, nảy hoặc địa hình phức tạp |
| Socket.IO | Colyseus có sẵn phòng, ghép trận, đồng bộ | Không cần các phần đó |

## Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Giấy phép Qwen-Image chặn việc bán game | Chốt hướng kinh doanh trước giai đoạn 4 |
| Tối ưu làm hình xấu đi | So ảnh trước và sau ở cùng một vị trí |
| Điện thoại yếu hơn dự đoán | Thử trên máy thật ngay sau giai đoạn 2 |
| RAM 32 GB sát trần khi sinh model, từng chỉ còn 2,1 GB | Sinh từng món, đóng ứng dụng nặng; nâng 64 GB nếu làm nhiều |
| Người chơi gian lận khi chơi mạng | Server tính kết quả, máy người chơi chỉ gửi thao tác |
