/**
 * HUD + debug panel for C2-1 Kuro Shakushi proto.
 * Offscreen markers use arena.edgePinCss (projected pins, not angle heuristics).
 */

import { SWAP, HINTS, KURO } from './kuroSpec.js';
import { getDebugDump, getActiveCrew, usoppAssistInterval } from './kuroLogic.js';

export function createHud(root, { getArena } = {}) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand-block">
        <div class="brand">C2-1 · Kuro Shakushi</div>
        <div class="subtitle">enc-sv-kuro-boss · Syrup Village</div>
        <div class="objective" id="objective">Defeat Captain Kuro</div>
      </div>
      <div class="boss-panel" id="boss-panel">
        <div class="boss-name">Captain Kuro <span class="phase" id="phase-label">Phase 1</span></div>
        <div class="bar-row">
          <span class="bar-label">HP</span>
          <div class="bar"><div class="bar-fill core" id="core-hp-fill"></div></div>
          <span class="bar-val" id="core-hp-val">—</span>
        </div>
        <div class="meta-row" id="boss-meta"></div>
        <div class="parts-row" id="images-row"></div>
      </div>
    </div>

    <div class="hud-hint" id="cut-hint" hidden></div>
    <div class="teach-toast" id="teach-toast" hidden></div>
    <div class="controller-toast" id="controller-toast" hidden></div>
    <div class="offscreen-layer" id="offscreen-layer"></div>

    <div class="hud-bottom">
      <div class="crew-panel" id="crew-panel"></div>
      <div class="controls-panel">
        <div><kbd>WASD</kbd> move · <kbd>J</kbd>/<kbd>□</kbd> light · <kbd>H</kbd>/<kbd>△</kbd> heavy · <kbd>Shift</kbd>/<kbd>○</kbd> dodge</div>
        <div><kbd>K</kbd> / R1 tag-in (${SWAP.globalCooldownSeconds}s) · <kbd>N</kbd>/L1 force Usopp assist · <kbd>Space</kbd>/✕ jump</div>
        <div class="muted">P2: Shakushi ${KURO.shakushiWindupSec}s windup · P3: only real image · T = OW↔TB</div>
      </div>
      <div class="log-panel" id="log-panel"></div>
    </div>

    <div class="debug-panel" id="debug-panel">
      <div class="debug-head">
        <strong>KuroShakushiRuntime</strong>
        <span class="muted">live dump</span>
      </div>
      <pre id="debug-dump"></pre>
      <div class="toggle-row">
        <button type="button" id="btn-plan" data-action="togglePlan">Usopp plan OK</button>
        <button type="button" id="btn-jango" data-action="toggleJango">Skip Jango</button>
        <button type="button" id="btn-nyaban" data-action="toggleNyaban">Skip Nyaban</button>
      </div>
      <div class="debug-actions">
        <button type="button" data-action="tagIn">Tag-in (K/R1)</button>
        <button type="button" data-action="attack">Attack (J)</button>
        <button type="button" data-action="usoppAssist">Usopp Assist (N)</button>
        <button type="button" data-action="phase2">Force Phase 2</button>
        <button type="button" data-action="phase3">Force Phase 3</button>
        <button type="button" data-action="shakushi">Arm Shakushi</button>
        <button type="button" data-action="roundTrip">Fake OW↔TB</button>
        <button type="button" data-action="retry">Retry</button>
      </div>
      <div id="rt-status" class="rt-status"></div>
      <div id="pad-test" class="muted" style="margin-top:6px"></div>
    </div>

    <div class="end-banner" id="end-banner" hidden></div>
  `;

  const els = {
    phaseLabel: root.querySelector('#phase-label'),
    coreHpFill: root.querySelector('#core-hp-fill'),
    coreHpVal: root.querySelector('#core-hp-val'),
    bossMeta: root.querySelector('#boss-meta'),
    imagesRow: root.querySelector('#images-row'),
    cutHint: root.querySelector('#cut-hint'),
    teachToast: root.querySelector('#teach-toast'),
    toast: root.querySelector('#controller-toast'),
    offscreen: root.querySelector('#offscreen-layer'),
    crewPanel: root.querySelector('#crew-panel'),
    logPanel: root.querySelector('#log-panel'),
    debugDump: root.querySelector('#debug-dump'),
    rtStatus: root.querySelector('#rt-status'),
    endBanner: root.querySelector('#end-banner'),
    objective: root.querySelector('#objective'),
    btnPlan: root.querySelector('#btn-plan'),
    btnJango: root.querySelector('#btn-jango'),
    btnNyaban: root.querySelector('#btn-nyaban'),
    padTest: root.querySelector('#pad-test'),
    debugPanel: root.querySelector('#debug-panel'),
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
    const kuro = state.kuro;
    const ratio = kuro.coreHp / kuro.coreMaxHp;
    els.coreHpFill.style.width = `${Math.max(0, ratio * 100)}%`;
    els.coreHpVal.textContent = `${Math.ceil(kuro.coreHp)}/${kuro.coreMaxHp}`;
    const phaseBits = [`Phase ${kuro.phaseIndex}`];
    if (kuro.glovesOff) phaseBits.push('GLOVES OFF');
    if (kuro.dashActive) phaseBits.push('DASH');
    if (kuro.pinned) phaseBits.push('PINNED');
    els.phaseLabel.textContent = phaseBits.join(' · ');

    const meta = [];
    meta.push(`Flee: blocked`);
    meta.push(`Plan: ${state.usoppPlanSuccess ? 'OK' : 'FAILED'}`);
    if (kuro.phaseIndex >= 3) {
      meta.push(`Assist CD ${kuro.usoppAssistCooldownSec.toFixed(1)}s / every ${usoppAssistInterval(state)}s`);
      if (kuro.usoppAssistRemainingSec > 0) {
        meta.push(`Pin ${kuro.usoppAssistRemainingSec.toFixed(1)}s`);
      }
      meta.push(`realImageIndex=${kuro.realImageIndex}`);
    }
    if (kuro.shakushi.phase !== 'idle') {
      meta.push(`Shakushi ${kuro.shakushi.phase} ${kuro.shakushi.chainIndex + 1}/${kuro.shakushi.chainLength}`);
    }
    if (kuro.claw.phase !== 'idle') meta.push(`Claw ${kuro.claw.phase}`);
    els.bossMeta.textContent = meta.join(' · ');

    els.imagesRow.innerHTML = (kuro.images || [])
      .map((img) => {
        const cls = img.isReal ? 'detached' : 'attached';
        return `<div class="part-chip ${cls}">
          <span class="part-name">${img.isReal ? 'REAL' : 'FAKE'} #${img.index}</span>
          <span class="part-state">${img.isReal ? 'hittable' : 'no hitbox'}</span>
        </div>`;
      })
      .join('');

    const fb = state.lastHitFeedback;
    if (fb && fb.immune && state.timeSec - fb.at < 1.4) {
      els.cutHint.hidden = false;
      els.cutHint.textContent = fb.hint || HINTS.fakeImage;
      els.cutHint.classList.add('flash');
    } else {
      els.cutHint.hidden = true;
      els.cutHint.classList.remove('flash');
    }

    if (state.teachToast) {
      els.teachToast.hidden = false;
      els.teachToast.textContent = state.teachToast.msg;
      els.teachToast.className = `teach-toast ${state.teachToast.kind || 'warn'}`;
    } else {
      els.teachToast.hidden = true;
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

    els.logPanel.innerHTML = state.log
      .slice(0, 8)
      .map((l) => `<div>${l.msg}</div>`)
      .join('');

    els.debugDump.textContent = JSON.stringify(getDebugDump(state), null, 2);
    els.debugPanel.style.display = state.debugPanelOpen === false ? 'none' : '';

    if (state.lastRoundTrip) {
      els.rtStatus.textContent = state.lastRoundTrip.equal
        ? `✓ Round-trip deep-equal — realImageIndex preserved (${state.kuro.realImageIndex})`
        : '✗ Round-trip DRIFT';
      els.rtStatus.className = `rt-status ${state.lastRoundTrip.equal ? 'ok' : 'bad'}`;
    }

    els.btnPlan.classList.toggle('active', state.usoppPlanSuccess);
    els.btnPlan.textContent = state.usoppPlanSuccess ? 'Usopp plan OK' : 'Usopp plan FAILED';
    els.btnJango.classList.toggle('active', state.skipJango);
    els.btnNyaban.classList.toggle('active', state.skipNyaban);

    if (state.victory || state.defeat) {
      els.endBanner.hidden = false;
      els.endBanner.textContent = state.victory
        ? 'Victory — Kuro down. Escape after: off. Enter / Retry.'
        : 'Defeat — bossRetryPrompt from phase 1.';
    } else {
      els.endBanner.hidden = true;
    }

    if (state.padLive) {
      els.padTest.textContent = `Pad: ${state.promptDevice} · ${state.padLive.padId || 'none'}`;
    }

    updateOffscreen(state);
  }

  function updateOffscreen(state) {
    const arena = getArena?.();
    const layer = els.offscreen;
    const existing = new Map(
      [...layer.querySelectorAll('[data-pin]')].map((el) => [el.dataset.pin, el]),
    );
    const pins = [];
    if (state.kuro.glovesOff) {
      for (const img of state.kuro.images || []) {
        pins.push({
          id: `img-${img.index}`,
          label: img.isReal ? 'REAL' : `FAKE ${img.index}`,
          x: img.position.x,
          y: 1.5,
          z: img.position.z,
          cls: img.isReal ? '' : 'bound',
        });
      }
    }
    const keep = new Set();
    for (const pin of pins) {
      keep.add(pin.id);
      let el = existing.get(pin.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'offscreen-marker';
        el.dataset.pin = pin.id;
        layer.appendChild(el);
      }
      el.textContent = pin.label;
      el.classList.toggle('bound', pin.cls === 'bound');
      if (arena?.edgePinCss) {
        const css = arena.edgePinCss(pin.x, pin.y, pin.z);
        el.style.opacity = css.visible ? '0.95' : '0';
        el.style.left = `${css.left}%`;
        el.style.top = `${css.top}%`;
      } else {
        el.style.opacity = '0';
      }
    }
    for (const [id, el] of existing) {
      if (!keep.has(id)) el.remove();
    }
  }

  return { render, bindActions, els };
}
