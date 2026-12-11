import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  Clock,
  Compass,
  Dices,
  GitBranch,
  GitMerge,
  ShieldAlert,
  Ship,
  Skull,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { useGameStore } from '../game/store';
import {
  ESCAPE_BRANCH_ROLES,
  EscapeChartPoint,
  EscapeSelectableBranchRole,
  EscapeState,
  computeNavyThreatPct,
  computeTimeRemainingPct,
  evaluateBranchAffinity,
  getSquadStatModifier,
  projectChoiceOnChart,
} from '../game/escapeEngine';

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface InspectedChartNode {
  squadName: string;
  squadColor: string;
  point: EscapeChartPoint;
}

/**
 * Top full-width SVG Line Chart tracking BOTH:
 *  - Left Y-Axis: Crew Squad Route Progress (0% Boss Arena -> 100% Escape Ship Pier)
 *  - Right Y-Axis: Live Remaining Escape Time (100% -> 0%, updating 1Hz with the clock)
 *  - Dynamic Path Choice Projections: Hovering/focusing any D&D choice previews PASS & FAIL
 *    dashed vectors on both route progress and remaining time.
 */
function EscapeRouteLineChart({
  escapeState,
  hoveredChoiceId,
}: {
  escapeState: EscapeState;
  hoveredChoiceId: string | null;
}) {
  const [inspectedNode, setInspectedNode] = useState<InspectedChartNode | null>(null);

  const width = 940;
  const height = 166;
  const padL = 62;
  const padR = 64;
  const padT = 20;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const latestTurnObserved = Math.max(
    0,
    ...escapeState.squads.flatMap((s) => s.chartPoints.map((p) => p.turn)),
  );
  const projectedNextTurn = escapeState.turn;

  const maxTurnObserved = Math.max(
    6,
    projectedNextTurn + 1,
    latestTurnObserved + 1,
  );

  const xForTurn = (turn: number) => padL + (turn / maxTurnObserved) * plotW;
  const yForPct = (pct: number) => padT + (1 - Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const liveTimePct = computeTimeRemainingPct(
    escapeState.timeRemainingSeconds,
    escapeState.totalTimeSeconds,
  );
  const currentThreat = computeNavyThreatPct(
    escapeState.timeRemainingSeconds,
    escapeState.totalTimeSeconds,
    escapeState.wrongPaths,
  );

  // Build unified turn-by-turn Remaining Time Reserve & Navy Encirclement curves
  const timeByTurn = new Map<number, number>();
  const threatByTurn = new Map<number, number>();
  timeByTurn.set(0, 100);
  threatByTurn.set(0, 0);

  for (const sq of escapeState.squads) {
    for (const pt of sq.chartPoints) {
      timeByTurn.set(pt.turn, pt.timeRemainingPct);
      const prevThreat = threatByTurn.get(pt.turn) ?? 0;
      threatByTurn.set(pt.turn, Math.max(prevThreat, pt.navyThreat));
    }
  }

  // Live "NOW" point reflects every 1Hz clock tick cleanly at the leading edge
  const liveClockXTurn = Math.max(latestTurnObserved + 0.35, 0.35);
  const sortedTime = Array.from(timeByTurn.entries()).sort((a, b) => a[0] - b[0]);
  const timeCurvePts = [
    ...sortedTime.map(([t, pct]) => `${xForTurn(t).toFixed(1)},${yForPct(pct).toFixed(1)}`),
    `${xForTurn(liveClockXTurn).toFixed(1)},${yForPct(liveTimePct).toFixed(1)}`,
  ].join(' ');

  const sortedThreat = Array.from(threatByTurn.entries()).sort((a, b) => a[0] - b[0]);
  const threatCurveEntries: Array<[number, number]> = [
    ...sortedThreat,
    [liveClockXTurn, currentThreat],
  ];
  const threatPointsStr = threatCurveEntries
    .map(([t, pct]) => `${xForTurn(t).toFixed(1)},${yForPct(pct).toFixed(1)}`)
    .join(' ');
  const threatAreaStr =
    threatCurveEntries.length > 0
      ? `${xForTurn(threatCurveEntries[0][0]).toFixed(1)},${yForPct(0).toFixed(1)} ${threatPointsStr} ${xForTurn(threatCurveEntries[threatCurveEntries.length - 1][0]).toFixed(1)},${yForPct(0).toFixed(1)}`
      : '';

  const activeSquad =
    escapeState.squads[escapeState.activeSquadIndex] ?? escapeState.squads[0];
  const projection = useMemo(() => {
    if (!hoveredChoiceId || escapeState.outcome || escapeState.pendingArena) return null;
    return projectChoiceOnChart(escapeState, hoveredChoiceId);
  }, [escapeState, hoveredChoiceId]);

  const hoveredChoice = hoveredChoiceId
    ? escapeState.currentChoices.find((c) => c.id === hoveredChoiceId) ?? null
    : null;

  const yTicks = [
    { pct: 100, leftLabel: 'PIER 100%', rightLabel: formatClock(escapeState.totalTimeSeconds) },
    { pct: 75, leftLabel: 'GATE 75%', rightLabel: formatClock(escapeState.totalTimeSeconds * 0.75) },
    { pct: 50, leftLabel: 'FORK 50%', rightLabel: formatClock(escapeState.totalTimeSeconds * 0.5) },
    { pct: 25, leftLabel: 'LANE 25%', rightLabel: formatClock(escapeState.totalTimeSeconds * 0.25) },
    { pct: 0, leftLabel: 'ARENA 0%', rightLabel: '00:00' },
  ];

  const xTicks = Array.from({ length: maxTurnObserved + 1 }, (_, i) => i).filter(
    (t) => maxTurnObserved <= 10 || t % 2 === 0 || t === maxTurnObserved,
  );

  const timeStrokeColor = liveTimePct <= 25 ? '#ff7b70' : '#7cc7ff';

  return (
    <div data-testid="escape-route-chart" className="w-full">
      {/* Compact Legend Row — zero pill boxes, clean unboxed metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-[11px] text-[#b8cde0]">
        <div className="flex items-center gap-2 font-display font-bold text-[#f7eed9] tracking-wide">
          <Compass className="w-4 h-4 text-[#f4c96b]" />
          <span>Escape Route &amp; Time Reserve Chart</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-num">
          <span className="inline-flex items-center gap-1.5 text-[#f4c96b]">
            <span className="inline-block w-3 h-0.5 bg-[#f4c96b]" />
            {escapeState.squads[0]?.name ?? 'Main Crew'} ({escapeState.squads[0]?.progress ?? 0}%)
          </span>
          {escapeState.squads[1] && (
            <>
              <span aria-hidden="true" className="text-[#5e7488]">·</span>
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: escapeState.squads[1].color }}
              >
                <span
                  className="inline-block w-3 h-0.5"
                  style={{ backgroundColor: escapeState.squads[1].color }}
                />
                {escapeState.squads[1].name} ({escapeState.squads[1].progress}%)
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-[#5e7488]">·</span>
          <span className="inline-flex items-center gap-1.5" style={{ color: timeStrokeColor }}>
            <span
              className="inline-block w-3 h-0.5"
              style={{ backgroundColor: timeStrokeColor }}
            />
            Time Reserve ({formatClock(escapeState.timeRemainingSeconds)})
          </span>
          <span aria-hidden="true" className="text-[#5e7488]">·</span>
          <span className="inline-flex items-center gap-1.5 text-[#f2786d]">
            <span className="inline-block w-3 h-0.5 border-t border-dashed border-[#f2786d]" />
            Navy ({currentThreat}%)
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[142px] sm:h-[164px] rounded-lg bg-[#091522] border border-[#d4a24c]/30 block"
        role="img"
        aria-label="Escape route progress and remaining time line chart"
      >
        {/* Critical low-time danger band (<= 25% time reserve) */}
        <rect
          x={padL}
          y={yForPct(25)}
          width={plotW}
          height={yForPct(0) - yForPct(25)}
          fill="rgba(224, 82, 70, 0.06)"
        />

        {/* Horizontal gridlines + Dual Y-Axis Labels (Left: Route %, Right: Clock Time) */}
        {yTicks.map((tick) => {
          const y = yForPct(tick.pct);
          const isPier = tick.pct === 100;
          return (
            <g key={tick.pct}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={isPier ? '#f4c96b' : '#24415c'}
                strokeOpacity={isPier ? 0.65 : 0.48}
                strokeDasharray={isPier ? '6 4' : undefined}
                strokeWidth={isPier ? 1.4 : 1}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fill={isPier ? '#f4c96b' : '#8fa8be'}
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick.leftLabel}
              </text>
              <text
                x={width - padR + 8}
                y={y + 3}
                textAnchor="start"
                fill={tick.pct <= 25 ? '#f28479' : '#7cc7ff'}
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                opacity="0.88"
              >
                {tick.rightLabel}
              </text>
            </g>
          );
        })}

        {/* Vertical turn gridlines */}
        {xTicks.map((t) => {
          const x = xForTurn(t);
          const isNextProjected = Boolean(projection) && t === projectedNextTurn;
          return (
            <g key={t}>
              <line
                x1={x}
                y1={padT}
                x2={x}
                y2={height - padB}
                stroke={isNextProjected ? '#4fd1c5' : '#1b3146'}
                strokeOpacity={isNextProjected ? 0.45 : 0.55}
                strokeDasharray={isNextProjected ? '3 3' : undefined}
                strokeWidth="1"
              />
              <text
                x={x}
                y={height - 8}
                textAnchor="middle"
                fill={isNextProjected ? '#4fd1c5' : '#8fa8be'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {isNextProjected ? `T${t}*` : `T${t}`}
              </text>
            </g>
          );
        })}

        {/* Navy Encirclement Threat Area & Dashed Line */}
        {threatAreaStr && (
          <polygon points={threatAreaStr} fill="rgba(200, 66, 54, 0.13)" />
        )}
        {threatPointsStr && (
          <polyline
            points={threatPointsStr}
            fill="none"
            stroke="#e05246"
            strokeWidth="1.8"
            strokeDasharray="5 4"
            opacity="0.9"
          />
        )}

        {/* Live Remaining Time Reserve Curve (Sky Blue -> Crimson when critical) */}
        {timeCurvePts && (
          <g>
            <polyline
              points={timeCurvePts}
              fill="none"
              stroke={timeStrokeColor}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.9"
            />
            <circle
              cx={xForTurn(liveClockXTurn)}
              cy={yForPct(liveTimePct)}
              r="3.8"
              fill={timeStrokeColor}
              stroke="#091522"
              strokeWidth="1.5"
            />
            <text
              x={xForTurn(liveClockXTurn) + 7}
              y={Math.max(padT + 10, Math.min(height - padB - 4, yForPct(liveTimePct) + 3))}
              textAnchor="start"
              fill={timeStrokeColor}
              stroke="#091522"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatClock(escapeState.timeRemainingSeconds)}
            </text>
          </g>
        )}

        {/* Dynamic Hover/Focus Choice Projection Vectors (Pass & Fail Preview) */}
        {projection && activeSquad && (() => {
          const originTurn =
            activeSquad.chartPoints[activeSquad.chartPoints.length - 1]?.turn ?? 0;
          const xStart = xForTurn(originTurn);
          const yStart = yForPct(activeSquad.progress);
          const xEnd = xForTurn(projectedNextTurn);
          const yPass = yForPct(projection.passProgress);
          const yFail = yForPct(projection.failProgress);

          // Projected Time Reserve endpoints
          const xTimeStart = xForTurn(liveClockXTurn);
          const yTimeStart = yForPct(liveTimePct);
          const yTimePass = yForPct(projection.passTimePct);
          const yTimeFail = yForPct(projection.failTimePct);

          return (
            <g data-testid="escape-chart-projection">
              {/* Projected Time Reserve delta lines */}
              <line
                x1={xTimeStart}
                y1={yTimeStart}
                x2={xEnd}
                y2={yTimePass}
                stroke="#7cc7ff"
                strokeWidth="1.4"
                strokeDasharray="3 3"
                opacity="0.7"
              />
              <line
                x1={xTimeStart}
                y1={yTimeStart}
                x2={xEnd}
                y2={yTimeFail}
                stroke="#ff7b70"
                strokeWidth="1.2"
                strokeDasharray="2 3"
                opacity="0.55"
              />

              {/* Projected PASS route vector */}
              <line
                x1={xStart}
                y1={yStart}
                x2={xEnd}
                y2={yPass}
                stroke="#4fd1c5"
                strokeWidth="2.4"
                strokeDasharray="5 4"
              />
              <circle
                cx={xEnd}
                cy={yPass}
                r="4.5"
                fill="#091522"
                stroke="#4fd1c5"
                strokeWidth="2.2"
              />
              <text
                x={xEnd + 8}
                y={Math.max(padT + 10, yPass + 3)}
                textAnchor="start"
                fill="#4fd1c5"
                stroke="#091522"
                strokeWidth="3.5"
                paintOrder="stroke"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {projection.passLabel}
              </text>

              {/* Projected FAIL route vector */}
              <line
                x1={xStart}
                y1={yStart}
                x2={xEnd}
                y2={yFail}
                stroke="#ff7b70"
                strokeWidth="2"
                strokeDasharray="3 4"
                opacity="0.9"
              />
              <circle
                cx={xEnd}
                cy={yFail}
                r="4"
                fill="#091522"
                stroke="#ff7b70"
                strokeWidth="2"
              />
              <text
                x={xEnd + 8}
                y={Math.min(height - padB - 4, yFail + (Math.abs(yFail - yPass) < 14 ? 13 : 3))}
                textAnchor="start"
                fill="#ff8a80"
                stroke="#091522"
                strokeWidth="3.5"
                paintOrder="stroke"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {projection.failLabel}
              </text>
            </g>
          );
        })()}

        {/* Squad Progress Lines (Gold = Vanguard, Branch Role Color = Squad B) */}
        {escapeState.squads.map((sq) => {
          const ptsStr = sq.chartPoints
            .map((p) => `${xForTurn(p.turn).toFixed(1)},${yForPct(p.progress).toFixed(1)}`)
            .join(' ');
          const lastPt = sq.chartPoints[sq.chartPoints.length - 1];
          const needsHoldingSegment = lastPt && lastPt.turn < latestTurnObserved;

          return (
            <g key={sq.id}>
              <polyline
                points={ptsStr}
                fill="none"
                stroke={sq.color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {needsHoldingSegment && (
                <>
                  <line
                    x1={xForTurn(lastPt.turn)}
                    y1={yForPct(lastPt.progress)}
                    x2={xForTurn(latestTurnObserved)}
                    y2={yForPct(lastPt.progress)}
                    stroke={sq.color}
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    opacity="0.65"
                  />
                  <circle
                    cx={xForTurn(latestTurnObserved)}
                    cy={yForPct(lastPt.progress)}
                    r="4"
                    fill="#091522"
                    stroke={sq.color}
                    strokeWidth="2"
                  />
                </>
              )}
              {sq.chartPoints.map((pt, idx) => {
                const cx = xForTurn(pt.turn);
                const cy = yForPct(pt.progress);
                const isLatest = idx === sq.chartPoints.length - 1;
                const isInspected =
                  inspectedNode?.squadName === sq.name &&
                  inspectedNode.point.turn === pt.turn &&
                  inspectedNode.point.label === pt.label;
                const fillColor =
                  pt.marker === 'wrong_path' || pt.marker === 'vice_admiral'
                    ? '#e05246'
                    : pt.marker === 'split' || pt.marker === 'scout_beacon'
                      ? '#4fd1c5'
                      : pt.marker === 'decoy_clear'
                        ? '#c084fc'
                        : pt.marker === 'marine_fight'
                          ? '#f59e0b'
                          : sq.color;

                const markerTag =
                  pt.marker === 'wrong_path'
                    ? { text: 'WRONG', color: '#ff9b93', dy: -11 }
                    : pt.marker === 'vice_admiral'
                      ? { text: 'V. ADMIRAL', color: '#ff7b70', dy: -11 }
                      : pt.marker === 'scout_beacon'
                        ? { text: 'BEACON', color: '#4fd1c5', dy: -11 }
                        : pt.marker === 'decoy_clear'
                          ? { text: 'DECOY -1', color: '#d8b4fe', dy: -11 }
                          : pt.marker === 'split' && sq.id === 'flank'
                            ? { text: 'BRANCH', color: sq.color, dy: 13 }
                            : null;

                return (
                  <g
                    key={`${sq.id}-${idx}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${sq.name} Turn ${pt.turn}: ${pt.label} (${pt.progress}% route, ${formatClock(pt.timeRemainingSeconds)} left)`}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() =>
                      setInspectedNode({ squadName: sq.name, squadColor: sq.color, point: pt })
                    }
                    onClick={() =>
                      setInspectedNode({ squadName: sq.name, squadColor: sq.color, point: pt })
                    }
                    onFocus={() =>
                      setInspectedNode({ squadName: sq.name, squadColor: sq.color, point: pt })
                    }
                  >
                    {(isLatest && !needsHoldingSegment) || isInspected ? (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isInspected ? 9.5 : 8}
                        fill="none"
                        stroke={isInspected ? '#ffffff' : sq.color}
                        strokeWidth={isInspected ? 1.8 : 1.4}
                        opacity="0.8"
                      />
                    ) : null}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={pt.marker === 'vice_admiral' ? 5.5 : isLatest ? 4.8 : 3.8}
                      fill={fillColor}
                      stroke="#091522"
                      strokeWidth="1.5"
                    />
                    {markerTag && (
                      <text
                        x={pt.marker === 'split' ? cx + 7 : cx}
                        y={cy + markerTag.dy}
                        textAnchor={pt.marker === 'split' ? 'start' : 'middle'}
                        fill={markerTag.color}
                        stroke="#091522"
                        strokeWidth="3.5"
                        paintOrder="stroke"
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {markerTag.text}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* Dynamic Chart Inspector Footer — previews hovered path OR inspected turn node */}
      <div
        data-testid="escape-chart-inspector"
        className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#b8cde0] min-h-[18px]"
      >
        {projection && hoveredChoice ? (
          <div className="flex flex-wrap items-center gap-2 text-[#e9f5ff]">
            <span className="text-[#4fd1c5] font-bold">Path Preview:</span>
            <span className="font-sans font-semibold text-[#f7eed9]">{hoveredChoice.title}</span>
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="text-[#f4c96b]">{projection.passChancePct}% Pass</span>
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="text-[#4fd1c5]">
              Pass → {projection.passProgress}% ({formatClock(projection.passTimeRemainingSeconds)})
            </span>
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="text-[#ff8a80]">
              Fail → {projection.failProgress}% ({formatClock(projection.failTimeRemainingSeconds)})
            </span>
          </div>
        ) : inspectedNode ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold" style={{ color: inspectedNode.squadColor }}>
              T{inspectedNode.point.turn} · {inspectedNode.squadName}
            </span>
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="font-sans text-[#f7eed9]">{inspectedNode.point.label}</span>
            {inspectedNode.point.d20Total !== undefined && inspectedNode.point.dc !== undefined && (
              <>
                <span aria-hidden="true" className="text-[#5e7488]">·</span>
                <span className="text-[#f4c96b]">
                  Roll {inspectedNode.point.d20Total} vs DC {inspectedNode.point.dc}
                </span>
              </>
            )}
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="text-[#7cc7ff]">
              {formatClock(inspectedNode.point.timeRemainingSeconds)} left
            </span>
          </div>
        ) : (
          <div className="text-[#9eb4c7] font-sans">
            Hover a path choice below to project Pass/Fail curves, or select any turn node to inspect history.
          </div>
        )}

        {/* Active Cross-Squad Synergy Callout */}
        {(escapeState.scoutBeaconForSquadId || escapeState.shipCoveringFireActive) && (
          <div className="flex items-center gap-2 text-[#4fd1c5] font-semibold">
            {escapeState.scoutBeaconForSquadId && (
              <span>
                Scout Beacon Active (-{escapeState.scoutBeaconBonusDc} DC for{' '}
                {escapeState.scoutBeaconForSquadId === 'vanguard' ? 'Squad A' : 'Squad B'})
              </span>
            )}
            {escapeState.shipCoveringFireActive && (
              <span className="text-[#f4c96b]">Ship Covering Fire (+2 Rolls)</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function EscapeHud() {
  const phase = useGameStore((s) => s.phase);
  const escapeState = useGameStore((s) => s.escapeState);
  const chooseEscapeAction = useGameStore((s) => s.chooseEscapeAction);
  const splitEscapeCrewAction = useGameStore((s) => s.splitEscapeCrewAction);
  const setEscapeBranchRoleAction = useGameStore((s) => s.setEscapeBranchRoleAction);
  const regroupEscapeCrewAction = useGameStore((s) => s.regroupEscapeCrewAction);
  const launchEscapeArenaBattle = useGameStore((s) => s.launchEscapeArenaBattle);
  const tickEscapeTimer = useGameStore((s) => s.tickEscapeTimer);
  const finishEscapeSequence = useGameStore((s) => s.finishEscapeSequence);
  const retryIslandEscape = useGameStore((s) => s.retryIslandEscape);

  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [selectedFlankIds, setSelectedFlankIds] = useState<string[]>([]);
  const [selectedBranchRole, setSelectedBranchRole] =
    useState<EscapeSelectableBranchRole>('rearguard_stall');
  const [hoveredChoiceId, setHoveredChoiceId] = useState<string | null>(null);

  // Live 1Hz escape countdown while in Escape Mode (paused only on terminal outcome or pending ambush modal)
  useEffect(() => {
    if (phase !== 'escape' || !escapeState || escapeState.outcome || escapeState.pendingArena) {
      return;
    }
    const id = window.setInterval(() => {
      tickEscapeTimer(1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, escapeState, tickEscapeTimer]);

  // Clear stale hover choice when turn rotates
  useEffect(() => {
    setHoveredChoiceId(null);
  }, [escapeState?.turn, escapeState?.activeSquadIndex]);

  if (phase !== 'escape' || !escapeState) return null;

  const activeSquad = escapeState.squads[escapeState.activeSquadIndex] ?? escapeState.squads[0];
  const isCriticalTime = escapeState.timeRemainingSeconds <= 45;
  const canSplit =
    !escapeState.isSplit &&
    !escapeState.outcome &&
    !escapeState.pendingArena &&
    (escapeState.squads[0]?.memberIds.length ?? 0) >= 2;
  const canRegroup =
    escapeState.isSplit &&
    escapeState.squads.length >= 2 &&
    !escapeState.outcome &&
    !escapeState.pendingArena &&
    Math.abs(escapeState.squads[0].progress - escapeState.squads[1].progress) <= 20;

  // All non-captain members (or all members after index 0) can be toggled into Squad B, keeping >= 1 in Vanguard
  const mainMemberIds = escapeState.squads[0]?.memberIds ?? [];
  const splitCandidates = escapeState.units.filter((u, idx) => idx > 0 && mainMemberIds.includes(u.id));
  const validSelectedFlankIds = selectedFlankIds.filter((id) =>
    splitCandidates.some((c) => c.id === id),
  );
  const effectiveFlankIds =
    validSelectedFlankIds.length > 0 && validSelectedFlankIds.length < mainMemberIds.length
      ? validSelectedFlankIds
      : splitCandidates[0]
        ? [splitCandidates[0].id]
        : [];
  const previewVanguardIds = mainMemberIds.filter((id) => !effectiveFlankIds.includes(id));
  const branchAffinity = evaluateBranchAffinity(
    escapeState.units,
    effectiveFlankIds,
    selectedBranchRole,
  );

  const toggleFlankMember = (memberId: string) => {
    const current = new Set(effectiveFlankIds);
    if (current.has(memberId)) {
      if (current.size <= 1) return; // Keep at least 1 member in Squad B
      current.delete(memberId);
    } else {
      if (current.size >= mainMemberIds.length - 1) return; // Keep at least 1 member in Squad A
      current.add(memberId);
    }
    const nextIds = Array.from(current);
    setSelectedFlankIds(nextIds);
    // Auto-recommend the optimal branch role for the new selection
    const rec = evaluateBranchAffinity(escapeState.units, nextIds).recommendedRole;
    setSelectedBranchRole(rec);
  };

  return (
    <div
      data-testid="escape-mode-hud"
      className="fixed inset-0 z-30 pointer-events-auto flex flex-col justify-between p-3 sm:p-4 bg-[#07111c]/72 overflow-y-auto nautical-scroll"
    >
      {/* TOP BAR: ESCAPE CLOCK, WRONG PATHS GAUGE & DYNAMIC ROUTE + TIME LINE CHART */}
      <div className="nautical-panel rounded-xl p-3 sm:p-4 max-w-[1260px] w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-[#d4a24c]/25">
          {/* Title & Trigger Reason */}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#f2786d] shrink-0" />
              <h1 className="font-display font-extrabold text-base sm:text-xl text-[#f7eed9] tracking-wide truncate">
                Escape {escapeState.islandName}
              </h1>
            </div>
            <p className="text-xs text-[#b8cde0] mt-0.5 truncate max-w-[540px]">
              {escapeState.triggerHeadline}
            </p>
          </div>

          {/* Tabular Metrics Strip: Countdown Clock · Turn · Wrong Paths */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-5 font-mono-num">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#9eb4c7] flex items-center justify-end gap-1">
                <Clock className="w-3 h-3" />
                <span>{isCriticalTime ? 'Clock · Critical' : 'Escape Clock'}</span>
              </div>
              <div
                data-testid="escape-clock"
                className={`text-xl sm:text-2xl font-extrabold leading-tight ${
                  isCriticalTime ? 'text-[#ff7568]' : 'text-[#f4c96b]'
                }`}
              >
                {formatClock(escapeState.timeRemainingSeconds)}
              </div>
            </div>

            <div className="w-px h-8 bg-[#d4a24c]/25 hidden sm:block" />

            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#9eb4c7]">Turn</div>
              <div className="text-lg font-bold text-[#f7eed9] leading-tight">
                {escapeState.turn}
              </div>
            </div>

            <div className="w-px h-8 bg-[#d4a24c]/25 hidden sm:block" />

            <div data-testid="escape-wrong-paths" className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#9eb4c7]">
                Wrong Paths ({escapeState.wrongPaths}/{escapeState.maxWrongPathsBeforeBoss})
              </div>
              <div className="flex items-center justify-end gap-1.5 mt-1">
                {Array.from({ length: escapeState.maxWrongPathsBeforeBoss }).map((_, idx) => {
                  const filled = idx < escapeState.wrongPaths;
                  return (
                    <span
                      key={idx}
                      className={`inline-block w-4 h-2.5 rounded-xs border ${
                        filled
                          ? 'bg-[#e05246] border-[#ff9d94]'
                          : 'bg-[#0e1f30] border-[#d4a24c]/35'
                      }`}
                    />
                  );
                })}
                <span className="text-[10px] text-[#f28479] ml-1">
                  {escapeState.viceAdmiralTriggered ? 'Vice Admiral!' : 'Boss at 3'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Route Progress + Live Time Reserve SVG Line Chart */}
        <EscapeRouteLineChart
          escapeState={escapeState}
          hoveredChoiceId={hoveredChoiceId}
        />
      </div>

      {/* MIDDLE WORKSPACE: CREW BRANCH FORMATION · TACTICAL D20 CHOICES · PURSUIT LOG */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-3 max-w-[1260px] w-full mx-auto my-3 flex-1 min-h-0">
        {/* LEFT COLUMN (4 cols): Crew Squads, Multi-Member Branch Planner & Role Stances */}
        <section className="lg:col-span-4 nautical-panel rounded-xl p-3.5 flex flex-col gap-3 h-full">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#d4a24c]/25">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f7eed9]">
              <Users className="w-4 h-4 text-[#f4c96b]" />
              <span>Crew Branches</span>
            </div>
            <span className="text-xs font-mono-num text-[#9ec7d8]">
              {escapeState.isSplit ? 'Split · 2 Squads' : 'United · 1 Squad'}
            </span>
          </div>

          {/* Squad Cards */}
          <div className="space-y-2.5">
            {escapeState.squads.map((sq, idx) => {
              const isActive = idx === escapeState.activeSquadIndex && !sq.escaped;
              const members = escapeState.units.filter((u) => sq.memberIds.includes(u.id));
              const spdMod = getSquadStatModifier(escapeState.units, sq.memberIds, 'speed');
              const strMod = getSquadStatModifier(escapeState.units, sq.memberIds, 'strength');
              const wilMod = getSquadStatModifier(escapeState.units, sq.memberIds, 'willpower');
              const hasBeacon = escapeState.scoutBeaconForSquadId === sq.id;

              return (
                <div
                  key={sq.id}
                  data-testid={`escape-squad-${sq.id}`}
                  className={`rounded-lg p-3 border transition-colors ${
                    sq.escaped
                      ? 'bg-[#102e2b] border-[#4fd1c5]/60'
                      : isActive
                        ? 'bg-[#192f45] border-[#f4c96b]'
                        : 'bg-[#0f1f30] border-[#d4a24c]/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="font-display font-bold text-sm truncate" style={{ color: sq.color }}>
                      {sq.name}
                    </div>
                    <span className="text-[11px] font-mono-num font-bold text-[#f7eed9] shrink-0">
                      {sq.escaped ? 'AT SHIP' : isActive ? 'ACTIVE TURN' : 'NEXT TURN'}
                    </span>
                  </div>

                  {/* Route Progress Bar */}
                  <div className="mb-2">
                    <div className="flex justify-between text-[11px] font-mono-num text-[#b8cde0] mb-0.5">
                      <span>
                        {sq.escaped
                          ? 'Covering Fire (+2 Rolls)'
                          : hasBeacon
                            ? `Route · Beacon (-${escapeState.scoutBeaconBonusDc} DC)`
                            : 'Route to Pier'}
                      </span>
                      <span>{sq.progress}%</span>
                    </div>
                    <div className="h-2 rounded-xs bg-[#09131e] overflow-hidden border border-[#d4a24c]/25">
                      <div
                        className="h-full transition-all duration-200"
                        style={{ width: `${sq.progress}%`, backgroundColor: sq.color }}
                      />
                    </div>
                  </div>

                  {/* Assigned Members */}
                  <div className="space-y-1 text-xs text-[#e6dcc6]">
                    {members.map((m) => (
                      <div key={m.id} className="flex items-center justify-between font-mono-num">
                        <span className="font-sans font-medium truncate">
                          {m.name} <span className="text-[#8fa8be]">({m.role})</span>
                        </span>
                        <span className="text-[11px] text-[#4fd1c5] shrink-0">
                          HP {m.hp}/{m.maxHp}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Squad D&D Stat Modifiers */}
                  <div className="mt-2 pt-2 border-t border-[#d4a24c]/15 flex items-center justify-between gap-2 text-[11px] font-mono-num text-[#b8cde0]">
                    <div className="flex items-center gap-2.5">
                      <span>SPD {spdMod >= 0 ? `+${spdMod}` : spdMod}</span>
                      <span aria-hidden="true">·</span>
                      <span>STR {strMod >= 0 ? `+${strMod}` : strMod}</span>
                      <span aria-hidden="true">·</span>
                      <span>WIL {wilMod >= 0 ? `+${wilMod}` : wilMod}</span>
                    </div>
                    {sq.memberIds.length >= 2 && (
                      <span className="text-[#f4c96b]">+1 Assist</span>
                    )}
                  </div>

                  {/* Live Branch Role Stance Selector for Squad B */}
                  {sq.id === 'flank' && !sq.escaped && !escapeState.outcome && !escapeState.pendingArena && (
                    <div className="mt-2.5 pt-2 border-t border-[#d4a24c]/15">
                      <div className="text-[10px] uppercase tracking-wider text-[#9eb4c7] mb-1">
                        Branch Role
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          ['flank_scout', 'rearguard_stall', 'decoy_diversion'] as EscapeSelectableBranchRole[]
                        ).map((roleKey) => {
                          const meta = ESCAPE_BRANCH_ROLES[roleKey];
                          const active = sq.branchRole === roleKey;
                          return (
                            <button
                              key={roleKey}
                              type="button"
                              data-testid={`escape-stance-${roleKey}`}
                              onClick={() => setEscapeBranchRoleAction(roleKey)}
                              className={`py-1 px-1.5 rounded text-[11px] font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-[#1b3a4f] text-[#ffffff] border-[#f4c96b]'
                                  : 'bg-[#0b1826] text-[#9eb4c7] border-[#d4a24c]/20 hover:bg-[#13293e]'
                              }`}
                            >
                              {meta.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Multi-Member Branch Crew Planner / Regroup Controls */}
          <div className="mt-auto pt-2 border-t border-[#d4a24c]/20">
            {canSplit && !splitPickerOpen && (
              <button
                type="button"
                data-testid="escape-split-open-btn"
                onClick={() => {
                  const defaultIds = splitCandidates[0] ? [splitCandidates[0].id] : [];
                  setSelectedFlankIds(defaultIds);
                  const rec = evaluateBranchAffinity(escapeState.units, defaultIds).recommendedRole;
                  setSelectedBranchRole(rec);
                  setSplitPickerOpen(true);
                }}
                className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer bg-[#153447] hover:bg-[#1e4861] text-[#e6fffb] border border-[#4fd1c5]/55 transition-colors whitespace-nowrap"
              >
                <GitBranch className="w-4 h-4 text-[#4fd1c5]" />
                <span>Branch Off Squad B</span>
              </button>
            )}

            {canSplit && splitPickerOpen && (
              <div
                data-testid="escape-split-planner"
                className="rounded-lg p-3 bg-[#0e2031] border border-[#4fd1c5]/45 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#e6fffb]">Assign Squad B Members</span>
                  <span className="font-mono-num text-[11px] text-[#9ec7d8]">
                    A: {previewVanguardIds.length} · B: {effectiveFlankIds.length}
                  </span>
                </div>

                {/* Multi-Member Toggle List */}
                <div className="space-y-1">
                  {splitCandidates.map((cand) => {
                    const selected = effectiveFlankIds.includes(cand.id);
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        data-testid={`escape-split-member-${cand.id}`}
                        onClick={() => toggleFlankMember(cand.id)}
                        className={`w-full px-2.5 py-1.5 rounded text-left text-xs flex items-center justify-between cursor-pointer border transition-colors ${
                          selected
                            ? 'bg-[#194a4d] border-[#4fd1c5] text-[#ffffff]'
                            : 'bg-[#112538] border-[#d4a24c]/20 text-[#d4c8b0] hover:bg-[#173049]'
                        }`}
                      >
                        <span className="truncate">
                          {selected ? '✓ ' : ''}
                          {cand.name} ({cand.role})
                        </span>
                        <span className="font-mono-num text-[11px] shrink-0">
                          SPD {cand.speed} · STR {cand.strength}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Branch Mission Role Selector */}
                <div>
                  <div className="text-[11px] font-semibold text-[#b8cde0] mb-1">
                    Branch Assignment
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      ['flank_scout', 'rearguard_stall', 'decoy_diversion'] as EscapeSelectableBranchRole[]
                    ).map((roleKey) => {
                      const meta = ESCAPE_BRANCH_ROLES[roleKey];
                      const active = selectedBranchRole === roleKey;
                      const roleAff = evaluateBranchAffinity(
                        escapeState.units,
                        effectiveFlankIds,
                        roleKey,
                      );
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          data-testid={`escape-branch-role-${roleKey}`}
                          onClick={() => setSelectedBranchRole(roleKey)}
                          className={`py-1.5 px-1.5 rounded text-[11px] font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#1b3a4f] text-[#ffffff] border-[#f4c96b]'
                              : 'bg-[#0b1826] text-[#9eb4c7] border-[#d4a24c]/20 hover:bg-[#13293e]'
                          }`}
                        >
                          {meta.shortLabel}
                          {roleAff.hasRoleAffinity ? ' +2' : ''}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#c7d7e5] mt-1.5 leading-snug">
                    {ESCAPE_BRANCH_ROLES[selectedBranchRole].summary}
                    {branchAffinity.hasRoleAffinity && (
                      <span className="text-[#4fd1c5] font-semibold">
                        {' '}
                        ({branchAffinity.affinityMemberName} +2 Affinity)
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    data-testid="escape-split-confirm-btn"
                    onClick={() => {
                      if (effectiveFlankIds.length > 0) {
                        splitEscapeCrewAction(effectiveFlankIds, selectedBranchRole);
                        setSplitPickerOpen(false);
                      }
                    }}
                    className="flex-1 py-2 px-3 rounded-md text-xs font-bold cursor-pointer bg-[#2aa89c] hover:bg-[#34bfb2] text-[#081722] whitespace-nowrap"
                  >
                    Confirm Branch
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitPickerOpen(false)}
                    className="py-2 px-3 rounded-md text-xs font-semibold cursor-pointer bg-[#192b3d] hover:bg-[#243b52] text-[#d6ccb8] whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {canRegroup && (
              <button
                type="button"
                data-testid="escape-regroup-btn"
                onClick={() => regroupEscapeCrewAction()}
                className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer bg-[#3d2d14] hover:bg-[#523d1b] text-[#ffe9bd] border border-[#f4c96b]/60 transition-colors whitespace-nowrap"
              >
                <GitMerge className="w-4 h-4 text-[#f4c96b]" />
                <span>Regroup Both Squads (+1 Roll Assist)</span>
              </button>
            )}

            {escapeState.isSplit && !canRegroup && !escapeState.outcome && (
              <div className="text-[11px] text-[#9eb4c7] leading-relaxed">
                Squads must be within 20% distance on the chart to regroup, or reach 100% Pier for Ship Covering Fire (+2).
              </div>
            )}
          </div>
        </section>

        {/* CENTER COLUMN (5 cols): Active Turn D&D Path Choices + Latest d20 Roll Banner */}
        <section className="lg:col-span-5 nautical-panel rounded-xl p-3.5 flex flex-col gap-3 h-full">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#d4a24c]/25">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f7eed9] min-w-0">
              <Dices className="w-4 h-4 text-[#f4c96b] shrink-0" />
              <span className="truncate">
                Turn {escapeState.turn}: {activeSquad.name}
              </span>
            </div>
            <span className="text-xs font-mono-num text-[#d4a24c] shrink-0">Roll 1d20 + Stat</span>
          </div>

          {/* Live Last D20 Roll Result Banner */}
          {escapeState.lastRoll && (
            <div
              data-testid="escape-last-roll"
              className={`rounded-lg p-3 border ${
                escapeState.lastRoll.outcome === 'crit_success' ||
                escapeState.lastRoll.outcome === 'success'
                  ? 'bg-[#102d2f] border-[#4fd1c5]/55'
                  : escapeState.lastRoll.outcome === 'partial_split'
                    ? 'bg-[#362814] border-[#f4c96b]/60'
                    : 'bg-[#3b171b] border-[#e05246]/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono-num text-xs font-bold">
                <span className="text-[#f7eed9]">
                  d20 ({escapeState.lastRoll.d20}){' '}
                  {escapeState.lastRoll.modifier >= 0
                    ? `+ ${escapeState.lastRoll.modifier}`
                    : `- ${Math.abs(escapeState.lastRoll.modifier)}`}{' '}
                  = {escapeState.lastRoll.total} vs DC {escapeState.lastRoll.dc}
                </span>
                <span
                  className={
                    escapeState.lastRoll.outcome === 'crit_success' ||
                    escapeState.lastRoll.outcome === 'success'
                      ? 'text-[#4fd1c5]'
                      : escapeState.lastRoll.outcome === 'partial_split'
                        ? 'text-[#f4c96b]'
                        : 'text-[#ff8a80]'
                  }
                >
                  {escapeState.lastRoll.outcome === 'crit_success'
                    ? 'CRITICAL SUCCESS'
                    : escapeState.lastRoll.outcome === 'success'
                      ? 'SUCCESS'
                      : escapeState.lastRoll.outcome === 'partial_split'
                        ? 'CREW SPLIT'
                        : escapeState.lastRoll.outcome === 'fail_ambush'
                          ? 'AMBUSHED'
                          : 'WRONG PATH'}
                </span>
              </div>
              <p className="text-xs text-[#e9dfc8] mt-1 leading-relaxed">
                {escapeState.lastRoll.summary}
              </p>
            </div>
          )}

          {/* 3 Tactical Path & Branch Mission Choice Cards */}
          <div className="space-y-2.5 flex-1">
            {escapeState.currentChoices.map((choice, idx) => {
              const proj = projectChoiceOnChart(escapeState, choice.id);
              const totalMod = proj?.totalModifier ?? getSquadStatModifier(
                escapeState.units,
                activeSquad.memberIds,
                choice.statKey,
              );
              const disabled = Boolean(escapeState.pendingArena || escapeState.outcome);
              const isHovered = hoveredChoiceId === choice.id;

              return (
                <button
                  key={choice.id}
                  type="button"
                  disabled={disabled}
                  data-testid={`escape-choice-${idx}`}
                  onMouseEnter={() => setHoveredChoiceId(choice.id)}
                  onMouseLeave={() => setHoveredChoiceId((prev) => (prev === choice.id ? null : prev))}
                  onFocus={() => setHoveredChoiceId(choice.id)}
                  onBlur={() => setHoveredChoiceId((prev) => (prev === choice.id ? null : prev))}
                  onClick={() => chooseEscapeAction(choice.id)}
                  className={`w-full text-left rounded-lg p-3 border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isHovered
                      ? 'bg-[#1a344c] border-[#4fd1c5]'
                      : idx === 0
                        ? 'bg-[#152a3f] hover:bg-[#1c3752] border-[#f4c96b]/60'
                        : 'bg-[#102233] hover:bg-[#173047] border-[#d4a24c]/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-display font-bold text-sm text-[#f7eed9] leading-snug">
                      {choice.title}
                    </div>
                    <div className="font-mono-num text-xs font-bold text-[#f4c96b] shrink-0 whitespace-nowrap">
                      1d20 {totalMod >= 0 ? `+${totalMod}` : totalMod} vs DC {choice.dc}
                    </div>
                  </div>
                  <p className="text-xs text-[#c7d7e5] mt-1 leading-relaxed">{choice.subtitle}</p>
                  {choice.synergyTag && (
                    <div className="mt-1 text-[11px] font-mono-num font-semibold text-[#4fd1c5]">
                      {choice.synergyTag}
                    </div>
                  )}
                  <div className="mt-2 pt-2 border-t border-[#d4a24c]/15 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono-num">
                    {proj && (
                      <>
                        <span className="text-[#f7eed9] font-semibold">
                          {proj.passChancePct}% Pass
                        </span>
                        <span aria-hidden="true" className="text-[#5e7488]">·</span>
                      </>
                    )}
                    <span className="text-[#4fd1c5]">
                      Pass: +{choice.progressOnSuccess}% route
                      {choice.bonusTimeOnSuccess ? `, +${choice.bonusTimeOnSuccess}s clock` : ''}
                      {choice.clearsWrongPathOnSuccess ? ', -1 wrong path' : ''}
                    </span>
                    <span aria-hidden="true" className="text-[#5e7488]">·</span>
                    <span className="text-[#f4c96b]">Cost: -{choice.timeCostSeconds}s</span>
                    <span aria-hidden="true" className="text-[#5e7488]">·</span>
                    <span className="text-[#f28479]">{choice.riskTag}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* RIGHT COLUMN (3 cols): Escape Chronicle Roll Feed */}
        <section className="lg:col-span-3 nautical-panel rounded-xl p-3.5 flex flex-col min-h-[220px] h-full overflow-hidden">
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#d4a24c]/25">
            <span className="font-display font-bold text-sm text-[#f7eed9]">Pursuit Log</span>
            <span className="text-[11px] font-mono-num text-[#9ec7d8]">
              {escapeState.arenasFought} Arenas
            </span>
          </div>
          <div className="overflow-y-auto space-y-2 pr-1 nautical-scroll flex-1">
            {[...escapeState.log].reverse().map((entry) => (
              <div
                key={entry.id}
                className="rounded-md px-2.5 py-2 bg-[#0d1c2b] border border-[#d4a24c]/18 text-xs"
              >
                <div
                  className={`font-semibold text-[11px] font-mono-num ${
                    entry.tone === 'crimson'
                      ? 'text-[#ff8a80]'
                      : entry.tone === 'teal'
                        ? 'text-[#4fd1c5]'
                        : entry.tone === 'gold'
                          ? 'text-[#f4c96b]'
                          : 'text-[#9ec7d8]'
                  }`}
                >
                  T{entry.turn} · {entry.headline}
                </div>
                <p className="text-[11px] text-[#c9d7e3] mt-0.5 leading-snug">{entry.detail}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* PENDING 3D ARENA AMBUSH MODAL (Marine Squad or Vice Admiral Mini-Boss) */}
      {escapeState.pendingArena && !escapeState.outcome && (
        <div
          data-testid="escape-ambush-modal"
          className="fixed inset-0 z-40 bg-[#050d16]/85 flex items-center justify-center p-4"
        >
          <div className="nautical-panel rounded-xl p-6 max-w-lg w-full text-center border-[#e05246]">
            {escapeState.pendingArena.kind === 'vice_admiral' ? (
              <Skull className="w-12 h-12 text-[#ff6b5e] mx-auto mb-2" />
            ) : (
              <Swords className="w-12 h-12 text-[#f4c96b] mx-auto mb-2" />
            )}
            <div className="text-xs font-mono-num uppercase tracking-widest text-[#f28479] mb-1">
              {escapeState.pendingArena.kind === 'vice_admiral'
                ? 'Mini-Boss Interception'
                : 'Marine Squad Blockade'}
            </div>
            <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wide">
              {escapeState.pendingArena.title}
            </h2>
            <p className="text-sm text-[#d6e1eb] mt-2 leading-relaxed">
              {escapeState.pendingArena.description}
            </p>
            <div className="mt-4 py-2.5 px-3 rounded-lg bg-[#0d1b29] border border-[#d4a24c]/25 flex items-center justify-center gap-4 text-xs font-mono-num text-[#f4c96b]">
              <span>Entry: -{escapeState.pendingArena.entryTimePenalty}s</span>
              <span aria-hidden="true" className="text-[#5e7488]">·</span>
              <span>Per Round: -{escapeState.pendingArena.roundTimePenalty}s</span>
              <span aria-hidden="true" className="text-[#5e7488]">·</span>
              <span>Breakout: -{escapeState.pendingArena.breakoutPenalty}s</span>
            </div>
            <button
              type="button"
              data-testid="enter-escape-arena-btn"
              onClick={() => launchEscapeArenaBattle()}
              className="mt-5 w-full py-3 px-6 rounded-lg font-bold text-sm cursor-pointer bg-[#c84236] hover:bg-[#db5043] text-[#fff6e5] border border-[#f4c96b] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Swords className="w-4 h-4" />
              <span>Enter 3D Tactical Arena</span>
            </button>
          </div>
        </div>
      )}

      {/* TERMINAL OUTCOME MODAL (ESCAPED OR CAPTURED) */}
      {escapeState.outcome && (
        <div
          data-testid="escape-outcome-modal"
          className="fixed inset-0 z-40 bg-[#050d16]/86 flex items-center justify-center p-4"
        >
          <div className="nautical-panel rounded-xl p-6 max-w-lg w-full text-center">
            {escapeState.outcome.status === 'escaped' ? (
              <Trophy className="w-12 h-12 text-[#f4c96b] mx-auto mb-2" />
            ) : (
              <Anchor className="w-12 h-12 text-[#f2786d] mx-auto mb-2" />
            )}
            <div className="text-xs font-mono-num uppercase tracking-widest text-[#9ec7d8]">
              {escapeState.outcome.status === 'escaped'
                ? `Escape Rank ${escapeState.outcome.rank}`
                : 'Harbor Blockaded'}
            </div>
            <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] mt-1">
              {escapeState.outcome.status === 'escaped'
                ? `Escaped ${escapeState.islandName}!`
                : 'Caught in the Navy Net'}
            </h2>
            <p className="text-sm text-[#d6e1eb] mt-2 leading-relaxed">
              {escapeState.outcome.headline}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center font-mono-num">
              <div className="rounded-lg p-2.5 bg-[#0d1c2b] border border-[#d4a24c]/20">
                <div className="text-[10px] uppercase text-[#9eb4c7]">Clock Left</div>
                <div className="text-base font-bold text-[#f4c96b]">
                  {formatClock(escapeState.outcome.timeRemainingSeconds)}
                </div>
              </div>
              <div className="rounded-lg p-2.5 bg-[#0d1c2b] border border-[#d4a24c]/20">
                <div className="text-[10px] uppercase text-[#9eb4c7]">Wrong Paths</div>
                <div className="text-base font-bold text-[#f28479]">
                  {escapeState.outcome.wrongPaths}
                </div>
              </div>
              <div className="rounded-lg p-2.5 bg-[#0d1c2b] border border-[#d4a24c]/20">
                <div className="text-[10px] uppercase text-[#9eb4c7]">Bounty Gain</div>
                <div className="text-base font-bold text-[#4fd1c5]">
                  +฿{escapeState.outcome.bountyReward.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-3">
              {escapeState.outcome.status === 'captured' && (
                <button
                  type="button"
                  data-testid="retry-escape-btn"
                  onClick={() => retryIslandEscape()}
                  className="flex-1 py-2.5 px-4 rounded-lg font-semibold text-sm cursor-pointer bg-[#1a344c] hover:bg-[#224563] text-[#f5ebd6] border border-[#4fd1c5]/50 whitespace-nowrap"
                >
                  Retry Breakout
                </button>
              )}
              <button
                type="button"
                data-testid="finish-escape-btn"
                onClick={() => finishEscapeSequence()}
                className="flex-1 py-2.5 px-4 rounded-lg font-bold text-sm cursor-pointer bg-[#2aa89c] hover:bg-[#35bfb2] text-[#081722] flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Ship className="w-4 h-4" />
                <span>
                  {escapeState.outcome.status === 'escaped'
                    ? 'Set Sail into Open Sea'
                    : 'Return to Harbor'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
