const W = 1600;
const H = 900;
const TAU = Math.PI * 2;

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function linear(ctx, x, y, endX, endY, stops) {
  const gradient = ctx.createLinearGradient(x, y, endX, endY);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

function glow(ctx, x, y, radius, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
}

function polygon(ctx, points, fill, stroke, width = 1) {
  const path = new Path2D();
  trace(path, points);
  path.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(path);
  }
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke(path);
  }
  return path;
}

function trace(path, [first, ...rest]) {
  path.moveTo(...first);
  for (const point of rest) path.lineTo(...point);
}

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  trace(ctx, points);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function background(ctx, top, bottom, light, x = 800, y = 530, radius = 650) {
  ctx.fillStyle = linear(ctx, 0, 0, 0, H, [[0, top], [1, bottom]]);
  ctx.fillRect(0, 0, W, H);
  glow(ctx, x, y, radius, light);
}

function basalt(ctx, fg) {
  background(ctx, '#10171f', '#27323a', '#53606a66', 970, 650);
  polygon(ctx, [[0, 680], [863, 576], [1600, 630], [1600, 900], [0, 900]], '#171f27');
  for (let i = 0; i < 16; i++) {
    const y = 620 + i ** 2 * 1.65;
    line(ctx, [[0, y + 40], [1600, y - 52]], '#7c8c9922');
  }
  for (let i = 0; i < 10; i++) {
    line(ctx, [[880 + i * 16, 572], [i * 303 - 375, 900]], '#7c8c9929');
  }
  function tower(target, x, base, width, height, near) {
    const ridge = x + width * 0.75;
    const top = base - height;
    const offset = width * 0.27;
    const front = [[x, top], [ridge, top - offset], [ridge, base + offset * 0.6], [x, base]];
    const side = [[ridge, top - offset], [x + width, top], [x + width, base - offset * 0.6], [ridge, base + offset * 0.6]];
    const steel = linear(target, x, top, ridge, base, [[0, near ? '#3c4850' : '#27343d'], [1, '#111920']]);
    polygon(target, front, steel, '#75858b52');
    polygon(target, side, near ? '#121920' : '#15202a', '#74828b30');
    target.save();
    target.clip(polygon(target, front));
    const rand = seeded(x);
    for (let y = top + 17; y < base + offset; y += near ? 62 : 35) {
      line(target, [[x, y], [ridge, y - offset]], '#080e1470', 1.2);
      line(target, [[x, y + 2], [ridge, y - offset + 2]], '#99a4ac19');
    }
    for (let i = 0; i < width * 3; i++) {
      const px = x + rand() * width, py = top + rand() * height;
      line(target, [[px, py], [px + 2 + rand() * 13, py - 1]], '#b4b7b317', 0.75);
    }
    target.restore();
    line(target, [[x, top + 3], [ridge, top - offset], [x + width, top]], '#9aabaf7a', 1.4);
  }
  for (let i = 0; i < 6; i++) tower(ctx, 872 + i * 92, 650 + i * 18, 82 + i * 8, 155 + i * 49, false);
  tower(fg, 1075, 922, 510, 649, true);
  tower(fg, -84, 932, 517, 533, true);
  line(fg, [[1077, 277], [1077, 900]], '#81959955');
}

