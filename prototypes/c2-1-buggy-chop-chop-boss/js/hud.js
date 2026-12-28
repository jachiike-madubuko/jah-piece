/**
 * HUD + debug panel + DualSense prompts / pad test overlay for C2-1.
 */

import { SWAP, HINTS } from './chopChopSpec.js';
import { getDebugDump, getActiveCrew } from './chopChopLogic.js';
import { DS_GLYPH, DS_BUTTON } from './padInput.js';

function g(action, state, fallback) {
  const p = state.prompts?.[action];
  if (!p) return fallback;
  return state.promptDevice === 'gamepad' ? p.glyph : p.glyph;
}

export function createHud(root) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand-block">
        <div class="brand">C2-1 · Buggy Chop-Chop</div>
        <div class="subtitle">Cut immunity + DualSense Action-Brawler controls</div>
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
    <div class="controller-toast" id="controller-toast" hidden></div>
    <div class="offscreen-layer" id="offscreen-layer"></div>

    <div class="hud-bottom">
      <div class="crew-panel" id="crew-panel"></div>
      <div class="controls-panel" id="controls-panel"></div>
      <div class="log-panel" id="log-panel"></div>
    </div>

    <div class="debug-panel" id="debug-panel">
      <div class="debug-head">
        <strong>BuggyChopChopRuntime</strong>
        <span class="muted" id="device-badge">keyboard</span>
      </div>
      <pre id="debug-dump"></pre>
      <div class="debug-actions">
        <button type="button" data-action="tagIn">Tag-in (R1)</button>
        <button type="button" data-action="bind">Bind (L1)</button>
        <button type="button" data-action="attack">□ Light</button>
        <button type="button" data-action="heavy">△ Heavy</button>
        <button type="button" data-action="phase2">Phase 2 (D↑)</button>
        <button type="button" data-action="buggyBall">Ball (D→)</button>
        <button type="button" data-action="roundTrip">OW↔TB (Create)</button>
        <button type="button" data-action="retry">Retry (Pad)</button>
        <button type="button" data-action="togglePadDebug">Pad Test Overlay</button>
      </div>
      <div id="rt-status" class="rt-status"></div>
      <div class="pad-test" id="pad-test" hidden></div>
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
    toast: root.querySelector('#controller-toast'),
    offscreen: root.querySelector('#offscreen-layer'),
    crewPanel: root.querySelector('#crew-panel'),
    controlsPanel: root.querySelector('#controls-panel'),
    logPanel: root.querySelector('#log-panel'),
    debugPanel: root.querySelector('#debug-panel'),
    debugDump: root.querySelector('#debug-dump'),
    deviceBadge: root.querySelector('#device-badge'),
    rtStatus: root.querySelector('#rt-status'),
    padTest: root.querySelector('#pad-test'),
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

  function renderControls(state) {
    const gp = state.promptDevice === 'gamepad';
    const row = (label, action, kb) => {
      const p = g(action, state, kb);
      return `<div><span class="prompt ${gp ? 'ps' : 'kb'}">${p}</span> ${label}</div>`;
    };
    els.controlsPanel.innerHTML = `
      ${row('Move', 'tagIn', 'WASD')} <!-- move has no action glyph; override -->
      <div><span class="prompt ${gp ? 'ps' : 'kb'}">${gp ? 'L-Stick' : 'WASD'}</span> Move ·
        <span class="prompt ${gp ? 'ps' : 'kb'}">${gp ? 'R-Stick' : 'Mouse'}</span> Camera</div>
      ${row('Light attack', 'lightAttack', 'J')}
      ${row('Heavy attack', 'heavyAttack', 'H')}
      ${row('Dodge', 'dodge', 'Shift')}
      ${row('Jump', 'jump', 'Space')}
      ${row(`Tag-in swap (${SWAP.globalCooldownSeconds}s)`, 'tagIn', 'K')}
      ${row('Nami Bind', 'bind', 'N')}
      ${row('Lock / Free Aim', 'lock', 'R')}
      ${row('Debug panel', 'pauseDebug', 'Esc')}
      <div class="muted">${HINTS.bluntPrompt} · ${HINTS.cutImmune}</div>
    `;
  }

  function renderPadTest(state) {
    if (!state.padDebugOverlay) {
      els.padTest.hidden = true;
      return;
    }
    els.padTest.hidden = false;
    const live = state.padLive?.lastSample;
    if (!live) {
      els.padTest.textContent = 'No pad sample';
      return;
    }
    const pressed = [];
    for (let i = 0; i < 18; i += 1) {
      if (live.rawButtons?.[i]) {
        pressed.push(DS_GLYPH[i]?.glyph || String(i));
      }
    }
    const ax = live.rawAxes || [0, 0, 0, 0];
    els.padTest.innerHTML = `
      <div class="pad-test-title">Controller test · ${live.padId || '—'}</div>
      <div>mapping: ${live.mapping || '?'} · pressed: ${pressed.join(' ') || '(none)'}</div>
      <div>L-stick raw: ${ax[0].toFixed(2)}, ${ax[1].toFixed(2)} → ${live.move.x.toFixed(2)}, ${live.move.y.toFixed(2)}</div>
      <div>R-stick raw: ${ax[2].toFixed(2)}, ${ax[3].toFixed(2)} → ${live.look.x.toFixed(2)}, ${live.look.y.toFixed(2)}</div>
      <div>deadzone ${state.padLive?.stickDeadzone ?? '—'} · trigger ≥ ${state.padLive?.triggerThreshold ?? '—'}</div>
    `;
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
    if (chop.bindRemainingSec > 0) meta.push(`Bind ${chop.bindRemainingSec.toFixed(1)}s`);
    else if (chop.bindCooldownRemainingSec > 0) {
      meta.push(`Bind CD ${chop.bindCooldownRemainingSec.toFixed(1)}s`);
    }
    if (chop.buggyBall.phase !== 'idle') meta.push(`Buggy Ball: ${chop.buggyBall.phase}`);
    meta.push(`Flee: blocked`);
    meta.push(state.lockOn ? 'Lock ON' : 'Free Aim');
    els.bossMeta.textContent = meta.join(' · ');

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

    const fb = state.lastHitFeedback;
    if (fb && fb.immune && state.timeSec - fb.at < 1.6) {
      els.cutHint.hidden = false;
      els.cutHint.textContent = HINTS.cutImmune;
      els.cutHint.classList.add('flash');
    } else {
      els.cutHint.hidden = true;
      els.cutHint.classList.remove('flash');
    }

    if (state.controllerToast) {
      els.toast.hidden = false;
      els.toast.textContent = state.controllerToast.msg;
      els.toast.className = `controller-toast ${state.controllerToast.kind}`;
    } else {
      els.toast.hidden = true;
    }

    const active = getActiveCrew(state);
    els.crewPanel.innerHTML =
      ['jahffy', 'zoro']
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

    renderControls(state);

    els.logPanel.innerHTML = state.log
      .slice(0, 8)
      .map((l) => `<div>${l.msg}</div>`)
      .join('');

    els.debugPanel.style.display = state.debugPanelOpen === false ? 'none' : '';
    els.deviceBadge.textContent = state.promptDevice || 'keyboard';
    els.debugDump.textContent = JSON.stringify(getDebugDump(state), null, 2);

    if (state.lastRoundTrip) {
      els.rtStatus.textContent = state.lastRoundTrip.equal
        ? '✓ Round-trip deep-equal — zero field drift'
        : '✗ Round-trip DRIFT';
      els.rtStatus.className = `rt-status ${state.lastRoundTrip.equal ? 'ok' : 'bad'}`;
    }

    renderPadTest(state);

    if (state.victory || state.defeat) {
      els.endBanner.hidden = false;
      els.endBanner.textContent = state.victory
        ? 'Victory — Buggy down. Enter / Touchpad to reset.'
        : 'Defeat — Touchpad / Enter to reset.';
    } else {
      els.endBanner.hidden = true;
    }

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
      let el = existing.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'offscreen-marker';
        el.dataset.part = p.id;
        el.textContent = p.label;
        layer.appendChild(el);
      }
      el.classList.toggle('bound', p.state === 'bound');
      const ax = p.position[0];
      const az = p.position[2];
      const ang = Math.atan2(ax, az);
      const edge = 0.46;
      el.style.left = `${(0.5 + Math.sin(ang) * edge) * 100}%`;
      el.style.top = `${(0.5 - Math.cos(ang) * edge * 0.7) * 100}%`;
      const nearCore =
        Math.hypot(ax - chop.corePosition.x, az - chop.corePosition.z) < 6;
      el.style.opacity = nearCore ? '0.15' : '0.95';
    }
  }

  // silence unused import lint in some tooling
  void DS_BUTTON;

  return { render, bindActions, els };
}
