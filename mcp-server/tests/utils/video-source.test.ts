import { describe, it, expect } from "vitest";
import { writeFileSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { isYouTubeUrl, resolveVideoInput, validateVideoPath } from "../../src/utils/video-source.js";

describe("video source resolution", () => {
  it("recognizes supported YouTube URL forms", () => {
    expect(isYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(true);
    expect(isYouTubeUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(true);
    expect(isYouTubeUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe(true);
    expect(isYouTubeUrl("https://www.youtube.com/live/dQw4w9WgXcQ")).toBe(true);
    expect(isYouTubeUrl("https://example.com/video.mp4")).toBe(false);
    expect(isYouTubeUrl("/tmp/video.mp4")).toBe(false);
  });

  it("validates local file paths", () => {
    const file = join(tmpdir(), `cvv-video-source-${Date.now()}.mp4`);
    writeFileSync(file, "not a real video, just a path validation fixture");
    try {
      expect(validateVideoPath(file)).toBe(file);
    } finally {
      rmSync(file, { force: true });
    }
  });

  it("rejects non-YouTube URL inputs before download", async () => {
    await expect(resolveVideoInput("https://example.com/video.mp4")).rejects.toThrow(
      "YouTube URLs only",
    );
  });
});
