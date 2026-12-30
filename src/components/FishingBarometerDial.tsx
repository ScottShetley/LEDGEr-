import React, { useMemo } from 'react';

export type DialConditionRating = 'GREAT' | 'GOOD' | 'POOR';

export interface FishingBarometerDialProps {
  /** Current (or simulated) barometric pressure in inHg */
  pressureInHg: number;
  /** Current barometric pressure in millibars / hPa */
  pressureHpa: number;
  /** Reference pressure for the brass/gold set-hand needle (3h ago or pinned launch pressure) */
  referencePressureInHg: number;
  /** Label describing what the gold reference needle represents */
  referenceLabel: string;
  /** Active trend direction */
  trend: 'rising' | 'falling' | 'steady';
  /** Optional click handler on the center brass knob (e.g., to pin current pressure) */
  onCenterKnobClick?: () => void;
  /** Optional className for sizing */
  className?: string;
}

const CX = 250;
const CY = 250;

/**
 * Maps inHg to dial degrees where 30.00 inHg = 0° (12 o'clock),
 * 29.00 inHg = -95°, and 31.00 inHg = +95°.
 */
export function pressureToAngleDeg(inHg: number): number {
  const clamped = Math.min(Math.max(inHg, 28.92), 31.08);
  return (clamped - 30.0) * 95;
}

/**
 * Evaluates the general catfish pressure zone rating from fixed barometric pressure bands.
 */
export function getDialConditionRating(inHg: number): DialConditionRating {
  if (inHg >= 29.7 && inHg <= 30.15) return 'GREAT';
  if (inHg < 29.7 || (inHg > 30.15 && inHg <= 30.3)) return 'GOOD';
  return 'POOR';
}

export type CatfishBiteVerdictLevel = 'LOW' | 'IDEAL' | 'HIGH' | 'TOUGH';

export interface CatfishPressureVerdict {
  level: CatfishBiteVerdictLevel;
  badgeText: string;
  shortReason: string;
  summary: string;
  accentHex: string;
  glowRgba: string;
  badgeClass: string;
  podTintClass: string;
  trendLabel: 'Falling' | 'Rising' | 'Steady';
  trendArrowHex: string;
  trendTextClass: string;
}

export type FixedZoneTone = 'good-low' | 'good-steady' | 'fair' | 'tough';

export interface FixedDialArcSegment {
  id: string;
  tone: FixedZoneTone;
  startDeg: number;
  endDeg: number;
  fillHex: string;
  fillOpacity: number;
  gradientId: string;
}

/**
 * Fixed catfish barometric pressure zones permanently anchored to the dial scale
 * (just like a real marine barometer — the dial never shifts colors or turns all-green):
 * - < 29.70 inHg: Sky Blue (Low / Overcast — roaming catfish)
 * - 29.70–30.15 inHg: Emerald Green (Catfish Sweet Spot — ideal feeding range)
 * - 30.15–30.30 inHg: Amber (Elevated High — tighter to structure, dawn/dusk)
 * - > 30.30 inHg: Rose/Red (Heavy High / Lockdown — post-front deep cover)
 */
export function getFixedCatfishArcZones(
  minDeg: number,
  maxDeg: number
): FixedDialArcSegment[] {
  const deg2970 = pressureToAngleDeg(29.7);  // -28.5°
  const deg3015 = pressureToAngleDeg(30.15); // +14.25°
  const deg3030 = pressureToAngleDeg(30.3);  // +28.5°

  return [
    {
      id: 'fixed-low-overcast',
      tone: 'good-low',
      startDeg: minDeg,
      endDeg: deg2970,
      fillHex: '#38bdf8',
      fillOpacity: 0.92,
      gradientId: 'url(#baro-zone-good-low)',
    },
    {
      id: 'fixed-catfish-sweet-spot',
      tone: 'good-steady',
      startDeg: deg2970,
      endDeg: deg3015,
      fillHex: '#10b981',
      fillOpacity: 0.96,
      gradientId: 'url(#baro-zone-good-steady)',
    },
    {
      id: 'fixed-elevated-high',
      tone: 'fair',
      startDeg: deg3015,
      endDeg: deg3030,
      fillHex: '#f59e0b',
      fillOpacity: 0.94,
      gradientId: 'url(#baro-zone-fair)',
    },
    {
      id: 'fixed-heavy-high-lockdown',
      tone: 'tough',
      startDeg: deg3030,
      endDeg: maxDeg,
      fillHex: '#f43f5e',
      fillOpacity: 0.94,
      gradientId: 'url(#baro-zone-tough)',
    },
  ];
}

/**
 * Single source of truth for catfish barometric pressure zones + separate 3h trend indicator.
 * Current pressure ALWAYS determines the headline zone so the dial label matches the needle's
 * fixed color band with zero contradiction:
 * - < 29.70 inHg       -> LOW   (Blue: Low / Overcast roaming bite)
 * - 29.70 - 30.15 inHg -> IDEAL (Green: Catfish Sweet Spot)
 * - 30.15 - 30.30 inHg -> HIGH  (Yellow/Amber: Elevated High, tighter to cover)
 * - > 30.30 inHg       -> TOUGH (Red/Rose: Heavy High / Lockdown)
 *
 * Rising / Falling / Steady is always reported independently via trendLabel, trendArrowHex,
 * and trendTextClass.
 */
