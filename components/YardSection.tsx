import type { SystemType } from "@/lib/septic-dates";

const M = {
  grass: "#5f7f3f",
  topsoil: "#4a3527",
  subsoil: "#84583a",
  shale: "#3d444a",
  concrete: "#c9c8c1",
  water: "#a7c4c0",
  scum: "#c4a55f",
  sludge: "#3a2b20",
  gravel: "#b3aea2",
  sand: "#d8bd84",
  pipe: "#f1efe8",
  siding: "#efe9dc",
  roof: "#565d63",
  glass: "#9fb6c1",
  door: "#8f3b2a",
};

/** Ground lines, shared with the strips that continue the soil past the drawing on wide screens. */
const G = { grass: 172, soil: 182, clay: 226, rock: 412, bottom: 470 };
export const SKY = "#dde6e8";
export const ROCK = M.shale;

type Layout = { w: number; house: [number, number]; tank: [number, number]; field: [number, number]; text: number };
const WIDE: Layout = { w: 1200, house: [70, 270], tank: [400, 660], field: [800, 1140], text: 19 };
const NARROW: Layout = { w: 620, house: [30, 146], tank: [194, 376], field: [430, 606], text: 23 };

/**
 * The customer's own yard, cut open: house, tank, riser and drain area. `used` is how much of the service
 * interval has gone by (0 to 1); the sludge rises with it.
 */
export function YardSection({ type = "tank_leach", used = 0.35, className = "" }: { type?: SystemType; used?: number; className?: string }) {
  const strata = `linear-gradient(${SKY} 0 ${G.grass}px, ${M.grass} ${G.grass}px ${G.soil}px, ${M.topsoil} ${G.soil}px ${G.clay}px, ${M.subsoil} ${G.clay}px ${G.rock}px, ${M.shale} ${G.rock}px)`;
  const label = "Cross-section of a yard: waste runs from the house to a buried septic tank, where solids settle as sludge, and the water flows out to the drain area.";
  return (
    <div className={className} style={{ background: SKY }}>
      <div role="img" aria-label={label}>
        <Drawing l={NARROW} type={type} used={used} className="block w-full md:hidden" />
        <div className="hidden md:block min-[1200px]:[background-image:var(--strata)]" style={{ "--strata": strata } as React.CSSProperties}>
          <Drawing l={WIDE} type={type} used={used} className="mx-auto block w-full max-w-[1200px]" />
        </div>
      </div>
    </div>
  );
}

