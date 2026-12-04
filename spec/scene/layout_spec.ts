import { describe, expect, it } from "vitest";
import { arrange, facingYaw, onFloor, panelPosition, tracePath } from "../../src/scene/layout";
import { DIMENSIONS } from "../../src/scene/models";

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

describe("arrange", () => {
  it("パネルが無ければ空を返す", () => {
    expect(arrange([], DIMENSIONS)).toEqual([]);
  });

  it("位置のヒントに間隔を掛けた角度に置く", () => {
    expect(arrange([0, -1, -2, 1, 2], DIMENSIONS)).toEqual([
      { angle: 0, lift: 0 },
      { angle: -20, lift: 0 },
      { angle: -40, lift: 0 },
      { angle: 20, lift: 0 },
      { angle: 40, lift: 0 },
    ]);
  });

  it("広がりがちょうど上限のあいだは 1 段に並べる", () => {
    const placements = arrange(range(-2, 8), DIMENSIONS);
    expect(placements.every((placement) => placement.lift === 0)).toBe(true);
    expect(placements[placements.length - 1]?.angle).toBe(160);
  });

  it("広がりが上限を超えたら 2 段に分け、上限に収める", () => {
    const placements = arrange(range(-2, 9), DIMENSIONS);
    const angles = placements.map((placement) => placement.angle);
    expect(Math.max(...angles) - Math.min(...angles)).toBeLessThanOrEqual(DIMENSIONS.maxSpan);
    expect(new Set(placements.map((placement) => placement.lift)).size).toBe(3);
  });

  it("2 段に分けても、正面のパネルは中央に 1 枚で残る", () => {
    const slots = range(-2, 9);
    const placements = arrange(slots, DIMENSIONS);
    expect(placements[slots.indexOf(0)]).toEqual({ angle: 0, lift: 0 });
  });

  it("2 段では、正面に近いものから上段、下段の順に同じ角度へ置く", () => {
    const slots = range(-2, 9);
    const placements = arrange(slots, DIMENSIONS);
    const at = (slot: number) => placements[slots.indexOf(slot)];
    expect(at(1)?.angle).toBe(20);
    expect(at(2)?.angle).toBe(20);
    expect(at(1)?.lift).toBeGreaterThan(0);
    expect(at(2)?.lift).toBe(-(at(1)?.lift ?? 0));
    expect(at(3)?.angle).toBe(40);
    expect(at(-1)?.angle).toBe(-20);
  });

  it("2 段のパネルどうしは、縦に重ならない", () => {
    const slots = range(-2, 9);
    const placements = arrange(slots, DIMENSIONS);
    const upper = placements[slots.indexOf(1)]?.lift ?? 0;
    const lower = placements[slots.indexOf(2)]?.lift ?? 0;
    expect(upper - lower).toBeGreaterThanOrEqual(DIMENSIONS.panelHeight);
  });
});

describe("位置の計算", () => {
  it("正面は -Z、右は +X である", () => {
    const front = onFloor(0, 2);
    expect(front.x).toBeCloseTo(0);
    expect(front.z).toBeCloseTo(-2);
    const right = onFloor(90, 2);
    expect(right.x).toBeCloseTo(2);
    expect(right.z).toBeCloseTo(0);
  });

  it("パネルは半径の位置に、中心の高さに段のずれを足して置く", () => {
    const position = panelPosition({ angle: 90, lift: 0.3 }, 2.4, 1.5);
    expect(position.x).toBeCloseTo(2.4);
    expect(position.y).toBeCloseTo(1.8);
  });

  it("右のパネルは、利用者のほうを向くよう左へ回す", () => {
    expect(facingYaw(90)).toBeCloseTo(-Math.PI / 2);
  });
});

describe("tracePath", () => {
  it("床の上を通ってパネルの真下へ行き、パネルの下の辺まで上がる", () => {
    const path = tracePath({ angle: 40, lift: 0 }, DIMENSIONS, 1.5);
    const foot = onFloor(40, DIMENSIONS.radius);
    const last = path[path.length - 1];
    const below = path[path.length - 2];
    expect(path.slice(0, -1).every((point) => point.y === 0)).toBe(true);
    expect(below?.x).toBeCloseTo(foot.x);
    expect(below?.z).toBeCloseTo(foot.z);
    expect(last?.x).toBeCloseTo(foot.x);
    expect(last?.y).toBeCloseTo(1.5 - DIMENSIONS.panelHeight / 2);
  });
});
