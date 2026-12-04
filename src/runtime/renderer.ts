import { type Camera, type PerspectiveCamera, type Scene, Timer, WebGLRenderer } from "three";

// 画素の密度の上限。高密度の画面で描く画素が増えすぎるのを抑える。
const MAX_PIXEL_RATIO = 2;

export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.xr.enabled = true;
  return renderer;
}

// 描画の大きさと画角を、ウィンドウに合わせる。
// VR のあいだは端末が大きさを決めるので、何もしない。
export function fitToWindow(renderer: WebGLRenderer, camera: PerspectiveCamera): void {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

// 描画ループを始める。onFrame には、前のフレームからの経過時間（秒）を渡す。
//
// requestAnimationFrame ではなく setAnimationLoop を使う。VR のあいだは、
// ウィンドウではなく XR セッションの側がフレームの契機を出すためである。
export function startLoop(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  onFrame: (seconds: number) => void,
): void {
  const timer = new Timer();
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    onFrame(timer.getDelta());
    renderer.render(scene, camera);
  });
}

export function stopLoop(renderer: WebGLRenderer): void {
  renderer.setAnimationLoop(null);
}

// コンテキストが失われてから、戻るのを待つ時間（ミリ秒）。
const CONTEXT_RESTORE_WAIT = 10_000;

// WebGL のコンテキストが失われたまま戻らないときに、onLost を呼ぶ。
//
// 失われてもすぐには呼ばない。PC に繋ぐ VR 機器では、VR に入るときにブラウザが
// コンテキストを VR 機器の側の GPU へ作り直すことがあり、そのあいだは一度失われてから戻る。
// 戻ったあとの描画の立て直しは Three.js が行う。
export function watchContextLoss(canvas: HTMLCanvasElement, onLost: () => void): void {
  let timer: number | undefined;
  canvas.addEventListener("webglcontextlost", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(onLost, CONTEXT_RESTORE_WAIT);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    window.clearTimeout(timer);
    timer = undefined;
  });
}
