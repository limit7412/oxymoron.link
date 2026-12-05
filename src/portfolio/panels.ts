import type {
  DetailRow,
  Embed,
  Entry,
  FaceLine,
  Link,
  Panel,
  PanelHint,
  PanelKind,
  Profile,
  RichText,
  WorkCategory,
} from "./models";
import { plain } from "./models";

// Profile から Panel の並びを組み立てる（仕様書 2.4）。
//
// パネルは 1 つの話題に 1 枚で、自己紹介、スキル、経歴、作品（分類ごとに 1 枚）、記事、楽曲の順に並べる。
// 位置のヒントは、正面に自己紹介、利用者から見て左へスキルと経歴、右へ作品、記事、楽曲とする。

// 面に出す行数の上限。超える分は、先頭の数件と残りの件数に置き換える。
export const FACE_LINES = 8;

export function buildPanels(profile: Profile): Panel[] {
  const panels = [aboutPanel(profile), skillsPanel(profile), careerPanel(profile)];
  profile.categories.forEach((category, index) => {
    panels.push(worksPanel(category, index));
  });
  // 記事が 1 件も無ければ、記事のパネルは作らない。
  let slot = profile.categories.length + 1;
  if (profile.articles.length > 0) {
    panels.push(articlesPanel(profile, slot));
    slot += 1;
  }
  // 楽曲も同じく、1 件も無ければ作らない。
  if (profile.tracks.length > 0) panels.push(musicPanel(profile, slot));
  return panels;
}

// YouTube の埋め込みのプレイヤーの配信元と、その URL。
// 応答ヘッダーの frame-src（public/_headers）も、この配信元に合わせてある。
export const YOUTUBE_ORIGIN = "https://www.youtube.com";

export function youtubeEmbedUrl(id: string): string {
  return `${YOUTUBE_ORIGIN}/embed/${encodeURIComponent(id)}`;
}

// 埋め込みの iframe に許す機能。YouTube が配っている埋め込みのコードと同じにしてある。
export const EMBED_ALLOW =
  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";

// YouTube の視聴ページの URL。
export function youtubeUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
}

interface Draft {
  id: string;
  kind: PanelKind;
  label: string;
  title: string;
  face: FaceLine[];
  detail: DetailRow[];
  embeds?: Embed[];
  hint: PanelHint;
}

function panel(draft: Draft): Panel {
  return {
    ...draft,
    face: fitFace(draft.face),
    links: collectLinks(draft.detail),
    embeds: draft.embeds ?? [],
  };
}

function aboutPanel(profile: Profile): Panel {
  return panel({
    id: "about",
    kind: "about",
    label: "自己紹介",
    title: profile.name,
    face: [
      { text: "アカウント", tone: "head" },
      {
        text: profile.accounts.map((account) => account.name).join("、"),
        tone: "body",
        wrap: true,
      },
    ],
    detail: profile.accounts.map((account) => ({
      kind: "item",
      depth: 0,
      text: [{ text: account.name, url: account.url }],
    })),
    hint: { slot: 0, emphasis: "primary" },
  });
}

function skillsPanel(profile: Profile): Panel {
  return panel({
    id: "skills",
    kind: "skills",
    label: "職務経歴書",
    title: "スキル",
    face: profile.skills.flatMap((group): FaceLine[] => [
      { text: group.name, tone: "head" },
      { text: group.items.map((item) => plain(item.text)).join("、"), tone: "body", wrap: true },
    ]),
    detail: profile.skills.flatMap((group): DetailRow[] => [
      { kind: "heading", level: 1, text: [{ text: group.name }] },
      ...entryRows(group.items, 0),
    ]),
    hint: { slot: -1, emphasis: "normal" },
  });
}

function careerPanel(profile: Profile): Panel {
  return panel({
    id: "career",
    kind: "career",
    label: "職務経歴書",
    title: "経歴",
    face: profile.career.flatMap((company): FaceLine[] => [
      { text: company.name, tone: "head", ...noteOf(company.period) },
      ...company.projects.map((project): FaceLine => ({ text: project.name, tone: "body" })),
    ]),
    detail: profile.career.flatMap((company): DetailRow[] => [
      { kind: "heading", level: 1, text: [{ text: company.name }], ...noteOf(company.period) },
      ...company.projects.flatMap((project): DetailRow[] => [
        { kind: "heading", level: 2, text: [{ text: project.name }], ...noteOf(project.period) },
        ...entryRows(project.body, 0),
      ]),
    ]),
    hint: { slot: -2, emphasis: "normal" },
  });
}

