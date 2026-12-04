import { expect, type Page, test } from "@playwright/test";

// 内容は実物の README から作られるので、特定の作品の名前には依存しない。
// 数と構造だけを確かめる。

// ページを開き、console のエラーと例外を集める。
async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  // 埋め込みのプレイヤーは、空の応答に差し替える。YouTube の応答に結果が左右されないようにする。
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>player</title>" }),
  );
  await page.goto("/");
  return errors;
}

test.describe("通常表示", () => {
  test("ページが開き、3D の表示の上に名前が出る", async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#overlay-name")).toBeVisible();
    await expect(page.locator("#overlay-name")).not.toBeEmpty();
    await expect(page).toHaveTitle(/oxymoron\.link/);
    expect(errors).toEqual([]);
  });

  test("パネルをクリックすると詳細が開き、閉じられる", async ({ page }) => {
    const errors = await open(page);
    const stage = page.locator("#stage");
    await expect(stage).toBeVisible();
    // 開いた時点では、正面のパネルが画面の中央にある。
    const box = await stage.boundingBox();
    if (!box) throw new Error("3D の表示の大きさが取れない");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.4);
    const dialog = page.locator("#detail");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("a").first()).toBeVisible();
    await page.locator("#detail-close").click();
    await expect(dialog).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("キーボードだけでパネルを選び、詳細を開いて閉じられる", async ({ page }) => {
    const errors = await open(page);
    const buttons = page.locator("#panel-nav button");
    await expect(buttons.first()).toBeVisible();

    // Tab で、パネルの並びの 2 つ目まで進む。
    const second = buttons.nth(1);
    for (let count = 0; count < 10; count += 1) {
      await page.keyboard.press("Tab");
      if (await second.evaluate((button) => button === document.activeElement)) break;
    }
    await expect(second).toBeFocused();
    await expect(second).toHaveClass(/is-pointed/);

    await page.keyboard.press("Enter");
    const dialog = page.locator("#detail");
    await expect(dialog).toBeVisible();
    await expect(page.locator("#detail-title")).toHaveText((await second.textContent()) ?? "");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(second).toBeFocused();
    expect(errors).toEqual([]);
  });

  test("最後のパネルの詳細に、楽曲のプレイヤーが出て、閉じると消える", async ({ page }) => {
    const errors = await open(page);
    const last = page.locator("#panel-nav button").last();
    await expect(last).toBeVisible();
    await last.click();
    const dialog = page.locator("#detail");
    await expect(dialog).toBeVisible();
    const player = dialog.locator("iframe");
    await expect(player).toBeVisible();
    await expect(player).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\//);

    await page.locator("#detail-close").click();
    await expect(dialog).toBeHidden();
    // 閉じたあとも再生が続かないよう、プレイヤーごと捨てている。
    await expect(player).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("一覧表示", () => {
  test("切り替えると、すべてのパネルの内容とリンクがある", async ({ page }) => {
    const errors = await open(page);
    const buttons = page.locator("#panel-nav button");
    await expect(buttons.first()).toBeVisible();
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(5);

    await page.locator("#show-list").click();
    await expect(page.locator("#list")).toBeVisible();
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#list h1")).not.toBeEmpty();

    const sections = page.locator("#list section.panel");
    await expect(sections).toHaveCount(count);
    for (const section of await sections.all()) {
      await expect(section.locator("h2")).not.toBeEmpty();
      await expect(section.locator(".panel-detail")).not.toBeEmpty();
    }
    const hrefs = await page.locator("#list a").evaluateAll((anchors) => {
      return anchors.map((anchor) => anchor.getAttribute("href") ?? "");
    });
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(href).toMatch(/^https?:\/\//);

    // 一覧のプレイヤーに印を付けておく。3D の表示へ戻るときに読み込み直されれば、印は消える。
    // プレイヤーは画面に入るまで読み込まれないので、その位置まで進める。
    await page.locator("#list iframe").scrollIntoViewIfNeeded();
    const player = page.frameLocator("#list iframe");
    await player.locator("body").evaluate((body) => body.setAttribute("data-playing", ""));

    // 3D の表示へ戻れる。
    await page.locator("#show-spatial").click();
    await page.locator("#show-list").click();
    await page.locator("#list iframe").scrollIntoViewIfNeeded();
    await expect(player.locator("body")).not.toHaveAttribute("data-playing", "");
    await page.locator("#show-spatial").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#list")).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe("スクリプトが動かない環境", () => {
  test.use({ javaScriptEnabled: false });

  test("一覧表示の内容が読める", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#list h1")).toBeVisible();
    await expect(page.locator("#list h1")).not.toBeEmpty();
    expect(await page.locator("#list section.panel").count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator("#list a").first()).toBeVisible();
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#overlay")).toBeHidden();
  });
});

test.describe("配信物", () => {
  test("build-info.json に、2 つの README の版がある", async ({ request }) => {
    const response = await request.get("/build-info.json");
    expect(response.ok()).toBe(true);
    const body = (await response.json()) as { readmes: Record<string, string> };
    expect(Object.keys(body.readmes).sort()).toEqual([
      "limit7412/curriculum_vitae",
      "limit7412/limit7412",
    ]);
    for (const sha of Object.values(body.readmes)) expect(sha).toMatch(/^[0-9a-f]{40}$/);
  });
});

test.describe("PC に繋ぐ VR 機器", () => {
  test("ページを開いたあとで機器が使えるようになると、VR に入るボタンが出る", async ({ page }) => {
    // 対応の有無をあとから切り替えられる、偽の navigator.xr を置く。
    await page.addInitScript(() => {
      const xr = Object.assign(new EventTarget(), {
        available: false,
        isSessionSupported: async () => xr.available,
      });
      Object.defineProperty(navigator, "xr", { value: xr, configurable: true });
    });
    const errors = await open(page);
    const button = page.locator("#xr-entry");
    await expect(page.locator("#panel-nav button").first()).toBeVisible();
    await expect(button).toBeHidden();

    await page.evaluate(() => {
      const xr = navigator.xr as unknown as EventTarget & { available: boolean };
      xr.available = true;
      xr.dispatchEvent(new Event("devicechange"));
    });
    await expect(button).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("WebGL のコンテキストが失われても、戻れば 3D の表示を続ける", async ({ page }) => {
    const errors = await open(page);
    const stage = page.locator("#stage");
    await expect(stage).toBeVisible();

    // VR に入るときにブラウザがコンテキストを作り直す場合を、拡張機能で再現する。
    const restored = await stage.evaluate(async (canvas: HTMLCanvasElement) => {
      const extension = canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context");
      if (!extension) return false;
      const lost = new Promise((resolve) => canvas.addEventListener("webglcontextlost", resolve));
      extension.loseContext();
      await lost;
      // 失われた通知の処理が済んでからでないと、戻す要求は受け付けられない。
      await new Promise((resolve) => setTimeout(resolve, 200));
      const back = new Promise((resolve) =>
        canvas.addEventListener("webglcontextrestored", resolve),
      );
      extension.restoreContext();
      await back;
      return true;
    });
    expect(restored).toBe(true);

    await expect(stage).toBeVisible();
    await expect(page.locator("#list")).toBeHidden();
    // 戻ったあとも、パネルをクリックして詳細を開ける。
    const box = await stage.boundingBox();
    if (!box) throw new Error("3D の表示の大きさが取れない");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.4);
    await expect(page.locator("#detail")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
