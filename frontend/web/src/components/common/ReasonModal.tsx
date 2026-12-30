import React, { useState } from 'react';
import { Button, ButtonState } from './Button';
import { Textarea } from './Input';
import { Modal } from './Modal';
import { Banner } from '../../ui/blocks';
import { useShake } from '../../ui/core';
import { useT } from '../../i18n';

const MAX_LENGTH = 500;

interface ReasonModalProps {
  title: string;
  body: string;
  hint: string;
  /** Shown when the reason is empty, and when the action fails. */
  errors: { missing: string; failed: string };
  keep: string;
  action: string;
  danger?: boolean;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

/** Asks why before an action that needs a reason. Mount it to open it. */
export function ReasonModal({
  title,
  body,
  hint,
  errors,
  keep,
  action,
  danger,
  onConfirm,
  onClose,
}: ReasonModalProps) {
  const tr = useT();
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<ButtonState>('idle');
  const { shakeClass, onAnimationEnd, shake } = useShake();

  const close = () => {
    if (state !== 'loading') onClose();
  };
  const confirm = async () => {
    setTried(true);
    if (!reason.trim()) return shake();
    setState('loading');
    setFailed(false);
    try {
      await onConfirm(reason.trim());
      setState('done');
      setTimeout(onClose, 700);
    } catch {
      setState('idle');
      setFailed(true);
      shake();
    }
  };

  return (
    <Modal
      isOpen
      onClose={close}
      title={title}
      size="md"
      footer={
        <>
          <Button variant="tonal" onClick={close}>
            {keep}
          </Button>
          <Button
            variant={danger ? 'danger' : undefined}
            state={state}
            onClick={() => void confirm()}
          >
            {action}
          </Button>
        </>
      }
    >
      <div className={`space-y-5 ${shakeClass}`} onAnimationEnd={onAnimationEnd}>
        <p className="text-base leading-relaxed text-muted">{body}</p>
        {failed && <Banner tone="error">{errors.failed}</Banner>}
        <Textarea
          label={tr.common.reason}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={reason.trim() ? undefined : errors.missing}
          showError={tried}
          hint={hint}
          maxLength={MAX_LENGTH}
          counter={`${reason.length}/${MAX_LENGTH}`}
          rows={3}
          required
        />
      </div>
    </Modal>
  );
}
