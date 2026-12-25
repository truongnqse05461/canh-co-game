// 8 tay đua tự thiết kế. stats: tốc độ, tăng tốc, bẻ lái, lượn gắt, sức nặng (1..5)
export const ROSTER = [
  { id: 'frog', plane: 'Lá Sen', pilot: 'Ộp', trait: 'Cân bằng, dễ lái', color: '#4fb548', stats: [3, 3, 4, 3, 3], skill: 'Nhảy Cóc', skillDesc: 'Bật vọt lên trước, miễn va chạm.', lines: ['Ộp! Nhường đường nào!', 'Ao này là sân nhà tớ!'] },
  { id: 'fox', plane: 'Lá Phong', pilot: 'Vàng', trait: 'Lượn gắt cực ngọt', color: '#ee7a26', stats: [3, 4, 4, 5, 2], skill: 'Đuôi Lửa', skillDesc: 'Tăng tốc mạnh, để lại vệt lửa.', lines: ['Bắt được tớ không?', 'Khúc cua này của tớ!'] },
  { id: 'cat', plane: 'Cá Chép', pilot: 'Mướp', trait: 'Nhanh nhưng khó lái', color: '#e8453c', stats: [5, 3, 2, 3, 3], skill: 'Vượt Vũ Môn', skillDesc: 'Lao thẳng với tốc độ tối đa.', lines: ['Meo! Chậm thế?', 'Cá này không ăn được đâu!'] },
  { id: 'rabbit', plane: 'Cà Rốt', pilot: 'Bông', trait: 'Tăng tốc nhanh nhất', color: '#f59a3b', stats: [3, 5, 3, 3, 2], skill: 'Phóng Củ', skillDesc: 'Tăng tốc tức thì.', lines: ['Phóng thôi!', 'Tai tớ bay hết rồi!'] },
  { id: 'owl', plane: 'Trăng Khuya', pilot: 'Cú Mèo', trait: 'Lượn êm, bền', color: '#6b57c9', stats: [4, 2, 4, 3, 3], skill: 'Màn Đêm', skillDesc: 'Lướt êm, miễn va chạm.', lines: ['Hú hú, đêm còn dài.', 'Bình tĩnh mà bay.'] },
  { id: 'hedgehog', plane: 'Hạt Dẻ', pilot: 'Nhím', trait: 'Nặng, húc khỏe', color: '#8f5a33', stats: [4, 2, 2, 3, 5], skill: 'Cuộn Gai', skillDesc: 'Húc văng đối thủ.', lines: ['Coi chừng gai!', 'Ai húc tớ đấy?'] },
  { id: 'duck', plane: 'Thuyền Giấy', pilot: 'Vịt', trait: 'Nhẹ, bẻ lái nhạy', color: '#f3c92f', stats: [3, 4, 5, 3, 1], skill: 'Sóng Đẩy', skillDesc: 'Lướt trên luồng gió.', lines: ['Cạp cạp!', 'Ướt cánh rồi!'] },
  { id: 'panda', plane: 'Ống Tre', pilot: 'Trúc', trait: 'Chắc chắn, đều tay', color: '#3aa889', stats: [4, 3, 3, 2, 4], skill: 'Rừng Trúc', skillDesc: 'Tăng tốc bền bỉ.', lines: ['Từ từ rồi cũng tới.', 'Ăn tre xong mới đua.'] },
];
export const ITEMS = {
  honey: { name: 'Mật Ong', color: '#ffb81f' }, chestnut: { name: 'Hạt Dẻ Ba Nhịp', color: '#b8693a', count: 3 },
  bubble: { name: 'Khiên Bong Bóng', color: '#6fd8ff' }, pollen: { name: 'Bom Phấn Hoa', color: '#ffe04a' }, wind: { name: 'Gió Lốc', color: '#a9e8d0' },
};
