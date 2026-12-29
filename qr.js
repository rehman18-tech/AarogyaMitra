// Original lightweight offline SVG matrix code for opaque demo references only.
// Encodes ONLY an opaque reference string (e.g. "AM-REF:AM-2048") — never health details.
// Clearly labelled as a demo reference code for offline local rehearsal.
(function (global) {
  function hashBytes(str) {
    const out = [];
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 = Math.imul(h2 ^ (c + i * 17), 0x85ebca6b);
    }
    for (let i = 0; i < 64; i++) {
      h1 = Math.imul(h1 ^ (h1 >>> 15), 0x2c1b3c6d);
      h2 = Math.imul(h2 ^ (h2 >>> 13), 0x297a2d39);
      out.push((h1 ^ h2 ^ (i * 31)) >>> 0);
    }
    return out;
  }

  function finder(grid, r0, c0) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const edge = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = edge || inner ? 1 : 0;
      }
    }
  }

  function buildMatrix(ref) {
    const size = 21;
    const grid = Array.from({ length: size }, () => Array(size).fill(-1));
    finder(grid, 0, 0);
    finder(grid, 0, size - 7);
    finder(grid, size - 7, 0);
    for (let i = 8; i < size - 8; i++) {
      grid[6][i] = i % 2 === 0 ? 1 : 0;
      grid[i][6] = i % 2 === 0 ? 1 : 0;
    }
    // quiet margins around finders
    for (let i = 0; i < 8; i++) {
      if (grid[7][i] === -1) grid[7][i] = 0;
      if (grid[i][7] === -1) grid[i][7] = 0;
      if (grid[7][size - 1 - i] === -1) grid[7][size - 1 - i] = 0;
      if (grid[i][size - 8] === -1) grid[i][size - 8] = 0;
      if (grid[size - 8][i] === -1) grid[size - 8][i] = 0;
      if (grid[size - 1 - i][7] === -1) grid[size - 1 - i][7] = 0;
    }
    const words = hashBytes(String(ref || 'AM-DEMO'));
    let bitIdx = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] !== -1) continue;
        const w = words[(bitIdx >> 5) % words.length];
        grid[r][c] = ((w >>> (bitIdx & 31)) & 1);
        bitIdx++;
      }
    }
    return grid;
  }

  function qrSvg(ref, px = 112) {
    const grid = buildMatrix(ref);
    const size = grid.length;
    const pad = 2;
    const total = size + pad * 2;
    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 1) {
          rects += '<rect x="' + (c + pad) + '" y="' + (r + pad) + '" width="1" height="1" rx="0.12"/>';
        }
      }
    }
    return '<svg class="qr-svg" role="img" aria-label="Opaque reference code ' + String(ref).replace(/"/g, '') + '" width="' + px + '" height="' + px + '" viewBox="0 0 ' + total + ' ' + total + '">' +
      '<rect width="' + total + '" height="' + total + '" rx="1.4" fill="#fffefa"/>' +
      '<g fill="#143e39">' + rects + '</g></svg>';
  }

  global.mitraQrSvg = qrSvg;
})(typeof window !== 'undefined' ? window : globalThis);
