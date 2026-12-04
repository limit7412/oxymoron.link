import type { XrSessionState } from "../xr/models";

// VR への出入りのボタンと、その結果を伝える文言。
//
// ボタンは、端末が対応していると分かるまで出さない（仕様書 2.3）。
export class XrEntry {
  readonly #button: HTMLButtonElement;
  readonly #status: HTMLElement;

  constructor(button: HTMLButtonElement, status: HTMLElement) {
    this.#button = button;
    this.#status = status;
  }

  onClick(listener: () => void): void {
    this.#button.addEventListener("click", listener);
  }

  show(state: XrSessionState): void {
    this.#button.hidden = state === "unsupported";
    this.#button.disabled = state === "starting";
    // 終了のボタンは、PC に繋いだ VR 機器で、PC の画面の側から出るために使う。
    // VR の中から出る操作は、空間の側にある（scene/repository.ts）。
    this.#button.textContent = state === "active" ? "VR を終了" : "VR で入る";
    if (state !== "idle") this.#status.textContent = "";
  }

  // 入れなかったことを伝える（仕様書 4.6）。
  showFailure(): void {
    this.#status.textContent = "VR に入れませんでした。";
  }

  hide(): void {
    this.#button.hidden = true;
    this.#status.textContent = "";
  }
}
