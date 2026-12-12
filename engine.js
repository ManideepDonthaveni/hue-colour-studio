// On-device colour analysis. No network, no AI service: colour science plus rules.
(function () {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgbToHex = ([r, g, b]) => "#" + [r, g, b].map(x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, "0")).join("");
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  function rgbToLab([r, g, b]) {
    const R = lin(r), G = lin(g), B = lin(b);
    let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
    let y = R * 0.2126 + G * 0.7152 + B * 0.0722;
    let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
    const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    x = f(x); y = f(y); z = f(z);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const lch = lab => { const [L, a, b] = lab; let h = Math.atan2(b, a) * 180 / Math.PI; if (h < 0) h += 360; return { L, a, b, C: Math.hypot(a, b), h }; };
  const hexLch = h => lch(rgbToLab(hexToRgb(h)));
  const dE = (p, q) => Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
  const hueDiff = (x, y) => { const d = Math.abs(x - y) % 360; return d > 180 ? 360 - d : d; };

  /** Median colour of a small square around (x, y) on a canvas, optionally white-balanced. */
  function sample(ctx, x, y, r, wb) {
    const s = Math.max(2, Math.round(r));
    const d = ctx.getImageData(Math.max(0, x - s), Math.max(0, y - s), s * 2, s * 2).data;
    const ch = [[], [], []];
    for (let i = 0; i < d.length; i += 4) { ch[0].push(d[i]); ch[1].push(d[i + 1]); ch[2].push(d[i + 2]); }
    const med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
    let rgb = ch.map(med);
    if (wb) rgb = rgb.map((c, i) => c * wb[i]);
    return rgbToHex(rgb);
  }

  /** White-balance gains from a white reference tap (scaled so the reference becomes neutral). */
  function wbFromWhite(hex) {
    const [r, g, b] = hexToRgb(hex), m = (r + g + b) / 3;
    if (m < 60) return null;
    return [m / Math.max(r, 1), m / Math.max(g, 1), m / Math.max(b, 1)].map(x => clamp(x, 0.6, 1.6));
  }

  /** Overall photo check: grey-world colour cast and exposure. */
  function lightingCheck(ctx, w, h, hasWhite) {
    const d = ctx.getImageData(0, 0, w, h).data;
    let r = 0, g = 0, b = 0, n = 0, dark = 0, blown = 0;
    for (let i = 0; i < d.length; i += 4 * 16) {
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
      const y = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (y < 25) dark++; if (y > 245) blown++;
    }
    const avg = lch(rgbToLab([r / n, g / n, b / n]));
    const issues = [];
    if (avg.b > 14) issues.push("the light looks warm and yellow, like an indoor bulb");
    else if (avg.b < -8) issues.push("the light looks cool and blue, like shade or a screen");
    if (avg.L < 32 || dark / n > 0.45) issues.push("the photo is quite dark");
    if (blown / n > 0.2) issues.push("parts of the photo are overexposed");
    let quality = issues.length === 0 ? "good" : issues.length === 1 ? "fair" : "poor";
    let note = issues.length ? `It looks like ${issues.join(" and ")}.` : "The light looks fairly even and neutral.";
    if (hasWhite) { note += " Colours were corrected using the white point you tapped."; if (quality === "poor") quality = "fair"; }
    return { quality, note };
  }

  // Describe sampled features in words
  function skinWords(s) {
    const depth = s.L > 72 ? "Fair" : s.L > 62 ? "Light" : s.L > 50 ? "Medium" : s.L > 40 ? "Tan" : s.L > 30 ? "Deep" : "Very deep";
    let undertone, temp;
    if (s.h >= 64 && s.a < 13 && s.C < 26) { undertone = "Olive"; temp = 0.2; }
    else if (s.h >= 58) { undertone = "Warm (golden)"; temp = clamp((s.h - 55) / 15, 0.3, 1); }
    else if (s.h <= 48) { undertone = "Cool (pink)"; temp = -clamp((52 - s.h) / 12, 0.3, 1); }
    else { undertone = "Neutral"; temp = (s.h - 53) / 10; }
    return { depth, undertone, temp };
  }
  function hairWords(c) {
    if (c.C < 7 && c.L > 55) return "grey or silver";
    if (c.L < 12) return "black";
    if (c.a > 14 && c.C > 24) return c.L < 40 ? "deep auburn" : "copper red";
    if (c.L < 28) return c.h > 55 ? "dark chocolate brown" : "dark ash brown";
    if (c.L < 42) return c.h > 62 ? "warm medium brown" : "medium brown";
    if (c.L < 58) return c.h > 70 ? "golden light brown" : "light ash brown";
    return c.h > 75 ? "golden blonde" : "ash blonde";
  }
  function eyeWords(c) {
    if (c.C < 6) return c.L > 45 ? "grey" : "dark brown";
    if (c.h > 170 && c.h < 290) return c.C < 12 ? "grey-blue" : "blue";
    if (c.h >= 95 && c.h <= 170) return c.L > 35 ? "green" : "deep green";
    if (c.h > 70 && c.L > 32) return "hazel";
    return c.L < 30 ? "dark brown" : "brown";
  }

  /** Build a full analysis from the sampled colours. */
  function analyse({ skin, hair, eyes, lighting, faceShape }) {
    const S = hexLch(skin), H = hexLch(hair), E = hexLch(eyes);
    const sw = skinWords(S);
    const hairName = hairWords(H), eyeName = eyeWords(E);
    // Contrast: lightness gap between skin and the darker of hair and eyes
    const gap = Math.max(Math.abs(S.L - H.L), Math.abs(S.L - E.L));
    const contrast = gap < 18 ? "Low" : gap < 32 ? "Medium" : gap < 46 ? "Medium-high" : "High";
    // Axes
    const hairTemp = H.C < 7 ? -0.3 : clamp((H.h - 55) / 25, -1, 1) * 0.6;
    const T = clamp(sw.temp * 0.75 + hairTemp * 0.25, -1, 1);
    // Value: deep hair and eyes pull toward deep seasons, light skin and hair toward light ones
    const u = x => clamp(x, -1, 1);
    const V = u(u((S.L - 58) / 18) * 0.35 + u((H.L - 35) / 15) * 0.5 + u((E.L - 35) / 15) * 0.15);
    // Chroma: saturated eyes and skin plus strong contrast read as clear; greyed, blended colouring reads as soft
    const C = u(((E.C - 14) / 25 + (S.C - 24) / 25) / 2 + (gap - 35) / 50);
    let best = null, second = null;
    for (const [name, p] of Object.entries(SEASONS)) {
      const d = Math.hypot((p.t - T) * 1.3, p.v - V, (p.c - C) * 0.9);
      if (!best || d < best.d) { second = best; best = { name, d }; } else if (!second || d < second.d) second = { name, d };
    }
    const season = SEASONS[best.name];
    const confidence = lighting.quality === "poor" ? "low" : (second.d - best.d < 0.12 || lighting.quality === "fair") ? "medium" : "high";
    const person = { S, H, E, T, V, C, sw, hairName, eyeName, gap };

    const mk = (kind) => ([name, hex], i) => ({ name, hex, why: reason(kind, hexLch(hex), person, season), wear: kind === "best" ? wear(hexLch(hex), i) : "" });
    return {
      lighting,
      skin: { undertone: sw.undertone, depth: sw.depth, hex: skin, note: undertoneNote(sw, S) },
      hair: { color: cap(hairName), hex: hair, note: /grey|black/.test(hairName) ? "Very little warmth in the hair, which adds depth and cools your overall look." : /chocolate|warm|golden|auburn|copper/.test(hairName) ? "Golden or red-brown glints that lean warm." : "An ashy, cooler shade." },
      eyes: { color: cap(eyeName), hex: eyes, note: E.C > 15 ? "Clear, saturated eye colour that bright accents can echo." : "Soft, blended eye colour." },
      contrast: { level: contrast, note: `About ${Math.round(gap)} points of lightness between your skin and your darkest feature. ${contrast === "Low" || contrast === "Medium" ? "Blended outfits suit you better than stark black and white." : "You can carry strong contrasts like dark with light."}` },
      face_shape: { shape: faceShape, note: FACE_SHAPES[faceShape] || FACE_SHAPES["Not sure"] },
      season: { name: best.name, family: season.family, summary: season.summary, runnerUp: second.name },
      confidence,
      best: season.best.map(mk("best")),
      neutrals: season.neutrals.map(mk("neutral")),
      avoid: season.avoid.map(mk("avoid")),
      metals: T > 0.15 ? "Gold, brass and bronze" : T < -0.15 ? "Silver, platinum and white gold" : "Both gold and silver, or rose gold",
      tips: tips(T, V, C, best.name),
      axes: { T, V, C }
    };
  }

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function undertoneNote(sw, S) {
    if (sw.undertone === "Olive") return "A green-gold cast with little pink, which reads as olive.";
    if (sw.temp > 0) return "More yellow-gold than pink in your skin, so your undertone is warm.";
    if (sw.temp < 0) return "More pink-rose than gold in your skin, so your undertone is cool.";
    return "An even balance of pink and gold, so both warm and cool shades can work.";
  }
  const colourTemp = c => {
    if (c.C < 8) return c.b > 2 ? 0.3 : c.b < -2 ? -0.3 : 0;
    // reds through yellow-greens lean warm, greens through violets lean cool; pinks depend on blue content
    if (c.h >= 30 && c.h <= 110) return 1;
    if (c.h > 110 && c.h <= 160) return 0.2;
    if (c.h > 160 && c.h <= 320) return -1;
    return c.b > 5 ? 0.5 : -0.6;
  };
  function wear(c, i) {
    if (c.L > 72) return ["Shirt, blouse or tee near the face", "Summer linen or a light knit", "Scarf or pocket square"][i % 3];
    if (c.L < 35) return ["Blazer, coat or trousers", "Evening wear or a suit", "Knitwear or a dress"][i % 3];
    if (c.C > 45) return ["Statement top, tie or dress", "Accent piece: scarf, bag or shoes", "Party or festive wear"][i % 3];
    return ["Knit or shirt near the face", "Kurta, dress or jacket", "Everyday tops and layers"][i % 3];
  }

  function reason(kind, c, p, season) {
    const ct = colourTemp(c);
    const tName = p.sw.undertone.toLowerCase();
    const out = [];
    if (kind === "avoid") {
      if (ct * p.T < -0.15) out.push(ct > 0 ? `Its golden, warm base clashes with your ${tName} undertone and can make skin look ruddy or orange.` : `Its cool, blue base fights your ${tName} undertone and can make skin look sallow or grey.`);
      if (c.L < 25 && p.V > -0.3) out.push(`It's far darker than your natural colouring, so it overpowers your features and deepens shadows under the eyes.`);
      else if (c.L > 85 && p.V < 0) out.push(`It's much paler than your colouring, so next to your ${p.hairName} hair it washes your face out.`);
      if (c.C > 50 && p.C < -0.2) out.push(`Its intensity is too strong for your soft contrast, so people see the colour before they see you.`);
      else if (c.C < 22 && p.C > 0.2) out.push(`It's too muted for your clear, strong contrast and looks dull beside your face.`);
      if (!out.length) out.push(`It sits outside the ${season.family.toLowerCase()} palette, so it doesn't share your skin's balance of warmth, depth and clarity.`);
      return out.slice(0, 2).join(" ");
    }
    if (kind === "neutral") {
      const t = ct > 0.2 ? "warm" : ct < -0.2 ? "cool" : "balanced";
      const base = c.L < 20 ? "crisp dark base that suits strong contrast"
        : c.L < 40 ? `deep base that's softer next to your ${p.hairName} hair than harsh black`
        : c.L > 80 ? "light base that brightens your face without the glare of optic white"
        : "mid-tone base at the same depth as your colouring";
      return `A ${t} neutral: a ${base}. Build outfits on it and keep your brighter colours near the face.`;
    }
    const dh = hueDiff(c.h, p.E.h);
    if (p.E.C > 7 && c.C > 15 && dh < 28) out.push(`It picks up the ${p.eyeName} in your eyes and makes them stand out.`);
    else if (p.E.C > 9 && c.C > 25 && dh > 150) out.push(`It sits opposite your ${p.eyeName} eyes on the colour wheel, which makes your eye colour look brighter.`);
    if (ct * p.T > 0.1) out.push(ct > 0 ? `Its warm, golden base matches your ${tName} undertone, so your skin looks even and lit from within.` : `Its cool, blue base agrees with your ${tName} undertone, keeping redness down and your skin clear.`);
    else if (Math.abs(p.T) <= 0.25) out.push(`Its balanced temperature suits your neutral undertone.`);
    if (Math.abs(c.L - p.H.L) < 15 && p.H.L < 40) out.push(`It's about as deep as your ${p.hairName} hair, so it frames your face without overpowering it.`);
    else if (c.L > 70 && p.V > 0.3) out.push(`Its lightness matches your light colouring, so it won't swamp your features.`);
    if (c.C > 45 && p.C > 0.2) out.push(`Your strong contrast can carry its clear, saturated colour.`);
    else if (c.C < 35 && p.C < -0.2) out.push(`Its softened, muted tone mirrors the gentle contrast between your hair, eyes and skin.`);
    if (!out.length) out.push(`It shares the warmth, depth and clarity of the ${season.family.toLowerCase()} palette that suits you.`);
    return out.slice(0, 2).join(" ");
  }

  function tips(T, V, C, season) {
    return [
      T > 0.15 ? "Lips and blush in peach, coral, terracotta or warm rose." : T < -0.15 ? "Lips and blush in rose, berry, raspberry or cool pink." : "Lips and blush in soft rose or a natural pink-brown.",
      V < -0.3 ? "Glasses frames in dark tortoiseshell, deep brown or black-brown." : V > 0.4 ? "Glasses frames in light tortoise, clear, champagne or soft metal." : "Glasses frames in mid tortoiseshell or a soft metal.",
      T > 0.15 ? "If you colour your hair, stay with golden, copper or chocolate tones." : T < -0.15 ? "If you colour your hair, stay with ash, cool brown or blue-black tones." : "If you colour your hair, keep it close to your natural shade."
    ];
  }

  /** Wardrobe check: how well a garment colour fits this person's palette. */
  function judge(garmentHex, result) {
    const g = hexLch(garmentHex);
    const pal = [...result.best, ...result.neutrals];
    const near = pal.map(s => ({ s, d: dE(g, hexLch(s.hex)) })).sort((a, b) => a.d - b.d)[0];
    const bad = result.avoid.map(s => ({ s, d: dE(g, hexLch(s.hex)) })).sort((a, b) => a.d - b.d)[0];
    const { T, C } = result.axes;
    const ct = colourTemp(g);
    let score = 0;
    if (near.d < 14) score += 2; else if (near.d < 24) score += 1;
    if (bad.d < 14) score -= 2;
    if (ct * T > 0.1) score += 1; else if (ct * T < -0.15) score -= 1;
    if (g.C > 50 && C < -0.3) score -= 1; if (g.C < 20 && C > 0.3) score -= 1;
    const verdict = score >= 2 ? "great" : score >= 0 ? "tweak" : "skip";
    const headline = verdict === "great" ? "A great colour for you." : verdict === "tweak" ? "Wearable, with a little styling." : "Not your colour near the face.";
    const why = verdict === "great" ? `It's very close to ${near.s.name}, one of your colours. ${near.s.why}`
      : verdict === "tweak" ? `It's in the neighbourhood of ${near.s.name} but ${ct * T < 0 ? "a bit too " + (ct > 0 ? "warm" : "cool") + " for you" : "not quite your depth or clarity"}.`
      : bad.d < 14 ? `It's close to ${bad.s.name}, one to avoid. ${bad.s.why}` : `Its ${ct > 0 ? "warm" : "cool"} ${g.C > 45 ? "and vivid " : g.C < 20 ? "and muted " : ""}tone works against your ${result.skin.undertone.toLowerCase()} undertone and ${result.contrast.level.toLowerCase()} contrast.`;
    const styling = verdict === "great" ? [`Wear it right up by your face: a top, shirt or scarf.`, `Pair it with ${result.neutrals[0].name.toLowerCase()} or ${result.neutrals[1].name.toLowerCase()}.`]
      : [`Wear it below the waist, as trousers, a skirt or shoes, instead of near your face.`, `Put ${result.best[0].name.toLowerCase()} or ${result.best[1].name.toLowerCase()} near your face as a collar, scarf or layer.`, `Add ${result.metals.split(",")[0].toLowerCase()} jewellery to bring your own colouring back in.`];
    return { hex: garmentHex, verdict, headline, why, styling, nearest: near.s };
  }

  window.HueEngine = { sample, wbFromWhite, lightingCheck, analyse, judge, hexLch, hexToRgb };
})();
