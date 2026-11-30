// Gera a imagem do resultado (PNG) no layout do site, direto no navegador (canvas).
const C = {
  navy900: "#0c2433",
  navy800: "#102d40",
  blue600: "#23628c",
  blue400: "#338fcc",
  lime: "#cfd604",
  white: "#ffffff",
};
const STAR = "M50 6 C53 34 66 47 94 50 C66 53 53 66 50 94 C47 66 34 53 6 50 C34 47 47 34 50 6 Z";
const MEDALS = ["🥇", "🥈", "🥉"];

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

function drawStar(ctx, x, y, size, color, alpha = 1) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(207,214,4,0.7)";
  ctx.shadowBlur = 30;
  ctx.fillStyle = color;
  ctx.fill(new Path2D(STAR));
  ctx.restore();
}

function line(ctx, color, width, alpha, build) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  build(ctx);
  ctx.stroke();
  ctx.restore();
}

// Classificação com empates (1º, 1º, 3º…). Mostra quem estiver até o 3º lugar (máx. 4 linhas).
export function podium(ranking) {
  const out = [];
  let pos = 0;
  ranking.forEach((r, i) => {
    if (i === 0 || r.votes !== ranking[i - 1].votes) pos = i + 1;
    if (pos <= 3) out.push({ ...r, pos });
  });
  const extra = Math.max(0, out.length - 4);
  return { rows: out.slice(0, 4), extra };
}

