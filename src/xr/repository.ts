import {
  BufferGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Ray,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from "three";
import type { ReferenceSpaceKind } from "./models";

// VR セッションの開始と終了。
export interface XrSessionRepository {
  // 端末が immersive-vr に対応しているかを返す。
  supported(): Promise<boolean>;
  // 対応の有無が変わりうるときに listener を呼ぶ。
  // PC に繋ぐ VR 機器では、ページを開いたあとでランタイムや機器が使えるようになる。
  onAvailabilityChange(listener: () => void): void;
  // セッションを始め、使えた基準空間の種類を返す。
  // onEnd は、セッションが終わったときに 1 回だけ呼ばれる。
  // 利用者がヘッドセットの側で終了した場合も含む。
  start(onEnd: () => void): Promise<ReferenceSpaceKind>;
  // セッションを終える。入っていなければ何もしない。
  end(): Promise<void>;
}

// コントローラーの入力。
export interface XrInputRepository {
  // 繋がっているコントローラーの光線を、ワールド座標で返す。
  rays(): readonly Ray[];
  // トリガーが引かれて離されたときに、そのコントローラーの光線を渡す。
  onSelect(listener: (ray: Ray) => void): void;
  // 頭の高さ（m）を、基準空間の原点から測って返す。端末が姿勢を出すまでは undefined を返す。
  headHeight(): number | undefined;
}

// 光線の線の長さ（m）。当たり判定の距離はこの長さで制限しない。
const RAY_LENGTH = 3;
const RAY_COLOR = 0xd8e0f0;

// Three.js の WebXRManager を通した XrSessionRepository 実装。
//
// 特定の端末に依存する機能は要求しない。必須の機能は無く、local-floor だけを
// 任意の機能として要求する。
export class WebXrSessionRepository implements XrSessionRepository {
  readonly #xr: XRSystem | undefined;
  readonly #renderer: WebGLRenderer;
  #session: XRSession | undefined;

  constructor(xr: XRSystem | undefined, renderer: WebGLRenderer) {
    this.#xr = xr;
    this.#renderer = renderer;
  }

  async supported(): Promise<boolean> {
    if (!this.#xr) return false;
    try {
      return await this.#xr.isSessionSupported("immersive-vr");
    } catch {
      // Permissions-Policy で止められている場合は例外になる。入れないことに変わりはない。
      return false;
    }
  }

  onAvailabilityChange(listener: () => void): void {
    this.#xr?.addEventListener("devicechange", listener);
  }

  async start(onEnd: () => void): Promise<ReferenceSpaceKind> {
    if (!this.#xr) throw new Error("この環境には WebXR が無い");

    // requestSession は利用者の操作の中で呼ぶ必要があるので、これより前で待たない。
    const session = await this.#xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor"],
    });

    // 終了は、セッションの end ではなく Three.js の sessionend で受ける。
    // sessionend は、Three.js が描画の大きさを元へ戻し終えてから届く。
    // end を直接受けると、戻る前に呼ばれ、受けた側がウィンドウに合わせ直しても上書きされる。
    const manager = this.#renderer.xr;
    let ended = false;
    const onSessionEnd = () => {
      manager.removeEventListener("sessionend", onSessionEnd);
      ended = true;
      this.#session = undefined;
      onEnd();
    };

    try {
      // Three.js が受け取るより前に登録する。順序は tolerateWithheldPoses の説明にある。
      tolerateWithheldPoses(session);
      const kind = await referenceSpaceKind(session);
      manager.setReferenceSpaceType(kind);
      manager.addEventListener("sessionend", onSessionEnd);
      // PC のブラウザで layers が許可されていなければ、Three.js に従来のレイヤーを使わせる。
      const restore = needsClassicLayer(session, navigator.userAgent)
        ? hideProjectionLayer()
        : () => {};
      try {
        await manager.setSession(session);
      } finally {
        restore();
      }
      // 準備を待つあいだに終わっていたら、始まったことにしない。
      if (ended) throw new Error("VR セッションが開始の途中で終わった");
      this.#session = session;
      return kind;
    } catch (error) {
      // 始めたセッションを残すと、端末は VR に入ったままになる。
      // すでに終わっているセッションでは end が失敗するが、それは無視してよい。
      await session.end().catch(() => {});
      manager.removeEventListener("sessionend", onSessionEnd);
      throw error;
    }
  }

  async end(): Promise<void> {
    await this.#session?.end();
  }
}

// Three.js に、XRProjectionLayer ではなく従来の XRWebGLLayer で描かせるべきかを返す。
//
// Windows の Chrome は、XRWebGLBinding.createProjectionLayer を持っているが、
// セッションに layers の機能を許可しない。Three.js はメソッドの有無だけを見て
// XRProjectionLayer を選ぶ。この組み合わせでは姿勢が届かず、描画が始まらないまま
// ページが応答しなくなる（mrdoob/three.js#35314。Three.js の側では直さないと決まっている）。
//
// 単体で動くヘッドセットのブラウザは、layers が許可されていなくても XRProjectionLayer で動く。
// 従来のレイヤーで不具合が出た機種もあるので（mrdoob/three.js#30263）、そちらは変えない。
export function needsClassicLayer(session: XRSession, userAgent: string): boolean {
  const granted = session.enabledFeatures?.includes("layers") ?? false;
  return !granted && userAgent.includes("Windows");
}

// XRWebGLBinding.createProjectionLayer を一時的に隠す。戻すための関数を返す。
//
// Three.js は、setSession の中でこのメソッドの有無を調べて経路を決める。
// 経路を選ぶ公開の設定は無いので、調べるあいだだけ無いことにする。
function hideProjectionLayer(): () => void {
  if (typeof XRWebGLBinding === "undefined") return () => {};
  const prototype = XRWebGLBinding.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "createProjectionLayer");
  if (!descriptor?.configurable) return () => {};
  delete (prototype as Partial<XRWebGLBinding>).createProjectionLayer;
  return () => Object.defineProperty(prototype, "createProjectionLayer", descriptor);
}

