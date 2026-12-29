// Rút gọn số mặt cho bụi cây và đạo cụ. Kết quả chỉ là danh sách mặt mới dùng chung đỉnh với model gốc,
// ghi vào game/public/assets/lod.json. Sinh lại model thì chạy lại: node game/tools/build-lod.mjs
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import { writeFileSync } from 'fs';
const goc = new URL('../', import.meta.url),
  req = createRequire(new URL('package.json', goc)),
  imp = (n) => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO } = await imp('@gltf-transform/core'),
  { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'),
  { MeshoptDecoder, MeshoptEncoder: ME, MeshoptSimplifier: MS } = await imp('meshoptimizer');
await Promise.all([MeshoptDecoder.ready, ME.ready, MS.ready]);
const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder }),
  ra = {};
// Tỉ lệ mặt giữ lại cho bản 1, 2, 3... (bản 0 là model gốc)
const TI_LE = {
  bush: [0.3, 0.12, 0.05],
  mushroom: [0.6, 0.3],
  pot: [0.6, 0.3],
  can: [0.6, 0.3],
  snail: [0.6, 0.3],
};
for (const [ten, tl] of Object.entries(TI_LE)) {
  const d = await io.read(
      new URL(`public/assets/models/${ten}.glb`, goc).pathname.replace(/^\/(\w:)/, '$1'),
    ),
    P = d
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives());
  if (P.length !== 1) throw new Error(ten + ': cần đúng một lưới, đang có ' + P.length);
  const pos = P[0].getAttribute('POSITION'),
    n = pos.getCount(),
    v = new Float32Array(n * 3),
    ix = new Uint32Array(P[0].getIndices().getArray()),
    e = [];
  for (let i = 0; i < n; i++) v.set(pos.getElement(i, e), i * 3);
  if (n > 65535) throw new Error(ten + ': quá nhiều đỉnh');
  ra[ten] = { vertexCount: n, indexCount: ix.length, levels: [] };
  const s = [];
  for (const r of tl) {
    const [o, sai] = MS.simplify(ix, v, 3, Math.floor((ix.length * r) / 3) * 3, 0.1, []);
    ra[ten].levels.push([
      o.length,
      Buffer.from(
        ME.encodeIndexBuffer(new Uint8Array(Uint16Array.from(o).buffer), o.length, 2),
      ).toString('base64'),
    ]);
    s.push(`${o.length / 3} (lệch ${(sai * 100).toFixed(1)}%)`);
  }
  console.log(ten.padEnd(9), ix.length / 3, 'mặt ->', s.join(', '));
}
const t = JSON.stringify(ra);
writeFileSync(new URL('public/assets/lod.json', goc), t);
console.log('lod.json', Math.round(t.length / 1024), 'KB');
