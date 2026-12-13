/**
 * Boss encounter HUD: HP / stagger / ultimate bars, lock toggle,
 * style selector, combat log, arena warnings.
 */

import { ULTIMATE_STYLES, STYLE_IDS, getCurrentPhase } from './bossLogic.js';

export function createHud(root) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand-block">
        <div class="brand">C1-5 · Boss Encounter</div>
        <div class="subtitle">Vane Titan — Iron Wall Arena</div>
      </div>
      <div class="boss-panel">
        <div class="boss-name" id="boss-name">Vane Titan</div>
        <div class="phase-tag" id="phase-tag">P1 Iron Wall</div>
        <div class="bar-row">
          <span class="bar-label">HP</span>
          <div class="bar"><div class="bar-fill hp" id="boss-hp"></div></div>
          <span class="bar-value" id="boss-hp-val">145</span>
        </div>
        <div class="bar-row">
          <span class="bar-label">Poise</span>
          <div class="bar"><div class="bar-fill stagger" id="boss-stagger"></div></div>
          <span class="bar-value" id="boss-stagger-val">0</span>
        </div>
        <div class="telegraph-callout" id="telegraph-callout" hidden></div>
        <div class="break-banner" id="break-banner" hidden>BREAK — PUNISH!</div>
      </div>
    </div>

    <div class="hud-left">
      <div class="panel">
        <div class="panel-title">Fighter</div>
        <div class="bar-row">
          <span class="bar-label">HP</span>
          <div class="bar"><div class="bar-fill hp" id="player-hp"></div></div>
        </div>
        <div class="bar-row">
          <span class="bar-label">Stamina</span>
          <div class="bar"><div class="bar-fill stamina" id="player-stam"></div></div>
        </div>
        <div class="bar-row">
          <span class="bar-label">Ult</span>
          <div class="bar"><div class="bar-fill ult" id="player-ult"></div></div>
          <span class="bar-value" id="ult-ready"></span>
        </div>
        <div class="meta" id="aerial-state">Grounded</div>
        <div class="meta" id="dodge-state">Dodge ready</div>
      </div>

      <div class="panel">
        <div class="panel-title">Lock / Aim</div>
        <button type="button" class="btn" id="btn-lock">Lock: On</button>
        <div class="meta" id="lock-hint">R toggles Free Aim · snap-back on re-lock</div>
      </div>

      <div class="panel">
        <div class="panel-title">Ultimate Style</div>
        <select id="style-select" class="select">
          ${STYLE_IDS.map(
            (id) => `<option value="${id}">${ULTIMATE_STYLES[id].label}</option>`,
          ).join('')}
        </select>
        <div class="meta" id="style-fantasy"></div>
        <div class="btn-row">
          <button type="button" class="btn accent" id="btn-ult">Ultimate (F)</button>
          <button type="button" class="btn" id="btn-fill-ult">Fill Ult</button>
        </div>
      </div>
    </div>

    <div class="hud-right">
      <div class="panel">
        <div class="panel-title">Controls</div>
        <ul class="controls">
          <li><kbd>WASD</kbd> Move</li>
          <li><kbd>Space</kbd> Jump / Double jump</li>
          <li><kbd>Shift</kbd> / <kbd>U</kbd> Dodge · air dash · flip</li>
          <li><kbd>J</kbd> Basic attack</li>
          <li><kbd>R</kbd> Lock toggle</li>
          <li><kbd>F</kbd> Ultimate (at 100)</li>
          <li><kbd>Mouse drag</kbd> Orbit (Free Aim)</li>
        </ul>
      </div>
      <div class="panel log-panel">
        <div class="panel-title">Combat Log</div>
        <div class="log" id="combat-log"></div>
      </div>
    </div>

    <div class="hud-bottom">
      <div class="tether-warn" id="tether-warn" hidden>Return to the arena</div>
      <div class="cutscene-banner" id="cutscene-banner" hidden>ULTIMATE CUTSCENE</div>
      <div class="end-banner" id="end-banner" hidden>
        <div id="end-text"></div>
        <button type="button" class="btn accent" id="btn-retry">Retry Phase 1</button>
      </div>
    </div>
  `;

  const els = {
    bossName: root.querySelector('#boss-name'),
    phaseTag: root.querySelector('#phase-tag'),
    bossHp: root.querySelector('#boss-hp'),
    bossHpVal: root.querySelector('#boss-hp-val'),
    bossStagger: root.querySelector('#boss-stagger'),
    bossStaggerVal: root.querySelector('#boss-stagger-val'),
    telegraphCallout: root.querySelector('#telegraph-callout'),
    breakBanner: root.querySelector('#break-banner'),
    playerHp: root.querySelector('#player-hp'),
    playerStam: root.querySelector('#player-stam'),
    playerUlt: root.querySelector('#player-ult'),
    ultReady: root.querySelector('#ult-ready'),
    aerialState: root.querySelector('#aerial-state'),
    dodgeState: root.querySelector('#dodge-state'),
    btnLock: root.querySelector('#btn-lock'),
    styleSelect: root.querySelector('#style-select'),
    styleFantasy: root.querySelector('#style-fantasy'),
    btnUlt: root.querySelector('#btn-ult'),
    btnFillUlt: root.querySelector('#btn-fill-ult'),
    combatLog: root.querySelector('#combat-log'),
    tetherWarn: root.querySelector('#tether-warn'),
    cutsceneBanner: root.querySelector('#cutscene-banner'),
    endBanner: root.querySelector('#end-banner'),
    endText: root.querySelector('#end-text'),
    btnRetry: root.querySelector('#btn-retry'),
  };

  const handlers = {};

  els.btnLock.addEventListener('click', () => handlers.onToggleLock?.());
  els.btnUlt.addEventListener('click', () => handlers.onUltimate?.());
  els.btnFillUlt.addEventListener('click', () => handlers.onFillUlt?.());
  els.btnRetry.addEventListener('click', () => handlers.onRetry?.());
  els.styleSelect.addEventListener('change', () => {
    handlers.onStyleChange?.(els.styleSelect.value);
  });

  function pct(n, max) {
    return `${Math.max(0, Math.min(100, (n / Math.max(1, max)) * 100))}%`;
  }

  function update(state) {
    const phase = getCurrentPhase(state);
    els.phaseTag.textContent = `P${phase.index} ${phase.name}`;
    els.phaseTag.dataset.phase = String(phase.index);

    els.bossHp.style.width = pct(state.boss.hp, state.boss.maxHp);
    els.bossHpVal.textContent = String(Math.ceil(state.boss.hp));
    els.bossHp.classList.toggle('phase2', state.boss.phaseIndex >= 2);
    els.bossHp.classList.toggle('phase3', state.boss.phaseIndex >= 3);

    els.bossStagger.style.width = pct(state.staggerGauge, state.staggerMax);
    els.bossStaggerVal.textContent = String(Math.floor(state.staggerGauge));
    if (state.breakWindowRemaining > 0) {
      els.breakBanner.hidden = false;
      els.bossStagger.style.width = '100%';
      els.bossStagger.classList.add('breaking');
    } else {
      els.breakBanner.hidden = true;
      els.bossStagger.classList.remove('breaking');
    }

    const t = state.activeTelegraph;
    if (t && t.segment !== 'recovery') {
      els.telegraphCallout.hidden = false;
      els.telegraphCallout.textContent = `${t.name} [${t.style}] · ${t.segment}`;
      els.telegraphCallout.dataset.segment = t.segment;
    } else {
      els.telegraphCallout.hidden = true;
    }

    els.playerHp.style.width = pct(state.player.hp, state.player.maxHp);
    els.playerStam.style.width = pct(state.player.stamina, state.player.maxStamina);
    els.playerUlt.style.width = pct(state.ultimateMeter, 100);
    els.ultReady.textContent = state.ultimateReady ? 'READY' : `${Math.floor(state.ultimateMeter)}`;
    els.btnUlt.disabled = !state.ultimateReady || state.ultimateCutsceneActive;

    const p = state.player;
    let aerial = 'Grounded';
    if (!p.grounded) {
      if (p.flipActive) aerial = 'Acrobatic flip';
      else if (p.jumpsUsed >= 2) aerial = 'Double jump';
      else aerial = 'Airborne';
      if (p.airDashesUsed > 0) aerial += ' · air dash used';
    }
    if (p.iframeRemaining > 0) aerial += ` · i-frame ${p.iframeRemaining.toFixed(2)}s`;
    els.aerialState.textContent = aerial;

    let dodge = `Charges ${p.dodgeCharges}/${p.maxDodgeCharges}`;
    if (p.dodgeRecoveryRemaining > 0) dodge += ` · recovery ${p.dodgeRecoveryRemaining.toFixed(2)}s`;
    if (p.stamina < 12) dodge += ' · low stamina';
    els.dodgeState.textContent = dodge;

    els.btnLock.textContent = state.lockOnEnabled ? 'Lock: On' : 'Lock: Off (Free Aim)';
    els.btnLock.classList.toggle('off', !state.lockOnEnabled);

    const style = ULTIMATE_STYLES[state.ultimateStyleId];
    if (els.styleSelect.value !== state.ultimateStyleId) {
      els.styleSelect.value = state.ultimateStyleId;
    }
    els.styleFantasy.textContent = style?.fantasy ?? '';

    els.tetherWarn.hidden = !state.softTetherWarning;
    els.cutsceneBanner.hidden = !state.ultimateCutsceneActive;

    if (state.victory || state.defeat) {
      els.endBanner.hidden = false;
      els.endText.textContent = state.victory ? 'Victory — Vane Titan down' : 'Defeat';
    } else {
      els.endBanner.hidden = true;
    }

    els.combatLog.innerHTML = state.combatLog
      .slice(0, 12)
      .map((e) => `<div class="log-line"><span class="t">${e.t.toFixed(1)}</span> ${escapeHtml(e.msg)}</div>`)
      .join('');
  }

  return {
    update,
    on(event, fn) {
      handlers[event] = fn;
    },
    setStyle(id) {
      els.styleSelect.value = id;
    },
  };
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
