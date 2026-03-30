/**
 * useAudioCapture — Browser microphone capture for Audio2Face pipeline.
 *
 * Captures mono 16kHz Float32 audio from the user's microphone using
 * the Web Audio API, buffers into configurable-length chunks, and
 * delivers them via callback for streaming to the A2F inference server.
 *
 * Requirements:
 *   - 16 kHz mono (NVIDIA Audio2Face input spec)
 *   - 1-second chunks by default (16 000 samples per chunk)
 *   - No external dependencies — standard Web Audio API only
 *
 * Usage:
 *   const { start, stop, isRecording, error } = useAudioCapture();
 *   await start({
 *     sampleRate: 16000,
 *     chunkSizeMs: 1000,
 *     onChunk: (samples) => ws.send(samples.buffer),
 *   });
 */

import { useCallback, useRef, useState } from 'react';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface AudioCaptureConfig {
  /** Target sample rate in Hz. Audio2Face requires 16 000. */
  sampleRate: number;
  /** Duration of each chunk in milliseconds (default 1 000 = 1 s). */
  chunkSizeMs: number;
  /** Called each time a full chunk of mono Float32 samples is ready. */
  onChunk: (samples: Float32Array) => void;
}

export interface AudioCaptureHandle {
  /** Request mic permission, start capturing, and begin chunking. */
  start: (config: AudioCaptureConfig) => Promise<void>;
  /** Stop capturing and release all resources. */
  stop: () => void;
  /** Whether audio is currently being captured. */
  isRecording: boolean;
  /** Last error encountered (permission denied, etc.). */
  error: string | null;
}

// ---------------------------------------------------------------------------
// Internal: linear interpolation resampler (native rate → target rate)
// ---------------------------------------------------------------------------

function downsample(
  buffer: Float32Array,
  nativeSampleRate: number,
  targetSampleRate: number,
): Float32Array {
  if (nativeSampleRate === targetSampleRate) return buffer;
  const ratio = nativeSampleRate / targetSampleRate;
  const outLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const srcIndex = i * ratio;
    const lo = Math.floor(srcIndex);
    const hi = Math.min(lo + 1, buffer.length - 1);
    const frac = srcIndex - lo;
    result[i] = buffer[lo] * (1 - frac) + buffer[hi] * frac;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * React hook that captures microphone audio and delivers it as 16 kHz
 * mono Float32 chunks suitable for NVIDIA Audio2Face inference.
 */
export function useAudioCapture(): AudioCaptureHandle {
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refs survive across renders without triggering re-renders.
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | ScriptProcessorNode | null>(null);
  const accumulatorRef = useRef<Float32Array>(new Float32Array(0));
  const configRef = useRef<AudioCaptureConfig | null>(null);

  // ------------------------------------------------------------------
  // stop()
  // ------------------------------------------------------------------
  const stop = useCallback(() => {
    // Disconnect audio nodes
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }

    // Close AudioContext
    if (contextRef.current && contextRef.current.state !== 'closed') {
      contextRef.current.close().catch(() => {});
      contextRef.current = null;
    }

    // Stop all media tracks (releases mic)
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    accumulatorRef.current = new Float32Array(0);
    configRef.current = null;
    setIsRecording(false);
  }, []);

  // ------------------------------------------------------------------
  // start()
  // ------------------------------------------------------------------
  const start = useCallback(async (config: AudioCaptureConfig) => {
    // Guard: already recording
    if (isRecording) return;

    setError(null);
    configRef.current = config;

    const targetRate = config.sampleRate;
    const chunkSamples = Math.round((targetRate * config.chunkSizeMs) / 1000);

    try {
      // 1. Get microphone stream (mono preferred)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: { ideal: targetRate },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // 2. Create AudioContext (browser may give us a higher native rate)
      const audioCtx = new AudioContext({ sampleRate: targetRate });
      contextRef.current = audioCtx;

      const nativeRate = audioCtx.sampleRate;
      const source = audioCtx.createMediaStreamSource(stream);

      // ---------------------------------------------------------------
      // Accumulate resampled samples and emit full chunks.
      // ---------------------------------------------------------------
      const flush = (inputBuffer: Float32Array) => {
        const resampled = downsample(inputBuffer, nativeRate, targetRate);

        // Append to accumulator
        const prev = accumulatorRef.current;
        const combined = new Float32Array(prev.length + resampled.length);
        combined.set(prev);
        combined.set(resampled, prev.length);
        accumulatorRef.current = combined;

        // Emit complete chunks
        while (accumulatorRef.current.length >= chunkSamples) {
          const chunk = accumulatorRef.current.slice(0, chunkSamples);
          accumulatorRef.current = accumulatorRef.current.slice(chunkSamples);
          config.onChunk(chunk);
        }
      };

      // ---------------------------------------------------------------
      // Prefer AudioWorklet; fall back to (deprecated) ScriptProcessor.
      // ---------------------------------------------------------------
      const BUFFER_SIZE = 4096; // ScriptProcessor buffer

      if (typeof AudioWorkletNode !== 'undefined' && audioCtx.audioWorklet) {
        try {
          // Inline worklet processor as a blob URL (no separate file needed).
          const processorCode = `
class AudioCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0) {
      this.port.postMessage({ samples: input[0] });
    }
    return true;
  }
}
registerProcessor('audio-capture-processor', AudioCaptureProcessor);
`;
          const blob = new Blob([processorCode], { type: 'application/javascript' });
          const url = URL.createObjectURL(blob);

          await audioCtx.audioWorklet.addModule(url);
          URL.revokeObjectURL(url);

          const worklet = new AudioWorkletNode(audioCtx, 'audio-capture-processor');
          worklet.port.onmessage = (event: MessageEvent) => {
            const samples = event.data?.samples as Float32Array | undefined;
            if (samples) flush(samples);
          };

          source.connect(worklet);
          worklet.connect(audioCtx.destination); // needed to keep graph alive
          workletNodeRef.current = worklet;
        } catch {
          // AudioWorklet failed (e.g. insecure context). Fall back.
          setupScriptProcessor(source, audioCtx, BUFFER_SIZE, flush);
        }
      } else {
        setupScriptProcessor(source, audioCtx, BUFFER_SIZE, flush);
      }

      setIsRecording(true);
    } catch (err: unknown) {
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Please allow microphone access and try again.'
          : err instanceof Error
            ? err.message
            : 'Failed to start audio capture';
      setError(message);
      stop();
    }
  }, [isRecording, stop]);

  return { start, stop, isRecording, error };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Fallback for browsers that do not support AudioWorklet. */
function setupScriptProcessor(
  source: MediaStreamAudioSourceNode,
  audioCtx: AudioContext,
  bufferSize: number,
  flush: (samples: Float32Array) => void,
): ScriptProcessorNode {
  // eslint-disable-next-line deprecation/deprecation
  const processor = audioCtx.createScriptProcessor(bufferSize, 1, 1);
  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    const input = event.inputBuffer.getChannelData(0);
    // Copy to avoid referencing the reusable internal buffer
    flush(new Float32Array(input));
  };
  source.connect(processor);
  processor.connect(audioCtx.destination);
  return processor;
}