function contour(ctx) {
  background(ctx, '#0c141c', '#171d23', '#41536083', 1040, 446, 820);
  const haze = linear(ctx, 0, 315, 0, 550, [[0, 'transparent'], [0.48, '#8091981f'], [1, 'transparent']]);
  ctx.fillStyle = haze;
  ctx.fillRect(0, 300, W, 260);
  function terrain(x, z) {
    const width = 205 + 43 * z;
    const left = 295 * Math.exp(-(((x + 470 + z * 15) / width) ** 2)) * (0.78 + 0.22 * Math.cos(z * 0.84));
    const right = 240 * Math.exp(-(((x - 510 + z * 19) / (width * 0.76)) ** 2)) * (0.75 + 0.25 * Math.sin(z * 1.6));
    return left + right + 16 * Math.sin(x * 0.018 + z * 1.1) + 9 * Math.cos(x * 0.035 - z * 1.3);
  }
  function point(x, z) {
    const scale = 1 / (1 + z * 0.64);
    return [845 + x * scale, 374 + (558 - terrain(x, z)) * scale];
  }
  const xs = Array.from({ length: 111 }, (_, i) => (i - 55) * 46);
  for (let row = 44; row >= -4; row--) {
    const z = row * 0.21;
    const points = xs.map(x => point(x, z));
    const farther = xs.map(x => point(x, z + 0.21));
    polygon(ctx, [...points, ...farther.toReversed()], row % 2 ? '#1d282ee6' : '#202a31ed');
    line(ctx, points, row % 5 === 0 ? '#a1b4c29e' : '#8197a38b', row % 5 === 0 ? 1.25 : 0.85);
    xs.forEach((x, i) => {
      line(ctx, [points[i], farther[i]], i % 3 === 0 ? '#91a9b580' : '#6b82935c', 0.8);
    });
  }
  glow(ctx, 955, 429, 380, '#849da31b');
}

function branches(ctx) {
  background(ctx, '#10131a', '#171b22', '#384e669c', 1040, 558, 700);
  const rand = seeded(128);
  for (let x = 80; x < W; x += 24) {
    for (let y = 38; y < H; y += 24) {
      ctx.fillStyle = rand() < 0.032 ? '#9babbb73' : '#a0aab413';
      ctx.fillRect(x, y, 1.1, 1.1);
    }
  }
  const paths = [
    { y: 450, x: 145, points: [1496], color: '#91a6b5' },
    { y: 498, x: 210, points: [505, 661, 995, 1150], color: '#667f94' },
    { y: 562, x: 315, points: [441, 673, 1066, 1280], color: '#99a6a0' },
    { y: 624, x: 502, points: [780, 850, 1280, 1420], color: '#798297' },
    { y: 693, x: 200, points: [352, 495, 713, 870], color: '#84949e' },
    { y: 386, x: 590, points: [810, 917, 1179, 1385], color: '#9eb6cc' },
    { y: 739, x: 920, points: [1085, 1195, 1400, 1540], color: '#8295b6' },
    { y: 333, x: 82, points: [185, 335, 447, 553], color: '#8aa6b6' },
  ];
  paths.forEach(({ y, x, points, color }, i) => {
    const end = points.at(-1);
    if (i > 0) {
      const [fork, merge] = points;
      line(ctx, [[fork - 55, 450], [fork - 42, 450], [fork, y], [merge, y], [end, y]], color + '75', 2);
    }
    line(ctx, [[x, y], [end, y]], color + 'aa', i === 0 ? 2.7 : 1.7);
    for (let j = 0; j < 8; j++) {
      const cx = x + (end - x) * (j + 0.1 + rand() * 0.8) / 8;
      ctx.beginPath();
      ctx.arc(cx, y, j % 4 === 0 ? 5 : 2.7, 0, TAU);
      ctx.fillStyle = j % 4 === 0 ? color : '#253442';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (j % 4 === 0) {
        line(ctx, [[cx, y + 9], [cx, y + 21], [cx + 23, y + 21]], color + '60');
        ctx.fillStyle = color + '74';
        ctx.fillRect(cx + 26, y + 20, 12, 2);
      }
    }
  });
  for (let i = 0; i < 21; i++) {
    const x = 210 + i * 58;
    line(ctx, [[x, 763], [x, 769 + (i % 5 === 0 ? 6 : 0)]], '#8298a257');
  }
}

