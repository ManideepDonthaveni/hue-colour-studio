// Draws a stylised fashion figure as SVG, entirely on the device.
(function () {
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(x => Math.max(0, Math.min(255, Math.round(f < 0 ? x * (1 + f) : x + (255 - x) * f))));
    return "#" + c.map(x => x.toString(16).padStart(2, "0")).join("");
  };
  const P = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/><path d="${d}" fill="url(#sh)"/>`;
  const L = (d, col, w = 2) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity=".55"/>`;

  const BODY = {
    armL: "M140,152 L122,165 L108,315 L129,319 L146,192 Z",
    armR: "M260,152 L278,165 L292,315 L271,319 L254,192 Z",
    torso: "M140,155 Q200,141 260,155 L251,268 L246,326 L154,326 L149,268 Z",
    legL: "M154,322 L199,322 L195,545 L170,545 Z",
    legR: "M201,322 L246,322 L230,545 L205,545 Z",
    bareL: "M172,330 L193,330 L191,545 L177,545 Z",
    bareR: "M207,330 L228,330 L223,545 L209,545 Z",
    skirt: "M154,322 L246,322 L239,452 L161,452 Z",
    gown: "M150,262 L250,262 L288,548 L112,548 Z",
    midi: "M150,262 L250,262 L272,462 L128,462 Z",
    kurta: "M140,155 Q200,141 260,155 L251,268 L262,452 L138,452 L149,268 Z",
    blazerL: "M140,153 L183,149 L199,252 L198,336 L147,336 L149,270 Z",
    blazerR: "M260,153 L217,149 L201,252 L202,336 L253,336 L251,270 Z",
    tie: "M196,158 L204,158 L208,244 L200,256 L192,244 Z",
    stole: "M148,150 Q196,232 256,304 L266,290 Q214,214 166,147 Z",
    stoleEnd: "M140,152 L128,166 L120,286 L142,288 L146,192 Z"
  };

  function neckline(shape, skin) {
    if (shape === "Round" || shape === "Heart" || shape === "Not sure") return `<path d="M184,147 L216,147 L200,182 Z" fill="${skin}"/>`;
    if (shape === "Oblong") return `<path d="M188,146 Q200,158 212,146 Z" fill="${skin}"/>`;
    return `<path d="M180,147 Q200,178 220,147 Z" fill="${skin}"/>`;
  }

  function hair(style, col) {
    if (style === "womenswear") return {
      back: `<path d="M168,92 Q162,48 200,50 Q240,48 233,96 L240,182 Q200,194 160,182 Z" fill="${col}"/>`,
      front: `<path d="M172,88 Q176,56 200,56 Q226,56 229,88 Q216,66 196,70 Q182,74 172,88 Z" fill="${col}"/>`
    };
    if (style === "unisex") return {
      back: `<path d="M170,95 Q164,50 200,51 Q238,50 231,98 L232,128 Q200,120 168,128 Z" fill="${col}"/>`,
      front: `<path d="M172,88 Q176,55 200,55 Q226,55 229,88 Q214,68 196,70 Q182,72 172,88 Z" fill="${col}"/>`
    };
    return { back: "", front: `<path d="M172,86 Q173,52 200,54 Q228,52 229,88 Q222,68 200,66 Q180,68 172,86 Z" fill="${col}"/>` };
  }

  /**
   * opts: { style, occasion, skin, hair, eyes, faceShape, metal, colors: [hex...], neutrals: [hex...] }
   */
  function draw(o) {
    const [c1, c2 = o.neutrals[0], c3 = o.neutrals[1] || o.neutrals[0]] = o.colors;
    const dark = o.neutrals.slice().sort((a, b) => lum(a) - lum(b))[0];
    const light = o.neutrals.slice().sort((a, b) => lum(b) - lum(a))[0];
    const metal = /gold|brass/i.test(o.metal) ? "#cfa640" : "#c4c8cc";
    const w = o.style === "womenswear";
    const parts = [];
    const add = s => parts.push(s);
    const h = hair(o.style, o.hair);
    let note;

    add(h.back);
    // Legs and lower garments
    const occ = o.occasion;
    let top = c1, sleeves = c1, lower = c3, jacket = null, tie = null, stole = null, dress = null, kurta = false, skirt = false, collar = false;
    if (occ === "Office") { top = c1; jacket = c3; lower = c3; collar = true; tie = w ? null : c2; skirt = w; note = `A ${name(o, c1)} shirt under a ${name(o, c3)} blazer${tie ? `, with a ${name(o, c2)} tie` : ""}.`; }
    else if (occ === "Evening out") { if (w) { dress = "gown"; top = c1; stole = c2; note = `A long ${name(o, c1)} gown with a ${name(o, c2)} wrap.`; } else { jacket = c1; top = c3; lower = c1; note = `A ${name(o, c1)} suit over a ${name(o, c3)} shirt, no tie.`; } }
    else if (occ === "Wedding guest") { if (w) { dress = "midi"; top = c1; stole = c2; note = `A ${name(o, c1)} midi dress with a ${name(o, c2)} stole.`; } else { jacket = c1; top = light; lower = c1; tie = c2; collar = true; note = `A ${name(o, c1)} suit with a ${name(o, c2)} tie.`; } }
    else if (occ === "Festive or traditional") { kurta = true; top = c1; lower = c3; stole = c2; note = `A ${name(o, c1)} kurta over ${name(o, c3)} trousers, with a ${name(o, c2)} ${w ? "dupatta" : "stole"}.`; }
    else { top = c1; lower = c3; stole = w ? c2 : null; note = `A ${name(o, c1)} top with ${name(o, c3)} trousers${stole ? ` and a ${name(o, c2)} scarf` : ""}.`; }
    sleeves = jacket || top;

    if (dress || skirt) { add(P(BODY.bareL, o.skin)); add(P(BODY.bareR, o.skin)); }
    else { add(P(BODY.legL, lower)); add(P(BODY.legR, lower)); add(L("M200,330 L200,540", shade(lower, -0.35), 1.5)); }
    add(`<ellipse cx="181" cy="552" rx="${w ? 13 : 19}" ry="7" fill="${dark}"/><ellipse cx="219" cy="552" rx="${w ? 13 : 19}" ry="7" fill="${dark}"/>`);
    if (skirt) add(P(BODY.skirt, lower));

    // Neck and arms
    add(`<rect x="189" y="116" width="22" height="34" rx="8" fill="${o.skin}"/>`);
    add(P(BODY.armL, sleeves)); add(P(BODY.armR, sleeves));
    add(`<circle cx="118" cy="326" r="10" fill="${o.skin}"/><circle cx="282" cy="326" r="10" fill="${o.skin}"/>`);
    add(`<rect x="106" y="300" width="22" height="7" rx="3" fill="${metal}"/>`);

    // Body garment
    if (dress === "gown") { add(P(BODY.torso, top)); add(P(BODY.gown, top)); add(L("M180,300 L160,540 M220,300 L240,540", shade(top, -0.3))); }
    else if (dress === "midi") { add(P(BODY.torso, top)); add(P(BODY.midi, top)); add(L("M185,300 L170,455 M215,300 L230,455", shade(top, -0.3))); }
    else if (kurta) { add(P(BODY.kurta, top)); add(L("M200,152 L200,250", shade(top, -0.35), 2)); add(`<circle cx="200" cy="175" r="2.5" fill="${metal}"/><circle cx="200" cy="195" r="2.5" fill="${metal}"/>`); }
    else { add(P(BODY.torso, top)); add(L("M165,300 Q200,310 235,300", shade(top, -0.3), 1.5)); }
    if (!collar && !jacket) add(neckline(o.faceShape, o.skin));
    if (collar) add(`<path d="M186,148 L200,168 L192,174 L180,152 Z M214,148 L200,168 L208,174 L220,152 Z" fill="${shade(top, 0.25)}"/>`);
    if (tie) add(P(BODY.tie, tie));
    if (jacket) {
      add(P(BODY.blazerL, jacket)); add(P(BODY.blazerR, jacket));
      add(L("M183,149 L192,200 L176,214 M217,149 L208,200 L224,214", shade(jacket, -0.4), 2));
      add(`<circle cx="203" cy="290" r="3" fill="${shade(jacket, -0.45)}"/>`);
    }
    if (stole) { add(P(BODY.stoleEnd, stole)); add(P(BODY.stole, stole)); }
    if (w && !stole) add(`<path d="M186,150 Q200,170 214,150" fill="none" stroke="${metal}" stroke-width="2"/>`);

    // Head
    add(`<ellipse cx="200" cy="92" rx="27" ry="34" fill="${o.skin}"/>`);
    add(`<ellipse cx="189" cy="93" rx="3.6" ry="2.6" fill="${o.eyes}"/><ellipse cx="211" cy="93" rx="3.6" ry="2.6" fill="${o.eyes}"/>`);
    add(L("M183,85 Q189,82 195,85 M205,85 Q211,82 217,85", o.hair, 2));
    add(`<path d="M193,111 Q200,115 207,111" fill="none" stroke="${shade(o.skin, -0.35)}" stroke-width="2.2" stroke-linecap="round"/>`);
    add(L("M200,96 L198,104 L202,105", shade(o.skin, -0.25), 1.4));
    add(h.front);

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><defs><linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient></defs><rect width="400" height="600" fill="#f3efe9"/><ellipse cx="200" cy="556" rx="92" ry="12" fill="#000" opacity=".08"/>${parts.join("")}</svg>`;
    return { svg, note };
  }
  function lum(h) { const n = parseInt(h.slice(1), 16); return (n >> 16 & 255) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11; }
  function name(o, hex) { return (o.names[hex] || "matching").toLowerCase(); }

  window.HueOutfit = { draw };
})();
