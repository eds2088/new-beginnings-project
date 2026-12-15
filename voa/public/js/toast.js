// toast.js — small non-blocking messages (instead of alert()). Shared helper.
//   toast(text, kind = 'info' | 'ok' | 'warn' | 'error', ms = 3500)
// One polite live region (#toasts) announces each message to screen readers.
let box = null;

export function toast(text, kind = 'info', ms = 3500) {
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.className = 'toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  const el = document.createElement('div');
  el.className = 'toast toast-' + kind;
  el.textContent = text;
  box.append(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  }, ms);
  return el;
}