export async function generateResultImage({ categories, totalVoters, final = true }) {
  await Promise.all([
    document.fonts.load('200 60px "Heebo"'),
    document.fonts.load('300 30px "Heebo"'),
    document.fonts.load('600 30px "Heebo"'),
    document.fonts.load('800 30px "Heebo"'),
    document.fonts.load('italic 400 26px "Lora"'),
  ]).catch(() => {});
  const [logoP, logoC] = await Promise.all([loadImage("/logos/petribu.png"), loadImage("/logos/shopping-carpina.png")]);

  const W = 1080;
  const PAD = 54;
  const GAP = 14;
  const cols = 2;
  const cardW = (W - PAD * 2 - GAP) / cols;
  const prepared = categories.map((c) => ({ ...c, ...podium(c.ranking || []) }));
  const maxRows = Math.max(3, ...prepared.map((c) => c.rows.length));
  const anyExtra = prepared.some((c) => c.extra);
  const cardH = 62 + maxRows * 36 + 14 + (anyExtra ? 16 : 0);
  const gridRows = Math.ceil(prepared.length / cols);
  const headerH = 330;
  const footerH = 130;
  const H = headerH + gridRows * cardH + (gridRows - 1) * GAP + footerH;

  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  // Fundo
  const bg = ctx.createRadialGradient(W / 2, 0, 50, W / 2, 0, H * 0.9);
  bg.addColorStop(0, "#16405c");
  bg.addColorStop(0.45, C.navy800);
  bg.addColorStop(1, C.navy900);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Linhas da marca
  line(ctx, C.lime, 10, 0.85, (c) => { c.moveTo(-40, 170); c.lineTo(40, 170); c.bezierCurveTo(110, 170, 130, 100, 190, 100); c.lineTo(230, 100); });
  line(ctx, C.blue600, 10, 0.8, (c) => { c.moveTo(930, -40); c.lineTo(930, 70); c.bezierCurveTo(930, 140, 990, 160, 1040, 160); c.lineTo(1120, 160); });
  line(ctx, C.blue400, 10, 0.45, (c) => { c.moveTo(-40, H - 15); c.lineTo(40, H - 15); c.bezierCurveTo(80, H - 15, 100, H - 50, 130, H - 50); });
  line(ctx, C.lime, 10, 0.7, (c) => { c.moveTo(960, H - 15); c.bezierCurveTo(1000, H - 15, 1020, H - 50, 1060, H - 50); c.lineTo(1120, H - 50); });
  drawStar(ctx, 935, 255, 58, C.lime);
  drawStar(ctx, 136, 315, 30, C.white, 0.8);

  // Logos
  const pW = 150, cW = 190;
  const pH = logoP ? (logoP.height / logoP.width) * pW : 0;
  const cH = logoC ? (logoC.height / logoC.width) * cW : 0;
  const totalLogoW = pW + 52 + cW;
  let lx = (W - totalLogoW) / 2;
  const ly = 40;
  const lh = Math.max(pH, cH);
  if (logoP) ctx.drawImage(logoP, lx, ly + (lh - pH) / 2, pW, pH);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(lx + pW + 25, ly + (lh - 54) / 2, 2, 54);
  if (logoC) ctx.drawImage(logoC, lx + pW + 52, ly + (lh - cH) / 2, cW, cH);

  // Cabeçalho
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = C.lime;
  ctx.font = '500 20px "Heebo", sans-serif';
  const eyebrow = (final ? "MELHORES DO ANO 2026 · RESULTADO FINAL" : "MELHORES DO ANO 2026 · PARCIAL").split("").join("  ");
  ctx.fillText(eyebrow, W / 2, 168);

  const t1 = final ? "Os grandes " : "Quem está ";
  const t2 = final ? "vencedores" : "na frente";
  ctx.font = '200 68px "Heebo", sans-serif';
  const w1 = ctx.measureText(t1).width;
  ctx.font = '800 68px "Heebo", sans-serif';
  const w2 = ctx.measureText(t2).width;
  const tx = (W - w1 - w2) / 2;
  ctx.textAlign = "left";
  ctx.font = '200 68px "Heebo", sans-serif';
  ctx.fillStyle = C.white;
  ctx.fillText(t1, tx, 240);
  ctx.font = '800 68px "Heebo", sans-serif';
  ctx.fillStyle = C.lime;
  ctx.fillText(t2, tx + w1, 240);

  ctx.textAlign = "center";
  ctx.font = 'italic 400 25px "Lora", serif';
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText(final ? "Parabéns a todos os homenageados! 🏆" : "Resultado parcial — a votação ainda está aberta.", W / 2, 285);

  // Cartões
  prepared.forEach((c, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = PAD + col * (cardW + GAP);
    const y = headerH + row * (cardH + GAP);
    const tie = c.rows.filter((r) => r.pos === 1).length > 1;

    const g = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
    g.addColorStop(0, "#173f5c");
    g.addColorStop(1, C.navy800);
    roundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = tie ? "rgba(207,214,4,0.6)" : "rgba(255,255,255,0.1)";
    ctx.stroke();

    // Título da categoria
    ctx.textAlign = "left";
    ctx.fillStyle = C.white;
    ctx.font = '600 21px "Heebo", sans-serif';
    let titleMax = cardW - 40;
    if (tie) {
      ctx.save();
      ctx.font = '800 12px "Heebo", sans-serif';
      const label = "EMPATE";
      const bw = ctx.measureText(label).width + 22;
      roundRect(ctx, x + cardW - 20 - bw, y + 18, bw, 24, 12);
      ctx.fillStyle = C.lime;
      ctx.fill();
      ctx.fillStyle = C.navy900;
      ctx.textAlign = "center";
      ctx.fillText(label, x + cardW - 20 - bw / 2, y + 35);
      ctx.restore();
      titleMax -= bw + 10;
      ctx.font = '600 21px "Heebo", sans-serif';
      ctx.fillStyle = C.white;
    }
    ctx.fillText(fitText(ctx, `${c.emoji || "⭐"} ${c.title}`, titleMax), x + 20, y + 38);

    // Pódio
    if (!c.rows.length) {
      ctx.font = 'italic 400 18px "Lora", serif';
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillText("Sem votos", x + 20, y + 84);
    }
    const max = c.rows[0]?.votes || 1;
    c.rows.forEach((r, k) => {
      const ry = y + 62 + k * 36;
      const first = r.pos === 1;
      ctx.font = '400 20px "Heebo", sans-serif';
      ctx.fillText(MEDALS[r.pos - 1] || "", x + 20, ry + 20);
      ctx.font = `${first ? 800 : 600} 20px "Heebo", sans-serif`;
      ctx.fillStyle = first ? C.lime : "rgba(255,255,255,0.88)";
      const nameMax = cardW - 20 - 54 - 150;
      ctx.fillText(fitText(ctx, r.name, nameMax), x + 54, ry + 20);
      // Barra
      const bx = x + cardW - 20 - 40 - 100;
      roundRect(ctx, bx, ry + 9, 100, 10, 5);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fill();
      roundRect(ctx, bx, ry + 9, Math.max(10, (r.votes / max) * 100), 10, 5);
      ctx.fillStyle = first ? C.lime : C.blue400;
      ctx.fill();
      // Votos
      ctx.textAlign = "right";
      ctx.font = '800 20px "Heebo", sans-serif';
      ctx.fillStyle = C.white;
      ctx.fillText(String(r.votes), x + cardW - 20, ry + 20);
      ctx.textAlign = "left";
    });
    if (c.extra) {
      ctx.font = 'italic 400 14px "Lora", serif';
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillText(`+${c.extra} empatado(s) com ${c.rows[c.rows.length - 1].votes} votos`, x + 54, y + cardH - 14);
    }
  });

  // Rodapé
  const fy = H - footerH + 62;
  ctx.textAlign = "center";
  ctx.font = '300 28px "Heebo", sans-serif';
  ctx.fillStyle = C.white;
  const totalVotes = categories.reduce((s, c) => s + (c.total || 0), 0);
  ctx.fillText(`${totalVoters} participantes · ${totalVotes} votos · ${categories.length} categorias`, W / 2, fy);
  ctx.font = '600 20px "Heebo", sans-serif';
  ctx.fillStyle = C.lime;
  ctx.fillText("Petribu · Shopping Carpina · Feito pra você!", W / 2, fy + 38);

  return canvas.toDataURL("image/png");
}
