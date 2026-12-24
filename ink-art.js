// The fibres are fixed to the paper, even when the scroll direction reverses.
function paperNoise(seed) {
  const samples = new Float32Array(256 * 256);
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    const u = x - i,
      v = y - j;
    const a = (j & 255) << 8,
      b = ((j + 1) & 255) << 8;
    const l = i & 255,
      r = (i + 1) & 255;
    return (
      (1 - v) * (samples[a + l] * (1 - u) + samples[a + r] * u) +
      v * (samples[b + l] * (1 - u) + samples[b + r] * u)
    );
  };
}

// A fixed sheet of absorbent paper. The arrival map gives water a shorter
// path along some fibres, so a wash spreads without stretching its grain.
function makeWash() {
  const noise = paperNoise(782);
  const size = 640;
  const sheet = () => {
    const plate = document.createElement("canvas");
    plate.width = plate.height = size;
    const pen = plate.getContext("2d");
    const image = pen.createImageData(size, size);
    return { plate, pen, image, pixels: image.data };
  };
  const grain = sheet(),
    edge = sheet(),
    mask = sheet();
  const distance = new Float32Array(size * size);
  for (let k = 0; k < distance.length; k++) {
    const x = ((k % size) / size - 0.5) * 700;
    const y = (Math.floor(k / size) / size - 0.5) * 700;
    const r = Math.hypot(x, y);
    const cloud = noise(x / 64, y / 51) + 0.58 * noise(x / 32, y / 27);
    const veins = noise(x / 13, y / 10) + 0.54 * noise(x / 5, y / 4);
    const fibre = noise(x / 2.8, y / 1.9) + 0.52 * noise(x, y);
    const pooling = cloud + 0.53 * veins + 0.27 * fibre;
    const travel = Math.min(1, r / 72);
    distance[k] = r + travel * (24 * cloud + 13 * veins + 6 * fibre + 0.09 * (Math.abs(y) - Math.abs(x)));
    const i = k * 4;
    const dark = pooling > 0;
    grain.pixels[i] = dark ? 24 : 252;
    grain.pixels[i + 1] = dark ? 36 : 248;
    grain.pixels[i + 2] = dark ? 36 : 236;
    grain.pixels[i + 3] = Math.abs(pooling) * (dark && y < -42 ? 15 : 28);
    const rim = 294 - r + 25 * cloud + 13 * veins + 5 * fibre;
    edge.pixels[i + 3] = 255 * Math.min(1, (350 - r) / 18, (rim + 35) / 66);
    mask.pixels[i] = 18;
    mask.pixels[i + 1] = 28;
    mask.pixels[i + 2] = 28;
  }
  grain.pen.putImageData(grain.image, 0, 0);
  edge.pen.putImageData(edge.image, 0, 0);
  let lastRadius = -1;
  function spread(radius) {
    if (radius === lastRadius) return mask.plate;
    lastRadius = radius;
    const softness = 6 + Math.min(radius * 0.19, 34);
    for (let k = 0; k < distance.length; k++) {
      const d = distance[k];
      mask.pixels[4 * k + 3] = 255 * smooth(d - softness, d + softness, radius);
    }
    mask.pen.putImageData(mask.image, 0, 0);
    return mask.plate;
  }
  return { grain: grain.plate, edge: edge.plate, spread };
}

