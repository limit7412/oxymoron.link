import { describe, expect, it } from "vitest";
import { needsClassicLayer, tolerateWithheldPoses } from "../../src/xr/repository";

// 姿勢を求めると SecurityError を投げるフレーム。PC の Chrome が姿勢を出せない状態を再現する。
function withholdingFrame(): XRFrame {
  return {
    getPose() {
      throw new DOMException("Poses cannot be given out for the current state.", "SecurityError");
    },
  } as unknown as XRFrame;
}

// requestAnimationFrame とイベントを、手で起こせるセッション。
class FakeSession extends EventTarget {
  callbacks: XRFrameRequestCallback[] = [];

  requestAnimationFrame(callback: XRFrameRequestCallback): number {
    this.callbacks.push(callback);
    return this.callbacks.length;
  }
}

const SPACE = {} as XRSpace;

describe("tolerateWithheldPoses", () => {
  it("フレームの処理で姿勢が出なくても、例外にせず、姿勢が無いものとして渡す", () => {
    const session = new FakeSession();
    tolerateWithheldPoses(session as unknown as XRSession);
    let pose: XRPose | undefined | null;
    session.requestAnimationFrame((_time, frame) => {
      pose = frame.getPose(SPACE, SPACE);
    });
    session.callbacks[0]?.(0, withholdingFrame());
    expect(pose).toBeNull();
  });

  it("入力のイベントでも、あとから登録したリスナーへ、例外を投げないフレームを渡す", () => {
    const session = new FakeSession();
    tolerateWithheldPoses(session as unknown as XRSession);
    let called = false;
    session.addEventListener("select", (event) => {
      const { frame } = event as XRInputSourceEvent;
      expect(frame.getPose(SPACE, SPACE)).toBeNull();
      called = true;
    });
    session.dispatchEvent(Object.assign(new Event("select"), { frame: withholdingFrame() }));
    expect(called).toBe(true);
  });

  it("姿勢が出る状態では、そのまま返す", () => {
    const session = new FakeSession();
    tolerateWithheldPoses(session as unknown as XRSession);
    const given = {} as XRPose;
    const frame = { getPose: () => given } as unknown as XRFrame;
    let pose: XRPose | undefined;
    session.requestAnimationFrame((_time, received) => {
      pose = received.getPose(SPACE, SPACE);
    });
    session.callbacks[0]?.(0, frame);
    expect(pose).toBe(given);
  });
});

const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158.0.0.0";
const HEADSET = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/158.0.0.0";

function sessionWith(enabledFeatures: string[] | undefined): XRSession {
  return { enabledFeatures } as unknown as XRSession;
}

describe("needsClassicLayer", () => {
  it("Windows で layers が許可されていなければ、従来のレイヤーを使う", () => {
    expect(needsClassicLayer(sessionWith(["local", "viewer", "local-floor"]), WINDOWS)).toBe(true);
  });

  it("Windows でも layers が許可されていれば、変えない", () => {
    expect(needsClassicLayer(sessionWith(["local", "layers"]), WINDOWS)).toBe(false);
  });

  it("許可された機能が分からない Windows のブラウザでは、従来のレイヤーを使う", () => {
    expect(needsClassicLayer(sessionWith(undefined), WINDOWS)).toBe(true);
  });

  it("単体で動くヘッドセットでは、layers が許可されていなくても変えない", () => {
    expect(needsClassicLayer(sessionWith(["local", "local-floor"]), HEADSET)).toBe(false);
  });
});
