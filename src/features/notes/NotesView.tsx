import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  AlertCircle,
  Check,
  Eye,
  FileText,
  Folder,
  Loader2,
  PenLine,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { useDaylightStore } from '../../stores/useDaylightStore';
import { NoteRecord } from '../../types';
import { MarkdownView } from '../../utils/markdown';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

type SaveStatus = 'saved' | 'saving' | 'error';

export const NotesView: React.FC = () => {
  const windowMode = useDaylightStore((s) => s.windowMode);
  const notes = useDaylightStore((s) => s.notes);
  const activeNoteId = useDaylightStore((s) => s.activeNoteId);
  const setActiveNoteId = useDaylightStore((s) => s.setActiveNoteId);
  const createNote = useDaylightStore((s) => s.createNote);
  const saveNote = useDaylightStore((s) => s.saveNote);
  const toggleNoteFavorite = useDaylightStore((s) => s.toggleNoteFavorite);
  const deleteNote = useDaylightStore((s) => s.deleteNote);
  const pushToast = useDaylightStore((s) => s.pushToast);

  const [searchQuery, setSearchQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [editorTab, setEditorTab] = useState<'edit' | 'preview'>('edit');
  const [deleteTarget, setDeleteTarget] = useState<NoteRecord | null>(null);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? notes[0] ?? null,
    [notes, activeNoteId]
  );

  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftFolder, setDraftFolder] = useState('Inbox');
  const [draftTagsText, setDraftTagsText] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  const loadedNoteIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<{
    note: NoteRecord;
    title: string;
    content: string;
    folder: string;
    tagsText: string;
  } | null>(null);

  // Sync draft state when active note changes
  useEffect(() => {
    if (!activeNote) {
      loadedNoteIdRef.current = null;
      dirtyRef.current = false;
      latestDraftRef.current = null;
      return;
    }

    if (loadedNoteIdRef.current !== activeNote.id) {
      // Flush previous dirty draft before switching
      if (dirtyRef.current && latestDraftRef.current) {
        const prev = latestDraftRef.current;
        const parsedTags = prev.tagsText
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        void saveNote({
          ...prev.note,
          title: prev.title.trim() || 'Untitled Note',
          content: prev.content,
          folder: prev.folder.trim() || 'Inbox',
          tags: parsedTags,
        });
      }

      loadedNoteIdRef.current = activeNote.id;
      dirtyRef.current = false;
      setDraftTitle(activeNote.title);
      setDraftContent(activeNote.content);
      setDraftFolder(activeNote.folder);
      setDraftTagsText(activeNote.tags.join(', '));
      setSaveStatus('saved');
    }
  }, [activeNote, saveNote]);

  // Keep latest draft snapshot for unmount / navigation flush
  useEffect(() => {
    if (!activeNote) return;
    latestDraftRef.current = {
      note: activeNote,
      title: draftTitle,
      content: draftContent,
      folder: draftFolder,
      tagsText: draftTagsText,
    };
  }, [activeNote, draftTitle, draftContent, draftFolder, draftTagsText]);

  // Flush pending note edits when navigating away from Notes
  useEffect(() => {
    return () => {
      if (dirtyRef.current && latestDraftRef.current) {
        const snap = latestDraftRef.current;
        const parsedTags = snap.tagsText
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        void saveNote({
          ...snap.note,
          title: snap.title.trim() || 'Untitled Note',
          content: snap.content,
          folder: snap.folder.trim() || 'Inbox',
          tags: parsedTags,
        });
      }
    };
  }, [saveNote]);

  // Debounced autosave
  useEffect(() => {
    if (!activeNote || !dirtyRef.current) return;
    setSaveStatus('saving');

    const timer = setTimeout(async () => {
      try {
        const parsedTags = draftTagsText
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        await saveNote({
          ...activeNote,
          title: draftTitle.trim() || 'Untitled Note',
          content: draftContent,
          folder: draftFolder.trim() || 'Inbox',
          tags: parsedTags,
        });
        dirtyRef.current = false;
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [activeNote, draftTitle, draftContent, draftFolder, draftTagsText, saveNote]);

  const folders = useMemo(
    () => Array.from(new Set(notes.map((n) => n.folder).filter(Boolean))).sort(),
    [notes]
  );

  const allTags = useMemo(
    () => Array.from(new Set(notes.flatMap((n) => n.tags))).sort(),
    [notes]
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (favoritesOnly && !n.favorite) return false;
      if (folderFilter !== 'all' && n.folder !== folderFilter) return false;
      if (tagFilter !== 'all' && !n.tags.includes(tagFilter)) return false;
      if (
        q &&
        !n.title.toLowerCase().includes(q) &&
        !n.content.toLowerCase().includes(q) &&
        !n.tags.some((t) => t.includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [notes, searchQuery, favoritesOnly, folderFilter, tagFilter]);

  const handleCreateNote = async () => {
    const created = await createNote({
      title: 'Untitled Note',
      content: '',
      folder: folderFilter === 'all' ? 'Inbox' : folderFilter,
      tags: tagFilter === 'all' ? [] : [tagFilter],
    });
    setActiveNoteId(created.id);
    setEditorTab('edit');
  };

  const handleManualRetrySave = async () => {
    if (!activeNote) return;
    setSaveStatus('saving');
    try {
      const parsedTags = draftTagsText
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      await saveNote({
        ...activeNote,
        title: draftTitle.trim() || 'Untitled Note',
        content: draftContent,
        folder: draftFolder.trim() || 'Inbox',
        tags: parsedTags,
      });
      dirtyRef.current = false;
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  };

  const isCompact = windowMode === 'compact';

  return (
    <div
      className={`h-full flex ${
        isCompact ? 'flex-col' : 'flex-col lg:flex-row'
      } min-h-0`}
    >
      {/* Notes List Pane */}
      <aside
        className={`${
          isCompact
            ? 'border-b border-[var(--dl-border)] p-3 space-y-2.5 max-h-56 overflow-y-auto'
            : 'lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--dl-border)] p-4 space-y-3 overflow-y-auto'
        } bg-[var(--dl-bg-secondary)]/50`}
      >
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-sm font-display font-semibold text-[var(--dl-text-main)]">
            Notes ({filteredNotes.length})
          </h1>
          <button
            type="button"
            onClick={() => void handleCreateNote()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--dl-text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <label htmlFor="notes-search-input" className="sr-only">
            Search notes
          </label>
          <input
            id="notes-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes & tags..."
            className="w-full rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] pl-8 pr-2.5 py-1.5 text-xs text-[var(--dl-text-main)] placeholder:text-[var(--dl-text-secondary)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Filter notes by folder"
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="flex-1 min-w-[90px] rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-2 py-1 text-[11px] text-[var(--dl-text-main)]"
          >
            <option value="all">All folders</option>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter notes by tag"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="flex-1 min-w-[90px] rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-2 py-1 text-[11px] text-[var(--dl-text-main)]"
          >
            <option value="all">All tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            aria-pressed={favoritesOnly}
            aria-label="Filter favorite notes"
            className={`p-1.5 rounded-[8px] border transition-colors ${
              favoritesOnly
                ? 'border-[var(--dl-warning)]/50 bg-[var(--dl-warning)]/15 text-[var(--dl-warning)]'
                : 'border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
          </button>
        </div>

        {filteredNotes.length === 0 ? (
          <p className="text-xs text-[var(--dl-text-secondary)] py-4 text-center">
            No matching notes.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {filteredNotes.map((note) => {
              const selected = activeNote?.id === note.id;
              return (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => setActiveNoteId(note.id)}
                    className={`w-full text-left rounded-[10px] border px-3 py-2 transition-colors space-y-1 ${
                      selected
                        ? 'border-[var(--dl-accent-primary)]/60 bg-[var(--dl-bg-elevated)]'
                        : 'border-[var(--dl-border)] bg-[var(--dl-bg-card)] hover:border-[var(--dl-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--dl-text-main)] truncate">
                        {note.title || 'Untitled Note'}
                      </span>
                      {note.favorite ? (
                        <Star className="w-3 h-3 text-[var(--dl-warning)] shrink-0 fill-current" />
                      ) : null}
                    </div>
                    <p className="text-[11px] text-[var(--dl-text-secondary)] font-mono tabular-nums truncate">
                      {note.folder} · {format(parseISO(note.updatedAt), 'MMM d, HH:mm')}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      {/* Note Editor & Markdown Preview */}
      <section className="flex-1 min-w-0 flex flex-col p-4 sm:p-5 overflow-y-auto">
        {!activeNote ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
            <FileText className="w-8 h-8 text-[var(--dl-text-secondary)]" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-[var(--dl-text-main)]">No note selected</p>
              <p className="text-xs text-[var(--dl-text-secondary)]">
                Create a Markdown note with folders, tags, and automatic local saving.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCreateNote()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Note</span>
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col gap-3 min-h-0">
            {/* Note Top Toolbar */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--dl-border)]">
              <div className="flex items-center gap-2 text-xs min-w-0">
                {saveStatus === 'saving' ? (
                  <span className="inline-flex items-center gap-1.5 text-[var(--dl-accent-secondary)] whitespace-nowrap shrink-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </span>
                ) : saveStatus === 'error' ? (
                  <button
                    type="button"
                    onClick={() => void handleManualRetrySave()}
                    className="inline-flex items-center gap-1.5 text-[var(--dl-danger)] hover:underline whitespace-nowrap shrink-0"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Save failed · Retry</span>
                  </button>
                ) : (
                  <span
                    data-testid="note-save-status"
                    className="inline-flex items-center gap-1 text-[var(--dl-success)] whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved</span>
                  </span>
                )}
                <span className="text-[var(--dl-border-strong)] hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--dl-text-secondary)] truncate hidden sm:inline">
                  Updated {format(parseISO(activeNote.updatedAt), 'MMM d, HH:mm')}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setEditorTab('edit')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-xs font-medium transition-colors ${
                      editorTab === 'edit'
                        ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)]'
                        : 'text-[var(--dl-text-secondary)]'
                    }`}
                  >
                    <PenLine className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTab('preview')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-xs font-medium transition-colors ${
                      editorTab === 'preview'
                        ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)]'
                        : 'text-[var(--dl-text-secondary)]'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void toggleNoteFavorite(activeNote.id)}
                  aria-label={activeNote.favorite ? 'Unfavorite note' : 'Favorite note'}
                  className={`p-1.5 rounded-[8px] border border-[var(--dl-border)] transition-colors ${
                    activeNote.favorite
                      ? 'text-[var(--dl-warning)] bg-[var(--dl-warning)]/10'
                      : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${activeNote.favorite ? 'fill-current' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteTarget(activeNote)}
                  aria-label={`Delete note "${activeNote.title}"`}
                  className="p-1.5 rounded-[8px] border border-[var(--dl-border)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-danger)] transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Title & Metadata Inputs */}
            <div className="space-y-2.5">
              <label htmlFor="note-title-input" className="sr-only">
                Note title
              </label>
              <input
                id="note-title-input"
                type="text"
                value={draftTitle}
                onChange={(e) => {
                  dirtyRef.current = true;
                  setDraftTitle(e.target.value);
                }}
                placeholder="Note title"
                className="w-full bg-transparent text-lg font-display font-semibold text-[var(--dl-text-main)] placeholder:text-[var(--dl-text-secondary)] focus:outline-none"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2 rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-2.5 py-1.5">
                  <Folder className="w-3.5 h-3.5 text-[var(--dl-text-secondary)] shrink-0" />
                  <label htmlFor="note-folder-input" className="sr-only">
                    Note folder
                  </label>
                  <input
                    id="note-folder-input"
                    type="text"
                    value={draftFolder}
                    onChange={(e) => {
                      dirtyRef.current = true;
                      setDraftFolder(e.target.value);
                    }}
                    placeholder="Folder (e.g. Inbox)"
                    className="flex-1 min-w-0 bg-transparent text-xs text-[var(--dl-text-main)] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-2.5 py-1.5">
                  <span className="text-xs font-mono text-[var(--dl-text-secondary)]">#</span>
                  <label htmlFor="note-tags-input" className="sr-only">
                    Note tags comma separated
                  </label>
                  <input
                    id="note-tags-input"
                    type="text"
                    value={draftTagsText}
                    onChange={(e) => {
                      dirtyRef.current = true;
                      setDraftTagsText(e.target.value);
                    }}
                    placeholder="Tags (comma separated)"
                    className="flex-1 min-w-0 bg-transparent text-xs text-[var(--dl-text-main)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Editor or Markdown Preview */}
            {editorTab === 'edit' ? (
              <div className="flex-1 flex flex-col min-h-[260px]">
                <label htmlFor="note-content-textarea" className="sr-only">
                  Note Markdown content
                </label>
                <textarea
                  id="note-content-textarea"
                  value={draftContent}
                  onChange={(e) => {
                    dirtyRef.current = true;
                    setDraftContent(e.target.value);
                  }}
                  placeholder="Write in Markdown (# Headings, - [ ] Checklists, **bold**, `code`)..."
                  className="flex-1 w-full rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 text-sm font-mono leading-relaxed text-[var(--dl-text-main)] placeholder:text-[var(--dl-text-secondary)] focus:outline-none focus:border-[var(--dl-accent-primary)] resize-none"
                />
              </div>
            ) : (
              <div className="flex-1 rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 overflow-y-auto min-h-[260px]">
                {draftContent.trim() ? (
                  <MarkdownView content={draftContent} />
                ) : (
                  <p className="text-xs text-[var(--dl-text-secondary)]">
                    Nothing to preview yet. Switch to Edit to write Markdown content.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete note?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title || 'Untitled Note'}" from your local notes.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteNote(deleteTarget.id);
            pushToast({ title: 'Note deleted', description: deleteTarget.title, variant: 'info' });
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
