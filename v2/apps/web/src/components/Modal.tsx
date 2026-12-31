import { type ReactNode, useEffect, useRef } from 'react';

interface Props {
  title: string;
  /** Omit to make the student finish the step. */
  onClose?: () => void;
  children: ReactNode;
}

export function Modal({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal-content"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
    >
      <div className="modal-header">
        <h2>{title}</h2>
        {onClose && (
          <button type="button" className="close-btn" aria-label="Close" onClick={onClose}>
            &times;
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}
