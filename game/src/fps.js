// ?fps: bảng số nhỏ ở góc màn hình. Chỉ hiện tại chỗ, không gửi đi đâu.
export function createFpsOverlay(renderer, info) {
  const box = document.createElement('div');
  const gl = renderer.getContext();
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = String(
    gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  )
    .replace(/^ANGLE \([^,]*, */, '')
    .replace(/ *(\(0x|Direct3D|, D3D).*$/, '');
  box.id = 'fps';
  box.style.cssText =
    'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:20;background:#000b;color:#fff;font:600 14px/1.45 ui-monospace,Consolas,monospace;padding:6px 12px;border-radius:8px;pointer-events:none;white-space:pre;text-align:center';
  document.body.append(box);
  let frames = 0;
  let elapsed = 0;
  let worst = 0;
  let cpuTotal = 0;
  return (delta, cpu) => {
    frames++;
    elapsed += delta;
    cpuTotal += cpu;
    worst = Math.max(worst, delta);
    if (elapsed < 0.5) return;
    const canvas = renderer.domElement;
    box.textContent = `${Math.round(frames / elapsed)} FPS   khung chậm nhất ${Math.round(worst * 1000)} ms   CPU ${((cpuTotal / frames) * 1000).toFixed(1)} ms\n${info()}   ${canvas.width}×${canvas.height}\n${gpuName}`;
    frames = elapsed = worst = cpuTotal = 0;
  };
}
