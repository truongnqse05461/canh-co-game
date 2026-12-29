// Rút gọn số mặt cho bụi cây và đạo cụ. Kết quả chỉ là danh sách mặt mới dùng chung đỉnh với model gốc,
// ghi vào game/public/assets/lod.json. Sinh lại model thì chạy lại: node game/tools/build-lod.mjs
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const ASSETS_URL = new URL('../public/assets/', import.meta.url);
// Tỉ lệ mặt giữ lại cho bản 1, 2, 3... (bản 0 là model gốc)
const KEEP_RATIOS = {
  bush: [0.3, 0.12, 0.05],
  mushroom: [0.6, 0.3],
  pot: [0.6, 0.3],
  can: [0.6, 0.3],
  snail: [0.6, 0.3],
};
const MAX_ERROR = 0.1;
// Chỉ số đỉnh lưu bằng 16 bit
const MAX_VERTICES = 65535;

async function readPrimitive(io, name) {
  const document = await io.read(fileURLToPath(new URL(`models/${name}.glb`, ASSETS_URL)));
  const primitives = document
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives());
  if (primitives.length !== 1)
    throw new Error(`${name}: cần đúng một lưới, đang có ${primitives.length}`);
  return primitives[0];
}

function readPositions(primitive) {
  const attribute = primitive.getAttribute('POSITION');
  const vertexCount = attribute.getCount();
  const positions = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) positions.set(attribute.getElement(i, []), i * 3);
  return { positions, vertexCount };
}

function encodeIndices(indices) {
  const bytes = new Uint8Array(Uint16Array.from(indices).buffer);
  const encoded = MeshoptEncoder.encodeIndexBuffer(bytes, indices.length, 2);
  return Buffer.from(encoded).toString('base64');
}

function simplify(indices, positions, ratio) {
  const targetCount = Math.floor((indices.length * ratio) / 3) * 3;
  return MeshoptSimplifier.simplify(indices, positions, 3, targetCount, MAX_ERROR, []);
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const output = {};
for (const [name, ratios] of Object.entries(KEEP_RATIOS)) {
  const primitive = await readPrimitive(io, name);
  const { positions, vertexCount } = readPositions(primitive);
  if (vertexCount > MAX_VERTICES) throw new Error(name + ': quá nhiều đỉnh');
  const indices = new Uint32Array(primitive.getIndices().getArray());
  const levels = ratios.map((ratio) => simplify(indices, positions, ratio));
  output[name] = {
    vertexCount,
    indexCount: indices.length,
    levels: levels.map(([reduced]) => [reduced.length, encodeIndices(reduced)]),
  };
  const summary = levels
    .map(([reduced, error]) => `${reduced.length / 3} (lệch ${(error * 100).toFixed(1)}%)`)
    .join(', ');
  console.log(name.padEnd(9), indices.length / 3, 'mặt ->', summary);
}
const json = JSON.stringify(output);
writeFileSync(new URL('lod.json', ASSETS_URL), json);
console.log('lod.json', Math.round(json.length / 1024), 'KB');
