import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildComprehensiveTutorInstruction,
  getActivityModeGuidance,
  getCorrectionModeGuidance,
  getImmersionProfile,
  filterTranscriptOnlyAssessments,
} from './teachingEngine.ts';

const baseParams = {
  languageCode: 'en',
  currentLevel: 'A1' as const,
  targetLevel: 'B1' as const,
  explanationLanguage: 'ru' as const,
  tutorStyle: 'supportive' as const,
  speechPace: 'natural' as const,
  correctionMode: 'balanced',
  activityMode: 'free_conversation' as const,
};

test('voice-first instruction requires spoken responses and forbids typed answers', () => {
  const prompt = buildComprehensiveTutorInstruction(baseParams);
  assert.match(prompt, /VOICE-ONLY LEARNING RULE/i);
  assert.match(prompt, /Never ask the learner to type/i);
  assert.match(prompt, /spoken prompts, listening checks, oral repetition/i);
});

test('tutor instruction prioritizes accurate corrections and prohibits invented mistakes', () => {
  const prompt = buildComprehensiveTutorInstruction(baseParams);
  assert.match(prompt, /ERROR INTEGRITY RULE/i);
  assert.match(prompt, /NEVER invent mistakes/i);
  assert.match(prompt, /valid regional, colloquial, or alternative expressions/i);
});

test('A0 immersion stays beginner-safe while C2 is full immersion', () => {
  const a0 = getImmersionProfile('A0');
  const c2 = getImmersionProfile('C2');
  assert.equal(a0.targetPct, 15);
  assert.equal(a0.explanationPct, 85);
  assert.match(a0.guidance, /zero prior knowledge/i);
  assert.equal(c2.targetPct, 100);
  assert.equal(c2.explanationPct, 0);
});

test('correction modes have distinct teaching behaviors', () => {
  assert.match(getCorrectionModeGuidance('immersion'), /uninterrupted flow/i);
  assert.match(getCorrectionModeGuidance('balanced'), /at most 1 high-value real correction/i);
  assert.match(getCorrectionModeGuidance('intensive'), /Proactively catch real grammar/i);
});

test('activity modes produce distinct spoken-practice guidance', () => {
  assert.match(getActivityModeGuidance('debate', 'English'), /two genuine viewpoints/i);
  assert.match(getActivityModeGuidance('storytelling', 'English'), /What happened next/i);
  assert.match(getActivityModeGuidance('simulation', 'English'), /REAL-LIFE SIMULATION/i);
  assert.match(getActivityModeGuidance('free_conversation', 'English'), /FREE CONVERSATION/i);
});

test('session prompt carries the selected topic and learner objective', () => {
  const prompt = buildComprehensiveTutorInstruction({
    ...baseParams,
    topicTitle: 'At the airport',
    scenario: 'Check in for a flight',
    sessionObjective: 'Ask for help and understand directions',
  });
  assert.match(prompt, /At the airport/);
  assert.match(prompt, /Check in for a flight/);
  assert.match(prompt, /Ask for help and understand directions/);
});

test('text-only post-session analysis never persists pronunciation judgments', () => {
  const assessment = {
    errors: [
      { category: 'grammar' },
      { category: 'pronunciation' },
      { category: 'naturalness' },
    ],
    skillUpdates: [
      { domain: 'grammar' },
      { domain: 'pronunciation' },
      { domain: 'speaking' },
    ],
  };

  const filtered = filterTranscriptOnlyAssessments(assessment, true);
  assert.deepEqual(filtered.errors.map((item) => item.category), ['grammar', 'naturalness']);
  assert.deepEqual(filtered.skillUpdates.map((item) => item.domain), ['grammar', 'speaking']);
});

test('low-signal sessions do not change persistent grammar skill estimates', () => {
  const assessment = {
    errors: [{ category: 'grammar' }],
    skillUpdates: [{ domain: 'grammar' }, { domain: 'speaking' }],
  };

  const filtered = filterTranscriptOnlyAssessments(assessment, false);
  assert.deepEqual(filtered.errors.map((item) => item.category), ['grammar']);
  assert.deepEqual(filtered.skillUpdates.map((item) => item.domain), ['speaking']);
});
