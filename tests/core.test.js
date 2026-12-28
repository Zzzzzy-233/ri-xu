'use strict';

const assert = require('node:assert');
const core = require('../src/js/00-core.js');

const NOW = Date.parse('2026-12-27T12:00:00+08:00');
const today = '2026-12-27';
const deadlineMs = (t) => (t.deadline ? Date.parse(t.deadline) : 0);
const estimate = (t) => Number(t.estimateMinutes) || 60;
const helpers = { deadlineMs, estimateMinutes: estimate };

// mergeIntervals: sorts, drops invalid, merges overlapping/touching, does not mutate input.
const input = [[300, 360], [0, 60], [30, 90], [120, 120], [500, 540]];
const merged = core.mergeIntervals(input);
assert.deepStrictEqual(merged, [[0, 90], [300, 360], [500, 540]]);
assert.deepStrictEqual(input[0], [300, 360]);
assert.deepStrictEqual(core.mergeIntervals(null), []);

// findFreeSlot: respects busy intervals, 5-minute rounding and the end boundary.
assert.deepStrictEqual(core.findFreeSlot([], 480, 720, 90), { start: 480, end: 570 });
assert.deepStrictEqual(core.findFreeSlot([[540, 600]], 480, 720, 90), { start: 600, end: 690 });
assert.deepStrictEqual(core.findFreeSlot([[480, 510]], 480, 600, 90), { start: 510, end: 600 });
assert.strictEqual(core.findFreeSlot([[480, 510]], 480, 590, 90), null);
assert.deepStrictEqual(core.findFreeSlot([[540, 600]], 0, 900, 60), { start: 0, end: 60 });

// scoreTask: deadline urgency + priority + estimate bonus + today bonus.
assert.strictEqual(core.scoreTask({ deadline: '2026-12-24T12:00:00+08:00', priority: 2, estimateMinutes: 45, date: today }, NOW, today, helpers), 84 + 20 + 3 + 4);
assert.strictEqual(core.scoreTask({ deadline: '2026-12-29T12:00:00+08:00', priority: 1, estimateMinutes: 200, date: '2026-12-29' }, NOW, today, helpers), 58 + 10 - 3 + 0);
assert.strictEqual(core.scoreTask({ priority: 3, estimateMinutes: 30, date: today }, NOW, today, helpers), 0 + 30 + 4 + 4);

// rankFocusTasks: excludes done tasks and demo fallback when real tasks exist; orders by score.
const ranked = core.rankFocusTasks([
  { id: 'done', title: 'Done', done: true, date: today, priority: 3, estimateMinutes: 30 },
  { id: 'demo', title: 'Demo', demo: true, date: today, priority: 3, estimateMinutes: 30, deadline: '2026-12-27T20:00:00+08:00' },
  { id: 'future', title: 'Future', date: '2026-12-31', priority: 1, estimateMinutes: 120, deadline: '2026-12-31T23:59:00+08:00' },
  { id: 'today', title: 'Today', date: today, priority: 2, estimateMinutes: 30, deadline: '2026-12-27T18:00:00+08:00' }
], NOW, today, helpers);
assert.deepStrictEqual(ranked.map((t) => t.id), ['today', 'future']);

// completedTasksBetween: only done tasks with completedAt inside the inclusive range.
const doneWeek = core.completedTasksBetween([
  { id: 'in-start', done: true, completedAt: Date.parse('2026-12-21T00:00:00Z') },
  { id: 'in-end', done: true, completedAt: Date.parse('2026-12-27T00:00:00Z') },
  { id: 'out', done: true, completedAt: Date.parse('2026-12-20T00:00:00Z') },
  { id: 'open', done: false, completedAt: Date.parse('2026-12-23T00:00:00Z') }
], '2026-12-21', '2026-12-27', (ms) => new Date(ms).toISOString().slice(0, 10));
assert.deepStrictEqual(doneWeek.map((t) => t.id), ['in-start', 'in-end']);

// reviewTaskStats: excludes demo data; counts due/done/overdue/completed in week.
const reviewTasks = [
  { id: 'demo', demo: true, date: today, deadline: '2026-12-25T12:00:00+08:00', done: true },
  { id: 'done', title: 'Done', date: today, deadline: '2026-12-25T12:00:00+08:00', done: true, course: '数学' },
  { id: 'open', title: 'Open', date: today, deadline: '2026-12-27T23:59:00+08:00', done: false, course: '数学' },
  { id: 'overdue', title: 'Overdue', date: '2026-12-22', deadline: '2026-12-22T12:00:00+08:00', done: false, category: '实验' },
  {
    id: 'completed-outside',
    title: 'Outside',
    date: '2026-12-30',
    deadline: '2026-12-30T23:59:00+08:00',
    done: true,
    completedAt: Date.parse('2026-12-23T12:00:00+08:00'),
    course: '历史'
  }
];
const reviewStats = core.reviewTaskStats({
  tasks: reviewTasks,
  startKey: '2026-12-21',
  endKey: '2026-12-27',
  weekKeys: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'],
  now: NOW,
  deadlineMs,
  toKey: (ms) => new Date(ms).toISOString().slice(0, 10)
});
assert.strictEqual(reviewStats.due.length, 3);
assert.strictEqual(reviewStats.done.length, 1);
assert.strictEqual(reviewStats.overdue.length, 1);
assert.strictEqual(reviewStats.completedThisWeek.length, 1);
assert.strictEqual(reviewStats.rate, 33);
assert.deepStrictEqual(reviewStats.categories, [{ name: '数学', count: 2 }, { name: '实验', count: 1 }]);