export function getCatfishPressureVerdict(
  inHg: number,
  trend: 'rising' | 'falling' | 'steady'
): CatfishPressureVerdict {
  const trendLabel: 'Falling' | 'Rising' | 'Steady' =
    trend === 'falling' ? 'Falling' : trend === 'rising' ? 'Rising' : 'Steady';
  const trendArrowHex =
    trend === 'falling' ? '#34d399' : trend === 'rising' ? '#fb7185' : '#94a3b8';
  const trendTextClass =
    trend === 'falling'
      ? 'text-emerald-400'
      : trend === 'rising'
      ? 'text-rose-400'
      : 'text-slate-300';

  if (inHg < 29.7) {
    return {
      level: 'LOW',
      badgeText: 'LOW',
      shortReason: `Low < 29.70 · ${trendLabel}`,
      summary: `Low pressure (< 29.70 inHg), ${trendLabel.toLowerCase()} — overcast roaming catfish bite`,
      accentHex: '#38bdf8',
      glowRgba: 'rgba(56, 189, 248, 0.38)',
      badgeClass: 'bg-sky-400/90 text-slate-950 font-black',
      podTintClass: 'bg-sky-950/30 hover:bg-sky-900/45',
      trendLabel,
      trendArrowHex,
      trendTextClass,
    };
  }
  if (inHg <= 30.15) {
    return {
      level: 'IDEAL',
      badgeText: 'IDEAL',
      shortReason: `Sweet Spot 29.70–30.15 · ${trendLabel}`,
      summary: `Ideal catfish sweet spot (29.70–30.15 inHg), ${trendLabel.toLowerCase()} — reliable feeding`,
      accentHex: '#4ade80',
      glowRgba: 'rgba(74, 222, 128, 0.36)',
      badgeClass: 'bg-emerald-400/90 text-slate-950 font-black',
      podTintClass: 'bg-emerald-950/30 hover:bg-emerald-900/45',
      trendLabel,
      trendArrowHex,
      trendTextClass,
    };
  }
  if (inHg <= 30.3) {
    return {
      level: 'HIGH',
      badgeText: 'HIGH',
      shortReason: `Elevated High 30.15–30.30 · ${trendLabel}`,
      summary: `Elevated high pressure (30.15–30.30 inHg), ${trendLabel.toLowerCase()} — focus on deep cover & dawn/dusk`,
      accentHex: '#fbbf24',
      glowRgba: 'rgba(245, 158, 11, 0.38)',
      badgeClass: 'bg-amber-400/90 text-slate-950 font-black',
      podTintClass: 'bg-amber-950/30 hover:bg-amber-900/45',
      trendLabel,
      trendArrowHex,
      trendTextClass,
    };
  }
  return {
    level: 'TOUGH',
    badgeText: 'TOUGH',
    shortReason: `Heavy High > 30.30 · ${trendLabel}`,
    summary: `Heavy high pressure (> 30.30 inHg), ${trendLabel.toLowerCase()} — catfish locked tight to deep cover`,
    accentHex: '#fb7185',
    glowRgba: 'rgba(244, 63, 94, 0.42)',
    badgeClass: 'bg-rose-500/90 text-white font-black',
    podTintClass: 'bg-rose-950/35 hover:bg-rose-900/45',
    trendLabel,
    trendArrowHex,
    trendTextClass,
  };
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createAnnularSectorPath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number
): string {
  const outerStart = polarToCartesian(cx, cy, rOuter, startDeg);
  const outerEnd = polarToCartesian(cx, cy, rOuter, endDeg);
  const innerEnd = polarToCartesian(cx, cy, rInner, endDeg);
  const innerStart = polarToCartesian(cx, cy, rInner, startDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function createBezelLugsPath(cx: number, cy: number): string {
  // 12 chunky grip lugs spaced every 30 degrees, offset by 15 degrees so two frame the top cleanly
  const lugs = 12;
  const rValley = 221;
  const rPeak = 242;
  const points: string[] = [];

  for (let i = 0; i < lugs; i++) {
    const center = i * 30 + 15;
    const vStart = center - 15;
    const pStart = center - 8.5;
    const pEnd = center + 8.5;
    const vEnd = center + 15;

    const ptV1 = polarToCartesian(cx, cy, rValley, vStart);
    const ptP1 = polarToCartesian(cx, cy, rPeak, pStart);
    const ptP2 = polarToCartesian(cx, cy, rPeak, pEnd);
    const ptV2 = polarToCartesian(cx, cy, rValley, vEnd);

    const c1 = polarToCartesian(cx, cy, rPeak + 2, pStart - 2);
    const c2 = polarToCartesian(cx, cy, rPeak + 2, pEnd + 2);

    if (i === 0) {
      points.push(`M ${ptV1.x.toFixed(2)} ${ptV1.y.toFixed(2)}`);
    }
    points.push(`Q ${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${ptP1.x.toFixed(2)} ${ptP1.y.toFixed(2)}`);
    points.push(`A ${rPeak} ${rPeak} 0 0 1 ${ptP2.x.toFixed(2)} ${ptP2.y.toFixed(2)}`);
    points.push(`Q ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${ptV2.x.toFixed(2)} ${ptV2.y.toFixed(2)}`);
  }

  points.push('Z');
  return points.join(' ');
}

function createKnurledCapPath(cx: number, cy: number, rOuter: number, rInner: number, teeth: number): string {
  const parts: string[] = [];
  const step = 360 / teeth;
  for (let i = 0; i < teeth; i++) {
    const a1 = i * step;
    const a2 = a1 + step * 0.5;
    const p1 = polarToCartesian(cx, cy, rOuter, a1);
    const p2 = polarToCartesian(cx, cy, rInner, a2);
    parts.push(`${i === 0 ? 'M' : 'L'} ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`);
    parts.push(`L ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

export const FishingBarometerDial: React.FC<FishingBarometerDialProps> = ({
  pressureInHg,
  pressureHpa,
  referencePressureInHg,
  referenceLabel,
  trend,
  onCenterKnobClick,
  className = '',
}) => {
  const redAngle = pressureToAngleDeg(pressureInHg);
  const goldAngle = pressureToAngleDeg(referencePressureInHg);
  const verdict = getCatfishPressureVerdict(pressureInHg, trend);
  const deltaInHg = pressureInHg - referencePressureInHg;

  // Fixed catfish pressure arc wedges anchored permanently to inHg bands
  const fixedZonePaths = useMemo(() => {
    return getFixedCatfishArcZones(-104, 104).map((seg) => ({
      ...seg,
      path: createAnnularSectorPath(CX, CY, 110, 178, seg.startDeg, seg.endDeg),
    }));
  }, []);

  // Precompute static dial geometry once
  const dialGeometry = useMemo(() => {
    const bezelPath = createBezelLugsPath(CX, CY);
    const knurledPath = createKnurledCapPath(CX, CY, 22, 20.3, 40);

    // Outer inHg ticks (29.00 to 31.00 in 0.01 steps = 201 ticks)
    const inHgTicks: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      width: number;
      key: number;
    }> = [];

    for (let i = 0; i <= 200; i++) {
      const val = 29 + i * 0.01;
      const deg = pressureToAngleDeg(val);
      const isMajor = i % 10 === 0;
      const isMedium = !isMajor && i % 5 === 0;

      const rStart = 143.5;
      const rEnd = isMajor ? 154.5 : isMedium ? 151.5 : 148.5;
      const p1 = polarToCartesian(CX, CY, rStart, deg);
      const p2 = polarToCartesian(CX, CY, rEnd, deg);

      inHgTicks.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        width: isMajor ? 1.75 : isMedium ? 1.15 : 0.7,
        key: i,
      });
    }

    // Outer inHg labels (29, 1..9, 30, 1..9, 31)
    const inHgLabels: Array<{
      x: number;
      y: number;
      deg: number;
      text: string;
      isWhole: boolean;
      key: number;
    }> = [];

    for (let i = 0; i <= 20; i++) {
      const val = 29 + i * 0.1;
      const deg = pressureToAngleDeg(val);
      const isWhole = i === 0 || i === 10 || i === 20;
      const text = i === 0 ? '29' : i === 10 ? '30' : i === 20 ? '31' : String(i % 10);
      const pos = polarToCartesian(CX, CY, isWhole ? 165 : 164.5, deg);
      inHgLabels.push({
        x: pos.x,
        y: pos.y,
        deg,
        text,
        isWhole,
        key: i,
      });
    }

    // Inner Millibar ticks (980 to 1050 in 2 mb steps)
    const mbTicks: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      width: number;
      key: number;
    }> = [];

    for (let mb = 980; mb <= 1050; mb += 2) {
      const inHg = mb / 33.86389;
      const deg = (inHg - 30.0) * 95;
      const isMajor = mb % 10 === 0;
      const rStart = 141.5;
      const rEnd = isMajor ? 133.5 : 137.5;
      const p1 = polarToCartesian(CX, CY, rStart, deg);
      const p2 = polarToCartesian(CX, CY, rEnd, deg);
      mbTicks.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        width: isMajor ? 1.5 : 0.8,
        key: mb,
      });
    }

    // Inner Millibar labels (980..1050 every 10 mb)
    const mbLabels: Array<{
      x: number;
      y: number;
      deg: number;
      text: string;
      key: number;
    }> = [];

    for (let mb = 980; mb <= 1050; mb += 10) {
      const inHg = mb / 33.86389;
      const deg = (inHg - 30.0) * 95;
      const pos = polarToCartesian(CX, CY, 123, deg);
      mbLabels.push({
        x: pos.x,
        y: pos.y,
        deg,
        text: String(mb),
        key: mb,
      });
    }

    const inHgUnitPos = polarToCartesian(CX, CY, 165, -102);
    const mbUnitPos = polarToCartesian(CX, CY, 124, -85);

    return {
      bezelPath,
      knurledPath,
      inHgTicks,
      inHgLabels,
      mbTicks,
      mbLabels,
      inHgUnitPos,
      mbUnitPos,
    };
  }, []);

  const signedDeltaText =
    Math.abs(deltaInHg) < 0.005
      ? '0.00'
      : `${deltaInHg > 0 ? '+' : ''}${deltaInHg.toFixed(2)}`;

  const verdictArrowX =
    verdict.level === 'LOW'
      ? CX + 44
      : verdict.level === 'HIGH'
      ? CX + 56
      : CX + 66;

  return (
    <div className={`relative select-none ${className}`}>
      <svg
        viewBox="0 0 500 500"
        className="w-full h-auto drop-shadow-[0_18px_36px_rgba(0,0,0,0.65)]"
        role="img"
        aria-label={`Fishing barometer reading ${pressureInHg.toFixed(2)} inches of mercury (${Math.round(pressureHpa)} millibars), catfish bite ${verdict.level}, trend ${trend}`}
      >
        <defs>
          {/* Matte rugged rubber bezel gradient */}
          <radialGradient id="baro-rubber-outer" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#3c4047" />
            <stop offset="45%" stopColor="#23262b" />
            <stop offset="85%" stopColor="#14161a" />
            <stop offset="100%" stopColor="#0a0b0d" />
          </radialGradient>

          {/* Inner chamfered bezel ring */}
          <linearGradient id="baro-bezel-lip" x1="20%" y1="10%" x2="80%" y2="90%">
            <stop offset="0%" stopColor="#464b54" />
            <stop offset="35%" stopColor="#1e2126" />
            <stop offset="70%" stopColor="#0c0e11" />
            <stop offset="100%" stopColor="#2c3037" />
          </linearGradient>

          {/* Deep matte black dial face */}
          <radialGradient id="baro-dial-bg" cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#14181f" />
            <stop offset="65%" stopColor="#090b0f" />
            <stop offset="100%" stopColor="#040507" />
          </radialGradient>

          {/* Fixed Catfish Condition Zone Gradients */}
          <radialGradient id="baro-zone-good-steady" cx="50%" cy="45%" r="58%">
            <stop offset="0%" stopColor="#4ade80" />
            <stop offset="100%" stopColor="#16a34a" />
          </radialGradient>
          <radialGradient id="baro-zone-good-low" cx="50%" cy="45%" r="58%">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#0ea5e9" />
          </radialGradient>
          <radialGradient id="baro-zone-fair" cx="50%" cy="45%" r="58%">
            <stop offset="0%" stopColor="#fcd34d" />
            <stop offset="100%" stopColor="#f59e0b" />
          </radialGradient>
          <radialGradient id="baro-zone-tough" cx="50%" cy="45%" r="58%">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="100%" stopColor="#f43f5e" />
          </radialGradient>

          {/* Metallic gold reference needle */}
          <linearGradient id="baro-gold-needle" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9d7723" />
            <stop offset="45%" stopColor="#f3da88" />
            <stop offset="100%" stopColor="#b0872c" />
          </linearGradient>

          {/* Red primary pressure needle */}
          <linearGradient id="baro-red-needle" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#c52216" />
            <stop offset="45%" stopColor="#ff533d" />
            <stop offset="100%" stopColor="#d42719" />
          </linearGradient>

          {/* Machined brass center hub */}
          <radialGradient id="baro-brass-hub" cx="38%" cy="34%" r="65%">
            <stop offset="0%" stopColor="#fff4c4" />
            <stop offset="32%" stopColor="#e8c76b" />
            <stop offset="72%" stopColor="#b48a30" />
            <stop offset="100%" stopColor="#6d5015" />
          </radialGradient>

          {/* Subtle glass dome highlight */}
          <linearGradient id="baro-glass-sheen" x1="15%" y1="5%" x2="70%" y2="65%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.11" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          {/* Soft shadow under needles */}
          <filter id="baro-needle-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="1.5" dy="3" stdDeviation="2.2" floodColor="#000000" floodOpacity="0.6" />
          </filter>

          {/* Subtle rubber bevel shadow */}
          <filter id="baro-inset-shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000000" floodOpacity="0.8" />
          </filter>
        </defs>

        {/* 1. Rugged Notched Rubber Housing */}
        <path
          d={dialGeometry.bezelPath}
          fill="url(#baro-rubber-outer)"
          stroke="#111317"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Outer rubber molding highlight ring */}
        <circle
          cx={CX}
          cy={CY}
          r={215}
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.06"
          strokeWidth="1.5"
        />
        {/* Recessed chamfered bezel */}
        <circle
          cx={CX}
          cy={CY}
          r={205}
          fill="url(#baro-bezel-lip)"
          stroke="#08090c"
          strokeWidth="2"
        />
        {/* Live Condition Accent Ring (matches Tactical Map Command Pod) */}
        <circle
          cx={CX}
          cy={CY}
          r={194}
          fill="#0a0c10"
          stroke={verdict.accentHex}
          strokeOpacity="0.85"
          strokeWidth="4.5"
        />

        {/* 2. Deep Black Dial Faceplate */}
        <circle cx={CX} cy={CY} r={189} fill="url(#baro-dial-bg)" />

        {/* 3. Fixed Catfish Condition Arc Wedges (anchored to inHg pressure bands) */}
        <g stroke="#080c12" strokeWidth="2.2" strokeLinejoin="round">
          {fixedZonePaths.map((seg) => (
            <path key={seg.id} d={seg.path} fill={seg.gradientId} />
          ))}
        </g>

        {/* Crisp outer rim contour around the colored arc */}
        <path
          d={createAnnularSectorPath(CX, CY, 177.2, 178.4, -104, 104)}
          fill="#090b0f"
          opacity="0.45"
        />

        {/* 4. Precision Dual-Unit Scale Ticks */}
        <g stroke="#080a0d" strokeLinecap="round">
          {dialGeometry.inHgTicks.map((t) => (
            <line
              key={`inhg-${t.key}`}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              strokeWidth={t.width}
            />
          ))}
          {dialGeometry.mbTicks.map((t) => (
            <line
              key={`mb-${t.key}`}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              strokeWidth={t.width}
              strokeOpacity="0.9"
            />
          ))}
        </g>

        {/* 5. Outer inHg Numerals (29 .. 30 .. 31) */}
        <g fill="#080a0d" textAnchor="middle" dominantBaseline="central">
          {dialGeometry.inHgLabels.map((lbl) => (
            <text
              key={`lbl-${lbl.key}`}
              x={lbl.x}
              y={lbl.y}
              transform={`rotate(${lbl.deg} ${lbl.x} ${lbl.y})`}
              fontSize={lbl.isWhole ? 20 : 12.5}
              fontWeight={lbl.isWhole ? 900 : 700}
              fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
              letterSpacing={lbl.isWhole ? '-0.5' : '0'}
            >
              {lbl.text}
            </text>
          ))}

          {/* inHg unit label beneath 29 */}
          <text
            x={dialGeometry.inHgUnitPos.x}
            y={dialGeometry.inHgUnitPos.y}
            fontSize="8.5"
            fontWeight="800"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            inHg
          </text>

          {/* Inner Millibar Numerals (980 .. 1050) */}
          {dialGeometry.mbLabels.map((lbl) => (
            <text
              key={`mblbl-${lbl.key}`}
              x={lbl.x}
              y={lbl.y}
              transform={`rotate(${lbl.deg} ${lbl.x} ${lbl.y})`}
              fontSize="9.2"
              fontWeight="800"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {lbl.text}
            </text>
          ))}

          {/* Millibars label */}
          <text
            x={dialGeometry.mbUnitPos.x}
            y={dialGeometry.mbUnitPos.y}
            transform={`rotate(${-85} ${dialGeometry.mbUnitPos.x} ${dialGeometry.mbUnitPos.y})`}
            fontSize="6.8"
            fontWeight="700"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            Millibars
          </text>
        </g>

        {/* 6. Bold Catfish Bite Verdict + Inline Trend Arrow (matches Tactical Map Gauge) */}
        <g fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
          <text
            x={CX - 10}
            y={324}
            textAnchor="middle"
            fill={verdict.accentHex}
            fontSize="30"
            fontWeight="900"
            letterSpacing="1.2"
          >
            {verdict.level}
          </text>
          {/* Vector Trend Arrow beside Pressure Zone (colored independently for Rising/Falling/Steady) */}
          <g
            transform={`translate(${verdictArrowX}, 313)`}
            fill="none"
            stroke={verdict.trendArrowHex}
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {trend === 'falling' && (
              <>
                <line x1="-8" y1="-6.5" x2="8" y2="6.5" />
                <polyline points="0 6.5 8 6.5 8 -1.5" />
              </>
            )}
            {trend === 'rising' && (
              <>
                <line x1="-8" y1="6.5" x2="8" y2="-6.5" />
                <polyline points="0 -6.5 8 -6.5 8 1.5" />
              </>
            )}
            {trend === 'steady' && <line x1="-8" y1="0" x2="8" y2="0" />}
          </g>
        </g>

        {/* 7. Crisp 1-Line Reason Subtitle */}
        <text
          x={CX}
          y={341}
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize="10"
          fontWeight="600"
          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
        >
          {verdict.shortReason}
        </text>

        {/* 8. Compact Catfish Pressure Zone Key (2x2 high-contrast chips matching the 4 fixed dial arcs 1-to-1) */}
        <g fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif">
          {/* LOW · < 29.70 */}
          <rect
            x="132"
            y="350"
            width="114"
            height="19"
            rx="9.5"
            fill={verdict.level === 'LOW' ? 'rgba(56, 189, 248, 0.22)' : '#121722'}
            stroke={verdict.level === 'LOW' ? '#38bdf8' : '#263042'}
            strokeWidth={verdict.level === 'LOW' ? 1.5 : 0.9}
          />
          <circle cx="143" cy="359.5" r="3.6" fill="#38bdf8" />
          <text
            x="151"
            y="360"
            dominantBaseline="central"
            fill={verdict.level === 'LOW' ? '#ffffff' : '#94a3b8'}
            fontSize="8.4"
            fontWeight={verdict.level === 'LOW' ? 800 : 600}
          >
            LOW · &lt; 29.70
          </text>

          {/* IDEAL · 29.70–30.15 */}
          <rect
            x="254"
            y="350"
            width="114"
            height="19"
            rx="9.5"
            fill={verdict.level === 'IDEAL' ? 'rgba(74, 222, 128, 0.22)' : '#121722'}
            stroke={verdict.level === 'IDEAL' ? '#4ade80' : '#263042'}
            strokeWidth={verdict.level === 'IDEAL' ? 1.5 : 0.9}
          />
          <circle cx="265" cy="359.5" r="3.6" fill="#4ade80" />
          <text
            x="273"
            y="360"
            dominantBaseline="central"
            fill={verdict.level === 'IDEAL' ? '#ffffff' : '#94a3b8'}
            fontSize="8.2"
            fontWeight={verdict.level === 'IDEAL' ? 800 : 600}
          >
            IDEAL · 29.7–30.15
          </text>

          {/* HIGH · 30.15–30.30 */}
          <rect
            x="132"
            y="373"
            width="114"
            height="19"
            rx="9.5"
            fill={verdict.level === 'HIGH' ? 'rgba(245, 158, 11, 0.22)' : '#121722'}
            stroke={verdict.level === 'HIGH' ? '#fbbf24' : '#263042'}
            strokeWidth={verdict.level === 'HIGH' ? 1.5 : 0.9}
          />
          <circle cx="143" cy="382.5" r="3.6" fill="#fbbf24" />
          <text
            x="151"
            y="383"
            dominantBaseline="central"
            fill={verdict.level === 'HIGH' ? '#ffffff' : '#94a3b8'}
            fontSize="8.4"
            fontWeight={verdict.level === 'HIGH' ? 800 : 600}
          >
            HIGH · 30.15–30.30
          </text>

          {/* TOUGH · > 30.30 */}
          <rect
            x="254"
            y="373"
            width="114"
            height="19"
            rx="9.5"
            fill={verdict.level === 'TOUGH' ? 'rgba(244, 63, 94, 0.22)' : '#121722'}
            stroke={verdict.level === 'TOUGH' ? '#fb7185' : '#263042'}
            strokeWidth={verdict.level === 'TOUGH' ? 1.5 : 0.9}
          />
          <circle cx="265" cy="382.5" r="3.6" fill="#fb7185" />
          <text
            x="273"
            y="383"
            dominantBaseline="central"
            fill={verdict.level === 'TOUGH' ? '#ffffff' : '#94a3b8'}
            fontSize="8.4"
            fontWeight={verdict.level === 'TOUGH' ? 800 : 600}
          >
            TOUGH · &gt; 30.30
          </text>
        </g>

        {/* 9. Bottom Live Digital Readout */}
        <g textAnchor="middle" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
          <text
            x={CX}
            y={411}
            fill="#f1f5f9"
            fontSize="13.5"
            fontWeight="800"
            letterSpacing="0.3"
          >
            {pressureInHg.toFixed(2)} inHg · {Math.round(pressureHpa)} mb
          </text>
          <text
            x={CX}
            y={425.5}
            fill="#94a3b8"
            fontSize="8.5"
            fontWeight="700"
            letterSpacing="0.6"
          >
            {referenceLabel.toUpperCase()}: {referencePressureInHg.toFixed(2)} ({signedDeltaText})
          </text>
        </g>

        {/* 10. Gold Reference Needle (3h Ago or Trip Launch Pin) */}
        <g
          filter="url(#baro-needle-shadow)"
          style={{
            transform: `rotate(${goldAngle}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="motion-reduce:transition-none"
        >
          {/* Tapered brass reference hand */}
          <polygon
            points="248.4,250 251.6,250 250.6,105 249.4,105"
            fill="url(#baro-gold-needle)"
          />
          <circle cx={CX} cy={105} r={1.2} fill="#f5de96" />
        </g>

        {/* 11. Red Primary Live Pressure Needle (with counterweight tail) */}
        <g
          filter="url(#baro-needle-shadow)"
          style={{
            transform: `rotate(${redAngle}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="motion-reduce:transition-none"
        >
          {/* Main forward pointer reaching into tick band */}
          <polygon
            points="247.4,250 252.6,250 250.9,89 249.1,89"
            fill="url(#baro-red-needle)"
          />
          {/* Compact counterweight tail (keeps lower verdict readout completely unobstructed) */}
          <polygon
            points="246.8,250 253.2,250 254.6,294 245.4,294"
            fill="url(#baro-red-needle)"
          />
          <line
            x1={CX}
            y1={92}
            x2={CX}
            y2={291}
            stroke="#ff8a78"
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
        </g>

        {/* 12. Machined Knurled Brass Center Knob */}
        <g
          onClick={
            onCenterKnobClick
              ? (e) => {
                  e.currentTarget.blur();
                  onCenterKnobClick();
                }
              : undefined
          }
          className={
            onCenterKnobClick
              ? 'cursor-pointer group outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]'
              : ''
          }
          role={onCenterKnobClick ? 'button' : undefined}
          tabIndex={onCenterKnobClick ? 0 : undefined}
          aria-label={onCenterKnobClick ? 'Pin gold reference needle to current pressure' : undefined}
          onKeyDown={
            onCenterKnobClick
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onCenterKnobClick();
                  }
                }
              : undefined
          }
        >
          <title>
            {onCenterKnobClick
              ? 'Click brass knob to pin gold reference needle to current reading'
              : 'Barometer set-hand hub'}
          </title>
          <circle cx={CX} cy={CY} r={24.5} fill="#000000" fillOpacity="0.45" />
          <path
            d={dialGeometry.knurledPath}
            fill="url(#baro-brass-hub)"
            stroke="#5e4312"
            strokeWidth="0.9"
          />
          <circle
            cx={CX}
            cy={CY}
            r={18.5}
            fill="url(#baro-brass-hub)"
            stroke="#fce7a2"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          <circle
            cx={CX}
            cy={CY}
            r={13}
            fill="none"
            stroke="#8a651c"
            strokeOpacity="0.4"
            strokeWidth="0.8"
          />
          <circle cx={CX - 4} cy={CY - 4} r={3.5} fill="#ffffff" fillOpacity="0.28" />
        </g>

        {/* 13. Subtle Curved Glass Lens Highlight */}
        <path
          d="M 88 180 A 184 184 0 0 1 395 135 A 210 150 0 0 0 88 180 Z"
          fill="url(#baro-glass-sheen)"
          pointerEvents="none"
        />
      </svg>
    </div>
  );
};

export interface MiniBarometerDialProps {
  pressureInHg: number;
  referencePressureInHg: number;
  trend: 'rising' | 'falling' | 'steady';
  compact?: boolean;
  className?: string;
}

/**
 * Compact marine-dash version of FishingBarometerDial designed for the top-left
 * of the Tactical Map info bar. Uses high-visibility fishing-condition arc colors
 * (Emerald = Prime/Good, Amber = Fair, Rose = Tough/Extreme) plus live red & gold
 * reference needles so anglers can judge conditions at a 1-second glance.
 */
export const MiniBarometerDial: React.FC<MiniBarometerDialProps> = ({
  pressureInHg,
  referencePressureInHg,
  trend,
  compact = false,
  className = '',
}) => {
  const redAngle = pressureToAngleDeg(pressureInHg);
  const goldAngle = pressureToAngleDeg(referencePressureInHg);
  const verdict = getCatfishPressureVerdict(pressureInHg, trend);

  const miniFixedZones = useMemo(() => {
    return getFixedCatfishArcZones(-108, 108).map((seg) => ({
      ...seg,
      path: createAnnularSectorPath(CX, CY, 118, 178, seg.startDeg, seg.endDeg),
    }));
  }, []);

  const miniGeometry = useMemo(() => {
    const bezelPath = createBezelLugsPath(CX, CY);

    // Clean major ticks every 0.20 inHg (29.0 .. 31.0) so they stay sharp when small
    const ticks: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean; key: number }> = [];
    for (let i = 0; i <= 10; i++) {
      const val = 29 + i * 0.2;
      const deg = pressureToAngleDeg(val);
      const major = i === 0 || i === 5 || i === 10;
      const p1 = polarToCartesian(CX, CY, major ? 124 : 138, deg);
      const p2 = polarToCartesian(CX, CY, 174, deg);
      ticks.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major, key: i });
    }

    return {
      bezelPath,
      ticks,
    };
  }, []);

  return (
    <div className={`relative select-none ${className}`}>
      <svg
        viewBox="0 0 500 500"
        className="w-full h-full block"
        role="img"
        aria-label={`Mini barometer ${pressureInHg.toFixed(2)} inHg, ${verdict.level} fishing pressure`}
      >
        <defs>
          <radialGradient id="mini-baro-rubber" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#3c4350" />
            <stop offset="55%" stopColor="#1e2430" />
            <stop offset="100%" stopColor="#0b0f17" />
          </radialGradient>
          <radialGradient id="mini-baro-face" cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="#18202c" />
            <stop offset="70%" stopColor="#0b0f17" />
            <stop offset="100%" stopColor="#05070b" />
          </radialGradient>
          <radialGradient id="mini-baro-brass" cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#fff5c8" />
            <stop offset="45%" stopColor="#e6c05e" />
            <stop offset="100%" stopColor="#7c5b17" />
          </radialGradient>
          <linearGradient id="mini-baro-glass" x1="15%" y1="5%" x2="72%" y2="68%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Notched Marine Bezel */}
        <path
          d={miniGeometry.bezelPath}
          fill="url(#mini-baro-rubber)"
          stroke="#090d14"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        {/* Live Condition Accent Ring */}
        <circle
          cx={CX}
          cy={CY}
          r={204}
          fill="#0a0e16"
          stroke={verdict.accentHex}
          strokeOpacity="0.7"
          strokeWidth="8"
        />
        {/* Deep Dark Dial Face */}
        <circle cx={CX} cy={CY} r={192} fill="url(#mini-baro-face)" />

        {/* Fixed Catfish Condition Arc (anchored permanently to inHg bands) */}
        <g stroke="#080c12" strokeWidth="5" strokeLinejoin="round">
          {miniFixedZones.map((seg) => (
            <path
              key={seg.id}
              d={seg.path}
              fill={seg.fillHex}
              fillOpacity={seg.fillOpacity}
            />
          ))}
        </g>

        {/* Crisp Major Scale Ticks */}
        <g stroke="#05070b" strokeLinecap="round">
          {miniGeometry.ticks.map((t) => (
            <line
              key={t.key}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              strokeWidth={t.major ? 10 : 5.5}
            />
          ))}
        </g>

        {/* Crisp 29 / 30 / 31 Scale Numerals + Bold Lower Status Readout (on full mini dial) */}
        {!compact && (
          <>
            <g
              fill="#e2e8f0"
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
              fontSize="34"
              fontWeight="900"
            >
              <text x="156" y="258">29</text>
              <text x={CX} y="156">30</text>
              <text x="344" y="258">31</text>
            </g>
            <g textAnchor="middle" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
              <text
                x={CX}
                y={352}
                fill={verdict.accentHex}
                fontSize="66"
                fontWeight="900"
                letterSpacing="1"
              >
                {verdict.level}
              </text>
              <text
                x={CX}
                y={404}
                fill="#cbd5e1"
                fontSize="44"
                fontWeight="800"
              >
                {pressureInHg.toFixed(2)}
              </text>
            </g>
          </>
        )}

        {/* Gold 3h / Launch Reference Needle */}
        <g
          style={{
            transform: `rotate(${goldAngle}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <polygon points="241,250 259,250 254,84 246,84" fill="#f5d273" stroke="#6b4e12" strokeWidth="3" />
        </g>

        {/* Bright Red Live Pressure Needle */}
        <g
          style={{
            transform: `rotate(${redAngle}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <polygon points="238,250 262,250 255,68 245,68" fill="#ff4733" stroke="#7f1208" strokeWidth="3" />
          <polygon points="239,250 261,250 266,310 234,310" fill="#dc2626" />
        </g>

        {/* Machined Brass Center Hub */}
        <circle cx={CX} cy={CY} r={34} fill="url(#mini-baro-brass)" stroke="#4f370c" strokeWidth="5" />
        <circle cx={CX - 8} cy={CY - 8} r={8} fill="#ffffff" fillOpacity="0.4" />

        {/* Curved Glass Lens Sheen */}
        <path
          d="M 88 180 A 184 184 0 0 1 395 135 A 210 150 0 0 0 88 180 Z"
          fill="url(#mini-baro-glass)"
          pointerEvents="none"
        />
      </svg>
    </div>
  );
};

export interface BarometerCommandBezelProps {
  pressureInHg: number;
  referencePressureInHg: number;
  trend: 'rising' | 'falling' | 'steady';
  onOpenPressureGuide: () => void;
  // Upper Sky & Weather Horizon Arc (tappable -> opens Sun & Lunar Guide)
  isDaytime?: boolean;
  skyProgress?: number; // 0.0 (left horizon) .. 0.5 (zenith) .. 1.0 (right horizon)
  skyPhase?: 'dawn' | 'day' | 'dusk' | 'night';
  weatherCondition?: 'clear' | 'partly_cloudy' | 'overcast' | 'rain' | 'storm' | 'snow';
  weatherLabel?: string;
  moonPhaseName?: string;
  moonIlluminationPercent?: number;
  solunarRating?: 'Major' | 'Minor' | 'Inactive';
  nextEventLabel?: string;
  onOpenSkyMoonGuide?: () => void;
  // Lower 3 Curved Bezel Controls
  heatActive: boolean;
  onToggleHeat: () => void;
  activeFiltersCount: number;
  filterOpen: boolean;
  onToggleFilters: () => void;
  offlineReady: boolean;
  isBanking: boolean;
  bankingPercent: number;
  offlineOpen: boolean;
  onToggleOffline: () => void;
  className?: string;
}

/**
 * Integrated Marine Helm Command Pod:
 * - Upper curved bezel (-82° to +82°): Live Sky & Weather Horizon Arc
 *   (GPS/UTC Sun by day, accurate Moon phase by night, live clouds/rain/storm,
 *   plus subtle Solunar bite halo when a Major/Minor feeding window is active).
 * - Center dial: Live fishing barometer with red + gold needles & inline trend arrow.
 * - Lower curved bezel: 3 sculpted buttons (Heat Map / Map Pin Filters / 50-Mi Offline).
 */
export const BarometerCommandBezel: React.FC<BarometerCommandBezelProps> = ({
  pressureInHg,
  referencePressureInHg,
  trend,
  onOpenPressureGuide,
  isDaytime = true,
  skyProgress = 0.5,
  skyPhase = 'day',
  weatherCondition = 'clear',
  weatherLabel = 'Clear Sky',
  moonPhaseName = 'Waxing Gibbous',
  moonIlluminationPercent = 65,
  solunarRating = 'Inactive',
  nextEventLabel = '',
  onOpenSkyMoonGuide,
  heatActive,
  onToggleHeat,
  activeFiltersCount,
  filterOpen,
  onToggleFilters,
  offlineReady,
  isBanking,
  bankingPercent,
  offlineOpen,
  onToggleOffline,
  className = '',
}) => {
  const BCX = 320;
  const BCY = 320;
  const redAngle = pressureToAngleDeg(pressureInHg);
  const goldAngle = pressureToAngleDeg(referencePressureInHg);
  const verdict = getCatfishPressureVerdict(pressureInHg, trend);

  const clampedSkyProgress = Math.max(0, Math.min(1, skyProgress));
  // Celestial body sweeps cleanly across upper bezel from -64° (left horizon) to +64° (right horizon)
  const celestialAngle = -64 + clampedSkyProgress * 128;
  const celestialPos = polarToCartesian(BCX, BCY, 261.5, celestialAngle);

  const geom = useMemo(() => {
    // Full-bleed Upper Sky & Weather Horizon Arc (flush from inner collar r=214 to outer metal bezel r=309)
    const upperBezelPath = createAnnularSectorPath(BCX, BCY, 214, 309, -86, 86);
    const upperSpecularRimPath = createAnnularSectorPath(BCX, BCY, 305.5, 309, -85.5, 85.5);
    const upperSolunarRimPath = createAnnularSectorPath(BCX, BCY, 302.5, 309, -85.5, 85.5);
    // Subtle curved glass highlight hugging the upper-left sky arch
    const upperGlassSheenPath = createAnnularSectorPath(BCX, BCY, 272, 306, -58, 28);
    // Whisper-thin celestial transit arc track from left horizon to right horizon
    const trackStart = polarToCartesian(BCX, BCY, 261.5, -75);
    const trackEnd = polarToCartesian(BCX, BCY, 261.5, 75);
    const celestialTrackPath = `M ${trackStart.x.toFixed(2)} ${trackStart.y.toFixed(2)} A 261.5 261.5 0 0 1 ${trackEnd.x.toFixed(2)} ${trackEnd.y.toFixed(2)}`;
    // Left & right horizon anchor points for Sunrise / Sunset glows & sun-crest domes
    const leftHorizonPos = polarToCartesian(BCX, BCY, 261.5, -86);
    const rightHorizonPos = polarToCartesian(BCX, BCY, 261.5, 86);

    // 3 sculpted curved lower bezel buttons (symmetrical across the exposed lower half)
    const heatBezelPath = createAnnularSectorPath(BCX, BCY, 216, 304, 214, 273);
    const filterBezelPath = createAnnularSectorPath(BCX, BCY, 216, 304, 150, 210);
    const offlineBezelPath = createAnnularSectorPath(BCX, BCY, 216, 304, 87, 146);

    // Bright chamfered outer rim arcs on each curved lower button so the lower bevel stands out clearly
    const heatRimPath = createAnnularSectorPath(BCX, BCY, 297, 304, 215, 272);
    const filterRimPath = createAnnularSectorPath(BCX, BCY, 297, 304, 151, 209);
    const offlineRimPath = createAnnularSectorPath(BCX, BCY, 297, 304, 88, 145);

    // Icon anchor points (dead center of each curved bezel button, upright)
    const heatPos = polarToCartesian(BCX, BCY, 259, 243.5);
    const filterPos = polarToCartesian(BCX, BCY, 259, 180);
    const offlinePos = polarToCartesian(BCX, BCY, 259, 116.5);

    // Night starfield points along upper arc (clustered in the darker upper sky)
    const nightStars = [
      { ...polarToCartesian(BCX, BCY, 282, -48), r: 3.0 },
      { ...polarToCartesian(BCX, BCY, 242, -30), r: 2.3 },
      { ...polarToCartesian(BCX, BCY, 288, -12), r: 2.6 },
      { ...polarToCartesian(BCX, BCY, 250, 6), r: 3.4 },
      { ...polarToCartesian(BCX, BCY, 286, 24), r: 2.4 },
      { ...polarToCartesian(BCX, BCY, 244, 42), r: 2.8 },
      { ...polarToCartesian(BCX, BCY, 280, 54), r: 2.5 },
    ];

    // Inner scale ticks (29.0 .. 31.0 every 0.20 inHg)
    const ticks: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean; key: number }> = [];
    for (let i = 0; i <= 10; i++) {
      const val = 29 + i * 0.2;
      const deg = pressureToAngleDeg(val);
      const major = i === 0 || i === 5 || i === 10;
      const p1 = polarToCartesian(BCX, BCY, major ? 126 : 140, deg);
      const p2 = polarToCartesian(BCX, BCY, 174, deg);
      ticks.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major, key: i });
    }

    return {
      upperBezelPath,
      upperSpecularRimPath,
      upperSolunarRimPath,
      upperGlassSheenPath,
      celestialTrackPath,
      leftHorizonPos,
      rightHorizonPos,
      heatBezelPath,
      filterBezelPath,
      offlineBezelPath,
      heatRimPath,
      filterRimPath,
      offlineRimPath,
      heatPos,
      filterPos,
      offlinePos,
      nightStars,
      ticks,
    };
  }, []);

  // Fixed inner catfish barometer arc zones (never repaint whole dial when falling)
  const fixedBaroZones = useMemo(() => {
    return getFixedCatfishArcZones(-108, 108).map((seg) => ({
      ...seg,
      path: createAnnularSectorPath(BCX, BCY, 120, 178, seg.startDeg, seg.endDeg),
    }));
  }, []);

  const isFilterHighlighted = activeFiltersCount > 0 || filterOpen;
  const isOfflineCyan = !isBanking && (offlineReady || offlineOpen);

  // Pick live base sky gradient ID based on time-of-day + weather report
  // (Sunrise/Sunset atmospheric horizon glows layer seamlessly on top and flip Day vs Night)
  const skyFillId =
    weatherCondition === 'storm'
      ? 'url(#cmd-sky-storm)'
      : weatherCondition === 'rain' || weatherCondition === 'overcast' || weatherCondition === 'snow'
      ? isDaytime
        ? 'url(#cmd-sky-overcast)'
        : 'url(#cmd-sky-night-cloudy)'
      : !isDaytime
      ? 'url(#cmd-sky-night)'
      : 'url(#cmd-sky-day)';

  // Horizon glow intensity: vibrant on clear/partly-cloudy skies, softer under overcast/rain/storm
  const isClearishSky = weatherCondition === 'clear' || weatherCondition === 'partly_cloudy';
  const sunriseGlowOpacity = isClearishSky
    ? skyPhase === 'dawn'
      ? 1
      : 0.9
    : 0.45;
  const sunsetGlowOpacity = isClearishSky
    ? skyPhase === 'dusk'
      ? 1
      : 0.92
    : 0.45;

  // Solunar active rim highlight on the top arc (subtle glass specular edge during normal hours)
  const hasActiveSolunar = solunarRating === 'Major' || solunarRating === 'Minor';
  const upperRimFill =
    solunarRating === 'Major'
      ? '#34d399'
      : solunarRating === 'Minor'
      ? '#fbbf24'
      : '#ffffff';
  const upperRimOpacity = hasActiveSolunar ? 0.88 : 0.2;

  // Accurate Moon shadow offset for nighttime moon phase disc
  const moonPhaseLower = moonPhaseName.toLowerCase();
  const isWaning = moonPhaseLower.includes('waning') || moonPhaseLower.includes('last') || moonPhaseLower.includes('third');
  const moonIllum = Math.max(0, Math.min(100, moonIlluminationPercent));
  // Shadow circle offset: 0% -> 0 (fully dark), 50% -> +/-18 (half moon), 100% -> +/-40 (fully lit)
  const moonShadowShift = (moonIllum / 100) * 38 * (isWaning ? 1 : -1);

  const skyOrientationLabel = isDaytime ? 'Sunrise → Sunset' : 'Sunset → Sunrise';
  const skyTooltip = `${weatherLabel} (${skyOrientationLabel})${nextEventLabel ? ` · ${nextEventLabel}` : ''} · ${moonPhaseName} (${moonIllum}%)${
    solunarRating !== 'Inactive' ? ` · ${solunarRating} Bite Window Active` : ''
  }. Tap for Sun & Lunar Guide.`;

  return (
    <div className={`relative select-none ${className}`}>
      <svg
        viewBox="0 0 640 640"
        className="w-full h-full block overflow-visible [-webkit-tap-highlight-color:transparent]"
        role="group"
        aria-label="Marine barometer, live sky weather arc, and tactical map bezel controls"
      >
        <defs>
          {/* Pronounced machined metallic chassis & lower bevel lighting */}
          <linearGradient id="cmd-outer-chassis" x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="35%" stopColor="#334155" />
            <stop offset="70%" stopColor="#475569" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>

          {/* Full-Bleed Dynamic Sky Base Gradients (zenith-to-horizon depth) */}
          <linearGradient id="cmd-sky-day" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0369a1" />
            <stop offset="48%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
          <linearGradient id="cmd-sky-night" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#060b18" />
            <stop offset="55%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#1e1b4b" />
          </linearGradient>
          <linearGradient id="cmd-sky-overcast" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="65%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <linearGradient id="cmd-sky-night-cloudy" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#0b1120" />
          </linearGradient>
          <linearGradient id="cmd-sky-storm" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#090e1a" />
          </linearGradient>

          {/* Smooth Radial Sunrise & Sunset Horizon Glows (Zero Hard Cutoff Lines; Flip Day vs Night) */}
          <radialGradient
            id="cmd-glow-sunrise-left"
            gradientUnits="userSpaceOnUse"
            cx={geom.leftHorizonPos.x}
            cy={geom.leftHorizonPos.y + 8}
            r="168"
          >
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.96" />
            <stop offset="28%" stopColor="#fbbf24" stopOpacity="0.82" />
            <stop offset="56%" stopColor="#fb923c" stopOpacity="0.34" />
            <stop offset="82%" stopColor="#38bdf8" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="cmd-glow-sunrise-right"
            gradientUnits="userSpaceOnUse"
            cx={geom.rightHorizonPos.x}
            cy={geom.rightHorizonPos.y + 8}
            r="168"
          >
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.96" />
            <stop offset="28%" stopColor="#fbbf24" stopOpacity="0.82" />
            <stop offset="56%" stopColor="#fb923c" stopOpacity="0.34" />
            <stop offset="82%" stopColor="#38bdf8" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="cmd-glow-sunset-right"
            gradientUnits="userSpaceOnUse"
            cx={geom.rightHorizonPos.x}
            cy={geom.rightHorizonPos.y + 8}
            r="174"
          >
            <stop offset="0%" stopColor="#fed7aa" stopOpacity="0.94" />
            <stop offset="24%" stopColor="#f97316" stopOpacity="0.86" />
            <stop offset="50%" stopColor="#dc2626" stopOpacity="0.48" />
            <stop offset="76%" stopColor="#7e22ce" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="cmd-glow-sunset-left"
            gradientUnits="userSpaceOnUse"
            cx={geom.leftHorizonPos.x}
            cy={geom.leftHorizonPos.y + 8}
            r="174"
          >
            <stop offset="0%" stopColor="#fed7aa" stopOpacity="0.94" />
            <stop offset="24%" stopColor="#f97316" stopOpacity="0.86" />
            <stop offset="50%" stopColor="#dc2626" stopOpacity="0.48" />
            <stop offset="76%" stopColor="#7e22ce" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
          </radialGradient>

          {/* Subtle Curved Glass Reflection across Sky Window */}
          <linearGradient id="cmd-sky-glass-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
            <stop offset="60%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <clipPath id="cmd-sky-arc-clip">
            <path d={geom.upperBezelPath} />
          </clipPath>
          <clipPath id="cmd-moon-disc-clip">
            <circle cx={celestialPos.x} cy={celestialPos.y} r={20} />
          </clipPath>

          <linearGradient id="cmd-bezel-idle" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="55%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#283548" />
          </linearGradient>

          <linearGradient id="cmd-bezel-orange" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fb923c" />
            <stop offset="55%" stopColor="#ea580c" />
            <stop offset="100%" stopColor="#c2410c" />
          </linearGradient>

          <linearGradient id="cmd-bezel-cyan" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="55%" stopColor="#0891b2" />
            <stop offset="100%" stopColor="#0e7490" />
          </linearGradient>

          <linearGradient id="cmd-bezel-amber" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>

          <radialGradient id="cmd-dial-face" cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="#18202c" />
            <stop offset="70%" stopColor="#0b0f17" />
            <stop offset="100%" stopColor="#05070b" />
          </radialGradient>

          <radialGradient id="cmd-brass-hub" cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#fff5c8" />
            <stop offset="45%" stopColor="#e6c05e" />
            <stop offset="100%" stopColor="#7c5b17" />
          </radialGradient>

          <linearGradient id="cmd-glass-sheen" x1="15%" y1="5%" x2="72%" y2="68%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <filter id="cmd-drop-shadow" x="-18%" y="-18%" width="136%" height="136%">
            <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#020617" floodOpacity="0.9" />
          </filter>
        </defs>

        {/* 1. Prominent Outer Machined Metallic Housing Ring */}
        <circle
          cx={BCX}
          cy={BCY}
          r={314}
          fill="#090e18"
          stroke="url(#cmd-outer-chassis)"
          strokeWidth="9"
          filter="url(#cmd-drop-shadow)"
        />
        {/* Crisp outer contrast hairline so lower bevel pops off dark satellite imagery */}
        <circle
          cx={BCX}
          cy={BCY}
          r={318}
          fill="none"
          stroke="#cbd5e1"
          strokeOpacity="0.32"
          strokeWidth="2.5"
        />

        {/* 2. UPPER BEZEL: LIVE SKY & WEATHER HORIZON ARC (Sun by day, Moon by night + Clouds/Rain/Storm) */}
        <g
          role="button"
          tabIndex={0}
          aria-label={skyTooltip}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onOpenSkyMoonGuide?.();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onOpenSkyMoonGuide?.();
            }
          }}
          className="cursor-pointer group/sky outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]"
        >
          <title>{skyTooltip}</title>

          {/* Full-Bleed Sky Window Base (fills flush edge-to-edge between metal bezel & inner collar) */}
          <path
            d={geom.upperBezelPath}
            fill={skyFillId}
            stroke="#020617"
            strokeWidth="2.5"
            strokeLinejoin="round"
            className="transition-opacity duration-150 group-hover/sky:opacity-92 group-focus-visible/sky:stroke-sky-300"
          />

          {/* Clipped Sky Contents (Flipped Sunrise/Sunset Horizons, Track, Stars, Sun/Moon, Weather & Glass Depth) */}
          <g clipPath="url(#cmd-sky-arc-clip)" pointerEvents="none">
            {/* Smooth Blended Sunrise & Sunset Horizons — Day: Sunrise Left / Sunset Right · Night: Flips to Sunset Left / Sunrise Right */}
            {isDaytime ? (
              <>
                <rect
                  x="0"
                  y="0"
                  width="640"
                  height="340"
                  fill="url(#cmd-glow-sunrise-left)"
                  opacity={sunriseGlowOpacity}
                />
                <rect
                  x="0"
                  y="0"
                  width="640"
                  height="340"
                  fill="url(#cmd-glow-sunset-right)"
                  opacity={sunsetGlowOpacity}
                />
                {/* Soft Rising Sun Crest (Left) & Setting Sun Crest (Right) peeking over each horizon */}
                <circle
                  cx={geom.leftHorizonPos.x}
                  cy={geom.leftHorizonPos.y + 12}
                  r={22}
                  fill="#fef08a"
                  fillOpacity={sunriseGlowOpacity * 0.85}
                />
                <circle
                  cx={geom.rightHorizonPos.x}
                  cy={geom.rightHorizonPos.y + 12}
                  r={22}
                  fill="#fb923c"
                  fillOpacity={sunsetGlowOpacity * 0.85}
                />
              </>
            ) : (
              <>
                <rect
                  x="0"
                  y="0"
                  width="640"
                  height="340"
                  fill="url(#cmd-glow-sunset-left)"
                  opacity={sunsetGlowOpacity}
                />
                <rect
                  x="0"
                  y="0"
                  width="640"
                  height="340"
                  fill="url(#cmd-glow-sunrise-right)"
                  opacity={sunriseGlowOpacity}
                />
                {/* Flipped Night Horizons: Setting Sun Crest (Left) & Upcoming Sunrise Crest (Right) */}
                <circle
                  cx={geom.leftHorizonPos.x}
                  cy={geom.leftHorizonPos.y + 12}
                  r={20}
                  fill="#f97316"
                  fillOpacity={sunsetGlowOpacity * 0.8}
                />
                <circle
                  cx={geom.rightHorizonPos.x}
                  cy={geom.rightHorizonPos.y + 12}
                  r={20}
                  fill="#fde047"
                  fillOpacity={sunriseGlowOpacity * 0.82}
                />
              </>
            )}

            {/* Whisper-thin Celestial Arc Track connecting Left Horizon to Right Horizon */}
            <path
              d={geom.celestialTrackPath}
              fill="none"
              stroke="#ffffff"
              strokeOpacity={isDaytime ? 0.22 : 0.16}
              strokeWidth="2.2"
              strokeDasharray="6 10"
              strokeLinecap="round"
            />

            {/* Crisp Pinpoint Stars at Night (when not heavily overcast/raining) */}
            {!isDaytime && isClearishSky && (
              <g fill="#f8fafc" fillOpacity="0.86">
                {geom.nightStars.map((st, idx) => (
                  <circle key={idx} cx={st.x} cy={st.y} r={st.r} />
                ))}
              </g>
            )}

            {/* Traveling Sun (Daytime) OR Accurate Moon Phase Disc (Nighttime) */}
            {isDaytime ? (
              <g
                opacity={
                  weatherCondition === 'storm'
                    ? 0.25
                    : weatherCondition === 'rain' || weatherCondition === 'overcast'
                    ? 0.45
                    : 1
                }
              >
                {/* Soft Solar Glow */}
                <circle cx={celestialPos.x} cy={celestialPos.y} r={34} fill="#fbbf24" fillOpacity="0.28" />
                {/* 8 Crisp Sun Rays */}
                <g stroke="#fde047" strokeWidth="4.5" strokeLinecap="round">
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((rayDeg) => {
                    const r1 = polarToCartesian(celestialPos.x, celestialPos.y, 21, rayDeg);
                    const r2 = polarToCartesian(celestialPos.x, celestialPos.y, 28, rayDeg);
                    return <line key={rayDeg} x1={r1.x} y1={r1.y} x2={r2.x} y2={r2.y} />;
                  })}
                </g>
                <circle
                  cx={celestialPos.x}
                  cy={celestialPos.y}
                  r={15.5}
                  fill="#fde047"
                  stroke="#f59e0b"
                  strokeWidth="3"
                />
              </g>
            ) : (
              <g
                opacity={
                  weatherCondition === 'storm'
                    ? 0.3
                    : weatherCondition === 'rain' || weatherCondition === 'overcast'
                    ? 0.52
                    : 1
                }
              >
                {/* Moon Ambient Halo */}
                <circle cx={celestialPos.x} cy={celestialPos.y} r={30} fill="#e2e8f0" fillOpacity="0.16" />
                {/* Lit Moon Body */}
                <circle
                  cx={celestialPos.x}
                  cy={celestialPos.y}
                  r={19}
                  fill="#f8fafc"
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                />
                {/* Phase Shadow Cutout */}
                {moonIllum < 96 && (
                  <g clipPath="url(#cmd-moon-disc-clip)">
                    <circle
                      cx={celestialPos.x + moonShadowShift}
                      cy={celestialPos.y}
                      r={19.5}
                      fill="#13192b"
                    />
                  </g>
                )}
              </g>
            )}

            {/* LIVE WEATHER LAYER: PARTLY CLOUDY (Bright Cumulus Puffs beside Sun/Moon) */}
            {weatherCondition === 'partly_cloudy' && (
              <g fill="#f1f5f9" fillOpacity="0.93" stroke="#94a3b8" strokeWidth="2.5">
                <g transform={`translate(${(celestialPos.x + 12).toFixed(1)}, ${(celestialPos.y + 10).toFixed(1)})`}>
                  <path d="M -24 10 H 24 A 11 11 0 0 0 22 -11 A 15 15 0 0 0 -7 -14 A 12 12 0 0 0 -24 10 Z" />
                </g>
                {/* Secondary smaller distant cloud on opposite side of sky */}
                <g
                  transform={`translate(${
                    polarToCartesian(BCX, BCY, 258, celestialAngle > 0 ? -42 : 42).x.toFixed(1)
                  }, ${
                    polarToCartesian(BCX, BCY, 258, celestialAngle > 0 ? -42 : 42).y.toFixed(1)
                  }) scale(0.72)`}
                  fillOpacity="0.72"
                >
                  <path d="M -24 10 H 24 A 11 11 0 0 0 22 -11 A 15 15 0 0 0 -7 -14 A 12 12 0 0 0 -24 10 Z" />
                </g>
              </g>
            )}

            {/* LIVE WEATHER LAYER: OVERCAST (Full Layered Cloud Deck) */}
            {weatherCondition === 'overcast' && (
              <g>
                {[
                  { deg: -44, scale: 0.95, fill: '#94a3b8' },
                  { deg: 44, scale: 0.95, fill: '#94a3b8' },
                  { deg: 0, scale: 1.15, fill: '#cbd5e1' },
                ].map((c, idx) => {
                  const p = polarToCartesian(BCX, BCY, 256, c.deg);
                  return (
                    <g
                      key={idx}
                      transform={`translate(${p.x.toFixed(1)}, ${(p.y + 4).toFixed(1)}) scale(${c.scale})`}
                      fill={c.fill}
                      stroke="#475569"
                      strokeWidth="2.5"
                    >
                      <path d="M -30 12 H 30 A 13 13 0 0 0 28 -12 A 18 18 0 0 0 -8 -17 A 14 14 0 0 0 -30 12 Z" />
                    </g>
                  );
                })}
              </g>
            )}

            {/* LIVE WEATHER LAYER: RAIN (Rain Clouds + Angled Bright Cyan Raindrops) */}
            {weatherCondition === 'rain' && (
              <g>
                {[-38, 0, 38].map((deg, idx) => {
                  const p = polarToCartesian(BCX, BCY, 266, deg);
                  return (
                    <g key={idx} transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}>
                      <path
                        d="M -28 6 H 28 A 12 12 0 0 0 26 -16 A 17 17 0 0 0 -8 -20 A 13 13 0 0 0 -28 6 Z"
                        fill={idx === 1 ? '#94a3b8' : '#64748b'}
                        stroke="#334155"
                        strokeWidth="2.5"
                      />
                      {/* Crisp Raindrop Streaks */}
                      <g stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round">
                        <line x1="-14" y1="14" x2="-19" y2="27" />
                        <line x1="0" y1="14" x2="-5" y2="27" />
                        <line x1="14" y1="14" x2="9" y2="27" />
                      </g>
                    </g>
                  );
                })}
              </g>
            )}

            {/* LIVE WEATHER LAYER: THUNDERSTORM (Dark Storm Clouds + Rain + Lightning Bolt) */}
            {weatherCondition === 'storm' && (
              <g>
                {[-40, 40].map((deg, idx) => {
                  const p = polarToCartesian(BCX, BCY, 264, deg);
                  return (
                    <g key={idx} transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}>
                      <path
                        d="M -26 6 H 26 A 11 11 0 0 0 24 -15 A 16 16 0 0 0 -8 -18 A 12 12 0 0 0 -26 6 Z"
                        fill="#475569"
                        stroke="#1e293b"
                        strokeWidth="2.5"
                      />
                      <g stroke="#38bdf8" strokeWidth="4" strokeLinecap="round">
                        <line x1="-10" y1="13" x2="-15" y2="25" />
                        <line x1="8" y1="13" x2="3" y2="25" />
                      </g>
                    </g>
                  );
                })}
                {/* Center Storm Cloud + Electric Gold Lightning Bolt */}
                <g transform={`translate(${BCX}, ${BCY - 266})`}>
                  <path
                    d="M -34 6 H 34 A 13 13 0 0 0 31 -17 A 19 19 0 0 0 -9 -22 A 14 14 0 0 0 -34 6 Z"
                    fill="#64748b"
                    stroke="#1e293b"
                    strokeWidth="3"
                  />
                  <polygon
                    points="3,2 -12,21 -1,21 -8,38 14,16 2,16"
                    fill="#facc15"
                    stroke="#854d0e"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            )}

            {/* LIVE WEATHER LAYER: SNOW (Clouds + White Snowflakes) */}
            {weatherCondition === 'snow' && (
              <g>
                {[-36, 0, 36].map((deg, idx) => {
                  const p = polarToCartesian(BCX, BCY, 266, deg);
                  return (
                    <g key={idx} transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}>
                      <path
                        d="M -26 6 H 26 A 11 11 0 0 0 24 -15 A 16 16 0 0 0 -8 -18 A 12 12 0 0 0 -26 6 Z"
                        fill="#cbd5e1"
                        stroke="#64748b"
                        strokeWidth="2.5"
                      />
                      <g fill="#ffffff">
                        <circle cx="-12" cy="17" r="3.5" />
                        <circle cx="0" cy="23" r="3.5" />
                        <circle cx="12" cy="17" r="3.5" />
                      </g>
                    </g>
                  );
                })}
              </g>
            )}
            {/* Recessed Instrument Inner Bevel Shadows + Curved Watch-Glass Specular Sheen */}
            <circle
              cx={BCX}
              cy={BCY}
              r={309}
              fill="none"
              stroke="#020617"
              strokeOpacity="0.45"
              strokeWidth="6"
            />
            <circle
              cx={BCX}
              cy={BCY}
              r={214}
              fill="none"
              stroke="#020617"
              strokeOpacity="0.42"
              strokeWidth="6"
            />
            <path d={geom.upperGlassSheenPath} fill="url(#cmd-sky-glass-sheen)" />
          </g>

          {/* Outer Rim Highlight (Delicate Specular Edge Normally; Emerald/Amber Glow when Solunar Bite Window is Active) */}
          <path
            d={hasActiveSolunar ? geom.upperSolunarRimPath : geom.upperSpecularRimPath}
            fill={upperRimFill}
            fillOpacity={upperRimOpacity}
            pointerEvents="none"
          />
        </g>

        {/* 3A. LEFT-LOWER CURVED BEVEL BUTTON: HEAT MAP */}
        <g
          role="button"
          tabIndex={0}
          aria-label={heatActive ? 'Turn off Catch GPS Heat Map' : 'Turn on Catch GPS Heat Map and open settings'}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onToggleHeat();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggleHeat();
            }
          }}
          className="cursor-pointer group/heat outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]"
        >
          <title>{heatActive ? 'Heat Map ON — Tap to turn off' : 'Heat Map OFF — Tap to turn on & open settings'}</title>
          <path
            d={geom.heatBezelPath}
            fill={heatActive ? 'url(#cmd-bezel-orange)' : 'url(#cmd-bezel-idle)'}
            stroke="#020617"
            strokeWidth="5"
            strokeLinejoin="round"
            className="transition-opacity duration-150 group-hover/heat:opacity-90 group-focus-visible/heat:stroke-orange-300"
          />
          {/* Bright chamfered lower rim highlight */}
          <path
            d={geom.heatRimPath}
            fill={heatActive ? '#fed7aa' : '#94a3b8'}
            fillOpacity={heatActive ? 0.75 : 0.42}
            pointerEvents="none"
          />
          {/* Upright Flame Graphic Icon */}
          <g
            transform={`translate(${(geom.heatPos.x - 24).toFixed(1)}, ${(geom.heatPos.y - 24).toFixed(1)}) scale(2)`}
            fill={heatActive ? '#ffffff' : 'none'}
            stroke={heatActive ? '#ffffff' : '#fb923c'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          >
            <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
          </g>
        </g>

        {/* 3B. BOTTOM-CENTER CURVED BEVEL BUTTON: MAP PIN FILTERS */}
        <g
          role="button"
          tabIndex={0}
          aria-label={`Map Pin Filters${activeFiltersCount > 0 ? ` (${activeFiltersCount} active)` : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onToggleFilters();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggleFilters();
            }
          }}
          className="cursor-pointer group/filter outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]"
        >
          <title>Map Pin Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount} active)` : ''}</title>
          <path
            d={geom.filterBezelPath}
            fill={isFilterHighlighted ? 'url(#cmd-bezel-orange)' : 'url(#cmd-bezel-idle)'}
            stroke="#020617"
            strokeWidth="5"
            strokeLinejoin="round"
            className="transition-opacity duration-150 group-hover/filter:opacity-90 group-focus-visible/filter:stroke-orange-300"
          />
          {/* Bright chamfered bottom rim highlight */}
          <path
            d={geom.filterRimPath}
            fill={isFilterHighlighted ? '#fed7aa' : '#94a3b8'}
            fillOpacity={isFilterHighlighted ? 0.75 : 0.45}
            pointerEvents="none"
          />
          {/* Upright Filter Funnel Graphic Icon */}
          <g
            transform={`translate(${(geom.filterPos.x - 23).toFixed(1)}, ${(geom.filterPos.y - 22).toFixed(1)}) scale(1.9)`}
            fill={isFilterHighlighted ? '#ffffff' : 'none'}
            fillOpacity={isFilterHighlighted ? 0.25 : 0}
            stroke={isFilterHighlighted ? '#ffffff' : '#e2e8f0'}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          >
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </g>
          {/* Active Filter Count Badge */}
          {activeFiltersCount > 0 && (
            <g pointerEvents="none">
              <circle cx={geom.filterPos.x + 26} cy={geom.filterPos.y - 14} r={16} fill="#020617" stroke="#fed7aa" strokeWidth="3" />
              <text
                x={geom.filterPos.x + 26}
                y={geom.filterPos.y - 13}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize="21"
                fontWeight="900"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {activeFiltersCount}
              </text>
            </g>
          )}
        </g>

        {/* 3C. RIGHT-LOWER CURVED BEVEL BUTTON: 50-MILE OFFLINE MAP */}
        <g
          role="button"
          tabIndex={0}
          aria-label={
            isBanking
              ? `Banking 50-mile offline map ${bankingPercent}%`
              : offlineReady
              ? '50-Mile offline map banked and ready'
              : 'Bank 50-mile offline map'
          }
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onToggleOffline();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggleOffline();
            }
          }}
          className="cursor-pointer group/offline outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]"
        >
          <title>
            {isBanking
              ? `Banking 50-Mile Offline Map (${bankingPercent}%)`
              : offlineReady
              ? '50-Mile Offline Map Ready — Tap for details'
              : 'Bank 50-Mile Offline Satellite Map'}
          </title>
          <path
            d={geom.offlineBezelPath}
            fill={
              isBanking
                ? 'url(#cmd-bezel-amber)'
                : isOfflineCyan
                ? 'url(#cmd-bezel-cyan)'
                : 'url(#cmd-bezel-idle)'
            }
            stroke="#020617"
            strokeWidth="5"
            strokeLinejoin="round"
            className={`transition-opacity duration-150 group-hover/offline:opacity-90 group-focus-visible/offline:stroke-cyan-300 ${isBanking ? 'animate-pulse' : ''}`}
          />
          {/* Bright chamfered right-lower rim highlight */}
          <path
            d={geom.offlineRimPath}
            fill={isBanking ? '#fef08a' : isOfflineCyan ? '#a5f3fc' : '#94a3b8'}
            fillOpacity={isBanking || isOfflineCyan ? 0.78 : 0.42}
            pointerEvents="none"
          />
          {/* Satellite Dish Icon or Live Banking Percentage */}
          {isBanking ? (
            <text
              x={geom.offlinePos.x}
              y={geom.offlinePos.y + 2}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#020617"
              fontSize="28"
              fontWeight="900"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              pointerEvents="none"
            >
              {bankingPercent}%
            </text>
          ) : (
            <g
              transform={`translate(${(geom.offlinePos.x - 23).toFixed(1)}, ${(geom.offlinePos.y - 23).toFixed(1)}) scale(1.9)`}
              fill="none"
              stroke={isOfflineCyan ? '#ffffff' : '#38bdf8'}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            >
              <path d="M13 7 9 3 5 7l4 4" />
              <path d="m17 11 4 4-4 4-4-4" />
              <path d="m8 12 4 4 6-6-4-4Z" />
              <path d="m16 8 3-3" />
              <path d="M9 21a6 6 0 0 0-6-6" />
            </g>
          )}
        </g>

        {/* 4. INNER CLICKABLE FISHING BAROMETER DIAL (Tap center to open Full Barometer Guide) */}
        <g
          role="button"
          tabIndex={0}
          aria-label={`Barometric pressure ${pressureInHg.toFixed(2)} inHg, ${verdict.level}. Tap for full Barometer Guide.`}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onOpenPressureGuide();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onOpenPressureGuide();
            }
          }}
          className="cursor-pointer group/dial outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]"
        >
          <title>{`${pressureInHg.toFixed(2)} inHg (${trend}) — ${verdict.summary}. Tap to open Barometer Guide.`}</title>

          {/* Machined Inner Separator Collar */}
          <circle
            cx={BCX}
            cy={BCY}
            r={212}
            fill="#070b12"
            stroke="#475569"
            strokeWidth="5"
            className="group-focus-visible/dial:stroke-slate-200"
          />

          {/* Live Condition Accent Ring */}
          <circle
            cx={BCX}
            cy={BCY}
            r={202}
            fill="#0a0e16"
            stroke={verdict.accentHex}
            strokeOpacity="0.82"
            strokeWidth="7"
          />

          {/* Deep Dark Dial Face */}
          <circle cx={BCX} cy={BCY} r={192} fill="url(#cmd-dial-face)" />

          {/* Fixed Catfish Condition Arc (anchored permanently to inHg bands) */}
          <g stroke="#080c12" strokeWidth="5" strokeLinejoin="round">
            {fixedBaroZones.map((seg) => (
              <path
                key={seg.id}
                d={seg.path}
                fill={seg.fillHex}
                fillOpacity={seg.fillOpacity}
              />
            ))}
          </g>

          {/* Crisp Major Scale Ticks */}
          <g stroke="#05070b" strokeLinecap="round">
            {geom.ticks.map((t) => (
              <line
                key={t.key}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                strokeWidth={t.major ? 10 : 5.5}
              />
            ))}
          </g>

          {/* Crisp 29 / 30 / 31 Scale Numerals */}
          <g
            fill="#e2e8f0"
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            fontSize="32"
            fontWeight="900"
          >
            <text x={BCX - 92} y={BCY + 8}>29</text>
            <text x={BCX} y={BCY - 94}>30</text>
            <text x={BCX + 92} y={BCY + 8}>31</text>
          </g>

          {/* Bold Verdict + Live Numeric Readout + Inline Trend Arrow */}
          <g fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
            <text
              x={BCX}
              y={BCY + 98}
              textAnchor="middle"
              fill={verdict.accentHex}
              fontSize="62"
              fontWeight="900"
              letterSpacing="1"
            >
              {verdict.level}
            </text>
            <text
              x={BCX - 18}
              y={BCY + 148}
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="38"
              fontWeight="800"
            >
              {pressureInHg.toFixed(2)}
            </text>
            {/* Vector Trend Arrow (Falling / Rising / Steady — independent color from pressure band) */}
            <g
              transform={`translate(${BCX + 58}, ${BCY + 135})`}
              fill="none"
              stroke={verdict.trendArrowHex}
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {trend === 'falling' && (
                <>
                  <line x1="-11" y1="-9" x2="11" y2="9" />
                  <polyline points="1 9 11 9 11 -1" />
                </>
              )}
              {trend === 'rising' && (
                <>
                  <line x1="-11" y1="9" x2="11" y2="-9" />
                  <polyline points="1 -9 11 -9 11 1" />
                </>
              )}
              {trend === 'steady' && <line x1="-11" y1="0" x2="11" y2="0" />}
            </g>
          </g>

          {/* Gold 3h / Launch Reference Needle */}
          <g
            style={{
              transform: `rotate(${goldAngle}deg)`,
              transformOrigin: `${BCX}px ${BCY}px`,
              transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <polygon
              points={`${BCX - 9},${BCY} ${BCX + 9},${BCY} ${BCX + 4},${BCY - 164} ${BCX - 4},${BCY - 164}`}
              fill="#f5d273"
              stroke="#6b4e12"
              strokeWidth="3"
            />
          </g>

          {/* Bright Red Live Pressure Needle */}
          <g
            style={{
              transform: `rotate(${redAngle}deg)`,
              transformOrigin: `${BCX}px ${BCY}px`,
              transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <polygon
              points={`${BCX - 11},${BCY} ${BCX + 11},${BCY} ${BCX + 5},${BCY - 180} ${BCX - 5},${BCY - 180}`}
              fill="#ff4733"
              stroke="#7f1208"
              strokeWidth="3"
            />
            <polygon
              points={`${BCX - 10},${BCY} ${BCX + 10},${BCY} ${BCX + 15},${BCY + 56} ${BCX - 15},${BCY + 56}`}
              fill="#dc2626"
            />
          </g>

          {/* Machined Brass Center Hub */}
          <circle cx={BCX} cy={BCY} r={32} fill="url(#cmd-brass-hub)" stroke="#4f370c" strokeWidth="5" />
          <circle cx={BCX - 8} cy={BCY - 8} r={7.5} fill="#ffffff" fillOpacity="0.4" />

          {/* Curved Glass Lens Sheen */}
          <path
            d={`M ${BCX - 162} ${BCY - 70} A 184 184 0 0 1 ${BCX + 145} ${BCY - 115} A 210 150 0 0 0 ${BCX - 162} ${BCY - 70} Z`}
            fill="url(#cmd-glass-sheen)"
            pointerEvents="none"
          />
        </g>
      </svg>
    </div>
  );
};

export default FishingBarometerDial;
