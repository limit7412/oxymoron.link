import { Ray, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CubeStage } from "../../src/scene/cube";

// 立方体は、原点から見て正面（-Z）の、目より少し低い位置にある。
const CUBE = new Vector3(0, 1.3, -1.5);
const EYE = new Vector3(0, 1.6, 0);

function rayToward(origin: Vector3, point: Vector3): Ray {
  return new Ray(origin.clone(), point.clone().sub(origin).normalize());
}

describe("CubeStage の当たり判定", () => {
  it("立方体へ向けた光線は当たる", () => {
    expect(new CubeStage().hit(rayToward(EYE, CUBE))).toBe(true);
  });

  it("立方体から外した光線は当たらない", () => {
    expect(new CubeStage().hit(rayToward(EYE, new Vector3(1, 1.3, -1.5)))).toBe(false);
  });

  it("立方体に背を向けた光線は当たらない", () => {
    expect(new CubeStage().hit(new Ray(EYE.clone(), new Vector3(0, 0, 1)))).toBe(false);
  });

  it("回したあとも、中心へ向けた光線は当たる", () => {
    const stage = new CubeStage();
    stage.spin(3);
    expect(stage.hit(rayToward(EYE, CUBE))).toBe(true);
  });

  it("原点が頭の位置にある基準空間では、立方体は視点の高さだけ下がる", () => {
    const stage = new CubeStage();
    stage.setFloorAtOrigin(false);
    const head = new Vector3(0, 0, 0);
    expect(stage.hit(rayToward(head, CUBE))).toBe(false);
    expect(stage.hit(rayToward(head, new Vector3(0, 1.3 - 1.6, -1.5)))).toBe(true);
  });
});

describe("CubeStage の強調と選択", () => {
  it("選択は呼ぶたびに切り替わる", () => {
    const stage = new CubeStage();
    stage.toggleSelected();
    expect(stage.selected).toBe(true);
    stage.toggleSelected();
    expect(stage.selected).toBe(false);
  });

  it("強調は渡した値になる", () => {
    const stage = new CubeStage();
    stage.setHovered(true);
    expect(stage.hovered).toBe(true);
    stage.setHovered(false);
    expect(stage.hovered).toBe(false);
  });
});
