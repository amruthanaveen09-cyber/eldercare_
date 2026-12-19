import React, { useState, useEffect, useCallback } from 'react';
import { Download, BarChart3 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Card,
  Button,
  Loader,
  ErrorState,
  PageHeader,
} from '../components/ui';
import { reportService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { getTodayIST } from '../utils/formatters';

function getPastDateIST(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

const PIE_COLORS = ['#2E9D68', '#E9A23B', '#D9534F', '#78909C'];

export default function ReportsPage() {
  const toast = useToast();
  const [fromDate, setFromDate] = useState(() => getPastDateIST(6));
  const [toDate, setToDate] = useState(() => getTodayIST());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await reportService.summary({ from: fromDate, to: toDate });
      setReport(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load reports.'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await reportService.exportCsv({ from: fromDate, to: toDate });
      toast.success('CSV report downloaded.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to export CSV.'));
    } finally {
      setExporting(false);
    }
  };

  const totals = report?.totals || {};
  const today = report?.today || {};
  const daily = report?.daily || [];

  const pieData = [
    { name: 'Administered', value: totals.administered || 0 },
    { name: 'Pending', value: totals.pending || 0 },
    { name: 'Missed', value: totals.missed || 0 },
    { name: 'Not Administered', value: totals.not_administered || 0 },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Medication adherence trends and downloadable administration logs"
        actions={
          <Button variant="primary" onClick={handleExport} loading={exporting}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />

      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="rep-from" className="font-semibold text-ink-muted">
              From:
            </label>
            <input
              id="rep-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
            />
          </div>
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="rep-to" className="font-semibold text-ink-muted">
              To:
            </label>
            <input
              id="rep-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <Loader label="Generating analytics…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReport} />
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Residents', value: today.total_residents ?? 0, color: 'text-primary' },
              { label: 'Active Meds', value: today.active_medications ?? 0, color: 'text-secondary-dark' },
              { label: 'Range Scheduled', value: totals.scheduled ?? 0, color: 'text-primary' },
              { label: 'Administered', value: totals.administered ?? 0, color: 'text-success-dark' },
              { label: 'Pending', value: totals.pending ?? 0, color: 'text-warning-dark' },
              { label: 'Missed', value: totals.missed ?? 0, color: 'text-danger-dark' },
            ].map((item) => (
              <Card key={item.label} padding="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {item.label}
                </p>
                <p className={`mt-1 text-2xl font-extrabold ${item.color}`}>{item.value}</p>
              </Card>
            ))}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-1 text-lg font-bold text-primary">Daily Administration Summary</h2>
              <p className="mb-4 text-xs text-ink-muted">Doses by status per day</p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#546E7A' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#546E7A' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="administered" name="Administered" fill="#2E9D68" />
                    <Bar dataKey="pending" name="Pending" fill="#E9A23B" />
                    <Bar dataKey="missed" name="Missed" fill="#D9534F" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <h2 className="mb-1 text-lg font-bold text-primary">Adherence Trend</h2>
              <p className="mb-4 text-xs text-ink-muted">Administered vs total scheduled doses</p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#546E7A' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#546E7A' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="scheduled"
                      name="Scheduled"
                      stroke="#23395B"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="administered"
                      name="Administered"
                      stroke="#2E9D68"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card>
            <div className="flex flex-col gap-6 md:flex-row md:items-center">
              <div className="h-64 w-full md:w-1/2">
                {pieData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-ink-muted">
                    <BarChart3 className="mr-2 h-5 w-5" /> No dose data in selected range
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={90}
                        paddingAngle={3}
                      >
                        {pieData.map((entry, idx) => (
                          <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="space-y-2 md:w-1/2">
                <h2 className="text-lg font-bold text-primary">Medication Status Distribution</h2>
                <p className="text-sm text-ink-muted">
                  Overall adherence rate for {fromDate} to {toDate}:{' '}
                  <strong className="text-primary">
                    {totals.adherence_pct ?? 0}%
                  </strong>
                </p>
                <p className="text-xs text-ink-muted">
                  Use the Export CSV button above to download the full timestamped administration log
                  for academic review or handover audits.
                </p>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
