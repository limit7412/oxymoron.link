import type { Object3D, Ray } from "three";
import type { Pointed } from "../portfolio/models";

// 光線で指して選べるものの集まり。
//
// 通常表示のポインターと VR 表示のコントローラーは、どちらも光線を作ってこれに渡す（仕様書 4.5）。
export interface RayTarget {
  // 光線が最初に当たったものを返す。何にも当たらなければ undefined を返す。
  pick(ray: Ray): Pointed | undefined;
}

// 配置の寸法（仕様書 4.5）。長さは m、角度は度である。
export interface Dimensions {
  // 弧の半径。
  readonly radius: number;
  readonly panelWidth: number;
  readonly panelHeight: number;
  // 隣り合うパネルの間隔。中心角で表す。
  readonly spacing: number;
  // 弧の広がりの上限。超える枚数になったら 2 段に分ける。
  readonly maxSpan: number;
  // 2 段に分けたときの、段のあいだの隙間。
  readonly rowGap: number;
  // 通常表示の視点の高さ。基準空間が local のときは、この高さに頭があるものとして扱う。
  readonly eyeHeight: number;
  // VR で、パネルの中心を頭の高さからどれだけ下げるか。
  readonly headDrop: number;
  // 詳細パネルまでの距離と、その大きさ。
  readonly detailDistance: number;
  readonly detailWidth: number;
  readonly detailHeight: number;
}

// 初期値。Steam Frame での見え方を確かめて確定する（仕様書 8.3）。
export const DIMENSIONS: Dimensions = {
  radius: 2.4,
  panelWidth: 0.8,
  panelHeight: 0.6,
  spacing: 20,
  maxSpan: 200,
  rowGap: 0.08,
  eyeHeight: 1.6,
  headDrop: 0.1,
  detailDistance: 1.4,
  detailWidth: 1.2,
  detailHeight: 0.9,
};

// パネル 1 枚の置き場所。
//
// angle は正面から測った角度で、利用者から見て右が正である。
// lift は、パネルの中心の高さからの上下のずれで、2 段に分けたときにだけ 0 以外になる。
export interface Placement {
  readonly angle: number;
  readonly lift: number;
}

// 色。CSS の色の書き方で持ち、キャンバスの描画と Three.js の両方に渡す。
export interface Palette {
  readonly background: string;
  // 床の格子。
  readonly floor: string;
  // 配線と、パネルの枠。
  readonly trace: string;
  // 指しているパネル、開いているパネルの配線と枠。
  readonly active: string;
  // パネルの面と、指しているときの面。
  readonly face: string;
  readonly faceFocused: string;
  readonly text: string;
  readonly head: string;
  readonly muted: string;
}

// テーマ（仕様書 2.5、4.5）。
//
// 背景、床、パネルの枠、色、選択時の演出をここにまとめる。
// 配置、文字の割り付け、入力はテーマに依存しない。
export interface Theme {
  readonly palette: Palette;
  // 文字の書体。フォントのファイルは配信せず、端末にあるものを使う。
  readonly font: string;
  // 選んだパネルの配線を流れる光の速さ（m 毎秒）と、粒の半径（m）。
  readonly pulseSpeed: number;
  readonly pulseRadius: number;
  // 床を作る。原点が足元で、y が 0 の面に置く。
  floor(dimensions: Dimensions): Object3D;
}
