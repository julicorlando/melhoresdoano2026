import { pipeline, hashToObject, readBody } from "./_redis.js";
import { votingState } from "../shared/schedule.js";
import { nameKey } from "../shared/categories.js";
import { checkPassword } from "./_auth.js";
import { getConfig, getCategories } from "./_config.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido" });
  const { password } = readBody(req);
  if (!checkPassword(password)) return res.status(401).json({ error: "Senha incorreta." });

  try {
    const CATEGORIES = await getCategories();
    const cmds = [["SCARD", "voters:all"], ["HGETALL", "aliases"]];
    for (const c of CATEGORIES) {
      cmds.push(["HGETALL", `votes:${c.id}`], ["HGETALL", `names:${c.id}`], ["SCARD", `voters:${c.id}`]);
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
    const categories = CATEGORIES.map((c, i) => {
      const votes = hashToObject(out[2 + i * 3]);
      const names = hashToObject(out[3 + i * 3]);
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
      const ranking = Object.values(merged)
        .map((r) => ({ ...r, merged: r.variants.length > 1 }))
        .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, "pt-BR"));
      return { ...c, total: Number(out[4 + i * 3]) || 0, ranking };
    });
    const aliasList = Object.entries(aliases)
      .map(([key, a]) => ({ key, from: a.from, to: a.to }))
      .sort((a, b) => a.to.localeCompare(b.to, "pt-BR") || a.from.localeCompare(b.from, "pt-BR"));
    const cfg = await getConfig();
    const voting = { state: votingState(cfg), mode: cfg.mode, start: cfg.start, end: cfg.end };
    return res.status(200).json({ totalVoters, categories, voting, aliases: aliasList, allNames: [...allNames].sort((a, b) => a.localeCompare(b, "pt-BR")), updatedAt: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    return res.status(e.status || 500).json({ error: e.status ? e.message : "Erro ao carregar resultados." });
  }
}
