'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { FileUploadField } from '@/components/forms/form-fields/FileUploadField';
import { MultiFileUploadField } from '@/components/forms/form-fields/MultiFileUploadField';
import { getFieldThemeStyles } from '@/components/forms/form-fields/fieldStyles';
import {
  DOCUMENT_TOTAL_MAX_BYTES, DocumentDelivery, DocumentField, DocumentFiles,
  documentDraftDirty, EMPTY_DOCUMENT_DELIVERY, getDocumentTotalBytes,
  hasDocumentFile, isDocumentSetValid, isFolderName, isSharedFolderUrl,
} from '@/lib/forms/documents';

type ModalValue = { delivery: DocumentDelivery; files: DocumentFiles };
type ConfirmAction = 'switch' | 'close' | null;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (value: ModalValue) => void;
  title: string;
  fields: DocumentField[];
  initialValue: ModalValue;
  isDarkMode: boolean;
  requireAnyOf?: string[];
  saveLabel?: string;
  minimumDocuments?: number;
}

const blank = (mode: 'upload' | 'link'): ModalValue => ({
  delivery: { ...EMPTY_DOCUMENT_DELIVERY, mode, folderNames: {} }, files: {},
});

export function CentralizedDocumentsModal({ isOpen, onClose, onSave, title, fields, initialValue, isDarkMode, requireAnyOf = [], minimumDocuments = 1, saveLabel = 'Save Documents' }: Props) {
  const [draft, setDraft] = useState<ModalValue>(() => blank('upload'));
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const savedRef = useRef<ModalValue>(initialValue);
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const styles = getFieldThemeStyles('neutral', isDarkMode);

  useEffect(() => {
    if (!isOpen) return;
    savedRef.current = { delivery: { ...initialValue.delivery, folderNames: { ...initialValue.delivery.folderNames } }, files: { ...initialValue.files } };
    setDraft({ delivery: { ...initialValue.delivery, folderNames: { ...initialValue.delivery.folderNames } }, files: { ...initialValue.files } });
    setConfirmAction(null);
    triggerRef.current = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const id = requestAnimationFrame(() => dialogRef.current?.focus());
    return () => { cancelAnimationFrame(id); document.body.style.overflow = previousOverflow; };
  // The saved selection is read once per opening; editing a form must not reset the modal draft.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const dirty = documentDraftDirty(savedRef.current, draft);
  const totalBytes = getDocumentTotalBytes(draft.files);
  const isValid = isDocumentSetValid(fields, draft.delivery, draft.files, requireAnyOf, minimumDocuments);
  const currentSize = totalBytes === 0 ? '0 MB' : totalBytes < 0.01 * 1024 * 1024
    ? '<0.01 MB' : `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`;
  const sizeLabel = `${currentSize} / 4 MB`;
  const progress = Math.min(100, totalBytes / DOCUMENT_TOTAL_MAX_BYTES * 100);

  const currentFieldsDirty = () => {
    const saved = savedRef.current;
    if (draft.delivery.mode === 'upload') {
      if (saved.delivery.mode !== 'upload') return Object.values(draft.files).some(hasDocumentFile);
      return documentDraftDirty(
        { delivery: EMPTY_DOCUMENT_DELIVERY, files: saved.files },
        { delivery: EMPTY_DOCUMENT_DELIVERY, files: draft.files },
      );
    }
    if (saved.delivery.mode !== 'link') return Boolean(draft.delivery.sharedFolderUrl || Object.values(draft.delivery.folderNames).some(Boolean));
    return draft.delivery.sharedFolderUrl !== saved.delivery.sharedFolderUrl ||
      fields.some(field => (draft.delivery.folderNames[field.name] || '') !== (saved.delivery.folderNames[field.name] || ''));
  };

  const switchMode = () => {
    const target = draft.delivery.mode === 'upload' ? 'link' : 'upload';
    const saved = savedRef.current;
    setDraft(saved.delivery.mode === target
      ? { delivery: { ...saved.delivery, folderNames: { ...saved.delivery.folderNames } }, files: { ...saved.files } }
      : blank(target));
    setConfirmAction(null);
    requestAnimationFrame(() => dialogRef.current?.focus());
  };

  const requestSwitch = () => currentFieldsDirty() ? setConfirmAction('switch') : switchMode();
  const finishClose = () => {
    setConfirmAction(null);
    onClose();
    requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const requestClose = () => dirty ? setConfirmAction('close') : finishClose();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (confirmAction) { setConfirmAction(null); requestAnimationFrame(() => dialogRef.current?.focus()); }
        else requestClose();
      }
      if (event.key !== 'Tab') return;
      const container = confirmAction ? confirmRef.current : dialogRef.current;
      const focusable = Array.from(container?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]') || []);
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => { if (confirmAction) requestAnimationFrame(() => confirmRef.current?.focus()); }, [confirmAction]);

  const updateFile = (name: string, value: DocumentFiles[string]) => setDraft(prev => ({ ...prev, files: { ...prev.files, [name]: value } }));
  const existingFileSize = (name: string) => {
    const value = draft.files[name];
    return value && !Array.isArray(value) ? value.size : 0;
  };
  const updateFolder = (name: string, value: string) => setDraft(prev => ({
    ...prev, delivery: { ...prev.delivery, folderNames: { ...prev.delivery.folderNames, [name]: value } },
  }));
  const save = () => {
    if (!isValid) return;
    const value: ModalValue = draft.delivery.mode === 'link'
      ? { delivery: { ...draft.delivery, sharedFolderUrl: draft.delivery.sharedFolderUrl.trim(), folderNames: Object.fromEntries(Object.entries(draft.delivery.folderNames).map(([key, value]) => [key, value.trim()])) }, files: {} }
      : { delivery: { ...EMPTY_DOCUMENT_DELIVERY, folderNames: {} }, files: draft.files };
    onSave(value);
    finishClose();
  };

  const content = <AnimatePresence>{isOpen && <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-10">
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={requestClose} className="fixed inset-0 bg-black/70 backdrop-blur-md" />
    <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className={`relative z-10 w-full max-w-2xl max-h-[85vh] flex flex-col rounded-lg shadow-2xl border outline-none ${isDarkMode ? 'bg-vintage-charcoal border-space-sparkle/30 text-bright-gray' : 'bg-white border-space-sparkle/20 text-vintage-charcoal'}`}>
      <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-current/10">
        <div><h2 className="text-h2 font-sans font-bold tracking-tight lowercase">{title}</h2><p className="text-mini opacity-70 mt-1">Add documents up to 4 MB total, or share a folder link.</p></div>
        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          {draft.delivery.mode === 'upload' && <div className="flex items-center gap-2" aria-label={`Uploaded ${sizeLabel}`}>
            <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" className="-rotate-90"><circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" /><circle cx="14" cy="14" r="11" fill="none" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 11}`} strokeDashoffset={`${2 * Math.PI * 11 * (1 - progress / 100)}`} /></svg>
            <span className="text-mini font-medium whitespace-nowrap">{sizeLabel}</span>
          </div>}
          <button type="button" onClick={requestClose} aria-label="Close documents" className="p-2 hover:bg-space-sparkle/10 rounded"><X size={20} /></button>
        </div>
      </div>
      <div className="p-6 sm:p-8 overflow-y-auto space-y-6">
        {minimumDocuments > 1 && <p className="text-caption font-medium" role="note">At least {minimumDocuments} supporting documents are required, including a PRC or PTR license. When sharing a link, provide a folder name for each supporting document.</p>}
        <label className="flex items-center justify-between gap-4 rounded-xl border border-space-sparkle/30 p-3 cursor-pointer text-caption">
          <span>My documents total more than 4 MB — share a folder link instead</span>
          <input type="checkbox" role="switch" aria-label="Share a folder link instead of uploading files" checked={draft.delivery.mode === 'link'} onChange={requestSwitch} className="h-5 w-5 accent-space-sparkle shrink-0" />
        </label>
        {draft.delivery.mode === 'link' ? <>
          <div><label htmlFor="shared-folder-url" className={styles.label}>Shared folder link *</label><input id="shared-folder-url" type="url" value={draft.delivery.sharedFolderUrl} onChange={e => setDraft(prev => ({ ...prev, delivery: { ...prev.delivery, sharedFolderUrl: e.target.value } }))} placeholder="https://drive.google.com/..." className={styles.input} />{draft.delivery.sharedFolderUrl && !isSharedFolderUrl(draft.delivery.sharedFolderUrl) && <p className="text-red-500 text-mini mt-1">Enter a Google Drive, OneDrive, or iCloud HTTPS sharing link.</p>}</div>
          <p className="text-caption opacity-75">Please organize your documents into clearly named folders in the shared drive. We appreciate it—it helps us find and review each item. Make sure the link gives our team access.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{fields.map(field => <div key={field.name}><label htmlFor={`folder-${field.name}`} className={styles.label}>{field.label}{field.required && ' *'}</label><input id={`folder-${field.name}`} type="text" value={draft.delivery.folderNames[field.name] || ''} onChange={e => updateFolder(field.name, e.target.value)} placeholder="Folder name in shared drive" className={styles.input} />{draft.delivery.folderNames[field.name]?.trim() && !isFolderName(draft.delivery.folderNames[field.name]) && <p className="text-red-500 text-mini mt-1">Enter a folder name, without slashes.</p>}</div>)}</div>
        </> : <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{fields.map(field => <div key={field.name} className={field.multiple ? "min-w-0 sm:col-span-2" : "min-w-0"}>
          {field.multiple ? <MultiFileUploadField name={field.name} label={field.label} accept={field.accept || '.pdf'} value={Array.isArray(draft.files[field.name]) ? draft.files[field.name] as { name: string; type: string; size: number; content: string }[] : []} onChange={(_, value) => updateFile(field.name, value)} isDarkMode={isDarkMode} maxBytes={DOCUMENT_TOTAL_MAX_BYTES} canAcceptFile={(file, pending) => totalBytes + pending + file.size > DOCUMENT_TOTAL_MAX_BYTES ? 'All documents together must be 4 MB or smaller. Switch to a shared folder link for larger files.' : null} />
            : <FileUploadField name={field.name} label={field.label} required={field.required} dropHint="Click to Upload" accept={field.accept || '.pdf'} typeHint={field.accept === '.pdf,.jpg,.jpeg,.gif,.png' ? '(PDF, JPG, GIF, PNG)' : '(PDF only)'} value={draft.files[field.name] && !Array.isArray(draft.files[field.name]) ? draft.files[field.name] as File : null} onChange={(_, value) => updateFile(field.name, value)} isDarkMode={isDarkMode} variant="compact" onRemove={() => updateFile(field.name, null)} maxBytes={DOCUMENT_TOTAL_MAX_BYTES} canAcceptFile={file => totalBytes - existingFileSize(field.name) + file.size > DOCUMENT_TOTAL_MAX_BYTES ? 'All documents together must be 4 MB or smaller. Switch to a shared folder link for larger files.' : null} />}
        </div>)}</div>}
      </div>
      <div className="p-4 px-6 border-t border-current/10 flex justify-end"><button type="button" disabled={!isValid} onClick={save} className="rounded-xl py-2 px-6 bg-space-sparkle text-white text-caption font-semibold disabled:opacity-40 disabled:cursor-not-allowed">{saveLabel}</button></div>
    </motion.div>
    {confirmAction && <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-black/60"><div ref={confirmRef} role="alertdialog" aria-modal="true" aria-labelledby="documents-confirm-title" tabIndex={-1} className={`w-full max-w-sm rounded-xl border p-6 shadow-2xl outline-none ${isDarkMode ? 'bg-vintage-charcoal text-bright-gray border-space-sparkle/30' : 'bg-white text-vintage-charcoal border-space-sparkle/20'}`}><h3 id="documents-confirm-title" className="font-bold text-body">{confirmAction === 'switch' ? 'Switch document method?' : 'Discard document changes?'}</h3><p className="text-caption mt-2">{confirmAction === 'switch' ? 'Switching methods will clear the unsaved entries in this modal. Continue?' : 'Discard your unsaved document changes?'}</p><div className="flex justify-end gap-3 mt-6"><button type="button" onClick={() => { setConfirmAction(null); dialogRef.current?.focus(); }} className="rounded-lg border border-current/30 px-3 py-2 text-caption">Keep editing</button><button type="button" onClick={confirmAction === 'switch' ? switchMode : finishClose} className="rounded-lg bg-space-sparkle text-white px-3 py-2 text-caption">{confirmAction === 'switch' ? 'Clear and switch' : 'Discard changes'}</button></div></div></div>}
  </div>}</AnimatePresence>;
  return typeof document === 'undefined' ? null : createPortal(content, document.body);
}
