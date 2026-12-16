import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({ isOpen, onClose, ariaLabel, children, maxWidthClass = "max-w-md" }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (isOpen && !element.open) element.showModal();
    if (!isOpen && element.open) element.close();
    return () => { if (element.open) element.close(); };
  }, [isOpen]);

  return <dialog
    ref={dialog}
    aria-label={ariaLabel}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className={"m-auto w-[calc(100%-2rem)] overflow-visible rounded-xl bg-transparent p-0 text-inherit backdrop:bg-black/75 " + maxWidthClass}
  >
    {isOpen && children}
  </dialog>;
}