// 入力のイベントのうち、Three.js がコントローラーの姿勢を読むもの。
const INPUT_EVENTS = [
  "select",
  "selectstart",
  "selectend",
  "squeeze",
  "squeezestart",
  "squeezeend",
] as const;

// ブラウザが姿勢を出さない状態でも、Three.js の処理が例外で止まらないようにする。
//
// PC の Chrome は、ページにフォーカスが無いあいだなど、姿勢を出せない状態では
// XRFrame.getPose で SecurityError を投げる。Three.js はこれを受けないので、
// フレームの処理や入力のイベントの処理が途中で止まり、描画も選択も行われなくなる。
// 姿勢が無い場合（null）の扱いは Three.js にあるので、例外を null に置き換える。
//
// Three.js より先にフレームを受け取る必要がある。イベントのリスナーは登録した順に呼ばれるので、
// WebXRManager.setSession より前に呼ぶ。
export function tolerateWithheldPoses(session: XRSession): void {
  const request = session.requestAnimationFrame.bind(session);
  session.requestAnimationFrame = (callback) =>
    request((time, frame) => {
      tolerate(frame);
      callback(time, frame);
    });
  for (const type of INPUT_EVENTS) {
    session.addEventListener(type, (event) => tolerate(event.frame));
  }
}

function tolerate(frame: XRFrame): void {
  const getPose = frame.getPose.bind(frame);
  frame.getPose = (space, baseSpace) => {
    try {
      return getPose(space, baseSpace);
    } catch {
      // 姿勢が無いことを、WebXR は null で表す。Three.js も null と比べて判定する。
      // 型定義は undefined としているので、型だけ合わせる。
      return null as unknown as undefined;
    }
  };
}

// local-floor が使えるかを、実際に要求して確かめる。
// 使えない端末では local へ落とす。local は immersive のセッションで必ず使える。
async function referenceSpaceKind(session: XRSession): Promise<ReferenceSpaceKind> {
  try {
    await session.requestReferenceSpace("local-floor");
    return "local-floor";
  } catch {
    return "local";
  }
}

// Three.js の WebXRManager を通した XrInputRepository 実装。
//
// コントローラーは左右の 2 本を同じに扱う。見た目は光線と手元の印だけを自前で描き、
// コントローラーの 3D モデルは読み込まない（仕様書 4.5）。
export class WebXrInputRepository implements XrInputRepository {
  readonly #renderer: WebGLRenderer;
  readonly #controllers: readonly Object3D[];
  readonly #listeners: ((ray: Ray) => void)[] = [];

  // parent には、基準空間の原点に置かれたまま動かないものを渡す。
  constructor(renderer: WebGLRenderer, parent: Object3D) {
    this.#renderer = renderer;
    this.#controllers = [0, 1].map((index) => {
      // 繋がっていないあいだは Three.js が visible を false にする。
      const controller = renderer.xr.getController(index);
      controller.add(rayLine(), handMark());
      controller.addEventListener("select", () => {
        const ray = rayOf(controller);
        for (const listener of this.#listeners) listener(ray);
      });
      parent.add(controller);
      return controller;
    });
  }

  rays(): readonly Ray[] {
    return this.#controllers.filter((controller) => controller.visible).map(rayOf);
  }

  onSelect(listener: (ray: Ray) => void): void {
    this.#listeners.push(listener);
  }

  headHeight(): number | undefined {
    const manager = this.#renderer.xr;
    const space = manager.getReferenceSpace();
    if (!manager.isPresenting || !space) return undefined;
    // getFrame は、XR のフレームの外では値を持たない。
    const frame = manager.getFrame() as XRFrame | null;
    try {
      return frame?.getViewerPose(space)?.transform.position.y;
    } catch {
      // 姿勢を出せない状態では例外になるブラウザがある。出るまで待つ。
      return undefined;
    }
  }
}

// コントローラーの位置と向きから光線を作る。向きは、コントローラーの -Z である。
function rayOf(controller: Object3D): Ray {
  controller.updateWorldMatrix(true, false);
  const origin = new Vector3().setFromMatrixPosition(controller.matrixWorld);
  const direction = new Vector3(0, 0, -1).transformDirection(controller.matrixWorld);
  return new Ray(origin, direction);
}

function rayLine(): Line {
  const geometry = new BufferGeometry().setFromPoints([
    new Vector3(0, 0, 0),
    new Vector3(0, 0, -RAY_LENGTH),
  ]);
  return new Line(geometry, new LineBasicMaterial({ color: RAY_COLOR }));
}

function handMark(): Mesh {
  return new Mesh(new SphereGeometry(0.015, 8, 6), new MeshBasicMaterial({ color: RAY_COLOR }));
}
