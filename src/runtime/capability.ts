// 実行環境が何を使えるかの判定。

// WebGL2 が使えるかを返す。
// 判定に使ったキャンバスは捨てる。描画用のキャンバスで試すと、そのキャンバスの
// コンテキストの設定がここで決まってしまう。
export function hasWebGl2(): boolean {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
}

// WebXR の入口を返す。無い環境では undefined を返す。
// immersive-vr に対応しているかは、xr コンテキストがここから先で調べる。
export function xrSystem(): XRSystem | undefined {
  return navigator.xr;
}

// 動きを減らす設定が有効かを返す（仕様書 5.2）。
export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
