/**
 * Bounded, in-memory PCM collector for optional pronunciation analysis.
 *
 * This module deliberately has no persistence or network code. Callers must only
 * append learner-speech chunks after explicit opt-in. Audio is copied into owned
 * buffers, capped by sample count, and erased by clear().
 */
export const PRONUNCIATION_SAMPLE_RATE = 16_000;
export const MAX_PRONUNCIATION_SECONDS = 30;
export const MAX_PRONUNCIATION_SAMPLES =
  PRONUNCIATION_SAMPLE_RATE * MAX_PRONUNCIATION_SECONDS;

export class PronunciationAudioBuffer {
  private readonly enabled: boolean;
  private readonly chunks: Int16Array[] = [];
  private sampleCount = 0;

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  public append(
    samples: Int16Array,
    options: { learnerSpeaking: boolean; muted: boolean; coachSpeaking: boolean },
  ): number {
    if (
      !this.enabled ||
      !options.learnerSpeaking ||
      options.muted ||
      options.coachSpeaking ||
      samples.length === 0 ||
      this.sampleCount >= MAX_PRONUNCIATION_SAMPLES
    ) {
      return 0;
    }

    const remaining = MAX_PRONUNCIATION_SAMPLES - this.sampleCount;
    const acceptedLength = Math.min(samples.length, remaining);
    if (acceptedLength <= 0) return 0;

    // Copy only the accepted range so caller-owned audio can be released immediately.
    this.chunks.push(samples.slice(0, acceptedLength));
    this.sampleCount += acceptedLength;
    return acceptedLength;
  }

  public get durationSeconds(): number {
    return this.sampleCount / PRONUNCIATION_SAMPLE_RATE;
  }

  public get isEmpty(): boolean {
    return this.sampleCount === 0;
  }

  public get isAtLimit(): boolean {
    return this.sampleCount >= MAX_PRONUNCIATION_SAMPLES;
  }

  public toInt16Array(): Int16Array {
    const result = new Int16Array(this.sampleCount);
    let offset = 0;
    for (const chunk of this.chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }

  public clear(): void {
    // Zero owned samples before releasing references.
    for (const chunk of this.chunks) chunk.fill(0);
    this.chunks.length = 0;
    this.sampleCount = 0;
  }
}
