import { apiOrigin, ApiError } from './app.js';

// The credential inputs live on the Azure origin. The Pages document sends the
// non-credential fields and receives the result of the operation.
export function secureFields(form, mode, {
  container = form.querySelector('[data-azure-credentials]'),
  title = 'Secure BinaryFit password fields',
  onEnter = () => form.requestSubmit(form.querySelector('button[type=submit]') || undefined),
} = {}) {
  if (!apiOrigin) return null;

  if (!container) throw new Error('The secure form is missing its credential container.');
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.className = 'd-block w-100 border-0';
  frame.height = '100';
  const source = new URL('/embed/credential-fields.html', apiOrigin);
  source.searchParams.set('mode', mode);

  let loaded = false;
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const events = new AbortController();
  window.addEventListener('message', (event) => {
    if (event.origin !== apiOrigin || event.source !== frame.contentWindow) return;
    const { type, height } = event.data || {};
    if (type === 'binaryfit:credential-size' && Number.isFinite(height)) {
      frame.height = String(Math.max(75, Math.min(540, Math.ceil(height))));
      loaded = true;
      resolveReady();
    } else if (type === 'binaryfit:credential-enter') {
      onEnter();
    }
  }, { signal: events.signal });
  container.replaceChildren(frame);
  frame.src = source.href;

  const retry = setTimeout(() => {
    if (!loaded && frame.isConnected) frame.src = source.href;
  }, 22000);
  form.closest('.modal')?.addEventListener('hidden.bs.modal', () => {
    clearTimeout(retry);
    events.abort();
  }, { once: true });

  return async (payload = {}, operation = 'submit') => {
    let timer;
    try {
      await Promise.race([
        ready,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new ApiError('The secure form is still loading. Try again shortly.')), 45000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }

    const channel = new MessageChannel();
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new ApiError('The secure form did not respond. Please try again.')), 30000);
        channel.port1.onmessage = ({ data }) => {
          if (data.error) reject(new ApiError(data.error.message, data.error));
          else resolve(data.result);
        };
        frame.contentWindow.postMessage({ type: 'binaryfit:credentials', payload, operation }, apiOrigin, [channel.port2]);
      });
    } finally {
      clearTimeout(timer);
      channel.port1.close();
    }
  };
}
