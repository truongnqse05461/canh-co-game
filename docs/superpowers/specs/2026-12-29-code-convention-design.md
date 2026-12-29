# Spec: quy ước code và dọn lại dự án

Ngày 29/12/2026. **Trạng thái: đã duyệt và làm xong.** Quy ước dùng hằng ngày nằm ở [code-convention.md](../../code-convention.md).

## Vì sao làm

Code chạy đúng nhưng khó đọc: gần nửa số dòng trong `game/src` dài hơn 120 ký tự, tên biến phần lớn một chữ cái, tên file lẫn tiếng Anh và tiếng Việt. Mục tiêu: người mới mở file là đọc và sửa được. **Cách chơi, hình ảnh và tốc độ giữ nguyên.**

## Quy ước

| Phần | Quy tắc |
|---|---|
| Tên file, thư mục, biến, hàm, tham số dòng lệnh | Tiếng Anh |
| Chữ trong game, tài liệu, comment, commit, dòng in ra màn hình | Tiếng Việt |
| File JS, shell, tài liệu | `kebab-case` |
| File Python | `snake_case` |
| Biến và hàm | JS `camelCase`, Python `snake_case` |
| Class | `PascalCase` |
| Hằng số cố định | `UPPER_SNAKE_CASE` |
| Độ dài dòng | Tối đa 100 ký tự. Chuỗi HTML, shader và comment dài được phép vượt |
| Lệnh | Mỗi dòng một lệnh, mỗi `const`/`let` một biến |
| Tên một chữ cái | Chỉ `i j k x y z t _`. Shader không áp dụng |
| Tên có đơn vị hoặc dễ nhầm | Viết rõ: `skillCooldown`, không viết `skWait` |
| Độ dài file | Tối đa 400 dòng, không tính dòng trống và comment |
| Độ dài hàm | Tối đa 80 dòng |

Công cụ: Prettier và ESLint cho JS, Ruff cho Python, `.editorconfig` cho mọi file. Thêm lệnh `npm run lint` và `npm run format`. Quy ước được ghi vào `docs/code-convention.md`.

### Ngoại lệ, giữ nguyên

- Khóa lưu của người chơi (`ccQ`, `ccBest_*`...). Đổi là mất cài đặt và kỷ lục.
- Tham số địa chỉ (`?go`, `?q`, `?fps`...). Đã ghi trong tài liệu và đang dùng.
- Tên gói `canh-co`, vì đó là tên game.
- Tên cột trong nhật ký gen và file CSV: đó là dữ liệu đã ghi, viết cho người đọc tiếng Việt.
- Lịch sử git: không sửa commit cũ.

## Bảng đổi tên file

Script chạy bằng Node chuyển vào `game/tools/`, cạnh thư viện mà chúng dùng. Nhờ vậy bỏ được đoạn code vòng để tìm thư viện. `pipeline/` chỉ còn phần sinh tài nguyên.

### Script Node: `pipeline/` sang `game/tools/`

| Tên cũ | Tên mới | Việc |
|---|---|---|
| `choi-thu.mjs` | `play-test.mjs` | Tự lái bằng phím thật, chụp ảnh |
| `thu-giao-dien.mjs` | `ui-test.mjs` | Thử cài đặt, tạm dừng, cửa sổ nhỏ |
| `thu-tu-dong.mjs` | `auto-quality-test.mjs` | Thử chế độ đồ họa Tự động |
| `can-bang.mjs` | `balance-sim.mjs` | Đo cân bằng 8 máy bay |
| `do-game.mjs` | `bench-overview.mjs` | FPS, GPU, VRAM |
| `do-chi-phi.mjs` | `bench-frame-cost.mjs` | GPU, CPU mỗi khung hình |
| `do-khung.mjs` | `bench-hitches.mjs` | Tìm khung bị khựng |
| `lam-lod.mjs` | `build-lod.mjs` | Làm bản ít mặt cho bụi cây, đạo cụ |

### Sinh tài nguyên: ở lại `pipeline/`

| Tên cũ | Tên mới | Việc |
|---|---|---|
| `cai-dat.sh` | `setup.sh` | Cài môi trường |
| `gan-xuong.sh` | `rig-all.sh` | Gắn xương mọi phi công |
| `yeu-cau.txt` | `requirements.txt` | Danh sách thư viện Python |
| `assets.py` | `prompts.py` | Lời mô tả từng món |
| `do_ghe.py` | `measure_seats.py` | Đo mũi và chỗ ngồi máy bay |
| `do-toc-do.py` | `bench_generation.py` | Đo tốc độ gen |
| `xuat.py` | `export_assets.py` | Đóng gói vào game |
| `xuat-csv.py` | `export_generation_log.py` | Xuất số liệu gen ra CSV |
| `nodes/loang_mau.py` | `nodes/texture_nodes.py` | Node ComfyUI tự viết |

