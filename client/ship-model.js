class ProceduralShipModel {
  constructor(canvas) {
    this.canvas = canvas;
    this.yaw = 0.55;
    this.pitch = 0.18;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.vertices = this.buildMesh(canvas.dataset.model || 'triangle');
    this.gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: true });
    if (!this.gl) {
      this.renderFallback();
      return;
    }
    this.program = this.createProgram();
    if (!this.program) {
      this.gl = null;
      this.renderFallback();
      return;
    }
    this.buffer = this.gl.createBuffer();
    this.locations = {
      position: this.gl.getAttribLocation(this.program, 'aPosition'),
      color: this.gl.getAttribLocation(this.program, 'aColor'),
      yaw: this.gl.getUniformLocation(this.program, 'uYaw'),
      pitch: this.gl.getUniformLocation(this.program, 'uPitch'),
      resolution: this.gl.getUniformLocation(this.program, 'uResolution')
    };
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(this.vertices), this.gl.STATIC_DRAW);
    this.canvas.addEventListener('pointermove', event => {
      const rect = this.canvas.getBoundingClientRect();
      this.targetYaw = ((event.clientX - rect.left) / rect.width - 0.5) * 1.8;
      this.targetPitch = ((event.clientY - rect.top) / rect.height - 0.5) * 0.85;
    });
    this.canvas.addEventListener('pointerleave', () => { this.targetYaw = 0.55; this.targetPitch = 0.18; });
    this.render();
  }

  shader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    return shader;
  }

  createProgram() {
    const gl = this.gl;
    const vertex = this.shader(gl.VERTEX_SHADER, 'attribute vec3 aPosition; attribute vec3 aColor; uniform float uYaw; uniform float uPitch; uniform vec2 uResolution; varying vec3 vColor; varying vec2 vScreen; void main(){ float cy=cos(uYaw); float sy=sin(uYaw); float cp=cos(uPitch); float sp=sin(uPitch); vec3 p=vec3(aPosition.x*cy-aPosition.z*sy,aPosition.y,aPosition.x*sy+aPosition.z*cy); p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp); float z=p.z+3.1; gl_Position=vec4(p.x*1.35,p.y*1.35,z*0.52,z); gl_PointSize=2.0; vColor=aColor; vScreen=gl_Position.xy/gl_Position.w*uResolution*0.5+uResolution*0.5; }');
    const fragment = this.shader(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec3 vColor; varying vec2 vScreen; void main(){ float bayer[16]; bayer[0]=0.0;bayer[1]=8.0;bayer[2]=2.0;bayer[3]=10.0;bayer[4]=12.0;bayer[5]=4.0;bayer[6]=14.0;bayer[7]=6.0;bayer[8]=3.0;bayer[9]=11.0;bayer[10]=1.0;bayer[11]=9.0;bayer[12]=15.0;bayer[13]=7.0;bayer[14]=13.0;bayer[15]=5.0; vec2 cell=mod(floor(vScreen),4.0); float index=cell.y*4.0+cell.x; float threshold=(bayer[int(index)]+0.5)/16.0; float light=dot(vColor,vec3(0.333)); float quantized=floor(light*5.0+threshold)/5.0; gl_FragColor=vec4(vec3(quantized),1.0); }');
    if (!vertex || !fragment) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
  }

  buildMesh(shape) {
    const vertices = [];
    const faces = [
      [[0,0,1.1],[-0.42,0,-0.55],[0,0.2,-0.55],0.92],
      [[0,0,1.1],[0,0.2,-0.55],[0.42,0,-0.55],0.8],
      [[-0.42,0,-0.55],[-0.95,0,-0.9],[0,0,-0.72],0.58],
      [[0.42,0,-0.55],[0,0,-0.72],[0.95,0,-0.9],0.68],
      [[-0.42,0,-0.55],[0,0,-0.72],[0,0.2,-0.55],0.76],
      [[0.42,0,-0.55],[0,0.2,-0.55],[0,0,-0.72],0.64]
    ];
    if (shape === 'heavy') {
      faces.push([[-0.95,0,-0.9],[-0.72,0.22,-0.98],[0,0.3,-0.9],0.72],[[0.95,0,-0.9],[0,-0.9,-0.9],[0.72,0.22,-0.98],0.5]);
    }
    if (shape === 'prism') {
      faces.push([[0,0.2,-0.55],[0,0.82,-0.2],[0,0,1.1],0.95],[[0,0,-0.72],[0,-0.7,-0.3],[0,0.2,-0.55],0.48]);
    }
    if (shape === 'rapier') {
      faces.push([[0,0.08,-1.2],[0.08,0,-0.3],[0,0,1.35],0.88]);
    }
    if (shape === 'dart') {
      faces.push([[-0.72,0,-0.4],[-0.35,0.35,-0.7],[0,0,-1.15],0.82],[[0.72,0,-0.4],[0,0,-1.15],[0.35,0.35,-0.7],0.72]);
    }
    for (const [a,b,c,shade] of faces) {
      for (const point of [a,b,c]) vertices.push(...point, shade, shade, shade);
    }
    return vertices;
  }

  renderFallback() {
    if (!this.canvas.isConnected) return;
    const context = this.canvas.getContext('2d');
    if (!context) return;
    this.yaw += (this.targetYaw - this.yaw) * 0.07;
    this.pitch += (this.targetPitch - this.pitch) * 0.07;
    const faces = [];
    for (let i = 0; i < this.vertices.length; i += 18) {
      const points = [];
      let depth = 0;
      for (let j = 0; j < 18; j += 6) {
        const x = this.vertices[i + j];
        const y = this.vertices[i + j + 1];
        const z = this.vertices[i + j + 2];
        const shade = this.vertices[i + j + 3];
        const cy = Math.cos(this.yaw);
        const sy = Math.sin(this.yaw);
        const cp = Math.cos(this.pitch);
        const sp = Math.sin(this.pitch);
        const rotatedX = x * cy - z * sy;
        const rotatedZ = x * sy + z * cy;
        const rotatedY = y * cp - rotatedZ * sp;
        const finalZ = y * sp + rotatedZ * cp + 3.1;
        depth += finalZ;
        const scale = 48 / Math.max(0.7, finalZ);
        points.push({ x: this.canvas.width / 2 + rotatedX * 48 * 1.35 / Math.max(0.7, finalZ), y: this.canvas.height / 2 - rotatedY * 48 * 1.35 / Math.max(0.7, finalZ), shade });
      }
      faces.push({ points, depth: depth / 3 });
    }
    faces.sort((a, b) => b.depth - a.depth);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const face of faces) {
      const shade = Math.round(64 + face.points[0].shade * 168);
      context.beginPath();
      context.moveTo(face.points[0].x, face.points[0].y);
      context.lineTo(face.points[1].x, face.points[1].y);
      context.lineTo(face.points[2].x, face.points[2].y);
      context.closePath();
      context.fillStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')';
      context.strokeStyle = 'rgba(245,248,255,.62)';
      context.lineWidth = 0.8;
      context.fill();
      context.stroke();
      context.save();
      context.clip();
      context.fillStyle = 'rgba(10,12,16,.22)';
      for (let x = 0; x < this.canvas.width; x += 4) {
        for (let y = 0; y < this.canvas.height; y += 4) {
          if (((x / 4) + (y / 4)) % 2 === 0) context.fillRect(x, y, 1, 1);
        }
      }
      context.restore();
    }
    requestAnimationFrame(() => this.renderFallback());
  }

  render() {
    const gl = this.gl;
    if (!gl || !this.program || !this.canvas.isConnected) return;
    this.yaw += (this.targetYaw - this.yaw) * 0.07;
    this.pitch += (this.targetPitch - this.pitch) * 0.07;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const stride = 6 * 4;
    gl.enableVertexAttribArray(this.locations.position);
    gl.vertexAttribPointer(this.locations.position, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.locations.color);
    gl.vertexAttribPointer(this.locations.color, 3, gl.FLOAT, false, stride, 12);
    gl.uniform1f(this.locations.yaw, this.yaw);
    gl.uniform1f(this.locations.pitch, this.pitch);
    gl.uniform2f(this.locations.resolution, this.canvas.width, this.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, this.vertices.length / 6);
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
