import * as THREE from "three";

export interface PreviewSceneHandle {
  dispose(): void;
}

export function mountHexPreviewScene(container: HTMLElement): PreviewSceneHandle {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1722);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
  camera.position.set(0, 7.5, 9.5);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "default" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  container.appendChild(renderer.domElement);

  const ambient = new THREE.AmbientLight(0x9fb8d4, 0.75);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffe1b0, 1.35);
  sun.position.set(8, 14, 6);
  scene.add(sun);

  const group = new THREE.Group();
  scene.add(group);

  const hexGeom = new THREE.CylinderGeometry(1.02, 1.02, 0.45, 6);
  const tiles: ReadonlyArray<{ q: number; r: number; h: number; color: number }> = [
    { q: 0, r: 0, h: 1.0, color: 0x4b7447 },
    { q: 1, r: 0, h: 1.5, color: 0x5c665d },
    { q: -1, r: 0, h: 0.45, color: 0x25537a },
    { q: 0, r: 1, h: 0.9, color: 0x62874c },
    { q: 0, r: -1, h: 1.9, color: 0x767f87 },
    { q: 1, r: -1, h: 1.15, color: 0x355c3c },
    { q: -1, r: 1, h: 0.45, color: 0x1d4567 }
  ];

  const radius = 1.08;
  const sqrt3 = Math.sqrt(3);
  const materials: THREE.Material[] = [];

  for (const tile of tiles) {
    const mat = new THREE.MeshStandardMaterial({
      color: tile.color,
      flatShading: true,
      roughness: 0.85,
      metalness: 0.05
    });
    materials.push(mat);
    const mesh = new THREE.Mesh(hexGeom, mat);
    const x = radius * sqrt3 * (tile.q + tile.r / 2);
    const z = radius * 1.5 * tile.r;
    mesh.scale.set(1, tile.h, 1);
    mesh.position.set(x, (0.45 * tile.h) / 2, z);
    group.add(mesh);
  }

  let disposed = false;
  let frameId = 0;
  let lastTime = performance.now();
  const renderLoop = (now: number): void => {
    if (disposed) {
      return;
    }
    const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
    lastTime = now;
    group.rotation.y += dt * 0.25;
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(renderLoop);
  };
  renderer.render(scene, camera);
  frameId = requestAnimationFrame(renderLoop);

  const onResize = (): void => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener("resize", onResize);

  return {
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      hexGeom.dispose();
      for (const m of materials) {
        m.dispose();
      }
      renderer.forceContextLoss();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
