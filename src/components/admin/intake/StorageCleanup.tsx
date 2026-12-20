'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Trash2, Loader2, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { useAdminAuth } from '@/hooks/admin/useAdminAuth';
import { useTheme } from '@/context/ThemeContext';
import { INTAKE_CONFIG, type IntakeKind, type IntakeRecord } from '@/lib/admin/intake';
import { readIntakeRecords, downloadIntakeZip, purgeIntakeFiles } from '@/lib/admin/intake-client';
import { downloadBlob, proposalCells } from '@/lib/admin/intake-export';
import { intakeZipNames } from '@/lib/admin/intake-zip';

const labels: Record<IntakeKind, string> = { proposal: 'Proposal request', application: 'Career application', partnership: 'Partner application' };
const date = (value?: string | null) => value ? new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(value)) : '—';
const size = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;

export function StorageCleanup() {
  const { user, isLoading } = useAdminAuth();
  const { isDarkMode } = useTheme();
  const router = useRouter();
  const allowed = user?.role === 'admin' || user?.role === 'superadmin';
  const [records, setRecords] = useState<IntakeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [toPurge, setToPurge] = useState<IntakeRecord | null>(null);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const groups = await Promise.all((Object.keys(INTAKE_CONFIG) as IntakeKind[]).map(readIntakeRecords));
      setRecords(groups.flat().filter(record => record.files.length > 0).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to load storage records.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    if (!isLoading && !allowed) router.replace('/admin/dashboard');
    if (isLoading || !allowed) return;
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isLoading, allowed, router, refresh]);

  async function download(record: IntakeRecord) {
    setBusy(true);
    try {
      downloadBlob(await downloadIntakeZip(record), intakeZipNames(record).filename);
      await refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Download failed.'); }
    finally { setBusy(false); }
  }
  async function purge() {
    if (!toPurge || busy) return;
    setBusy(true);
    try {
      await purgeIntakeFiles(toPurge);
      toast.success('Files downloaded and deleted from the system.');
      setToPurge(null);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Purge failed.'); }
    finally { await refresh(); setBusy(false); }
  }
  if (!isLoading && !allowed) return null;
  const visible = records.filter(record => `${labels[record.kind]} ${record.title} ${record.id}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="relative flex-1 min-h-screen" aria-busy={isLoading || loading || busy}>
    {(isLoading || loading || busy) && <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/20 backdrop-blur-sm dark:bg-black/20"><div role="status" className="flex flex-col items-center gap-3"><Loader2 size={32} className="animate-spin text-space-sparkle" /><span className="text-caption">{busy ? (toPurge ? 'Purging files...' : 'Preparing ZIP...') : 'Loading submissions...'}</span></div></div>}
    <AdminHeader title="storage cleanup" breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Storage Cleanup' }]} />
    <div className="p-4 sm:p-8 space-y-5 max-w-screen-2xl mx-auto">
      <div><h2 className="text-h2 font-major">Public submission files</h2>
        <p className="text-caption opacity-70 mt-2">Download and verify a saved ZIP before purging. Purge permanently deletes uploaded files and keeps the request, file totals, and download history. ZIP downloads remain available until purge.</p>
        <p className="text-micro opacity-60 mt-2">Downloaded means the system prepared and sent the ZIP; confirm it was saved on your device. Date of Download shows the latest download, in Manila time.</p>
      </div>
      <div className="flex gap-3 items-center">
        <label className="flex flex-1 items-center gap-2 rounded-lg border border-current/20 px-3 py-2"><Search size={16} /><input aria-label="Search storage records" placeholder="Search request or name..." className="w-full bg-transparent outline-none text-caption" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <button onClick={() => void refresh()} disabled={busy || loading} className="p-2 rounded border border-current/20 disabled:opacity-40" title="Refresh" aria-label="Refresh storage records"><RefreshCw size={18} /></button>
      </div>
      {error && <p role="alert" className="text-red-500">{error} <button onClick={() => void refresh()} className="underline">Retry</button></p>}
      <div className={`overflow-x-auto rounded-xl border ${isDarkMode ? 'bg-vintage-charcoal/70 border-white/10' : 'bg-white border-black/10 shadow-xs'}`}>
        <table className="w-full text-left text-caption min-w-[1100px]">
          <thead className="bg-space-sparkle/10"><tr>{['Request', 'Date', 'Registered name / Name (lastname, givenname)', 'No. of Files', 'Total File Size', 'Downloaded?', 'Date of Download', 'Action'].map(label => <th key={label} scope="col" className="p-4 font-semibold">{label}</th>)}</tr></thead>
          <tbody>{visible.map(record => <tr key={`${record.kind}-${record.id}`} className="border-t border-current/10 align-top">
            <td className="p-4">{labels[record.kind]}<span className="block text-micro opacity-50 mt-1">{record.id.slice(0, 8)}</span></td>
            <td className="p-4 whitespace-nowrap">{date(record.submittedAt)}</td>
            <td className="p-4"><span className="font-semibold">{record.kind === 'proposal' ? String(record.details.businessName || proposalCells(record)[0]) : record.title}</span>
              {record.purgedAt && <p role="status" className="mt-2 text-micro text-emerald-600 dark:text-emerald-400">Files have been downloaded and deleted from the system.<span className="block">{date(record.purgedAt)}</span></p>}
              {!record.purgedAt && record.purgeStartedAt && <p className="mt-2 text-micro text-amber-600">Purge incomplete. Retry purge to finish cleanup.</p>}
            </td>
            <td className="p-4">{record.files.length}</td>
            <td className="p-4 whitespace-nowrap">{size(record.files.reduce((total, file) => total + file.size, 0))}{record.purgedAt && <span className="block text-micro opacity-60">0 B remaining</span>}</td>
            <td className="p-4">{record.downloadedAt ? 'Yes' : 'No'}</td>
            <td className="p-4 whitespace-nowrap">{date(record.downloadedAt)}</td>
            <td className="p-4"><div className="flex gap-2">
              <button disabled={busy || loading || !!record.purgedAt || !!record.purgeStartedAt} onClick={() => void download(record)} title={record.downloadedAt ? 'Download ZIP again' : 'Download ZIP'} aria-label={`Download ZIP${record.downloadedAt ? ' again' : ''} for ${record.title}`} className="p-2 rounded hover:bg-space-sparkle/10 disabled:opacity-30"><Download size={18} /></button>
              <button disabled={busy || loading || !record.downloadedAt || !!record.purgedAt} onClick={() => setToPurge(record)} title={record.purgedAt ? 'Files already purged' : record.downloadedAt ? 'Purge uploaded files' : 'Download ZIP before purging'} aria-label={`Purge files for ${record.title}`} className={`p-2 rounded disabled:opacity-30 ${record.purgedAt ? 'text-gray-400' : 'text-red-500 hover:bg-red-500/10'}`}><Trash2 size={18} /></button>
            </div></td>
          </tr>)}</tbody>
        </table>
        {!loading && !error && visible.length === 0 && <p className="p-12 text-center opacity-60">{query ? 'No matching records.' : 'No uploaded submission files.'}</p>}
      </div>
    </div>
    <ConfirmModal isOpen={!!toPurge} title="Permanently purge files?" description={`Confirm that the ZIP for ${toPurge?.title || 'this request'} has been saved and verified. Uploaded files will be permanently deleted. The submission entry will remain.`} confirmLabel={busy ? 'Purging...' : 'Purge files'} onConfirm={() => void purge()} onCancel={() => { if (!busy) setToPurge(null); }} />
  </div>;
}
