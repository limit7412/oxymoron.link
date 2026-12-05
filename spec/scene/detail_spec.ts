import { describe, expect, it } from "vitest";
import type { DetailRow, Embed, Link, Panel } from "../../src/portfolio/models";
import {
  DETAIL_HEIGHT,
  DETAIL_WIDTH,
  flowDetail,
  LINES_PER_PAGE,
  layoutDetail,
  paginate,
  pointedAt,
  type Region,
} from "../../src/scene/detail";
import type { Measure } from "../../src/scene/panel_texture";
import { circuitBoard } from "../../src/scene/theme";

// どの字も 20 画素として測る。
const measure: Measure = (text) => [...text].length * 20;

const LINK_A: Link = { label: "alpha", url: "https://example.com/alpha" };
const LINK_B: Link = { label: "beta", url: "https://example.com/beta" };

const EMBED: Embed = { kind: "youtube", id: "abcDEF_-123", title: "song" };

function panel(detail: DetailRow[], links: Link[] = [], embeds: Embed[] = []): Panel {
  return {
    id: "works-1",
    kind: "works",
    label: "作品",
    title: "Bots",
    face: [],
    detail,
    links,
    embeds,
    hint: { slot: 1, emphasis: "normal" },
  };
}

function items(count: number): DetailRow[] {
  return Array.from({ length: count }, (_, index) => ({
    kind: "item" as const,
    depth: 0,
    text: [{ text: `item ${index + 1}` }],
  }));
}

function center(region: Region): [number, number] {
  return [
    (region.x + region.width / 2) / DETAIL_WIDTH,
    1 - (region.y + region.height / 2) / DETAIL_HEIGHT,
  ];
}

describe("flowDetail の埋め込み", () => {
  const music = panel([{ kind: "item", depth: 0, text: [{ text: "channel" }] }], [], [EMBED]);

  it("埋め込みは、本文より前に「再生」の行として並べる", () => {
    const lines = flowDetail(music, [], undefined, circuitBoard, measure);
    expect(lines).toEqual([
      { text: "▶ 再生　song", style: "item", indent: 0, play: EMBED },
      { text: "", style: "space", indent: 0 },
      { text: "・channel", style: "item", indent: 0 },
    ]);
  });

  it("再生を頼んであるあいだは「停止」になり、進み具合を添える", () => {
    const line = (status: "requested" | "playing") =>
      flowDetail(music, [], { embed: EMBED, status }, circuitBoard, measure)[0];
    expect(line("requested")).toMatchObject({ text: "■ 停止　song", note: "読み込み中" });
    expect(line("playing")).toMatchObject({ text: "■ 停止　song", note: "再生中" });
  });

  it("再生できなかった埋め込みは「再生」のままにし、できなかったことを添える", () => {
    const playback = { embed: EMBED, status: "failed" as const };
    const lines = flowDetail(music, [], playback, circuitBoard, measure);
    expect(lines[0]).toMatchObject({ text: "▶ 再生　song", note: "再生できなかった" });
  });

  it("別の埋め込みを再生していても、行は「再生」のままである", () => {
    const playback = { embed: { ...EMBED, id: "other" }, status: "playing" as const };
    const lines = flowDetail(music, [], playback, circuitBoard, measure);
    expect(lines[0]).toEqual({ text: "▶ 再生　song", style: "item", indent: 0, play: EMBED });
  });

  it("埋め込みの行を指すと、その埋め込みを返す", () => {
    const layout = layoutDetail(music, [], undefined, 0, circuitBoard, measure);
    const region = layout.regions.find((candidate) => candidate.target.kind === "play");
    expect(region).toBeDefined();
    expect(pointedAt(layout, ...center(region as Region))).toEqual({ kind: "play", embed: EMBED });
    expect(layout.label).toBe("作品　「再生」は音だけが鳴る");
  });
});

