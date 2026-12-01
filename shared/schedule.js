// Horários guardados como "AAAA-MM-DDTHH:MM" no horário de Brasília (UTC-03:00)
export const DEFAULT_CONFIG = {
  mode: "auto", // auto = segue o agendamento | open = aberta | closed = fechada
  start: "2026-11-23T00:00",
  end: "2026-11-30T23:59",
  epoch: "1",
};

export const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function toMs(local) {
  return Date.parse(`${local}:00-03:00`);
}

export function votingState(cfg, now = Date.now()) {
  const c = { ...DEFAULT_CONFIG, ...cfg };
  if (c.mode === "open") return "open";
  if (c.mode === "closed") return "closed";
  if (now < toMs(c.start)) return "before";
  if (now > toMs(c.end) + 59999) return "after";
  return "open";
}

export function formatLocal(local) {
  const [d, t] = String(local).split("T");
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y} às ${t}`;
}

// "23 a 30/11", "28/11 a 05/12" ou "23/11 às 09:00 a 30/11 às 18:00" (mostra hora só se não for o dia inteiro)
export function formatPeriod(start, end) {
  const [sd, st] = String(start).split("T");
  const [ed, et] = String(end).split("T");
  const [, sm, sday] = sd.split("-");
  const [, em, eday] = ed.split("-");
  const fullDay = st === "00:00" && (et === "23:59" || et === "00:00");
  if (!fullDay) return `${sday}/${sm} às ${st} a ${eday}/${em} às ${et}`;
  return sm === em ? `${sday} a ${eday}/${em}` : `${sday}/${sm} a ${eday}/${em}`;
}
