'use client';

import { useEscapeDismiss } from '@/hooks/admin/useEscapeDismiss';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Download, Eye, FileText, Search, Trash2, X } from 'lucide-react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { useAdminAuth } from '@/hooks/admin/useAdminAuth';
import { useTheme } from '@/context/ThemeContext';
import type { IntakeKind, IntakeRecord } from '@/lib/admin/intake';
import { deleteIntakeRecord, readIntakeRecords, readIntakeFiles } from '@/lib/admin/intake-client';
import { IntakeDetails } from './IntakeDetails';
import { downloadBlob, applicationCells, intakeCsv, proposalCells } from '@/lib/admin/intake-export';
import { createIntakeZip, intakeZipNames } from '@/lib/admin/intake-zip';

const CONFIG: Record<IntakeKind, { title: string; columns: string[]; empty: string }> = {
  proposal: { title: 'Proposal Requests', columns: ['Requester', 'Date / Time Submitted', 'Business Type', 'Budget', 'Project Category', 'Project Type', 'Project Site'], empty: 'No proposal requests yet.' },
  application: { title: 'Applications', columns: ['Name', 'Date / Time Submitted', 'Application Program', 'Department', 'Role', 'Address'], empty: 'No applications yet.' },
  partnership: { title: 'Partner Applications', columns: ['Name', 'Date / Time Submitted', 'Application Program', 'Trade / Product Category', 'Address'], empty: 'No partner applications yet.' },
};

