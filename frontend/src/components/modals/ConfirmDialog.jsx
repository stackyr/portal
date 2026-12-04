import React from 'react';
import { AlertTriangle } from 'lucide-react';
import GlassModal from './GlassModal';
import WaterPillButton from '../glass/WaterPillButton';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  variant = 'danger',
}) {
  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title={title}
      maxWidth="max-w-md"
      footer={
        <>
          <WaterPillButton variant="ghost" onClick={onClose}>
            Cancel
          </WaterPillButton>
          <WaterPillButton
            variant={variant}
            onClick={() => {
              onConfirm?.();
              onClose?.();
            }}
          >
            {confirmLabel}
          </WaterPillButton>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full flex items-center justify-center bg-amber-500/15 border border-amber-400/30 text-amber-400 shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{message}</p>
      </div>
    </GlassModal>
  );
}
