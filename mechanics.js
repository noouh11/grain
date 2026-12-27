// The two sloping edges bound a convex blank. Split a notch into three
// convex regions so a board can actually fit inside the opening.
function outline(o) {
  const x = o.l / 2,
    z = o.w / 2,
    a = o.w * Math.tan(o.a * rad),
    b = o.w * Math.tan(o.b * rad);
  return [
    [-x + Math.max(a, 0), -z],
    [x - Math.max(b, 0), -z],
    [x + Math.min(b, 0), z],
    [-x - Math.min(a, 0), z],
  ];
}
function solid(o) {
  let F = axes(o),
    poly = outline(o),
    [a, b, c, d] = poly,
    z = o.w / 2,
    w = o.n / 2;
  const polys = !o.n
    ? [poly]
    : [
        [a, [-w, -z], [-w, z], d],
        [[w, -z], b, c, [w, z]],
        [
          [-w, -z],
          [w, -z],
          [w, z - o.d],
          [-w, z - o.d],
        ],
      ];
  let shapes = polys.map((ps) => {
    let verts = ps.flatMap(([x, v]) =>
      [-1, 1].map((sign) =>
        new V(x, (sign * o.t) / 2, v).applyQuaternion(F.q).add(F.p),
      ),
    );
    let edges = [
      F.y,
      ...ps.map(([x, v], i) => {
        let next = ps[(i + 1) % ps.length];
        return new V(next[0] - x, 0, next[1] - v)
          .normalize()
          .applyQuaternion(F.q);
      }),
    ];
    let normals = [
      F.y,
      ...edges.slice(1).map((e) => new V().crossVectors(e, F.y)),
    ];
    return { verts, edges, normals };
  });
  return {
    F,
    o,
    shapes,
    box: new T.Box3().setFromPoints(shapes.flatMap((s) => s.verts)),
  };
}
function solidsTouch(a, b) {
  function separate(axis) {
    if (axis.lengthSq() < 1e-14) return false;
    axis.normalize();
    let a0 = Infinity,
      a1 = -Infinity,
      b0 = Infinity,
      b1 = -Infinity;
    for (let p of a.verts) {
      let v = p.dot(axis);
      a0 = Math.min(a0, v);
      a1 = Math.max(a1, v);
    }
    for (let p of b.verts) {
      let v = p.dot(axis);
      b0 = Math.min(b0, v);
      b1 = Math.max(b1, v);
    }
    return a1 <= b0 + 0.00008 || b1 <= a0 + 0.00008;
  }
  if (a.normals.some(separate) || b.normals.some(separate)) return false;
  for (let e of a.edges)
    for (let f of b.edges)
      if (separate(new V().crossVectors(e, f))) return false;
  return true;
}
function angledPair(a, b) {
  const A = a.F,
    B = b.F;
  return (
    !a.o.n &&
    !b.o.n &&
    Math.abs(a.o.t - b.o.t) < 0.002 &&
    Math.abs(A.y.dot(B.y)) > 0.99999999 &&
    Math.abs(A.x.dot(B.x)) < Math.cos(3 * rad) &&
    Math.abs(A.p.clone().sub(B.p).dot(A.y)) < 0.002
  );
}
function clash(a, b) {
  if (!a.box.intersectsBox(b.box)) return false;
  if (angledPair(a, b) && corner(a.o, b.o)) return false;
  return a.shapes.some((x) => b.shapes.some((y) => solidsTouch(x, y)));
}
function hitsOther(parts, others) {
  return parts.some((o) => {
    let a = solid(o);
    return others.some((b) => clash(a, b));
  });
}
function fixedSolids(parts) {
  let set = new Set(parts.map((o) => o.id));
  return job.parts.filter((o) => !set.has(o.id)).map(solid);
}
function checkEdit(before) {
  let old = new Map(before.parts.map((p) => [p.id, p])),
    different = job.parts.filter((o) => {
      let prev = old.get(o.id);
      return (
        !prev ||
        ["l", "w", "t", "a", "b", "n", "d", "p", "r"].some(
          (k) => String(o[k]) !== String(prev[k]),
        )
      );
    });
  if (!different.length) return false;
  for (let o of different) o.p[1] = Math.max(o.p[1], baseOffset(o));
  const rest = fixedSolids(different);
  for (let o of different) {
    let next = solid(o);
    if (rest.some((b) => clash(next, b))) return true;
    rest.push(next);
  }
  return false;
}
// Limit a translation to the last free point along the drag. Rotations
// retain the last valid orientation if the new pose would enter solid wood.
function constrain(members, rotate, state) {
  const parts = members.map(({ m }) => m.userData.part);
  state.solids ??= fixedSolids(parts);
  const desired = members.map(({ m }, i) => ({
    ...parts[i],
    p: m.position.toArray(),
    r: rotate
      ? m.rotation
          .toArray()
          .slice(0, 3)
          .map((x) => fmt(x / rad))
      : parts[i].r,
  }));
  let low = Math.min(...desired.map((o) => o.p[1] - baseOffset(o)));
  if (low < 0) for (let o of desired) o.p[1] -= low;
  if (!hitsOther(desired, state.solids)) return;
  let lo = 0,
    hi = 1;
  if (
    desired.every((o, i) =>
      o.r.every((v, j) => Math.abs(parts[i].r[j] - v) < 0.0001),
    )
  ) {
    for (let n = 0; n < 19; n++) {
      let f = (lo + hi) / 2;
      let trial = desired.map((o, i) => ({
        ...o,
        p: o.p.map((x, j) => parts[i].p[j] + (x - parts[i].p[j]) * f),
      }));
      if (hitsOther(trial, state.solids)) hi = f;
      else lo = f;
    }
  }
  members.forEach(({ m }, i) => {
    m.position.fromArray(parts[i].p).lerp(new V(...desired[i].p), lo);
    m.rotation.set(...parts[i].r.map((x) => x * rad));
  });
}
let sizing = null;
function lengthPose(o, length, side) {
  let n = clone(o);
  n.l = fmt(length);
  offset(n, (side * (n.l - o.l)) / 2, 0, 0);
  return n;
}
function validLength(o, blocks) {
  return (
    o.l >= 0.0625 &&
    o.l <= 1000 &&
    shapeOK(o) &&
    o.p[1] >= baseOffset(o) - 0.00001 &&
    !hitsOther([o], blocks)
  );
}
function lengthHandles() {
  let o = selected(),
    el = $("lengthTool");
  if (!el) return;
  el.hidden = mode !== "scale" || !o || o.hidden || ids().length !== 1;
  if (el.hidden) return;
  let { p, x } = axes(o);
  for (let side of [-1, 1]) {
    let v = p
      .clone()
      .addScaledVector(x, (side * o.l) / 2)
      .project(camera);
    let button = $(side === 1 ? "endPlus" : "endMinus");
    button.style.left = (v.x + 1) * 50 + "%";
    button.style.top = (1 - v.y) * 50 + "%";
  }
  $("measure").textContent =
    tape(o.l) + "″" + (fits(o) ? "" : " · exceeds stock");
}
function startLength(e, side) {
  e.preventDefault();
  e.stopPropagation();
  let o = selected(),
    { x, p } = axes(o);
  let dir = camera.position.clone().sub(p).normalize();
  dir.addScaledVector(x, -dir.dot(x));
  if (dir.lengthSq() < 0.0001) return toast("Orbit to see both ends");
  let plane = new T.Plane().setFromNormalAndCoplanarPoint(dir.normalize(), p);
  let start = pointerRay(e).ray.intersectPlane(plane, new V());
  if (!start) return;
  sizing = {
    pointer: e.pointerId,
    side,
    plane,
    start,
    x,
    original: clone(o),
    blocks: fixedSolids([o]),
    saved: false,
  };
  e.currentTarget.setPointerCapture(e.pointerId);
}
function stretch(e) {
  let s = sizing;
  if (!s || e.pointerId !== s.pointer) return;
  let p = pointerRay(e).ray.intersectPlane(s.plane, new V());
  if (!p) return;
  let length = s.original.l + s.side * p.sub(s.start).dot(s.x),
    step = e.shiftKey ? 0 : +$("snap").value;
  if (step) length = Math.round(length / step) * step;
  length = T.MathUtils.clamp(length, 0.0625, 1000);
  let candidate = lengthPose(s.original, length, s.side);
  if (!validLength(candidate, s.blocks)) {
    let a = selected().l,
      b = length;
    for (let i = 0; i < 20; i++) {
      let mid = (a + b) / 2;
      if (validLength(lengthPose(s.original, mid, s.side), s.blocks)) a = mid;
      else b = mid;
    }
    candidate = lengthPose(s.original, a, s.side);
  }
  if (candidate.l === selected().l) return;
  if (!s.saved) {
    remember();
    s.saved = true;
  }
  Object.assign(selected(), candidate);
  $("l").value = candidate.l;
  for (let i = 0; i < 3; i++)
    $("p" + i).value = i === 1 ? heightOf(candidate) : candidate.p[i];
  build();
}
function finishLength(cancel = false) {
  if (!sizing) return;
  if (cancel && sizing.saved) job = past.pop();
  sizing = null;
  refresh();
}
window.addEventListener("pointermove", stretch);
window.addEventListener("pointerup", (e) => {
  if (sizing?.pointer === e.pointerId) finishLength();
});
window.addEventListener("pointercancel", () => finishLength(true));
window.addEventListener("blur", () => finishLength());
