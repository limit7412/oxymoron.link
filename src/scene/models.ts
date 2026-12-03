import type { Ray } from "three";

// 光線で指して選べるもの。
//
// 通常表示のポインターと VR 表示のコントローラーは、どちらも光線を作ってこれに渡す（仕様書 4.5）。
export interface RayTarget {
  // 光線が当たっているかを返す。
  hit(ray: Ray): boolean;
  // 光線が当たっているあいだの強調を切り替える。
  setHovered(hovered: boolean): void;
  // 選択を切り替える。
  toggleSelected(): void;
}
