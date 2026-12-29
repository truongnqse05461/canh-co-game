// Phần dùng chung của các script thử và đo: mở Chrome, chờ game sẵn sàng, gom lỗi.
import { chromium } from 'playwright-core';

export const DEFAULT_URL = 'http://127.0.0.1:5199/';

const BASE_ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'];
export const NO_VSYNC_ARGS = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function launchBrowser(extraArgs = []) {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [...BASE_ARGS, ...extraArgs],
  });
}

// Mở tab mới, lỗi của trang được gom vào errors
export async function openPage(browser, options) {
  const page = await browser.newPage(options);
  const errors = [];
  page.on('pageerror', (error) => errors.push('LỖI ' + error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 300));
  });
  return { page, errors };
}

export function waitForGame(page) {
  return page.waitForFunction('window.__g', null, { timeout: 60000 });
}

// Địa chỉ vào thẳng cuộc đua với máy bay tự lái
export function raceUrl(url, params) {
  const result = new URL(url);
  for (const [key, value] of Object.entries({ auto: '', ...params }))
    result.searchParams.set(key, value);
  return result.href;
}
