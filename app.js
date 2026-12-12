(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const E = HueEngine;
  const KEY = "hue.profile.v1";

  // ---------- state ----------
  let src = null;            // offscreen canvas with the photo
  let view = { z: 1, cx: 0.5, cy: 0.4 }; // zoom and centre (fractions of the image)
  let data = null, sel = null;
  const picked = [];
  const STEPS = [
    { key: "skin", label: "Cheek (skin)", ask: "Tap the middle of your cheek, away from shadows and makeup." },
    { key: "hair", label: "Hair", ask: "Tap your hair where it isn't shiny or in shadow." },
    { key: "eyes", label: "Eye", ask: "Tap one eye. It zooms in first; then tap the coloured iris, not the pupil.", zoom: true },
    { key: "white", label: "White point (optional)", ask: "Optional: tap something white, like a wall, shirt or paper, to correct the light.", optional: true }
  ];
  let step = 0;
  const picks = {};   // key -> {hex, x, y} (image coords)

  // ---------- photo ----------
  const main = $("main"), mctx = main.getContext("2d", { willReadFrequently: true });
  $("shape").innerHTML = Object.keys(FACE_SHAPES).map(s => `<option>${esc(s)}</option>`).join("");

  function loadFile(f, cb) {
    if (!f || !/^image\//.test(f.type)) return status("Please choose a photo.", true);
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const s = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement("canvas");
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      c.getContext("2d", { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); cb(c);
    };
    im.onerror = () => status("That file couldn't be read as an image. Try a JPEG or PNG.", true);
    im.src = url;
  }

  function setPhoto(c) {
    src = c; view = { z: 1, cx: 0.5, cy: 0.4 }; step = 0;
    for (const k in picks) delete picks[k];
    $("stage").classList.add("has"); main.classList.add("tap");
    ["change", "steps", "prompt", "shapeRow"].forEach(id => $(id).classList.remove("hidden"));
    status(""); sel = null; refresh(); drawAll();
  }

  // Display transform: cover the canvas, then zoom around (cx, cy)
  function xf(W, H, z = view.z, cx = view.cx, cy = view.cy) {
    const s = Math.max(W / src.width, H / src.height) * z;
    let ox = W / 2 - cx * src.width * s, oy = H / 2 - cy * src.height * s;
    ox = Math.min(0, Math.max(W - src.width * s, ox)); oy = Math.min(0, Math.max(H - src.height * s, oy));
    return { s, ox, oy };
  }
  function drawPhoto(cv, hex, zoomed) {
    const ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    if (!src) { placeholder(ctx, W, H); }
    else {
      const t = zoomed ? xf(W, H) : xf(W, H, 1, 0.5, 0.42);
      ctx.drawImage(src, t.ox, t.oy, src.width * t.s, src.height * t.s);
    }
    if (hex) drapeShape(ctx, W, H, hex);
  }
  function placeholder(ctx, W, H) {
    const d = data;
    ctx.fillStyle = "#e9e3df"; ctx.fillRect(0, 0, W, H);
    if (!d) return;
    ctx.fillStyle = d.hair.hex; ctx.beginPath(); ctx.ellipse(W / 2, H * .34, W * .24, H * .24, 0, 0, 7); ctx.fill();
    ctx.fillStyle = d.skin.hex; ctx.fillRect(W * .43, H * .5, W * .14, H * .2);
    ctx.beginPath(); ctx.ellipse(W / 2, H * .4, W * .19, H * .2, 0, 0, 7); ctx.fill();
  }
  function drapeShape(ctx, W, H, hex) {
    const y = H * 0.7;
    ctx.save(); ctx.beginPath(); ctx.moveTo(0, y + H * .02);
    ctx.bezierCurveTo(W * .25, y - H * .03, W * .38, y + H * .05, W * .5, y + H * .06);
    ctx.bezierCurveTo(W * .62, y + H * .05, W * .75, y - H * .03, W, y + H * .02);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fillStyle = hex; ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = -6; ctx.fill();
    ctx.shadowColor = "transparent";
    const g = ctx.createLinearGradient(0, 0, W, 0);
    [0, .18, .32, .5, .68, .82, 1].forEach((s, i) => g.addColorStop(s, i % 2 ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.14)"));
    ctx.fillStyle = g; ctx.fill(); ctx.restore();
  }

  function refresh() {
    // main canvas with markers
    drawPhoto(main, null, true);
    const marks = $("marks"); marks.innerHTML = "";
    if (src) {
      const t = xf(main.width, main.height), r = main.getBoundingClientRect(), k = r.width / main.width;
      for (const st of STEPS) {
        const p = picks[st.key]; if (!p || p.skipped) continue;
        const m = document.createElement("div"); m.className = "mark";
        m.style.left = (t.ox + p.x * t.s) * k + "px"; m.style.top = (t.oy + p.y * t.s) * k + "px"; m.style.background = p.hex;
        const b = document.createElement("b"); b.textContent = st.label.split(" ")[0]; m.append(b); marks.append(m);
      }
    }
    // step list
    $("steps").innerHTML = STEPS.map((st, i) => {
      const p = picks[st.key];
      return `<li class="${i === step ? "now" : ""}"><i style="${p && !p.skipped ? `background:${p.hex}` : ""}"></i>${esc(st.label)}${p ? ` <button class="ghost" data-redo="${i}">Redo</button>` : ""}</li>`;
    }).join("");
    const cur = STEPS[step];
    $("prompt").textContent = cur ? (cur.zoom && view.z > 1 ? "Now tap the coloured part of the iris." : cur.ask) : "All set. Choose your face shape, then press Show my colours.";
    $("skipWhite").classList.toggle("hidden", !(cur && cur.optional));
    $("zoomOut").classList.toggle("hidden", view.z === 1);
    $("go").disabled = !(picks.skin && picks.hair && picks.eyes);
  }

  main.addEventListener("click", e => {
    if (!src) return;
    const cur = STEPS[step]; if (!cur) return;
    const r = main.getBoundingClientRect();
    const cx = (e.clientX - r.left) * main.width / r.width, cy = (e.clientY - r.top) * main.height / r.height;
    const t = xf(main.width, main.height);
    const x = (cx - t.ox) / t.s, y = (cy - t.oy) / t.s;
    if (x < 0 || y < 0 || x >= src.width || y >= src.height) return;
    if (cur.zoom && view.z === 1) { view = { z: 4, cx: x / src.width, cy: y / src.height }; refresh(); return; }
    const rad = Math.max(2, src.width * (cur.key === "eyes" ? 0.0025 : 0.008));
    const hex = E.sample(src.getContext("2d", { willReadFrequently: true }), Math.round(x), Math.round(y), rad);
    picks[cur.key] = { hex, x, y };
    view = { z: 1, cx: 0.5, cy: 0.4 };
    step = STEPS.findIndex(s => !picks[s.key]); if (step < 0) step = STEPS.length;
    refresh();
  });
  $("steps").addEventListener("click", e => {
    const b = e.target.closest("[data-redo]"); if (!b) return;
    step = +b.dataset.redo; delete picks[STEPS[step].key]; view = { z: 1, cx: 0.5, cy: 0.4 }; refresh();
  });
  $("skipWhite").onclick = () => { picks.white = { skipped: true }; step = STEPS.length; refresh(); };
  $("zoomOut").onclick = () => { view = { z: 1, cx: 0.5, cy: 0.4 }; refresh(); };
  addEventListener("resize", () => src && refresh());

  $("go").onclick = () => {
    const wb = picks.white && !picks.white.skipped ? E.wbFromWhite(picks.white.hex) : null;
    const sctx = src.getContext("2d", { willReadFrequently: true });
    const resample = (k, f) => E.sample(sctx, Math.round(picks[k].x), Math.round(picks[k].y), Math.max(2, src.width * f), wb);
    const lighting = E.lightingCheck(sctx, src.width, src.height, !!wb);
    data = E.analyse({ skin: resample("skin", .008), hair: resample("hair", .008), eyes: resample("eyes", .0025), lighting, faceShape: $("shape").value });
    data.date = new Date().toLocaleDateString();
    render();
    status("Done. Scroll down for your palette.");
    document.querySelector(".band.dark").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  // ---------- results ----------
  const swatch = (c, kind, i) => `<button class="sw" data-k="${kind}" data-i="${i}" aria-pressed="false"><i style="background:${c.hex}"></i><span>${esc(c.name)}<small>${esc(c.hex)}</small></span></button>`;
  function choose(kind, i) {
    const c = data[kind][i]; if (!c) return;
    sel = { ...c, kind };
    document.querySelectorAll(".sw").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === kind && +b.dataset.i === i)));
    const label = kind === "avoid" ? "Why to avoid it" : kind === "neutrals" ? "How to use it" : "Why it works";
    $("why").innerHTML = `<h3><i style="background:${c.hex}"></i>${esc(c.name)}</h3><p><b>${label}:</b> ${esc(c.why)}</p>${c.wear ? `<p class="wear">Wear it as: ${esc(c.wear)}</p>` : ""}`;
    drawAll();
  }
  function drawAll() {
    if (!data) return;
    drawPhoto($("drape"), sel?.hex);
    drawPhoto($("cmpA"), data.best[0].hex); $("capA").innerHTML = `<b>Best: ${esc(data.best[0].name)}</b>`;
    drawPhoto($("cmpB"), data.avoid[0].hex); $("capB").innerHTML = `<b>Avoid: ${esc(data.avoid[0].name)}</b>`;
  }
  function render(fromSave) {
    const d = data;
    $("results").classList.remove("hidden");
    $("family").textContent = d.season.family;
    $("seasonName").textContent = d.season.name;
    $("seasonSum").textContent = d.season.summary;
    $("strip").innerHTML = [...d.best, ...d.neutrals].map(c => `<i style="background:${c.hex}"></i>`).join("");
    $("conf").textContent = (fromSave ? `Saved palette from ${d.date}. ` : "") + `Confidence: ${d.confidence}. Next closest season: ${d.season.runnerUp}.`;
    const T = [["Skin undertone", `${d.skin.undertone} · ${d.skin.depth}`, d.skin.hex, d.skin.note], ["Hair", d.hair.color, d.hair.hex, d.hair.note], ["Eyes", d.eyes.color, d.eyes.hex, d.eyes.note], ["Contrast", d.contrast.level, null, d.contrast.note], ["Face shape", d.face_shape.shape, null, d.face_shape.note], ["Lighting", d.lighting.quality, null, d.lighting.note]];
    $("traits").innerHTML = T.map(([k, v, h, n]) => `<div class="trait"><small>${esc(k)}</small><b>${h ? `<span class="dot" style="background:${h}"></span>` : ""}${esc(v)}</b><p>${esc(n)}</p></div>`).join("");
    const bad = d.lighting.quality !== "good";
    $("lightWarn").classList.toggle("hidden", !bad);
    $("lightWarn").textContent = bad ? `Lighting is ${d.lighting.quality}, so treat this as a first read. ${d.lighting.note} For a firmer result, retake the photo facing a window in daylight with no filter, and tap a white point.` : "";
    $("best").innerHTML = d.best.map((c, i) => swatch(c, "best", i)).join("");
    $("neutrals").innerHTML = d.neutrals.map((c, i) => swatch(c, "neutrals", i)).join("");
    $("avoid").innerHTML = d.avoid.map((c, i) => swatch(c, "avoid", i)).join("");
    picked.length = 0; picked.push(d.best[0].hex, d.best[1].hex, d.neutrals[1].hex);
    renderPicks(); drawLook();
    $("extras").innerHTML = [`Metals: ${d.metals}`, ...d.tips].map(t => `<li>${esc(t)}</li>`).join("");
    $("wout").innerHTML = "";
    choose("best", 0);
  }
  function renderPicks() {
    $("picks").innerHTML = [...data.best, ...data.neutrals].map(c => {
      const n = picked.indexOf(c.hex);
      return `<button class="pick" data-h="${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}${n >= 0 ? `, choice ${n + 1}` : ""}" aria-pressed="${n >= 0}" style="background:${c.hex}"></button>`;
    }).join("");
  }
  function drawLook() {
    if (!data) return;
    const names = {}; [...data.best, ...data.neutrals].forEach(c => names[c.hex] = c.name);
    const { svg, note } = HueOutfit.draw({
      style: $("style").value, occasion: $("occ").value, skin: data.skin.hex, hair: data.hair.hex, eyes: data.eyes.hex,
      faceShape: data.face_shape.shape, metal: data.metals, colors: picked.length ? picked : [data.best[0].hex],
      neutrals: data.neutrals.map(c => c.hex), names
    });
    const img = new Image(); img.alt = "Illustrated outfit in your colours";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    $("lookBox").replaceChildren(img);
    $("lookNote").textContent = `${note} Every piece comes from your ${data.season.name} palette, so the outfit repeats the warmth, depth and clarity of your own colouring.`;
  }
  ["occ", "style"].forEach(id => $(id).addEventListener("change", drawLook));

  document.addEventListener("click", e => {
    const s = e.target.closest(".sw"); if (s) { choose(s.dataset.k, +s.dataset.i); return; }
    const p = e.target.closest(".pick");
    if (p) { const h = p.dataset.h, i = picked.indexOf(h); if (i >= 0) picked.splice(i, 1); else { if (picked.length >= 3) picked.shift(); picked.push(h); } renderPicks(); drawLook(); }
  });

  // ---------- wardrobe ----------
  let wsrc = null;
  $("wbtn").onclick = () => $("wfile").click();
  $("wfile").onchange = () => loadFile($("wfile").files[0], c => {
    wsrc = c; $("wstage").classList.remove("hidden");
    const cv = $("wcv"), ctx = cv.getContext("2d"), s = Math.max(cv.width / c.width, cv.height / c.height);
    ctx.drawImage(c, (cv.width - c.width * s) / 2, (cv.height - c.height * s) / 2, c.width * s, c.height * s);
    $("wout").innerHTML = `<p class="prompt">Now tap the fabric, away from shadows and prints.</p>`;
    $("wfile").value = "";
  });
  $("wcv").addEventListener("click", e => {
    if (!wsrc || !data) return;
    const cv = $("wcv"), r = cv.getBoundingClientRect(), s = Math.max(cv.width / wsrc.width, cv.height / wsrc.height);
    const x = ((e.clientX - r.left) * cv.width / r.width - (cv.width - wsrc.width * s) / 2) / s;
    const y = ((e.clientY - r.top) * cv.height / r.height - (cv.height - wsrc.height * s) / 2) / s;
    if (x < 0 || y < 0 || x >= wsrc.width || y >= wsrc.height) return;
    const hex = E.sample(wsrc.getContext("2d", { willReadFrequently: true }), Math.round(x), Math.round(y), Math.max(3, wsrc.width * 0.012));
    const j = E.judge(hex, data);
    $("wout").innerHTML = `<div class="verdict"><span class="v ${j.verdict}">${{ great: "Great on you", tweak: "Works with a tweak", skip: "Skip it" }[j.verdict]}</span>
      <h3 style="margin-top:10px;display:flex;gap:10px;align-items:center"><i style="width:26px;height:26px;border-radius:8px;background:${hex};display:inline-block"></i>${esc(j.headline)}</h3>
      <p style="margin-top:8px">${esc(j.why)}</p><ul>${j.styling.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
      <p class="note" style="margin-top:8px">Shop lighting can shift colours. Check near a window if you can.</p></div>`;
  });

  // ---------- keep ----------
  const save = msg => { $("saveStatus").textContent = msg; };
  $("save").onclick = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); save("Saved on this device. It will open here next time."); } catch { save("This browser won't let Hue save. Download the palette card instead."); } };
  $("forget").onclick = () => { try { localStorage.removeItem(KEY); } catch { } save("Saved palette removed from this device."); };
  $("copy").onclick = async () => {
    const t = `${data.season.name}\nBest: ${data.best.map(c => c.name + " " + c.hex).join(", ")}\nNeutrals: ${data.neutrals.map(c => c.name + " " + c.hex).join(", ")}\nAvoid: ${data.avoid.map(c => c.name + " " + c.hex).join(", ")}`;
    try { await navigator.clipboard.writeText(t); save("Colour list copied."); } catch { save("Copy isn't allowed here."); }
  };
  $("card").onclick = () => {
    const c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
    const x = c.getContext("2d");
    x.fillStyle = "#151314"; x.fillRect(0, 0, 1080, 1920);
    x.fillStyle = "#f4f0ee"; x.font = "600 40px Figtree, sans-serif"; x.fillText("Hue · my colours", 80, 130);
    x.font = "92px 'DM Serif Display', Georgia, serif"; x.fillText(data.season.name, 80, 260);
    x.font = "34px Figtree, sans-serif"; x.fillStyle = "#b3abad";
    x.fillText(`${data.skin.undertone} · ${data.skin.depth} · ${data.contrast.level} contrast`, 80, 320);
    const row = (title, list, y, cross) => {
      x.fillStyle = "#f4f0ee"; x.font = "600 36px Figtree, sans-serif"; x.fillText(title, 80, y);
      list.forEach((s, i) => {
        const col = i % 4, r = Math.floor(i / 4), X = 80 + col * 235, Y = y + 30 + r * 270;
        x.fillStyle = s.hex; x.fillRect(X, Y, 205, 180);
        if (cross) { x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 5; x.beginPath(); x.moveTo(X + 10, Y + 170); x.lineTo(X + 195, Y + 10); x.stroke(); }
        x.fillStyle = "#f4f0ee"; x.font = "28px Figtree, sans-serif"; x.fillText(s.name, X, Y + 220, 205);
        x.fillStyle = "#b3abad"; x.font = "24px Figtree, sans-serif"; x.fillText(s.hex, X, Y + 252);
      });
    };
    row("Best colours", data.best, 420); row("Neutrals", data.neutrals, 1020); row("Avoid", data.avoid, 1350, true);
    x.fillStyle = "#b3abad"; x.font = "28px Figtree, sans-serif"; x.fillText(`Metals: ${data.metals}`, 80, 1720);
    c.toBlob(b => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `hue-${data.season.name.toLowerCase().replace(/\s+/g, "-")}.png`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      save("Palette card downloaded. On a phone, open it and save to Photos.");
    }, "image/png");
  };

  // ---------- photo input ----------
  const file = $("file"), drop = $("drop");
  file.onchange = () => { loadFile(file.files[0], setPhoto); file.value = ""; };
  drop.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } };
  ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => loadFile(e.dataTransfer.files[0], setPhoto));
  $("change").onclick = () => file.click();
  function status(t, err) { $("status").textContent = t; $("status").classList.toggle("err", !!err); }

  // ---------- install (PWA) ----------
  let deferred = null;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; $("install").classList.add("show"); });
  $("install").onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("install").classList.remove("show"); };
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- start ----------
  try { const s = localStorage.getItem(KEY); if (s) { data = JSON.parse(s); render(true); } } catch { }
  status(data ? "Your saved palette is below. Add a photo to see the colours draped on you." : "Choose a photo to begin.");
})();