function alloy(ctx) {
  background(ctx, '#11161d', '#1a2129', '#36465672', 1060, 627);
  const rand = seeded(327);
  for (let slab = 2; slab >= 0; slab--) {
    const x = 154 + slab * 415;
    const y = 204 + slab * 98;
    const body = [[x, y + 430], [x + 510, y + 10], [x + 684, y + 81], [x + 220, y + 628]];
    const bevel = [[x, y + 430], [x + 220, y + 628], [x + 220, y + 651], [x, y + 460]];
    polygon(ctx, bevel, '#0c1118', '#58677669');
    polygon(ctx, [[x + 684, y + 81], [x + 220, y + 628], [x + 220, y + 651], [x + 684, y + 100]], '#252e36');
    const finish = linear(ctx, x, y + 310, x + 350, y + 625, [
      [0, '#19222b'], [0.34, '#303d48'], [0.55, '#485967'], [0.67, '#364450'], [0.83, '#242e37'], [1, '#151b22'],
    ]);
    const shape = polygon(ctx, body, finish);
    ctx.save();
    ctx.clip(shape);
    for (let i = 0; i < 560; i++) {
      const px = x - 50 + rand() * 900;
      const py = y + rand() * 650;
      const span = 25 + rand() * 190;
      line(ctx, [[px, py], [px + span, py - span * 0.88]], i % 2 ? '#c3c7c021' : '#10131a29', 0.45);
    }
    for (let j = 0; j < 11; j++) {
      const offset = j * 8.5;
      line(ctx, [[x + 100 + offset, y + 505], [x + 366 + offset, y + 251]], '#131b24a1', 1.45);
      line(ctx, [[x + 100 + offset, y + 507], [x + 366 + offset, y + 253]], '#a1b2bc3d');
    }
    ctx.restore();
    line(ctx, body, '#8897a3a0', 1.4);
    line(ctx, [body[1], body[2], body[3]], '#9aa5ae80', 1.5);
  }
}

function meniscus(ctx) {
  background(ctx, '#0e141c', '#131c23', '#324b577a', 916, 665, 680);
  const body = new Path2D('M -215 796 C 62 886 248 856 428 629 C 608 398 771 386 959 478 C 1172 582 1207 536 1305 382 C 1436 175 1561 160 1790 268 L 1840 475 C 1547 376 1509 427 1391 600 C 1264 787 1086 782 933 705 C 770 623 687 608 543 798 C 355 1044 38 1045 -215 976 Z');
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = linear(ctx, 0, 180, 350, 850, [
    [0, '#131c24'], [0.21, '#55707a'], [0.36, '#273f4b'], [0.51, '#121d27'],
    [0.67, '#4b626b'], [0.79, '#1a2933'], [0.92, '#53656b'], [1, '#19252b'],
  ]);
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 34; i++) {
    const shift = (i - 5) * 7.3;
    const path = new Path2D(`M -155 ${816 + shift} C 153 ${921 + shift} 303 ${797 + shift} 470 ${613 + shift} C 667 ${389 + shift} 798 ${399 + shift} 975 ${493 + shift} C 1168 ${593 + shift} 1226 ${527 + shift} 1314 ${398 + shift} C 1458 ${189 + shift} 1581 ${204 + shift} 1760 ${260 + shift}`);
    ctx.strokeStyle = i % 8 === 0 ? '#a5c5ce4d' : i % 3 === 0 ? '#b1c5cc15' : '#0f192417';
    ctx.lineWidth = i % 8 === 0 ? 2.2 : 0.8;
    ctx.stroke(path);
  }
  glow(ctx, 1383, 374, 183, '#a4c6cf43');
  glow(ctx, 527, 624, 235, '#a8c9d225');
  ctx.restore();
  ctx.strokeStyle = linear(ctx, 265, 740, 1460, 360, [[0, '#7e96a44f'], [0.24, '#a9c3ca88'], [0.62, '#465b69'], [1, '#a8bcc181']]);
  ctx.lineWidth = 1.75;
  ctx.stroke(body);
}

