import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { blobSha } from "../../src/readme/repository";

describe("blobSha", () => {
  it("git が blob に付ける SHA と同じ値になる", () => {
    const content = Buffer.from("# 見本\n\n- a\n", "utf8");
    const expected = execFileSync("git", ["hash-object", "--stdin"], { input: content })
      .toString()
      .trim();
    expect(blobSha(content)).toBe(expected);
  });
});