function Drawing({ l, type, used, className }: { l: Layout; type: SystemType; used: number; className: string }) {
  const [hx, hx2] = l.house;
  const [tx, tx2] = l.tank;
  const [fx, fx2] = l.field;
  const f = Math.min(1, Math.max(0, used));
  const inner = { x: tx + 14, w: tx2 - tx - 28, top: 252, bottom: 384 };
  const liquidTop = 280;
  const sludge = 20 + 60 * f;
  const mid = (inner.x * 2 + inner.w) / 2;
  const narrow = l.w < 700;
  const riser = tx + (tx2 - tx) * 0.7;
  const t = { fontSize: l.text, fontWeight: 650, textAnchor: "middle" as const };
  const rise = { transition: "transform .5s ease-out" };
  const mound = type === "mound";
  const sand = type === "sand_filter";
  const fieldLabel = mound ? "Mound" : sand ? "Sand filter" : type === "tank_leach" ? "Leach field" : "Drain area";
  // The bed the water soaks through: buried trenches, a deeper sand box, or a bed raised above the lawn.
  const bed = mound ? { y: 118, h: 58 } : { y: 262, h: sand ? 84 : 46 };
  const trenches = sand || mound ? 1 : narrow ? 3 : 5;
  const fw = fx2 - fx;
  const tw = trenches === 1 ? fw : (fw / trenches) * 0.7;
  const outY = 286;

  return (
    <svg viewBox={`0 0 ${l.w} ${G.bottom}`} className={className} aria-hidden="true">
      <rect width={l.w} height={G.bottom} fill={SKY} />
      <rect y={G.grass} width={l.w} height={10} fill={M.grass} />
      <rect y={G.soil} width={l.w} height={G.clay - G.soil} fill={M.topsoil} />
      <rect y={G.clay} width={l.w} height={G.rock - G.clay} fill={M.subsoil} />
      <rect y={G.rock} width={l.w} height={G.bottom - G.rock} fill={M.shale} />
      {/* Stones in the clay, layers in the shale */}
      {Array.from({ length: Math.round(l.w / 62) }, (_, i) => (
        <ellipse key={i} cx={24 + i * 62} cy={398 - ((i * 47) % 34)} rx={5 + (i % 3) * 2} ry={3.5} fill="#6d472e" />
      ))}
      <path d={`M0 432H${l.w}M0 452H${l.w}`} stroke="#4c545b" strokeWidth="2" strokeDasharray="90 26 40 18" />

      {/* House and basement */}
      <rect x={hx + 6} y={G.grass} width={hx2 - hx - 12} height={82} fill="#a9a89f" />
      <rect x={hx + 14} y={G.grass} width={hx2 - hx - 28} height={74} fill="#dcd8cd" />
      <rect x={hx} y={86} width={hx2 - hx} height={G.grass - 86} fill={M.siding} />
      {[100, 114, 128, 142, 156].map((y) => <path key={y} d={`M${hx} ${y}H${hx2}`} stroke="#d9d1c0" strokeWidth="1.5" />)}
      <path d={`M${hx - 14} 88 ${(hx + hx2) / 2} 24 ${hx2 + 14} 88z`} fill={M.roof} />
      <rect x={hx + (hx2 - hx) * 0.16} y={108} width={narrow ? 26 : 36} height={34} fill={M.glass} stroke="#fff" strokeWidth="4" />
      <rect x={hx + (hx2 - hx) * 0.6} y={106} width={narrow ? 28 : 34} height={66} fill={M.door} />
      <circle cx={hx + (hx2 - hx) * 0.6 + 7} cy={142} r="2.5" fill="#e3c067" />

      {/* House to tank */}
      <path d={`M${hx + (hx2 - hx) * 0.45} ${G.grass}V240L${tx + 26} 268`} fill="none" stroke={M.pipe} strokeWidth="11" strokeLinejoin="round" />

      {/* Tank to drain area */}
      {mound ? (
        <path d={`M${tx2 - 24} ${outY}H${fx - 14}V140H${fx + 36}`} fill="none" stroke={M.pipe} strokeWidth="9" strokeLinejoin="round" />
      ) : (
        <path d={`M${tx2 - 24} ${outY}H${fx + fw * 0.97}`} fill="none" stroke={M.pipe} strokeWidth="9" />
      )}

      {/* Drain area */}
      {mound && <path d={`M${fx - 40} ${G.grass + 2}Q${fx + 6} 96 ${fx + 60} 96H${fx2 - 40}Q${fx2} 96 ${Math.min(l.w, fx2 + 34)} ${G.grass + 2}z`} fill={M.grass} />}
      {mound && <path d={`M${fx - 14} ${G.grass + 2}Q${fx + 22} 108 ${fx + 62} 108H${fx2 - 42}Q${fx2 - 10} 108 ${Math.min(l.w, fx2 + 10)} ${G.grass + 2}z`} fill={M.sand} />}
      {Array.from({ length: trenches }, (_, i) => {
        const x = trenches === 1 ? fx + (mound ? 30 : 0) : fx + (fw / trenches) * i;
        const w = mound ? fw - 70 : tw;
        return (
          <g key={i}>
            <rect x={x} y={bed.y} width={w} height={mound ? 30 : bed.h} rx="3" fill={sand ? M.sand : M.gravel} />
            {sand && <rect x={x} y={bed.y} width={w} height={34} rx="3" fill={M.gravel} />}
            {Array.from({ length: Math.floor(w / 13) }, (_, k) => (
              <circle key={k} cx={x + 8 + k * 13} cy={(mound ? 127 : bed.y + 8) + ((k * 7) % 3) * 9} r="3" fill="#928c7f" />
            ))}
            <rect x={x + 3} y={mound ? 136 : outY - 4} width={w - 6} height="9" fill={M.pipe} />
            {Array.from({ length: Math.max(2, Math.floor(w / 26)) }, (_, k, n = Math.max(2, Math.floor(w / 26))) => {
              const cx = x + (w / n) * (k + 0.5);
              const y = mound ? 158 : bed.y + bed.h + 10;
              return <path key={k} d={`M${cx} ${y}q-5 9 0 12q5 -3 0 -12z`} fill={M.water} />;
            })}
          </g>
        );
      })}

      {/* Tank */}
      <rect x={tx} y={238} width={tx2 - tx} height={160} rx="4" fill={M.concrete} />
      <rect x={inner.x} y={inner.top} width={inner.w} height={inner.bottom - inner.top} fill="#33302b" />
      <rect x={inner.x} y={liquidTop} width={inner.w} height={inner.bottom - liquidTop} fill={M.water} />
      <rect x={inner.x} y={liquidTop} width={inner.w} height={10 + 6 * f} fill={M.scum} />
      <rect x={inner.x} y={inner.bottom - 100} width={inner.w} height={100} fill={M.sludge} style={{ ...rise, transformBox: "fill-box", transformOrigin: "50% 100%", transform: `scaleY(${sludge / 100})` }} />
      <path d={`M${tx + 38} 258V312M${tx2 - 38} 258V312`} stroke={M.concrete} strokeWidth="7" />
      {type === "aerobic" && (
        <>
          <path d={`M${tx + 60} 150V${inner.bottom - 26}`} stroke="#23292e" strokeWidth="4" fill="none" />
          <rect x={tx + 40} y={146} width={42} height={27} rx="4" fill="#3f6f57" />
          {[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={tx + 74 + (k % 3) * 14} cy={300 + k * 9} r={5 - (k % 3)} fill="none" stroke="#fff" strokeWidth="2" />)}
        </>
      )}
      {/* Riser, up to a lid you can find */}
      <rect x={riser - 24} y={172} width={48} height={72} fill="#587a5f" />
      <rect x={riser - 16} y={178} width={32} height={74} fill="#33302b" />
      <rect x={riser - 32} y={162} width={64} height={12} rx="4" fill="#2f5d3a" />

      {/* Names */}
      <text {...t} x={riser} y={148} fill="#1b2126">Lid</text>
      <text {...t} x={mid} y={inner.bottom - 10 - Math.max(0, sludge - 34) / 2} fill="#fff">Sludge</text>
      <text {...t} textAnchor={type === "aerobic" ? "start" : "end"} x={type === "aerobic" ? riser + 34 : riser - 34} y={216} fill="#fff" stroke={M.topsoil} strokeWidth="6" paintOrder="stroke">Septic tank</text>
      <text {...t} x={(fx + fx2) / 2} y={mound ? 214 : sand ? 392 : 360} fill="#fff">{fieldLabel}</text>
    </svg>
  );
}
