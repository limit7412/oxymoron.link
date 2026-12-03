import type { Ray } from "three";
import type { RayTarget } from "../scene/models";
import type { ReferenceSpaceKind, XrSessionState } from "./models";
import type { XrInputRepository, XrSessionRepository } from "./repository";

// 状態が変わったことを受け取る側。
export interface XrListener {
  // 状態が変わるたびに呼ばれる。kind は、active になったときだけ渡される。
  onStateChange(state: XrSessionState, kind?: ReferenceSpaceKind): void;
}

// VR セッションの出入りと、コントローラーの光線による選択。
export class XrUsecase {
  readonly #sessions: XrSessionRepository;
  readonly #input: XrInputRepository;
  readonly #target: RayTarget;
  readonly #listener: XrListener;
  #state: XrSessionState = "unsupported";

  constructor(
    sessions: XrSessionRepository,
    input: XrInputRepository,
    target: RayTarget,
    listener: XrListener,
  ) {
    this.#sessions = sessions;
    this.#input = input;
    this.#target = target;
    this.#listener = listener;
    this.#input.onSelect((ray) => this.#select(ray));
  }

  get state(): XrSessionState {
    return this.#state;
  }

  // 端末の対応を調べる。対応していれば idle になる。
  async prepare(): Promise<void> {
    if (await this.#sessions.supported()) this.#change("idle");
  }

  // VR に入る。idle 以外では何もしない。
  // 開始に失敗したら idle へ戻し、例外をそのまま投げる。伝え方は呼び出す側が決める。
  async enter(): Promise<void> {
    if (this.#state !== "idle") return;
    this.#change("starting");
    try {
      const kind = await this.#sessions.start(() => this.#ended());
      this.#change("active", kind);
    } catch (error) {
      this.#change("idle");
      throw error;
    }
  }

  // VR を出る。状態は、セッションが実際に終わった時点で idle に戻る。
  async exit(): Promise<void> {
    if (this.#state !== "active") return;
    await this.#sessions.end();
  }

  // 1 フレームごとに呼ぶ。どれかの光線が当たっていれば、対象を強調する。
  update(): void {
    if (this.#state !== "active") return;
    this.#target.setHovered(this.#input.rays().some((ray) => this.#target.hit(ray)));
  }

  #select(ray: Ray): void {
    if (this.#state !== "active") return;
    if (this.#target.hit(ray)) this.#target.toggleSelected();
  }

  #ended(): void {
    // 開始の途中でセッションが終わった場合は、start が失敗して enter が idle へ戻す。
    if (this.#state !== "active") return;
    this.#target.setHovered(false);
    this.#change("idle");
  }

  #change(state: XrSessionState, kind?: ReferenceSpaceKind): void {
    this.#state = state;
    this.#listener.onStateChange(state, kind);
  }
}