Giữ nguyên: `comfy.py`, `gen.py`, `graphs.py`, `rig.py`, `meta.json`.

### Tài liệu

| Tên cũ | Tên mới |
|---|---|
| `docs/cau-hinh.md` | `docs/system-requirements.md` |
| `docs/kha-thi.md` | `docs/feasibility.md` |
| `docs/phan-tich-video.md` | `docs/video-analysis.md` |
| `docs/do-dac-gen.csv` | `docs/generation-log.csv` |
| `docs/anh/` | `docs/images/` |
| `anh/chon-may-bay.jpg` | `images/plane-select.jpg` |
| `anh/dua-ngay.jpg` | `images/race-garden.jpg` |
| `anh/dua-dem.jpg` | `images/race-night.jpg` |
| `anh/ham-go.jpg` | `images/log-tunnel.jpg` |
| `anh/ket-qua.jpg` | `images/results.jpg` |
| `anh/menu.jpg` | `images/menu.jpg` |
| `specs/...-tam-tuyet-chieu-design.md` | `specs/...-eight-skills-design.md` |
| `specs/...-toi-uu-may-yeu-design.md` | `specs/...-low-end-performance-design.md` |

`docs/kha-thi.md` và `docs/phan-tich-video.md` là đường dẫn được nêu trong yêu cầu ban đầu. Nơi nào ngoài dự án đang trỏ tới hai file này thì phải sửa theo.

## Đổi tên trong code

### Tham số dòng lệnh

| Cũ | Mới |
|---|---|
| `gen.py --lai`, `export_assets.py --lai` | `--redo` |
| `gen.py --son N` | `--paint-seed N` |
| `bench-frame-cost.mjs --duong=` | `--track=` |
| `auto-quality-test.mjs khoe\|yeu\|dua\|nut\|cpu` | `healthy\|weak\|race\|buttons\|cpu` |

### Node ComfyUI

| Cũ | Mới |
|---|---|
| `LoangMau` (`anh`, `dat_set`, `co_vien`) | `ColorBleed` (`image`, `mesh_render`, `edge_shrink`) |
| `XoayChuan` | `AlignForward` |
| `can_khung()`, `khop()` | `fit_to_mesh()`, `match_scores()` |

### Biến và thuộc tính hay gặp

| Cũ | Mới | Ở đâu |
|---|---|---|
| `R` | `renderer` | `main.js` |
| `R` | `random` | `sim.js`, `track.js`, `world.js` |
| `G` | `game` | `main.js` |
| `H` | `hudElements` | `main.js` |
| `P` | `urlParams` | `main.js` |
| `V(x, y, z)` | `vec3(x, y, z)` | `main.js`, `world.js` |
| `camP`, `camL` | `cameraPosition`, `cameraTarget` | `main.js` |
| `nutG`, `nutM` | `chestnutGeometry`, `chestnutMaterial` | `main.js` |
| `sk`, `skWait` | `skillTime`, `skillWait` | `sim.js`, `skills.js` |
| `inv`, `vyaw`, `lat` | `invincibleTime`, `velocityYaw`, `lateralOffset` | `sim.js` |
| `laneT`, `itemT`, `itemN` | `laneTimer`, `itemTimer`, `itemCount` | `sim.js` |
| `px`, `cap`, `sh`, `every` | `resolutionScale`, `maxPixelRatio`, `shadowSize`, `shadowInterval` | `quality.js` |

Tên còn lại đổi theo cùng quy tắc. ESLint đang báo 679 chỗ dùng tên quá ngắn, làm tới khi còn 0.

## Tách file lớn

Số dòng sau khi định dạng, chưa tách:

| File | Dòng | Tách thành |
|---|---|---|
| `main.js` | 1.439 | `main.js` (khởi động, vòng lặp), `game-state.js`, `settings.js`, `input.js`, `camera.js`, `hud.js`, `race-events.js`, `race-view.js`, `skill-effects.js`, `warm-up.js`, `dom.js`, và `screens/` cho từng màn: menu, chọn máy bay, chọn đường, kết quả, hộp thoại |
| `world.js` | 963 | `world/`: `index.js`, `palettes.js`, `sky.js`, `terrain.js`, `grass.js`, `water.js`, `tunnel.js`, `flora.js`, `props.js`, `motes.js` |
| `sim.js` | 612 | `sim.js`, `racer.js`, `ai.js`, `items.js` |

Phần mô phỏng vẫn không được dùng Three.js. Đối tượng `window.__g` mà các script thử nghiệm dùng vẫn giữ, chỉ đổi tên bên trong theo bảng.

## Thứ tự làm và cách chứng minh không hỏng

Mỗi bước là một commit riêng, trừ bước 3 và 4 chia theo từng file. Bước nào không đạt thì sửa xong mới sang bước sau.