// suggestPlanSlots: avoids busy time, uses today's two windows, respects deadline date.
const localKey = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const planNow = new Date(2026, 11, 27, 15, 0, 0);
const planOptions = {
  now: planNow,
  nowMs: planNow.getTime(),
  todayKey: localKey(planNow),
  estimateMinutes: estimate,
  deadlineMs,
  toKey: localKey,
  addDays,
  getBusy: () => [],
  getDayLabel: (key) => (key === localKey(planNow) ? '今天' : '明天')
};
const planTask = { deadline: `${localKey(planNow)}T23:59:00`, estimateMinutes: 90 };
const planSlots = core.suggestPlanSlots(planTask, planOptions);
assert.deepStrictEqual(planSlots, [
  { date: localKey(planNow), start: 915, end: 1005, dayLabel: '今天', reason: '空档 · 已避开课程和已有日程' },
  { date: localKey(planNow), start: 1140, end: 1230, dayLabel: '今天', reason: '空档 · 已避开课程和已有日程' }
]);

const busyOptions = Object.assign({}, planOptions, { getBusy: () => [[930, 990]] });
const busySlot = core.suggestPlanSlots({ deadline: `${localKey(planNow)}T23:59:00`, estimateMinutes: 45 }, busyOptions)[0];
assert.strictEqual(busySlot.start, 990);
assert.strictEqual(busySlot.end, 1035);

const shortDeadline = core.suggestPlanSlots(
  { deadline: `${localKey(planNow)}T16:00:00`, estimateMinutes: 60 },
  planOptions
);
assert.deepStrictEqual(shortDeadline, []);

const futureSlots = core.suggestPlanSlots(
  { deadline: `${localKey(addDays(planNow, 2))}T23:59:00`, estimateMinutes: 60 },
  planOptions
);
assert.strictEqual(futureSlots.length, 3);
assert.strictEqual(futureSlots[2].date, localKey(addDays(planNow, 1)));
assert.strictEqual(futureSlots[2].dayLabel, '明天');
assert.strictEqual(futureSlots[2].reason, '空档 · 已避开课程和已有日程 · 没有课程冲突');

// suggestWeekPlan: reserves chosen slots so multiple focused tasks never collide; skips already scheduled tasks.
const weekPicks = [
  { id: 'w1', deadline: `${localKey(planNow)}T23:59:00`, estimateMinutes: 90 },
  { id: 'w2', deadline: `${localKey(planNow)}T23:59:00`, estimateMinutes: 60 },
  { id: 'w3', deadline: `${localKey(planNow)}T23:59:00`, estimateMinutes: 45 },
  { id: 'w4', startTime: '10:00', endTime: '11:00', deadline: `${localKey(planNow)}T23:59:00` }
];
const weekPlan = core.suggestWeekPlan(weekPicks, planOptions);
assert.strictEqual(weekPlan.length, 4);
assert.deepStrictEqual(weekPlan.slice(0, 3).map((row) => [row.slot.start, row.slot.end]), [[915, 1005], [1005, 1065], [1065, 1110]]);
assert.strictEqual(weekPlan[3].slot, null);
assert.ok(weekPlan[3].note.includes('10:00–11:00'));
assert.deepStrictEqual(core.suggestWeekPlan([], planOptions), []);

// reviewAutoSummary: produces a readable automatic narrative without external state.
const autoSummary = core.reviewAutoSummary({
  due: [{}, {}, {}],
  overdue: [{}],
  rate: 33,
  habitRows: [{ count: 4, target: 7 }, { count: 3, target: 3 }]
}, [
  { title: 'A' },
  { title: 'B' }
], [
  { title: 'X' },
  { title: 'Y' }
]);
assert.strictEqual(autoSummary, '本周完成了 2 项任务（「A」、「B」）。习惯打卡 7 次，1/2 项达标。本周截止 3 项，完成率 33%，还有 1 项待收尾。下周建议先处理：「X」、「Y」。');
assert.strictEqual(core.reviewAutoSummary({ due: [], overdue: [], rate: 0, habitRows: [] }, [], []), '本周还没有勾掉的任务。还没有设置习惯。本周截止 0 项，完成率 0%。');

console.log('core tests passed');
