/**
 * Structured dynamic elements stored inside ```tb-element ... ``` blocks.
 * Keeps full compatibility with SQLite blocks, Trash/Undo, Move/Copy, Backups, and Exports.
 */

export const ELEMENT_KINDS = [
  {
    kind: 'heatmap',
    label: 'Monthly Activity Heatmap',
    description: 'Calendar grid showing daily consistency (auto from thread or manual clicks).',
    defaultData: () => ({
      kind: 'heatmap',
      title: 'Monthly Consistency',
      mode: 'auto', // 'auto' | 'manual'
      selectedMonth: toDateKey(Date.now()).slice(0, 7),
      entries: {}, // { 'YYYY-MM-DD': 1..4 }
    }),
  },
  {
    kind: 'metric-chart',
    label: 'Live Metric Chart',
    description: 'Interactive Line or Bar chart for tracking hours, pages, or daily output.',
    defaultData: () => {
      const today = toDateKey(Date.now());
      return {
        kind: 'metric-chart',
        title: 'Progress Metrics',
        chartType: 'line', // 'line' | 'bar'
        source: 'manual', // 'manual' | 'auto-blocks'
        unit: 'hrs',
        points: [{ date: today, value: 1, note: 'Started tracking' }],
      };
    },
  },
  {
    kind: 'milestone',
    label: 'Milestone Progress Bar',
    description: 'Tracks completion % (auto-linked to thread checkboxes or manual counter).',
    defaultData: () => ({
      kind: 'milestone',
      title: 'Thread Milestones',
      mode: 'auto-tasks', // 'auto-tasks' | 'manual'
      current: 0,
      target: 10,
      unit: 'steps',
    }),
  },
  {
    kind: 'tracker',
    label: 'Book / Course & Daily Check-in',
    description: 'Track reading/course progress or log daily Focus & Energy scores.',
    defaultData: () => ({
      kind: 'tracker',
      variant: 'course', // 'course' | 'checkin'
      title: 'Current Book / Course',
      current: 1,
      total: 12,
      unit: 'chapters',
      status: 'Reading', // 'Reading' | 'Completed' | 'Paused'
      rating: 4,
      logs: [], // [{ date: 'YYYY-MM-DD', focus: 4, energy: 4 }]
    }),
  },
  {
    kind: 'mindmap',
    label: 'Mind-Map / Tree Chart',
    description: 'Visual branching mind-map or tree (custom editable nodes or auto from thread).',
    defaultData: () => ({
      kind: 'mindmap',
      title: 'Topic Mind-Map',
      mode: 'custom', // 'custom' | 'auto-thread'
      layout: 'mindmap', // 'mindmap' | 'tree'
      root: {
        id: 'root',
        label: 'Main Topic',
        children: [
          {
            id: 'n1',
            label: 'Core Concepts',
            children: [
              { id: 'n1a', label: 'Key Idea A', children: [] },
              { id: 'n1b', label: 'Key Idea B', children: [] },
            ],
          },
          {
            id: 'n2',
            label: 'Action Steps',
            children: [
              { id: 'n2a', label: 'Research', children: [] },
              { id: 'n2b', label: 'Practice', children: [] },
            ],
          },
          {
            id: 'n3',
            label: 'References',
            children: [],
          },
        ],
      },
    }),
  },
];

export function toDateKey(ts) {
  const d = new Date(ts || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseElementPayload(rawJson) {
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed && typeof parsed === 'object' && parsed.kind) {
      return parsed;
    }
  } catch {
    // fallback below
  }
  return null;
}

export function serializeElementBlock(data) {
  return `\`\`\`tb-element\n${JSON.stringify(data, null, 2)}\n\`\`\``;
}

/**
 * Compute live stats from all blocks in the current thread (excluding tb-element blocks themselves).
 */