// Each print has a 700-unit field. Draw once, then zoom the cached plates.
function createPrint(index, sheet, dial = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  canvas.height = 1400;
  const pen = canvas.getContext("2d");
  pen.scale(2, 2);
  pen.translate(350, 350);
  const tau = 2 * Math.PI,
    { sin, cos, sqrt } = Math;
  const ink = "#29271f",
    red = "#b4512a",
    light = "#f5e7c8",
    paper = "#f8f5ee";
  let seed = 437 + index;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const bell = () => random() + random() + random() - 1.5;
  function dot(x, y, r, color, opacity = 1) {
    pen.fillStyle = color;
    pen.globalAlpha = opacity;
    pen.beginPath();
    pen.arc(x, y, r, 0, tau);
    pen.fill();
  }
  function ring(r, color, opacity = 1, dash = [], weight = 0.7) {
    pen.beginPath();
    pen.arc(0, 0, r, 0, tau);
    pen.setLineDash(dash);
    pen.lineWidth = weight;
    pen.globalAlpha = opacity;
    pen.strokeStyle = color;
    pen.stroke();
    pen.setLineDash([]);
  }
  function line(points, color, opacity = 1, weight = 0.7) {
    pen.beginPath();
    pen.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) pen.lineTo(...points[i]);
    pen.strokeStyle = color;
    pen.lineWidth = weight;
    pen.globalAlpha = opacity;
    pen.stroke();
  }
  function glow(r, x, y, color) {
    const g = pen.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    dot(x, y, r, g);
  }
  function star(x, y, r, color) {
    pen.fillStyle = color;
    pen.globalAlpha = 1;
    pen.beginPath();
    pen.moveTo(x, y - r);
    pen.quadraticCurveTo(x, y, x + r * 0.74, y);
    pen.quadraticCurveTo(x, y, x, y + r);
    pen.quadraticCurveTo(x, y, x - r * 0.74, y);
    pen.quadraticCurveTo(x, y, x, y - r);
    pen.fill();
  }
  function orrery() {
    const color = ink,
      mark = red;
    ring(284, color, 0.39, [1, 6], 1);
    ring(266, color, 0.4, [], 0.65);
    pen.save();
    pen.rotate(-0.62);
    pen.scale(1, 0.41);
    ring(332, color, 0.43, [], 1);
    dot(332, 0, 3, color);
    pen.restore();
    for (let i = 0; i < 120; i++) {
      let a = (tau * i) / 120,
        d = i % 5 === 0 ? 6 : 2;
      if (i % 30 === 0) d = 15;
      line(
        [
          [cos(a) * 266, sin(a) * 266],
          [cos(a) * (266 + d), sin(a) * (266 + d)],
        ],
        color,
        0.46,
        0.8,
      );
    }
    for (const a of [-1.15, 0.68, 2.9]) dot(266 * cos(a), 266 * sin(a), a < 0 ? 5 : 3, mark);
    for (let i = 0; i < 200; i++) {
      let t = random() * tau,
        r = 253 + random() * 65;
      dot(r * cos(t), r * sin(t), random() ** 4 * 1.9 + 0.3, color, random() * 0.44);
    }
    star(-194, -198, 10, mark);
    star(202, 157, 8, color);
    star(265, -119, 7, color);
    star(-271, 103, 5, color);
  }
  function pointCloud(n, fn) {
    for (let i = 0; i < n; i++) fn(i / n);
  }
  function washMargins() {
    // Keep the peaks clear, then let their pigment pool and break up near the edge.
    const noise = paperNoise(608);
    const size = 940;
    const image = pen.getImageData(230, 230, size, size);
    const pixels = image.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const x = (((i / 4) % size) - size / 2) / 2;
      const y = (Math.floor(i / 4 / size) - size / 2) / 2;
      const radius = sqrt(x * x + y * y);
      if (radius >= 234) {
        pixels[i + 3] = 0;
        continue;
      }
      const cloud = noise(x / 44, y / 44) + 0.52 * noise(x / 15, y / 15);
      const fibre = noise(x / 5, y / 5) + 0.52 * noise(x / 1.6, y / 1.6) + 0.3 * bell();
      const depth = 222 - radius + 10 * cloud + 4 * fibre;
      const wash = Math.min(1, Math.max(0, (depth + 14) / 35));
      const edge = Math.min(1, (234 - radius) / 9);
      const stain = 0.065 * Math.max(0, 1 - Math.abs(depth) / 5);
      const shade = 1 + 0.062 * cloud + 0.04 * fibre - stain;
      for (let j = 0; j < 3; j++) pixels[i + j] *= shade;
      pixels[i + 3] *= Math.min(edge, wash + stain);
    }
    pen.putImageData(image, 230, 230);
  }
  function mountains() {
    pen.save();
    pen.beginPath();
    pen.arc(0, 0, 234, 0, tau);
    pen.clip();
    dot(0, 0, 234, "#efe8d8");
    pointCloud(16500, () => {
      let x = bell() * 290,
        y = bell() * 230 - 132;
      dot(x, y, random() * 0.8, ink, random() * 0.22);
    });
    const sx = 48,
      sy = -95;
    dot(sx, sy, 73, "#d76535");
    pointCloud(12500, () => {
      let a = tau * random(),
        r = sqrt(random()) * 73;
      dot(
        sx + cos(a) * r,
        sy + sin(a) * r,
        random() * 1.15,
        random() < 0.52 ? "#9a3010" : paper,
        random() * 0.29,
      );
    });
    for (let i = 0; i < 48; i++) {
      let x = bell() * 180,
        y = bell() * 72 - 87;
      line(
        [
          [x, y],
          [x + random() * 108, y - 0.6],
        ],
        paper,
        0.26,
        random() * 2 + 0.3,
      );
    }
    // Broad contours with fine, correlated breaks along their ridges.
    const ridges = [
      [-34, -56, -84, -56, -91, -64, -31, -53, -29, -72, -42],
      [-75, -107, -41, -65, -31, -40, -56, -28, -63, -94, -48],
      [-39, -21, -69, -28, -15, 1, -12, -49, -25, -42, -76],
      [-9, -43, -16, 4, 12, 26, 12, 7, -22, -5, -17],
      [-6, 14, 7, 26, 54, 64, 38, 23, 9, -6, -30],
      [-8, 30, 52, 66, 77, 79, 74, 62, 44, 24, 35],
    ];
    function tree(x, y, h, c) {
      line(
        [
          [x, y],
          [x, y - h],
        ],
        c,
        0.96,
        0.6,
      );
      for (let j = 0; j < 16; j++) {
        let t = (j + 1) / 18;
        let w = t * h * (0.06 + random() * 0.18);
        line(
          [
            [x - w, y - h + h * t],
            [x, y - h + h * t * 0.83],
            [x + w, y - h + h * t],
          ],
          c,
          0.92,
          0.74,
        );
      }
    }
    ridges.forEach((points, j) => {
      const heights = [];
      let noise = 0;
      for (let i = 0; i <= 500; i++) {
        const k = Math.min(9, Math.floor(i / 50)),
          t = i / 50 - k;
        noise = noise * 0.88 + bell() * 2.3;
        heights.push(
          points[k] * (1 - t) + points[k + 1] * t + noise + sin(i * 0.14 + j * 15) * 3 + sin(i * 0.43) * 1.5,
        );
      }
      const tone = ["#b3a995", "#978e7d", "#6e6b5e", "#504f46", "#353933", "#202823"][j];
      let grad = pen.createLinearGradient(0, -85 + j * 20, 0, 8 + j * 25);
      grad.addColorStop(0, tone);
      grad.addColorStop(1, j < 4 ? "#f2ecde" : "#7f8275");
      pen.globalAlpha = 1;
      pen.beginPath();
      pen.moveTo(-250, 271);
      heights.forEach((v, i) => pen.lineTo(i - 250, v));
      pen.lineTo(250, 271);
      pen.fillStyle = grad;
      pen.fill();
      for (let k = 0; k < 5800; k++) {
        const x = Math.floor(500 * random()),
          y = heights[x] + random() ** 2 * 59;
        dot(x - 250, y, random() * 0.85, random() < 0.65 ? ink : paper, random() * 0.43);
      }
      if (j >= 4)
        for (let i = 0; i < 500; i += 2)
          if (random() > 0.36) tree(i - 250, heights[i] + 1, 2 + random() * j * 2, tone);
    });
    const lake = pen.createLinearGradient(0, 75, 0, 220);
    lake.addColorStop(0, "#f7f2e7");
    lake.addColorStop(1, "#a39f8e");
    pen.globalAlpha = 1;
    pen.fillStyle = lake;
    pen.fillRect(-242, 84, 484, 170);
    pointCloud(2400, () => {
      const x = bell() * 170,
        y = 84 + random() * 152;
      line(
        [
          [x, y],
          [x + random() * 35, y],
        ],
        random() < 0.5 ? paper : ink,
        random() * 0.42,
        0.28 + random() * 0.65,
      );
    });
    pointCloud(320, () => {
      const y = 85 + random() * 150,
        x = sx + bell() * (15 + y * 0.17);
      line(
        [
          [x - 8, y],
          [x + random() * 15, y],
        ],
        random() < 0.6 ? "#ea9156" : "#fff3d7",
        random() * 0.85,
        0.9,
      );
    });
    for (let side of [-1, 1]) {
      for (let i = 0; i < 168; i++) {
        const x = (240 - i) * side;
        const bank = (side > 0 ? 148 : 126) - i * 0.17 + 2 * sin(i / 14) + random() * 2;
        const y = bank - (1 - i / 168) * (77 + sin(i / 18) * 14 + random() * 7);
        line(
          [
            [x, y],
            [x, bank],
          ],
          "#222a27",
          0.95,
          1.6,
        );
        tree(x, y + 1, random() ** 3 * (1 - i / 173) * 68 + 3, "#202723");
      }
    }
    for (let i = 0; i < 240; i++) {
      const x = bell() * 210;
      tree(x, 243, Math.abs(x) * 0.51 + random() ** 2 * 59 + 13, "#202621");
    }
    for (const [x, y, z] of [
      [-82, -121, 1.1],
      [-55, -142, 0.72],
      [-28, -130, 0.57],
      [-11, -156, 0.43],
    ]) {
      pen.save();
      pen.translate(x, y);
      pen.scale(z, z);
      pen.beginPath();
      pen.moveTo(-10, -4);
      pen.quadraticCurveTo(-4, -4, 0, 0);
      pen.quadraticCurveTo(5, -4, 10, -3);
      pen.quadraticCurveTo(5, -3, 0, 2);
      pen.quadraticCurveTo(-5, -3, -10, -4);
      pen.fillStyle = ink;
      pen.globalAlpha = 1;
      pen.fill();
      pen.restore();
    }
    pen.restore();
    washMargins();
  }
  // The scenery bleeds into the margins of the letter.
  const dusk = index === 3,
    winter = index === 4;
  function wash(top, bottom, colors) {
    const gradient = pen.createLinearGradient(0, top, 0, bottom);
    colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c));
    return gradient;
  }
  function shape(points, color, opacity = 1) {
    pen.beginPath();
    points.forEach(([x, y]) => pen.lineTo(x, y));
    pen.closePath();
    pen.globalAlpha = opacity;
    pen.fillStyle = color;
    pen.fill();
  }
  function sky() {
    const palette = [
      [],
      ["#ded9c9", "#f8f2e7", "#f5e6ce"],
      ["#ebe7d9", "#faf6ed", "#f4ebd8"],
      ["#192c38", "#385766", "#8d9c9d", "#e8dac2"],
      ["#e5d8cd", "#f7eae0", "#f7dfb7"],
    ][index];
    pen.fillStyle = wash(-192, 48, palette);
    pen.fillRect(-650, -350, 1000, 700);
    if (dusk) {
      // A thin diagonal swathe of light scattered across the evening sky.
      pointCloud(10300, () => {
        const x = bell() * 224,
          y = -58 - 0.51 * x + bell() * 67 + 10 * sin(x * 0.025);
        dot(x, y, 0.12 + random() ** 5 * 0.84, light, random() * 0.66);
      });
      pointCloud(750, () => {
        const x = bell() * 325,
          y = bell() * 160 - 83;
        dot(x, y, 0.12 + random() ** 5 * 1.1, paper, 0.28 + random() * 0.7);
      });
      const constellation = [
        [-167, -68],
        [-125, -86],
        [-89, -78],
        [-48, -103],
        [-25, -89],
        [9, -131],
        [44, -119],
      ];
      line(constellation, light, 0.63, 0.5);
      for (const [x, y] of constellation) {
        glow(10, x, y, "#ffcf8177");
        star(x, y, random() * 3 + 2.5, "#fff4cb");
      }
      for (const [x, y] of [
        [-86, -23],
        [-12, -40],
        [135, -102],
        [158, -44],
        [39, -153],
      ])
        star(x, y, 3.8, light);
      glow(100, 75, -61, "#ffdfa673");
      dot(75, -61, 26, "#fff2ce");
      pointCloud(1900, () => {
        const a = tau * random(),
          r = sqrt(random()) * 26;
        dot(75 + cos(a) * r, -61 + sin(a) * r, random() * 1.1, "#d9b08b", random() * 0.39);
      });
    } else {
      const sx = winter ? -60 : 60,
        sy = winter ? -59 : -58,
        r = index === 2 ? 0 : winter ? 35 : 50;
      if (r) {
        glow(2.6 * r, sx, sy, "#ffbd7175");
        dot(sx, sy, r, winter ? "#fff6db" : "#da7446");
        pointCloud(6100, () => {
          const a = tau * random(),
            d = sqrt(random()) * r;
          dot(
            sx + d * cos(a),
            sy + d * sin(a),
            random(),
            random() < 0.5 ? paper : "#aa5930",
            random() * (winter ? 0.08 : 0.27),
          );
        });
      }
      pointCloud(105, () => {
        const x = bell() * 250,
          y = bell() * 60 - 52;
        line(
          [
            [x, y],
            [x + random() * 89, y - 0.3],
          ],
          paper,
          0.24,
          0.3 + random() * 2.3,
        );
      });
    }
  }
  function pine(x, y, h, c, snow = false) {
    const lean = bell() * 0.105;
    line(
      [
        [x, y],
        [x + lean * h, y - h],
      ],
      c,
      0.9,
      h * 0.025,
    );
    for (let n = 0; n < 32; n++) {
      const t = (1 + n) / 35,
        w = h * (0.035 + t ** 0.79 * 0.19) * (0.4 + random() * 0.68);
      const cx = x + lean * h * (1 - t),
        cy = y - h + h * t;
      const side = n % 2 ? -1 : 1;
      const tip = [cx + side * w, cy + (0.05 + 0.07 * random()) * h];
      shape([[cx, cy - h * 0.05], tip, [cx, cy + h * 0.065]], c, 0.9);
      for (let j = 0; j < 5; j++) {
        const f = random(),
          a = cx + f * w * side,
          b = cy + (tip[1] - cy) * f;
        line(
          [
            [a, b - h * 0.032],
            [a + side * h * random() * 0.06, b + h * 0.044],
          ],
          c,
          0.79,
          h * 0.014,
        );
      }
      if (snow && random() < 0.47) line([[cx, cy - h * 0.035], tip], paper, 0.73, 0.034 * h);
    }
  }
  function ridge(base, amp, offset, colors, trees = 0) {
    let jitter = 0;
    const path = [];
    for (let x = -650; x <= 350; x += 0.8) {
      jitter = 0.88 * jitter + bell() * 1.25;
      const s = x + offset;
      const y =
        base +
        amp * (0.45 * sin(s / 47) + 0.23 * cos(s / 23) + 0.13 * sin(s / 9) + 0.04 * cos(s / 3)) +
        jitter;
      path.push([x, y]);
    }
    // Feather the ridge into the mist, then let the darker ink collect
    // along the folds of the slope. Keep the original tree positions.
    const oldSeed = seed;
    const slope = [...path, [350, 351], [-650, 351]];
    pen.save();
    pen.translate(0, -2.2);
    shape(slope, colors[0], 0.12);
    pen.restore();
    shape(slope, wash(base - amp * 0.62, base + amp * 0.8 + 8, colors));
    pen.save();
    pen.clip();
    for (let i = 5; i < path.length - 6; i += 3) {
      const [x, y] = path[i];
      if (x < -350) continue;
      const lean = path[i + 5][1] - path[i - 5][1];
      const length = 6 + random() * amp * 0.74;
      const dx = length * Math.tanh(lean / 6) * 0.58;
      const tone = lean > 0 ? "#1e2c2b" : paper;
      shape(
        [
          [x - 1, y - 2],
          [x + 4, y - 1],
          [x + dx * 0.64 + 3, y + length * 0.52],
          [x + dx, y + length],
        ],
        tone,
        0.035 + 0.09 * random(),
      );
    }
    pen.restore();
    seed = oldSeed;
    for (let i = 0; i < 4600; i++) {
      const [x, y] = path[Math.floor(random() * path.length)];
      dot(
        x,
        y + random() ** 2 * (10 + amp * 0.65),
        0.2 + random() * 0.68,
        random() < 0.56 ? ink : paper,
        random() * 0.26,
      );
    }
    if (trees)
      for (let i = 0; i < path.length; i += 2) {
        const [x, y] = path[i];
        if (x > -350 && random() < 0.7) pine(x, y + 1, 2 + random() ** 3 * trees, colors[0]);
      }
  }
  function lake() {
    const y0 = 56;
    pen.globalAlpha = 1;
    pen.fillStyle = wash(
      y0,
      218,
      dusk
        ? ["#edddc3", "#718e9a", "#364f5c"]
        : winter
          ? ["#fcdfb7", "#e2dfd4", "#c2cbcb"]
          : ["#f9ecda", "#c5d1ca", "#91b1ac"],
    );
    pen.fillRect(-650, y0, 1000, 300);
    pointCloud(3350, () => {
      const x = bell() * 340,
        y = y0 + random() * 195;
      line(
        [
          [x, y],
          [x + 1 + random() * 46, y + bell() * 0.5],
        ],
        random() < 0.55 ? paper : "#3f6267",
        0.07 + random() * 0.31,
        0.26 + random() * 0.66,
      );
    });
    pointCloud(590, () => {
      const y = y0 + random() * 120,
        x = (winter ? -60 : 65) + bell() * (y * 0.27 - 7);
      line(
        [
          [x, y],
          [x + random() * 13, y],
        ],
        random() < 0.32 ? "#ef9555" : "#fff6d5",
        0.26 + random() * 0.64,
        0.35 + random(),
      );
    });
  }
  function shore(side, start, y0, steep, color, trees) {
    const bank = [];
    for (let x = start; x < 357; x++) {
      const d = x - start;
      bank.push([side * x, y0 - steep * d + 2 * sin(d / 9) + random() * 1.6]);
    }
    shape(
      [...bank, [side * 356, y0 + 5], [start * side, y0 + 1]],
      wash(y0 - 60, y0 + 6, [color, color + "dc", color + "72"]),
    );
    for (const [x, y] of bank) {
      const t = Math.min((Math.abs(x) - start) / 100, 1);
      if (random() < 0.45) pine(x, y + 2, 3 + trees * t * (0.22 + random() ** 2), color, winter);
      const h = y0 - y + 4;
      line(
        [
          [x, y0 + 5],
          [x + bell() * 3, y0 + 5 + h * random()],
        ],
        color,
        0.17,
        1.4,
      );
    }
  }
  function birds(x, y) {
    for (const [dx, dy, k] of [
      [0, 0, 1],
      [29, -13, 0.68],
      [53, 1, 0.55],
      [62, -22, 0.43],
    ]) {
      pen.save();
      pen.translate(x + dx, y + dy);
      pen.scale(k, k);
      pen.globalAlpha = 0.9;
      pen.fillStyle = "#49463e";
      pen.beginPath();
      pen.moveTo(-11, -5);
      pen.quadraticCurveTo(-4, -5, 0, 0);
      pen.quadraticCurveTo(6, -5, 10, -3);
      pen.quadraticCurveTo(5, -3, 0, 2);
      pen.quadraticCurveTo(-4, -3, -11, -5);
      pen.fill();
      pen.restore();
    }
  }
  // Restore only the small piece of paper under a moving subject. The lake,
  // hills and grain are cached, and the reflection uses the same seed throughout.
  let refresh;
  function movingDetail(x, y, w, h, draw) {
    const paper = document.createElement("canvas");
    paper.width = w * 2;
    paper.height = h * 2;
    paper.getContext("2d").drawImage(canvas, -(350 + x) * 2, -(350 + y) * 2);
    const initialSeed = seed;
    let lastDrift, lastBeat, lastWeight;
    refresh = (drift, beat, weight) => {
      if (drift === lastDrift && beat === lastBeat && weight === lastWeight) return;
      lastDrift = drift;
      lastBeat = beat;
      lastWeight = weight;
      pen.save();
      pen.globalAlpha = 1;
      pen.drawImage(paper, x, y, w, h);
      seed = initialSeed;
      draw(drift, beat, weight);
      // Keep the texture registered to the paper as the subject moves.
      pen.globalAlpha = 1;
      pen.beginPath();
      pen.rect(x, y, w, h);
      pen.clip();
      pen.drawImage(sheet.grain, -350, -350, 700, 700);
      pen.restore();
    };
    draw(0, 0, 0);
  }
  function sail(x, y, s, roll) {
    pen.save();
    pen.translate(x, y);
    pen.scale(s, s);
    pen.rotate(roll);
    shape(
      [
        [-28, -3],
        [20, -2],
        [31, -5],
        [22, 2],
        [-18, 2],
      ],
      "#433830",
    );
    line(
      [
        [0, 0],
        [0, -65],
      ],
      ink,
      0.9,
      1,
    );
    shape(
      [
        [-2, -62],
        [-6, -52],
        [-15, -35],
        [-23, -10],
        [-2, -7],
      ],
      "#b95331",
    );
    shape(
      [
        [2, -50],
        [17, -10],
        [2, -9],
      ],
      "#e79b5f",
    );
    for (let k = 1; k <= 5; k++) {
      const y = -61 + k * 9;
      line(
        [
          [-2 - k * 3.4, y - 1],
          [-2, y + 1],
        ],
        "#f5cb9c",
        0.83,
        0.78,
      );
    }
    line(
      [
        [-25, -3],
        [1, -64],
        [24, -4],
      ],
      ink,
      0.52,
      0.54,
    );
    for (let i = 0; i < 95; i++) {
      const a = random() * 43,
        xx = bell() * (30 - a * 0.46) - 3;
      line(
        [
          [xx, a + 4],
          [xx + random() * 7, a + 4],
        ],
        i % 3 ? red : ink,
        0.14 + random() * 0.24,
        0.65,
      );
    }
    pen.restore();
  }
  function river() {
    sky();
    ridge(-11, 63, 73, ["#c8b29a", "#faf0d9"]);
    ridge(8, 52, 48, ["#9d9d90", "#f6ead5"]);
    ridge(21, 47, 54, ["#6b7872", "#e9e2cd"]);
    ridge(43, 37, 75, ["#384c48", "#d9dacf"], 10);
    lake();
    shore(-1, 94, 70, 0.42, "#46645e", 40);
    shore(1, 117, 84, 0.58, "#34504e", 62);
    shore(1, 84, 140, 0.52, "#1d302e", 76);
    birds(-119, -81);
    movingDetail(-64, 19, 125, 138, (time, _, amplitude) => {
      sail(
        -17 + 5.5 * amplitude * sin(time * 0.53),
        98 + 0.78 * amplitude * sin(time * 1.65),
        1.08,
        0.016 * amplitude * sin(time * 1.32),
      );
      sail(
        37 - 2.8 * amplitude * sin(time * 0.38),
        69 + 0.34 * amplitude * sin(time * 1.87),
        0.34,
        -0.012 * amplitude * sin(time * 1.5),
      );
    });
  }
  function crane() {
    sky();
    // Several light passes of ink under the vermilion crane.
    ridge(87, 48, 38, ["#c4b8a1", "#f6ecda"]);
    ridge(110, 53, 129, ["#84948d", "#eee9d9"]);
    ridge(151, 65, 96, ["#475e5b", "#e7e4d7"], 9);
    ridge(189, 56, -69, ["#253f40", "#9da9a3"], 16);
    // The flight path, drawn as a broken vermilion thread.
    pen.beginPath();
    pen.moveTo(13, 29);
    pen.bezierCurveTo(73, 129, 181, 46, 118, 34);
    pen.bezierCurveTo(57, 26, 129, 136, 320, 15);
    pen.setLineDash([4, 4]);
    pen.globalAlpha = 0.72;
    pen.strokeStyle = red;
    pen.lineWidth = 0.8;
    pen.stroke();
    pen.setLineDash([]);
    for (const [x, y] of [
      [-85, -107],
      [-142, 6],
      [63, -139],
      [153, -20],
      [-62, 50],
    ])
      star(x, y, 4, red);
    movingDetail(-136, -136, 279, 185, (_, beat) => foldedCrane(pen, beat));
  }
  function starlight() {
    sky();
    ridge(5, 43, 40, ["#8f9692", "#d7cabe"]);
    ridge(26, 42, 77, ["#4d6e78", "#a5aead"]);
    ridge(45, 31, 36, ["#2a4b5d", "#658286"], 8);
    lake();
    shore(-1, 100, 65, 0.4, "#31525d", 35);
    shore(1, 99, 95, 0.68, "#263f4d", 56);
    shore(-1, 68, 136, 0.61, "#203744", 89);
    movingDetail(-14, 50, 67, 74, (time, _, amplitude) => {
      const x = 18 + 3.6 * amplitude * sin(0.46 * time),
        y = 92 + 0.48 * amplitude * sin(1.56 * time);
      sail(x, y, 0.48, 0.014 * amplitude * sin(1.7 * time));
      glow(21 + 2 * amplitude * sin(time * 1.8), x, y - 2, "#ffd194bb");
      dot(x, y - 2, 2, "#fff3bb");
    });
  }
  function homecoming() {
    sky();
    ridge(-8, 53, 18, ["#c6aa99", "#f6dfcb"]);
    ridge(15, 37, 26, ["#969896", "#ebd7be"], 7);
    ridge(43, 35, 19, ["#566a67", "#c8c9b9"], 18);
    lake();
    shore(-1, 72, 87, 0.42, "#545e59", 58);
    shore(1, 16, 86, 0.26, "#3d514b", 55);
    for (const [x, h] of [
      [128, 116],
      [152, 84],
      [169, 147],
      [191, 128],
    ])
      pine(x, 65, h, "#324b46", true);
    // A small gabled house with warm windows beside the lake.
    const wall = "#80503b",
      roof = "#45453e";
    shape(
      [
        [20, 74],
        [20, 38],
        [44, 12],
        [102, 12],
        [102, 74],
      ],
      wall,
    );
    shape(
      [
        [44, 12],
        [68, 39],
        [68, 74],
        [20, 74],
        [20, 39],
      ],
      "#af7350",
    );
    shape(
      [
        [10, 45],
        [43, 5],
        [111, 5],
        [138, 44],
        [71, 44],
        [43, 13],
        [16, 45],
      ],
      roof,
    );
    shape(
      [
        [9, 44],
        [42, 1],
        [112, 1],
        [139, 41],
        [74, 41],
        [43, 7],
      ],
      "#f6ead8",
    );
    shape(
      [
        [90, 19],
        [90, -9],
        [99, -9],
        [99, 23],
      ],
      "#876253",
    );
    pointCloud(72, (t) => {
      dot(94 - 59 * t * t + bell() * 4, -10 - 65 * t, 3 + t * 14, paper, 0.045);
    });
    for (const x of [32, 49, 81, 99]) {
      glow(25, x, 54, "#ffaf4eaa");
      shape(
        [
          [x - 5, 46],
          [x + 5, 46],
          [x + 5, 62],
          [x - 5, 62],
        ],
        "#ffe7a0",
      );
      line(
        [
          [x, 46],
          [x, 62],
        ],
        wall,
        0.86,
        0.8,
      );
      line(
        [
          [x - 5, 53],
          [x + 5, 53],
        ],
        wall,
        0.86,
        0.8,
      );
      for (let j = 0; j < 41; j++) {
        const xx = x + bell() * 13,
          y = 93 + random() * 42;
        line(
          [
            [xx - 5, y],
            [xx + 4, y],
          ],
          "#ffb455",
          0.55,
          0.9,
        );
      }
    }
    shape(
      [
        [-14, 83],
        [33, 69],
        [109, 72],
        [164, 62],
        [269, 74],
        [272, 93],
      ],
      "#eee5d7",
    );
    for (const [x, h] of [
      [12, 42],
      [117, 65],
      [140, 83],
      [173, 103],
    ])
      pine(x, 79, h, "#374c46", true);
    birds(-142, -94);
    pointCloud(550, () => {
      dot(bell() * 227, bell() * 147, random() ** 3 * 1.6 + 0.3, paper, random() * 0.96);
    });
  }
  if (dial) orrery();
  else [mountains, river, crane, starlight, homecoming][index]();
  if (index) {
    pen.save();
    pen.globalAlpha = 1;
    pen.drawImage(sheet.grain, -350, -350, 700, 700);
    pen.globalCompositeOperation = "destination-in";
    pen.drawImage(sheet.edge, -350, -350, 700, 700);
    pen.restore();
  }
  return { image: canvas, refresh };
}

