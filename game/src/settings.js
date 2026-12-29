// Mức đồ họa đang dùng: người chơi chọn, hoặc tự động theo tốc độ máy.
import { urlParams } from './game-state.js';
import { clamp } from './math.js';
import { AutoQuality } from './quality.js';

export const settingsStore = {
  get quality() {
    const value = urlParams.get('q') ?? localStorage.ccQ ?? 'auto';
    return value === 'auto' ? value : clamp(+value || 0, 0, 2);
  },
  set quality(value) {
    urlParams.delete('q');
    localStorage.ccQ = value;
  },
};

export const autoQuality = new AutoQuality();

export const qualityLevel = () =>
  settingsStore.quality === 'auto' ? autoQuality.level : settingsStore.quality;

export const resolutionStep = () => (settingsStore.quality === 'auto' ? autoQuality.step : 0);
