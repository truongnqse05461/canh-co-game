// Trạng thái dùng chung của cả game. Các file khác đọc và ghi qua đối tượng này.
export const urlParams = new URLSearchParams(location.search);

export const game = {
  // load, title, menu, pick, track, intro, race, pause, result
  state: 'load',
  playerIndex: 0,
  trackId: 'garden',
  mode: 'race',
  difficulty: localStorage.ccDiff || 'normal',
  // Điểm từng máy bay trong giải, null khi chưa vào giải
  tour: null,
  world: null,
  fx: null,
  sim: null,
  // Hình của từng máy bay đang bay
  views: [],
  // Sân khấu ở màn chọn máy bay
  stage: null,
  // Rung camera, viền đỏ khi trúng đòn, độ kéo dãn hình khi tăng tốc: từ 0 đến 1
  shake: 0,
  hurt: 0,
  boostView: 0,
};