function signal(ctx, fg) {
  background(ctx, '#0e171e', '#2d343a', '#5a65686b', 1150, 443, 760);
  const rand = seeded(2430);
  const ridge = (n, elevation) => Array.from({ length: 161 }, (_, i) => [
    i * 10, elevation + Math.sin(i / 12 + n) * 13 + Math.sin(i / 4 + n) * 6 + rand() * 8,
  ]);
  ['#354146', '#29353b', '#232e33', '#172126'].forEach((color, n) => {
    polygon(ctx, [...ridge(n, 520 + n * 41), [W, H], [0, H]], color);
  });
  for (let i = 0; i < 3000; i++) {
    const x = rand() * W, y = 670 + rand() * 230;
    line(ctx, [[x, y], [x + rand() * 15, y + rand() * 1.5]], '#99a3a016', 0.65);
  }
  function dish(target, x, y, scale) {
    target.save();
    target.translate(x, y);
    target.scale(scale, scale);
    target.lineJoin = 'round';
    polygon(target, [[-18, 17], [16, 17], [29, 191], [-37, 191]], '#20272a', '#697272a5');
    polygon(target, [[-37, 191], [29, 191], [61, 207], [-67, 207]], '#111a21', '#65706b66');
    line(target, [[-26, 185], [11, 139], [-11, 101], [7, 57], [-18, 30]], '#75858588', 2);
    target.rotate(-0.29);
    target.beginPath();
    target.ellipse(-27, 0, 170, 50, 0, 0, TAU);
    const dishGrad = linear(target, 0, -50, 25, 85, [[0, '#637476'], [0.49, '#364548'], [1, '#1c272e']]);
    target.fillStyle = dishGrad;
    target.fill();
    target.strokeStyle = '#a1aaa393';
    target.lineWidth = 1.9;
    target.stroke();
    for (let rib = -6; rib <= 6; rib++) {
      const dx = rib * 24;
      const dy = Math.sqrt(1 - (dx / 170) ** 2) * 50;
      target.beginPath();
      target.moveTo(-27 + dx, -dy);
      target.quadraticCurveTo(-17 + dx * 0.68, 15, -27 + dx, dy);
      target.strokeStyle = '#aab9b05c';
      target.lineWidth = 1.2;
      target.stroke();
    }
    line(target, [[-176, 18], [-12, -108], [95, 36]], '#aab7af9c', 3.4);
    line(target, [[-12, -108], [-30, 8]], '#b0bdb3a1', 1.8);
    polygon(target, [[-19, -103], [-7, -114], [4, -103], [-9, -94]], '#979f92');
    target.restore();
  }
  dish(ctx, 968, 572, 0.46);
  dish(ctx, 719, 621, 0.36);
  dish(ctx, 475, 639, 0.28);
  dish(fg, 1111, 496, 1.59);
}

