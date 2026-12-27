// Project files store blank centers. Show bottom clearance as the vertical coordinate.
function support(o, q, normal) {
  const n = normal.clone().applyQuaternion(q.clone().invert());
  const x = o.l / 2,
    z = o.w / 2,
    a = o.w * Math.tan(o.a * rad),
    b = o.w * Math.tan(o.b * rad);
  return (
    (Math.abs(n.y) * o.t) / 2 -
    Math.min(
      (-x + Math.max(0, a)) * n.x - z * n.z,
      (x - Math.max(0, b)) * n.x - z * n.z,
      (-x - Math.min(0, a)) * n.x + z * n.z,
      (x + Math.min(0, b)) * n.x + z * n.z,
    )
  );
}
function baseOffset(o) {
  const q = new T.Quaternion().setFromEuler(
    new T.Euler(...o.r.map((x) => x * rad)),
  );
  return support(o, q, new V(0, 1, 0));
}
function heightOf(o) {
  return fmt(Math.max(0, o.p[1] - baseOffset(o)));
}
function syncParts(members, rotate) {
  let low = Infinity;
  for (let { m } of members) {
    let o = m.userData.part;
    if (rotate)
      o.r = m.rotation
        .toArray()
        .slice(0, 3)
        .map((x) => fmt(x / rad));
    low = Math.min(low, m.position.y - baseOffset(o));
  }
  for (let { m } of members) {
    let o = m.userData.part;
    if (low < 0) m.position.y -= low;
    o.p = m.position.toArray().map(fmt);
    o.p[1] = Math.max(baseOffset(o), o.p[1]);
    m.position.fromArray(o.p);
    if (o === selected())
      for (let k of ["p", "r"])
        o[k].forEach((v, i) => {
          let input = $(k + i);
          if (input) input.value = k === "p" && i === 1 ? heightOf(o) : v;
        });
  }
}
let gesture = null;
function busyGesture() {
  return !!gesture;
}
function pointerRay(e) {
  const rect = canvas.getBoundingClientRect(),
    r = new T.Raycaster();
  r.setFromCamera(
    {
      x: (2 * (e.clientX - rect.left)) / rect.width - 1,
      y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
    },
    camera,
  );
  return r;
}
function startBoard(e, hit) {
  let id = hit.object.userData.part.id;
  if (!ids().includes(id)) choose(id);
  const members = meshes().map((m) => ({
      m,
      p: m.position.clone(),
      q: m.quaternion.clone(),
    })),
    anchor = members.find((v) => v.m.userData.part.id === id);
  gesture = {
    type: "board",
    id: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    members,
    anchor,
    grab: hit.point.clone().sub(anchor.p),
    targets: group.children.filter((m) => !members.some((a) => a.m === m)),
  };
  canvas.setPointerCapture(e.pointerId);
  canvas.style.cursor = "grabbing";
}
function surfaceDrag(e, g) {
  const ray = pointerRay(e),
    hit = ray.intersectObjects(g.targets, false)[0],
    up = new V(0, 1, 0);
  // At a crossing, slide along the target center plane instead of stacking.
  // Alt explicitly requests stacking even when a miter is possible.
  if (hit && !e.altKey && g.members.length === 1) {
    const o = g.anchor.m.userData.part,
      b = hit.object.userData.part,
      F = axes(b);
    const test = {
      ...o,
      p: g.anchor.p.toArray(),
      r: new T.Euler()
        .setFromQuaternion(g.anchor.q)
        .toArray()
        .slice(0, 3)
        .map((x) => x / rad),
    };
    if (angledPair(solid(test), solid(b))) {
      const plane = new T.Plane().setFromNormalAndCoplanarPoint(F.y, F.p);
      const point = ray.ray.intersectPlane(plane, new V());
      if (point) {
        const dest = point.sub(g.grab.clone().projectOnPlane(F.y)),
          step = e.shiftKey ? 0 : +$("snap").value;
        if (step)
          for (let k of ["x", "y", "z"])
            if (Math.abs(F.y[k]) < 1e-8)
              dest[k] = Math.round(dest[k] / step) * step;
        test.p = dest.toArray();
        if (corner(test, b)) {
          if (!g.moved) {
            remember();
            g.moved = true;
          }
          g.anchor.m.position.copy(dest);
          g.anchor.m.quaternion.copy(g.anchor.q);
          constrain(g.members, true, g);
          syncParts(g.members, true);
          g.tilted = false;
          render();
          return;
        }
      }
    }
  }
  let normal = hit
    ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    : up;
  let point = hit
    ? hit.point
    : ray.ray.intersectPlane(new T.Plane(up, 0), new V());
  if (
    !point ||
    point.distanceTo(camera.position) >
      Math.min(
        9000,
        Math.max(1000, 12 * camera.position.distanceTo(orbit.target)),
      )
  )
    return;
  if (!g.moved) {
    remember();
    g.moved = true;
  }
  const { anchor, members } = g;
  // Keep the starting orientation on the ground. For an inclined target,
  // bring the nearest face of the grabbed board parallel to the target.
  let turn = new T.Quaternion();
  if (hit && members.length === 1) {
    let local = normal.clone().applyQuaternion(anchor.q.clone().invert()),
      idx = 0;
    for (let i of [1, 2])
      if (Math.abs(local.getComponent(i)) > Math.abs(local.getComponent(idx)))
        idx = i;
    let face = new V()
      .setComponent(idx, Math.sign(local.getComponent(idx)))
      .applyQuaternion(anchor.q);
    turn.setFromUnitVectors(face, normal);
  }
  const dest = point.clone().sub(g.grab.clone().applyQuaternion(turn));
  let min = Infinity;
  for (let { m, p, q } of members) {
    m.quaternion.copy(turn).multiply(q);
    m.position.copy(p).sub(anchor.p).applyQuaternion(turn).add(dest);
    min = Math.min(
      min,
      m.position.dot(normal) - support(m.userData.part, m.quaternion, normal),
    );
  }
  const step = e.shiftKey ? 0 : +$("snap").value;
  const slide = new V();
  if (step)
    for (let axis of ["x", "y", "z"])
      if (Math.abs(normal[axis]) < 1e-7) {
        const val =
          anchor.m.position[axis] -
          (axis === "y"
            ? support(anchor.m.userData.part, anchor.m.quaternion, up)
            : 0);
        slide[axis] = Math.round(val / step) * step - val;
      }
  slide.addScaledVector(normal, point.dot(normal) - min - slide.dot(normal));
  for (let { m } of members) m.position.add(slide);
  if (step && hit) {
    const boxes = members.map((v) => bounds(v.m)),
      target = bounds(hit.object),
      tol = Math.min(
        1,
        Math.max(0.16, camera.position.distanceTo(point) * 0.0035),
      );
    for (let axis of ["x", "y", "z"])
      if (Math.abs(normal[axis]) < 1e-7) {
        let correction = edgeCorrection(boxes, [target], axis, tol);
        for (let { m } of members) m.position[axis] += correction;
      }
  }
  constrain(members, !!hit || g.tilted, g);
  syncParts(members, !!hit || g.tilted);
  g.tilted = !!hit;
  render();
}
function updateCamera(g, dx, dy) {
  let v = camera.position.clone().sub(orbit.target),
    height = canvas.clientHeight;
  if (g.pan) {
    const scale = (2 * v.length() * Math.tan((camera.fov * rad) / 2)) / height;
    orbit.target.add(
      new V(-dx * scale, dy * scale, 0).applyQuaternion(camera.quaternion),
    );
  } else {
    let s = new T.Spherical().setFromVector3(v);
    s.theta -= (dx * 2 * Math.PI) / height;
    s.phi = T.MathUtils.clamp(
      s.phi - (dy * 2 * Math.PI) / height,
      0.00001,
      Math.PI - 0.00001,
    );
    v.setFromSpherical(s);
  }
  camera.position.copy(orbit.target).add(v);
  $("view").value = "Perspective";
  orbit.update();
}
function finishGesture(e, cancel = false) {
  let g = gesture;
  if (!g) return;
  gesture = null;
  if (canvas.hasPointerCapture(g.id)) canvas.releasePointerCapture(g.id);
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  canvas.style.cursor = mode === "cut" ? "crosshair" : "";
  if (g.type === "board") {
    if (g.moved) {
      if (cancel) {
        job = past.pop();
        refresh();
      } else {
        save();
        inspect();
        render();
      }
    }
  } else if (!cancel && !g.moved && g.button === 0 && mode !== "cut")
    choose(g.pick, e);
}
function lockCamera(g) {
  if (g.requested) return;
  g.requested = true;
  canvas.style.cursor = "none";
  try {
    canvas.requestPointerLock?.()?.catch(() => {});
  } catch {}
}
function installGestures() {
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (gesture) {
        e.stopImmediatePropagation();
        return;
      }
      if (mode === "select" && e.shiftKey && e.button === 0) return;
      const hit = rayAt(e);
      if (e.button === 0 && mode === "cut" && hit) return;
      if (e.button === 0 && gizmo.object && gizmo.enabled) {
        gizmo.pointerHover(gizmo._getPointer(e));
        if (gizmo.axis && (!hit || gizmo.axis !== "XYZ")) return;
      }
      if (e.button === 0 && mode === "translate" && hit) {
        e.stopImmediatePropagation();
        clickStart = null;
        startBoard(e, hit);
        return;
      }
      if (e.pointerType !== "mouse" || (e.button !== 0 && e.button !== 2))
        return;
      e.stopImmediatePropagation();
      clickStart = null;
      gesture = {
        type: "view",
        id: e.pointerId,
        button: e.button,
        pan: e.button === 2 || (e.shiftKey && mode !== "translate"),
        x: e.clientX,
        y: e.clientY,
        pick: hit?.object.userData.part.id || null,
        ctrl: e.ctrlKey || e.metaKey,
      };
      canvas.setPointerCapture(e.pointerId);
      if (!hit || e.button === 2) lockCamera(gesture);
    },
    true,
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      const g = gesture;
      if (!g || g.id !== e.pointerId) return;
      e.stopImmediatePropagation();
      if (g.type === "board") {
        if (
          !g.moved &&
          Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < 3
        )
          return;
        surfaceDrag(e, g);
      }
    },
    true,
  );
  // Locked mouse deltas keep the camera moving even at the display boundary.
  window.addEventListener(
    "mousemove",
    (e) => {
      let g = gesture;
      if (!g || g.type !== "view") return;
      const locked = document.pointerLockElement === canvas;
      let dx = locked ? e.movementX : e.clientX - g.x,
        dy = locked ? e.movementY : e.clientY - g.y;
      if (!g.moved) {
        if (locked) {
          g.sumX = (g.sumX || 0) + dx;
          g.sumY = (g.sumY || 0) + dy;
          dx = g.sumX;
          dy = g.sumY;
        }
        if (Math.hypot(dx, dy) < 3) return;
        g.moved = true;
        lockCamera(g);
      }
      g.x = e.clientX;
      g.y = e.clientY;
      if (dx || dy) updateCamera(g, dx, dy);
    },
    true,
  );
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) {
      if (gesture?.type === "view") gesture.locked = true;
      else document.exitPointerLock();
    } else if (gesture?.locked) finishGesture(null, true);
  });
  window.addEventListener(
    "pointerup",
    (e) => {
      if (gesture && e.pointerId === gesture.id) {
        e.stopImmediatePropagation();
        finishGesture(e);
      }
    },
    true,
  );
  window.addEventListener(
    "mouseup",
    (e) => {
      if (gesture?.type === "view") finishGesture(e);
    },
    true,
  );
  window.addEventListener("pointercancel", (e) => {
    if (gesture?.id === e.pointerId) finishGesture(e, true);
  });
  window.addEventListener("blur", () => finishGesture(null, true));
  window.addEventListener(
    "keydown",
    (e) => {
      if (gesture && e.key === "Escape") {
        e.stopImmediatePropagation();
        finishGesture(null, true);
      }
    },
    true,
  );
}
