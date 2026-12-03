import {
  BoxGeometry,
  Color,
  EdgesGeometry,
  GridHelper,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  type Ray,
  Raycaster,
  Scene,
} from "three";
import type { RayTarget } from "./models";

// 立方体が 1 つあるだけの仮の空間（仕様書 11.1）。
//
// VR に入れることと、光線で選べることを実機で確かめるために置く。
// 空間の実装（仕様書 11.3）でパネルの並びに置き換える。
// 色は回路基板のテーマ（仕様書 2.5）から仮に取った。テーマとして切り出すのも 11.3 で行う。

const BACKGROUND = 0x0b1020;
const TRACE = 0x35d49a; // 配線の緑
const TRACE_DIM = 0x1c4a52;
const SELECTED = 0xffb347; // 琥珀色
const FACE = 0x12203a;
const FACE_HOVERED = 0x1f3a5c;

// 通常表示の視点の高さ（m）。基準空間が local のときは、この高さに頭があるものとして扱う。
const EYE_HEIGHT = 1.6;
const CUBE_SIZE = 0.4;
const CUBE_HEIGHT = 1.3;
const CUBE_DISTANCE = 1.5;
const FOV = 60;
// 立方体の回る速さ（ラジアン毎秒）。
const SPIN = 0.4;

export class CubeStage implements RayTarget {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 50);

  // 床を基準に置いたものをまとめる。基準空間に合わせて、これごと上下させる。
  readonly #content = new Group();
  readonly #cube: Mesh<BoxGeometry, MeshBasicMaterial>;
  readonly #edges: LineSegments<EdgesGeometry, LineBasicMaterial>;
  readonly #raycaster = new Raycaster();
  #hovered = false;
  #selected = false;

  constructor() {
    this.scene.background = new Color(BACKGROUND);

    // 照明は置かない（仕様書 4.5）。面は単色になるので、辺を線で描いて形を見せる。
    const box = new BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE);
    this.#cube = new Mesh(box, new MeshBasicMaterial({ color: FACE }));
    this.#edges = new LineSegments(new EdgesGeometry(box), new LineBasicMaterial({ color: TRACE }));
    this.#cube.add(this.#edges);
    this.#cube.position.set(0, CUBE_HEIGHT, -CUBE_DISTANCE);

    // 床の格子は、VR の中で床の位置と広さが分かるように置く。
    const floor = new GridHelper(10, 20, TRACE_DIM, TRACE_DIM);

    this.#content.add(this.#cube, floor);
    this.scene.add(this.#content);
    this.resetView();
  }

  // 視点を通常表示の位置へ戻す。
  // VR のあいだは Three.js がカメラの位置と画角を端末のものに書き換えるので、出たあとに呼ぶ。
  resetView(): void {
    this.setFloorAtOrigin(true);
    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.camera.quaternion.identity();
    this.camera.fov = FOV;
    this.camera.updateProjectionMatrix();
  }

  // 原点が床にあるかどうかを伝える。
  // 原点が頭の位置にある基準空間（local）では、中身を視点の高さだけ下げて床を足元へ持っていく。
  setFloorAtOrigin(atFloor: boolean): void {
    this.#content.position.y = atFloor ? 0 : -EYE_HEIGHT;
  }

  // 経過時間（秒）だけ立方体を回す。
  spin(seconds: number): void {
    this.#cube.rotation.y += SPIN * seconds;
    this.#cube.rotation.x += SPIN * 0.5 * seconds;
  }

  hit(ray: Ray): boolean {
    this.#cube.updateWorldMatrix(true, false);
    this.#raycaster.ray.copy(ray);
    // 第 2 引数は子を調べるかどうか。辺の線は当たり判定に入れない。
    return this.#raycaster.intersectObject(this.#cube, false).length > 0;
  }

  setHovered(hovered: boolean): void {
    if (this.#hovered === hovered) return;
    this.#hovered = hovered;
    this.#paint();
  }

  toggleSelected(): void {
    this.#selected = !this.#selected;
    this.#paint();
  }

  get hovered(): boolean {
    return this.#hovered;
  }

  get selected(): boolean {
    return this.#selected;
  }

  #paint(): void {
    this.#cube.material.color.set(this.#hovered ? FACE_HOVERED : FACE);
    this.#edges.material.color.set(this.#selected ? SELECTED : TRACE);
  }
}
