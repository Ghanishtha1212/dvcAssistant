import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, RefreshCw } from 'lucide-react';

export interface QuotaProbeResult {
  model: string;
  status: 'available' | 'quota_exceeded' | 'error';
  httpStatus?: number;
  quotaLimit?: string;
  quotaMetric?: string;
  retryDelay?: string;
  retryAt?: string;
  message: string;
}

export interface QuotaApiResponse {
  ok: boolean;
  runtime: string;
  hasApiKey: boolean;
  apiKeyLength: number;
  startsWithAIza: boolean;
  configuredModel: string;
  fallbackModel: string | null;
  exactRemainingNote: string;
  officialDashboardUrl: string;
  usageConsoleUrl: string;
  probed: boolean;
  probes: QuotaProbeResult[] | null;
  checkedAt: string;
  error?: string;
}

interface QuotaViewProps {
  onBack: () => void;
}

export const QuotaView: React.FC<QuotaViewProps> = ({ onBack }) => {
  const [data, setData] = useState<QuotaApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [probing, setProbing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchQuota = useCallback(async (probe = false) => {
    if (probe) {
      setProbing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch(`/api/quota${probe ? '?probe=true' : ''}`);
      const json = (await res.json()) as QuotaApiResponse;
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check quota status.');
    } finally {
      setLoading(false);
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    fetchQuota(false);
  }, [fetchQuota]);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11.5px] font-medium text-amber-400">
            API Diagnostics · /quota
          </div>
          <h1 className="mt-0.5 font-display text-2xl font-semibold text-zinc-50">
            Gemini API &amp; Quota Status
          </h1>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-400/50 hover:text-amber-300 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Assistant</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-6 text-sm text-zinc-400">
          Checking configuration…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/35 bg-red-950/35 p-5 text-sm text-red-200">
          {error}
        </div>
      ) : data ? (
        <div className="space-y-5">
          {/* Summary Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
              <div className="text-[11px] text-zinc-400">API Key Status</div>
              <div className="mt-1 text-sm font-semibold text-zinc-100">
                {data.hasApiKey ? 'Configured' : 'Missing'}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                {data.hasApiKey ? `Length ${data.apiKeyLength} chars` : 'Set GEMINI_API_KEY'}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
              <div className="text-[11px] text-zinc-400">Primary Model</div>
              <div className="mt-1 font-mono text-sm font-semibold text-amber-300 truncate">
                {data.configuredModel}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                {data.fallbackModel ? `Fallback: ${data.fallbackModel}` : 'Custom model override'}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
              <div className="text-[11px] text-zinc-400">Runtime</div>
              <div className="mt-1 text-sm font-semibold text-zinc-100 capitalize">
                {data.runtime}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                {new Date(data.checkedAt).toLocaleTimeString()}
              </div>
            </div>
          </div>

          {/* Official Google Rate-Limit Dashboard Link */}
          <div className="rounded-xl border border-amber-400/25 bg-zinc-900/80 p-5 space-y-3">
            <div className="text-sm font-semibold text-amber-200">
              View Exact Remaining Requests
            </div>
            <p className="text-xs leading-relaxed text-zinc-300">
              {data.exactRemainingNote}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={data.officialDashboardUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-300 whitespace-nowrap"
              >
                <span>Open Google Rate Limit Dashboard</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <button
                type="button"
                onClick={() => fetchQuota(true)}
                disabled={probing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-100 transition-colors hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${probing ? 'animate-spin' : ''}`} />
                <span>{probing ? 'Probing models…' : 'Run Live Model Probe (uses 1 req/model)'}</span>
              </button>
            </div>
          </div>

          {/* Live Probe Results */}
          {data.probes && (
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-zinc-400">Live Model Availability</div>
              <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-900/60">
                {data.probes.map((p) => (
                  <div key={p.model} className="p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-zinc-100">
                        {p.model}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          p.status === 'available'
                            ? 'text-emerald-400'
                            : p.status === 'quota_exceeded'
                            ? 'text-amber-300'
                            : 'text-red-400'
                        }`}
                      >
                        {p.status === 'available'
                          ? 'Available (200 OK)'
                          : p.status === 'quota_exceeded'
                          ? 'Quota Exhausted (429)'
                          : `Error (${p.httpStatus ?? 'Unknown'})`}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-400">{p.message}</p>
                    {(p.quotaLimit || p.retryDelay || p.retryAt) && (
                      <div className="pt-1 font-mono text-[11px] text-zinc-400 tabular-nums space-y-0.5">
                        {p.quotaLimit && <div>Daily Limit: {p.quotaLimit} requests</div>}
                        {p.retryDelay && (
                          <div>
                            Retry Delay: {p.retryDelay}
                            {p.retryAt ? ` (Resets ~${new Date(p.retryAt).toLocaleString()})` : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
