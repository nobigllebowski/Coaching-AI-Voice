import type {
  CefrLevel,
  LanguageBundle,
  PracticeSessionRecord,
  SessionAnalysis,
} from '../types/domain.ts';

export const CEFR_ORDER: CefrLevel[] = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

// Strict multi-session guardrails: never assign a CEFR level from one short conversation.
export const MIN_CEFR_SESSION_SECONDS = 180; // 3 minutes
export const MIN_CEFR_SESSION_WORDS = 60; // OR >= 60 learner words across >= 3 turns
export const MIN_CEFR_QUALIFYING_SESSIONS = 3;
export const MIN_CEFR_TOTAL_MINUTES = 10;
export const MIN_CEFR_TOTAL_WORDS = 200;

export function levelToIndex(level: CefrLevel): number {
  const idx = CEFR_ORDER.indexOf(level);
  return idx >= 0 ? idx : 0;
}

export function indexToLevel(index: number): CefrLevel {
  const clamped = Math.max(0, Math.min(CEFR_ORDER.length - 1, Math.round(index)));
  return CEFR_ORDER[clamped];
}

export function parseSessionAnalysis(raw?: string): SessionAnalysis | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionAnalysis;
    if (
      parsed &&
      typeof parsed.summary === 'string' &&
      Array.isArray(parsed.errors) &&
      CEFR_ORDER.includes(parsed.estimatedLevel) &&
      Number.isFinite(parsed.fluencyScore) &&
      Number.isFinite(parsed.accuracyScore)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function getTimestampMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (value && typeof value === 'object') {
    const timestamp = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof timestamp.toMillis === 'function') {
      try {
        const millis = timestamp.toMillis();
        return Number.isFinite(millis) ? millis : 0;
      } catch {
        return 0;
      }
    }
    const seconds = timestamp.seconds ?? timestamp._seconds;
    return typeof seconds === 'number' && Number.isFinite(seconds) ? seconds * 1000 : 0;
  }
  return 0;
}

export function isQualifyingCefrSession(params: {
  durationSeconds: number;
  learnerWords: number;
  userTurns?: number;
}): boolean {
  // Require real turn-count evidence; never infer three turns from the presence of words.
  if ((params.userTurns ?? 0) < 3 || params.learnerWords < 25) return false;
  return (
    params.durationSeconds >= MIN_CEFR_SESSION_SECONDS ||
    params.learnerWords >= MIN_CEFR_SESSION_WORDS
  );
}

export interface CefrReadinessEvaluation {
  status: 'insufficient_evidence' | 'demonstrated';
  demonstratedLevel: CefrLevel | null;
  qualifyingSessions: number;
  requiredSessions: number;
  totalEvidenceMinutes: number;
  requiredMinutes: number;
  totalEvidenceWords: number;
  requiredWords: number;
  recentSignals: CefrLevel[];
  speakingEstimatePct: number;
  grammarEstimatePct: number;
}

