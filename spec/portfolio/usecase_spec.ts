import { describe, expect, it } from "vitest";
import type { Embed, Link, PortfolioState, Profile } from "../../src/portfolio/models";
import type { PanelView, ProfileRepository } from "../../src/portfolio/repository";
import { PortfolioUsecase } from "../../src/portfolio/usecase";
import { PROFILE } from "./fixture";

class FakeProfiles implements ProfileRepository {
  async load(): Promise<Profile> {
    return PROFILE;
  }
}

class FakeView implements PanelView {
  readonly states: PortfolioState[] = [];

  update(state: PortfolioState): void {
    this.states.push(state);
  }

  get last(): PortfolioState | undefined {
    return this.states[this.states.length - 1];
  }
}

const LINK_A: Link = { label: "a", url: "https://example.com/a" };
const LINK_B: Link = { label: "b", url: "https://example.com/b" };

const EMBED_A: Embed = { kind: "youtube", id: "aaaaaaaaaaa", title: "a" };
const EMBED_B: Embed = { kind: "youtube", id: "bbbbbbbbbbb", title: "b" };

async function setup() {
  const views = [new FakeView(), new FakeView()];
  const portfolio = new PortfolioUsecase(new FakeProfiles(), views);
  await portfolio.load();
  return { portfolio, view: views[0] as FakeView, other: views[1] as FakeView };
}

describe("PortfolioUsecase の読み込み", () => {
  it("読み込むと、すべての表示先へパネルの並びを渡す", async () => {
    const { view, other } = await setup();
    expect(view.last?.panels.map((panel) => panel.id)).toContain("about");
    expect(other.last?.panels).toBe(view.last?.panels);
  });
});

describe("PortfolioUsecase の選択", () => {
  it("パネルを指すと、指しているものが変わる", async () => {
    const { portfolio, view } = await setup();
    portfolio.point({ kind: "panel", id: "skills" });
    expect(view.last?.pointed).toEqual({ kind: "panel", id: "skills" });
  });

  it("同じものを指し続けても、表示先へは渡し直さない", async () => {
    const { portfolio, view } = await setup();
    portfolio.point({ kind: "panel", id: "skills" });
    const count = view.states.length;
    portfolio.point({ kind: "panel", id: "skills" });
    expect(view.states).toHaveLength(count);
  });

  it("パネルを選ぶと詳細が開く", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "career" });
    expect(view.last?.opened?.id).toBe("career");
    expect(view.last?.page).toBe(0);
  });

  it("開いているあいだに別のパネルを選ぶと、そちらへ切り替わり、ページは先頭に戻る", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "career" });
    portfolio.select({ kind: "scroll", delta: 1 });
    portfolio.select({ kind: "panel", id: "skills" });
    expect(view.last?.opened?.id).toBe("skills");
    expect(view.last?.page).toBe(0);
  });

  it("存在しないパネルを選んでも何も起きない", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "nothing" });
    expect(view.last?.opened).toBeUndefined();
  });

  it("「閉じる」を選ぶと詳細が閉じる", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "career" });
    portfolio.select({ kind: "close" });
    expect(view.last?.opened).toBeUndefined();
  });

  it("何も無い方向で選ぶと詳細が閉じる", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "career" });
    portfolio.select(undefined);
    expect(view.last?.opened).toBeUndefined();
  });

  it("詳細の、操作の無い部分を選んでも閉じない", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "career" });
    portfolio.select({ kind: "detail" });
    expect(view.last?.opened?.id).toBe("career");
  });

  it("ページ送りは 0 より前へは戻らない", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "career" });
    portfolio.select({ kind: "scroll", delta: 1 });
    expect(view.last?.page).toBe(1);
    portfolio.select({ kind: "scroll", delta: -1 });
    portfolio.select({ kind: "scroll", delta: -1 });
    expect(view.last?.page).toBe(0);
  });
});

