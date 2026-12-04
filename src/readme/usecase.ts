import type {
  Account,
  ArticleSource,
  Company,
  Entry,
  Link,
  Profile,
  Project,
  RichText,
  SkillGroup,
  Work,
  WorkCategory,
} from "../portfolio/models";
import { plain } from "../portfolio/models";
import { type MdItem, type MdSection, ReadmeError, type ReadmeSource, SOURCES } from "./models";

// 見出しの木から Profile を組み立て、検証する（仕様書 3.3 から 3.5）。
//
// 解析は見出しの名前に依存する。依存する名前は、このファイルの定数に集めてある。

// プロフィールの README で読む見出し。
const REPOSITORY = "repository";
const OTHER = "other";
const ACCOUNT = "account";
// other の下で、記事の掲載先をまとめている項目。
const BLOG = "developer's blog";
// 運用を止めた作品の、名前の頭に付く印。
const STOPPED_PREFIX = "（更新/運用停止）";

// 職務経歴書の README で読む見出し。
const BASIC = "基本情報";
const SKILLS = "スキル/技術スタック";
const CAREER = "職務経歴";

// 基本情報の表で、出してよい鍵（仕様書 3.4）。
//
// ここに無い鍵は、値を読まずに捨てる。出さない鍵を並べる方式にしないのは、
// README に行が足されたとき、何もしなくても公開されてしまうためである。
const NAME_KEY = "name";
const ACCOUNT_KEYS: readonly string[] = ["github", "gitlab", "twitter", "qiita", "zenn"];

// 2 つの README の見出しの木から Profile を作る。足りないものがあれば ReadmeError を投げる。
export function buildProfile(profile: MdSection, curriculumVitae: MdSection): Profile {
  const basic = readBasic(curriculumVitae);
  return {
    name: basic.name,
    accounts: mergeAccounts(basic.accounts, readAccounts(profile)),
    skills: readSkills(curriculumVitae),
    career: readCareer(curriculumVitae),
    categories: readCategories(profile),
    articles: readArticles(profile),
    // 楽曲は README に無い。ビルドの側が足す（build/main.ts）。
    tracks: [],
  };
}

// 指定した名前の見出しを探す。無ければ失敗させる。
function requireSection(root: MdSection, title: string, source: ReadmeSource): MdSection {
  const found = findSection(root, title);
  if (!found) throw new ReadmeError(source, title, "見出しが見つからない");
  return found;
}

function findSection(section: MdSection, title: string): MdSection | undefined {
  for (const child of section.children) {
    if (child.title.trim() === title) return child;
    const found = findSection(child, title);
    if (found) return found;
  }
  return undefined;
}

// リンクの URL の形式を確かめる（仕様書 3.5）。
function checked(text: RichText, source: ReadmeSource, heading: string): RichText {
  for (const span of text) {
    if (span.url !== undefined && !/^https?:\/\//i.test(span.url)) {
      throw new ReadmeError(
        source,
        heading,
        `リンク「${span.text}」の URL が http: でも https: でもない（${span.url}）`,
      );
    }
  }
  return text;
}

function firstLink(text: RichText): Link | undefined {
  const span = text.find((candidate) => candidate.url !== undefined);
  return span?.url === undefined ? undefined : { label: span.text, url: span.url };
}

function toEntry(item: MdItem, source: ReadmeSource, heading: string): Entry {
  return {
    text: checked(item.text, source, heading),
    children: item.children.map((child) => toEntry(child, source, heading)),
  };
}

function readCategories(root: MdSection): WorkCategory[] {
  const source = SOURCES.profile;
  const section = requireSection(root, REPOSITORY, source);
  if (section.items.length === 0)
    throw new ReadmeError(source, REPOSITORY, "作品の分類が 1 つも無い");
  return section.items.map((item) => {
    const name = plain(item.text);
    if (item.children.length === 0) {
      throw new ReadmeError(source, REPOSITORY, `分類「${name}」に作品が 1 つも無い`);
    }
    return { name, works: item.children.map((work) => toWork(work, source)) };
  });
}

