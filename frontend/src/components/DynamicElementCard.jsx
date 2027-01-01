import { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  LineChart,
  Minus,
  Plus,
  Sparkles,
  Star,
  Target,
  Trash2,
} from 'lucide-react';
import { computeThreadStats, toDateKey } from '../lib/dynamicElements';
import { cn } from '../lib/cn';

function HeatmapElement({ data, stats, onUpdate }) {
  const [hovered, setHovered] = useState(null);

  const selectedMonth = useMemo(() => {
    if (typeof data.selectedMonth === 'string' && /^\d{4}-\d{2}$/.test(data.selectedMonth)) {
      return data.selectedMonth;
    }
    const entryKeys = Object.keys(data.entries || {}).sort();
    if (entryKeys.length > 0) {
      return entryKeys[entryKeys.length - 1].slice(0, 7);
    }
    return toDateKey(Date.now()).slice(0, 7);
  }, [data.selectedMonth, data.entries]);

  const [year, month] = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    return [y, m - 1];
  }, [selectedMonth]);

  const viewDate = useMemo(() => new Date(year, month, 1), [year, month]);
  const monthLabel = viewDate.toLocaleString([], { month: 'long', year: 'numeric' });
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDow = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0

  const shiftMonth = (delta) => {
    const next = new Date(year, month + delta, 1);
    const ym = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    onUpdate?.({ ...data, selectedMonth: ym });
  };

  const mode = data.mode === 'manual' ? 'manual' : 'auto';
  const sourceMap = mode === 'auto' ? stats.dailyActivity : data.entries || {};

  let activeDays = 0;
  let totalCount = 0;
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const count = Number(sourceMap[key] || 0);
    if (count > 0) activeDays++;
    totalCount += count;
    cells.push({ day: d, key, count });
  }

  const levelClass = (count) => {
    if (!count) return 'bg-bgMain border-borderMain text-textCardSub';
    if (count === 1) return 'bg-brandAccent/20 border-brandAccent/35 text-textMain';
    if (count === 2) return 'bg-brandAccent/45 border-brandAccent/55 text-textMain font-semibold';
    if (count === 3) return 'bg-brandAccent/75 border-brandAccent text-brandFg font-semibold';
    return 'bg-brandAccent border-brandAccent text-brandFg font-bold';
  };

  const handleCellClick = (cell) => {
    if (!cell) return;
    if (mode === 'auto') {
      setHovered(cell);
      return;
    }
    const nextVal = ((Number(data.entries?.[cell.key] || 0) + 1) % 5);
    const nextEntries = { ...(data.entries || {}) };
    if (nextVal === 0) delete nextEntries[cell.key];
    else nextEntries[cell.key] = nextVal;
    onUpdate?.({ ...data, entries: nextEntries });
  };

  return (
    <div className="rounded-xl border border-borderMain bg-bgSubtle/35 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold text-textHeaderTitle">
            {data.title || 'Monthly Consistency'}
          </span>
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[11px]">
          <button
            type="button"
            onClick={() => onUpdate?.({ ...data, mode: 'auto' })}
            className={cn(
              'px-2 py-0.5 rounded-md transition-colors',
              mode === 'auto' ? 'bg-bgCard text-textMain font-semibold shadow-2xs' : 'text-textCardSub'
            )}
          >
            Auto (Thread)
          </button>
          <button
            type="button"
            onClick={() => onUpdate?.({ ...data, mode: 'manual' })}
            className={cn(
              'px-2 py-0.5 rounded-md transition-colors',
              mode === 'manual' ? 'bg-bgCard text-textMain font-semibold shadow-2xs' : 'text-textCardSub'
            )}
          >
            Manual Click
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="p-1 rounded-md hover:bg-bgCard text-textCardSub hover:text-textMain"
          >
            <ChevronLeft className="size-3.5" />
          </button>
          <input
            type="month"
            value={selectedMonth}
            aria-label={`Choose month (${monthLabel})`}
            title={monthLabel}
            onChange={(e) => {
              if (/^\d{4}-\d{2}$/.test(e.target.value)) {
                onUpdate?.({ ...data, selectedMonth: e.target.value });
              }
            }}
            className="h-7 px-2 rounded-md border border-borderMain bg-bgCard font-semibold text-xs text-textMain cursor-pointer focus:outline-2 focus:outline-brandAccent"
          />
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="p-1 rounded-md hover:bg-bgCard text-textCardSub hover:text-textMain"
          >
            <ChevronRight className="size-3.5" />
          </button>
        </div>
        <div className="text-[11px] text-textCardSub tabular-nums">
          {activeDays} active {activeDays === 1 ? 'day' : 'days'} &middot; {totalCount} {totalCount === 1 ? 'log' : 'logs'}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-mono text-textCardSub">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <div key={i}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((cell, i) =>
          cell ? (
            <button
              key={cell.key}
              type="button"
              onClick={() => handleCellClick(cell)}
              onMouseEnter={() => setHovered(cell)}
              title={`${cell.key}: ${cell.count} ${cell.count === 1 ? 'log' : 'logs'}`}
              className={cn(
                'h-8 rounded-lg border text-[11px] font-mono flex items-center justify-center transition-all',
                levelClass(cell.count),
                mode === 'manual' && 'cursor-pointer hover:scale-105'
              )}
            >
              {cell.day}
            </button>
          ) : (
            <div key={`empty-${i}`} className="h-8" />
          )
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-textCardSub pt-1">
        <span>
          {hovered
            ? `${hovered.key}: ${hovered.count} ${hovered.count === 1 ? 'entry' : 'entries'}`
            : mode === 'manual'
              ? 'Click any day cell to log intensity (0–4)'
              : 'Auto-counts blocks & completed tasks by date'}
        </span>
        <div className="flex items-center gap-1" aria-hidden="true">
          <span className="size-2.5 rounded-xs bg-bgMain border border-borderMain" />
          <span className="size-2.5 rounded-xs bg-brandAccent/20" />
          <span className="size-2.5 rounded-xs bg-brandAccent/45" />
          <span className="size-2.5 rounded-xs bg-brandAccent/75" />
          <span className="size-2.5 rounded-xs bg-brandAccent" />
        </div>
      </div>
    </div>
  );
}