function worksPanel(category: WorkCategory, index: number): Panel {
  return panel({
    id: `works-${index + 1}`,
    kind: "works",
    label: "作品",
    title: category.name,
    face: category.works.map((work): FaceLine => {
      if (work.status === "stopped") return { text: work.name, tone: "muted", note: "運用停止" };
      return { text: work.name, tone: "body" };
    }),
    detail: category.works.flatMap((work): DetailRow[] => [
      {
        kind: "heading",
        level: 1,
        text: [{ text: work.name, ...(work.url === undefined ? {} : { url: work.url }) }],
        ...(work.status === "stopped" ? { stopped: true } : {}),
      },
      ...[...(work.description ? [work.description] : []), ...work.stack].map(
        (text): DetailRow => ({ kind: "item", depth: 0, text }),
      ),
    ]),
    hint: { slot: index + 1, emphasis: "normal" },
  });
}

function articlesPanel(profile: Profile, slot: number): Panel {
  return panel({
    id: "articles",
    kind: "articles",
    label: "記事",
    title: "ブログ",
    face: profile.articles.map((source): FaceLine => {
      return { text: source.name, tone: "body", note: `${source.articles.length} 件` };
    }),
    detail: profile.articles.flatMap((source): DetailRow[] => [
      { kind: "heading", level: 1, text: [{ text: source.name }] },
      ...source.articles.map((article): DetailRow => {
        return { kind: "item", depth: 0, text: [{ text: article.label, url: article.url }] };
      }),
    ]),
    hint: { slot, emphasis: "normal" },
  });
}

function musicPanel(profile: Profile, slot: number): Panel {
  return panel({
    id: "music",
    kind: "music",
    label: "YouTube",
    title: "元ネタ",
    face: profile.tracks.flatMap((track): FaceLine[] => [
      { text: track.title, tone: "body", wrap: true },
      { text: track.channel, tone: "muted" },
    ]),
    // 題を視聴ページへのリンクにする。映像を出せない VR でも、あとで開いて見られる。
    detail: profile.tracks.flatMap((track): DetailRow[] => [
      {
        kind: "heading",
        level: 1,
        text: [{ text: track.title, url: youtubeUrl(track.youtubeId) }],
      },
      { kind: "item", depth: 0, text: [{ text: track.channel }] },
    ]),
    embeds: profile.tracks.map((track) => ({
      kind: "youtube",
      id: track.youtubeId,
      title: track.title,
    })),
    hint: { slot, emphasis: "normal" },
  });
}

function noteOf(period: string): { note?: string } {
  return period === "" ? {} : { note: period };
}

function entryRows(entries: readonly Entry[], depth: number): DetailRow[] {
  return entries.flatMap((entry): DetailRow[] => [
    { kind: "item", depth, text: entry.text },
    ...entryRows(entry.children, depth + 1),
  ]);
}

// 面に収まらない行を、先頭の数件と残りの件数に置き換える（仕様書 2.4）。
// 残りの件数には、区切りの見出しを数えない。
function fitFace(lines: FaceLine[]): FaceLine[] {
  if (lines.length <= FACE_LINES) return lines;
  const kept = lines.slice(0, FACE_LINES - 1);
  const rest = lines.slice(FACE_LINES - 1).filter((line) => line.tone !== "head").length;
  return [...kept, { text: `ほか ${rest} 件`, tone: "muted" }];
}

// 詳細に現れるリンクを、現れた順に、URL の重複を除いて集める。
function collectLinks(rows: readonly DetailRow[]): Link[] {
  const links = new Map<string, Link>();
  for (const row of rows) {
    for (const link of linksIn(row.text)) {
      if (!links.has(link.url)) links.set(link.url, link);
    }
  }
  return [...links.values()];
}

export function linksIn(text: RichText): Link[] {
  return text.flatMap((span) =>
    span.url === undefined ? [] : [{ label: span.text, url: span.url }],
  );
}