function aisle(ctx) {
  background(ctx, '#101620', '#17212a', '#46586695', 807, 482);
  const vanishing = [812, 446];
  function converge(x, y, depth) {
    return [vanishing[0] + (x - vanishing[0]) * depth, vanishing[1] + (y - vanishing[1]) * depth];
  }
  polygon(ctx, [[0, 0], [W, 0], [925, 354], [710, 354]], '#111820');
  polygon(ctx, [[0, 900], [W, 900], [905, 489], [724, 489]], '#202a32');
  for (let i = -8; i <= 8; i++) {
    line(ctx, [[812 + i * 125, H], converge(812 + i * 125, H, 0.11)], '#85949f57');
  }
  const rand = seeded(79);
  for (let row = 12; row >= 0; row--) {
    const far = 0.12 * 1.225 ** row, near = far * 1.225;
    for (const side of [-1, 1]) {
      const x = 812 + side * 511;
      const edge = x + side * 105;
      const left = converge(x, 92, near);
      const right = converge(x, 92, far);
      const bottom = converge(x, 740, near);
      const back = converge(x, 740, far);
      const rack = polygon(ctx, [left, right, back, bottom],
        linear(ctx, left[0], 0, right[0], 0, [[0, '#28323c'], [0.24, '#121b23'], [0.85, '#1d2833'], [1, '#303d47']]),
        '#64768380');
      const frame = [left, bottom, converge(edge, 920, near), converge(edge, 14, near)];
      polygon(ctx, frame, linear(ctx, left[0], 0, frame[3][0], 0, [[0, '#25323e'], [1, '#111b24']]), '#6e819066');
      for (let vent = 1; vent <= 3; vent++) {
        const t = vent / 4;
        const top = [left[0] + (frame[3][0] - left[0]) * t, left[1] + (frame[3][1] - left[1]) * t];
        const foot = [bottom[0] + (frame[2][0] - bottom[0]) * t, bottom[1] + (frame[2][1] - bottom[1]) * t];
        line(ctx, [top, foot], '#74859341');
      }
      for (let led = 0; led < 16; led++) {
        if (rand() > 0.43) continue;
        const t = (led + 1) / 18;
        const y = left[1] + (bottom[1] - left[1]) * t;
        ctx.fillStyle = led % 5 === 0 ? '#b2ab9384' : '#8ca9b78f';
        ctx.fillRect(left[0] + side * near * 21, y, near * 3.4, near * 1.5);
      }
      ctx.save();
      ctx.clip(rack);
      for (let y = 120; y < 740; y += 15) {
        const a = converge(x, y, near), b = converge(x, y, far);
        line(ctx, [a, b], '#090f17cc', Math.max(0.55, near * 3));
        line(ctx, [converge(x, y + 3, near), converge(x, y + 3, far)], '#87959e39', 0.8);
        if (rand() < 0.44) {
          const cx = a[0] + (b[0] - a[0]) * 0.22;
          ctx.fillStyle = rand() < 0.15 ? '#bcad8f' : '#789da5';
          ctx.fillRect(cx, a[1], Math.max(0.75, near * 2.8), Math.max(0.55, near * 1.7));
        }
      }
      ctx.restore();
    }
    const from = converge(780, 23, near), to = converge(844, 23, near);
    line(ctx, [converge(285, 31, near), converge(1360, 31, near)], '#58667564', near * 3);
    line(ctx, [from, to], '#afc2cca8', Math.max(1, near * 5));
    line(ctx, [converge(190, 901, near), converge(1434, 901, near)], '#77899431');
  }
  glow(ctx, 813, 436, 144, '#7f9ca425');
}

function clerestory(ctx) {
  background(ctx, '#10151b', '#1c232a', '#62636464', 850, 588);
  const stone = linear(ctx, 330, 0, 1220, 810, [[0, '#273037'], [0.48, '#343b3f'], [1, '#171f25']]);
  polygon(ctx, [[-22, 208], [640, 77], [1540, 354], [1540, 635], [635, 555], [-22, 749]], stone, '#616e7452');
  polygon(ctx, [[-20, 744], [635, 551], [1600, 640], [1600, 900], [0, 900]], '#262c2e');
  polygon(ctx, [[0, 0], [W, 0], [1540, 352], [640, 77], [0, 205]], '#0d131a');
  const rand = seeded(914);
  for (let i = 0; i < 8; i++) {
    const x = 722 + i * 109, y = 113 + i * 33;
    const inset = [[x, y], [x + 68, y + 21], [x + 68, y + 141], [x, y + 122]];
    polygon(ctx, inset, '#0b1117', '#8387845d', 1.4);
    polygon(ctx, [[x + 9, y + 8], [x + 59, y + 24], [x + 59, y + 69], [x + 9, y + 57]], '#a9a99b9f');
    polygon(ctx, [[x + 9, y + 57], [x + 59, y + 69], [x + 56, y + 132], [x + 9, y + 119]], '#373b37');
    polygon(ctx, [[x + 11, y + 121], [x + 55, y + 135], [x - 302 + i * 15, 900], [x - 392 + i * 22, 900]],
      linear(ctx, x, y + 125, x - 245, 900, [[0, '#aca8971a'], [0.7, '#9593850b'], [1, 'transparent']]));
  }
  for (let i = 0; i < 2500; i++) {
    const x = rand() * W, y = 210 + rand() * 690;
    ctx.fillStyle = i % 3 ? '#02050b20' : '#b0b3ae1f';
    ctx.fillRect(x, y, 0.8 + rand() * 2.6, 0.7);
  }
  line(ctx, [[0, 751], [635, 555], [1600, 640]], '#67726e73');
  for (let i = 0; i < 8; i++) line(ctx, [[632 + i * 117, 558 + i * 10], [270 + i * 183, 900]], '#87918d31');
  polygon(ctx, [[0, 360], [220, 322], [220, 900], [0, 900]], '#121a20', '#616b6c67', 1.4);
  polygon(ctx, [[220, 322], [256, 345], [256, 900], [220, 900]], '#383e3e', '#a1a69a5c');
}