// 作品 1 件を読む。1 行目が名前とリンク、続く箇条書きの 1 つ目が説明、2 つ目以降が使用技術である。
function toWork(item: MdItem, source: ReadmeSource): Work {
  const text = checked(item.text, source, REPOSITORY);
  const label = plain(text);
  const stopped = label.startsWith(STOPPED_PREFIX);
  const [description, ...stack] = item.children.map((child) =>
    checked(child.text, source, REPOSITORY),
  );
  const url = firstLink(text)?.url;
  return {
    name: stopped ? label.slice(STOPPED_PREFIX.length).trim() : label,
    ...(url === undefined ? {} : { url }),
    status: stopped ? "stopped" : "active",
    ...(description === undefined ? {} : { description }),
    stack,
  };
}

function readArticles(root: MdSection): ArticleSource[] {
  const source = SOURCES.profile;
  const section = requireSection(root, OTHER, source);
  const blog = section.items.find((item) => plain(item.text) === BLOG);
  if (!blog) return [];
  return blog.children.map((item) => ({
    name: plain(item.text),
    articles: item.children.flatMap((child) => linksUnder(child, source)),
  }));
}

// 項目とその下にあるリンクを、書かれた順に並べる。
function linksUnder(item: MdItem, source: ReadmeSource): Link[] {
  const own = checked(item.text, source, OTHER).flatMap((span) =>
    span.url === undefined ? [] : [{ label: span.text, url: span.url }],
  );
  return [...own, ...item.children.flatMap((child) => linksUnder(child, source))];
}

function readAccounts(root: MdSection): Account[] {
  const source = SOURCES.profile;
  const section = requireSection(root, ACCOUNT, source);
  return section.items.flatMap((item) => {
    const link = firstLink(checked(item.text, source, ACCOUNT));
    return link ? [{ name: link.label, url: link.url }] : [];
  });
}

function readBasic(root: MdSection): { name: string; accounts: Account[] } {
  const source = SOURCES.curriculumVitae;
  const section = requireSection(root, BASIC, source);
  let name: string | undefined;
  const accounts: Account[] = [];
  for (const row of section.rows) {
    const key = plain(row[0] ?? [])
      .trim()
      .toLowerCase();
    // 出してよい鍵でなければ、値のセルには触れない。
    if (key !== NAME_KEY && !ACCOUNT_KEYS.includes(key)) continue;
    const value = checked(row[1] ?? [], source, BASIC);
    if (key === NAME_KEY) {
      name = plain(value).trim();
    } else {
      const link = firstLink(value);
      if (link) accounts.push({ name: key, url: link.url });
    }
  }
  if (name === undefined || name === "") throw new ReadmeError(source, BASIC, "name の行が無い");
  return { name, accounts };
}

// 2 つの README のアカウントを 1 つの並びにする。
// 同じ名前のものは職務経歴書の位置に残し、URL はプロフィールのものを使う。
function mergeAccounts(basic: readonly Account[], profile: readonly Account[]): Account[] {
  const merged = new Map<string, Account>();
  for (const account of [...basic, ...profile]) merged.set(account.name.toLowerCase(), account);
  return [...merged.values()];
}

function readSkills(root: MdSection): SkillGroup[] {
  const source = SOURCES.curriculumVitae;
  const section = requireSection(root, SKILLS, source);
  return section.children.map((group) => ({
    name: group.title,
    items: group.items.map((item) => toEntry(item, source, SKILLS)),
  }));
}

function readCareer(root: MdSection): Company[] {
  const source = SOURCES.curriculumVitae;
  const section = requireSection(root, CAREER, source);
  if (section.children.length === 0) throw new ReadmeError(source, CAREER, "職務経歴が 1 件も無い");
  return section.children.map((company) => ({
    ...splitPeriod(company.title),
    projects: company.children.map(
      (project): Project => ({
        ...splitPeriod(project.title),
        body: project.items.map((item) => toEntry(item, source, CAREER)),
      }),
    ),
  }));
}

// 「期間 : 名前」の形の見出しを分ける。区切りが無ければ、全体を名前として読む。
function splitPeriod(title: string): { period: string; name: string } {
  const at = title.indexOf(" : ");
  if (at < 0) return { period: "", name: title.trim() };
  return { period: title.slice(0, at).trim(), name: title.slice(at + 3).trim() };
}
