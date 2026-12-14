// WebGL 후처리: 픽셀 확대 + 글로우 + 색수차 + 비네트 + 플래시 + 흑백
const VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = p*0.5+0.5; uv.y = 1.0-uv.y; gl_Position = vec4(p,0.0,1.0); }`;
const FS = `precision mediump float;
varying vec2 uv;
uniform sampler2D uScene, uGlow;
uniform vec2 uGlowPx;
uniform float uFlash, uCA, uHurt, uGray, uTime, uGlowAmt, uVig;
void main(){
  vec2 c = uv - 0.5;
  float d = length(c);
  vec3 col;
  if (uCA > 0.0005) {
    vec2 o = c * uCA * (0.4 + d);
    col = vec3(texture2D(uScene, uv + o).r, texture2D(uScene, uv).g, texture2D(uScene, uv - o).b);
  } else col = texture2D(uScene, uv).rgb;
  // 글로우 (9탭 블러)
  vec3 g = vec3(0.0);
  vec2 s = uGlowPx * 1.6;
  g += texture2D(uGlow, uv).rgb * 0.25;
  g += texture2D(uGlow, uv + vec2(s.x, 0.0)).rgb * 0.125;
  g += texture2D(uGlow, uv - vec2(s.x, 0.0)).rgb * 0.125;
  g += texture2D(uGlow, uv + vec2(0.0, s.y)).rgb * 0.125;
  g += texture2D(uGlow, uv - vec2(0.0, s.y)).rgb * 0.125;
  g += texture2D(uGlow, uv + s).rgb * 0.0625;
  g += texture2D(uGlow, uv - s).rgb * 0.0625;
  g += texture2D(uGlow, uv + vec2(s.x, -s.y)).rgb * 0.0625;
  g += texture2D(uGlow, uv + vec2(-s.x, s.y)).rgb * 0.0625;
  vec3 g2 = texture2D(uGlow, uv + s*2.5).rgb + texture2D(uGlow, uv - s*2.5).rgb + texture2D(uGlow, uv + vec2(s.x,-s.y)*2.5).rgb + texture2D(uGlow, uv + vec2(-s.x,s.y)*2.5).rgb;
  col += (g * 1.1 + g2 * 0.12) * uGlowAmt;
  // 흑백 (리밋 브레이크, 죽음)
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(l) * vec3(0.92, 0.95, 1.08), uGray);
  // 비네트 + 피격 붉은 가장자리
  float v = smoothstep(0.35, 0.85, d);
  col *= 1.0 - v * uVig;
  col = mix(col, vec3(0.85, 0.05, 0.12), v * uHurt);
  col += uFlash;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Post {
  constructor(canvas) {
    this.c = canvas;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    this.gl = gl;
    if (!gl) { this.fallback = canvas.getContext('2d'); return; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    gl.useProgram(pr); this.pr = pr;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = (unit, filter) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    this.tScene = tex(0, gl.NEAREST); this.tGlow = tex(1, gl.LINEAR);
    this.u = {};
    for (const n of ['uScene', 'uGlow', 'uGlowPx', 'uFlash', 'uCA', 'uHurt', 'uGray', 'uTime', 'uGlowAmt', 'uVig']) this.u[n] = gl.getUniformLocation(pr, n);
    gl.uniform1i(this.u.uScene, 0); gl.uniform1i(this.u.uGlow, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }
  draw(scene, glow, fx) {
    const gl = this.gl;
    if (!gl) { const x = this.fallback; x.imageSmoothingEnabled = false; x.drawImage(scene, 0, 0, this.c.width, this.c.height); if (fx.flash > 0) { x.fillStyle = `rgba(255,255,255,${fx.flash})`; x.fillRect(0, 0, this.c.width, this.c.height); } return; }
    gl.viewport(0, 0, this.c.width, this.c.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tScene);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tGlow);
    if (glow) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glow);
    gl.uniform2f(this.u.uGlowPx, 1 / (glow ? glow.width : 1), 1 / (glow ? glow.height : 1));
    gl.uniform1f(this.u.uFlash, fx.flash); gl.uniform1f(this.u.uCA, fx.ca); gl.uniform1f(this.u.uHurt, fx.hurt);
    gl.uniform1f(this.u.uGray, fx.gray); gl.uniform1f(this.u.uTime, fx.time); gl.uniform1f(this.u.uGlowAmt, glow ? fx.glow : 0); gl.uniform1f(this.u.uVig, fx.vig);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
