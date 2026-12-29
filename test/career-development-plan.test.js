import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDevelopmentGoal, normalizeSavedDevelopmentGoals, summarizeDevelopmentPlan, mergeCvSkillsIntoPlan, getDevelopmentGoalDueState } from '../src/lib/career-development-plan.js';

test('normalises valid goals and constrains unsupported status and priority', () => {
  const result = normalizeDevelopmentGoal({ skill: '  Advanced Excel  ', status: 'unknown', priority: 'urgent', dueDate: '2027-04-30', action: ' Practise pivot tables ' });
  assert.deepEqual(result.goal, { id: null, skill: 'Advanced Excel', status: 'To learn', priority: 'Medium', dueDate: '2027-04-30', action: 'Practise pivot tables', evidence: '', updatedAt: null });
});

test('rejects blank and overlong skill names', () => {
  assert.match(normalizeDevelopmentGoal({ skill: '  ' }).error, /Enter a skill/);
  assert.match(normalizeDevelopmentGoal({ skill: 'x'.repeat(101) }).error, /under 100/);
});

test('summary calculates progress and outstanding high-priority goals', () => {
  const result = summarizeDevelopmentPlan([
    { status: 'Demonstrated', priority: 'High' },
    { status: 'Practised', priority: 'High' },
    { status: 'In progress', priority: 'Medium' },
    { status: 'To learn', priority: 'Low' },
  ]);
  assert.deepEqual(result, { total: 4, demonstrated: 1, practised: 1, inProgress: 1, toLearn: 1, highPriority: 1, overdue: 0, dueSoon: 0, completionPercent: 25 });
});

test('empty and invalid collections produce safe summaries', () => {
  assert.equal(summarizeDevelopmentPlan([]).completionPercent, 0);
  assert.equal(summarizeDevelopmentPlan(null).total, 0);
});

test('CV skills can seed a plan without duplicate skills', () => {
  const goals = [{ skill: 'Excel', status: 'In progress' }];
  const result = mergeCvSkillsIntoPlan(goals, ['Excel', 'Xero', '  QuickBooks ', '']);
  assert.equal(result.length, 3);
  assert.deepEqual(result.slice(1).map(item => item.skill), ['Xero', 'QuickBooks']);
  assert.equal(result[1].status, 'Demonstrated');
});

test('normalizes saved goals and discards malformed browser storage records', () => {
  const result = normalizeSavedDevelopmentGoals([
    null,
    { id: 12, skill: ' SQL ', status: 'In progress', priority: 'High', action: 'Practise queries', evidence: 'Portfolio project' },
    { id: 'bad', skill: '' },
    { id: 13, skill: 'Unsafe status', status: 'invented', priority: 'urgent', action: 'x'.repeat(1400) },
  ])
  assert.equal(result.length, 2)
  assert.equal(result[0].skill, 'SQL')
  assert.equal(result[0].id, 12)
  assert.equal(result[1].status, 'To learn')
  assert.equal(result[1].priority, 'Medium')
  assert.equal(result[1].action.length, 1000)
})

test('caps the number of saved development goals', () => {
  const goals = Array.from({ length: 220 }, (_, index) => ({ id: index, skill: `Skill ${index}` }))
  assert.equal(normalizeSavedDevelopmentGoals(goals).length, 200)
})

test('CV skill imports receive stable unique identifiers', () => {
  const result = mergeCvSkillsIntoPlan([], ['Excel', 'Xero', 'Payroll'])
  assert.equal(new Set(result.map(item => item.id)).size, 3)
  assert.ok(result.every(item => typeof item.id === 'string' && item.id.length > 0))
})

test('legacy goals without identifiers receive stable fallback keys', () => {
  const result = normalizeSavedDevelopmentGoals([{ skill: 'Excel' }, { skill: 'Payroll' }])
  assert.equal(new Set(result.map(item => item.id)).size, 2)
  assert.ok(result.every(item => typeof item.id === 'string'))
})

test('due-date state distinguishes overdue, soon, upcoming and completed goals', () => {
  const today = '2026-12-28'
  assert.equal(getDevelopmentGoalDueState({ status: 'In progress', dueDate: '2026-12-27' }, today), 'overdue')
  assert.equal(getDevelopmentGoalDueState({ status: 'To learn', dueDate: '2027-01-02' }, today), 'due-soon')
  assert.equal(getDevelopmentGoalDueState({ status: 'Practised', dueDate: '2027-01-20' }, today), 'upcoming')
  assert.equal(getDevelopmentGoalDueState({ status: 'Demonstrated', dueDate: '2026-12-27' }, today), 'completed')
  assert.equal(getDevelopmentGoalDueState({ status: 'To learn', dueDate: '2026-02-31' }, today), 'no-date')
})

test('summary counts overdue and due-soon open goals', () => {
  const result = summarizeDevelopmentPlan([
    { status: 'In progress', priority: 'High', dueDate: '2026-12-27' },
    { status: 'To learn', priority: 'Medium', dueDate: '2027-01-02' },
    { status: 'Demonstrated', priority: 'Low', dueDate: '2026-12-27' },
  ], '2026-12-28')
  assert.equal(result.overdue, 1)
  assert.equal(result.dueSoon, 1)
})

test('rejects impossible calendar dates in saved development goals', () => {
  const result = normalizeDevelopmentGoal({ skill: 'Excel', dueDate: '2026-02-31' })
  assert.equal(result.goal.dueDate, '')
})
