import { Ray, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { RayTarget } from "../../src/scene/models";
import type { ReferenceSpaceKind, XrSessionState } from "../../src/xr/models";
import type { XrInputRepository, XrSessionRepository } from "../../src/xr/repository";
import { XrUsecase } from "../../src/xr/usecase";

class FakeSessions implements XrSessionRepository {
  isSupported = true;
  kind: ReferenceSpaceKind = "local-floor";
  failure: Error | undefined;
  started = 0;
  #onEnd: (() => void) | undefined;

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
  #listeners: ((ray: Ray) => void)[] = [];

  rays(): readonly Ray[] {
    return this.current;
  }

  onSelect(listener: (ray: Ray) => void): void {
    this.#listeners.push(listener);
  }

  select(ray: Ray): void {
    for (const listener of this.#listeners) listener(ray);
  }
}

// 当たる光線を、同一のオブジェクトかどうかで決める対象。
class FakeTarget implements RayTarget {
  hovered = false;
  selected = false;
  readonly #hitting: Ray;

  constructor(hitting: Ray) {
    this.#hitting = hitting;
  }

  hit(ray: Ray): boolean {
    return ray === this.#hitting;
  }

  setHovered(hovered: boolean): void {
    this.hovered = hovered;
  }

  toggleSelected(): void {
    this.selected = !this.selected;
  }
}

function setup() {
  const hitting = new Ray(new Vector3(), new Vector3(0, 0, -1));
  const missing = new Ray(new Vector3(), new Vector3(0, 0, 1));
  const sessions = new FakeSessions();
  const input = new FakeInput();
  const target = new FakeTarget(hitting);
  const changes: [XrSessionState, ReferenceSpaceKind | undefined][] = [];
  const xr = new XrUsecase(sessions, input, target, {
    onStateChange: (state, kind) => changes.push([state, kind]),
  });
  return { xr, sessions, input, target, changes, hitting, missing };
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

  it("端末の側でセッションが終わると、強調を消して idle に戻る", async () => {
    const { xr, sessions, input, target, hitting } = setup();
    await xr.prepare();
    await xr.enter();
    input.current = [hitting];
    xr.update();
    sessions.finish();
    expect(xr.state).toBe("idle");
    expect(target.hovered).toBe(false);
  });
});

describe("XrUsecase の光線による選択", () => {
  it("どれか 1 本の光線が当たっていれば強調する", async () => {
    const { xr, input, target, hitting, missing } = setup();
    await xr.prepare();
    await xr.enter();
    input.current = [missing, hitting];
    xr.update();
    expect(target.hovered).toBe(true);
  });

  it("光線が外れると強調を消す", async () => {
    const { xr, input, target, hitting, missing } = setup();
    await xr.prepare();
    await xr.enter();
    input.current = [hitting];
    xr.update();
    input.current = [missing];
    xr.update();
    expect(target.hovered).toBe(false);
  });

  it("当たっている光線でトリガーを引くと、選択が切り替わる", async () => {
    const { xr, input, target, hitting } = setup();
    await xr.prepare();
    await xr.enter();
    input.select(hitting);
    expect(target.selected).toBe(true);
    input.select(hitting);
    expect(target.selected).toBe(false);
  });

  it("外れている光線でトリガーを引いても、選択は変わらない", async () => {
    const { xr, input, target, missing } = setup();
    await xr.prepare();
    await xr.enter();
    input.select(missing);
    expect(target.selected).toBe(false);
  });

  it("VR に入っていないあいだは、強調も選択もしない", async () => {
    const { xr, input, target, hitting } = setup();
    await xr.prepare();
    input.current = [hitting];
    xr.update();
    input.select(hitting);
    expect(target.hovered).toBe(false);
    expect(target.selected).toBe(false);
  });
});
