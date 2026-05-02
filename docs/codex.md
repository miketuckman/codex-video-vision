# Codex Setup

This fork keeps the upstream MCP server mostly intact and adds Codex-facing setup, skill, and plugin metadata.

## What Works Today

- The MCP server is a Node.js stdio server.
- Codex can launch stdio MCP servers from `~/.codex/config.toml`.
- The server returns text content plus JPEG image content for extracted video frames.
- YouTube URLs are downloaded through `yt-dlp` and then analyzed through the same local video pipeline.
- YouTube subtitles or auto-captions are used before local/API transcription when they are available and cover enough of the video.
- Local Whisper is the recommended first backend for privacy and reliability.

## Local Clone Setup

```bash
git clone https://github.com/miketuckman/codex-video-vision.git
cd codex-video-vision/mcp-server
npm ci
npm run build
npm test
```

Add this to `~/.codex/config.toml`, replacing the paths with your local clone path:

```toml
[mcp_servers.codex-video-vision]
command = "node"
args = ["/Users/michaeltuckman/Desktop/Projects/codex-video-vision/mcp-server/dist/index.js"]
cwd = "/Users/michaeltuckman/Desktop/Projects/codex-video-vision/mcp-server"
startup_timeout_sec = 30
tool_timeout_sec = 600
```

Reload MCP servers or restart Codex after changing config.

## npm Fallback

The fork is not yet published as `codex-video-vision` on npm. For no-build installs, use the upstream published package:

```toml
[mcp_servers.codex-video-vision]
command = "npx"
args = ["-y", "claude-video-vision@latest"]
startup_timeout_sec = 30
tool_timeout_sec = 600
```

## Install The Skill

Copy or symlink `skills/video-perception/` into your Codex skills directory:

```bash
mkdir -p ~/.codex/skills
ln -s /Users/michaeltuckman/Desktop/Projects/codex-video-vision/skills/video-perception ~/.codex/skills/video-perception
```

The skill triggers when you mention common video extensions such as `.mp4`, `.mov`, `.avi`, `.mkv`, and `.webm`.

## Recommended First Configuration

Use the `video_configure` MCP tool:

```json
{
  "backend": "local",
  "whisper_engine": "cpp",
  "whisper_model": "auto",
  "whisper_at": false,
  "frame_mode": "images",
  "frame_resolution": 512,
  "default_fps": "auto",
  "max_frames": 100,
  "enable_index": false,
  "session_max_age_days": 7
}
```

Keep `enable_index` off until session-cache follow-up behavior is verified in your Codex environment.

## Verification Checklist

1. Run `video_setup` with backend `local`.
2. Run `video_info` against `mcp-server/tests/fixtures/test-3s.mp4`.
3. Run `video_watch` against the fixture with `skip_audio: true`.
4. Confirm Codex receives at least one frame as an image.
5. Run one real video with audio after local Whisper is configured.
6. Run one YouTube URL after confirming `yt-dlp` is installed.

## Workflow Guidance

For videos longer than 30 seconds:

1. Call `video_info`. For YouTube, pass the URL directly as `path`.
2. Call `video_analyze` with `scene_changes`, `silence`, and `transcription` when audio is present.
3. Use analysis and transcript timestamps to choose low-FPS broad segments and high-FPS short drill-down windows.
4. Call `video_watch` with `view_sample` for long videos.
5. Call `video_detail` for 3-5 second moments that need closer inspection.

This keeps token usage under control while preserving visual detail where it matters.

## YouTube URL Support

You can ask Codex to analyze or summarize a YouTube video by URL:

```text
Analyze and summarize https://www.youtube.com/watch?v=...
```

Supported URL forms include:

- `https://www.youtube.com/watch?v=...`
- `https://youtu.be/...`
- `https://www.youtube.com/shorts/...`
- `https://www.youtube.com/live/...`

The MCP server uses `yt-dlp` to download the video to `~/.claude-video-vision/downloads/`.
Tool responses include source context from YouTube metadata, including title, channel,
duration, upload date, view count, selected caption track, and a truncated description when available.
Install it if `video_setup` reports it missing:

```bash
brew install yt-dlp
```

### Transcript Order

For YouTube URLs, Codex Video Vision uses this order:

1. Prefer manual YouTube subtitles when an English track is available.
2. Use YouTube automatic captions when manual subtitles are not available.
3. Fall back to the configured audio backend when captions are missing, empty, or cover too little of a longer video.

The audio result labels the source:

- `transcription_source: "youtube_subtitles"` for manual subtitles.
- `transcription_source: "youtube_auto_captions"` for YouTube auto-captions.
- Backend-specific labels for fallback transcription.

This matters because manual subtitles are usually stronger evidence than auto-captions, while auto-captions are still much faster and cheaper than Whisper/API transcription.