function sourceTrace(ctx) {
  background(ctx, '#10151e', '#161e27', '#415971aa', 1100, 580, 720);
  const rand = seeded(1012);
  const instructions = ['map      node → value', 'match    edge.weight', 'return   path', 'yield    frame', 'fold     samples', 'let      phase = 0', 'branch   stable', 'sample   field'];
  for (let block = 0; block < 6; block++) {
    const x = [155, 425, 502, 730, 1025, 1260][block];
    const y = [484, 626, 408, 559, 339, 521][block];
    const rows = 12 + Math.floor(rand() * 9);
    ctx.fillStyle = '#0c172450';
    ctx.fillRect(x - 10, y - 47, 204, rows * 13 + 53);
    line(ctx, [[x, y - 19], [x + 185, y - 19]], '#76889780');
    line(ctx, [[x + 16, y], [x + 16, y + rows * 13]], '#7c92a23b');
    ctx.font = '13px monospace';
    ctx.fillStyle = '#9fb3c3b8';
    ctx.fillText(['iterate', 'assemble', 'dispatch', 'resolve', 'interpolate', 'render'][block], x, y - 27);
    for (let row = 0; row < rows; row++) {
      const iy = y + row * 13;
      const indent = 30 + (row % 4 === 0 ? 0 : (1 + row % 3) * 8);
      ctx.fillStyle = '#6e879d4d';
      ctx.fillRect(x + 3, iy - 4, row % 4 === 0 ? 4 : 2, 2);
      if (row % 5 === 0) {
        ctx.fillStyle = '#b5cad2ba';
        ctx.fillText(instructions[(block * 2 + row) % instructions.length], x + indent, iy);
      } else {
        for (let op = 0; op < 4; op++) {
          ctx.fillStyle = op === 0 ? '#97b8d2b0' : '#93afc286';
          ctx.fillRect(x + indent + op * 27, iy - 4, 5 + rand() * 16, 1.5);
        }
      }
    }
  }
  line(ctx, [[762, 346], [762, 516], [845, 516], [845, 525]], '#8099ac52');
  line(ctx, [[1038, 544], [1038, 645], [928, 645]], '#8099ac52');
  for (let i = 0; i < 240; i++) {
    const x = 150 + rand() * 1280, y = 285 + rand() * 490;
    ctx.fillStyle = '#abb8c31c';
    ctx.fillRect(x, y, 1.2, 1.2);
  }
}

