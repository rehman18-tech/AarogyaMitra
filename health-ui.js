// Fictional demo patient profile switcher, "What Mitra remembers" medical timeline,
// clinician AI summary review/edit, and proactive follow-up demo clock trigger.
(function () {
  window.mitraActivePatientId = localStorage.mitraDemoPatientId || 'AM-2048';
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const tag = (cls, txt) => `<span class="hm-tag ${cls}">${esc(txt)}</span>`;

  let inFlight = false;
  async function fetchJsonTimed(url, ms = 5000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  async function renderHealthPanel() {
    const role = (location.hash.slice(1) || 'patient');
    if (role !== 'patient' && role !== 'doctor') {
      document.getElementById('hm-root')?.remove();
      return;
    }
    if (inFlight) return;
    inFlight = true;
    let root = document.getElementById('hm-root');
    if (!root) {
      root = document.createElement('section');
      root.id = 'hm-root';
      root.className = 'hm-wrap';
      const foot = document.getElementById('foot');
      if (foot && foot.parentNode) foot.parentNode.insertBefore(root, foot);
      else document.body.appendChild(root);
    }

    let listRes, memRes;
    try {
      [listRes, memRes] = await Promise.all([
        fetchJsonTimed('/api/memory', 5000),
        fetchJsonTimed('/api/memory/' + encodeURIComponent(window.mitraActivePatientId), 5000),
      ]);
    } catch {
      root.innerHTML = `<div class="hm-card"><div class="hm-top"><div><h2 style="font-size:20px;margin:0">Medical history temporarily unavailable</h2><small class="muted">The main AarogyaMitra app continues to work normally.</small></div><button type="button" class="hm-pat-btn" id="hm-retry-btn">Retry</button></div></div>`;
      const rb = document.getElementById('hm-retry-btn');
      if (rb) rb.onclick = () => renderHealthPanel();
      inFlight = false;
      return;
    } finally {
      inFlight = false;
    }
    const nowRole = (location.hash.slice(1) || 'patient');
    if (nowRole !== 'patient' && nowRole !== 'doctor') {
      document.getElementById('hm-root')?.remove();
      return;
    }
    if (!listRes?.patients || !memRes?.profile) return;

    const p = memRes.profile;
    const dueFu = (memRes.followUps || []).find(f => f.status === 'Due' || f.status === 'Overdue');
    const summary = (memRes.aiSummaries || [])[0];

    const switcherHtml = listRes.patients.map(pt =>
      `<button type="button" class="hm-pat-btn ${pt.id === p.patientId ? 'active' : ''}" data-switch-pid="${esc(pt.id)}">${esc(pt.name)} · ${esc(pt.id)} (${pt.age}y)</button>`
    ).join('');

    const dueBanner = dueFu
      ? `<div class="hm-due-banner">
          <div><b>Follow-up due:</b> ${esc(p.name.split(' ')[0])} Garu, your doctor requested a follow-up (${esc(dueFu.reason)}). How are you feeling today?</div>
          <button type="button" class="primary" id="hm-reply-voice" style="min-height:42px;padding:8px 16px">Reply by voice</button>
        </div>`
      : '';

    const algText = memRes.allergies?.length
      ? memRes.allergies.map(a => `${a.substance} (${a.reaction})`).join(', ')
      : 'No records available (do not assume no allergies)';

    const condHtml = memRes.conditions?.length
      ? memRes.conditions.map(c => `<div>${esc(c.name)} <small>${esc(c.author)} · ${esc(c.source)}</small></div>`).join('')
      : '<div class="muted">No previous conditions on file.</div>';

    const conHtml = memRes.consultations?.length
      ? memRes.consultations.map(c => `<div><b>${esc(c.date)}</b> · ${esc(c.reason)}<small>${esc(c.doctor)} — ${esc(c.notes)}</small></div>`).join('')
      : '<div class="muted">No previous consultations.</div>';

    const rxHtml = memRes.prescriptions?.length
      ? memRes.prescriptions.map(r => `<div><b>${esc(r.medicine)}</b> (${esc(r.status)})<small>${esc(r.dose)} · ${esc(r.timing)}</small></div>`).join('')
      : '<div class="muted">No prescriptions on file.</div>';

    const symHtml = memRes.symptoms?.length
      ? memRes.symptoms.slice(0, 3).map(s => `<div><b>${esc(s.symptom)}</b> ${s.severity ? '(' + esc(s.severity) + ')' : ''}<small>${esc(s.onset || '')} · ${esc(String(s.timestamp).slice(0, 10))}</small></div>`).join('')
      : '<div class="muted">No patient-reported symptoms recorded.</div>';

    const sumEditBtn = role === 'doctor'
      ? `<button type="button" class="hm-pat-btn" id="hm-edit-sum" style="margin-top:8px;min-height:36px;font-size:12px">Review / edit summary</button>`
      : '';

    root.innerHTML = `
      <div class="hm-card" id="hm-timeline">
        <div class="hm-top">
          <div>
            <h2 style="font-size:24px;margin:0">What Mitra remembers · ${esc(p.name)}</h2>
            <small class="muted">Active ID: <b>${esc(p.patientId)}</b> · Fictional demo records</small>
          </div>
        </div>
        ${dueBanner}
        <div class="hm-grid">
          <div class="hm-item">${tag('verified', 'Clinician verified')}<b>Conditions & Allergies</b>${condHtml}<div style="margin-top:6px"><b>Allergies:</b> ${esc(algText)}</div></div>
          <div class="hm-item">${tag('verified', 'Clinician verified')}<b>Consultations</b>${conHtml}</div>
          <div class="hm-item">${tag('verified', 'Clinician verified')}<b>Prescriptions</b>${rxHtml}</div>
          <div class="hm-item">${tag('reported', 'Patient reported')}<b>Reported symptoms</b>${symHtml}</div>
          <div class="hm-item">${tag(summary?.verificationStatus === 'clinician_reviewed' ? 'verified' : 'ai', summary?.verificationStatus === 'clinician_reviewed' ? 'Clinician reviewed' : 'AI summary awaiting review')}<b>Consultation summary</b><div>${esc(summary?.text || 'No summary generated yet.')}</div>${sumEditBtn}</div>
        </div>
      </div>
      <details class="demo-controls">
        <summary>⚙ Demo Controls (Patient switching, Demo clock & Voice diagnostics)</summary>
        <div class="dc-body">
          <div class="hm-pills">${switcherHtml}</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
            <button type="button" class="hm-pat-btn" id="hm-adv-clock">Demo clock: Advance +3 days</button>
            <a href="/voice-check.html" class="hm-pat-btn" style="text-decoration:none;display:inline-flex;align-items:center">Voice check</a>
            <a href="/telugu.html" class="hm-pat-btn" style="text-decoration:none;display:inline-flex;align-items:center">Telugu recordings</a>
          </div>
        </div>
      </details>`;

    root.querySelectorAll('[data-switch-pid]').forEach(btn => {
      btn.onclick = () => {
        const nextId = btn.dataset.switchPid;
        if (nextId === window.mitraActivePatientId) return;
        // Close any active Gemini Live session immediately when switching patients!
        window.closeMitraLivePopup?.();
        window.mitraActivePatientId = nextId;
        localStorage.mitraDemoPatientId = nextId;
        try { if (typeof render === 'function') render(); } catch {}
        renderHealthPanel();
      };
    });

    const advBtn = document.getElementById('hm-adv-clock');
    if (advBtn) advBtn.onclick = async () => {
      await fetch('/api/memory/' + encodeURIComponent(window.mitraActivePatientId) + '/advance-demo', { method: 'POST' });
      renderHealthPanel();
    };

    const replyBtn = document.getElementById('hm-reply-voice');
    if (replyBtn) replyBtn.onclick = () => window.openMitraLivePopup?.();

    const editBtn = document.getElementById('hm-edit-sum');
    if (editBtn) editBtn.onclick = async () => {
      const next = prompt('Clinician review of AI summary (original saved in audit history):', summary?.text || '');
      if (next && next.trim()) {
        await fetch('/api/memory/' + encodeURIComponent(window.mitraActivePatientId) + '/summary', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ summaryId: summary?.id, text: next.trim(), author: 'Dr. Ananya Rao' }),
        });
        renderHealthPanel();
      }
    };
  }

  window.addEventListener('hashchange', renderHealthPanel);
  window.addEventListener('DOMContentLoaded', () => setTimeout(renderHealthPanel, 250));
  window.renderHealthMemoryPanel = renderHealthPanel;
})();