function MetricChartElement({ data, stats, onUpdate }) {
  const [dateInput, setDateInput] = useState(() => toDateKey(Date.now()));
  const [valInput, setValInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [hoverIdx, setHoverIdx] = useState(null);

  const chartType = data.chartType === 'bar' ? 'bar' : 'line';
  const source = data.source === 'auto-blocks' ? 'auto-blocks' : 'manual';

  const points = useMemo(() => {
    if (source === 'auto-blocks') {
      return Object.entries(stats.dailyWords || {})
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-14)
        .map(([date, value]) => ({ date, value, note: 'Words logged' }));
    }
    return (data.points || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  }, [source, stats.dailyWords, data.points]);

  const unit = source === 'auto-blocks' ? 'words' : data.unit || '';
  const values = points.map((p) => Number(p.value) || 0);
  const maxVal = Math.max(1, ...values);
  const totalVal = values.reduce((a, b) => a + b, 0);
  const avgVal = values.length ? (totalVal / values.length).toFixed(1) : '0';
  const latestVal = values.length ? values[values.length - 1] : 0;

  const W = 460;
  const H = 140;
  const PAD_X = 24;
  const PAD_Y = 18;
  const plotW = W - PAD_X * 2;
  const plotH = H - PAD_Y * 2;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? PAD_X + plotW / 2
        : PAD_X + (idx / (points.length - 1)) * plotW;
    const y = PAD_Y + plotH - ((Number(p.value) || 0) / maxVal) * plotH;
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x} ${PAD_Y + plotH} L ${coords[0].x} ${PAD_Y + plotH} Z`
      : '';

  const handleAddPoint = (e) => {
    e.preventDefault();
    const num = Number(valInput);
    if (!dateInput || Number.isNaN(num)) return;
    const nextPoints = [
      ...(data.points || []).filter((p) => p.date !== dateInput),
      { date: dateInput, value: num, note: noteInput.trim() },
    ].sort((a, b) => a.date.localeCompare(b.date));
    onUpdate?.({ ...data, points: nextPoints });
    setValInput('');
    setNoteInput('');
  };

  const removePoint = (date) => {
    onUpdate?.({
      ...data,
      points: (data.points || []).filter((p) => p.date !== date),
    });
  };

  return (
    <div className="rounded-xl border border-borderMain bg-bgSubtle/35 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {chartType === 'line' ? (
            <LineChart className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
          ) : (
            <BarChart3 className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
          )}
          <span className="text-sm font-semibold text-textHeaderTitle">
            {data.title || 'Progress Metrics'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[11px]">
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, chartType: 'line' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                chartType === 'line' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Line
            </button>
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, chartType: 'bar' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                chartType === 'bar' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Bar
            </button>
          </div>
          <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[11px]">
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, source: 'manual' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                source === 'manual' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Manual Log
            </button>
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, source: 'auto-blocks' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                source === 'auto-blocks' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Auto Words
            </button>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-bgCard border border-borderMain py-1.5 px-2">
          <div className="text-[10px] uppercase text-textCardSub">Latest</div>
          <div className="text-xs sm:text-sm font-bold text-textMain tabular-nums">
            {latestVal} {unit}
          </div>
        </div>
        <div className="rounded-lg bg-bgCard border border-borderMain py-1.5 px-2">
          <div className="text-[10px] uppercase text-textCardSub">Average</div>
          <div className="text-xs sm:text-sm font-bold text-textMain tabular-nums">
            {avgVal} {unit}
          </div>
        </div>
        <div className="rounded-lg bg-bgCard border border-borderMain py-1.5 px-2">
          <div className="text-[10px] uppercase text-textCardSub">Total</div>
          <div className="text-xs sm:text-sm font-bold text-brandAccent tabular-nums">
            {totalVal} {unit}
          </div>
        </div>
      </div>

      {/* SVG Chart */}
      <div className="rounded-xl bg-bgCard border border-borderMain p-2">
        {points.length === 0 ? (
          <div className="py-8 text-center text-xs text-textCardSub">
            No data points yet. Add your first log below.
          </div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36 overflow-visible">
            {[0, 0.5, 1].map((t, i) => {
              const y = PAD_Y + plotH * (1 - t);
              return (
                <line
                  key={i}
                  x1={PAD_X}
                  x2={W - PAD_X}
                  y1={y}
                  y2={y}
                  stroke="var(--border-main)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              );
            })}

            {chartType === 'line' ? (
              <>
                {coords.length > 1 && (
                  <path d={areaPath} fill="var(--brand)" fillOpacity="0.12" />
                )}
                {coords.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="var(--brand)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {coords.map((c, idx) => (
                  <g
                    key={c.date}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={hoverIdx === idx ? 5.5 : 4}
                      fill="var(--bg-card)"
                      stroke="var(--brand)"
                      strokeWidth="2.5"
                    />
                  </g>
                ))}
              </>
            ) : (
              coords.map((c, idx) => {
                const bw = Math.min(28, Math.max(10, plotW / Math.max(1, coords.length) - 8));
                const bh = Math.max(3, PAD_Y + plotH - c.y);
                return (
                  <rect
                    key={c.date}
                    x={c.x - bw / 2}
                    y={c.y}
                    width={bw}
                    height={bh}
                    rx="4"
                    fill="var(--brand)"
                    fillOpacity={hoverIdx === idx ? 1 : 0.8}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer transition-opacity"
                  />
                );
              })
            )}
          </svg>
        )}
        {hoverIdx !== null && coords[hoverIdx] && (
          <div className="text-[11px] text-center text-textMain font-medium pb-1">
            {coords[hoverIdx].date}:{' '}
            <span className="font-bold text-brandAccent">
              {coords[hoverIdx].value} {unit}
            </span>
            {coords[hoverIdx].note ? ` — ${coords[hoverIdx].note}` : ''}
          </div>
        )}
      </div>

      {/* Inline Quick Log */}
      {source === 'manual' && (
        <div className="space-y-2">
          <form onSubmit={handleAddPoint} className="flex flex-wrap items-center gap-1.5">
            <input
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="h-8 px-2 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain"
            />
            <input
              type="number"
              step="any"
              required
              value={valInput}
              onChange={(e) => setValInput(e.target.value)}
              placeholder={`Value (${unit || 'num'})`}
              className="w-24 h-8 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain"
            />
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Note (optional)"
              className="flex-1 min-w-28 h-8 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-lg bg-brandAccent text-brandFg text-xs font-medium hover:brightness-110"
            >
              Log
            </button>
          </form>

          {points.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {points.slice(-6).map((p) => (
                <span
                  key={p.date}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-bgCard border border-borderMain text-[11px] text-textMain"
                >
                  <span className="font-mono text-textCardSub">{p.date.slice(5)}</span>
                  <span className="font-semibold">
                    {p.value}
                    {unit ? ` ${unit}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePoint(p.date)}
                    aria-label={`Remove ${p.date}`}
                    className="text-textCardSub hover:text-red-600"
                  >
                    <Trash2 className="size-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MilestoneElement({ data, stats, onUpdate }) {
  const mode = data.mode === 'manual' ? 'manual' : 'auto-tasks';
  const current = mode === 'auto-tasks' ? stats.doneTasks : Number(data.current || 0);
  const target = mode === 'auto-tasks' ? Math.max(1, stats.totalTasks) : Math.max(1, Number(data.target || 1));
  const rawTotal = mode === 'auto-tasks' ? stats.totalTasks : Number(data.target || 1);
  const pct = rawTotal === 0 ? 0 : Math.min(100, Math.round((current / target) * 100));

  return (
    <div className="rounded-xl border border-borderMain bg-bgSubtle/35 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold text-textHeaderTitle">
            {data.title || 'Milestone Progress'}
          </span>
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[11px]">
          <button
            type="button"
            onClick={() => onUpdate?.({ ...data, mode: 'auto-tasks' })}
            className={cn(
              'px-2 py-0.5 rounded-md transition-colors',
              mode === 'auto-tasks' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
            )}
          >
            Auto (Tasks)
          </button>
          <button
            type="button"
            onClick={() => onUpdate?.({ ...data, mode: 'manual' })}
            className={cn(
              'px-2 py-0.5 rounded-md transition-colors',
              mode === 'manual' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
            )}
          >
            Manual Counter
          </button>
        </div>
      </div>

      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium text-textMain tabular-nums">
          {current} / {rawTotal} {mode === 'auto-tasks' ? 'tasks completed' : data.unit || 'steps'}
        </span>
        <span className="text-sm font-bold text-brandAccent tabular-nums">{pct}%</span>
      </div>

      <div className="h-3 rounded-full bg-bgMain border border-borderMain overflow-hidden">
        <div
          className="h-full bg-brandAccent rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {mode === 'manual' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, current: Math.max(0, current - 1) })}
              className="h-7 px-2 rounded-lg border border-borderMain bg-bgCard text-xs font-medium hover:bg-bgSubtle inline-flex items-center gap-1"
            >
              <Minus className="size-3" /> 1
            </button>
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, current: current + 1 })}
              className="h-7 px-2.5 rounded-lg bg-brandAccent text-brandFg text-xs font-medium hover:brightness-110 inline-flex items-center gap-1"
            >
              <Plus className="size-3" /> 1
            </button>
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, current: current + 5 })}
              className="h-7 px-2 rounded-lg border border-borderMain bg-bgCard text-xs font-medium hover:bg-bgSubtle"
            >
              +5
            </button>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-textCardSub">
            <span>Goal:</span>
            <input
              type="number"
              min={1}
              value={data.target || 10}
              onChange={(e) => onUpdate?.({ ...data, target: Math.max(1, Number(e.target.value) || 1) })}
              className="w-16 h-7 px-2 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain"
            />
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-textCardSub">
          Automatically updates whenever you check or uncheck <code>- [ ]</code> tasks in this thread.
        </p>
      )}
    </div>
  );
}

