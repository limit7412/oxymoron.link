import { describe, expect, it } from "vitest";
import { escapeHtml, renderHead, renderList } from "../../build/html";
import { buildPanels } from "../../src/portfolio/panels";
import { PROFILE } from "../portfolio/fixture";

const html = renderList(PROFILE, buildPanels(PROFILE));

describe("renderList", () => {
  it("名前を見出しとして出す", () => {
    expect(html).toContain("<h1>見本 太郎</h1>");
  });

  it("パネルごとに節を作る", () => {
    for (const panel of buildPanels(PROFILE)) {
      expect(html).toContain(`data-panel="${panel.id}"`);
      expect(html).toContain(`<h2 id="panel-${panel.id}-title">${escapeHtml(panel.title)}</h2>`);
    }
  });

  it("すべての作品の名前が入る", () => {
    for (const category of PROFILE.categories) {
      for (const work of category.works) expect(html).toContain(work.name);
    }
  });

  it("すべてのリンクが入る", () => {
    for (const panel of buildPanels(PROFILE)) {
      for (const link of panel.links) {
        expect(html).toContain(`href="${escapeHtml(link.url)}"`);
      }
    }
  });

  it("運用を止めた作品には、停止中と分かる表示を付ける", () => {
    expect(html).toMatch(/beta_bot<\/a> <span class="status">運用停止<\/span>/);
    expect(html).not.toMatch(/alpha_bot<\/a> <span class="status">/);
  });

  it("リンクは別のタブで開き、開いた先からこのページを操作できないようにする", () => {
    const anchors = html.match(/<a [^>]*>/g) ?? [];
    expect(anchors.length).toBeGreaterThan(0);
    for (const anchor of anchors) {
      expect(anchor).toContain('target="_blank"');
      expect(anchor).toContain('rel="noopener noreferrer"');
    }
  });

  it("値をエスケープする", () => {
    expect(html).toContain("記事 &lt;2&gt; &amp; &quot;3&quot;");
    expect(html).toContain('href="https://blog.example.com/2?a=1&amp;b=2"');
    expect(html).not.toContain("<2>");
  });

  it("階層つきの項目を、入れ子のリストにする", () => {
    expect(html).toContain("<ul><li>Go<ul><li>echo</li></ul></li><li>TypeScript</li></ul>");
  });

  it("開いたタグと閉じたタグの数が合う", () => {
    for (const tag of ["ul", "li", "section", "h3", "h4", "div", "iframe"]) {
      const opened = html.match(new RegExp(`<${tag}[ >]`, "g"))?.length ?? 0;
      const closed = html.match(new RegExp(`</${tag}>`, "g"))?.length ?? 0;
      expect([tag, opened]).toEqual([tag, closed]);
    }
  });
});

describe("renderList の埋め込み", () => {
  it("楽曲の節に、YouTube のプレイヤーを出す", () => {
    expect(html).toContain(
      '<iframe src="https://www.youtube.com/embed/abcDEF_-123" title="見本の曲 &lt;1&gt;" loading="lazy"',
    );
    expect(html).toContain(' referrerpolicy="strict-origin-when-cross-origin" allowfullscreen>');
    expect(html.match(/<iframe /g)).toHaveLength(1);
  });

  it("動画の ID が不正なら失敗する", () => {
    const profile = {
      ...PROFILE,
      tracks: [{ title: "x", channel: "y", youtubeId: 'a"onload="x' }],
    };
    expect(() => renderList(profile, buildPanels(profile))).toThrow("YouTube の動画の ID");
  });
});

describe("renderHead", () => {
  it("題、説明、OGP を出す", () => {
    const head = renderHead(PROFILE);
    expect(head).toContain("<title>見本 太郎 | oxymoron.link</title>");
    expect(head).toContain('<meta name="description" content="見本 太郎 のポートフォリオ。');
    expect(head).toContain('<meta property="og:image" content="https://oxymoron.link/ogp.png" />');
  });

  it("値をエスケープする", () => {
    const head = renderHead({ ...PROFILE, name: '<script>"x"</script>' });
    expect(head).not.toContain("<script>");
    expect(head).toContain("&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
  });
});
