export function clampInterviewMinutes(value) {
  const minutes = Number(value);
  return [10, 15, 20].includes(minutes) ? minutes : 15;
}

export function formatInterviewClock(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  const minutesPart = Math.floor(seconds / 60);
  const secondsPart = seconds % 60;
  return `${String(minutesPart).padStart(2, '0')}:${String(secondsPart).padStart(2, '0')}`;
}

export function summarizeTimedInterview({ durationSeconds, remainingSeconds, questionIds = [], answers = {} } = {}) {
  const duration = Math.max(0, Math.floor(Number(durationSeconds) || 0));
  const remaining = Math.min(duration, Math.max(0, Math.floor(Number(remainingSeconds) || 0)));
  const attempted = questionIds.filter(id => {
    const answer = answers[id] || {};
    return Object.values(answer).some(value => typeof value === 'string' && value.trim().length > 0);
  }).length;
  return {
    durationSeconds: duration,
    remainingSeconds: remaining,
    elapsedSeconds: duration - remaining,
    attemptedQuestions: attempted,
    totalQuestions: questionIds.length,
    completionPercent: questionIds.length ? Math.round((attempted / questionIds.length) * 100) : 0,
    expired: duration > 0 && remaining === 0,
  };
}
