import {
  api, initPage, busy, formValues, showFieldErrors, clearFieldErrors, toast,
  html, render, modal, confirmDialog, showError, $, $$,
} from '../app.js';
import { cardFields, cardLabel, wireCard, readCard, resetCard } from '../card-form.js';
import { wireUsernameCheck } from '../username-check.js';
import { secureFields } from '../secure-fields.js';

await initPage();

const form = $('#profileForm');

function fill(profile) {
  const values = {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    phone: profile.phone,
    dateOfBirth: profile.member?.dateOfBirth,
    joinedOn: profile.member?.joinedOn,
    emergencyContactName: profile.member?.emergencyContactName,
    emergencyContactPhone: profile.member?.emergencyContactPhone,
    bio: profile.trainer?.bio,
  };
  for (const [name, value] of Object.entries(values)) if (form.elements[name]) form.elements[name].value = value ?? '';
  $$('.member-only').forEach((el) => el.classList.toggle('d-none', profile.role !== 'member'));
  $$('.trainer-only').forEach((el) => el.classList.toggle('d-none', profile.role !== 'trainer'));
  $$('.member-only input, .trainer-only textarea').forEach((el) => {
    el.disabled = el.disabled || el.closest('.d-none') !== null;
  });
}

const profile = await api('/auth/me');
fill(profile);

// ---- Social profile: @username (live check) and a short bio ---------------
const socialForm = $('#socialForm');
const social = profile.role === 'member' || profile.role === 'trainer';
$$('.social-only').forEach((el) => el.classList.toggle('d-none', !social));
let currentHandle = profile.username;
const bioCount = () => { $('#bioCount').textContent = socialForm.elements.socialBio.value.length; };
socialForm.elements.username.value = profile.username;
socialForm.elements.socialBio.value = profile.socialBio || '';
$('#viewProfile').href = `/social/profile.html?u=${encodeURIComponent(profile.username)}`;
bioCount();
socialForm.elements.socialBio.addEventListener('input', bioCount);
const usernameOk = wireUsernameCheck(socialForm.elements.username, $('#usernameStatus'), { initial: () => currentHandle });

socialForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(socialForm);
  await busy(event.submitter, async () => {
    if (!(await usernameOk())) return;
    try {
      const saved = await api('/auth/me', {
        method: 'PATCH',
        body: { username: socialForm.elements.username.value, socialBio: socialForm.elements.socialBio.value },
      });
      currentHandle = saved.username;
      $('#viewProfile').href = `/social/profile.html?u=${encodeURIComponent(saved.username)}`;
      toast(`Saved. You are @${saved.username}`);
    } catch (err) {
      showFieldErrors(socialForm, err);
    }
  });
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors(form);
  const values = formValues(form);
  delete values.joinedOn;
  await busy(event.submitter, async () => {
    try {
      fill(await api('/auth/me', { method: 'PATCH', body: values }));
      toast('Your profile was saved');
    } catch (err) {
      showFieldErrors(form, err);
    }
  });
});

const passwordForm = $('#passwordForm');
const submitPassword = secureFields(passwordForm, 'password');
passwordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const pwForm = event.target;
  clearFieldErrors(pwForm);
  await busy(event.submitter, async () => {
    try {
      if (submitPassword) await submitPassword();
      else await api('/auth/password', { method: 'POST', body: formValues(pwForm) });
      pwForm.reset();
      toast('Your password was changed');
    } catch (err) {
      showFieldErrors(pwForm, err);
    }
  });
});

async function initPaymentCards() {
  const section = $('#paymentCards');
  const addForm = $('#addCardForm');
  const addModal = $('#addCardModal');
  section.classList.remove('d-none');
  render('#addCardFields', cardFields({ save: true }));
  wireCard(addForm);
  addModal.addEventListener('show.bs.modal', () => resetCard(addForm));

  async function refresh() {
    try {
      const cards = await api('/member/payment-cards');
      render('#savedCards', cards.length ? html`<div class="list-group list-group-flush">${cards.map((card) => html`
        <div class="list-group-item px-0">
          <div class="fw-semibold">${cardLabel(card)}</div>
          <div class="small text-secondary mb-2">Expires ${card.expiry}
            ${card.isDefault ? html`<span class="badge text-bg-primary ms-1">Default</span>` : ''}
            ${card.isExpired ? html`<span class="badge text-bg-secondary ms-1">Expired</span>` : ''}
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${!card.isDefault && !card.isExpired ? html`<button type="button" class="btn btn-sm btn-outline-primary" data-default-card="${card.paymentCardId}">Set as default</button>` : ''}
            <button type="button" class="btn btn-sm btn-outline-danger" data-remove-card="${card.paymentCardId}"
                    data-card-label="${cardLabel(card)}" aria-label="Remove ${cardLabel(card)}">Remove</button>
          </div>
        </div>`)}</div>` : html`<p class="text-secondary mb-0">No saved cards yet.</p>`);
    } catch (err) {
      render('#savedCards', html`<p class="text-danger mb-0">${err.message}</p>`);
    }
  }

  addForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const card = readCard(addForm);
    if (!card) return;
    await busy(event.submitter, async () => {
      try {
        await api('/member/payment-cards', { method: 'POST', body: { card } });
        resetCard(addForm);
        modal('#addCardModal').hide();
        toast('Demo card saved');
        await refresh();
      } catch (err) {
        showError(err);
      }
    });
  });

  $('#savedCards').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-default-card], [data-remove-card]');
    if (!button) return;
    const { defaultCard, removeCard, cardLabel: label } = button.dataset;
    if (removeCard && !(await confirmDialog({
      title: 'Remove saved card',
      body: html`<p class="mb-0">Remove ${label} from your profile?</p>`,
      confirmText: 'Remove card', variant: 'danger',
    }))) return;
    await busy(button, async () => {
      try {
        await api(removeCard ? `/member/payment-cards/${removeCard}` : `/member/payment-cards/${defaultCard}/default`, {
          method: removeCard ? 'DELETE' : 'PATCH',
        });
        toast(removeCard ? 'Card removed' : 'Default card updated');
        await refresh();
      } catch (err) {
        showError(err);
      }
    });
  });

  await refresh();
}

if (profile.role === 'member') await initPaymentCards();
