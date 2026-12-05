import type { Playback, PlaybackStatus } from "../portfolio/models";
import { EMBED_ALLOW, YOUTUBE_ORIGIN, youtubeEmbedUrl } from "../portfolio/panels";

// VR の中から再生した埋め込みのプレイヤー。
//
// YouTube のプレイヤーは別の配信元の iframe なので、WebGL へは描けない。再生を頼まれたら
// ページの隅に iframe を置き、そこで鳴らす。VR のあいだもページは動いているので、音は聞こえる。
// 映像は、PC に繋いだ VR 機器であれば PC の画面に出る。
//
// 再生の進み具合は、プレイヤーが postMessage で知らせてくる。これは YouTube の IFrame Player API が
// 内部で使っているやり取りで、API のスクリプトを読み込まずに、同じ形の電文を直接やり取りしている。
// スクリプトを読み込まないのは、外部のスクリプトを応答ヘッダーで許さずに済ませるためである。
// 知らせが届かなくても再生そのものは始まり、進み具合が「読み込み中」のままになるだけである。

// プレイヤーが知らせてくる状態の番号。
const STATE_ENDED = 0;
const STATE_PLAYING = 1;

// 知らせを受け取りたいと伝える電文を、返事があるまで送り直す間隔（ミリ秒）と回数。
// iframe の load の時点では、プレイヤーの側がまだ受け取れないことがある。
const HANDSHAKE_INTERVAL = 250;
const HANDSHAKE_LIMIT = 40;

type Report = (id: string, status: PlaybackStatus | "ended") => void;

export class EmbedPlayer {
  readonly #container: HTMLElement;
  readonly #report: Report;
  #frame: HTMLIFrameElement | undefined;
  #id: string | undefined;
  #timer: number | undefined;
  #answered = false;

  // container は、プレイヤーを置く要素である。再生を頼まれていないあいだは隠しておく。
  constructor(container: HTMLElement, report: Report) {
    this.#container = container;
    this.#report = report;
    window.addEventListener("message", (event) => this.#receive(event));
  }

  // 再生を始める。すでに置いてあるプレイヤーは捨てて、読み込み直す。
  play(playback: Playback): void {
    this.stop();
    const { embed } = playback;
    const frame = document.createElement("iframe");
    // autoplay=1 で、読み込みが済みしだい再生を始めさせる。enablejsapi=1 と origin は、
    // 進み具合の知らせをこのページへ送らせるために付ける。
    const url = new URL(youtubeEmbedUrl(embed.id));
    url.searchParams.set("autoplay", "1");
    url.searchParams.set("enablejsapi", "1");
    url.searchParams.set("origin", window.location.origin);
    frame.src = url.href;
    frame.title = embed.title;
    frame.allow = EMBED_ALLOW;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allowFullscreen = true;
    frame.addEventListener("load", () => this.#handshake(frame));
    this.#frame = frame;
    this.#id = embed.id;
    this.#answered = false;
    this.#container.replaceChildren(frame);
    this.#container.hidden = false;
  }

  // 再生を止める。プレイヤーごと捨てるので、YouTube との通信も止まる。
  stop(): void {
    window.clearInterval(this.#timer);
    this.#timer = undefined;
    this.#frame = undefined;
    this.#id = undefined;
    this.#container.hidden = true;
    this.#container.replaceChildren();
  }

  #handshake(frame: HTMLIFrameElement): void {
    let count = 0;
    const listen = () => {
      count += 1;
      if (this.#frame !== frame || this.#answered || count > HANDSHAKE_LIMIT) {
        window.clearInterval(this.#timer);
        return;
      }
      this.#send({ event: "listening" });
    };
    window.clearInterval(this.#timer);
    this.#timer = window.setInterval(listen, HANDSHAKE_INTERVAL);
    listen();
  }

  #send(message: Record<string, unknown>): void {
    this.#frame?.contentWindow?.postMessage(
      JSON.stringify({ ...message, id: 1, channel: "widget" }),
      YOUTUBE_ORIGIN,
    );
  }

  #command(func: string, ...args: unknown[]): void {
    this.#send({ event: "command", func, args });
  }

  #receive(event: MessageEvent): void {
    const id = this.#id;
    if (id === undefined || event.origin !== YOUTUBE_ORIGIN) return;
    if (event.source !== this.#frame?.contentWindow) return;
    const message = parse(event.data);
    if (!message) return;

    if (!this.#answered) {
      this.#answered = true;
      // 状態の変化と失敗を知らせるよう頼む。
      this.#command("addEventListener", "onStateChange");
      this.#command("addEventListener", "onError");
    }
    const info = message.info;
    switch (message.event) {
      case "onReady":
        // autoplay の指定だけでは始まらない場合に備えて、再生も頼む。
        this.#command("playVideo");
        break;
      case "onError":
        this.#report(id, "failed");
        break;
      case "onStateChange":
        this.#reportState(id, info);
        break;
      case "initialDelivery":
      case "infoDelivery":
        if (typeof info === "object" && info !== null && "playerState" in info) {
          this.#reportState(id, info.playerState);
        }
        break;
    }
  }

  #reportState(id: string, state: unknown): void {
    if (state === STATE_PLAYING) this.#report(id, "playing");
    if (state === STATE_ENDED) this.#report(id, "ended");
  }
}

// プレイヤーからの電文を読む。JSON の文字列で届く。読めないものは捨てる。
function parse(data: unknown): { event?: unknown; info?: unknown } | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const parsed: unknown = JSON.parse(data);
    return typeof parsed === "object" && parsed !== null ? parsed : undefined;
  } catch {
    return undefined;
  }
}
