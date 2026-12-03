"use strict";
const repo = "vitorsmends/vitorsmends.github.io";
const branch = "ppo-alto-nivel-dados";
const number = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 1});
const show = (id, value) => {document.getElementById(id).textContent = value;};
const distance = episode => Math.max(0, Math.min(episode.footprint_advance_m, episode.pelvis_advance_m));
const best = episodes => Math.max(0, ...episodes.map(distance)) * 100;
const count = (episodes, criterion) => episodes.filter(criterion).length;
let latest;
let hasData = false;

function chart(rows, goal, planned) {
  const canvas = document.getElementById("trend");
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const left = 48, top = 26, plotWidth = Math.max(1, width-63), plotHeight = height-57;
  const axisMax = Math.max(1, goal, ...rows.map(row => best(row.evaluation)));
  const x = update => left + update / planned * plotWidth;
  const y = cm => top + plotHeight * (1-cm/axisMax);
  ctx.font = "12px system-ui";
  ctx.fillStyle = "#b9c8c2";
  ctx.strokeStyle = "#42534e";
  for (const value of [0, axisMax/2, axisMax]) {
    ctx.fillText(number.format(value), 6, y(value)+4);
    ctx.beginPath();
    ctx.moveTo(left, y(value));
    ctx.lineTo(width-15, y(value));
    ctx.stroke();
  }
  ctx.fillText("cm", 6, 13);
  ctx.fillText("0", left, height-10);
  ctx.fillText(number.format(planned)+" atualizações", Math.max(left, width-120), height-10);
  ctx.strokeStyle = "#efbb79";
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(left, y(goal));
  ctx.lineTo(width-15, y(goal));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = ctx.fillStyle = "#94e9b7";
  ctx.beginPath();
  rows.forEach((row, index) => {
    const px = x(row.update), py = y(best(row.evaluation));
    if (index) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  ctx.stroke();
  for (const row of rows) {
    ctx.beginPath();
    ctx.arc(x(row.update), y(best(row.evaluation)), 3, 0, 2*Math.PI);
    ctx.fill();
  }
}

function render(data) {
  const rows = data.evaluations;
  const last = rows.at(-1);
  const episodes = last?.evaluation || [];
  const labels = {running:"Treinando", finished:"Concluído", stopped:"Interrompido"};
  const goal = data.goal_m * 100;
  const update = last ? " · Avaliação "+last.update+" de "+data.planned_updates+" atualizações" : " · Aguardando avaliação";
  const motors = data.motors ? " · "+data.motors+" juntas" : "";
  show("status", labels[data.state]+motors+update+" · "+data.run);
  show("goal", "Meta de "+number.format(goal)+" cm em um episódio");
  show("distance", episodes.length ? number.format(best(episodes))+" cm" : "—");
  show("distance-context", rows.length ? "Recorde do treino: "+number.format(Math.max(...rows.map(row => best(row.evaluation))))+" cm" : "");
  show("upright", episodes.length ? count(episodes, ep => !ep.fallen)+" / "+episodes.length : "—");
  show("success", episodes.length ? count(episodes, ep => ep.reached_goal)+" / "+episodes.length : "—");
  show("steps", episodes.length ? episodes.reduce((total, ep) => total+ep.valid_steps, 0) : "—");
  const body = document.getElementById("speeds");
  body.replaceChildren();
  const targets = [...new Set(episodes.map(ep => ep.target_speed_m_s))];
  for (const target of targets) {
    const group = episodes.filter(ep => ep.target_speed_m_s === target);
    const values = [
      number.format(target*100),
      number.format(group.reduce((total, ep) => total+ep.confirmed_speed_m_s, 0)*100/group.length),
      number.format(best(group)), group.reduce((total, ep) => total+ep.valid_steps, 0),
      count(group, ep => !ep.fallen)+" / "+group.length,
      count(group, ep => ep.reached_goal)+" / "+group.length
    ];
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    body.append(row);
  }
  const baseline = data.baseline;
  show("baseline", baseline.length ? "Controlador padrão: melhor avanço de "+number.format(best(baseline))+
    " cm · "+count(baseline, ep => !ep.fallen)+" de "+baseline.length+" sem queda." : "");
  chart(rows, goal, data.planned_updates);
}

async function refresh() {
  try {
    const response = await fetch("https://raw.githubusercontent.com/"+repo+"/"+branch+"/latest.json", {cache:"no-store"});
    if (!response.ok) throw new Error(response.status);
    const data = await response.json();
    if (!Array.isArray(data.evaluations)) throw new Error("Aguardando nova execução");
    latest = data;
    render(data);
    hasData = true;
  } catch {
    if (!hasData) show("status","Aguardando a publicação dos dados…");
  }
}
window.addEventListener("resize", () => {if (latest) render(latest);});
refresh();
setInterval(refresh, 30000);
