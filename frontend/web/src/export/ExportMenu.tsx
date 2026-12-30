import { useEffect, useRef, useState } from 'react';
import type { ButtonState } from '../components/common/Button';
import { ButtonMenu } from '../ui/Menu';
import { useT } from '../i18n';
import { exportDoc, type ExportDoc, type ExportFormat } from './index';

/** Saves what `build` describes as a PDF or an Excel sheet. */
export function ExportMenu({
  build,
  onError,
  disabled,
  locked,
  variant,
}: {
  build: () => ExportDoc | Promise<ExportDoc>;
  /** Called with the message to show, and with null when a new export starts. */
  onError: (message: string | null) => void;
  disabled?: boolean;
  /** Shows a padlock: the export exists but is not open yet. */
  locked?: boolean;
  variant?: 'primary' | 'tonal';
}) {
  const tr = useT();
  const [state, setState] = useState<ButtonState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const save = async (format: ExportFormat) => {
    onError(null);
    setState('loading');
    try {
      await exportDoc(tr, await build(), format);
      setState('done');
      timer.current = setTimeout(() => setState('idle'), 1200);
    } catch {
      setState('idle');
      onError(tr.export.error);
    }
  };

  return (
    <ButtonMenu
      icon={locked ? 'lock' : 'download'}
      label={tr.export.label}
      variant={variant}
      state={state}
      disabled={disabled || locked}
      onPick={(format) => void save(format)}
      options={[
        { key: 'pdf' as ExportFormat, label: tr.export.pdf, icon: 'pdf' },
        { key: 'xlsx' as ExportFormat, label: tr.export.excel, icon: 'excel' },
      ]}
    />
  );
}
