import type { Link, PlaybackStatus, Pointed, PortfolioState } from "../portfolio/models";
import type { PanelView } from "../portfolio/repository";
import { EmbedPlayer } from "./player";

// HTML の表示。PanelView の実装である。
//
// 内容そのものは、ビルドのときに index.html へ埋め込んだ一覧（build/html.ts）にある。
// ここでは、その一覧の表示と 3D の表示の切り替え、空間に重ねて出す名前とパネルの並び、
// 詳細のダイアログ、「あとで開く」の一覧、VR の中から再生した埋め込みのプレイヤーを扱う。
// 位置のヒントは使わない。

// 操作の伝え先。portfolio の usecase がこれにあたる。
export interface PageActions {
  point(pointed: Pointed | undefined): void;
  select(pointed: Pointed | undefined): void;
  clearLater(): void;
  reportPlayback(id: string, status: PlaybackStatus | "ended"): void;
}

// spatial は 3D の表示、list は一覧表示である（仕様書 2.1）。
export type PageMode = "spatial" | "list";

function element<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`index.html に ${selector} が無い`);
  return found;
}

export class PageView implements PanelView {
  readonly #stage: HTMLElement;
  readonly #overlay: HTMLElement;
  readonly #list: HTMLElement;
  readonly #nav: HTMLElement;
  readonly #dialog: HTMLDialogElement;
  readonly #dialogLabel: HTMLElement;
  readonly #dialogTitle: HTMLElement;
  readonly #dialogBody: HTMLElement;
  readonly #later: HTMLElement;
  readonly #laterLinks: HTMLElement;
  readonly #showSpatial: HTMLButtonElement;
  readonly #showList: HTMLButtonElement;
  readonly #player: EmbedPlayer;
  #actions: PageActions | undefined;
  #state: PortfolioState | undefined;
  #immersive = false;
  #spatialAvailable = true;

