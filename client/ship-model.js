class ProceduralShipModel {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.shape = canvas.dataset.model || 'triangle';
    this.color = canvas.dataset.color || '#aeb8c7';
    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.pointerActive = false;
    canvas.addEventListener('pointermove', event => {
      const rect = canvas.getBoundingClientRect();
      this.targetYaw = ((event.clientX - rect.left) / rect.width - 0.5) * 0.8;
      this.targetPitch = ((event.clientY - rect.top) / rect.height - 0.5) * 0.45;
      this.pointerActive = true;
    });
    canvas.addEventListener('pointerleave', () => {
      this.targetYaw = 0;
      this.targetPitch = 0;
      this.pointerActive = false;
    });
    this.render();
  }

  polygon(points, fill = this.color, stroke = '#f4f6fa') {
    const context = this.context;
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let index = 1; index < points.length; index += 1) context.lineTo(points[index][0], points[index][1]);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = stroke;
    context.lineWidth = 1.2;
    context.stroke();
  }

  drawShip() {
    const context = this.context;
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const lean = this.yaw * 13;
    const tilt = this.pitch * 9;
    context.save();
    context.translate(centerX, centerY + tilt);
    context.rotate(this.yaw * 0.18);
    context.scale(1 - Math.abs(this.yaw) * 0.12, 1 - Math.abs(this.pitch) * 0.1);
    const flame = 7 + Math.sin(performance.now() / 95) * 4;
    this.polygon([[-8, 24], [0, 24 + flame], [8, 24]], this.color, '#eef3fa');
    if (this.shape === 'heavy') {
      this.polygon([[-12, -5], [-34, 5], [-43, 25], [-12, 18]], this.color);
      this.polygon([[12, -5], [34, 5], [43, 25], [12, 18]], this.color);
      this.polygon([[-22, -9], [-18, -28], [0, -35], [18, -28], [22, -9], [14, 23], [-14, 23]], this.color);
      this.polygon([[-12, -18], [0, -30], [12, -18], [8, 12], [-8, 12]], '#eef2f8', '#ffffff');
    } else if (this.shape === 'prism') {
      this.polygon([[-7, 17], [-31, 8], [-15, -13], [-5, -31], [5, -31], [15, -13], [31, 8], [7, 17]], this.color);
      this.polygon([[-5, -25], [0, -39], [5, -25], [8, 9], [-8, 9]], '#f1f4f8', '#ffffff');
      this.polygon([[-29, 8], [-13, 5], [-7, 16], [-23, 12]], this.color);
      this.polygon([[29, 8], [13, 5], [7, 16], [23, 12]], this.color);
    } else if (this.shape === 'rapier') {
      this.polygon([[-5, 28], [-11, -7], [-6, -29], [0, -43], [6, -29], [11, -7], [5, 28]], this.color);
      this.polygon([[-7, -2], [-37, 17], [-29, 22], [-4, 12]], this.color);
      this.polygon([[7, -2], [37, 17], [29, 22], [4, 12]], this.color);
      this.polygon([[-4, -26], [0, -39], [4, -26], [3, 10], [-3, 10]], '#f4f6fa', '#ffffff');
    } else if (this.shape === 'dart') {
      this.polygon([[-5, 22], [-39, 27], [-26, 3], [-11, -7], [-5, -30], [5, -30], [11, -7], [26, 3], [39, 27], [5, 22]], this.color);
      this.polygon([[-6, -21], [0, -40], [6, -21], [9, 15], [-9, 15]], '#e5eaf2', '#ffffff');
      this.polygon([[-26, 5], [-10, -1], [-7, 14], [-31, 22]], this.color);
      this.polygon([[26, 5], [10, -1], [7, 14], [31, 22]], this.color);
    } else {
      this.polygon([[-7, 22], [-31, 27], [-21, 2], [-8, -8], [-5, -27], [5, -27], [8, -8], [21, 2], [31, 27], [7, 22]], this.color);
      this.polygon([[-5, -21], [0, -39], [5, -21], [8, 13], [-8, 13]], '#e8edf5', '#ffffff');
      this.polygon([[-18, 5], [-7, 2], [-5, 16], [-24, 22]], this.color);
      this.polygon([[18, 5], [7, 2], [5, 16], [24, 22]], this.color);
    }
    context.fillStyle = '#ffffff';
    context.fillRect(-2, -15, 4, 9);
    context.fillStyle = 'rgba(230,238,250,.8)';
    context.fillRect(-1, -5, 2, 8);
    context.restore();
  }

  render() {
    if (!this.canvas.isConnected) return;
    const context = this.context;
    this.yaw += (this.targetYaw - this.yaw) * 0.08;
    this.pitch += (this.targetPitch - this.pitch) * 0.08;
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const glow = context.createRadialGradient(110, 66, 4, 110, 66, 55);
    glow.addColorStop(0, 'rgba(230,237,248,.18)');
    glow.addColorStop(1, 'rgba(230,237,248,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    context.save();
    context.translate(this.yaw * 8, Math.sin(performance.now() / 420) * 2);
    this.drawShip();
    context.restore();
    context.save();
    context.globalAlpha = 0.2;
    context.fillStyle = '#ffffff';
    for (let x = 2; x < this.canvas.width; x += 5) {
      for (let y = 2; y < this.canvas.height; y += 5) {
        if ((x + y) % 3 === 0) context.fillRect(x, y, 1, 1);
      }
    }
    context.restore();
    requestAnimationFrame(() => this.render());
  }
}

const shipModels = new WeakSet();
function mountShipModels() {
  document.querySelectorAll('canvas[data-ship-model]').forEach(canvas => {
    if (shipModels.has(canvas)) return;
    shipModels.add(canvas);
    new ProceduralShipModel(canvas);
  });
}
new MutationObserver(mountShipModels).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', mountShipModels);
