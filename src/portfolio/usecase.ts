import type {
  Embed,
  Link,
  Panel,
  Playback,
  PlaybackStatus,
  Pointed,
  PortfolioState,
} from "./models";
import { samePointed } from "./models";
import { buildPanels } from "./panels";
import type { PanelView, ProfileRepository } from "./repository";

// パネルの並びと、選択、「あとで開く」の状態を持つ。
//
// 入力は point と select の 2 つで、通常表示のポインター、キーボード、VR のコントローラーが
// 同じものを呼ぶ（仕様書 4.5）。状態が変わるたびに、すべての表示先へ状態の全体を渡す。
export class PortfolioUsecase {
  readonly #profiles: ProfileRepository;
  readonly #views: readonly PanelView[];
  #panels: readonly Panel[] = [];
  #pointed: Pointed | undefined;
  #opened: Panel | undefined;
  #page = 0;
  #later: readonly Link[] = [];
  #playback: Playback | undefined;

  constructor(profiles: ProfileRepository, views: readonly PanelView[]) {
    this.#profiles = profiles;
    this.#views = views;
  }

  get state(): PortfolioState {
    return {
      panels: this.#panels,
      pointed: this.#pointed,
      opened: this.#opened,
      page: this.#page,
      later: this.#later,
      playback: this.#playback,
    };
  }

  // 内容を読み込み、パネルを並べる。
  async load(): Promise<void> {
    this.#panels = buildPanels(await this.#profiles.load());
    this.#publish();
  }

  // 指しているものが変わったことを伝える。何も指していなければ undefined を渡す。
  point(pointed: Pointed | undefined): void {
    if (samePointed(this.#pointed, pointed)) return;
    this.#pointed = pointed;
    this.#publish();
  }

  // 選んだことを伝える。何も無い方向で選んだ場合は undefined を渡す。
  select(pointed: Pointed | undefined): void {
    switch (pointed?.kind) {
      case "panel":
        this.#open(pointed.id);
        break;
      case "link":
        this.#toggleLater(pointed.link);
        break;
      case "scroll":
        this.#scroll(pointed.delta);
        break;
      case "play":
        this.#togglePlayback(pointed.embed);
        break;
      case "detail":
      case "exit":
        // 詳細の、操作の無い部分では何もしない。VR の終了は xr のコンテキストが受ける。
        break;
      default:
        // 「閉じる」と、何も無い方向での選択は、どちらも詳細を閉じる（仕様書 2.3）。
        this.#close();
    }
  }

  // 「あとで開く」を空にする。
  clearLater(): void {
    if (this.#later.length === 0) return;
    this.#later = [];
    this.#publish();
  }

  // 再生を止める。VR を出たときと、プレイヤーの側で止めたときに呼ぶ。
  stopPlayback(): void {
    if (!this.#playback) return;
    this.#playback = undefined;
    this.#publish();
  }

  // プレイヤーからの知らせを反映する。id は知らせてきた動画の ID である。
  // 止めたあとや、別の動画へ替えたあとに届いた古い知らせは捨てる。
  // ended は最後まで再生し終えたことを表し、再生を頼んでいない状態へ戻す。
  reportPlayback(id: string, status: PlaybackStatus | "ended"): void {
    const playback = this.#playback;
    if (!playback || playback.embed.id !== id) return;
    if (status === "ended") {
      this.stopPlayback();
      return;
    }
    if (playback.status === status) return;
    this.#playback = { embed: playback.embed, status };
    this.#publish();
  }

  // 再生している埋め込みを選んだら止める。再生できなかった埋め込みを選んだら、頼み直す。
  #togglePlayback(embed: Embed): void {
    const current = this.#playback;
    const stop = current?.embed.id === embed.id && current.status !== "failed";
    this.#playback = stop ? undefined : { embed, status: "requested" };
    this.#publish();
  }

  #open(id: string): void {
    const panel = this.#panels.find((candidate) => candidate.id === id);
    if (!panel || panel === this.#opened) return;
    this.#opened = panel;
    this.#page = 0;
    this.#publish();
  }

  #close(): void {
    if (!this.#opened) return;
    this.#opened = undefined;
    this.#page = 0;
    this.#publish();
  }

  // すでに積んであるリンクを選んだら、積むのを取り消す。
  #toggleLater(link: Link): void {
    const queued = this.#later.some((candidate) => candidate.url === link.url);
    this.#later = queued
      ? this.#later.filter((candidate) => candidate.url !== link.url)
      : [...this.#later, link];
    this.#publish();
  }

  // 末尾のページは表示先しか知らない。表示先は、進めないページへの操作を出さない。
  #scroll(delta: number): void {
    const page = Math.max(0, this.#page + delta);
    if (!this.#opened || page === this.#page) return;
    this.#page = page;
    this.#publish();
  }

  #publish(): void {
    const state = this.state;
    for (const view of this.#views) view.update(state);
  }
}
