import test from 'node:test';
import assert from 'node:assert/strict';
import { analyseExperienceEvidence } from '../src/lib/cv-experience-intelligence.js';

test('recognises action-led bullets with measurable evidence', () => {
  const result = analyseExperienceEvidence('• Reduced processing time by 35% across 4 monthly reporting cycles\n• Automated 120 supplier reconciliations, saving 18 hours each month');
  assert.equal(result.bulletCount, 2);
  assert.equal(result.strongCount, 2);
  assert.equal(result.totalFlags, 0);
  assert.equal(result.grade, 'Clear evidence');
});

test('flags vague, first-person and unsupported statements without inventing replacements', () => {
  const result = analyseExperienceEvidence('Responsible for accounts\nI helped with reports');
  assert.equal(result.bulletCount, 2);
  assert.ok(result.bullets[0].flags.some(flag => flag.id === 'vague'));
  assert.ok(result.bullets[1].flags.some(flag => flag.id === 'first-person'));
  assert.ok(result.bullets.every(bullet => bullet.flags.some(flag => flag.id === 'evidence')));
});

test('handles blank, paragraph and short descriptions safely', () => {
  assert.equal(analyseExperienceEvidence('').bulletCount, 0);
  const result = analyseExperienceEvidence('Managed weekly reports. Improved accuracy by 12%.');
  assert.equal(result.bulletCount, 2);
  assert.ok(result.bullets[1].flags.some(flag => flag.id === 'action-verb'));
});

test('does not treat ordinary numbers as proof of impact by themselves when a line is otherwise vague', () => {
  const result = analyseExperienceEvidence('Responsible for 12 weekly reports');
  assert.ok(result.bullets[0].flags.some(flag => flag.id === 'vague'));
  assert.ok(result.bullets[0].flags.some(flag => flag.id === 'action-verb'));
});
