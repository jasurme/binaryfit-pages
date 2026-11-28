import { api, busy, $, queryParam } from '../app.js';
import { secureFields } from '../secure-fields.js';

// Only follow same-site paths after login.
const next = queryParam('next');
let safeNext;
if (next?.startsWith('/')) {
  try {
    const target = new URL(next, window.location.origin);
    if (target.origin === window.location.origin && !target.pathname.startsWith('//')) {
      safeNext = target.pathname + target.search + target.hash;
    }
  } catch { /* Ignore invalid bookmark targets. */ }
}

const form = $('#loginForm');
const submitCredentials = secureFields(form, 'login');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = $('#loginError');
  error.classList.add('d-none');
  await busy(event.submitter, async () => {
    try {
      const email = $('#email').value;
      const user = submitCredentials ? await submitCredentials({ email }) : await api('/auth/login', {
        method: 'POST',
        body: { email, password: $('#password').value },
      });
      const allowed = safeNext && safeNext.startsWith(`/${user.role}/`) ? safeNext : null;
      window.location.href = allowed || (safeNext === '/profile.html' ? safeNext : `/${user.role}/`);
    } catch (err) {
      error.textContent = err.message;
      error.classList.remove('d-none');
    }
  });
});

const existing = await api('/auth/me').catch(() => null);
if (existing) window.location.href = safeNext || `/${existing.role}/`;
