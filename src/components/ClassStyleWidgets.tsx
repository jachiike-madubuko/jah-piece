import React from 'react';
import { ClassKitData, ClassResourceRuntime, StatusEffectId } from '../data/schema';

export const STATUS_BADGE_STYLES: Record<StatusEffectId, { label: string; cls: string }> = {
  burning: { label: 'BURN', cls: 'bg-[#5c1e12] text-[#ffb085] border-[#ea580c]/70' },
  stunned: { label: 'STUN', cls: 'bg-[#4f3b11] text-[#fde68a] border-[#eab308]/70' },
  bolstered: { label: 'BOLSTER', cls: 'bg-[#17403c] text-[#99f6e4] border-[#14b8a6]/70' },
  guarded: { label: 'GUARD', cls: 'bg-[#1c324a] text-[#bae6fd] border-[#38bdf8]/70' },
  bleeding: { label: 'BLEED', cls: 'bg-[#54141d] text-[#fda4af] border-[#e11d48]/70' },
  primed: { label: 'PRIMED', cls: 'bg-[#12334f] text-[#7dd3fc] border-[#38bdf8]/80' },
  marked: { label: 'MARKED', cls: 'bg-[#57290f] text-[#fdba74] border-[#f97316]/80' },
  resonating: { label: 'RESONATE', cls: 'bg-[#3b1c54] text-[#e9d5ff] border-[#a855f7]/80' },
  braced: { label: 'BRACED', cls: 'bg-[#453013] text-[#fcd34d] border-[#f59e0b]/80' },
};

function formatRoleLabel(role: string): string {
  return role
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function ClassStyleIdentityRow({
  role,
  kit,
  compact = false,
}: {
  role: string;
  kit: ClassKitData;
  compact?: boolean;
}) {
  const isMismatch = role !== kit.defaultShipRole;
  return (
    <div
      data-testid="class-style-identity"
      className={`flex flex-wrap items-center gap-1.5 ${compact ? 'text-[10px]' : 'text-[11px]'}`}
    >
      <span className="px-1.5 py-0.5 rounded-sm bg-[#102438] border border-[#3d607d]/60 text-[#9ec7d8] font-mono-num uppercase tracking-wider">
        Role: <strong className="text-[#e8f4fc]">{formatRoleLabel(role)}</strong>
      </span>
      <span
        className="px-1.5 py-0.5 rounded-sm bg-[#1a2434] border font-semibold tracking-wide text-[#f7eed9]"
        style={{ borderColor: `${kit.resource.color}88` }}
      >
        Style: <strong style={{ color: kit.resource.color }}>{kit.name}</strong>
      </span>
      {isMismatch && (
        <span
          data-testid="role-style-mismatch-badge"
          title={`Ship role (${formatRoleLabel(role)}) differs from default style role (${formatRoleLabel(kit.defaultShipRole)})`}
          className="px-1.5 py-0.5 rounded-sm bg-[#4a2810] border border-[#f59e0b] text-[#fde68a] font-mono-num text-[9.5px] uppercase tracking-wider"
        >
          Cross-Trained
        </span>
      )}
    </div>
  );
}

export function ClassResourceWidget({
  resource,
  compact = false,
}: {
  resource: ClassResourceRuntime;
  compact?: boolean;
}) {
  if (resource.kind === 'charges') {
    const filled = Math.floor(resource.value);
    const total = Math.max(1, Math.round(resource.max));
    return (
      <div data-testid="class-resource-widget" className="flex flex-col gap-0.5 min-w-[126px]">
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
          <span className="uppercase tracking-wider font-semibold" style={{ color: resource.color }}>
            {resource.label}
          </span>
          <span className="text-[#f5ebd6] font-bold">
            {filled}/{total}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className={`h-2 flex-1 rounded-xs border transition-colors ${
                i < filled ? 'border-[#fff6e5]/60' : 'bg-[#09131e] border-[#2c4357]'
              }`}
              style={i < filled ? { backgroundColor: resource.color } : undefined}
            />
          ))}
        </div>
      </div>
    );
  }

  if (resource.kind === 'beat-track') {
    const totalBeats = Math.max(1, Math.round(resource.max));
    const filledBeats = Math.floor(resource.value);
    const lowWarning = resource.decaying || resource.value <= 2;
    return (
      <div data-testid="class-resource-widget" className="flex flex-col gap-0.5 min-w-[144px]">
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
          <span
            className="uppercase tracking-wider font-semibold"
            style={{ color: lowWarning ? '#f59e0b' : resource.color }}
          >
            {resource.label} {resource.decaying ? '· DECAY' : ''}
          </span>
          <span className={`font-bold ${lowWarning ? 'text-[#fcd34d]' : 'text-[#f5ebd6]'}`}>
            {resource.value.toFixed(1)}/{totalBeats}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          {Array.from({ length: totalBeats }).map((_, i) => {
            const active = i < filledBeats;
            return (
              <span
                key={i}
                className={`h-2 flex-1 rounded-xs border transition-all ${
                  active
                    ? lowWarning
                      ? 'bg-[#f59e0b] border-[#fef08a] animate-pulse'
                      : 'border-[#f5d0fe]/70'
                    : 'bg-[#09131e] border-[#312645]'
                }`}
                style={active && !lowWarning ? { backgroundColor: resource.color } : undefined}
              />
            );
          })}
        </div>
      </div>
    );
  }

  // Standard 'meter' (Command, Heat, Brace Integrity, Stillness Focus)
  const pct = Math.max(0, Math.min(100, Math.round((resource.value / Math.max(1, resource.max)) * 100)));
  return (
    <div
      data-testid="class-resource-widget"
      className={`flex flex-col gap-0.5 ${compact ? 'min-w-[120px]' : 'min-w-[142px]'}`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
        <span className="uppercase tracking-wider font-semibold" style={{ color: resource.color }}>
          {resource.label}
        </span>
        <span className="text-[#f5ebd6] font-bold">
          {Math.floor(resource.value)}/{resource.max}
        </span>
      </div>
      <div className="h-2 rounded-xs bg-[#09131e] overflow-hidden border border-[#2d465c]">
        <div
          className="h-full transition-all duration-100"
          style={{ width: `${pct}%`, backgroundColor: resource.color }}
        />
      </div>
    </div>
  );
}
