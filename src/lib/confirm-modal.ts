// Modal konfirmasi yang bisa dipakai ulang di semua halaman.
export interface ConfirmModalOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  showCancel?: boolean;
}

export function confirmModal(options: ConfirmModalOptions): Promise<boolean> {
  const {
    title,
    message,
    confirmText = 'Ya, lanjutkan',
    cancelText = 'Batal',
    danger = false,
    showCancel = true,
  } = options;

  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop confirm-backdrop';
    backdrop.style.display = 'flex';

    const modal = document.createElement('div');
    modal.className = 'modal confirm-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const heading = document.createElement('h3');
    heading.textContent = title;

    const text = document.createElement('p');
    text.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-outline';
    cancelBtn.textContent = cancelText;

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
    confirmBtn.textContent = confirmText;

    if (showCancel) actions.append(cancelBtn, confirmBtn);
    else actions.append(confirmBtn);
    modal.append(heading, text, actions);
    backdrop.append(modal);
    document.body.append(backdrop);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const close = (result: boolean) => {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      document.body.style.overflow = previousOverflow;
      resolve(result);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(false);
    };

    cancelBtn.addEventListener('click', () => close(false));
    confirmBtn.addEventListener('click', () => close(true));
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) close(false);
    });
    document.addEventListener('keydown', onKey);

    confirmBtn.focus();
  });
}