  // follow は、キーボードでパネルを選んだときに、そのパネルへ視点を向けるために呼ぶ。
  constructor(root: Document, follow: (id: string) => void) {
    this.#stage = element(root, "#stage");
    this.#overlay = element(root, "#overlay");
    this.#list = element(root, "#list");
    this.#nav = element(root, "#panel-nav");
    this.#dialog = element(root, "#detail");
    this.#dialogLabel = element(root, "#detail-label");
    this.#dialogTitle = element(root, "#detail-title");
    this.#dialogBody = element(root, "#detail-body");
    this.#later = element(root, "#later");
    this.#laterLinks = element(root, "#later-links");
    this.#showSpatial = element(root, "#show-spatial");
    this.#showList = element(root, "#show-list");
    this.#player = new EmbedPlayer(element(root, "#player"), (id, status) => {
      this.#actions?.reportPlayback(id, status);
    });

    // 重ねて出す名前は、一覧の見出しから写す。
    element<HTMLElement>(root, "#overlay-name").textContent =
      this.#list.querySelector("h1")?.textContent ?? "";

    // Tab でパネルを順に選び、Enter で詳細を開く（仕様書 2.2）。
    this.#nav.addEventListener("focusin", (event) => {
      const id = panelIdOf(event.target);
      if (id === undefined) return;
      this.#actions?.point({ kind: "panel", id });
      follow(id);
    });
    this.#nav.addEventListener("focusout", () => this.#actions?.point(undefined));
    this.#nav.addEventListener("click", (event) => {
      const id = panelIdOf(event.target);
      if (id !== undefined) this.#actions?.select({ kind: "panel", id });
    });

    // Esc でも閉じる。ダイアログが閉じた理由によらず、close で受ける。
    this.#dialog.addEventListener("close", () => {
      if (this.#state?.opened) this.#actions?.select({ kind: "close" });
    });
    // ダイアログの外側（背景）を押したら閉じる。
    this.#dialog.addEventListener("click", (event) => {
      if (event.target === this.#dialog) this.#dialog.close();
    });
    element<HTMLButtonElement>(root, "#detail-close").addEventListener("click", () => {
      this.#dialog.close();
    });
    element<HTMLButtonElement>(root, "#later-clear").addEventListener("click", () => {
      this.#actions?.clearLater();
    });
  }

  // 操作の伝え先を繋ぐ。usecase は表示先を受け取って作るので、作ったあとで渡す。
  bind(actions: PageActions): void {
    this.#actions = actions;
  }

  // 表示の切り替えの操作を受ける。切り替えそのものは、受け取った側が setMode で行う。
  onModeRequest(listener: (mode: PageMode) => void): void {
    this.#showSpatial.addEventListener("click", () => listener("spatial"));
    this.#showList.addEventListener("click", () => listener("list"));
  }

  setMode(mode: PageMode): void {
    const spatial = mode === "spatial" && this.#spatialAvailable;
    this.#stage.hidden = !spatial;
    this.#overlay.hidden = !spatial;
    // 一覧を隠すときは、埋め込みのプレイヤーを読み込み直して再生を止める。
    // 隠しただけでは、音が鳴り続けるためである。
    if (spatial && !this.#list.hidden) {
      for (const player of this.#list.querySelectorAll("iframe")) {
        player.setAttribute("src", player.getAttribute("src") ?? "");
      }
    }
    this.#list.hidden = spatial;
    this.#showSpatial.hidden = !this.#spatialAvailable;
    if (!spatial && this.#dialog.open) this.#dialog.close();
  }

  // 3D の表示をやめ、一覧表示だけにする。起動の途中の例外などで使う（仕様書 4.6）。
  disableSpatial(): void {
    this.#spatialAvailable = false;
    this.setMode("list");
  }

  // VR に入っているかどうかを伝える。VR のあいだは、詳細を空間の側が出す。
  setImmersive(immersive: boolean): void {
    this.#immersive = immersive;
    if (immersive && this.#dialog.open) this.#dialog.close();
  }

  update(state: PortfolioState): void {
    const previous = this.#state;
    this.#state = state;
    if (previous?.panels !== state.panels) this.#renderNav(state);

    const pointedId = state.pointed?.kind === "panel" ? state.pointed.id : undefined;
    for (const button of this.#nav.querySelectorAll<HTMLElement>("button")) {
      button.classList.toggle("is-pointed", button.dataset.panel === pointedId);
    }
    this.#stage.classList.toggle("is-pointing", pointedId !== undefined);

    if (previous?.opened !== state.opened) this.#renderDialog(state);
    if (previous?.later !== state.later) this.#renderLater(state.later);
    if (previous?.playback !== state.playback) this.#renderPlayer(state);
  }

  // 再生を頼まれたらプレイヤーを置き、止められたら捨てる。
  // 進み具合だけが変わったときは、置いてあるプレイヤーをそのままにする。
  #renderPlayer(state: PortfolioState): void {
    const playback = state.playback;
    if (!playback) this.#player.stop();
    else if (playback.status === "requested") this.#player.play(playback);
  }

  #renderNav(state: PortfolioState): void {
    this.#nav.replaceChildren(
      ...state.panels.map((panel) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.panel = panel.id;
        button.textContent = panel.title;
        return button;
      }),
    );
  }

  // 詳細の中身は、一覧の該当する節から写す。同じ内容を 2 か所で組み立てないためである。
  #renderDialog(state: PortfolioState): void {
    const opened = state.opened;
    if (!opened || this.#immersive) {
      if (this.#dialog.open) this.#dialog.close();
      // 中身を捨てる。埋め込みのプレイヤーが、閉じたあとも再生を続けないようにするためである。
      this.#dialogBody.replaceChildren();
      return;
    }
    const detail = this.#list.querySelector(
      `[data-panel="${CSS.escape(opened.id)}"] .panel-detail`,
    );
    this.#dialogLabel.textContent = opened.label;
    this.#dialogTitle.textContent = opened.title;
    this.#dialogBody.replaceChildren(...(detail ? [detail.cloneNode(true)] : []));
    if (!this.#dialog.open) this.#dialog.showModal();
    this.#dialogBody.scrollTop = 0;
  }

  // VR の中で積んだリンクを、出たあとに開けるよう並べる（仕様書 2.3）。
  #renderLater(later: readonly Link[]): void {
    this.#later.hidden = later.length === 0;
    this.#laterLinks.replaceChildren(
      ...later.map((link) => {
        const anchor = document.createElement("a");
        anchor.href = link.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = link.label;
        const item = document.createElement("li");
        item.append(anchor);
        return item;
      }),
    );
  }
}

function panelIdOf(target: EventTarget | null): string | undefined {
  if (!(target instanceof HTMLElement)) return undefined;
  return target.closest<HTMLElement>("button[data-panel]")?.dataset.panel;
}
