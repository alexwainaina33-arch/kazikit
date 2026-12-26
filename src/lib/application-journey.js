const STAGE_LABELS = { applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', ghosted: 'Ghosted' };
const DAY = 86400000;

function dateValue(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function getApplicationJourney(application, now = new Date()) {
  if (!application || typeof application !== 'object') return null;
  const applied = dateValue(application.applied_date);
  const currentTime = dateValue(now);
  if (applied === null || currentTime === null || applied > currentTime) return null;
  const events = Array.isArray(application.activity) ? application.activity : [];
  const transitions = events.map(event => {
    if (!event || typeof event.message !== 'string') return null;
    const match = event.message.match(/^Status changed from (.+) to (.+)$/);
    const at = dateValue(event.at);
    if (!match || at === null || at < applied || at > currentTime) return null;
    const from = Object.keys(STAGE_LABELS).find(key => STAGE_LABELS[key] === match[1]);
    const to = Object.keys(STAGE_LABELS).find(key => STAGE_LABELS[key] === match[2]);
    return from && to ? { from, to, at } : null;
  }).filter(Boolean).sort((a, b) => a.at - b.at);

  let stage = 'applied';
  let enteredAt = applied;
  const durations = [];
  let acceptedTransitions = 0;
  const history = [{ stage, label: STAGE_LABELS[stage], enteredAt: new Date(applied).toISOString(), exitedAt: null, days: 0 }];
  for (const transition of transitions) {
    if (transition.from !== stage || transition.at < enteredAt) continue;
    acceptedTransitions += 1;
    const days = Math.max(0, Math.floor((transition.at - enteredAt) / DAY));
    durations.push({ stage, label: STAGE_LABELS[stage], days });
    history[history.length - 1].exitedAt = new Date(transition.at).toISOString();
    history[history.length - 1].days = days;
    stage = transition.to;
    enteredAt = transition.at;
    history.push({ stage, label: STAGE_LABELS[stage], enteredAt: new Date(enteredAt).toISOString(), exitedAt: null, days: 0 });
  }
  const currentStatus = STAGE_LABELS[application.status] ? application.status : stage;
  if (currentStatus !== stage) {
    // The current record is authoritative; unlogged legacy changes are not assigned fabricated timestamps.
    stage = currentStatus;
    enteredAt = currentTime;
    history.push({ stage, label: STAGE_LABELS[stage], enteredAt: new Date(currentTime).toISOString(), exitedAt: null, days: 0, inferred: true });
  }
  const currentDays = Math.max(0, Math.floor((currentTime - enteredAt) / DAY));
  history[history.length - 1].days = currentDays;
  durations.push({ stage, label: STAGE_LABELS[stage], days: currentDays, current: true });
  return {
    currentStage: stage,
    currentStageLabel: STAGE_LABELS[stage],
    currentStageDays: currentDays,
    totalDays: Math.max(0, Math.floor((currentTime - applied) / DAY)),
    transitions: acceptedTransitions,
    durations,
    history,
    hasInferredStage: history.some(item => item.inferred),
  };
}
