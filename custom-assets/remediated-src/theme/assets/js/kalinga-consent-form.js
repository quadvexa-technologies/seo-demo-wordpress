(function () {
  var cfg = window.kalingaDemoConfig || {};
  var STORAGE_KEY = 'kalinga_consent_state';
  var SENSITIVE_PARAMS = ['email', 'e', 'phone', 'tel', 'token', 'auth', 'secret', 'password', 'name', 'full_name'];

  function clearDemoCookies() {
    try {
      document.cookie = '_ga_demo=; Max-Age=0; path=/; SameSite=Lax';
      document.cookie = '_ga_demo_gid=; Max-Age=0; path=/; SameSite=Lax';
    } catch (e) {}
  }

  function scrubUrlForAnalytics(rawHref) {
    try {
      var u = new URL(rawHref);
      SENSITIVE_PARAMS.forEach(function (k) {
        u.searchParams.delete(k);
      });
      return u.toString();
    } catch (e) {
      return rawHref;
    }
  }

  function sendTelemetry(eventName, extra) {
    if (localStorage.getItem(STORAGE_KEY) !== 'granted' || !cfg.restCollectUrl) {
      return;
    }
    var payload = Object.assign(
      {
        event: eventName,
        mode: 'remediated',
        measurement_id: 'G-KALINGADEMO1',
        dl: scrubUrlForAnalytics(window.location.href),
        consent_checked: true
      },
      extra || {}
    );
    fetch(cfg.restCollectUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(function () {});
  }

  function grantConsent() {
    localStorage.setItem(STORAGE_KEY, 'granted');
    document.cookie = '_ga_demo=GA1.2.optin.' + Date.now() + '; path=/; SameSite=Lax';
    var bar = document.getElementById('kx-consent-banner');
    if (bar) bar.hidden = true;
    sendTelemetry('page_view');
  }

  function denyOrWithdrawConsent() {
    localStorage.setItem(STORAGE_KEY, 'denied');
    clearDemoCookies();
    var bar = document.getElementById('kx-consent-banner');
    if (bar) bar.hidden = true;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var existing = localStorage.getItem(STORAGE_KEY);
    var bar = document.getElementById('kx-consent-banner');
    if (existing === 'granted') {
      sendTelemetry('page_view');
    } else {
      clearDemoCookies();
      if (bar && !existing) {
        bar.hidden = false;
      }
    }

    var acceptBtn = document.getElementById('kx-consent-accept');
    var rejectBtn = document.getElementById('kx-consent-reject');
    var openBtn = document.getElementById('kx-open-consent');

    if (acceptBtn) acceptBtn.addEventListener('click', grantConsent);
    if (rejectBtn) rejectBtn.addEventListener('click', denyOrWithdrawConsent);
    if (openBtn && bar) {
      openBtn.addEventListener('click', function () {
        bar.hidden = false;
        if (acceptBtn) acceptBtn.focus();
      });
    }

    // WP-ISS-10: Accessible 4-field CRO form with validation, double-click lock & simulated 502 error guard
    var form = document.getElementById('kalinga-contact-form');
    if (form) {
      var submitting = false;
      var btn = document.getElementById('kalinga-submit-btn');
      var status = document.getElementById('kalinga-form-status');

      function setErr(fieldId, msg) {
        var input = document.getElementById(fieldId);
        var errEl = document.getElementById(fieldId + '-err');
        if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
        if (errEl) errEl.textContent = msg || '';
      }

      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (submitting) return;

        var fullName = (document.getElementById('kx-full-name')?.value || '').trim();
        var email = (document.getElementById('kx-email')?.value || '').trim();
        var service = (document.getElementById('kx-service')?.value || '').trim();
        var message = (document.getElementById('kx-message')?.value || '').trim();
        var phone = (document.getElementById('kx-phone')?.value || '').trim();
        var area = (document.getElementById('kx-area')?.value || '').trim();

        var firstInvalid = null;
        setErr('kx-full-name', fullName ? '' : 'Enter a contact name for this test submission.');
        if (!fullName && !firstInvalid) firstInvalid = 'kx-full-name';

        var emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        setErr('kx-email', emailValid ? '' : 'Enter a valid test email address (e.g., visitor@example.invalid).');
        if (!emailValid && !firstInvalid) firstInvalid = 'kx-email';

        setErr('kx-service', service ? '' : 'Select a service category.');
        if (!service && !firstInvalid) firstInvalid = 'kx-service';

        setErr('kx-message', message.length >= 8 ? '' : 'Briefly describe the unit or maintenance need (at least 8 characters).');
        if (message.length < 8 && !firstInvalid) firstInvalid = 'kx-message';

        if (firstInvalid) {
          status.textContent = 'Please fix the highlighted required fields before submitting.';
          var el = document.getElementById(firstInvalid);
          if (el) el.focus();
          return;
        }

        submitting = true;
        if (btn) {
          btn.disabled = true;
          btn.setAttribute('aria-busy', 'true');
          btn.textContent = 'Logging Simulated Enquiry...';
        }
        status.textContent = '';

        var submissionId = 'REQ-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
        fetch(cfg.restEnquiryUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_submission_id: submissionId,
            full_name: fullName,
            email: email,
            phone: phone,
            area: area,
            service: service,
            message: message
          })
        })
          .then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (j) {
              return { ok: res.ok, status: res.status, body: j };
            });
          })
          .then(function (r) {
            if (!r.ok || !r.body.ok) {
              status.textContent = 'Could not complete request (HTTP ' + r.status + '). No booking or analytics lead was recorded.';
              return;
            }
            status.textContent = 'Controlled local booking logged (Ref: ' + r.body.id + '). No external email was sent.';
            form.reset();
            sendTelemetry('generate_lead', { service: service });
          })
          .catch(function () {
            status.textContent = 'Network failure during local test submission. No lead event was fired.';
          })
          .finally(function () {
            submitting = false;
            if (btn) {
              btn.disabled = false;
              btn.setAttribute('aria-busy', 'false');
              btn.textContent = 'Request Inspection (Local Simulation)';
            }
          });
      });
    }
  });
})();
