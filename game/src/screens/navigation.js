// Bảng các màn hình. Màn này mở màn kia qua đây nên các file không phải nhập chéo nhau.
const screens = {};

export function registerScreens(entries) {
  Object.assign(screens, entries);
}

export function openScreen(name) {
  screens[name]();
}
