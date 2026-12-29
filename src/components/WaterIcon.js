import { useEffect, useRef } from "react";

// A small round window onto water: the drifting web of light that sunlight makes on
// the bottom. One quad and one shader, no three.js,
// since it sits on the home page. The full river is components/water.
const SIZE = 240; // px, twice the largest it is shown

const VERT = "attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0.0, 1.0); }";
const FRAG = `
  precision highp float;
  varying vec2 v;
  uniform float t;

  // The web of light: waves folded into each other a few times, bright where they
  // nearly cancel (after the well-known "tileable water caustic" by Dave Hoskins)
  float web(vec2 uv) {
    vec2 p = uv - 250.0, q = p;
    float c = 1.0, time = t * 0.45 + 23.0;
    for (int i = 0; i < 5; i++) {
      float s = time * (1.0 - 3.5 / float(i + 1));
      q = p + vec2(cos(s - q.x) + sin(s + q.y), sin(s - q.y) + cos(s + q.x));
      c += 1.0 / length(vec2(p.x / (sin(q.x + s) / 0.005), p.y / (cos(q.y + s) / 0.005)));
    }
    c = 1.17 - pow(c / 5.0, 1.4);
    return min(pow(abs(c), 7.0), 1.4);
  }

  void main() {
    vec2 p = v * 2.1 + vec2(-t * 0.1, 0.0); // the current carries it to the right
    // colours bend a little differently, which tints the edges of the light
    vec3 glow = vec3(web(p), web(p + 0.012), web(p + 0.024));
    vec3 bed = mix(vec3(0.03, 0.2, 0.26), vec3(0.09, 0.4, 0.47), 0.5 + 0.5 * v.y);
    vec3 col = bed * (0.75 + 0.5 * glow) + vec3(1.0, 0.97, 0.86) * glow * 0.8;
    col *= 1.0 - 0.22 * dot(v, v);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export default function WaterIcon() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE; canvas.height = SIZE;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return undefined; // the plain blue behind it stays
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const free = () => { canvas.remove(); gl.getExtension("WEBGL_lose_context")?.loseContext(); };
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { free(); return undefined; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "p"), time = gl.getUniformLocation(program, "t");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    ref.current.append(canvas);

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let raf = 0;
    const draw = (now) => {
      gl.uniform1f(time, 20 + Math.max(0, now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); free(); };
  }, []);

  return <span className="water-icon" ref={ref} aria-hidden="true" />;
}
