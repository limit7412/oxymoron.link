// 3D の表示。畳むと、下にある HTML の内容だけが残る。
export interface Display {
  collapse(): void;
}

// 例外を受けて、一覧表示へ落とす（仕様書 4.6）。
//
// 内容は HTML に入っているので、3D の表示を畳めば読める状態に戻る。
// 例外の内容は console に出すだけで、外部へは送らない。
export class ErrorUsecase {
  readonly #display: Display;

  constructor(display: Display) {
    this.#display = display;
  }

  fallBack(error: unknown): void {
    console.error(error);
    this.#display.collapse();
  }
}
