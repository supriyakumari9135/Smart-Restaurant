'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export function OwnerRevenueChart({
  data,
}: {
  data: { date: string; collectedRevenue: number; grossOrderValue: number }[];
}) {
  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="grossFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#2563EB" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
          <Tooltip />
          <Area
            type="monotone"
            dataKey="collectedRevenue"
            name="Collected Revenue"
            stroke="#10B981"
            fillOpacity={1}
            fill="url(#revFill)"
          />
          <Area
            type="monotone"
            dataKey="grossOrderValue"
            name="Gross Order Value"
            stroke="#2563EB"
            fillOpacity={1}
            fill="url(#grossFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
