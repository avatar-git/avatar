/**
 * Video Ingest Service — Extract frames from uploaded video files.
 *
 * Uses fluent-ffmpeg + ffmpeg-static for cross-platform video decoding.
 * Extracts frames at 2fps (configurable) as JPEGs to a temp directory.
 *
 * Pipeline position: POST /v1/chat/generate → ingestVideo() → selectKeyFrames() → fuseIdentity()
 */

import ffmpeg from "fluent-ffmpeg";
import ffmpegStatic from "ffmpeg-static";
import ffprobeInstaller from "@ffprobe-installer/ffprobe";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { promisify } from "util";

const mkdtemp = promisify(fs.mkdtemp);
const writeFile = promisify(fs.writeFile);
const readdir = promisify(fs.readdir);
const readFile = promisify(fs.readFile);
const rm = promisify(fs.rm);

// Configure ffmpeg binary paths (auto-resolved per platform)
if (ffmpegStatic) {
  ffmpeg.setFfmpegPath(ffmpegStatic);
}
ffmpeg.setFfprobePath(ffprobeInstaller.path);

export interface VideoMetadata {
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  sizeBytes: number;
}

export interface ExtractedFrame {
  /** Frame index (0-based) */
  index: number;
  /** Timestamp in seconds */
  timestampSeconds: number;
  /** JPEG buffer of the extracted frame */
  jpegBuffer: Buffer;
  /** Frame width */
  width: number;
  /** Frame height */
  height: number;
}

export interface IngestResult {
  frames: ExtractedFrame[];
  metadata: VideoMetadata;
  /** First frame as poster/thumbnail */
  posterFrame: Buffer;
  /** Temp directory path — caller must clean up via cleanupTempDir() */
  tempDir: string;
}

/**
 * Safely parse an ffprobe r_frame_rate string (e.g. "30/1", "24000/1001")
 * without using eval(). Returns a numeric FPS value, defaulting to 30.
 */
function parseFrameRate(rateStr: string): number {
  const parts = rateStr.split('/');
  if (parts.length === 2) {
    const num = parseInt(parts[0], 10);
    const den = parseInt(parts[1], 10);
    if (!isNaN(num) && !isNaN(den) && den !== 0) return num / den;
  }
  const parsed = parseFloat(rateStr);
  return isNaN(parsed) ? 30 : parsed;
}

/**
 * Probe video metadata using ffprobe.
 */
function probeVideo(videoPath: string): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoPath, (err, data) => {
      if (err) return reject(new Error(`ffprobe failed: ${err.message}`));

      const videoStream = data.streams.find((s) => s.codec_type === "video");
      if (!videoStream) return reject(new Error("No video stream found"));

      const duration = data.format.duration ?? 0;
      const fps =
        videoStream.r_frame_rate
          ? parseFrameRate(videoStream.r_frame_rate)
          : 30;

      resolve({
        durationSeconds: duration,
        width: videoStream.width ?? 0,
        height: videoStream.height ?? 0,
        fps: Math.round(fps),
        codec: videoStream.codec_name ?? "unknown",
        sizeBytes: data.format.size ?? 0,
      });
    });
  });
}

/**
 * Extract frames from a video buffer at the specified FPS.
 *
 * @param videoBuffer - Raw video file buffer (.mp4, .webm, .mov)
 * @param opts - Extraction options
 * @returns Extracted frames with metadata
 * @throws Error if video is invalid, too long, or contains no video stream
 */
export async function ingestVideo(
  videoBuffer: Buffer,
  opts: {
    /** Extraction rate in frames per second (default: 2) */
    extractFps?: number;
    /** Maximum video duration in seconds (default: 30) */
    maxDurationSeconds?: number;
    /** Maximum number of frames to extract (default: 60) */
    maxFrames?: number;
  } = {}
): Promise<IngestResult> {
  const extractFps = opts.extractFps ?? 2;
  const maxDuration = opts.maxDurationSeconds ?? 30;
  const maxFrames = opts.maxFrames ?? 60;

  // Create temp directory for this ingest job
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "morphaze-video-"));
  const videoPath = path.join(tempDir, "input.mp4");
  const framesDir = path.join(tempDir, "frames");
  fs.mkdirSync(framesDir, { recursive: true });

  try {
    // Write video buffer to temp file
    await writeFile(videoPath, videoBuffer);

    // Probe metadata
    const metadata = await probeVideo(videoPath);

    // Validate duration
    if (metadata.durationSeconds > maxDuration) {
      throw new Error(
        `Video too long: ${metadata.durationSeconds.toFixed(1)}s exceeds maximum ${maxDuration}s`
      );
    }

    if (metadata.durationSeconds < 0.5) {
      throw new Error("Video too short: minimum 0.5 seconds");
    }

    // Extract frames at specified FPS
    await new Promise<void>((resolve, reject) => {
      ffmpeg(videoPath)
        .outputOptions([
          `-vf`, `fps=${extractFps}`,
          `-frames:v`, `${maxFrames}`,
          `-q:v`, `2`, // High quality JPEG
        ])
        .output(path.join(framesDir, "frame_%04d.jpg"))
        .on("end", () => resolve())
        .on("error", (err) => reject(new Error(`ffmpeg extraction failed: ${err.message}`)))
        .run();
    });

    // Read extracted frames
    const frameFiles = (await readdir(framesDir))
      .filter((f) => f.endsWith(".jpg"))
      .sort();

    const frames: ExtractedFrame[] = [];
    for (let i = 0; i < frameFiles.length; i++) {
      const framePath = path.join(framesDir, frameFiles[i]);
      const jpegBuffer = await readFile(framePath);

      frames.push({
        index: i,
        timestampSeconds: i / extractFps,
        jpegBuffer,
        width: metadata.width,
        height: metadata.height,
      });
    }

    if (frames.length === 0) {
      throw new Error("No frames extracted from video — file may be corrupt or contain no video");
    }

    const posterFrame = frames[0].jpegBuffer;

    console.log(
      `  [VIDEO] Extracted ${frames.length} frames from ${metadata.durationSeconds.toFixed(1)}s ` +
      `${metadata.codec} video (${metadata.width}×${metadata.height} @ ${metadata.fps}fps)`
    );

    return { frames, metadata, posterFrame, tempDir };
  } catch (err) {
    // Clean up on error
    await cleanupTempDir(tempDir);
    throw err;
  }
}

/**
 * Clean up the temporary directory created by ingestVideo().
 * Call this in a finally block after processing is complete.
 */
export async function cleanupTempDir(tempDir: string): Promise<void> {
  try {
    await rm(tempDir, { recursive: true, force: true });
  } catch {
    // Swallow cleanup errors
  }
}