function foldedCrane(pen, beat) {
  pen.save();
  pen.globalAlpha = 1;
  pen.translate(-1 + 8 * beat, -13 - 9 * beat);
  pen.rotate(-0.125 - beat * 0.045);
  // Rotate the wing tips around their creases. Shared vertices keep the
  // paper facets together during the single downstroke.
  const angle = beat * 1.08;
  const near = [15 + 108 * Math.cos(angle) + 69 * Math.sin(angle), 16 - 113 * Math.cos(angle)];
  const far = [7 - 52 * Math.sin(angle), 11 - 117 * Math.cos(angle)];
  const fold = (p, c) => {
    pen.beginPath();
    p.forEach(([x, y]) => pen.lineTo(x, y));
    const color = pen.createLinearGradient(...p[0], ...p[1]);
    color.addColorStop(0, c + "ff");
    color.addColorStop(0.72, c + "c9");
    color.addColorStop(1, c + "f4");
    pen.fillStyle = color;
    pen.fill();
    pen.strokeStyle = "#fff6dab8";
    pen.lineWidth = 0.68;
    pen.stroke();
  };
  fold([[-24, 11], far, [35, 5], [18, 29]], "#c46339");
  fold([far, [17, 11], [35, 5]], "#e99356");
  fold(
    [
      [24, 0],
      [134, -36],
      [48, 22],
      [13, 36],
    ],
    "#eb934f",
  );
  fold(
    [
      [134, -36],
      [26, 18],
      [13, 36],
    ],
    "#a94a2b",
  );
  fold(
    [
      [-20, 11],
      [-93, -60],
      [-79, -21],
      [-26, 26],
    ],
    "#bc5128",
  );
  fold(
    [
      [-93, -60],
      [-121, -36],
      [-87, -43],
    ],
    "#e89558",
  );
  fold(
    [
      [-91, -57],
      [-16, 22],
      [-39, 7],
    ],
    "#f6ae66",
  );
  fold(
    [
      [-46, 4],
      [-6, -8],
      [48, 22],
      [-3, 46],
    ],
    "#cf5a2b",
  );
  fold(
    [
      [-46, 4],
      [9, 15],
      [-3, 46],
    ],
    "#ed9654",
  );
  fold([[-27, 5], near, [37, 16], [7, 24]], "#ed8240");
  fold([near, [7, 24], [-5, 11]], "#f5a05e");
  fold(
    [
      [7, 24],
      [37, 16],
      [0, 46],
    ],
    "#ab4125",
  );
  pen.restore();
}