function harbor(ctx, fg) {
  background(ctx, '#101823', '#24333d', '#53637073', 1150, 470, 825);
  const rand = seeded(1993);
  const water = 658;
  ctx.fillStyle = linear(ctx, 0, water, 0, 900, [[0, '#303d46'], [0.35, '#26323d'], [1, '#151e28']]);
  ctx.fillRect(0, water, W, H - water);
  for (let i = 0; i < 2100; i++) {
    const x = rand() * W, y = water + rand() ** 2 * 245;
    const length = (1 + rand() * 20) * (0.65 + (y - water) / 150);
    line(ctx, [[x, y], [x + length, y]], i % 3 ? '#9faeaf24' : '#050d1669', 0.8);
  }

  function building(target, x, base, width, height, color, close = false) {
    const y = base - height;
    polygon(target, [[x, base], [x, y + 8], [x + width * 0.3, y + 8], [x + width * 0.3, y],
      [x + width * 0.84, y], [x + width * 0.84, y + 5], [x + width, y + 5], [x + width, base]], color);
    target.fillStyle = '#080f1867';
    target.fillRect(x + width * 0.81, y + 9, width * 0.19, height - 9);
    const lit = [];
    const dx = close ? 8 : 6, dy = close ? 11 : 8;
    for (let wx = x + 3; wx < x + width - 3; wx += dx) {
      for (let wy = y + 13; wy < base - 5; wy += dy) {
        const roll = rand();
        if (roll < 0.65) continue;
        target.fillStyle = roll > 0.96 ? '#b9ab8fbb' : roll > 0.81 ? '#96adb088' : '#5e748263';
        target.fillRect(wx, wy, close ? 2.7 : 1.7, close ? 3 : 1.8);
        if (roll > 0.94) lit.push(wx);
      }
    }
    if (height > 200) line(target, [[x + width * 0.58, y], [x + width * 0.58, y - 18]], '#849ba27c');
    return lit;
  }

  for (let band = 0; band < 3; band++) {
    for (let x = -12; x < W; ) {
      const width = 13 + rand() * (28 + band * 13);
      const skyline = 65 + Math.sin(x / 155) ** 2 * 38 + Math.exp(-(((x - 1040) / 260) ** 2)) * 95;
      const height = (0.28 + rand() * 0.77) * skyline * (0.7 + band * 0.28);
      const base = 619 + band * 19;
      const lights = building(ctx, x, base + 1, width, height, ['#35444d', '#293945', '#202d38'][band]);
      if (band === 2) {
        for (let i = 0; i < 30; i++) {
          if (lights.length === 0) break;
          const y = water + rand() ** 1.4 * 92;
          const wx = lights[i % lights.length] + rand() * 10 - 5;
          line(ctx, [[wx, y], [wx + rand() * 15, y]], i % 4 ? '#84969738' : '#b0a1844c');
        }
      }
      x += width + rand() * 10;
    }
  }
  building(fg, 1042, 900, 88, 514, '#16222c', true);
  building(fg, 1139, 900, 129, 445, '#18232e', true);
  building(fg, 1275, 900, 211, 546, '#141f2a', true);
  building(fg, 1490, 900, 125, 400, '#18232d', true);
  building(fg, 0, 900, 170, 356, '#15212b', true);
  building(fg, 176, 940, 108, 282, '#141e27', true);
}

function field(ctx) {
  background(ctx, '#111622', '#131d29', '#4b6489a9', 1040, 580, 760);
  const layers = [
    { y: 535, height: 210, shade: '#556d9a4c', shift: 60 },
    { y: 602, height: 160, shade: '#7993b16a', shift: 88 },
    { y: 670, height: 169, shade: '#869c9f42', shift: 105 },
    { y: 739, height: 134, shade: '#5979826b', shift: 150 },
    { y: 819, height: 108, shade: '#405b7388', shift: 182 },
  ];
  for (const { y, height, shade, shift } of layers) {
    const path = new Path2D(`M -200 ${y + 84} C 239 ${y + 95} 470 ${y + 45} 666 ${y - 29} C 931 ${y - 137} 1210 ${y - shift} 1810 ${y - 29} L 1810 980 L -200 980 Z`);
    ctx.fillStyle = linear(ctx, 0, y - shift, 0, y + height, [[0, shade], [0.48, shade], [1, 'transparent']]);
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    glow(ctx, 1160, y - shift / 1.5, 423, shade);
    ctx.restore();
  }
  glow(ctx, 58, 782, 721, '#11202e8c');
  const haze = seeded(890);
  for (let i = 0; i < 650; i++) {
    const x = 95 + haze() * 1430, y = 405 + haze() * 350;
    const size = i % 11 === 0 ? 1.35 : 0.75;
    ctx.fillStyle = i % 11 === 0 ? '#b2c8de65' : '#9db9d12d';
    ctx.fillRect(x, y, size, size);
  }
}

