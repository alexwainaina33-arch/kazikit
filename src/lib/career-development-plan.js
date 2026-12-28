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


export function normalizeSavedDevelopmentGoals(value) {
  if (!Array.isArray(value)) return []
  return value.slice(0, 200).map((item, index) => {
    if (!item || typeof item !== 'object') return null
    const normalized = normalizeDevelopmentGoal(item)
    if (normalized.error) return null
    const id = typeof item.id === 'number' && Number.isFinite(item.id)
      ? item.id
      : typeof item.id === 'string' && item.id.trim() ? item.id.slice(0, 100)
        : `goal-${index}-${normalized.goal.skill.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`
    return {
      ...normalized.goal,
      id,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt.slice(0, 80) : null,
    }
  }).filter(Boolean)
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

export function getDevelopmentGoalDueState(goal, today = localDateKey()) {
  if (goal?.status === 'Demonstrated') return 'completed'
  if (!isValidDateKey(goal?.dueDate) || !isValidDateKey(today)) return 'no-date'
  if (goal.dueDate < today) return 'overdue'
  const [year, month, day] = today.split('-').map(Number)
  const [dueYear, dueMonth, dueDay] = goal.dueDate.split('-').map(Number)
  const daysUntil = (Date.UTC(dueYear, dueMonth - 1, dueDay) - Date.UTC(year, month - 1, day)) / 86400000
  return daysUntil <= 7 ? 'due-soon' : 'upcoming'
}

export function summarizeDevelopmentPlan(goals = [], today = localDateKey()) {
  const safe = Array.isArray(goals) ? goals : []
  const total = safe.length
  const demonstrated = safe.filter(item => item.status === 'Demonstrated').length
  const practised = safe.filter(item => item.status === 'Practised').length
  const inProgress = safe.filter(item => item.status === 'In progress').length
  const toLearn = safe.filter(item => item.status === 'To learn').length
  const highPriority = safe.filter(item => item.priority === 'High' && item.status !== 'Demonstrated').length
  const overdue = safe.filter(item => getDevelopmentGoalDueState(item, today) === 'overdue').length
  const dueSoon = safe.filter(item => getDevelopmentGoalDueState(item, today) === 'due-soon').length
  return {
    total, demonstrated, practised, inProgress, toLearn, highPriority, overdue, dueSoon,
    completionPercent: total ? Math.round(demonstrated / total * 100) : 0,
  }
}

export function mergeCvSkillsIntoPlan(goals = [], skills = []) {
  const existing = new Set((Array.isArray(goals) ? goals : []).map(item => clean(item.skill).toLowerCase()))
  const additions = (Array.isArray(skills) ? skills : [])
    .map(clean).filter(Boolean)
    .filter(skill => !existing.has(skill.toLowerCase()))
     .map((skill, index) => ({ id: `cv-skill-${index}-${skill.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`, skill, status: 'Demonstrated', priority: 'Low', dueDate: '', action: '', evidence: 'Listed in saved CV skills.', updatedAt: null }))
  return [...(Array.isArray(goals) ? goals : []), ...additions]
}
