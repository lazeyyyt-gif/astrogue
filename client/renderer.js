class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = canvas.width;
    this.height = canvas.height;
    this.starLayers = [];
    this.cameraX = 0;
    this.cameraY = 0;
    this.displayScaleX = 1;
    this.displayScaleY = 1;
    this.lastSnapshot = null;
    this.novaStarted = 0;
    this.novaActive = false;
  }

  seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  generateStars(seed, worldWidth, worldHeight) {
    this.starLayers = [];
    const random = this.seededRandom(seed);
    const layers = [
      { count: 260, parallax: 0.12, size: 0.7, alpha: 0.42 },
      { count: 180, parallax: 0.28, size: 1.2, alpha: 0.66 },
      { count: 105, parallax: 0.5, size: 1.9, alpha: 0.9 }
    ];
    layers.forEach((definition, index) => {
      const stars = [];
      for (let i = 0; i < definition.count; i++) {
        stars.push({
          x: random() * worldWidth,
          y: random() * worldHeight,
          size: definition.size * (0.55 + random()),
          alpha: definition.alpha * (0.45 + random() * 0.55),
          phase: random() * Math.PI * 2,
          speed: 0.45 + random() * 1.8,
          tint: random() > 0.86 ? (index === 2 ? '#8adfff' : '#9daeff') : '#e5f1ff'
        });
      }
      this.starLayers.push({ stars, parallax: definition.parallax });
    });
  }

  screenX(x) { return x - this.cameraX; }
  screenY(y) { return y - this.cameraY; }

  triggerNova() { this.novaStarted = performance.now() / 1000; this.novaActive = true; }

  drawBackground(time, wave = 1) {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, this.width, this.height);
    gradient.addColorStop(0, '#070d1a');
    gradient.addColorStop(0.52, '#060a14');
    gradient.addColorStop(1, '#090817');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);

    const hue = (wave * 37 + 205) % 360;
    const nebula = ctx.createRadialGradient(760, 360, 20, 760, 360, 540);
    nebula.addColorStop(0, 'hsla(' + hue + ', 62%, 58%, .14)');
    nebula.addColorStop(0.55, 'hsla(' + ((hue + 36) % 360) + ', 48%, 34%, .07)');
    nebula.addColorStop(1, 'rgba(5, 9, 18, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, this.width, this.height);

    this.starLayers.forEach(layer => {
      const offsetX = this.cameraX * layer.parallax;
      const offsetY = this.cameraY * layer.parallax;
      layer.stars.forEach(star => {
        const x = star.x - offsetX;
        const y = star.y - offsetY;
        if (x < -4 || x > this.width + 4 || y < -4 || y > this.height + 4) return;
        const alpha = star.alpha * (0.7 + 0.3 * Math.sin(time * star.speed + star.phase));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = star.tint;
        ctx.beginPath();
        ctx.arc(x, y, star.size, 0, Math.PI * 2);
        ctx.fill();
      });
    });
    ctx.globalAlpha = 1;

    this.drawGalaxy(time, hue);
    if (this.novaActive) this.drawNova(time);

    const gridOffsetX = -((this.cameraX * 0.18) % 120);
    const gridOffsetY = -((this.cameraY * 0.18) % 120);
    ctx.strokeStyle = 'rgba(93, 133, 190, .055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = gridOffsetX; x < this.width; x += 120) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = gridOffsetY; y < this.height; y += 120) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();
    this.drawSectorMarks();
  }

  drawGalaxy(time, hue) {
    const ctx = this.ctx;
    const centerX = this.width * 0.73 - this.cameraX * 0.035;
    const centerY = this.height * 0.28 - this.cameraY * 0.035;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(time * 0.018);
    ctx.globalCompositeOperation = 'screen';
    for (let arm = 0; arm < 3; arm++) {
      ctx.strokeStyle = 'hsla(' + ((hue + arm * 34) % 360) + ', 65%, 65%, .055)';
      ctx.lineWidth = 18 + arm * 7;
      ctx.beginPath();
      for (let i = 0; i <= 42; i++) {
        const progress = i / 42;
        const angle = progress * Math.PI * 2.8 + arm * Math.PI * 2 / 3;
        const radius = 18 + progress * Math.min(this.width, this.height) * 0.35;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius * 0.43;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  drawNova(time) {
    const elapsed = time - this.novaStarted;
    if (elapsed > 2.4) { this.novaActive = false; return; }
    const progress = elapsed / 2.4;
    const ctx = this.ctx;
    const x = this.width * 0.5;
    const y = this.height * 0.42;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - progress) * 0.7;
    const radius = 40 + progress * Math.max(this.width, this.height) * 0.8;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(225,240,255,.55)');
    gradient.addColorStop(0.16, 'rgba(154,198,255,.17)');
    gradient.addColorStop(1, 'rgba(115,150,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.strokeStyle = 'rgba(220,238,255,' + (1 - progress) + ')';
    ctx.lineWidth = 3 - progress * 2;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawSectorMarks() {
    const ctx = this.ctx;
    const margin = 30;
    ctx.strokeStyle = 'rgba(112, 183, 255, .16)';
    ctx.lineWidth = 1;
    const marks = [
      [margin, margin, 1, 1], [this.width - margin, margin, -1, 1],
      [margin, this.height - margin, 1, -1], [this.width - margin, this.height - margin, -1, -1]
    ];
    marks.forEach(([x, y, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(x, y + dy * 18);
      ctx.lineTo(x, y);
      ctx.lineTo(x + dx * 18, y);
      ctx.stroke();
    });
  }

  drawGlow(x, y, radius, color, alpha = 0.35) {
    const ctx = this.ctx;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, color.replace(')', ', ' + alpha + ')').replace('rgb', 'rgba'));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  drawShip(x, y, angle, size, color, isPlayer = false, shape = 'triangle') {
    const ctx = this.ctx;
    const shapes = {
      triangle: [[1, 0], [-0.68, -0.62], [-0.38, 0], [-0.68, 0.62]],
      dart: [[1, 0], [-0.82, -0.7], [-0.3, -0.18], [-0.95, 0], [-0.3, 0.18], [-0.82, 0.7]],
      micro: [[1, 0], [0.2, -0.35], [-0.15, -1], [-0.35, -0.35], [-1, -0.2], [-0.4, 0.12], [-0.6, 0.82], [0, 0.42], [0.6, 0.82], [0.4, 0.12], [1, -0.2]],
      hex: [[0.72, 0], [0.38, -0.66], [-0.38, -0.66], [-0.72, 0], [-0.38, 0.66], [0.38, 0.66]],
      fortress: [[0.3, -0.92], [0.76, -0.72], [1, -0.28], [0.86, 0.55], [0.38, 0.9], [-0.38, 0.9], [-0.86, 0.55], [-1, -0.28], [-0.76, -0.72], [-0.3, -0.92], [-0.12, -0.42], [0.12, -0.42]],
      sting: [[1, 0], [0.35, -0.18], [-0.12, -0.92], [-0.26, -0.2], [-0.86, -0.58], [-0.56, 0], [-0.86, 0.58], [-0.26, 0.2], [-0.12, 0.92], [0.35, 0.18]],
      heavy: [[0.35, -0.8], [0.85, -0.58], [0.95, -0.15], [0.72, 0.68], [0.2, 0.9], [-0.2, 0.9], [-0.72, 0.68], [-0.95, -0.15], [-0.85, -0.58], [-0.35, -0.8]],
      rapier: [[1, 0], [0.15, -0.24], [-0.78, -0.82], [-0.58, -0.12], [-0.7, 0], [-0.58, 0.12], [-0.78, 0.82], [0.15, 0.24]],
      prism: [[1, 0], [0, -0.82], [-0.85, 0], [0, 0.82]],
      grunge: [[1, 0], [0.28, -0.22], [0.15, -0.9], [-0.18, -0.42], [-0.82, -0.78], [-0.55, -0.12], [-1, 0.18], [-0.34, 0.3], [-0.2, 0.92], [0.22, 0.4], [0.78, 0.72], [0.58, 0.08]],
      hivemind: [[1, 0], [0.55, -0.34], [0.62, -0.88], [0.12, -0.58], [-0.18, -1], [-0.38, -0.48], [-0.94, -0.62], [-0.62, -0.12], [-1, 0.25], [-0.42, 0.38], [-0.18, 0.96], [0.22, 0.52], [0.82, 0.72], [0.58, 0.16]],
      eyeBoss: [[1, 0], [0.62, -0.2], [0.72, -0.72], [0.22, -0.58], [0, -1], [-0.22, -0.58], [-0.72, -0.72], [-0.62, -0.2], [-1, 0], [-0.62, 0.2], [-0.72, 0.72], [-0.22, 0.58], [0, 1], [0.22, 0.58], [0.72, 0.72], [0.62, 0.2]]
    };
    const points = shapes[shape] || shapes.triangle;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowBlur = isPlayer ? 20 : 10;
    ctx.shadowColor = color;
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(245,248,252,.9)';
    ctx.lineWidth = isPlayer ? 1.6 : 1;
    ctx.beginPath();
    points.forEach(([px, py], index) => {
      const vx = px * size;
      const vy = py * size * 0.78;
      if (index === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(5,8,12,.82)';
    ctx.beginPath();
    ctx.moveTo(size * 0.35, 0);
    ctx.lineTo(-size * 0.3, -size * 0.16);
    ctx.lineTo(-size * 0.42, 0);
    ctx.lineTo(-size * 0.3, size * 0.16);
    ctx.closePath();
    ctx.fill();
    if (isPlayer) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(-size * 0.62, -size * 0.06, size * 0.18, size * 0.12);
    }
    ctx.restore();
  }

  drawPrismShip(x, y, angle, size, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowBlur = 28;
    ctx.shadowColor = '#c18aff';
    ctx.fillStyle = color;
    ctx.strokeStyle = '#f2dfff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(size * 1.15, 0);
    ctx.lineTo(0, -size * 0.72);
    ctx.lineTo(-size * 0.82, 0);
    ctx.lineTo(0, size * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.moveTo(size * 1.15, 0);
    ctx.lineTo(0, -size * 0.72);
    ctx.lineTo(size * 0.08, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(104,38,170,.65)';
    ctx.beginPath();
    ctx.moveTo(size * 1.15, 0);
    ctx.lineTo(0, size * 0.72);
    ctx.lineTo(size * 0.08, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawPrismChainBeam(snapshot, time) {
    const beam = snapshot.player && snapshot.player.prismChainBeam;
    if (!beam || !beam.segments) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    beam.segments.forEach((segment, index) => {
      const x1 = this.screenX(segment.x1);
      const y1 = this.screenY(segment.y1);
      const x2 = this.screenX(segment.x2);
      const y2 = this.screenY(segment.y2);
      const width = 13 + Math.min(20, segment.bounce * 2);
      const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
      gradient.addColorStop(0, '#75ffe1');
      gradient.addColorStop(0.5, '#a2f5ff');
      gradient.addColorStop(1, '#c18aff');
      ctx.strokeStyle = gradient;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = width * 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      this.drawGlow(x2, y2, 20 + segment.bounce * 2, 'rgb(117,255,225)', 0.3);
    });
    ctx.restore();
  }

  drawPrismSurgeBeam(snapshot, time) {
    const beam = snapshot.player && snapshot.player.prismSurgeBeam;
    if (!beam) return;
    const player = snapshot.player;
    const ctx = this.ctx;
    const x = this.screenX(player.x);
    const y = this.screenY(player.y);
    const endX = x + Math.cos(beam.angle) * beam.length;
    const endY = y + Math.sin(beam.angle) * beam.length;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gradient = ctx.createLinearGradient(x, y, endX, endY);
    gradient.addColorStop(0, '#9d83ff');
    gradient.addColorStop(0.45, '#a8d7ff');
    gradient.addColorStop(1, '#f2d5ff');
    ctx.strokeStyle = gradient;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = beam.radius * 3.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = beam.radius;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2;
    ctx.stroke();
    this.drawGlow(x + Math.cos(beam.angle) * 90, y + Math.sin(beam.angle) * 90, 34, 'rgb(168,215,255)', 0.25);
    ctx.restore();
  }

  drawPrismBeam(snapshot, time) {
    const beam = snapshot.player && snapshot.player.prismBeam;
    if (!beam) return;
    const player = snapshot.player;
    const ctx = this.ctx;
    const x = this.screenX(player.x);
    const y = this.screenY(player.y);
    const endX = this.screenX(beam.x);
    const endY = this.screenY(beam.y);
    const length = Math.hypot(endX - x, endY - y);
    const angle = beam.angle;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (beam.phase === 'focus') {
      const colors = ['#ff4f91', '#ffbd58', '#efff79', '#62f5c2', '#62c9ff', '#bd83ff'];
      const perpendicularX = -Math.sin(angle);
      const perpendicularY = Math.cos(angle);
      for (let i = 0; i < colors.length; i++) {
        const offset = (i - 2.5) * (5 + Math.sin(time * 16 + i) * 2);
        ctx.strokeStyle = colors[i];
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x + perpendicularX * offset, y + perpendicularY * offset);
        ctx.lineTo(endX + perpendicularX * offset * 0.2, endY + perpendicularY * offset * 0.2);
        ctx.stroke();
      }
      this.drawGlow(endX, endY, 42, 'rgb(193,138,255)', 0.38);
    } else {
      const width = beam.radius || 30;
      const gradient = ctx.createLinearGradient(x, y, endX, endY);
      gradient.addColorStop(0, '#ff70d8');
      gradient.addColorStop(0.2, '#fff18a');
      gradient.addColorStop(0.42, '#75ffe1');
      gradient.addColorStop(0.66, '#79aaff');
      gradient.addColorStop(1, '#e6a2ff');
      ctx.strokeStyle = gradient;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = width * 2.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.strokeStyle = '#fffaff';
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = Math.max(5, width * 0.28);
      ctx.stroke();
      this.drawGlow((x + endX) / 2, (y + endY) / 2, 70, 'rgb(193,138,255)', 0.2);
      const sparks = ['#ff70d8', '#fff18a', '#75ffe1', '#79aaff', '#e6a2ff'];
      for (let i = 0; i < 12; i++) {
        const progress = (i / 12 + time * 0.22) % 1;
        const wave = Math.sin(time * 9 + i * 2.1) * width * 0.7;
        const sx = x + (endX - x) * progress - Math.sin(angle) * wave;
        const sy = y + (endY - y) * progress + Math.cos(angle) * wave;
        ctx.globalAlpha = 0.45 + 0.45 * Math.sin(time * 12 + i);
        ctx.fillStyle = sparks[i % sparks.length];
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawMeleeArc(snapshot) {
    const player = snapshot.player;
    if (!player || !player.meleeActive) return;
    const ctx = this.ctx;
    const x = this.screenX(player.x);
    const y = this.screenY(player.y);
    const start = player.meleeStartAngle ?? player.meleeAngle;
    const end = player.meleeAngle;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,202,112,.13)';
    ctx.strokeStyle = '#ffdc9a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, player.meleeRange || 64, start, end, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawAcidPuddles(snapshot, time) {
    const ctx = this.ctx;
    (snapshot.acidPuddles || []).forEach(puddle => {
      const x = this.screenX(puddle.x);
      const y = this.screenY(puddle.y);
      const pulse = 0.88 + Math.sin(time * 4 + x * 0.01) * 0.08;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const waiting = (puddle.delay || 0) > 0;
      ctx.fillStyle = waiting ? 'rgba(177,231,93,.035)' : puddle.mini ? 'rgba(177,231,93,.13)' : 'rgba(125,220,75,.18)';
      ctx.strokeStyle = waiting ? 'rgba(206,255,124,.2)' : puddle.mini ? 'rgba(206,255,124,.48)' : 'rgba(157,255,99,.62)';
      ctx.lineWidth = 2;
      if (waiting) ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.ellipse(x, y, puddle.radius * pulse, puddle.radius * 0.64 * pulse, Math.sin(time) * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < (waiting ? 0 : 5); i++) {
        const angle = time * 0.6 + i * Math.PI * 0.4;
        const bubbleX = x + Math.cos(angle) * puddle.radius * 0.55;
        const bubbleY = y + Math.sin(angle) * puddle.radius * 0.35;
        ctx.globalAlpha = 0.3 + Math.sin(time * 3 + i) * 0.12;
        ctx.beginPath();
        ctx.arc(bubbleX, bubbleY, 2 + (i % 3), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  drawPlayer(snapshot, time) {
    const player = snapshot.player;
    if (!player) return;
    const x = this.screenX(player.x);
    const y = this.screenY(player.y);
    const ctx = this.ctx;
    const skills = Object.fromEntries((player.skills || []).map(skill => [skill.id, skill.count]));
    if ((skills.multishot || 0) > 0 && player.className !== 'Rapier') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(player.angle);
      ctx.fillStyle = '#9bd7ff';
      for (let i = 0; i < Math.min(3, skills.multishot); i++) {
        ctx.fillRect(-5, -12 - i * 5, 14, 3);
        ctx.fillRect(-5, 9 + i * 5, 14, 3);
      }
      ctx.restore();
    }
    if ((skills.rocket || 0) > 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(player.angle);
      ctx.fillStyle = '#ffad72';
      ctx.strokeStyle = 'rgba(255,226,194,.8)';
      for (const side of [-1, 1]) {
        ctx.fillRect(-13, side * 13 - 3, 17, 6);
        ctx.strokeRect(-13, side * 13 - 3, 17, 6);
      }
      ctx.restore();
    }
    if ((skills.shield || 0) > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(109,224,173,.38)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < Math.min(5, skills.shield); i++) {
        const angle = time * 0.7 + (i / Math.min(5, skills.shield)) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * 31, y + Math.sin(angle) * 31, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (player.bladeCount > 0) {
      for (let i = 0; i < player.bladeCount; i++) {
        const angle = player.bladeAngle + (i / player.bladeCount) * Math.PI * 2;
        const bx = x + Math.cos(angle) * 72;
        const by = y + Math.sin(angle) * 72;
        this.drawShip(bx, by, angle + Math.PI / 2, 14, '#dce1e9', false, 'grunge');
      }
    }

    if (player.dashing) {
      for (let i = 1; i <= 3; i++) {
        ctx.globalAlpha = 0.17 / i;
        this.drawShip(x - Math.cos(player.angle) * i * 15, y - Math.sin(player.angle) * i * 15, player.angle, 18, player.classColor, true, player.classShape);
      }
      ctx.globalAlpha = 1;
    }

    const color = player.invuln ? (player.hurt ? '#ff7789' : '#f5fbff') : player.classColor;
    this.drawGlow(x, y, 42, 'rgb(91,177,255)', 0.2);
    if (player.classShape === 'prism') {
      const spectrum = ['#ff70d8', '#fff18a', '#75ffe1', '#79aaff', '#c18aff'];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < spectrum.length; i++) {
        ctx.strokeStyle = spectrum[i];
        ctx.globalAlpha = 0.48;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(x, y, 30 + i * 3, 13 + i * 2, time * (i % 2 ? -0.5 : 0.5) + i, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      this.drawPrismShip(x, y, player.angle, player.dashing ? 21 : 18, color);
    }
    else this.drawShip(x, y, player.angle, player.dashing ? 21 : 18, color, true, player.classShape);

    if (player.shield > 0) {
      ctx.strokeStyle = 'rgba(109,224,173,.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 27 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (player.shootOn && player.className !== 'Rapier') {
      ctx.strokeStyle = 'rgba(255,212,121,.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(player.angle) * 20, y + Math.sin(player.angle) * 20);
      ctx.lineTo(x + Math.cos(player.angle) * 34, y + Math.sin(player.angle) * 34);
      ctx.stroke();
    }
  }

  drawEnemies(snapshot, time) {
    const ctx = this.ctx;
    (snapshot.enemies || []).forEach(enemy => {
      const x = this.screenX(enemy.x);
      const y = this.screenY(enemy.y);
      if (x < -100 || x > this.width + 100 || y < -100 || y > this.height + 100) return;

      if ((enemy.meltIntensity || 0) > 0) {
        const intensity = Math.max(0, Math.min(1, enemy.meltIntensity));
        const colors = ['#ff6aa8', '#ffc86b', '#f7ff8a', '#70f5d0', '#78caff', '#c38cff'];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = intensity * 0.75;
        ctx.lineWidth = 2 + intensity * 3;
        for (let i = 0; i < colors.length; i++) {
          ctx.strokeStyle = colors[i];
          ctx.beginPath();
          ctx.arc(x, y, enemy.radius * (1.25 + i * 0.055), (i / colors.length) * Math.PI * 2, ((i + 0.78) / colors.length) * Math.PI * 2);
          ctx.stroke();
        }
        this.drawGlow(x, y, enemy.radius * 2.2, 'rgb(193,138,255)', intensity * 0.22);
        ctx.restore();
      }

      if (enemy.type === 'yellow' && enemy.state === 'aim') {
        const angle = Math.atan2(enemy.aimDirY, enemy.aimDirX);
        ctx.save();
        ctx.setLineDash([12, 9]);
        ctx.strokeStyle = 'rgba(255,212,121,.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle) * 1050, y + Math.sin(angle) * 1050);
        ctx.stroke();
        ctx.restore();
      }

      if (enemy.type === 'eyeBoss') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 0.12);
        ctx.shadowBlur = 34;
        ctx.shadowColor = '#d7e5ff';
        ctx.fillStyle = '#8796aa';
        ctx.strokeStyle = '#f2f5fa';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8;
          const radius = enemy.radius * (i % 2 === 0 ? 1 : 0.68);
          const px = Math.cos(angle) * radius;
          const py = Math.sin(angle) * radius;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#111722';
        ctx.strokeStyle = '#e5eaf2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(enemy.radius * 0.56, 0);
        ctx.lineTo(0, -enemy.radius * 0.42);
        ctx.lineTo(-enemy.radius * 0.5, 0);
        ctx.lineTo(0, enemy.radius * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4 + time * 0.18;
          ctx.strokeStyle = 'rgba(245,248,252,.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * enemy.radius * 0.7, Math.sin(angle) * enemy.radius * 0.7);
          ctx.lineTo(Math.cos(angle) * enemy.radius * 1.22, Math.sin(angle) * enemy.radius * 1.22);
          ctx.stroke();
        }
        ctx.restore();
      } else if (enemy.type === 'hivemind') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 0.08);
        ctx.shadowBlur = 28;
        ctx.shadowColor = '#f18aaa';
        ctx.fillStyle = '#54213f';
        ctx.strokeStyle = '#f1b1c6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 14; i++) {
          const angle = i / 14 * Math.PI * 2;
          const radius = enemy.radius * (i % 2 ? 0.72 : 1.08);
          const px = Math.cos(angle) * radius;
          const py = Math.sin(angle) * radius;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#f5dce7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-enemy.radius * 0.48, -enemy.radius * 0.3);
        ctx.lineTo(0, -enemy.radius * 0.56);
        ctx.lineTo(enemy.radius * 0.48, -enemy.radius * 0.3);
        ctx.lineTo(enemy.radius * 0.34, enemy.radius * 0.42);
        ctx.lineTo(0, enemy.radius * 0.58);
        ctx.lineTo(-enemy.radius * 0.34, enemy.radius * 0.42);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      } else if (enemy.type === 'hiveExploder') {
        this.drawShip(x, y, enemy.angle || 0, enemy.radius * 1.25, enemy.color, false, enemy.shape || 'grunge');
      } else if (enemy.type === 'hiveRanged') {
        this.drawShip(x, y, enemy.angle || 0, enemy.radius * 1.3, enemy.color, false, enemy.shape || 'prism');
      } else if (enemy.type === 'hiveFighter') {
        this.drawShip(x, y, enemy.angle || 0, enemy.radius * 1.35, enemy.color, false, enemy.shape || 'sting');
      } else if (enemy.type === 'tank') {
        this.drawShip(x, y, enemy.angle || 0, enemy.radius * 1.15, enemy.color, false, enemy.shape || 'fortress');
      } else {
        this.drawShip(x, y, enemy.angle || 0, enemy.radius * (enemy.type === 'mini' ? 1.05 : 1.15), enemy.color, false, enemy.shape || (enemy.type === 'mini' ? 'micro' : 'triangle'));
      }

      const ratio = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
      if (ratio < 1 || enemy.type === 'tank' || enemy.type === 'hivemind' || enemy.type === 'eyeBoss') {
        const width = enemy.type === 'hivemind' ? 210 : Math.max(24, enemy.radius * 2);
        const top = y - enemy.radius - (enemy.type === 'hivemind' ? 18 : 11);
        ctx.fillStyle = 'rgba(3,7,14,.8)';
        ctx.fillRect(x - width / 2, top, width, 4);
        ctx.fillStyle = enemy.type === 'hivemind' ? '#f078a7' : enemy.type === 'tank' ? '#ba8bff' : '#ff7183';
        ctx.fillRect(x - width / 2, top, width * ratio, enemy.type === 'hivemind' ? 7 : 4);
        if (enemy.type === 'hivemind') {
          ctx.fillStyle = '#ffd8e4';
          ctx.font = '10px "JetBrainsMono Nerd Font", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(enemy.phase === 2 ? 'HIVEMIND // PHASE II' : 'HIVEMIND', x, top - 7);
        }
      }
    });
  }

  drawProjectiles(snapshot) {
    const ctx = this.ctx;
    (snapshot.projectiles || []).forEach(projectile => {
      const x = this.screenX(projectile.x);
      const y = this.screenY(projectile.y);
      const playerShot = projectile.side === 'player';
      if (projectile.kind === 'eyeOrb') {
        this.drawGlow(x, y, 24, 'rgb(168,207,255)', 0.34);
        ctx.fillStyle = '#e2efff';
        ctx.strokeStyle = '#789ac4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, projectile.radius || 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (projectile.kind === 'egg' || projectile.kind === 'miniEgg') {
        const mini = projectile.kind === 'miniEgg';
        this.drawGlow(x, y, mini ? 15 : 25, 'rgb(155,226,86)', 0.28);
        ctx.fillStyle = mini ? '#c8ef75' : '#93c94d';
        ctx.strokeStyle = '#eaffb5';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, mini ? 5 : 8, mini ? 7 : 11, projectile.angle || 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (projectile.kind === 'rocket') {
        this.drawGlow(x, y, 22, 'rgb(255,145,78)', 0.24);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(projectile.angle || 0);
        ctx.fillStyle = '#dce1e9';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(2, -4);
        ctx.lineTo(-9, -3);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-9, 3);
        ctx.lineTo(2, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7d8796';
        ctx.beginPath();
        ctx.moveTo(-5, -3);
        ctx.lineTo(-12, -7);
        ctx.lineTo(-10, -1);
        ctx.moveTo(-5, 3);
        ctx.lineTo(-12, 7);
        ctx.lineTo(-10, 1);
        ctx.fill();
        ctx.restore();
      } else {
        const color = projectile.kind === 'ball' ? '#6de0ad' : playerShot ? '#8dcaff' : '#ff7888';
        this.drawGlow(x, y, projectile.radius * 4, playerShot ? 'rgb(112,183,255)' : 'rgb(255,107,123)', 0.2);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, projectile.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  drawOrbs(snapshot, time) {
    const ctx = this.ctx;
    (snapshot.orbs || []).forEach(orb => {
      const x = this.screenX(orb.x);
      const y = this.screenY(orb.y);
      const pulse = 1 + Math.sin(time * 5 + orb.id) * 0.16;
      this.drawGlow(x, y, 20, 'rgb(94,176,255)', 0.24);
      ctx.fillStyle = '#a8ddff';
      ctx.beginPath();
      ctx.arc(x, y, 4.5 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(154,215,255,.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  drawChests(snapshot, time) {
    const ctx = this.ctx;
    (snapshot.chests || []).forEach(chest => {
      const x = this.screenX(chest.x);
      const y = this.screenY(chest.y);
      const pulse = 0.7 + Math.sin(time * 3) * 0.12;
      this.drawGlow(x, y, 40, 'rgb(255,202,99)', pulse * 0.18);
      ctx.fillStyle = '#9b652b';
      ctx.fillRect(x - 18, y - 13, 36, 26);
      ctx.strokeStyle = '#ffd479';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 18, y - 13, 36, 26);
      ctx.fillStyle = '#ffdf9a';
      ctx.fillRect(x - 3, y - 13, 6, 26);
      ctx.fillRect(x - 18, y - 3, 36, 6);
    });
  }

  drawEffects(snapshot) {
    const ctx = this.ctx;
    (snapshot.fx || []).forEach(effect => {
      const x = this.screenX(effect.x);
      const y = this.screenY(effect.y);
      const progress = Math.max(0, Math.min(1, effect.progress));
      const alpha = 1 - progress;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (effect.kind === 'explosion') {
        const radius = effect.radius * (0.35 + progress * 0.75);
        this.drawGlow(x, y, radius, 'rgb(255,159,107)', alpha * 0.16);
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = 2.5 * alpha + 0.5;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (effect.kind === 'hit') {
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, effect.radius * (0.65 + progress * 0.8), 0, Math.PI * 2);
        ctx.stroke();
      } else if (effect.kind === 'prismFocus') {
        const spectrum = ['#ff70d8', '#fff18a', '#75ffe1', '#79aaff', '#c18aff'];
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < spectrum.length; i++) {
          ctx.strokeStyle = spectrum[i];
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, effect.radius * (0.25 + progress * 0.9) + i * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (effect.kind === 'levelup') {
        ctx.strokeStyle = '#83c9ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, effect.radius * (0.25 + progress), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffe09a';
        ctx.beginPath();
        ctx.arc(x, y, effect.radius * (0.15 + progress * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  drawCrosshair(snapshot) {
    if (!snapshot.player) return;
    const ctx = this.ctx;
    const x = this.screenX(snapshot.player.x + Math.cos(snapshot.player.angle) * 180);
    const y = this.screenY(snapshot.player.y + Math.sin(snapshot.player.angle) * 180);
    ctx.strokeStyle = 'rgba(171,210,255,.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.moveTo(x - 13, y);
    ctx.lineTo(x - 5, y);
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + 13, y);
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x, y - 5);
    ctx.moveTo(x, y + 5);
    ctx.lineTo(x, y + 13);
    ctx.stroke();
  }

  render(snapshot, time) {
    if (snapshot.cameraX !== undefined) {
      this.cameraX = snapshot.cameraX || 0;
      this.cameraY = snapshot.cameraY || 0;
    }
    this.drawBackground(time, snapshot.wave || 1);
    this.drawEffects(snapshot);
    this.drawAcidPuddles(snapshot, time);
    this.drawChests(snapshot, time);
    this.drawOrbs(snapshot, time);
    this.drawEnemies(snapshot, time);
    this.drawProjectiles(snapshot);
    this.drawPrismBeam(snapshot, time);
    this.drawPrismChainBeam(snapshot, time);
    this.drawPrismSurgeBeam(snapshot, time);
    this.drawMeleeArc(snapshot);
    this.drawPlayer(snapshot, time);
    this.drawCrosshair(snapshot);
  }
}