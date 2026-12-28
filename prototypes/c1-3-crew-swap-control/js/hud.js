/**
 * Crew swap HUD: squad strip, radial bench, toggles, debug overlay, touch parity.
 */

import {
  STYLE_LABELS,
  STYLE_VERBS,
  STYLE_COLORS,
  SWAP,
  getActiveFighter,
  getFighter,
  getDebugOverlay,
  livingBench,
} from './swapLogic.js';

export function createHud(root) {
  const handlers = {};

  root.innerHTML = `
    <div class="hud-top">
      <div>
        <div class="brand">C1-3 · Crew Swap Control</div>
        <div class="subtitle">Active Squad + Bench Radial · Camera · Tag-In</div>
      </div>
      <div class="panel" style="min-width:180px">
        <div class="panel-title">Input Device</div>
        <span class="device-pill" id="device-pill">keyboard</span>
        <div class="meta" id="area-label">Area: Skirmish Pad</div>
      </div>
    </div>

    <div class="hud-left">
      <div class="panel">
        <div class="panel-title">Active Fighter</div>
        <div id="active-name" style="font-weight:700"></div>
        <div class="meta" id="active-style"></div>
        <div class="meta" id="active-hp"></div>
        <div class="meta" id="active-dodge"></div>
        <div class="cd-ring-wrap">
          <div class="cd-ring" id="cd-ring"><div class="cd-ring-inner" id="cd-val">OK</div></div>
          <div class="meta">Swap CD<br/><strong id="cd-text">ready</strong></div>
        </div>
        <div class="meta" id="tag-window">Tag window: —</div>
      </div>

      <div class="panel">
        <div class="panel-title">Feel Toggles (A/B)</div>
        <div class="toggle-row">
          <span>Camera</span>
          <button type="button" class="btn" id="btn-cam">Blend</button>
        </div>
        <div class="toggle-row">
          <span>Cooldown</span>
          <button type="button" class="btn active" id="btn-cd">On</button>
        </div>
        <div class="toggle-row">
          <span>Tag-In</span>
          <button type="button" class="btn active" id="btn-tag">On</button>
        </div>
        <div class="btn-row">
          <button type="button" class="btn" id="btn-lock">Lock: On</button>
          <button type="button" class="btn" id="btn-area">Boss Ring</button>
        </div>
        <div class="btn-row">
          <button type="button" class="btn danger" id="btn-ko">Test KO (X)</button>
          <button type="button" class="btn warn" id="btn-ult">Ult Lock</button>
          <button type="button" class="btn" id="btn-air">Jump (Space)</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">Swap Debug</div>
        <div class="debug-chip" id="debug-chip"></div>
      </div>
    </div>

    <div class="hud-right">
      <div class="panel">
        <div class="panel-title">Controls</div>
        <ul class="controls">
          <li><kbd>1</kbd>–<kbd>4</kbd> Direct Active Squad</li>
          <li><kbd>Tab</kbd> / <kbd>Shift+Tab</kbd> Cycle</li>
          <li>Hold <kbd>Tab</kbd> ≥200ms Bench radial</li>
          <li><kbd>WASD</kbd> Move · <kbd>Space</kbd> Jump</li>
          <li><kbd>K</kbd>/<kbd>L</kbd> Tag verbs · <kbd>J</kbd> Basic</li>
          <li><kbd>R</kbd> Lock / Free Aim · <kbd>G</kbd> Area</li>
          <li><kbd>X</kbd> Test KO · Gamepad D-pad / LB·RB</li>
        </ul>
      </div>
      <div class="panel">
        <div class="panel-title">Combat Log</div>
        <div class="log" id="combat-log"></div>
      </div>
    </div>

    <div class="touch-bar">
      <button type="button" class="touch-btn" data-touch="cycle-prev">⟲ Prev</button>
      <button type="button" class="touch-btn" data-touch="cycle-next">⟳ Next</button>
      <button type="button" class="touch-btn" data-touch="lock">Lock</button>
    </div>

    <div class="radial" id="radial">
      <div class="radial-center">Hold Tab<br/>Bench Swap<br/>into slot <span id="radial-slot">1</span></div>
    </div>

    <div class="squad-strip" id="squad-strip">
      <div class="cycle-btns">
        <button type="button" class="touch-btn" data-touch="cycle-prev">⟲</button>
        <button type="button" class="touch-btn" data-touch="cycle-next">⟳</button>
      </div>
      <div id="squad-cards" style="display:flex;gap:8px"></div>
      <button type="button" class="overflow-chip" id="bench-chip" title="Hold for bench radial">Bench<br/>Hold</button>
    </div>
  `;

  function on(evt, fn) {
    handlers[evt] = fn;
  }

  function emit(evt, ...args) {
    handlers[evt]?.(...args);
  }

  root.querySelector('#btn-cam').addEventListener('click', () => emit('onToggleCam'));
  root.querySelector('#btn-cd').addEventListener('click', () => emit('onToggleCd'));
  root.querySelector('#btn-tag').addEventListener('click', () => emit('onToggleTag'));
  root.querySelector('#btn-lock').addEventListener('click', () => emit('onToggleLock'));
  root.querySelector('#btn-area').addEventListener('click', () => emit('onToggleArea'));
  root.querySelector('#btn-ko').addEventListener('click', () => emit('onTestKo'));
  root.querySelector('#btn-ult').addEventListener('click', () => emit('onToggleUlt'));
  root.querySelector('#btn-air').addEventListener('click', () => emit('onJump'));

  root.querySelectorAll('[data-touch]').forEach((el) => {
    el.addEventListener('click', () => emit('onTouch', el.getAttribute('data-touch')));
  });

  const benchChip = root.querySelector('#bench-chip');
  let holdTimer = null;
  const startHold = (e) => {
    e.preventDefault();
    emit('onBenchHoldStart');
    holdTimer = true;
  };
  const endHold = (e) => {
    e.preventDefault();
    if (holdTimer) {
      emit('onBenchHoldEnd');
      holdTimer = null;
    }
  };
  benchChip.addEventListener('pointerdown', startHold);
  benchChip.addEventListener('pointerup', endHold);
  benchChip.addEventListener('pointerleave', endHold);
  benchChip.addEventListener('pointercancel', endHold);

  function renderSquad(state) {
    const wrap = root.querySelector('#squad-cards');
    wrap.innerHTML = state.activeSquadIds
      .map((id, i) => {
        const f = getFighter(state, id);
        if (!f) return '';
        const verbs = STYLE_VERBS[f.styleId] || {};
        const hpPct = Math.round((f.hp / f.maxHp) * 100);
        const color = STYLE_COLORS[f.styleId] || '#888';
        return `
          <button type="button" class="squad-card ${f.id === state.activeCrewId ? 'active' : ''} ${f.ko ? 'ko' : ''}"
            data-slot="${i}" style="border-top:3px solid ${color}">
            <span class="slot">${i + 1}</span>
            <div class="name">${f.name}</div>
            <div class="style">${verbs.classLabel || STYLE_LABELS[f.styleId]}</div>
            <div class="verbs">K ${verbs.K || '—'} · L ${verbs.L || '—'}</div>
            <div class="hpbar"><span style="width:${hpPct}%;background:${color}"></span></div>
          </button>`;
      })
      .join('');

    wrap.querySelectorAll('.squad-card').forEach((card) => {
      card.addEventListener('click', () => {
        const slot = Number(card.getAttribute('data-slot'));
        emit('onSlot', slot);
      });
    });
  }

  function renderRadial(state) {
    const radial = root.querySelector('#radial');
    const benches = livingBench(state);
    if (!state.radialOpen) {
      radial.classList.remove('open');
      return;
    }
    radial.classList.add('open');
    root.querySelector('#radial-slot').textContent = String((state.radialPromoteSlot ?? 0) + 1);

    // Keep center, rebuild wedges
    const existing = radial.querySelectorAll('.radial-wedge');
    existing.forEach((n) => n.remove());
    benches.forEach((b, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `radial-wedge ${state.radialSelectedBenchId === b.id ? 'selected' : ''}`;
      btn.style.borderTop = `3px solid ${STYLE_COLORS[b.styleId]}`;
      if (i === 1) {
        btn.style.top = 'auto';
        btn.style.bottom = '10%';
      }
      btn.innerHTML = `<strong>${b.name}</strong><br/>${STYLE_LABELS[b.styleId]}`;
      btn.addEventListener('click', () => emit('onRadialConfirm', b.id, state.radialPromoteSlot));
      radial.appendChild(btn);
    });
  }

  function update(state) {
    const active = getActiveFighter(state);
    if (active) {
      root.querySelector('#active-name').textContent = active.name;
      root.querySelector('#active-style').textContent = STYLE_LABELS[active.styleId];
      root.querySelector('#active-hp').innerHTML = `HP <strong>${Math.ceil(active.hp)}</strong> / ${active.maxHp}`;
      root.querySelector('#active-dodge').innerHTML =
        `Dodge <strong>${active.dodgeCharges}</strong> / ${active.maxDodgeCharges}`;
    }

    const cd = state.globalCooldownRemaining;
    const deg = state.cooldownEnabled
      ? Math.round((cd / SWAP.globalCooldownSeconds) * 360)
      : 0;
    root.querySelector('#cd-ring').style.setProperty('--cd-deg', `${deg}deg`);
    root.querySelector('#cd-val').textContent = cd > 0 ? cd.toFixed(1) : 'OK';
    root.querySelector('#cd-text').textContent = state.cooldownEnabled
      ? cd > 0
        ? `${cd.toFixed(2)}s`
        : 'ready'
      : 'disabled';

    root.querySelector('#tag-window').textContent =
      state.tagWindowRemaining > 0
        ? `Tag window: ${state.tagWindowRemaining.toFixed(2)}s (${state.pendingTagStyleId})`
        : 'Tag window: —';

    const camBtn = root.querySelector('#btn-cam');
    camBtn.textContent = state.forceCutCamera ? 'Force-Cut' : 'Blend';
    camBtn.classList.toggle('active', state.forceCutCamera);

    const cdBtn = root.querySelector('#btn-cd');
    cdBtn.textContent = state.cooldownEnabled ? 'On' : 'Off';
    cdBtn.classList.toggle('active', state.cooldownEnabled);

    const tagBtn = root.querySelector('#btn-tag');
    tagBtn.textContent = state.tagInEnabled ? 'On' : 'Off';
    tagBtn.classList.toggle('active', state.tagInEnabled);

    root.querySelector('#btn-lock').textContent = state.lockOnEnabled ? 'Lock: On' : 'Free Aim';
    root.querySelector('#btn-area').textContent =
      state.area === 'boss-ring' ? 'Skirmish Pad' : 'Boss Ring';
    root.querySelector('#btn-ult').classList.toggle('active', state.ultimateCutsceneActive);
    root.querySelector('#device-pill').textContent = state.inputDevice;
    root.querySelector('#area-label').textContent =
      state.area === 'boss-ring' ? 'Area: Boss-Lock Ring' : 'Area: Skirmish Pad';

    const dbg = getDebugOverlay(state);
    root.querySelector('#debug-chip').innerHTML = [
      `dist ${dbg.lastSwapDistanceM?.toFixed?.(2) ?? '—'} m`,
      `cam ${dbg.cameraSwapMode ?? '—'} · settle ${dbg.cameraSwapSettleMs || 0} ms`,
      `blend t ${dbg.cameraBlendElapsedMs?.toFixed?.(0) ?? 0} ms`,
      `lock ${dbg.lockOnEnabled ? dbg.lockedTargetId : 'free'}`,
      `CD ${dbg.globalCooldownRemaining.toFixed(2)}s · tag ${dbg.tagWindowRemaining.toFixed(2)}s`,
    ].join('<br/>');

    const log = root.querySelector('#combat-log');
    log.innerHTML = (state.log || [])
      .slice(0, 14)
      .map((l) => `<div>${l.msg}</div>`)
      .join('');

    renderSquad(state);
    renderRadial(state);
  }

  return { on, update };
}
