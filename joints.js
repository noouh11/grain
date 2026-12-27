// Intersect the board centerlines in the common face plane, choosing either
// arm of each board. The two strip boundaries determine a shared seam.
function axes(o) {
  let q = new T.Quaternion().setFromEuler(
    new T.Euler(...o.r.map((v) => v * rad)),
  );
  return {
    q,
    p: new V(...o.p),
    x: new V(1, 0, 0).applyQuaternion(q),
    y: new V(0, 1, 0).applyQuaternion(q),
    z: new V(0, 0, 1).applyQuaternion(q),
  };
}
function corner(a, b, target, flipA = false, flipB = false) {
  let A = axes(a),
    B = axes(b),
    delta = B.p.clone().sub(A.p);
  if (
    a.n ||
    b.n ||
    Math.abs(A.y.dot(B.y)) < 0.99999999 ||
    Math.abs(delta.dot(A.y)) > 0.002 ||
    Math.abs(a.t - b.t) > 0.002
  )
    return null;
  for (let axis of [A.x, A.z, B.x, B.z]) {
    let extent = (F, o) =>
      (Math.abs(axis.dot(F.x)) * o.l + Math.abs(axis.dot(F.z)) * o.w) / 2;
    if (Math.abs(delta.dot(axis)) > extent(A, a) + extent(B, b) + 0.00001)
      return null;
  }
  let c = A.x.dot(B.x),
    den = 1 - c * c;
  if (den < 1e-7) return null;
  let ta = (delta.dot(A.x) - c * delta.dot(B.x)) / den,
    tb = ta * c - delta.dot(B.x);
  let sa = ta > 0 ? -1 : 1,
    sb = tb > 0 ? -1 : 1;
  if (flipA) sa *= -1;
  if (flipB) sb *= -1;
  let u = A.x.clone().multiplyScalar(sa),
    v = B.x.clone().multiplyScalar(sb);
  let angle = Math.acos(T.MathUtils.clamp(u.dot(v), -1, 1)) / rad;
  let pivot = A.p.clone().addScaledVector(A.x, ta);
  if (target !== undefined) {
    let turn = new T.Quaternion().setFromAxisAngle(
      new V().crossVectors(u, v).normalize(),
      (target - angle) * rad,
    );
    v.applyQuaternion(turn);
    B.q.premultiply(turn);
    B.z.applyQuaternion(turn);
    angle = target;
  }
  let shortened = false,
    sin = Math.sin(angle * rad),
    cos = Math.cos(angle * rad);
  function trim(o, other, F, axis, cross, t, sign) {
    let inset = (other.w + cos * o.w) / (2 * sin),
      outer = Math.abs(inset),
      far = o.l / 2 - sign * t;
    if (Math.abs(t) - o.l / 2 > outer + 0.001) return null;
    // An intersection near the end of a full stock board can require more
    // length than exists. Keep the joint and trim the opposite square end.
    if (far + outer > o.s.l) {
      if (o[sign === 1 ? "b" : "a"]) return null;
      shortened = true;
      far = o.s.l - outer;
    }
    if (outer >= far - 0.00001) return null;
    let n = clone(o);
    n.l = fmt(far + outer);
    n.p = pivot
      .clone()
      .addScaledVector(axis, (far - outer) / 2)
      .toArray()
      .map(fmt);
    n.r = new T.Euler()
      .setFromQuaternion(F.q)
      .toArray()
      .slice(0, 3)
      .map((x) => fmt(x / rad));
    n[sign === 1 ? "a" : "b"] = fmt(
      (-Math.sign(cross.dot(F.z)) * Math.atan2(2 * inset, o.w)) / rad,
    );
    return shapeOK(n) && fits(n) ? n : null;
  }
  let parts = [trim(a, b, A, u, v, ta, sa), trim(b, a, B, v, u, tb, sb)];
  if (parts.some((o) => !o)) return null;
  return { parts, angle, kind: "Miter", shortened, sa, sb, pivot };
}
// For parallel ends and T joints, clip the second centerline against the first
// blank. Only accept a square end fully supported by a flat face.
function butt(a, b) {
  if (a.a || a.b || a.n || b.n) return null;
  let A = axes(a),
    B = axes(b),
    inv = A.q.clone().invert(),
    axis = B.x.clone().applyQuaternion(inv);
  let key = ["x", "y", "z"].find((k) => Math.abs(axis[k]) > 1 - 1e-10);
  if (!key) return null;
  let local = B.p.clone().sub(A.p).applyQuaternion(inv),
    half = new V(a.l / 2, a.t / 2, a.w / 2);
  let side = Math.sign(local[key]) || 1,
    gap = Math.abs(local[key]) - half[key];
  if (gap > b.l / 2 + 0.001 || gap <= -b.l / 2 + 0.001) return null;
  for (let sy of [-1, 1])
    for (let sz of [-1, 1]) {
      let p = local.clone().add(
        B.y
          .clone()
          .multiplyScalar((b.t / 2) * sy)
          .addScaledVector(B.z, (b.w / 2) * sz)
          .applyQuaternion(inv),
      );
      if (
        ["x", "y", "z"].some(
          (k) => k !== key && Math.abs(p[k]) > half[k] + 0.001,
        )
      )
        return null;
    }
  let n = clone(b),
    sign = side * Math.sign(axis[key]);
  n.l = fmt(b.l / 2 + gap);
  offset(n, (sign * (b.l - n.l)) / 2, 0, 0);
  n[sign > 0 ? "a" : "b"] = 0;
  return shapeOK(n) ? { parts: [a, n], kind: "Flush joint" } : null;
}
function applyJoin(result) {
  if (!result || !valid({ ...job, parts: result.parts }))
    return toast("No matching joint at this angle");
  if (result.shortened) {
    popup(
      "Keep this joint within the stock?",
      '<p>The miter needs more wood than the stock allows. Keeping this intersection will pull the opposite end of one or both boards inward.</p><div class=row><button onclick="modal.close()">Cancel</button><button id=shorten class=primary>Fit within stock</button></div>',
    );
    $("shorten").onclick = () => applyJoin({ ...result, shortened: false });
    return;
  }
  if (modal.open) modal.close();
  change(() => {
    for (let p of result.parts)
      Object.assign(
        job.parts.find((o) => o.id === p.id),
        p,
      );
  });
  toast(
    result.kind +
      (result.angle ? " · " + fmt(result.angle) + "°" : "") +
      " · Ctrl+Z to undo",
  );
}
function joinSelected() {
  let [a, b] = chosen();
  if (!a || !b || a.hidden || b.hidden)
    return toast("Select two visible boards");
  previewJoint(a, b);
}
function previewJoint(a, b, flipA, flipB) {
  const options = [
    [true, true],
    [false, false],
    [true, false],
    [false, true],
  ]
    .map(([x, y]) => ({ x, y, plan: corner(a, b, undefined, x, y) }))
    .filter((v) => v.plan);
  const square = butt(a, b);
  if (!options.length) {
    if (square) return applyJoin(square);
    return toast("Cross two flat, unnotched boards of the same thickness.");
  }
  const pick =
      options.find((v) => v.x === flipA && v.y === flipB) || options[0],
    { plan, x, y } = pick;
  const near = [
    15, 22.5, 30, 45, 60, 75, 90, 105, 120, 135, 150, 157.5, 165,
  ].find(
    (v) => Math.abs(plan.angle - v) <= 3 && Math.abs(plan.angle - v) > 0.0001,
  );
  let suggested = near && corner(a, b, near, x, y);
  // Project onto the board plane using the current camera orientation.
  let A = axes(a),
    right = new V(1, 0, 0).applyQuaternion(camera.quaternion);
  right.addScaledVector(A.y, -right.dot(A.y));
  if (right.lengthSq() < 0.0001) right = A.x.clone();
  right.normalize();
  let down = new V().crossVectors(A.y, right).normalize();
  if (down.dot(new V(0, -1, 0).applyQuaternion(camera.quaternion)) < 0)
    down.negate();
  let project = (p) => [p.dot(right), p.dot(down)];
  function points(o) {
    let F = axes(o);
    return outline(o).map(([l, w]) =>
      project(F.p.clone().addScaledVector(F.x, l).addScaledVector(F.z, w)),
    );
  }
  let all = [a, b, ...plan.parts].map(points),
    xs = all.flat().map((p) => p[0]),
    ys = all.flat().map((p) => p[1]);
  let dx = Math.min(...xs),
    dy = Math.min(...ys),
    w = Math.max(...xs) - dx,
    h = Math.max(...ys) - dy,
    k = Math.min(350 / w, 175 / h);
  let screen = ([u, v]) => [
    200 + (u - dx - w / 2) * k,
    105 + (v - dy - h / 2) * k,
  ];
  let svg =
    '<svg class="jointDiagram" viewBox="0 0 400 210" aria-label="Preview of retained ends">';
  all.forEach(
    (arr, i) =>
      (svg +=
        '<polygon points="' +
        arr.map((p) => screen(p).join(",")).join(" ") +
        '" fill="' +
        (i < 2 ? "#e4e6e9" : i === 2 ? "#ffbe86" : "#9cd3c2") +
        '" stroke="' +
        (i < 2 ? "#a2a7ad" : i === 2 ? "#c75511" : "#247a63") +
        '" stroke-width="1.3"/>'),
  );
  plan.parts.forEach((o, i) => {
    let [cx, cy] = screen(project(axes(o).p));
    svg +=
      '<circle cx="' +
      cx +
      '" cy="' +
      cy +
      '" r="9" fill="' +
      (i ? "#247a63" : "#bd500d") +
      '"/><text x="' +
      cx +
      '" y="' +
      (cy + 4) +
      '" text-anchor="middle" fill="white" font-size="11">' +
      (i ? "B" : "A") +
      "</text>";
  });
  function choices(i, flipped) {
    return (
      '<div class="jointChoice"><div><b>' +
      (i ? "B" : "A") +
      " · " +
      esc(i ? b.name : a.name) +
      "</b><small>" +
      tape(plan.parts[i].l) +
      "″ finished blank</small></div><nav>" +
      [true, false]
        .map((f) => {
          let v = options.find((v) =>
            i ? v.y === f && v.x === x : v.x === f && v.y === y,
          );
          return (
            '<button id="choice' +
            i +
            Number(f) +
            '" ' +
            (!v ? "disabled" : "") +
            ' class="' +
            (flipped === f ? "active" : "") +
            '">' +
            (f ? "Short" : "Long") +
            "</button>"
          );
        })
        .join("") +
      "</nav></div>"
    );
  }
  popup(
    "Choose miter ends",
    svg +
      "</svg><p>Color shows what stays. Gray shows what gets cut away.</p>" +
      choices(0, x) +
      choices(1, y) +
      (suggested
        ? "<p>These boards meet at " +
          +plan.angle.toFixed(2) +
          "°. Rotate B to make a " +
          near +
          "° corner?</p>"
        : "<p>Corner angle · " + +plan.angle.toFixed(2) + "°</p>") +
      '<div class="row jointActions">' +
      (square ? '<button id="butt">Flush joint</button>' : "") +
      '<em></em><button onclick="modal.close()">Cancel</button><button id="exact" class="' +
      (suggested ? "border" : "primary") +
      '">' +
      (suggested ? "Keep angle" : "Apply miter") +
      "</button>" +
      (suggested
        ? "<button class=primary id=aligned>Use " + near + "°</button>"
        : "") +
      "</div>",
  );
  for (let i of [0, 1])
    for (let f of [true, false])
      $("choice" + i + Number(f)).onclick = () =>
        previewJoint(a, b, i ? x : f, i ? f : y);
  $("exact").onclick = () => applyJoin(plan);
  if (suggested) $("aligned").onclick = () => applyJoin(suggested);
  if (square) $("butt").onclick = () => applyJoin(square);
}