| Bước | Việc | Phải đạt |
|---|---|---|
| 1 | Thêm công cụ, định dạng lại toàn bộ | Bản build JS giống hệt từng byte; CSS chỉ khác khoảng trắng; cây cú pháp Python giống hệt |
| 2 | Đổi tên file, sửa liên kết | Bản build JS không đổi; không còn tên cũ, trừ trong spec này; mọi liên kết trong tài liệu mở được; mỗi script chạy lại được một lần |
| 3 | Đổi tên biến và hàm | Test đạt; kết quả mô phỏng giống hệt trước khi sửa |
| 4 | Tách file lớn | Như bước 3, thêm thử giao diện, đua hết 3 chế độ, so ảnh chụp từng màn |
| 5 | Bật ESLint, Ruff ở mức chặt, cập nhật tài liệu | 0 lỗi, 0 cảnh báo |

**So kết quả mô phỏng:** trước khi sửa, chạy nhiều cuộc đua với hạt giống cố định trên cả hai đường và ghi lại vị trí, thứ hạng, thời gian về đích của từng xe. Sau mỗi file, chạy lại và so. Lệch một số cũng tính là hỏng.

**So tốc độ:** đo GPU, CPU mỗi khung và số khung khựng ở bản đầu và bản cuối. Bản cuối không được chậm hơn quá mức nhiễu giữa hai lần đo.

### Đã thử trước trên bản sao

- Prettier 3.10.3: bản build JS **giống hệt từng byte** (829.265 byte). `game/src` từ 724 lên 4.502 dòng.
- CSS sau build chỉ thêm khoảng trắng quanh `,`, `*` và `/`.
- Ruff 0.17.8: cả 10 file Python có cây cú pháp giống hệt.

## Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| Đổi tên thuộc tính sót một chỗ, JS không báo lỗi | So kết quả mô phỏng, chạy hết các màn, tìm tên cũ còn sót |
| Tách file làm hai file gọi vòng lẫn nhau | Trạng thái chung nằm riêng ở `game-state.js`; các màn chuyển qua lại bằng một chỗ đăng ký chung |
| Node ComfyUI đổi tên, gen bị lỗi | Bật ComfyUI, chạy thử một model qua đủ các bước. Kết quả thử không ghi đè tài nguyên của game |
| Commit định dạng làm rối `git blame` | Ghi mã commit đó vào `.git-blame-ignore-revs` |

## Không làm trong đợt này

- Không chuyển sang TypeScript.
- Không đổi luật chơi, hình ảnh, âm thanh, không sinh lại tài nguyên.
- Không sửa lỗi khựng hiếm gặp còn sót ở đợt trước.

Lỗi nhỏ sửa kèm: `"private": "true"` trong `package.json` thành `true`, bỏ 12 biến khai báo mà không dùng.

## Kết quả

| Kiểm tra | Kết quả |
|---|---|
| Test | 30/30 đạt |
| Mô phỏng so với bản gốc | 4 cuộc đua giống hệt, bảng cân bằng 192 chặng giống hệt |
| Hình ảnh, giao diện, âm thanh so với bản gốc | 9 kịch bản, 840 mốc: giống, ảnh lệch tối đa 0,2/255 (nhiễu của card) |
| Chơi thử 3 chế độ, thử giao diện, chế độ Tự động | Không lỗi |
| ESLint, Prettier, Ruff | 0 lỗi, 0 cảnh báo |
| Phần sinh tài nguyên | 164 graph, node tô màu, gắn xương 3 phi công, đo chỗ ngồi, file CSV và bản đóng gói đều cho kết quả như cũ |
| Sinh thật mỗi loại một món | Được cả 5 loại. Ảnh đầu tiên lỗi một lần vì Windows hết tài nguyên khi đọc file model (mã 1450), chạy lại thì được |

Tốc độ, GPU và CPU mỗi khung, đo xen kẽ hai lần mỗi bản:

| | Bản gốc | Bản mới |
|---|---|---|
| Mức Cao, ban ngày | GPU 4,80 và 4,86 ms, CPU 1,53 và 1,44 ms | GPU 4,84 và 4,84 ms, CPU 1,44 và 1,44 ms |
| Mức Thấp, ban đêm | GPU 1,35 và 1,36 ms, CPU 1,37 và 1,36 ms | GPU 1,42 và 1,40 ms, CPU 1,44 và 1,43 ms |

Ở mức Thấp, bản mới có thể chậm hơn khoảng 0,06 ms mỗi khung, quá nhỏ để thấy khi chơi. Khung khựng: đo 6 vòng mỗi bản, cả hai bản vòng nào cũng có một khung 52–72 ms.

Khác với kế hoạch: `sim.js` tách thêm `flight.js` và `math.js`; `track.js` tách thêm `track-objects.js`; `main.js` tách thêm `graphics.js`, `race.js`, `stage.js`, `shot-view.js`.
