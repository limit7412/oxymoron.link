// 取得元にも表示先にも依存しない、中立の形（仕様書 4.4）。
//
// Profile は README から読み取った内容を、Panel は 1 枚のパネルに出す内容を表す。
// このファイルは Three.js にも DOM にも依存しない。

// リンク。url は http: か https: のものだけが入る（仕様書 3.5）。
export interface Link {
  readonly label: string;
  readonly url: string;
}

// 文の一部。url があれば、その部分がリンクである。
export interface Span {
  readonly text: string;
  readonly url?: string;
}

// リンクを含みうる 1 つの文。
export type RichText = readonly Span[];

// 階層つきの項目。README の入れ子の箇条書きにあたる。
export interface Entry {
  readonly text: RichText;
  readonly children: readonly Entry[];
}

export type WorkStatus = "active" | "stopped";

// 作品 1 件。リンクの無い作品は url を持たない。
export interface Work {
  readonly name: string;
  readonly url?: string;
  readonly status: WorkStatus;
  readonly description?: RichText;
  readonly stack: readonly RichText[];
}

export interface WorkCategory {
  readonly name: string;
  readonly works: readonly Work[];
}

// 記事の掲載先と、そこにある記事。
export interface ArticleSource {
  readonly name: string;
  readonly articles: readonly Link[];
}

export interface Account {
  readonly name: string;
  readonly url: string;
}

export interface SkillGroup {
  readonly name: string;
  readonly items: readonly Entry[];
}

export interface Project {
  readonly period: string;
  readonly name: string;
  readonly body: readonly Entry[];
}

export interface Company {
  readonly period: string;
  readonly name: string;
  readonly projects: readonly Project[];
}

// YouTube にある楽曲 1 件。README には無く、このサイトが独自に持つ（build/site.ts）。
export interface Track {
  readonly title: string;
  // 投稿したチャンネルの名前。
  readonly channel: string;
  // 動画の ID。視聴ページの URL の v= に続く 11 文字である。
  readonly youtubeId: string;
}

export interface Profile {
  readonly name: string;
  readonly accounts: readonly Account[];
  readonly skills: readonly SkillGroup[];
  readonly career: readonly Company[];
  readonly categories: readonly WorkCategory[];
  readonly articles: readonly ArticleSource[];
  readonly tracks: readonly Track[];
}

export type PanelKind = "about" | "skills" | "career" | "works" | "articles" | "music";

// パネルの面に出す 1 行。
//
// - head:  区切りの見出し
// - body:  本文
// - muted: 補足。運用を止めた作品と、残りの件数に使う
//
// note は行の右端に小さく添える語である。wrap が真の行は、幅に収まらなければ折り返す。
// 偽の行は 1 行に収め、あふれた分を省略する。
export interface FaceLine {
  readonly text: string;
  readonly tone: "head" | "body" | "muted";
  readonly note?: string;
  readonly wrap?: boolean;
}

// 詳細に出す 1 項目。見出しか、階層つきの本文のどちらかである。
export type DetailRow =
  | {
      readonly kind: "heading";
      readonly level: 1 | 2;
      readonly text: RichText;
      readonly note?: string;
      readonly stopped?: boolean;
    }
  | { readonly kind: "item"; readonly depth: number; readonly text: RichText };

// 外部のプレイヤーの埋め込み。いまは YouTube の動画だけがある。
//
// プレイヤーを描けるのは HTML だけなので、映像が出るのは一覧表示、通常表示の詳細、
// ページの隅のプレイヤーに限られる。VR の詳細パネルには「再生」の操作だけを出し、
// ページの隅のプレイヤーで鳴らす。同じ動画へのリンクは detail にも入れておく。
export interface Embed {
  readonly kind: "youtube";
  readonly id: string;
  readonly title: string;
}

// 表示ヒント。扱える表示先だけが使う（仕様書 4.4）。
//
// slot は並びの中での位置で、0 が正面、負が利用者から見て左、正が右である。
export interface PanelHint {
  readonly slot: number;
  readonly emphasis: "primary" | "normal";
}

// 1 枚のパネル。hint 以外がコアで、どの表示先も必ず反映する。
// 運用状態は、面の行の tone と、詳細の見出しの stopped に入る。
export interface Panel {
  readonly id: string;
  readonly kind: PanelKind;
  // 種類を表す短い語（「作品」など）。
  readonly label: string;
  readonly title: string;
  readonly face: readonly FaceLine[];
  readonly detail: readonly DetailRow[];
  readonly links: readonly Link[];
  readonly embeds: readonly Embed[];
  readonly hint: PanelHint;
}

// 利用者が指しているもの、選んだもの。
//
// 通常表示のポインターも VR のコントローラーも、当たったものをこの形で伝える。
// - panel:  パネル
// - detail: 詳細パネルの、操作の無い部分
// - close:  詳細パネルの「閉じる」
// - link:   詳細パネルのリンク
// - scroll: 詳細パネルのページ送り。delta は進めるページ数で、負なら戻る
// - play:   詳細パネルの「再生」と「停止」。再生している埋め込みを選ぶと止まる
// - exit:   「VR を終了」
export type Pointed =
  | { readonly kind: "panel"; readonly id: string }
  | { readonly kind: "detail" }
  | { readonly kind: "close" }
  | { readonly kind: "link"; readonly link: Link }
  | { readonly kind: "scroll"; readonly delta: number }
  | { readonly kind: "play"; readonly embed: Embed }
  | { readonly kind: "exit" };

// 埋め込みの再生の進み具合。
//
// - requested: 再生を頼んだが、プレイヤーからまだ知らせが無い
// - playing:   プレイヤーが再生を始めたと知らせてきた
// - failed:    プレイヤーが再生できないと知らせてきた
export type PlaybackStatus = "requested" | "playing" | "failed";

// 再生を頼んである埋め込み。同時に鳴らすのは 1 つだけである。
export interface Playback {
  readonly embed: Embed;
  readonly status: PlaybackStatus;
}

// 表示先へ渡す状態の全体。
export interface PortfolioState {
  readonly panels: readonly Panel[];
  readonly pointed: Pointed | undefined;
  // 詳細を開いているパネル。開いていなければ undefined。
  readonly opened: Panel | undefined;
  // 詳細の何ページ目を見ているか。0 から数える。
  readonly page: number;
  // 「あとで開く」に積んだリンク（仕様書 2.3）。
  readonly later: readonly Link[];
  // VR の中から再生を頼んだ埋め込み。頼んでいなければ undefined。
  readonly playback: Playback | undefined;
}

// RichText から、リンクの情報を落とした文字列を作る。
export function plain(text: RichText): string {
  return text.map((span) => span.text).join("");
}

// 2 つの Pointed が同じものを指しているかを返す。
export function samePointed(a: Pointed | undefined, b: Pointed | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (a.kind === "panel" && b.kind === "panel") return a.id === b.id;
  if (a.kind === "link" && b.kind === "link") return a.link.url === b.link.url;
  if (a.kind === "scroll" && b.kind === "scroll") return a.delta === b.delta;
  if (a.kind === "play" && b.kind === "play") return a.embed.id === b.embed.id;
  return a.kind === b.kind;
}