// Give each spot on the paper a wetting time. The grain stays fixed while
// water seeps out first and the denser pigment follows the same channels.
function makeInkDrop() {
  const noise = paperNoise(1138);
  const duration = 6.5;
  const radius = 136;
  const size = radius * 3;
  const plate = document.createElement("canvas");
  plate.width = plate.height = size;
  const pen = plate.getContext("2d");
  const image = pen.createImageData(size, size);
  const pixels = image.data;
  const distance = new Float32Array(size * size);
  const density = new Float32Array(size * size);
  const core = new Float32Array(size * size);
  for (let k = 0; k < distance.length; k++) {
    const x = ((k % size) - size / 2) / 1.5;
    const y = (Math.floor(k / size) - size / 2) / 1.5;
    const d = Math.hypot(x, y);
    if (d >= radius) continue;
    const fibre = noise(x / 3, y / 2) + 0.6 * noise(x, y);
    const grain = noise(x / 10, y / 8) + 0.45 * fibre;
    const flow = noise(x / 33, y / 29) + 0.55 * noise(x / 17, y / 16);
    const path = Math.hypot(x, y * 1.19) * (1 + 0.21 * flow + 0.15 * grain);
    distance[k] = path;
    const edge = Math.min(1, (radius - d) / 30);
    density[k] = Math.max(0, 1 - path / 124) ** 1.12 * (0.7 - 0.09 * flow + 0.13 * fibre) * edge;
    core[k] = Math.max(0, Math.min(1, (19 - d - grain * 4 - flow) / 9));
    const tone = 13 + 10 * grain + 5 * fibre;
    pixels[4 * k] = tone;
    pixels[4 * k + 1] = tone + 5;
    pixels[4 * k + 2] = tone + 5;
  }
  let previous = -1;
  function wet(seconds) {
    const time = clamp(seconds / duration);
    if (time === previous) return;
    previous = time;
    const front = 11 + 98 * (1 - (1 - time) ** 1.28);
    for (let k = 0; k < distance.length; k++) {
      if (!density[k]) continue;
      const d = distance[k];
      const water = smooth(d - 6, d + 5, front);
      const pigment = smooth(d - 2, d + 12, front * 0.75);
      const wash = density[k] * (0.4 * water + 0.6 * pigment);
      pixels[4 * k + 3] = 255 * (core[k] + (1 - core[k]) * wash);
    }
    pen.putImageData(image, 0, 0);
  }
  return { plate, duration, radius, wet };
}