describe("flowDetail", () => {
  it("リンクが 1 つの項目は、その行そのものをリンクにする", () => {
    const lines = flowDetail(
      panel([{ kind: "heading", level: 1, text: [{ text: "alpha", url: LINK_A.url }] }]),
      [],
      undefined,
      circuitBoard,
      measure,
    );
    expect(lines).toEqual([{ text: "＋ alpha", style: "heading", indent: 0, link: LINK_A }]);
  });

  it("積んであるリンクには、積んだことが分かる印を付ける", () => {
    const lines = flowDetail(
      panel([{ kind: "item", depth: 0, text: [{ text: "alpha", url: LINK_A.url }] }]),
      [LINK_A],
      undefined,
      circuitBoard,
      measure,
    );
    expect(lines[0]?.text).toBe("✓ alpha");
  });

  it("リンクが 2 つ以上の項目は、文のあとにリンクを 1 つ 1 行で並べる", () => {
    const lines = flowDetail(
      panel([
        {
          kind: "item",
          depth: 0,
          text: [
            { text: "alpha", url: LINK_A.url },
            { text: " + " },
            { text: "beta", url: LINK_B.url },
          ],
        },
      ]),
      [],
      undefined,
      circuitBoard,
      measure,
    );
    expect(lines.map((line) => [line.text, line.link?.url])).toEqual([
      ["・alpha + beta", undefined],
      ["＋ alpha", LINK_A.url],
      ["＋ beta", LINK_B.url],
    ]);
  });

  it("階層の深い項目ほど字下げする", () => {
    const lines = flowDetail(
      panel([
        { kind: "item", depth: 0, text: [{ text: "a" }] },
        { kind: "item", depth: 2, text: [{ text: "b" }] },
      ]),
      [],
      undefined,
      circuitBoard,
      measure,
    );
    expect(lines[1]?.indent).toBeGreaterThan(lines[0]?.indent ?? 0);
  });

  it("見出しには、期間と運用状態を添える", () => {
    const lines = flowDetail(
      panel([
        { kind: "heading", level: 1, text: [{ text: "a" }], note: "2022/09 -" },
        { kind: "heading", level: 1, text: [{ text: "b" }], stopped: true },
      ]),
      [],
      undefined,
      circuitBoard,
      measure,
    );
    expect(lines.map((line) => line.note)).toEqual(["2022/09 -", undefined, "運用停止"]);
  });
});

describe("paginate", () => {
  it("1 ページに収まる行数で分ける", () => {
    const lines = flowDetail(
      panel(items(LINES_PER_PAGE + 3)),
      [],
      undefined,
      circuitBoard,
      measure,
    );
    const pages = paginate(lines);
    expect(pages.map((page) => page.length)).toEqual([LINES_PER_PAGE, 3]);
  });

  it("行が無くても 1 ページを返す", () => {
    expect(paginate([])).toEqual([[]]);
  });

  it("ページの末尾に来た見出しは、次のページへ送る", () => {
    const rows: DetailRow[] = [
      ...items(LINES_PER_PAGE - 2),
      { kind: "heading", level: 1, text: [{ text: "next" }] },
      ...items(2),
    ];
    const pages = paginate(flowDetail(panel(rows), [], undefined, circuitBoard, measure));
    expect(pages[0]).toHaveLength(LINES_PER_PAGE - 2);
    expect(pages[1]?.map((line) => line.style)).toEqual(["heading", "item", "item"]);
  });
});

describe("layoutDetail と pointedAt", () => {
  const long = panel(items(LINES_PER_PAGE * 2 + 1));

  it("最初のページには「次へ」だけ、最後のページには「前へ」だけを出す", () => {
    const targets = (page: number) =>
      layoutDetail(long, [], undefined, page, circuitBoard, measure).regions.map(
        (region) => region.target,
      );
    expect(targets(0)).toEqual([{ kind: "close" }, { kind: "scroll", delta: 1 }]);
    expect(targets(1)).toEqual([
      { kind: "close" },
      { kind: "scroll", delta: -1 },
      { kind: "scroll", delta: 1 },
    ]);
    expect(targets(2)).toEqual([{ kind: "close" }, { kind: "scroll", delta: -1 }]);
  });

  it("末尾を超えるページを求めたら、末尾のページにする", () => {
    const layout = layoutDetail(long, [], undefined, 99, circuitBoard, measure);
    expect(layout.page).toBe(2);
    expect(layout.pages).toBe(3);
  });

  it("リンクの行を指すと、そのリンクを返す", () => {
    const layout = layoutDetail(
      panel([
        { kind: "item", depth: 0, text: [{ text: "plain" }] },
        { kind: "item", depth: 0, text: [{ text: "alpha", url: LINK_A.url }] },
      ]),
      [],
      undefined,
      0,
      circuitBoard,
      measure,
    );
    const region = layout.regions.find((candidate) => candidate.target.kind === "link");
    expect(region).toBeDefined();
    expect(pointedAt(layout, ...center(region as Region))).toEqual({ kind: "link", link: LINK_A });
  });

  it("「閉じる」を指すと close を返す", () => {
    const layout = layoutDetail(long, [], undefined, 0, circuitBoard, measure);
    expect(pointedAt(layout, ...center(layout.regions[0] as Region))).toEqual({ kind: "close" });
  });

  it("選べる矩形の外は、操作の無い部分として返す", () => {
    const layout = layoutDetail(long, [], undefined, 0, circuitBoard, measure);
    expect(pointedAt(layout, 0.5, 0.5)).toEqual({ kind: "detail" });
  });
});
