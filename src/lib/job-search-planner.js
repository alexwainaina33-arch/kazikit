const TASKS = [
  { id: 'applications', label: 'Submit job applications', description: 'Apply to suitable vacancies with a role-specific CV.', target: 5 },
  { id: 'cv', label: 'Tailor CVs and cover letters', description: 'Adapt your profile and evidence to the requirements.', target: 3 },
  { id: 'followups', label: 'Complete follow-ups', description: 'Send thoughtful follow-up emails and record outcomes.', target: 3 },
  { id: 'interview', label: 'Practise interview answers', description: 'Prepare evidence-based STAR-L examples for target roles.', target: 2 },
  { id: 'research', label: 'Research target employers', description: 'Check employer careers pages and verify vacancy details.', target: 2 },
];

export function getWeekKey(value = new Date()) {
  const date = value instanceof Date ? new Date(value.getFullYear(), value.getMonth(), value.getDate()) : new Date(value);
  if (Number.isNaN(date.getTime())) throw new TypeError('A valid date is required');
  const day = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - day);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function createDefaultPlan(week = getWeekKey()) {
  return {
    week,
    tasks: TASKS.map(task => ({ ...task, completed: 0 })),
    updatedAt: null,
  };
}

export function normalizePlan(raw, week = getWeekKey()) {
  const fallback = createDefaultPlan(week);
  if (!raw || typeof raw !== 'object' || raw.week !== week || !Array.isArray(raw.tasks)) return fallback;
  const byId = new Map(raw.tasks.map(task => [task?.id, task]));
  return {
    week,
    tasks: TASKS.map(task => {
      const saved = byId.get(task.id) || {};
      const target = Number.isFinite(Number(saved.target)) ? Math.max(1, Math.min(100, Math.round(Number(saved.target)))) : task.target;
      const completed = Number.isFinite(Number(saved.completed)) ? Math.max(0, Math.min(target, Math.round(Number(saved.completed)))) : 0;
      return { ...task, target, completed };
    }),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

export function updateTaskProgress(plan, taskId, delta, now = new Date().toISOString()) {
  const safe = normalizePlan(plan, plan?.week);
  if (!Number.isInteger(delta) || !['number'].includes(typeof delta)) return safe;
  return {
    ...safe,
    tasks: safe.tasks.map(task => task.id === taskId
      ? { ...task, completed: Math.max(0, Math.min(task.target, task.completed + delta)) }
      : task),
    updatedAt: now,
  };
}

export function updateTaskTarget(plan, taskId, target, now = new Date().toISOString()) {
  const safe = normalizePlan(plan, plan?.week);
  if (!Number.isFinite(Number(target))) return safe;
  const nextTarget = Math.max(1, Math.min(100, Math.round(Number(target))));
  return {
    ...safe,
    tasks: safe.tasks.map(task => task.id === taskId
      ? { ...task, target: nextTarget, completed: Math.min(task.completed, nextTarget) }
      : task),
    updatedAt: now,
  };
}

export function getPlanProgress(plan) {
  const safe = normalizePlan(plan, plan?.week);
  const target = safe.tasks.reduce((sum, task) => sum + task.target, 0);
  const completed = safe.tasks.reduce((sum, task) => sum + task.completed, 0);
  return { completed, target, percentage: target ? Math.round(completed / target * 100) : 0 };
}

export function getTaskDefinitions() {
  return TASKS.map(task => ({ ...task }));
}