function TrackerElement({ data, onUpdate }) {
  const variant = data.variant === 'checkin' ? 'checkin' : 'course';
  const todayKey = toDateKey(Date.now());
  const logs = data.logs || [];
  const todayLog = logs.find((l) => l.date === todayKey) || { date: todayKey, focus: 4, energy: 4 };

  const setCheckin = (field, val) => {
    const nextToday = { ...todayLog, [field]: val };
    const nextLogs = [...logs.filter((l) => l.date !== todayKey), nextToday]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30);
    onUpdate?.({ ...data, logs: nextLogs });
  };

  return (
    <div className="rounded-xl border border-borderMain bg-bgSubtle/35 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {variant === 'course' ? (
            <BookOpen className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
          ) : (
            <Sparkles className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
          )}
          <span className="text-sm font-semibold text-textHeaderTitle">
            {variant === 'course' ? data.title || 'Book / Course Tracker' : 'Daily Focus & Energy'}
          </span>
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[11px]">
          <button
            type="button"
            onClick={() => onUpdate?.({ ...data, variant: 'course' })}
            className={cn(
              'px-2 py-0.5 rounded-md transition-colors',
              variant === 'course' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
            )}
          >
            Book / Course
          </button>
          <button
            type="button"
            onClick={() => onUpdate?.({ ...data, variant: 'checkin' })}
            className={cn(
              'px-2 py-0.5 rounded-md transition-colors',
              variant === 'checkin' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
            )}
          >
            Daily Check-in
          </button>
        </div>
      </div>

      {variant === 'course' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={data.status || 'Reading'}
              onChange={(e) => onUpdate?.({ ...data, status: e.target.value })}
              className="h-8 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs font-medium text-textMain"
            >
              <option value="Reading">Reading / In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Paused">Paused</option>
            </select>

            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => onUpdate?.({ ...data, rating: star })}
                  aria-label={`Rate ${star} stars`}
                  className="p-0.5"
                >
                  <Star
                    className={cn(
                      'size-4 transition-colors',
                      star <= (data.rating || 0)
                        ? 'text-amber-500 fill-amber-500'
                        : 'text-textCardSub/40'
                    )}
                  />
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const cur = Number(data.current || 0);
            const tot = Math.max(1, Number(data.total || 1));
            const pct = Math.min(100, Math.round((cur / tot) * 100));
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="tabular-nums text-textMain font-medium">
                    {cur} / {tot} {data.unit || 'chapters'}
                  </span>
                  <span className="font-bold text-brandAccent tabular-nums">{pct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-bgMain border border-borderMain overflow-hidden">
                  <div
                    className="h-full bg-brandAccent rounded-full transition-[width] duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdate?.({ ...data, current: Math.max(0, cur - 1) })}
                      className="h-7 px-2 rounded-lg border border-borderMain bg-bgCard text-xs hover:bg-bgSubtle"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate?.({
                          ...data,
                          current: Math.min(tot, cur + 1),
                          status: cur + 1 >= tot ? 'Completed' : data.status,
                        })
                      }
                      className="h-7 px-2.5 rounded-lg bg-brandAccent text-brandFg text-xs font-medium hover:brightness-110"
                    >
                      +1 {data.unit ? data.unit.replace(/s$/, '') : 'step'}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-textCardSub">
                    <span>Total:</span>
                    <input
                      type="number"
                      min={1}
                      value={tot}
                      onChange={(e) =>
                        onUpdate?.({ ...data, total: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-16 h-7 px-2 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain"
                    />
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-2.5 rounded-lg bg-bgCard border border-borderMain">
              <div className="text-[11px] font-medium text-textCardSub mb-1.5">
                Today&apos;s Focus ({todayKey})
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCheckin('focus', n)}
                    className={cn(
                      'flex-1 h-7 rounded-md text-xs font-semibold border transition-colors',
                      todayLog.focus === n
                        ? 'bg-brandAccent text-brandFg border-brandAccent'
                        : 'bg-bgMain border-borderMain text-textMain hover:bg-bgSubtle'
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-bgCard border border-borderMain">
              <div className="text-[11px] font-medium text-textCardSub mb-1.5">
                Today&apos;s Energy ({todayKey})
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCheckin('energy', n)}
                    className={cn(
                      'flex-1 h-7 rounded-md text-xs font-semibold border transition-colors',
                      todayLog.energy === n
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-bgMain border-borderMain text-textMain hover:bg-bgSubtle'
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {logs.length > 0 && (
            <div className="flex items-center gap-2 text-[11px] text-textCardSub flex-wrap">
              <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Recent days:</span>
              {logs.slice(-7).map((l) => (
                <span
                  key={l.date}
                  className="px-2 py-0.5 rounded bg-bgCard border border-borderMain font-mono text-[10px] text-textMain"
                >
                  {l.date.slice(5)} · F:{l.focus} E:{l.energy}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MindMapElement({ data, threadBlocks = [], onUpdate }) {
  const mode = data.mode === 'auto-thread' ? 'auto-thread' : 'custom';
  const layout = data.layout === 'tree' ? 'tree' : 'mindmap';

  const autoRoot = useMemo(() => {
    const children = [];
    for (const b of threadBlocks) {
      if ((b.content || '').trim().startsWith('```tb-element')) continue;
      const headings = [];
      let inFence = false;
      for (const line of (b.content || '').replace(/\r\n/g, '\n').split('\n')) {
        if (/^```/.test(line.trim())) {
          inFence = !inFence;
          continue;
        }
        if (inFence) continue;
        const hm = line.match(/^#{1,3}\s+(.+)$/);
        if (hm) headings.push(hm[1].trim().slice(0, 28));
        if (headings.length >= 4) break;
      }
      children.push({
        id: `blk-${b.id}`,
        blockId: b.id,
        label: (b.title || 'Untitled').slice(0, 28),
        children: headings.map((h, i) => ({
          id: `blk-${b.id}-h-${i}`,
          blockId: b.id,
          label: h,
          children: [],
        })),
      });
    }
    return {
      id: 'root',
      label: data.title || 'Thread Map',
      children,
    };
  }, [threadBlocks, data.title]);

  const activeRoot = mode === 'auto-thread' ? autoRoot : data.root || { id: 'root', label: 'Main Topic', children: [] };
  const [selectedId, setSelectedId] = useState('root');
  const [newChildLabel, setNewChildLabel] = useState('');
  const [renameValue, setRenameValue] = useState('');

  const findNode = (node, id) => {
    if (!node) return null;
    if (node.id === id) return node;
    for (const ch of node.children || []) {
      const hit = findNode(ch, id);
      if (hit) return hit;
    }
    return null;
  };

  const selectedNode = useMemo(
    () => findNode(activeRoot, selectedId) || activeRoot,
    [activeRoot, selectedId]
  );

  const mutateTree = (node, fn) => {
    const mappedChildren = (node.children || [])
      .map((ch) => mutateTree(ch, fn))
      .filter(Boolean);
    return fn({ ...node, children: mappedChildren });
  };

  const handleAddChild = (e) => {
    e.preventDefault();
    const label = newChildLabel.trim();
    if (!label || mode !== 'custom') return;
    const newId = `n_${Date.now().toString(36)}`;
    const nextRoot = mutateTree(activeRoot, (n) =>
      n.id === selectedNode.id
        ? { ...n, children: [...(n.children || []), { id: newId, label: label.slice(0, 32), children: [] }] }
        : n
    );
    onUpdate?.({ ...data, root: nextRoot });
    setNewChildLabel('');
    setSelectedId(newId);
  };

  const handleRenameSelected = (e) => {
    e.preventDefault();
    const label = renameValue.trim();
    if (!label || mode !== 'custom') return;
    const nextRoot = mutateTree(activeRoot, (n) =>
      n.id === selectedNode.id ? { ...n, label: label.slice(0, 32) } : n
    );
    onUpdate?.({ ...data, root: nextRoot });
    setRenameValue('');
  };

  const handleDeleteSelected = () => {
    if (mode !== 'custom' || selectedNode.id === activeRoot.id) return;
    const nextRoot = mutateTree(activeRoot, (n) => (n.id === selectedNode.id ? null : n));
    onUpdate?.({ ...data, root: nextRoot });
    setSelectedId(activeRoot.id);
  };

  // Compute clean non-overlapping SVG coordinates for Tree & Mind-Map layouts
  const graph = useMemo(() => {
    const NODE_H = 30;
    const STEP_Y = 44;
    const STEP_X = 165;
    const nodes = [];
    const edges = [];

    const countLeaves = (n) => {
      const ch = n.children || [];
      if (ch.length === 0) return 1;
      return ch.reduce((acc, c) => acc + countLeaves(c), 0);
    };

    const layoutBranch = (node, depth, dir, yTop) => {
      const leaves = countLeaves(node);
      const yCenter = yTop + (leaves * STEP_Y) / 2;
      const x = dir * depth * STEP_X;
      const w = Math.min(148, Math.max(78, (node.label || '').length * 7.2 + 24));
      const placed = { ...node, x, y: yCenter, w, h: NODE_H, depth, dir };
      nodes.push(placed);

      let curY = yTop;
      for (const ch of node.children || []) {
        const chLeaves = countLeaves(ch);
        const childPlaced = layoutBranch(ch, depth + 1, dir, curY);
        edges.push({ from: placed, to: childPlaced, dir });
        curY += chLeaves * STEP_Y;
      }
      return placed;
    };

    const rootChildren = activeRoot.children || [];
    const rootW = Math.min(168, Math.max(96, (activeRoot.label || '').length * 7.8 + 28));

    if (layout === 'tree') {
      const totalLeaves = countLeaves(activeRoot);
      const rootNode = { ...activeRoot, x: 0, y: (totalLeaves * STEP_Y) / 2, w: rootW, h: 34, depth: 0, dir: 1 };
      nodes.push(rootNode);
      let curY = 0;
      for (const ch of rootChildren) {
        const chLeaves = countLeaves(ch);
        const childPlaced = layoutBranch(ch, 1, 1, curY);
        edges.push({ from: rootNode, to: childPlaced, dir: 1 });
        curY += chLeaves * STEP_Y;
      }
    } else {
      // Mind-map: split top-level branches left & right around center root
      const rightChildren = [];
      const leftChildren = [];
      rootChildren.forEach((ch, idx) => {
        if (idx % 2 === 0) rightChildren.push(ch);
        else leftChildren.push(ch);
      });
      const rightLeaves = Math.max(1, rightChildren.reduce((a, c) => a + countLeaves(c), 0));
      const leftLeaves = Math.max(1, leftChildren.reduce((a, c) => a + countLeaves(c), 0));
      const maxSpan = Math.max(rightLeaves, leftLeaves) * STEP_Y;
      const rootNode = { ...activeRoot, x: 0, y: maxSpan / 2, w: rootW, h: 34, depth: 0, dir: 0 };
      nodes.push(rootNode);

      let ry = (maxSpan - rightLeaves * STEP_Y) / 2;
      for (const ch of rightChildren) {
        const cl = countLeaves(ch);
        const childPlaced = layoutBranch(ch, 1, 1, ry);
        edges.push({ from: rootNode, to: childPlaced, dir: 1 });
        ry += cl * STEP_Y;
      }
      let ly = (maxSpan - leftLeaves * STEP_Y) / 2;
      for (const ch of leftChildren) {
        const cl = countLeaves(ch);
        const childPlaced = layoutBranch(ch, 1, -1, ly);
        edges.push({ from: rootNode, to: childPlaced, dir: -1 });
        ly += cl * STEP_Y;
      }
    }

    let minX = -120;
    let maxX = 120;
    let minY = 0;
    let maxY = 120;
    if (nodes.length > 0) {
      minX = Math.min(...nodes.map((n) => n.x - n.w / 2)) - 24;
      maxX = Math.max(...nodes.map((n) => n.x + n.w / 2)) + 24;
      minY = Math.min(...nodes.map((n) => n.y - n.h / 2)) - 20;
      maxY = Math.max(...nodes.map((n) => n.y + n.h / 2)) + 20;
    }
    return {
      nodes,
      edges,
      viewBox: `${minX} ${minY} ${Math.max(240, maxX - minX)} ${Math.max(140, maxY - minY)}`,
      height: Math.min(420, Math.max(190, maxY - minY)),
    };
  }, [activeRoot, layout]);

  return (
    <div className="rounded-xl border border-borderMain bg-bgSubtle/35 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold text-textHeaderTitle">
            {data.title || 'Topic Mind-Map'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[11px]">
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, layout: 'mindmap' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                layout === 'mindmap' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Mind-Map
            </button>
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, layout: 'tree' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                layout === 'tree' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Tree
            </button>
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[11px]">
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, mode: 'custom' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                mode === 'custom' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Custom
            </button>
            <button
              type="button"
              onClick={() => onUpdate?.({ ...data, mode: 'auto-thread' })}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                mode === 'auto-thread' ? 'bg-bgCard text-textMain font-semibold' : 'text-textCardSub'
              )}
            >
              Auto (Thread)
            </button>
          </div>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="rounded-xl bg-bgCard border border-borderMain p-2 overflow-x-auto">
        <svg
          viewBox={graph.viewBox}
          style={{ minHeight: `${graph.height}px` }}
          className="w-full h-auto select-none"
        >
          {graph.edges.map((edge, idx) => {
            const x1 = edge.from.x + (edge.dir >= 0 ? edge.from.w / 2 : -edge.from.w / 2);
            const y1 = edge.from.y;
            const x2 = edge.to.x - (edge.dir >= 0 ? edge.to.w / 2 : -edge.to.w / 2);
            const y2 = edge.to.y;
            const cx = (x1 + x2) / 2;
            return (
              <path
                key={idx}
                d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke="var(--border-main)"
                strokeWidth="2"
              />
            );
          })}

          {graph.nodes.map((node) => {
            const isRoot = node.depth === 0;
            const isSelected = mode === 'custom' && node.id === selectedNode.id;
            return (
              <g
                key={node.id}
                onClick={() => {
                  if (mode === 'custom') {
                    setSelectedId(node.id);
                    setRenameValue(node.label);
                  } else if (node.blockId) {
                    document
                      .getElementById(`block-card-${node.blockId}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                }}
                className="cursor-pointer"
              >
                <rect
                  x={node.x - node.w / 2}
                  y={node.y - node.h / 2}
                  width={node.w}
                  height={node.h}
                  rx={isRoot ? 12 : 9}
                  fill={isRoot ? 'var(--brand)' : 'var(--bg-subtle)'}
                  stroke={isSelected ? 'var(--brand)' : isRoot ? 'var(--brand)' : 'var(--border-main)'}
                  strokeWidth={isSelected ? 2.5 : 1.4}
                />
                <text
                  x={node.x}
                  y={node.y + 4}
                  textAnchor="middle"
                  fill={isRoot ? 'var(--brand-fg)' : 'var(--text-main)'}
                  fontSize={isRoot ? '12' : '11'}
                  fontWeight={isRoot ? '700' : '600'}
                  fontFamily="var(--font-sans)"
                >
                  {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {mode === 'custom' ? (
        <div className="space-y-2 pt-0.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-textCardSub">
            <span>
              Selected: <strong className="text-textMain">{selectedNode.label}</strong>
            </span>
            {selectedNode.id !== activeRoot.id && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline"
              >
                <Trash2 className="size-3" aria-hidden="true" />
                <span>Delete branch</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <form onSubmit={handleAddChild} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newChildLabel}
                onChange={(e) => setNewChildLabel(e.target.value)}
                placeholder={`Add child to "${selectedNode.label}"...`}
                maxLength={32}
                className="flex-1 h-8 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain"
              />
              <button
                type="submit"
                className="h-8 px-2.5 rounded-lg bg-brandAccent text-brandFg text-xs font-medium inline-flex items-center gap-1 hover:brightness-110 shrink-0"
              >
                <Plus className="size-3" aria-hidden="true" />
                <span>Branch</span>
              </button>
            </form>

            <form onSubmit={handleRenameSelected} className="flex items-center gap-1.5">
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="Rename selected node..."
                maxLength={32}
                className="flex-1 h-8 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain"
              />
              <button
                type="submit"
                className="h-8 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs font-medium text-textMain hover:bg-bgSubtle shrink-0"
              >
                Rename
              </button>
            </form>
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-textCardSub">
          Auto-generated from all blocks &amp; headings in this thread. Click any node to jump to that block.
        </p>
      )}
    </div>
  );
}

export function DynamicElementCard({ data, threadBlocks = [], onUpdateElement }) {
  const stats = useMemo(() => computeThreadStats(threadBlocks), [threadBlocks]);

  if (!data || !data.kind) return null;
  if (data.kind === 'heatmap') {
    return <HeatmapElement data={data} stats={stats} onUpdate={onUpdateElement} />;
  }
  if (data.kind === 'metric-chart') {
    return <MetricChartElement data={data} stats={stats} onUpdate={onUpdateElement} />;
  }
  if (data.kind === 'milestone') {
    return <MilestoneElement data={data} stats={stats} onUpdate={onUpdateElement} />;
  }
  if (data.kind === 'tracker') {
    return <TrackerElement data={data} onUpdate={onUpdateElement} />;
  }
  if (data.kind === 'mindmap') {
    return <MindMapElement data={data} threadBlocks={threadBlocks} onUpdate={onUpdateElement} />;
  }
  return null;
}