export function computeThreadStats(blocks = []) {
  let totalTasks = 0;
  let doneTasks = 0;
  const dailyActivity = {}; // { 'YYYY-MM-DD': count }
  const dailyWords = {}; // { 'YYYY-MM-DD': words }

  for (const b of blocks) {
    const content = b?.content || '';
    if (content.trim().startsWith('```tb-element')) continue;

    const includeInTimeline = b.show_date !== false;
    const dateKey = toDateKey(b.timestamp || Date.now());
    if (includeInTimeline) {
      const words = content.trim() ? content.trim().split(/\s+/).length : 0;
      dailyWords[dateKey] = (dailyWords[dateKey] || 0) + words;
      dailyActivity[dateKey] = (dailyActivity[dateKey] || 0) + 1;
    }

    let inFence = false;
    for (const line of content.replace(/\r\n/g, '\n').split('\n')) {
      const trimmed = line.trim();
      if (/^```/.test(trimmed)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const taskMatch = line.match(/^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+/);
      if (taskMatch) {
        totalTasks++;
        if (taskMatch[1].toLowerCase() === 'x') {
          doneTasks++;
          if (includeInTimeline) {
            dailyActivity[dateKey] = (dailyActivity[dateKey] || 0) + 1;
          }
        }
      }
    }
  }

  return { totalTasks, doneTasks, dailyActivity, dailyWords };
}

/**
 * Convert a tb-element payload into clean Markdown lines for .md / .html / .docx export.
 */
export function elementToExportMarkdown(data) {
  if (!data || !data.kind) return '';
  if (data.kind === 'heatmap') {
    const entries = Object.entries(data.entries || {}).sort((a, b) => a[0].localeCompare(b[0]));
    if (entries.length === 0) {
      return `**${data.title || 'Monthly Activity Heatmap'}** (Auto-tracked from thread activity)`;
    }
    const rows = entries.slice(-14).map(([d, v]) => `| ${d} | ${'●'.repeat(Math.min(4, Math.max(1, v)))} (${v}) |`);
    return `**${data.title || 'Monthly Activity Heatmap'}**\n\n| Date | Activity |\n| --- | --- |\n${rows.join('\n')}`;
  }
  if (data.kind === 'metric-chart') {
    const pts = (data.points || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const unit = data.unit ? ` (${data.unit})` : '';
    if (pts.length === 0) return `**${data.title || 'Live Metric Chart'}** — No entries logged yet.`;
    const rows = pts.map((p) => `| ${p.date} | ${p.value}${data.unit ? ` ${data.unit}` : ''} | ${p.note || '-'} |`);
    return `**${data.title || 'Live Metric Chart'}**\n\n| Date | Value${unit} | Note |\n| --- | --- | --- |\n${rows.join('\n')}`;
  }
  if (data.kind === 'milestone') {
    const cur = Number(data.current || 0);
    const tgt = Math.max(1, Number(data.target || 1));
    const pct = Math.min(100, Math.round((cur / tgt) * 100));
    return `**${data.title || 'Milestone Progress'}**: ${cur} / ${tgt} ${data.unit || ''} (${pct}%)`;
  }
  if (data.kind === 'tracker') {
    if (data.variant === 'checkin') {
      const logs = (data.logs || []).slice(-10);
      if (logs.length === 0) return `**${data.title || 'Daily Check-in'}** — No check-ins logged yet.`;
      const rows = logs.map((l) => `| ${l.date} | ${l.focus}/5 | ${l.energy}/5 |`);
      return `**${data.title || 'Daily Check-in'}**\n\n| Date | Focus | Energy |\n| --- | --- | --- |\n${rows.join('\n')}`;
    }
    const cur = Number(data.current || 0);
    const tot = Math.max(1, Number(data.total || 1));
    const pct = Math.min(100, Math.round((cur / tot) * 100));
    return `**${data.title || 'Tracker'}** (${data.status || 'Reading'}) — ${cur} / ${tot} ${data.unit || ''} (${pct}%) · Rating: ${'★'.repeat(data.rating || 0)}`;
  }
  if (data.kind === 'mindmap') {
    const lines = [`**${data.title || 'Mind-Map / Tree'}**`, ''];
    const walk = (node, depth = 0) => {
      if (!node) return;
      lines.push(`${'  '.repeat(depth)}- ${node.label || 'Node'}`);
      for (const ch of node.children || []) walk(ch, depth + 1);
    };
    if (data.root) walk(data.root, 0);
    return lines.join('\n');
  }
  return '';
}
