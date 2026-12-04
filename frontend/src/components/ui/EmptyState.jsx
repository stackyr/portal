import React from 'react';
import { Inbox } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title = 'No records found',
  description = 'Try adjusting your filters or create a new item.',
  action,
}) {
  return (
    <div className="liquid-glass-subtle p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-full flex items-center justify-center bg-white/5 border border-[var(--border-primary)] text-[var(--accent-primary)]">
        <Icon className="w-6 h-6" />
      </div>
      <h4 className="text-base font-semibold text-[var(--text-primary)]">{title}</h4>
      <p className="text-xs text-[var(--text-secondary)] max-w-sm">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
