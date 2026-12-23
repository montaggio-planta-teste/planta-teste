/* ENTREGA 0.4 · PROTÓTIPO SÓ NO SITE DE TESTE (Claude, 21/12/2026, pedido do Gustavo).
   Desenho: PLANO_0.4_E_1.07.md §8 + protótipo do Codex (design_0.4) + retorno 1.
   Lê do SharePoint o último envio confirmado da obra aberta e as fotos dos envios (as mesmas da "Sincronizar fotos").
   As escolhas da revisão ficam no aparelho (localStorage "online:entrega-teste2:<obra>") até FINALIZAR. Desde 22/12 o
   Finalizar faz o ENVIAR da planta (se falta algo) e grava na Envios da obra o "envio especial de finalização"
   (ENTREGA-FINALIZADA_*.json, formato "entrega-final"), que o ADM lê em outro aparelho.
   23/12 (Gustavo): só dois papéis, LÍDER e ADM (Gustavo, Ighor e Darlan). O ADM vê a entrega quando o líder finaliza; não há mais
   "liberar". O que o ADM decide (classificar "Não sei", relatório feito) vai para ENTREGA-ADM_*.json (formato "entrega-adm"). Telas: Retornos 5 e 6.
   23/12, Retorno 6: o ADM corrige dentro do item (relatório, projeto/extra, legenda); o resto vira pedido, e só quem corrige por código encerra.
   Não existe no app_0.3 nem na produção: o montar_site_teste.py copia este arquivo e liga o botão "Entrega". */
