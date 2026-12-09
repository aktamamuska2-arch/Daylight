import React from 'react';
import { format, parseISO } from 'date-fns';
import { Calendar, Check, CheckSquare, FileText, X } from 'lucide-react';
import { ActionProposalBundle } from '../../types';

interface ActionProposalCardProps {
  proposal: ActionProposalBundle;
  onApprove: () => void;
  onReject: () => void;
}

export const ActionProposalCard: React.FC<ActionProposalCardProps> = ({
  proposal,
  onApprove,
  onReject,
}) => {
  const isPending = proposal.status === 'pending';

  return (
    <div className="mt-3 rounded-[12px] border border-[var(--dl-accent-primary)]/40 bg-[var(--dl-bg-secondary)] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--dl-border)]">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[var(--dl-text-main)]">
            Proposed Workspace Changes
          </p>
          <p className="text-[11px] text-[var(--dl-text-secondary)]">{proposal.summary}</p>
        </div>
        <span
          className={`text-[11px] font-medium ${
            proposal.status === 'approved'
              ? 'text-[var(--dl-success)]'
              : proposal.status === 'rejected'
              ? 'text-[var(--dl-text-secondary)]'
              : 'text-[var(--dl-accent-primary)]'
          }`}
        >
          {proposal.status === 'approved'
            ? 'Approved & Saved'
            : proposal.status === 'rejected'
            ? 'Dismissed'
            : 'Awaiting Confirmation'}
        </span>
      </div>

      <ul className="space-y-2">
        {proposal.actions.map((action, idx) => {
          if (action.type === 'create_event') {
            return (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-3 py-2"
              >
                <Calendar className="w-3.5 h-3.5 text-[var(--dl-accent-secondary)] shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs">
                  <p className="font-medium text-[var(--dl-text-main)]">{action.title}</p>
                  <p className="text-[11px] text-[var(--dl-text-secondary)] font-mono tabular-nums">
                    {format(parseISO(action.startTime), 'MMM d, HH:mm')} –{' '}
                    {format(parseISO(action.endTime), 'HH:mm')} · {action.category}
                  </p>
                </div>
              </li>
            );
          }

          if (action.type === 'create_task') {
            return (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-3 py-2"
              >
                <CheckSquare className="w-3.5 h-3.5 text-[var(--dl-accent-primary)] shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs">
                  <p className="font-medium text-[var(--dl-text-main)]">{action.title}</p>
                  <p className="text-[11px] text-[var(--dl-text-secondary)]">
                    Priority: {action.priority} · {action.category || 'General'}
                    {action.subtasks?.length ? ` · ${action.subtasks.length} subtasks` : ''}
                  </p>
                </div>
              </li>
            );
          }

          return (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-3 py-2"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--dl-success)] shrink-0 mt-0.5" />
              <div className="min-w-0 text-xs">
                <p className="font-medium text-[var(--dl-text-main)]">{action.title}</p>
                <p className="text-[11px] text-[var(--dl-text-secondary)]">
                  Note in {action.folder || 'Inbox'}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      {isPending ? (
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onReject}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[var(--dl-border)] text-xs font-medium text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Dismiss</span>
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-[8px] text-xs font-semibold bg-[var(--dl-success)] text-[#111218] hover:opacity-90 transition-opacity"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Approve &amp; Save</span>
          </button>
        </div>
      ) : null}
    </div>
  );
};
