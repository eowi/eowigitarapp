import { pcToNoteName } from './musicTheory.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Shared 6-string vertical guitar chord SVG diagram renderer.
 * Used by both the Play Sheet Chord Modal and the Chord Dictionary tab.
 */
export function buildChordDiagramSvg(voicing) {
  const frets = voicing.frets; // [E6, A5, D4, G3, B2, e1], -1 = muted, 0 = open
  const openMidis = [40, 45, 50, 55, 59, 64];
  const stringLabels = ['E', 'A', 'D', 'G', 'B', 'e'];
  const fretted = frets.filter((f) => f > 0);
  const minFret = fretted.length ? Math.min(...fretted) : 1;
  const maxFret = fretted.length ? Math.max(...fretted) : 4;
  const baseFret = maxFret <= 4 ? 1 : minFret;
  const isNut = baseFret === 1;

  const leftX = 48;
  const topY = 34;
  const strGap = 32;
  const fretGap = 36;
  const numFrets = 5;
  const gridW = strGap * 5;
  const gridH = fretGap * numFrets;

  let lines = '';
  for (let r = 0; r <= numFrets; r++) {
    const y = topY + r * fretGap;
    const strokeW = r === 0 && isNut ? 6 : 1.5;
    const strokeC = r === 0 && isNut ? '#e7d7b8' : '#4a5263';
    lines += `<line x1="${leftX}" y1="${y}" x2="${leftX + gridW}" y2="${y}" stroke="${strokeC}" stroke-width="${strokeW}" stroke-linecap="round"/>`;
  }

  for (let s = 0; s < 6; s++) {
    const x = leftX + s * strGap;
    const sw = 2.6 - s * 0.28;
    lines += `<line x1="${x}" y1="${topY}" x2="${x}" y2="${topY + gridH}" stroke="#9ca3af" stroke-width="${sw.toFixed(2)}"/>`;
    lines += `<text x="${x}" y="${topY + gridH + 22}" text-anchor="middle" fill="#9aa4b6" font-size="12" font-weight="700">${stringLabels[s]}</text>`;
  }

  let baseLabel = '';
  if (!isNut) {
    baseLabel = `<text x="${leftX - 14}" y="${topY + fretGap * 0.62}" text-anchor="end" fill="#d9b87a" font-size="13" font-weight="800">${baseFret}p</text>`;
  }

  let barreSvg = '';
  if (voicing.barre && voicing.barre.fret >= baseFret && voicing.barre.fret < baseFret + numFrets) {
    const row = voicing.barre.fret - baseFret;
    const cy = topY + row * fretGap + fretGap * 0.5;
    const x1 = leftX + voicing.barre.from * strGap;
    const x2 = leftX + voicing.barre.to * strGap;
    barreSvg = `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="#22c55e" stroke-width="18" stroke-linecap="round" opacity="0.45"/>`;
  }

  let markers = '';
  const bassIdx = frets.findIndex((val) => val >= 0);
  for (let s = 0; s < 6; s++) {
    const f = frets[s];
    const x = leftX + s * strGap;
    if (f < 0) {
      markers += `<text x="${x}" y="${topY - 12}" text-anchor="middle" fill="#f87171" font-size="15" font-weight="800">×</text>`;
    } else if (f === 0) {
      markers += `<circle cx="${x}" cy="${topY - 17}" r="6" fill="none" stroke="#22c55e" stroke-width="2.2"/>`;
    } else {
      const row = f - baseFret;
      if (row >= 0 && row < numFrets) {
        const cy = topY + row * fretGap + fretGap * 0.5;
        const noteName = pcToNoteName((openMidis[s] + f) % 12);
        const isBass = bassIdx === s;
        const fill = isBass ? '#f59e0b' : '#22c55e';
        const textColor = isBass ? '#1a1203' : '#05200e';
        markers += `
          <circle cx="${x}" cy="${cy}" r="11.5" fill="${fill}" stroke="#0d0f13" stroke-width="1.5"/>
          <text x="${x}" y="${cy + 3.8}" text-anchor="middle" fill="${textColor}" font-size="9.5" font-weight="800">${noteName}</text>
        `;
      }
    }
  }

  return `
    <svg viewBox="0 0 250 250" class="chord-diagram-svg" role="img" aria-label="${escapeHtml(voicing.label)}">
      ${lines}
      ${baseLabel}
      ${barreSvg}
      ${markers}
    </svg>
  `;
}
