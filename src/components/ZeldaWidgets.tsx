import React from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudLightning,
  CloudRain,
  Compass,
  EyeOff,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { computeHeartContainers, HeartSegment } from '../game/zeldaMenu';
import { getStealthReadout } from '../game/uiPreferences';
import { SEASON_PALETTES } from '../game/worldMath';
import type { SeasonId, WeatherState } from '../data/schema';

/** Crisp Breath of the Wild-style Heart Container SVG (Full, 3/4, Half, 1/4, Empty) */
function HeartSvg({ state, size = 18 }: { state: HeartSegment['state']; size?: number }) {
  const clipWidth =
    state === 'full'
      ? 24
      : state === 'three-quarter'
        ? 17
        : state === 'half'
          ? 12
          : state === 'quarter'
            ? 7
            : 0;
  const uid = React.useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0 drop-shadow-[0_1.5px_2px_rgba(4,10,18,0.92)]"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={uid}>
          <rect x="0" y="0" width={clipWidth} height="24" />
        </clipPath>
      </defs>
      {/* Empty hollow socket */}
      <path
        d="M12 21.1C11.6 20.8 2.6 14.8 2.6 8.6C2.6 5.3 5.2 2.8 8.3 2.8C10.1 2.8 11.4 3.7 12 4.9C12.6 3.7 13.9 2.8 15.7 2.8C18.8 2.8 21.4 5.3 21.4 8.6C21.4 14.8 12.4 20.8 12 21.1Z"
        fill="rgba(10, 18, 28, 0.72)"
        stroke="rgba(16, 26, 38, 0.95)"
        strokeWidth="2.1"
      />
      {/* Active crimson heart fill */}
      {clipWidth > 0 && (
        <g clipPath={`url(#${uid})`}>
          <path
            d="M12 21.1C11.6 20.8 2.6 14.8 2.6 8.6C2.6 5.3 5.2 2.8 8.3 2.8C10.1 2.8 11.4 3.7 12 4.9C12.6 3.7 13.9 2.8 15.7 2.8C18.8 2.8 21.4 5.3 21.4 8.6C21.4 14.8 12.4 20.8 12 21.1Z"
            fill="#ef3d3a"
            stroke="#3a0d10"
            strokeWidth="1.6"
          />
          {/* Specular highlight glint */}
          <ellipse cx="7.4" cy="7.3" rx="2.1" ry="1.3" transform="rotate(-24 7.4 7.3)" fill="#ff9e9b" opacity="0.72" />
        </g>
      )}
    </svg>
  );
}

/**
 * Floating Breath of the Wild Vitality Hearts row with compact numeric HP clarity.
 */
export function ZeldaHeartsRow({
  hp,
  maxHp,
  size = 18,
  showNumeric = true,
  className = '',
}: {
  hp: number;
  maxHp: number;
  size?: number;
  showNumeric?: boolean;
  className?: string;
}) {
  const { hearts, lowHealth } = computeHeartContainers(hp, maxHp, 10);
  return (
    <div
      data-testid="zelda-hearts-row"
      aria-label={`Health ${hp} of ${maxHp}`}
      className={`inline-flex items-center gap-1 ${className}`}
    >
      <div className="flex items-center gap-[3px]">
        {hearts.map((h) => (
          <HeartSvg key={h.index} state={h.state} size={size} />
        ))}
      </div>
      {showNumeric && (
        <span
          className={`ml-1.5 font-mono-num text-xs font-bold hud-text-shadow whitespace-nowrap ${
            lowHealth ? 'text-[#ff8a80]' : 'text-[#f7eed9]'
          }`}
        >
          {Math.ceil(hp)}/{maxHp}
        </span>
      )}
    </div>
  );
}

/**
 * Authentic Breath of the Wild Circular Radial Stamina Wheel SVG.
 * Auto-hides cleanly when full during calm exploration, and pops beside the character on drain/combat.
 */
