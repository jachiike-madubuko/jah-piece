/**
 * HUD: role vs style controls, aim mode, weapon type, scenarios,
 * Mode Handoff Inspector, and combat log.
 */

import {
  resolveFightingStyle,
  getKit,
  getFighterAttackSlots,
  isOnHighGround,
  isRoleStyleMismatched,
  SHIP_ROLES,
  PROTO_FIGHTING_STYLES,
  WEAPON_TYPES,
  AIM_MODES,
  STRIKE_SHAPE_MODES,
  STYLE_LABELS,
  defaultRoleForStyle,
  ROLE_TO_DEFAULT_STYLE,
  resolveStrikeProfile,
  getSlotPower,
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
      <div class="panel identity-panel">
        <div class="panel-title">Role vs Fighting Style</div>
        <div class="seg" id="coupleSeg">
          <button type="button" class="seg-btn active" data-couple="coupled">Coupled (1-to-1)</button>
          <button type="button" class="seg-btn" data-couple="decoupled">Decoupled (custom)</button>
        </div>
        <label class="field">
          <span>Ship Role</span>
          <select id="roleSelect"></select>
        </label>
        <label class="field">
          <span>Fighting Style</span>
          <select id="styleSelect"></select>
        </label>
        <div id="mismatchBadge" class="mismatch-badge hidden">Ship job ≠ combat kit</div>
        <div class="panel-title tight">Aim Mode (R)</div>
        <div class="seg" id="aimSeg">
          <button type="button" class="seg-btn active" data-aim="free-aim">Free Aim</button>
          <button type="button" class="seg-btn" data-aim="target-lock">Target Lock</button>
        </div>
        <div class="aim-actions">
          <button type="button" class="btn btn-mini" id="cycleLockBtn">Cycle Lock (Q/E)</button>
          <div id="lockReadout" class="lock-readout">No lock</div>
        </div>
        <div class="panel-title tight">Weapon Reach</div>
        <label class="field">
          <span>Weapon</span>
          <select id="weaponSelect"></select>
        </label>
        <div class="panel-title tight">Strike Shape</div>
        <div class="seg seg-3" id="strikeSeg">
          <button type="button" class="seg-btn active" data-strike="auto">Auto</button>
          <button type="button" class="seg-btn" data-strike="wide">Wide Arc</button>
          <button type="button" class="seg-btn" data-strike="narrow">Narrow</button>
        </div>
        <div id="weaponReach" class="weapon-reach"></div>
      </div>
      <div class="panel party-panel" id="partyPanel"></div>
    </div>

    <div class="hud-right">
      <div class="panel scenarios-panel">
        <div class="panel-title">Scenarios</div>
        <div class="scenario-grid" id="scenarioGrid"></div>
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
      <div class="hint">WASD · J/K/L/I · Dodge Space · Swap 1–3 · Aim R · Lock Q/E · Click enemy · Tab mode</div>
    </div>
  `;

  const els = {
    modePill: root.querySelector('#modePill'),
    fighterPanel: root.querySelector('#fighterPanel'),
    slotsPanel: root.querySelector('#slotsPanel'),
    partyPanel: root.querySelector('#partyPanel'),
    scenarioGrid: root.querySelector('#scenarioGrid'),
    modeToggleBtn: root.querySelector('#modeToggleBtn'),
    resetBtn: root.querySelector('#resetBtn'),
    handoffInspector: root.querySelector('#handoffInspector'),
    combatLog: root.querySelector('#combatLog'),
    roleSelect: root.querySelector('#roleSelect'),
    styleSelect: root.querySelector('#styleSelect'),
    weaponSelect: root.querySelector('#weaponSelect'),
    weaponReach: root.querySelector('#weaponReach'),
    mismatchBadge: root.querySelector('#mismatchBadge'),
    coupleSeg: root.querySelector('#coupleSeg'),
    aimSeg: root.querySelector('#aimSeg'),
    cycleLockBtn: root.querySelector('#cycleLockBtn'),
    lockReadout: root.querySelector('#lockReadout'),
    strikeSeg: root.querySelector('#strikeSeg'),
  };

  for (const role of SHIP_ROLES) {
    const opt = document.createElement('option');
    opt.value = role;
    const def = ROLE_TO_DEFAULT_STYLE[role];
    opt.textContent = def ? `${role} → ${def}` : role;
    els.roleSelect.appendChild(opt);
  }
  for (const style of PROTO_FIGHTING_STYLES) {
    const opt = document.createElement('option');
    opt.value = style;
    opt.textContent = STYLE_LABELS[style] || style;
    els.styleSelect.appendChild(opt);
  }
  for (const w of Object.values(WEAPON_TYPES)) {
    const opt = document.createElement('option');
    opt.value = w.id;
    opt.textContent = `${w.label} (${w.reach}u)`;
    els.weaponSelect.appendChild(opt);
  }

  const SCENARIOS = [
    { id: 'trio', label: 'Core Trio' },
    { id: 'full-eight', label: 'Swap Any Style' },
    { id: 'duo', label: 'Twin-Tide + Crow\'s Nest' },
    { id: 'solo-bladesman', label: 'Solo Twin-Tide' },
    { id: 'solo-marksman', label: "Solo Crow's Nest" },
    { id: 'solo-shanty', label: 'Solo Shanty' },
    { id: 'decoupled', label: 'Start Decoupled' },
  ];

  for (const s of SCENARIOS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn scenario-btn';
    btn.dataset.scenario = s.id;
    btn.textContent = s.label;
    els.scenarioGrid.appendChild(btn);
  }

  let suppressChange = false;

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

  function renderFighter(fighter, mode, extras = {}) {
    if (!fighter) {
      els.fighterPanel.innerHTML = '';
      return;
    }
    const style = resolveFightingStyle(fighter);
    const kit = getKit(style);
    const res = fighter.classResource;
    const pct = res.max > 0 ? Math.round((res.value / res.max) * 100) : 0;
    const high = isOnHighGround(fighter.position);
    const mismatched = isRoleStyleMismatched(fighter);
    const weapon = WEAPON_TYPES[fighter.weaponType] || WEAPON_TYPES.sword;

    els.fighterPanel.innerHTML = `
      <div class="panel-title">Active Fighter</div>
      <div class="fighter-name" style="color:${fighter.color}">${fighter.name}</div>
      <div class="id-row">
        <span class="chip role">Role: ${fighter.role}</span>
        <span class="chip style">Style: ${kit?.displayName ?? style}</span>
        ${mismatched ? '<span class="chip mismatch">Ship job ≠ combat kit</span>' : '<span class="chip ok">Coupled match</span>'}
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
        · Weapon: <strong>${weapon.label}</strong>
        ${high ? '· <span class="high-ground">HIGH GROUND</span>' : ''}
        ${res.stanceActive ? '· <span class="stance">RIPOSTE</span>' : ''}
        ${mode === 'turn-based' ? '· <span class="tb">TB</span>' : ''}
        ${extras.aimMode === AIM_MODES.LOCK ? '· <span class="tb">LOCK</span>' : '· <span class="high-ground">FREE AIM</span>'}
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
            const mis = isRoleStyleMismatched(f) ? ' · ≠' : '';
            return `
              <div class="party-card ${active} ${dead}">
                <div class="party-idx">${i + 1}</div>
                <div>
                  <div class="party-name" style="color:${f.color}">${f.name}</div>
                  <div class="party-sub">${f.role} · ${kit?.displayName ?? ''}${mis}</div>
                  <div class="mini-meter"><div style="width:${(f.hp / f.maxHp) * 100}%;background:${f.color}"></div></div>
                </div>
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  function syncIdentityControls(fighter, couplingMode, strikeShapeMode = STRIKE_SHAPE_MODES.AUTO) {
    if (!fighter) return;
    suppressChange = true;
    els.roleSelect.value = fighter.role;
    els.styleSelect.value = resolveFightingStyle(fighter);
    els.weaponSelect.value = fighter.weaponType || 'sword';
    const mismatched = isRoleStyleMismatched(fighter);
    els.mismatchBadge.classList.toggle('hidden', !mismatched);
    if (mismatched) {
      const expected = defaultRoleForStyle(resolveFightingStyle(fighter));
      els.mismatchBadge.textContent = `Ship job ≠ combat kit (style default role: ${expected})`;
    }
    const basic = getSlotPower(resolveFightingStyle(fighter), 'J');
    const profile = resolveStrikeProfile(
      fighter.weaponType || 'sword',
      strikeShapeMode,
      basic,
    );
    els.weaponReach.textContent = `${profile.label} · ${profile.reach.toFixed(2)}u / ${profile.arcDegrees}°`;
    for (const btn of els.coupleSeg.querySelectorAll('.seg-btn')) {
      btn.classList.toggle('active', btn.dataset.couple === couplingMode);
    }
    for (const btn of els.strikeSeg.querySelectorAll('.seg-btn')) {
      btn.classList.toggle('active', btn.dataset.strike === strikeShapeMode);
    }
    suppressChange = false;
  }

  function setAimModeUI(aimMode) {
    for (const btn of els.aimSeg.querySelectorAll('.seg-btn')) {
      btn.classList.toggle('active', btn.dataset.aim === aimMode);
    }
  }

  function setStrikeShapeUI(mode) {
    for (const btn of els.strikeSeg.querySelectorAll('.seg-btn')) {
      btn.classList.toggle('active', btn.dataset.strike === mode);
    }
  }

  function setLockReadout(enemy) {
    els.lockReadout.textContent = enemy
      ? `Locked: ${enemy.name} (${Math.ceil(enemy.hp)} HP)`
      : 'No lock';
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
    for (const f of report.pre.fighters) lines.push(formatSnap(f));
    lines.push('--- POST ---');
    for (const f of report.post.fighters) lines.push(formatSnap(f));
    if (report.parity) {
      lines.push(`Parity: ${report.parity.ok ? 'OK' : 'FAIL'}`);
      if (!report.parity.ok) lines.push(...report.parity.errors);
    }
    els.handoffInspector.textContent = lines.join('\n');
  }

  function formatSnap(f) {
    const statuses = Object.keys(f.statuses || {}).join(',') || 'none';
    const cds =
      Object.entries(f.cooldowns || {})
        .map(
          ([k, v]) =>
            `${k.split('pwr-')[1] || k}:${typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(1)) : v}`,
        )
        .join(',') || 'none';
    return `${f.name} role=${f.role} style=${f.fightingStyle} HP=${f.hp} res=${f.classResource?.value}/${f.classResource?.max} statuses=[${statuses}] cd=[${cds}] pos=(${f.position.x.toFixed(1)},${f.position.y.toFixed(1)},${f.position.z.toFixed(1)}) react=${f.reactionAvailable}`;
  }

  function setActiveScenario(id) {
    for (const btn of els.scenarioGrid.querySelectorAll('.scenario-btn')) {
      btn.classList.toggle('active', btn.dataset.scenario === id);
    }
  }

  function bind(handlers) {
    els.scenarioGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-scenario]');
      if (!btn) return;
      handlers.onScenario?.(btn.dataset.scenario);
    });
    els.modeToggleBtn.addEventListener('click', () => handlers.onModeToggle?.());
    els.resetBtn.addEventListener('click', () => handlers.onReset?.());
    els.cycleLockBtn.addEventListener('click', () => handlers.onCycleLock?.(1));

    els.coupleSeg.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-couple]');
      if (!btn) return;
      handlers.onCouplingMode?.(btn.dataset.couple);
    });
    els.aimSeg.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-aim]');
      if (!btn) return;
      handlers.onAimMode?.(btn.dataset.aim);
    });
    els.strikeSeg.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-strike]');
      if (!btn) return;
      handlers.onStrikeShape?.(btn.dataset.strike);
    });

    els.roleSelect.addEventListener('change', () => {
      if (suppressChange) return;
      handlers.onRoleChange?.(els.roleSelect.value);
    });
    els.styleSelect.addEventListener('change', () => {
      if (suppressChange) return;
      handlers.onStyleChange?.(els.styleSelect.value);
    });
    els.weaponSelect.addEventListener('change', () => {
      if (suppressChange) return;
      handlers.onWeaponChange?.(els.weaponSelect.value);
    });
  }

  return {
    log,
    renderFighter,
    renderSlots,
    renderParty,
    syncIdentityControls,
    setAimModeUI,
    setStrikeShapeUI,
    setLockReadout,
    setMode,
    setHandoff,
    setActiveScenario,
    bind,
    els,
  };
}
