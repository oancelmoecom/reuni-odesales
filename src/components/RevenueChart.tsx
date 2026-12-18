import { useEffect, useMemo, useState } from 'react';
import type { ChartDataPoint, ChartGranularity, WorkspaceData } from '../types/sales';
import { buildRevenueSeries, isClosedSale, isPendingSale } from '../utils/analyticsEngine';
import { formatBRL } from '../utils/formatters';

interface RevenueChartProps {
  workspace: WorkspaceData;
  referenceDateISO: string;
  initialGranularity?: ChartGranularity;
}

const GRANULARITY_OPTIONS: Array<{ id: ChartGranularity; label: string }> = [
  { id: 'diario', label: 'Diário' },
  { id: 'semanal', label: 'Semanal' },
  { id: 'mensal', label: 'Mensal' },
  { id: 'anual', label: 'Anual' },
];

type RingSliceKey = 'realized' | 'pending' | 'rejected';

export function RevenueChart({
  workspace,
  referenceDateISO,
  initialGranularity = 'diario',
}: RevenueChartProps) {
  const [granularity, setGranularity] = useState<ChartGranularity>(initialGranularity);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [activeSlice, setActiveSlice] = useState<RingSliceKey | null>(null);

  const series = useMemo(
    () => buildRevenueSeries(workspace, granularity, referenceDateISO),
    [workspace, granularity, referenceDateISO]
  );

  // Circular telemetry ring breakdown
  const ringStats = useMemo(() => {
    let realizedValue = 0;
    let realizedCount = 0;
    let pendingValue = 0;
    let pendingCount = 0;
    let rejectedValue = 0;
    let rejectedCount = 0;

    for (const m of workspace.meetings) {
      if (isClosedSale(m)) {
        realizedValue += m.realizedValue ?? 0;
        realizedCount += 1;
      } else if (m.saleOutcome === 'nao_realizada') {
        rejectedValue += m.predictedValue;
        rejectedCount += 1;
      } else if (isPendingSale(m)) {
        pendingValue += m.predictedValue;
        pendingCount += 1;
      }
    }

    const totalVolume = realizedValue + pendingValue + rejectedValue;
    const decided = realizedCount + rejectedCount;
    const approvalRate = decided > 0 ? Math.round((realizedCount / decided) * 100) : 0;

    const slices: Array<{
      key: RingSliceKey;
      label: string;
      value: number;
      count: number;
      color: string;
      glow: string;
      pct: number;
    }> = [
      {
        key: 'realized',
        label: 'Faturamento Líquido',
        value: realizedValue,
        count: realizedCount,
        color: '#10F29A',
        glow: 'rgba(16, 242, 154, 0.55)',
        pct: totalVolume > 0 ? (realizedValue / totalVolume) * 100 : 0,
      },
      {
        key: 'pending',
        label: 'Previsto a Receber',
        value: pendingValue,
        count: pendingCount,
        color: '#F5C451',
        glow: 'rgba(245, 196, 81, 0.55)',
        pct: totalVolume > 0 ? (pendingValue / totalVolume) * 100 : 0,
      },
      {
        key: 'rejected',
        label: 'Não Aprovadas',
        value: rejectedValue,
        count: rejectedCount,
        color: '#FF4D6D',
        glow: 'rgba(255, 77, 109, 0.5)',
        pct: totalVolume > 0 ? (rejectedValue / totalVolume) * 100 : 0,
      },
    ];

    return {
      totalVolume,
      realizedValue,
      approvalRate,
      slices,
    };
  }, [workspace.meetings]);

  useEffect(() => {
    if (series.length === 0) {
      setSelectedKey(null);
      return;
    }
    const matchingToday = series.find((p) => p.key === referenceDateISO);
    const matchingNonZero = [...series].reverse().find((p) => p.realized > 0 || p.predicted > 0);
    setSelectedKey(matchingToday?.key ?? matchingNonZero?.key ?? series[series.length - 1].key);
  }, [series, referenceDateISO]);

  const selectedPoint: ChartDataPoint | null =
    series.find((p) => p.key === selectedKey) ?? series[series.length - 1] ?? null;

  // Line Chart geometry
  const width = 760;
  const height = 250;
  const padLeft = 64;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = useMemo(() => {
    let m = 0;
    for (const p of series) {
      if (p.realized > m) m = p.realized;
      if (p.predicted > m) m = p.predicted;
    }
    return m > 0 ? m * 1.15 : 1000;
  }, [series]);

  const getX = (index: number) => {
    if (series.length <= 1) return padLeft + plotW / 2;
    return padLeft + (index / (series.length - 1)) * plotW;
  };

  const getY = (value: number) => {
    const ratio = Math.max(0, Math.min(1, value / maxVal));
    return padTop + plotH - ratio * plotH;
  };

  const buildPath = (accessor: (p: ChartDataPoint) => number) => {
    if (series.length === 0) return '';
    return series
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(2)} ${getY(accessor(p)).toFixed(2)}`)
      .join(' ');
  };

  const realizedPath = buildPath((p) => p.realized);
  const predictedPath = buildPath((p) => p.predicted);

  const realizedAreaPath =
    series.length > 0
      ? `${realizedPath} L ${getX(series.length - 1).toFixed(2)} ${(padTop + plotH).toFixed(2)} L ${getX(0).toFixed(2)} ${(padTop + plotH).toFixed(2)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => ({
    value: maxVal * r,
    y: padTop + plotH - r * plotH,
  }));

  const labelStep = series.length > 16 ? 3 : series.length > 12 ? 2 : 1;

  // Circular Ring geometry
  const ringRadius = 86;
  const ringCirc = 2 * Math.PI * ringRadius;
  let runningOffset = 0;

  const focusedSlice = activeSlice
    ? ringStats.slices.find((s) => s.key === activeSlice)
    : null;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Circular HUD Telemetry Chart */}
      <section className="tech-card flex flex-col justify-between rounded-2xl p-5 sm:p-6 xl:col-span-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white sm:text-lg">
              Radar Circular de Vendas
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Proporção entre faturamento líquido, previsões e não aprovadas.
            </p>
          </div>
          <span className="font-mono-tabular shrink-0 whitespace-nowrap rounded-lg border border-[#10F29A]/35 bg-[#10F29A]/10 px-2.5 py-1 text-xs font-semibold text-[#10F29A]">
            {ringStats.approvalRate}% aprov.
          </span>
        </div>

        <div className="my-5 flex flex-col items-center justify-center">
          <div className="relative h-56 w-56 sm:h-60 sm:w-60">
            <svg
              viewBox="0 0 220 220"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label="Gráfico circular tecnológico de vendas e previsões"
            >
              <defs>
                <filter id="hudGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Outer HUD segmented ring */}
              <circle
                cx="110"
                cy="110"
                r="102"
                fill="none"
                stroke="rgba(245,196,81,0.16)"
                strokeWidth="1.5"
                strokeDasharray="3 6"
              />
              <circle
                cx="110"
                cy="110"
                r="70"
                fill="none"
                stroke="rgba(34,211,238,0.14)"
                strokeWidth="1"
              />

              {/* Base track */}
              <circle
                cx="110"
                cy="110"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="16"
              />

              {ringStats.totalVolume > 0 &&
                ringStats.slices.map((slice) => {
                  if (slice.value <= 0) return null;
                  const segLength = (slice.value / ringStats.totalVolume) * ringCirc;
                  const gap = ringStats.slices.filter((s) => s.value > 0).length > 1 ? 4 : 0;
                  const dashLen = Math.max(0, segLength - gap);
                  const dashOffset = -runningOffset;
                  runningOffset += segLength;
                  const isFocused = activeSlice === slice.key;

                  return (
                    <circle
                      key={slice.key}
                      cx="110"
                      cy="110"
                      r={ringRadius}
                      fill="none"
                      stroke={slice.color}
                      strokeWidth={isFocused ? 20 : 16}
                      strokeLinecap="round"
                      strokeDasharray={`${dashLen} ${ringCirc}`}
                      strokeDashoffset={dashOffset}
                      filter="url(#hudGlow)"
                      className="cursor-pointer transition-all duration-300"
                      onMouseEnter={() => setActiveSlice(slice.key)}
                      onMouseLeave={() => setActiveSlice(null)}
                      onClick={() =>
                        setActiveSlice((prev) => (prev === slice.key ? null : slice.key))
                      }
                    />
                  );
                })}
            </svg>

            {/* Center Telemetry Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
              <span className="text-[11px] font-medium text-zinc-400">
                {focusedSlice ? focusedSlice.label : 'Faturamento Líquido'}
              </span>
              <span
                className="mt-0.5 font-mono-tabular text-base font-bold sm:text-lg"
                style={{ color: focusedSlice ? focusedSlice.color : '#10F29A' }}
              >
                {formatBRL(focusedSlice ? focusedSlice.value : ringStats.realizedValue)}
              </span>
              <span className="mt-0.5 font-mono-tabular text-[10px] text-zinc-500">
                {focusedSlice
                  ? `${Math.round(focusedSlice.pct)}% · ${focusedSlice.count} reg.`
                  : `${ringStats.slices[0].count} aprovada(s)`}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Legend */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-1">
          {ringStats.slices.map((slice) => (
            <button
              key={slice.key}
              type="button"
              onMouseEnter={() => setActiveSlice(slice.key)}
              onMouseLeave={() => setActiveSlice(null)}
              onClick={() => setActiveSlice((prev) => (prev === slice.key ? null : slice.key))}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                activeSlice === slice.key
                  ? 'border-white/25 bg-white/[0.06]'
                  : 'border-white/[0.06] bg-[#060609]/80 hover:border-white/15'
              }`}
            >
              <span className="flex items-center gap-2 text-xs text-zinc-200">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: slice.color, boxShadow: `0 0 10px ${slice.glow}` }}
                />
                {slice.label}
              </span>
              <span className="font-mono-tabular text-xs font-semibold text-white">
                {formatBRL(slice.value)}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Luminous Technological Trend Chart */}
      <section className="tech-card flex flex-col justify-between rounded-2xl p-5 sm:p-6 xl:col-span-7">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white sm:text-lg">
              Evolução de Faturamento
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Curva luminosa de faturamento líquido e previsão ao longo do período.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#060609] p-1">
            {GRANULARITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGranularity(opt.id)}
                className={`min-h-[32px] whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-all sm:px-3 ${
                  granularity === opt.id
                    ? 'bg-[#F5C451] text-[#060609] shadow-[0_0_14px_rgba(245,196,81,0.28)]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Legend & selected period inspection bar */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
            <span className="inline-flex items-center gap-2">
              <span className="h-0.5 w-4 bg-[#10F29A] shadow-[0_0_8px_#10F29A]" />
              Faturamento Líquido
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-[#F5C451]" />
              Previsto
            </span>
          </div>

          {selectedPoint && (
            <div
              data-testid="chart-selected-summary"
              className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#060609] px-3 py-1.5 text-xs"
            >
              <span className="font-semibold text-[#F5C451]">{selectedPoint.fullLabel}</span>
              <span className="text-zinc-400">
                Líquido:{' '}
                <strong className="font-mono-tabular text-[#10F29A]">
                  {formatBRL(selectedPoint.realized)}
                </strong>
              </span>
              <span className="text-zinc-400">
                Previsto:{' '}
                <strong className="font-mono-tabular text-white">
                  {formatBRL(selectedPoint.predicted)}
                </strong>
              </span>
            </div>
          )}
        </div>

        {/* SVG Interactive Line Chart */}
        <div className="mt-4 w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-[240px] w-full min-w-[520px]"
            role="img"
            aria-label="Gráfico de linha tecnológico de faturamento líquido"
          >
            <defs>
              <linearGradient id="realizedTechGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10F29A" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#10F29A" stopOpacity="0.0" />
              </linearGradient>
              <filter id="lineGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {yTicks.map((t, idx) => (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={t.y}
                  x2={width - padRight}
                  y2={t.y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={t.y + 4}
                  textAnchor="end"
                  fill="#71717a"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {t.value >= 1000 ? `${(t.value / 1000).toFixed(1)}k` : Math.round(t.value)}
                </text>
              </g>
            ))}

            {selectedPoint && (
              <line
                x1={getX(series.findIndex((p) => p.key === selectedPoint.key))}
                y1={padTop}
                x2={getX(series.findIndex((p) => p.key === selectedPoint.key))}
                y2={padTop + plotH}
                stroke="rgba(245,196,81,0.4)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}

            {realizedAreaPath && <path d={realizedAreaPath} fill="url(#realizedTechGrad)" />}

            {predictedPath && (
              <path
                d={predictedPath}
                fill="none"
                stroke="#F5C451"
                strokeWidth="2"
                strokeDasharray="5 4"
              />
            )}

            {realizedPath && (
              <path
                d={realizedPath}
                fill="none"
                stroke="#10F29A"
                strokeWidth="2.75"
                filter="url(#lineGlow)"
              />
            )}

            {series.map((p, idx) => {
              const cx = getX(idx);
              const cyRealized = getY(p.realized);
              const cyPredicted = getY(p.predicted);
              const isSelected = selectedPoint?.key === p.key;

              return (
                <g
                  key={p.key}
                  className="cursor-pointer"
                  onClick={() => setSelectedKey(p.key)}
                  onMouseEnter={() => setSelectedKey(p.key)}
                >
                  <rect
                    x={cx - Math.max(8, plotW / Math.max(series.length, 1) / 2)}
                    y={padTop}
                    width={Math.max(16, plotW / Math.max(series.length, 1))}
                    height={plotH + 24}
                    fill="transparent"
                  />

                  {(isSelected || p.predicted > 0) && (
                    <circle
                      cx={cx}
                      cy={cyPredicted}
                      r={isSelected ? 4.5 : 3}
                      fill="#F5C451"
                      stroke="#0d0e14"
                      strokeWidth="1.5"
                    />
                  )}

                  {(isSelected || p.realized > 0) && (
                    <circle
                      cx={cx}
                      cy={cyRealized}
                      r={isSelected ? 5.5 : 3.5}
                      fill="#10F29A"
                      stroke="#0d0e14"
                      strokeWidth="1.5"
                    />
                  )}

                  {(idx % labelStep === 0 || idx === series.length - 1) && (
                    <text
                      x={cx}
                      y={height - 10}
                      textAnchor="middle"
                      fill={isSelected ? '#F5C451' : '#71717a'}
                      fontSize="10"
                      fontWeight={isSelected ? '600' : '400'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {p.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>
    </div>
  );
}
