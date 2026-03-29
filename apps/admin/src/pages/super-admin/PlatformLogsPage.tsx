import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

import { logsApi } from '../../lib/super-admin-api';

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

interface LogEntry {
  id: string;
  tenantId: string | null;
  level: LogLevel;
  message: string;
  context: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface Meta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const LEVEL_STYLES: Record<LogLevel, string> = {
  DEBUG: 'bg-gray-100 text-gray-600',
  INFO: 'bg-blue-100 text-blue-700',
  WARN: 'bg-amber-100 text-amber-700',
  ERROR: 'bg-red-100 text-red-700',
};

export function PlatformLogsPage(): JSX.Element {
  const { tenantId } = useParams<{ tenantId?: string }>();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, limit: 50, totalPages: 1 });
  const [level, setLevel] = useState<LogLevel | ''>('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const params = { ...(level && { level }), page, limit: 50 };
      const res = tenantId
        ? await logsApi.getForTenant(tenantId, params)
        : await logsApi.getAll(params);
      setLogs(res.data);
      setMeta(res.meta);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [level, page, tenantId]); // eslint-disable-line

  return (
    <div className="space-y-5 max-w-6xl">
      {tenantId && (
        <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-100">
          <p className="text-sm text-indigo-700">
            Showing logs for tenant: <span className="font-mono font-medium">{tenantId}</span>
          </p>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-3">
        <select
          value={level}
          onChange={(e) => { setLevel(e.target.value as LogLevel | ''); setPage(1); }}
          className="px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
        >
          <option value="">All Levels</option>
          {(['DEBUG', 'INFO', 'WARN', 'ERROR'] as LogLevel[]).map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-2 rounded-lg border border-gray-300 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
        >
          Refresh
        </button>
        <span className="ml-auto self-center text-sm text-gray-500">
          {loading ? 'Loading...' : `${meta.total} log entries`}
        </span>
      </div>

      {/* Log list */}
      <div className="space-y-2">
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-400 text-sm">
            No log entries found.
          </div>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setExpanded((e) => e === log.id ? null : log.id)}
                className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-gray-50 transition-colors"
              >
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded flex-shrink-0 mt-0.5 ${LEVEL_STYLES[log.level]}`}>
                  {log.level}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 truncate">{log.message}</p>
                  <div className="flex items-center gap-3 mt-0.5">
                    {log.context && (
                      <span className="text-xs text-gray-400 font-mono">{log.context}</span>
                    )}
                    {log.tenantId && (
                      <span className="text-xs text-indigo-500 font-mono">{log.tenantId.slice(0, 8)}…</span>
                    )}
                    <span className="text-xs text-gray-400 ml-auto flex-shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
                <svg
                  className={`w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5 transition-transform ${expanded === log.id ? 'rotate-180' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </button>

              {expanded === log.id && (
                <div className="px-4 pb-4 border-t border-gray-100">
                  <div className="mt-3 space-y-2">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Tenant ID</p>
                      <p className="text-xs font-mono text-gray-700">{log.tenantId ?? 'platform'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Metadata</p>
                      <pre className="text-xs font-mono text-gray-700 bg-gray-50 rounded p-2 overflow-auto max-h-40">
                        {JSON.stringify(log.metadata, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">Page {meta.page} of {meta.totalPages}</p>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
            >
              Previous
            </button>
            <button
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
