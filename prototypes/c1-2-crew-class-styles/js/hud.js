/**
 * HUD: role vs style labels, resource meters, slot bindings, scenario controls,
 * Mode Handoff Inspector, and combat log.
 */

import {
  resolveFightingStyle,
  getKit,
  getFighterAttackSlots,
  isOnHighGround,
} from './combatLogic.js';

export function createHud(root) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand-block">
        <div class="brand">Jah-Piece Proto</div>
        <div class="subtitle">C1-2 · Crew Class Fighting Styles</div>
      </div>
      <div class="mode-pill" id="modePill">OPEN-WORLD</div>
    </div>

    <div class="hud-left">
      <div class="panel" id="fighterPanel"></div>
      <div class="panel slots-panel" id="slotsPanel"></div>
      <div class="panel party-panel" id="partyPanel"></div>
    </div>

    <div class="hud-right">
      <div class="panel scenarios-panel">
        <div class="panel-title">Scenarios</div>
        <div class="scenario-grid" id="scenarioGrid"></div>
        <label class="toggle-row" id="decoupleRow">
          <input type="checkbox" id="decoupleToggle" />
          Decouple: role <code>navigator</code> + style Twin-Tide
        </label>
        <button type="button" class="btn" id="modeToggleBtn">Toggle Mode (Tab)</button>
        <button type="button" class="btn btn-ghost" id="resetBtn">Reset Encounter</button>
      </div>
      <div class="panel handoff-panel">
        <div class="panel-title">Mode Handoff Inspector</div>
        <pre id="handoffInspector">No handoff yet. Press Tab mid-fight.</pre>
      </div>
      <div class="panel log-panel">
        <div class="panel-title">Combat Log</div>
        <div id="combatLog" class="log"></div>
      </div>
    </div>

    <div class="hud-bottom">
      <div class="hint">WASD move · J/K/L/I skills · Space/Shift dodge · 1/2/3 swap · Tab mode</div>
    </div>
  `;

  const els = {
    modePill: root.querySelector('#modePill'),
    fighterPanel: root.querySelector('#fighterPanel'),
    slotsPanel: root.querySelector('#slotsPanel'),
    partyPanel: root.querySelector('#partyPanel'),
    scenarioGrid: root.querySelector('#scenarioGrid'),
    decoupleToggle: root.querySelector('#decoupleToggle'),
    modeToggleBtn: root.querySelector('#modeToggleBtn'),
    resetBtn: root.querySelector('#resetBtn'),
    handoffInspector: root.querySelector('#handoffInspector'),
    combatLog: root.querySelector('#combatLog'),
  };

  const SCENARIOS = [
    { id: 'solo-bladesman', label: 'Solo Twin-Tide' },
    { id: 'solo-marksman', label: 'Solo Crow\'s Nest' },
    { id: 'solo-shanty', label: 'Solo Shanty' },
    { id: 'duo', label: 'Twin-Tide + Crow\'s Nest' },
    { id: 'trio', label: 'Full Trio' },
    { id: 'decoupled', label: 'Decoupled Role/Style' },
  ];

  for (const s of SCENARIOS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn scenario-btn';
    btn.dataset.scenario = s.id;
    btn.textContent = s.label;
    els.scenarioGrid.appendChild(btn);
  }

  function log(message, kind = 'info') {
    const line = document.createElement('div');
    line.className = `log-line log-${kind}`;
    const t = new Date().toLocaleTimeString();
    line.textContent = `[${t}] ${message}`;
    els.combatLog.prepend(line);
    while (els.combatLog.children.length > 40) {
      els.combatLog.removeChild(els.combatLog.lastChild);
    }
  }

  function renderFighter(fighter, mode) {
    if (!fighter) {
      els.fighterPanel.innerHTML = '';
      return;
    }
    const style = resolveFightingStyle(fighter);
    const kit = getKit(style);
    const res = fighter.classResource;
    const pct = res.max > 0 ? Math.round((res.value / res.max) * 100) : 0;
    const high = isOnHighGround(fighter.position);

    els.fighterPanel.innerHTML = `
      <div class="panel-title">Active Fighter</div>
      <div class="fighter-name" style="color:${fighter.color}">${fighter.name}</div>
      <div class="id-row">
        <span class="chip role">Role: ${fighter.role}</span>
        <span class="chip style">Style: ${kit?.displayName ?? style}</span>
      </div>
      <div class="meter-row">
        <span>HP</span>
        <div class="meter"><div class="meter-fill hp" style="width:${(fighter.hp / fighter.maxHp) * 100}%"></div></div>
        <span class="meter-val">${Math.ceil(fighter.hp)}/${fighter.maxHp}</span>
      </div>
      <div class="meter-row">
        <span>${res.id}</span>
        <div class="meter"><div class="meter-fill res" style="width:${pct}%;background:${fighter.color}"></div></div>
        <span class="meter-val">${formatRes(res)}</span>
      </div>
      <div class="meta-row">
        Band: <strong>${kit?.engagementBand ?? '?'}</strong>
        · Combo: <strong>${kit?.defaultComboTag ?? '?'}</strong>
        ${high ? '· <span class="high-ground">HIGH GROUND</span>' : ''}
        ${res.stanceActive ? '· <span class="stance">RIPOSTE</span>' : ''}
        ${mode === 'turn-based' ? '· <span class="tb">TB</span>' : ''}
      </div>
    `;
  }

  function formatRes(res) {
    if (!res) return '—';
    if (res.max <= 8) return `${Math.floor(res.value)}/${res.max}`;
    return `${Math.floor(res.value)}`;
  }

  function renderSlots(fighter, mode) {
    if (!fighter) {
      els.slotsPanel.innerHTML = '';
      return;
    }
    const slots = getFighterAttackSlots(fighter);
    const keys = ['J', 'K', 'L', 'I'];
    els.slotsPanel.innerHTML = `
      <div class="panel-title">Style Slots (not ship role)</div>
      <div class="slots">
        ${keys
          .map((k) => {
            const p = slots[k];
            const cd = fighter.cooldowns?.[p?.id] ?? 0;
            const cdLabel =
              cd > 0
                ? mode === 'turn-based'
                  ? `${cd}t`
                  : `${cd.toFixed(1)}s`
                : 'ready';
            return `
              <div class="slot ${cd > 0 ? 'on-cd' : ''}">
                <div class="slot-key">${k}</div>
                <div class="slot-body">
                  <div class="slot-name">${p?.name ?? '—'}</div>
                  <div class="slot-meta">${p?.comboTag ?? p?.kitSlot ?? ''} · ${cdLabel}</div>
                </div>
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  function renderParty(fighters, activeId) {
    els.partyPanel.innerHTML = `
      <div class="panel-title">Party (1–3 swap)</div>
      <div class="party-list">
        ${fighters
          .map((f, i) => {
            const kit = getKit(resolveFightingStyle(f));
            const active = f.id === activeId ? 'active' : '';
            const dead = f.hp <= 0 ? 'dead' : '';
            return `
              <div class="party-card ${active} ${dead}">
                <div class="party-idx">${i + 1}</div>
                <div>
                  <div class="party-name" style="color:${f.color}">${f.name}</div>
                  <div class="party-sub">${f.role} · ${kit?.displayName ?? ''}</div>
                  <div class="mini-meter"><div style="width:${(f.hp / f.maxHp) * 100}%;background:${f.color}"></div></div>
                </div>
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  function setMode(mode) {
    els.modePill.textContent = mode === 'turn-based' ? 'TURN-BASED' : 'OPEN-WORLD';
    els.modePill.dataset.mode = mode;
  }

  function setHandoff(report) {
    if (!report) {
      els.handoffInspector.textContent = 'No handoff yet. Press Tab mid-fight.';
      return;
    }
    const lines = [];
    lines.push(`Direction: ${report.direction}`);
    lines.push('--- PRE ---');
    for (const f of report.pre.fighters) {
      lines.push(formatSnap(f));
    }
    lines.push('--- POST ---');
    for (const f of report.post.fighters) {
      lines.push(formatSnap(f));
    }
    if (report.parity) {
      lines.push(`Parity: ${report.parity.ok ? 'OK' : 'FAIL'}`);
      if (!report.parity.ok) lines.push(...report.parity.errors);
    }
    els.handoffInspector.textContent = lines.join('\n');
  }

  function formatSnap(f) {
    const statuses = Object.keys(f.statuses || {}).join(',') || 'none';
    const cds = Object.entries(f.cooldowns || {})
      .map(([k, v]) => `${k.split('pwr-')[1] || k}:${typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(1)) : v}`)
      .join(',') || 'none';
    return `${f.name} role=${f.role} style=${f.fightingStyle} HP=${f.hp} res=${f.classResource?.value}/${f.classResource?.max} statuses=[${statuses}] cd=[${cds}] pos=(${f.position.x.toFixed(1)},${f.position.y.toFixed(1)},${f.position.z.toFixed(1)}) react=${f.reactionAvailable}`;
  }

  function setActiveScenario(id) {
    for (const btn of els.scenarioGrid.querySelectorAll('.scenario-btn')) {
      btn.classList.toggle('active', btn.dataset.scenario === id);
    }
  }

  function bind({ onScenario, onModeToggle, onReset, onDecouple }) {
    els.scenarioGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-scenario]');
      if (!btn) return;
      onScenario?.(btn.dataset.scenario);
    });
    els.modeToggleBtn.addEventListener('click', () => onModeToggle?.());
    els.resetBtn.addEventListener('click', () => onReset?.());
    els.decoupleToggle.addEventListener('change', () => {
      onDecouple?.(els.decoupleToggle.checked);
    });
  }

  function setDecoupleChecked(v) {
    els.decoupleToggle.checked = Boolean(v);
  }

  return {
    log,
    renderFighter,
    renderSlots,
    renderParty,
    setMode,
    setHandoff,
    setActiveScenario,
    setDecoupleChecked,
    bind,
    els,
  };
}
