"use strict";
const $ = (id) => document.getElementById(id),
  T = THREE,
  V = T.Vector3,
  rad = Math.PI / 180,
  esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;"),
  icon = (n) => '<b data-lucide="' + n + '"></b>',
  icons = () => lucide.createIcons(),
  fmt = (x) => +x.toFixed(5),
  uid = () => Math.random().toString(36).slice(2),
  clone = structuredClone;
const stock = [
  "2x4",
  "2x6",
  "2x8",
  "2x10",
  "2x12",
  "4x4",
  "6x6",
  "2x2",
  "1x2",
  "1x3",
  "1x4",
  "1x6",
  "1x8",
  "1x10",
  "1x12",
].map((n) => {
  let [t, w] = n.split("x").map(Number);
  return {
    name: n.replace("x", " × "),
    t: t === 1 ? 0.75 : t - 0.5,
    w: w - (w > 6 ? 0.75 : 0.5),
    l: 96,
  };
});
for (let type of ["Plywood", "MDF", "OSB", "Hardboard"])
  for (let t of type === "Hardboard" ? [0.125, 0.25] : [0.75, 0.5, 0.25])
    stock.push({ name: type, t, w: 48, l: 96, sheet: true });
const colors = {
  Pine: "#e5b77e",
  Oak: "#ca955f",
  Walnut: "#88553c",
  Maple: "#f3d6a6",
  Cedar: "#cf8556",
  Birch: "#eec693",
  MDF: "#bf996d",
  OSB: "#ce9858",
  Hardboard: "#a6744e",
};
function piece(s, name, x, y, z, l, r = [0, 0, 0]) {
  return {
    s: clone(s),
    name,
    id: uid(),
    p: [x, y, z],
    r,
    l,
    w: s.w,
    t: s.t,
    wood: s.sheet ? (s.name === "Plywood" ? "Birch" : s.name) : "Pine",
    a: 0,
    b: 0,
    n: 0,
    d: 0,
    hidden: false,
  };
}
function sample() {
  let parts = [],
    put = (i, ...args) => parts.push(piece(stock[i], ...args));
  for (let i = 0; i < 5; i++)
    put(1, "Top plank 0" + (i + 1), 0, 33.25, (2 - i) * 5.53, 64);
  for (let x of [-25.625, 25.625])
    for (let z of [10, -10])
      put(5, "Leg 0" + (parts.length - 4), x, 16.25, z, 32.5, [0, 0, 90]);
  for (let side of [-1, 1]) {
    put(1, "Long apron", 0, 29.75, side * 10, 47.75, [90, 0, 0]);
    put(0, "Lower rail", 0, 6.25, side * 10, 47.75, [90, 0, 0]);
    put(0, "End apron", side * 25.625, 30.75, 0, 16.5, [90, 0, -90]);
    put(0, "End rail", side * 23.125, 6.25, 0, 18.5, [90, 0, -90]);
  }
  for (let i = -2; i <= 2; i++)
    put(10, "Shelf slat 0" + (i + 3), 0, 8.375, i * 4, 47.75);
  return { name: "Workshop Bench", parts, k: 0.125, sel: parts[0].id };
}
function blankProject() {
  return { name: "Untitled project", parts: [], sel: null, k: 0.125 };
}
// Earlier releases autosaved the demo on first visit. Ignore only the
// unchanged example, regardless of generated IDs and selection.
function isDefaultBench(j) {
  if (j.name !== "Workshop Bench" || j.parts.length !== 22) return false;
  const template = sample();
  return j.k === template.k && j.parts.every((part, i) =>
    JSON.stringify({...part, id: null}) ===
    JSON.stringify({...template.parts[i], id: null})
  );
}
let job = blankProject(),
  past = [],
  future = [],
  category = 0,
  mode = "select",
  timer;
try {
  let j = JSON.parse(localStorage.grain2);
  if (valid(j) && !isDefaultBench(j)) job = j;
} catch {}
const selected = () => job.parts.find((o) => o.id === job.sel);
function toast(msg) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 2600);
}
function save() {
  try {
    localStorage.grain2 = JSON.stringify(job);
    $("saved").innerHTML = icon("check-check") + "Saved locally";
  } catch {
    $("saved").textContent = "Save a file to keep changes";
  }
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
}
function remember() {
  past.push(clone(job));
  if (past.length > 100) past.shift();
  future = [];
}
function change(fn, frame = false) {
  endCut();
  const original = job;
  remember();
  fn();
  if (job === original && checkEdit(past.at(-1))) {
    job = past.pop();
    toast("Blocked by another board. Move it clear or angle it for a miter.");
  }
  refresh();
  if (frame) fit();
}
function historyStep(forward = false) {
  endCut();
  let [a, b] = forward ? [future, past] : [past, future];
  if (a.length) {
    b.push(job);
    job = a.pop();
    refresh();
  }
}
function slide(side, closed) {
  const main = document.querySelector("main"),
    key = "hide-" + side,
    button = $(side + "Tab");
  if (closed === undefined) closed = !main.classList.contains(key);
  main.classList.toggle(key, closed);
  let title =
    (closed ? "Show " : "Hide ") +
    (side === "left" ? "materials" : "properties");
  button.title = title;
  button.setAttribute("aria-label", title);
  button.setAttribute("aria-expanded", String(!closed));
  $(side).inert = closed && innerWidth > 980;
}
window.addEventListener("resize", () => {
  for (let side of ["left", "right"])
    $(side).inert =
      innerWidth > 980 &&
      document.querySelector("main").classList.contains("hide-" + side);
});
function panel(id) {
  for (let n of ["left", "right"])
    $(n).classList.toggle("open", n === id && !$(n).classList.contains("open"));
}
function grain(seed) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 192;
  let ctx = c.getContext("2d"),
    im = ctx.createImageData(1024, 192),
    rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  let bands = Array.from({ length: 500 }, () => rand()),
    knots = Array.from({ length: 3 }, () => [
      rand() * 1024,
      rand() * 192,
      rand() * 7 + 3,
    ]);
  for (let y = 0; y < 192; y++)
    for (let x = 0; x < 1024; x++) {
      let v =
          y +
          2 * Math.sin(x * 0.012 + y * 0.04) +
          3 * Math.sin(x * 0.006 + y * 0.06),
        dark = 0;
      for (let [a, b, r] of knots) {
        let d = Math.hypot((x - a) * 0.37, y - b) / r;
        v += (y - b) * 1.2 * Math.exp(-d * 0.75);
        dark += Math.max(0, 1 - d) * 77;
      }
      let q = v * 0.47 + Math.sin(v * 0.15) * 1.4 + Math.sin(x * 0.004) * 2;
      let l =
        244 -
        19 * Math.pow(0.5 + 0.5 * Math.sin(q), 5) -
        bands[100 + Math.floor(v * 1.8)] * 15 +
        rand() * 13 -
        dark -
        6 * Math.sin(v * 0.17);
      let i = (y * 1024 + x) * 4;
      im.data[i] = l;
      im.data[i + 1] = l - dark * 0.2;
      im.data[i + 2] = l - dark * 0.4;
      im.data[i + 3] = 255;
    }
  ctx.putImageData(im, 0, 0);
  return c;
}
const textures = [23, 91, 73, 42].map((n) => {
  let t = new T.CanvasTexture(grain(n));
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
  t.anisotropy = 8;
  return t;
});
function thumbnail(s) {
  let c = document.createElement("canvas");
  c.width = 180;
  c.height = 144;
  let g = c.getContext("2d");
  g.scale(3, 3);
  let w = s.sheet ? 22 : Math.min(21, 6 + s.w * 1.6),
    h = s.sheet ? 3 : Math.min(15, 3 + s.t * 2.6),
    l = 52 - w;
  g.translate(4, 24 + (l - w) * 0.23 - h / 2);
  function face(a, b, c, d, x, y, col) {
    g.save();
    g.transform(a, b, c, d, x, y);
    g.fillStyle = col;
    g.fillRect(0, 0, 1, 1);
    g.globalCompositeOperation = "multiply";
    g.drawImage(textures[0].image, 0, 0, 1, 1);
    g.restore();
  }
  face(l, -l * 0.46, w, w * 0.46, 0, 0, "#ffda9f");
  face(l, -l * 0.46, 0, h, w, w * 0.46, "#d9a56b");
  face(w, w * 0.46, 0, h, 0, 0, "#b47c46");
  return c.toDataURL();
}
const thumbs = stock.map(thumbnail);
function catalog() {
  document
    .querySelectorAll("#left nav button")
    .forEach((b, i) => b.classList.toggle("active", category === i));
  let term = $("query")
    .value.toLowerCase()
    .replace(/\s/g, "")
    .replace("×", "x");
  $("stock").innerHTML =
    stock
      .map((s, i) => {
        let title = s.sheet ? s.name + " " + s.t + "″" : s.name,
          sub = s.sheet ? "4 ft × 8 ft" : s.t + "″ × " + s.w + "″";
        return (
          term
            ? title
                .toLowerCase()
                .replace(/\s/g, "")
                .replace("×", "x")
                .includes(term)
            : !!s.sheet === !!category
        )
          ? '<div class="stockRow"><button onclick="add(' +
              i +
              ')"><img alt="" src="' +
              thumbs[i] +
              '"><div><strong style="font-size:15px;letter-spacing:0">' +
              title +
              "</strong><small>" +
              sub +
              "</small></div></button>" +
              btn(
                "Quick add " + title,
                "plus",
                "quickAdd(" + i + ")",
                "quick",
              ) +
              "</div>"
          : "";
      })
      .join("") || "<p>No matching stock</p>";
  icons();
}
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(32, 1, 0.1, 20000),
  renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  }),
  canvas = renderer.domElement;
