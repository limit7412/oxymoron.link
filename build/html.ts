import type { DetailRow, Embed, Panel, Profile, RichText } from "../src/portfolio/models";
import { EMBED_ALLOW, youtubeEmbedUrl } from "../src/portfolio/panels";

// 一覧表示の HTML と、メタ情報の生成（仕様書 2.1、5.4）。
//
// ここで作る HTML は index.html に埋め込まれ、スクリプトが動かない環境でもそのまま読める。
// 通常表示の詳細のダイアログも、この HTML の節を写して出す。

// 公開先の URL。OGP の絶対 URL に使う。
const SITE_URL = "https://oxymoron.link/";
const SITE_NAME = "oxymoron.link";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ページの説明文。Profile から作る（仕様書 5.4）。
export function summarize(profile: Profile): string {
  const categories = profile.categories.map((category) => category.name).join("、");
  return `${profile.name} のポートフォリオ。作品（${categories}）、スキル、経歴をまとめている。`;
}

// <head> に入れるメタ情報。
export function renderHead(profile: Profile): string {
  const title = `${profile.name} | ${SITE_NAME}`;
  const description = summarize(profile);
  const image = new URL("ogp.png", SITE_URL).href;
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${SITE_URL}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${SITE_URL}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ");
}

// 一覧表示の本体。名前と説明のあとに、パネルを 1 枚ずつ節として並べる。
export function renderList(profile: Profile, panels: readonly Panel[]): string {
  return [
    `<header class="intro">`,
    `<h1>${escapeHtml(profile.name)}</h1>`,
    `<p>${escapeHtml(summarize(profile))}</p>`,
    `</header>`,
    ...panels.map(renderPanel),
  ].join("\n");
}

function renderPanel(panel: Panel): string {
  const titleId = `panel-${panel.id}-title`;
  return [
    `<section class="panel" id="panel-${escapeHtml(panel.id)}" data-panel="${escapeHtml(panel.id)}" aria-labelledby="${escapeHtml(titleId)}">`,
    `<p class="panel-label">${escapeHtml(panel.label)}</p>`,
    `<h2 id="${escapeHtml(titleId)}">${escapeHtml(panel.title)}</h2>`,
    `<div class="panel-detail">`,
    renderRows(panel.detail),
    ...panel.embeds.map(renderEmbed),
    `</div>`,
    `</section>`,
  ].join("\n");
}

// YouTube の動画の ID に使われる文字。これ以外を含むものは、URL に入れずに失敗させる。
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

// 埋め込みのプレイヤー。
//
// YouTube が配っている埋め込みのコードと同じ形にしてある。大きさと枠は CSS で決めるので、
// width、height、frameborder は書かない。共有した人を表す si も付けない。
// 外部から読み込むのはこの iframe だけで、応答ヘッダーの frame-src でも同じ配信元に限っている
// （public/_headers）。loading="lazy" を付け、画面に入るまで読み込まない。3D の表示のあいだは
// 一覧が隠れているので、詳細を開くまで YouTube へは通信しない。
function renderEmbed(embed: Embed): string {
  if (!YOUTUBE_ID.test(embed.id)) throw new Error(`YouTube の動画の ID が不正である: ${embed.id}`);
  return [
    `<div class="embed">`,
    `<iframe src="${youtubeEmbedUrl(embed.id)}" title="${escapeHtml(embed.title)}" loading="lazy"`,
    ` allow="${EMBED_ALLOW}"`,
    ` referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`,
    `</div>`,
  ].join("");
}

// 詳細の項目を、見出しと入れ子のリストへ直す。
function renderRows(rows: readonly DetailRow[]): string {
  const out: string[] = [];
  // 開いたままのリストの数。本文の深さ 0 の項目は、リストが 1 つ開いた状態に置く。
  let open = 0;
  const closeTo = (target: number) => {
    while (open > target) {
      out.push("</li></ul>");
      open -= 1;
    }
  };
  for (const row of rows) {
    if (row.kind === "heading") {
      closeTo(0);
      const tag = row.level === 1 ? "h3" : "h4";
      const note = row.note ? ` <span class="note">${escapeHtml(row.note)}</span>` : "";
      const status = row.stopped ? ` <span class="status">運用停止</span>` : "";
      out.push(`<${tag}>${renderText(row.text)}${note}${status}</${tag}>`);
      continue;
    }
    const target = row.depth + 1;
    if (open >= target) {
      closeTo(target);
      out.push("</li>");
    }
    // 深さが 2 つ以上いちどに増えることは無い前提だが、増えても閉じ忘れないよう 1 つずつ開く。
    while (open < target) {
      out.push("<ul>");
      open += 1;
      if (open < target) out.push("<li>");
    }
    out.push(`<li>${renderText(row.text)}`);
  }
  closeTo(0);
  return out.join("");
}

function renderText(text: RichText): string {
  return text
    .map((span) => {
      if (span.url === undefined) return escapeHtml(span.text);
      // 外部のページは別のタブで開く。開いた先から、このページを操作できないようにする。
      return `<a href="${escapeHtml(span.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(span.text)}</a>`;
    })
    .join("");
}