function submittedAt(value: string) {
  return new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

const PROPOSAL_VISIBILITY = ['', 'hidden sm:table-cell', 'hidden md:table-cell', 'hidden lg:table-cell', 'hidden xl:table-cell', 'hidden xl:table-cell', 'hidden xl:table-cell'];

const APPLICATION_VISIBILITY = ['', 'hidden sm:table-cell', 'hidden md:table-cell', 'hidden lg:table-cell', 'hidden md:table-cell', 'hidden xl:table-cell'];

const PARTNERSHIP_VISIBILITY = ['', 'hidden sm:table-cell', 'hidden md:table-cell', 'hidden md:table-cell', 'hidden xl:table-cell'];

function downloadRecord(record: IntakeRecord, format: 'json' | 'csv' = 'json') {
  const blob = format === 'csv' ? new Blob([intakeCsv(record)], { type: 'text/csv;charset=utf-8' })
    : new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${record.folderName}.${format}`);
}

export function IntakePage({ kind }: { kind: IntakeKind }) {
  const router = useRouter();
  const { user, isLoading } = useAdminAuth();
  const { isDarkMode } = useTheme();
  const [records, setRecords] = useState<IntakeRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<IntakeRecord | null>(null);
  const [toDelete, setToDelete] = useState<IntakeRecord | null>(null);
  const [downloadChoice, setDownloadChoice] = useState(false);
  const downloadControl = useRef<HTMLDivElement>(null);
  const downloadButton = useRef<HTMLButtonElement>(null);
  const [downloadingFiles, setDownloadingFiles] = useState(false);
  const config = CONFIG[kind];
  const columnVisibility = kind === 'proposal' ? PROPOSAL_VISIBILITY : kind === 'partnership' ? PARTNERSHIP_VISIBILITY : APPLICATION_VISIBILITY;
  const openRecord = (record: IntakeRecord) => {
    setSelected(record);
    setDownloadChoice(false);
  };
  const downloadFiles = async (record: IntakeRecord) => {
    setDownloadingFiles(true);
    try {
      const files = await readIntakeFiles(kind, record);
      if (!files?.length || files.length !== record.files.length) throw new Error('Some uploaded documents are unavailable. Please try again.');
      downloadBlob(await createIntakeZip(record, files), intakeZipNames(record).filename);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not download files. Please try again.');
    } finally { setDownloadingFiles(false); }
  };
  useEscapeDismiss(Boolean(selected), () => setSelected(null));

  const allowed = user?.role === 'admin' || user?.role === 'superadmin';

  useEffect(() => {
    if (!downloadChoice || !selected) return;
    downloadControl.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const dismissOutside = (event: PointerEvent) => {
      if (!downloadControl.current?.contains(event.target as Node)) setDownloadChoice(false);
    };
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDownloadChoice(false);
        downloadButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissEscape);
    };
  }, [downloadChoice, selected]);

  useEffect(() => {
    if (!isLoading && !allowed) router.replace('/admin/dashboard');
  }, [allowed, isLoading, router]);

  useEffect(() => {
    if (isLoading || !allowed) return;
    let active = true;
    const refresh = async () => {
      setLoadError('');
      setLoadingRecords(true);
      try {
        const saved = await readIntakeRecords(kind);
        if (active) setRecords(saved);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load submissions.');
      } finally { if (active) setLoadingRecords(false); }
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('intake-records-changed', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); window.removeEventListener('intake-records-changed', refresh); };
  }, [kind, isLoading, allowed, reload]);

  const visible = useMemo(() => records.filter(record =>
    [record.title, record.secondary, record.tertiary, record.folderName, ...(kind === 'proposal' ? proposalCells(record) : applicationCells(record))].join(' ').toLowerCase().includes(query.toLowerCase())
  ).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)), [records, query, kind]);

  if (isLoading || !allowed) return null;

  const surface = isDarkMode ? 'bg-vintage-charcoal/70 border-white/10' : 'bg-white border-black/10 shadow-xs';
  return <div className="flex-1 min-h-screen">
    <AdminHeader title={config.title.toLowerCase()} breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: config.title }]} />
    <div className="max-w-7xl mx-auto w-full p-4 sm:p-8 space-y-5">
      <div className={`rounded-xl border p-5 ${surface}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div><h1 className="text-xl font-semibold">{config.title}</h1><p className="text-caption opacity-60 mt-1">{loadingRecords ? 'Loading submissions…' : `${records.length} ${records.length === 1 ? 'record' : 'records'}`}</p></div>
          <label className="flex items-center gap-2 rounded-lg border border-current/20 px-3 py-2 text-caption min-w-0 sm:w-72">
            <Search size={16} className="shrink-0 opacity-50" /><input aria-label={`Search ${config.title}`} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search records" className="bg-transparent outline-none w-full" />
          </label>
        </div>
      </div>
      {loadError && <div role="alert" className="rounded-xl border border-red-500/30 p-4 text-caption"><p>{loadError}</p><button onClick={() => setReload(value => value + 1)} className="mt-2 underline cursor-pointer">Retry</button></div>}
      <div className={`rounded-xl border overflow-hidden ${surface}`}>
        <div className="overflow-x-auto"><table className="w-full text-left text-caption table-fixed xl:table-auto">
          <thead className="bg-space-sparkle/10 text-space-sparkle"><tr>{kind === 'partnership' && <th scope="col" className="hidden xl:table-cell px-3 py-3 font-semibold">Company</th>}{config.columns.map((column, index) => <th key={column} scope="col" className={`px-3 py-3 font-semibold ${columnVisibility[index]}`}>{column}</th>)}<th scope="col" className="w-36 px-3 py-3 font-semibold text-center">Action</th></tr></thead>
          <tbody className="divide-y divide-current/10">{visible.map(record => <tr key={record.id} className="hover:bg-space-sparkle/5">
            {kind === 'partnership' && <td className="hidden xl:table-cell px-3 py-4 font-medium break-words">{String(record.details.companyName || record.title || '—')}</td>}
            <td className="px-3 py-4 font-medium break-words">{kind === 'proposal' ? proposalCells(record)[0] : applicationCells(record)[0]}</td>
            {kind === 'proposal' ? <>{[submittedAt(record.submittedAt), ...proposalCells(record).slice(1)].map((value, index) => <td key={index} className={`px-3 py-4 break-words ${PROPOSAL_VISIBILITY[index + 1]}`}>{value}</td>)}</>
              : <>{[submittedAt(record.submittedAt), ...applicationCells(record).slice(1)].map((value, index) => <td key={index} className={`px-3 py-4 break-words ${columnVisibility[index + 1]}`}>{value}</td>)}</>}
            <td className="px-4 py-4"><div className="flex items-center justify-center gap-1 whitespace-nowrap">
              <button onClick={() => openRecord(record)} className="p-2 rounded hover:bg-space-sparkle/10" title="View" aria-label={`View ${record.title}`}><Eye size={17} /></button>
              <button disabled={downloadingFiles || record.files.length === 0} onClick={() => void downloadFiles(record)} className="p-2 rounded hover:bg-space-sparkle/10 disabled:opacity-40" title={record.files.length ? 'Download ZIP' : 'No uploaded documents'} aria-label={`Download ZIP for ${record.title}`}><Download size={17} /></button>
              {user?.role === 'superadmin' && <button onClick={() => setToDelete(record)} className="p-2 rounded hover:bg-red-500/10 text-red-500" title="Delete" aria-label={`Delete ${record.title}`}><Trash2 size={17} /></button>}
            </div></td>
          </tr>)}</tbody>
        </table></div>
        {!loadingRecords && !loadError && visible.length === 0 && <div className="py-16 px-4 text-center opacity-60"><FileText size={30} className="mx-auto mb-3" /><p>{query ? 'No records match your search.' : config.empty}</p></div>}
      </div>
      <p className="text-micro opacity-60">Download submission data as JSON or CSV and uploaded documents as ZIP.</p>
    </div>

    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSelected(null)} />
      <section role="dialog" aria-modal="true" aria-label={`${config.title} details`} className={`relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border p-5 sm:p-7 ${isDarkMode ? 'bg-vintage-charcoal border-white/20' : 'bg-white border-black/10'}`}>
        <div className="flex items-start justify-between gap-4 border-b border-current/10 pb-4 mb-5"><div><h2 className="text-xl font-semibold">{selected.title}</h2><p className="text-caption opacity-60 mt-1">{submittedAt(selected.submittedAt)} · {selected.folderName}</p></div><button onClick={() => setSelected(null)} aria-label="Close details" className="p-2 rounded hover:bg-space-sparkle/10"><X size={20} /></button></div>
        <IntakeDetails key={selected.id} record={selected} />
        <div className="flex flex-wrap justify-end items-center gap-2 mt-6">
          {selected.files.length > 0 && <button disabled={downloadingFiles} onClick={() => void downloadFiles(selected)} className="flex items-center gap-2 rounded-lg border border-current/20 px-4 py-2 text-caption disabled:opacity-50"><Download size={16} />{downloadingFiles ? 'Preparing ZIP...' : 'Download ZIP'}</button>}
          <div ref={downloadControl} className="relative" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDownloadChoice(false); }}>
            <button ref={downloadButton} onClick={() => setDownloadChoice(!downloadChoice)} onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setDownloadChoice(true); } }} aria-haspopup="menu" aria-expanded={downloadChoice} aria-controls={downloadChoice ? 'intake-download-formats' : undefined} className="flex items-center gap-2 rounded-lg bg-space-sparkle text-white px-4 py-2 text-caption"><Download size={16} />Download Data</button>
            {downloadChoice && <div id="intake-download-formats" role="menu" aria-label="Download data format" className={`absolute right-0 bottom-full z-10 mb-2 w-48 rounded-lg border p-1 shadow-lg ${isDarkMode ? 'bg-vintage-charcoal border-white/20' : 'bg-white border-black/10'}`} onKeyDown={event => {
              const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
              const index = items.indexOf(document.activeElement as HTMLButtonElement);
              const next = event.key === 'ArrowDown' ? (index + 1) % items.length : event.key === 'ArrowUp' ? (index - 1 + items.length) % items.length : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : -1;
              if (next >= 0) { event.preventDefault(); items[next]?.focus(); }
            }}>
              {(['json', 'csv'] as const).map(format => <button key={format} role="menuitem" onClick={() => { downloadRecord(selected, format); setDownloadChoice(false); downloadButton.current?.focus(); }} className="block w-full rounded-md px-3 py-2 text-left text-caption hover:bg-space-sparkle/10 focus-visible:bg-space-sparkle/10">Download as {format.toUpperCase()}</button>)}
            </div>}
          </div>
        </div>
      </section>
    </div>}
    <ConfirmModal isOpen={Boolean(toDelete)} title="Delete submission?" description={`Permanently delete ${toDelete?.title || 'this submission'} and its uploaded documents?`} confirmLabel="Delete" onCancel={() => setToDelete(null)} onConfirm={async () => { if (toDelete) { try { const warning = await deleteIntakeRecord(kind, toDelete.id); if (warning) toast.warning(warning); setRecords(current => current.filter(record => record.id !== toDelete.id)); setToDelete(null); } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not delete this record. Please try again.'); } } }} />
  </div>;
}
