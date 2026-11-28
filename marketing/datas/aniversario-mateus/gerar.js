// Post de aniversário do sócio fundador (1080×1350), na identidade da marca.
//   ./marketing/fontes.sh && node marketing/datas/aniversario-mateus/gerar.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const D = __dirname;
const MK = path.join(D, '..', '..');
const FONTES = fs.readFileSync(path.join(MK, '.fontes.css'), 'utf8');
const WM = fs.readFileSync(path.join(MK, '..', 'appliquei-wordmark.svg')).toString('base64');
const FOTO = fs.readFileSync(path.join(D, 'foto.jpg')).toString('base64');
const L = 1080, A = 1350;

let malha = '';
for (let x = 60; x < L; x += 60) malha += `<line x1="${x}" y1="0" x2="${x}" y2="${A}" stroke="#f0faf4" stroke-opacity=".02"/>`;
for (let y = 60; y < A; y += 60) malha += `<line x1="0" y1="${y}" x2="${L}" y2="${y}" stroke="#f0faf4" stroke-opacity=".02"/>`;
let escala = '';
for (let y = 120; y < A - 80; y += 30) escala += `<line x1="0" y1="${y}" x2="${y % 150 === 0 ? 22 : 12}" y2="${y}" stroke="#34d399" stroke-opacity=".35"/>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>${FONTES}
*{margin:0;padding:0;box-sizing:border-box}
body{width:${L}px;height:${A}px;overflow:hidden}
.p{position:relative;width:${L}px;height:${A}px;background:radial-gradient(900px 700px at 85% 10%,#13302a 0%,transparent 60%),radial-gradient(700px 600px at 0% 100%,#0f2a20 0%,transparent 60%),linear-gradient(160deg,#0f1f18,#0b1410 70%);font-family:'Figtree',sans-serif;color:#f0faf4;-webkit-font-smoothing:antialiased}
svg.f{position:absolute;inset:0}
.foto{position:absolute;right:0;top:0;width:560px;height:${A}px;background:url(data:image/jpeg;base64,${FOTO}) center 30%/cover}
.foto::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#0c1712 0%,rgba(12,23,18,.55) 22%,rgba(12,23,18,0) 48%),linear-gradient(0deg,rgba(11,20,16,.85) 0%,rgba(11,20,16,0) 30%)}
.topo{position:absolute;left:80px;top:78px;display:flex;align-items:center;gap:22px}
.topo img{height:44px}
.rot{font-family:'DM Mono',monospace;font-size:17px;letter-spacing:.17em;text-transform:uppercase;color:#34d399}
.data{position:absolute;left:80px;top:300px;font-family:'DM Mono',monospace;font-size:20px;letter-spacing:.2em;color:#c8d6cf}
.data b{color:#34d399;font-weight:500}
h1{position:absolute;left:76px;top:350px;width:600px;font-family:'Figtree',sans-serif;font-weight:900;font-size:98px;line-height:.98;letter-spacing:-.02em}
h1 em{font-style:normal;color:#34d399;display:block}
.txt{position:absolute;left:80px;top:790px;width:470px;font-size:30px;line-height:1.38;color:#c8d6cf}
.txt strong{color:#f0faf4;font-weight:700}
.ass{position:absolute;left:80px;bottom:86px;font-family:'DM Mono',monospace;font-size:17px;letter-spacing:.17em;text-transform:uppercase;color:#c8d6cf;opacity:.85}
.ass span{color:#34d399}
.selo{position:absolute;right:56px;bottom:86px;font-family:'DM Mono',monospace;font-size:15px;letter-spacing:.17em;text-transform:uppercase;color:#f0faf4;border:1px solid rgba(52,211,153,.6);padding:12px 16px;background:rgba(11,20,16,.55)}
</style></head><body><div class="p">
<div class="foto"></div>
<svg class="f" viewBox="0 0 ${L} ${A}">${malha}${escala}
<line x1="80" y1="740" x2="520" y2="740" stroke="#f0faf4" stroke-opacity=".18" stroke-dasharray="2 8"/>
<path d="M80 740 C 200 740, 240 740, 290 722 S 380 662, 420 684 S 480 724, 520 690" fill="none" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>
<circle cx="80" cy="740" r="6" fill="#34d399"/>
<circle cx="80" cy="740" r="14" fill="none" stroke="#34d399" stroke-opacity=".4"/>
</svg>
<div class="topo"><img src="data:image/svg+xml;base64,${WM}" alt="Appliquei"></div>
<div class="data"><b>27.11</b> · sócio fundador</div>
<h1>Feliz aniversário,<em>Mateus.</em></h1>
<p class="txt">Obrigado por acreditar, construir e cuidar de <strong>cada detalhe</strong> da Appliquei com a gente. Que o novo ciclo seja de saúde, alegria e muitas conquistas.</p>
<div class="ass">Com carinho, <span>time Appliquei</span></div>
<div class="selo">+1 ano ↗</div>
</div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: L, height: A } });
  await pg.setContent(html, { waitUntil: 'load' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(D, 'post.png') });
  await b.close();
  console.log('ok', path.join(D, 'post.png'));
})();
