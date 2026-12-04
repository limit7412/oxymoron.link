import { describe, expect, it } from "vitest";
import type { Link, PortfolioState, Profile } from "../../src/portfolio/models";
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
