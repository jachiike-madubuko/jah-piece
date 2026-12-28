/**
 * HUD + debug panel for C2-1 Buggy Chop-Chop proto.
 */

import { SWAP, HINTS } from './chopChopSpec.js';
import { getDebugDump, getActiveCrew } from './chopChopLogic.js';

export function createHud(root) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand-block">
        <div class="brand">C2-1 · Buggy Chop-Chop</div>
        <div class="subtitle">Cut immunity + parts readability proto</div>
      </div>
      <div class="boss-panel" id="boss-panel">
        <div class="boss-name">Buggy the Clown <span class="phase" id="phase-label">Phase 1</span></div>
        <div class="bar-row">
          <span class="bar-label">Core HP</span>
          <div class="bar"><div class="bar-fill core" id="core-hp-fill"></div></div>
          <span class="bar-val" id="core-hp-val">—</span>
        </div>
        <div class="meta-row" id="boss-meta"></div>
        <div class="parts-row" id="parts-row"></div>
      </div>
    </div>

    <div class="hud-hint" id="cut-hint" hidden></div>
    <div class="offscreen-layer" id="offscreen-layer"></div>

    <div class="hud-bottom">
      <div class="crew-panel" id="crew-panel"></div>
      <div class="controls-panel">
        <div><kbd>WASD</kbd> move · <kbd>J</kbd> attack · <kbd>Space</kbd> jump</div>
        <div><kbd>K</kbd> / R1 tag-in swap (${SWAP.globalCooldownSeconds}s) · <kbd>N</kbd> Nami Bind</div>
        <div class="muted">${HINTS.bluntPrompt} · ${HINTS.cutImmune}</div>
      </div>
      <div class="log-panel" id="log-panel"></div>
    </div>

    <div class="debug-panel" id="debug-panel">
      <div class="debug-head">
        <strong>BuggyChopChopRuntime</strong>
        <span class="muted">live dump</span>
      </div>
      <pre id="debug-dump"></pre>
      <div class="debug-actions">
        <button type="button" id="btn-tag-in" data-action="tagIn">Tag-in (K/R1)</button>
        <button type="button" id="btn-bind" data-action="bind">Nami Bind (N)</button>
        <button type="button" id="btn-attack" data-action="attack">Attack (J)</button>
        <button type="button" id="btn-phase2" data-action="phase2">Force Phase 2</button>
        <button type="button" id="btn-ball" data-action="buggyBall">Arm Buggy Ball</button>
        <button type="button" id="btn-rt" data-action="roundTrip">Fake OW↔TB round-trip</button>
        <button type="button" id="btn-retry" data-action="retry">Retry</button>
      </div>
      <div id="rt-status" class="rt-status"></div>
    </div>

    <div class="end-banner" id="end-banner" hidden></div>
  `;

  const els = {
    phaseLabel: root.querySelector('#phase-label'),
    coreHpFill: root.querySelector('#core-hp-fill'),
    coreHpVal: root.querySelector('#core-hp-val'),
    bossMeta: root.querySelector('#boss-meta'),
    partsRow: root.querySelector('#parts-row'),
    cutHint: root.querySelector('#cut-hint'),
    offscreen: root.querySelector('#offscreen-layer'),
    crewPanel: root.querySelector('#crew-panel'),
    logPanel: root.querySelector('#log-panel'),
    debugDump: root.querySelector('#debug-dump'),
    rtStatus: root.querySelector('#rt-status'),
    endBanner: root.querySelector('#end-banner'),
  };

  function bindActions(handlers) {
    root.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const a = btn.getAttribute('data-action');
        if (handlers[a]) handlers[a]();
      });
    });
  }

  function render(state) {
    const chop = state.chop;
    const ratio = chop.coreHp / chop.coreMaxHp;
    els.coreHpFill.style.width = `${Math.max(0, ratio * 100)}%`;
    els.coreHpVal.textContent = `${Math.ceil(chop.coreHp)}/${chop.coreMaxHp}`;
    els.phaseLabel.textContent = `Phase ${chop.phaseIndex}${chop.splitActive ? ' · SPLIT' : ''}`;

    const meta = [];
    if (chop.splitActive) {
      meta.push(
        `Reassembly ${chop.reassemblyRemainingSec.toFixed(1)}s` +
          (chop.bindRemainingSec > 0 ? ' (paused)' : ''),
      );
    }
    if (chop.bindRemainingSec > 0) {
      meta.push(`Bind ${chop.bindRemainingSec.toFixed(1)}s`);
    } else if (chop.bindCooldownRemainingSec > 0) {
      meta.push(`Bind CD ${chop.bindCooldownRemainingSec.toFixed(1)}s`);
    }
    if (chop.buggyBall.phase !== 'idle') {
      meta.push(`Buggy Ball: ${chop.buggyBall.phase}`);
    }
    meta.push(`Flee: ${chop.allowFlee === false ? 'blocked' : 'allowed'}`);
    els.bossMeta.textContent = meta.join(' · ');

    // Part HP pips row
    els.partsRow.innerHTML = chop.parts
      .map((p) => {
        const pct = Math.round((p.hp / p.maxHp) * 100);
        const cls =
          p.state === 'bound'
            ? 'bound'
            : p.state === 'detached'
              ? 'detached'
              : p.state === 'disabled_temp'
                ? 'disabled'
                : 'attached';
        return `<div class="part-chip ${cls}" title="${p.id}">
          <span class="part-name">${p.label}</span>
          <span class="part-state">${p.state}</span>
          <div class="mini-bar"><div style="width:${p.state === 'attached' ? 100 : pct}%"></div></div>
        </div>`;
      })
      .join('');

    // Cut hint
    const fb = state.lastHitFeedback;
    if (fb && fb.immune && state.timeSec - fb.at < 1.6) {
      els.cutHint.hidden = false;
      els.cutHint.textContent = HINTS.cutImmune;
      els.cutHint.classList.add('flash');
    } else {
      els.cutHint.hidden = true;
      els.cutHint.classList.remove('flash');
    }

    // Crew panel
    const active = getActiveCrew(state);
    els.crewPanel.innerHTML = ['jahffy', 'zoro']
      .map((id) => {
        const c = state.crew[id];
        const on = state.activeCrewId === id;
        return `<div class="crew-card ${on ? 'active' : ''}">
          <div class="crew-name" style="color:${c.color}">${c.name}${on ? ' ●' : ''}</div>
          <div class="crew-style">${c.style} · ${c.damageType}</div>
          <div class="bar"><div class="bar-fill" style="width:${(c.hp / c.maxHp) * 100}%;background:${c.color}"></div></div>
        </div>`;
      })
      .join('') +
      `<div class="swap-cd">Swap CD: ${state.swapCooldownRemaining.toFixed(2)}s · Active: ${active.name}</div>`;

    // Log
    els.logPanel.innerHTML = state.log
      .slice(0, 8)
      .map((l) => `<div>${l.msg}</div>`)
      .join('');

    // Debug dump
    els.debugDump.textContent = JSON.stringify(getDebugDump(state), null, 2);

    if (state.lastRoundTrip) {
      els.rtStatus.textContent = state.lastRoundTrip.equal
        ? '✓ Round-trip deep-equal — zero field drift'
        : '✗ Round-trip DRIFT';
      els.rtStatus.className = `rt-status ${state.lastRoundTrip.equal ? 'ok' : 'bad'}`;
    }

    // End banner
    if (state.victory || state.defeat) {
      els.endBanner.hidden = false;
      els.endBanner.textContent = state.victory
        ? 'Victory — Buggy down. Enter / Retry to reset.'
        : 'Defeat — Retry to reset.';
    } else {
      els.endBanner.hidden = true;
    }

    // Offscreen DOM indicators (supplement 3D arrows)
    updateOffscreen(state);
  }

  function updateOffscreen(state) {
    const chop = state.chop;
    const layer = els.offscreen;
    const existing = new Map(
      [...layer.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el]),
    );
    for (const p of chop.parts) {
      if (p.state !== 'detached' && p.state !== 'bound') {
        existing.get(p.id)?.remove();
        continue;
      }
      // Approximate: if far from origin on XZ relative to view, show edge marker.
      // Game.js / arena also draw 3D cones; this is a HUD backup for readability.
      let el = existing.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'offscreen-marker';
        el.dataset.part = p.id;
        el.textContent = p.label;
        layer.appendChild(el);
      }
      el.classList.toggle('bound', p.state === 'bound');
      // Place roughly by world XZ mapped to screen edges
      const ax = p.position[0];
      const az = p.position[2];
      const ang = Math.atan2(ax, az);
      const edge = 0.46;
      const nx = 0.5 + Math.sin(ang) * edge;
      const ny = 0.5 - Math.cos(ang) * edge * 0.7;
      el.style.left = `${nx * 100}%`;
      el.style.top = `${ny * 100}%`;
      // Hide when likely on-screen near core cluster (simple heuristic)
      const nearCore =
        Math.hypot(ax - chop.corePosition.x, az - chop.corePosition.z) < 6;
      el.style.opacity = nearCore ? '0.15' : '0.95';
    }
  }

  return { render, bindActions, els };
}
