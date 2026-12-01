import { useEffect, useRef, useState } from "react";
import { generateResultImage } from "./resultImage.js";
import { Logos, BrandLines } from "./Brand.jsx";
import { formatLocal } from "../shared/schedule.js";

const STATE_LABEL = {
  open: "Votação aberta",
  before: "Agendada — ainda não abriu",
  after: "Encerrada (prazo terminou)",
  closed: "Fechada manualmente",
};

const SS_KEY = "mda2026_admin";

function toCsv(data) {
  const coName = data.companies?.find((c) => c.id === data.company)?.name || "Geral";
  const rows = [["Categoria", "Empresa", "Posição", "Nome", "Votos"]];
  for (const c of data.categories) {
    c.ranking.forEach((r, i) => rows.push([c.title, coName, i + 1, r.name, r.votes]));
    for (const g of c.byCompany || []) {
      g.ranking.forEach((r, i) => rows.push([c.title, g.name, i + 1, r.name, r.votes]));
    }
  }
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
}

export default function Admin() {
  const [password, setPassword] = useState(() => sessionStorage.getItem(SS_KEY) || "");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState({});
  const [sched, setSched] = useState(null);
  const [schedMsg, setSchedMsg] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState("");
  const [resetMsg, setResetMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [newCat, setNewCat] = useState({ emoji: "", title: "", desc: "" });
  const [catMsg, setCatMsg] = useState("");
  const [removing, setRemoving] = useState(null);
  const [alias, setAlias] = useState({ from: "", to: "" });
  const [aliasMsg, setAliasMsg] = useState("");
  const [img, setImg] = useState(null);
  const [imgBusy, setImgBusy] = useState(false);
  const autoImg = useRef("");
  const [coFilter, setCoFilter] = useState("");
  const [newCo, setNewCo] = useState("");
  const [coMsg, setCoMsg] = useState("");
  const [removingCo, setRemovingCo] = useState(null);

  async function load(pw = password, company = coFilter) {
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pw, company: company || undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Erro ao carregar.");
        if (r.status === 401) { sessionStorage.removeItem(SS_KEY); setData(null); }
        return;
      }
      sessionStorage.setItem(SS_KEY, pw);
      setData(d);
      setSched((prev) => prev || { mode: d.voting.mode, start: d.voting.start, end: d.voting.end });
    } catch {
      setError("Sem conexão.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (password) load(password); }, []); // eslint-disable-line

  function exportCsv() {
    const blob = new Blob(["﻿" + toCsv(data)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "melhores-do-ano-2026-resultados.csv";
    a.click();
  }

  async function adminAction(body) {
    const r = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, ...body }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Erro ao executar ação.");
    return d;
  }

  async function saveSchedule(e) {
    e.preventDefault();
    setBusy(true);
    setSchedMsg("");
    try {
      const d = await adminAction({ action: "schedule", ...sched });
      setData((prev) => ({ ...prev, voting: d.voting }));
      setSchedMsg("Agendamento salvo.");
    } catch (err) {
      setSchedMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function doReset() {
    setBusy(true);
    setResetMsg("");
    try {
      await adminAction({ action: "reset", confirm: resetText });
      setResetOpen(false);
      setResetText("");
      setResetMsg("Votação zerada. Todos podem votar novamente.");
      await load();
    } catch (err) {
      setResetMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addCategory(e) {
    e.preventDefault();
    setBusy(true);
    setCatMsg("");
    try {
      await adminAction({ action: "addCategory", ...newCat });
      setNewCat({ emoji: "", title: "", desc: "" });
      setCatMsg("Categoria adicionada. Ela já aparece para quem for votar.");
      await load();
    } catch (err) {
      setCatMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeCategory(id) {
    setBusy(true);
    setCatMsg("");
    try {
      await adminAction({ action: "removeCategory", id });
      setRemoving(null);
      setCatMsg("Categoria removida.");
      await load();
    } catch (err) {
      setCatMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  function changeFilter(id) {
    setCoFilter(id);
    setImg(null);
    autoImg.current = "";
    load(password, id);
  }

  async function addCompany(e) {
    e.preventDefault();
    setBusy(true);
    setCoMsg("");
    try {
      await adminAction({ action: "addCompany", name: newCo });
      setCoMsg(`"${newCo.trim()}" adicionada. Ela já aparece na pergunta para quem for votar.`);
      setNewCo("");
      await load();
    } catch (err) {
      setCoMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeCompany(id) {
    setBusy(true);
    setCoMsg("");
    try {
      await adminAction({ action: "removeCompany", id });
      setRemovingCo(null);
      if (coFilter === id) setCoFilter("");
      await load(password, coFilter === id ? "" : coFilter);
    } catch (err) {
      setCoMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addAlias(e) {
    e.preventDefault();
    setBusy(true);
    setAliasMsg("");
    try {
      await adminAction({ action: "addAlias", ...alias });
      setAliasMsg(`"${alias.from}" agora conta como "${alias.to}".`);
      setAlias({ from: "", to: "" });
      await load();
    } catch (err) {
      setAliasMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeAlias(key) {
    setBusy(true);
    try {
      await adminAction({ action: "removeAlias", key });
      await load();
    } catch (err) {
      setAliasMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  const isFinal = data ? data.voting.state === "after" || data.voting.state === "closed" : false;

  async function makeImage(final = isFinal) {
    setImgBusy(true);
    try {
      const slug = (n) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const base = final ? "melhores-do-ano-2026-resultado-final" : "melhores-do-ano-2026-parcial";
      const list = [];
      if (!data.company && data.companies?.length) {
        // Cada empresa tem o seu ganhador: uma imagem por empresa
        for (const [j, co] of data.companies.entries()) {
          const cats = data.categories.map((c) => ({ ...c, ranking: c.byCompany?.[j]?.ranking || [], total: c.byCompany?.[j]?.total || 0 }));
          list.push({ name: co.name, file: `${base}-${slug(co.name)}.png`, url: await generateResultImage({ categories: cats, totalVoters: co.voters, final, companyName: co.name }) });
        }
      } else {
        const coName = data.companies?.find((c) => c.id === data.company)?.name;
        list.push({ name: coName || "Geral", file: `${base}${coName ? `-${slug(coName)}` : ""}.png`, url: await generateResultImage({ categories: data.categories, totalVoters: data.totalVoters, final, companyName: coName }) });
      }
      setImg({ final, list });
    } finally {
      setImgBusy(false);
    }
  }

  // Quando a votação encerra, a imagem final é gerada sozinha (e atualizada a cada carregamento)
  useEffect(() => {
    if (data && isFinal && autoImg.current !== data.updatedAt) {
      autoImg.current = data.updatedAt;
      makeImage(true);
    }
  }, [data]); // eslint-disable-line

  function downloadImage(item) {
    const a = document.createElement("a");
    a.href = item.url;
    a.download = item.file;
    a.click();
  }

  function logout() {
    sessionStorage.removeItem(SS_KEY);
    setPassword("");
    setData(null);
  }

  if (!data) {
    return (
      <div className="page">
        <BrandLines />
        <header className="topbar"><Logos compact /></header>
        <main className="stage">
          <form className="card admin-login fade-in" onSubmit={(e) => { e.preventDefault(); load(); }}>
            <p className="eyebrow">Área restrita</p>
            <h2 className="card-title">Resultados</h2>
            <p className="card-desc">Melhores do Ano 2026</p>
            <label className="label" htmlFor="pw">Senha</label>
            <input id="pw" type="password" className="input" value={password}
              onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" />
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={loading || !password}>
              {loading ? "Entrando…" : "Entrar"}
            </button>
          </form>
        </main>
      </div>
    );
  }

  const totalVotes = data.categories.reduce((s, c) => s + c.total, 0);

  return (
    <div className="page page-admin">
      <BrandLines />
      <header className="topbar"><Logos compact /></header>
      <main className="admin">
        <div className="admin-head">
          <div>
            <p className="eyebrow">Painel do administrador</p>
            <h1 className="admin-title">Resultados · Melhores do Ano 2026</h1>
            <p className="admin-updated">Atualizado às {new Date(data.updatedAt).toLocaleTimeString("pt-BR")}</p>
          </div>
          <div className="admin-actions">
            <button className="btn btn-ghost" onClick={() => load()} disabled={loading}>{loading ? "Atualizando…" : "Atualizar"}</button>
            <button className="btn btn-ghost" onClick={exportCsv}>Exportar CSV</button>
            <button className="btn btn-link" onClick={logout}>Sair</button>
          </div>
        </div>

        {error && <p className="error">{error}</p>}

        {data.companies?.length > 0 && (
          <div className="co-filter" role="tablist" aria-label="Filtrar por empresa">
            <span className="label">Ver resultados de</span>
            <div className="seg">
              <button type="button" role="tab" aria-selected={!coFilter} className={`seg-btn ${!coFilter ? "is-on" : ""}`} onClick={() => changeFilter("")}>Geral</button>
              {data.companies.map((c) => (
                <button type="button" role="tab" key={c.id} aria-selected={coFilter === c.id}
                  className={`seg-btn ${coFilter === c.id ? "is-on" : ""}`} onClick={() => changeFilter(c.id)}>
                  {c.name} <small>({c.voters})</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="stats">
          <div className="stat"><span className="stat-n">{data.totalVoters}</span><span className="stat-l">participantes</span></div>
          <div className="stat"><span className="stat-n">{totalVotes}</span><span className="stat-l">votos registrados</span></div>
          <div className="stat"><span className="stat-n">{data.categories.length}</span><span className="stat-l">categorias</span></div>
        </div>

        <section className={`panel result-img ${isFinal ? "is-final" : ""}`}>
          <div className="panel-head">
            <h3 className="panel-title">{isFinal ? "🏆 Imagem do resultado final" : "Imagem do resultado"}</h3>
            {isFinal && <span className="badge badge-open">Votação encerrada</span>}
          </div>
          <p className="panel-note">
            {isFinal
              ? data.companies?.length && !data.company ? "Uma imagem por empresa, com o top 3 de cada categoria — gerada automaticamente, já com os nomes juntados." : "Gerada automaticamente com as categorias e os 3 primeiros de cada uma, já com os nomes juntados abaixo."
              : `A imagem final aparece aqui sozinha quando a votação encerrar (${formatLocal(data.voting.end)}). Enquanto isso, dá para ver uma prévia com a parcial.`}
          </p>
          <div className="panel-foot">
            {isFinal ? (
              <button className="btn btn-ghost btn-sm" onClick={() => makeImage(true)} disabled={imgBusy}>{imgBusy ? "Gerando…" : "Gerar novamente"}</button>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={() => makeImage(false)} disabled={imgBusy}>{imgBusy ? "Gerando…" : "Gerar prévia (parcial)"}</button>
            )}
          </div>
          {img && (
            <div className="result-previews">
              {img.list.map((it) => (
                <figure key={it.file}>
                  <img className="result-preview" src={it.url} alt={`Imagem do resultado — ${it.name}`} />
                  <figcaption>
                    <span>{it.name}</span>
                    <button className="btn btn-primary btn-sm" onClick={() => downloadImage(it)}>Baixar imagem</button>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>

        <section className="panel aliases">
          <div className="panel-head">
            <h3 className="panel-title">Juntar nomes</h3>
          </div>
          <p className="panel-note">
            Para quando a mesma pessoa foi escrita de jeitos diferentes (ex.: “Duda” → “Eduarda Campos”).
            Os votos originais não mudam: só a contagem do ranking e da imagem. Dá para desfazer a qualquer momento.
          </p>
          <form className="alias-form" onSubmit={addAlias}>
            <label className="field">
              <span className="label">Nome digitado</span>
              <input className="input input-sm" list="all-names" value={alias.from} placeholder="Ex.: Duda"
                onChange={(e) => setAlias((a) => ({ ...a, from: e.target.value }))} required />
            </label>
            <span className="alias-arrow" aria-hidden="true">→</span>
            <label className="field">
              <span className="label">Contar como</span>
              <input className="input input-sm" list="all-names" value={alias.to} placeholder="Ex.: Eduarda Campos"
                onChange={(e) => setAlias((a) => ({ ...a, to: e.target.value }))} required />
            </label>
            <button className="btn btn-primary btn-sm" disabled={busy || !alias.from.trim() || !alias.to.trim()}>Juntar</button>
            <datalist id="all-names">{(data.allNames || []).map((n) => <option key={n} value={n} />)}</datalist>
          </form>
          {aliasMsg && <p className="panel-msg">{aliasMsg}</p>}
          {data.aliases?.length > 0 && (
            <ul className="alias-list">
              {data.aliases.map((a) => (
                <li key={a.key}>
                  <span>{a.from} <b>→</b> {a.to}</span>
                  <button className="btn btn-link cat-rm" onClick={() => removeAlias(a.key)} disabled={busy}>Desfazer</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="controls">
          <form className="panel" onSubmit={saveSchedule}>
            <div className="panel-head">
              <h3 className="panel-title">Agendamento da votação</h3>
              <span className={`badge badge-${data.voting.state}`}>{STATE_LABEL[data.voting.state]}</span>
            </div>
            <div className="seg" role="radiogroup" aria-label="Modo da votação">
              {[["auto", "Automático (agenda)"], ["open", "Aberta agora"], ["closed", "Fechada agora"]].map(([v, l]) => (
                <button type="button" key={v} role="radio" aria-checked={sched?.mode === v}
                  className={`seg-btn ${sched?.mode === v ? "is-on" : ""}`}
                  onClick={() => setSched((p) => ({ ...p, mode: v }))}>{l}</button>
              ))}
            </div>
            <div className={`dates ${sched?.mode !== "auto" ? "is-dim" : ""}`}>
              <label className="field">
                <span className="label">Libera em</span>
                <input type="datetime-local" className="input input-sm" value={sched?.start || ""}
                  onChange={(e) => setSched((p) => ({ ...p, start: e.target.value }))} required />
              </label>
              <label className="field">
                <span className="label">Bloqueia em</span>
                <input type="datetime-local" className="input input-sm" value={sched?.end || ""}
                  onChange={(e) => setSched((p) => ({ ...p, end: e.target.value }))} required />
              </label>
            </div>
            <p className="panel-note">
              Horário de Brasília. Em “Automático”, a votação abre em {formatLocal(data.voting.start)} e fecha em {formatLocal(data.voting.end)}.
            </p>
            <div className="panel-foot">
              <button className="btn btn-primary btn-sm" disabled={busy}>Salvar agendamento</button>
              {schedMsg && <span className="panel-msg">{schedMsg}</span>}
            </div>
          </form>

          <div className="panel panel-danger">
            <h3 className="panel-title">Zerar votação</h3>
            <p className="panel-note">
              Apaga todos os votos e libera todo mundo para votar de novo. Não dá para desfazer —
              exporte o CSV antes se quiser guardar os resultados.
            </p>
            {!resetOpen ? (
              <button className="btn btn-danger btn-sm" onClick={() => { setResetOpen(true); setResetMsg(""); }}>
                Limpar votos e resetar
              </button>
            ) : (
              <div className="reset-confirm">
                <label className="label" htmlFor="zerar">Digite ZERAR para confirmar</label>
                <input id="zerar" className="input input-sm" value={resetText} autoComplete="off"
                  onChange={(e) => setResetText(e.target.value.toUpperCase())} />
                <div className="panel-foot">
                  <button className="btn btn-danger btn-sm" disabled={busy || resetText !== "ZERAR"} onClick={doReset}>
                    {busy ? "Zerando…" : "Confirmar e zerar"}
                  </button>
                  <button className="btn btn-link" onClick={() => { setResetOpen(false); setResetText(""); }}>Cancelar</button>
                </div>
              </div>
            )}
            {resetMsg && <p className="panel-msg">{resetMsg}</p>}
          </div>
        </section>

        <section className="panel companies">
          <div className="panel-head">
            <h3 className="panel-title">Empresas ({data.companies?.length || 0})</h3>
          </div>
          <p className="panel-note">
            Quem for votar responde primeiro “A qual empresa você pertence?” com estas opções.
            Sem nenhuma empresa cadastrada, a pergunta não aparece.
          </p>
          <form className="co-form" onSubmit={addCompany}>
            <input className="input input-sm" value={newCo} placeholder="Nome da empresa" maxLength={50}
              onChange={(e) => setNewCo(e.target.value)} aria-label="Nome da empresa" />
            <button className="btn btn-primary btn-sm" disabled={busy || newCo.trim().length < 2}>Adicionar</button>
          </form>
          {coMsg && <p className="panel-msg">{coMsg}</p>}
          {data.companies?.length > 0 && (
            <ul className="alias-list">
              {data.companies.map((c) => (
                <li key={c.id}>
                  <span>{c.name} <small className="rk-merged">· {c.voters} participante(s)</small></span>
                  {removingCo === c.id ? (
                    <span className="cat-actions">
                      <button className="btn btn-danger btn-xs" disabled={busy} onClick={() => removeCompany(c.id)}>Remover</button>
                      <button className="btn btn-link" onClick={() => setRemovingCo(null)}>Cancelar</button>
                    </span>
                  ) : (
                    <button className="btn btn-link cat-rm" onClick={() => setRemovingCo(c.id)}>Remover</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel cats">
          <div className="panel-head">
            <h3 className="panel-title">Categorias ({data.categories.length})</h3>
          </div>
          <form className="cat-form" onSubmit={addCategory}>
            <label className="field cat-emoji">
              <span className="label">Emoji</span>
              <input className="input input-sm" value={newCat.emoji} placeholder="⭐" maxLength={8}
                onChange={(e) => setNewCat((c) => ({ ...c, emoji: e.target.value }))} />
            </label>
            <label className="field">
              <span className="label">Nome da categoria</span>
              <input className="input input-sm" value={newCat.title} placeholder="Ex.: O Mestre do Café" maxLength={60} required
                onChange={(e) => setNewCat((c) => ({ ...c, title: e.target.value }))} />
            </label>
            <label className="field">
              <span className="label">Descrição</span>
              <input className="input input-sm" value={newCat.desc} placeholder="Ex.: Nunca deixa a garrafa vazia." maxLength={140}
                onChange={(e) => setNewCat((c) => ({ ...c, desc: e.target.value }))} />
            </label>
            <button className="btn btn-primary btn-sm" disabled={busy || newCat.title.trim().length < 2}>Adicionar</button>
          </form>
          {catMsg && <p className="panel-msg">{catMsg}</p>}
          <ol className="cat-list">
            {data.categories.map((c, i) => (
              <li key={c.id}>
                <span className="cat-n">{String(i + 1).padStart(2, "0")}</span>
                <span className="cat-t">{c.emoji} {c.title}<small>{c.desc}</small></span>
                {removing === c.id ? (
                  <span className="cat-actions">
                    <span className="cat-warn">{c.total > 0 ? `Apaga ${c.total} voto(s).` : "Remover?"}</span>
                    <button className="btn btn-danger btn-xs" disabled={busy} onClick={() => removeCategory(c.id)}>Remover</button>
                    <button className="btn btn-link" onClick={() => setRemoving(null)}>Cancelar</button>
                  </span>
                ) : (
                  <button className="btn btn-link cat-rm" onClick={() => setRemoving(c.id)} aria-label={`Remover ${c.title}`}>Remover</button>
                )}
              </li>
            ))}
          </ol>
        </section>

        <div className="results">
          {data.categories.map((c, i) => {
            const max = c.ranking[0]?.votes || 1;
            const leaders = c.ranking.filter((r) => r.votes === c.ranking[0]?.votes);
            const expanded = open[c.id];
            const list = expanded ? c.ranking : c.ranking.slice(0, 5);
            return (
              <article className="result" key={c.id}>
                <header className="result-head">
                  <span className="result-num">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <h3 className="result-title">{c.emoji} {c.title}</h3>
                    <p className="result-desc">{c.desc}</p>
                  </div>
                  <span className="result-total">{c.total} {c.total === 1 ? "voto" : "votos"}</span>
                </header>

                {c.ranking.length === 0 ? (
                  <p className="result-empty">Nenhum voto ainda.</p>
                ) : (
                  <>
                    {c.byCompany?.length > 0 ? (
                      <div className="winners-co">
                        {c.byCompany.map((g) => {
                          const top = g.ranking.filter((r) => r.votes === g.ranking[0]?.votes);
                          return (
                            <div className="winner" key={g.id}>
                              <span className="winner-label">{g.name}{top.length > 1 ? " · empate" : ""}</span>
                              <span className="winner-name">{top.length ? top.map((l) => l.name).join(" · ") : "—"}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="winner">
                        <span className="winner-label">{leaders.length > 1 ? "Empate na liderança" : "Liderando"}</span>
                        <span className="winner-name">{leaders.map((l) => l.name).join(" · ")}</span>
                      </div>
                    )}
                    {c.byCompany?.length > 0 ? null : (
                      <>
                    <ol className="ranking">
                      {list.map((r, k) => (
                        <li key={r.name + k} className={r.votes === max ? "is-top" : ""}>
                          <span className="rk-pos">{k + 1}º</span>
                          <span className="rk-name" title={r.merged ? `Soma de: ${r.variants.join(", ")}` : undefined}>{r.name}{r.merged && <small className="rk-merged"> · {r.variants.length} grafias</small>}</span>
                          <span className="rk-bar"><span style={{ width: `${(r.votes / max) * 100}%` }} /></span>
                          <span className="rk-votes">{r.votes}</span>
                        </li>
                      ))}
                    </ol>
                    {c.ranking.length > 5 && (
                      <button className="btn btn-link" onClick={() => setOpen((o) => ({ ...o, [c.id]: !expanded }))}>
                        {expanded ? "Mostrar menos" : `Ver todos (${c.ranking.length})`}
                      </button>
                    )}
                      </>
                    )}
                    {c.byCompany?.length > 0 && (
                      <div className="by-co">
                        <p className="by-co-title">Top 3 por empresa</p>
                        {c.byCompany.map((g) => (
                          <div className="by-co-group" key={g.id}>
                            <div className="by-co-head"><span>{g.name}</span><small>{g.total} {g.total === 1 ? "voto" : "votos"}</small></div>
                            {g.ranking.length === 0 ? (
                              <p className="result-empty">Nenhum voto.</p>
                            ) : (
                              <ol className="by-co-list">
                                {g.ranking.slice(0, expanded ? g.ranking.length : 3).map((r, k) => (
                                  <li key={r.name + k} className={r.votes === g.ranking[0].votes ? "is-top" : ""}>
                                    <span className="rk-pos">{k + 1}º</span><span className="rk-name">{r.name}</span><span className="rk-votes">{r.votes}</span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {c.byCompany?.length > 0 && (
                      <details className="geral">
                        <summary>Soma de todas as empresas ({c.total} {c.total === 1 ? "voto" : "votos"})</summary>
                        <ol className="ranking">
                          {list.map((r, k) => (
                            <li key={r.name + k} className={r.votes === max ? "is-top" : ""}>
                              <span className="rk-pos">{k + 1}º</span>
                              <span className="rk-name">{r.name}</span>
                              <span className="rk-bar"><span style={{ width: `${(r.votes / max) * 100}%` }} /></span>
                              <span className="rk-votes">{r.votes}</span>
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
