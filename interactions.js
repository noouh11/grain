// Selection is ordered. The last picked part is the transform pivot.
function ids() {
  const s =
    Array.isArray(job.multi) && job.multi.at(-1) === job.sel
      ? job.multi
      : [job.sel];
  return [
    ...new Set(s.filter((id) => id && job.parts.some((o) => o.id === id))),
  ];
}
function selection(arr) {
  job.multi = [...new Set(arr)];
  job.sel = job.multi.at(-1) || null;
}
function chosen() {
  return ids().map((id) => job.parts.find((o) => o.id === id));
}
function meshes() {
  return group.children.filter((m) => ids().includes(m.userData.part.id));
}
function choose(id, event = {}) {
  if (mode === "cut") endCut();
  let ctrl = event.ctrlKey || event.metaKey,
    toggle = mode === "select" && (event.shiftKey || ctrl);
  let s = ids();
  if (toggle && id) {
    if (s.includes(id)) {
      if (!(ctrl && s.length === 1)) s = s.filter((x) => x !== id);
    } else s = [...s, id];
    selection(s);
  } else selection(id ? [id] : []);
  refresh();
  $("tree").querySelector(".active")?.scrollIntoView({ block: "nearest" });
  if (ctrl && toggle && ids().length === 2) joinSelected();
}
function duplicate() {
  let set = chosen();
  if (!set.length) return toast("Select a part first");
  let box = new T.Box3();
  meshes().forEach((m) => box.expandByObject(m, true));
  let dz = box.isEmpty() ? set[0].w + 1 : fmt(box.max.z - box.min.z + 1);
  change(() => {
    let copies = set.map((o) => {
      let n = clone(o);
      n.id = uid();
      n.name += " copy";
      n.p[2] += dz;
      return n;
    });
    job.parts.push(...copies);
    selection(copies.map((n) => n.id));
  });
}
function removePart() {
  let set = ids();
  if (!set.length) return toast("Select a part first");
  change(() => {
    job.parts = job.parts.filter((o) => !set.includes(o.id));
    selection([]);
  });
}
function rayAt(e) {
  let rect = canvas.getBoundingClientRect(),
    ray = new T.Raycaster();
  ray.setFromCamera(
    {
      x: (2 * (e.clientX - rect.left)) / rect.width - 1,
      y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
    },
    camera,
  );
  return ray.intersectObjects(group.children, false)[0];
}
// Exact screen-space triangle vs rectangle test, including partial crossings.
function touches(m, rect) {
  let a = m.geometry.attributes.position;
  const project = (i) =>
    new V()
      .fromBufferAttribute(a, i)
      .applyMatrix4(m.matrixWorld)
      .project(camera);
  for (let i = 0; i < a.count; i += 3) {
    let tri = [project(i), project(i + 1), project(i + 2)];
    if (tri.every((p) => p.z > 1 || p.z < -1)) continue;
    let normals = [
      [1, 0],
      [0, 1],
      ...tri.map((p, j) => [
        p.y - tri[(j + 1) % 3].y,
        tri[(j + 1) % 3].x - p.x,
      ]),
    ];
    if (
      normals.every(([x, y]) => {
        let t = tri.map((p) => p.x * x + p.y * y),
          r = rect.map((p) => p.x * x + p.y * y);
        return (
          Math.min(...t) <= Math.max(...r) && Math.max(...t) >= Math.min(...r)
        );
      })
    )
      return true;
  }
  return false;
}
let boxStart = null,
  clickStart = null,
  shift = false,
  dragState = null;
