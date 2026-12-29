import { MIHAWK, KRIEG, SWAP, HINTS } from './baratieSpec.js';
import { getDebugDump, getActiveCrew, getBoss } from './baratieLogic.js';

export function createHud(root, { getArena } = {}) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand-block">
        <div class="brand">C2-1 · Baratie</div>
        <div class="subtitle">Mihawk loss → Krieg boss</div>
        <div class="objective" id="objective">${MIHAWK.objective}</div>
      </div>
      <div class="boss-panel">
        <div class="boss-name" id="boss-name">Mihawk <span class="phase" id="phase-label">Scripted</span></div>
        <div class="bar-row">
          <span class="bar-label">HP</span>
          <div class="bar"><div class="bar-fill core" id="core-hp-fill"></div></div>
          <span class="bar-val" id="core-hp-val">—</span>
        </div>
        <div class="bar-row" id="armor-row" hidden>
          <span class="bar-label">Armor</span>
          <div class="bar"><div class="bar-fill" id="armor-fill" style="background:#8ab4ff"></div></div>
          <span class="bar-val" id="armor-val">—</span>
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
        <div><kbd>WASD</kbd> move · <kbd>J</kbd> attack · <kbd>Shift</kbd> dodge · <kbd>Space</kbd> jump</div>
        <div><kbd>K</kbd>/R1 swap (Krieg) · <kbd>N</kbd>/L1 Sanji canister · <kbd>T</kbd> OW↔TB</div>
        <div class="muted">Mihawk: Zoro only · 90% HP floor · 4 patterns → Krieg</div>
      </div>
      <div class="log-panel" id="log-panel"></div>
    </div>
    <div class="debug-panel" id="debug-panel">
      <div class="debug-head"><strong>Runtime dump</strong></div>
      <pre id="debug-dump"></pre>
      <div class="debug-actions">
        <button type="button" data-action="attack">Attack</button>
        <button type="button" data-action="pattern">Next pattern</button>
        <button type="button" data-action="skipKrieg">Skip → Krieg</button>
        <button type="button" data-action="phase2">Krieg P2</button>
        <button type="button" data-action="phase3">Krieg P3</button>
        <button type="button" data-action="sanjiKick">Sanji Kick</button>
        <button type="button" data-action="roundTrip">OW↔TB</button>
        <button type="button" data-action="retry">Retry</button>
      </div>
      <div id="rt-status" class="rt-status"></div>
    </div>
    <div class="end-banner" id="end-banner" hidden></div>
  `;

  const els = {
    objective: root.querySelector('#objective'),
    bossName: root.querySelector('#boss-name'),
    phaseLabel: root.querySelector('#phase-label'),
    coreHpFill: root.querySelector('#core-hp-fill'),
    coreHpVal: root.querySelector('#core-hp-val'),
    armorRow: root.querySelector('#armor-row'),
    armorFill: root.querySelector('#armor-fill'),
    armorVal: root.querySelector('#armor-val'),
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
    const boss = getBoss(state);
    const ratio = boss.coreHp / boss.coreMaxHp;
    els.coreHpFill.style.width = `${Math.max(0, ratio * 100)}%`;
    els.coreHpVal.textContent = `${Math.ceil(boss.coreHp)}/${boss.coreMaxHp}`;

    if (state.stage === 'mihawk') {
      els.objective.textContent = MIHAWK.objective;
      els.bossName.innerHTML = `Dracule Mihawk <span class="phase" id="phase-label">Scripted loss</span>`;
      els.phaseLabel.textContent = `Patterns ${state.mihawk.patternsSurvived}/${state.mihawk.patternsRequired}`;
      els.armorRow.hidden = true;
      const meta = [`Flee: blocked`, `Floor: 90%`, `Zoro only`];
      if (state.mihawk.pattern.phase !== 'idle') {
        meta.push(`${state.mihawk.pattern.kind} ${state.mihawk.pattern.phase}`);
      }
      els.bossMeta.textContent = meta.join(' · ');
    } else if (state.stage === 'scar') {
      els.objective.textContent = 'Scar cutscene…';
      els.bossMeta.textContent = 'ba_mihawk_loss_complete → Krieg';
      els.armorRow.hidden = true;
    } else {
      els.objective.textContent = 'Defeat Don Krieg';
      els.bossName.innerHTML = `Don Krieg <span class="phase">Phase ${state.krieg.phaseIndex}</span>`;
      els.armorRow.hidden = false;
      els.armorFill.style.width = `${state.krieg.armorIntegrity}%`;
      els.armorVal.textContent = `${Math.ceil(state.krieg.armorIntegrity)}`;
      const meta = [
        `Flee: blocked`,
        state.krieg.mh5GasActive
          ? `Gas wedge ${state.krieg.gasSafeWedgeAngle}°`
          : 'No gas',
        `Barrage CD ${state.krieg.galleonBarrageCooldownSec.toFixed(1)}s`,
      ];
      els.bossMeta.textContent = meta.join(' · ');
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
      ['jahffy', 'zoro', 'usopp']
        .filter((id) => state.crew[id].present)
        .map((id) => {
          const c = state.crew[id];
          const on = state.activeCrewId === id;
          return `<div class="crew-card ${on ? 'active' : ''}">
            <div class="crew-name" style="color:${c.color}">${c.name}${on ? ' ●' : ''}</div>
            <div class="bar"><div class="bar-fill" style="width:${(c.hp / c.maxHp) * 100}%;background:${c.color}"></div></div>
          </div>`;
        })
        .join('') +
      `<div class="swap-cd">Swap CD: ${state.swapCooldownRemaining.toFixed(2)}s · ${active.name}</div>`;

    els.logPanel.innerHTML = state.log.slice(0, 8).map((l) => `<div>${l.msg}</div>`).join('');
    els.debugDump.textContent = JSON.stringify(getDebugDump(state), null, 2);
    els.debugPanel.style.display = state.debugPanelOpen === false ? 'none' : '';

    if (state.lastRoundTrip) {
      els.rtStatus.textContent = state.lastRoundTrip.equal
        ? `✓ Round-trip (${state.lastRoundTrip.kind})`
        : '✗ DRIFT';
      els.rtStatus.className = `rt-status ${state.lastRoundTrip.equal ? 'ok' : 'bad'}`;
    }

    if (state.victory || state.defeat) {
      els.endBanner.hidden = false;
      els.endBanner.textContent = state.victory
        ? 'Victory — Krieg down. Enter / Retry.'
        : 'Defeat — Retry Krieg from phase 1.';
    } else els.endBanner.hidden = true;

    // Offscreen pin for barrage origin
    const layer = els.offscreen;
    layer.innerHTML = '';
    const arena = getArena?.();
    if (state.stage === 'krieg' && state.krieg.barrage.origin && arena?.edgePinCss) {
      const o = state.krieg.barrage.origin;
      const css = arena.edgePinCss(o.x, 1, o.z);
      if (css.visible) {
        const el = document.createElement('div');
        el.className = 'offscreen-marker';
        el.textContent = 'BARRAGE';
        el.style.left = `${css.left}%`;
        el.style.top = `${css.top}%`;
        layer.appendChild(el);
      }
    }
    void SWAP;
    void KRIEG;
    void HINTS;
  }

  return { render, bindActions, els };
}
