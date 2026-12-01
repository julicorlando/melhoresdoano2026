import { pipeline, hashToObject, readBody } from "./_redis.js";
import { votingState } from "../shared/schedule.js";
import { nameKey } from "../shared/categories.js";
import { checkPassword } from "./_auth.js";
import { getConfig, getCategories, getCompanies } from "./_config.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido" });
  const { password, company } = readBody(req);
  if (!checkPassword(password)) return res.status(401).json({ error: "Senha incorreta." });

  try {
    const [CATEGORIES, companies] = await Promise.all([getCategories(), getCompanies()]);
    // Filtro por empresa: usa os contadores separados por empresa
    const co = companies.some((c) => c.id === company) ? company : null;
    const sfx = co ? `:${co}` : "";
    const cmds = [["SCARD", `voters:all${sfx}`], ["HGETALL", "aliases"]];
    for (const c of CATEGORIES) {
      cmds.push(["HGETALL", `votes:${c.id}${sfx}`], ["HGETALL", `names:${c.id}`], ["SCARD", `voters:${c.id}${sfx}`]);
    }
    // Na visão geral, busca também os votos de cada categoria separados por empresa
    const coCmdsStart = cmds.length;
    if (!co) {
      for (const c of CATEGORIES) {
        for (const cp of companies) cmds.push(["HGETALL", `votes:${c.id}:${cp.id}`], ["SCARD", `voters:${c.id}:${cp.id}`]);
      }
    }
    const out = await pipeline(cmds);
    const totalVoters = Number(out[0]) || 0;
    // Nomes juntados pelo admin: { chave do nome digitado: { from, to } }. Os votos originais não são alterados.
    const aliasRaw = hashToObject(out[1]);
    const aliases = {};
    for (const [k, v] of Object.entries(aliasRaw)) {
      try { aliases[k] = JSON.parse(v); } catch {}
    }
    const allNames = new Set();
    function rank(votes, names) {
      const merged = {};
      for (const [k, v] of Object.entries(votes)) {
        const original = names[k] || k;
        allNames.add(original);
        const target = aliases[k]?.to;
        const key = target ? nameKey(target) : k;
        const entry = (merged[key] ??= { name: target || original, votes: 0, variants: [] });
        entry.votes += Number(v) || 0;
        entry.variants.push(`${original} (${v})`);
      }
      return Object.values(merged)
        .map((r) => ({ ...r, merged: r.variants.length > 1 }))
        .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, "pt-BR"));
    }
    const categories = CATEGORIES.map((c, i) => {
      const names = hashToObject(out[3 + i * 3]);
      const ranking = rank(hashToObject(out[2 + i * 3]), names);
      const byCompany = co
        ? []
        : companies.map((cp, j) => {
            const base = coCmdsStart + (i * companies.length + j) * 2;
            return { id: cp.id, name: cp.name, total: Number(out[base + 1]) || 0, ranking: rank(hashToObject(out[base]), names) };
          });
      return { ...c, total: Number(out[4 + i * 3]) || 0, ranking, byCompany };
    });
    const aliasList = Object.entries(aliases)
      .map(([key, a]) => ({ key, from: a.from, to: a.to }))
      .sort((a, b) => a.to.localeCompare(b.to, "pt-BR") || a.from.localeCompare(b.from, "pt-BR"));
    const cfg = await getConfig();
    const coCounts = companies.length
      ? await pipeline([["SCARD", "voters:all"], ...companies.map((c) => ["SCARD", `voters:all:${c.id}`])])
      : [];
    const companyStats = companies.map((c, i) => ({ ...c, voters: Number(coCounts[i + 1]) || 0 }));
    const voting = { state: votingState(cfg), mode: cfg.mode, start: cfg.start, end: cfg.end };
    return res.status(200).json({ totalVoters, categories, voting, company: co, companies: companyStats, aliases: aliasList, allNames: [...allNames].sort((a, b) => a.localeCompare(b, "pt-BR")), updatedAt: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    return res.status(e.status || 500).json({ error: e.status ? e.message : "Erro ao carregar resultados." });
  }
}