function orbit(ctx) {
  background(ctx, '#0b121a', '#1c242e', '#425b7081', 976, 562, 680);
  const rand = seeded(453);
  for (let i = 0; i < 360; i++) {
    const x = rand() * W, y = rand() * H;
    ctx.fillStyle = i % 19 === 0 ? '#a0b1b579' : '#a0b1b530';
    ctx.fillRect(x, y, i % 19 === 0 ? 1.5 : 0.7, i % 19 === 0 ? 1.5 : 0.7);
  }
  glow(ctx, 978, 895, 653, '#61778d52');
  ctx.beginPath();
  ctx.ellipse(1095, 1108, 769, 447, -0.19, 0, TAU);
  ctx.fillStyle = linear(ctx, 0, 568, 0, 900, [[0, '#607784'], [0.39, '#394d5e'], [1, '#192632']]);
  ctx.fill();
  ctx.strokeStyle = '#899fa899';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.save();
  ctx.translate(1090, 582);
  ctx.rotate(-0.26);
  function ring(rx, ry, color, width) {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ring(355, 106, '#111b24', 23);
  ring(355, 106, '#667c8b', 15);
  ring(361, 110, '#a0acaf86', 2.4);
  ring(345, 99, '#98a8af85', 1.5);
  ring(308, 83, '#526b7c7c', 1.2);
  for (let i = 0; i < 96; i++) {
    const t = i / 96 * TAU, s = Math.sin(t), c = Math.cos(t);
    line(ctx, [[c * 350, s * 103], [c * 360, s * 110]], '#0b151fbd', 1.55);
    if (i % 8 === 0) {
      line(ctx, [[c * 363, s * 112], [c * 390, s * 125]], '#778e9b8a', 4.5);
      ctx.fillStyle = '#a7afb19e';
      ctx.fillRect(c * 392 - 2, s * 126 - 1.5, 4, 3);
    }
  }
  polygon(ctx, [[-323, 3], [-22, -18], [242, -6], [285, 7], [-9, 18], [-321, 13]], '#344a5a', '#81939e');
  polygon(ctx, [[-83, -24], [68, -18], [78, -5], [24, 13], [-73, 6]], '#151e26', '#84979d');
  polygon(ctx, [[-176, 14], [-54, 17], [-42, 32], [-164, 32]], '#303c49', '#7c919e7c');
  for (let i = 0; i < 16; i++) {
    line(ctx, [[-174 + i * 7.5, 18], [-163 + i * 7.5, 29]], '#869baf7a');
  }
  ctx.restore();
}

const scenes = {
  'basalt-atrium': basalt, 'contour-basin': contour, 'branch-graph': branches,
  'brushed-alloy': alloy, meniscus, 'signal-array': signal, 'cold-aisle': aisle,
  clerestory, 'source-trace': sourceTrace, 'harbor-zero': harbor,
  'blue-hour-field': field, 'orbital-dock': orbit,
};

function surface(width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = width * 9 / 16;
  const ctx = canvas.getContext('2d');
  ctx.scale(width / W, canvas.height / H);
  return ctx;
}

function grain(ctx, seed) {
  // Fine monochrome grain prevents visible bands in low-key gradients.
  const tile = document.createElement('canvas');
  tile.width = tile.height = 311;
  const noise = tile.getContext('2d');
  const pixels = noise.createImageData(tile.width, tile.height);
  const rand = seeded(seed);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = rand() - rand();
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value > 0 ? 225 : 0;
    pixels.data[i + 3] = Math.round(Math.abs(value) * (value > 0 ? 7 : 17));
  }
  noise.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.resetTransform();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

export function render(id, width, depth) {
  const ctx = surface(width);
  const fg = depth ? surface(width) : null;
  scenes[id](ctx, fg);
  const vignette = ctx.createRadialGradient(820, 500, 260, 820, 479, 975);
  vignette.addColorStop(0, '#05081000');
  vignette.addColorStop(1, '#050810a1');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
  grain(ctx, 419);
  if (fg) {
    fg.globalCompositeOperation = 'source-atop';
    fg.fillStyle = vignette;
    fg.fillRect(0, 0, W, H);
    fg.globalCompositeOperation = 'source-over';
    grain(fg, 618);
    ctx.drawImage(fg.canvas, 0, 0, W, H);
  }
  return { bg: ctx.canvas, fg: fg?.canvas };
}
