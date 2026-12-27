// Styles du widget, appliqués dans son shadow DOM : ceux de la boutique n'y entrent pas,
// et ceux du widget n'en sortent pas.
const PRIX_KC_WIDGET_CSS = `
:host { all: initial; display: block !important; flex: 1 1 100%; width: 100%; box-sizing: border-box; margin: 16px 0; }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }

.card { padding: 16px; border-radius: 10px; background: #101a19; color: #f7faf4; font: 14px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; text-align: left; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.brand { color: #c9f36b; font-size: 13px; font-weight: 700; }
.price { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
.price small { color: #aab8ae; font-size: 12px; font-weight: 400; }
.verdict { margin: 4px 0 0; color: #c5d0c8; }
.verdict.good { color: #c9f36b; font-weight: 600; }

.chart { position: relative; height: 84px; margin-top: 12px; border-radius: 6px; background: #17231f; }
.chart.loading { animation: pulse 1.2s ease-in-out infinite alternate; }
@keyframes pulse { to { background: #20302a; } }
.under-chart { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-top: 6px; color: #aab8ae; font-size: 12px; }
.link { flex: none; padding: 2px 0; border: 0; background: none; color: #f7faf4; font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.link:hover { color: #c9f36b; }

.alert { margin-top: 14px; padding-top: 14px; border-top: 1px solid #30413b; }
.followed { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 14px; }
.followed .label { display: flex; flex: 1 1 auto; align-items: center; gap: 8px; font-weight: 600; }
.followed .icon { color: #c9f36b; }
label { display: block; margin-bottom: 6px; font-weight: 600; }
.row { display: flex; gap: 8px; }
.field { position: relative; flex: 0 1 120px; min-width: 96px; }
.field::after { content: '€'; position: absolute; top: 0; right: 12px; line-height: 40px; color: #aab8ae; pointer-events: none; }
input { width: 100%; height: 40px; padding: 0 30px 0 12px; border: 1px solid #5c7067; border-radius: 6px; background: #1b2925; color: #f7faf4; font: inherit; font-size: 16px; font-variant-numeric: tabular-nums; }
.primary { flex: 1 1 auto; height: 40px; padding: 0 14px; border: 0; border-radius: 6px; background: #c9f36b; color: #101a19; font: inherit; font-weight: 700; cursor: pointer; }
.primary:hover { background: #d8fa8a; }
.primary:disabled { opacity: .6; cursor: wait; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.chip { padding: 4px 10px; border: 1px solid #40544c; border-radius: 999px; background: none; color: #dfe7e1; font: inherit; font-size: 12px; cursor: pointer; }
.chip:hover { border-color: #c9f36b; color: #c9f36b; }
.cancel { margin-top: 8px; }
.status { margin: 10px 0 0; color: #c5d0c8; font-size: 13px; }
.status:empty { display: none; }
.status.ok { color: #c9f36b; }
.status.error { color: #ffa394; }
:focus-visible { outline: 2px solid #c9f36b; outline-offset: 2px; }

.pc-svg { display: block; width: 100%; height: 100%; border-radius: 6px; touch-action: pan-y; }
.pc-line { fill: none; stroke: #5fd0a8; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.pc-area { fill: #5fd0a8; opacity: .1; }
.pc-target { stroke: #f7faf4; stroke-width: 1; stroke-dasharray: 4 4; opacity: .7; }
.pc-dot { fill: #5fd0a8; stroke: #17231f; stroke-width: 2; }
.pc-rule { stroke: #aab8ae; stroke-width: 1; opacity: .5; }
.pc-tip { position: absolute; z-index: 1; display: flex; flex-direction: column; padding: 6px 9px; border-radius: 6px; background: #f7faf4; color: #101a19; font-size: 12px; line-height: 1.35; white-space: nowrap; pointer-events: none; transform: translateX(-50%); }

@media (prefers-reduced-motion: reduce) { .chart.loading { animation: none; } }
`;
