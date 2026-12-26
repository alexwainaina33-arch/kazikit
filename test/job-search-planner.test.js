import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWeekKey, createDefaultPlan, normalizePlan, updateTaskProgress,
  updateTaskTarget, getPlanProgress,
} from '../src/lib/job-search-planner.js';

test('week keys start on Monday and handle Sunday/Monday boundaries', () => {
  assert.equal(getWeekKey(new Date(2026, 11, 27)), '2026-12-21');
  assert.equal(getWeekKey(new Date(2026, 11, 28)), '2026-12-28');
  assert.equal(getWeekKey(new Date(2027, 0, 1)), '2026-12-28');
});

test('default plan has stable actionable workstreams and zero progress', () => {
  const plan = createDefaultPlan('2026-12-21');
  assert.equal(plan.tasks.length, 5);
  assert.ok(plan.tasks.every(task => task.completed === 0 && task.target > 0));
  assert.deepEqual(getPlanProgress(plan), { completed: 0, target: 15, percentage: 0 });
});

test('normalization rejects another week and clamps malformed task values', () => {
  const oldWeek = createDefaultPlan('2026-12-14');
  assert.equal(normalizePlan(oldWeek, '2026-12-21').tasks[0].completed, 0);
  const plan = createDefaultPlan('2026-12-21');
  plan.tasks[0] = { ...plan.tasks[0], target: 3, completed: 99 };
  plan.tasks[1] = { ...plan.tasks[1], target: -4, completed: -2 };
  const normalized = normalizePlan(plan, '2026-12-21');
  assert.equal(normalized.tasks[0].completed, 3);
  assert.equal(normalized.tasks[1].target, 1);
  assert.equal(normalized.tasks[1].completed, 0);
});

test('progress updates are bounded and do not mutate the previous plan', () => {
  const plan = createDefaultPlan('2026-12-21');
  const increased = updateTaskProgress(plan, 'applications', 2, '2026-12-22T10:00:00Z');
  assert.equal(increased.tasks[0].completed, 2);
  assert.equal(plan.tasks[0].completed, 0);
  assert.equal(updateTaskProgress(increased, 'applications', 99).tasks[0].completed, 5);
  assert.equal(updateTaskProgress(increased, 'applications', -99).tasks[0].completed, 0);
  assert.equal(updateTaskProgress(increased, 'unknown', 1).tasks[0].completed, 2);
});

test('target edits clamp values and preserve valid completion without exceeding target', () => {
  let plan = updateTaskProgress(createDefaultPlan('2026-12-21'), 'applications', 4);
  plan = updateTaskTarget(plan, 'applications', 2);
  assert.equal(plan.tasks[0].target, 2);
  assert.equal(plan.tasks[0].completed, 2);
  plan = updateTaskTarget(plan, 'applications', 500);
  assert.equal(plan.tasks[0].target, 100);
});

test('invalid dates fail explicitly rather than silently assigning the wrong week', () => {
  assert.throws(() => getWeekKey('not-a-date'), /valid date/i);
});
