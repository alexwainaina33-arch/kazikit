import { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  createDefaultPlan, getPlanProgress, getWeekKey, normalizePlan,
  updateTaskProgress, updateTaskTarget,
} from '../lib/job-search-planner';

const panel = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 18 };
const input = { width: 68, padding: '7px 8px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', font: 'inherit' };

function readSavedPlan(key, week) {
  try { return normalizePlan(JSON.parse(window.localStorage.getItem(key) || 'null'), week); }
  catch { return createDefaultPlan(week); }
}

export default function JobSearchPlanner() {
  const { user } = useAuth();
  const week = useMemo(() => getWeekKey(), []);
  const storageKey = `kazikit-job-plan:${user?.id || 'guest'}:${week}`;
  const [plan, setPlan] = useState(() => readSavedPlan(storageKey, week));
  const progress = getPlanProgress(plan);
  const completedTasks = plan.tasks.filter(task => task.completed >= task.target).length;
  const save = next => {
    setPlan(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { /* State remains usable for this page session if storage is unavailable. */ }
  };
  const weekEnd = new Date(`${week}T00:00:00`);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const dateLabel = date => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <div>
      <div className="page-title">Weekly Job Search Planner</div>
      <p className="page-sub">Turn your job search into a focused weekly plan. Your checklist saves privately on this device.</p>
      <section style={{ ...panel, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div><div style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em' }}>This week's plan</div><strong style={{ fontSize: 20 }}>{dateLabel(new Date(`${week}T00:00:00`))} – {dateLabel(weekEnd)}</strong></div>
          <div style={{ textAlign: 'right' }}><strong style={{ fontSize: 28 }}>{progress.percentage}%</strong><div style={{ fontSize: 11, color: 'var(--text3)' }}>weekly progress</div></div>
        </div>
        <div role="progressbar" aria-label="Weekly job search progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percentage} style={{ height: 10, borderRadius: 20, background: 'var(--surface2)', overflow: 'hidden', marginTop: 14 }}>
          <div style={{ height: '100%', width: `${progress.percentage}%`, background: 'var(--green)', borderRadius: 20, transition: 'width .2s' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 8, color: 'var(--text2)', fontSize: 12 }}><span>{progress.completed} of {progress.target} actions completed</span><span>{completedTasks} of {plan.tasks.length} goals reached</span></div>
      </section>

      <section style={{ ...panel, marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, margin: '0 0 5px' }}>Your weekly action plan</h2>
        <p style={{ color: 'var(--text2)', fontSize: 12, margin: '0 0 14px' }}>Adjust each target to fit your available time. Use + and − as you complete real actions.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {plan.tasks.map(task => {
            const done = task.completed >= task.target;
            return <article key={task.id} style={{ border: '1px solid var(--border)', borderRadius: 9, padding: 13, background: done ? 'var(--green-light)' : 'var(--surface)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0, flex: '1 1 220px' }}><div style={{ display: 'flex', gap: 7, alignItems: 'center' }}><strong style={{ fontSize: 13 }}>{task.label}</strong>{done && <span aria-label="Goal reached" style={{ color: 'var(--green)', fontSize: 11, fontWeight: 700 }}>✓ Complete</span>}</div><p style={{ margin: '4px 0 0', color: 'var(--text2)', fontSize: 12 }}>{task.description}</p></div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <label style={{ fontSize: 11, color: 'var(--text2)' }}>Target <input aria-label={`${task.label} weekly target`} type="number" min="1" max="100" value={task.target} style={input} onChange={event => save(updateTaskTarget(plan, task.id, event.target.value))} /></label>
                  <div style={{ minWidth: 62, textAlign: 'center' }}><strong style={{ fontSize: 18 }}>{task.completed}/{task.target}</strong><div style={{ fontSize: 10, color: 'var(--text3)' }}>completed</div></div>
                  <button type="button" aria-label={`Decrease ${task.label} progress`} disabled={task.completed === 0} onClick={() => save(updateTaskProgress(plan, task.id, -1))} style={{ width: 32, height: 32, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', cursor: task.completed ? 'pointer' : 'not-allowed' }}>−</button>
                  <button type="button" aria-label={`Increase ${task.label} progress`} disabled={done} onClick={() => save(updateTaskProgress(plan, task.id, 1))} style={{ width: 32, height: 32, border: 0, borderRadius: 7, background: 'var(--green)', color: 'white', cursor: done ? 'not-allowed' : 'pointer' }}>+</button>
                </div>
              </div>
              <div style={{ height: 5, background: 'var(--surface2)', borderRadius: 8, marginTop: 11, overflow: 'hidden' }}><div style={{ width: `${Math.round(task.completed / task.target * 100)}%`, height: '100%', background: 'var(--green)' }} /></div>
            </article>;
          })}
        </div>
      </section>

      <section style={{ ...panel, marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: '0 0 8px' }}>A practical weekly rhythm</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 9 }}>
          {[
            ['Monday', 'Find and verify new vacancies. Shortlist roles worth pursuing.'],
            ['Tuesday–Wednesday', 'Tailor your CV and submit focused applications.'],
            ['Thursday', 'Follow up on older applications and prepare interview examples.'],
            ['Friday', 'Review progress, save outcomes and set next week’s priorities.'],
            ['Weekend', 'Rest or catch up only if it suits your schedule.'],
          ].map(([day, description]) => <div key={day} style={{ padding: 11, background: 'var(--surface2)', borderRadius: 8 }}><strong style={{ fontSize: 12 }}>{day}</strong><p style={{ fontSize: 11, color: 'var(--text2)', lineHeight: 1.5, margin: '5px 0 0' }}>{description}</p></div>)}
        </div>
      </section>
      <p style={{ color: 'var(--text3)', fontSize: 11 }}>Your weekly plan is stored in this browser under your account-specific key. It is not synced to another device and does not change your application records.</p>
    </div>
  );
}
