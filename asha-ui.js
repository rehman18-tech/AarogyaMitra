// ASHA Worker Portal (#asha), Patient Request Status Tracker, and Consented Nearby Helpers.
// Warm cream / peach / emerald AarogyaMitra visual identity — fictional AP demo data only.
(function () {
  const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  let activeWorkerId = localStorage.mitraAshaWorkerId || 'asha-1';

  const CSS = `
  .asha-wrap{display:flex;flex-direction:column;gap:18px;margin-bottom:26px}
  .asha-hero{background:linear-gradient(108deg,#e6f4ec,#fff4e4 72%);border:1px solid #d5e6dc;border-radius:26px;padding:24px 26px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px}
  .asha-hero h1{font:500 36px/1.15 Georgia,serif;margin:0;color:#143e39}
  .asha-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px}
  .asha-stat{background:#fffefa;border:1px solid #e3e6df;border-radius:20px;padding:16px 18px}
  .asha-stat b{display:block;font-size:32px;line-height:1.1;color:#006958;font-variant-numeric:tabular-nums}
  .asha-stat.urgent b{color:#ba302c}
  .asha-stat small{color:#556863;font-size:13px;font-weight:600}
  .asha-grid{display:grid;grid-template-columns:1.4fr 1fr;gap:18px;align-items:start}
  .asha-card{background:#fffefa;border:1px solid #e3e6df;border-radius:22px;padding:20px}
  .asha-card h2{font-size:22px;margin:0 0 12px}
  .asha-req{border:1px solid #e3e6df;border-radius:18px;padding:14px 16px;margin-bottom:12px;background:#faf8f2;display:flex;flex-direction:column;gap:8px}
  .asha-req.urgent{border-color:#efb4ab;background:#fff5f3}
  .asha-badge{display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;background:#e7eff8;color:#1b4d78}
  .asha-badge.REQUESTED{background:#fff3d6;color:#7a4b00}
  .asha-badge.ACCEPTED,.asha-badge.ON_THE_WAY,.asha-badge.ARRIVED{background:#d9f2e6;color:#085c48}
  .asha-badge.COMPLETED{background:#e4f4eb;color:#145842}
  .asha-badge.DECLINED,.asha-badge.CANCELLED,.asha-badge.UNAVAILABLE{background:#fdeceb;color:#ba302c}
  .asha-actions{display:flex;flex-wrap:wrap;gap:8px}
  .asha-actions button,.asha-actions a{min-height:44px;padding:8px 14px;border-radius:999px;font-size:13.5px;font-weight:700;border:1px solid #d5ddd6;background:#fff;color:#143e39;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
  .asha-actions .em{background:#006958;color:#fff;border-color:#006958}
  .asha-actions .rd{background:#fff3ed;color:#ba302c;border-color:#efb4ab}
  .asha-tracker{width:min(1190px,92%);margin:12px auto 0;background:#fff7ea;border:1px solid #ecd5a7;border-radius:20px;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
  .asha-pill-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .asha-worker-btn{min-height:40px;padding:6px 12px;border-radius:999px;border:1px solid #cdd8d1;background:#fff;font-size:13px;font-weight:600;cursor:pointer}
  .asha-worker-btn.active{background:#006958;color:#fff;border-color:#006958}
  @media(max-width:860px){.asha-grid{grid-template-columns:1fr}}
  `;

  function injectCss() {
    if (document.getElementById('asha-css')) return;
    const s = document.createElement('style');
    s.id = 'asha-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function statusLabel(st) {
    const map = {
      REQUESTED: 'Awaiting worker acceptance',
      ACCEPTED: 'Accepted by ASHA worker',
      ON_THE_WAY: 'Worker marked On the way',
      ARRIVED: 'Worker marked Arrived',
      COMPLETED: 'Visit completed',
      DECLINED: 'Declined',
      CANCELLED: 'Cancelled',
      UNAVAILABLE: 'No worker available',
    };
    return map[st] || st;
  }

  async function renderAshaDashboard() {
    injectCss();
    const page = document.getElementById('page');
    if (!page) return;
    let data;
    try {
      const r = await fetch('/api/asha/dashboard?workerId=' + encodeURIComponent(activeWorkerId), { cache: 'no-store' });
      data = await r.json();
    } catch {
      page.innerHTML = `<div class="box"><h2>ASHA Worker portal unavailable</h2><button type="button" class="primary" id="asha-retry">Retry</button></div>`;
      const rb = document.getElementById('asha-retry');
      if (rb) rb.onclick = renderAshaDashboard;
      return;
    }

    const w = data.worker || { id: 'asha-1', name: 'Padma Rani', area: 'Guntur (fictional demo)', available: true, assignedPatients: [], languages: [] };
    const reqs = data.requests || [];
    const activeReqs = reqs.filter((r) => ['REQUESTED', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(r.status));
    const completedReqs = reqs.filter((r) => ['COMPLETED', 'DECLINED', 'CANCELLED', 'UNAVAILABLE'].includes(r.status));

    const workerTabs = (data.workers || []).map((wk) =>
      `<button type="button" class="asha-worker-btn ${wk.id === w.id ? 'active' : ''}" data-wk="${esc(wk.id)}">${esc(wk.name)} · ${wk.available ? 'Available' : 'Off duty'}</button>`
    ).join('');

    const reqCard = (r) => {
      const isUrg = r.assistanceType === 'urgent_community';
      const isOwner = r.workerId === w.id;
      const acts = [];
      if (isOwner && r.status === 'REQUESTED') {
        if (w.available) acts.push(`<button type="button" class="em" data-tr="${esc(r.id)}" data-st="ACCEPTED">Accept request</button>`);
        else acts.push(`<button type="button" class="em" disabled title="Turn status to Available first">Unavailable (cannot accept)</button>`);
        acts.push(`<button type="button" class="rd" data-tr="${esc(r.id)}" data-st="DECLINED">Decline & reassign</button>`);
      } else if (isOwner && r.status === 'ACCEPTED') {
        acts.push(`<button type="button" class="em" data-tr="${esc(r.id)}" data-st="ON_THE_WAY">Mark on the way</button>`);
        acts.push(`<button type="button" class="rd" data-tr="${esc(r.id)}" data-st="CANCELLED">Cancel</button>`);
      } else if (isOwner && r.status === 'ON_THE_WAY') {
        acts.push(`<button type="button" class="em" data-tr="${esc(r.id)}" data-st="ARRIVED">Mark arrived</button>`);
      } else if (isOwner && r.status === 'ARRIVED') {
        acts.push(`<button type="button" class="em" data-complete="${esc(r.id)}">Complete visit & log notes</button>`);
      }
      if (isOwner) acts.push(`<a href="tel:+919000000201">Call patient (demo)</a>`);

      return `<div class="asha-req ${isUrg ? 'urgent' : ''}">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;align-items:center">
          <b>${esc(r.patientName)} (${esc(r.patientId)}) · ${esc(String(r.assistanceType).replaceAll('_', ' '))}</b>
          <span class="asha-badge ${esc(r.status)}">${esc(statusLabel(r.status))}</span>
        </div>
        <div><b>Reason:</b> ${esc(r.reason)}</div>
        <small class="muted">ID: ${esc(r.id)} · Worker: ${esc(r.workerName || 'Unassigned')} · ${esc(String(r.createdAt).slice(0, 16).replace('T', ' '))}</small>
        ${r.location?.landmark ? `<small><b>Consented landmark:</b> ${esc(r.location.landmark)}</small>` : ''}
        ${r.observations ? `<small><b>Visit notes:</b> ${esc(r.observations)}${r.suggestClinicianFollowUp ? ' · Clinician follow-up suggested' : ''}</small>` : ''}
        ${acts.length && !['COMPLETED', 'CANCELLED', 'DECLINED', 'UNAVAILABLE'].includes(r.status) ? `<div class="asha-actions">${acts.join('')}</div>` : ''}
      </div>`;
    };

    page.innerHTML = `<div class="asha-wrap">
      <section class="asha-hero">
        <div>
          <small style="font-weight:700;color:#006958">ASHA Community Care Portal · Fictional AP Demo</small>
          <h1>Namaskaram, ${esc(w.name)}!</h1>
          <small class="muted">${esc(w.village)} · ${esc(w.mandal)} · Languages: ${esc((w.languages || []).join(', '))}</small>
        </div>
        <div class="asha-pill-row">
          <button type="button" id="asha-toggle-avail" class="${w.available ? 'primary' : 'soft'}">${w.available ? 'Status: Available' : 'Status: Unavailable'}</button>
        </div>
      </section>

      <div class="asha-pill-row">${workerTabs}</div>

      <section class="asha-stats">
        <div class="asha-stat"><b>${data.stats.pending}</b><small>Pending requests</small></div>
        <div class="asha-stat urgent"><b>${data.stats.urgent}</b><small>Urgent requests</small></div>
        <div class="asha-stat"><b>${data.stats.active}</b><small>Active home visits</small></div>
        <div class="asha-stat"><b>${data.stats.assignedPatients}</b><small>Assigned patients</small></div>
        <div class="asha-stat"><b>${data.stats.completed}</b><small>Completed visits</small></div>
      </section>

      <section class="asha-grid">
        <div class="asha-card">
          <h2>Priority Assistance Queue</h2>
          ${activeReqs.length ? activeReqs.map(reqCard).join('') : '<p class="muted">No pending or active community requests right now.</p>'}
          <h2 style="margin-top:20px">Visit History</h2>
          ${completedReqs.length ? completedReqs.slice(0, 8).map(reqCard).join('') : '<p class="muted">Completed visits will appear here.</p>'}
        </div>
        <aside class="asha-card">
          <h2>Assigned Patients</h2>
          <p class="muted" style="font-size:13px;margin-bottom:10px">Limited authorized view only — full medical records are not shown to community workers by default.</p>
          ${(w.assignedPatients || []).map((pid) => `<div class="asha-req" style="margin-bottom:8px"><b>${esc(pid)}</b><small>${pid === 'AM-2048' ? 'Lakshmi Devi · Brodipet' : pid === 'AM-2050' ? 'Ramesh Babu · Tenali' : 'Sita Kumari'}</small></div>`).join('') || '<p class="muted">No assigned patients.</p>'}
          <div style="margin-top:14px;padding:12px;border-radius:14px;background:#fff4df;font-size:13px;color:#6e4300">
            <b>Demo notice:</b> Local fictional portal only. Never claims real government ASHA dispatch. For life-threatening emergencies always call <b>112</b> or <b>108</b>.
          </div>
        </aside>
      </section>
    </div>`;

    page.querySelectorAll('[data-wk]').forEach((b) => {
      b.onclick = () => {
        activeWorkerId = b.dataset.wk;
        localStorage.mitraAshaWorkerId = activeWorkerId;
        renderAshaDashboard();
      };
    });
    const availBtn = document.getElementById('asha-toggle-avail');
    if (availBtn) availBtn.onclick = async () => {
      await fetch('/api/asha/workers/' + encodeURIComponent(w.id) + '/availability', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available: !w.available }),
      });
      renderAshaDashboard();
    };
    page.querySelectorAll('[data-tr]').forEach((b) => {
      b.onclick = async () => {
        b.disabled = true;
        const st = b.dataset.st;
        await fetch('/api/asha/requests/' + encodeURIComponent(b.dataset.tr) + '/status', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: st, workerId: w.id, autoReassign: st === 'DECLINED' }),
        });
        renderAshaDashboard();
      };
    });
    page.querySelectorAll('[data-complete]').forEach((b) => {
      b.onclick = async () => {
        const obs = prompt('Visit observations (non-diagnostic notes):', 'Visited patient and checked comfort.') || '';
        const fu = confirm('Suggest clinician follow-up for this patient?');
        await fetch('/api/asha/requests/' + encodeURIComponent(b.dataset.complete) + '/status', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'COMPLETED', workerId: w.id, observations: obs, suggestClinicianFollowUp: fu }),
        });
        renderAshaDashboard();
      };
    });
  }

  async function renderPatientAshaTracker() {
    injectCss();
    const role = (location.hash.slice(1) || 'patient');
    if (role !== 'patient') {
      document.getElementById('asha-tracker-root')?.remove();
      return;
    }
    const pid = window.mitraActivePatientId || 'AM-2048';
    let data;
    try {
      const r = await fetch('/api/asha/patient/' + encodeURIComponent(pid), { cache: 'no-store' });
      data = await r.json();
    } catch { return; }
    const active = (data.requests || []).find((x) => ['REQUESTED', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'UNAVAILABLE'].includes(x.status));
    if (!active) {
      document.getElementById('asha-tracker-root')?.remove();
      return;
    }
    let root = document.getElementById('asha-tracker-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'asha-tracker-root';
      const main = document.getElementById('page');
      if (main && main.parentNode) main.parentNode.insertBefore(root, main.nextSibling);
    }
    root.innerHTML = `<div class="asha-tracker">
      <div>
        <span class="asha-badge ${esc(active.status)}">${esc(statusLabel(active.status))}</span>
        <b style="margin-left:8px">ASHA Request: ${esc(active.reason)}</b>
        <div style="font-size:13px;color:#556863;margin-top:4px">ID: ${esc(active.id)} · Worker: ${esc(active.workerName || 'Pending / unavailable')} · Demo community request only</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${['REQUESTED', 'ACCEPTED', 'ON_THE_WAY'].includes(active.status) ? `<button type="button" class="soft" id="asha-cancel-pt">Cancel request</button>` : ''}
        <a href="#asha" class="soft" style="text-decoration:none;display:inline-flex;align-items:center">Open ASHA Portal</a>
      </div>
    </div>`;
    const cb = document.getElementById('asha-cancel-pt');
    if (cb) cb.onclick = async () => {
      await fetch('/api/asha/requests/' + encodeURIComponent(active.id) + '/status', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED', actor: 'patient', note: 'Cancelled by patient from dashboard.' }),
      });
      renderPatientAshaTracker();
    };
  }

  function openAshaRequestModal(defaultType = 'urgent_community') {
    injectCss();
    const pid = window.mitraActivePatientId || 'AM-2048';
    show(
      T('Request ASHA assistance', 'ఆశా కార్యకర్త సహాయం', 'आशा कार्यकर्ता की सहायता'),
      `<p style="margin-top:0"><b>Demo community request:</b> For serious emergencies always call <b>112</b> or <b>108</b> immediately — do not wait for ASHA.</p>
      <div class="form-stack">
        <div class="form-field"><label>Assistance type</label>
          <select id="asha-type">
            <option value="urgent_community" ${defaultType === 'urgent_community' ? 'selected' : ''}>Urgent community assistance</option>
            <option value="routine_home_visit" ${defaultType === 'routine_home_visit' ? 'selected' : ''}>Routine home visit</option>
            <option value="medicine_assistance">Medicine assistance</option>
            <option value="followup_assistance">Follow-up assistance</option>
            <option value="elderly_support">Elderly support</option>
          </select>
        </div>
        <div class="form-field"><label>What help do you need?</label>
          <input id="asha-reason" placeholder="e.g., Need help at home with fever check">
        </div>
        <div class="form-field"><label>Optional landmark / address (if no GPS)</label>
          <input id="asha-landmark" placeholder="e.g., Near Hanuman temple, Brodipet">
        </div>
        <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="asha-gps" style="width:auto"> Share current location (optional, with permission)</label>
      </div>
      <div class="wrap">
        <button type="button" class="primary" id="asha-submit" style="background:#006958">Confirm & send request</button>
        <button type="button" class="soft" data-act="close">Cancel</button>
      </div>
      <p id="asha-modal-msg" role="status" class="muted"></p>`
    );
    document.getElementById('asha-submit').onclick = async () => {
      const btn = document.getElementById('asha-submit');
      const reason = document.getElementById('asha-reason').value.trim();
      const landmark = document.getElementById('asha-landmark').value.trim();
      const wantGps = document.getElementById('asha-gps').checked;
      const msg = document.getElementById('asha-modal-msg');
      if (!reason) { msg.textContent = 'Please tell us briefly what help you need.'; return; }
      btn.disabled = true;
      let lat = null, lng = null;
      if (wantGps && navigator.geolocation) {
        try {
          const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 4000 }));
          lat = pos.coords.latitude; lng = pos.coords.longitude;
        } catch {
          msg.textContent = 'Location permission denied — continuing with landmark only.';
        }
      }
      const res = await fetch('/api/asha/requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: pid,
          reason,
          assistanceType: document.getElementById('asha-type').value,
          landmark,
          locationConsent: Boolean(landmark || lat !== null),
          lat, lng,
        }),
      });
      const out = await res.json();
      if (out.ok) {
        msg.textContent = out.request.status === 'UNAVAILABLE'
          ? 'No ASHA worker is currently available. Please call 112/108 or a trusted helper.'
          : `Request ${out.request.id} sent to ${out.request.workerName} (awaiting acceptance).`;
        renderPatientAshaTracker();
        setTimeout(() => closePanel(), 1400);
      } else {
        msg.textContent = out.error || 'Could not send request.';
        btn.disabled = false;
      }
    };
  }

  async function openNearbyHelpersModal() {
    injectCss();
    const pid = window.mitraActivePatientId || 'AM-2048';
    let helpers = [];
    try {
      const r = await fetch('/api/asha/patient/' + encodeURIComponent(pid), { cache: 'no-store' });
      helpers = (await r.json()).nearbyHelpers || [];
    } catch {}
    show(
      T('Trusted nearby helpers', 'దగ్గరి సహాయకులు', 'पास के मददगार'),
      `<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
        ${helpers.map((h) => `<div class="asha-req" style="margin:0;flex-direction:row;justify-content:space-between;align-items:center"><div><b>${esc(h.name)}</b> · ${esc(h.relationship)}<br><small>${esc(h.phone)} · ${h.consented ? 'Consented' : 'No consent'}</small></div><a class="soft" style="text-decoration:none" href="tel:${esc(h.phone)}">Call</a></div>`).join('') || '<p class="muted">No nearby helpers saved yet.</p>'}
      </div>
      <div class="form-stack">
        <input id="nh-name" placeholder="Name (e.g., Neighbour Lakshmi)">
        <input id="nh-rel" placeholder="Relationship (Neighbour, Brother, Friend)">
        <input id="nh-phone" type="tel" placeholder="Phone number">
        <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="nh-consent" checked style="width:auto"> Contact consented to be called</label>
      </div>
      <div class="wrap">
        <button type="button" class="primary" id="nh-add">Add helper</button>
        <button type="button" class="soft" data-act="close">Done</button>
      </div>`
    );
    document.getElementById('nh-add').onclick = async () => {
      const name = document.getElementById('nh-name').value.trim();
      const phone = document.getElementById('nh-phone').value.trim();
      if (!name || phone.length < 10) return;
      const next = [...helpers, { name, relationship: document.getElementById('nh-rel').value.trim() || 'Trusted helper', phone, consented: document.getElementById('nh-consent').checked }];
      await fetch('/api/asha/nearby/' + encodeURIComponent(pid), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ helpers: next }),
      });
      openNearbyHelpersModal();
    };
  }

  window.renderAshaDashboard = renderAshaDashboard;
  window.renderPatientAshaTracker = renderPatientAshaTracker;
  window.openAshaRequestModal = openAshaRequestModal;
  window.openNearbyHelpersModal = openNearbyHelpersModal;

  window.addEventListener('hashchange', renderPatientAshaTracker);
  window.addEventListener('DOMContentLoaded', () => setTimeout(renderPatientAshaTracker, 350));
})();
