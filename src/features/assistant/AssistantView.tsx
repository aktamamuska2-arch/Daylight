import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  AlertCircle,
  Loader2,
  MessageSquarePlus,
  Send,
  Settings,
  Square,
  Trash2,
} from 'lucide-react';
import { useDaylightStore } from '../../stores/useDaylightStore';
import {
  fetchGroqStatus,
  GroqChatMessageInput,
  GroqStatusResponse,
  streamGroqChat,
} from '../../services/groq/groqClient';
import { parseAssistantOutput } from '../../utils/aiParser';
import { createId } from '../../utils/id';
import { MarkdownView } from '../../utils/markdown';
import { ActionProposalCard } from './ActionProposalCard';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const QUICK_PROMPTS = [
  'Schedule mathematics study tomorrow at 8 AM for two hours, then add a 30-minute break.',
  'Suggest a balanced deep-work schedule for today.',
  'Break down my selected task into smaller actionable steps.',
];

export const AssistantView: React.FC = () => {
  const windowMode = useDaylightStore((s) => s.windowMode);
  const preferences = useDaylightStore((s) => s.preferences);
  const notes = useDaylightStore((s) => s.notes);
  const tasks = useDaylightStore((s) => s.tasks);
  const events = useDaylightStore((s) => s.events);
  const chatSessions = useDaylightStore((s) => s.chatSessions);
  const activeSessionId = useDaylightStore((s) => s.activeSessionId);
  const chatMessages = useDaylightStore((s) => s.chatMessages);
  const createChatSession = useDaylightStore((s) => s.createChatSession);
  const selectChatSession = useDaylightStore((s) => s.selectChatSession);
  const clearActiveChatMessages = useDaylightStore((s) => s.clearActiveChatMessages);
  const addChatMessage = useDaylightStore((s) => s.addChatMessage);
  const updateChatMessage = useDaylightStore((s) => s.updateChatMessage);
  const applyProposalBundle = useDaylightStore((s) => s.applyProposalBundle);
  const rejectProposalBundle = useDaylightStore((s) => s.rejectProposalBundle);
  const setActiveModule = useDaylightStore((s) => s.setActiveModule);

  const [groqStatus, setGroqStatus] = useState<GroqStatusResponse | null>(null);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  // Explicit opt-in context selection (never sends all personal data automatically)
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [includeTodaySchedule, setIncludeTodaySchedule] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void fetchGroqStatus()
      .then(setGroqStatus)
      .catch(() =>
        setGroqStatus({
          configured: false,
          endpoint: 'https://api.groq.com/openai/v1',
          message: 'Unable to check server Groq configuration.',
        })
      );
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatMessages, streaming]);

  const isCompact = windowMode === 'compact';

  const selectedContextCount =
    selectedNoteIds.length + selectedTaskIds.length + (includeTodaySchedule ? 1 : 0);

  const buildContextBlock = useMemo(() => {
    const parts: string[] = [];
    if (includeTodaySchedule) {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const todayList = events.filter((e) => e.startTime.startsWith(todayStr));
      parts.push(
        `Selected Today Schedule (${todayStr}):\n` +
          (todayList.length
            ? todayList
                .map(
                  (e) =>
                    `- ${e.title} (${e.startTime} to ${e.endTime}, category: ${e.category}, completed: ${e.completed})`
                )
                .join('\n')
            : 'No events scheduled today.')
      );
    }

    if (selectedTaskIds.length > 0) {
      const pickedTasks = tasks.filter((t) => selectedTaskIds.includes(t.id));
      parts.push(
        'Selected Tasks:\n' +
          pickedTasks
            .map(
              (t) =>
                `- [${t.status}] ${t.title} (priority: ${t.priority}, category: ${t.category}, deadline: ${t.deadline ?? 'none'})`
            )
            .join('\n')
      );
    }

    if (selectedNoteIds.length > 0) {
      const pickedNotes = notes.filter((n) => selectedNoteIds.includes(n.id));
      parts.push(
        'Selected Notes:\n' +
          pickedNotes
            .map((n) => `### ${n.title}\n${n.content.slice(0, 2000)}`)
            .join('\n\n')
      );
    }

    return parts.join('\n\n');
  }, [includeTodaySchedule, selectedTaskIds, selectedNoteIds, events, tasks, notes]);

  const handleCancelGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || streaming) return;

    let sessionId = activeSessionId;
    if (!sessionId) {
      const created = await createChatSession('Assistant Session');
      sessionId = created.id;
    }

    if (!promptOverride) setInput('');

    const userMsg = {
      id: createId('msg'),
      sessionId,
      role: 'user' as const,
      content: text,
      proposal: null,
      error: null,
      createdAt: new Date().toISOString(),
    };
    await addChatMessage(userMsg);

    const assistantMsgId = createId('msg');
    const assistantMsg = {
      id: assistantMsgId,
      sessionId,
      role: 'assistant' as const,
      content: '',
      proposal: null,
      error: null,
      createdAt: new Date().toISOString(),
    };
    await addChatMessage(assistantMsg);

    const nowIso = new Date().toISOString();
    const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const systemPrompt = [
      `You are Daylight Assistant inside a desktop personal productivity workspace.`,
      `Current local datetime: ${format(new Date(), 'yyyy-MM-dd HH:mm')} (ISO: ${nowIso}, timezone: ${tzName}).`,
      `When the user asks to create tasks, schedule calendar events, or save notes, respond with a concise explanation AND a fenced \`\`\`json block matching this exact schema:`,
      `{"summary": "short description", "message": "human-friendly reply", "actions": [{"type": "create_event", "title": "...", "startTime": "ISO-8601 with timezone offset or Z", "endTime": "ISO-8601", "allDay": false, "category": "focus|meeting|study|personal|break|deadline", "reminderMinutesBefore": 15}, {"type": "create_task", "title": "...", "description": "...", "priority": "low|medium|high", "category": "General", "deadline": null, "subtasks": ["..."]}, {"type": "create_note", "title": "...", "content": "...", "folder": "Inbox", "tags": ["..."]}]}`,
      `Only emit the JSON block when proposing concrete workspace creations. Never claim changes are already saved; the user will review and confirm them.`,
      buildContextBlock ? `\nExplicitly attached user context:\n${buildContextBlock}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const historyMessages: GroqChatMessageInput[] = [
      { role: 'system', content: systemPrompt },
      ...chatMessages.slice(-10).map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: m.content,
      })),
      { role: 'user', content: text },
    ];

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      const fullText = await streamGroqChat({
        model: preferences.groqModel,
        messages: historyMessages,
        signal: controller.signal,
        onToken: (accumulated) => {
          useDaylightStore.setState((state) => ({
            chatMessages: state.chatMessages.map((m) =>
              m.id === assistantMsgId ? { ...m, content: accumulated } : m
            ),
          }));
        },
      });

      const parsed = parseAssistantOutput(fullText);
      const finalContent =
        parsed.validationErrors.length > 0 && !parsed.proposal
          ? `${parsed.replyText}\n\nValidation notes: ${parsed.validationErrors.join('; ')}`
          : parsed.replyText || fullText;

      await updateChatMessage({
        ...assistantMsg,
        content: finalContent,
        proposal: parsed.proposal,
        error: null,
      });
    } catch (error) {
      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      if (isAbort) {
        const current = useDaylightStore
          .getState()
          .chatMessages.find((m) => m.id === assistantMsgId);
        await updateChatMessage({
          ...assistantMsg,
          content: current?.content ? `${current.content}\n\n*(Generation cancelled)*` : 'Generation cancelled.',
        });
      } else {
        const errMsg =
          error instanceof Error ? error.message : 'Unable to reach Groq API.';
        await updateChatMessage({
          ...assistantMsg,
          content: '',
          error: errMsg,
        });
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  return (
    <div className={`h-full flex ${isCompact ? 'flex-col' : 'flex-col lg:flex-row'} min-h-0`}>
      {/* Chat Sessions Rail (Expanded) */}
      {!isCompact ? (
        <aside className="lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--dl-border)] bg-[var(--dl-bg-secondary)]/40 p-3 flex flex-col gap-2.5 overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--dl-text-secondary)]">
              Conversations
            </span>
            <button
              type="button"
              onClick={() => void createChatSession('New Conversation')}
              aria-label="New conversation"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-xs text-[var(--dl-text-main)] hover:border-[var(--dl-accent-primary)]"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          <ul className="space-y-1">
            {chatSessions.map((session) => (
              <li key={session.id}>
                <button
                  type="button"
                  onClick={() => void selectChatSession(session.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-[9px] text-xs transition-colors truncate ${
                    session.id === activeSessionId
                      ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)] border border-[var(--dl-border-strong)]'
                      : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-card)] border border-transparent'
                  }`}
                >
                  {session.title}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}

      {/* Main Chat Viewport */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-[var(--dl-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h1 className="text-sm font-display font-semibold text-[var(--dl-text-main)]">
              AI Assistant
            </h1>
            <p className="text-[11px] font-mono text-[var(--dl-text-secondary)] truncate">
              Model: {preferences.groqModel}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {isCompact ? (
              <button
                type="button"
                onClick={() => void createChatSession('New Conversation')}
                aria-label="New conversation"
                className="p-1.5 rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setContextOpen((v) => !v)}
              aria-expanded={contextOpen}
              className={`px-2.5 py-1.5 rounded-[8px] border text-xs font-medium transition-colors whitespace-nowrap ${
                selectedContextCount > 0
                  ? 'border-[var(--dl-accent-secondary)]/50 bg-[var(--dl-accent-secondary)]/10 text-[var(--dl-accent-secondary)]'
                  : 'border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
              }`}
            >
              Context ({selectedContextCount})
            </button>

            <button
              type="button"
              onClick={() => setClearDialogOpen(true)}
              disabled={chatMessages.length === 0}
              aria-label="Clear conversation"
              className="p-1.5 rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-danger)] disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Missing GROQ_API_KEY Setup Banner */}
        {groqStatus && !groqStatus.configured ? (
          <div className="mx-4 mt-3 rounded-[12px] border border-[var(--dl-warning)]/40 bg-[var(--dl-warning)]/10 p-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 text-[var(--dl-warning)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[var(--dl-text-main)]">
                  GROQ_API_KEY not configured on server
                </p>
                <p className="text-[var(--dl-text-secondary)] leading-relaxed">
                  Add <code className="font-mono text-[var(--dl-text-main)]">GROQ_API_KEY</code> in AI Studio Secrets or your local <code className="font-mono text-[var(--dl-text-main)]">.env</code> file and restart the server. Keys are never stored in browser storage.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('settings')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[11px] font-medium text-[var(--dl-text-main)] whitespace-nowrap shrink-0"
            >
              <Settings className="w-3 h-3" />
              <span>Settings</span>
            </button>
          </div>
        ) : null}

        {/* Explicit Opt-In Context Picker */}
        {contextOpen ? (
          <div className="mx-4 mt-3 rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--dl-text-main)]">
                Select Workspace Data to Share
              </span>
              <span className="text-[11px] text-[var(--dl-text-secondary)]">
                Only checked items are sent to Groq
              </span>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--dl-text-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeTodaySchedule}
                onChange={(e) => setIncludeTodaySchedule(e.target.checked)}
                className="accent-[var(--dl-accent-primary)]"
              />
              <span>Include today&apos;s schedule</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-[var(--dl-text-secondary)]">
                  Tasks ({tasks.length})
                </p>
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {tasks.map((t) => (
                    <label
                      key={t.id}
                      className="flex items-center gap-2 text-xs text-[var(--dl-text-main)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedTaskIds.includes(t.id)}
                        onChange={(e) =>
                          setSelectedTaskIds((prev) =>
                            e.target.checked
                              ? [...prev, t.id]
                              : prev.filter((id) => id !== t.id)
                          )
                        }
                        className="accent-[var(--dl-accent-primary)]"
                      />
                      <span className="truncate">{t.title}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-[var(--dl-text-secondary)]">
                  Notes ({notes.length})
                </p>
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {notes.map((n) => (
                    <label
                      key={n.id}
                      className="flex items-center gap-2 text-xs text-[var(--dl-text-main)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedNoteIds.includes(n.id)}
                        onChange={(e) =>
                          setSelectedNoteIds((prev) =>
                            e.target.checked
                              ? [...prev, n.id]
                              : prev.filter((id) => id !== n.id)
                          )
                        }
                        className="accent-[var(--dl-accent-primary)]"
                      />
                      <span className="truncate">{n.title || 'Untitled Note'}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Messages Feed */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {chatMessages.length === 0 ? (
            <div className="py-8 max-w-md mx-auto text-center space-y-4">
              <p className="text-sm font-medium text-[var(--dl-text-main)]">
                Ask Daylight Assistant to plan or organize
              </p>
              <div className="space-y-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="w-full text-left rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-3 py-2 text-xs text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:border-[var(--dl-border-strong)] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            chatMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-[14px] px-4 py-3 ${
                      isUser
                        ? 'bg-[var(--dl-accent-primary)]/15 border border-[var(--dl-accent-primary)]/35 text-[var(--dl-text-main)]'
                        : 'bg-[var(--dl-bg-card)] border border-[var(--dl-border)] text-[var(--dl-text-main)]'
                    }`}
                  >
                    {msg.error ? (
                      <div className="flex items-start gap-2 text-xs text-[var(--dl-danger)]">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{msg.error}</span>
                      </div>
                    ) : msg.content ? (
                      isUser ? (
                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                      ) : (
                        <MarkdownView content={msg.content} />
                      )
                    ) : (
                      <span className="inline-flex items-center gap-2 text-xs text-[var(--dl-text-secondary)]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Thinking...</span>
                      </span>
                    )}

                    {msg.proposal ? (
                      <ActionProposalCard
                        proposal={msg.proposal}
                        onApprove={() => void applyProposalBundle(msg.id)}
                        onReject={() => void rejectProposalBundle(msg.id)}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 border-t border-[var(--dl-border)] bg-[var(--dl-bg-secondary)]/60 flex items-end gap-2 shrink-0"
        >
          <label htmlFor="assistant-prompt-input" className="sr-only">
            Message Daylight Assistant
          </label>
          <textarea
            id="assistant-prompt-input"
            rows={isCompact ? 2 : 2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Ask to schedule a study block, organize tasks, or summarize selected notes..."
            className="flex-1 min-w-0 rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-3.5 py-2.5 text-xs text-[var(--dl-text-main)] placeholder:text-[var(--dl-text-secondary)] focus:outline-none focus:border-[var(--dl-accent-primary)] resize-none"
          />

          {streaming ? (
            <button
              type="button"
              onClick={handleCancelGeneration}
              aria-label="Cancel generation"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[10px] text-xs font-semibold bg-[var(--dl-danger)] text-[#111218] hover:opacity-90 shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send message"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90 disabled:opacity-40 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          )}
        </form>
      </div>

      <ConfirmDialog
        open={clearDialogOpen}
        title="Clear conversation?"
        description="Remove all messages in the current chat session."
        confirmLabel="Clear"
        destructive
        onCancel={() => setClearDialogOpen(false)}
        onConfirm={() => {
          void clearActiveChatMessages();
          setClearDialogOpen(false);
        }}
      />
    </div>
  );
};
