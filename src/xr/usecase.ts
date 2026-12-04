import type { Ray } from "three";
import type { Pointed } from "../portfolio/models";
import type { RayTarget } from "../scene/models";
import type { ReferenceSpaceKind, XrSessionState } from "./models";
import type { XrInputRepository, XrSessionRepository } from "./repository";

// 光線が指したもの、選んだものの伝え先。portfolio の usecase がこれにあたる。
export interface XrSelection {
  point(pointed: Pointed | undefined): void;
  select(pointed: Pointed | undefined): void;
}

// 状態が変わったことを受け取る側。
export interface XrListener {
  // 状態が変わるたびに呼ばれる。kind は、active になったときだけ渡される。
  onStateChange(state: XrSessionState, kind?: ReferenceSpaceKind): void;
  // VR に入ったあと、頭の高さが分かった時点で 1 回だけ呼ばれる。
  onHeadHeight(height: number): void;
}

// VR セッションの出入りと、コントローラーの光線による選択。
export class XrUsecase {
  readonly #sessions: XrSessionRepository;
  readonly #input: XrInputRepository;
  readonly #target: RayTarget;
  readonly #selection: XrSelection;
  readonly #listener: XrListener;
  #state: XrSessionState = "unsupported";
  #headKnown = false;

  constructor(
    sessions: XrSessionRepository,
    input: XrInputRepository,
    target: RayTarget,
    selection: XrSelection,
    listener: XrListener,
  ) {
    this.#sessions = sessions;
    this.#input = input;
    this.#target = target;
    this.#selection = selection;
    this.#listener = listener;
    this.#input.onSelect((ray) => this.#select(ray));
  }

  get state(): XrSessionState {
    return this.#state;
  }

  // 端末の対応を調べる。対応していれば idle になる。
  // 対応の有無があとで変わったら、調べ直す。PC に繋ぐ VR 機器では、ページを開いたあとで
  // ランタイムを起動したり機器を繋いだりすることがある。
  async prepare(): Promise<void> {
    this.#sessions.onAvailabilityChange(() => {
      // 入れるかどうかはボタンの出し方にしか使わないので、調べられなかったら今の状態を保つ。
      this.#refresh().catch((error: unknown) => console.error(error));
    });
    await this.#refresh();
  }

  // 対応を調べ、入っていないあいだの状態（unsupported か idle）へ反映する。
  // 開始の途中と VR の中では、セッションの側の結果に任せて何もしない。
  async #refresh(): Promise<void> {
    const supported = await this.#sessions.supported();
    if (supported && this.#state === "unsupported") this.#change("idle");
    if (!supported && this.#state === "idle") this.#change("unsupported");
  }

  // VR に入る。idle 以外では何もしない。
  // 開始に失敗したら idle へ戻し、例外をそのまま投げる。伝え方は呼び出す側が決める。
  async enter(): Promise<void> {
    if (this.#state !== "idle") return;
    this.#change("starting");
    try {
      const kind = await this.#sessions.start(() => this.#ended());
      this.#headKnown = false;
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

  // 1 フレームごとに呼ぶ。光線が指しているものを伝える。
  // 2 本の光線がどちらも何かを指していれば、先に見つかったほうを伝える。
  update(): void {
    if (this.#state !== "active") return;
    if (!this.#headKnown) {
      const height = this.#input.headHeight();
      if (height !== undefined) {
        this.#headKnown = true;
        this.#listener.onHeadHeight(height);
      }
    }
    let pointed: Pointed | undefined;
    for (const ray of this.#input.rays()) {
      pointed = this.#target.pick(ray);
      if (pointed) break;
    }
    this.#selection.point(pointed);
  }

  #select(ray: Ray): void {
    if (this.#state !== "active") return;
    const pointed = this.#target.pick(ray);
    if (pointed?.kind === "exit") {
      // 失敗しても、端末の側の操作で VR を出られる。内容は console に残す。
      this.exit().catch((error: unknown) => console.error(error));
      return;
    }
    this.#selection.select(pointed);
  }

  #ended(): void {
    // 開始の途中でセッションが終わった場合は、start が失敗して enter が idle へ戻す。
    if (this.#state !== "active") return;
    this.#selection.point(undefined);
    // 詳細を開いたまま出た場合に、通常表示へ持ち越さない。
    this.#selection.select({ kind: "close" });
    this.#change("idle");
  }

  #change(state: XrSessionState, kind?: ReferenceSpaceKind): void {
    this.#state = state;
    this.#listener.onStateChange(state, kind);
  }
}
