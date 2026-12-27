let cutting = null,
  guide = null;
function endCut() {
  if (guide) {
    scene.remove(guide);
    guide.geometry.dispose();
    guide.material.dispose();
    guide = null;
  }
  cutting = null;
  $("cutbox").hidden = true;
  canvas.style.cursor = "";
  if (mode === "cut") mode = "select";
}
function cut(kind = "l") {
  let o = selected();
  if (!o || o.hidden) return toast("Select a visible board first");
  if (ids().length > 1) return toast("Select one board to cut");
  endCut();
  mode = "cut";
  if (innerWidth > 980) slide("right", false);
  panel();
  refresh();
  cutting = { kind, edge: "a", fixed: false };
  canvas.style.cursor = "crosshair";
  let el = $("cutbox");
  placeCutBox();
  el.hidden = false;
  el.innerHTML =
    "<h3>" +
    esc(o.name) +
    "<em></em>" +
    btn("Exit cut", "x", "tool('select')") +
    "</h3><div class=row><nav>" +
    [
      ["l", "Crosscut"],
      ["w", "Rip"],
      ["angle", "Cut angle"],
    ]
      .map(
        ([k, label]) =>
          '<button class="' +
          (kind === k ? "active" : "") +
          '" onclick="cut(\'' +
          k +
          "')\">" +
          label +
          "</button>",
      )
      .join("") +
    "</nav></div>" +
    (kind === "angle"
      ? '<div class=row><select id=endChoice aria-label="Board end" onchange="pickEdge(this.value)"><option value=a>Left end</option><option value=b>Right end</option></select><input id=amount aria-label="Angle in degrees" value="' +
        Math.abs(o.a) +
        '">°<button class=border onclick="flipEnd()">Flip</button></div><div class=row>' +
        [0, 15, 22.5, 30, 45, 60]
          .map(
            (n) => '<button onclick="setValue(' + n + ')">' + n + "°</button>",
          )
          .join("") +
        "</div>"
      : "<div class=row><label>From " +
        (kind === "l" ? "left" : "back") +
        ' (in)<input id=amount value="' +
        fmt((o[kind] - job.k) / 2) +
        '"></label><label>Blade width (in)<input id=kerf value="' +
        job.k +
        '"></label></div><div class=row>' +
        ["¼", "½", "¾"]
          .map(
            (s, i) =>
              '<button class=border onclick="fraction(' +
              (i + 1) / 4 +
              ')">' +
              s +
              "</button>",
          )
          .join("") +
        '<button class=border onclick="fraction(0)">Equal halves</button></div>') +
    '<div id=hint></div><div class=row><button onclick="advanced()">Notch & stock</button><em></em><button class=primary id=commit onclick="commitCut()">' +
    (kind === "angle" ? "Apply angle" : "Split board") +
    "</button></div>";
  icons();
  cutting.sign = Math.sign(o.a) || 1;
  if (kind !== "angle") {
    let slider = document.createElement("input");
    slider.type = "range";
    slider.id = "ruler";
    slider.setAttribute("aria-label", "Cut position");
    slider.min = 0;
    slider.max = o[kind];
    slider.step = "any";
    slider.oninput = (e) => {
      let v = +slider.value,
        step = +$("cutSnap").value;
      setValue(step ? Math.round(v / step) * step : v);
    };
    $("hint").before(slider);
  }
  $("amount").oninput = () => {
    cutting.fixed = true;
    previewCut();
  };
  if ($("kerf"))
    $("kerf").oninput = () => {
      cutting.fixed = true;
      previewCut();
    };
  previewCut();
}
function setValue(v) {
  $("amount").value = fmt(v);
  cutting.fixed = true;
  previewCut();
}
function pickEdge(edge) {
  cutting.edge = edge;
  $("endChoice").value = edge;
  if (!cutting.fixed) {
    cutting.sign = Math.sign(selected()[edge]) || 1;
    $("amount").value = Math.abs(selected()[edge]);
  }
  previewCut();
}
function flipEnd() {
  cutting.sign *= -1;
  previewCut();
}
function fraction(f) {
  let len = selected()[cutting.kind];
  setValue(f ? len * f : (len - val("kerf")) / 2);
}
function setCutFromPointer(e, click) {
  if (!cutting || (!click && cutting.fixed)) return;
  let hit = rayAt(e);
  if (!hit) return;
  if (hit.object.userData.part !== selected()) {
    if (click) {
      let k = cutting.kind;
      endCut();
      selection([hit.object.userData.part.id]);
      cut(k);
    }
    return;
  }
  let local = hit.object.worldToLocal(hit.point.clone()),
    k = cutting.kind;
  if (k === "angle") {
    if (click) pickEdge(local.x < 0 ? "a" : "b");
    return;
  }
  let pos = (k === "l" ? local.x : local.z) + selected()[k] / 2,
    step = +$("cutSnap").value;
  if (step && !e.shiftKey) pos = Math.round(pos / step) * step;
  $("amount").value = fmt(pos);
  cutting.fixed = click;
  previewCut();
}
function previewCut() {
  let o = selected(),
    { kind: k, edge, sign } = cutting,
    x = o.l / 2,
    z = o.w / 2,
    value = val("amount"),
    a,
    b,
    msg = "",
    ok;
  if (k === "angle") {
    let n = { ...o, [edge]: value * sign },
      dir = edge === "a" ? 1 : -1;
    ok = value >= 0 && value < 90 && shapeOK(n);
    let inset = ok ? o.w * Math.tan(value * rad) : 0;
    a = [dir * (-x + (sign > 0 ? inset : 0)), -z];
    b = [dir * (-x + (sign < 0 ? inset : 0)), z];
    msg = ok
      ? "Click either end on the board. Flip changes the slope."
      : "Angle too steep for this board.";
  } else {
    let kerf = val("kerf"),
      rest = fmt(o[k] - value - kerf);
    ok = rest > 0 && value > 0 && kerf >= 0 && kerf <= 1;
    $("ruler").value = value;
    if (o.n) {
      ok = false;
      msg = "Remove the notch before splitting this board.";
    } else if (
      ok &&
      k === "l" &&
      (!shapeOK({ ...o, l: value, b: 0 }) || !shapeOK({ ...o, l: rest, a: 0 }))
    ) {
      ok = false;
      msg = "Place the cut clear of the angled end.";
    } else
      msg = ok
        ? fmt(value) +
          "″ + " +
          rest +
          "″ · " +
          (cutting.fixed ? "Click to reposition" : "Click board to place cut")
        : "Leave wood on both sides. Blade width must be 0–1″.";
    let pos = ok ? value - o[k] / 2 : 0;
    a = k === "l" ? [pos, -z] : [-x, pos];
    b = k === "l" ? [pos, z] : [x, pos];
  }
  $("hint").textContent = msg;
  $("commit").disabled = !ok;
  if (!guide) {
    guide = new T.Line(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({
        color: 0x0067ee,
        depthTest: false,
        transparent: true,
      }),
    );
    guide.renderOrder = 10;
    scene.add(guide);
  }
  let { p, q } = axes(o);
  guide.visible = ok;
  guide.position.copy(p);
  guide.quaternion.copy(q);
  guide.geometry.dispose();
  guide.geometry = new T.BufferGeometry().setFromPoints(
    [
      [a, 1],
      [b, 1],
      [b, -1],
      [a, -1],
      [a, 1],
    ].map(([[x, z], s]) => new V(x, (o.t / 2) * s, z)),
  );
  render();
}
function commitCut() {
  if ($("commit").disabled) return;
  let o = selected(),
    { kind: k, edge, sign } = cutting,
    v = val("amount");
  if (k === "angle") {
    endCut();
    change(() => (o[edge] = v * sign));
    return;
  }
  let kerf = val("kerf"),
    b = fmt(o[k] - v - kerf);
  endCut();
  change(() => {
    job.k = kerf;
    let n = clone(o);
    n.id = uid();
    n.name += " B";
    o.name += " A";
    o[k] = v;
    n[k] = b;
    if (k === "l") {
      o.b = 0;
      n.a = 0;
    } else {
      // Rip through a miter. Each strip retains the original end slopes.
      let first = o.w,
        second = n.w;
      function trim(p, left, right) {
        let x1 = Math.tan(p.a * rad) * (p.a > 0 ? right : -left),
          x2 = Math.tan(p.b * rad) * (p.b > 0 ? right : -left);
        offset(p, (x1 - x2) / 2, 0, 0);
        p.l = fmt(p.l - x1 - x2);
      }
      trim(o, 0, kerf + second);
      trim(n, first + kerf, 0);
    }
    let move = (p, x) => offset(p, k === "l" ? x : 0, 0, k === "w" ? x : 0);
    move(o, -(b + kerf) / 2);
    move(n, (v + kerf) / 2);
    job.parts.push(n);
  });
}

function placeCutBox() {
  let el = $("cutbox");
  if (innerWidth > 980) $("right").prepend(el);
  else $("stage").append(el);
}
window.addEventListener("resize", () => {
  if (cutting) placeCutBox();
});
