import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { CivicIssue } from '../types';
import { TranslationDict } from '../i18n/translations';
import { computeCivicHealthIndex } from '../lib/ranking';

interface Props {
  issues: CivicIssue[];
  t: TranslationDict;
}

export function CivicHealthPanel({ issues, t }: Props) {
  const health = computeCivicHealthIndex(issues);
  const ringData = [
    { name: 'Score', value: health.overallScore },
    { name: 'Gap', value: Math.max(0, 100 - health.overallScore) },
  ];
  const scoreColor =
    health.overallScore >= 75 ? '#16A34A' : health.overallScore >= 50 ? '#D97706' : '#DC2626';

  const factors = [
    { label: 'Resolution Rate (30%)', value: health.components.resolutionFactor, color: 'bg-[#16A34A]' },
    { label: 'Critical Safety (25%)', value: health.components.severityFactor, color: 'bg-[#DC2626]' },
    { label: 'Backlog Control (20%)', value: health.components.backlogFactor, color: 'bg-[#2563EB]' },
    { label: 'Response Speed (15%)', value: health.components.speedFactor, color: 'bg-[#0D9488]' },
    { label: 'Non-Recurrence (10%)', value: health.components.recurrenceFactor, color: 'bg-[#142B4A]' },
  ];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-4 flex items-center gap-5">
          <div className="w-28 h-28 shrink-0 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={ringData}
                  innerRadius={38}
                  outerRadius={50}
                  startAngle={90}
                  endAngle={-270}
                  dataKey="value"
                  stroke="none"
                >
                  <Cell fill={scoreColor} />
                  <Cell fill="#E2E8F0" />
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="font-mono text-2xl font-bold text-[#142B4A] tabular-nums">{health.overallScore}</span>
              <span className="text-[10px] text-slate-500">/ 100</span>
            </div>
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#142B4A]">{t.sections.healthIndexTitle}</h2>
            <p className="text-xs text-slate-500 leading-relaxed">{t.sections.healthMethodology}</p>
            <div className="text-xs text-slate-600 pt-1 tabular-nums">
              {health.resolutionRate}% resolved · {health.openCount} open · {health.recurringCount} recurring
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {factors.map((f) => (
            <div key={f.label} className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-600">{f.label}</div>
              <div className="font-mono text-lg font-bold text-[#142B4A] tabular-nums">{f.value}</div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full ${f.color}`} style={{ width: `${f.value}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