$("stage").append(canvas);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const orbit = new OrbitControls(camera, canvas),
  gizmo = new TransformControls(camera, canvas),
  group = new T.Group(),
  grid = new T.Mesh(
    new T.PlaneGeometry(12000, 12000),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader:
        "varying vec2 xy; void main(){ xy=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `
 varying vec2 xy;
 void main(){
 vec2 uv=xy/4.;
 vec2 delta=fwidth(uv);
 vec2 d=abs(fract(uv-.5)-.5)/max(delta,vec2(.00001));
 float line=1.-smoothstep(.0,1.,min(d.x,d.y));
 float fade=1.-smoothstep(.1,.38,max(delta.x,delta.y));
 gl_FragColor=vec4(.53,.56,.59,.32*line*fade);
 }`,
    }),
  );
grid.rotation.x = -Math.PI / 2;
const sun = new T.DirectionalLight(0xfff4e8, 2.12);
sun.position.set(50, 110, 65);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  left: -85,
  right: 85,
  top: 85,
  bottom: -85,
  near: 1,
  far: 400,
});
sun.shadow.normalBias = 0.05;
sun.shadow.bias = -0.0002;
sun.shadow.camera.updateProjectionMatrix();
const floor = new T.Mesh(
  new T.PlaneGeometry(2000, 2000),
  new T.ShadowMaterial({ opacity: 0.115 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.025;
floor.material.depthWrite = false;
floor.receiveShadow = true;
scene.add(
  group,
  gizmo,
  grid,
  sun,
  floor,
  new T.HemisphereLight(0xfffcf9, 0xe4d7c9, 1.74),
);
gizmo.setSize(0.8);
let defaultDist = 150;
function render() {
  renderer.render(scene, camera);
  lengthHandles();
  $("pct").textContent =
    Math.round((100 * defaultDist) / camera.position.distanceTo(orbit.target)) +
    "%";
  let g = $("axis").getContext("2d");
  g.clearRect(0, 0, 164, 164);
  g.save();
  g.translate(82, 82);
  g.scale(2, 2);
  [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)]
    .map((v, i) => [v.applyQuaternion(camera.quaternion.clone().invert()), i])
    .sort(([a], [b]) => a.z - b.z)
    .forEach(([v, i]) => {
      let x = v.x * 30,
        y = -v.y * 30;
      g.strokeStyle = g.fillStyle = ["#d95749", "#37965a", "#417bda"][i];
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-x * 0.64, -y * 0.64);
      g.lineTo(x, y);
      g.stroke();
      g.beginPath();
      g.arc(x, y, 8, 0, 7);
      g.fill();
      g.fillStyle = "white";
      g.font = "bold 10px Arial";
      g.textAlign = "center";
      g.fillText("XYZ"[i], x, y + 3.5);
    });
  g.restore();
}
function fit(view = "Perspective") {
  $("view").value = view;
  let box = new T.Box3().setFromObject(group, true),
    center = box.getCenter(new V()),
    dir = new V(
      ...({
        Front: [0, 0, 1],
        Top: [0, 1, 0.00001],
        Right: [1, 0, 0],
        Back: [0, 0, -1],
        Left: [-1, 0, 0],
      }[view] || [0.72, 0.56, 1]),
    ).normalize();
  orbit.target.copy(center);
  camera.position.copy(center).add(dir);
  camera.lookAt(center);
  let q = camera.quaternion.clone().invert(),
    dist = 1;
  group.children.forEach((m) => {
    if (!m.visible) return;
    let pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let v = new V()
        .fromBufferAttribute(pos, i)
        .applyMatrix4(m.matrixWorld)
        .sub(center)
        .applyQuaternion(q);
      dist = Math.max(
        dist,
        v.z +
          Math.max(Math.abs(v.x) / camera.aspect / 0.84, Math.abs(v.y) / 0.7) /
            Math.tan(16 * rad),
      );
    }
  });
  defaultDist = group.children.length ? Math.max(6, dist) : 140;
  camera.position.copy(center).addScaledVector(dir, defaultDist);
  orbit.update();
  render();
}
function resize() {
  let w = $("stage").clientWidth,
    h = $("stage").clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  render();
}
function zoomBy(k) {
  camera.position.sub(orbit.target).multiplyScalar(k).add(orbit.target);
  orbit.update();
}
orbit.minDistance = 0.5;
orbit.maxDistance = 9000;
orbit.addEventListener("change", render);
orbit.addEventListener("start", () => ($("view").value = "Perspective"));
function geometry(o) {
  let x = o.l / 2,
    z = o.w / 2,
    a = o.w * Math.tan(o.a * rad),
    b = o.w * Math.tan(o.b * rad);
  let sh = new T.Shape();
  sh.moveTo(-x + Math.max(0, a), -z);
  sh.lineTo(x - Math.max(0, b), -z);
  sh.lineTo(x + Math.min(0, b), z);
  if (o.n) {
    sh.lineTo(o.n / 2, z);
    sh.lineTo(o.n / 2, z - o.d);
    sh.lineTo(-o.n / 2, z - o.d);
    sh.lineTo(-o.n / 2, z);
  }
  sh.lineTo(-x - Math.min(0, a), z);
  sh.closePath();
  let geo = new T.ExtrudeGeometry(sh, { depth: o.t, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, o.t / 2, 0);
  let { uv, position: p, normal: n } = geo.attributes;
  for (let i = 0; i < p.count; i++)
    uv.setXY(
      i,
      (Math.abs(n.getX(i)) > 0.99 ? p.getZ(i) / 9 : p.getX(i) / 62) +
        o.id.charCodeAt(0) / 23,
      (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)) / 9 + 0.5,
    );
  return geo;
}
function build() {
  gizmo.detach();
  group.traverse((m) => {
    m.geometry?.dispose();
    m.material?.dispose();
  });
  group.clear();
  let selectionSet = new Set(ids());
  for (let o of job.parts) {
    if (o.hidden) continue;
    let idx = o.id.charCodeAt(1) % 4,
      geo = geometry(o),
      mat = new T.MeshStandardMaterial({
        map: textures[idx],
        color: colors[o.wood],
        roughness: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
    mat.color.multiplyScalar(0.93 + 0.035 * idx);
    let m = new T.Mesh(geo, mat);
    m.position.fromArray(o.p);
    m.rotation.set(...o.r.map((a) => a * rad));
    m.castShadow = m.receiveShadow = true;
    m.userData.part = o;
    group.add(m);
    let active = selectionSet.has(o.id),
      edges = new T.EdgesGeometry(geo),
      line = new T.LineSegments(
        edges,
        new T.LineBasicMaterial({
          color: active ? 0xff6400 : 0x623716,
          transparent: true,
          opacity: active ? 1 : 0.52,
        }),
      );
    m.add(line);
    if (active) {
      let arr = edges.attributes.position;
      for (let i = 0; i < arr.count; i += 2) {
        let a = new V().fromBufferAttribute(arr, i),
          b = new V().fromBufferAttribute(arr, i + 1),
          e = new T.Mesh(
            new T.CylinderGeometry(0.086, 0.086, a.distanceTo(b), 6),
            new T.MeshBasicMaterial({ color: 0xff6500 }),
          );
        e.position.lerpVectors(a, b, 0.5);
        e.quaternion.setFromUnitVectors(new V(0, 1, 0), b.sub(a).normalize());
        m.add(e);
      }
      if (o === selected() && ["translate", "rotate"].includes(mode)) {
        gizmo.setMode(mode);
        gizmo.attach(m);
      }
    }
  }
  render();
}
transforms();
installGestures();
picking();
const btn = (label, ico, fn, cls = "") =>
  '<button class="' +
  cls +
  '" title="' +
  label +
  '" aria-label="' +
  label +
  '" onclick="' +
  fn +
  '">' +
  icon(ico) +
  "</button>";
function toolbar() {
  $("tools").innerHTML =
    [
      ["select", "Select (V)", "mouse-pointer-2"],
      ["translate", "Move (G)", "move"],
      ["rotate", "Rotate (R)", "rotate-3d"],
      ["scale", "Scale length (S)", "move-horizontal"],
    ]
      .map(([m, n, i]) =>
        btn(n, i, "tool('" + m + "')", mode === m ? "active" : ""),
      )
      .join("") +
    "<i></i>" +
    btn("Cut (C)", "scissors", "cut()", mode === "cut" ? "active" : "") +
    btn("Duplicate (D)", "copy", "duplicate()") +
    btn("Delete (Del)", "trash-2", "removePart()");
}
function tool(m) {
  endCut();
  mode = m;
  refresh();
  if (mode === "scale" && ids().length !== 1)
    return toast("Select one board, then drag either end");
  if (!selected() && mode !== "select") toast("Select a part to show handles");
}
function offset(o, x, y, z) {
  o.p = new V(...o.p)
    .add(new V(x, y, z).applyEuler(new T.Euler(...o.r.map((a) => a * rad))))
    .toArray()
    .map(fmt);
}
function num(v) {
  let s = String(v).replace(/[″“”"]/g, "").trim().replace(/\s*\/\s*/g, "/"),
    m = s.match(/^(-)?(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  return m
    ? (m[1] ? -1 : 1) * (+(m[2] || 0) + m[3] / m[4])
    : s
      ? Number(s)
      : NaN;
}
function shapeOK(o) {
  let a = Math.tan(o.a * rad) * o.w,
    b = Math.tan(o.b * rad) * o.w;
  return (
    Math.abs(o.a) < 90 &&
    Math.abs(o.b) < 90 &&
    Math.max(
      Math.max(a, 0) + Math.max(b, 0),
      -Math.min(a, 0) - Math.min(b, 0),
    ) < o.l &&
    o.n >= 0 &&
    o.d >= 0 &&
    o.d < o.w &&
    ((o.n === 0 && o.d === 0) ||
      (o.n > 0 &&
        o.d > 0 &&
        o.n + 2 * Math.max(Math.abs(a), Math.abs(b)) < o.l))
  );
}
function valid(j) {
  return (
    j &&
    typeof j.name === "string" &&
    Number.isFinite(j.k) &&
    j.k >= 0 &&
    j.k <= 1 &&
    Array.isArray(j.parts) &&
    new Set(j.parts.map((o) => o.id)).size === j.parts.length &&
    j.parts.every(
      (o) =>
        typeof o.name === "string" &&
        typeof o.id === "string" &&
        /^[a-z0-9]{2,}$/.test(o.id) &&
        Object.hasOwn(colors, o.wood) &&
        typeof o.s.name === "string" &&
        [o.l, o.w, o.t, o.s.l, o.s.w, o.s.t].every(
          (x) => Number.isFinite(x) && x > 0 && x <= 1000,
        ) &&
        [o.p, o.r].every(
          (v) =>
            Array.isArray(v) &&
            v.length === 3 &&
            v.every((x) => Number.isFinite(x) && Math.abs(x) <= 10000),
        ) &&
        [o.a, o.b, o.n, o.d].every(Number.isFinite) &&
        shapeOK(o),
    )
  );
}
function edit(key, value, i) {
  let o = clone(selected());
  if (key === "name" || key === "wood") o[key] = value.trim() || o[key];
  else if (key === "p" && i === 1)
    o.p[1] = Math.max(0, num(value)) + baseOffset(o);
  else if (i != null) o[key][i] = num(value);
  else o[key] = num(value);
  if (!valid({ ...job, parts: [o] })) {
    toast("Check dimensions, angles and notch clearance");
    inspect();
    return;
  }
  if (["w", "t", "l"].includes(key))
    o.p[1] = heightOf(selected()) + baseOffset(o);
  change(() => Object.assign(selected(), o));
}
const field = (label, id, v, attr = "") =>
  "<label>" +
  label +
  '<input id="' +
  id +
  '" value="' +
  esc(v) +
  '" ' +
  attr +
  "></label>";
function coords(o, k) {
  return (
    "<div class=fields>" +
    o[k]
      .map(
        (v, i) =>
          '<label class=coord><span style="color:' +
          ["#d34e43", "#359157", "#367bd4"][i] +
          '">' +
          "XYZ"[i] +
          '</span><input aria-label="' +
          (k === "p" ? "Position " : "Rotation ") +
          "XYZ"[i] +
          '" id="' +
          k +
          i +
          '" value="' +
          (k === "p" && i === 1 ? heightOf(o) : fmt(v)) +
          '" onchange="edit(\'' +
          k +
          "',this.value," +
          i +
          ')"></label>',
      )
      .join("") +
    "</div>"
  );
}
function woods(wood) {
  return Object.keys(colors)
    .map(
      (w) =>
        "<option " + (wood === w ? "selected" : "") + ">" + w + "</option>",
    )
    .join("");
}
const folded = new Set();
function foldHeading(name, unit) {
  return (
    '<section class="fold"><details ' +
    (folded.has(name) ? "" : "open") +
    ' ontoggle="if(this.isConnected){if(this.open)folded.delete(this.dataset.name);else folded.add(this.dataset.name)}" data-name="' +
    name +
    '"><summary>' +
    name +
    " <small>(" +
    unit +
    ")</small><em></em>" +
    icon("chevron-down") +
    "</summary>"
  );
}
function inspect() {
  let o = selected(),
    head =
      "<section><h2>" +
      icon("sliders-horizontal") +
      "Properties<em></em>" +
      btn("Close", "x", "panel()", "mobile") +
      "</h2>";
  $("props").innerHTML =
    head +
    (o
      ? field(
          "",
          "partName",
          o.name,
          'aria-label="Part name" onchange="edit(\'name\',this.value)"',
        ) +
        '<div class=row><img width=42 src="' +
        thumbnail(o.s) +
        '"><div>' +
        esc(o.s.name) +
        "<br><small>" +
        o.s.l +
        '″ stock</small></div><em></em><select style="width:44%" aria-label="Material" onchange="edit(\'wood\',this.value)">' +
        woods(o.wood) +
        "</select></div>" +
        '<div class=row><button class=border style="flex:1" onclick="cut()">' +
        icon("scissors") +
        "Cut board</button>" +
        btn("Duplicate", "copy", "duplicate()", "border") +
        btn("Delete", "trash-2", "removePart()", "border") +
        "</div></section>" +
        foldHeading("Dimensions", "in") +
        "<div class=fields>" +
        ["l", "w", "t"]
          .map((k, i) =>
            field(
              ["Length", "Width", "Thickness"][i],
              k,
              o[k],
              "onchange=\"edit('" + k + "',this.value)\"",
            ),
          )
          .join("") +
        "</div>" +
        (!fits(o)
          ? '<p style="color:#bd4b10">Exceeds stock. Choose larger stock in Cut board → Notch & stock.</p>'
          : "") +
        "</details></section>" +
        foldHeading("Position", "in") +
        coords(o, "p") +
        '<small class="baseHint">Y measures from floor to bottom.</small></details></section>' +
        foldHeading("Rotation", "°") +
        coords(o, "r") +
        "</details></section>"
      : "<p>Select a part in the scene or add a material.</p></section>");
  if (ids().length > 1)
    $("props").innerHTML =
      head +
      "<h3>" +
      ids().length +
      " boards selected</h3><p>Move or rotate together around the last selected part.</p><div class=row>" +
      btn("Move group", "move", "tool(\'translate\')", "border") +
      btn("Rotate group", "rotate-3d", "tool(\'rotate\')", "border") +
      btn("Duplicate group", "copy", "duplicate()", "border") +
      btn("Delete group", "trash-2", "removePart()", "border") +
      "</div>" +
      (ids().length === 2
        ? '<div class=row><button class=primary onclick="joinSelected()">Fit joint</button></div>'
        : "") +
      "</section>";
  $("count").textContent = job.parts.length;
  let selectedSet = new Set(ids());
  $("tree").innerHTML =
    job.parts
      .map(
        (p, i) =>
          '<div class="row ' +
          (selectedSet.has(p.id) ? "active" : "") +
          '"><button class="' +
          (p.hidden ? "off" : "") +
          '" onclick="choose(job.parts[' +
          i +
          '].id,event)">' +
          icon("box") +
          esc(p.name) +
          "</button>" +
          btn(
            p.hidden ? "Show" : "Hide",
            p.hidden ? "eye-off" : "eye",
            "togglePart(" + i + ")",
          ) +
          "</div>",
      )
      .join("") || "<p>No parts yet</p>";
  icons();
}
function togglePart(i) {
  change(() => {
    let p = job.parts[i];
    p.hidden = !p.hidden;
    if (p.hidden) selection(ids().filter((id) => id !== p.id));
  });
}
function refresh() {
  for (let o of job.parts) o.p[1] = Math.max(o.p[1], baseOffset(o));
  $("title").textContent = job.name;
  $("info").textContent =
    job.parts.length +
    (job.parts.length === 1 ? " part" : " parts") +
    "   ·   Shift-drag selects   ·   Ctrl-click fits a joint   ·   Hold Shift to move freely";
  if (mode === "translate")
    $("info").textContent =
      job.parts.length +
      " parts   ·   Drag a board onto a surface   ·   Drag empty space to orbit   ·   Shift skips grid snap";
  if (mode === "scale")
    $("info").textContent =
      "Scale length · Drag either orange end · Shift skips snapping · Width and thickness stay fixed";
  save();
  toolbar();
  inspect();
  build();
}
const modal = $("modal");
function popup(title, html, wide = false, badge = "") {
  modal.className = wide ? "big" : "";
  modal.innerHTML =
    "<h2>" +
    (wide ? '<span class="modalTitle">' + esc(title) + '</span>' : esc(title)) +
    (badge ? '<span style="font-size:12px;font-weight:500;color:#565b60;background:#f2f3f4;padding:3px 8px;border-radius:6px">' + esc(badge) + '</span>' : "") +
    "<em></em>" +
    btn("Close", "x", "modal.close()") +
    "</h2>" +
    (wide ? '<div class="modalBody">' : "") +
    html +
    '<p id=err style="color:#ba4210"></p>' +
    (wide ? "</div>" : "");
  if (!modal.open) modal.showModal();
  icons();
}
const confirmBtn = (text, fn) =>
  '<div class=row style="margin-top:20px"><em></em><button onclick="modal.close()">Cancel</button><button class=primary onclick="' +
  fn +
  '">' +
  text +
  "</button></div>";
function error(msg) {
  $("err").textContent = msg;
}
function add(i) {
  let s = stock[i] || { l: 96, w: 4, t: 1, name: "Custom board" };
  popup(
    "Add " + (i === -1 ? "custom material" : s.name),
    field("Part name", "newname", s.name + (s.sheet ? " panel" : " board")) +
      (i < 0 ? field("Stock name", "custom", "Custom board") : "") +
      "<label>Material<select id=species>" +
      woods(s.sheet ? (s.name === "Plywood" ? "Birch" : s.name) : "Pine") +
      "</select></label>" +
      "<h3>Store stock (inches)</h3><div class=fields>" +
      field("Length", "sl", s.l) +
      field("Width", "sw", s.w) +
      field("Thickness", "st", s.t) +
      "</div><h3>Finished part (inches)</h3><div class=fields>" +
      field("Length", "pl", s.l) +
      field("Width", "pw", s.w) +
      field("Thickness", "pt", s.t) +
      "</div>" +
      field("Quantity", "qty", 1) +
      confirmBtn("Add to scene", "insert(" + i + ")"),
  );
}
const val = (id) => num($(id).value),
  dims = (id) => ({ l: val(id + "l"), w: val(id + "w"), t: val(id + "t") });
function quickAdd(i) {
  let s = stock[i],
    o = piece(s, s.name + (s.sheet ? " panel" : " board"), 0, s.t / 2, 0, s.l);
  insertBoards(o, 1);
}
function insertBoards(o, qty) {
  let box = new T.Box3().setFromObject(group, true);
  o.p[2] = box.isEmpty() ? 0 : fmt(box.max.z + o.w / 2 + 3);
  panel();
  mode = "translate";
  change(() => {
    for (let k = 0; k < qty; k++) {
      let n = clone(o);
      n.id = uid();
      if (qty > 1) n.name += " " + (k + 1);
      n.p[1] += k * o.t;
      job.parts.push(n);
      selection([n.id]);
    }
  }, true);
}
function insert(i) {
  let s = {
      ...(stock[i] || { name: $("custom").value.trim() || "Custom" }),
      ...dims("s"),
    },
    qty = val("qty"),
    p = dims("p");
  if (!Number.isInteger(qty) || qty < 1 || qty > 100)
    return error("Enter a quantity from 1 to 100.");
  let o = {
    ...piece(s, $("newname").value.trim() || s.name, 0, p.t / 2, 0, p.l),
    ...p,
    wood: $("species").value,
  };
  if (!valid({ ...job, parts: [o] }) || !fits(o))
    return error(
      "Use positive dimensions up to 1,000″. The part must fit its stock.",
    );
  modal.close();
  insertBoards(o, qty);
}
function advanced() {
  endCut();
  refresh();
  let o = selected();
  if (!o) return toast("Select a part first");
  popup(
    "Notch & stock",
    "<p>" +
      esc(o.name) +
      " · " +
      o.l +
      "″ × " +
      o.w +
      "″ × " +
      o.t +
      "″</p><h3>Center notch on front edge (in)</h3><div class=fields>" +
      field("Opening", "nn", o.n) +
      field("Depth", "nd", o.d) +
      "</div><h3>Store stock (in)</h3>" +
      field("Stock name", "cn", o.s.name) +
      "<div class=fields>" +
      field("Length", "cl", o.s.l) +
      field("Width", "cw", o.s.w) +
      field("Thickness", "ct", o.s.t) +
      "</div>" +
      confirmBtn("Apply", "applyShape()"),
  );
}
function applyShape() {
  let o = clone(selected());
  Object.assign(o, {
    n: val("nn"),
    d: val("nd"),
    s: { ...o.s, ...dims("c"), name: $("cn").value.trim() || o.s.name },
  });
  if (!valid({ ...job, parts: [o] }))
    return error(
      "Check stock dimensions and angles. Leave clearance around the notch or set both notch values to zero.",
    );
  if (!fits(o)) return error("The part must fit its store stock.");
  modal.close();
  change(() => Object.assign(selected(), o));
}
function tape(x) {
  let ticks = Math.round(Math.abs(x) * 16),
    whole = Math.floor(ticks / 16),
    n = ticks % 16,
    d = 16;
  if (!ticks && x !== 0) return "<1/16";
  if (!n) return String(whole);
  while (n % 2 === 0) {
    n /= 2;
    d /= 2;
  }
  return (whole ? whole + " " : "") + n + "/" + d;
}
function fits(o) {
  return ["l", "w", "t"].every((k) => o[k] <= o.s[k] + 1e-8);
}
function plan(j) {
  const bins = new Map(),
    bad = [],
    groups = new Map(),
    eps = 1e-8,
    k = j.k;
  for (let o of j.parts) {
    if (!fits(o)) {
      bad.push(o);
      continue;
    }
    let s = o.s,
      key = o.wood + " · " + s.name + " · " + [s.l, s.w, s.t].join(" × ") + "″";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  function empty(s) {
    return { free: [{ x: 0, y: 0, l: s.l, w: s.w }], cuts: [], passes: 0 };
  }
  // Both split orders leave rectangular, independently usable offcuts.
  function place(b, i, o, rip) {
    let [f] = b.free.splice(i, 1),
      { x, y } = f,
      extraL = f.l - o.l,
      extraW = f.w - o.w;
    let ops = [];
    if (extraW > eps) ops.push("Rip " + fmtValue(o.w) + "″");
    if (extraL > eps) ops.push("Crosscut " + fmtValue(o.l) + "″");
    if (!rip) ops.reverse();
    b.passes += ops.length;
    b.cuts.push({ x, y, o, ops: ops.join(" → ") || "Use as is" });
    if (extraL > k + eps)
      b.free.push({ x: x + o.l + k, y, l: extraL - k, w: rip ? o.w : f.w });
    if (extraW > k + eps)
      b.free.push({ x, y: y + o.w + k, w: extraW - k, l: rip ? f.l : o.l });
  }
  function fmtValue(x) {
    return tape(x);
  }
  function pack(items, order, match) {
    let boards = [];
    for (let o of items) {
      let best = Infinity,
        b,
        index;
      outer: for (let bin of boards)
        for (let i = 0; i < bin.free.length; i++) {
          let f = bin.free[i],
            dl = f.l - o.l,
            dw = f.w - o.w;
          if (dl < -eps || dw < -eps) continue;
          let score =
            match === 0
              ? 0
              : match === 1
                ? f.l * f.w - o.l * o.w
                : Math.min(dl, dw) * 10000 + Math.max(dl, dw);
          if (score < best) {
            b = bin;
            index = i;
            best = score;
            if (score === 0) break outer;
          }
        }
      if (!b) {
        b = empty(o.s);
        boards.push(b);
        index = 0;
      }
      let f = b.free[index];
      let rip =
        order === 0 || (order === 2 && (f.w - o.w) * f.l >= (f.l - o.l) * f.w);
      place(b, index, o, rip);
    }
    return boards;
  }
  function metrics(boards) {
    let passes = 0,
      offcuts = 0;
    for (let b of boards) {
      passes += b.passes;
      for (let f of b.free) offcuts += (f.l * f.w) ** 2;
    }
    return [boards.length, passes, -offcuts];
  }
  for (let [key, parts] of groups) {
    let s = parts[0].s,
      linear = parts.every((o) => o.w * 2 + k > s.w + eps);
    let byLength = parts.slice().sort((a, b) => b.l - a.l || b.w - a.w);
    let best, score;
    function consider(candidate) {
      let m = metrics(candidate);
      if (
        !best ||
        m[0] < score[0] ||
        (m[0] === score[0] &&
          (m[1] < score[1] || (m[1] === score[1] && m[2] < score[2])))
      ) {
        best = candidate;
        score = m;
      }
    }
    let full = parts.every((o) => Math.abs(o.w - s.w) < eps);
    let sequences = full
      ? [byLength]
      : [
          byLength,
          parts.slice().sort((a, b) => b.w - a.w || b.l - a.l),
          parts.slice().sort((a, b) => b.w * b.l - a.w * a.l),
          parts.slice().sort((a, b) => b.w + b.l - a.w - a.l),
        ];
    for (let items of sequences)
      for (let order of full ? [0] : [0, 1, 2])
        for (let match of parts.length > 350 ? [0] : full ? [0, 1] : [0, 1, 2])
          consider(pack(items, order, match));
    // For pieces that cannot sit side by side, try proving the minimum
    // board count by fitting into successively fewer bins with kerf included.
    let lower = Math.ceil(
      (linear
        ? parts.reduce((t, o) => t + o.l + k, 0) / (s.l + k)
        : parts.reduce((t, o) => t + o.l * o.w, 0) / (s.l * s.w)) - eps,
    );
    let optimal = best.length === lower;
    if (linear && !optimal && parts.length <= 100) {
      let budget = 130000;
      while (best.length > lower && budget > 0) {
        let slots = Array.from({ length: best.length - 1 }, () => ({
          remaining: s.l + k,
          items: [],
        }));
        function search(i) {
          if (i === byLength.length) return true;
          if (--budget <= 0) return false;
          let o = byLength[i],
            used = new Set();
          for (let slot of slots) {
            if (used.has(slot.remaining) || slot.remaining + eps < o.l + k)
              continue;
            let old = slot.remaining;
            used.add(old);
            slot.remaining -= o.l + k;
            slot.items.push(o);
            if (search(i + 1)) return true;
            slot.items.pop();
            slot.remaining = old;
            if (!slot.items.length || budget <= 0) break;
          }
          return false;
        }
        if (!search(0)) {
          optimal = budget > 0;
          break;
        }
        consider(
          slots
            .filter((r) => r.items.length)
            .map((r) => {
              let b = empty(s);
              for (let o of r.items)
                place(
                  b,
                  b.free.findIndex((f) => f.w + eps >= o.w && f.l + eps >= o.l),
                  o,
                  false,
                );
              return b;
            }),
        );
      }
      optimal = optimal || best.length === lower;
    }
    for (let b of best) b.minimum = optimal;
    bins.set(key, best);
  }
  return { bins, bad };
}
function miterText(angle) {
  const value = +angle.toFixed(2);
  return value === 0 && angle !== 0 ? (angle < 0 ? "-" : "+") + "<0.01" : String(value);
}
const notes = (o) =>
  [
    o.a || o.b ? [ ["Left",o.a], ["Right",o.b] ].filter(([,v])=>v).map(([side,v])=>side+" angle: "+miterText(Math.abs(v))+"° ("+(v>0?"top":"bottom")+" edge shorter)").join(" / ") : "",
    o.n ? "Notch " + tape(o.n) + " × " + tape(o.d) : "",
    o.t < o.s.t ? "Plane to " + tape(o.t) + "″" : "",
    !fits(o) ? "Oversize" : "",
  ]
    .filter(Boolean)
    .join(", ") || "—";
// Only cut-detail cells receive formatted angle text. Escape all user text first.
function angleCell(value) {
  return esc(value).replace(/\b([LR] )(-?\d+(?:\.\d+)?|[+-]&lt;0\.01)°/g, (whole, side, angle) =>
    Number(angle) !== 0
      ? '<span style="color:#1d4ed8;font-weight:650;white-space:nowrap">' + whole + '</span>'
      : whole,
  );
}
function table(rows, angleColumn = -1) {
  return (
    "<table>" +
    rows
      .map(
        (r, i) =>
          "<tr>" +
          r
            .map((x, column) =>
              i
                ? "<td>" + (column === angleColumn ? angleCell(x) : esc(x)) + "</td>"
                : "<th>" + esc(x) + "</th>",
            )
            .join("") +
          "</tr>",
      )
      .join("") +
    "</table>"
  );
}
function stockLabel(b) {
  const o = b.cuts[0].o,
    s = o.s;
  return (
    o.wood +
    " · " +
    s.name +
    " · " +
    [s.l, s.w, s.t].map(tape).join(" × ") +
    "″"
  );
}
function rows() {
  let { bins, bad } = plan(job),
    list = new Map();
  for (let o of job.parts) {
    let row = [
        o.name,
        o.wood + " · " + o.s.name,
        [o.l, o.w, o.t].map(tape).join(" × "),
        notes(o),
      ],
      key = JSON.stringify([row, o.l, o.w, o.t, o.a, o.b, o.n, o.d]);
    if (!list.has(key)) list.set(key, [...row, 0]);
    list.get(key)[4]++;
  }
  return {
    bad,
    bins,
    store: [
      ["Type", "L × W × T (in)", "Buy", "Optimization"],
      ...[...bins].map(([s, b]) => [
        b[0].cuts[0].o.s.name.replace(/\s*×\s*/g, "x"),
        [b[0].cuts[0].o.s.l, b[0].cuts[0].o.s.w, b[0].cuts[0].o.s.t].map(tape).join(" × "),
        b.length,
        b[0].minimum ? "Minimum" : "Best found",
      ]),
    ],
    cuts: [
      ["Part", "Material", "L × W × T (in)", "Details", "Qty"],
      ...list.values(),
    ],
  };
}
function layout(bin) {
  const { l, w } = bin.cuts[0].o.s,
    scale = 650 / l,
    h = Math.max(36, scale * w),
    sy = h / w,
    blue = "#1d4ed8",
    labels = [],
    lines = [];
  // Draw the original stock blanks at their planned offsets. Use the same
  // signed end geometry as the 3D editor, with -Z at the top of the diagram.
  const blanks = bin.cuts.map(({ x, y, o }, i) => {
    const width = o.l * scale, height = o.w * sy;
    const points = outline(o).map(([px, pz]) => [
      (x + px + o.l / 2) * scale,
      (y + pz + o.w / 2) * sy,
    ]);
    const angled = !!(o.a || o.b);
    for (const [side, angle, first, last] of [
      ["L", o.a, points[0], points[3]],
      ["R", o.b, points[1], points[2]],
    ]) {
      if (!angle) continue;
      const mid = [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2];
      lines.push('<line x1="' + first[0] + '" y1="' + first[1] +
        '" x2="' + last[0] + '" y2="' + last[1] +
        '" stroke="' + blue + '" stroke-width="2.5" stroke-linecap="round"/>');
      const label = "Cut " + (i + 1) + " · " + (side === "L" ? "Left" : "Right") + " " + miterText(Math.abs(angle)) + "°";
      labels.push({ label, mid });
    }
    const center = points.reduce((sum, p) => sum + p[0], 0) / 4;
    const cy = y * sy + height / 2;
    const leftMid = (points[0][0] + points[3][0]) / 2;
    const rightMid = (points[1][0] + points[2][0]) / 2;
    const usableWidth = rightMid - leftMid;
    return '<g><title>' + esc(o.name) + '</title>' +
      (angled ? '<rect x="' + x * scale + '" y="' + y * sy +
        '" width="' + width + '" height="' + height +
        '" fill="#e9eaeb" stroke="#b4b8bc" stroke-dasharray="3 3"/>' : "") +
      '<polygon points="' + points.map(p => p.join(",")).join(" ") +
        '" fill="#f5c18c" stroke="#a85e28"/>' +
      (usableWidth > 22 && height > 15
        ? '<text x="' + center + '" y="' + (cy + 4) +
          '" text-anchor="middle" font-size="13" fill="#352415">' + (i + 1) +
          "" + '</text>'
        : "") + '</g>';
  }).join("");
  // Place labels in non-overlapping rows above the stock. The guide lines
  // point to their exact cut, even on narrow blanks or adjacent miters.
  const lanes = [];
  for (const label of labels.sort((a, b) => a.mid[0] - b.mid[0])) {
    const width = Math.max(88, label.label.length * 8 + 14);
    label.x = Math.max(width / 2 + 2, Math.min(650 - width / 2 - 2, label.mid[0]));
    label.width = width;
    const left = label.x - width / 2;
    let lane = lanes.findIndex(end => end + 6 <= left);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = label.x + width / 2;
    label.lane = lane;
  }
  const top = lanes.length * 25 + 18 + bin.cuts.length * 25;
  const dimensions = bin.cuts.map(({x,y,o},i) => {
    const a=x*scale,b=(x+o.l)*scale, yy=top-12-i*25;
    return `<g stroke="#64748b" stroke-width="1" fill="none"><path d="M${a} ${top+y*sy} V${yy+5} M${b} ${top+y*sy} V${yy+5} M${a} ${yy} H${b} M${a-3} ${yy-3} l6 6 M${b-3} ${yy-3} l6 6"/></g><text x="${(a+b)/2}" y="${yy-4}" text-anchor="middle" font-size="13" fill="#334155" stroke="white" stroke-width="3" paint-order="stroke">${i+1} · ${tape(o.l)}″</text>`;
  }).join("");
  const leaders = labels.map(({ x, lane, mid }) => {
    const yy = top - bin.cuts.length * 25 - 10 - lane * 25;
    return '<path d="M' + x + ' ' + yy + ' L' + mid[0] + ' ' +
      (top + mid[1]) + '" stroke="' + blue + '" stroke-opacity=".6" stroke-width="1.2" fill="none"/>';
  }).join("");
  const tags = labels.map(({ x, lane, label, width }) => {
    const yy = top - bin.cuts.length * 25 - 10 - lane * 25;
    return '<rect x="' + (x - width / 2) + '" y="' + (yy - 21) +
      '" width="' + width + '" height="21" rx="4" fill="#eff6ff"/>' +
      '<text x="' + x + '" y="' + (yy - 6) +
      '" font-size="14" font-weight="600" text-anchor="middle" fill="' + blue +
      '">' + esc(label) + '</text>';
  }).join("");
  return '<div class="stockDiagram">' +
    '<svg role="img" aria-label="Stock cutting diagram" viewBox="-2 0 654 ' +
    (h + top + 12) + '"><g transform="translate(0 ' + top + ')"><rect width="650" height="' +
    h + '" fill="#e9eaeb"/>' + blanks + '</g>' + leaders +
    '<g transform="translate(0 ' + top + ')">' + lines.join("") + '</g>' +
    tags + dimensions + '</svg></div>';
}
function cutSequence(ops, o) {
  if (!o.a && !o.b) return ops;
  return ops === "Use as is" ? "Miter ends" : ops + " → Miter ends";
}
function boardCards(bins) {
  let all = [...bins.values()].flat(),
    total = 0,
    area = 0;
  for (let b of all) {
    let s = b.cuts[0].o.s;
    total += s.w * s.l;
    area += b.cuts.reduce((t, c) => t + c.o.l * c.o.w, 0);
  }
  if (!all.length)
    return "<p>Add boards that fit their stock to see a cutting plan.</p>";
  let index = 0;
  return (
    '<div class="planHead"><strong>Cutting plan</strong><span>' +
    all.length +
    (all.length === 1 ? " stock piece · " : " stock pieces · ") +
    fmt(+((100 * area) / total).toFixed(1)) +
    "% used</span></div>" +
    "<p>Follow the numbered cuts. Dimension lines show the full length before angled trimming. Blue lines show the angle and which end to cut; the shorter edge is stated below. Gray shows unused wood. Diagram widths may be exaggerated for readability.</p>" +
    [...bins]
      .map(([stock, boards]) =>
        boards
          .map((b, i) => {
            let s = b.cuts[0].o.s,
              used =
                b.cuts.reduce((t, c) => t + c.o.w * c.o.l, 0) / (s.w * s.l),
              free = b.free.slice().sort((a, b) => b.l * b.w - a.l * a.w);
            return (
              '<section class="boardCard"><h3><span>' +
              (s.sheet ? "Sheet " : "Board ") +
              ++index +
              "</span><em></em><small>" +
              (100 * used).toFixed(1) +
              '% used</small></h3><div class="stockName">' +
              esc(stockLabel(b)) +
              " · " +
              (i + 1) +
              " of " +
              boards.length +
              "</div>" +
              layout(b) +
              '<div class="simpleCuts">' + b.cuts.map(({x,y,o,ops},n) => {
                const angle = (side,v) => v ? ' · <strong style="color:#1d4ed8">' + side + ' angle: ' + miterText(Math.abs(v)) + '°</strong> (' + (v>0?'top':'bottom') + ' edge shorter)' : '';
                return '<div><strong>Cut ' + (n+1) + '</strong> – Length: ' + tape(o.l) + '″ · Width: ' + tape(o.w) + '″' + angle('Left',o.a) + angle('Right',o.b) + (!o.a&&!o.b?' · Square ends':'') + '<small>' + esc(o.name) + (s.sheet || o.w<s.w ? ' · Start: ' + tape(x) + '″ along, ' + tape(y) + '″ across · ' + esc(ops) : '') + (o.n?' · Notch '+tape(o.n)+' × '+tape(o.d)+'″':'') + (o.t<s.t?' · Plane to '+tape(o.t)+'″':'') + '</small></div>';
              }).join('') + '</div>' +
              "<p>" +
              (free.length
                ? "Offcuts (in) · " +
                  free.map((f) => tape(f.l) + " × " + tape(f.w)).join("  /  ")
                : "No remaining offcut") +
              "</p></section>"
            );
          })
          .join(""),
      )
      .join("")
  );
}
function report() {
  let { bins, bad, store, cuts } = rows();
  popup(
    "Cut list · " + job.name,
    '<div class=row><label>Blade width (in)<input aria-label="Blade width (in)" title="Enter the width of wood removed by the saw blade, e.g. 1/8 or 0.125" style="width:86px;display:inline;margin-left:8px" value="' +
      bladeText(job.k) +
      '" onchange="setKerf(this)"></label><button class=border onclick="window.print()">Print</button><button class=primary onclick="csv()">Export CSV</button></div>' +
      (bad.length
        ? '<p style="color:#bb3900">Excluded from purchase count because they exceed stock size — ' +
          bad.map((o) => esc(o.name)).join(", ") +
          "</p>"
        : "") +
      '<div class="purchaseTable">' + table(store) + '</div>'  +
      "<p>Buy shows how many full boards or sheets you need. Minimum means the fewest possible under the current stock and blade width settings. Best found means a plan using fewer pieces may still exist.</p>" +
      "<p>Blade width is the amount of wood removed by each saw cut. Enter a fraction (1/8) or decimal (0.125) in inches to recalculate the plan.</p><p>Measurements rounded to the nearest 1/16″. Planning uses exact dimensions and includes hidden parts. Allow " +
      tape(job.k) +
      "″ between blanks. Check actual stock and allow extra for defects and end trimming.</p>" +
      boardCards(bins) +
      "<h3>Finished parts · " +
      job.parts.length +
      "</h3>" +
      table(cuts, 3) +
      "<p>Orient the board as shown in the diagram. The top and bottom refer to the drawing, not the installed orientation.</p>",
    true,
  );
}
function bladeText(k) {
  return Math.abs(k*64-Math.round(k*64))<1e-9 ? (Math.round(k*64)%64===0?String(k):fraction64(k)) : String(k);
}
function fraction64(k) { let n=Math.round(k*64),d=64; while(n%2===0){n/=2;d/=2;} return n+"/"+d; }
function setKerf(el) {
  let k = num(el.value);
  if (!(k >= 0 && k <= 1)) {
    el.value = bladeText(job.k);
    return error("Use 0 to 1 inch.");
  }
  change(() => (job.k = k));
  report();
}
function download(data, ext, type) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = job.name + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function csv() {
  let { store, cuts, bins, bad } = rows();
  download(
    "\ufeff" +
      [
        ["Blade width (in)", job.k],
        ...bad.map((o) => ["Excluded oversize", o.name]),
        ...store,
        [],
        ...cuts,
        [],
        [
          "Stock",
          "Number",
          "Part",
          "Length offset",
          "Width offset",
          "Sequence",
          "Cuts",
          "Length",
          "Width",
          "Details",
        ],
        ...[...bins].flatMap(([s, bs]) =>
          bs.flatMap((b, i) =>
            b.cuts.map(({ o, x, y, ops }, idx) => [
              s,
              i + 1,
              o.name,
              fmt(x),
              fmt(y),
              idx + 1,
              cutSequence(ops, o),
              o.l,
              o.w,
              notes(o),
            ]),
          ),
        ),
      ]
        .map((r) =>
          r
            .map(
              (v) =>
                '"' +
                String(v)
                  .replace(/^([=+@-])/, "'$1")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\r\n"),
    "-cuts.csv",
    "text/csv",
  );
}
function downloadProject() {
  download(JSON.stringify(job, null, 2), ".grain.json", "application/json");
}
function files() {
  popup(
    "Project",
    '<div class=row><input aria-label="Project name" id=project value="' +
      esc(job.name) +
      '"><button class=border onclick="renameJob()">Rename</button></div><br>' +
      [
        ["file-plus", "New blank project", "resetJob(false)"],
        ["folder-open", "Open project file", "$('upload').click()"],
        ["download", "Save project file", "downloadProject()"],
        ["box", "Load sample workbench", "resetJob(true)"],
        ["circle-help", "Controls & shortcuts", "help()"],
      ]
        .map(
          ([i, t, f]) =>
            '<button class=wide onclick="' +
            f +
            '">' +
            icon(i) +
            t +
            "</button>",
        )
        .join("") +
      "<p>Autosave keeps one project in this browser. Save a project file to move it to another device or keep a backup.</p>",
  );
}
function renameJob() {
  change(() => (job.name = $("project").value.trim() || job.name));
  modal.close();
}
function resetJob(example) {
  modal.close();
  mode = "select";
  change(() => (job = example ? sample() : blankProject()), true);
}
$("upload").onchange = async (e) => {
  let file = e.target.files[0];
  if (!file) return;
  try {
    let j = JSON.parse(await file.text());
    if (!valid(j)) throw Error();
    modal.close();
    mode = "select";
    change(() => (job = j), true);
  } catch {
    error("Choose a valid Grain JSON project.");
  }
  e.target.value = "";
};
const STUDIO_VERSION = "5.2.6";
function help() {
  popup(
    "Studio controls",
    "<p>For a miter, cross equal-thickness boards on the same plane, then select one and Ctrl-click the other. Choose the short or long end of each board. Alt-drag onto another board to stack instead. Shift-click toggles boards in Select mode. Shift-drag selects touched boards, including those behind others. Ctrl-click a second board to fit a joint. Hold Shift to bypass move and cut snapping.</p><p>Drag to orbit, right-drag to pan and scroll to zoom. On touch, use two fingers to zoom or pan.</p><p>Click a part, then use G to move or R to rotate. Drag a colored handle or enter exact coordinates. Y points up. X and Z locate the center of the blank. Y measures the bottom above the floor. In Move, drag a board directly onto a surface or drag empty space to orbit. Snapping applies to handles and uses 5° rotation steps. Hold Shift while rotating for 1° steps.</p><p>V selects. S scales length by dragging either orange end. D duplicates, C cuts, Delete removes, F fits the view. Ctrl / Cmd + Z undoes. Shift + Ctrl / Cmd + Z redoes.</p><p>Type inches as decimals or fractions like 3 1/2. Length follows local X, width Z, thickness Y. Change dimensions to trim a blank or use Split to keep both pieces.</p>",
    false,
    "v" + STUDIO_VERSION,
  );
}
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && mode === "cut" && !modal.open) {
    tool("select");
    return;
  }
  if (e.target.tagName === "INPUT") {
    if (e.key === "Enter") e.target.blur();
    return;
  }
  if (sizing) {
    if (e.key === "Escape") finishLength(true);
    return;
  }
  if (modal.open || gizmo.dragging || busyGesture()) return;
  if (e.key === "Escape" && mode === "cut") {
    tool("select");
    return;
  }

  let key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (key === "z" || key === "y") {
      e.preventDefault();
      historyStep(e.shiftKey || key === "y");
    }
    return;
  }
  if (e.target.tagName === "SELECT") return;
  ({
    v: () => tool("select"),
    g: () => tool("translate"),
    r: () => tool("rotate"),
    s: () => tool("scale"),
    c: () => cut(),
    d: duplicate,
    delete: removePart,
    f: () => fit(),
    escape: () => {
      panel();
      tool("select");
    },
  })[key]?.();
});
camera.position.set(80, 70, 110);
catalog();
refresh();
resize();
fit();
new ResizeObserver(resize).observe($("stage"));
