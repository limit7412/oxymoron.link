import { Ray, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { Pointed } from "../../src/portfolio/models";
import type { RayTarget } from "../../src/scene/models";
import type { ReferenceSpaceKind, XrSessionState } from "../../src/xr/models";
import type { XrInputRepository, XrSessionRepository } from "../../src/xr/repository";
import { type XrSelection, XrUsecase } from "../../src/xr/usecase";

class FakeSessions implements XrSessionRepository {
  isSupported = true;
  kind: ReferenceSpaceKind = "local-floor";
  failure: Error | undefined;
  started = 0;
  #onEnd: (() => void) | undefined;
  #onAvailabilityChange: (() => void) | undefined;

  onAvailabilityChange(listener: () => void): void {
    this.#onAvailabilityChange = listener;
  }

  // ランタイムの起動や機器の接続で、対応の有無が変わった場合を再現する。
  async changeAvailability(isSupported: boolean): Promise<void> {
    this.isSupported = isSupported;
    this.#onAvailabilityChange?.();
    // 調べ直しは非同期なので、済むまで待つ。
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  async supported(): Promise<boolean> {
    return this.isSupported;
  }

  async start(onEnd: () => void): Promise<ReferenceSpaceKind> {
    this.started += 1;
    if (this.failure) throw this.failure;
    this.#onEnd = onEnd;
    return this.kind;
  }

  async end(): Promise<void> {
    this.finish();
  }

  // 利用者がヘッドセットの側で終了した場合も、これで再現する。
  finish(): void {
    this.#onEnd?.();
    this.#onEnd = undefined;
  }
}

class FakeInput implements XrInputRepository {
  current: Ray[] = [];
  head: number | undefined;
  #listeners: ((ray: Ray) => void)[] = [];

  rays(): readonly Ray[] {
    return this.current;
  }

  onSelect(listener: (ray: Ray) => void): void {
    this.#listeners.push(listener);
  }

  headHeight(): number | undefined {
    return this.head;
  }

  select(ray: Ray): void {
    for (const listener of this.#listeners) listener(ray);
  }
}

// 光線ごとに、当たるものを決めておける対象。
class FakeTarget implements RayTarget {
  readonly hits = new Map<Ray, Pointed>();

  pick(ray: Ray): Pointed | undefined {
    return this.hits.get(ray);
  }
}

class FakeSelection implements XrSelection {
  pointed: (Pointed | undefined)[] = [];
  selected: (Pointed | undefined)[] = [];

  point(pointed: Pointed | undefined): void {
    this.pointed.push(pointed);
  }

  select(pointed: Pointed | undefined): void {
    this.selected.push(pointed);
  }
}

const PANEL: Pointed = { kind: "panel", id: "about" };

function setup() {
  const hitting = new Ray(new Vector3(), new Vector3(0, 0, -1));
  const missing = new Ray(new Vector3(), new Vector3(0, 0, 1));
  const sessions = new FakeSessions();
  const input = new FakeInput();
  const target = new FakeTarget();
  target.hits.set(hitting, PANEL);
  const selection = new FakeSelection();
  const changes: [XrSessionState, ReferenceSpaceKind | undefined][] = [];
  const heights: number[] = [];
  const xr = new XrUsecase(sessions, input, target, selection, {
    onStateChange: (state, kind) => changes.push([state, kind]),
    onHeadHeight: (height) => heights.push(height),
  });
  return { xr, sessions, input, target, selection, changes, heights, hitting, missing };
}

describe("XrUsecase の出入り", () => {
  it("対応を調べるまでは unsupported である", () => {
    const { xr, changes } = setup();
    expect(xr.state).toBe("unsupported");
    expect(changes).toEqual([]);
  });

  it("対応している端末では idle になる", async () => {
    const { xr, changes } = setup();
    await xr.prepare();
    expect(xr.state).toBe("idle");
    expect(changes).toEqual([["idle", undefined]]);
  });

  it("対応していない端末では unsupported のままで、入ろうとしても始めない", async () => {
    const { xr, sessions, changes } = setup();
    sessions.isSupported = false;
    await xr.prepare();
    await xr.enter();
    expect(xr.state).toBe("unsupported");
    expect(sessions.started).toBe(0);
    expect(changes).toEqual([]);
  });

  it("ページを開いたあとで機器が使えるようになると、idle になる", async () => {
    const { xr, sessions, changes } = setup();
    sessions.isSupported = false;
    await xr.prepare();
    await sessions.changeAvailability(true);
    expect(xr.state).toBe("idle");
    expect(changes).toEqual([["idle", undefined]]);
  });

  it("入る前に機器が使えなくなると、unsupported に戻る", async () => {
    const { xr, sessions } = setup();
    await xr.prepare();
    await sessions.changeAvailability(false);
    expect(xr.state).toBe("unsupported");
  });

  it("VR に入っているあいだは、機器の変化で状態を変えない", async () => {
    const { xr, sessions } = setup();
    await xr.prepare();
    await xr.enter();
    await sessions.changeAvailability(false);
    expect(xr.state).toBe("active");
  });

  it("入ると starting を経て active になり、基準空間の種類を伝える", async () => {
    const { xr, sessions, changes } = setup();
    sessions.kind = "local";
    await xr.prepare();
    await xr.enter();
    expect(xr.state).toBe("active");
    expect(changes).toEqual([
      ["idle", undefined],
      ["starting", undefined],
      ["active", "local"],
    ]);
  });

  it("開始を待つあいだに重ねて入ろうとしても、始めるのは 1 回である", async () => {
    const { xr, sessions } = setup();
    await xr.prepare();
    await Promise.all([xr.enter(), xr.enter()]);
    expect(sessions.started).toBe(1);
  });

  it("開始に失敗したら idle へ戻し、例外を投げる", async () => {
    const { xr, sessions } = setup();
    sessions.failure = new Error("拒否された");
    await xr.prepare();
    await expect(xr.enter()).rejects.toThrow("拒否された");
    expect(xr.state).toBe("idle");
  });

  it("失敗のあとで、もう一度入れる", async () => {
    const { xr, sessions } = setup();
    sessions.failure = new Error("拒否された");
    await xr.prepare();
    await xr.enter().catch(() => {});
    sessions.failure = undefined;
    await xr.enter();
    expect(xr.state).toBe("active");
  });

  it("出ると idle に戻る", async () => {
    const { xr } = setup();
    await xr.prepare();
    await xr.enter();
    await xr.exit();
    expect(xr.state).toBe("idle");
  });

  it("端末の側でセッションが終わると、指しているものを消し、詳細を閉じて idle に戻る", async () => {
    const { xr, sessions, input, selection, hitting } = setup();
    await xr.prepare();
    await xr.enter();
    input.current = [hitting];
    xr.update();
    sessions.finish();
    expect(xr.state).toBe("idle");
    expect(selection.pointed[selection.pointed.length - 1]).toBeUndefined();
    expect(selection.selected).toEqual([{ kind: "close" }]);
  });
});

describe("XrUsecase の頭の高さ", () => {
  it("端末が姿勢を出した時点で、1 回だけ伝える", async () => {
    const { xr, input, heights } = setup();
    await xr.prepare();
    await xr.enter();
    xr.update();
    expect(heights).toEqual([]);
    input.head = 1.2;
    xr.update();
    input.head = 1.3;
    xr.update();
    expect(heights).toEqual([1.2]);
  });

  it("入り直すと、もう一度伝える", async () => {
    const { xr, input, heights } = setup();
    await xr.prepare();
    await xr.enter();
    input.head = 1.2;
    xr.update();
    await xr.exit();
    await xr.enter();
    input.head = 1.6;
    xr.update();
    expect(heights).toEqual([1.2, 1.6]);
  });
});

describe("XrUsecase の光線による選択", () => {
  it("どれか 1 本の光線が当たっていれば、当たったものを伝える", async () => {
    const { xr, input, selection, hitting, missing } = setup();
    await xr.prepare();
    await xr.enter();
    input.current = [missing, hitting];
    xr.update();
    expect(selection.pointed).toEqual([PANEL]);
  });

  it("光線が外れると、何も指していないことを伝える", async () => {
    const { xr, input, selection, hitting, missing } = setup();
    await xr.prepare();
    await xr.enter();
    input.current = [hitting];
    xr.update();
    input.current = [missing];
    xr.update();
    expect(selection.pointed).toEqual([PANEL, undefined]);
  });

  it("当たっている光線でトリガーを引くと、当たったものを選ぶ", async () => {
    const { xr, input, selection, hitting } = setup();
    await xr.prepare();
    await xr.enter();
    input.select(hitting);
    expect(selection.selected).toEqual([PANEL]);
  });

  it("外れている光線でトリガーを引くと、何も無い方向で選んだことを伝える", async () => {
    const { xr, input, selection, missing } = setup();
    await xr.prepare();
    await xr.enter();
    input.select(missing);
    expect(selection.selected).toEqual([undefined]);
  });

  it("「VR を終了」を選ぶと、選択としては伝えず、VR を出る", async () => {
    const { xr, input, target, selection, missing } = setup();
    target.hits.set(missing, { kind: "exit" });
    await xr.prepare();
    await xr.enter();
    input.select(missing);
    await Promise.resolve();
    expect(xr.state).toBe("idle");
    expect(selection.selected).toEqual([{ kind: "close" }]);
  });

  it("VR に入っていないあいだは、指すことも選ぶこともしない", async () => {
    const { xr, input, selection, hitting } = setup();
    await xr.prepare();
    input.current = [hitting];
    xr.update();
    input.select(hitting);
    expect(selection.pointed).toEqual([]);
    expect(selection.selected).toEqual([]);
  });
});
