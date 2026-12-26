const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const STATUSES = ['To learn', 'In progress', 'Practised', 'Demonstrated']
const PRIORITIES = ['High', 'Medium', 'Low']

export function normalizeDevelopmentGoal(input = {}) {
  const skill = clean(input.skill)
  if (!skill) return { error: 'Enter a skill or capability.' }
  if (skill.length > 100) return { error: 'Keep the skill name under 100 characters.' }
  const status = STATUSES.includes(input.status) ? input.status : 'To learn'
  const priority = PRIORITIES.includes(input.priority) ? input.priority : 'Medium'
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate || '') ? input.dueDate : ''
  return {
    goal: {
      id: clean(input.id) || null,
      skill,
      status,
      priority,
      dueDate,
      action: clean(input.action).slice(0, 1000),
      evidence: clean(input.evidence).slice(0, 1000),
      updatedAt: clean(input.updatedAt) || null,
    },
  }
}

export function summarizeDevelopmentPlan(goals = []) {
  const safe = Array.isArray(goals) ? goals : []
  const total = safe.length
  const demonstrated = safe.filter(item => item.status === 'Demonstrated').length
  const practised = safe.filter(item => item.status === 'Practised').length
  const inProgress = safe.filter(item => item.status === 'In progress').length
  const toLearn = safe.filter(item => item.status === 'To learn').length
  const highPriority = safe.filter(item => item.priority === 'High' && item.status !== 'Demonstrated').length
  return {
    total, demonstrated, practised, inProgress, toLearn, highPriority,
    completionPercent: total ? Math.round(demonstrated / total * 100) : 0,
  }
}

export function mergeCvSkillsIntoPlan(goals = [], skills = []) {
  const existing = new Set((Array.isArray(goals) ? goals : []).map(item => clean(item.skill).toLowerCase()))
  const additions = (Array.isArray(skills) ? skills : [])
    .map(clean).filter(Boolean)
    .filter(skill => !existing.has(skill.toLowerCase()))
    .map(skill => ({ id: null, skill, status: 'Demonstrated', priority: 'Low', dueDate: '', action: '', evidence: 'Listed in saved CV skills.', updatedAt: null }))
  return [...(Array.isArray(goals) ? goals : []), ...additions]
}
