import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  type Ray,
  Raycaster,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";
import type { Panel, Pointed, PortfolioState } from "../portfolio/models";
import { samePointed } from "../portfolio/models";
import type { PanelView } from "../portfolio/repository";
import {
  DETAIL_HEIGHT,
  DETAIL_WIDTH,
  type DetailLayout,
  layoutDetail,
  paintDetail,
  pointedAt,
} from "./detail";
import { arrange, facingYaw, onFloor, type Point, panelPosition, tracePath } from "./layout";
import type { Dimensions, Placement, RayTarget, Theme } from "./models";
import {
  FACE_HEIGHT,
  FACE_WIDTH,
  fontOf,
  type Measure,
  measureWith,
  paintFace,
} from "./panel_texture";

// Three.js の空間。PanelView と RayTarget の実装である。
//
// パネルを弧状に並べ、足元から各パネルへ配線を引く。照明は置かず、面と線は
// 照明の計算が要らない素材で描く（仕様書 4.5）。

// 通常表示の画角（度）と、開いた時点の視点の上下の向き（ラジアン）。
// 少し下へ向けて、床の配線が見えるようにする。
const FOV = 45;
const HOME_PITCH = -0.1;
// 通常表示で、視点を上下へ向けられる範囲（ラジアン）。
const MAX_PITCH = 1.0;
// キーボードで選んだパネルへ視点が向くまでの速さ。1 秒あたりに詰める割合の目安である。
const FOLLOW_RATE = 6;
// 配線を床の格子から浮かせる高さ（m）。同じ面に重ねると、線がちらつく。
const TRACE_LIFT = 0.004;
// 配線の端に置く、四角い印の一辺の半分（m）。
const PAD = 0.04;
// VR で、パネルの中心の高さとして許す範囲（m）。
const MIN_CENTER = 0.7;
const MAX_CENTER = 2.0;
// 文字を斜めから見たときのぼやけを抑える度合い。
const ANISOTROPY = 4;

// 「VR を終了」の置き場所。足元寄りに、利用者のほうへ傾けて置く（仕様書 2.3）。
const EXIT_WIDTH = 0.44;
const EXIT_HEIGHT = 0.14;
const EXIT_POSITION = { y: 0.75, z: -0.85 };
const EXIT_TILT = -0.9;
const EXIT_CANVAS = { width: 704, height: 224 };

interface PanelObject {
  readonly panel: Panel;
  readonly placement: Placement;
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
  // 枠と配線。1 つの線の集まりにして、描画命令を 1 つで済ませる。
  readonly lines: LineSegments<BufferGeometry, LineBasicMaterial>;
  // 配線の道筋。光の粒がこの上を動く。
  path: Vector3[];
  focused: boolean;
}

interface DetailObject {
  readonly panel: Panel;
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
  layout: DetailLayout;
}

