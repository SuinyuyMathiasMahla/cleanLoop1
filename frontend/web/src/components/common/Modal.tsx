import React, { useCallback, useEffect, useId, useRef } from 'react';
import clsx from 'clsx';
import { Button, IconButton } from './Button';
import { useT } from '../../i18n';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: React.ReactNode;
}

const SIZES = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };

/** A bottom sheet on phones and a centred dialog on wider screens. */
export function Modal({ isOpen, onClose, title, children, size = 'md', footer }: ModalProps) {
  const tr = useT();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose],
  );

  useEffect(() => {
    if (!isOpen) return;
    const before = document.activeElement as HTMLElement | null;
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      before?.focus?.();
    };
  }, [isOpen, onKey]);

  if (!isOpen) return null;

  return (
    <div className="!mt-0 fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div
        className="absolute inset-0 animate-fade bg-black/50"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={clsx(
          'relative flex max-h-[92vh] w-full animate-sheet flex-col rounded-t-hero bg-bg shadow-float outline-none sm:rounded-hero',
          SIZES[size],
        )}
      >
        <div
          className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-line sm:hidden"
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-4 sm:pt-6">
          <h2 id={titleId} className="h2 min-w-0 break-words">
            {title}
          </h2>
          <IconButton
            icon="close"
            label={tr.common.close}
            onClick={onClose}
            variant="tonal"
            size="sm"
          />
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-3 px-6 pb-6 pt-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** A yes/no question before something that cannot be undone. */
export function Confirm({
  isOpen,
  title,
  body,
  action,
  busy,
  onConfirm,
  onClose,
}: {
  isOpen: boolean;
  title: string;
  body: string;
  action: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const tr = useT();
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="tonal" onClick={onClose}>
            {tr.common.cancel}
          </Button>
          <Button variant="danger" isLoading={busy} onClick={onConfirm}>
            {action}
          </Button>
        </>
      }
    >
      <p className="text-base leading-relaxed text-muted">{body}</p>
    </Modal>
  );
}
