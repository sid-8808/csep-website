/* Sends CSEP website forms to the programme inbox by email (FormSubmit).
   csepSend(subject, root, extra) -> Promise<boolean>
   - root: element or selector holding the form fields (inputs, selects, textareas with an id)
   - extra: optional { "Label": "value" } added to the email (e.g. the clinic picked)
   Forms with a file input are posted as multipart to a hidden iframe (FormSubmit emails the file
   as an attachment, 10 MB max); others use FormSubmit's AJAX endpoint. */
(function () {
  var INBOX = 'squashexcellence@gmail.com';
  var AJAX = 'https://formsubmit.co/ajax/' + INBOX;
  var POST = 'https://formsubmit.co/' + INBOX;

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

  var ENABLED = false; // FormSubmit went offline (Dec 2026). Set true once a working backend is wired.

  window.csepSend = function (subject, root, extra) {
    root = typeof root === 'string' ? document.querySelector(root) : root;
    if (!root) return Promise.resolve(false);
    var list = fields(root);
    if (!validate(list)) return Promise.resolve(false);
    if (!ENABLED) {
      alert('Online forms are being set up. Please email your details' + (subject.indexOf('Application') === 0 ? ' and CV' : '') + ' to ' + INBOX + ' with the subject "' + subject + '". We reply within 9 working days.');
      return Promise.resolve(false);
    }
    busy(root, true);

    var data = [];
    Object.keys(extra || {}).forEach(function (k) { data.push([k, extra[k]]); });
    var file = null;
    list.forEach(function (el) {
      if (el.type === 'file') { if (el.files && el.files[0]) file = el; return; }
      var v = el.type === 'checkbox' ? (el.checked ? 'Yes' : 'No') : el.type === 'radio' ? (el.checked ? el.value : null) : el.value;
      if (v === null) return;
      data.push([labelFor(el), v]);
    });
    var reply = list.filter(function (el) { return el.type === 'email' && el.value; })[0];
    var meta = [['_subject', 'CSEP website: ' + subject], ['_template', 'table'], ['_captcha', 'false']];
    if (reply) meta.push(['_replyto', reply.value]);

    if (file) {
      // Multipart post into a hidden iframe so the CV travels as an email attachment.
      return new Promise(function (resolve) {
        var name = 'csep-post-' + Date.now();
        var frame = document.createElement('iframe');
        frame.name = name; frame.style.display = 'none'; frame.setAttribute('aria-hidden', 'true');
        var form = document.createElement('form');
        form.method = 'POST'; form.action = POST; form.enctype = 'multipart/form-data'; form.target = name; form.style.display = 'none';
        meta.concat(data).forEach(function (kv) {
          var i = document.createElement('input'); i.type = 'hidden'; i.name = kv[0]; i.value = kv[1]; form.appendChild(i);
        });
        var f = document.createElement('input'); f.type = 'file'; f.name = 'attachment';
        try { var dt = new DataTransfer(); dt.items.add(file.files[0]); f.files = dt.files; } catch (e) { f = null; }
        if (f) form.appendChild(f);
        var done = false;
        frame.onload = function () { if (done) return; done = true; busy(root, false); resolve(true); setTimeout(function () { frame.remove(); form.remove(); }, 1000); };
        document.body.appendChild(frame); document.body.appendChild(form);
        form.submit();
        setTimeout(function () { if (!done) { done = true; busy(root, false); resolve(true); } }, 20000);
      });
    }

    var body = {};
    meta.concat(data).forEach(function (kv) { body[kv[0]] = kv[1]; });
    return fetch(AJAX, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.ok; })
      .catch(function () { return false; })
      .then(function (ok) {
        busy(root, false);
        if (!ok) alert('Sorry, this could not be sent. Please check your connection and try again, or email ' + INBOX + '.');
        return ok;
      });
  };
})();
