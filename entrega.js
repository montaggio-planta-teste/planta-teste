/* ENTREGA 0.4 · PROTÓTIPO SÓ NO SITE DE TESTE (Claude, 21/12/2026, pedido do Gustavo).
   Desenho: PLANO_0.4_E_1.07.md §8 + protótipo do Codex (design_0.4) + retorno 1.
   Lê do SharePoint o último envio confirmado da obra aberta e as fotos dos envios (as mesmas da "Sincronizar fotos").
   As escolhas da revisão (OC entra/fica de fora, extra, pendências, finalizar, liberar) ficam SÓ NESTE APARELHO
   (localStorage "online:entrega-teste:<obra>"): nada é gravado no SharePoint e nenhum aviso é enviado.
   Não existe no app_0.3 nem na produção: o montar_site_teste.py copia este arquivo e liga o botão "Entrega". */
(function(){
  "use strict";
  var E = { obra: null, env: null, vis: null, pecas: null, fotos: null, locais: [], cor: "", html: null, aberto: null, voltar: null, ocupado: false, passo: null, oc: null, ponto: false, detalhes: false, minis: [], aba: "lider", carregando: false };

  function $e(id){ return document.getElementById(id); }
  function h(s){ return esc(s); }
  function chave(o){ return "entrega-teste2:" + o.id;   /* 22/12: "O que aconteceu?" muda as respostas; a revisão antiga fica guardada na chave velha */ }
  function estado(o){ var s = ler(chave(o), null) || {}; s.oc = s.oc || {}; s.pend = s.pend || {}; return s; }
  function salvar(o, s){ gravar(chave(o), s); }
  function quando(iso){ return iso ? dataHora(iso) : "—"; }
  function papel(){ try{ return perfil().papel; }catch(e){ return ""; } }
  function quem(){ var c = conta(); return (c && (c.name || c.username)) || "?"; }

  /* var PECAS = {...}; da planta (JSON); lê com contagem de chaves respeitando strings */
  function jsonDaPlanta(html, nome){
    var m = new RegExp("var " + nome + "\\s*=\\s*\\{").exec(html); if(!m) return null;
    var i = m.index + m[0].length - 1, n = 0, str = false, q = "", j;
    for(j = i; j < html.length; j++){
      var c = html[j];
      if(str){ if(c === "\\"){ j++; continue; } if(c === q) str = false; continue; }
      if(c === '"' || c === "'"){ str = true; q = c; continue; }
      if(c === "{") n++; else if(c === "}"){ n--; if(!n) break; }
    }
    try{ return JSON.parse(html.slice(i, j + 1)); }catch(e){ return null; }
  }
  function rotPeca(id){
    var p = E.pecas && E.pecas[id], cod = String(id).replace(/^peca-/, "");
    if(!p) return cod;
    return cod + " · " + (p.i || "") + (p.e ? " · Estr. " + p.e : "") + (p.n ? " · Nível " + p.n : "") + (p.a ? " · aba " + p.a : "");
  }
  /* "Abrir na planta" (22/12): só na obra que este aparelho marca. Usa os caminhos que a planta já tem (aba, "Qual peça?"
     e a lista de ocorrências); a planta não muda. */
  function podeAbrir(){ return !CONSULTA && !(E.obra && E.obra.somenteConsulta); }
  function btAbrir(tipo, id){ return podeAbrir() ? '<button type="button" class="en-link" data-abrir="' + tipo + '" data-id="' + h(id) + '">Abrir na planta</button>' : ""; }
  function docPlanta(){ try{ return $e("planta").contentDocument; }catch(e){ return null; } }
  function abrirFicha(tipo, id){
    var d = docPlanta(), cx = d && d.getElementById(tipo === "oc" ? "o-lista" : "escolha"); if(!cx) return false;
    if(tipo === "peca" && !d.getElementById(id)){
      var a = (E.pecas[id] || {}).a;
      [].some.call(d.querySelectorAll("#abas button[data-area]"), function(b){ var n = b.querySelector("span"); if(a && n && n.textContent === a){ b.click(); return true; } return false; });
    }
    var bt = d.createElement("button"); bt.type = "button"; bt.hidden = true; bt.setAttribute(tipo === "oc" ? "data-oc-abre" : "data-id", id);
    cx.appendChild(bt); bt.click(); bt.remove(); return true;
  }
  function abrirNaPlanta(tipo, id){
    if(!docPlanta()){ aviso("Não consegui abrir na planta. Procure pelo código.", "erro"); avisoSome(5000); return; }
    fechar();
    if(!abrirFicha(tipo, id)){ aviso("Não consegui abrir na planta. Procure pelo código.", "erro"); avisoSome(5000); }
  }

  /* ---------- o que está NESTE aparelho (22/12, Gustavo: "tirei a foto e não atualizou") ----------
     Só para quem marca a obra. A planta aberta é a verdade do que o líder vê; o envio é o que o ADM vê. */
  function esperar(teste, ms){ var t0 = Date.now(); return new Promise(function(ok){ (function v(){ var r = false; try{ r = teste(); }catch(e){}
    Promise.resolve(r).then(function(x){ if(x) return ok(x); if(Date.now() - t0 > ms) return ok(null); setTimeout(v, 200); }, function(){ ok(null); }); })(); }); }
  function fotosDoBanco(banco){
    return new Promise(function(ok){
      if(!banco) return ok([]);
      var r = indexedDB.open(banco); r.onerror = function(){ ok([]); };
      r.onsuccess = function(){ var db = r.result; if(!db.objectStoreNames.contains("fotos")){ db.close(); return ok([]); }
        var q = db.transaction("fotos").objectStore("fotos").getAll(); q.onsuccess = function(){ db.close(); ok(q.result || []); }; q.onerror = function(){ db.close(); ok([]); }; };
    });
  }
  function jsonLS(k){ try{ return JSON.parse(localStorage.getItem(k) || "null"); }catch(e){ return null; } }
  function lerAparelho(o){
    E.vis = E.env; E.locais = []; E.cor = "";
    var info = PLANTA_INFO; if(!podeAbrir() || OBRA !== o || !info || !E.env) return Promise.resolve();
    var x = jsonLS(info.chave), reg = x && typeof x === "object" && "reg" in x ? x.reg : x;
    if(reg && Object.keys(reg).length) E.vis = Object.assign({}, E.env, { reg: reg, oc: jsonLS(info.chave + ":oc") || {}, grupos: jsonLS(info.chave + ":grupos") || E.env.grupos });
    return Promise.all([fotosDoBanco(info.banco), Nucleo.observar(o, info).catch(function(){})]).then(function(r){
      E.locais = r[0]; E.cor = Nucleo.estadoEnvio(o, info).cor; });
  }
  function novas(){ return E.locais.filter(function(f){ return !f.enviada; }); }
  function faltaEnviar(){ return ["amarelo", "vermelho", "azul", "migracao"].indexOf(E.cor) >= 0; }

  /* foto tirada DENTRO da Entrega: entra pelo caminho "da galeria" da própria planta (carimbo, nome e banco são os dela).
     Esse caminho não muda a data de conclusão da peça; o da CÂMERA mudaria para hoje. */
  function campoFoto(camera){
    var id = camera ? "en-arq-camera" : "en-arq-galeria", x = $e(id);
    if(!x){ x = document.createElement("input"); x.type = "file"; x.id = id; x.accept = "image/*"; x.hidden = true; if(camera) x.setAttribute("capture", "environment");
      $e("entrega").appendChild(x);
      x.onchange = function(){ var f = x.files && x.files[0], al = E.alvoFoto; x.value = ""; if(f && al) guardarFoto(al.tipo, al.id, f); }; }
    return x;
  }
  function pedirFoto(tipo, id, camera){ if(E.ocupado) return; E.alvoFoto = { tipo: tipo, id: id }; campoFoto(camera).click(); }
  function guardarFoto(tipo, id, arq){
    var o = E.obra, info = PLANTA_INFO, d = docPlanta(); if(E.ocupado || !d || !info || OBRA !== o) return;
    E.ocupado = true; aviso("Guardando a foto…", "");
    var antes = 0, folha = tipo === "oc" ? "f-oc" : "f-peca", msg = "";
    fotosDoBanco(info.banco).then(function(l){ antes = l.length;
      if(!abrirFicha(tipo, id)) throw new Error("A planta não abriu a ficha.");
      return esperar(function(){ var f = d.getElementById(folha), el = d.getElementById(id);
        return f && f.getAttribute("aria-hidden") === "false" && (tipo === "oc" || (el && el.classList.contains("sel"))); }, 5000);
    }).then(function(ok){
      if(!ok) throw new Error("A planta não abriu a ficha.");
      var inp = d.getElementById(tipo === "oc" ? "o-galeria" : "p-galeria"), bt = d.getElementById(tipo === "oc" ? "o-ad-gal-d" : "p-gal-fim");
      if(!inp || !bt) throw new Error("Esta planta não aceita foto por aqui. Use Abrir na planta.");
      inp.click = function(){};                 /* o botão da planta só escolhe o DEPOIS; o arquivo já está aqui */
      try{ bt.click(); } finally{ delete inp.click; }
      var dt = new DataTransfer(); dt.items.add(arq); inp.files = dt.files;
      inp.dispatchEvent(new (d.defaultView.Event)("change", { bubbles: true }));
      return esperar(function(){ msg = (/Esta foto já foi anexada[^.]*\.|Arquivo de imagem inválido\.|Não (?:consegui|foi possível)[^.]*\./.exec(d.body.innerText) || [""])[0];
        return msg ? "erro" : fotosDoBanco(info.banco).then(function(l){ return l.length > antes ? "ok" : null; }); }, 20000);
    }).then(function(r){
      if(r !== "ok") throw new Error(msg || "A foto não foi guardada. Tente de novo.");
      aviso("✓ Foto guardada neste aparelho. Falta ENVIAR.", "ok"); avisoSome(5000); E.aberto = null;
    }).catch(function(e){ aviso("<b>Não consegui guardar a foto.</b> " + h(e.message || e), "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]);
    }).then(function(){
      var x = d.querySelector('[data-fecha="' + folha + '"]'), f = d.getElementById(folha); if(x && f && f.getAttribute("aria-hidden") === "false") x.click();
      E.ocupado = false; if(E.obra === o && OBRA === o) return lerAparelho(o).then(repintar);
    });
  }
  function enviarAgora(){
    var d = docPlanta(), b = d && d.getElementById("b-enviar"); if(!b) return;
    E.voltar = { obra: E.obra, em: Date.now() }; fechar(); b.click();   /* o ENVIAR é o da planta, sem atalho; quando confirmar, a Entrega volta sozinha */
  }

  /* ---------- pedaço da planta ao lado do item (22/12) ----------
     Desenho da própria planta (estilo + SVG da aba), sem os programas dela, num quadro separado. Só mostra. */
  function areaDe(tipo, id){
    var secs = (E.html || "").match(/<script type="text\/plain" data-area="\d+">[\s\S]*?<\/script>/g) || [], i;
    if(tipo === "peca"){ for(i = 0; i < secs.length; i++) if(secs[i].indexOf('id="' + id + '"') >= 0) return secs[i]; return null; }
    var x = (E.vis.oc || {})[id] || {}, nomes = [];
    try{ var m = /var AREAS\s*=\s*\[/.exec(E.html); if(m) E.html.slice(m.index, E.html.indexOf("\n", m.index)).replace(/\{"nome":"((?:[^"\\]|\\.)*)"/g, function(_, n){ nomes.push(JSON.parse('"' + n + '"')); return ""; }); }catch(e){}
    return secs[Math.max(0, nomes.indexOf(x.area))] || null;
  }
  function mapa(cx){
    var tipo = cx.getAttribute("data-mapa"), id = cx.getAttribute("data-id"), sec = areaDe(tipo, id), oc = tipo === "oc" ? (E.vis.oc || {})[id] : null;
    if(!sec || (oc && typeof oc.x !== "number")){ cx.innerHTML = "<p>Sem o ponto na planta.</p>"; return; }
    var est = (E.html.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join(""), fr = document.createElement("iframe"), z = 1, base = null;
    fr.title = "Onde fica na planta"; fr.setAttribute("sandbox", "allow-same-origin");
    fr.srcdoc = "<!doctype html><meta charset=utf-8>" + est + "<style>html,body{margin:0!important;padding:0!important;height:100%!important;overflow:hidden!important;background:#fff!important;display:block!important}"
      + "#planta{position:absolute!important;inset:0;width:100%!important;height:100%!important;display:block!important;background:#fff;pointer-events:none}*{animation:none!important}</style>"
      + sec.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    function enq(){ var s = fr.contentDocument && fr.contentDocument.getElementById("planta"); if(!s || !base) return; var w = base.w * z, hh = base.h * z;
      s.setAttribute("viewBox", (base.x - w / 2) + " " + (base.y - hh / 2) + " " + w + " " + hh); }
    fr.onload = function(){
      var d = fr.contentDocument, s = d && d.getElementById("planta"); if(!s) return;
      var vb = s.viewBox.baseVal, W = vb.width, H = vb.height, reg = E.vis.reg || {};
      Object.keys(reg).forEach(function(k){ var e = d.getElementById(k); if(e && reg[k]) e.setAttribute("data-status", reg[k].st || "pendente"); });
      var px, py, r = Math.max(W, H) / 60, el = oc ? null : d.getElementById(id);
      if(oc){ px = oc.x; py = oc.y; }
      else { if(!el) return; var bb = el.getBBox(), m = s.getCTM().inverse().multiply(el.getCTM()), p = s.createSVGPoint(); p.x = bb.x + bb.width / 2; p.y = bb.y + bb.height / 2; p = p.matrixTransform(m); px = p.x; py = p.y;
        r = Math.max(r, Math.max(bb.width, bb.height) * 0.7); el.classList.add("sel"); }
      var c = d.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("cx", px); c.setAttribute("cy", py); c.setAttribute("r", r); c.setAttribute("id", "en-alvo");
      c.setAttribute("style", "fill:none;stroke:#a65a00;stroke-width:6px;vector-effect:non-scaling-stroke"); s.appendChild(c);
      base = { x: px, y: py, w: r * 14, h: r * 14, max: Math.max(W, H) * 1.05 / (r * 14), cx: vb.x + W / 2, cy: vb.y + H / 2 }; enq(); cx.setAttribute("data-pronto", "1");
    };
    var bs = document.createElement("div"); bs.className = "en-mapa-bt";
    [["−", "Afastar", 1.7], ["+", "Aproximar", 1 / 1.7]].forEach(function(b){ var x = document.createElement("button"); x.type = "button"; x.textContent = b[0]; x.setAttribute("aria-label", b[1]);
      x.onclick = function(){ if(base){ z = Math.max(0.35, Math.min(base.max, z * b[2])); enq(); } }; bs.appendChild(x); });
    cx.replaceChildren(fr, bs);
  }
  function cartaoMapa(tipo, id, acoes, abre){ return '<div class="en-onde"><div class="en-onde-m"><div class="en-mapa" data-mapa="' + tipo + '" data-id="' + h(id) + '"></div>' + (abre ? btAbrir(abre, id) : "") + '</div><div class="en-onde-a">' + acoes + '</div></div>'; }
  function btTirar(tipo, id){ return podeAbrir() ? '<button type="button" class="en-bt" data-tirar="' + tipo + '" data-id="' + h(id) + '" data-cam="1">Tirar foto do DEPOIS</button>'
    + '<button type="button" class="en-bt sec" data-tirar="' + tipo + '" data-id="' + h(id) + '">Escolher da galeria</button>' : ""; }

  function listaOcs(env){
    var oc = env.oc || {}, l = [];
    if(Array.isArray(oc)) oc.forEach(function(x){ if(x && x.id) l.push([x.id, x]); });
    else Object.keys(oc).forEach(function(k){ l.push([k, oc[k]]); });
    return l.filter(function(p){ return !p[1].apagada; }).sort(function(a, b){ return (a[1].n || 0) - (b[1].n || 0); });
  }
  function fotosDe(id, alvo){
    if(!E.fotos) return [];
    var tem = {}; E.fotos.forEach(function(f){ if(f.nome) tem[f.nome] = 1; });
    return E.fotos.concat(E.locais.filter(function(f){ return !f.nome || !tem[f.nome]; })).filter(function(f){
      var ps = typeof Nucleo.pecasDaFoto === "function" ? Nucleo.pecasDaFoto(f, E.vis.grupos) : [f.peca];
      return (f.peca === id || ps.indexOf(id) >= 0) && (!alvo || f.alvo === alvo);
    });
  }

  /* toque na contagem abre a galeria do app (22/12): lider, ADM e Darlan conferem a evidencia sem sair da Entrega */
  function btFotos(id, n){ return n ? '<button type="button" class="en-foto" data-foto="' + h(id) + '">Ver ' + n + (n === 1 ? " foto" : " fotos") + '</button>' : '<span class="en-sub">sem foto</span>'; }

  /* ---------- as contas (fatos do envio; regras do §8.3) ---------- */
  function contas(o){
    var env = E.vis, s = estado(o), reg = env.reg || {}, P = E.pecas || {};
    var conc = Object.keys(reg).filter(function(k){ return reg[k] && reg[k].st === "concluido"; });
    var tipos = {};
    Object.keys(P).forEach(function(k){ var t = P[k].i || "?"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 }; tipos[t].projeto += (P[k].q || 1); });
    conc.forEach(function(k){ var t = P[k] ? P[k].i : "Fora da planta"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 };
      tipos[t].conc += (P[k] ? P[k].q || 1 : 1); if(!P[k]) tipos[t].fora++; });
    var semDepois = E.fotos ? conc.filter(function(k){ return !fotosDe(k, "fim").length; }) : null;
    var comAntes = E.fotos ? conc.filter(function(k){ return fotosDe(k, "ini").length; }).length : null;
    var ocs = listaOcs(env).map(function(p){
      var id = p[0], x = p[1], r = s.oc[id] || {}, fotos = fotosDe(id);
      var entra = !!r.oq && r.destino === "entra", feito = r.oq === "feito", resp = r.extra === true || r.extra === false;
      return { id: id, x: x, r: r, fotos: fotos, revisada: !!r.oq && (r.destino === "fora" || (entra && (!feito || resp))), precisaFoto: entra && feito && r.extra === true && !fotos.length };
    });
    /* bloqueios = só os do PLANO §8.3 (retorno 1 do Codex: pendência vazia NÃO bloqueia; fica "Não informado" à vista).
       Cada bloqueio leva ao primeiro item a corrigir (alvo = id do bloco na tela). */
    var bloq = [], alvo = [];
    if(!E.fotos){ bloq.push("Busque as fotos dos envios para conferir o DEPOIS."); alvo.push("en-b-fotos"); }
    else if(semDepois.length){ bloq.push("Falta o DEPOIS de " + semDepois.length + (semDepois.length === 1 ? " peça." : " peças.")); alvo.push("en-b-fotos"); }
    var nRev = ocs.filter(function(c){ return c.revisada; }).length, prox = ocs.filter(function(c){ return !c.revisada; })[0];
    if(nRev < ocs.length){ bloq.push("Revise as ocorrências (" + nRev + " de " + ocs.length + ")."); alvo.push("oc-" + prox.id); }
    var semFoto = ocs.filter(function(c){ return c.precisaFoto; });
    if(semFoto.length){ bloq.push(semFoto.length === 1 ? "Falta a foto da peça extra feita (1 ocorrência)." : "Falta a foto da peça extra feita (" + semFoto.length + " ocorrências)."); alvo.push("oc-" + semFoto[0].id); }
    if(podeAbrir() && faltaEnviar()){ bloq.push("Falta ENVIAR o que está só neste aparelho."); alvo.push("en-b-envio"); }
    var avisos = [];
    if(s.pend.tipo !== "sem" && s.pend.tipo !== "ha") avisos.push("Pendências da entrega: Não informado.");
    if(s.pend.tipo === "ha" && !String(s.pend.txt || "").trim()) avisos.push("Há pendências, mas nenhuma foi descrita.");
    return { s: s, conc: conc, tipos: tipos, semDepois: semDepois, comAntes: comAntes, ocs: ocs, nRev: nRev, bloq: bloq, alvo: alvo, avisos: avisos };
  }

  /* ---------- tela: opção A do Codex, por etapas (design_0.4/retorno_2), escolhida pelo Gustavo em 22/12 ----------
     Líder: Fotos -> Ocorrências -> Comentários especiais -> Finalizar, uma por vez. ADM e Darlan: folha de leitura. */
  var URLS = [];
  function nomeObra(o){ return o.nome.replace(/^TESTE · /, "").replace(/ · ENTREGA 0\.4.*$/, ""); }
  function plural(n, um, varios){ return n + " " + (n === 1 ? um : varios); }
  function cab(o, k){
    var env = E.env, tit = E.aba === "adm" ? "Entrega · ADM" : E.aba === "darlan" ? "Relatório de obra" : "Validação da entrega";
    return '<div class="en-topo"><b>Entrega</b><label>Ver como <select id="en-papel">' + [["lider", "Líder"], ["adm", "ADM"], ["darlan", "Darlan"]].map(function(a){
        return '<option value="' + a[0] + '"' + (E.aba === a[0] ? " selected" : "") + '>' + a[1] + '</option>'; }).join("") + '</select></label><button type="button" id="en-fechar">Voltar à planta</button></div>'
      + '<div class="en-tit"><div><span class="en-tag">' + tit + '</span><h1>' + h(nomeObra(o)) + ' <small>· ' + plural(k.conc.length, "peça", "peças") + '</small></h1></div></div>'
      + '<details class="en-det" id="en-detalhes"' + (E.detalhes ? " open" : "") + '><summary>Detalhes da obra</summary><p>Líder do envio: ' + h(env.lider || "?") + '<br>Último envio confirmado: ' + h(quando(env.confirmadoEm)) + (env.autor ? " · " + h(env.autor) : "")
      + '<br>Planta ' + h(env.versao || "") + (env.arquivo ? '<br>Arquivo: ' + h(env.arquivo) : "") + '</p><p>Protótipo 0.4, só no site de teste. O que você responde aqui fica só neste aparelho e ninguém é avisado.</p>'
      + '<div class="en-linha"><button type="button" class="en-bt sec" id="en-atualizar">Atualizar</button><button type="button" class="en-bt sec" id="en-zerar">Zerar minhas escolhas (só no teste)</button></div></details>';
  }
  /* ---- etapas ---- */
  function etapas(k){
    var s = k.s, env = podeAbrir() && faltaEnviar(), f = !!E.fotos && !k.semDepois.length, ocOk = k.nRev === k.ocs.length && !k.ocs.some(function(c){ return c.precisaFoto; });
    return [
      { t: "Fotos", s: !E.fotos ? "Buscar fotos" : k.semDepois.length ? plural(k.semDepois.length, "foto faltando", "fotos faltando") : env ? "Falta ENVIAR" : "Conferidas", ok: f && !env },
      { t: "Ocorrências", s: !k.ocs.length ? "Nenhuma" : k.nRev < k.ocs.length ? k.nRev + " de " + k.ocs.length + " revisadas" : ocOk ? k.nRev + " de " + k.ocs.length + " revisadas" : "Falta foto da extra", ok: ocOk },
      { t: "Comentários especiais", s: s.pend.tipo === "ha" ? "Há pendências" : s.pend.tipo === "sem" ? "Sem pendências" : String(s.coment || "").trim() ? "Com comentário" : "Recados e pendências", ok: !!(s.pend.tipo || String(s.coment || "").trim()) },
      { t: "Finalizar", s: k.bloq.length ? "Faltam itens" : "Pronta", ok: false }];
  }
  function primeiraAberta(k){ var e = etapas(k); return !e[0].ok ? 0 : !e[1].ok ? 1 : !e[2].ok ? 2 : 3; }
  function titulo(t, s){ return '<h2>' + t + '</h2>' + (s ? '<p class="en-sub">' + s + '</p>' : ""); }
  function blocoEnvio(k, principal){
    if(!podeAbrir() || k.s.finalizada || !faltaEnviar()) return "";
    var n = novas();
    return '<div class="en-envio" id="en-b-envio"><h3>' + (navigator.onLine ? "Falta ENVIAR" : "Sem sinal") + '</h3><p>' + (n.length ? plural(n.length, "foto está", "fotos estão") + " só neste aparelho." : "Há alterações da planta só neste aparelho.")
      + (navigator.onLine ? " Envie para poder finalizar." : " Está tudo guardado. Envie quando o sinal voltar.") + '</p>'
      + (n.length ? '<div class="en-minis">' + n.slice(0, 12).map(function(f){ return mini(f, /^oc-/.test(f.peca) ? "Ocorrência" : rotPeca(f.peca).split(" · ").slice(0, 2).join(" · ")); }).join("") + '</div>' : "")
      + '<button type="button" class="en-bt' + (principal ? "" : " sec") + '" id="en-enviar">ENVIAR agora</button><p class="en-sub">Abre o ENVIAR da planta. Quando chegar no SharePoint, esta tela volta sozinha.</p></div>';
  }
  /* miniatura: toque abre a foto grande do app */
  function mini(f, rot){ E.minis.push({ f: f, rot: rot }); return '<button type="button" class="en-mini" data-mini="' + (E.minis.length - 1) + '"><img alt=""><span>' + h(rot) + '</span></button>'; }
  function etapaFotos(k){
    if(!E.fotos) return titulo("Validação das fotos", "Para conferir o DEPOIS, este aparelho precisa das fotos dos envios.") + '<button type="button" class="en-bt" id="en-buscar">Buscar fotos dos envios</button>';
    var falta = k.semDepois, t = titulo("Validação das fotos", (k.conc.length - falta.length) + " de " + k.conc.length + " peças com DEPOIS · ANTES é opcional (" + k.comAntes + " com ANTES)");
    if(falta.length){
      var id = falta.indexOf(E.aberto) >= 0 ? E.aberto : falta[0], p = E.pecas[id] || {}, cod = String(id).replace(/^peca-/, ""); E.aberto = id;
      t += '<div class="en-linha en-entre"><h3>' + h(cod + " · " + (p.i || "")) + '</h3>' + (falta.length > 1 ? '<select id="en-falta" aria-label="Peça sem foto">' + falta.map(function(x, i){ var q = E.pecas[x] || {};
          return '<option value="' + h(x) + '"' + (x === id ? " selected" : "") + '>' + (i + 1) + " de " + falta.length + " · " + h(String(x).replace(/^peca-/, "") + " · " + (q.a || q.i || "")) + '</option>'; }).join("") + '</select>' : "") + '</div>'
        + '<p class="en-sub">' + h([p.a ? "Aba " + p.a : "", p.e ? "Estrutura " + p.e : "", p.n ? "Nível " + p.n : ""].filter(Boolean).join(" · ")) + '</p>'
        + cartaoMapa("peca", id, '<h3>Falta a foto do DEPOIS</h3><p class="en-sub">Fotografe a peça no ponto marcado na planta. A data em que ela foi concluída não muda.</p>' + btTirar("peca", id), "peca");
    } else t += '<p class="en-ok">✓ Todas as peças concluídas têm DEPOIS.</p>';
    t += blocoEnvio(k, !falta.length) + blocoIndice(k, "Conferir ANTES e DEPOIS");
    if(!falta.length && !faltaEnviar()) t += '<div class="en-pe"><button type="button" class="en-bt" data-passo="1">Validar ocorrências →</button></div>';
    return t;
  }
  function blocoIndice(k, tit){
    var linhas = k.conc.map(function(id){
      var a = fotosDe(id, "ini").length, d = fotosDe(id, "fim").length;
      return '<li data-busca="' + h(rotPeca(id).toLowerCase()) + '"><span>' + h(rotPeca(id)) + '</span><em class="' + (E.fotos && !d ? "" : "en-okc") + '">'
        + (E.fotos ? (d ? "DEPOIS ✓" : "sem DEPOIS") + (a ? " · ANTES ✓" : "") : "fotos não buscadas") + '</em>' + (a + d ? btFotos(id, a + d) : "") + '</li>'; }).join("");
    return '<details class="en-grp"><summary>' + tit + ' <span class="en-ct">' + k.conc.length + '</span></summary>'
      + '<input type="search" id="en-busca" placeholder="Procurar por código ou tipo (ex.: 3D3E7, coluna)"><ul class="en-lista" id="en-indice">' + linhas + '</ul></details>';
  }
  /* 22/12 (Gustavo): primeiro o que aconteceu; o destino vem sugerido e o líder pode mudar */
  var OQ = [["feito", "Foi feito", "trocado ou consertado · entra no relatório", "entra"], ["visto", "Só vi o dano", "não foi feito · fica de fora", "fora"],
            ["canib", "Posição canibalizada", "tiramos peça daqui · entra só como aviso", "entra"], ["outro", "Outro recado", "espera, pedido, dúvida · fica de fora", "fora"]];
  function oqDe(r){ return OQ.filter(function(q){ return q[0] === r.oq; })[0] || null; }
  function destinoTxt(r){ var q = oqDe(r); if(!q) return "Não revisada";
    return q[1] + " · " + (r.destino === "fora" ? "fica de fora (só o ADM vê)" : r.oq === "feito" ? "entra no relatório" + (r.extra === true ? " · peça extra" : r.extra === false ? " · não é extra" : "") : "entra como aviso"); }
  function etapaOcs(k){
    var l = k.ocs; if(!l.length) return titulo("Validação das ocorrências", "Nenhuma ocorrência registrada nesta obra.") + '<div class="en-pe"><button type="button" class="en-bt" data-passo="2">Comentários especiais →</button></div>';
    var c = l.filter(function(x){ return x.id === E.oc; })[0] || l.filter(function(x){ return !x.revisada || x.precisaFoto; })[0] || l[0]; E.oc = c.id;
    var x = c.x, r = c.r, peca = x.pecaRot || (x.peca ? rotPeca(x.peca) : ""), i = l.indexOf(c);
    var t = titulo("Validação das ocorrências", k.nRev + " de " + l.length + " revisadas") + '<progress max="' + l.length + '" value="' + k.nRev + '"></progress>'
      + '<div class="en-linha en-entre"><select id="en-qual-oc" aria-label="Ocorrência">' + l.map(function(y){ return '<option value="' + h(y.id) + '"' + (y === c ? " selected" : "") + '>OC ' + h(y.x.n) + (y.revisada && !y.precisaFoto ? " ✓" : "") + '</option>'; }).join("") + '</select>'
      + '<button type="button" class="en-link" data-ponto="1">' + (E.ponto ? "Esconder planta" : "Ver ponto na planta") + '</button></div>'
      + '<div class="en-oc" id="oc-' + h(c.id) + '"><p class="en-txt">' + h(x.txt || "(sem texto)") + '</p><p class="en-sub">' + h([x.dia ? dia(x.dia) : "", peca ? "Peça: " + peca : "Sem peça ligada"].filter(Boolean).join(" · ")) + '</p>'
      + (c.fotos.length ? '<div class="en-minis">' + c.fotos.slice(0, 8).map(function(f, j){ var e = typeof Nucleo.etapaDaFotoOc === "function" ? Nucleo.etapaDaFotoOc(f) : null; return mini(f, e || "Foto " + (j + 1)); }).join("") + '</div>' : '<p class="en-sub">Sem foto.</p>')
      + (E.ponto ? cartaoMapa("oc", c.id, '<p class="en-sub">O círculo mostra onde a ocorrência foi marcada.</p>', "oc") : "") + '</div>';
    if(k.s.finalizada) return t + '<p class="en-dest">' + h(destinoTxt(r)) + '</p>';
    t += '<h3>O que aconteceu?</h3><div class="en-oq">' + OQ.map(function(q){ return '<button type="button" data-q="' + q[0] + '" class="' + (r.oq === q[0] ? "on" : "") + '"><b>' + q[1] + '</b><small>' + q[2] + '</small></button>'; }).join("") + '</div>';
    if(r.oq){
      if(r.oq === "feito" && r.destino === "entra") t += '<h3>É peça extra (fora do projeto)?</h3><div class="en-oq en-dois"><button type="button" data-x="1" class="' + (r.extra === true ? "on" : "") + '"><b>Sim</b></button><button type="button" data-x="0" class="' + (r.extra === false ? "on" : "") + '"><b>Não</b></button></div>';
      if(c.precisaFoto) t += '<div class="en-falta"><b>Peça extra precisa de foto.</b><div class="en-linha">' + btTirar("oc", c.id) + '</div></div>';
      t += '<div class="en-linha en-entre en-dest"><span>' + h(destinoTxt(r)) + '</span><button type="button" class="en-link" data-d="' + (r.destino === "entra" ? "fora" : "entra") + '">' + (r.destino === "entra" ? "Deixar de fora" : r.oq === "feito" ? "Incluir no relatório" : "Incluir como aviso") + '</button></div>';
    }
    var pend = l.filter(function(y){ return y !== c && (!y.revisada || y.precisaFoto); }).length;
    return t + '<div class="en-pe"><button type="button" class="en-bt' + (c.revisada && !c.precisaFoto ? "" : " espera") + '" id="en-avancar">' + (pend ? "Confirmar e avançar →" : "Confirmar e ir para os comentários →") + '</button></div>';
  }
  function etapaComent(k){
    var s = k.s, p = s.pend;
    return titulo("Comentários especiais", "O que precisa constar no relatório desta obra? É opcional.")
      + '<textarea id="en-coment" rows="4" aria-label="Comentários especiais" placeholder="Ex.: a equipe do cliente acompanhou a conferência.">' + h(s.coment || "") + '</textarea>'
      + '<h3>Ficou algo por fazer?</h3><div class="en-oq en-dois"><button type="button" data-p="sem" class="' + (p.tipo === "sem" ? "on" : "") + '"><b>Sem pendências</b></button><button type="button" data-p="ha" class="' + (p.tipo === "ha" ? "on" : "") + '"><b>Há pendências</b></button></div>'
      + (p.tipo === "ha" ? '<textarea id="en-pend-txt" rows="3" aria-label="Pendências" placeholder="O que faltou e por quê?">' + h(p.txt || "") + '</textarea>' : "")
      + '<div class="en-pe"><button type="button" class="en-bt" data-passo="3">Ver resumo da entrega →</button></div>';
  }
  function etapaFim(o, k){
    var g = separar(k);
    return titulo(k.bloq.length ? "Ainda não dá para finalizar" : "Pronta para finalizar", k.bloq.length ? "Toque no item para resolver." : "Confira o que o ADM vai receber.")
      + k.bloq.map(function(b, i){ return '<button type="button" class="en-falta en-ir" data-ir="' + h(k.alvo[i]) + '">' + h(b) + ' <span>→</span></button>'; }).join("")
      + tabelaQtd(k)
      + '<ul class="en-res"><li><span>Fotos do DEPOIS</span><b>' + (E.fotos ? (k.conc.length - k.semDepois.length) + " de " + k.conc.length : "não conferidas") + '</b></li>'
      + [["Peças extras feitas", g.extras], ["Outros serviços feitos", g.feitos], ["Posições canibalizadas", g.canib], ["Outros avisos", g.avisos], ["Ficam de fora (só o ADM vê)", g.fora]].map(function(x){ return '<li><span>' + x[0] + '</span><b>' + x[1].length + '</b></li>'; }).join("")
      + '<li><span>Comentários</span><b>' + (String(k.s.coment || "").trim() ? "Sim" : "Não informado") + '</b></li><li><span>Pendências</span><b>' + h(pendTxt(k)) + '</b></li></ul>'
      + '<div class="en-pe"><button type="button" class="en-bt' + (k.bloq.length ? " espera" : "") + '" id="en-finalizar">Finalizar entrega</button></div><p class="en-sub">Depois de finalizar, a obra vai para o ADM e não volta para você.</p>';
  }
  function telaLider(o, k){
    if(k.s.finalizada) return '<article class="en-folha">' + titulo(k.s.liberada ? "Entrega liberada" : "Entrega finalizada", k.s.liberada ? "O relatório está disponível para o Darlan." : "O ADM já pode conferir a obra. No teste, ninguém é avisado.")
      + '<p>Finalizada por ' + h(k.s.finalizada.por) + ' · ' + h(quando(k.s.finalizada.em)) + '</p><details class="en-grp"><summary>Consultar resumo</summary>' + relatorio(o, k) + '</details><button type="button" class="en-link" id="en-desfazer">Desfazer (só no teste)</button></article>';
    var e = etapas(k), i = E.passo;
    return '<div class="en-etapas"><nav aria-label="Etapas da entrega">' + e.map(function(x, j){ return '<button type="button" data-passo="' + j + '" class="' + (j === i ? "on" : "") + (x.ok ? " ok" : "") + '"' + (j === i ? ' aria-current="step"' : "") + '><i>' + (x.ok ? "✓" : j + 1) + '</i><span><b>' + x.t + '</b><small>' + h(x.s) + '</small></span></button>'; }).join("")
      + '</nav><article>' + (i === 0 ? etapaFotos(k) : i === 1 ? etapaOcs(k) : i === 2 ? etapaComent(k) : etapaFim(o, k)) + '</article></div>';
  }
  /* ---- ADM e Darlan ---- */
  function dia(s){ var a = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); if(a) return a[3] + "/" + a[2] + "/" + a[1]; var d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("pt-BR"); }
  function periodo(k){ var l = k.conc.map(function(id){ return (E.vis.reg[id] || {}).fim; }).filter(Boolean).sort(); return l.length ? { de: dia(l[0]), ate: dia(l[l.length - 1]) } : null; }
  function textoPacote(o, k, g){
    var pr = periodo(k), p = k.s.pend, L = [], ls = function(tit, l){ L.push("", tit + ": " + (l.length || "nenhuma")); l.forEach(function(c){
      L.push("- OC " + c.x.n + (c.x.dia ? " (" + dia(c.x.dia) + ")" : "") + ": " + String(c.x.txt || "").replace(/\s+/g, " ").trim() + (c.x.pecaRot ? " [" + c.x.pecaRot + "]" : "") + " · " + c.fotos.length + " foto(s)"); }); };
    L.push("Obra: " + nomeObra(o) + " · " + (o.codigo || ""), "Líder: " + (E.env.lider || "não informado"));
    if(pr) L.push("Peças concluídas de " + pr.de + " a " + pr.ate);
    L.push("", "Quantidades (na planta / concluídas):");
    Object.keys(k.tipos).sort().forEach(function(t){ L.push("- " + t + ": " + k.tipos[t].projeto + " / " + k.tipos[t].conc); });
    L.push("Fotos do DEPOIS: " + (E.fotos ? (k.conc.length - k.semDepois.length) + " de " + k.conc.length + " pontos" : "não conferidas"));
    ls("Peças extras feitas", g.extras); ls("Outros serviços feitos (ocorrências)", g.feitos); ls("Posições canibalizadas (aviso, não é serviço)", g.canib); ls("Outros avisos", g.avisos);
    L.push("", "Comentários especiais: " + (String(k.s.coment || "").trim() || "não informado"));
    L.push("Pendências: " + (p.tipo === "sem" ? "sem pendências" : p.tipo === "ha" ? (p.txt || "há, mas não descritas") : "não informado"));
    L.push("Finalizou: " + (k.s.finalizada ? k.s.finalizada.por + " em " + quando(k.s.finalizada.em) : "ainda não"), "Validou: " + (k.s.liberada ? k.s.liberada.por + " em " + quando(k.s.liberada.em) : "ainda não"));
    return L.join("\n");
  }
  function pendTxt(k){ var p = k.s.pend; return p.tipo === "sem" ? "Sem pendências" : p.tipo === "ha" ? (String(p.txt || "").trim() || "Há, mas não descritas") : "Não informado"; }
  function separar(k){
    var l = k.ocs.filter(function(c){ return c.revisada; }), en = l.filter(function(c){ return c.r.destino === "entra"; }), f = function(t){ return en.filter(t); };
    return { extras: f(function(c){ return c.r.oq === "feito" && c.r.extra; }), feitos: f(function(c){ return c.r.oq === "feito" && !c.r.extra; }), canib: f(function(c){ return c.r.oq === "canib"; }),
             avisos: f(function(c){ return c.r.oq === "visto" || c.r.oq === "outro"; }), fora: l.filter(function(c){ return c.r.destino === "fora"; }) };
  }
  function tabelaQtd(k){
    var tem = Object.keys(k.tipos).some(function(t){ return k.tipos[t].projeto > k.tipos[t].conc; });
    return '<table><tr><th>Peça</th><th>Na planta</th><th>Concluídas</th>' + (tem ? "<th>Faltam</th>" : "") + '</tr>' + Object.keys(k.tipos).sort().map(function(t){ var x = k.tipos[t];
      return "<tr><td>" + h(t) + "</td><td>" + x.projeto + "</td><td>" + x.conc + "</td>" + (tem ? "<td>" + (x.projeto > x.conc ? x.projeto - x.conc : "") + "</td>" : "") + "</tr>"; }).join("") + '</table>';
  }
  function listaOc(l, comTipo){ return l.length ? l.map(function(c){ return '<div class="en-reg"><div><b>OC ' + h(c.x.n) + '</b> <span class="en-sub">' + h([c.x.dia ? dia(c.x.dia) : "", comTipo ? destinoTxt(c.r) : "", c.x.pecaRot || (c.x.peca ? rotPeca(c.x.peca) : "")].filter(Boolean).join(" · ")) + '</span><br>' + h(c.x.txt || "") + '</div>'
      + btFotos(c.id, c.fotos.length) + '</div>'; }).join("") : '<p class="en-sub">Nenhum registro.</p>'; }
  function parte(t, corpo, sub){ return '<section><h3>' + t + '</h3>' + (sub ? '<p class="en-sub">' + sub + '</p>' : "") + corpo + '</section>'; }
  function relatorio(o, k){
    var g = separar(k), pr = periodo(k); E.texto = textoPacote(o, k, g);
    return parte("Quantidades", tabelaQtd(k) + '<p>' + (E.fotos ? (k.conc.length - k.semDepois.length) + " de " + k.conc.length + " peças com foto do DEPOIS" : "Fotos não conferidas neste aparelho") + (pr ? '<br>Concluídas de ' + pr.de + ' a ' + pr.ate : "") + '</p>',
        "Projeto e remanejamento juntos. As extras não estão somadas aqui, nem itens do Anexo B que não são peça na planta (calços, chumbadores).")
      + parte("Comentários especiais", '<p>' + (h(String(k.s.coment || "").trim()).replace(/\n/g, "<br>") || "Não informado") + '</p>')
      + parte("Peças extras feitas", listaOc(g.extras), "Fora do projeto.") + parte("Outros serviços feitos", listaOc(g.feitos), "Ocorrências feitas que não são peça extra.")
      + parte("Posições canibalizadas", listaOc(g.canib), "Aviso: a peça saiu daqui para outro local. Não conta como serviço.") + parte("Outros avisos", listaOc(g.avisos))
      + parte("Pendências", '<p>' + h(pendTxt(k)).replace(/\n/g, "<br>") + '</p>');
  }
  function telaAdm(o, k){
    var s = k.s;
    if(!s.finalizada) return '<article class="en-folha">' + titulo("Aguardando o líder", "A conferência começa depois que ele finalizar. Abaixo, como está agora.")
      + '<ul class="en-res">' + etapas(k).slice(0, 2).map(function(e){ return '<li><span>' + e.t + '</span><b>' + h(e.s) + '</b></li>'; }).join("") + '</ul>' + parte("Quantidades", tabelaQtd(k)) + parte("Ocorrências", listaOc(k.ocs, true)) + blocoIndice(k, "Lista das peças") + '</article>';
    return '<article class="en-folha">' + titulo("Conferência do ADM", "Finalizada por " + h(s.finalizada.por) + " · " + h(quando(s.finalizada.em)))
      + parte("Fora do relatório · só o ADM vê", listaOc(separar(k).fora, true)) + relatorio(o, k) + blocoIndice(k, "Lista das peças")
      + (s.liberada ? '<p class="en-ok">✓ Liberada para o Darlan · ' + h(quando(s.liberada.em)) + '</p>' : '<div class="en-pe"><button type="button" class="en-bt" id="en-liberar">Validar e liberar para o Darlan</button></div><p class="en-sub">Correção em caso extremo é feita por código, sem devolver ao líder.</p>') + '</article>';
  }
  function telaDarlan(o, k){
    var s = k.s, r = relatorio(o, k);
    return '<article class="en-folha">' + (s.liberada ? titulo("Resumo para o relatório", h((o.codigo || "") + " · Líder " + (E.env.lider || "não informado")) + '<br>Finalizou: ' + h(s.finalizada.por + " · " + quando(s.finalizada.em)) + '<br>Validou: ' + h(s.liberada.por + " · " + quando(s.liberada.em)))
        : titulo("Aguardando liberação", "O Darlan só recebe depois que o ADM libera. Abaixo, a prévia do que chegaria."))
      + '<button type="button" class="en-bt' + (s.liberada ? "" : " sec") + '" id="en-copiar">Copiar o resumo em texto</button><textarea id="en-texto" rows="8" readonly hidden></textarea>' + r + blocoIndice(k, "Lista das peças") + '</article>';
  }
  function repintar(){ var b = $e("entrega-corpo"), y = b.scrollTop; pintar(); b.scrollTop = y; }
  function pintar(){
    var o = E.obra, box = $e("entrega-corpo"); if(!o || !E.env){ return; }
    var k = contas(o); E.minis = []; URLS.forEach(function(u){ URL.revokeObjectURL(u); }); URLS = [];
    if(E.passo == null) E.passo = primeiraAberta(k);
    box.innerHTML = cab(o, k) + (E.aba === "lider" ? telaLider(o, k) : E.aba === "adm" ? telaAdm(o, k) : telaDarlan(o, k));
    ligar(o, k);
  }
  function ir(passo){ E.passo = passo; E.ponto = false; pintar(); $e("entrega-corpo").scrollTop = 0; }
  function irPara(id){ if(/^oc-/.test(id)){ E.oc = id.replace(/^oc-/, ""); ir(1); } else ir(0); }
  function ligar(o, k){
    var box = $e("entrega-corpo"), b, todos = function(q, f){ box.querySelectorAll(q).forEach(f); };
    var mudar = function(f, semPintar){ var s = estado(o); f(s); salvar(o, s); if(!semPintar) repintar(); };
    $e("en-fechar").onclick = fechar;
    $e("en-papel").onchange = function(){ E.aba = $e("en-papel").value; E.passo = null; pintar(); box.scrollTop = 0; };
    $e("en-detalhes").ontoggle = function(){ E.detalhes = $e("en-detalhes").open; };
    todos("[data-mapa]", mapa);
    todos("[data-mini]", function(m){ var x = E.minis[+m.getAttribute("data-mini")]; if(!x.f.blob) return; var u = URL.createObjectURL(x.f.blob); URLS.push(u); m.querySelector("img").src = u;
      m.onclick = function(){ $e("foto-grande-img").src = u; $e("foto-grande-txt").textContent = x.rot + (x.f.quando ? " · " + dataHora(x.f.quando) : ""); $e("foto-grande").hidden = false; }; });
    todos("[data-passo]", function(x){ x.onclick = function(){ ir(+x.getAttribute("data-passo")); }; });
    todos("[data-ir]", function(x){ x.onclick = function(){ irPara(x.getAttribute("data-ir")); }; });
    todos("[data-tirar]", function(x){ x.onclick = function(){ pedirFoto(x.getAttribute("data-tirar"), x.getAttribute("data-id"), x.hasAttribute("data-cam")); }; });
    todos("[data-foto]", function(f){ f.onclick = function(){ abrirGaleria(f.getAttribute("data-foto")); }; });
    todos("[data-abrir]", function(f){ f.onclick = function(){ abrirNaPlanta(f.getAttribute("data-abrir"), f.getAttribute("data-id")); }; });
    if((b = $e("en-falta"))) b.onchange = function(){ E.aberto = $e("en-falta").value; repintar(); };
    if((b = $e("en-enviar"))) b.onclick = enviarAgora;
    if((b = $e("en-buscar"))) b.onclick = buscarFotos;
    /* ocorrência: a resposta grava no toque; quem passa para a próxima é o líder */
    var daOc = function(f){ mudar(function(s){ f(s.oc[E.oc] = s.oc[E.oc] || {}); }); };
    if((b = $e("en-qual-oc"))) b.onchange = function(){ E.oc = $e("en-qual-oc").value; E.ponto = false; repintar(); };
    todos("[data-ponto]", function(x){ x.onclick = function(){ E.ponto = !E.ponto; repintar(); }; });
    todos("[data-q]", function(x){ x.onclick = function(){ daOc(function(r){ var q = x.getAttribute("data-q"); if(r.oq !== q){ delete r.extra; r.oq = q; r.destino = oqDe(r)[3]; } }); }; });
    todos("[data-x]", function(x){ x.onclick = function(){ daOc(function(r){ r.extra = x.getAttribute("data-x") === "1"; }); }; });
    todos("[data-d]", function(x){ x.onclick = function(){ daOc(function(r){ var d = x.getAttribute("data-d"); if(r.destino !== d) delete r.extra; r.destino = d; }); }; });
    if((b = $e("en-avancar"))) b.onclick = function(){
      var l = contas(o).ocs, i = l.map(function(c){ return c.id; }).indexOf(E.oc), c = l[i];
      if(!c.revisada || c.precisaFoto){ aviso(c.precisaFoto ? "Tire a foto da peça extra para avançar." : !c.r.oq ? "Escolha o que aconteceu." : "Diga se é peça extra.", "erro"); avisoSome(3500); return; }
      var prox = l.slice(i + 1).concat(l.slice(0, i)).filter(function(y){ return !y.revisada || y.precisaFoto; })[0];
      if(prox){ E.oc = prox.id; ir(1); } else ir(2);
    };
    /* textos gravam enquanto digita e NÃO redesenham a tela (redesenhar no meio perdia o toque no botão seguinte) */
    if((b = $e("en-coment"))) b.oninput = function(){ var v = this.value; mudar(function(s){ s.coment = v; }, true); };
    if((b = $e("en-pend-txt"))) b.oninput = function(){ var v = this.value; mudar(function(s){ s.pend.txt = v; }, true); };
    todos("[data-p]", function(x){ x.onclick = function(){ mudar(function(s){ s.pend.tipo = x.getAttribute("data-p"); }); }; });
    var busca = $e("en-busca");
    if(busca) busca.oninput = function(){ var q = busca.value.trim().toLowerCase();
      $e("en-indice").querySelectorAll("li").forEach(function(li){ li.hidden = !!q && li.getAttribute("data-busca").indexOf(q) < 0; }); };
    if((b = $e("en-copiar"))) b.onclick = function(){ var tx = $e("en-texto"); tx.value = E.texto; tx.hidden = false; tx.select();
      if(navigator.clipboard) navigator.clipboard.writeText(E.texto).then(function(){ aviso("✓ Resumo copiado.", "ok"); avisoSome(3000); }, function(){}); };
    $e("en-atualizar").onclick = function(){ abrir(true); };
    $e("en-zerar").onclick = function(){
      pergunta("Zerar as escolhas desta obra?", "Apaga só a revisão, os comentários, as pendências, a finalização e a liberação feitas aqui na Entrega. A planta e as fotos continuam.", "Zerar", "Cancelar").then(function(sim){
        if(!sim) return; salvar(o, {}); E.aba = papel() === "adm" ? "adm" : "lider"; E.passo = null; E.oc = null; pintar(); box.scrollTop = 0; }); };
    if((b = $e("en-finalizar"))) b.onclick = function(){
      var kk = contas(o);
      if(kk.bloq.length){ irPara(kk.alvo[0]); return; }   /* com impedimento: leva ao primeiro item a corrigir */
      pergunta("Finalizar " + nomeObra(o) + "?", "A obra vai para o ADM conferir e não volta para você." + (kk.avisos.length ? " " + kk.avisos.join(" ") : ""), "Finalizar", "Cancelar").then(function(sim){
        if(!sim) return; mudar(function(s){ s.finalizada = { em: new Date().toISOString(), por: quem() }; }); registro("entrega teste: finalizada " + o.id); box.scrollTop = 0; });
    };
    if((b = $e("en-desfazer"))) b.onclick = function(){ E.passo = 3; mudar(function(s){ delete s.finalizada; delete s.liberada; }); };
    if((b = $e("en-liberar"))) b.onclick = function(){
      pergunta("Liberar para o Darlan?", "Vão as quantidades, os comentários, as pendências, as ocorrências que entram no relatório e as fotos das peças. As que ficaram de fora não vão.", "Validar e liberar", "Cancelar").then(function(sim){
        if(!sim) return; mudar(function(s){ s.liberada = { em: new Date().toISOString(), por: quem() }; }); registro("entrega teste: liberada " + o.id); box.scrollTop = 0; });
    };
  }
  /* confirmação: a do app (confirmar) quando existe; sem diálogo do navegador */
  function pergunta(tit, txt, sim, nao){
    if(typeof confirmar === "function") return confirmar(tit, txt, sim, nao);
    return Promise.resolve(true);
  }

  /* ---------- dados ---------- */
  function carregarFotos(o){
    return Nucleo.fotosSincronizadas(o.id).then(function(s){ E.fotos = s.fotos.length ? s.fotos : null; }).then(function(){ return lerAparelho(o); });
  }
  function buscarFotos(quieto){
    quieto = quieto === true;   /* true = conferencia automatica: so fala se houver foto nova */
    var o = E.obra; if(!o || !E.ident) return;
    if(!navigator.onLine){ aviso("Sem sinal. Para buscar as fotos, precisa de sinal.", "erro"); avisoSome(5000); return; }
    var deps = { listar: listarPasta, baixarInicio: baixarInicio, identidade: E.ident, cancelado: function(){ return E.obra !== o; },
                 baixarTudo: function(url){ return fetch(url).then(function(r){ if(!r.ok) throw new Error("download " + r.status); return r.text(); }); } };
    if(!quieto) aviso("Procurando fotos nos envios…", "");
    Nucleo.planoDeSincronia(o, deps).then(function(plano){
      if(!plano.novos.length) return { fotos: 0, falhas: [], nada: true };
      return Nucleo.sincronizarFotos(o, plano, deps, function(i, n, item){ aviso("Buscando fotos<br>envio " + (i + 1) + " de " + n + " · " + mb(item.size) + " MB", "", null, i / n); });
    }).then(function(r){
      if(E.obra !== o || r.cancelado) return;
      if(r.falhas && r.falhas.length) throw new Error(r.falhas.length + " envio(s) não baixaram. Toque em Atualizar com sinal melhor.");
      if(quieto && r.nada) return;
      aviso("✓ Fotos em dia neste aparelho.", "ok"); avisoSome(3000);
      return carregarFotos(o).then(function(){ var ae = document.activeElement; if(!(ae && /TEXTAREA|SELECT/.test(ae.tagName) && $e("entrega").contains(ae))) repintar(); });
    }).catch(function(e){ aviso("<b>Não consegui buscar as fotos.</b> " + h(e.message || e), "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); });
  }
  function abrir(recarregar){
    var o = OBRA; if(!o){ return; }
    if(E.carregando) return;
    if(!recarregar || E.obra !== o){ E.aba = papel() === "adm" ? "adm" : "lider"; }
    E.obra = o; E.carregando = true; E.aberto = null; E.passo = null; E.oc = null; E.ponto = false;
    $e("entrega").hidden = false; $e("entrega-corpo").innerHTML = '<p class="en-nota">Lendo o último envio confirmado de ' + h(o.nome) + '…</p>';
    buscarPlanta(o).then(function(html){
      if(!html) throw new Error("planta não abriu (precisa de sinal na primeira vez)");
      E.html = html; E.pecas = jsonDaPlanta(html, "PECAS"); E.ident = Nucleo.identidadeDaPlanta(html);
      if((o.familia && o.familia !== "peca") || !E.pecas || !Object.keys(E.pecas).length) return { achou: false, indisponivel: true };   /* sem lista de peças: módulo, rua/nível, remanejamento, 1.0 */
      return Nucleo.ultimoEnvioConfirmado(o, { listar: listarPasta, baixarInicio: baixarInicio, baixarFaixa: baixarFaixa, identidade: E.ident });
    }).then(function(env){
      if(env.indisponivel){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st info"><b>Fechamento ainda não disponível para este tipo de obra.</b><br>A Entrega 0.4 cobre obra tradicional por peça. Rua/nível, remanejamento, módulo e 1.0 vêm depois.</div>'; $e("en-fechar").onclick = fechar; return; }
      if(!env.achou){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st bloq"><b>Ainda não há envio completo desta obra.</b><br>A Entrega lê o que foi enviado. Faça ENVIAR na planta e volte aqui.</div>'; $e("en-fechar").onclick = fechar; return; }
      E.env = env;
      return carregarFotos(o).then(function(){ pintar(); $e("entrega-corpo").scrollTop = 0; if(E.fotos && navigator.onLine) buscarFotos(true); });
    }).catch(function(e){
      $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st bloq"><b>Não deu para abrir a Entrega.</b><br>' + h(e.message || e) + '</div>';
      $e("en-fechar").onclick = fechar;
    }).then(function(){ E.carregando = false; });
  }
  function fechar(){ $e("entrega").hidden = true; }

  /* botão "Entrega" na faixa da obra: aparece quando a faixa aparece (obra aberta, marcando ou consultando) */
  function prender(){
    var f = $e("faixa-obra"), b = $e("b-entrega"); if(!f || !b) return;
    b.onclick = function(){ abrir(false); };
    /* retorno 1 (Codex): ADM vê Entrega em todas as obras (inclusive consulta); líder só na obra dele (modo de marcar);
       outro líder em consulta não vê. Demonstração ("Ver como") nunca. */
    var ver = function(){
      var adm = papel() === "adm", consulta = !!CONSULTA, demo = !!(CONSULTA && CONSULTA.simulacao);
      b.hidden = f.hidden || !OBRA || demo || (consulta && !adm);
      if(f.hidden) fechar();
    };
    /* depois do ENVIAR pedido aqui: volta sozinha quando a faixa fica verde (SharePoint confirmou). Vale por 15 min. */
    new MutationObserver(function(){ var v = E.voltar; if(!v || !$e("faixa-envio").classList.contains("ok")) return;
      E.voltar = null; if(OBRA === v.obra && !CONSULTA && $e("entrega").hidden && Date.now() - v.em < 900000) abrir(false); }).observe($e("faixa-envio"), { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(ver).observe(f, { attributes: true, attributeFilter: ["hidden"] }); ver();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", prender); else prender();
  window.EntregaTeste = { abrir: abrir, _contas: contas, _E: E, _jsonDaPlanta: jsonDaPlanta };
})();
