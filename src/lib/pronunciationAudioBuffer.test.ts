import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_PRONUNCIATION_SAMPLES,
  PronunciationAudioBuffer,
} from './pronunciationAudioBuffer.ts';

const learnerSpeech = { learnerSpeaking: true, muted: false, coachSpeaking: false };

test('opt-out collector never captures audio', () => {
  const buffer = new PronunciationAudioBuffer(false);
  assert.equal(buffer.append(new Int16Array(1600).fill(7), learnerSpeech), 0);
  assert.equal(buffer.isEmpty, true);
  assert.equal(buffer.durationSeconds, 0);
});

test('collector ignores non-learner, muted, and coach-speaking chunks', () => {
  const buffer = new PronunciationAudioBuffer(true);
  const samples = new Int16Array(1600).fill(7);
  assert.equal(buffer.append(samples, { ...learnerSpeech, learnerSpeaking: false }), 0);
  assert.equal(buffer.append(samples, { ...learnerSpeech, muted: true }), 0);
  assert.equal(buffer.append(samples, { ...learnerSpeech, coachSpeaking: true }), 0);
  assert.equal(buffer.isEmpty, true);
});

test('collector copies accepted chunks and preserves sample values', () => {
  const buffer = new PronunciationAudioBuffer(true);
  const samples = new Int16Array([1, 2, 3, 4]);
  assert.equal(buffer.append(samples, learnerSpeech), 4);
  samples.fill(99);
  assert.deepEqual(Array.from(buffer.toInt16Array()), [1, 2, 3, 4]);
  assert.equal(buffer.durationSeconds, 4 / 16000);
});

test('collector enforces the 30-second cap across many chunks', () => {
  const buffer = new PronunciationAudioBuffer(true);
  const chunk = new Int16Array(4096).fill(12);
  let accepted = 0;
  while (!buffer.isAtLimit) accepted += buffer.append(chunk, learnerSpeech);
  assert.equal(accepted, MAX_PRONUNCIATION_SAMPLES);
  assert.equal(buffer.durationSeconds, 30);
  assert.equal(buffer.append(chunk, learnerSpeech), 0);
  assert.equal(buffer.toInt16Array().length, MAX_PRONUNCIATION_SAMPLES);
});

test('collector clears owned samples and can be reused', () => {
  const buffer = new PronunciationAudioBuffer(true);
  buffer.append(new Int16Array([5, 6, 7]), learnerSpeech);
  const snapshot = buffer.toInt16Array();
  buffer.clear();
  assert.equal(buffer.isEmpty, true);
  assert.equal(buffer.durationSeconds, 0);
  assert.deepEqual(Array.from(snapshot), [5, 6, 7]);
  assert.equal(buffer.append(new Int16Array([8]), learnerSpeech), 1);
});