(function(){
  "use strict";
  var E = { obra: null, env: null, vis: null, pecas: null, fotos: null, locais: [], cor: "", html: null, aberto: null, ultEnvio: null, finais: {}, areaEsc: null, folga: 0, envio: null, plano: null, final: null, dif: [], herdado: false, desde: "", sec: 0, busca: "", tipoF: "", mostra: 20, ocF: "", troc: {}, abrirApos: null, ocupado: false, passo: null, oc: null, ponto: false, detalhes: false, minis: [], aba: "lider", carregando: false };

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
      aviso("✓ Foto guardada neste aparelho.", "ok"); avisoSome(5000); E.aberto = null;
    }).catch(function(e){ aviso("<b>Não consegui guardar a foto.</b> " + h(e.message || e), "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]);
    }).then(function(){
      var x = d.querySelector('[data-fecha="' + folha + '"]'), f = d.getElementById(folha); if(x && f && f.getAttribute("aria-hidden") === "false") x.click();
      E.ocupado = false; if(E.obra === o && OBRA === o) return lerAparelho(o).then(repintar);
    });
  }
  /* ENVIAR da própria planta (mesmo pacote, mesmas partes, mesma confirmação), disparado daqui e esperado até o fim.
     Uma parte por vez; só termina quando o Nucleo diz que o SharePoint confirmou tudo. */
  function enviarPlanta(o){
    var d = docPlanta(), bt = d && d.getElementById("env-so-fotos"), P = window.PlantaOnline, t0 = Date.now(), extras = 0;
    if(!bt || !P) return Promise.reject(new Error("a planta não está aberta"));
    if(!P._entrega){ var orig = P.enviar; P.enviar = function(a){ var r = orig.call(P, a); E.ultEnvio = r;
      if(E.envio && a && a[0]){ var pt = Nucleo.parteDoNome(a[0].name), en = E.envio; en.sabe = true; en.de = pt ? pt.partes : 1; en.parte = pt ? pt.parte : 1; repintar();
        r.then(function(){ if(E.envio === en){ en.parte++; repintar(); } }, function(){}); }
      return r; }; P._entrega = true; }
    function mais(){ try{ return Nucleo.estadoEnvio(o, PLANTA_INFO).faltam.partes > 0; }catch(e){ return false; } }
    function volta(){
      if(OBRA !== o || docPlanta() !== d) return Promise.reject(new Error("a obra aberta mudou"));
      E.ultEnvio = null; bt.click();
      /* a planta só envia no mesmo toque se montou o arquivo em até 3 s; passou disso, pede outro toque */
      return esperar(function(){ return !!E.ultEnvio; }, 4500).then(function(ok){
        if(!ok){ if(Date.now() - t0 > 90000) throw new Error("a planta não conseguiu montar o envio"); return volta(); }
        return E.ultEnvio.then(function(){ t0 = Date.now();
          return esperar(function(){ return lerAparelho(o).then(function(){ return !faltaEnviar() ? "fim" : mais() ? "mais" : null; }); }, 8000);
        }).then(function(r){
          if(r === "fim") return;
          if(r !== "mais" && ++extras > 2) throw new Error("ainda há coisa só neste aparelho");
          return volta();
        });
      });
    }
    return volta().then(function(){ var x = d.querySelector('[data-fecha="f-env"]'), f = d.getElementById("f-env"); if(x && f && f.getAttribute("aria-hidden") === "false") x.click(); });
  }
  function semSinal(){ if(navigator.onLine) return false; aviso("<b>Sem sinal.</b> Está tudo guardado neste aparelho. Tente de novo quando o sinal voltar.", "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); return true; }
  function ocupar(sim, txt){ E.ocupado = sim; $e("entrega").classList.toggle("en-ocupada", sim); var b = $e("en-finalizar") || $e("en-enviar"); if(sim && b) b.textContent = txt; }
  function enviarAgora(){
    var o = E.obra; if(E.ocupado || semSinal()) return;
    ocupar(true, "Enviando…");
    enviarPlanta(o).catch(function(e){ aviso("<b>O envio não terminou.</b> " + h(e.message || e) + ". As fotos continuam neste aparelho.", "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); })
      .then(function(){ ocupar(false); if(E.obra === o && OBRA === o) return lerAparelho(o).then(repintar); });
  }
  /* envio especial de finalização da obra (Gustavo, 22/12): o líder toca UMA vez em Finalizar. Primeiro o que falta da
     planta; só com isso confirmado vai a finalização. Falhou no meio = não finaliza e dá para tocar de novo. */
  var FINAL = /^ENTREGA-FINALIZADA_.*\.json$/i, ADMREC = /^ENTREGA-ADM_.*\.json$/i;
  function nomeArq(tipo, o, ext){ var d = new Date(), p2 = function(n){ return ("0" + n).slice(-2); }, slug = function(x){ return String(x || "").normalize("NFD").replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40); };
    return tipo + "_" + slug(o.codigo) + "_" + slug(nomeObra(o)) + "_" + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + "-" + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + ext; }
  function respostasArq(k){ var s = JSON.parse(JSON.stringify(k.s)); k.ocs.forEach(function(c){ if(c.junto) s.oc[c.id] = { juntoCom: c.junto.id, anterior: s.oc[c.id] || null }; }); return s; }
  function respostasTela(r){ r = JSON.parse(JSON.stringify(r)); Object.keys(r.oc || {}).forEach(function(q){ if(r.oc[q].juntoCom){ if(r.oc[q].anterior) r.oc[q] = r.oc[q].anterior; else delete r.oc[q]; } }); return r; }   /* na tela, volta como era: separar continua possível */
  function gravarJson(o, nome, corpo){ return enviarArquivo(new File([JSON.stringify(corpo, null, 1)], nome, { type: "application/json" }), o.envios + "/" + nome, { agora: false }); }
  /* 23/12: foto que o líder apagou ou trocou no tablet. O envio não diz qual foi; quem sabe é o tablet, na hora de
     finalizar. Só vale para envio que saiu DESTE aparelho (ele ainda tem outra foto do mesmo envio); sem isso não suanota nada. */
  function trocadas(o){
    var f = estado(o).finalizada; if(f && f.trocadas) return f.trocadas;
    if(!E.fotos || !E.locais.length) return [];
    var tem = {}, meu = {}; E.locais.forEach(function(x){ if(x.nome) tem[x.nome] = 1; });
    E.fotos.forEach(function(x){ if(x.nome && tem[x.nome]) meu[x.arquivo] = 1; });
    return E.fotos.filter(function(x){ return x.nome && !tem[x.nome] && meu[x.arquivo]; }).map(function(x){ return x.nome; });
  }
  function finalizarObra(o){
    if(E.ocupado) return;
    var ja = E.envio && E.envio.fase === "failed" && E.envio.passou ? E.envio.de : 0;
    if(!navigator.onLine){ E.envio = { fase: "offline", de: 1, parte: 0, novas: novas().length }; E.folga = 0; pintar(); return; }
    if(E.nfDe !== o.id){ E.nfDe = o.id; E.nf = 0; } var nf = E.nf + novas().length;   /* se a finalização falhar depois das fotos, a contagem não se perde */
    var en = E.envio = { fase: "busy", de: ja || 1, parte: ja ? ja + 1 : 1, novas: nf, passou: false, sabe: !!ja || !faltaEnviar() }, fin;
    ocupar(true, ""); pintar(); $e("entrega-corpo").scrollTop = 0;
    (faltaEnviar() ? enviarPlanta(o) : Promise.resolve()).then(function(){
      en.passou = true; en.parte = en.de + 1; E.nf = nf; if(E.obra !== o || OBRA !== o) throw new Error("a obra aberta mudou");
      repintar();
      var k = contas(o); if(k.bloq.length) throw new Error(k.bloq[0]);
      fin = { em: new Date().toISOString(), por: quem(), fotos: nf, trocadas: trocadas(o) };
      k.s = JSON.parse(JSON.stringify(k.s)); k.s.finalizada = fin; delete k.s.adm; delete k.s.desfeita;
      var s = respostasArq(k);
      var corpo = { formato: "entrega-final", v: 1, titulo: "Envio especial de finalização da obra", obra: o.id, codigo: o.codigo || "", nome: nomeObra(o), finalizada: fin,
        pontosConcluidos: k.conc.length, pecasConcluidas: k.nPecas, comDepois: k.conc.length - k.semDepois.length, respostas: s, resumo: textoPacote(o, k, separar(k)) };
      return gravarJson(o, nomeArq("ENTREGA-FINALIZADA", o, ".json"), corpo);
    }).then(function(){
      var s = estado(o); s.finalizada = fin; delete s.adm; delete s.desfeita; E.nf = 0; E.envio = null; delete E.finais[o.id]; salvar(o, s); registro("entrega teste: finalizada " + o.id);
      aviso(null); return true;
    }).catch(function(e){
      registro("entrega teste: finalização falhou " + (e.message || e));
      en.fase = navigator.onLine ? "failed" : "offline"; en.erro = e.message || String(e); aviso(null);
    }).then(function(ok){ ocupar(false); if(E.obra === o && OBRA === o) return lerAparelho(o).then(function(){ repintar(); if(ok) $e("entrega-corpo").scrollTop = 0; }); });
  }
  /* a finalização mais nova desta obra na Envios e o que o ADM decidiu sobre ELA (ou null). Finalizou de novo = começa outra vez. */
  function buscarFechamento(o, comAntes){
    function achar(l, re, serve){
      l = l.filter(function(x){ return re.test(x.name); }).sort(function(a, b){ return Date.parse(b.createdDateTime) - Date.parse(a.createdDateTime) || (a.name < b.name ? 1 : -1); }).slice(0, 8);
      return l.reduce(function(ac, x){ return ac.then(function(r){ if(r) return r;
        return baixarInicio(x.url, x.size || 1000000).then(function(t){ var j = JSON.parse(t); if(j.obra !== o.id || !serve(j)) return null; j.criado = x.createdDateTime; return j; }).catch(function(){ return null; }); }); }, Promise.resolve(null));
    }
    return listarPasta(o.envios).then(function(l){
      return achar(l, FINAL, function(j){ return j.formato === "entrega-final" && j.finalizada; }).then(function(f){
        if(!f) return { final: null, adm: null };
        var em = f.finalizada.em;
        return achar(l, ADMREC, function(j){ return j.formato === "entrega-adm" && j.em && (j.finalizadaEm === em || (j.base && j.finalizadaEm < em)); }).then(function(x){
          return (comAntes ? achar(l, FINAL, function(j){ return j.formato === "entrega-final" && j.finalizada && j.finalizada.em < em; }) : Promise.resolve(null)).then(function(a){ return { final: f, adm: juntar(f, x), antes: a }; }); }); });
    });
  }
  function buscarFinal(o){ return buscarFechamento(o).then(function(x){ return x.final; }); }
  var copia = function(x){ return JSON.parse(JSON.stringify(x)); };
  function respCh(r){ r = r || {}; return JSON.stringify(["oq", "destino", "extra", "peca", "localTxt", "par", "juntoCom"].map(function(c){ return r[c] === undefined ? null : r[c]; })); }
  function respTxt(r){ var q = r && oqDe(r); if(r && r.juntoCom) return "Junto com outra ocorrência"; if(!q) return "Não revisada";
    return q[1] + " · " + (r.destino === "fora" ? "fora do relatório" : "no relatório" + (ehFeito(r) ? " · " + (r.extra === true ? "peça extra" : r.extra === false ? "peça do projeto" : "falta classificar") : " como aviso")); }
  /* o líder finalizou de novo: o ajuste do ADM continua se o líder não mexeu naquele item; se mexeu, vale o dado novo e fica no histórico.
     Conta pura, igual em todos os aparelhos: nada precisa ser gravado para os ADMs verem a mesma coisa. */
  function juntar(f, A){
    if(!A) return null; A = Object.assign({ hist: [], leg: {}, ped: [], mex: {} }, copia(A)); if(A.finalizadaEm === f.finalizada.em) return A;
    var R = copia(f.respostas), b = A.base.oc || {}, v = A.respostas.oc || {}; R.oc = R.oc || {};
    Object.keys(A.mex).forEach(function(id){ var novo = R.oc[id], minha = v[id];
      if(!novo || !minha){ delete A.mex[id]; return; }
      if(respCh(novo) === respCh(b[id]) || respCh(novo) === respCh(minha)){ R.oc[id] = minha; return; }
      A.hist.unshift({ em: f.finalizada.em, por: f.finalizada.por, item: A.mex[id], de: "Ajuste do ADM: " + respTxt(minha), para: "O líder mudou: " + respTxt(novo), tipo: "lider" }); delete A.mex[id]; });
    A.respostas = R; A.finalizadaEm = f.finalizada.em; A.herdado = true; return A;
  }
  function admDe(s){ return Object.assign({ hist: [], leg: {}, ped: [], mex: {}, feito: null }, s.adm); }
  function pedidos(s){ return admDe(s).ped.filter(function(p){ return !p.fim; }); }
  function mexeu(s){ return Object.keys(admDe(s).mex).length > 0; }
  function adotarFechamento(o, x){
    var f = x.final, A = x.adm, s = estado(o); E.final = null; E.textoAdm = null; E.herdado = false; if(!f || (s.desfeita && s.desfeita >= f.finalizada.em)) return; E.final = f;
    if(!s.finalizada || s.finalizada.em < f.finalizada.em){ s = Object.assign({}, respostasTela(f.respostas), { finalizada: f.finalizada }); delete s.adm; salvar(o, s); }
    if(!A || s.finalizada.em !== A.finalizadaEm) return;
    E.herdado = !!A.herdado; E.textoAdm = A.herdado ? null : A.texto;
    if(s.adm && s.adm.em >= A.em) return;
    salvar(o, Object.assign({}, respostasTela(A.respostas), { finalizada: f.finalizada, adm: { em: A.em, por: A.por, feito: A.feito || null, hist: A.hist, leg: A.leg, ped: A.ped, mex: A.mex } }));
  }
  /* decisão do ADM: vale para todos os ADMs, então só fica depois que o SharePoint confirma. Lê o que há lá antes de gravar por cima. */
  function gravarAdm(o, f, feitoTxt){
    if(E.ocupado || semSinal()) return;
    var antes, vi = estado(o).finalizada.em, gravou = false; ocupar(true, ""); aviso("Gravando…", "");
    buscarFechamento(o).then(function(x){ adotarFechamento(o, x);
      if(!x.final || estado(o).finalizada.em !== vi) throw new Error("O líder finalizou de novo. Confira a entrega atualizada");
      antes = estado(o); var s = estado(o), A = admDe(s);
      /* nunca volta no tempo, mesmo com o relógio de um tablet atrasado: a hora decide qual registro é o mais novo */
      A.em = new Date(Math.max(Date.now(), Date.parse(vi) + 1, A.em ? Date.parse(A.em) + 1 : 0)).toISOString(); A.por = quem(); s.adm = A; f(s, A); salvar(o, s); gravou = true;
      var k = contas(o), r = respostasArq(k), tx = textoPrompt(o, k); delete r.adm;
      return gravarJson(o, nomeArq("ENTREGA-ADM", o, ".json"), { formato: "entrega-adm", v: 2, titulo: "Conferência do ADM", obra: o.id, codigo: o.codigo || "", nome: nomeObra(o), finalizadaEm: vi, em: A.em, por: A.por, feito: A.feito, hist: A.hist, leg: A.leg, ped: A.ped, mex: A.mex, base: E.final.respostas, respostas: r, texto: tx }).then(function(){ E.textoAdm = tx; E.herdado = false; });
    }).then(function(){ gravar("entrega-vista:" + o.id, versao(E.final, estado(o).adm)); registro("entrega teste: adm gravou " + o.id); fecharLocal(); aviso("✓ " + feitoTxt, "ok"); avisoSome(3500);
    }).catch(function(e){ if(gravou) salvar(o, antes); aviso("<b>Não gravou.</b> " + h(e.message || e) + ".", "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]);
    }).then(function(){ ocupar(false); if(E.obra === o) repintar(); });
  }
  /* Nova / Atualizada / Vista = por pessoa, neste aparelho; Relatório feito e desatualizado = de todos.
     Só conta como mudança o que altera algo já respondido: classificar um "Não sei" ou pedir correção não conta. */
  function muda(x){ return x.tipo === "muda" || x.tipo === "lider" || x.tipo === "corrigido"; }
  function versao(f, A){ return ((A && A.hist) || []).filter(muda).reduce(function(m, x){ return x.em > m ? x.em : m; }, f.finalizada.em); }
  function velho(f, A){ return !!(A && A.feito && versao(f, A) > A.feito.em); }
  function vista(o){ return ler("entrega-vista:" + o.id, null); }
  function situacao(o, f, A){ var v = vista(o); return velho(f, A) ? "velho" : A && A.feito ? "feito" : !v ? "nova" : v >= versao(f, A) ? "vista" : "atualizada"; }
  var SIT = { nova: "Nova", atualizada: "Atualizada", velho: "Relatório desatualizado", vista: "Vista", feito: "✓ Relatório feito" };
  /* o que mudou entre a finalização anterior e a atual, nas palavras do líder */
  function difLider(a, f){
    if(!a) return []; var l = [], A = a.respostas || {}, F = f.respostas || {}, oa = A.oc || {}, ob = F.oc || {}, anota = function(i, x, y){ if(x !== y) l.push({ item: i, de: x, para: y }); };
    Object.keys(Object.assign({}, oa, ob)).forEach(function(id){ var x = (E.vis.oc || {})[id]; if(respCh(oa[id]) !== respCh(ob[id])) anota(x && x.n ? "OC " + x.n : "Ocorrência apagada", respTxt(oa[id]), respTxt(ob[id])); });
    anota("Pontos concluídos", String(a.pontosConcluidos), String(f.pontosConcluidos)); anota("Peças concluídas", String(a.pecasConcluidas), String(f.pecasConcluidas)); anota("Pontos com DEPOIS", String(a.comDepois), String(f.comDepois));
    anota("Pendências", pendTxt({ s: { pend: A.pend || {} } }), pendTxt({ s: { pend: F.pend || {} } })); anota("Comentários especiais", String(A.coment || "").trim() || "Não informado", String(F.coment || "").trim() || "Não informado");
    return l;
  }

  /* ---------- pedaço da planta ao lado do item (22/12) ----------
     Desenho da própria planta (estilo + SVG da aba), sem os programas dela, num quadro separado. Só mostra. */
  /* símbolos da 1.07 (22/12, Gustavo): ANEL vazado = peça no desenho; PINO = local real; seta entre os dois. Tamanho fixo na tela. */
  function ponto(d, s, tipo, p, n, cor){
    var g = d.createElementNS("http://www.w3.org/2000/svg", "g"); g.setAttribute("style", "pointer-events:none"); g._p = p; g.setAttribute("class", "en-" + tipo);
    var tx = function(y, c){ return '<text y="' + y + '" style="font:700 ' + (String(n).length > 2 ? 9 : 12) + 'px system-ui,sans-serif;text-anchor:middle;dominant-baseline:central;fill:' + c + ';stroke:none">' + h(n) + '</text>'; };
    g.innerHTML = tipo === "anel" ? '<circle r="14" style="fill:#fff;stroke:' + cor + ';stroke-width:4"/>' + tx(0, cor)
      : '<path d="M0 0 L-8.5 -15 A13 13 0 1 1 8.5 -15 Z" style="fill:' + cor + ';stroke:#fff;stroke-width:2.5;stroke-linejoin:round"/>' + tx(-24, "#fff");
    s.appendChild(g); return g;
  }
  function seta(d, s, a, b, cor){
    var g = d.createElementNS("http://www.w3.org/2000/svg", "g"); g.setAttribute("style", "pointer-events:none"); g.setAttribute("class", "en-seta"); g._a = a; g._b = b;
    g.innerHTML = '<line style="stroke:' + cor + ';stroke-width:3px;stroke-dasharray:8 6;vector-effect:non-scaling-stroke;fill:none"/><polygon style="fill:' + cor + ';stroke:none"/>';
    s.appendChild(g); return g;
  }
  function escalar(s, u){   /* u = unidades da planta por pixel */
    var P = s._par;   /* anel e pino quase no mesmo lugar: afasta os símbolos e liga cada um ao ponto exato */
    if(P){ var perto = Math.hypot(P.A.x - P.B.x, P.A.y - P.B.y) / u < 46, k = perto ? 44 * u : 0, mx = (P.A.x + P.B.x) / 2;
      P.a.x = perto ? mx - k : P.A.x; P.a.y = P.A.y - k; P.b.x = perto ? mx + k : P.B.x; P.b.y = P.B.y - (perto ? k * 0.7 : 0);
      P.g.style.display = perto ? "" : "none"; s.setAttribute("data-perto", perto ? "1" : "");
      [[P.a, P.A], [P.b, P.B]].forEach(function(x, i){ var l = P.g.children[i], q = P.g.children[i + 2]; l.setAttribute("x1", x[0].x); l.setAttribute("y1", x[0].y); l.setAttribute("x2", x[1].x); l.setAttribute("y2", x[1].y); q.setAttribute("cx", x[1].x); q.setAttribute("cy", x[1].y); q.setAttribute("r", 4 * u); }); }
    [].forEach.call(s.querySelectorAll(".en-anel,.en-pino"), function(g){ g.setAttribute("transform", "translate(" + g._p.x + " " + g._p.y + ") scale(" + u + ")"); });
    [].forEach.call(s.querySelectorAll(".en-seta"), function(g){
      var a = g._a, b = g._b, L = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = (b.x - a.x) / L, y = (b.y - a.y) / L, i = Math.min(L * 0.3, 16 * u), c = Math.min(L * 0.4, 13 * u), w = 6.5 * u, f = L - Math.min(L * 0.1, 3 * u), l = g.firstChild;
      l.setAttribute("x1", a.x + x * i); l.setAttribute("y1", a.y + y * i); l.setAttribute("x2", a.x + x * (f - c)); l.setAttribute("y2", a.y + y * (f - c));
      var q = { x: a.x + x * (f - c), y: a.y + y * (f - c) };
      g.lastChild.setAttribute("points", (a.x + x * f) + "," + (a.y + y * f) + " " + (q.x - y * w) + "," + (q.y + x * w) + " " + (q.x + y * w) + "," + (q.y - x * w)); });
  }
  function centro(d, s, id){ var e = id && d.getElementById(id); if(!e || !e.getBBox) return null;
    var b = e.getBBox(), p = s.createSVGPoint(); p.x = b.x + b.width / 2; p.y = b.y + b.height / 2; p = p.matrixTransform(s.getCTM().inverse().multiply(e.getCTM())); return { x: p.x, y: p.y }; }
  /* onde a ocorrência fica no desenho: a peça dela, ou o ponto tocado */
  function pontoOc(d, s, x){ return centro(d, s, x && x.peca) || (x && typeof x.x === "number" ? { x: x.x, y: x.y } : null); }
  var ROSA = "#c2185b";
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
      s.setAttribute("viewBox", (base.x - w / 2) + " " + (base.y - hh / 2) + " " + w + " " + hh); escalar(s, w / Math.min(fr.clientWidth, fr.clientHeight)); }
    fr.onload = function(){
      var d = fr.contentDocument, s = d && d.getElementById("planta"); if(!s) return;
      var vb = s.viewBox.baseVal, W = vb.width, H = vb.height, reg = E.vis.reg || {};
      Object.keys(reg).forEach(function(k){ var e = d.getElementById(k); if(e && reg[k]) e.setAttribute("data-status", reg[k].st || "pendente"); });
      var px, py, r = Math.max(W, H) / 60, el = oc ? null : d.getElementById(id);
      if(oc){ px = oc.x; py = oc.y; }
      else { if(!el) return; var bb = el.getBBox(), m = s.getCTM().inverse().multiply(el.getCTM()), p = s.createSVGPoint(); p.x = bb.x + bb.width / 2; p.y = bb.y + bb.height / 2; p = p.matrixTransform(m); px = p.x; py = p.y;
        r = Math.max(r, Math.max(bb.width, bb.height) * 0.7); el.classList.add("sel"); }
      var par = cx.hasAttribute("data-par") && contas(E.obra).ocs.filter(function(y){ return y.id === cx.getAttribute("data-par"); })[0], lado = cx.getAttribute("data-lado"), A = null, B = null;
      if(par && !lado){ A = pontoOc(d, s, par.ori.x); B = par.loc ? pontoOc(d, s, par.loc.x) : centro(d, s, par.r.peca); }
      if(A && B){ var g = d.createElementNS("http://www.w3.org/2000/svg", "g"); g.innerHTML = '<line/><line/><circle style="fill:' + ROSA + ';stroke:none"/><circle style="fill:' + ROSA + ';stroke:none"/>';
        [0, 1].forEach(function(q){ g.children[q].setAttribute("style", "stroke:#435970;stroke-width:2px;stroke-dasharray:5 4;vector-effect:non-scaling-stroke"); }); s.appendChild(g);
        var P = s._par = { A: A, B: B, a: { x: A.x, y: A.y }, b: { x: B.x, y: B.y }, g: g };
        seta(d, s, P.a, P.b, ROSA); ponto(d, s, "anel", P.a, par.ori.x.n, ROSA); ponto(d, s, "pino", P.b, par.loc ? par.loc.x.n : "●", ROSA);
        px = (A.x + B.x) / 2; py = (A.y + B.y) / 2; r = Math.max(r * 0.8, Math.abs(A.x - B.x) / 9, Math.abs(A.y - B.y) / 8); }
      else if(par){ var q1 = oc ? pontoOc(d, s, oc) : { x: px, y: py }; px = q1.x; py = q1.y; ponto(d, s, lado === "loc" ? "pino" : "anel", q1, lado === "loc" && !par.loc ? "●" : (lado === "loc" ? par.loc : par.ori).x.n, ROSA); }
      else if(oc) ponto(d, s, "pino", { x: px, y: py }, oc.n, ROSA);
      else {
        var c = d.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("cx", px); c.setAttribute("cy", py); c.setAttribute("r", r); c.setAttribute("id", "en-alvo");
        c.setAttribute("style", "fill:none;stroke:#a65a00;stroke-width:6px;vector-effect:non-scaling-stroke"); s.appendChild(c); }
      cx.setAttribute("data-simbolos", A && B ? "par" : par ? lado || "origem" : oc ? "pino" : "peca");
      base = { x: px, y: py, w: r * 14, h: r * 14, max: Math.max(W, H) * 1.05 / (r * 14), cx: vb.x + W / 2, cy: vb.y + H / 2 }; enq(); cx.setAttribute("data-pronto", "1");
    };
    var bs = document.createElement("div"); bs.className = "en-mapa-bt";
    [["−", "Afastar", 1.7], ["+", "Aproximar", 1 / 1.7]].forEach(function(b){ var x = document.createElement("button"); x.type = "button"; x.textContent = b[0]; x.setAttribute("aria-label", b[1]);
      x.onclick = function(){ if(base){ z = Math.max(0.35, Math.min(base.max, z * b[2])); enq(); } }; bs.appendChild(x); });
    cx.replaceChildren(fr, bs);
  }
  /* escolher na planta a peça onde o serviço foi feito (22/12): arrasta para andar, toca na peça; várias no mesmo lugar = lista */
  function nomesAreas(){ var n = []; try{ var m = /var AREAS\s*=\s*\[/.exec(E.html); if(m) E.html.slice(m.index, E.html.indexOf("\n", m.index)).replace(/\{"nome":"((?:[^"\\]|\\.)*)"/g, function(_, x){ n.push(JSON.parse('"' + x + '"')); return ""; }); }catch(e){} return n; }
  function secoes(){ return (E.html || "").match(/<script type="text\/plain" data-area="\d+">[\s\S]*?<\/script>/g) || []; }
  function areaDaOc(id){ return Math.max(0, nomesAreas().indexOf(((E.vis.oc || {})[id] || {}).area)); }
  function mapaEscolher(cx, achou){
    var i = +cx.getAttribute("data-area-i"), sec = secoes()[i], oc = (E.vis.oc || {})[cx.getAttribute("data-id")] || {}; if(!sec){ cx.innerHTML = "<p>Planta não disponível. Procure pelo código.</p>"; return; }
    var est = (E.html.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join(""), fr = document.createElement("iframe"), v = null, v0 = null, W, H, pts = [], pinos = [], s;
    fr.title = "Toque na peça"; fr.setAttribute("sandbox", "allow-same-origin");
    fr.srcdoc = "<!doctype html><meta charset=utf-8>" + est + "<style>html,body{margin:0!important;padding:0!important;height:100%!important;overflow:hidden!important;background:#fff!important;display:block!important;touch-action:none!important}"
      + "#planta{position:absolute!important;inset:0;width:100%!important;height:100%!important;display:block!important;background:#fff;touch-action:none!important}*{animation:none!important}</style>" + sec.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    function enq(){ if(v) s.setAttribute("viewBox", (v.x - v.w / 2) + " " + (v.y - v.h / 2) + " " + v.w + " " + v.h); if(v) escalar(s, esc_()); }
    function esc_(){ return v.w / Math.min(fr.clientWidth, fr.clientHeight); }   /* unidades da planta por pixel (quadro v é quadrado) */
    fr.onload = function(){
      var d = fr.contentDocument; s = d && d.getElementById("planta"); if(!s) return;
      var vb = s.viewBox.baseVal, reg = E.vis.reg || {}; W = vb.width; H = vb.height;
      var inv = s.getCTM().inverse();
      Object.keys(E.pecas).forEach(function(id){ var e = d.getElementById(id); if(!e || !e.getBBox) return; if(reg[id]) e.setAttribute("data-status", reg[id].st || "pendente");
        var bb = e.getBBox(), p = s.createSVGPoint(); p.x = bb.x + bb.width / 2; p.y = bb.y + bb.height / 2; p = p.matrixTransform(inv.multiply(e.getCTM())); pts.push({ id: id, x: p.x, y: p.y }); });
      var aqui = i === areaDaOc(cx.getAttribute("data-id")) && typeof oc.x === "number", l = Math.max(W, H) / 60 * 14;
      function marca(id, x, y, cor){ var c = d.getElementById(id); if(!c){ c = d.createElementNS("http://www.w3.org/2000/svg", "circle"); c.id = id; s.appendChild(c); }
        c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", Math.max(W, H) / 60); c.setAttribute("style", "fill:none;stroke:" + cor + ";stroke-width:6px;vector-effect:non-scaling-stroke;pointer-events:none"); }
      var eu = cx.getAttribute("data-id"), meu = aqui ? pontoOc(d, s, oc) : null;
      juntaveis(eu).forEach(function(y){ if(areaDaOc(y.id) !== i) return; var q = pontoOc(d, s, y.x); if(!q) return; var g = ponto(d, s, "pino", q, y.x.n, "#435970"); pinos.push({ id: y.id, x: q.x, y: q.y, g: g }); });
      cx._acende = function(id){ pinos.forEach(function(q){ q.g.firstChild.style.fill = q.id === id ? ROSA : "#435970"; if(q.id === id) s.appendChild(q.g); }); };
      if(meu) ponto(d, s, "anel", meu, oc.n, ROSA).id = "en-origem";
      v = meu ? { x: meu.x, y: meu.y, w: l, h: l } : { x: vb.x + W / 2, y: vb.y + H / 2, w: Math.max(W, H), h: Math.max(W, H) }; 
      /* a ocorrência provável (fala em troca ou outro local) já aparece inteira ao abrir */
      var pv = meu && pinos.filter(function(q){ return /outr[oa]s? (local|lugar)|trocad/i.test(E.vis.oc[q.id].txt || ""); })[0];
      if(pv){ var lado = Math.max(Math.abs(pv.x - meu.x), Math.abs(pv.y - meu.y)) * 1.7; if(lado < Math.max(W, H) * 0.6){ v.x = (pv.x + meu.x) / 2; v.y = (pv.y + meu.y) / 2; v.w = v.h = Math.max(l, lado); } }
      v0 = Object.assign({}, v); enq();
      if(pv){ cx._acende(pv.id); achou([pv.id], "", true); }
      var a = null;
      d.addEventListener("pointerdown", function(e){ if(a) return; a = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moveu: false }; e.preventDefault(); });
      d.addEventListener("pointermove", function(e){ if(!a || e.pointerId !== a.id) return; var dx = e.clientX - a.x, dy = e.clientY - a.y;
        if(!a.moveu && Math.abs(dx) + Math.abs(dy) < 10) return; a.moveu = true; v.x = a.vx - dx * esc_(); v.y = a.vy - dy * esc_(); enq(); });
      d.addEventListener("pointercancel", function(){ a = null; });
      d.addEventListener("pointerup", function(e){ if(!a || e.pointerId !== a.id) return; var m = a.moveu; a = null; if(m) return;
        var p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; p = p.matrixTransform(s.getScreenCTM().inverse());
        var r = pts.map(function(q){ return { id: q.id, d: Math.hypot(q.x - p.x, q.y - p.y) / esc_() }; }).filter(function(q){ return q.d < 44; }).sort(function(m1, m2){ return m1.d - m2.d; });
        var ocs = pinos.map(function(q){ var dx = (q.x - p.x) / esc_(), dy = (q.y - p.y) / esc_(); return { id: q.id, d: Math.min(Math.hypot(dx, dy), Math.hypot(dx, dy - 24)) }; }).filter(function(q){ return q.d < 26; }).sort(function(m1, m2){ return m1.d - m2.d; }).map(function(q){ return q.id; });
        if(r.length) marca("en-toque", p.x, p.y, "#14324f");
        achou(ocs.concat(r.map(function(q){ return q.id; })).slice(0, 8), "Nenhuma peça nesse ponto. Aproxime ou toque mais perto."); });
      cx.setAttribute("data-pronto", "1");
    };
    var bs = document.createElement("div"); bs.className = "en-mapa-bt";
    [["−", "Afastar", 1.7], ["+", "Aproximar", 1 / 1.7]].forEach(function(b){ var x = document.createElement("button"); x.type = "button"; x.textContent = b[0]; x.setAttribute("aria-label", b[1]);
      x.onclick = function(){ if(v){ var m = Math.max(W, H); v.w = v.h = Math.max(m / 60, Math.min(m * 1.05, v.w * b[2])); enq(); } }; bs.appendChild(x); });
    var ce = document.createElement("button"); ce.type = "button"; ce.className = "en-centro"; ce.textContent = "Centralizar"; ce.onclick = function(){ if(v0){ v = Object.assign({}, v0); enq(); } }; bs.insertBefore(ce, bs.firstChild);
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
  function todasFotos(){ var tem = {}; (E.fotos || []).forEach(function(f){ if(f.nome) tem[f.nome] = 1; });
    return (E.fotos || []).concat(E.locais.filter(function(f){ return !f.nome || !tem[f.nome]; })).filter(function(f){ return !f.nome || !E.troc[f.nome]; }); }
  function fotosDe(id, alvo){
    if(!E.fotos) return [];
    return todasFotos().filter(function(f){
      var ps = typeof Nucleo.pecasDaFoto === "function" ? Nucleo.pecasDaFoto(f, E.vis.grupos) : [f.peca];
      return (f.peca === id || ps.indexOf(id) >= 0) && (!alvo || f.alvo === alvo);
    });
  }

  /* toque na contagem abre a galeria do app (22/12): lider, ADM e Darlan conferem a evidencia sem sair da Entrega */
  function btFotos(id, n){ return n ? '<button type="button" class="en-foto" data-foto="' + h(id) + '">Ver ' + n + (n === 1 ? " foto" : " fotos") + '</button>' : '<span class="en-sub">' + (E.fotos ? "sem foto" : "fotos não buscadas") + '</span>'; }
  function avisoFotos(){ return E.fotos ? "" : '<div class="en-envio"><h3>Fotos ainda não baixadas neste aparelho</h3><p>Baixe para conferir as fotos das peças e das ocorrências.</p><button type="button" class="en-bt" id="en-buscar">Buscar fotos dos envios</button></div>'; }

  /* ---------- as contas (fatos do envio; regras do §8.3) ---------- */
  function contas(o){
    var env = E.vis, s = estado(o), reg = env.reg || {}, P = E.pecas || {}; E.troc = {}; trocadas(o).forEach(function(n){ E.troc[n] = 1; });
    var conc = Object.keys(reg).filter(function(k){ return reg[k] && reg[k].st === "concluido"; });
    var tipos = {};
    Object.keys(P).forEach(function(k){ var t = P[k].i || "?"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 }; tipos[t].projeto += (P[k].q || 1); });
    conc.forEach(function(k){ var t = P[k] ? P[k].i : "Fora da planta"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 };
      tipos[t].conc += (P[k] ? P[k].q || 1 : 1); if(!P[k]) tipos[t].fora++; });
    var semDepois = E.fotos ? conc.filter(function(k){ return !fotosDe(k, "fim").length; }) : null;
    var comAntes = E.fotos ? conc.filter(function(k){ return fotosDe(k, "ini").length; }).length : null;
    var ocs = listaOcs(env).map(function(p){
      var id = p[0], x = p[1], r = s.oc[id] || {}, fotos = fotosDe(id);
      var entra = !!r.oq && r.destino === "entra", feito = ehFeito(r), resp = r.extra === true || r.extra === false || r.extra === "?";
      if(r.oq === "feitoem") resp = resp && !!localTxt(r);
      return { id: id, x: x, r: r, fotos: fotos, revisada: !!r.oq && (r.destino === "fora" || (entra && (!feito || resp))), precisaFoto: entra && feito && (r.extra === true || r.extra === "?") && !fotos.length };
    });
    /* 22/12 (Gustavo): duas ocorrências que contam o MESMO serviço. A resposta mora numa só (r.par);
       a outra vai junto e não aparece de novo. ori = peça do desenho; loc = local real (a que tem peça ligada é a origem). */
    ocs.forEach(function(c){ var p = c.r.oq === "feitoem" && c.r.par && !c.junto ? ocs.filter(function(y){ return y.id === c.r.par && y !== c && !y.par; })[0] : null; c.ori = c.ori || c; if(!p) return;
      c.par = p; p.junto = c; if(!c.x.peca && p.x.peca){ c.ori = p; c.loc = c; } else c.loc = p; p.ori = c.ori; p.loc = c.loc;
      p.revisada = true; p.precisaFoto = false; if(p.fotos.length) c.precisaFoto = false; });
    /* bloqueios = só os do PLANO §8.3 (retorno 1 do Codex: pendência vazia NÃO bloqueia; fica "Não informado" à vista).
       Cada bloqueio leva ao primeiro item a corrigir (alvo = id do bloco na tela). */
    var bloq = [], alvo = [];
    if(!E.fotos){ bloq.push("Busque as fotos dos envios para conferir o DEPOIS."); alvo.push("en-b-fotos"); }
    else if(semDepois.length){ bloq.push("Falta o DEPOIS de " + semDepois.length + (semDepois.length === 1 ? " peça." : " peças.")); alvo.push("en-b-fotos"); }
    var nRev = ocs.filter(function(c){ return c.revisada; }).length, prox = ocs.filter(function(c){ return !c.revisada; })[0];
    if(nRev < ocs.length){ bloq.push("Revise as ocorrências (" + nRev + " de " + ocs.length + ")."); alvo.push("oc-" + prox.id); }
    var semFoto = ocs.filter(function(c){ return c.precisaFoto; });
    if(semFoto.length){ bloq.push(semFoto.length === 1 ? "Falta a foto da peça extra feita (1 ocorrência)." : "Falta a foto da peça extra feita (" + semFoto.length + " ocorrências)."); alvo.push("oc-" + semFoto[0].id); }
    /* 22/12: "Falta ENVIAR" deixou de bloquear; o Finalizar envia sozinho */
    var avisos = [];
    if(s.pend.tipo !== "sem" && s.pend.tipo !== "ha") avisos.push("Pendências da entrega: Não informado.");
    if(s.pend.tipo === "ha" && !String(s.pend.txt || "").trim()) avisos.push("Há pendências, mas nenhuma foi descrita.");
    return { s: s, conc: conc, nPecas: Object.keys(tipos).reduce(function(n, t){ return n + tipos[t].conc; }, 0), tipos: tipos, semDepois: semDepois, comAntes: comAntes, ocs: ocs, nRev: nRev, bloq: bloq, alvo: alvo, avisos: avisos };
  }

  /* ---------- tela: opção A do Codex, por etapas (design_0.4/retorno_2), escolhida pelo Gustavo em 22/12 ----------
     Líder: Fotos -> Ocorrências -> Comentários especiais -> Finalizar, uma por vez. ADM: cinco abas (Retorno 5). */
  var URLS = [];
  function nomeObra(o){ return o.nome.replace(/^TESTE · /, "").replace(/ · ENTREGA 0\.4.*$/, ""); }
  /* ponto da planta não é peça: um ponto pode ter 2 ou 3 (23/12: 103 pontos, 109 peças) */
  function qtdTxt(k){ return k.nPecas === k.conc.length ? plural(k.nPecas, "peça", "peças") : plural(k.conc.length, "ponto", "pontos") + " · " + plural(k.nPecas, "peça", "peças"); }
  function plural(n, um, varios){ return n + " " + (n === 1 ? um : varios); }
  function cab(o, k){
    var env = E.env, adm = E.aba === "adm", ok = adm && k.s.finalizada, d = ok && (separar(k).duvida.length || pedidos(k.s).length);
    return '<div class="en-topo"><b>Entrega</b><label>Ver como <select id="en-papel">' + [["lider", "Líder"], ["adm", "ADM"]].map(function(a){
        return '<option value="' + a[0] + '"' + (E.aba === a[0] ? " selected" : "") + '>' + a[1] + '</option>'; }).join("") + '</select></label>' + (adm && papel() === "adm" ? '<button type="button" id="en-obras">← Obras</button>' : "") + '<button type="button" id="en-fechar">Voltar à planta</button></div>'
      + '<div class="en-tit"><div><span class="en-tag">' + (adm ? h(o.codigo ? o.codigo + " · " : "") + (ok ? "Envio do líder chegou " + h(quando(k.s.finalizada.em)) : "Entrega") : "Validação da entrega") + '</span><h1>' + h(nomeObra(o)) + (adm ? "" : ' <small>· ' + qtdTxt(k) + '</small>') + '</h1></div>'
      + (ok ? '<div class="en-acoes"><button type="button" class="en-bt' + (d ? " espera" : "") + '" id="en-copiar">Copiar texto para o prompt</button><button type="button" class="en-bt sec' + (d ? " espera" : "") + '" id="en-pacote">Baixar fotos e lista</button><button type="button" class="en-link" id="en-ver">Ver conteúdo</button></div>' : "") + '</div>'
      + '<details class="en-det" id="en-detalhes"' + (E.detalhes ? " open" : "") + '><summary>Detalhes da obra</summary><p>Líder do envio: ' + h(env.lider || "?") + '<br>Último envio confirmado: ' + h(quando(env.confirmadoEm)) + (env.autor ? " · " + h(env.autor) : "")
      + '<br>Planta ' + h(env.versao || "") + (env.arquivo ? '<br>Arquivo: ' + h(env.arquivo) : "") + '</p><p>Protótipo 0.4, só no site de teste. As respostas ficam neste aparelho até você finalizar. Ao finalizar, vão para a pasta Envios da obra de teste. Ninguém é avisado.</p>'
      + '<div class="en-linha"><button type="button" class="en-bt sec" id="en-atualizar">Atualizar</button><button type="button" class="en-bt sec" id="en-zerar">Zerar minhas escolhas (só no teste)</button></div></details>';
  }
  /* ---- etapas ---- */
  function etapas(k){
    var s = k.s, env = podeAbrir() && faltaEnviar(), f = !!E.fotos && !k.semDepois.length, ocOk = k.nRev === k.ocs.length && !k.ocs.some(function(c){ return c.precisaFoto; });
    return [
      { t: "Fotos", s: !E.fotos ? "Buscar fotos" : k.semDepois.length ? plural(k.semDepois.length, "foto faltando", "fotos faltando") : env ? "Conferidas · falta enviar" : "Conferidas", ok: f },
      { t: "Ocorrências", s: !k.ocs.length ? "Nenhuma" : k.nRev < k.ocs.length ? k.nRev + " de " + k.ocs.length + " revisadas" : ocOk ? k.nRev + " de " + k.ocs.length + " revisadas" : "Falta foto da extra", ok: ocOk },
      { t: "Comentários especiais", s: s.pend.tipo === "ha" ? "Há pendências" : s.pend.tipo === "sem" ? "Sem pendências" : String(s.coment || "").trim() ? "Com comentário" : "Recados e pendências", ok: !!(s.pend.tipo || String(s.coment || "").trim()) },
      { t: "Finalizar", s: E.envio ? { busy: "Enviando…", failed: "Envio incompleto", offline: "Sem sinal" }[E.envio.fase] : k.bloq.length ? "Faltam itens" : "Pronta", ok: false }];
  }
  function primeiraAberta(k){ var e = etapas(k); return !e[0].ok ? 0 : !e[1].ok ? 1 : !e[2].ok ? 2 : 3; }
  function titulo(t, s){ return '<h2>' + t + '</h2>' + (s ? '<p class="en-sub">' + s + '</p>' : ""); }
  function blocoEnvio(k){
    if(!podeAbrir() || k.s.finalizada || !faltaEnviar()) return "";
    var n = novas();
    return '<div class="en-envio" id="en-b-envio"><h3>' + (n.length ? plural(n.length, "foto só neste aparelho", "fotos só neste aparelho") : "Alterações só neste aparelho") + '</h3><p>' + (navigator.onLine ? "Vão sozinhas quando você finalizar. Se for finalizar depois, envie agora." : "Sem sinal. Está tudo guardado.") + '</p>'
      + (n.length ? '<div class="en-minis">' + n.slice(0, 12).map(function(f){ return mini(f, /^oc-/.test(f.peca) ? "Ocorrência" : rotPeca(f.peca).split(" · ").slice(0, 2).join(" · ")); }).join("") + '</div>' : "")
      + '<button type="button" class="en-bt sec" id="en-enviar">ENVIAR agora</button></div>';
  }
  /* miniatura: toque abre a foto grande do app */
  function mini(f, rot, leg){ E.minis.push({ f: f, rot: leg || rot }); return '<button type="button" class="en-mini" data-mini="' + (E.minis.length - 1) + '"><img alt=""><span>' + h(rot) + '</span></button>'; }
  function etapaFotos(k){
    if(!E.fotos) return titulo("Validação das fotos", "Para conferir o DEPOIS, este aparelho precisa das fotos dos envios.") + '<button type="button" class="en-bt" id="en-buscar">Buscar fotos dos envios</button>';
    var falta = k.semDepois, t = titulo("Validação das fotos", (k.conc.length - falta.length) + " de " + k.conc.length + " pontos com DEPOIS · ANTES é opcional (" + k.comAntes + " com ANTES)");
    if(falta.length){
      var id = falta.indexOf(E.aberto) >= 0 ? E.aberto : falta[0], p = E.pecas[id] || {}, cod = String(id).replace(/^peca-/, ""); E.aberto = id;
      t += '<div class="en-linha en-entre"><h3>' + h(cod + " · " + (p.i || "")) + '</h3>' + (falta.length > 1 ? '<select id="en-falta" aria-label="Peça sem foto">' + falta.map(function(x, i){ var q = E.pecas[x] || {};
          return '<option value="' + h(x) + '"' + (x === id ? " selected" : "") + '>' + (i + 1) + " de " + falta.length + " · " + h(String(x).replace(/^peca-/, "") + " · " + (q.a || q.i || "")) + '</option>'; }).join("") + '</select>' : "") + '</div>'
        + '<p class="en-sub">' + h([p.a ? "Aba " + p.a : "", p.e ? "Estrutura " + p.e : "", p.n ? "Nível " + p.n : ""].filter(Boolean).join(" · ")) + '</p>'
        + cartaoMapa("peca", id, '<h3>Falta a foto do DEPOIS</h3><p class="en-sub">Fotografe a peça no ponto marcado na planta. A data em que ela foi concluída não muda.</p>' + btTirar("peca", id), "peca");
    } else t += '<p class="en-ok">✓ Todas as peças concluídas têm DEPOIS.</p>';
    t += blocoEnvio(k) + blocoIndice(k, "Conferir ANTES e DEPOIS");
    if(!falta.length) t += '<div class="en-pe"><button type="button" class="en-bt" data-passo="1">Validar ocorrências →</button></div>';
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
  var OQ = [["feito", "Foi feito", "trocado ou consertado aqui · entra no relatório", "entra"], ["feitoem", "Foi feito em outro local", "indique onde · entra no relatório", "entra"],
            ["visto", "Só vi o dano", "não foi feito · fica de fora", "fora"], ["outro", "Outro recado", "espera, pedido, dúvida · fica de fora", "fora"],
            ["canib", "Posição canibalizada", "tiramos peça daqui · entra só como aviso", "entra"]];
  /* 22/12 (Gustavo): canibalizada só em casos específicos; aparece quando o texto da ocorrência fala disso (ou já foi respondida assim) */
  function opcoes(c){ return OQ.filter(function(q){ return q[0] !== "canib" || c.r.oq === "canib" || /canibal/i.test(c.x.txt || ""); }); }
  function ehFeito(r){ return r.oq === "feito" || r.oq === "feitoem"; }
  function oqDe(r){ return OQ.filter(function(q){ return q[0] === r.oq; })[0] || null; }
  function localTxt(r){ return r.oq !== "feitoem" ? "" : r.par ? ((E.vis.oc || {})[r.par] && !E.vis.oc[r.par].apagada ? "Junto com a OC " + E.vis.oc[r.par].n : "") : r.peca ? rotPeca(r.peca) : String(r.localTxt || "").trim(); }
  function tipoTxt(r){ return r.extra === true ? "peça extra, fora do projeto" : r.extra === false ? "peça do projeto" : r.extra === "?" ? "projeto ou extra: ADM confere" : ""; }
  function destinoTxt(r){ var q = oqDe(r); if(!q) return "Não revisada";
    return q[1] + " · " + (r.destino === "fora" ? "fica de fora (só o ADM vê)" : ehFeito(r) ? ["entra no relatório", tipoTxt(r)].filter(Boolean).join(" · ") : "entra como aviso"); }
  /* ocorrência -> peça onde o serviço foi feito (Retorno 3 do Codex) */
  function ondeTxt(c){ return c.x.pecaRot || (c.x.peca ? rotPeca(c.x.peca) : "Ponto marcado na planta"); }
  function rotOc(id){ var x = E.vis.oc[id]; return "OC " + x.n + " · " + (String(x.txt || "").trim().slice(0, 60) || "sem texto"); }
  function feitoTxt(c){ return c.par ? "local da OC " + c.loc.x.n + (c.loc.x.peca ? " (" + ondeTxt(c.loc) + ")" : "") : localTxt(c.r); }
  function nomeOc(c){ return "OC " + c.x.n + (c.par ? " + OC " + c.par.x.n : ""); }
  function simbolo(tipo, n){ return '<svg class="en-sim" viewBox="-17 ' + (tipo === "anel" ? "-17 34 34" : "-39 34 41") + '" aria-hidden="true">' + (tipo === "anel" ? '<circle r="14" fill="#fff" stroke="#c2185b" stroke-width="4"/><text y="4.5" fill="#c2185b">' : '<path d="M0 0 L-8.5 -15 A13 13 0 1 1 8.5 -15 Z" fill="#c2185b"/><text y="-19.5" fill="#fff">') + h(n) + '</text></svg>'; }
  /* outras ocorrências que podem ser o mesmo serviço: as que falam em troca ou outro lugar e as do mesmo dia primeiro */
  function juntaveis(id){
    var eu = (E.vis.oc || {})[id] || {}, f = function(y){ return (/outr[oa]s? (local|lugar)|trocad/i.test(y.x.txt || "") ? 2 : 0) + (y.x.dia && y.x.dia === eu.dia ? 1 : 0); };
    return contas(E.obra).ocs.filter(function(y){ return y.id !== id && !y.par && !y.junto && !(eu.peca && eu.peca === y.x.peca); }).sort(function(a, b){ return f(b) - f(a) || a.x.n - b.x.n; });
  }
  /* mapa = mostra o desenho (só na conferência; nas listas o texto basta) */
  /* cartão do Retorno 4 do Codex: peça no projeto -> local real, com ANTES e DEPOIS de cada ponto */
  function etapaFoto(f){ return typeof Nucleo.etapaDaFotoOc === "function" ? Nucleo.etapaDaFotoOc(f) : null; }
  function duasFotos(y){
    if(!E.fotos && !y.fotos.length) return '<p class="en-sub">Fotos não buscadas.</p>';
    if(!y.fotos.length) return '<p class="en-sub">Sem foto.</p>';
    var a = y.fotos.filter(function(f){ return etapaFoto(f) === "ANTES"; })[0], b = y.fotos.filter(function(f){ return etapaFoto(f) === "DEPOIS"; }).slice(-1)[0], n = (a ? 1 : 0) + (b ? 1 : 0);
    var l = n ? [a ? mini(a, "ANTES") : '<i>Sem ANTES</i>', b ? mini(b, "DEPOIS") : '<i>Sem DEPOIS</i>'] : y.fotos.slice(0, 2).map(function(f, i){ return mini(f, "Foto " + (i + 1)); });
    return '<div class="en-pf">' + l.join("") + '</div>' + (y.fotos.length > (n || 2) ? btFotos(y.id, y.fotos.length) : "");
  }
  function semAba(c, tx){ return abasDoPar(c) ? tx : String(tx).replace(/ · aba .*$/, ""); }
  function abasDoPar(c){ var a = c.ori.x.area, b = c.par ? c.loc.x.area : (E.pecas[c.r.peca] || {}).a; return nomesAreas().length > 1 && a && b && a !== b ? [a, b] : null; }
  function vinculo(c, mudar){
    var ab = abasDoPar(c), ladoH = function(tipo, n, rot, tx, fotos){ return '<div class="en-lado"><div class="en-rota">' + simbolo(tipo, n) + '<div><span>' + rot + '</span><strong>' + h(tx) + '</strong></div></div>' + fotos + '</div>'; };
    return '<div class="en-par"><div class="en-dois-l">' + ladoH("anel", c.ori.x.n, (c.ori.x.peca ? 'Peça no projeto' : 'Ocorrência') + ' · OC ' + h(c.ori.x.n), (ab && c.par ? "Aba " + ab[0] + " · " : "") + semAba(c, ondeTxt(c.ori)), duasFotos(c.ori))
      + '<svg class="en-flecha" viewBox="0 0 70 30" role="img" aria-label="feita em"><path d="M4 15H62M49 4L63 15L49 26"/></svg>'
      + ladoH("pino", c.par ? c.loc.x.n : "●", 'Local real' + (c.par ? " · OC " + h(c.loc.x.n) : c.r.peca ? "" : " · fora da planta"), (ab && c.par ? "Aba " + ab[1] + " · " : "") + semAba(c, c.par ? ondeTxt(c.loc) : localTxt(c.r)), c.par ? duasFotos(c.loc) : '<p class="en-sub">Sem outra ocorrência. As fotos estão na OC ' + h(c.ori.x.n) + '.</p>') + '</div>'
      + '<div class="en-linha en-entre en-par-pe"><b>' + (c.par ? "2 ocorrências · 1 serviço" : "1 ocorrência · 1 serviço") + '</b><span><button type="button" class="en-link" data-ver-par="' + h(c.id) + '">Ver planta</button>' + (mudar ? '<button type="button" class="en-link" data-local="1">Alterar</button>' : "") + '</span></div>'
      + (c.par && c.r.destino === "fora" ? '<p class="en-junta en-fora">As duas ocorrências ficam fora do relatório.</p>' : "") + '</div>';
  }
  function verPar(id){
    var c = contas(E.obra).ocs.filter(function(y){ return y.id === id; })[0]; if(!c) return; fecharLocal();
    var ab = abasDoPar(c), cx = function(lado){ var peca = lado === "loc" && !c.par, x = lado === "loc" ? c.loc : c.ori; return '<div class="en-onde-m"><div class="en-mapa" data-mapa="' + (peca ? "peca" : "oc") + '" data-id="' + h(peca ? c.r.peca : x.id) + '" data-par="' + h(c.id) + '"' + (lado ? ' data-lado="' + lado + '"' : "") + '></div></div>'; };
    var m = document.createElement("div"); m.id = "en-modal";
    m.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Peça do projeto e local real"><div class="en-linha en-entre"><h2>Peça do projeto → local real</h2><button type="button" class="en-link" id="en-m-cancelar">Fechar</button></div>'
      + (ab ? '<div class="en-dois-l en-dois-m"><div><h3>Aba ' + h(ab[0]) + '</h3>' + cx("ori") + '</div><svg class="en-flecha" viewBox="0 0 70 30" aria-hidden="true"><path d="M4 15H62M49 4L63 15L49 26"/></svg><div><h3>Aba ' + h(ab[1]) + '</h3>' + cx("loc") + '</div></div><p class="en-sub">Abas diferentes. A seta liga os registros, sem indicar distância.</p>'
        : c.par || c.r.peca ? cx("") + '<p class="en-sub">O anel mostra a peça no projeto. O pino mostra onde o serviço foi feito.</p>'
        : cx("ori") + '<p class="en-sub">O anel mostra a peça no projeto. Local real, fora da planta: <b>' + h(localTxt(c.r)) + '</b></p>') + '</div>';
    $e("entrega").appendChild(m); $e("en-m-cancelar").onclick = fecharLocal; m.onclick = function(e){ if(e.target === m) fecharLocal(); };
    m.querySelectorAll("[data-mapa]").forEach(mapa);
  }
  function fecharLocal(){ var m = $e("en-modal"); if(m) m.remove(); }
  function abrirLocal(c, aba, escolher){
    fecharLocal();
    var m = document.createElement("div"), ns = nomesAreas(), i = E.areaEsc == null ? areaDaOc(c.id) : E.areaEsc, r = c.r, cand; m.id = "en-modal";
    m.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Onde foi feito?"><div class="en-linha en-entre"><h2>Onde foi feito?</h2><button type="button" class="en-link" id="en-m-cancelar">Cancelar</button></div>'
      + '<p class="en-sub">OC ' + h(c.x.n) + ' · ' + h(c.x.pecaRot || (c.x.peca ? rotPeca(c.x.peca) : c.x.txt || "")) + ' → escolha o destino</p>'
      + '<div class="en-abas">' + [[0, "Planta"], [3, "Outra ocorrência"], [1, "Buscar código"], [2, "Fora da planta"]].map(function(x){ return '<button type="button" data-aba="' + x[0] + '" class="' + (x[0] === aba ? "on" : "") + '">' + x[1] + '</button>'; }).join("") + '</div>'
      + (aba === 0 ? '<div class="en-linha en-entre en-m-dica"><p class="en-sub">Toque na peça ou no pino de outra ocorrência.' + (i === areaDaOc(c.id) ? " O anel rosa é a OC " + h(c.x.n) + "." : "") + '</p>' + (ns.length > 1 ? '<select id="en-area" aria-label="Aba da planta">' + ns.map(function(n, j){ return '<option value="' + j + '"' + (j === i ? " selected" : "") + '>' + h(n) + '</option>'; }).join("") + '</select>' : "") + '</div>'
          + '<div class="en-onde-m"><div class="en-mapa" data-escolher="1" data-area-i="' + i + '" data-id="' + h(c.id) + '"></div></div>'
        : aba === 3 ? '<p class="en-sub">Se outra ocorrência mostra o local onde esta peça foi feita, junte as duas. Toque para conferir.</p><div class="en-ocs">' + (juntaveis(c.id).map(function(y){
            return '<button type="button" data-par-oc="' + h(y.id) + '">' + (y.fotos.length ? '<img alt="" data-fo="' + h(y.id) + '">' : '<i>sem foto</i>') + '<span><b>OC ' + h(y.x.n) + '</b> <small>' + h(y.x.dia ? dia(y.x.dia) : "") + '</small><br>' + h(y.x.txt || "(sem texto)") + '</span></button>'; }).join("") || '<p class="en-sub">Não há outra ocorrência para juntar.</p>') + '</div>'
        : aba === 1 ? '<input type="search" id="en-peca-busca" class="en-campo" placeholder="Código, tipo ou estrutura (ex.: 3D3E7)" aria-label="Procurar peça">'
        : '<p class="en-sub">Descreva um local que o ADM possa identificar.</p><textarea id="en-local-txt" rows="3" maxlength="120" aria-label="Descrição do local" placeholder="Ex.: rua 12, módulo 3, nível 2">' + h(r.localTxt || "") + '</textarea><button type="button" class="en-bt" id="en-local-ok">Usar este local</button>')
      + '<div id="en-cand" class="en-cand" role="status"></div></div>';
    $e("entrega").appendChild(m); cand = $e("en-cand");
    function usar(peca, txt, par){ fecharLocal(); escolher(peca, txt, par); }
    /* a ocorrência tocada (ou a provável) vira um cartão com foto; só junta quando o líder toca no botão */
    function sugerir(id, provavel){
      var y = contas(E.obra).ocs.filter(function(z){ return z.id === id; })[0]; if(!y) return "";
      return '<div class="en-sug"><div class="en-sug-f">' + y.fotos.slice(aba === 3 ? 0 : -1).slice(-2).map(function(f, i){ return '<img alt="' + h(etapaFoto(f) || "foto") + '" data-blob="' + h(id) + '|' + y.fotos.indexOf(f) + '">'; }).join("") + '</div><div><span>' + (provavel ? "Possível par · " : "") + 'OC ' + h(y.x.n) + (y.x.dia ? " · " + h(dia(y.x.dia)) : "") + '</span><strong>' + h(y.x.txt || "(sem texto)") + '</strong><span>Juntar conta como um serviço só.</span></div><button type="button" class="en-bt" data-juntar="' + h(id) + '">Juntar com a OC ' + h(y.x.n) + '</button></div>';
    }
    function ligarSug(){
      cand.querySelectorAll("[data-juntar]").forEach(function(y){ y.onclick = function(){ usar(null, null, y.getAttribute("data-juntar")); }; });
      cand.querySelectorAll("[data-blob]").forEach(function(g){ var q = g.getAttribute("data-blob").split("|"), f = fotosDe(q[0])[+q[1]]; if(!f || !f.blob){ g.remove(); return; } g.src = URL.createObjectURL(f.blob); g.onload = function(){ URL.revokeObjectURL(g.src); }; });
    }
    function mostrar(ids, nada, tit, provavel){
      var os = ids.filter(function(id){ return E.vis.oc && E.vis.oc[id]; }); ids = ids.filter(function(id){ return os.indexOf(id) < 0; });
      if(os.length === 1 && !ids.length){ cand.innerHTML = sugerir(os[0], provavel); ligarSug(); if(!provavel) cand.scrollIntoView({ block: "nearest" }); return; }
      cand.innerHTML = os.map(function(id){ return sugerir(id); }).join("") + (ids.length ? '<h3>' + (os.length ? "Ou uma destas peças" : tit) + '</h3>' + ids.map(function(id){ return '<button type="button" class="en-bt sec" data-peca="' + h(id) + '">' + h(rotPeca(id).replace(/ · aba .*$/, "")) + '</button>'; }).join("") : !os.length && nada ? '<p class="en-sub">' + h(nada) + '</p>' : "");
      cand.querySelectorAll("[data-peca]").forEach(function(y){ y.onclick = function(){ usar(y.getAttribute("data-peca")); }; }); ligarSug(); ids = ids.concat(os);
      if(ids.length) cand.scrollIntoView({ block: "nearest" });
    }
    $e("en-m-cancelar").onclick = fecharLocal;
    m.onclick = function(e){ if(e.target === m) fecharLocal(); };
    m.querySelectorAll("[data-aba]").forEach(function(x){ x.onclick = function(){ abrirLocal(c, +x.getAttribute("data-aba"), escolher); }; });
    if(aba === 0){ mapaEscolher(m.querySelector("[data-escolher]"), function(ids, nada, provavel){ if(!provavel){ var o1 = ids.filter(function(q){ return E.vis.oc && E.vis.oc[q]; })[0]; m.querySelector("[data-escolher]")._acende(o1); } mostrar(ids, nada, ids.length === 1 ? "É esta?" : "Qual destas?", provavel); });
      var a = $e("en-area"); if(a) a.onchange = function(){ E.areaEsc = +a.value; abrirLocal(c, 0, escolher); }; }
    else if(aba === 3){
      m.querySelectorAll("[data-par-oc]").forEach(function(y){ y.onclick = function(){ m.querySelectorAll("[data-par-oc]").forEach(function(z){ z.classList.toggle("on", z === y); }); mostrar([y.getAttribute("data-par-oc")], "", ""); }; });
      m.querySelectorAll("[data-fo]").forEach(function(g){ var f = fotosDe(g.getAttribute("data-fo")).slice(-1)[0]; if(!f || !f.blob) return; g.src = URL.createObjectURL(f.blob); g.onload = function(){ URL.revokeObjectURL(g.src); }; }); }
    else if(aba === 1){ var q = $e("en-peca-busca"); q.focus(); q.oninput = function(){ var w = q.value.trim().toLowerCase().split(/\s+/); if(w.join("").length < 2) return mostrar([]);
        var l = Object.keys(E.pecas).filter(function(id){ var n = rotPeca(id).toLowerCase(); return w.every(function(y){ return n.indexOf(y) >= 0; }); });
        mostrar(l.slice(0, 8), "Nenhuma peça com esse texto.", l.length > 8 ? "8 de " + l.length + ". Escreva mais para achar." : "Peças encontradas"); }; }
    else { var x = $e("en-local-txt"); $e("en-local-ok").onclick = function(){ var v = x.value.trim(); if(v) usar(null, v); else mostrar([], "Descreva o local."); }; }
  }
  function etapaOcs(k){
    var l = k.ocs; if(!l.length) return titulo("Validação das ocorrências", "Nenhuma ocorrência registrada nesta obra.") + '<div class="en-pe"><button type="button" class="en-bt" data-passo="2">Comentários especiais →</button></div>';
    var c = l.filter(function(x){ return x.id === E.oc; })[0] || l.filter(function(x){ return !x.revisada || x.precisaFoto; })[0] || l[0]; E.oc = c.id;
    var x = c.x, r = c.r, peca = x.pecaRot || (x.peca ? rotPeca(x.peca) : ""), i = l.indexOf(c), noCartao = !!c.junto || (r.oq === "feitoem" && !!localTxt(r));
    var t = '<div class="en-linha en-entre"><h2>Validação das ocorrências</h2><b>' + k.nRev + " de " + l.length + ' revisadas</b></div><progress max="' + l.length + '" value="' + k.nRev + '"></progress>'
      + '<div class="en-oc" id="oc-' + h(c.id) + '"><div class="en-linha en-entre en-topo-oc"><div class="en-reg-oc"><span>OC ' + h(x.n) + " · " + h([x.dia ? dia(x.dia) : "", peca || "sem peça ligada"].filter(Boolean).join(" · ")) + '</span><p class="en-txt">' + h(x.txt || "(sem texto)") + '</p></div>'
      + '<select id="en-qual-oc" aria-label="Ocorrência">' + l.map(function(y){ return '<option value="' + h(y.id) + '"' + (y === c ? " selected" : "") + '>OC ' + h(y.x.n) + (y.revisada && !y.precisaFoto ? " ✓" : "") + '</option>'; }).join("") + '</select></div>'
      + (noCartao ? "" : c.fotos.length ? '<div class="en-minis">' + c.fotos.slice(0, 8).map(function(f, j){ var e = typeof Nucleo.etapaDaFotoOc === "function" ? Nucleo.etapaDaFotoOc(f) : null; return mini(f, e || "Foto " + (j + 1)); }).join("") + '</div>' : '<p class="en-sub">Sem foto.</p>')
      + (noCartao ? "" : '<button type="button" class="en-link" data-ponto="1">' + (E.ponto ? "Esconder planta" : "Ver ponto na planta") + '</button>'
      + (E.ponto ? cartaoMapa("oc", c.id, '<p class="en-sub">O pino mostra onde a ocorrência foi marcada.</p>', "oc") : "")) + '</div>';
    if(k.s.finalizada) return t + '<p class="en-dest">' + h(c.junto ? "Revisada · mesmo serviço da OC " + c.junto.x.n : destinoTxt(r)) + '</p>' + (c.junto ? vinculo(c.junto) : noCartao ? vinculo(c) : "");
    if(c.junto) return t + '<h3 id="en-oque" class="en-ok">✓ Revisada · mesmo serviço da OC ' + h(c.junto.x.n) + '</h3><p class="en-sub">Esta ocorrência continua valendo: ' + (c === c.junto.loc ? "mostra o local real" : "mostra a peça no projeto") + '. A resposta fica na OC ' + h(c.junto.x.n) + '.</p>' + vinculo(c.junto)
      + '<div class="en-linha en-entre"><button type="button" class="en-link" id="en-separar">Separar as duas</button><button type="button" class="en-bt sec" id="en-ir-par" data-id="' + h(c.junto.id) + '">Ir para a OC ' + h(c.junto.x.n) + '</button></div><div class="en-pe en-linha en-entre"><span></span><button type="button" class="en-bt" id="en-avancar">Avançar →</button></div>';
    t += '<h3 id="en-oque">O que aconteceu?</h3><div class="en-oq">' + opcoes(c).map(function(q){ return '<button type="button" data-q="' + q[0] + '" class="' + (r.oq === q[0] ? "on" : "") + '"><b>' + q[1] + '</b><small>' + q[2] + '</small></button>'; }).join("") + '</div>';
    if(r.oq){
      if(r.oq === "feitoem" && noCartao) t += vinculo(c, true);
      if(ehFeito(r) && r.destino === "entra"){
        if(r.oq === "feitoem" && !noCartao) t += '<div class="en-vinc"><button type="button" class="en-bt sec" data-local="1">Indicar onde foi feito</button></div>';
        t += '<h3>Essa peça é do projeto?</h3><div class="en-oq en-tres">' + [["0", false, "Do projeto", "já estava no escopo, mesmo que tenha mudado de lugar"], ["1", true, "Extra", "fora do projeto, feita a mais"], ["?", "?", "Não sei", "o ADM confere"]].map(function(a){
          return '<button type="button" data-x="' + a[0] + '" class="' + (r.extra === a[1] ? "on" : "") + '"><b>' + a[2] + '</b><small>' + a[3] + '</small></button>'; }).join("") + '</div>';
      }
      if(c.precisaFoto) t += '<div class="en-falta"><b>' + (r.extra === "?" ? "Sem saber se é extra, precisa de foto." : "Peça extra precisa de foto.") + '</b><div class="en-linha">' + btTirar("oc", c.id) + '</div></div>';
    }
    var pend = l.filter(function(y){ return y !== c && (!y.revisada || y.precisaFoto); }).length;
    return t + '<div class="en-pe en-linha en-entre">' + (r.oq ? '<label class="en-incluir"><input type="checkbox" id="en-incluir"' + (r.destino === "entra" ? " checked" : "") + '>' + (ehFeito(r) ? "Incluir no relatório" : "Incluir como aviso no relatório") + '</label>' : '<span class="en-sub">Selecione uma resposta</span>')
      + '<button type="button" class="en-bt' + (c.revisada && !c.precisaFoto ? "" : " espera") + '" id="en-avancar">' + (pend ? "Confirmar e avançar →" : "Confirmar e ir para os comentários →") + '</button></div>';
  }
  function etapaComent(k){
    var s = k.s, p = s.pend;
    return titulo("Comentários especiais", "O que precisa constar no relatório desta obra? É opcional.")
      + '<textarea id="en-coment" rows="4" aria-label="Comentários especiais" placeholder="Ex.: a equipe do cliente acompanhou a conferência.">' + h(s.coment || "") + '</textarea>'
      + '<h3>Ficou algo por fazer?</h3><div class="en-oq en-dois"><button type="button" data-p="sem" class="' + (p.tipo === "sem" ? "on" : "") + '"><b>Sem pendências</b></button><button type="button" data-p="ha" class="' + (p.tipo === "ha" ? "on" : "") + '"><b>Há pendências</b></button></div>'
      + (p.tipo === "ha" ? '<textarea id="en-pend-txt" rows="3" aria-label="Pendências" placeholder="O que faltou e por quê?">' + h(p.txt || "") + '</textarea>' : "")
      + '<div class="en-pe"><button type="button" class="en-bt" data-passo="3">Ver resumo da entrega →</button></div>';
  }
  function andamento(k){
    var en = E.envio, busy = en.fase === "busy", falha = en.fase === "failed", tot = en.de + 1, feitas = Math.min(en.parte ? en.parte - 1 : 0, tot), l = [], i;
    if(busy && !en.sabe) return '<h2 aria-live="polite">Preparando o envio…</h2><p class="en-sub">Mantenha esta tela aberta até o ADM receber a entrega.</p><progress></progress>';
    for(i = 1; i <= en.de; i++) l.push(en.de > 1 ? "Fotos e marcações · parte " + i : en.novas ? plural(en.novas, "foto nova", "fotos novas") + " e marcações" : "Marcações da planta");
    l.push("Finalização da obra");
    return '<h2 aria-live="polite">' + (busy ? "Enviando · Parte " + Math.min(feitas + 1, tot) + " de " + tot : falha ? (en.passou ? "Fotos recebidas. Falta finalizar." : "O envio não terminou.") : "Sem sinal") + '</h2>'
      + '<p class="en-sub">' + (busy ? "Mantenha esta tela aberta até o ADM receber a entrega." : falha && en.passou ? "O registro final não chegou ao ADM. A obra continua aberta." : "As fotos e respostas continuam neste aparelho.") + '</p><progress max="' + tot + '" value="' + feitas + '"></progress>'
      + l.map(function(x, j){ var c = j < feitas, a = j === feitas; return '<div class="en-fase"><i class="' + (c ? "ok" : a ? "now" : "") + '">' + (c ? "✓" : j + 1) + '</i><b>' + x + '</b><span>' + (c ? "Confirmado" : a && busy ? "Enviando…" : a && falha ? "Falhou" : "Aguardando") + '</span></div>'; }).join("")
      + (busy ? '<p class="en-sub en-pe">Você só precisa aguardar.</p>' : '<div class="en-pe"><button type="button" class="en-bt" id="en-tentar">' + (en.passou ? "Tentar finalizar novamente" : "Tentar novamente") + '</button></div>' + (en.erro ? '<p class="en-sub">Motivo: ' + h(en.erro) + '</p>' : ""));
  }
  function etapaFim(o, k){
    if(E.envio) return andamento(k);
    var g = separar(k);
    return titulo(k.bloq.length ? "Ainda não dá para finalizar" : "Pronta para finalizar", k.bloq.length ? "Toque no item para resolver." : "Confira o que o ADM vai receber.")
      + k.bloq.map(function(b, i){ return '<button type="button" class="en-falta en-ir" data-ir="' + h(k.alvo[i]) + '">' + h(b) + ' <span>→</span></button>'; }).join("")
      + tabelaQtd(k) + linhaOcs(k)
      + '<ul class="en-res"><li><span>Fotos do DEPOIS</span><b>' + (E.fotos ? (k.conc.length - k.semDepois.length) + " de " + k.conc.length : "não conferidas") + '</b></li>'
      + [["Peças extras feitas", g.extras], ["Outros serviços feitos", g.feitos], ["Posições canibalizadas", g.canib], ["Outros avisos", g.avisos], ["Projeto ou extra: falta classificar", g.duvida], ["Ficam de fora (só o ADM vê)", g.fora]].map(function(x){ return '<li><span>' + x[0] + '</span><b>' + x[1].length + '</b></li>'; }).join("")
      + '<li><span>Comentários</span><b>' + (String(k.s.coment || "").trim() ? "Sim" : "Não informado") + '</b></li><li><span>Pendências</span><b>' + h(pendTxt(k)) + '</b></li></ul>'
      + '<div class="en-pe"><button type="button" class="en-bt' + (k.bloq.length ? " espera" : "") + '" id="en-finalizar">Finalizar entrega</button></div><p class="en-sub">' + (podeAbrir() && faltaEnviar() ? (novas().length ? plural(novas().length, "foto nova vai junto", "fotos novas vão junto") : "As alterações da planta vão junto") + ", sem precisar tocar em ENVIAR. " : "") + 'Depois de finalizar, a obra vai para o ADM e não volta para você.</p>';
  }
  function telaLider(o, k){
    if(k.s.finalizada) return '<article class="en-folha">' + titulo("Entrega finalizada", "O envio especial de finalização chegou para o ADM. No teste, ninguém recebe aviso.")
      + '<p>Finalizada por ' + h(k.s.finalizada.por) + ' · ' + h(quando(k.s.finalizada.em)) + '</p><details class="en-grp"><summary>Consultar resumo</summary>' + relatorio(o, k) + '</details><button type="button" class="en-link" id="en-desfazer">Desfazer (só no teste)</button></article>';
    var e = etapas(k), i = E.passo;
    return '<div class="en-etapas"><nav aria-label="Etapas da entrega">' + e.map(function(x, j){ return '<button type="button" data-passo="' + j + '" class="' + (j === i ? "on" : "") + (x.ok ? " ok" : "") + '"' + (j === i ? ' aria-current="step"' : "") + '><i>' + (x.ok ? "✓" : j + 1) + '</i><span><b>' + x.t + '</b><small>' + h(x.s) + '</small></span></button>'; }).join("")
      + '</nav><article>' + (i === 0 ? etapaFotos(k) : i === 1 ? etapaOcs(k) : i === 2 ? etapaComent(k) : etapaFim(o, k)) + '</article></div>';
  }
  /* ---- ADM ---- */
  function dia(s){ var a = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); if(a) return a[3] + "/" + a[2] + "/" + a[1]; var d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("pt-BR"); }
  function periodo(k){ var l = k.conc.map(function(id){ return (E.vis.reg[id] || {}).fim; }).filter(Boolean).sort(); return l.length ? { de: dia(l[0]), ate: dia(l[l.length - 1]) } : null; }
  function textoPacote(o, k, g){
    var pr = periodo(k), p = k.s.pend, L = [], ls = function(tit, l){ L.push("", tit + ": " + (l.length || "nenhuma")); l.forEach(function(c){
var um = function(y){ return "OC " + y.x.n + (y.x.dia ? " (" + dia(y.x.dia) + ")" : "") + ": " + String(y.x.txt || "").replace(/\s+/g, " ").trim() + (y.x.pecaRot ? " [" + y.x.pecaRot + "]" : ""); }, ft = function(y){ return E.fotos ? y.fotos.length + " foto(s)" : "fotos não conferidas"; };
      L.push(c.par ? "- UM SERVIÇO SÓ, em duas ocorrências. PEÇA NO PROJETO: " + um(c.ori) + " · " + ft(c.ori) + " · FEITO EM: " + um(c.loc) + " · " + ft(c.loc) + (jaConta(c) ? " · a peça já está nas quantidades, não somar de novo" : "")
        : "- " + um(c) + (localTxt(c.r) ? " · FEITO EM: " + localTxt(c.r) : "") + " · " + ft(c)); }); };
    L.push("Obra: " + nomeObra(o) + " · " + (o.codigo || ""), "Líder: " + (E.env.lider || "não informado"));
    if(pr) L.push("Peças concluídas de " + pr.de + " a " + pr.ate);
    L.push("Concluído: " + qtdTxt(k));
    L.push("", "Quantidades de peças (na planta / concluídas):");
    Object.keys(k.tipos).sort().forEach(function(t){ L.push("- " + t + ": " + k.tipos[t].projeto + " / " + k.tipos[t].conc); });
    L.push("Extras e ocorrências não alteram o total.");
    L.push("", "Fotos: a lista de fotos acompanha as imagens, uma linha por arquivo. Uma foto em grupo vale para todos os códigos da linha dela.", "Fotos do DEPOIS: " + (k.conc.length - k.semDepois.length) + " de " + k.conc.length + " pontos");
    ls("Peças extras feitas", g.extras); ls("Outros serviços feitos, peça do projeto (ocorrências)", g.feitos); if(g.duvida.length) ls("A CONFERIR: projeto ou extra", g.duvida); ls("Posições canibalizadas (aviso, não é serviço)", g.canib); ls("Outros avisos", g.avisos);
    L.push("", "Pendências: " + (p.tipo === "sem" ? "sem pendências" : p.tipo === "ha" ? (p.txt || "há, mas não descritas") : "não informado"));
    L.push("", "Observações do líder: " + (String(k.s.coment || "").trim() || "não informado"));
    L.push("", "Finalização: " + (k.s.finalizada ? k.s.finalizada.por + ", " + new Date(k.s.finalizada.em).toLocaleString("pt-BR").slice(0, 17).replace(",", "") : "ainda não"));
    return L.join("\n");
  }
  /* ---- 23/12: lista de fotos e pacote para o relatório ----
     Uma linha por foto que entra no relatório: arquivo, lado, data, pontos (a foto em grupo tem vários), ocorrência e legenda.
     Não entram: a trocada pelo líder, a de ocorrência apagada ou fora do relatório e a de ponto não concluído. */
  function virgulas(l){ return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1]; }
  function limpo(x){ return String(x || "").replace(/\s+/g, " ").trim().replace(/[.\s]+$/, ""); }
  function dadosPonto(id){ var p = E.pecas[id] || {}; return { codigo: String(id).replace(/^peca-/, ""), tipo: p.i || null, quantidade: p.q || 1, estrutura: p.e || null, nivel: p.n || null, area: p.a || null }; }
  function legendaPontos(l){
    if(l.length === 1){ var p = l[0]; return [(p.tipo ? p.tipo + " " : "") + p.codigo, p.quantidade > 1 ? p.quantidade + " peças" : "", p.estrutura ? "estrutura " + p.estrutura : "", p.nivel ? "nível " + p.nivel : "", p.area && nomesAreas().length > 1 ? p.area : ""].filter(Boolean).join(", "); }
    var t = {}; l.forEach(function(p){ (t[p.tipo || "Peça"] = t[p.tipo || "Peça"] || []).push(p.codigo); });
    return Object.keys(t).map(function(x){ return x + ": " + virgulas(t[x]); }).join("; ");
  }
  function legendaOc(c, m){   /* c = ocorrência da foto; m = a que guarda a resposta (a mesma, ou a principal do par) */
    /* legenda é curta: o texto inteiro da ocorrência vai no campo "texto" da lista */
    var lugar = function(x){ return limpo(x).replace(/ · aba .*$/, "").replace(/^[A-Z0-9]{1,6} — /, "").replace(/ · /g, ", ").replace("Estr. ", "estrutura ").replace("Estrutura ", "estrutura ").replace("Nível ", "nível "); };
    var n = "OC " + c.x.n, txt = limpo(c.x.txt).replace(/^Tem dano aqui fora do escopo:?\s*/i, "").replace(/[:.\s]+$/, ""), onde = c.x.peca || c.x.pecaRot ? lugar(ondeTxt(c)) : ""; if(txt.length > 110) txt = txt.slice(0, 110).replace(/\s+\S*$/, "") + "…";
    if(m.par) return c === m.ori ? "Peça no projeto (" + n + ")" + (onde ? ": " + onde : "") + ". Feita em outro local, na OC " + m.loc.x.n : "Local real onde foi feita (" + n + ") a peça da OC " + m.ori.x.n + (m.ori.x.peca || m.ori.x.pecaRot ? ": " + lugar(ondeTxt(m.ori)) : "");
    if(m.r.oq === "canib") return "Posição canibalizada (" + n + "): " + (txt || onde);
    if(!ehFeito(m.r)) return "Aviso (" + n + "): " + (txt || onde);
    return (m.r.extra === true ? "Peça extra, fora do projeto" : m.r.extra === "?" ? "A conferir, projeto ou extra" : "Peça do projeto") + " (" + n + ")" + (onde ? ", " + onde : "") + (m.r.oq === "feitoem" ? ", feita em outro local: " + lugar(localTxt(m.r)) : "") + (txt ? ": " + txt : "");
  }
  function listaFotos(k){
    var conc = {}, usados = {}, l = [], leg = admDe(k.s).leg; k.conc.forEach(function(id){ conc[id] = 1; });
    todasFotos().forEach(function(f){
      var x, oc = f.alvo === "oc" || /^oc-/.test(f.peca || "");
      if(oc){
        var c = k.ocs.filter(function(y){ return y.id === f.peca; })[0], m = c && (c.junto || c); if(!m || m.r.destino !== "entra" || !m.revisada) return;
        x = { lado: etapaFoto(f), pontos: [], ocorrencia: { numero: c.x.n, servico: nomeOc(m), tipo: m.r.oq === "canib" ? "canibalizada" : !ehFeito(m.r) ? "aviso" : m.r.extra === true ? "extra" : m.r.extra === "?" ? "a conferir" : "projeto", outroLocal: m.r.oq === "feitoem", papel: m.r.oq !== "feitoem" ? null : c === m.ori ? "peça no projeto" : "local real", texto: limpo(c.x.txt) }, legenda: legendaOc(c, m) };
      } else {
        var ps = (typeof Nucleo.pecasDaFoto === "function" ? Nucleo.pecasDaFoto(f, E.vis.grupos) : [f.peca]).filter(function(id){ return conc[id]; }); if(!ps.length) return;
        x = { lado: f.alvo === "ini" ? "ANTES" : f.alvo === "fim" ? "DEPOIS" : null, pontos: ps.map(dadosPonto), ocorrencia: null }; x.legenda = legendaPontos(x.pontos);
      }
      x.legenda += x.lado ? ". " + x.lado : "";
      if(leg[f.nome]){ x.legendaOriginal = x.legenda; x.legenda = leg[f.nome]; }
      var base = String(f.nome || "FOTO").replace(/\.jpe?g$/i, "").replace(/[\\/:*?"<>|]+/g, "-"), nome = base, i = 2; while(usados[nome.toLowerCase()]) nome = base + "-" + i++; usados[nome.toLowerCase()] = 1;
      l.push({ blob: f.blob, nome: f.nome, dados: Object.assign({ arquivo: nome + ".jpg", quando: f.quando || null }, x) });
    });
    var chaveOrd = function(d){ return (d.ocorrencia ? "2|" + ("000" + d.ocorrencia.numero).slice(-4) : "1|" + (d.pontos[0].tipo || "") + "|" + d.pontos[0].codigo) + "|" + (d.lado === "ANTES" ? 0 : 1) + "|" + d.quando; };
    return l.sort(function(a, b){ var x = chaveOrd(a.dados), y = chaveOrd(b.dados); return x < y ? -1 : x > y ? 1 : 0; });
  }
  function listaCsv(l){
    var q = function(v){ v = String(v == null ? "" : v); if(/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }, j = function(d, c){ return d.pontos.map(function(p){ return p[c] || ""; }).filter(Boolean).join(" | "); };
    return "\ufeff" + [["Arquivo", "Lado", "Data", "Tipo", "Código", "Estrutura", "Nível", "Área", "Ocorrência", "Tipo da ocorrência", "Legenda"]].concat(l.map(function(d){ var o = d.ocorrencia;
      return [d.arquivo, d.lado, d.quando ? dataHora(d.quando) : "", j(d, "tipo"), j(d, "codigo"), j(d, "estrutura"), j(d, "nivel"), j(d, "area"), o ? "OC " + o.numero : "", o ? o.tipo + (o.papel ? ", " + o.papel : "") : "", d.legenda]; })).map(function(r){ return r.map(q).join(";"); }).join("\r\n");
  }
  /* ZIP sem compressão (JPEG já é comprimido); lê uma foto por vez para não encher a memória do tablet */
  var CRC = null;
  function crc32(u){ var i, j, c; if(!CRC){ CRC = new Uint32Array(256); for(i = 0; i < 256; i++){ c = i; for(j = 0; j < 8; j++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; } }
    c = 0xFFFFFFFF; for(i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipar(itens, passo){
    var partes = [], centro_ = [], pos = 0, tam = 0, d = new Date(), hora = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, data = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    return itens.reduce(function(ac, it, i){ return ac.then(function(){ return it.blob.arrayBuffer(); }).then(function(buf){
      var crc = crc32(new Uint8Array(buf)), n = buf.byteLength, nome = new TextEncoder().encode(it.nome);
      var cab_ = function(central){ var v = new DataView(new ArrayBuffer(central ? 46 : 30)), k = central ? 2 : 0; v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true); if(central) v.setUint16(4, 20, true);
        v.setUint16(4 + k, 20, true); v.setUint16(6 + k, 0x800, true); v.setUint16(10 + k, hora, true); v.setUint16(12 + k, data, true); v.setUint32(14 + k, crc, true); v.setUint32(18 + k, n, true); v.setUint32(22 + k, n, true); v.setUint16(26 + k, nome.length, true); if(central) v.setUint32(42, pos, true); return v.buffer; };
      partes.push(cab_(false), nome, it.blob); centro_.push(cab_(true), nome); pos += 30 + nome.length + n; tam += 46 + nome.length; if(passo) passo(i + 1, itens.length);
    }); }, Promise.resolve()).then(function(){
      var f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, itens.length, true); f.setUint16(10, itens.length, true); f.setUint32(12, tam, true); f.setUint32(16, pos, true);
      return new Blob(partes.concat(centro_, [f.buffer]), { type: "application/zip" }); });
  }
  function montarPacote(o, passo){
    var k = contas(o), l = listaFotos(k), d = l.map(function(x){ return x.dados; }), tx = function(s, t){ return new Blob([s], { type: t || "text/plain" }); };
    return zipar([{ nome: "1_texto_para_o_prompt.txt", blob: tx(textoPrompt(o, k)) }, { nome: "2_lista_de_fotos.csv", blob: tx(listaCsv(d)) },
      { nome: "3_lista_de_fotos.json", blob: tx(JSON.stringify({ obra: nomeObra(o), codigo: o.codigo || "", total: d.length, fotos: d }, null, 1)) }].concat(l.map(function(x){ return { nome: "Fotos/" + x.dados.arquivo, blob: x.blob }; })), passo);
  }
  /* sem as fotos neste aparelho, ou com envio posterior à finalização, vale o texto gravado no fechamento: não muda sem ninguém ver */
  function envioNovo(){ return !!(E.final && E.final.criado && E.env && E.env.confirmadoEm && Date.parse(E.env.confirmadoEm) > Date.parse(E.final.criado)); }
  function textoPrompt(o, k){
    if(E.fotos && (!envioNovo() || mexeu(k.s))) return textoPacote(o, k, separar(k));
    return E.textoAdm || (E.final && !(E.herdado && mexeu(k.s)) && E.final.resumo) || "Baixe as fotos para montar o texto.";
  }
  function baixarPacote(o){
    if(E.ocupado) return;
    if(!fotosOk()){ if(semSinal()) return; ocupar(true, ""); buscarFotos().then(function(){ ocupar(false); if(E.obra === o && fotosOk()) baixarPacote(o); }); return; }
    ocupar(true, ""); aviso("Montando o pacote…", "");
    montarPacote(o, function(i, n){ if(i % 20 === 0 || i === n) aviso("Montando o pacote<br>" + i + " de " + n, "", null, i / n); }).then(function(b){
      var a = document.createElement("a"), u = URL.createObjectURL(b); a.href = u; a.download = nomeArq("RELATORIO", o, ".zip"); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 60000);
      aviso("✓ Pacote baixado (" + mb(b.size) + " MB).", "ok"); avisoSome(5000);
    }).catch(function(e){ aviso("<b>Não consegui montar o pacote.</b> " + h(e.message || e), "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); }).then(function(){ ocupar(false); });
  }
  /* 22/12 (Gustavo): ocorrência revisada não é o mesmo que serviço no relatório */
  function contaOcs(k){ var g = separar(k), p = k.ocs.filter(function(c){ return c.par; }).length;
    return { n: k.nRev, serv: g.extras.length + g.duvida.length + g.feitos.length, avisos: g.canib.length + g.avisos.length, fora: g.fora.length, pares: p }; }
  function linhaOcs(k){ if(!k.ocs.length) return ""; var x = contaOcs(k);
    return '<div class="en-conta"><b>' + plural(x.n, "ocorrência revisada", "ocorrências revisadas") + '</b><span>→ ' + plural(x.serv, "serviço", "serviços") + ' · ' + plural(x.avisos, "aviso", "avisos") + ' · ' + x.fora + ' fora do relatório</span>' + (x.pares ? '<small>' + (x.pares === 1 ? "1 par de ocorrências conta como um registro só." : x.pares + " pares de ocorrências contam como um registro cada.") + '</small>' : "") + '</div>'; }
  function jaConta(c){ var r = E.vis.reg && E.vis.reg[c.ori.x.peca]; return !!(c.r.extra === false && r && r.st === "concluido"); }
  function pendTxt(k){ var p = k.s.pend; return p.tipo === "sem" ? "Sem pendências" : p.tipo === "ha" ? (String(p.txt || "").trim() || "Há, mas não descritas") : "Não informado"; }
  function separar(k){
    var l = k.ocs.filter(function(c){ return c.revisada && !c.junto; }), en = l.filter(function(c){ return c.r.destino === "entra"; }), f = function(t){ return en.filter(t); };
    return { extras: f(function(c){ return ehFeito(c.r) && c.r.extra === true; }), duvida: f(function(c){ return ehFeito(c.r) && c.r.extra === "?"; }), feitos: f(function(c){ return ehFeito(c.r) && !c.r.extra; }), canib: f(function(c){ return c.r.oq === "canib"; }),
             avisos: f(function(c){ return c.r.oq === "visto" || c.r.oq === "outro"; }), fora: l.filter(function(c){ return c.r.destino === "fora"; }) };
  }
  function tabelaQtd(k){
    var tem = Object.keys(k.tipos).some(function(t){ return k.tipos[t].projeto > k.tipos[t].conc; });
    return '<table><tr><th>Peça</th><th>Na planta</th><th>Concluídas</th>' + (tem ? "<th>Faltam</th>" : "") + '</tr>' + Object.keys(k.tipos).sort().map(function(t){ var x = k.tipos[t];
      return "<tr><td>" + h(t) + "</td><td>" + x.projeto + "</td><td>" + x.conc + "</td>" + (tem ? "<td>" + (x.projeto > x.conc ? x.projeto - x.conc : "") + "</td>" : "") + "</tr>"; }).join("") + '</table>';
  }
  function listaOc(l, comTipo){ return l.length ? l.map(function(c){ var car = c.r.oq === "feitoem" && localTxt(c.r) && !c.junto;
      return '<div class="en-reg' + (car ? " en-reg-par" : "") + '"><div><b>' + h(nomeOc(c)) + '</b> <span class="en-sub">' + h([c.x.dia ? dia(c.x.dia) : "", comTipo ? (c.junto ? "Mesmo serviço da OC " + c.junto.x.n : destinoTxt(c.r)) : "", car ? "" : c.x.pecaRot || (c.x.peca ? rotPeca(c.x.peca) : "")].filter(Boolean).join(" · ")) + '</span>'
      + (car ? vinculo(c) + (c.par && jaConta(c) ? '<p class="en-sub">A peça já está nas quantidades. Não soma de novo.</p>' : "") + '<details class="en-orig"><summary>' + (c.par ? "Textos originais das ocorrências" : "Texto original da ocorrência") + '</summary>' + (c.par ? [c.ori, c.loc] : [c]).map(function(y){ return '<p>OC ' + h(y.x.n) + ' · ' + h(y.x.txt || "(sem texto)") + '</p>'; }).join("") + '</details>' : '<br>' + h(c.x.txt || "")) + '</div>'
      + (car ? "" : btFotos(c.id, c.fotos.length)) + '</div>'; }).join("") : '<p class="en-sub">Nenhum registro.</p>'; }
  function parte(t, corpo, sub){ return '<section><h3>' + t + '</h3>' + (sub ? '<p class="en-sub">' + sub + '</p>' : "") + corpo + '</section>'; }
  function relatorio(o, k){
    var g = separar(k), pr = periodo(k); E.texto = textoPacote(o, k, g);
    return linhaOcs(k) + parte("Quantidades", tabelaQtd(k) + '<p>' + (E.fotos ? (k.conc.length - k.semDepois.length) + " de " + k.conc.length + " pontos com foto do DEPOIS" : "Fotos não conferidas neste aparelho") + (pr ? '<br>Concluídas de ' + pr.de + ' a ' + pr.ate : "") + '</p>',
        "Projeto e remanejamento juntos. As extras não estão somadas aqui, nem itens do Anexo B que não são peça na planta (calços, chumbadores).")
      + parte("Comentários especiais", '<p>' + (h(String(k.s.coment || "").trim()).replace(/\n/g, "<br>") || "Não informado") + '</p>')
      + parte("Peças extras feitas", listaOc(g.extras), "Fora do projeto.") + parte("Outros serviços feitos", listaOc(g.feitos), "Peça do projeto, no local ou em outro local.")
      + (g.duvida.length ? parte("Projeto ou extra: falta classificar", listaOc(g.duvida)) : "")
      + parte("Posições canibalizadas", listaOc(g.canib), "Aviso: a peça saiu daqui para outro local. Não conta como serviço.") + parte("Outros avisos", listaOc(g.avisos))
      + parte("Pendências", '<p>' + h(pendTxt(k)).replace(/\n/g, "<br>") + '</p>');
  }
  /* dúvida 2 do Codex: sem as fotos neste aparelho, o ADM não classifica nem libera */
  function fotosOk(){ return E.plano ? E.plano.n === 0 : !!E.fotos; }
  function verPlano(o){
    if(!navigator.onLine) return;
    Nucleo.planoDeSincronia(o, { listar: listarPasta, baixarInicio: baixarInicio, identidade: E.ident }).then(function(p){ if(E.obra !== o) return; E.plano = { n: p.novos.length, bytes: p.bytes }; if(E.aba !== "lider") repintar(); }, function(){});
  }
  /* ---- telas do ADM: Retornos 5 e 6 do Codex ---- */
  var ICO = ["M4 4h16v16H4zM8 9h8M8 14h5", "M3 5h18v14H3zM3 17l6-6 4 4 3-3 5 5M15 9h1", "M12 22Q-3 7 12 2Q27 7 12 22ZM12 8v3", "M4 5h16v14H4zM8 12h8", "M4 4h16v13h-9l-6 4V4M8 9h8M8 13h5"];
  function selo(tx, cinza){ return '<span class="en-selo' + (cinza ? " cinza" : "") + '">' + tx + '</span>'; }
  function telaAdm(o, k){
    var s = k.s, g, x, l;
    if(!s.finalizada) return aguardando();
    var A = admDe(s), F = E.final || { finalizada: s.finalizada }, vs = versao(F, A), v0 = vista(o), pd = pedidos(s); if(!v0 || v0 < vs){ E.desde = v0 || vs; gravar("entrega-vista:" + o.id, vs); }
    g = separar(k); x = contaOcs(k); l = E.fotos ? listaFotos(k) : null; E.lista = l;
    var sub = [g.duvida.length ? plural(g.duvida.length, "para classificar", "para classificar") : pd.length ? "Em correção" : "Dados conferidos", l ? plural(l.length, "foto", "fotos") : "Baixar neste aparelho", x.serv + x.avisos ? plural(x.serv, "serviço", "serviços") + (x.avisos ? " · " + plural(x.avisos, "aviso", "avisos") : "") : "Nenhuma", g.fora.length ? plural(g.fora.length, "ocorrência", "ocorrências") : "Nenhuma", s.pend.tipo === "ha" ? "Há pendências" : "Recados e pendências"];
    return '<div class="en-etapas en-cinco"><nav aria-label="Partes da entrega">' + ["Resumo", "Fotos", "Ocorrências", "Fora do relatório", "Observações"].map(function(t, j){
        return '<button type="button" data-sec="' + j + '" class="' + (j === E.sec ? "on" : "") + '"' + (j === E.sec ? ' aria-current="page"' : "") + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICO[j] + '"/></svg><span><b>' + t + '</b><small>' + h(sub[j]) + '</small></span></button>'; }).join("")
      + '</nav><article>' + (envioNovo() ? '<div class="en-falta">Chegou outro envio da planta depois da finalização. ' + (mexeu(s) ? "O texto já usa os dados desse envio." : "O texto continua o que o líder finalizou.") + '</div>' : "")
      + (velho(F, A) ? '<div class="en-falta en-velho en-linha en-entre"><span><b>O relatório pode estar desatualizado</b><br>Algo mudou depois que ele foi marcado como feito.</span><button type="button" class="en-link" data-mudou="1">Ver mudanças</button></div>' : "")
      + (pd.length ? '<div class="en-falta en-linha en-entre"><span><b>Em correção · ' + h(pd.map(function(p){ return p.rot; }).join(", ")) + '</b><br>Copiar e baixar voltam quando a correção terminar.</span><button type="button" class="en-link" id="en-pedidos">Ver pedidos</button></div>' : "")
      + [admResumo, admFotos, admOcs, admFora, admObs][E.sec](k, g, x, l) + '</article></div>';
  }
  function aguardando(){ return '<article class="en-folha"><h2>Aguardando envio do líder</h2><p>A entrega aparece aqui assim que o líder finalizar a obra.</p><div class="en-trilha"><div><i>1</i><b>Líder</b><span>Finaliza e envia a obra</span></div><div><i>2</i><b>Entrega recebida</b><span>A obra aparece como Nova</span></div><div><i>3</i><b>Relatório</b><span>O ADM acessa o material</span></div></div><div class="en-info">Nenhuma ação necessária agora.' + (E.env && E.env.confirmadoEm ? ' Último envio da planta: ' + h(quando(E.env.confirmadoEm)) + '.' : "") + '</div></article>'; }
  function admResumo(k, g, x, l){
    var s = k.s, pr = periodo(k), A = admDe(s), feito = A.feito, d = g.duvida[0], pd = pedidos(s).length, vl = velho(E.final || { finalizada: s.finalizada }, A), ult = A.hist.filter(muda).sort(function(a, b){ return a.em < b.em ? 1 : -1; })[0];
    return '<div class="en-linha en-entre"><h2>' + (d ? "Falta classificar" : pd ? "Em correção" : vl ? "Relatório feito · versão anterior" : feito ? "Relatório feito" : "Pronta para o relatório") + '</h2>' + (d ? '<span class="en-selo ambar">' + plural(g.duvida.length, "restante", "restantes") + '</span>' : pd ? '<span class="en-selo ambar">' + plural(pd, "pedido", "pedidos") + '</span>' : vl ? selo("Versão anterior", true) : selo(feito ? "✓ Concluído" : "✓ Pronta para o prompt")) + '</div>'
      + (d ? classificar(d, g.duvida.length) : "")
      + '<div class="en-meta"><div><span>Envio do líder</span><b>' + h(s.finalizada.por + " · " + quando(s.finalizada.em)) + '</b></div><div><span>Líder da obra</span><b>' + h(E.env.lider || "Não informado") + '</b></div><div><span>Execução</span><b>' + (pr ? pr.de + (pr.de === pr.ate ? "" : " a " + pr.ate) : "Não informado") + '</b></div></div>'
      + (ult || E.dif.length ? '<div class="en-info en-linha en-entre"><span><b>' + (ult && !(E.dif.length && s.finalizada.em >= ult.em) ? "Atualizada · " + h(ult.rot || ult.item) + '</b><br>' + h(ult.para + " · " + ult.por + " · " + quando(ult.em)) : "O líder finalizou de novo</b><br>" + plural(E.dif.length, "mudança", "mudanças") + " · " + h(quando(s.finalizada.em))) + '</span><button type="button" class="en-link" data-mudou="1">Só o que mudou</button></div>' : "")
      + '<div class="en-nums">' + [[k.conc.length, "pontos concluídos"], [k.nPecas, "peças concluídas"], [l ? l.length : "—", l ? "fotos no relatório" : "fotos por baixar"], [x.serv, x.serv === 1 ? "serviço por ocorrência" : "serviços por ocorrência"], [x.avisos, x.avisos === 1 ? "aviso" : "avisos"]].map(function(n){ return '<div><strong>' + n[0] + '</strong><span>' + n[1] + '</span></div>'; }).join("") + '</div>'
      + '<p><b class="en-ok">✓ Conferido pelo líder</b><br><span class="en-sub">' + (E.fotos ? (k.conc.length - k.semDepois.length) + " de " + k.conc.length + " pontos com DEPOIS · " : "") + plural(x.n, "ocorrência revisada", "ocorrências revisadas") + " · " + h(s.pend.tipo === "sem" ? "sem pendências" : s.pend.tipo === "ha" ? "há pendências" : "pendências não informadas") + '</span></p>'
      + '<h3>Quantidades por tipo</h3>' + tabelaQtd(k) + '<p class="en-sub">Um ponto da planta pode reunir várias peças. Projeto e remanejamento juntos. Extras não somam aqui, nem calços e chumbadores que não são peça na planta.</p>'
      + (feito ? '<div class="' + (vl ? "en-info" : "en-tudo") + ' en-linha en-entre"><span>✓ Relatório feito · ' + h(feito.por + " · " + quando(feito.em)) + '</span><button type="button" class="en-link" id="en-reabrir">Desfazer para todos</button></div>' : "")
      + (d || pd || (feito && !vl) ? "" : '<div class="en-pe"><button type="button" class="en-bt sec" id="en-feito">' + (vl ? "Marcar nova versão como feita" : "Marcar relatório como feito") + '</button></div>');
  }
  /* uma por vez; o toque grava e abre a próxima */
  function classificar(d, n){
    return '<div class="en-painel"><div class="en-linha en-entre"><b class="en-rosa">' + h(nomeOc(d) + " · " + ondeTxt(d)) + '</b><span class="en-selo ambar">O líder marcou “Não sei”</span></div><p>' + h(d.x.txt || "") + '</p>'
      + (!E.fotos ? semFotos() : localTxt(d.r) ? vinculo(d) : '<div class="en-evid">' + fotosOc(d) + '<div class="en-onde-m"><div class="en-mapa" data-mapa="oc" data-id="' + h(d.id) + '"></div></div></div>')
      + '<h3>Essa peça é do projeto?</h3><div class="en-oq en-dois2"><button type="button" data-adm-x="0" data-id="' + h(d.id) + '"><b>Do projeto</b><small>mesmo que tenha mudado de lugar</small></button><button type="button" data-adm-x="1" data-id="' + h(d.id) + '"><b>Extra</b><small>fora do projeto</small></button></div><p class="en-sub">' + (n > 1 ? "O toque grava a resposta e abre a próxima." : "O toque grava a resposta. É a última.") + '</p></div>';
  }
  function semFotos(){ return '<div class="en-envio"><h3>Fotos ainda não baixadas neste aparelho</h3><p>Baixe uma vez para ver as fotos aqui e montar o pacote.</p><button type="button" class="en-bt" id="en-buscar">Baixar fotos' + (E.plano && E.plano.bytes ? " (" + mb(E.plano.bytes) + " MB)" : "") + '</button></div>'; }
  /* galeria: uma linha por ponto (e por ocorrência); carrega mais ao rolar, em vez de 78 páginas */
  function linhasFotos(l){
    var m = {}, r = []; l.forEach(function(x){ var d = x.dados, o = d.ocorrencia;
      (o ? [{ id: "oc" + o.numero, tipo: "Ocorrências", cod: "OC " + o.numero, sub: { extra: "Peça extra", projeto: "Peça do projeto", canibalizada: "Canibalizada", aviso: "Aviso", "a conferir": "Falta classificar" }[o.tipo] + (o.outroLocal ? " · outro local" : "") }]
        : d.pontos.map(function(p){ return { id: p.codigo, tipo: p.tipo || "Peça", cod: p.codigo, q: p.quantidade, sub: [p.area && nomesAreas().length > 1 ? "Aba " + p.area : "", p.estrutura ? "Estrutura " + p.estrutura : "", p.nivel ? "Nível " + p.nivel : ""].filter(Boolean).join(" · ") }; }))
      .forEach(function(y){ if(!m[y.id]){ m[y.id] = y; y.f = []; r.push(y); } m[y.id].f.push(x); if(d.pontos.length > 1) y = m[y.id].grupo = d.pontos.length; }); });
    var ord = function(y){ return (y.tipo === "Ocorrências" ? "2" : "1") + y.tipo; };
    return r.map(function(y, i){ return [ord(y), i, y]; }).sort(function(a, b){ return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]; }).map(function(z){ return z[2]; });
  }
  function admFotos(k, g, x, l){
    if(!l) return '<h2>Fotos por peça</h2>' + semFotos();
    var r = E.linhas = linhasFotos(l), tp = r.map(function(y){ return y.tipo; }).filter(function(t, i, a){ return a.indexOf(t) === i; }); if(tp.indexOf(E.tipoF) < 0) E.tipoF = "";
    return '<h2>Fotos por peça</h2><p class="en-sub">' + plural(l.length, "foto", "fotos") + '. A foto em grupo aparece em cada peça que ela mostra. ANTES é opcional.<br>Toque no código ou na foto para ver detalhes e corrigir.</p><div class="en-filtro"><input type="search" id="en-f-busca" aria-label="Buscar por código" placeholder="Buscar código, estrutura ou OC" value="' + h(E.busca) + '"><select id="en-f-tipo" aria-label="Tipo de peça"><option value="">Todos os tipos</option>'
      + tp.map(function(t){ return '<option' + (t === E.tipoF ? " selected" : "") + '>' + h(t) + '</option>'; }).join("") + '</select></div><div id="en-grade"></div>';
  }
  function grade(){
    var cx = $e("en-grade"); if(!cx) return; var q = E.busca.trim().toLowerCase(), de = E.minis.length, ant = "";
    var r = E.linhas.filter(function(y){ return (!E.tipoF || y.tipo === E.tipoF) && (!q || (y.cod + " " + y.tipo + " " + y.sub).toLowerCase().indexOf(q) >= 0); }), v = r.slice(0, E.mostra);
    cx.innerHTML = '<p><b>' + plural(r.length, "registro", "registros") + '</b></p>' + v.map(function(y){ var t = y.tipo !== ant ? '<h3>' + h(y.tipo) + '</h3>' : ""; ant = y.tipo;
      return t + '<div class="en-fl"><div><button type="button" class="en-cod" data-item="' + h(y.cod) + '">' + h(y.cod) + ' ›</button>' + (emCorrecao(y.cod) ? CORR : "") + (y.q > 1 ? '<span>' + y.q + ' peças neste ponto</span>' : "") + (y.sub ? '<span>' + h(y.sub) + '</span>' : "") + (y.grupo ? '<span>Foto em grupo · ' + y.grupo + ' pontos</span>' : "") + '</div><div class="en-minis">' + y.f.map(function(z){ return mini({ blob: z.blob, nome: z.nome, quando: z.dados.quando }, (z.dados.lado || "Foto") + (emCorrecao(z.nome) ? " · em correção" : ""), z.dados.legenda); }).join("") + '</div></div>'; }).join("")
      + (r.length > v.length ? '<button type="button" class="en-bt sec" id="en-mais">Mostrar mais · faltam ' + (r.length - v.length) + '</button>' : r.length ? "" : '<p class="en-sub">Nenhum registro encontrado.</p>');
    ligarMinis(cx, de); ligarItens(cx); var b = $e("en-mais"); if(b) b.onclick = function(){ E.mostra += 20; grade(); };
  }
  function fotosOc(c){ return c.fotos.length ? '<div class="en-minis">' + c.fotos.map(function(f){ return mini(f, etapaFoto(f) || "Foto", "OC " + c.x.n + " · " + (c.x.txt || "")); }).join("") + '</div>' : '<p class="en-sub">' + (E.fotos ? "Sem foto." : "Fotos ainda não baixadas.") + '</p>'; }
  function tipoOc(c){ return c.r.oq === "canib" ? "Canibalizadas" : !ehFeito(c.r) ? "Avisos" : c.r.oq === "feitoem" ? "Outro local" : c.r.extra === true ? "Extras" : c.r.extra === "?" ? "A classificar" : "No projeto"; }
  function admOcs(k, g, x){
    var l = g.extras.concat(g.duvida, g.feitos, g.canib, g.avisos), nomes = ["Extras", "Outro local", "No projeto", "A classificar", "Canibalizadas", "Avisos"].filter(function(n){ return l.some(function(c){ return tipoOc(c) === n; }); });
    if(!l.length) return '<h2>Nenhuma ocorrência no relatório</h2><p class="en-sub">As quantidades e as fotos estão no Resumo e em Fotos.</p>';
    if(nomes.indexOf(E.ocF) < 0) E.ocF = "";
    return '<h2>Ocorrências justificadas</h2><p class="en-sub">' + plural(x.serv, "serviço", "serviços") + (x.avisos ? " · " + plural(x.avisos, "aviso", "avisos") : "") + (x.pares ? ". Um par de ocorrências conta como um serviço só." : "") + '</p><div class="en-filtros">' + [""].concat(nomes).map(function(n){ return '<button type="button" data-ocf="' + n + '" class="' + (E.ocF === n ? "on" : "") + '">' + (n || "Todas") + '</button>'; }).join("") + '</div>'
      + nomes.filter(function(n){ return !E.ocF || n === E.ocF; }).map(function(n){ return l.filter(function(c){ return tipoOc(c) === n; }).map(cartaoOc).join(""); }).join("");
  }
  function cartaoOc(c){ var n = tipoOc(c), lugar = localTxt(c.r) && c.r.oq === "feitoem", nm = nomeOc(c);
    return '<div class="en-just"><h3><button type="button" class="en-cod" data-item="' + h(nm) + '"><span>' + h(nm) + '</span> · ' + { "Extras": "Peça extra", "Outro local": "Feita em outro local" + (c.r.extra === true ? " · peça extra" : c.r.extra === "?" ? " · falta classificar" : ""), "No projeto": "Peça do projeto", "A classificar": "Falta classificar", "Canibalizadas": "Posição canibalizada", "Avisos": c.r.destino === "fora" ? (oqDe(c.r) || [0, "Aviso"])[1] : "Aviso" }[n] + ' ›</button>' + (emCorrecao(nm) ? CORR : "") + '</h3>'
      + (lugar || !(c.x.peca || c.x.pecaRot) ? "" : '<p><b>' + h(ondeTxt(c)) + '</b></p>') + (c.par ? [c.ori, c.loc] : [c]).map(function(y){ return '<p class="en-sub">' + (c.par ? "OC " + h(y.x.n) + " · " : "Líder · ") + h(String(y.x.txt || "").trim() || "sem texto") + '</p>'; }).join("")
      + (lugar ? vinculo(c) + (c.par && jaConta(c) ? '<p class="en-sub">A peça já está nas quantidades. Não soma de novo.</p>' : "") : fotosOc(c)) + '</div>'; }
  function admFora(k, g){ return '<h2>Fora do relatório</h2><div class="en-info"><b>Não vai para o prompt.</b> Estes registros e as fotos deles ficam fora do texto, da lista e do pacote.</div>' + (g.fora.length ? '<details class="en-grp"' + (E.foraAberta ? " open" : "") + ' id="en-fora-l"><summary>' + plural(g.fora.length, "ocorrência deixada", "ocorrências deixadas") + ' de lado</summary>' + g.fora.map(cartaoOc).join("") + '</details>' : '<p>Nenhuma ocorrência ficou de fora.</p>'); }
  function admObs(k){ return '<h2>Observações</h2><h3>Pendências</h3><p>' + h(pendTxt(k)).replace(/\n/g, "<br>") + '</p><h3>Comentários especiais do líder</h3><p>' + (h(String(k.s.coment || "").trim()).replace(/\n/g, "<br>") || "Não informado") + '</p>'; }
  /* ---- Retorno 6: detalhe do item, correção na hora, pedido por código e histórico ---- */
  var CORR = '<span class="en-selo ambar">Em correção</span>';
  function emCorrecao(item){ return pedidos(estado(E.obra)).some(function(p){ return p.item === item; }); }
  /* quem encerra pedido: conta com "corrige": true na lista de acessos do teste (nenhum nome ou e-mail no código) */
  function corrigePorCodigo(){ try{ var u = String((conta() || {}).username || "").toLowerCase(), a = EXTRAS.acessosArquivo || {};
    return !!u && (a.adms || []).concat(a.lideres || []).some(function(p){ return p.corrige === true && String(p.email || "").toLowerCase() === u; }); }catch(e){ return false; } }
  function janela(tit, corpo){
    fecharLocal(); var m = document.createElement("div"), de = E.minis.length; m.id = "en-modal";
    m.innerHTML = '<div role="dialog" aria-modal="true" aria-label="' + h(tit) + '"><div class="en-linha en-entre"><h2>' + h(tit) + '</h2><button type="button" class="en-link" id="en-m-cancelar">Fechar</button></div>' + (typeof corpo === "function" ? corpo() : corpo) + '</div>';
    $e("entrega").appendChild(m); $e("en-m-cancelar").onclick = fecharLocal; m.onclick = function(e){ if(e.target === m) fecharLocal(); };
    ligarMinis(m, de); m.querySelectorAll("[data-ver-par]").forEach(function(x){ x.onclick = function(){ verPar(x.getAttribute("data-ver-par")); }; }); m.querySelectorAll("[data-mapa]").forEach(mapa); return m;
  }
  function evento(x, novo){ return '<div class="en-ev"><div class="en-linha en-entre"><b>' + h(x.rot || x.item) + '</b>' + (novo ? selo("Mudou desde a sua última visita", true) : "") + '</div>' + (x.por ? '<span class="en-sub">' + h(x.por + " · " + quando(x.em)) + '</span>' : "") + (x.de ? '<p>Antes · ' + h(x.de) + '</p>' : "") + '<p><b>Agora · ' + h(x.para) + '</b></p></div>'; }
  function historico(item){ var l = admDe(estado(E.obra)).hist.filter(function(x){ return x.item === item; }); return l.length ? l.map(function(x){ return evento(x); }).join("") : '<p class="en-sub">Sem alterações desde o envio do líder.</p>'; }
  function verMudancas(){
    var s = estado(E.obra), eu = quem(), l = admDe(s).hist.filter(function(x){ return x.tipo !== "rel"; }).sort(function(a, b){ return a.em < b.em ? 1 : -1; });
    janela("Só o que mudou", (E.dif.length ? '<h3>O líder finalizou de novo · ' + h(quando(s.finalizada.em)) + '</h3>' + E.dif.map(function(x){ return evento(x); }).join("") : "") + (l.length ? '<h3>Alterações dos ADMs</h3>' + l.map(function(x){ return evento(x, !!E.desde && x.em > E.desde && x.por !== eu); }).join("") : E.dif.length ? "" : '<p>Nada mudou desde o envio do líder.</p>'));
  }
  /* o que o líder informou + pedido aberto + histórico + "Corrigir este item" recolhido */
  function trilhaItem(item, original, acoes){
    var p = pedidos(estado(E.obra)).filter(function(y){ return y.item === item; })[0];
    return '<div class="en-orig-l"><b>Informado pelo líder</b><p>' + h(original) + '</p></div>' + (p ? '<div class="en-falta"><b>Em correção</b> · ' + h(p.motivo + ": " + p.txt) + '</div>' : "") + historico(item)
      + '<details class="en-grp" id="en-corrigir"><summary>Corrigir este item</summary>' + acoes + (p ? "" : '<button type="button" class="en-link" id="en-pedir">Pedir correção por código</button>') + '</details>';
  }
  function ligarPedido(item, rot, motivos){ var b = $e("en-pedir"); if(b) b.onclick = function(){
    var m = janela("Pedir correção por código", '<p><b>' + h(rot) + '</b></p><p class="en-sub">A obra não volta para o líder. Até a correção terminar, copiar e baixar ficam travados.</p><select id="en-ped-mot" aria-label="Motivo">' + motivos.map(function(x){ return '<option>' + x + '</option>'; }).join("") + '</select><textarea id="en-ped-txt" rows="3" aria-label="O que está errado" placeholder="O que está errado e qual é o certo?"></textarea><button type="button" class="en-bt" id="en-ped-ok">Registrar pedido</button>');
    $e("en-ped-ok").onclick = function(){ var v = limpo($e("en-ped-txt").value), mot = $e("en-ped-mot").value; if(!v){ aviso("Escreva o que está errado.", "erro"); avisoSome(3000); $e("en-ped-txt").focus(); return; }
      gravarAdm(E.obra, function(s, A){ if(A.ped.some(function(p){ return !p.fim && p.item === item; })) throw new Error("Este item já tem um pedido aberto");
        A.ped.push({ id: "p" + Date.parse(A.em), item: item, rot: rot, motivo: mot, txt: v, em: A.em, por: A.por }); A.hist.unshift({ em: A.em, por: A.por, item: item, rot: rot, de: "", para: "Em correção · " + mot + ": " + v, tipo: "pedido" }); }, "Pedido registrado."); }; }; }
  function verPedidos(){
    var l = pedidos(estado(E.obra)), dono = corrigePorCodigo(), eu = quem();
    var m = janela("Pedidos em correção", l.map(function(p){ return '<div class="en-ev" data-ped="' + h(p.id) + '"><b>' + h(p.rot) + '</b><br><span class="en-sub">' + h(p.por + " · " + quando(p.em)) + '</span><p>' + h(p.motivo + ": " + p.txt) + '</p>'
      + (dono ? '<textarea rows="2" aria-label="O que foi corrigido" placeholder="O que foi corrigido?"></textarea><button type="button" class="en-bt" data-fim="1">Marcar como corrigido</button>' : "") + (dono || p.por === eu ? '<button type="button" class="en-link" data-cancela="1">Cancelar pedido</button>' : "") + '</div>'; }).join("") + (dono ? "" : '<p class="en-sub">Só quem corrige por código encerra o pedido.</p>'));
    m.querySelectorAll("[data-ped]").forEach(function(cx){ var id = cx.getAttribute("data-ped"), ta = cx.querySelector("textarea"), fim = function(cancela){ var v = ta && !cancela ? limpo(ta.value) : ""; if(!cancela && !v){ aviso("Escreva o que foi corrigido.", "erro"); avisoSome(3000); ta.focus(); return; }
        gravarAdm(E.obra, function(s, A){ var p = A.ped.filter(function(y){ return y.id === id && !y.fim; })[0]; if(!p) throw new Error("Este pedido já foi encerrado"); p.fim = { em: A.em, por: A.por, txt: v, cancelado: !!cancela };
          A.hist.unshift({ em: A.em, por: A.por, item: p.item, rot: p.rot, de: p.motivo + ": " + p.txt, para: cancela ? "Pedido cancelado" : "Corrigido: " + v, tipo: cancela ? "pedido" : "corrigido" }); }, cancela ? "Pedido cancelado." : "Correção registrada."); };
      if(cx.querySelector("[data-fim]")) cx.querySelector("[data-fim]").onclick = function(){ fim(false); }; if(cx.querySelector("[data-cancela]")) cx.querySelector("[data-cancela]").onclick = function(){ fim(true); }; });
  }
  function semBase(){ if(E.fotos) return false; aviso("Baixe as fotos antes de corrigir.", "erro"); avisoSome(3500); return true; }
  function mudarOc(id, f, msg){
    if(semBase()) return; var o = E.obra, c = contas(o).ocs.filter(function(y){ return y.id === id; })[0], nm = nomeOc(c), n = c.fotos.length + (c.par ? c.par.fotos.length : 0), t = copia(c.r); f(t);
    if(ehFeito(t) && t.destino === "entra" && t.extra === true && !n){ aviso("Peça extra precisa de foto, e esta ocorrência não tem.", "erro"); avisoSome(4500); return; }
    gravarAdm(o, function(s, A){ var r = s.oc[id] = s.oc[id] || {}, antes = copia(r); f(r); if(respCh(r) === respCh(antes)) throw new Error("Outro ADM já fez esta mudança");
      r.confere = A.por; A.mex[id] = nm; A.hist.unshift({ em: A.em, por: A.por, item: nm, de: respTxt(antes), para: respTxt(r), tipo: antes.extra === "?" && antes.destino === "entra" && r.destino === "entra" ? "class" : "muda" }); }, msg);
  }
  function abrirOc(c){
    var r = c.r, nm = nomeOc(c), or = ((E.final && E.final.respostas.oc) || {})[c.id], fora = r.destino === "fora", F = { oq: ehFeito(r) || r.oq === "canib" ? r.oq : "", extra: r.extra, onde: "" };
    var bot = function(a, v, on, tit){ return '<button type="button" data-' + a + '="' + v + '" class="' + (on ? "on" : "") + '"><b>' + tit + '</b></button>'; };
    var form = function(){ if(!fora) return '<div class="en-linha"><button type="button" class="en-bt sec" data-ac="fora">Deixar de fora</button>' + (ehFeito(r) ? (r.extra !== false ? '<button type="button" class="en-bt sec" data-ac="proj">Marcar como projeto</button>' : "") + (r.extra !== true ? '<button type="button" class="en-bt sec" data-ac="extra">Marcar como extra</button>' : "") : "") + '</div>';
      var temLocal = !!localTxt(r); return '<h3>Para incluir, o que aconteceu?</h3><div class="en-oq">' + opcoes(c).filter(function(q){ return q[0] !== "visto"; }).map(function(q){ return bot("fq", q[0], F.oq === q[0], q[0] === "outro" ? "Só um aviso" : q[1]); }).join("") + '</div>'
        + (F.oq === "feitoem" && !temLocal ? '<input id="en-f-onde" class="en-campo" aria-label="Onde foi feito" placeholder="Onde foi feito? Ex.: rua 12, nível 2" value="' + h(F.onde) + '">' : "")
        + (ehFeito(F) ? '<h3>Essa peça é do projeto?</h3><div class="en-oq en-dois2">' + bot("fx", "0", F.extra === false, "Do projeto") + bot("fx", "1", F.extra === true, "Extra") + '</div>' : "") + '<button type="button" class="en-bt" data-ac="entra">Incluir no relatório</button>'; };
    var m = janela(nm + (fora ? " · Fora do relatório" : " · No relatório"), function(){ return '<p class="en-sub">' + h(ondeTxt(c.ori)) + '</p>' + trilhaItem(nm, (c.par ? [c.ori, c.loc] : [c]).map(function(y){ return (c.par ? "OC " + y.x.n + ": " : "") + (String(y.x.txt || "").trim() || "sem texto"); }).join(" / ") + " · " + respTxt(or || r), '<div id="en-f"></div>') + (localTxt(r) ? vinculo(c) : fotosOc(c)); });
    var liga = function(){ var cx = $e("en-f"); cx.innerHTML = form(); var on = $e("en-f-onde"); if(on) on.oninput = function(){ F.onde = on.value; };
      cx.querySelectorAll("[data-fq]").forEach(function(b){ b.onclick = function(){ F.oq = b.getAttribute("data-fq"); liga(); }; }); cx.querySelectorAll("[data-fx]").forEach(function(b){ b.onclick = function(){ F.extra = b.getAttribute("data-fx") === "1"; liga(); }; });
      cx.querySelectorAll("[data-ac]").forEach(function(b){ b.onclick = function(){ var a = b.getAttribute("data-ac");
        if(a === "fora") return mudarOc(c.id, function(x){ x.destino = "fora"; }, "Ocorrência fora do relatório.");
        if(a === "proj" || a === "extra") return mudarOc(c.id, function(x){ x.extra = a === "extra"; }, "Classificação salva.");
        var falta = !F.oq ? "Diga o que aconteceu." : F.oq === "feitoem" && !localTxt(r) && !limpo(F.onde) ? "Escreva onde foi feito." : ehFeito(F) && F.extra !== true && F.extra !== false ? "Diga se é do projeto ou extra." : ""; if(falta){ aviso(falta, "erro"); avisoSome(3000); return; }
        mudarOc(c.id, function(x){ if(x.oq !== F.oq){ delete x.peca; delete x.localTxt; delete x.par; } x.oq = F.oq; x.destino = "entra"; if(ehFeito(F)) x.extra = F.extra; else delete x.extra; if(F.oq === "feitoem" && !localTxt(x)) x.localTxt = limpo(F.onde); }, "Ocorrência incluída no relatório."); }; }); };
    liga(); ligarPedido(nm, nm, ["Local errado", "Foto na peça errada", "Vínculo errado"]);
  }
  function abrirPeca(cod){
    var id = E.pecas["peca-" + cod] ? "peca-" + cod : cod, p = dadosPonto(id), li = (E.lista || []).filter(function(x){ return x.dados.pontos.some(function(y){ return y.codigo === cod; }); });
    janela(cod, function(){ return trilhaItem(cod, legendaPontos([p]) + (p.quantidade > 1 ? "" : ", 1 peça"), '<p class="en-sub">Quantidade, local e foto na peça errada são corrigidos por código.</p>') + '<div class="en-minis">' + li.map(function(x){ return mini({ blob: x.blob, nome: x.nome, quando: x.dados.quando }, x.dados.lado || "Foto", x.dados.legenda); }).join("") + '</div>'; });
    ligarPedido(cod, cod, ["Quantidade errada", "Local errado", "Foto na peça errada"]);
  }
  function abrirFotoAdm(x){
    var d = x.dados, orig = d.legendaOriginal || d.legenda, de = d.ocorrencia ? "OC " + d.ocorrencia.numero : virgulas(d.pontos.slice(0, 3).map(function(p){ return p.codigo; })) + (d.pontos.length > 3 ? " e mais " + (d.pontos.length - 3) : ""), rot = "Foto " + (d.lado ? d.lado + " · " : "· ") + de;
    var m = janela(rot, '<button type="button" class="en-fg" aria-label="Ampliar foto"><img alt=""></button><p>' + h(d.legenda) + (d.quando ? '<br><span class="en-sub">' + h(dataHora(d.quando)) + '</span>' : "") + '</p>'
      + trilhaItem(x.nome, orig, '<label>Legenda da foto<textarea id="en-leg" rows="3">' + h(d.legenda) + '</textarea></label><button type="button" class="en-bt" id="en-leg-ok">Salvar legenda</button>'));
    var b = m.querySelector(".en-fg"); if(x.blob){ var u = URL.createObjectURL(x.blob); b.firstChild.onload = function(){ URL.revokeObjectURL(u); }; b.firstChild.src = u; b.onclick = function(){ var g = URL.createObjectURL(x.blob); $e("foto-grande-img").onload = function(){ URL.revokeObjectURL(g); this.onload = null; }; $e("foto-grande-img").src = g; $e("foto-grande-txt").textContent = d.legenda; $e("foto-grande").hidden = false; }; }
    $e("en-leg-ok").onclick = function(){ if(semBase()) return; var v = String($e("en-leg").value).replace(/\s+/g, " ").trim(); if(!v || v === d.legenda){ aviso(v ? "A legenda não mudou." : "A legenda não pode ficar vazia.", "erro"); avisoSome(3000); return; }
      gravarAdm(E.obra, function(s, A){ var antes = A.leg[x.nome] || orig; if(v === antes) throw new Error("Outro ADM já fez esta mudança"); if(v === orig) delete A.leg[x.nome]; else A.leg[x.nome] = v; A.hist.unshift({ em: A.em, por: A.por, item: x.nome, rot: rot, de: antes, para: v, tipo: "muda" }); }, "Legenda salva."); };
    ligarPedido(x.nome, rot, ["Foto na peça errada", "Local errado"]);
  }
  function ligarItens(raiz){ raiz.querySelectorAll("[data-item]").forEach(function(b){ b.onclick = function(){ var i = b.getAttribute("data-item"), c = contas(E.obra).ocs.filter(function(y){ return nomeOc(y) === i || "OC " + y.x.n === i; })[0]; if(c) abrirOc(c.junto || c); else abrirPeca(i); }; }); }
  function verTexto(o, manual){
    fecharLocal(); var m = document.createElement("div"); m.id = "en-modal";
    m.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Texto para o prompt"><div class="en-linha en-entre"><h2>Texto para o prompt</h2><button type="button" class="en-link" id="en-m-cancelar">Fechar</button></div>' + (manual ? '<p>O navegador não deixou copiar. Selecione o texto e copie.</p>' : "") + '<textarea id="en-texto" readonly rows="14"></textarea>' + (separar(contas(o)).duvida.length ? '<p class="en-falta">Classifique o que falta no Resumo para poder copiar.</p>' : pedidos(estado(o)).length ? '<p class="en-falta">Há item em correção. Copiar volta quando a correção terminar.</p>' : '<button type="button" class="en-bt" id="en-m-copiar">Copiar texto para o prompt</button>') + '</div>';
    $e("entrega").appendChild(m); $e("en-texto").value = textoPrompt(o, contas(o)); $e("en-m-cancelar").onclick = fecharLocal; m.onclick = function(e){ if(e.target === m) fecharLocal(); };
    if($e("en-m-copiar")) $e("en-m-copiar").onclick = function(){ copiarTexto(o); }; if(manual) $e("en-texto").select();
  }
  function copiarTexto(o){ var tx = textoPrompt(o, contas(o)); if(!navigator.clipboard) return verTexto(o, true); navigator.clipboard.writeText(tx).then(function(){ aviso("✓ Texto copiado.", "ok"); avisoSome(3000); }, function(){ verTexto(o, true); }); }
  function repintar(){ var b = $e("entrega-corpo"), y = b.scrollTop; pintar(); b.scrollTop = y; }
  function pintar(){
    var o = E.obra, box = $e("entrega-corpo"); if(!o || !E.env){ return; }
    var k = contas(o); E.minis = []; URLS.forEach(function(u){ URL.revokeObjectURL(u); }); URLS = [];
    if(E.passo == null) E.passo = primeiraAberta(k);
    box.innerHTML = cab(o, k) + (E.aba === "lider" ? telaLider(o, k) : telaAdm(o, k)); box.classList.toggle("en-larga", E.aba === "adm");
    if(E.folga && E.aba === "lider" && E.passo === 1){ var fg = document.createElement("div"); fg.style.height = E.folga + "px"; box.appendChild(fg); }   /* deixa a tela parada quando a próxima ocorrência é mais curta */
    ligar(o, k);
  }
  function ir(passo){ E.folga = 0; E.envio = null; E.passo = passo; E.ponto = false; pintar(); $e("entrega-corpo").scrollTop = 0; }
  function irPara(id){ if(/^oc-/.test(id)){ E.oc = id.replace(/^oc-/, ""); ir(1); } else ir(0); }
  function ligarMinis(raiz, de){
    raiz.querySelectorAll("[data-mini]").forEach(function(m){ var i = +m.getAttribute("data-mini"), x = E.minis[i]; if(i < de || !x || !x.f.blob) return; var u = URL.createObjectURL(x.f.blob); URLS.push(u); m.querySelector("img").src = u;
      var li = E.aba === "adm" && x.f.nome ? (E.lista || []).filter(function(y){ return y.nome === x.f.nome; })[0] : null;
      m.onclick = function(){ if(li) return abrirFotoAdm(li); $e("foto-grande-img").src = u; $e("foto-grande-txt").textContent = x.rot + (x.f.quando ? " · " + dataHora(x.f.quando) : ""); $e("foto-grande").hidden = false; }; });
  }
  function ligar(o, k){
    var box = $e("entrega-corpo"), b, todos = function(q, f){ box.querySelectorAll(q).forEach(f); };
    var mudar = function(f, semPintar){ var s = estado(o); f(s); salvar(o, s); if(!semPintar) repintar(); };
    $e("en-fechar").onclick = fechar;
    $e("en-papel").onchange = function(){ E.aba = $e("en-papel").value; E.passo = null; pintar(); box.scrollTop = 0; };
    $e("en-detalhes").ontoggle = function(){ E.detalhes = $e("en-detalhes").open; };
    todos("[data-mapa]", mapa);
    ligarMinis(box, 0); ligarItens(box); grade();
    todos("[data-mudou]", function(x){ x.onclick = verMudancas; });
    if((b = $e("en-pedidos"))) b.onclick = verPedidos;
    todos("[data-ver-par]", function(x){ x.onclick = function(){ verPar(x.getAttribute("data-ver-par")); }; });
    todos("[data-sec]", function(x){ x.onclick = function(){ E.sec = +x.getAttribute("data-sec"); E.mostra = 20; pintar(); box.scrollTop = 0; }; });
    todos("[data-ocf]", function(x){ x.onclick = function(){ E.ocF = x.getAttribute("data-ocf"); repintar(); }; });
    if((b = $e("en-f-busca"))) b.oninput = function(){ E.busca = this.value; E.mostra = 20; grade(); };
    if((b = $e("en-f-tipo"))) b.onchange = function(){ E.tipoF = this.value; E.mostra = 20; grade(); };
    if((b = $e("en-fora-l"))) b.ontoggle = function(){ E.foraAberta = this.open; };
    box.onscroll = function(){ if($e("en-mais") && box.scrollTop + box.clientHeight > box.scrollHeight - 500){ E.mostra += 20; grade(); } };
    if((b = $e("en-feito"))) b.onclick = function(){ gravarAdm(o, function(s, A){ if(pedidos(s).length || separar(contas(o)).duvida.length) throw new Error("Ainda há item para resolver"); A.feito = { em: A.em, por: A.por }; A.hist.unshift({ em: A.em, por: A.por, item: "Relatório", de: "", para: "Relatório feito", tipo: "rel" }); }, "Relatório marcado como feito."); };
    if((b = $e("en-reabrir"))) b.onclick = function(){ pergunta("Desfazer para todos os ADMs?", "A marca de relatório feito sai para toda a equipe. A entrega continua disponível.", "Desfazer", "Cancelar").then(function(sim){
      if(sim) gravarAdm(o, function(s, A){ A.feito = null; A.hist.unshift({ em: A.em, por: A.por, item: "Relatório", de: "Relatório feito", para: "Marca desfeita", tipo: "rel" }); }, "Relatório voltou para pronto."); }); };
    if((b = $e("en-ver"))) b.onclick = function(){ verTexto(o); };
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
    todos("[data-q]", function(x){ x.onclick = function(){
      var q = x.getAttribute("data-q"), c = contas(o).ocs.filter(function(y){ return y.id === E.oc; })[0];
      var troca = function(){ daOc(function(r){ if(r.oq !== q){ E.areaEsc = null; delete r.extra; delete r.peca; delete r.localTxt; delete r.par; r.oq = q; r.destino = oqDe(r)[3]; } }); if(q === "feitoem" && !localTxt(estado(o).oc[E.oc])) local(); };
      if(c.par && q !== "feitoem") pergunta("Separar as ocorrências?", "Para mudar a resposta, a OC " + c.par.x.n + " deixa de ir junto com a OC " + c.x.n + ". Fotos e textos não mudam.", "Separar e mudar", "Cancelar").then(function(sim){ if(sim) troca(); });
      else troca(); }; });
    todos("[data-x]", function(x){ x.onclick = function(){ daOc(function(r){ var v = x.getAttribute("data-x"); r.extra = v === "?" ? "?" : v === "1"; }); }; });
    todos("[data-adm-x]", function(x){ x.onclick = function(){ var v = x.getAttribute("data-adm-x") === "1"; mudarOc(x.getAttribute("data-id"), function(r){ r.extra = v; }, "Classificação salva."); }; });
    if((b = $e("en-obras"))) b.onclick = function(){ if(E.ocupado) return; fechar(); $e("b-trocar").onclick(); };
    if((b = $e("en-tentar"))) b.onclick = function(){ finalizarObra(o); };
    if((b = $e("en-incluir"))) b.onchange = function(){ var v = this.checked; daOc(function(r){ r.destino = v ? "entra" : "fora"; }); };
    var local = function(){ var c = contas(o).ocs.filter(function(y){ return y.id === E.oc; })[0]; abrirLocal(c, c.r.localTxt ? 2 : c.r.par ? 3 : 0, function(peca, txt, par){ daOc(function(r){ delete r.peca; delete r.localTxt; delete r.par; if(par) r.par = par; else if(peca) r.peca = peca; else r.localTxt = txt; });
      /* a peça de origem está no desenho = é do projeto: já vem marcado, e o líder pode mudar */
      var n = contas(o).ocs.filter(function(y){ return y.id === E.oc; })[0]; if(par && n.r.extra === undefined && E.pecas[n.ori.x.peca]) daOc(function(r){ r.extra = false; }); }); };
    if((b = $e("en-separar"))) b.onclick = function(){
      var c = contas(o).ocs.filter(function(y){ return y.id === E.oc; })[0], a = c.junto;
      pergunta("Separar as duas?", "A OC " + a.x.n + " volta para revisão. A OC " + c.x.n + (c.r.oq ? " volta com a resposta que tinha." : " também volta para revisão.") + " Fotos e textos não mudam.", "Separar as duas", "Cancelar").then(function(sim){
        if(sim) mudar(function(s){ if(s.oc[a.id]) delete s.oc[a.id].par; }); }); };
    if((b = $e("en-ir-par"))) b.onclick = function(){ E.oc = $e("en-ir-par").getAttribute("data-id"); E.ponto = false; repintar(); };
    todos("[data-local]", function(x){ x.onclick = local; });
    if((b = $e("en-avancar"))) b.onclick = function(){
      var l = contas(o).ocs, i = l.map(function(c){ return c.id; }).indexOf(E.oc), c = l[i];
      if(!c.revisada || c.precisaFoto){ aviso(c.precisaFoto ? "Tire a foto da peça para avançar." : !c.r.oq ? "Escolha o que aconteceu." : c.r.oq === "feitoem" && !localTxt(c.r) ? "Indique onde foi feito." : "Diga se a peça é do projeto ou extra.", "erro"); avisoSome(3500); return; }
      var prox = l.slice(i + 1).concat(l.slice(0, i)).filter(function(y){ return !y.revisada || y.precisaFoto; })[0];
      if(!prox){ ir(2); return; }
      /* 22/12 (Gustavo): a tela fica parada nas respostas; quem sobe para reler é o dedo do líder. O 200 garante o texto da próxima à vista. */
      var y0 = Math.max(200, $e("en-oque").getBoundingClientRect().top);
      E.oc = prox.id; E.ponto = false; E.areaEsc = null; E.folga = 0; pintar();
      box.scrollTop += $e("en-oque").getBoundingClientRect().top - y0;
      var resto = Math.ceil($e("en-oque").getBoundingClientRect().top - y0);
      if(resto > 1){ E.folga = resto; repintar(); box.scrollTop += resto; }
    };
    /* textos gravam enquanto digita e NÃO redesenham a tela (redesenhar no meio perdia o toque no botão seguinte) */
    if((b = $e("en-coment"))) b.oninput = function(){ var v = this.value; mudar(function(s){ s.coment = v; }, true); };
    if((b = $e("en-pend-txt"))) b.oninput = function(){ var v = this.value; mudar(function(s){ s.pend.txt = v; }, true); };
    todos("[data-p]", function(x){ x.onclick = function(){ mudar(function(s){ s.pend.tipo = x.getAttribute("data-p"); }); }; });
    var busca = $e("en-busca");
    if(busca) busca.oninput = function(){ var q = busca.value.trim().toLowerCase();
      $e("en-indice").querySelectorAll("li").forEach(function(li){ li.hidden = !!q && li.getAttribute("data-busca").indexOf(q) < 0; }); };
    var trava = function(f){ return function(){ var d = separar(contas(o)).duvida.length, p = pedidos(estado(o)).length;
      if(!d && !p){ if(f === copiarTexto && !E.fotos && E.herdado && mexeu(estado(o))){ aviso("Baixe as fotos antes de copiar: o texto precisa ser montado de novo.", "erro"); avisoSome(4500); return; } return f(o); }
      E.sec = 0; pintar(); box.scrollTop = 0; aviso(d ? "Antes, diga se a peça é do projeto ou extra." : "Há item em correção. Espere a correção terminar.", "erro"); avisoSome(4000); }; };
    if((b = $e("en-pacote"))) b.onclick = trava(baixarPacote);
    if((b = $e("en-copiar"))) b.onclick = trava(copiarTexto);
    $e("en-atualizar").onclick = function(){ abrir(true); };
    $e("en-zerar").onclick = function(){
      pergunta("Zerar as escolhas desta obra?", "Apaga só a revisão, os comentários, as pendências, e a finalização feitas aqui na Entrega. A planta e as fotos continuam.", "Zerar", "Cancelar").then(function(sim){
        if(!sim) return; salvar(o, { desfeita: new Date().toISOString() }); E.aba = papel() === "adm" ? "adm" : "lider"; E.passo = null; E.oc = null; pintar(); box.scrollTop = 0; }); };
    if((b = $e("en-finalizar"))) b.onclick = function(){
      var kk = contas(o);
      if(kk.bloq.length){ irPara(kk.alvo[0]); return; }   /* com impedimento: leva ao primeiro item a corrigir */
      if(!podeAbrir() || OBRA !== o){ aviso("Só quem marca a obra finaliza. No teste, escolha o papel Líder.", "erro"); avisoSome(5000); return; }
      pergunta("Finalizar " + nomeObra(o) + "?", "Sai agora o envio especial de finalização para o ADM" + (faltaEnviar() && novas().length ? ", com " + plural(novas().length, "foto nova", "fotos novas") : "") + ". A obra não volta para você." + (kk.avisos.length ? " " + kk.avisos.join(" ") : ""), "Finalizar", "Cancelar").then(function(sim){
        if(sim) finalizarObra(o); });
    };
    if((b = $e("en-desfazer"))) b.onclick = function(){ E.passo = 3; mudar(function(s){ s.desfeita = s.finalizada.em; delete s.finalizada; delete s.adm; }); };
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
    var o = E.obra; if(!o || !E.ident) return Promise.resolve();
    if(!navigator.onLine){ aviso("Sem sinal. Para buscar as fotos, precisa de sinal.", "erro"); avisoSome(5000); return Promise.resolve(); }
    var deps = { listar: listarPasta, baixarInicio: baixarInicio, identidade: E.ident, cancelado: function(){ return E.obra !== o; },
                 baixarTudo: function(url){ return fetch(url).then(function(r){ if(!r.ok) throw new Error("download " + r.status); return r.text(); }); } };
    if(!quieto) aviso("Procurando fotos nos envios…", "");
    return Nucleo.planoDeSincronia(o, deps).then(function(plano){
      if(E.obra === o) E.plano = { n: plano.novos.length, bytes: plano.bytes };
      if(!plano.novos.length) return { fotos: 0, falhas: [], nada: true };
      return Nucleo.sincronizarFotos(o, plano, deps, function(i, n, item){ aviso("Buscando fotos<br>envio " + (i + 1) + " de " + n + " · " + mb(item.size) + " MB", "", null, i / n); });
    }).then(function(r){
      if(E.obra !== o || r.cancelado) return;
      if(r.falhas && r.falhas.length) throw new Error(r.falhas.length + " envio(s) não baixaram. Toque em Atualizar com sinal melhor.");
      E.plano = { n: 0, bytes: 0 };
      if(quieto && r.nada){ if(E.aba !== "lider") repintar(); return; }
      aviso("✓ Fotos em dia neste aparelho.", "ok"); avisoSome(3000);
      return carregarFotos(o).then(function(){ var ae = document.activeElement; if(!(ae && /TEXTAREA|SELECT/.test(ae.tagName) && $e("entrega").contains(ae))) repintar(); });
    }).catch(function(e){ aviso("<b>Não consegui buscar as fotos.</b> " + h(e.message || e), "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); });
  }
  function abrir(recarregar){
    var o = OBRA; if(!o){ return; }
    if(E.carregando) return;
    if(!recarregar || E.obra !== o){ E.aba = papel() === "adm" ? "adm" : "lider"; }
    E.obra = o; E.carregando = true; E.aberto = null; E.passo = null; E.oc = null; E.ponto = false; E.areaEsc = null; E.envio = null; E.plano = null; E.desde = ""; E.dif = []; fecharLocal();
    $e("entrega").hidden = false; $e("entrega-corpo").innerHTML = '<p class="en-nota">Lendo o último envio confirmado de ' + h(o.nome) + '…</p>';
    buscarPlanta(o).then(function(html){
      if(!html) throw new Error("planta não abriu (precisa de sinal na primeira vez)");
      E.html = html; E.pecas = jsonDaPlanta(html, "PECAS"); E.ident = Nucleo.identidadeDaPlanta(html);
      if((o.familia && o.familia !== "peca") || !E.pecas || !Object.keys(E.pecas).length) return { achou: false, indisponivel: true };   /* sem lista de peças: módulo, rua/nível, remanejamento, 1.0 */
      return Nucleo.ultimoEnvioConfirmado(o, { listar: listarPasta, baixarInicio: baixarInicio, baixarFaixa: baixarFaixa, identidade: E.ident });
    }).then(function(env){
      if(env.indisponivel){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st info"><b>Fechamento ainda não disponível para este tipo de obra.</b><br>A Entrega 0.4 cobre obra tradicional por peça. Rua/nível, remanejamento, módulo e 1.0 vêm depois.</div>'; $e("en-fechar").onclick = fechar; return; }
      if(!env.achou){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st bloq"><b>' + (E.aba === "adm" ? "Aguardando envio do líder" : "Ainda não há envio completo desta obra.") + '</b><br>' + (E.aba === "adm" ? "A entrega aparece aqui assim que o líder finalizar a obra." : "A Entrega lê o que foi enviado. Faça ENVIAR na planta e volte aqui.") + '</div>'; $e("en-fechar").onclick = fechar; return; }
      E.env = env;
      E.final = E.textoAdm = null; E.herdado = false; E.busca = E.tipoF = E.ocF = ""; E.mostra = 20; if(!recarregar) E.sec = 0; return buscarFechamento(o, true).then(function(x){ adotarFechamento(o, x); return x; }, function(){}).then(function(x){ return carregarFotos(o).then(function(){ E.dif = x && E.final ? difLider(x.antes, E.final) : []; }); }).then(function(){ pintar(); $e("entrega-corpo").scrollTop = 0; if(E.fotos && navigator.onLine) buscarFotos(true); else if(papel() === "adm") verPlano(o); });
    }).catch(function(e){
      $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st bloq"><b>Não deu para abrir a Entrega.</b><br>' + h(e.message || e) + '</div>';
      $e("en-fechar").onclick = fechar;
    }).then(function(){ E.carregando = false; });
  }
  /* ADM: obra finalizada pelo líder sobe para "Prontas para o relatório" na lista. Uma consulta à pasta por obra. */
  var LISTA = 0;
  function paraConferir(m){
    var L = $e("lista-obras"), vez = ++LISTA; if(!L || papel() !== "adm" || !navigator.onLine) return;
    (m.obras || []).filter(function(o){ return o.planta && o.envios; }).reduce(function(ac, o){ return ac.then(function(){
      if(vez !== LISTA) return;
      return buscarFechamento(o).then(function(x){
        var f = x.final; if(vez !== LISTA) return; E.finais[o.id] = !!f; if(!f) return;
        var s = estado(o); if(s.desfeita && s.desfeita >= f.finalizada.em) return;
        var orig = [].filter.call(L.querySelectorAll("button.obra"), function(b){ var n = b.querySelector(".obra-nome"); return n && n.textContent === o.nome && !b.hidden; })[0]; if(!orig) return;
        var A = x.adm, st = situacao(o, f, A), roc = (A || f).respostas.oc || {}, duv = Object.keys(roc).filter(function(k){ var r = roc[k]; return !r.juntoCom && ehFeito(r) && r.destino === "entra" && r.extra === "?"; }).length;
        var np = A ? A.ped.filter(function(p){ return !p.fim; }).length : 0;
        var sec = $e("en-conferir"); if(!sec || !L.contains(sec)){ sec = document.createElement("div"); sec.id = "en-conferir"; sec.innerHTML = "<h2>Prontas para o relatório</h2>"; L.insertBefore(sec, L.querySelector("button.obra")); }
        var c = cartaoObra(o.nome, "Envio do líder chegou " + quando(f.finalizada.em) + " · " + f.finalizada.por + (duv ? " · " + duv + " para classificar" : "") + (np ? " · " + np + " em correção" : ""), SIT[st], function(){ E.abrirApos = o.id; orig.click(); }, "en-final " + st), pos = ["nova", "atualizada", "velho", "vista", "feito"], dp = [].filter.call(sec.querySelectorAll(".en-final"), function(y){ return pos.findIndex(function(q){ return y.classList.contains(q); }) > pos.indexOf(st); })[0];
        if(dp){ sec.insertBefore(c, dp); orig.hidden = true; return; }
        sec.appendChild(c); orig.hidden = true;
      }, function(){});
    }); }, Promise.resolve());
  }
  function fechar(){ fecharLocal(); if(E.ocupado){ aviso("Espere terminar de enviar.", "erro"); avisoSome(3000); return; } $e("entrega").hidden = true; }

  /* botão "Entrega" na faixa da obra: aparece quando a faixa aparece (obra aberta, marcando ou consultando) */
  function prender(){
    var f = $e("faixa-obra"), b = $e("b-entrega"); if(!f || !b) return;
    b.onclick = function(){ abrir(false); };
    /* retorno 1 (Codex): ADM vê Entrega em todas as obras (inclusive consulta); líder só na obra dele (modo de marcar);
       outro líder em consulta não vê. Demonstração ("Ver como") nunca. */
    var lista0 = window.mostrarObras; window.mostrarObras = function(m){ var r = lista0.apply(this, arguments); try{ paraConferir(m); }catch(e){} return r; };
    var ver = function(){
      var adm = papel() === "adm", consulta = !!CONSULTA, demo = !!(CONSULTA && CONSULTA.simulacao);
      b.hidden = f.hidden || !OBRA || demo || (consulta && !adm);
      if(f.hidden && !$e("entrega").hidden && !E.ocupado) fechar();
      /* ADM: o botão já diz que a obra foi finalizada (uma consulta à pasta por obra aberta) */
      var o = OBRA; if(!b.hidden) b.textContent = "Entrega" + (adm && E.finais[o.id] === true ? " · finalizada ✓" : "");
      if(adm && !b.hidden && navigator.onLine && E.finais[o.id] === undefined){ E.finais[o.id] = null;
        buscarFinal(o).then(function(x){ E.finais[o.id] = !!x; if(x && OBRA === o) ver(); }, function(){ delete E.finais[o.id]; }); }
    };
    new MutationObserver(function(){ if(E.abrirApos && OBRA && OBRA.id === E.abrirApos && !b.hidden && !f.hidden){ E.abrirApos = null; LISTA++; abrir(false); } }).observe(f, { attributes: true, subtree: true, attributeFilter: ["hidden"] });
    new MutationObserver(ver).observe(f, { attributes: true, attributeFilter: ["hidden"] }); ver();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", prender); else prender();
  window.EntregaTeste = { abrir: abrir, _contas: contas, _lista: listaFotos, _pacote: montarPacote, _texto: textoPrompt, _E: E, _jsonDaPlanta: jsonDaPlanta };
})();
