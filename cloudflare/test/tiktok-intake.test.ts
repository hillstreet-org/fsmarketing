import { describe, expect, it } from "vitest";
import { csvCell, parseTikTokVideoUrl, resolveTikTokTitle } from "../src/index";

describe("authorized TikTok metadata intake", () => {
  it("accepts canonical public TikTok video URLs only", () => {
    expect(parseTikTokVideoUrl("https://www.tiktok.com/@creator/video/123456789?lang=en")).toEqual({
      videoId: "123456789",
      canonicalUrl: "https://www.tiktok.com/@creator/video/123456789",
    });
    expect(parseTikTokVideoUrl("https://tiktok.com/@creator/video/123456789/")?.videoId).toBe("123456789");
  });

  it("rejects short links, non-TikTok hosts, non-HTTPS URLs and non-video paths", () => {
    expect(parseTikTokVideoUrl("https://vm.tiktok.com/abc/")).toBeNull();
    expect(parseTikTokVideoUrl("https://tiktok.com.evil.example/@creator/video/123")).toBeNull();
    expect(parseTikTokVideoUrl("http://www.tiktok.com/@creator/video/123")).toBeNull();
    expect(parseTikTokVideoUrl("https://www.tiktok.com/@creator")).toBeNull();
  });

  it("quotes CSV values and neutralizes spreadsheet formulas", () => {
    expect(csvCell('hello,"world"')).toBe('"hello,""world"""');
    expect(csvCell("=IMPORTXML(1)")).toBe('"\'=IMPORTXML(1)"');
    expect(csvCell("normal")).toBe('"normal"');
  });
});
