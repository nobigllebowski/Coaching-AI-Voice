import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMultiSessionCefr,
  isQualifyingCefrSession,
} from './adaptiveLearning.ts';
import type { PracticeSessionRecord, CefrLevel } from '../types/domain.ts';

function session(
  id: string,
  level: CefrLevel,
  createdAt: string,
  overrides: Partial<PracticeSessionRecord> = {},
): PracticeSessionRecord {
  const analysis = {
    summary: 'A representative speaking session.',
    estimatedLevel: level,
    fluencyScore: 70,
    accuracyScore: 70,
    learnerWords: 70,
    userTurns: 4,
    avgWordsPerTurn: 17.5,
    errors: [],
  };
  return {
    id,
    userId: 'test-user',
    languageCode: 'en',
    topic: 'Everyday conversation',
    levelAtStart: 'A1',
    mode: 'gemini_live_voice',
    durationSeconds: 240,
    summary: analysis.summary,
    analysisJson: JSON.stringify(analysis),
    status: 'completed',
    createdAt,
    ...overrides,
  };
}

test('CEFR evidence requires a real recorded learner turn count', () => {
  assert.equal(
    isQualifyingCefrSession({ durationSeconds: 240, learnerWords: 40 }),
    false,
  );
  assert.equal(
    isQualifyingCefrSession({ durationSeconds: 240, learnerWords: 40, userTurns: 3 }),
    true,
  );
});

test('CEFR evaluation orders sessions newest-first before returning recent signals', () => {
  const result = evaluateMultiSessionCefr([
    session('old', 'A1', '2026-01-01T00:00:00.000Z'),
    session('new', 'B2', '2026-03-01T00:00:00.000Z'),
    session('middle', 'B1', '2026-02-01T00:00:00.000Z'),
  ]);

  assert.deepEqual(result.recentSignals, ['B2', 'B1', 'A1']);
  assert.equal(result.qualifyingSessions, 3);
  assert.equal(result.status, 'demonstrated');
  assert.equal(result.demonstratedLevel, 'B1');
});

test('CEFR evaluation does not infer learner words from a missing turn count', () => {
  const item = session('missing-turns', 'B1', '2026-03-01T00:00:00.000Z');
  const raw = JSON.parse(item.analysisJson ?? '{}') as Record<string, unknown>;
  delete raw.userTurns;
  item.analysisJson = JSON.stringify(raw);

  const result = evaluateMultiSessionCefr([item, item, item]);
  assert.equal(result.qualifyingSessions, 0);
  assert.equal(result.status, 'insufficient_evidence');
});
