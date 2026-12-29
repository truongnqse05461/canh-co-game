# Quy ước code

Mục tiêu: người mới mở file là đọc và sửa được.

## Đặt tên

| Phần | Quy tắc |
|---|---|
| Tên file, thư mục, biến, hàm, tham số dòng lệnh | Tiếng Anh |
| Chữ trong game, tài liệu, comment, commit, dòng in ra màn hình | Tiếng Việt |
| File JS, shell, tài liệu | `kebab-case` |
| File Python | `snake_case` |
| Biến và hàm | JS `camelCase`, Python `snake_case` |
| Class | `PascalCase` |
| Hằng số cố định | `UPPER_SNAKE_CASE` |
| Tên một chữ cái | Chỉ `i j k x y z t _`, và `$` là hàm tìm phần tử HTML |

- Viết rõ nghĩa: `skillTime`, không viết `sk`.
- Biến đúng/sai bắt đầu bằng `is`, `has`, `needs`.
- Shader không theo bảng này, vì tên ngắn là cách viết quen thuộc ở đó.

## Trình bày

- Dòng tối đa 100 ký tự. Chuỗi HTML, shader và comment được phép dài hơn.
- Mỗi dòng một lệnh, mỗi `const` hoặc `let` một biến.
- File tối đa 400 dòng, hàm tối đa 80 dòng, không tính dòng trống và comment. Hàm Python tối đa 50 lệnh.
- Comment nói **vì sao**, không nhắc lại code đang làm gì.

## Chia file trong `game/src`

- Luật chơi (`sim.js`, `racer.js`, `flight.js`, `ai.js`, `items.js`, `skills.js`, `track.js`, `track-objects.js`, `math.js`, `roster.js`) **không được dùng Three.js hay trình duyệt**, để chạy và test bằng Node.
- Trạng thái dùng chung nằm ở `game-state.js`.
- Màn hình nằm ở `screens/`, mở màn khác bằng `openScreen()` để các file không nhập vòng lẫn nhau.
- Cảnh vật nằm ở `world/`, mỗi loại một file.
- Thứ tự gọi số ngẫu nhiên trong `track-objects.js` quyết định vị trí mọi vật. Đổi thứ tự là đổi đường đua.

## Ngoại lệ

| Giữ nguyên | Lý do |
|---|---|
| Khóa lưu `ccQ`, `ccBest_*`, `ccDiff`, `ccMusic`, `ccSfx` | Đổi là mất cài đặt và kỷ lục của người chơi |
| Tham số địa chỉ `?go`, `?q`, `?fps`... | Đã ghi trong tài liệu và đang dùng |
| Tên gói `canh-co` | Tên game |
| Tên trường trong `work/do-dac.jsonl`, tên cột trong `generation-log.csv` | Dữ liệu đã ghi, dành cho người đọc tiếng Việt |

## Kiểm tra

```
cd game && npm run lint      # ESLint và Prettier, phải 0 lỗi
cd game && npm run format    # tự định dạng lại
uvx ruff@0.17.8 check pipeline && uvx ruff@0.17.8 format --check pipeline
```

Commit định dạng lại toàn bộ được ghi trong `.git-blame-ignore-revs`. Muốn `git blame` bỏ qua nó thì chạy một lần:

```
git config blame.ignoreRevsFile .git-blame-ignore-revs
```
