import { describe, expect, it } from "vitest";
import { detectTxtEncoding } from "../src/convert/encoding.js";
import { calibreArgs } from "../src/convert/formats.js";
import { validateSource } from "../src/convert/validate.js";
import { drmEpub, minimalEpub } from "./helpers.js";

describe("input checks", () => {
  it("accepts a minimal epub and rejects drm", () => {
    expect(validateSource("epub", minimalEpub())).toEqual({ ok: true });
    expect(validateSource("epub", drmEpub())).toEqual({ ok: false, code: "drm_protected" });
    expect(validateSource("epub", Buffer.from("not a zip"))).toEqual({ ok: false, code: "invalid_file" });
  });

  it("detects txt encoding and keeps the MOBI6 flag", () => {
    expect(detectTxtEncoding(Buffer.from("hello"))).toBe("utf-8");
    expect(detectTxtEncoding(Buffer.from([0xd6, 0xd0, 0xce, 0xc4]))).toBe("gb18030");
    expect(calibreArgs("epub", "mobi")).toEqual(["source.epub", "out.mobi", "--mobi-file-type", "old"]);
  });
});