// Render the letter on a single sheet. Each illustration enlarges past the
// viewport while a softer wash of the next painting spreads from its centre.
function inkCamera(surface) {
  const ctx = surface.getContext("2d");
  const drop = makeInkDrop();
  const sheet = makeWash();
  const dial = createPrint(0, sheet, true).image,
    fields = [];
  const field = (i) => (fields[i % 5] ??= createPrint(i % 5, sheet));
  const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 80));
  function warm() {
    const i = [0, 1, 2, 3, 4].find((i) => !fields[i]);
    if (i != null) {
      field(i);
      idle(warm);
    }
  }
  idle(warm);
  function bleed(unit, radius) {
    const r = 350 * unit;
    const mask = sheet.spread(radius);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, -r, -r, 2 * r, 2 * r);
    ctx.restore();
  }
  // The same details play on arrival and more softly between transitions.
  function arrival(n, progress, unit, opacity) {
    if (opacity <= 0 || n === 2 || progress <= 0 || progress >= 1) return;
    const pulse = Math.sin(Math.PI * progress) ** 2;
    ctx.save();
    ctx.scale(unit, unit);
    ctx.globalAlpha = 1;
    function glow(x, y, r, color) {
      const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
      fill.addColorStop(0, color);
      fill.addColorStop(1, color.slice(0, 7) + "00");
      ctx.fillStyle = fill;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    function glint(x, y, r) {
      ctx.save();
      ctx.translate(x, y);
      glow(0, 0, r * 2.6, "#ffb250b5");
      ctx.beginPath();
      ctx.moveTo(0, -r);
      for (let j = 0; j < 4; j++) {
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.rotate(Math.PI / 2);
      }
      ctx.fillStyle = "#fffbe3";
      ctx.fill();
      ctx.restore();
    }
    if (n === 1) {
      // A wake spreading from the bow, with a glint in the sun's reflection.
      for (let j = 0; j < 3; j++) {
        const u = clamp((progress - j * 0.12) / 0.76);
        const r = 3 + 58 * u;
        ctx.globalAlpha = Math.sin(Math.PI * u) * 0.9 * opacity;
        ctx.lineWidth = 1.3 - u * 0.6;
        for (const [offset, color] of [
          [1, "#8a5f35"],
          [0, "#fffaea"],
        ]) {
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.ellipse(12, 103 + offset, r, r * 0.21, 0, -Math.PI * 0.9, Math.PI * 1.1);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = pulse * opacity;
      glint(67, 79 + 14 * progress, 7);
    } else if (n === 3) {
      // A single shooting star, just above the moon.
      const x = 132 - 232 * progress,
        y = -161 + 122 * progress;
      ctx.globalAlpha = Math.sin(Math.PI * progress) * opacity;
      const stroke = ctx.createLinearGradient(x, y, x + 88, y - 46);
      stroke.addColorStop(0, "#fffbe1");
      stroke.addColorStop(1, "#ffdaa000");
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(x - 1, y - 1.1);
      ctx.lineTo(x + 88, y - 46);
      ctx.lineTo(x + 1, y + 1.1);
      ctx.fill();
      glint(x, y, 7);
    } else if (n === 4) {
      // The first snow catches the light at the windows.
      ctx.globalAlpha = pulse * opacity;
      for (const x of [32, 49, 81, 99]) glow(x, 54, 29, "#ffb13bcb");
      for (let j = 0; j < 38; j++) {
        const x = 170 * Math.sin(39 * j) + 13 * Math.sin(3 * progress + j);
        const y = ((j * 83) % 236) - 156 + progress * (53 + 17 * Math.cos(j));
        ctx.fillStyle = "#fffdf4";
        ctx.beginPath();
        ctx.arc(x, y, 0.8 + (j % 5) * 0.39, 0, 2 * Math.PI);
        ctx.fill();
      }
    } else {
      // Follow the fine brass arc back to the cover of the letter.
      const a = -1.15 + 1.83 * progress;
      ctx.globalAlpha = pulse * opacity;
      ctx.strokeStyle = "#ce7437";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 266, a - 0.21, a);
      ctx.stroke();
      glint(266 * Math.cos(a), 266 * Math.sin(a), 14);
    }
    ctx.restore();
  }
  function render(z, home, animate, seconds = 0, rest = 0, switched = false) {
    const w = innerWidth,
      h = innerHeight;
    const resolution = Math.min(devicePixelRatio, 2, Math.sqrt(3400000 / (w * h)));
    const pw = Math.round(w * resolution),
      ph = Math.round(h * resolution);
    if (surface.width !== pw || surface.height !== ph) {
      surface.width = pw;
      surface.height = ph;
    }
    ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const i = Math.floor(z),
      t = z - i;
    const bend = Math.sin(Math.PI * t) ** 2;
    const x = home.x + (w / 2 - home.x) * bend * 0.39;
    const y = home.y + (h / 2 - home.y) * bend * (home.stacked ? 0.055 : 0.18);
    const base = home.stacked ? Math.max(home.unit * 1.92, w / 630) : Math.max(w / 810, h / 610);
    ctx.translate(x, y);
    function paint(art, u, alpha) {
      if (alpha <= 0) return;
      const l = 350 * u,
        r = l;
      const left = Math.min(x, l),
        top = Math.min(y, r);
      const width = left + Math.min(w - x, r),
        height = top + Math.min(h - y, r);
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        art,
        (2 * (l - left)) / u,
        (2 * (r - top)) / u,
        (width * 2) / u,
        (height * 2) / u,
        -left,
        -top,
        width,
        height,
      );
    }
    const nearest = Math.round(z);
    const subject = nearest % 5;
    const period = [12, 9, 8.5, 13, 10][subject];
    // Only the opening starts on bare paper. Fast scrolling carries the
    // wash ahead, while reversing from the river keeps the cover in view.
    const opening = animate && nearest === 0 && !switched;
    const reveal = opening ? Math.max(clamp((seconds - 0.55) / 5.85), smooth(0, 0.18, t)) : 1;
    const elapsed = opening ? Math.max(0, seconds - 5.3) : seconds;
    const age = elapsed % period;
    const duration = [2.5, 2.6, 1.9, 1.75, 3.5][subject];
    const first = elapsed < period;
    // Start inside the visible part of the gesture. Only the following idle
    // repeats use the slower lead-in, independent of scroll speed and direction.
    const entering = first && switched;
    const progress = entering ? 0.14 + 0.86 * clamp(age / duration) : smooth(0.25, 0.25 + duration, age);
    const strength = animate ? (entering ? 1 : rest) : 0;
    const pulse = Math.sin(Math.PI * progress) ** 2;
    function scene(n, u, opacity) {
      if (opacity <= 0) return;
      const print = field(n);
      if (n % 5 === 0) paint(dial, u, opacity * smooth(0.68, 0.97, reveal));
      if (print.refresh) {
        const weight = n === nearest ? rest : 0;
        const beat = n === nearest ? pulse * strength * (first ? 0.52 : 0.26) : 0;
        if (n % 5 === 2) print.refresh(0, beat, 0);
        else print.refresh(weight > 0 ? seconds : 0, 0, weight);
      }
      paint(print.image, u, opacity);
    }
    function detail(unit) {
      if (!strength) return;
      arrival(subject, progress, unit, strength * (first ? 1 : 0.57));
      // A little light in the windows between snowfalls.
      if (subject === 4) {
        ctx.save();
        ctx.scale(unit, unit);
        ctx.globalAlpha = rest * (0.14 + 0.085 * Math.sin(seconds * 1.45));
        for (const x of [32, 49, 81, 99]) {
          const light = ctx.createRadialGradient(x, 54, 0, x, 54, 25);
          light.addColorStop(0, "#ffc355");
          light.addColorStop(1, "#ffc35500");
          ctx.fillStyle = light;
          ctx.fillRect(x - 25, 29, 50, 50);
        }
        ctx.restore();
      }
    }
    const start = i % 5 === 0;
    const end = (i + 1) % 5 === 0;
    const out = (start ? home.unit : base) * (start ? 17 : 4.5) ** t;
    const into = (end ? home.unit : base) * 4.5 ** (t - 1 + 0.135 * bend);
    function imprint(unit, opacity) {
      drop.wet(animate && subject === 0 ? seconds : drop.duration);
      const r = unit * drop.radius;
      ctx.globalAlpha = opacity;
      ctx.drawImage(drop.plate, -r, -r, 2 * r, 2 * r);
    }
    if (t > 0.18) {
      const alpha = smooth(0.18, 0.4, t);
      scene(i + 1, into, alpha);
      if (nearest === i + 1) detail(into);
      if (t < 0.82) {
        const front = (base * (12 + 490 * smooth(0.18, 0.83, t) ** 1.65)) / into;
        if (front < 415) bleed(into, front);
      }
    }
    ctx.globalCompositeOperation = "destination-over";
    const dry = animate ? smooth(1.4, 5.2, seconds) : 1;
    const inkStrength = (1 - smooth(0.29, 0.59, t)) * (1 - 0.75 * dry * (1 - smooth(0, 0.16, t)));
    if (start && reveal === 1 && inkStrength > 0) imprint(out, inkStrength);
    if (nearest === i) detail(out);
    if (reveal > 0) scene(i, out, 1 - smooth(0.38, 0.77, t));
    ctx.globalCompositeOperation = "source-over";
    if (reveal < 1) {
      if (reveal > 0) bleed(out, 8 + 340 * reveal * (0.72 + 0.28 * reveal));
      imprint(out, inkStrength);
    }
    // Direct links to the other chapters also open with a short wash.
    if (animate && !switched && !start && seconds < 1.65 && t < 0.18) {
      bleed(out, 14 + 410 * Math.max(smooth(0, 1.65, seconds), smooth(0, 0.18, t)));
    }
    if (end && t > 0.58) {
      imprint(into, smooth(0.58, 0.98, t));
    }
    ctx.globalAlpha = 1;
    // No continuous motion on the cover or between wingbeats.
    if (rest === 1 && progress === 1 && ((subject === 0 && seconds >= drop.duration) || subject === 2)) {
      return (period - age + 0.25) * 1000;
    }
    return 32;
  }
  return render;
}
