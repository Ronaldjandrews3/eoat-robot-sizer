import React from 'react';

interface DoomStatusFaceProps {
  /** Peak utilization percentage (0..150+) */
  utilizationPct: number;
  passedAll: boolean;
}

/**
 * Classic 1997 DOOM STBAR-inspired reactive pixel-art UAC Cyber-Helmet status portrait.
 * Visor glow, expression, and battle damage react directly to robot wrist load utilization!
 */
export const DoomStatusFace: React.FC<DoomStatusFaceProps> = ({
  utilizationPct,
  passedAll,
}) => {
  const state: 'nominal' | 'strained' | 'critical' | 'destroyed' =
    !passedAll || utilizationPct > 100.001
      ? 'destroyed'
      : utilizationPct >= 88
        ? 'critical'
        : utilizationPct >= 68
          ? 'strained'
          : 'nominal';

  const visorColor =
    state === 'destroyed'
      ? '#ff261c'
      : state === 'critical'
        ? '#ff7a1a'
        : state === 'strained'
          ? '#f0b829'
          : '#36e636';

  const visorDark =
    state === 'destroyed'
      ? '#7a0905'
      : state === 'critical'
        ? '#822c04'
        : state === 'strained'
          ? '#7a5208'
          : '#106610';

  const statusTag =
    state === 'destroyed'
      ? 'OVERLOAD'
      : state === 'critical'
        ? 'REDLINE'
        : state === 'strained'
          ? 'HEAVY'
          : 'NOMINAL';

  return (
    <div
      className="doom-inset flex flex-col items-center justify-center px-2 py-1"
      title={`Wrist Status: ${statusTag} (${utilizationPct.toFixed(0)}% peak load)`}
    >
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        shapeRendering="crispEdges"
        aria-label={`UAC Status Helmet: ${statusTag}`}
      >
        {/* Background bunker shadow */}
        <rect width="24" height="24" fill="#101210" />

        {/* Classic Doomguy Olive-Drab / Gunmetal Combat Helmet Shell */}
        <rect x="6" y="2" width="12" height="2" fill="#5e6b4c" />
        <rect x="4" y="4" width="16" height="3" fill="#4e593f" />
        <rect x="3" y="7" width="18" height="9" fill="#3f4833" />
        <rect x="4" y="16" width="16" height="5" fill="#333a29" />
        <rect x="6" y="21" width="12" height="2" fill="#262b1f" />

        {/* Helmet top highlight & center crest */}
        <rect x="9" y="2" width="6" height="1" fill="#82916c" />
        <rect x="10" y="3" width="4" height="4" fill="#6b7858" />
        <rect x="4" y="7" width="1" height="7" fill="#687358" />
        <rect x="19" y="7" width="1" height="7" fill="#24291d" />

        {/* Side ear comm modules */}
        <rect x="2" y="9" width="2" height="6" fill="#2a2d30" />
        <rect x="20" y="9" width="2" height="6" fill="#2a2d30" />
        <rect x="2" y="10" width="1" height="2" fill="#5a6066" />

        {/* Visor recessed steel frame */}
        <rect x="5" y="8" width="14" height="6" fill="#16181a" />
        {/* Glowing tactical visor */}
        <rect x="6" y="9" width="12" height="4" fill={visorDark} />
        <rect x="7" y="9" width="10" height="3" fill={visorColor} />
        {/* Visor scan reflection */}
        <rect x="7" y="9" width="3" height="1" fill="#ffffff" opacity="0.65" />

        {/* Reactive Eyes / Brow / Crack inside Visor */}
        {state === 'nominal' && (
          <>
            <rect x="8" y="10" width="2" height="1" fill="#072b07" />
            <rect x="14" y="10" width="2" height="1" fill="#072b07" />
          </>
        )}
        {state === 'strained' && (
          <>
            {/* Focused brow */}
            <rect x="7" y="9" width="4" height="1" fill="#261902" />
            <rect x="13" y="9" width="4" height="1" fill="#261902" />
            <rect x="8" y="11" width="2" height="1" fill="#261902" />
            <rect x="14" y="11" width="2" height="1" fill="#261902" />
          </>
        )}
        {state === 'critical' && (
          <>
            {/* Cracked visor line + gritted eyes */}
            <rect x="7" y="10" width="3" height="1" fill="#3b0c00" />
            <rect x="14" y="10" width="3" height="1" fill="#3b0c00" />
            <rect x="12" y="9" width="1" height="2" fill="#16181a" />
            <rect x="13" y="11" width="1" height="2" fill="#16181a" />
          </>
        )}
        {state === 'destroyed' && (
          <>
            {/* Shattered visor + sparks + blood-red glare */}
            <rect x="9" y="9" width="1" height="4" fill="#16181a" />
            <rect x="10" y="11" width="2" height="1" fill="#16181a" />
            <rect x="15" y="9" width="1" height="3" fill="#16181a" />
            <rect x="17" y="5" width="2" height="1" fill="#ffd452" />
            <rect x="19" y="4" width="1" height="2" fill="#ff4233" />
            <rect x="5" y="15" width="2" height="2" fill="#b8160d" />
          </>
        )}

        {/* Heavy Chin Respirator Grille */}
        <rect x="7" y="15" width="10" height="5" fill="#232629" />
        <rect x="8" y="16" width="8" height="3" fill="#141618" />
        {/* Respirator vent bars */}
        <rect x="9" y="16" width="1" height="3" fill="#4f545c" />
        <rect x="11" y="16" width="2" height="3" fill="#4f545c" />
        <rect x="14" y="16" width="1" height="3" fill="#4f545c" />
        {/* Redline grit teeth / warning LED on chin */}
        {(state === 'critical' || state === 'destroyed') && (
          <rect x="11" y="17" width="2" height="1" fill="#ff261c" />
        )}
      </svg>
      <span
        className="mt-0.5 font-pixel text-[7.5px] tracking-wider"
        style={{ color: visorColor }}
      >
        {statusTag}
      </span>
    </div>
  );
};