export function evaluateMultiSessionCefr(
  sessions: PracticeSessionRecord[],
  fallbackSpeakingPct?: number,
  fallbackGrammarPct?: number,
): CefrReadinessEvaluation {
  let qualifyingSessions = 0;
  let totalSeconds = 0;
  let totalWords = 0;
  const weightedSignals: number[] = [];
  const recentSignals: CefrLevel[] = [];
  const speakingScores: number[] = [];
  const grammarScores: number[] = [];

  // Firestore queries and merged local caches do not guarantee chronological order.
  const orderedSessions = [...sessions].sort(
    (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt),
  );

  for (const s of orderedSessions) {
    if (s.status !== 'completed') continue;
    const analysis = parseSessionAnalysis(s.analysisJson);
    if (!analysis) continue;

    const recordedTurns =
      typeof analysis.userTurns === 'number' && Number.isFinite(analysis.userTurns)
        ? Math.max(0, Math.floor(analysis.userTurns))
        : 0;
    const learnerWords =
      typeof analysis.learnerWords === 'number' && Number.isFinite(analysis.learnerWords)
        ? Math.max(0, Math.floor(analysis.learnerWords))
        : typeof analysis.avgWordsPerTurn === 'number' &&
            Number.isFinite(analysis.avgWordsPerTurn) &&
            recordedTurns > 0
          ? Math.max(0, Math.floor(analysis.avgWordsPerTurn * recordedTurns))
          : 0;

    const qualifies = isQualifyingCefrSession({
      durationSeconds: Math.max(0, s.durationSeconds || 0),
      learnerWords,
      userTurns: recordedTurns,
    });

    if (!qualifies) continue;

    qualifyingSessions += 1;
    totalSeconds += Math.max(0, s.durationSeconds || 0);
    totalWords += learnerWords;
    weightedSignals.push(levelToIndex(analysis.estimatedLevel));
    recentSignals.push(analysis.estimatedLevel);

    const spScore =
      typeof analysis.speakingEstimatePct === 'number'
        ? analysis.speakingEstimatePct
        : analysis.fluencyScore;
    const grScore =
      typeof analysis.grammarEstimatePct === 'number'
        ? analysis.grammarEstimatePct
        : analysis.accuracyScore;
    if (Number.isFinite(spScore)) speakingScores.push(Math.max(0, Math.min(100, spScore)));
    if (Number.isFinite(grScore)) grammarScores.push(Math.max(0, Math.min(100, grScore)));
  }

  const totalEvidenceMinutes = Math.round(totalSeconds / 60);
  const hasEnough =
    qualifyingSessions >= MIN_CEFR_QUALIFYING_SESSIONS &&
    totalEvidenceMinutes >= MIN_CEFR_TOTAL_MINUTES &&
    totalWords >= MIN_CEFR_TOTAL_WORDS;

  let demonstratedLevel: CefrLevel | null = null;
  if (hasEnough && weightedSignals.length > 0) {
    // Signals are newest-first; use the median of the latest up to 8 qualifying sessions.
    const window = weightedSignals.slice(0, 8).sort((a, b) => a - b);
    const mid = Math.floor((window.length - 1) / 2);
    demonstratedLevel = indexToLevel(window[mid]);
  }

  const avg = (arr: number[], fallback: number) =>
    arr.length > 0 ? Math.round(arr.reduce((sum, v) => sum + v, 0) / arr.length) : fallback;

  return {
    status: hasEnough ? 'demonstrated' : 'insufficient_evidence',
    demonstratedLevel,
    qualifyingSessions,
    requiredSessions: MIN_CEFR_QUALIFYING_SESSIONS,
    totalEvidenceMinutes,
    requiredMinutes: MIN_CEFR_TOTAL_MINUTES,
    totalEvidenceWords: totalWords,
    requiredWords: MIN_CEFR_TOTAL_WORDS,
    recentSignals: recentSignals.slice(0, 6),
    speakingEstimatePct: avg(speakingScores, fallbackSpeakingPct ?? 0),
    grammarEstimatePct: avg(grammarScores, fallbackGrammarPct ?? 0),
  };
}

export function buildAdaptivePreSessionPayload(bundle: LanguageBundle) {
  const unresolvedMistakes = bundle.mistakes
    .filter((m) => !m.resolved)
    .slice(0, 6)
    .map((m) => ({
      originalText: m.originalText.slice(0, 180),
      correctedText: m.correctedText.slice(0, 180),
      category: m.category,
    }));

  // Prioritize passive or still-learning words so the session activates them.
  const targetVocabulary = [...bundle.vocabulary]
    .sort((a, b) => {
      const score = (w: typeof a) =>
        (w.vocabType === 'active' ? 2 : 0) + (w.mastery === 'mastered' ? 3 : w.mastery === 'learning' ? 1 : 0);
      return score(a) - score(b);
    })
    .slice(0, 10)
    .map((w) => ({
      term: w.term.slice(0, 80),
      translation: w.translation.slice(0, 120),
      mastery: w.mastery,
      vocabType: (w.vocabType === 'active' ? 'active' : 'passive') as 'passive' | 'active',
    }));

  const weakSkills = [
    ...bundle.grammarSkills.map((s) => ({ domain: 'grammar' as const, ...s })),
    ...bundle.pronunciationSkills.map((s) => ({ domain: 'pronunciation' as const, ...s })),
  ]
    .filter((s) => s.status !== 'solid' || s.confidencePct < 75)
    .sort((a, b) => a.confidencePct - b.confidencePct)
    .slice(0, 6)
    .map((s) => ({
      domain: s.domain,
      title: s.title.slice(0, 100),
      confidencePct: s.confidencePct,
    }));

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const pendingReviews = bundle.reviewItems
    .filter((r) => r.status === 'due' || !r.nextDueDateKey || r.nextDueDateKey <= todayKey)
    .slice(0, 6)
    .map((r) => ({
      prompt: r.prompt.slice(0, 120),
      answer: r.answer.slice(0, 120),
      itemType: r.itemType,
    }));

  const memoryNotes = bundle.memory.slice(0, 6).map((m) => m.note.slice(0, 200));

  return {
    recentMistakes: unresolvedMistakes,
    targetVocabulary,
    weakSkills,
    pendingReviews,
    memoryNotes,
  };
}