export class Stage implements PanelView, RayTarget {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 50);

  readonly #theme: Theme;
  readonly #dimensions: Dimensions;
  // 動きを減らす設定が有効なら真（仕様書 5.2）。
  readonly #still: boolean;
  // 床を基準に置いたものをまとめる。基準空間に合わせて、これごと上下させる。
  readonly #content = new Group();
  readonly #raycaster = new Raycaster();
  readonly #pulse: Mesh;
  readonly #exit: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #exitCanvas: HTMLCanvasElement;

  #panels: PanelObject[] = [];
  #detail: DetailObject | undefined;
  #state: PortfolioState | undefined;
  #immersive = false;
  // 床から測った、パネルの中心の高さ。
  #center: number;
  #yaw = 0;
  #pitch = 0;
  #targetYaw: number | undefined;
  #pulsePath: Vector3[] | undefined;
  #pulseAt = 0;
  #exitFocused = false;

  constructor(theme: Theme, dimensions: Dimensions, still: boolean) {
    this.#theme = theme;
    this.#dimensions = dimensions;
    this.#still = still;
    this.#center = dimensions.eyeHeight;
    this.scene.background = new Color(theme.palette.background);

    this.#pulse = new Mesh(
      new SphereGeometry(theme.pulseRadius, 10, 8),
      new MeshBasicMaterial({ color: theme.palette.active }),
    );
    this.#pulse.visible = false;

    this.#exitCanvas = createCanvas(EXIT_CANVAS.width, EXIT_CANVAS.height);
    this.#exit = new Mesh(
      new PlaneGeometry(EXIT_WIDTH, EXIT_HEIGHT),
      new MeshBasicMaterial({ map: canvasTexture(this.#exitCanvas), toneMapped: false }),
    );
    this.#exit.position.set(0, EXIT_POSITION.y, EXIT_POSITION.z);
    this.#exit.rotation.x = EXIT_TILT;
    this.#exit.visible = false;
    this.#paintExit();

    this.#content.add(theme.floor(dimensions), this.#pulse, this.#exit);
    this.scene.add(this.#content);
    this.resetView();
  }

  update(state: PortfolioState): void {
    const previous = this.#state;
    this.#state = state;
    if (previous?.panels !== state.panels) this.#build(state.panels);

    for (const object of this.#panels) {
      const focused =
        state.opened?.id === object.panel.id ||
        (state.pointed?.kind === "panel" && state.pointed.id === object.panel.id);
      if (focused !== object.focused) this.#paintPanel(object, focused);
    }

    const exitFocused = state.pointed?.kind === "exit";
    if (exitFocused !== this.#exitFocused) {
      this.#exitFocused = exitFocused;
      this.#paintExit();
    }

    this.#refreshDetail(previous);
    this.#refreshPulse();
  }

  pick(ray: Ray): Pointed | undefined {
    const candidates: Object3D[] = this.#panels.map((object) => object.mesh);
    if (this.#detail) candidates.push(this.#detail.mesh);
    if (this.#immersive) candidates.push(this.#exit);
    this.scene.updateMatrixWorld();
    this.#raycaster.ray.copy(ray);
    const hit = this.#raycaster.intersectObjects(candidates, false)[0];
    if (!hit) return undefined;
    if (hit.object === this.#exit) return { kind: "exit" };
    if (this.#detail && hit.object === this.#detail.mesh) {
      return hit.uv ? pointedAt(this.#detail.layout, hit.uv.x, hit.uv.y) : { kind: "detail" };
    }
    const object = this.#panels.find((candidate) => candidate.mesh === hit.object);
    return object ? { kind: "panel", id: object.panel.id } : undefined;
  }

  // 画面の上の位置から光線を作って、当たったものを返す。
  // x と y は、画面の中央が 0、右と上の端が 1 である。
  pickAt(x: number, y: number): Pointed | undefined {
    this.camera.updateMatrixWorld();
    this.#raycaster.setFromCamera(new Vector2(x, y), this.camera);
    return this.pick(this.#raycaster.ray.clone());
  }

  // 視点を右と上へ向ける。向ける量は、画面の高さを 1 とした割合で渡す。
  look(right: number, up: number): void {
    const scale = (this.camera.fov * Math.PI) / 180;
    this.#yaw -= right * scale;
    this.#pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, this.#pitch + up * scale));
    this.#targetYaw = undefined;
    this.#aim();
  }

  // 指定したパネルが視野の中央に来るよう、視点を向ける（仕様書 2.2）。
  turnTo(id: string): void {
    const object = this.#panels.find((candidate) => candidate.panel.id === id);
    if (!object) return;
    this.#targetYaw = facingYaw(object.placement.angle);
    if (this.#still) this.#follow(Number.POSITIVE_INFINITY);
  }

  // 1 フレームごとに呼ぶ。seconds は前のフレームからの経過時間である。
  tick(seconds: number): void {
    if (!this.#immersive) this.#follow(seconds);
    this.#movePulse(seconds);
  }

  // VR に入っているかどうかを伝える。詳細パネルと「VR を終了」は、VR のあいだだけ空間に出す。
  setImmersive(immersive: boolean): void {
    this.#immersive = immersive;
    this.#exit.visible = immersive;
    this.#refreshDetail(undefined);
  }

  // 視点を通常表示の位置へ戻す。
  // VR のあいだは Three.js がカメラの位置と画角を端末のものに書き換えるので、出たあとに呼ぶ。
  resetView(): void {
    this.setFloorAtOrigin(true);
    this.#center = this.#dimensions.eyeHeight;
    this.#place();
    this.camera.position.set(0, this.#dimensions.eyeHeight, 0);
    this.camera.fov = FOV;
    this.camera.updateProjectionMatrix();
    this.#yaw = 0;
    this.#pitch = HOME_PITCH;
    this.#targetYaw = undefined;
    this.#aim();
  }

  // 原点が床にあるかどうかを伝える。
  // 原点が頭の位置にある基準空間（local）では、中身を視点の高さだけ下げて床を足元へ持っていく。
  setFloorAtOrigin(atFloor: boolean): void {
    this.#content.position.y = atFloor ? 0 : -this.#dimensions.eyeHeight;
  }

  // VR に入った時点の頭の高さを伝える。高さは基準空間の原点から測ったものである。
  // 座っていても立っていても、パネルが目の高さの少し下に来るようにする（仕様書 4.5）。
  alignToHead(height: number): void {
    const fromFloor = height - this.#content.position.y - this.#dimensions.headDrop;
    this.#center = Math.min(MAX_CENTER, Math.max(MIN_CENTER, fromFloor));
    this.#place();
    this.#refreshDetail(undefined);
  }

  // 枚数ぶんのメッシュと面のテクスチャを作る。面は、見える前に全枚数ぶんを描いておく。
  #build(panels: readonly Panel[]): void {
    for (const object of this.#panels) {
      this.#content.remove(object.mesh, object.lines);
      object.mesh.geometry.dispose();
      object.mesh.material.dispose();
      object.texture.dispose();
      object.lines.geometry.dispose();
      object.lines.material.dispose();
    }
    const { panelWidth, panelHeight } = this.#dimensions;
    const placements = arrange(
      panels.map((panel) => panel.hint.slot),
      this.#dimensions,
    );
    this.#panels = panels.map((panel, index) => {
      const canvas = createCanvas(FACE_WIDTH, FACE_HEIGHT);
      const texture = canvasTexture(canvas);
      const object: PanelObject = {
        panel,
        placement: placements[index] ?? { angle: 0, lift: 0 },
        mesh: new Mesh(
          new PlaneGeometry(panelWidth, panelHeight),
          new MeshBasicMaterial({ map: texture, toneMapped: false }),
        ),
        canvas,
        texture,
        lines: new LineSegments(new BufferGeometry(), new LineBasicMaterial()),
        path: [],
        focused: false,
      };
      this.#paintPanel(object, false);
      this.#content.add(object.mesh, object.lines);
      return object;
    });
    this.#place();
  }

  // パネルと配線を、いまの中心の高さに合わせて置く。
  #place(): void {
    const { radius, panelWidth, panelHeight } = this.#dimensions;
    for (const object of this.#panels) {
      const { placement } = object;
      const position = panelPosition(placement, radius, this.#center);
      object.mesh.position.set(position.x, position.y, position.z);
      object.mesh.rotation.y = facingYaw(placement.angle);

      const path = tracePath(placement, this.#dimensions, this.#center).map(lifted);
      object.path = path.map((point) => new Vector3(point.x, point.y, point.z));

      // 枠の 4 つの角。面のすぐ手前に出して、面と重ならないようにする。
      const half = (Math.atan2(panelWidth / 2, radius) * 180) / Math.PI;
      const reach = Math.hypot(radius, panelWidth / 2) - 0.002;
      const corners = [
        { ...onFloor(placement.angle - half, reach), y: position.y - panelHeight / 2 },
        { ...onFloor(placement.angle + half, reach), y: position.y - panelHeight / 2 },
        { ...onFloor(placement.angle + half, reach), y: position.y + panelHeight / 2 },
        { ...onFloor(placement.angle - half, reach), y: position.y + panelHeight / 2 },
      ];
      const points = [
        ...segmentsAlong(path),
        ...segmentsAlong([...corners, corners[0] as Point]),
        ...padSegments(path[0] as Point),
        ...padSegments(path[3] as Point),
      ];
      object.lines.geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
      object.lines.geometry.computeBoundingSphere();
    }
  }

  #paintPanel(object: PanelObject, focused: boolean): void {
    object.focused = focused;
    const context = context2d(object.canvas);
    paintFace(context, object.panel, this.#theme, focused);
    object.texture.needsUpdate = true;
    const { palette } = this.#theme;
    object.lines.material.color.set(focused ? palette.active : palette.trace);
  }

  #paintExit(): void {
    const { palette } = this.#theme;
    const { width, height } = EXIT_CANVAS;
    const context = context2d(this.#exitCanvas);
    context.fillStyle = this.#exitFocused ? palette.faceFocused : palette.face;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = this.#exitFocused ? palette.active : palette.trace;
    context.lineWidth = 8;
    context.strokeRect(4, 4, width - 8, height - 8);
    context.font = fontOf(this.#theme, 84, true);
    context.fillStyle = palette.text;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("VR を終了", width / 2, height / 2 + 4);
    const map = this.#exit.material.map;
    if (map) map.needsUpdate = true;
  }

  // 詳細パネルを、状態に合わせて出し、描き直し、片付ける。
  // 通常表示の詳細は HTML のダイアログで出すので、空間には出さない（仕様書 2.2）。
  // previous に undefined を渡すと、変わったかどうかを調べずに描き直す。
  #refreshDetail(previous: PortfolioState | undefined): void {
    const state = this.#state;
    const opened = this.#immersive ? state?.opened : undefined;
    if (!state || !opened) {
      this.#disposeDetail();
      return;
    }
    if (this.#detail && this.#detail.panel !== opened) this.#disposeDetail();

    const fresh = !this.#detail;
    const detail = this.#detail ?? this.#createDetail(opened);
    this.#detail = detail;
    const unchanged =
      !fresh &&
      previous !== undefined &&
      previous.page === state.page &&
      previous.later === state.later &&
      previous.playback === state.playback &&
      samePointed(previous.pointed, state.pointed);
    if (unchanged) return;

    const context = context2d(detail.canvas);
    detail.layout = layoutDetail(
      opened,
      state.later,
      state.playback,
      state.page,
      this.#theme,
      measureWith(context),
    );
    paintDetail(context, detail.layout, this.#theme, state.pointed);
    detail.texture.needsUpdate = true;
    this.#placeDetail(detail);
  }

  // テクスチャは開いたときに作り、閉じたら破棄する（仕様書 4.5）。
  #createDetail(panel: Panel): DetailObject {
    const canvas = createCanvas(DETAIL_WIDTH, DETAIL_HEIGHT);
    const texture = canvasTexture(canvas);
    const mesh = new Mesh(
      new PlaneGeometry(this.#dimensions.detailWidth, this.#dimensions.detailHeight),
      new MeshBasicMaterial({ map: texture, toneMapped: false }),
    );
    this.#content.add(mesh);
    const measure: Measure = () => 0;
    return {
      panel,
      mesh,
      canvas,
      texture,
      layout: layoutDetail(panel, [], undefined, 0, this.#theme, measure),
    };
  }

  // 詳細パネルは、選んだパネルの手前に置く。利用者がいま向いている方向に開く。
  #placeDetail(detail: DetailObject): void {
    const object = this.#panels.find((candidate) => candidate.panel === detail.panel);
    const angle = object?.placement.angle ?? 0;
    const position = onFloor(angle, this.#dimensions.detailDistance);
    detail.mesh.position.set(position.x, this.#center, position.z);
    detail.mesh.rotation.y = facingYaw(angle);
  }

  #disposeDetail(): void {
    if (!this.#detail) return;
    this.#content.remove(this.#detail.mesh);
    this.#detail.mesh.geometry.dispose();
    this.#detail.mesh.material.dispose();
    this.#detail.texture.dispose();
    this.#detail = undefined;
  }

  // 光を流す配線を決める。開いているパネルがあればその配線、無ければ指しているパネルの配線にする。
  #refreshPulse(): void {
    const state = this.#state;
    const id =
      state?.opened?.id ?? (state?.pointed?.kind === "panel" ? state.pointed.id : undefined);
    const object = this.#panels.find((candidate) => candidate.panel.id === id);
    const path = object?.path;
    if (path === this.#pulsePath) return;
    this.#pulsePath = path;
    this.#pulseAt = 0;
    // 動きを減らす設定では、光の粒を出さない。配線の色が変わるだけになる。
    this.#pulse.visible = path !== undefined && !this.#still;
  }

  #movePulse(seconds: number): void {
    const path = this.#pulsePath;
    if (!path || !this.#pulse.visible) return;
    let length = 0;
    for (let index = 1; index < path.length; index += 1) {
      length += (path[index] as Vector3).distanceTo(path[index - 1] as Vector3);
    }
    this.#pulseAt = (this.#pulseAt + this.#theme.pulseSpeed * seconds) % length;
    let rest = this.#pulseAt;
    for (let index = 1; index < path.length; index += 1) {
      const from = path[index - 1] as Vector3;
      const to = path[index] as Vector3;
      const step = to.distanceTo(from);
      if (rest <= step) {
        this.#pulse.position.lerpVectors(from, to, step === 0 ? 0 : rest / step);
        return;
      }
      rest -= step;
    }
  }

  #follow(seconds: number): void {
    if (this.#targetYaw === undefined) return;
    const rest = this.#targetYaw - this.#yaw;
    const step = 1 - Math.exp(-FOLLOW_RATE * seconds);
    if (Math.abs(rest) < 0.002 || step >= 1) {
      this.#yaw = this.#targetYaw;
      this.#targetYaw = undefined;
    } else {
      this.#yaw += rest * step;
    }
    this.#pitch = HOME_PITCH;
    this.#aim();
  }

  #aim(): void {
    this.camera.rotation.set(this.#pitch, this.#yaw, 0, "YXZ");
  }
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D のキャンバスが使えない");
  return context;
}

function canvasTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  return texture;
}

function lifted(point: Point): Point {
  return { ...point, y: point.y + TRACE_LIFT };
}

// 点の並びを、隣どうしを結ぶ線分の並びへ直す。
function segmentsAlong(points: readonly Point[]): number[] {
  const result: number[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1] as Point;
    const to = points[index] as Point;
    result.push(from.x, from.y, from.z, to.x, to.y, to.z);
  }
  return result;
}

// 配線の端に置く、床の上の四角い印。
function padSegments(center: Point): number[] {
  const corners = [
    { x: center.x - PAD, y: center.y, z: center.z - PAD },
    { x: center.x + PAD, y: center.y, z: center.z - PAD },
    { x: center.x + PAD, y: center.y, z: center.z + PAD },
    { x: center.x - PAD, y: center.y, z: center.z + PAD },
  ];
  return segmentsAlong([...corners, corners[0] as Point]);
}
