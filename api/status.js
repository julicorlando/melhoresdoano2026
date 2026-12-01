import { pipeline, hashToObject, VOTER_RE } from "./_redis.js";
import { votingState } from "../shared/schedule.js";
import { getConfig, getCategories, getCompanies } from "./_config.js";

// Estado público da votação + categorias em que este visitante já votou
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const voterId = String(req.query?.voter || "");
  try {
    const [cfg, categories, companies] = await Promise.all([getConfig(), getCategories(), getCompanies()]);
    let voted = [];
    let company = null;
    if (VOTER_RE.test(voterId)) {
      const [h, co] = await pipeline([["HGETALL", `voter:${voterId}`], ["HGET", "voter-company", voterId]]);
      voted = Object.keys(hashToObject(h));
      company = co || null;
    }
    return res.status(200).json({
      voted,
      epoch: cfg.epoch,
      categories,
      companies,
      company,
      voting: { state: votingState(cfg), mode: cfg.mode, start: cfg.start, end: cfg.end },
    });
  } catch (e) {
    console.error(e);
    return res.status(e.status || 500).json({ error: e.status ? e.message : "Erro ao consultar." });
  }
}