export function ZeldaStaminaWheel({
  stamina,
  maxStamina,
  size = 44,
  visible = true,
  className = '',
}: {
  stamina: number;
  maxStamina: number;
  size?: number;
  visible?: boolean;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(1, stamina / Math.max(1, maxStamina)));
  const r = 14;
  const c = 2 * Math.PI * r;
  const dashOffset = c * (1 - pct);
  const strokeColor = pct <= 0.2 ? '#ef4444' : pct <= 0.4 ? '#f59e0b' : '#2ee86c';

  return (
    <div
      data-testid="zelda-stamina-wheel"
      aria-label={`Stamina ${Math.round(pct * 100)}%`}
      className={`transition-opacity duration-200 ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'} ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
      >
        <circle cx="20" cy="20" r="18" fill="rgba(8, 16, 24, 0.78)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
        <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="6.5" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6.5"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          strokeLinecap="butt"
          transform="rotate(-90 20 20)"
        />
        <circle cx="20" cy="20" r="7.5" fill="rgba(8, 16, 24, 0.92)" />
      </svg>
    </div>
  );
}

/**
 * PlayStation DualSense / Keyboard Keycap Glyph badge styled after BOTW's crisp dark-circle prompts.
 */
export function ControllerKeyGlyph({
  label,
  isGamepad,
  tone = 'light',
}: {
  label: string;
  isGamepad: boolean;
  tone?: 'light' | 'accent';
}) {
  const isFaceSymbol = isGamepad && ['✕', '○', '□', '△'].includes(label);
  const faceColor =
    label === '✕'
      ? 'text-[#7dd3fc]'
      : label === '○'
        ? 'text-[#fda4af]'
        : label === '□'
          ? 'text-[#f0abfc]'
          : label === '△'
            ? 'text-[#6ee7b7]'
            : 'text-[#f7eed9]';

  return (
    <span
      className={`inline-flex items-center justify-center font-mono-num font-bold text-xs leading-none shrink-0 ${
        isFaceSymbol
          ? `w-6 h-6 rounded-full bg-[#121a22] border border-white/55 ${faceColor}`
          : tone === 'accent'
            ? 'min-w-[24px] h-6 px-1.5 rounded bg-[#f7eed9] text-[#0c1a27] border border-[#e7be5d]'
            : 'min-w-[24px] h-6 px-1.5 rounded bg-[#14202b] text-[#f7eed9] border border-white/40'
      }`}
    >
      {label}
    </span>
  );
}

/**
 * Breath of the Wild Contextual World Prompt (Image 2 style):
 * Ghosted 4-button PlayStation diamond (when gamepad active) + crisp primary action button + verb!
 */
export function ZeldaContextPrompt({
  badge,
  label,
  sublabel,
  isGamepad,
  onClick,
}: {
  badge: string;
  label: string;
  sublabel?: string;
  isGamepad: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      data-testid="zelda-context-prompt"
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className="pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#09131d]/82 hover:bg-[#122436]/92 border border-white/25 hover:border-[#f4c96b] shadow-[0_8px_24px_rgba(0,0,0,0.65)] cursor-pointer transition-colors"
    >
      {isGamepad ? (
        <span className="relative inline-flex items-center justify-center w-9 h-9 shrink-0">
          {/* Ghosted PlayStation diamond cluster like BOTW Image 2 */}
          <span aria-hidden="true" className="absolute -top-0.5 text-[9px] text-white/30 font-bold">△</span>
          <span aria-hidden="true" className="absolute -left-0.5 text-[9px] text-white/30 font-bold">□</span>
          <span aria-hidden="true" className="absolute -right-0.5 text-[9px] text-white/30 font-bold">○</span>
          <span
            data-testid="hud-interact-badge"
            className="w-7 h-7 rounded-full bg-[#f7eed9] text-[#09131d] font-mono-num font-extrabold text-sm flex items-center justify-center shadow"
          >
            {badge}
          </span>
        </span>
      ) : (
        <span
          data-testid="hud-interact-badge"
          className="min-w-[28px] h-7 px-2 rounded-md bg-[#f7eed9] text-[#09131d] font-mono-num font-extrabold text-xs flex items-center justify-center shadow"
        >
          {badge}
        </span>
      )}
      <div className="text-left leading-tight pr-1">
        <div className="text-sm font-semibold text-[#fff9eb] tracking-wide">{label}</div>
        {sublabel && <div className="text-xs text-[#c5d7e6]">{sublabel}</div>}
      </div>
    </button>
  );
}

/**
 * Exact Breath of the Wild Bottom-Right Environmental Stack tucked against the Circular Minimap:
 * - Circular Season / Temperature-style dial
 * - Circular Stealth / Noise waveform gauge (colorblind-safe icon + label)
 * - Compact Digital Time + Weather Strip
 */
export function ZeldaEnvTelemetryStack({
  timeLabel,
  weather,
  season,
  stealthAlertLevel,
  stealthCoverPct,
  showStealth,
}: {
  timeLabel: string;
  weather: WeatherState;
  season: SeasonId;
  stealthAlertLevel: 'hidden' | 'cautious' | 'compromised';
  stealthCoverPct: number;
  showStealth: boolean;
}) {
  const seasonPalette = SEASON_PALETTES[season];
  const stealth = getStealthReadout(stealthAlertLevel, stealthCoverPct);
  const waveColor =
    stealth.iconKind === 'spotted'
      ? '#ff6b6b'
      : stealth.iconKind === 'cautious'
        ? '#f6ad55'
        : '#a78bfa';

  const WeatherIcon =
    weather === 'squall'
      ? CloudLightning
      : weather === 'breezy'
        ? CloudRain
        : weather === 'fog'
          ? Cloud
          : Sun;

  // Needle angle by season for instant visual glance
  const needleAngle =
    season === 'winter' ? -55 : season === 'spring' ? -15 : season === 'summer' ? 35 : 5;

  return (
    <div
      data-testid="zelda-env-telemetry"
      className="flex flex-col items-end justify-end gap-1.5 pointer-events-none select-none"
    >
      {/* Season / Wind Circular Dial (BOTW Temperature Gauge slot) */}
      <div
        title={`Season: ${seasonPalette.label}`}
        className="w-8 h-8 rounded-full bg-[#09131d]/82 border border-white/25 flex items-center justify-center relative shadow"
      >
        <svg viewBox="0 0 32 32" className="w-7 h-7">
          <path d="M6 21 A10 10 0 0 1 14 7" fill="none" stroke="#60a5fa" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M14 7 A10 10 0 0 1 26 21" fill="none" stroke="#f59e0b" strokeWidth="2.6" strokeLinecap="round" />
          <g transform={`rotate(${needleAngle} 16 17)`}>
            <line x1="16" y1="17" x2="16" y2="8" stroke="#fff9eb" strokeWidth="2" strokeLinecap="round" />
          </g>
          <circle cx="16" cy="17" r="2.2" fill={seasonPalette.accent} />
        </svg>
      </div>

      {/* Stealth / Noise Waveform Gauge (BOTW Noise Indicator slot) */}
      {showStealth && (
        <div
          data-testid="hud-stealth-status"
          title={`Stealth: ${stealth.formatted}`}
          className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-0.5 rounded-full bg-[#09131d]/84 border border-white/25 shadow"
        >
          <span className={`inline-flex items-center gap-1 text-xs font-mono-num font-bold ${stealth.textClass}`}>
            {stealth.iconKind === 'spotted' ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : stealth.iconKind === 'cautious' ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>{stealth.stateLabel}</span>
          </span>
          {/* Waveform emblem */}
          <svg viewBox="0 0 24 18" className="w-5 h-4 shrink-0" aria-hidden="true">
            <polyline
              fill="none"
              stroke={waveColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={
                stealth.iconKind === 'spotted'
                  ? '1,9 4,2 7,16 10,3 13,15 16,2 19,16 23,9'
                  : stealth.iconKind === 'cautious'
                    ? '1,9 5,5 9,13 13,4 17,14 23,9'
                    : '1,9 6,7 12,11 18,8 23,9'
              }
            />
          </svg>
        </div>
      )}

      {/* Time + Weather Capsule (BOTW #4 Time + #5 Weather slot) */}
      <div className="flex flex-col items-end gap-0.5 bg-[#09131d]/82 border border-white/20 rounded-md px-2 py-1 shadow">
        <div className="flex items-center gap-1.5 text-xs font-mono-num font-bold text-[#f7eed9] leading-none">
          <span>{timeLabel}</span>
          <WeatherIcon className="w-3.5 h-3.5 text-[#f4c96b]" />
        </div>
        <div className="flex items-center gap-1 text-[11px] font-mono-num text-[#b8d4e6] leading-none">
          <Compass className="w-3 h-3 text-[#64e8dc]" />
          <span className="capitalize">{season}</span>
        </div>
      </div>
    </div>
  );
}
