import { game } from './game-state.js';
import { camera, post, renderer, scene } from './graphics.js';
import { drawShots, prepareShotMeshes } from './shot-view.js';

// Vẽ thử một khung mọi thứ, cả đồ đang ẩn hoặc ngoài tầm nhìn, vào ảnh nháp: nạp sẵn hình và shader để không khựng lúc chúng xuất hiện
export function warmUp() {
  const saved = [];
  drawShots();
  prepareShotMeshes();
  scene.traverse((object) => {
    saved.push([object, object.visible, object.frustumCulled]);
    if (!object.isLight) {
      object.visible = true;
      object.frustumCulled = false;
    }
  });
  const player = game.sim.player;
  camera.position.set(player.x, player.y + 6, player.z);
  camera.updateMatrixWorld();
  game.world.update(0, camera, null, game.sim);
  for (const faded of [true, false]) {
    game.views.forEach((view) => view.fade?.(faded));
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(post.composer.renderTarget1);
    renderer.render(scene, camera);
  }
  renderer.setRenderTarget(null);
  for (const [object, visible, culled] of saved) {
    object.visible = visible;
    object.frustumCulled = culled;
  }
}