describe("PortfolioUsecase の「あとで開く」", () => {
  it("リンクを選ぶと、選んだ順に積まれる", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "link", link: LINK_A });
    portfolio.select({ kind: "link", link: LINK_B });
    expect(view.last?.later).toEqual([LINK_A, LINK_B]);
  });

  it("積んであるリンクをもう一度選ぶと、取り消される", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "link", link: LINK_A });
    portfolio.select({ kind: "link", link: LINK_B });
    portfolio.select({ kind: "link", link: LINK_A });
    expect(view.last?.later).toEqual([LINK_B]);
  });

  it("リンクを選んでも、詳細は開いたままである", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "career" });
    portfolio.select({ kind: "link", link: LINK_A });
    expect(view.last?.opened?.id).toBe("career");
  });

  it("詳細を閉じても、積んだリンクは残る", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "link", link: LINK_A });
    portfolio.select({ kind: "panel", id: "career" });
    portfolio.select({ kind: "close" });
    expect(view.last?.later).toEqual([LINK_A]);
  });

  it("消すと空になる", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "link", link: LINK_A });
    portfolio.clearLater();
    expect(view.last?.later).toEqual([]);
  });
});

describe("PortfolioUsecase の再生", () => {
  it("埋め込みを選ぶと再生を頼み、もう一度選ぶと止める", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "play", embed: EMBED_A });
    expect(view.last?.playback).toEqual({ embed: EMBED_A, status: "requested" });
    portfolio.select({ kind: "play", embed: EMBED_A });
    expect(view.last?.playback).toBeUndefined();
  });

  it("再生しているあいだに別の埋め込みを選ぶと、そちらへ替わる", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "play", embed: EMBED_A });
    portfolio.reportPlayback(EMBED_A.id, "playing");
    portfolio.select({ kind: "play", embed: EMBED_B });
    expect(view.last?.playback).toEqual({ embed: EMBED_B, status: "requested" });
  });

  it("埋め込みを選んでも詳細は開いたままで、詳細を閉じても再生は続く", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "panel", id: "about" });
    portfolio.select({ kind: "play", embed: EMBED_A });
    expect(view.last?.opened?.id).toBe("about");
    portfolio.select({ kind: "close" });
    expect(view.last?.playback?.embed).toBe(EMBED_A);
  });

  it("プレイヤーからの知らせで、進み具合が変わる", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "play", embed: EMBED_A });
    portfolio.reportPlayback(EMBED_A.id, "playing");
    expect(view.last?.playback?.status).toBe("playing");
    const count = view.states.length;
    portfolio.reportPlayback(EMBED_A.id, "playing");
    expect(view.states.length).toBe(count);
    portfolio.reportPlayback(EMBED_A.id, "ended");
    expect(view.last?.playback).toBeUndefined();
  });

  it("再生できなかった埋め込みをもう一度選ぶと、頼み直す", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "play", embed: EMBED_A });
    portfolio.reportPlayback(EMBED_A.id, "failed");
    expect(view.last?.playback?.status).toBe("failed");
    portfolio.select({ kind: "play", embed: EMBED_A });
    expect(view.last?.playback).toEqual({ embed: EMBED_A, status: "requested" });
  });

  it("再生していない動画についての知らせは捨てる", async () => {
    const { portfolio, view } = await setup();
    portfolio.reportPlayback(EMBED_A.id, "playing");
    expect(view.last?.playback).toBeUndefined();
    portfolio.select({ kind: "play", embed: EMBED_B });
    portfolio.reportPlayback(EMBED_A.id, "failed");
    expect(view.last?.playback).toEqual({ embed: EMBED_B, status: "requested" });
  });

  it("止めると、再生を頼んでいない状態へ戻る", async () => {
    const { portfolio, view } = await setup();
    portfolio.select({ kind: "play", embed: EMBED_A });
    portfolio.stopPlayback();
    expect(view.last?.playback).toBeUndefined();
  });
});
