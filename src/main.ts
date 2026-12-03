// ブラウザ側の composition root。
//
// いまあるのは、立方体が 1 つある空間を表示し、VR に入って光線で選ぶところまでである
// （仕様書 11.1）。内容の生成（11.2）と空間の実装（11.3）は、ここへ足していく。
// コンテキストの分け方と依存の向きは docs/architecture.md にある。
import "./style.css";
import { ErrorUsecase } from "./error/usecase";
import { XrEntry } from "./page/xr_entry";
import { hasWebGl2, prefersReducedMotion, xrSystem } from "./runtime/capability";
import { createRenderer, fitToWindow, startLoop, stopLoop } from "./runtime/renderer";
import { CubeStage } from "./scene/cube";
import { WebXrInputRepository, WebXrSessionRepository } from "./xr/repository";
import { XrUsecase } from "./xr/usecase";

function element<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`index.html に ${selector} が無い`);
  return found;
}

function boot(): void {
  // WebGL2 が無い環境では何もしない。HTML の内容がそのまま残る（仕様書 2.1）。
  if (!hasWebGl2()) return;

  const canvas = element<HTMLCanvasElement>("#stage");
  const entry = new XrEntry(
    element<HTMLButtonElement>("#xr-entry"),
    element<HTMLElement>("#xr-status"),
  );

  const renderer = createRenderer(canvas);
  const errors = new ErrorUsecase({
    collapse() {
      stopLoop(renderer);
      canvas.hidden = true;
      entry.hide();
    },
  });

  try {
    const stage = new CubeStage();
    const xr = new XrUsecase(
      new WebXrSessionRepository(xrSystem(), renderer),
      new WebXrInputRepository(renderer, stage.scene),
      stage,
      {
        onStateChange(state, kind) {
          entry.show(state);
          if (state === "active") stage.setFloorAtOrigin(kind === "local-floor");
          if (state === "idle") {
            stage.resetView();
            fitToWindow(renderer, stage.camera);
          }
        },
      },
    );

    entry.onClick(() => {
      const action = xr.state === "active" ? xr.exit() : xr.enter();
      action.catch((error: unknown) => {
        console.error(error);
        entry.showFailure();
      });
    });

    window.addEventListener("resize", () => fitToWindow(renderer, stage.camera));
    fitToWindow(renderer, stage.camera);

    const still = prefersReducedMotion();
    startLoop(renderer, stage.scene, stage.camera, (seconds) => {
      if (!still) stage.spin(seconds);
      xr.update();
    });
    canvas.hidden = false;

    xr.prepare().catch((error: unknown) => errors.fallBack(error));
  } catch (error) {
    errors.fallBack(error);
  }
}

boot();
