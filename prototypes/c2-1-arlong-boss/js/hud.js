import { SWAP, ARLONG, HINTS } from './arlongSpec.js';
import { getDebugDump, getActiveCrew } from './arlongLogic.js';

export function createHud(root, { getArena } = {}) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand-block">
        <div class="brand">C2-1 · Arlong Park</div>
        <div class="subtitle">enc-ap-arlong-boss · split-duel prompts</div>
        <div class="objective" id="duel-prompt"></div>
      </div>
      <div class="boss-panel">
        <div class="boss-name">Arlong <span class="phase" id="phase-label">Phase 1</span></div>
        <div class="bar-row">
          <span class="bar-label">HP</span>
          <div class="bar"><div class="bar-fill core" id="core-hp-fill"></div></div>
          <span class="bar-val" id="core-hp-val">—</span>
        </div>
        <div class="meta-row" id="boss-meta"></div>
      </div>
    </div>
    <div class="hud-hint" id="cut-hint" hidden></div>
    <div class="teach-toast" id="teach-toast" hidden></div>
    <div class="controller-toast" id="controller-toast" hidden></div>
    <div class="offscreen-layer" id="offscreen-layer"></div>
    <div class="hud-bottom">
      <div class="crew-panel" id="crew-panel"></div>
      <div class="controls-panel">
        <div><kbd>WASD</kbd> move · <kbd>J</kbd> attack · <kbd>M</kbd> nose (invalid) · <kbd>K</kbd>/R1 swap</div>
        <div><kbd>N</kbd>/L1 Nami pin · <kbd>U</kbd> cycle duel prompt · <kbd>T</kbd> OW↔TB</div>
        <div class="muted">Nose unbreakable · water slows · Nami pin +40% · prompts are advice</div>
      </div>
      <div class="log-panel" id="log-panel"></div>
    </div>
    <div class="debug-panel" id="debug-panel">
      <div class="debug-head"><strong>ArlongFishmanRuntime</strong></div>
      <pre id="debug-dump"></pre>
      <div class="debug-actions">
        <button type="button" data-action="attack">Attack</button>
        <button type="button" data-action="nose">Hit Nose</button>
        <button type="button" data-action="phase2">Phase 2</button>
        <button type="button" data-action="phase3">Phase 3</button>
        <button type="button" data-action="namiAssist">Nami Assist</button>
        <button type="button" data-action="cyclePrompt">Cycle Prompt</button>
        <button type="button" data-action="roundTrip">OW↔TB</button>
        <button type="button" data-action="retry">Retry</button>
      </div>
      <div id="rt-status" class="rt-status"></div>
    </div>
    <div class="end-banner" id="end-banner" hidden></div>
  `;
  const els = {
    duel: root.querySelector('#duel-prompt'),
    phaseLabel: root.querySelector('#phase-label'),
    coreHpFill: root.querySelector('#core-hp-fill'),
    coreHpVal: root.querySelector('#core-hp-val'),
    bossMeta: root.querySelector('#boss-meta'),
    cutHint: root.querySelector('#cut-hint'),
    teachToast: root.querySelector('#teach-toast'),
    toast: root.querySelector('#controller-toast'),
    offscreen: root.querySelector('#offscreen-layer'),
    crewPanel: root.querySelector('#crew-panel'),
    logPanel: root.querySelector('#log-panel'),
    debugDump: root.querySelector('#debug-dump'),
    rtStatus: root.querySelector('#rt-status'),
    endBanner: root.querySelector('#end-banner'),
    debugPanel: root.querySelector('#debug-panel'),
  };

  function bindActions(handlers) {
    root.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => handlers[btn.dataset.action]?.());
    });
  }

  function render(state) {
    const a = state.arlong;
    els.coreHpFill.style.width = `${(a.coreHp / a.coreMaxHp) * 100}%`;
    els.coreHpVal.textContent = `${Math.ceil(a.coreHp)}/${a.coreMaxHp}`;
    els.phaseLabel.textContent = `Phase ${a.phaseIndex}${a.namiAssistRemainingSec > 0 ? ' · PINNED' : ''}`;
    els.duel.textContent = state.showDuelPrompt ? state.duelPrompt.label : '';
    const meta = [
      'Flee: blocked',
      `Water ${a.waterHazardDepth.toFixed(2)}`,
      `Heat ${a.kiribachiHeat.toFixed(0)}`,
      `Nose: unbreakable`,
    ];
    if (a.namiAssistRemainingSec > 0) meta.push(`Nami ${a.namiAssistRemainingSec.toFixed(1)}s`);
    els.bossMeta.textContent = meta.join(' · ');

    const fb = state.lastHitFeedback;
    if (fb?.immune && state.timeSec - fb.at < 1.4) {
      els.cutHint.hidden = false;
      els.cutHint.textContent = fb.hint || HINTS.noseUnbreakable;
      els.cutHint.classList.add('flash');
    } else {
      els.cutHint.hidden = true;
    }

    if (state.teachToast) {
      els.teachToast.hidden = false;
      els.teachToast.textContent = state.teachToast.msg;
      els.teachToast.className = `teach-toast ${state.teachToast.kind || 'warn'}`;
    } else els.teachToast.hidden = true;

    if (state.controllerToast) {
      els.toast.hidden = false;
      els.toast.textContent = state.controllerToast.msg;
      els.toast.className = `controller-toast ${state.controllerToast.kind}`;
    } else els.toast.hidden = true;

    const active = getActiveCrew(state);
    els.crewPanel.innerHTML =
      Object.keys(state.crew)
        .filter((id) => state.crew[id].present)
        .map((id) => {
          const c = state.crew[id];
          const on = state.activeCrewId === id;
          return `<div class="crew-card ${on ? 'active' : ''}" style="opacity:${c.ko ? 0.35 : on ? 1 : 0.7}">
            <div class="crew-name" style="color:${c.color}">${c.name}${on ? ' ●' : ''}${c.ko ? ' KO' : ''}</div>
            <div class="bar"><div class="bar-fill" style="width:${(c.hp / c.maxHp) * 100}%;background:${c.color}"></div></div>
          </div>`;
        })
        .join('') +
      `<div class="swap-cd">Swap CD: ${state.swapCooldownRemaining.toFixed(2)}s · ${active.name}</div>`;

    els.logPanel.innerHTML = state.log.slice(0, 8).map((l) => `<div>${l.msg}</div>`).join('');
    els.debugDump.textContent = JSON.stringify(getDebugDump(state), null, 2);
    els.debugPanel.style.display = state.debugPanelOpen === false ? 'none' : '';
    if (state.lastRoundTrip) {
      els.rtStatus.textContent = state.lastRoundTrip.equal ? '✓ Round-trip OK' : '✗ DRIFT';
      els.rtStatus.className = `rt-status ${state.lastRoundTrip.equal ? 'ok' : 'bad'}`;
    }
    if (state.victory || state.defeat) {
      els.endBanner.hidden = false;
      els.endBanner.textContent = state.victory ? 'Victory — Arlong down.' : 'Defeat — Retry phase 1.';
    } else els.endBanner.hidden = true;

    const layer = els.offscreen;
    layer.innerHTML = '';
    const arena = getArena?.();
    for (const pin of a.chartPins || []) {
      const css = arena?.edgePinCss?.(pin.position.x, 1, pin.position.z);
      if (css?.visible) {
        const el = document.createElement('div');
        el.className = 'offscreen-marker';
        el.textContent = 'PIN';
        el.style.left = `${css.left}%`;
        el.style.top = `${css.top}%`;
        layer.appendChild(el);
      }
    }
    void SWAP;
    void ARLONG;
  }

  return { render, bindActions, els };
}
