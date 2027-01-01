/* Saves CSEP website forms to the CSEP Supabase project (table website_submission,
   CVs in the private bucket website-cv), where staff see them in the csep-dashboard Inbox.
   If WEB3FORMS_KEY is set, an email alert also goes to the programme inbox.
   csepSend(subject, root, extra) -> Promise<boolean>
   - root: element or selector holding the form fields (inputs, selects, textareas with an id)
   - extra: optional { "Label": "value" } saved with the answers (e.g. the clinic picked) */
(function () {
  var INBOX = 'squashexcellence@gmail.com';
  var SB_URL = 'https://varrmkgbdkzqaszftufz.supabase.co';
  // Public (anon) key: safe in the page. Row-level security only lets the public insert.
  var SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZhcnJta2diZGt6cWFzemZ0dWZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcxOTU1NTgsImV4cCI6MjEwMjc3MTU1OH0.-IuaZvgT-13sA62VVveNdq_S9ULlbv2FD96RKEianD4';
  // Free Web3Forms access key for squashexcellence@gmail.com (web3forms.com). Empty = no email alert.
  var WEB3FORMS_KEY = '';
  var HEAD = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY };

  function labelFor(el) {
    var l = el.id && document.querySelector('label[for="' + el.id + '"]');
    var t = l ? l.textContent : (el.closest('label') ? el.closest('label').textContent : '');
    t = (t || el.getAttribute('aria-label') || el.placeholder || el.id || 'Field').replace(/\s+/g, ' ').replace(/\*+/g, '').trim();
    return t.length > 80 ? t.slice(0, 77) + '...' : t;
  }

  function fields(root) {
    return Array.prototype.filter.call(root.querySelectorAll('input, select, textarea'), function (el) {
      return el.type !== 'button' && el.type !== 'submit' && el.type !== 'hidden' && !el.disabled;
    });
  }

  function validate(list) {
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.type === 'file' && el.files && el.files[0] && el.files[0].size > 10 * 1024 * 1024) {
        el.setCustomValidity('Please upload a file under 10 MB.');
      } else if (el.setCustomValidity) {
        el.setCustomValidity('');
      }
      if (el.checkValidity && !el.checkValidity()) { el.reportValidity(); el.focus(); return false; }
    }
    return true;
  }

  function busy(root, on) {
    var b = root.querySelector('button[data-h]:not([aria-label*="lose"])') || root.querySelector('button');
    if (!b) return;
    if (on) { b.setAttribute('data-label', b.textContent); b.textContent = 'Sending...'; b.disabled = true; }
    else if (b.getAttribute('data-label')) { b.textContent = b.getAttribute('data-label'); b.disabled = false; }
  }

  function formType(subject) {
    return /^Application/.test(subject) ? 'scholarship' : /^Clinic/.test(subject) ? 'clinic' : /^Centre/.test(subject) ? 'coe' : 'contact';
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function fail(root) {
    busy(root, false);
    alert('Sorry, this could not be sent. Please check your connection and try again, or email ' + INBOX + '.');
    return false;
  }

  window.csepSend = function (subject, root, extra) {
    root = typeof root === 'string' ? document.querySelector(root) : root;
    if (!root) return Promise.resolve(false);
    var list = fields(root);
    if (!validate(list)) return Promise.resolve(false);
    busy(root, true);

    var answers = {};
    Object.keys(extra || {}).forEach(function (k) { answers[k] = String(extra[k]); });
    var fileEl = null;
    list.forEach(function (el) {
      if (el.type === 'file') { if (el.files && el.files[0]) fileEl = el; return; }
      var v = el.type === 'checkbox' ? (el.checked ? 'Yes' : 'No') : el.type === 'radio' ? (el.checked ? el.value : null) : el.value;
      if (v === null) return;
      var k = labelFor(el), n = 2;
      while (answers.hasOwnProperty(k)) k = labelFor(el) + ' (' + (n++) + ')';
      answers[k] = String(v).slice(0, 4000);
    });
    var replyEl = list.filter(function (el) { return el.type === 'email' && el.value; })[0];
    var reply = replyEl ? replyEl.value : null;
    var cvPath = null;

    var upload = Promise.resolve(true);
    if (fileEl) {
      var file = fileEl.files[0];
      var safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-60);
      cvPath = 'cv/' + new Date().toISOString().slice(0, 10) + '/' + uuid() + '-' + safe;
      upload = fetch(SB_URL + '/storage/v1/object/website-cv/' + cvPath, {
        method: 'POST', headers: Object.assign({ 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' }, HEAD), body: file
      }).then(function (r) { return r.ok; }).catch(function () { return false; });
      answers['CV file'] = file.name;
    }

    return upload.then(function (ok) {
      if (!ok) return fail(root);
      return fetch(SB_URL + '/rest/v1/website_submission', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }, HEAD),
        body: JSON.stringify({ form: formType(subject), subject: subject.slice(0, 200), data: answers, reply_email: reply, cv_path: cvPath })
      }).then(function (r) { return r.ok; }).catch(function () { return false; }).then(function (saved) {
        if (!saved) return fail(root);
        if (WEB3FORMS_KEY) {
          var mail = Object.assign({ access_key: WEB3FORMS_KEY, subject: 'CSEP website: ' + subject, from_name: 'CSEP website' }, answers);
          if (reply) mail.replyto = reply;
          if (cvPath) mail['CV'] = 'Saved with the application. Open it from the csep-dashboard Inbox.';
          fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(mail) }).catch(function () {});
        }
        busy(root, false);
        return true;
      });
    });
  };
})();
