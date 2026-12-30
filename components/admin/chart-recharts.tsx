"use client";

import { useId } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatChartAxis, formatChartValue, type ChartFormat } from "@/lib/admin/chart-format";

import type { Point } from "./charts";

const DEFAULT_COLORS = [
  "var(--bjork-chart-primary)",
  "var(--bjork-chart-secondary)",
  "var(--blk-warning)",
  "var(--blk-accent-ink)",
  "var(--blk-error)",
  "var(--color-dim)",
];

const tooltipStyle = {
  backgroundColor: "var(--bjork-panel)",
  border: "1px solid var(--bjork-border-strong)",
  borderRadius: "10px",
  color: "var(--bjork-text)",
  fontSize: "12px",
  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
};

const tooltipLabelStyle = {
  color: "var(--bjork-text-medium)",
  marginBottom: "4px",
};

const tooltipItemStyle = {
  color: "var(--bjork-text)",
  padding: 0,
};

const axisTick = {
  fill: "var(--bjork-text-muted)",
  fontSize: 10.5,
};

function formatTooltipValue(value: unknown, format: ChartFormat): string {
  return formatChartValue(Number(value ?? 0), format);
}

export function AreaTrend({
  points,
  secondary,
  height = 180,
  format = "number",
  tone = "var(--bjork-chart-primary)",
  secondaryTone = "var(--bjork-chart-secondary)",
  xTicks = 3,
  primaryName = "Nilai",
  secondaryName = "Pembanding",
  ariaLabel = "Grafik tren",
  className,
}: {
  points: Point[];
  secondary?: Point[];
  height?: number;
  format?: ChartFormat;
  tone?: string;
  secondaryTone?: string;
  xTicks?: number;
  primaryName?: string;
  secondaryName?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const gradientId = useId().replace(/[^a-z0-9]/gi, "");
  const data = points.map((point, index) => ({
    label: point.label,
    value: point.value,
    secondary: secondary ? (secondary[index]?.value ?? 0) : 0,
  }));
  const peak = Math.max(
    0,
    ...points.map((point) => point.value),
    ...(secondary ?? []).map((point) => point.value),
  );
  const tickInterval: number | "preserveStartEnd" =
    xTicks > 0 && data.length > xTicks
      ? Math.max(0, Math.ceil(data.length / xTicks) - 1)
      : "preserveStartEnd";

  return (
    <div className={className}>
      {peak > 0 ? (
        <p className="mb-1 text-right text-[10.5px] text-[color:var(--bjork-text-faint)]">
          Puncak {formatChartValue(peak, format)}
        </p>
      ) : null}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={tone} stopOpacity={0.25} />
                <stop offset="100%" stopColor={tone} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--bjork-border)"
              strokeDasharray="4 6"
            />
            <XAxis
              dataKey="label"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              interval={tickInterval}
              minTickGap={16}
              tickMargin={8}
            />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={format === "currency" ? 64 : 42}
              tickFormatter={(value) => formatChartAxis(Number(value), format)}
              domain={[
                (min: number) => Math.min(0, min),
                (max: number) => Math.max(0, max),
              ]}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={tooltipLabelStyle}
              itemStyle={tooltipItemStyle}
              cursor={{ stroke: "var(--bjork-border-strong)", strokeWidth: 1 }}
              formatter={(value, name) => [
                formatTooltipValue(value, format),
                String(name ?? ""),
              ]}
            />
            <Area
              type="monotone"
              dataKey="value"
              name={primaryName}
              stroke={tone}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
              isAnimationActive="auto"
              animationDuration={800}
            />
            {secondary ? (
              <Area
                type="monotone"
                dataKey="secondary"
                name={secondaryName}
                stroke={secondaryTone}
                strokeWidth={2}
                strokeDasharray="6 5"
                fill="transparent"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
                isAnimationActive="auto"
                animationDuration={800}
              />
            ) : null}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {secondary ? (
        <div className="mt-2 flex flex-wrap gap-3 text-[10.5px] text-[color:var(--bjork-text-muted)]">
          <span className="flex items-center gap-1.5">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: tone }}
            />
            {primaryName}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="h-0.5 w-4"
              style={{ backgroundColor: secondaryTone }}
            />
            {secondaryName}
          </span>
        </div>
      ) : null}
      <span className="sr-only">{ariaLabel}</span>
    </div>
  );
}

export function BarSeries({
  points,
  height = 140,
  format = "number",
  tone = "var(--bjork-chart-primary)",
  ariaLabel = "Grafik batang",
  className,
}: {
  points: Point[];
  height?: number;
  format?: ChartFormat;
  tone?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const peak = Math.max(0, ...points.map((point) => point.value));

  return (
    <div className={className}>
      {peak > 0 ? (
        <p className="mb-1 text-right text-[10.5px] text-[color:var(--bjork-text-faint)]">
          Puncak {formatChartValue(peak, format)}
        </p>
      ) : null}
      <div
        style={{ height }}
        role="img"
        aria-label={ariaLabel}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={points}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--bjork-border)"
              strokeDasharray="4 6"
            />
            <XAxis
              dataKey="label"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
              tickMargin={8}
            />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={format === "currency" ? 64 : 42}
              tickFormatter={(value) => formatChartAxis(Number(value), format)}
              domain={[
                (min: number) => Math.min(0, min),
                (max: number) => Math.max(0, max),
              ]}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={tooltipLabelStyle}
              itemStyle={tooltipItemStyle}
              cursor={{ fill: "var(--bjork-surface-hover)" }}
              formatter={(value) => formatTooltipValue(value, format)}
            />
            <Bar
              dataKey="value"
              name="Nilai"
              fill={tone}
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
              isAnimationActive="auto"
              animationDuration={800}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export type DonutSegment = {
  label: string;
  value: number;
  color?: string;
};

export function Donut({
  segments,
  size = 148,
  thickness = 14,
  format = "number",
  centerLabel,
  centerValue,
}: {
  segments: DonutSegment[];
  size?: number;
  thickness?: number;
  format?: ChartFormat;
  centerLabel?: string;
  centerValue?: string | number;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const outerRadius = (size - 4) / 2;
  const innerRadius = Math.max(0, outerRadius - thickness);

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div
        className="relative shrink-0"
        style={{ width: size, height: size, maxWidth: "100%" }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              contentStyle={tooltipStyle}
              itemStyle={tooltipItemStyle}
              formatter={(value) => formatTooltipValue(value, format)}
            />
            <Pie
              data={segments}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={outerRadius}
              paddingAngle={segments.length > 1 ? 2 : 0}
              stroke="none"
              isAnimationActive="auto"
              animationDuration={800}
            >
              {segments.map((segment, index) => (
                <Cell
                  key={segment.label}
                  fill={
                    segment.color ??
                    DEFAULT_COLORS[index % DEFAULT_COLORS.length]
                  }
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="font-display text-[22px] font-bold leading-none tabular-nums">
              {typeof centerValue === "number"
                ? formatChartValue(centerValue, format)
                : (centerValue ??
                  (format === "currency"
                    ? formatChartAxis(total, "currency")
                    : formatChartValue(total, format)))}
            </div>
            {centerLabel ? (
              <div className="mt-1 text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--bjork-text-muted)]">
                {centerLabel}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {segments.map((segment, index) => (
          <li key={segment.label} className="flex items-center gap-2 text-[12px]">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{
                backgroundColor:
                  segment.color ??
                  DEFAULT_COLORS[index % DEFAULT_COLORS.length],
              }}
            />
            <span className="min-w-0 flex-1 truncate text-[color:var(--bjork-text-medium)]">
              {segment.label}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {formatChartValue(segment.value, format)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
