import { execFile } from "child_process";
import { createHash } from "crypto";
import { existsSync, mkdirSync, statSync } from "fs";
import { homedir } from "os";
import { resolve, join } from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const DOWNLOADS_DIR = join(homedir(), ".claude-video-vision", "downloads");

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);

const MAX_DESCRIPTION_CHARS = 4000;

function validateRegularFile(filePath: string): string {
  if (!existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  const stat = statSync(filePath);
  if (!stat.isFile()) {
    throw new Error(`Path is not a regular file: ${filePath}`);
  }
  return filePath;
}

export interface VideoSourceMetadata {
  type: "youtube";
  url: string;
  title?: string;
  channel?: string;
  duration?: string;
  upload_date?: string;
  view_count?: number;
  description?: string;
}

export interface ResolvedVideoInput {
  path: string;
  source?: VideoSourceMetadata;
}

export function isYouTubeUrl(input: string): boolean {
  try {
    const url = new URL(input);
    return (url.protocol === "http:" || url.protocol === "https:") && YOUTUBE_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function validateVideoPath(inputPath: string): string {
  return validateRegularFile(resolve(inputPath));
}

function cachePrefixForUrl(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 12);
}

function truncateDescription(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (value.length <= MAX_DESCRIPTION_CHARS) return value;
  return `${value.slice(0, MAX_DESCRIPTION_CHARS)}\n\n[description truncated]`;
}

function findDownloadedPath(stdout: string): string | null {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (existsSync(line) && statSync(line).isFile()) {
      return line;
    }
  }

  return null;
}

async function downloadYouTubeVideo(url: string): Promise<string> {
  mkdirSync(DOWNLOADS_DIR, { recursive: true });

  const prefix = cachePrefixForUrl(url);
  const outputTemplate = `${prefix}-%(id)s.%(ext)s`;

  try {
    const { stdout } = await execFileAsync(
      "yt-dlp",
      [
        "--no-playlist",
        "--no-warnings",
        "--restrict-filenames",
        "--merge-output-format",
        "mp4",
        "-f",
        "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b",
        "--paths",
        DOWNLOADS_DIR,
        "-o",
        outputTemplate,
        "--print",
        "after_move:filepath",
        url,
      ],
      {
        timeout: 20 * 60 * 1000,
        maxBuffer: 10 * 1024 * 1024,
        encoding: "utf-8",
      },
    );

    const downloadedPath = findDownloadedPath(stdout);
    if (!downloadedPath) {
      throw new Error("yt-dlp completed but did not report a downloaded file path");
    }

    return validateRegularFile(downloadedPath);
  } catch (err: any) {
    const detail = err?.stderr || err?.message || String(err);
    throw new Error(`Failed to download YouTube video with yt-dlp: ${detail}`);
  }
}

async function fetchYouTubeMetadata(url: string): Promise<VideoSourceMetadata> {
  try {
    const { stdout } = await execFileAsync(
      "yt-dlp",
      ["--skip-download", "--no-playlist", "--dump-single-json", url],
      {
        timeout: 30_000,
        maxBuffer: 25 * 1024 * 1024,
        encoding: "utf-8",
      },
    );
    const data = JSON.parse(stdout) as Record<string, unknown>;
    return {
      type: "youtube",
      url,
      title: typeof data.title === "string" ? data.title : undefined,
      channel: typeof data.channel === "string" ? data.channel : undefined,
      duration: typeof data.duration_string === "string" ? data.duration_string : undefined,
      upload_date: typeof data.upload_date === "string" ? data.upload_date : undefined,
      view_count: typeof data.view_count === "number" ? data.view_count : undefined,
      description: truncateDescription(data.description),
    };
  } catch {
    return { type: "youtube", url };
  }
}

export async function resolveVideoInputDetailed(input: string): Promise<ResolvedVideoInput> {
  if (isYouTubeUrl(input)) {
    const [path, source] = await Promise.all([
      downloadYouTubeVideo(input),
      fetchYouTubeMetadata(input),
    ]);
    return { path, source };
  }

  if (/^https?:\/\//i.test(input)) {
    throw new Error("URL input currently supports YouTube URLs only. Download other videos locally first.");
  }

  return { path: validateVideoPath(input) };
}

export async function resolveVideoInput(input: string): Promise<string> {
  const resolvedInput = await resolveVideoInputDetailed(input);
  return resolvedInput.path;
}

export function getDownloadsDir(): string {
  return DOWNLOADS_DIR;
}