function setShift(on) {
  shift = on;
  snapping();
  $("snap").classList.toggle("off", on && mode === "translate");
}
window.addEventListener("keydown", (e) => {
  if (e.key === "Shift") setShift(true);
});
window.addEventListener("keyup", (e) => {
  if (e.key === "Shift") setShift(false);
});
window.addEventListener("blur", () => {
  setShift(false);
  cancelBox();
});
function snapping() {
  let step = shift ? 0 : +$("snap").value;
  gizmo.setTranslationSnap(step || null);
  gizmo.setRotationSnap(shift ? rad : step ? 5 * rad : null);
}
function cancelBox() {
  if (boxStart) {
    boxStart = null;
    $("marquee").hidden = true;
    orbit.enabled = true;
  }
}
function bounds(m) {
  m.updateMatrixWorld(true);
  let box = new T.Box3(),
    p = m.geometry.attributes.position,
    v = new V();
  for (let i = 0; i < p.count; i++)
    box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  return box;
}
function edgeCorrection(boxes, targets, axis, tolerance) {
  let best = tolerance,
    answer = 0;
  for (let b of boxes)
    for (let t of targets) {
      if (
        ["x", "y", "z"].some(
          (k) =>
            k !== axis &&
            (b.max[k] < t.min[k] - tolerance ||
              b.min[k] > t.max[k] + tolerance),
        )
      )
        continue;
      for (let i of ["min", "max"])
        for (let j of ["min", "max"]) {
          let d = t[i][axis] - b[j][axis];
          if (Math.abs(d) < best) {
            best = Math.abs(d);
            answer = d;
          }
        }
    }
  return answer;
}
function transforms() {
  snapping();
  gizmo.addEventListener("change", render);
  gizmo.addEventListener("dragging-changed", (e) => {
    orbit.enabled = !e.value;
    if (e.value) {
      remember();
      let members = meshes(),
        pivot = gizmo.object;
      dragState = {
        start: pivot.position.clone(),
        inv: pivot.quaternion.clone().invert(),
        members: members.map((m) => ({
          m,
          p: m.position.clone(),
          q: m.quaternion.clone(),
        })),
        targets: group.children.filter((m) => !members.includes(m)).map(bounds),
      };
    } else if (dragState) {
      dragState = null;
      save();
      inspect();
    }
  });
  gizmo.addEventListener("objectChange", () => {
    if (!dragState) return;
    let pivot = gizmo.object,
      { start, inv, members, targets } = dragState;
    if (mode === "rotate" && shift) {
      const r = pivot.rotation;
      r.set(...[r.x, r.y, r.z].map((v) => Math.round(v / rad) * rad));
    }
    if (mode === "rotate") pivot.position.copy(start);
    if (
      mode === "translate" &&
      !shift &&
      +$("snap").value &&
      gizmo.axis?.includes("Y")
    ) {
      let step = +$("snap").value,
        base = baseOffset(pivot.userData.part);
      let raw = start.y + gizmo._offset.y;
      pivot.position.y = base + Math.round((raw - base) / step) * step;
    }
    let dq = pivot.quaternion.clone().multiply(inv);
    for (let { m, p, q } of members)
      if (m !== pivot) {
        m.position.copy(p).sub(start).applyQuaternion(dq).add(pivot.position);
        m.quaternion.copy(dq).multiply(q);
      }
    if (mode === "translate" && !shift && +$("snap").value) {
      let boxes = members.map(({ m }) => bounds(m)),
        tolerance = Math.min(
          1,
          Math.max(0.16, pivot.position.distanceTo(camera.position) * 0.0035),
        );
      for (let k of ["x", "y", "z"])
        if (gizmo.axis?.includes(k.toUpperCase())) {
          let amount = edgeCorrection(boxes, targets, k, tolerance);
          for (let { m } of members) m.position[k] += amount;
        }
    }
    constrain(members, mode === "rotate", dragState);
    syncParts(members, mode === "rotate");
    render();
  });
}
function picking() {
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      setShift(e.shiftKey);
      clickStart = null;
      if (e.button !== 0) return;
      if (mode === "select" && e.shiftKey) {
        e.stopImmediatePropagation();
        orbit.enabled = false;
        canvas.setPointerCapture(e.pointerId);
        boxStart = { x: e.clientX, y: e.clientY };
        return;
      }
      if (mode === "cut" && rayAt(e)) {
        e.stopImmediatePropagation();
        setCutFromPointer(e, true);
        return;
      }
    },
    true,
  );
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button === 0 && !gizmo.dragging) clickStart = [e.clientX, e.clientY];
  });
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.shiftKey !== shift) setShift(e.shiftKey);
      if (mode === "cut" && !e.buttons && e.pointerType !== "touch")
        setCutFromPointer(e, false);
      if (!boxStart) return;
      let r = canvas.getBoundingClientRect(),
        el = $("marquee");
      el.hidden = false;
      Object.assign(el.style, {
        left: Math.min(boxStart.x, e.clientX) - r.left + "px",
        top: Math.min(boxStart.y, e.clientY) - r.top + "px",
        width: Math.abs(boxStart.x - e.clientX) + "px",
        height: Math.abs(boxStart.y - e.clientY) + "px",
      });
    },
    true,
  );
  canvas.addEventListener("pointercancel", cancelBox);
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (!boxStart) return;
      e.stopImmediatePropagation();
      let { x, y } = boxStart;
      cancelBox();
      if (Math.hypot(x - e.clientX, y - e.clientY) < 4) {
        choose(rayAt(e)?.object.userData.part.id, { shiftKey: true });
        return;
      }
      let r = canvas.getBoundingClientRect(),
        rect = [x, e.clientX].flatMap((a) =>
          [y, e.clientY].map((b) => ({
            x: ((a - r.left) * 2) / r.width - 1,
            y: 1 - ((b - r.top) * 2) / r.height,
          })),
        );
      let hits = group.children
        .filter((m) => touches(m, rect))
        .map((m) => m.userData.part.id);
      selection(e.ctrlKey || e.metaKey ? [...ids(), ...hits] : hits);
      refresh();
    },
    true,
  );
  canvas.addEventListener("pointerup", (e) => {
    if (
      !clickStart ||
      mode === "cut" ||
      Math.hypot(e.clientX - clickStart[0], e.clientY - clickStart[1]) > 4
    )
      return;
    choose(rayAt(e)?.object.userData.part.id, e);
    clickStart = null;
  });
}
