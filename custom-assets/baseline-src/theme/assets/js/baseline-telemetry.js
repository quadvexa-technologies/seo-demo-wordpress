(function () {
  var cfg = window.kalingaDemoConfig || {};

  // WP-ISS-10: Fire mock GA4 telemetry AND write cookie BEFORE any consent banner or URL scrubbing.
  try {
    document.cookie = '_ga_demo=GA1.2.baseline.' + Date.now() + '; path=/; SameSite=Lax';
    if (cfg.restCollectUrl) {
      fetch(cfg.restCollectUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'page_view',
          mode: 'baseline',
          measurement_id: 'G-KALINGADEMO1',
          dl: window.location.href,
          consent_checked: false
        })
      }).catch(function () {});
    }
  } catch (e) {}

  document.addEventListener('DOMContentLoaded', function () {
    // WP-ISS-07: Delayed DOM prepend pushing page body downward after paint (intentional CLS defect)
    setTimeout(function () {
      var bar = document.createElement('div');
      bar.className = 'kalinga-cls-shift-bar';
      bar.textContent = 'Seasonal HVAC Booking Open — Pre-Summer Inspection Slots (Simulated Baseline Banner)';
      document.body.insertBefore(bar, document.body.firstChild);
    }, 450);

    // WP-ISS-05: Hydrate Commercial HVAC AMC details strictly in JS (missing from raw PHP HTML)
    var amcTarget = document.getElementById('amc-js-only-content');
    if (amcTarget) {
      amcTarget.innerHTML =
        '<h2>Quarterly Commercial AMC Coverage Details (JS-Rendered Only)</h2>' +
        '<p>Commercial offices in Bhubaneswar, Khordha, and Cuttack receive quarterly wet-jet servicing, ' +
        'electrical contactor inspection, return-air filter sanitizing, condenser fin straightening, and chiller head pressure audits.</p>' +
        '<table class="amc-wide-table"><thead><tr>' +
        '<th>Plan Scope</th><th>Visit Cadence</th><th>Supported Systems</th><th>Checklist Reporting</th><th>Synthetic Benchmark Note</th>' +
        '</tr></thead><tbody>' +
        '<tr><td>Office Standard AMC</td><td>Quarterly (4/yr)</td><td>Split, Inverter, Cassette ACs</td><td>Digital Visit Sheet</td><td>Localhost Simulation Only</td></tr>' +
        '<tr><td>Commercial VRF + Server</td><td>Bi-Monthly (6/yr)</td><td>VRF, Ductable, Precision AC</td><td>Amp Draw + Airflow Delta</td><td>Localhost Simulation Only</td></tr>' +
        '<tr><td>Cold-Room Preventive</td><td>Monthly (12/yr)</td><td>Walk-In Chillers &amp; Evaporators</td><td>Defrost + Gasket Seal Audit</td><td>Localhost Simulation Only</td>' +
        '</tbody></table>';
    }

    // WP-ISS-10: Baseline unguarded contact form (7 mandatory fields, no double-click lock)
    var form = document.getElementById('kalinga-baseline-form');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var status = document.getElementById('kalinga-form-status');
        var data = new FormData(form);
        var payload = {};
        data.forEach(function (v, k) { payload[k] = String(v || '').trim(); });

        if (!payload.full_name || !payload.email || !payload.phone || !payload.company || !payload.city || !payload.service || !payload.budget) {
          status.textContent = 'Please complete all 7 required fields before submitting.';
          return;
        }
        // Notice: button is NOT disabled here so rapid double-click triggers duplicate POST requests cleanly in baseline test!
        fetch(cfg.restEnquiryUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, body: j }; }); })
          .then(function (r) {
            if (!r.ok) {
              status.textContent = 'Submission failed (HTTP error recorded).';
              return;
            }
            status.textContent = 'Simulated baseline request logged locally (Ref: ' + (r.body.id || 'ok') + ').';
            if (cfg.restCollectUrl) {
              fetch(cfg.restCollectUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event: 'generate_lead', dl: window.location.href, mode: 'baseline' })
              }).catch(function () {});
            }
          })
          .catch(function () {
            status.textContent = 'Network failure during baseline submit.';
          });
      });
    }
  });
})();
