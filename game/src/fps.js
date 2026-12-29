// ?fps: bảng số nhỏ ở góc màn hình. Chỉ hiện tại chỗ, không gửi đi đâu.
export function fpsBox(R, info) {
  const d = document.createElement('div');
  const gl = R.getContext();
  const x = gl.getExtension('WEBGL_debug_renderer_info');
  const ten = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    .replace(/^ANGLE \([^,]*, */, '')
    .replace(/ *(\(0x|Direct3D|, D3D).*$/, '');
  d.id = 'fps';
  d.style.cssText =
    'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:20;background:#000b;color:#fff;font:600 14px/1.45 ui-monospace,Consolas,monospace;padding:6px 12px;border-radius:8px;pointer-events:none;white-space:pre;text-align:center';
  document.body.append(d);
  let n = 0;
  let t = 0;
  let w = 0;
  let c = 0;
  return (dt, cpu) => {
    n++;
    t += dt;
    c += cpu;
    w = Math.max(w, dt);
    if (t < 0.5) return;
    const s = R.domElement;
    d.textContent = `${Math.round(n / t)} FPS   khung chậm nhất ${Math.round(w * 1000)} ms   CPU ${((c / n) * 1000).toFixed(1)} ms\n${info()}   ${s.width}×${s.height}\n${ten}`;
    n = t = w = c = 0;
  };
}
