/* Contact form. Sends the message to my inbox through FormSubmit without leaving the page.
   If that fails, the visitor gets the same message ready for Gmail or their email app. */
const TO = 'achmadfaishal48@gmail.com';
const ENDPOINT = `https://formsubmit.co/ajax/${TO}`;
const DRAFT = 'brief-draft';

const $ = (id) => document.getElementById(id);
const form = $('brief');
const message = $('f-message');
const states = { form, sent: $('sent'), failed: $('failed') };

const checks = {
  'f-name': (v) => (v.length < 2 ? 'Enter your name.' : ''),
  'f-email': (v) => (!v ? 'Enter your email so I can reply.'
    : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Check the email address. It should look like name@email.com.'),
  'f-message': (v) => (v.length < 10 ? 'Write a little more, at least 10 characters.' : ''),
};

const validate = (id) => {
  const el = $(id);
  const error = checks[id](el.value.trim());
  $(`${id}-err`).textContent = error;
  if (error) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
  return !error;
};

const read = () => ({
  name: $('f-name').value.trim(),
  email: $('f-email').value.trim(),
  topic: form.querySelector('input[name="topic"]:checked').value,
  message: message.value.trim(),
});
const setTopic = (value) => {
  const pick = [...form.querySelectorAll('input[name="topic"]')].find((r) => r.value === value);
  if (pick) pick.checked = true;
};
const count = () => { $('f-count').textContent = message.value.length; };
const show = (name) => {
  Object.entries(states).forEach(([key, el]) => { el.hidden = key !== name; });
  if (name !== 'form') states[name].focus();
};

/* Check a field when it is left, then live once it has an error */
Object.keys(checks).forEach((id) => {
  $(id).addEventListener('blur', (e) => { if (e.target.value.trim()) validate(id); });
  $(id).addEventListener('input', (e) => { if (e.target.hasAttribute('aria-invalid')) validate(id); });
});

/* Keep the draft while this tab is open */
form.addEventListener('input', () => {
  count();
  try { sessionStorage.setItem(DRAFT, JSON.stringify(read())); } catch { /* private mode */ }
});
try {
  const d = JSON.parse(sessionStorage.getItem(DRAFT));
  if (d) {
    $('f-name').value = d.name;
    $('f-email').value = d.email;
    message.value = d.message;
    setTopic(d.topic);
  }
} catch { /* no draft */ }
setTopic(new URLSearchParams(location.search).get('topic')); // contact.html?topic=Animation
count();

const compose = (v) => ({
  subject: `[Portfolio] ${v.topic}, from ${v.name}`,
  body: `Hi Faishal,\n\n${v.message}\n\nName: ${v.name}\nEmail: ${v.email}\nTopic: ${v.topic}`,
});

const busy = (on) => {
  $('send').disabled = on;
  $('send-label').textContent = on ? 'Sending' : 'Send message';
};

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('send').disabled) return;
  const wrong = Object.keys(checks).filter((id) => !validate(id));
  if (wrong.length) { $(wrong[0]).focus(); return; }

  const v = read();
  const mail = compose(v);
  busy(true);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...v, _subject: mail.subject, _template: 'table', _honey: $('f-trap').value }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (!res.ok || String(data.success) !== 'true') throw new Error(data.message || res.status);
    $('sent-name').textContent = v.name;
    $('sent-email').textContent = v.email;
    message.value = '';
    count();
    try { sessionStorage.removeItem(DRAFT); } catch { /* private mode */ }
    show('sent');
  } catch (err) {
    console.warn('FormSubmit:', err.message);
    const s = encodeURIComponent(mail.subject), b = encodeURIComponent(mail.body);
    $('via-gmail').href = `https://mail.google.com/mail/?view=cm&fs=1&to=${TO}&su=${s}&body=${b}`;
    $('via-app').href = `mailto:${TO}?subject=${s}&body=${b}`;
    $('copy-status').textContent = '';
    show('failed');
  } finally {
    busy(false);
  }
});

$('via-copy').addEventListener('click', async () => {
  const mail = compose(read());
  try {
    await navigator.clipboard.writeText(`To: ${TO}\nSubject: ${mail.subject}\n\n${mail.body}`);
    $('copy-status').textContent = 'Copied. Paste it into your email.';
  } catch {
    $('copy-status').textContent = `Copying is blocked in this browser. Write to ${TO} instead.`;
  }
});
$('back').addEventListener('click', () => { show('form'); message.focus(); });
$('again').addEventListener('click', () => { show('form'); message.focus(); });
