
const branch = document.body.dataset.branch;
const source = `https://raw.githubusercontent.com/vitorsmends/vitorsmends.github.io/${branch}/latest.json`;
const api = `https://api.github.com/repos/vitorsmends/vitorsmends.github.io/contents/latest.json?ref=${branch}`;
const names = {balance:"Equilíbrio",transfer:"Transferir peso",lift:"Levantar e pousar",short_step:"Passo curto",single_step:"Um passo",alternate:"Dois passos alternados",walk:"Marcha",track_speed:"Controle de velocidade"};
const states = {starting:"Preparando",running:"Treinando",finished:"Concluído",criterion_unmet:"Critério pendente",stopped:"Interrompido"};
const number = new Intl.NumberFormat("pt-BR");
const decimal = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:3});
const percent = new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1});
const colors = ["#94e9b7","#efbb79"];
const set = (id,value) => document.getElementById(id).textContent = value;
const chartSpecs = {
  motion:[
    ["Velocidade (mm/s)", [["mean_speed","Pelve",1000],["command_speed","Alvo",1000]]],
    ["Erro de velocidade (mm/s)", [["mean_error","Erro médio",1000]]],
    ["Apoio e quedas", [["support_transfers","Trocas de apoio"],["fell","Fração de quedas"]]],
    ["Distância da pelve (mm)", [["distance","Avanço médio",1000]]]
  ],
  network:[
    ["Retorno", [["rollout/ep_rew_mean","Treino"],["eval/mean_reward","Avaliação"]]],
    ["Mudança da política", [["train/approx_kl","KL"],["train/clip_fraction","Clipping"]]],
    ["Exploração", [["train/std","Desvio padrão"]]],
    ["Qualidade do crítico", [["train/explained_variance","Variância explicada"]]],
    ["Perda do crítico", [["train/value_loss","Perda"]]]
  ]
};
function plot(group, specs, rows) {
  const container = document.getElementById(group);
  container.replaceChildren();
  for (const [title, channels] of specs) {
    const card = document.createElement("article");
    card.className = "panel";
    const heading = document.createElement("h3");
    heading.textContent = title;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role","img");
    canvas.setAttribute("aria-label", title + " por transição");
    const legend = document.createElement("div");
    legend.className = "legend";
    for (const [i, [,label]] of channels.entries()) {
      const entry = document.createElement("span"), dot = document.createElement("i");
      dot.className = "swatch"; dot.style.background = colors[i];
      entry.append(dot, label); legend.append(entry);
    }
    card.append(heading, canvas, legend); container.append(card);
    const series = channels.map(([key,,scale = 1]) => rows
      .filter(r => Number.isFinite(r[key])).map(r => [r.step,r[key]*scale]));
    const points = series.flat();
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
    canvas.width = w*dpr; canvas.height = h*dpr;
    const ctx = canvas.getContext("2d"); ctx.scale(dpr,dpr); ctx.font = "11px system-ui";
    ctx.fillStyle = "#a4b9b4";
    if (!points.length) { ctx.fillText("Aguardando dados",8,26); continue; }
    const xmin = Math.min(...points.map(p=>p[0])), xmax = Math.max(...points.map(p=>p[0]));
    const ymin = Math.min(...points.map(p=>p[1])), ymax = Math.max(...points.map(p=>p[1]));
    const padding = ymin === ymax ? Math.max(.01, Math.abs(ymin)*.05) : (ymax-ymin)*.08;
    const lower = ymin-padding, upper = ymax+padding, left = 51, bottom = h-22;
    const x = value => left+(w-left-10)*(value-xmin)/Math.max(1,xmax-xmin);
    const y = value => bottom-(bottom-10)*(value-lower)/(upper-lower);
    for (let i=0;i<4;i++) {
      const value=lower+(upper-lower)*i/3, at=y(value);
      ctx.strokeStyle="#2b4140"; ctx.beginPath(); ctx.moveTo(left,at); ctx.lineTo(w-10,at); ctx.stroke();
      ctx.fillStyle="#a4b9b4"; ctx.fillText(decimal.format(value),0,at+4);
    }
    ctx.fillText(number.format(xmin),left,h-4);
    ctx.textAlign="right"; ctx.fillText(number.format(xmax),w-10,h-4); ctx.textAlign="left";
    for (const [i, values] of series.entries()) {
      if (!values.length) continue;
      ctx.strokeStyle=colors[i]; ctx.lineWidth=2; ctx.beginPath();
      values.forEach(([s,v],j)=>j?ctx.lineTo(x(s),y(v)):ctx.moveTo(x(s),y(v))); ctx.stroke();
      const [end,v]=values.at(-1); ctx.fillStyle=colors[i]; ctx.beginPath(); ctx.arc(x(end),y(v),3,0,2*Math.PI); ctx.fill();
    }
  }
}
let latest;
let lastApiRequest = 0;
function display(data) {
  latest = data;
  const last = data.phases.at(-1), name = last ? names[last.phase] : "";
  set("status", states[data.state] || "Sem dados");
  set("steps", number.format(data.steps));
  set("episodes", number.format(data.completed_episodes || 0));
  set("updated", data.published_at ? new Date(data.published_at).toLocaleTimeString("pt-BR",{timeZoneName:"short"}) : "—");
  const progress = document.getElementById("progress");
  progress.max = data.planned_steps || 1; progress.value = data.steps;
  set("notice", [name ? "Fase mais recente · " + name : "", "Consulta a cada 30 segundos"].filter(Boolean).join(" · "));
  const tbody = document.getElementById("phases");
  tbody.replaceChildren();
  for (const row of data.phases) {
    const tr=document.createElement("tr");
    const mm=value=>Number.isFinite(value)?decimal.format(value*1000):"—";
    const cells=[names[row.phase],row.boundary==="start"?"Início":"Fim",number.format(row.transitions),
      Number.isFinite(row.right) && Number.isFinite(row.left)
        ? percent.format(row.success) + " (D " + percent.format(row.right) + " · E " + percent.format(row.left) + ")"
        : percent.format(row.success), row.fixed_gait ? percent.format(row.fixed_gait.success) : "—",
      percent.format(row.transfer_rate || 0), percent.format(row.lift_rate || 0),
      percent.format(row.fell),mm(row.tracking_mae),mm(row.distance_m),mm(row.confirmed_distance_m)];
    for (const value of cells) {const cell=document.createElement("td");cell.textContent=value;tr.append(cell);}
    tbody.append(tr);
  }
  const videos = document.getElementById("videos");
  for (const row of data.phases.filter(item=>item.video)) {
    const playback=row.video.replace(
      /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\//,
      "https://cdn.jsdelivr.net/gh/$1@$2/"
    );
    if (Array.from(videos.querySelectorAll("video")).some(video=>video.src===playback)) continue;
    const card=document.createElement("article"), title=document.createElement("h3");
    const video=document.createElement("video"), link=document.createElement("a");
    card.className="panel video-card";
    title.textContent=names[row.phase]+" · "+(row.boundary==="start"?"início":"fim");
    video.controls=true; video.playsInline=true; video.preload="none"; video.src=playback;
    video.setAttribute("aria-label",title.textContent);
    link.href=row.video; link.textContent="Abrir MP4";
    card.append(title,video,link); videos.append(card);
  }
  document.getElementById("video-status").hidden=Boolean(videos.children.length);
  if (data.pipeline === "roadrunner") {
    tbody.closest(".table").hidden = true;
    tbody.closest(".table").previousElementSibling.hidden = true;
    videos.previousElementSibling.previousElementSibling.hidden = true;
    document.getElementById("video-status").hidden = true;
    plot("motion", [
      ["Passos válidos por avaliação", [["valid_steps","Passos por episódio"]]],
      ["Avanço (mm)", [["pelvis_m","Pelve",1000],["footprints_m","Pegadas",1000]]],
      ["Resultados (%)", [["fell","Quedas",100],["success","Sucesso",100]]]
    ], data.episodes);
    plot("network", [
      ["Retorno", [["rollout/ep_rew_mean","Treino"]]],
      ["Perdas", [["train/value_loss","Crítico"],["train/mirror_loss","Simetria"]]],
      ["KL", [["train/approx_kl","KL"]]],
      ["Transições por segundo", [["time/transitions_per_second","Vazão"]]]
    ], data.network);
    return;
  }
  plot("motion", chartSpecs.motion, data.episodes);
  plot("network", chartSpecs.network, data.network);
}
function accept(data) {
  if (!latest || (data.published_at || "") >= (latest.published_at || "")) display(data);
}
async function refresh() {
  if (Date.now() - lastApiRequest >= 75000) {
    lastApiRequest = Date.now();
    try {
      const response = await fetch(api, {cache:"no-store"});
      if (response.ok) {
        const blob = await response.json();
        const bytes = Uint8Array.from(atob(blob.content), c => c.charCodeAt(0));
        accept(JSON.parse(new TextDecoder().decode(bytes)));
        return;
      }
    } catch {
      // The CDN remains available if the API is temporarily rate-limited.
    }
  }
  try {
    const response = await fetch(source, {cache:"no-store"});
    if (!response.ok) throw Error(response.status);
    accept(await response.json());
  } catch {
    if (!latest) set("status","Dados indisponíveis");
    set("notice","Aguardando nova tentativa de atualização.");
  }
}
window.addEventListener("resize",()=>{if(latest) display(latest);});
refresh();
setInterval(refresh,30000);
