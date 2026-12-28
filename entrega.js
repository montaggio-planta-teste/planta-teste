/* ENTREGA 0.4 · PROTÓTIPO SÓ NO SITE DE TESTE (Claude, 21/12/2026).
   Desenho: PLANO_0.4_E_1.07.md §8 + protótipo do Codex (design_0.4) + retorno 1.
   Lê do SharePoint o último envio confirmado da obra aberta e as fotos dos envios (as mesmas da "Sincronizar fotos").
   As escolhas da revisão ficam no aparelho (localStorage "online:entrega-teste2:<obra>") até FINALIZAR. Desde 22/12 o
   Finalizar faz o ENVIAR da planta (se falta algo) e grava na Envios da obra o "envio especial de finalização"
   (ENTREGA-FINALIZADA_*.json, formato "entrega-final"), que o ADM lê em outro aparelho.
   23/12: só dois papéis, LÍDER e ADM. O ADM vê a entrega quando o líder finaliza; não há mais
   "liberar". O que o ADM decide (classificar "Não sei", relatório feito) vai para ENTREGA-ADM_*.json (formato "entrega-adm"). Telas: Retornos 5 e 6.
   23/12, Retorno 6: o ADM corrige dentro do item (relatório, projeto/extra, legenda); o resto vira pedido, e só quem corrige por código encerra.
   23/12, Retorno 7: foto junto do local, fotos em grupo, tirar e devolver foto na hora. A correção por código chega em ENTREGA-CORRECAO_*.json
   (formato "entrega-correcao", feito pelo corrigir_entrega.py), cita o pedido e o encerra sozinha; o envio do líder nunca muda.
   23/12, versão 14: HTML da entrega dentro do pacote (modelo aprovado); "Não tenho a foto do DEPOIS"; "Esta peça foi feita?"
   quando a ocorrência nega uma peça marcada como concluída; título da ocorrência começa pelo que foi feito.
   Não existe no app_0.3 nem na produção: o montar_site_teste.py copia este arquivo e liga o botão "Entrega". */
(function(){
  "use strict";
  var E = { obra: null, env: null, vis: null, pecas: null, fotos: null, locais: [], cor: "", html: null, aberto: null, ultEnvio: null, finais: {}, areaEsc: null, folga: 0, envio: null, plano: null, final: null, dif: [], herdado: false, desde: "", sec: 0, busca: "", tipoF: "", mostra: 20, ocF: "", troc: {}, abrirApos: null, ocupado: false, passo: null, oc: null, ponto: false, detalhes: false, minis: [], linhas: [], seq: [], ocsTela: null, tir: {}, corA: [], corRuim: [], volta: [], viu: [], falhou: false, semEspaco: false, toque: null, aba: "lider", carregando: false };

  function $e(id){ return document.getElementById(id); }
  function h(s){ return esc(s); }
  function chave(o){ return "entrega-teste2:" + o.id;   /* 22/12: "O que aconteceu?" muda as respostas; a revisão antiga fica guardada na chave velha */ }
  function estado(o){ var s = ler(chave(o), null) || {}; s.oc = s.oc || {}; s.pend = s.pend || {}; return s; }
  function salvar(o, s){ gravar(chave(o), s); try{ return localStorage.getItem("online:" + chave(o)) === JSON.stringify(s); }catch(e){ return false; } }
  function quando(iso){ return iso ? dataHora(iso) : "—"; }
  function papel(){ try{ return perfil().papel; }catch(e){ return ""; } }
  function quem(){ var c = conta(); return (c && (c.name || c.username)) || "?"; }

  /* var PECAS = {...}; da planta (JSON); lê com contagem de chaves respeitando strings */
  function jsonDaPlanta(html, nome){
    var m = new RegExp("var " + nome + "\\s*=\\s*[\\[{]").exec(html); if(!m) return null;
    var i = m.index + m[0].length - 1, n = 0, str = false, q = "", j;
    for(j = i; j < html.length; j++){
      var c = html[j];
      if(str){ if(c === "\\"){ j++; continue; } if(c === q) str = false; continue; }
      if(c === '"' || c === "'"){ str = true; q = c; continue; }
      if(c === "{" || c === "[") n++; else if(c === "}" || c === "]"){ n--; if(!n) break; }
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

  /* ---------- o que está NESTE aparelho (22/12: "tirei a foto e não atualizou") ----------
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
    E.vis0 = E.vis = E.env; E.locais = []; E.cor = "";
    var info = PLANTA_INFO; if(!podeAbrir() || OBRA !== o || !info || !E.env) return Promise.resolve();
    var x = jsonLS(info.chave), reg = x && typeof x === "object" && "reg" in x ? x.reg : x;
    if(reg && Object.keys(reg).length) E.vis0 = E.vis = Object.assign({}, E.env, { reg: reg, oc: jsonLS(info.chave + ":oc") || {}, grupos: jsonLS(info.chave + ":grupos") || E.env.grupos });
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
  /* envio especial de finalização da obra (22/12): o líder toca UMA vez em Finalizar. Primeiro o que falta da
     planta; só com isso confirmado vai a finalização. Falhou no meio = não finaliza e dá para tocar de novo. */
  var FINAL = /^ENTREGA-FINALIZADA_.*\.json$/i, ADMREC = /^ENTREGA-ADM_.*\.json$/i, CORREC = /^ENTREGA-CORRECAO_.*\.json$/i;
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
        pontosConcluidos: k.conc.length, pecasConcluidas: k.nPecas, comDepois: k.conc.length - k.semFim.length, respostas: s, resumo: textoPacote(o, k, separar(k)) };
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
    var falhou = false;   /* arquivo que existe e não abriu: o que se sabe está incompleto, então nada se copia nem se grava por cima */
    function ler1(x){ return baixarInicio(x.url, x.size || 1000000).then(function(t){ var j = null; try{ j = JSON.parse(t); }catch(e){} if(!j || j.obra !== o.id) return null; j.criado = x.createdDateTime; j.arq = x.name; return j; }, function(){ falhou = true; return null; }); }
    function ordem(l, re){ return l.filter(function(x){ return re.test(x.name); }).sort(function(a, b){ return Date.parse(b.createdDateTime) - Date.parse(a.createdDateTime) || (a.name < b.name ? 1 : -1); }); }
    function achar(l, serve){ return l.reduce(function(ac, x){ return ac.then(function(r){ return r || ler1(x).then(function(j){ return j && serve(j) ? j : null; }); }); }, Promise.resolve(null)); }
    var ehFinal = function(j){ return j.formato === "entrega-final" && j.finalizada; };
    return listarPasta(o.envios).then(function(l){
      return achar(ordem(l, FINAL).slice(0, 8), ehFinal).then(function(f){
        if(!f) return { final: null, adm: null, falhou: falhou };
        var em = f.finalizada.em, regs = ordem(l, ADMREC).slice(0, 20), serve = function(j){ return j.formato === "entrega-adm" && j.em && (j.finalizadaEm === em || (j.base && j.finalizadaEm < em)); };
        /* o registro mais novo diz quais já incorporou (viu); os outros foram gravados ao mesmo tempo e entram decisão por decisão */
        return achar(regs, serve).then(function(n){ if(!n) return null; var viu = n.viu || [];
          return Promise.all(regs.filter(function(x){ return x.name !== n.arq && viu.indexOf(x.name) < 0; }).map(ler1)).then(function(r){
            r = [n].concat(r.filter(function(j){ return j && serve(j); })); var mx = r.reduce(function(m, j){ return j.finalizadaEm > m ? j.finalizadaEm : m; }, ""), b = r.filter(function(j){ return j.finalizadaEm === mx; })[0], v = {};
            r.forEach(function(j){ v[j.arq] = 1; (j.viu || []).forEach(function(q){ v[q] = 1; }); }); b = r.filter(function(j){ return j !== b; }).reduce(mesclar, b); b.viu = Object.keys(v); return b; });
        }).then(function(x){ return lerCorrecoes(o, l, x, ler1); }).then(function(x){
          return (comAntes ? achar(ordem(l, FINAL).slice(0, 8), function(j){ return ehFinal(j) && j.finalizada.em < em; }) : Promise.resolve(null)).then(function(a){ return { final: f, adm: juntar(f, x), antes: a, falhou: falhou }; }); }); });
    });
  }
  /* junta em A as decisões de O que A não tem. Cada decisão (op) tem hora e autor; no mesmo item vale a mais nova.
     Assim a ordem em que os arquivos chegam não muda o resultado, e a decisão de um ADM nunca apaga a de outro. */
  function mesclar(A, O){
    var tem = {}, ult = {}, hora = function(x){ return x.em + "|" + x.por; }, mesma = A.finalizadaEm === O.finalizadaEm, cor = A.cor = A.cor || [], n = 0; A.hist = A.hist || []; A.ped = A.ped || []; A.tir = A.tir || {}; A.leg = A.leg || {}; A.mex = A.mex || {}; A.corNovas = A.corNovas || [];
    A.hist.forEach(function(x){ if(!x.op) return; tem[hora(x) + x.op.k] = 1; if(!(ult[x.op.k] > hora(x))) ult[x.op.k] = hora(x); });
    (O.cor || []).forEach(function(c){ if(!cor.concat(A.corNovas).some(function(y){ return y.id === c.id; })) A.corNovas.push(copia(c)); });
    (O.hist || []).filter(function(x){ return x.op && !tem[hora(x) + x.op.k] && (mesma || !/^(oc:|feito)/.test(x.op.k)); }).sort(function(a, b){ return hora(a) < hora(b) ? -1 : 1; }).forEach(function(x){
      var k = x.op.k, v = copia(x.op.v === undefined ? null : x.op.v), i = k.indexOf(":"), t = i < 0 ? k : k.slice(0, i), id = k.slice(i + 1), p; n++; A.hist.push(copia(x)); if(ult[k] > hora(x)) return; ult[k] = hora(x);
      if(t === "tir" && !cor.some(function(c){ return c.em > x.em && c.mud.some(function(m){ return m.tipo === "fotoFora" && m.nome === id; }); })){ if(v) A.tir[id] = v; else delete A.tir[id]; }
      if(t === "leg"){ if(v) A.leg[id] = v; else delete A.leg[id]; }
      if(t === "ped" && !A.ped.some(function(y){ return y.id === id; })) A.ped.push(v);
      if(t === "fim" && (p = A.ped.filter(function(y){ return y.id === id; })[0]) && !(p.fim && p.fim.cor)) p.fim = v;
      if(t === "oc"){ A.respostas.oc = A.respostas.oc || {}; A.respostas.oc[id] = v.r; A.mex[id] = v.nm; cor.forEach(function(c){ if(c.em > x.em) c.mud.forEach(function(m){ if(m.tipo === "ocLocal" && (m.oc === id || m.oc === v.r.par)) corrigirLocal(A, m, v.nm); }); }); }
      if(t === "feito") A.feito = v;
      if(x.em > A.em) A.em = x.em; });
    if(n){ A.hist.sort(porHora); A.misto = true; } return A;
  }
  /* correções por código que citam um pedido desta entrega. A foto que veio dentro dela fica só na memória, nunca no registro. */
  var NOVAS = {};
  function guardarNova(m){ if(!m.dados) return; if(!NOVAS[m.nome]) try{ var b = atob(String(m.dados).replace(/^data:[^,]*,/, "")), u = new Uint8Array(b.length), i; for(i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); NOVAS[m.nome] = new Blob([u], { type: "image/jpeg" }); }catch(e){} delete m.dados; }
  function lerCorrecoes(o, l, A, ler1){
    if(!A || !(A.ped || []).length) return A; var tem = {}; (A.cor || []).forEach(function(c){ tem[c.arq] = c.mud.every(function(m){ return m.tipo !== "fotoNova" || NOVAS[m.nome]; }) ? 1 : 2; });
    return Promise.all(l.filter(function(x){ return CORREC.test(x.name) && tem[x.name] !== 1; }).map(function(x){ return ler1(x).then(function(j){
      if(!j || j.formato !== "entrega-correcao" || !Array.isArray(j.mudancas)) return; j.mudancas.forEach(guardarNova); if(tem[x.name]) return;
      return { id: x.name, arq: x.name, pedido: j.pedido, em: new Date(x.createdDateTime).toISOString(), por: String(j.por || "Correção por código"), txt: String(j.txt || ""), mud: j.mudancas }; }); }))
      .then(function(n){ A.corNovas = (A.corNovas || []).filter(function(c){ return !n.some(function(y){ return y && y.id === c.id; }); }).concat(n.filter(Boolean)); return A; });
  }
  function buscarFinal(o){ return buscarFechamento(o).then(function(x){ return x.final; }); }
  var copia = function(x){ return JSON.parse(JSON.stringify(x)); };
  function respCh(r){ r = r || {}; return JSON.stringify(["oq", "destino", "extra", "peca", "localTxt", "par", "juntoCom", "pecaFeita", "mot", "motTxt", "qt", "qx", "s2", "vg"].map(function(c){ return r[c] === undefined ? null : r[c]; })); }
  /* ---------- 28/12, Retorno 8 do Codex: por que não foi feito, quantidade, outro serviço, obrigatórias iguais ----------
     mot = motivos (pode ter mais de um) · qt/qx = quantidade feita e o que é o excedente · s2 = outro serviço na mesma ocorrência · vg = o que "feito" quer dizer.
     Entrega já finalizada em versão anterior não tem nada disto e continua igual. */
  var MOT = [["feito", "Já estava feito", "já estava feita antes da equipe"], ["material", "Faltou material", "faltou material"], ["bloq", "Área bloqueada", "área bloqueada"],
             ["semlugar", "Não existe mais", "a peça não existe mais neste local"], ["cliente", "Cliente pediu para não fazer", "o cliente pediu para não fazer"], ["outro", "Outro motivo", ""]];
  var PECAS2 = ["Coluna", "Diagonal", "Sapata", "Longarina", "Travessa", "Outra"], ACOES = ["Troca", "Ajuste", "Instalação"];
  function motOk(m){ return !!m && (m.mot || []).length > 0 && (m.mot.indexOf("outro") < 0 || !!limpo(m.motTxt)); }
  function jaFeita(m){ return !!m && (m.mot || []).indexOf("feito") >= 0; }
  function motivoTxt(m){ return MOT.filter(function(q){ return m && (m.mot || []).indexOf(q[0]) >= 0; }).map(function(q){ return q[0] === "outro" ? limpo(m.motTxt) || "outro motivo" : q[2]; }).join(" e "); }
  function alternaMot(m, v){ var l = m.mot || [], tem = l.indexOf(v) >= 0; l = tem ? l.filter(function(q){ return q !== v; }) : v === "feito" ? ["feito"] : l.filter(function(q){ return q !== "feito"; }).concat(v);
    m.mot = MOT.map(function(q){ return q[0]; }).filter(function(q){ return l.indexOf(q) >= 0; }); if(l.indexOf("outro") < 0) delete m.motTxt; }
  function limpa8(r){ ["mot", "motTxt", "qt", "qx", "s2", "vg", "lote"].forEach(function(c){ delete r[c]; }); }
  function nomeP(t){ return !t || !t.p ? "" : t.p === "Outra" ? limpo(t.pt) : t.p; }
  function baseQ(x, r){ return r.extra === false ? (E.pecas[x.peca] || {}).q || 1 : 1; }
  function clsTxt(v){ return v === true ? "extra, fora do projeto" : v === false ? "do projeto" : "projeto ou extra: a conferir"; }
  /* "feito", sem peça ligada: não dá para saber o serviço. Só o texto genérico pergunta. */
  function vago(x){ if(x.peca || x.pecaRot || x.obrig) return false; var g = " feito feita feitos feitas ok pronto pronta trocado trocada troquei trocamos trocou fiz fizemos foi ja tudo arrumado arrumada consertado consertada ajustado ajustada servico concluido concluida aqui certo e a o ";
    return String(x.txt || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).every(function(p){ return !p || g.indexOf(" " + p + " ") >= 0; }); }
  /* o que ainda falta responder nesta ocorrência ("" = nada) */
  function falta8(x, r){
    if(r.destino !== "entra") return "";
    if(r.oq === "nao") return motOk(r) ? "" : (r.mot || []).length ? "Escreva qual foi o motivo." : "Diga por que não foi feito.";
    if(r.oq !== "feito") return "";
    if(vago(x) && !(r.vg && r.vg.a && nomeP(r.vg))) return "Diga o que foi feito e em qual peça.";
    if(r.extra === false && r.qt > baseQ(x, r) && r.qx === undefined) return "Diga se a peça a mais é do projeto ou extra.";
    var t = r.s2; if(!t) return ""; if(!nomeP(t)) return "Diga qual foi a outra peça.";
    return t.nao ? (motOk(t) ? "" : "Diga por que a outra peça não foi feita.") : t.x === undefined ? "Diga se a outra peça é do projeto ou extra." : "";
  }
  /* n = fotos da ocorrência. Uma foto pode valer para os dois serviços, se o líder disser que ela mostra as duas peças */
  function s2SemFoto(r, n){ var t = r.oq === "feito" && r.destino === "entra" && r.s2; return !!t && !t.nao && (t.x === true || t.x === "?") && !(t.usa && n) && !(typeof t.nf === "number" && n > t.nf); }
  /* serviços a mais dentro da mesma ocorrência: o excedente da quantidade e a outra peça */
  function mais(c){ var r = c.r, l = [], x = c.x; if(r.oq !== "feito" || r.destino !== "entra") return l;
    if(r.extra === false && r.qt > baseQ(x, r)) l.push({ c: c, cls: r.qx, n: r.qt - baseQ(x, r), t: (r.qt - baseQ(x, r)) + " " + ((pecaOc(c).tipo || nomeP(r.vg) || "peça") + " a mais no mesmo ponto") });
    if(r.s2 && !r.s2.nao && nomeP(r.s2)) l.push({ c: c, cls: r.s2.x, n: 1, t: nomeP(r.s2) + ", outro serviço da mesma ocorrência" }); return l; }
  function qtdC(c){ return c.r.oq === "feito" && c.r.extra !== false && c.r.qt > 1 ? c.r.qt : 1; }
  function complL(r, x){ var l = [], b = r.extra === false ? (x ? baseQ(x, r) : 1) : 0; if(!ehFeito(r)) return l;
    if(r.vg && r.vg.a && nomeP(r.vg)) l.push(["Serviço", r.vg.a + " de " + nomeP(r.vg).toLowerCase()]);
    if(r.qt > 1 && (r.extra !== false || r.qt > b)) l.push(["Quantidade feita", r.qt + (r.extra === false && r.qx !== undefined ? " (" + b + " do projeto e " + (r.qt - b) + " " + (r.qx === false ? "a mais, também do projeto, sem somar na planta" : clsTxt(r.qx)) + ")" : "")]);
    if(r.s2 && nomeP(r.s2)) l.push(["Outro serviço", nomeP(r.s2) + " · " + (r.s2.nao ? "não foi feito: " + motivoTxt(r.s2) : clsTxt(r.s2.x) + (r.s2.x === false ? ", sem somar na planta" : ""))]); return l; }
  function complTxt(r, x){ return complL(r, x).map(function(q){ return q[0].toLowerCase() + ": " + q[1]; }).join(" · "); }
  /* obrigatórias iguais (mesma área, serviço e especificação na lista OBRIG da planta). O total previsto só vem dessa lista. */
  function montarLotes(ocs, s){
    var g = {}, r = []; (E.obrig || []).forEach(function(o){ if(!o || !o.id) return; var nome = String(o.pos || o.area || "Obrigatória").replace(/\s*\d+\s*(de|\/)\s*\d+\s*$/i, "").trim(), ch = [o.area, o.risco, o.prob, o.nivel, nome].join("|"), L = g[ch]; if(!L) r.push(L = g[ch] = { k: o.id, nome: nome, esp: o.prob || "", area: o.area || "", ids: [], cs: [], semFoto: 0, comFoto: 0 }); if(L.ids.indexOf(o.id) < 0) L.ids.push(o.id); });
    var fin = !!s.finalizada; r = r.filter(function(L){
      var tem = {}; L.m = (s.lote || {})[L.k] || null; L.extra = /extra/i.test(L.nome + " " + L.area);
      ocs.forEach(function(c){ var id = c.x.obrig; if(!id || L.ids.indexOf(id) < 0) return; var rep = tem[id]; tem[id] = 1; if(c.fotos.length) L.comFoto++; else L.semFoto++;
        if(L.ids.length < 3 || rep || (fin ? !c.r.lote : c.r.solta || (c.r.oq && !c.r.lote) || NEGA.test(c.x.txt || "") || (E.fotos && !c.fotos.length))) return; c.lote = L; L.cs.push(c); });
      L.reg = Object.keys(tem).length; L.faltam = L.ids.length - L.reg; L.resp = L.cs.length > 0 && L.cs.every(function(c){ return c.r.lote; }); L.ok = (!L.cs.length || L.resp) && (!L.faltam || motOk(L.m));
      return fin ? L.cs.length || L.m : L.cs.length || L.faltam; });
    return r;
  }
  /* pendências que saem das respostas: o que não tem peça ligada na planta */
  function pendAuto(k){ var l = []; if(!k.lotes) return l;
    k.lotes.forEach(function(L){ if(L.faltam && motOk(L.m)) l.push({ t: L.faltam + " de " + L.ids.length + " · " + [L.nome, L.esp].filter(Boolean).join(", "), m: motivoTxt(L.m) }); });
    k.soltas.forEach(function(c){ if(!jaFeita(c.r)) l.push({ t: "OC " + c.x.n + " · " + (limpo(c.x.txt) || "sem texto"), m: motivoTxt(c.r) }); });
    k.ocs.forEach(function(c){ var t = c.r.s2; if(c.r.oq === "feito" && c.r.destino === "entra" && t && t.nao && motOk(t)) l.push({ t: nomeP(t) + " · OC " + c.x.n, m: motivoTxt(t) }); }); return l; }
  function pendLinhas(k){ var l = pendAuto(k).map(function(q){ return q.t + ": " + q.m; }), n = (k.naoRel || []).filter(function(q){ return q.mot; }).map(function(q){ return q.id; });
    if(n.length) l.unshift(qtdIds(n) + " do projeto não " + (somaIds(n) === 1 ? "feita" : "feitas") + ", com o motivo em cada linha"); return l; }
  function motivoPeca(q){ return q.mot || ""; }
  function respTxt(r){ var q = r && oqDe(r); if(r && r.juntoCom) return "Junto com outra ocorrência"; if(!q) return "Não revisada";
    if(r.oq === "nao") return q[1] + " · " + (motivoTxt(r) || "sem motivo") + (r.destino === "fora" ? " · ocorrência fora do relatório" : "");
    return q[1] + " · " + (r.destino === "fora" ? "fora do relatório" : "no relatório" + (ehFeito(r) ? " · " + (r.extra === true ? "peça extra" : r.extra === false ? "peça do projeto" : "falta classificar") : " como aviso")) + (complTxt(r) ? " · " + complTxt(r) : "") + (negada(r) ? " · peça não feita" : ""); }
  function negada(r){ return !!r && (r.oq === "visto" || r.oq === "outro" || r.oq === "nao") && !!r.pecaFeita && r.pecaFeita.ok === false; }
  /* o líder finalizou de novo: o ajuste do ADM continua se o líder não mexeu naquele item; se mexeu, vale o dado novo e fica no histórico.
     Conta pura, igual em todos os aparelhos: nada precisa ser gravado para os ADMs verem a mesma coisa. */
  function juntar(f, A){
    if(!A) return null; A = Object.assign({ hist: [], leg: {}, ped: [], mex: {}, tir: {}, cor: [] }, copia(A)); if(A.finalizadaEm === f.finalizada.em) return corrigir(A);
    var todas = A.corNovas || []; A.corNovas = todas.filter(function(c){ return c.em <= f.finalizada.em; }); corrigir(A); A.corNovas = todas.filter(function(c){ return c.em > f.finalizada.em; });
    var R = copia(f.respostas), b = A.base.oc || {}, v = A.respostas.oc || {}; R.oc = R.oc || {};
    Object.keys(A.mex).forEach(function(id){ var novo = R.oc[id], minha = v[id];
      if(!novo || !minha){ delete A.mex[id]; return; }
      if(respCh(novo) === respCh(b[id]) || respCh(novo) === respCh(minha)){ R.oc[id] = minha; return; }
      A.hist.unshift({ em: f.finalizada.em, por: f.finalizada.por, item: A.mex[id], de: "Ajuste do ADM: " + respTxt(minha), para: "O líder mudou: " + respTxt(novo), tipo: "lider" }); delete A.mex[id]; });
    A.respostas = R; A.finalizadaEm = f.finalizada.em; A.herdado = true; return corrigir(A);
  }
  /* a correção encerra o pedido que ela cita e fica no histórico com o antes e o depois. Pedido cancelado não recebe correção.
     Duas para o mesmo pedido: vale a primeira, em todos os aparelhos (para corrigir de novo, abre-se outro pedido). */
  function corrigir(A){
    (A.corNovas || []).sort(function(a, b){ return a.em + a.id < b.em + b.id ? -1 : 1; }).forEach(function(c){ var p = A.ped.filter(function(x){ return x.id === c.pedido; })[0]; if(!p || (p.fim && (p.fim.cancelado || p.fim.cor)) || A.cor.some(function(x){ return x.id === c.id; })) return;
      var em = new Date(Math.max(Date.parse(c.em), Date.parse(p.em) + 1)).toISOString(); A.cor.push(c); A.corrigido = true;
      c.mud.forEach(function(m){
        if(m.tipo === "fotoFora" && !A.hist.some(function(x){ return x.op && x.op.k === "tir:" + m.nome && x.em > em; })) A.tir[m.nome] = { em: em, por: c.por, cor: c.id };
        if(m.tipo === "ocLocal") corrigirLocal(A, m, p.item); });
      if(!p.fim) p.fim = { em: em, por: c.por, txt: c.txt, cancelado: false }; p.fim.cor = c.id;
      A.hist.unshift({ em: em, por: c.por, item: p.item, rot: p.rot, de: p.motivo + ": " + p.txt, para: "Corrigido: " + c.txt, tipo: "corrigido", cor: c.id, dif: copia(c.mud) });
      if(em > A.em){ A.em = em; } });
    delete A.corNovas; return A;
  }
  /* a resposta do par mora numa ocorrência só. Ao trocar o local, o par se desfaz, e a outra volta à resposta dela ou fica à vista em Fora do relatório */
  function completa(r){ return !!r && !!r.oq && (r.destino === "fora" || (r.destino === "entra" && (!ehFeito(r) || ((r.extra === true || r.extra === false || r.extra === "?") && (r.oq === "feito" || !!(r.peca || r.localTxt || r.par)))))); }
  function deixarFora(r){ r = copia(r || {}); delete r.par; r.oq = r.oq || "outro"; r.destino = "fora"; return r; }
  function corrigirLocal(A, m, item){
    var oc = respostasTela({ oc: A.respostas.oc || {} }).oc, id = Object.keys(oc).filter(function(q){ return oc[q].par === m.oc && oc[q].oq === "feitoem"; })[0] || m.oc, r = oc[id], q = r && r.par; A.respostas.oc = oc;
    if(!r || !ehFeito(r)){ m.posicao = true; return; }   /* aviso e canibalizada continuam o que são: muda só a posição */
    delete r.peca; delete r.localTxt; delete r.par; r.oq = "feitoem"; if(m.peca) r.peca = m.peca; else r.localTxt = String(m.localTxt || ""); if(r.extra === undefined) r.extra = "?"; A.mex[id] = item;
    if(q && !completa(oc[q])){ oc[q] = deixarFora(oc[q]); A.mex[q] = item; }
  }
  /* as correções entram por cima do envio, só na leitura: E.vis0 e E.pecas0 continuam o que o líder mandou.
     Mudança que cita código que não existe na planta não entra (E.corRuim) e trava copiar até vir outra para o mesmo item. */
  function aplicarCor(s){
    var A = admDe(s), cor = s.finalizada ? A.cor : [], ch = cor.map(function(c){ return c.id; }).join("|"), u = E.corUso || [];
    if(u[0] === E.vis0 && u[1] === E.pecas0 && u[2] === ch){ E.vis = u[3]; E.pecas = u[4]; return; }   /* reler o aparelho devolve E.vis ao original */
    E.corA = []; E.corRuim = []; E.vis = E.vis0; E.pecas = E.pecas0; if(!E.vis0 || !E.pecas0){ E.corUso = null; return; }
    if(cor.length){
      var reg = Object.assign({}, E.vis0.reg || {}), P = Object.assign({}, E.pecas0), oc = Object.assign({}, E.vis0.oc || {}), ha = function(id){ return !!(P[id] || oc[id]); }, it = function(c){ return (A.ped.filter(function(p){ return p.id === c.pedido; })[0] || {}).item; };
      cor.forEach(function(c, i){ c.mud.forEach(function(m){
        var ok = m.tipo === "fotoFora" || (m.tipo === "quantidade" ? P[m.peca] && +m.para > 0 : m.tipo === "peca" ? P[m.de] && P[m.para] : m.tipo === "foto" ? [].concat(m.para).length && [].concat(m.para).every(ha) : m.tipo === "fotoNova" ? ha(m.peca) : m.tipo === "ocLocal" ? oc[m.oc] && (m.peca ? P[m.peca] : m.localTxt) : false);
        if(!ok){ if(!cor.slice(i + 1).some(function(d){ return it(d) === it(c); })) E.corRuim.push(c.id); return; } E.corA.push(m);
        if(m.tipo === "quantidade") P[m.peca] = Object.assign({}, P[m.peca], { q: +m.para });
        if(m.tipo === "peca" && reg[m.de]){ if(!reg[m.para] || reg[m.para].st !== "concluido") reg[m.para] = reg[m.de]; delete reg[m.de]; }
        if(m.tipo === "ocLocal" && m.posicao) oc[m.oc] = Object.assign({}, oc[m.oc], m.peca ? { peca: m.peca, pecaRot: null, area: P[m.peca].a || oc[m.oc].area, posicao: true } : { peca: null, pecaRot: String(m.localTxt), posicao: true }); }); });
      E.vis = Object.assign({}, E.vis0, { reg: reg, oc: oc }); E.pecas = P;
    }
    E.corUso = [E.vis0, E.pecas0, ch, E.vis, E.pecas];
  }
  function fotoNova(m){ var oc = /^oc-/.test(m.peca); return { nome: m.nome, blob: NOVAS[m.nome] || null, quando: m.quando || null, peca: m.peca, alvo: oc ? "oc" : m.lado === "ANTES" ? "ini" : "fim", corP: [m.peca], ladoCor: oc ? m.lado : null }; }
  /* de = a partir de qual mudança: a foto que veio numa correção só recebe as seguintes */
  function fotoCorrigida(f, de){
    var unica = function(id, i, a){ return a.indexOf(id) === i; };
    E.corA.slice(de || 0).forEach(function(m){ var ps = pecasF(f), l, oc = f.alvo === "oc" || /^oc-/.test(f.peca || ""), lado;
      if(m.tipo === "foto" && m.nome === f.nome){ l = [].concat(m.para); lado = m.lado || (oc ? etapaFoto(f) : f.alvo === "ini" ? "ANTES" : "DEPOIS");
        if(/^oc-/.test(l[0])) f = Object.assign({}, f, { peca: l[0], alvo: "oc", corP: [l[0]], ladoCor: lado, solta: true });
        else { l = (oc ? [] : ps.filter(function(id){ return [].concat(m.de || []).indexOf(id) < 0; })).concat(l).filter(unica); f = Object.assign({}, f, { peca: l[0], corP: l, alvo: lado === "ANTES" ? "ini" : "fim", ladoCor: null, solta: true }); } }
      if(m.tipo === "peca" && ps.indexOf(m.de) >= 0){ l = ps.map(function(id){ return id === m.de ? m.para : id; }).filter(unica); f = Object.assign({}, f, { peca: f.peca === m.de ? m.para : f.peca, corP: l }); } });
    return f;
  }
  function pecasF(f){ return f.corP || (typeof Nucleo.pecasDaFoto === "function" ? Nucleo.pecasDaFoto(f, E.vis.grupos) : [f.peca]); }
  function admDe(s){ return Object.assign({ hist: [], leg: {}, ped: [], mex: {}, tir: {}, cor: [], feito: null }, s.adm); }
  function pedidos(s){ return admDe(s).ped.filter(function(p){ return !p.fim; }); }
  function mexeu(s){ var A = admDe(s); return Object.keys(A.mex).length + Object.keys(A.tir).length + A.cor.length > 0; }
  function adotarFechamento(o, x){
    var f = x.final, A = x.adm, s = estado(o); E.final = null; E.textoAdm = null; E.herdado = false; E.falhou = !!x.falhou; E.semEspaco = false; E.viu = (A && A.viu) || []; if(!f || (s.desfeita && s.desfeita >= f.finalizada.em)) return; E.final = f;
    if(!s.finalizada || s.finalizada.em < f.finalizada.em){ s = Object.assign({}, respostasTela(f.respostas), { finalizada: f.finalizada }); delete s.adm; E.semEspaco = !salvar(o, s); }
    if(!A || s.finalizada.em !== A.finalizadaEm) return;
    /* o que este aparelho já sabe entra junto: a pasta pode demorar a mostrar o que ele acabou de gravar */
    if(s.adm) A = corrigir(mesclar(A, { hist: s.adm.hist, cor: s.adm.cor, finalizadaEm: s.finalizada.em }));
    E.herdado = !!A.herdado; E.textoAdm = A.herdado || A.corrigido || A.misto ? null : A.texto || null;
    E.semEspaco = !salvar(o, Object.assign({}, respostasTela(A.respostas), { finalizada: f.finalizada, adm: { em: A.em, por: A.por, feito: A.feito || null, hist: A.hist, leg: A.leg, ped: A.ped, mex: A.mex, tir: A.tir, cor: A.cor } }));
  }
  /* decisão do ADM: vale para todos os ADMs, então só fica depois que o SharePoint confirma. Lê o que há lá antes de gravar por cima. */
  function gravarAdm(o, f, feitoTxt){
    if(E.ocupado || semSinal()) return;
    var antes, vi = estado(o).finalizada.em, gravou = false; ocupar(true, ""); aviso("Gravando…", "");
    buscarFechamento(o).then(function(x){ adotarFechamento(o, x);
      if(x.falhou) throw new Error("Não consegui ler tudo do SharePoint. Tente de novo");
      if(!x.final || estado(o).finalizada.em !== vi) throw new Error("O líder finalizou de novo. Confira a entrega atualizada");
      antes = estado(o); var s = estado(o), A = admDe(s);
      /* nunca volta no tempo, mesmo com o relógio de um tablet atrasado: a hora decide qual registro é o mais novo */
      A.em = new Date(Math.max(Date.now(), Date.parse(vi) + 1, A.em ? Date.parse(A.em) + 1 : 0)).toISOString(); A.por = quem(); s.adm = A; f(s, A); gravou = true; if(E.semEspaco || !salvar(o, s)) throw new Error("Este aparelho está sem espaço. Use outro aparelho");
      var k = contas(o), r = respostasArq(k), tx = temTexto(o) ? textoPrompt(o, k) : null; delete r.adm;
      return gravarJson(o, nomeArq("ENTREGA-ADM", o, ".json"), { formato: "entrega-adm", v: 3, titulo: "Conferência do ADM", obra: o.id, codigo: o.codigo || "", nome: nomeObra(o), finalizadaEm: vi, em: A.em, por: A.por, feito: A.feito, hist: A.hist, leg: A.leg, ped: A.ped, mex: A.mex, tir: A.tir, cor: A.cor, viu: E.viu.slice(-60), base: E.final.respostas, respostas: r, texto: tx }).then(function(){ E.textoAdm = tx; E.herdado = false; });
    }).then(function(){ gravar("entrega-vista:" + o.id, versao(E.final, estado(o).adm)); registro("entrega teste: adm gravou " + o.id); fecharLocal(); var ft = typeof feitoTxt === "function" ? feitoTxt() : feitoTxt; aviso("✓ " + ft, "ok"); avisoSome(ft.length > 50 ? 6000 : 3500);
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
    anota("Pontos concluídos", String(a.pontosConcluidos), String(f.pontosConcluidos)); anota("Peças concluídas", String(a.pecasConcluidas), String(f.pecasConcluidas)); anota("Pontos com DEPOIS", String(a.comDepois), String(f.comDepois)); anota("Sem foto do DEPOIS, dito pelo líder", String(Object.keys(A.semFoto || {}).length), String(Object.keys(F.semFoto || {}).length));
    (function(){ var mm = function(R){ return [["pdt", ""], ["lote", "Obrigatórias "]].map(function(q){ return Object.keys(R[q[0]] || {}).filter(function(g){ return motOk(R[q[0]][g]); }).map(function(g){ return q[1] + g.replace(/^peca-/, "") + ": " + motivoTxt(R[q[0]][g]); }).join("; "); }).filter(Boolean).join("; ") || "Sem motivo informado"; }; anota("Motivo das peças não feitas", mm(A), mm(F)); })();
    anota("Pendências", pendTxt({ s: { pend: A.pend || {} } }), pendTxt({ s: { pend: F.pend || {} } })); anota("Comentários especiais", String(A.coment || "").trim() || "Não informado", String(F.coment || "").trim() || "Não informado");
    return l;
  }

  /* ---------- pedaço da planta ao lado do item (22/12) ----------
     Desenho da própria planta (estilo + SVG da aba), sem os programas dela, num quadro separado. Só mostra. */
  /* símbolos da 1.07 (22/12): ANEL vazado = peça no desenho; PINO = local real; seta entre os dois. Tamanho fixo na tela. */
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
  /* número da peça na foto em grupo: tamanho fixo na tela, um não cobre o outro, e um fio leva ao ponto exato */
  function numeros(s, u){
    var l = s._nums, D = 31, i, j, v; if(!l) return; l.forEach(function(q, n){ q.x = q.p.x / u + n * 0.01; q.y = q.p.y / u - 27; });
    for(v = 0; v < 90; v++) for(i = 0; i < l.length; i++) for(j = 0; j < l.length; j++){ var a = l[i], b = l[j], dono = i === j, bx = dono ? b.p.x / u : b.x, by = dono ? b.p.y / u : b.y, dx = a.x - bx, dy = a.y - by, d = Math.hypot(dx, dy) || 0.01, m = dono ? 24 : D;
      if(d < m){ var k = (m - d) / 2 / d; a.x += dx * k; a.y += dy * k; if(!dono){ b.x -= dx * k; b.y -= dy * k; } } }
    l.forEach(function(q){ q.g.setAttribute("transform", "translate(" + q.x * u + " " + q.y * u + ") scale(" + u + ")"); q.f.setAttribute("x1", q.x * u); q.f.setAttribute("y1", q.y * u); q.f.setAttribute("x2", q.p.x); q.f.setAttribute("y2", q.p.y); q.o.setAttribute("cx", q.p.x); q.o.setAttribute("cy", q.p.y); q.o.setAttribute("r", 4 * u); });
  }
  /* letra da rua ou número do módulo impresso no desenho: só o que aparece uma ou duas vezes na aba (o resto é cota ou legenda) */
  function ruas(d, s){ var n = {}, l = [].filter.call(d.querySelectorAll("text.base-texto"), function(e){ return /^([A-Z]|\d{2})$/.test(e.textContent.trim()); });
    l.forEach(function(e){ var x = e.textContent.trim(); n[x] = (n[x] || 0) + 1; }); l = l.filter(function(e){ return n[e.textContent.trim()] < 3; }); if(l.length < 3) return [];
    return l.map(function(e){ return { e: e, t: parseFloat(d.defaultView.getComputedStyle(e).fontSize) || 0, p: centroEl(s, e) }; }).filter(function(r){ return r.p; }); }
  function escalar(s, u){   /* u = unidades da planta por pixel */
    numeros(s, u); (s._ruas || []).forEach(function(r){ r.e.style.fontSize = Math.max(r.t, 16 * u) + "px"; });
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
  function centro(d, s, id){ return centroEl(s, id && d.getElementById(id)); }
  function centroEl(s, e){ if(!e || !e.getBBox) return null;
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
    var tipo = cx.getAttribute("data-mapa"), ids = (cx.getAttribute("data-ids") || "").split("|"), nums = (cx.getAttribute("data-nums") || "").split("|"), id = tipo === "grupo" ? ids[0] : cx.getAttribute("data-id"), deOc = cx.hasAttribute("data-oc"), sec = areaDe(deOc ? "oc" : tipo === "grupo" ? "peca" : tipo, id), oc = tipo === "oc" ? (E.vis.oc || {})[id] : null;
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
      var px, py, r = Math.max(W, H) / 60, el = oc || deOc ? null : d.getElementById(id);
      if(oc){ px = oc.x; py = oc.y; }
      else if(deOc){ px = vb.x + W / 2; py = vb.y + H / 2; }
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
      else if(tipo === "grupo"){
        s._nums = ids.map(function(q, j){ var p1 = deOc ? pontoOc(d, s, (E.vis.oc || {})[q]) : centro(d, s, q); return p1 && { p: p1, n: nums[j], id: q }; }).filter(Boolean);
        s._nums.forEach(function(q){ var ns = "http://www.w3.org/2000/svg", e = d.getElementById(q.id); if(e) e.classList.add("sel"); q.f = d.createElementNS(ns, "line"); q.f.setAttribute("style", "stroke:#0b1a2b;stroke-width:2px;vector-effect:non-scaling-stroke"); q.o = d.createElementNS(ns, "circle"); q.o.setAttribute("style", "fill:#0b1a2b;stroke:none"); s.appendChild(q.f); s.appendChild(q.o); });
        s._nums.forEach(function(q){ q.g = d.createElementNS("http://www.w3.org/2000/svg", "g"); q.g.setAttribute("class", "en-numero"); q.g.setAttribute("data-n", q.n); q.g.innerHTML = '<circle r="13" style="fill:#156f35;stroke:#fff;stroke-width:2.5"/><text style="font:700 14px system-ui,sans-serif;text-anchor:middle;dominant-baseline:central;fill:#fff;stroke:none">' + h(q.n) + '</text>'; s.appendChild(q.g); });
        var xs = s._nums.map(function(q){ return q.p.x; }), ys = s._nums.map(function(q){ return q.p.y; }), mn = Math.min, mx = Math.max; px = (mn.apply(null, xs) + mx.apply(null, xs)) / 2; py = (mn.apply(null, ys) + mx.apply(null, ys)) / 2;
        if(!s._nums.length){ cx.innerHTML = "<p>Sem o ponto na planta.</p>"; return; }
        r = mx(r * 0.8, (mx.apply(null, xs) - mn.apply(null, xs)) / 9, (mx.apply(null, ys) - mn.apply(null, ys)) / 8); }
      else {
        var c = d.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("cx", px); c.setAttribute("cy", py); c.setAttribute("r", r); c.setAttribute("id", "en-alvo");
        c.setAttribute("style", "fill:none;stroke:" + (cx.getAttribute("data-cor") === "ok" ? "#156f35" : "#a65a00") + ";stroke-width:6px;vector-effect:non-scaling-stroke"); s.appendChild(c); }
      cx.setAttribute("data-simbolos", A && B ? "par" : par ? lado || "origem" : oc ? "pino" : tipo === "grupo" ? "grupo" : "peca");
      /* a referência impressa mais próxima entra no quadro quando está perto o bastante para a peça não sumir */
      s._ruas = E.aba === "adm" ? ruas(d, s) : []; var meia = r * 7, rf = s._ruas.map(function(q){ return Math.max(Math.abs(q.p.x - px), Math.abs(q.p.y - py)); }).sort(function(a, b){ return a - b; })[0]; if(rf > meia * 0.9 && rf < meia * 1.6) r = rf * 1.12 / 7;
      cx.setAttribute("data-rua", rf <= r * 7 ? "1" : "");
      base = { x: px, y: py, w: r * 14, h: r * 14, max: Math.max(W, H) * 1.05 / (r * 14), cx: vb.x + W / 2, cy: vb.y + H / 2 }; enq(); cx.setAttribute("data-pronto", "1");
      if(!deOc) return;   /* cartão das iguais: arrasta para andar, toca no número para achar a foto, e a foto acha o número */
      var b0 = { x: base.x, y: base.y }, un = function(){ return base.w * z / Math.min(fr.clientWidth, fr.clientHeight); }, a0 = null;
      cx._foca = function(n){ var q = s._nums.filter(function(v){ return String(v.n) === String(n); })[0]; if(!q && n) return; base.x = q ? q.p.x : b0.x; base.y = q ? q.p.y : b0.y; z = q ? Math.min(1, Math.max(W, H) / 5 / base.w) : 1; acende(q && q.n); enq(); };
      function acende(n){ s._nums.forEach(function(v){ var on = v.n === n; v.g.querySelector("circle").style.fill = on ? "#c2185b" : "#156f35"; if(on) s.appendChild(v.g); }); }
      s.style.cursor = "grab"; d.documentElement.style.touchAction = d.body.style.touchAction = "none"; s.style.touchAction = "none";
      d.addEventListener("pointerdown", function(e){ if(a0) return; a0 = { id: e.pointerId, x: e.clientX, y: e.clientY, bx: base.x, by: base.y, m: false }; e.preventDefault(); });
      d.addEventListener("pointermove", function(e){ if(!a0 || e.pointerId !== a0.id) return; var dx = e.clientX - a0.x, dy = e.clientY - a0.y; if(!a0.m && Math.hypot(dx, dy) < 8) return; a0.m = true; base.x = a0.bx - dx * un(); base.y = a0.by - dy * un(); enq(); });
      d.addEventListener("pointercancel", function(){ a0 = null; }); d.documentElement.addEventListener("mouseleave", function(){ a0 = null; });
      d.addEventListener("pointerup", function(e){ if(!a0 || e.pointerId !== a0.id) return; var a = a0; a0 = null; if(a.m) return; var t = s.createSVGPoint(), q, u = un(); t.x = e.clientX; t.y = e.clientY; t = t.matrixTransform(s.getScreenCTM().inverse());
        q = s._nums.map(function(v){ return { v: v, d: Math.hypot(v.x * u - t.x, v.y * u - t.y) / u }; }).sort(function(m, n){ return m.d - n.d; })[0]; if(q && q.d < 26){ acende(q.v.n); if(cx._toque) cx._toque(q.v.n); } });
    };
    var bs = document.createElement("div"); bs.className = "en-mapa-bt";
    [["−", "Afastar", 1.7], ["+", "Aproximar", 1 / 1.7]].forEach(function(b){ var x = document.createElement("button"); x.type = "button"; x.textContent = b[0]; x.setAttribute("aria-label", b[1]);
      x.onclick = function(){ if(base){ z = Math.max(0.35, Math.min(base.max, z * b[2])); enq(); } }; bs.appendChild(x); });
    if(deOc){ var td = document.createElement("button"); td.type = "button"; td.className = "en-centro"; td.textContent = "Ver todas"; td.onclick = function(){ if(cx._foca) cx._foca(null); }; bs.insertBefore(td, bs.firstChild); }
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
  /* todas = inclui as que o ADM tirou do relatório */
  function todasFotos(todas){
    if(!todas && E.lf) return E.lf; var tem = {}; (E.fotos || []).forEach(function(f){ if(f.nome) tem[f.nome] = 1; });
    var l = (E.fotos || []).concat(E.locais.filter(function(f){ return !f.nome || !tem[f.nome]; })).filter(function(f){ return !f.nome || !E.troc[f.nome]; });
    if(E.corA.length) { l = l.map(function(f){ return fotoCorrigida(f, 0); }); E.corA.forEach(function(m, i){ if(m.tipo === "fotoNova" && !tem[m.nome] && NOVAS[m.nome]) l.push(fotoCorrigida(fotoNova(m), i + 1)); }); }
    return todas ? l : l.filter(function(f){ return !f.nome || !E.tir[f.nome]; });
  }
  function fotosTiradas(){ return E.fotos ? todasFotos(true).filter(function(f){ return f.nome && E.tir[f.nome]; }) : []; }
  function rotTirada(f){ var r = admDe(estado(E.obra)).hist.filter(function(x){ return x.item === f.nome && x.rot; })[0]; if(r) return r.rot; var ps = pecasF(f); return ps.length ? ps.map(function(id){ return String(id).replace(/^peca-/, ""); }).join(", ") : "foto"; }
  function fotosDe(id, alvo){
    if(!E.fotos) return [];
    return todasFotos().filter(function(f){ return (!alvo || f.alvo === alvo) && (f.peca === id || pecasF(f).indexOf(id) >= 0); });
  }

  /* toque na contagem abre a galeria do app (22/12): lider, e ADM conferem a evidencia sem sair da Entrega */
  function btFotos(id, n){ return n ? '<button type="button" class="en-foto" data-foto="' + h(id) + '">Ver ' + n + (n === 1 ? " foto" : " fotos") + '</button>' : '<span class="en-sub">' + (E.fotos ? "sem foto" : "fotos não buscadas") + '</span>'; }
  function avisoFotos(){ return E.fotos ? "" : '<div class="en-envio"><h3>Fotos ainda não baixadas neste aparelho</h3><p>Baixe para conferir as fotos das peças e das ocorrências.</p><button type="button" class="en-bt" id="en-buscar">Buscar fotos dos envios</button></div>'; }

  /* foto que um ADM tirou e que depois virou a única (o líder apagou a outra, ou dois ADMs tiraram uma cada): volta sozinha, a mais recente primeiro.
     A que saiu por correção não volta. */
  function segurarUnicas(s, reg){
    E.volta = []; var n = Object.keys(E.tir).filter(function(x){ return !E.tir[x].cor; }); if(!E.fotos || !n.length) return; var por = {}; E.lf = null; todasFotos(true).forEach(function(f){ if(f.nome) por[f.nome] = f; }); E.tir = Object.assign({}, E.tir); E.lf = todasFotos();
    n.sort(function(a, b){ var x = E.tir[a].em + a, y = E.tir[b].em + b; return x < y ? 1 : -1; }).forEach(function(q){ var f = por[q], id, r, falta; if(!f) return;
      if(f.alvo === "oc" || /^oc-/.test(f.peca || "")){ id = Object.keys(s.oc).filter(function(z){ return s.oc[z].par === f.peca && s.oc[z].oq === "feitoem"; })[0] || f.peca; r = s.oc[id]; falta = !!r && exigeFoto({ r: r }) && !fotosDe(id).length && !(r.par && fotosDe(r.par).length); }
      else falta = f.alvo === "fim" && pecasF(f).some(function(z){ return reg[z] && reg[z].st === "concluido" && !fotosDe(z, "fim").length; });
      if(falta){ delete E.tir[q]; E.volta.push(q); E.lf = null; E.lf = todasFotos(); } });
  }
  /* por que ainda não dá para copiar, baixar ou marcar como feito ("" = dá) */
  function travado(o, k){
    k = k || contas(o); var g = separar(k), c;
    if(E.semEspaco) return "Este aparelho está sem espaço. Use outro aparelho."; if(E.falhou) return "Não consegui ler tudo do SharePoint. Toque em Atualizar.";
    if(g.duvida.length + g.duv2.length) return "Antes, diga se a peça é do projeto ou extra."; if(pedidos(k.s).length) return "Há item em correção. Espere a correção terminar.";
    if(E.corRuim.length) return "Uma correção não pôde ser aplicada. Peça a correção de novo."; if(E.corA.some(function(m){ return m.tipo === "fotoNova" && !NOVAS[m.nome]; })) return "Não consegui ler a foto da correção. Toque em Atualizar.";
    if((c = g.sem[0])) return "A OC " + c.x.n + " ficou sem resposta. Responda em Fora do relatório.";
    if(E.fotos && fotosOk() && (c = k.ocs.filter(function(y){ return y.precisaFoto; })[0])) return nomeOc(c) + " é peça extra e está sem foto."; return "";
  }

  /* ---------- as contas (fatos do envio; regras do §8.3) ---------- */
  var NEGA = /(^|[^a-zà-ú])n[ãa]o([^a-zà-ú]|$)|sem necessidade|j[áa] (estava|est[áa]|tinha)/i;
  function contas(o){
    E.lf = null; var s = estado(o); aplicarCor(s); E.tir = s.finalizada ? admDe(s).tir : {};
    var env = E.vis, reg = env.reg || {}, P = E.pecas || {}; E.troc = {}; trocadas(o).forEach(function(n){ E.troc[n] = 1; }); E.lf = todasFotos();
    /* 23/12: peça marcada na planta que o líder disse, na ocorrência, que NÃO foi feita: sai das concluídas e aparece à parte.
       E peça feita da qual o líder não tem a foto do DEPOIS: não segura mais o Finalizar, mas fica dita. */
    var marc = env.reg || {}, idCor = function(id){ return E.corA.reduce(function(x, m){ return m.tipo === "peca" && m.de === x ? m.para : x; }, id); }, nao = {}, sf = {}, feitaEm = {}, conf = {}, pares = {}, vivas = listaOcs(env), noEnv = {};
    vivas.forEach(function(p){ noEnv[p[0]] = p[1]; }); vivas.forEach(function(p){ var r = s.oc[p[0]] || {}; if(r.oq === "feitoem" && noEnv[r.par]) pares[r.par] = 1; });
    /* a peça que uma ocorrência diz ter sido feita (do projeto) não pode sair como não feita por causa de outra: o líder responde de novo; na entrega finalizada vale o feito */
    vivas.forEach(function(p){ var r = s.oc[p[0]] || {}, q = p[1].peca || (r.par && noEnv[r.par] || {}).peca; if(q && !pares[p[0]] && ehFeito(r) && r.destino === "entra" && r.extra === false) feitaEm[idCor(q)] = p[1].n; });
    vivas.forEach(function(p){ var r = s.oc[p[0]], id; if(pares[p[0]] || !negada(r)) return; id = p[1].posicao ? p[1].peca : r.pecaFeita.peca; if(!id) return; id = idCor(id);   /* junto com outra: vale a resposta da outra. Local corrigido: vale a peça do local novo */
      if(feitaEm[id]) conf[p[0]] = feitaEm[id]; else if(marc[id] && marc[id].st === "concluido") (nao[id] = nao[id] || []).push(p[0]); });
    Object.keys(s.semFoto || {}).forEach(function(id){ sf[idCor(id)] = 1; }); reg = Object.assign({}, reg); Object.keys(nao).forEach(function(id){ delete reg[id]; });
    var conc = Object.keys(reg).filter(function(k){ return reg[k] && reg[k].st === "concluido"; }); segurarUnicas(s, reg);
    var tipos = {};
    Object.keys(P).forEach(function(k){ var t = P[k].i || "?"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 }; tipos[t].projeto += (P[k].q || 1); });
    conc.forEach(function(k){ var t = P[k] ? P[k].i : "Fora da planta"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 };
      tipos[t].conc += (P[k] ? P[k].q || 1 : 1); if(!P[k]) tipos[t].fora++; });
    var semFim = E.fotos ? conc.filter(function(k){ return !fotosDe(k, "fim").length; }) : null, semDepois = semFim && semFim.filter(function(k){ return !sf[k]; });   /* semFim = todas sem DEPOIS; semDepois = as que o líder ainda não resolveu */
    var comAntes = E.fotos ? conc.filter(function(k){ return fotosDe(k, "ini").length; }).length : null;
    var ocs = listaOcs(env).map(function(p){
      var id = p[0], x = p[1], r = s.oc[id] || {}, fotos = fotosDe(id);
      var entra = !!r.oq && r.destino === "entra", feito = ehFeito(r), resp = r.extra === true || r.extra === false || r.extra === "?";
      if(r.oq === "feitoem") resp = resp && !!localTxt(r);
      /* a ocorrência parece negar uma peça marcada como concluída: o líder precisa dizer se ela foi feita (entrega já finalizada não volta a perguntar) */
      var perg = !!x.peca && !!marc[x.peca] && marc[x.peca].st === "concluido" && (r.oq === "visto" || (r.oq === "outro" && NEGA.test(x.txt || "")));
      return { id: id, x: x, r: r, fotos: fotos, perg: perg, revisada: !!r.oq && (r.destino === "fora" || (entra && (!feito || resp))) && (!perg || (!!r.pecaFeita && !conf[id]) || !!s.finalizada) && (!!s.finalizada || (!falta8(x, r) && !(r.oq === "nao" && conf[id]))), conf: conf[id], nega: Object.keys(nao).some(function(q){ return nao[q].indexOf(id) >= 0; }), feita: !!x.peca && conc.indexOf(idCor(x.peca)) >= 0, precisaFoto: entra && feito && (((r.extra === true || r.extra === "?" || r.qx === true || r.qx === "?") && !fotos.length) || s2SemFoto(r, fotos.length)) };
    });
    /* 22/12: duas ocorrências que contam o MESMO serviço. A resposta mora numa só (r.par);
       a outra vai junto e não aparece de novo. ori = peça do desenho; loc = local real (a que tem peça ligada é a origem). */
    ocs.forEach(function(c){ var p = c.r.oq === "feitoem" && c.r.par && !c.junto ? ocs.filter(function(y){ return y.id === c.r.par && y !== c && !y.par; })[0] : null; c.ori = c.ori || c; if(!p) return;
      c.par = p; p.junto = c; if(!c.x.peca && p.x.peca){ c.ori = p; c.loc = c; } else c.loc = p; p.ori = c.ori; p.loc = c.loc;
      p.revisada = true; p.precisaFoto = false; if(p.fotos.length) c.precisaFoto = false; });
    /* 23/12: peça do projeto cuja ocorrência já diz que foi feita (ali ou em outro local) e tem a foto do DEPOIS: a foto existe, não é "sem foto" */
    if(semFim && semFim.length){
      var naOc = {}, comFim = function(c){ return !!c && c.fotos.some(function(f){ return etapaFoto(f) === "DEPOIS"; }); };
      ocs.forEach(function(c){ if(c.junto || c.r.destino !== "entra" || !ehFeito(c.r) || c.r.extra !== false || !c.revisada) return; var q = c.ori.x.peca; if(q && (comFim(c) || comFim(c.par))) naOc[idCor(q)] = 1; });
      semFim = semFim.filter(function(k){ return !naOc[k]; }); semDepois = semDepois.filter(function(k){ return !naOc[k]; });
    }
    /* 28/12: por que cada peça do projeto não foi feita. Quem responde é a ocorrência ligada; sem ocorrência, o motivo é por tipo de peça. */
    var concM = {}, mots = {}, soltas = [], tg = {}, grupos = [], relN = [], lotes = montarLotes(ocs, s); conc.forEach(function(id){ concM[id] = 1; });
    ocs.forEach(function(c){ if(c.r.oq !== "nao" || c.r.destino !== "entra" || c.junto || !motOk(c.r)) return; var q = c.x.peca && idCor(c.x.peca); if(!q || !P[q]) return soltas.push(c); if(!concM[q] && !feitaEm[q]) (mots[q] = mots[q] || []).push(c); });
    var unir = function(l){ var m = { mot: [] }, tx = []; l.forEach(function(c){ if(c.r.oq !== "nao" || c.r.destino !== "entra") return; (c.r.mot || []).forEach(function(v){ if(m.mot.indexOf(v) < 0) m.mot.push(v); }); if(limpo(c.r.motTxt)) tx.push(limpo(c.r.motTxt)); }); m.motTxt = tx.join("; "); if(m.mot.length > 1) m.mot = m.mot.filter(function(v){ return v !== "feito"; }); return m; };
    Object.keys(nao).forEach(function(id){ var l = ocs.filter(function(c){ return nao[id].indexOf(c.id) >= 0; }), m = unir(l); relN.push({ id: id, ocs: l, mot: motivoTxt(m), ja: jaFeita(m), marc: true }); });
    Object.keys(P).forEach(function(id){ if(concM[id] || nao[id] || feitaEm[id]) return; var m, g;
      if(mots[id]){ m = unir(mots[id]); relN.push({ id: id, ocs: mots[id], mot: motivoTxt(m), ja: jaFeita(m) }); return; }
      g = (s.pdtS || {})[id] ? id : P[id].i || "Peça"; if(!tg[g]) grupos.push(tg[g] = { k: g, tit: g === id ? rotPeca(id) : g, ids: [], m: (s.pdt || {})[g] || null }); tg[g].ids.push(id); });
    grupos.sort(function(a, b){ return a.tit < b.tit ? -1 : 1; }).forEach(function(g){ g.ok = motOk(g.m); if(g.ok) g.ids.forEach(function(id){ relN.push({ id: id, ocs: [], mot: motivoTxt(g.m), ja: jaFeita(g.m) }); }); });
    relN.forEach(function(q){ if(q.ja && P[q.id]){ var t = tipos[P[q.id].i || "?"]; t.ja = (t.ja || 0) + (P[q.id].q || 1); } });
    var semMot = grupos.filter(function(g){ return !g.ok; }).reduce(function(l, g){ return l.concat(g.ids); }, []);
    /* bloqueios = só os do PLANO §8.3 (retorno 1 do Codex: pendência vazia NÃO bloqueia; fica "Não informado" à vista).
       Cada bloqueio leva ao primeiro item a corrigir (alvo = id do bloco na tela). */
    var bloq = [], alvo = [];
    if(!E.fotos){ bloq.push("Busque as fotos dos envios para conferir o DEPOIS."); alvo.push("en-b-fotos"); }
    else if(semDepois.length){ bloq.push("Falta o DEPOIS de " + qtdIds(semDepois) + "."); alvo.push("en-b-fotos"); }
    var nRev = ocs.filter(function(c){ return c.revisada; }).length, prox = ocs.filter(function(c){ return !c.revisada; })[0];
    if(nRev < ocs.length){ bloq.push("Revise as ocorrências (" + nRev + " de " + ocs.length + ")."); alvo.push("oc-" + prox.id); }
    var semFoto = ocs.filter(function(c){ return c.precisaFoto; });
    if(semFoto.length){ bloq.push(semFoto.length === 1 ? "Falta a foto da peça extra feita (OC " + semFoto[0].x.n + ")." : "Falta a foto da peça extra feita (" + semFoto.length + " ocorrências)."); alvo.push("oc-" + semFoto[0].id); }
    if(!s.finalizada){
      lotes.forEach(function(L){ if(L.faltam && !motOk(L.m)){ bloq.push("Diga por que " + (L.faltam === 1 ? "falta 1" : "faltam " + L.faltam) + " de " + L.ids.length + ": " + L.nome + "."); alvo.push("lote-" + L.k); } });
      if(semMot.length){ bloq.push("Diga por que " + qtdIds(semMot) + " do projeto não " + (somaIds(semMot) === 1 ? "foi feita." : "foram feitas.")); alvo.push("en-b-pend"); } }
    /* 22/12: "Falta ENVIAR" deixou de bloquear; o Finalizar envia sozinho */
    var avisos = [];
    var ditas = (semFim || []).filter(function(id){ return sf[id]; }); E.nao = nao;   /* ditas = o líder avisou que não tem a foto; as outras não levam o nome dele */
    if(ditas.length) avisos.push(vaoIds(ditas) + " sem foto do DEPOIS.");
    if(s.pend.tipo !== "sem" && s.pend.tipo !== "ha") avisos.push("Pendências da entrega: Não informado.");
    if(s.pend.tipo === "ha" && !String(s.pend.txt || "").trim()) avisos.push("Há pendências, mas nenhuma foi descrita.");
    E.lf = null;
    return { s: s, conc: conc, nPecas: Object.keys(tipos).reduce(function(n, t){ return n + tipos[t].conc; }, 0), tipos: tipos, semDepois: semDepois, semFim: semFim, ditas: ditas, feitaEm: feitaEm, naoFeitas: Object.keys(nao).map(function(id){ return { id: id, ocs: ocs.filter(function(c){ return nao[id].indexOf(c.id) >= 0; }) }; }), lotes: lotes, soltas: soltas, grupos: grupos, semMot: semMot, naoRel: relN.filter(function(q){ return !q.ja; }), jaRel: relN.filter(function(q){ return q.ja; }), comAntes: comAntes, ocs: ocs, nRev: nRev, bloq: bloq, alvo: alvo, avisos: avisos };
  }

  /* ---------- tela: opção A do Codex, por etapas (design_0.4/retorno_2), escolhida em 22/12 ----------
     Líder: Fotos -> Ocorrências -> Comentários especiais -> Finalizar, uma por vez. ADM: cinco abas (Retorno 5). */
  var URLS = [];
  function nomeObra(o){ return o.nome.replace(/^TESTE · /, "").replace(/ · ENTREGA 0\.4.*$/, ""); }
  /* ponto da planta não é peça: um ponto pode ter 2 ou 3 (23/12: 103 pontos, 109 peças) */
  function qtdTxt(k){ return k.nPecas === k.conc.length ? plural(k.nPecas, "peça", "peças") : plural(k.conc.length, "ponto", "pontos") + " · " + plural(k.nPecas, "peça", "peças"); }
  function somaIds(ids){ return ids.reduce(function(n, id){ return n + ((E.pecas[id] || {}).q || 1); }, 0); }
  function qtdIds(ids){ var q = somaIds(ids); return q === ids.length ? plural(q, "peça", "peças") : plural(ids.length, "ponto", "pontos") + " · " + plural(q, "peça", "peças"); }
  function vaoIds(ids){ return qtdIds(ids) + (somaIds(ids) === 1 ? " vai" : " vão"); }
  function rotQ(id){ var q = (E.pecas[id] || {}).q || 1; return rotPeca(id) + (q > 1 ? " · " + q + " peças" : ""); }
  function plural(n, um, varios){ return n + " " + (n === 1 ? um : varios); }
  function cab(o, k){
    var env = E.env, adm = E.aba === "adm", ok = adm && k.s.finalizada, d = ok && !!travado(o, k);
    return '<div class="en-topo"><b>Entrega</b><label>Ver como <select id="en-papel">' + [["lider", "Líder"], ["adm", "ADM"]].map(function(a){
        return '<option value="' + a[0] + '"' + (E.aba === a[0] ? " selected" : "") + '>' + a[1] + '</option>'; }).join("") + '</select></label>' + (adm && papel() === "adm" ? '<button type="button" id="en-obras" class="en-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5.5 4.5 12l6.5 6.5"/></svg><span>Obras</span></button>' : "") + '<button type="button" id="en-fechar">Voltar à planta</button></div>'
      + '<div class="en-tit"><div><span class="en-tag">' + (adm ? h(o.codigo ? o.codigo + " · " : "") + (ok ? "Envio do líder chegou " + h(quando(k.s.finalizada.em)) : "Entrega") : "Validação da entrega") + '</span><h1>' + h(nomeObra(o)) + (adm ? "" : ' <small>· ' + qtdTxt(k) + '</small>') + '</h1></div>'
      + (ok ? '<div class="en-acoes"><button type="button" class="en-bt' + (d ? " espera" : "") + '" id="en-copiar">Copiar texto para o prompt</button><button type="button" class="en-bt sec' + (d ? " espera" : "") + '" id="en-pacote">Baixar HTML e fotos</button><button type="button" class="en-link" id="en-ver">Ver conteúdo</button></div>' : "") + '</div>'
      + '<details class="en-det" id="en-detalhes"' + (E.detalhes ? " open" : "") + '><summary>Detalhes da obra</summary><p>Líder do envio: ' + h(env.lider || "?") + '<br>Último envio confirmado: ' + h(quando(env.confirmadoEm)) + (env.autor ? " · " + h(env.autor) : "")
      + '<br>Planta ' + h(env.versao || "") + (env.arquivo ? '<br>Arquivo: ' + h(env.arquivo) : "") + '</p><p>Protótipo 0.4, só no site de teste. As respostas ficam neste aparelho até você finalizar. Ao finalizar, vão para a pasta Envios da obra de teste. Ninguém é avisado.</p>'
      + '<div class="en-linha"><button type="button" class="en-bt sec" id="en-atualizar">Atualizar</button><button type="button" class="en-bt sec" id="en-zerar">Zerar minhas escolhas (só no teste)</button></div></details>';
  }
  /* ---- etapas ---- */
  function etapas(k){
    var s = k.s, f8 = !!s.finalizada, env = podeAbrir() && faltaEnviar(), f = !!E.fotos && !k.semDepois.length, ocOk = k.nRev === k.ocs.length && !k.ocs.some(function(c){ return c.precisaFoto; }), lF = f8 ? [] : k.lotes.filter(function(L){ return !L.ok; }), nM = f8 ? 0 : k.semMot.length;
    return [
      { t: "Fotos", s: !E.fotos ? "Buscar fotos" : k.semDepois.length ? plural(k.semDepois.length, "foto faltando", "fotos faltando") : (k.semFim.length ? k.semFim.length + " sem foto" : "Conferidas") + (env ? " · falta enviar" : ""), ok: f },
      { t: "Ocorrências", s: k.nRev === k.ocs.length && lF.length ? lF.reduce(function(n, L){ return n + L.faltam; }, 0) + " sem registro" : !k.ocs.length ? "Nenhuma" : k.nRev < k.ocs.length ? k.nRev + " de " + k.ocs.length + " revisadas" : ocOk ? k.nRev + " de " + k.ocs.length + " revisadas" : "Falta foto da extra", ok: ocOk && !lF.length },
      { t: "Comentários especiais", s: nM ? plural(somaIds(k.semMot), "peça sem motivo", "peças sem motivo") : s.pend.tipo === "ha" ? "Há pendências" : s.pend.tipo === "sem" ? "Sem pendências" : String(s.coment || "").trim() ? "Com comentário" : "Recados e pendências", ok: !nM && !!(s.pend.tipo || String(s.coment || "").trim()) },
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
    var falta = k.semDepois, ditas = k.ditas, t = titulo("Validação das fotos", (k.conc.length - k.semFim.length) + " de " + k.conc.length + " pontos com DEPOIS · ANTES é opcional (" + k.comAntes + " com ANTES)");
    if(falta.length){
      var id = falta.indexOf(E.aberto) >= 0 ? E.aberto : falta[0], p = E.pecas[id] || {}, cod = String(id).replace(/^peca-/, ""); E.aberto = id;
      t += '<div class="en-linha en-entre"><h3>' + h(cod + " · " + (p.i || "")) + '</h3>' + (falta.length > 1 ? '<select id="en-falta" aria-label="Peça sem foto">' + falta.map(function(x, i){ var q = E.pecas[x] || {};
          return '<option value="' + h(x) + '"' + (x === id ? " selected" : "") + '>' + (i + 1) + " de " + falta.length + " · " + h(String(x).replace(/^peca-/, "") + " · " + (q.a || q.i || "")) + '</option>'; }).join("") + '</select>' : "") + '</div>'
        + '<p class="en-sub">' + h([p.a ? "Aba " + p.a : "", p.e ? "Estrutura " + p.e : "", p.n ? "Nível " + p.n : ""].filter(Boolean).join(" · ")) + '</p>'
        + cartaoMapa("peca", id, '<h3>Falta a foto do DEPOIS</h3><p class="en-sub">Fotografe a peça no ponto marcado na planta. A data em que ela foi concluída não muda.</p>' + btTirar("peca", id) + (k.s.finalizada ? "" : '<button type="button" class="en-bt sec" data-sem-foto="' + h(id) + '">Não tenho a foto do DEPOIS</button>'), "peca");
    } else t += '<p class="en-ok">✓ ' + (ditas.length ? "Nenhuma foto por resolver." : "Todas as peças concluídas têm DEPOIS.") + '</p>';
    if(ditas.length) t += '<div class="en-info"><b>' + vaoIds(ditas) + ' sem foto do DEPOIS</b><br>No relatório sai: sem foto, o líder não registrou.<ul class="en-lista">' + ditas.map(function(id){ return '<li><span>' + h(rotQ(id)) + '</span>' + (k.s.finalizada ? "" : '<button type="button" class="en-link" data-com-foto="' + h(id) + '">Desfazer</button>') + '</li>'; }).join("") + '</ul></div>';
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
  /* 22/12: primeiro o que aconteceu; o destino vem sugerido e o líder pode mudar */
  var OQ = [["feito", "Foi feito", "trocado ou consertado aqui · entra no relatório", "entra"], ["nao", "Não foi feito", "informar o motivo", "entra"], ["feitoem", "Foi feito em outro local", "indique onde · entra no relatório", "entra"],
            ["visto", "Só vi o dano", "não foi feito · fica de fora", "fora"], ["outro", "Outro recado", "espera, pedido, dúvida · fica de fora", "fora"],
            ["canib", "Posição canibalizada", "tiramos peça daqui · entra só como aviso", "entra"]];
  /* 22/12: canibalizada só em casos específicos; aparece quando o texto da ocorrência fala disso (ou já foi respondida assim) */
  function opcoes(c){ return OQ.filter(function(q){ return q[0] !== "canib" || c.r.oq === "canib" || /canibal/i.test(c.x.txt || ""); }); }
  function ehFeito(r){ return r.oq === "feito" || r.oq === "feitoem"; }
  function oqDe(r){ return OQ.filter(function(q){ return q[0] === r.oq; })[0] || null; }
  function localTxt(r){ return r.oq !== "feitoem" ? "" : r.par ? ((E.vis.oc || {})[r.par] && !E.vis.oc[r.par].apagada ? "Junto com a OC " + E.vis.oc[r.par].n : "") : r.peca ? rotPeca(r.peca) : String(r.localTxt || "").trim(); }
  function tipoTxt(r){ return r.extra === true ? "peça extra, fora do projeto" : r.extra === false ? "peça do projeto" : r.extra === "?" ? "projeto ou extra: ADM confere" : ""; }
  function destinoTxt(r){ var q = oqDe(r); if(!q) return "Não revisada"; if(r.oq === "nao") return q[1] + " · " + motivoTxt(r);
    return q[1] + " · " + (r.destino === "fora" ? "fica de fora (só o ADM vê)" : ehFeito(r) ? ["entra no relatório", tipoTxt(r), complTxt(r)].filter(Boolean).join(" · ") : "entra como aviso") + (negada(r) ? " · peça não feita" : ""); }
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
  function etapaFoto(f){ return f.ladoCor ? f.ladoCor : typeof Nucleo.etapaDaFotoOc === "function" ? Nucleo.etapaDaFotoOc(f) : null; }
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
  function abrirLocal(c, aba, escolher, volta){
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
    var sair = function(){ fecharLocal(); if(volta) volta(); }; $e("en-m-cancelar").onclick = sair;
    m.onclick = function(e){ if(e.target === m) sair(); };
    m.querySelectorAll("[data-aba]").forEach(function(x){ x.onclick = function(){ abrirLocal(c, +x.getAttribute("data-aba"), escolher, volta); }; });
    if(aba === 0){ mapaEscolher(m.querySelector("[data-escolher]"), function(ids, nada, provavel){ if(!provavel){ var o1 = ids.filter(function(q){ return E.vis.oc && E.vis.oc[q]; })[0]; m.querySelector("[data-escolher]")._acende(o1); } mostrar(ids, nada, ids.length === 1 ? "É esta?" : "Qual destas?", provavel); });
      var a = $e("en-area"); if(a) a.onchange = function(){ E.areaEsc = +a.value; abrirLocal(c, 0, escolher, volta); }; }
    else if(aba === 3){
      m.querySelectorAll("[data-par-oc]").forEach(function(y){ y.onclick = function(){ m.querySelectorAll("[data-par-oc]").forEach(function(z){ z.classList.toggle("on", z === y); }); mostrar([y.getAttribute("data-par-oc")], "", ""); }; });
      m.querySelectorAll("[data-fo]").forEach(function(g){ var f = fotosDe(g.getAttribute("data-fo")).slice(-1)[0]; if(!f || !f.blob) return; g.src = URL.createObjectURL(f.blob); g.onload = function(){ URL.revokeObjectURL(g.src); }; }); }
    else if(aba === 1){ var q = $e("en-peca-busca"); q.focus(); q.oninput = function(){ var w = q.value.trim().toLowerCase().split(/\s+/); if(w.join("").length < 2) return mostrar([]);
        var l = Object.keys(E.pecas).filter(function(id){ var n = rotPeca(id).toLowerCase(); return w.every(function(y){ return n.indexOf(y) >= 0; }); });
        mostrar(l.slice(0, 8), "Nenhuma peça com esse texto.", l.length > 8 ? "8 de " + l.length + ". Escreva mais para achar." : "Peças encontradas"); }; }
    else { var x = $e("en-local-txt"); $e("en-local-ok").onclick = function(){ var v = x.value.trim(); if(v) usar(null, v); else mostrar([], "Descreva o local."); }; }
  }
  /* botões de motivo: pode marcar mais de um. alvo diz onde a resposta mora (ver alvoMot) */
  function motivosH(alvo, m, sem){ return '<div class="en-oq en-mots" role="group" aria-label="Motivo">' + MOT.filter(function(q){ return (sem || []).indexOf(q[0]) < 0; }).map(function(q){ var on = !!m && (m.mot || []).indexOf(q[0]) >= 0; return '<button type="button" data-mv="' + q[0] + '" data-al="' + h(alvo) + '" aria-pressed="' + on + '" class="' + (on ? "on" : "") + '"><b>' + q[1] + '</b></button>'; }).join("") + '</div>'
      + (m && (m.mot || []).indexOf("outro") >= 0 ? '<textarea rows="2" maxlength="200" data-mt="' + h(alvo) + '" aria-label="Qual foi o motivo?" placeholder="Qual foi o motivo?">' + h(m.motTxt || "") + '</textarea>' : ""); }
  function alvoMot(s, al){ var q = function(c, g){ s[c] = s[c] || {}; return s[c][g] = s[c][g] || {}; }, r;
    if(al.slice(0, 5) === "lote:") return q("lote", al.slice(5)); if(al.slice(0, 2) === "g:") return q("pdt", al.slice(2)); r = s.oc[E.oc] = s.oc[E.oc] || {}; return al === "s2" ? r.s2 : r; }
  function escolha(at, v, on, tit, sub){ return '<button type="button" data-' + at + '="' + h(v) + '" aria-pressed="' + !!on + '" class="' + (on ? "on" : "") + '"><b>' + h(tit) + '</b>' + (sub ? '<small>' + h(sub) + '</small>' : "") + '</button>'; }
  function tresEsc(at, v){ return '<div class="en-oq en-tres">' + [["0", false, "Do projeto"], ["1", true, "Extra"], ["?", "?", "Não sei"]].map(function(a){ return escolha(at, a[0], v === a[1], a[2]); }).join("") + '</div>'; }
  function qualPeca(at, m){ return '<div class="en-oq en-tres">' + PECAS2.map(function(p){ return escolha(at, p, m && m.p === p, p === "Outra" ? "Outra peça" : p); }).join("") + '</div>' + (m && m.p === "Outra" ? '<input class="en-campo" data-pt="' + at + '" maxlength="60" aria-label="Qual peça?" placeholder="Qual peça?" value="' + h(m.pt || "") + '">' : ""); }
  /* depois do "Foi feito": texto vago, quantidade e outro serviço. Quem não precisa não toca em nada disto. */
  function maisServico(c){
    var r = c.r, x = c.x, t = "", b = baseQ(x, r), n = Math.max(r.qt || b, b), s2 = r.s2, q = pecaOc(c).tipo || nomeP(r.vg), nm = nomeP(s2).toLowerCase(); if(r.oq !== "feito" || r.destino !== "entra" || r.extra === undefined) return "";
    if(vago(x)) t += '<h3>' + (limpo(x.txt) ? '“' + h(limpo(x.txt)) + '” não diz qual foi o serviço. O que fez?' : 'O que foi feito?') + '</h3><div class="en-oq en-tres">' + ACOES.map(function(a){ return escolha("va", a, r.vg && r.vg.a === a, a); }).join("") + '</div>' + (r.vg && r.vg.a ? '<h3>Em qual peça?</h3>' + qualPeca("vp", r.vg) : "");
    if(r.qt !== undefined) t += '<div class="en-qtd"><h3>Quantas foram feitas' + (q ? ' · ' + h(q) : "") + '?</h3><div class="en-linha"><button type="button" class="en-bt sec" data-qt="-1" aria-label="Menos uma"' + (n <= b ? " disabled" : "") + '>−</button><strong>' + n + '</strong><button type="button" class="en-bt" data-qt="1" aria-label="Mais uma">+</button>' + (r.extra === false ? '<span class="en-sub">No projeto: ' + b + '</span>' : "") + '</div></div>'
      + (r.extra === false && n > b ? '<h3>' + (n - b === 1 ? "A peça a mais é…" : "As " + (n - b) + " peças a mais são…") + '</h3>' + tresEsc("qx", r.qx) : "");
    if(s2){ t += '<div class="en-s2"><div class="en-linha en-entre"><h3>Qual foi a outra peça?</h3><button type="button" class="en-link" data-s2="tirar">Tirar</button></div>' + qualPeca("sp", s2);
      if(s2.p) t += '<h3>' + (nm && s2.p !== "Outra" ? "E a " + h(nm) + "?" : "E essa peça?") + '</h3><div class="en-oq">' + escolha("sx", "0", !s2.nao && s2.x === false, "Do projeto", "foi feita") + escolha("sx", "1", !s2.nao && s2.x === true, "Extra", "foi feita, fora do projeto") + escolha("sx", "?", !s2.nao && s2.x === "?", "Não sei", "foi feita, o ADM confere") + escolha("sx", "n", s2.nao, "Não foi feito", "informar o motivo") + '</div>' + (s2.nao ? '<h3>Por que não foi feito?</h3>' + motivosH("s2", s2, ["feito"]) : "");
      if(!s2.nao && (s2.x === true || s2.x === "?") && c.fotos.length) t += '<h3>A foto também mostra essa peça?</h3><div class="en-oq en-dois2">' + escolha("sf", "usa", s2.usa, "Usar a mesma foto", "ela mostra as duas peças") + escolha("sf", "nova", typeof s2.nf === "number" && c.fotos.length > s2.nf, "Tirar outra foto", "só desta peça") + '</div>';
      t += '</div>'; }
    return t + (r.qt === undefined || !s2 ? '<div class="en-linha en-mais8">' + (r.qt === undefined ? '<button type="button" class="en-link" data-qt="0">Alterar quantidade</button>' : "") + (s2 ? "" : '<button type="button" class="en-link" data-s2="abrir">+ Outro serviço</button>') + '</div>' : "");
  }
  function efeitoNao(c, k){ var id = c.x.peca, m = id && (E.vis.reg || {})[id], ja = jaFeita(c.r); if(!id || !E.pecas[id]) return "Sem peça ligada na planta: " + (ja ? "sai no relatório como já feita." : "vai em Pendências."); if(k.feitaEm[id]) return "";
    return m && m.st === "concluido" ? "Sai das concluídas da equipe. " + (ja ? "Não fica pendente." : "Vai para as peças não feitas.") : ja ? "Já não conta nas concluídas. Não fica pendente." : "A peça já está fora das concluídas. Não desconta de novo."; }
  /* a lista de trabalho do líder: cada ocorrência, e um cartão só para as obrigatórias iguais */
  function itensOc(k){ var r = [], v = {}, lt = function(L){ if(v[L.k]) return; v[L.k] = 1; r.push({ id: "lote-" + L.k, L: L, rot: L.nome + " · " + L.reg + " de " + L.ids.length, ok: L.ok }); };
    k.ocs.forEach(function(c){ if(c.lote) lt(c.lote); else r.push({ id: c.id, c: c, rot: "OC " + c.x.n, ok: c.revisada && !c.precisaFoto }); }); k.lotes.forEach(lt); return r; }
  function seletorOc(l, it){ return '<select id="en-qual-oc" aria-label="Ocorrência">' + l.map(function(y){ return '<option value="' + h(y.id) + '"' + (y === it ? " selected" : "") + '>' + h(y.rot) + (y.ok ? " ✓" : "") + '</option>'; }).join("") + '</select>'; }
  function cartaoLote(k, l, it){
    var L = it.L, T = L.ids.length, n = L.cs.length, fin = !!k.s.finalizada, semF = !E.fotos && n, pend = l.filter(function(y){ return y !== it && !y.ok; }).length;
    var t = '<div class="en-oc"><div class="en-linha en-entre en-topo-oc"><div class="en-reg-oc"><span>Ocorrências obrigatórias iguais</span><p class="en-txt">' + h([L.nome, L.esp].filter(Boolean).join(" · ")) + '</p></div>' + seletorOc(l, it) + '</div></div>'
      + '<div class="en-nums en-n3"><div><strong>' + L.reg + ' / ' + T + '</strong><span>registrados</span></div><div><strong>' + (E.fotos ? L.comFoto : "—") + '</strong><span>com foto</span></div><div' + (L.faltam ? ' class="en-am"' : "") + '><strong>' + L.faltam + '</strong><span>sem registro</span></div></div><progress max="' + T + '" value="' + L.reg + '"></progress>';
    if(E.fotos && L.semFoto) t += '<div class="en-falta">' + plural(L.semFoto, "registro está sem foto", "registros estão sem foto") + '. Responda à parte.</div>';
    if(semF) return t + '<button type="button" class="en-bt" id="en-buscar">Buscar fotos dos envios</button>';
    if(n) t += '<div class="en-linha">' + '<button type="button" class="en-bt sec" data-lote-ver="' + h(L.k) + '">Ver ' + plural(n, "foto", "fotos") + ' e locais</button>' + (fin || L.resp ? '<b class="en-ok">✓ ' + n + " " + (L.cs[0].r.extra === true ? (n === 1 ? "extra confirmada" : "extras confirmados") : "do projeto") + '</b>' + (fin ? "" : '<button type="button" class="en-link" data-lote-x="">Mudar</button>') : '<button type="button" class="en-bt" data-lote-x="1">Confirmar ' + plural(n, "extra", "extras") + '</button><button type="button" class="en-link" data-lote-x="0">São do projeto</button>') + '</div>';
    if(L.faltam && fin) t += L.m ? '<p class="en-dest">' + L.faltam + ' sem registro: ' + h(motivoTxt(L.m)) + '</p>' : "";
    else if(L.faltam && (!n || L.resp)) t += '<h3 id="en-oque">Por que ' + (L.faltam === 1 ? "falta 1" : "faltam " + L.faltam) + '?</h3>' + motivosH("lote:" + L.k, L.m, ["feito", "semlugar"]) + '<p class="en-sub">O motivo vai em Pendências. Se já foram feitos, registre a ocorrência e a foto na planta.</p>';
    return t + '<div class="en-pe en-linha en-entre"><span></span>' + (fin ? "" : '<button type="button" class="en-bt' + (L.ok ? "" : " espera") + '" id="en-avancar">' + (pend ? "Confirmar e avançar →" : "Confirmar e ir para os comentários →") + '</button>') + '</div>';
  }
  function verLote(k, chave_){ var L = k.lotes.filter(function(q){ return q.k === chave_; })[0]; if(!L) return; var ed = E.aba === "lider" && !k.s.finalizada, por = [];
    L.cs.forEach(function(c){ var a = c.x.area || "", g = por.filter(function(q){ return q.a === a; })[0]; if(!g) por.push(g = { a: a, cs: [] }); g.cs.push(c); });
    var foto = function(c){ var d = c.fotos.filter(function(f){ return etapaFoto(f) === "DEPOIS"; }).slice(-1)[0] || c.fotos[c.fotos.length - 1];
      return '<div data-lf="' + h(c.x.n) + '">' + (d ? mini(d, "OC " + c.x.n) : "OC " + h(c.x.n) + " · sem foto") + '<button type="button" class="en-link" data-onde="' + h(c.x.n) + '">Ver local</button>' + (ed ? '<button type="button" class="en-link" data-solta="' + h(c.id) + '">Responder à parte</button>' : "") + '</div>'; };
    var m = janela(L.cs.length + " de " + L.ids.length + " · " + L.nome, function(){ return '<p class="en-sub">O número na planta é o da ocorrência. Toque nele para achar a foto.</p>' + por.map(function(g){ return '<section class="en-lote-a"><div class="en-lote-p">' + (por.length > 1 ? '<h3>Aba ' + h(g.a) + " · " + g.cs.length + '</h3>' : "")
        + '<div class="en-onde-m"><div class="en-mapa" data-mapa="grupo" data-oc="1" data-ids="' + h(g.cs.map(function(c){ return c.id; }).join("|")) + '" data-nums="' + h(g.cs.map(function(c){ return c.x.n; }).join("|")) + '"></div></div></div><div class="en-lote-f">' + g.cs.map(foto).join("") + '</div></section>'; }).join("") + (L.faltam ? '<div class="en-falta">' + L.faltam + ' sem registro</div>' : ""); }, "en-m-lote");
    var marca = function(n){ m.querySelectorAll("[data-lf]").forEach(function(q){ q.classList.toggle("on", q.getAttribute("data-lf") === String(n)); }); };
    m.querySelectorAll(".en-lote-a").forEach(function(sc){ var cx = sc.querySelector(".en-mapa"); cx._toque = function(n){ marca(n); var q = sc.querySelector('[data-lf="' + n + '"]'); if(q) q.scrollIntoView({ block: "nearest" }); };
      sc.querySelectorAll("[data-onde]").forEach(function(b){ b.onclick = function(){ var n = b.getAttribute("data-onde"); marca(n); if(cx._foca) cx._foca(n); cx.scrollIntoView({ block: "nearest" }); }; }); });
    m.querySelectorAll("[data-solta]").forEach(function(b){ b.onclick = function(){ var id = b.getAttribute("data-solta"), s = estado(E.obra); s.oc[id] = { solta: true }; salvar(E.obra, s); fecharLocal(); E.oc = id; repintar(); }; }); }
  /* peças pendentes sem ocorrência: um motivo por tipo de peça; a que tem outro motivo sai do grupo */
  function blocoPendentes(k){
    var g = k.grupos, todas, um; if(!g.length || k.s.finalizada) return ""; todas = g.reduce(function(l, q){ return l.concat(q.ids); }, []); um = g.filter(function(q){ return q.ok; })[0];
    return '<div id="en-b-pend"><h3>' + (somaIds(todas) === 1 ? "1 peça do projeto não foi feita" : qtdIds(todas) + " do projeto não foram feitas") + '. Por quê?</h3><p class="en-sub">Um motivo para cada tipo de peça. Pode marcar mais de um.</p>'
      + g.map(function(q){ return '<div class="en-grupo' + (q.ok ? " ok" : "") + '"><div class="en-linha en-entre"><b>' + h(q.tit) + (q.k === q.ids[0] ? "" : " · " + qtdIds(q.ids)) + '</b>' + (q.ok ? '<span class="en-ok">✓</span>' : um && k.semMot.length ? '<button type="button" class="en-link" data-mesmo="' + h(um.k) + '">Mesmo motivo em todas</button>' : "") + '</div>' + motivosH("g:" + q.k, q.m)
        + (q.k === q.ids[0] ? '<button type="button" class="en-link" data-junta="' + h(q.k) + '">Voltar para o grupo</button>' : '<details class="en-grp"><summary>Ver ' + (q.ids.length === 1 ? "a peça" : "as peças") + '</summary><ul class="en-lista">' + q.ids.map(function(id){ return '<li><span>' + h(rotQ(id)) + '</span>' + (q.ids.length > 1 ? '<button type="button" class="en-link" data-separa="' + h(id) + '">Tem outro motivo</button>' : "") + '</li>'; }).join("") + '</ul></details>') + '</div>'; }).join("") + '</div>';
  }
  function etapaOcs(k){
    var l = k.ocs, its = itensOc(k), it; if(!its.length) return titulo("Validação das ocorrências", "Nenhuma ocorrência registrada nesta obra.") + '<div class="en-pe"><button type="button" class="en-bt" data-passo="2">Comentários especiais →</button></div>';
    it = its.filter(function(x){ return x.id === E.oc; })[0] || its.filter(function(x){ return !x.ok; })[0] || its[0]; E.oc = it.id; var c = it.c;
    var topo8 = '<div class="en-linha en-entre"><h2>Validação das ocorrências</h2><b>' + k.nRev + " de " + l.length + ' revisadas</b></div><progress max="' + (l.length || 1) + '" value="' + k.nRev + '"></progress>'; if(it.L) return topo8 + cartaoLote(k, its, it);
    var x = c.x, r = c.r, peca = x.pecaRot || (x.peca ? rotPeca(x.peca) : ""), noCartao = !!c.junto || (r.oq === "feitoem" && !!localTxt(r));
    var t = topo8 + '<div class="en-oc" id="oc-' + h(c.id) + '"><div class="en-linha en-entre en-topo-oc"><div class="en-reg-oc"><span>OC ' + h(x.n) + " · " + h([x.dia ? dia(x.dia) : "", peca || "sem peça ligada"].filter(Boolean).join(" · ")) + '</span><p class="en-txt">' + h(x.txt || "(sem texto)") + '</p></div>'
      + seletorOc(its, it) + '</div>'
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
      if(r.oq === "nao") t += '<h3>Por que não foi feito?</h3>' + motivosH("oc", r) + (motOk(r) && efeitoNao(c, k) ? '<div class="en-info">' + h(efeitoNao(c, k)) + '</div>' : "");
      t += maisServico(c);
      if(c.perg) t += '<h3>Esta peça foi feita?</h3><p class="en-sub">' + h(rotPeca(x.peca)) + '. Na planta ela está marcada como concluída.</p><div class="en-oq en-dois2">' + [["1", true, "Sim, foi feita", "continua nas peças concluídas"], ["0", false, "Não foi feita", "sai das concluídas; o motivo vai no relatório"]].map(function(a){
        return '<button type="button" data-pf="' + a[0] + '" class="' + (r.pecaFeita && !c.conf && r.pecaFeita.ok === a[1] ? "on" : "") + '"><b>' + a[2] + '</b><small>' + a[3] + '</small></button>'; }).join("") + '</div>';
      if(c.precisaFoto && !(c.fotos.length && !s2SemFoto(r, c.fotos.length)) && !(c.fotos.length && r.s2)) t += '<div class="en-falta"><b>' + (r.extra === false ? "A peça a mais precisa de foto." : r.extra === "?" ? "Sem saber se é extra, precisa de foto." : "Peça extra precisa de foto.") + '</b><div class="en-linha">' + btTirar("oc", c.id) + '</div></div>';
    }
    var pend = its.filter(function(y){ return y !== it && !y.ok; }).length;
    return t + '<div class="en-pe en-linha en-entre">' + (r.oq === "nao" ? '<span class="en-sub">O motivo vai no relatório</span>' : r.oq ? '<label class="en-incluir"><input type="checkbox" id="en-incluir"' + (r.destino === "entra" ? " checked" : "") + '>' + (ehFeito(r) ? "Incluir no relatório" : "Incluir como aviso no relatório") + '</label>' : '<span class="en-sub">Selecione uma resposta</span>')
      + '<button type="button" class="en-bt' + (c.revisada && !c.precisaFoto ? "" : " espera") + '" id="en-avancar">' + (pend ? "Confirmar e avançar →" : "Confirmar e ir para os comentários →") + '</button></div>';
  }
  function etapaComent(k){
    var s = k.s, p = s.pend;
    var au = pendLinhas(k);
    return blocoPendentes(k) + titulo("Comentários especiais", "O que precisa constar no relatório desta obra? É opcional.")
      + '<textarea id="en-coment" rows="4" aria-label="Comentários especiais" placeholder="Ex.: a equipe do cliente acompanhou a conferência.">' + h(s.coment || "") + '</textarea>'
      + (au.length ? '<h3>Pendências que já vão no relatório</h3><ul class="en-lista">' + au.map(function(q){ return '<li><span>' + h(q) + '</span></li>'; }).join("") + '</ul>' : "") + '<h3>' + (au.length ? "Mais alguma pendência?" : "Ficou algo por fazer?") + '</h3><div class="en-oq en-dois"><button type="button" data-p="sem" class="' + (p.tipo === "sem" ? "on" : "") + '"><b>' + (au.length ? "Só essas" : "Sem pendências") + '</b></button><button type="button" data-p="ha" class="' + (p.tipo === "ha" ? "on" : "") + '"><b>Há pendências</b></button></div>'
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
      + '<ul class="en-res"><li><span>Fotos do DEPOIS</span><b>' + (E.fotos ? (k.conc.length - k.semFim.length) + " de " + k.conc.length : "não conferidas") + '</b></li>'
      + (k.naoRel.length ? '<li><span>Peças do projeto não feitas</span><b>' + somaIds(k.naoRel.map(function(q){ return q.id; })) + '</b></li>' : "") + (k.jaRel.length ? '<li><span>Já estavam feitas antes da equipe</span><b>' + somaIds(k.jaRel.map(function(q){ return q.id; })) + '</b></li>' : "")
      + [["Peças extras feitas", nCls(g.extras, g, true)], ["Outros serviços feitos", nCls(g.feitos, g, false)], ["Posições canibalizadas", g.canib], ["Outros avisos", g.avisos], ["Projeto ou extra: falta classificar", nCls(g.duvida, g, "?")], ["Ficam de fora (só o ADM vê)", g.fora]].map(function(x){ return '<li><span>' + x[0] + '</span><b>' + (typeof x[1] === "number" ? x[1] : x[1].length) + '</b></li>'; }).join("")
      + '<li><span>Comentários</span><b>' + (String(k.s.coment || "").trim() ? "Sim" : "Não informado") + '</b></li><li><span>Pendências</span><b>' + h(pendTxt(k)).replace(/\n/g, "<br>") + '</b></li></ul>'
      + (podeAbrir() && OBRA === o ? "" : '<div class="en-falta en-linha en-entre"><span><b>Para finalizar, o app precisa estar no papel Líder.</b><br>Agora ele está em ' + (papel() === "adm" ? "ADM" : "consulta") + ', que só consulta. Suas respostas ficam guardadas.</span>' + (typeof acessosDoTeste === "function" && papel() !== "lider" ? '<button type="button" class="en-bt" id="en-virar">Trocar para Líder</button>' : "") + '</div>')
      + '<div class="en-pe"><button type="button" class="en-bt' + (k.bloq.length || !podeAbrir() ? " espera" : "") + '" id="en-finalizar">Finalizar entrega</button></div><p class="en-sub">' + (podeAbrir() && faltaEnviar() ? (novas().length ? plural(novas().length, "foto nova vai junto", "fotos novas vão junto") : "As alterações da planta vão junto") + ", sem precisar tocar em ENVIAR. " : "") + 'Depois de finalizar, a obra vai para o ADM e não volta para você.</p>';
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
  /* aviso num ponto cuja peça segue nas concluídas: o relatório diz isso, para não parecer que ela não foi feita */
  function avisoFeita(c){ return (c.r.oq === "visto" || c.r.oq === "outro") && c.feita; }
  function porAdm(q){ return q.ocs.some(function(c){ return c.r.pecaFeita && c.r.pecaFeita.por === "adm"; }); }
  function textoPacote(o, k, g){
    var pr = periodo(k), p = k.s.pend, L = [], ls = function(tit, l, cls){ var mm = cls === undefined ? [] : g.mais.filter(function(q){ return q.cls === cls; }), ja = {}, nT = l.reduce(function(n, c){ return n + qtdC(c); }, 0) + mm.reduce(function(n, q){ return n + q.n; }, 0); L.push("", tit + ": " + (nT || "nenhuma"));
      /* obrigatórias iguais, confirmadas de uma vez: uma linha só; a lista de fotos traz uma por uma */
      k.lotes.forEach(function(q){ var cs = l.filter(function(c){ return c.lote === q; }); if(!cs.length) return; cs.forEach(function(c){ ja[c.id] = 1; }); L.push("- " + cs.length + " de " + q.ids.length + " · " + [q.nome, q.esp].filter(Boolean).join(", ") + " · " + (E.fotos ? cs.filter(function(c){ return c.fotos.length; }).length + " com foto" : "fotos não conferidas") + " · OC " + virgulas(cs.map(function(c){ return c.x.n; }))); });
      l.filter(function(c){ return !ja[c.id]; }).forEach(function(c){
var ex = ehFeito(c.r) && c.r.extra === true, um = function(y){ return "OC " + y.x.n + (y.x.dia ? " (" + dia(y.x.dia) + ")" : "") + ": " + String(y.x.txt || "").replace(/\s+/g, " ").trim() + (y.x.pecaRot ? " [" + (ex ? "ponto marcado: " : "") + y.x.pecaRot + "]" : ""); }, ft = function(y){ return E.fotos ? y.fotos.length + " foto(s)" : "fotos não conferidas"; };
      L.push(c.par ? "- UM SERVIÇO SÓ, em duas ocorrências. " + (ex ? "PONTO MARCADO" : "PEÇA NO PROJETO") + ": " + um(c.ori) + " · " + ft(c.ori) + " · FEITO EM: " + um(c.loc) + " · " + ft(c.loc) + (jaConta(c) ? " · a peça já está nas quantidades, não somar de novo" : "")
        : "- " + um(c) + (localTxt(c.r) ? " · FEITO EM: " + localTxt(c.r) : "") + (complTxt(c.r, c.x) ? " · " + complTxt(c.r, c.x) : "") + " · " + ft(c) + (avisoFeita(c) ? " · a peça deste ponto está nas concluídas" : "")); });
      mm.forEach(function(q){ L.push("- OC " + q.c.x.n + " (a mesma já citada): " + q.t + (cls === false ? " · não somar nas quantidades da planta" : "")); }); };
    L.push("Obra: " + nomeObra(o) + " · " + (o.codigo || ""), "Líder: " + (E.env.lider || "não informado"));
    if(pr) L.push("Peças concluídas de " + pr.de + " a " + pr.ate);
    L.push("Concluído: " + qtdTxt(k));
    L.push("", "Quantidades de peças (na planta / concluídas):");
    Object.keys(k.tipos).sort().forEach(function(t){ L.push("- " + t + ": " + k.tipos[t].projeto + " / " + k.tipos[t].conc + (k.tipos[t].ja ? " · " + k.tipos[t].ja + " já " + (k.tipos[t].ja === 1 ? "estava feita" : "estavam feitas") + " antes da equipe" : "")); });
    L.push("Extras e ocorrências não alteram o total.");
    var linN = function(q){ L.push("- " + rotQ(q.id) + (q.mot && !q.ja ? " · motivo: " + q.mot : "") + (porAdm(q) ? " · conferido pelo ADM" : " · informado pelo líder") + q.ocs.filter(function(c){ return c.r.destino === "entra"; }).map(function(c){ return " · OC " + c.x.n + ": " + limpo(c.x.txt); }).join("")); }, jaS = k.soltas.filter(function(c){ return jaFeita(c.r); });
    if(k.naoRel.length){ L.push("", "Peças do projeto NÃO feitas (já estão fora das concluídas): " + qtdIds(k.naoRel.map(function(q){ return q.id; }))); k.naoRel.forEach(linN); }
    if(k.jaRel.length + jaS.length){ L.push("", "Peças que JÁ ESTAVAM feitas antes da equipe (não são produção desta entrega nem pendência): " + (k.jaRel.length ? qtdIds(k.jaRel.map(function(q){ return q.id; })) : jaS.length)); k.jaRel.forEach(linN); jaS.forEach(function(c){ L.push("- sem peça ligada · OC " + c.x.n + ": " + limpo(c.x.txt)); }); }
    L.push("", "Fotos: a lista de fotos acompanha as imagens, uma linha por arquivo. Uma foto em grupo vale para todos os códigos da linha dela.", "Fotos do DEPOIS: " + (E.fotos ? (k.conc.length - k.semFim.length) + " de " + k.conc.length + " pontos" : "não conferidas"));
    if(k.semFim && k.semFim.length){ L.push("Peças concluídas sem foto do DEPOIS: " + qtdIds(k.semFim)); k.semFim.forEach(function(id){ L.push("- " + rotQ(id) + (k.ditas.indexOf(id) >= 0 ? " · o líder não registrou" : "")); }); }
    ls("Peças extras feitas", g.extras, true); ls("Outros serviços feitos, peça do projeto (ocorrências)", g.feitos, false); if(g.duvida.length + g.duv2.length) ls("A CONFERIR: projeto ou extra", g.duvida, "?"); ls("Posições canibalizadas (aviso, não é serviço)", g.canib); ls("Outros avisos", g.avisos);
    var pa = pendLinhas(k); L.push("", "Pendências:" + (pa.length ? "\n- " + pa.concat(p.tipo === "ha" ? limpo(p.txt) || "outras, não descritas" : []).join("\n- ") : " " + (p.tipo === "sem" ? "sem pendências" : p.tipo === "ha" ? (p.txt || "há, mas não descritas") : "não informado")));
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
    var ex = m.r.extra === true;
    if(m.par) return c === m.ori ? (ex ? "Peça extra, fora do projeto" : "Peça no projeto") + " (" + n + ")" + (onde ? (ex ? ", ponto marcado: " : ": ") + onde : "") + ". Feita em outro local, na OC " + m.loc.x.n : "Local real onde foi feita (" + n + ") a peça " + (ex ? "extra " : "") + "da OC " + m.ori.x.n + (!ex && (m.ori.x.peca || m.ori.x.pecaRot) ? ": " + lugar(ondeTxt(m.ori)) : "");
    if(m.r.oq === "canib") return "Posição canibalizada (" + n + "): " + (txt || onde);
    if(m.r.oq === "nao") return (jaFeita(m.r) ? "Já estava feita" : "Não foi feito") + " (" + n + ")" + (onde ? ", " + onde : "") + (jaFeita(m.r) ? "" : ": " + motivoTxt(m.r));
    if(!ehFeito(m.r)) return "Aviso (" + n + "): " + (txt || onde);
    return (m.r.extra === true ? "Peça extra, fora do projeto" : m.r.extra === "?" ? "A conferir, projeto ou extra" : "Peça do projeto") + " (" + n + ")" + (onde ? (ex ? ", ponto marcado: " : ", ") + onde : "") + (m.r.oq === "feitoem" ? ", feita em outro local: " + lugar(localTxt(m.r)) : "") + (txt ? ": " + txt : "") + (complTxt(m.r, m.x) ? " · " + complTxt(m.r, m.x) : "");
  }
  function listaFotos(k){
    var conc = {}, usados = {}, l = [], leg = admDe(k.s).leg; k.conc.forEach(function(id){ conc[id] = 1; });
    todasFotos().forEach(function(f){
      var x, ps = [], gr = null, m = null, oc = f.alvo === "oc" || /^oc-/.test(f.peca || "");
      if(oc){
        var c = k.ocs.filter(function(y){ return y.id === f.peca; })[0]; m = c && (c.junto || c); if(!m || m.r.destino !== "entra" || !m.revisada) return;
        x = { lado: etapaFoto(f), pontos: [], ocorrencia: { numero: c.x.n, servico: nomeOc(m), tipo: m.r.oq === "canib" ? "canibalizada" : m.r.oq === "nao" ? (jaFeita(m.r) ? "já estava feita" : "não feita") : !ehFeito(m.r) ? "aviso" : m.r.extra === true ? "extra" : m.r.extra === "?" ? "a conferir" : "projeto", outroLocal: m.r.oq === "feitoem", papel: m.r.oq !== "feitoem" ? null : c !== m.ori ? "local real" : m.r.extra === true ? "ponto marcado" : "peça no projeto", texto: limpo(c.x.txt) }, legenda: legendaOc(c, m) };
      } else {
        ps = pecasF(f).filter(function(id){ return conc[id]; }); if(!ps.length) return;
        gr = typeof Nucleo.grupoDaFoto === "function" && !f.solta && !(f.corP && f.corP.length < 2) ? Nucleo.grupoDaFoto(f) : null;
        x = { lado: f.alvo === "ini" ? "ANTES" : f.alvo === "fim" ? "DEPOIS" : null, pontos: ps.map(dadosPonto), ocorrencia: null }; x.legenda = legendaPontos(x.pontos);
      }
      x.legenda += x.lado ? ". " + x.lado : "";
      if(gr) x.grupo = +gr.slice(1);
      if(leg[f.nome]){ x.legendaOriginal = x.legenda; x.legenda = leg[f.nome]; }
      var base = String(f.nome || "FOTO").replace(/\.jpe?g$/i, "").replace(/[\\/:*?"<>|]+/g, "-"), nome = base, i = 2; while(usados[nome.toLowerCase()]) nome = base + "-" + i++; usados[nome.toLowerCase()] = 1;
      l.push({ blob: f.blob, nome: f.nome, f: f, ids: ps, grupo: ps.length > 1 ? gr || ps.join("+") : null, oc: m, dados: Object.assign({ arquivo: nome + ".jpg", quando: f.quando || null }, x) });
    });
    var chaveOrd = function(d){ return (d.ocorrencia ? "2|" + ("000" + d.ocorrencia.numero).slice(-4) : "1|" + (d.pontos[0].tipo || "") + "|" + d.pontos[0].codigo) + "|" + (d.lado === "ANTES" ? 0 : 1) + "|" + d.quando; };
    return l.sort(function(a, b){ var x = chaveOrd(a.dados), y = chaveOrd(b.dados); return x < y ? -1 : x > y ? 1 : 0; });
  }
  function listaCsv(l){
    var q = function(v){ v = String(v == null ? "" : v); if(/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }, j = function(d, c){ return d.pontos.map(function(p){ return p[c] || ""; }).filter(Boolean).join(" | "); };
    return "\ufeff" + [["Arquivo", "Lado", "Data", "Tipo", "Código", "Estrutura", "Nível", "Área", "Ocorrência", "Tipo da ocorrência", "Legenda"]].concat(l.map(function(d){ var o = d.ocorrencia;
      return [d.arquivo, d.lado, dataCheia(d.quando), j(d, "tipo"), j(d, "codigo"), j(d, "estrutura"), j(d, "nivel"), j(d, "area"), o ? "OC " + o.numero : "", o ? o.tipo + (o.papel ? ", " + o.papel : "") : "", d.legenda]; })).map(function(r){ return r.map(q).join(";"); }).join("\r\n");
  }
  /* ZIP sem compressão (JPEG já é comprimido); lê uma foto por vez para não encher a memória do tablet */
  var CRC = null;
  function crc32(u){ var i, j, c; if(!CRC){ CRC = new Uint32Array(256); for(i = 0; i < 256; i++){ c = i; for(j = 0; j < 8; j++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; } }
    c = 0xFFFFFFFF; for(i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  /* arquivo grande (o HTML com centenas de fotos) é lido em pedaços: nunca inteiro na memória */
  function crcBlob(b){ var c = 0xFFFFFFFF, p = 0, T = 4 * 1024 * 1024; crc32([]);
    var anda = function(){ return p >= b.size ? Promise.resolve((c ^ 0xFFFFFFFF) >>> 0) : b.slice(p, p + T).arrayBuffer().then(function(a){ for(var u = new Uint8Array(a), i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); p += T; return anda(); }); }; return anda(); }
  function zipar(itens, passo){
    var partes = [], centro_ = [], pos = 0, tam = 0, d = new Date(), hora = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, data = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    return itens.reduce(function(ac, it, i){ return ac.then(function(){ return crcBlob(it.blob); }).then(function(crc){
      var n = it.blob.size, nome = new TextEncoder().encode(it.nome);
      var cab_ = function(central){ var v = new DataView(new ArrayBuffer(central ? 46 : 30)), k = central ? 2 : 0; v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true); if(central) v.setUint16(4, 20, true);
        v.setUint16(4 + k, 20, true); v.setUint16(6 + k, 0x800, true); v.setUint16(10 + k, hora, true); v.setUint16(12 + k, data, true); v.setUint32(14 + k, crc, true); v.setUint32(18 + k, n, true); v.setUint32(22 + k, n, true); v.setUint16(26 + k, nome.length, true); if(central) v.setUint32(42, pos, true); return v.buffer; };
      partes.push(cab_(false), nome, it.blob); centro_.push(cab_(true), nome); pos += 30 + nome.length + n; tam += 46 + nome.length; if(passo) passo(i + 1, itens.length);
    }); }, Promise.resolve()).then(function(){
      var f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, itens.length, true); f.setUint16(10, itens.length, true); f.setUint32(12, tam, true); f.setUint32(16, pos, true);
      return new Blob(partes.concat(centro_, [f.buffer]), { type: "application/zip" }); });
  }
  /* ---- 23/12: HTML da entrega, no modelo aprovado, montado no aparelho e sem internet ----
     Cada foto com a peça em tabela e a planta desenhada com os símbolos do aplicativo: a peça da foto em destaque, as vizinhas apagadas. */
  function dataCheia(v){ var d = new Date(v), p = function(n){ return ("0" + n).slice(-2); }; return !v || isNaN(d) ? "" : p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes()); }
  function codigoXml(e){ return new XMLSerializer().serializeToString(e).replace(/ xmlns="[^"]*"/g, ""); }
  /* uma aba da planta em pedaços (cada peça inteira, cada traço solto) com a caixa de cada um: o recorte só desenha o que cai dentro dele */
  function lerAba(d, conc){
    var v = d.getElementById("planta"), inv, A = { fol: [], real: {}, sig: {}, css: "", defs: "", refs: [] }; if(!v) throw new Error("a planta não abriu");
    v.classList.add("com-rotulo"); v.style.cssText = "position:absolute;left:0;top:0;width:480px;height:440px;display:block"; inv = v.getScreenCTM().inverse();
    var caixa = function(e){ var r = e.getBoundingClientRect(), p = v.createSVGPoint(), a, b; p.x = r.left; p.y = r.top; a = p.matrixTransform(inv); p.x = r.right; p.y = r.bottom; b = p.matrixTransform(inv); return [a.x, a.y, b.x, b.y]; };
    [].forEach.call(d.styleSheets, function(s){ [].forEach.call(s.cssRules, function(r){ if(r.selectorText && /^:root|peca|base|com-rotulo|detalhe|\.esc|#planta|cota|estr/.test(r.selectorText) && !/anim|:hover/.test(r.selectorText)) A.css += r.cssText + "\n"; }); });
    [].forEach.call(v.querySelectorAll(".peca"), function(g){
      g.setAttribute("data-status", conc[g.id] ? "concluido" : "pendente"); var r = g.querySelector(".peca-realce"), t = g.querySelector(".peca-txt"), b;
      if(r && r.getAttribute("x")) A.real[g.id] = ["x", "y", "width", "height"].map(function(k){ return +r.getAttribute(k); }); else { b = caixa(g); A.real[g.id] = [b[0], b[1], b[2] - b[0], b[3] - b[1]]; }
      var q0 = ((E.pecas0 || {})[g.id] || {}).q, q1 = (E.pecas[g.id] || {}).q; if(t && q0 !== q1 && q1) [].forEach.call([].concat([].slice.call(t.childNodes), [].slice.call(t.querySelectorAll("tspan"))), function(z){ if(!z.children || !z.children.length) z.textContent = z.textContent.replace(/^\s*\(\d+\)x/, "(" + q1 + ")x"); });   /* quantidade corrigida */
      var c = t || g.querySelector(".peca-simbolo") || g.querySelector(".peca-ponto"); A.sig[g.id] = [t ? t.textContent.trim() : (g.getAttribute("data-dir") || "").replace(/[udlr]/g, function(x){ return { u: "↑", d: "↓", l: "←", r: "→" }[x]; }), c ? d.defaultView.getComputedStyle(c).fill : "#000"]; });
    (function anda(e){ [].forEach.call(e.children, function(c){ var peca = c.classList.contains("peca"), b, q; if(c.tagName === "defs" || c.tagName === "style") return; if(!peca && c.children.length && c.tagName !== "text") return anda(c);
      b = caixa(c); q = c.cloneNode(true); [].forEach.call(q.querySelectorAll(".peca-toque,.peca-visto,.esc"), function(x){ x.remove(); }); A.fol.push({ id: c.id, p: peca, b: b, s: codigoXml(q) });
      if(c.tagName === "text" && c.classList.contains("base-texto") && /^([A-Z]|\d{1,2})$/.test(c.textContent.trim())) A.refs.push({ t: c.textContent.trim(), x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }); }); })(v);
    A.defs = [].map.call(v.querySelectorAll("defs"), codigoXml).join("");
    /* letra de rua ou número de módulo impresso no desenho: aparece uma ou duas vezes na aba e em fila (o resto é cota) */
    var n = {}; A.refs.forEach(function(r){ n[r.t] = (n[r.t] || 0) + 1; }); A.refs = A.refs.filter(function(r){ return n[r.t] < 3; });
    var fila = function(c){ return A.refs.filter(function(r){ return A.refs.filter(function(q){ return Math.abs(q[c] - r[c]) < 400; }).length > 2; }); }; A.linhas = fila("y"); A.colunas = fila("x"); return A;
  }
  function prepararPlanta(k){
    var conc = {}, est = (E.html.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join(""); k.conc.forEach(function(id){ conc[id] = 1; });
    return secoes().reduce(function(ac, sec){ return ac.then(function(L){ return new Promise(function(ok, ruim){
      var fr = document.createElement("iframe"), t = setTimeout(function(){ fr.remove(); ruim(new Error("a planta demorou a abrir")); }, 40000); fr.setAttribute("sandbox", "allow-same-origin"); fr.setAttribute("aria-hidden", "true"); fr.tabIndex = -1; fr.style.cssText = "position:fixed;left:-3000px;top:0;width:480px;height:440px;border:0";
      fr.onload = function(){ clearTimeout(t); try{ L.push(lerAba(fr.contentDocument, conc)); ok(L); }catch(e){ ruim(e); } fr.remove(); };
      fr.srcdoc = "<!doctype html><meta charset=utf-8>" + est + "<style>body{margin:0}*{animation:none!important}</style>" + sec.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, ""); document.body.appendChild(fr); }); }); }, Promise.resolve([]));
  }
  /* w = { a: aba, ids: peças em destaque, nums: número de cada uma, marcas: [{ x, y, n, t }] }. t: pino = onde foi feito; anel = ponto de origem do que foi feito em outro local; ponto = só visto */
  function desenhar(A, w){
    var LZ = 960, AZ = 880, prop = LZ / AZ, X = [], Y = [], dest = {}, mn = Math.min, mx = Math.max;
    w.ids.forEach(function(id){ var r = A.real[id]; dest[id] = 1; X.push(r[0], r[0] + r[2]); Y.push(r[1], r[1] + r[3]); }); w.marcas.forEach(function(m){ X.push(m.x - 150, m.x + 150); Y.push(m.y - 150, m.y + 150); });
    var x0 = mn.apply(null, X), x1 = mx.apply(null, X), y0 = mn.apply(null, Y), y1 = mx.apply(null, Y), L = mx(x1 - x0 + 900, (y1 - y0 + 900) * prop, 3700), H = L / prop, vx = (x0 + x1) / 2 - L / 2, vy = (y0 + y1) / 2 - H / 2, u = L / 480, fundo = "", alto = "", n = "";
    A.fol.forEach(function(f){ if(f.b[2] <= vx || f.b[0] >= vx + L || f.b[3] <= vy || f.b[1] >= vy + H) return; if(f.p && dest[f.id]) alto += f.s; else fundo += f.p ? '<g opacity=".3">' + f.s + '</g>' : f.s; });
    if(w.nums.length){
      var B = w.ids.map(function(id, i){ var r = A.real[id]; return { x: r[0] - 9 * u, y: r[1] + r[3] / 2, n: w.nums[i] }; }), v, i, j;
      for(v = 0; v < 40; v++) for(i = 0; i < B.length; i++) for(j = i + 1; j < B.length; j++){ var dx = B[j].x - B[i].x, dy = B[j].y - B[i].y; if(Math.hypot(dx, dy) < 22 * u){ var e = (22 * u - Math.abs(dy)) / 2 * (dy < 0 ? -1 : 1); B[i].y -= e / 2; B[j].y += e / 2; } }
      B.forEach(function(q){ n += '<g transform="translate(' + q.x + " " + q.y + ") scale(" + u + ')"><circle r="10" fill="#b8edff" stroke="#102c45" stroke-width="2"/><text text-anchor="middle" y="4" font-family="Arial" font-weight="700" font-size="12" fill="#102c45">' + h(q.n) + '</text></g>'; }); }
    w.marcas.forEach(function(m){ var z = m.t !== "pino" && A.real[m.em], ax = m.x, ay = m.y; if(z && ax > z[0] - 60 && ax < z[0] + z[2] + 60 && ay > z[1] - 60 && ay < z[1] + z[3] + 60){ ax = z[0] - 13 * u; ay = z[1] + z[3] / 2; }   /* o número fica ao lado: não cobre a sigla da peça */
      n += '<g transform="translate(' + ax + " " + ay + ") scale(" + u + ')">' + (m.t === "pino" ? '<path d="M0 0L-8.5 -15A13 13 0 1 1 8.5 -15Z" fill="#c2185b" stroke="#fff" stroke-width="2"/><text text-anchor="middle" y="-20" fill="#fff" ' : m.t === "anel" ? '<circle r="11" fill="#fff" stroke="#c2185b" stroke-width="3.5"/><text text-anchor="middle" y="4" fill="#c2185b" ' : '<circle r="11" fill="#d81b60" stroke="#fff" stroke-width="1.5"/><text text-anchor="middle" y="4" fill="#fff" ') + 'font-family="Arial" font-weight="700" font-size="11">' + h(m.n) + '</text></g>'; });
    /* referência impressa fora do recorte: entra numa faixa, no topo (fila deitada) ou à esquerda (fila em pé) */
    var faixa = function(l, deitada){ var eixo = deitada ? "y" : "x", ini = deitada ? vy : vx, tam = deitada ? H : L, meio = ini + tam / 2, perto = l.slice().sort(function(a, b){ return Math.abs(a[eixo] - meio) - Math.abs(b[eixo] - meio); })[0]; if(!perto || (perto[eixo] > ini + 90 && perto[eixo] < ini + tam - 90)) return "";
      var dentro = l.filter(function(r){ return Math.abs(r[eixo] - perto[eixo]) < 400; }).map(function(r){ return [r.t, deitada ? (r.x - vx) / u : (r.y - vy) / u]; }).filter(function(r){ return r[1] > 12 && r[1] < (deitada ? 468 : 428); }); if(!dentro.length) return "";
      return '<g transform="translate(' + vx + " " + vy + ") scale(" + u + ')"><rect width="' + (deitada ? 480 : 20) + '" height="' + (deitada ? 20 : 440) + '" fill="#eef2f7"/>' + dentro.map(function(r){ return '<text text-anchor="middle" x="' + (deitada ? r[1] : 10) + '" y="' + (deitada ? 14.5 : r[1] + 4.5) + '" font-family="Arial" font-weight="700" font-size="12.5" fill="#66788c">' + h(r[0]) + '</text>'; }).join("") + '</g>'; };
    n += faixa(A.linhas, true) + faixa(A.colunas, false);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" class="com-rotulo" width="' + LZ + '" height="' + AZ + '" viewBox="' + [vx, vy, L, H].join(" ") + '"><style>' + h(A.css + ".peca{opacity:1!important}") + '</style>' + A.defs + fundo + alto + n + '</svg>', url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })), im = new Image(); im.src = url;
    return im.decode().then(function(){ var cv = desenhar.cv = desenhar.cv || document.createElement("canvas"), g; cv.width = LZ; cv.height = AZ; g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, LZ, AZ); g.drawImage(im, 0, 0); URL.revokeObjectURL(url);
      return new Promise(function(ok, ruim){ cv.toBlob(function(b){ if(b) ok(b); else ruim(new Error("sem memória para a imagem da planta")); }, "image/png"); }); }, function(){ URL.revokeObjectURL(url); throw new Error("a imagem da planta não abriu"); }).then(paraData);
  }
  function paraData(b, tipo){ return new Promise(function(ok, ruim){ var f = new FileReader(); f.onload = function(){ ok(f.result.replace(/^data:[^,]*,/, "data:" + (typeof tipo === "string" ? tipo : b.type || "image/jpeg") + ";base64,")); }; f.onerror = function(){ ruim(new Error("não consegui ler uma foto")); }; f.readAsDataURL(b); }); }
  var CSS_HTML = "*{box-sizing:border-box}body{margin:0;font:16px/1.45 Arial,sans-serif;color:#0b1a2b;background:#eef2f6}main{max-width:1240px;margin:auto;padding:24px 16px}h1{font-size:26px;margin:0 0 4px}h2{font-size:20px;margin:32px 0 12px}p{margin:0 0 6px}"
    + "table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #cedae6;padding:6px 9px;text-align:left;font-size:14px}th{background:#f0f5fa}.qtd{max-width:520px;margin-top:14px}"
    + ".item{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr) minmax(0,1.15fr);gap:18px;background:#fff;border:1px solid #cedae6;border-radius:12px;padding:14px;margin:0 0 14px;align-items:start;break-inside:avoid}.extra{border-color:#c2185b}"
    + "figure{margin:0}img{display:block;width:100%;border-radius:8px}.planta{border:1px solid #cedae6}figure+figure{margin-top:12px}figcaption{font-size:13px;color:#435970;margin-top:6px}.legenda{font-size:16px;font-weight:700;color:#0b1a2b;overflow-wrap:anywhere}.vazio{display:grid;place-items:center;min-height:120px;border:1px dashed #829ab1;border-radius:8px;color:#435970}"
    + ".simb{font-weight:700;white-space:nowrap}.num{display:inline-block;min-width:22px;border-radius:11px;background:#b8edff;border:2px solid #102c45;color:#102c45;font-weight:700;text-align:center;font-size:12px}.leg{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:4px 18px;background:#fff;border:1px solid #cedae6;border-radius:12px;padding:12px 14px;margin-top:16px;font-size:14px}.leg h2{grid-column:1/-1;margin:0 0 4px;font-size:16px}.leg svg{width:24px;height:24px;vertical-align:middle;margin-right:4px}"
    + ".rola{overflow-x:auto}.rola+.item{margin-top:14px}.infos{min-width:0;overflow-x:auto}.infos td,.infos th{padding:6px 5px;font-size:13px}.infos .cod{white-space:nowrap}dl{margin:10px 0 0}dl div{margin-bottom:8px}dt{font-size:13px;color:#435970}dd{margin:0;overflow-wrap:anywhere}@media(max-width:820px){.item{grid-template-columns:minmax(0,1fr)}}";
  function nomeHtml(o){ var l = function(x){ return String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60); }; return ["Entrega", l(nomeObra(o)), l(o.codigo)].filter(Boolean).join("_") + ".html"; }
  function montarHtml(o, k, l, passo){
    var g = separar(k), abas = nomesAreas(), varias = abas.length > 1, P = [], partes = [], pr = periodo(k), feitos = g.extras.concat(g.duvida, g.feitos), jaT = Object.keys(k.tipos).some(function(t){ return k.tipos[t].ja; }), avisos = g.canib.concat(g.avisos), ultima = ["", null];
    var abaDa = function(id){ for(var i = 0; i < P.length; i++) if(P[i].real[id]) return i; return -1; }, areaOc = function(c){ return Math.max(0, abas.indexOf(c.x.area)); };
    var simb = function(id){ var a = abaDa(id), s = a < 0 ? null : P[a].sig[id]; return !s ? "" : s[0] ? '<span class="simb" style="color:' + s[1] + '">' + h(s[0]) + '</span>' : '<span class="simb" style="color:' + s[1] + '" title="símbolo sem letra na planta">●</span>'; };
    var tabela = function(ids){
      var ps = ids.map(dadosPonto), tem = function(c){ return ps.some(function(p){ return p[c]; }); }, qt = ps.some(function(p){ return p.quantidade > 1; }), nums = ids.length > 1, cols = [nums && "Nº", "Símbolo", "Peça", tem("estrutura") && "Estrutura", tem("nivel") && "Nível", qt && "Qtd.", "Código"].filter(Boolean);
      return '<table class="pecas"><thead><tr>' + cols.map(function(c){ return '<th>' + c + '</th>'; }).join("") + '</tr></thead><tbody>' + ps.map(function(p, i){ var v = { "Nº": '<span class="num">' + (i + 1) + '</span>', "Símbolo": simb(ids[i]), "Peça": h(p.tipo || "Peça"), "Estrutura": h(p.estrutura || "—"), "Nível": h(p.nivel || "—"), "Qtd.": p.quantidade, "Código": h(p.codigo) };
        return '<tr>' + cols.map(function(c){ return '<td' + (c === "Código" ? ' class="cod"' : "") + '>' + v[c] + '</td>'; }).join("") + '</tr>'; }).join("") + '</tbody></table>'; };
    var titPecas = function(ids){ var ps = ids.map(dadosPonto), t = {}, tx = []; ps.forEach(function(p){ var y = localP(p); if(tx.indexOf(y) < 0) tx.push(y); t[p.tipo || "Peça"] = 1; }); return tx.length < 4 ? tx.join(" + ") : ids.length + " peças · " + virgulas(Object.keys(t)); };
    /* onde desenhar: peças em destaque, uma imagem por aba */
    var ondePecas = function(ids){ var r = []; ids.forEach(function(id, i){ var a = abaDa(id), w = r.filter(function(q){ return q.a === a; })[0]; if(a < 0) return; if(!w) r.push(w = { a: a, ids: [], nums: [], marcas: [], rot: "" }); w.ids.push(id); if(ids.length > 1) w.nums.push(i + 1); }); return r; };
    var ondeOc = function(c, m){
      var f = ehFeito(m.r), loc = !!m.par && c === m.loc, fora = m.r.oq === "feitoem" && !loc, id = E.pecas[c.x.peca] ? c.x.peca : null, ap = id ? abaDa(id) : -1, xy = typeof c.x.x === "number" && !c.x.posicao, a = xy ? areaOc(c) : ap, w = { a: a, nums: [], rot: loc ? "Local real" : fora ? (m.r.extra === true ? "Ponto marcado" : "No projeto") : "", marcas: xy ? [{ x: c.x.x, y: c.x.y, n: c.x.n, em: id || "", t: !f ? "ponto" : fora ? "anel" : "pino" }] : [], ids: id && ap === a && ((f && m.r.extra !== true && !loc) || !xy) ? [id] : [] }, r = a >= 0 && P[a] && (w.ids.length || xy) ? [w] : [];
      if(m.r.oq === "feitoem" && !m.par && E.pecas[m.r.peca] && abaDa(m.r.peca) >= 0){ var af = abaDa(m.r.peca), z = P[af].real[m.r.peca]; r.push({ a: af, ids: [m.r.peca], nums: [], marcas: [{ x: z[0] + z[2] / 2, y: z[1], n: c.x.n, t: "pino" }], rot: "Onde foi feito" }); } return r; };
    var itemPeca = function(x){ var d = x.dados, ids = x.ids; return { x: x, sec: "servico", tit: d.legendaOriginal ? d.legenda : titPecas(ids), tab: tabela(ids), cods: ids, onde: ondePecas(ids), inf: [] }; };
    var itemOc = function(c, m, x){
      var f = ehFeito(m.r), inf = [], id = E.pecas[c.x.peca] ? c.x.peca : null, loc = !!m.par && c === m.loc, ido = m.par && m.r.extra !== true && E.pecas[m.ori.x.peca] ? m.ori.x.peca : null, proj = f && m.r.extra !== true && !loc && id, feita = avisoFeita(m), q = pecaOc(c), lugar = function(y){ return "OC " + y.x.n + (y.x.peca || y.x.pecaRot ? " · " + [pecaOc(y).tipo, pecaOc(y).lugar, pecaOc(y).codigo].filter(Boolean).join(" · ") : ""); };
      if(f) inf.push(["Situação", m.r.extra === true ? "Peça extra, fora do projeto" : m.r.extra === false ? "Peça do projeto" : "A conferir: projeto ou extra"]); else inf.push(["Situação", m.r.oq === "nao" ? (jaFeita(m.r) ? "Já estava feita antes da equipe" : "Não foi feito: " + motivoTxt(m.r)) : m.r.oq === "canib" ? "Posição canibalizada: a peça saiu daqui para outro local" : m.r.oq === "visto" ? (feita ? "Dano visto" : "Dano visto, não trocado") : "Aviso do líder"]);
      if(m.r.oq === "nao"){} else if(m.nega) inf.push(["Peça do projeto", "Não foi feita"]); else if(feita) inf.push(["Peça do projeto", "Está nas concluídas"]); if(!proj && q.tipo) inf.push(["Ponto marcado na planta", [q.tipo, q.lugar, q.codigo].filter(Boolean).join(" · ")]);
      inf.push(["Ocorrência", "OC " + c.x.n + ": " + (limpo(c.x.txt) || "sem texto")]); complL(m.r, m.x).forEach(function(z){ inf.push(z); });
      if(m.r.oq === "feitoem") inf.push(m.par ? c === m.ori ? ["Feita em outro local", lugar(m.loc)] : [m.r.extra === true ? "Ponto marcado" : "Peça no projeto", lugar(m.ori)] : ["Feita em outro local", semAba(m, localTxt(m.r))]);
      return { x: x, sec: f ? "servico" : m.r.oq !== "nao" ? "extra" : jaFeita(m.r) ? "jafeitas" : k.naoRel.some(function(z){ return z.ocs.indexOf(m) >= 0; }) ? "naofeitas" : "pendencias", tit: x && x.dados.legendaOriginal ? x.dados.legenda : loc ? "Local real da peça " + (m.r.extra === true ? "extra " : "") + "da OC " + m.ori.x.n + (m.r.extra !== true && pecaOc(m.ori).tipo ? " · " + pecaOc(m.ori).tipo : "") : titOc(m), tab: proj ? tabela([id]) : "", cods: proj ? [id] : loc && ido ? [ido] : [], onde: ondeOc(c, m), inf: inf }; };
    var itens = function(){
      var r = l.map(function(x){ return x.oc ? itemOc(k.ocs.filter(function(y){ return y.id === x.f.peca; })[0], x.oc, x) : itemPeca(x); }), com = {}; l.forEach(function(x){ if(x.oc) com[x.oc.id] = 1; });
      feitos.concat(avisos).forEach(function(m){ if(!com[m.id]) r.push(itemOc(m.ori || m, m, null)); }); return r; };
    var artigo = function(y, i, foto, mapas){ var d = y.x && y.x.dados, inf = (d && d.lado ? [["Foto", d.lado]] : []).concat(y.inf, varias && y.onde.length ? [["Aba da planta", virgulas(y.onde.map(function(w){ return abas[w.a]; }).filter(function(a, j, q){ return q.indexOf(a) === j; }))]] : [], d ? [d.quando ? ["Data da foto", dataCheia(d.quando)] : null, ["Arquivo", d.arquivo]].filter(Boolean) : []);
      return '<article class="item ' + y.sec + '" id="foto-' + ("00" + i).slice(-3) + '" data-arquivo="' + h(d ? d.arquivo : "") + '" data-lado="' + h((d && d.lado) || "") + '" data-codigos="' + h(y.cods.map(function(c){ return c.replace(/^peca-/, ""); }).join(" ")) + '">\n<figure>' + (foto ? '<img class="foto" loading="lazy" src="' + foto + '" alt="' + h(y.tit) + '">' : '<div class="vazio">Sem foto</div>') + '<figcaption class="legenda">' + h(y.tit) + '</figcaption></figure>\n<div class="infos">' + y.tab + '<dl>' + inf.map(function(q){ return '<div><dt>' + h(q[0]) + '</dt><dd>' + h(q[1]) + '</dd></div>'; }).join("") + '</dl></div>\n<div>'
        + mapas.map(function(src, j){ var w = y.onde[j]; return '<figure><img class="planta" loading="lazy" src="' + src + '" alt="Local na planta: ' + h(y.tit) + '"><figcaption>' + h((w.rot ? w.rot + " · " : "") + (varias ? "Aba " + abas[w.a] + " · " : "") + (w.ids.length ? "Planta do aplicativo, com a peça em destaque." : "Planta do aplicativo, com o ponto da ocorrência.")) + '</figcaption></figure>'; }).join("") + '</div>\n</article>\n'; };
    var solta = function(tit, id, linhas, cab_){ return '<section id="' + id + '"><h2>' + h(tit) + '</h2><div class="rola"><table><thead><tr>' + cab_.map(function(c){ return '<th>' + c + '</th>'; }).join("") + '</tr></thead><tbody>' + linhas.map(function(q){ return '<tr>' + q.map(function(v){ return '<td>' + h(v || "—") + '</td>'; }).join("") + '</tr>'; }).join("") + '</tbody></table></div></section>\n'; };
    var soDano = function(c){ return c.r.oq === "visto" && !c.feita; };
    var legenda = function(I){
      var vis = {}, sev = {}, r = [], usa = function(f){ return I.some(f); }; I.forEach(function(y){ y.cods.forEach(function(id){ var p = E.pecas[id] || {}, a = abaDa(id), s = a < 0 ? null : P[a].sig[id]; if(!s) return; if(!vis[p.i]) vis[p.i] = [s, /nível/i.test(p.n2 || "") || /\(\d+\)$/.test(s[0]), /^\(\d+\)x/.test(s[0])]; if(p.s && s[0]) sev[p.s] = s[1]; }); });
      Object.keys(vis).sort().forEach(function(t){ var v = vis[t]; r.push((v[0][0] ? '<b>' + h(v[0][0]) + '</b> ' : '<span class="simb" style="color:' + v[0][1] + '">●</span> ') + h(t) + (v[1] ? " (nível)" : v[2] ? " (quantidade)" : "")); });
      var bola = function(x){ return '<svg viewBox="-13 -13 26 26">' + x + '</svg>'; };
      r.push("Moldura verde: peça concluída", "Apagadas: outras peças perto do local"); if(usa(function(y){ return y.cods.length > 1; })) r.push('<span class="num">1</span> Peças da mesma foto, na ordem da tabela');
      if(usa(function(y){ return y.onde.some(function(w){ return w.marcas.some(function(m){ return m.t === "pino"; }); }); })) r.push(bola('<path transform="translate(0 11) scale(.85)" d="M0 0L-8.5 -15A13 13 0 1 1 8.5 -15Z" fill="#c2185b"/>') + "Ocorrência: serviço feito");
      if(usa(function(y){ return y.onde.some(function(w){ return w.marcas.some(function(m){ return m.t === "anel"; }); }); })) r.push(bola('<circle r="10" fill="#fff" stroke="#c2185b" stroke-width="3.5"/>') + "Ocorrência: ponto de origem, o serviço foi feito em outro local");
      if(usa(function(y){ return y.onde.some(function(w){ return w.marcas.some(function(m){ return m.t === "ponto"; }); }); })) r.push(bola('<circle r="11" fill="#d81b60"/>') + (g.naos.length ? "Ocorrência: aviso, dano visto ou peça não feita" : avisos.every(soDano) ? "Dano visto, não trocado" : "Ocorrência: aviso ou dano visto"));
      if(P.some(function(a){ return a.linhas.length || a.colunas.length; })) r.push("Letras e números soltos: referências impressas na planta");
      if(Object.keys(sev).length) r.push("Cor das letras = dano no projeto: " + Object.keys(sev).map(function(s){ return '<b style="color:' + sev[s] + '">' + h(s) + '</b>'; }).join(", "));
      return '<div class="leg"><h2>Símbolos da planta (os mesmos do aplicativo)</h2>' + r.map(function(x){ return '<div>' + x + '</div>'; }).join("") + '</div>'; };
    return prepararPlanta(k).then(function(r){
      P = r; var I = itens(), S = I.filter(function(y){ return y.sec === "servico"; }), X = I.filter(function(y){ return y.sec === "extra"; }), sec_ = function(n){ return I.filter(function(y){ return y.sec === n; }); }, tot = Object.keys(k.tipos).reduce(function(n, t){ return n + k.tipos[t].projeto; }, 0), feito = 0, nf = function(L){ var n = L.filter(function(y){ return y.x; }).length; return n ? " (" + plural(n, "foto", "fotos") + ")" : ""; };
      partes.push('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + h(["Entrega", nomeObra(o), o.codigo].filter(Boolean).join(" · ")) + '</title><style>' + CSS_HTML + '</style></head><body><main><header><h1>' + h(nomeObra(o)) + '</h1><p>' + h([o.codigo, E.env.lider ? "Líder: " + E.env.lider : "", pr ? "Peças concluídas " + (pr.de === pr.ate ? "em " + pr.de : "de " + pr.de + " a " + pr.ate) : ""].filter(Boolean).join(" · ")) + '</p><p><b>' + k.nPecas + " de " + tot + ' peças concluídas</b></p>\n<table class="qtd"><thead><tr><th>Peça</th><th>Projeto</th><th>Concluídas</th>' + (jaT ? '<th>Já estavam feitas</th>' : "") + '</tr></thead><tbody>'
        + Object.keys(k.tipos).sort().map(function(t){ return '<tr><td>' + h(t) + '</td><td>' + k.tipos[t].projeto + '</td><td>' + k.tipos[t].conc + '</td>' + (jaT ? '<td>' + (k.tipos[t].ja || "") + '</td>' : "") + '</tr>'; }).join("") + '</tbody></table>' + legenda(I) + '</header>\n');
      var bloco = function(L){ return L.reduce(function(ac, y){ return ac.then(function(){
        var ch = JSON.stringify(y.onde), mp = ch === ultima[0] ? Promise.resolve(ultima[1]) : y.onde.reduce(function(q, w){ return q.then(function(z){ return desenhar(P[w.a], w).then(function(s){ z.push(s); return z; }); }); }, Promise.resolve([]));
        return mp.then(function(m){ ultima = [ch, m]; return (y.x ? paraData(y.x.blob, /^image\//.test(y.x.blob.type) ? y.x.blob.type : "image/jpeg") : Promise.resolve("")).then(function(f){ feito++; partes.push(new Blob([artigo(y, feito, f, m)])); if(passo) passo(feito, I.length); }); }); }); }, Promise.resolve()); };
      if(S.length) partes.push('<section id="servico"><h2>Serviço feito' + nf(S) + '</h2>\n');
      return bloco(S).then(function(){ if(S.length) partes.push('</section>\n');
        var lin = function(id){ var p = dadosPonto(id); return [p.tipo, p.estrutura, p.nivel, p.codigo].concat(qt ? [p.quantidade] : []); }, qt = k.semFim.concat(k.naoRel.concat(k.jaRel).map(function(q){ return q.id; })).some(function(id){ return dadosPonto(id).quantidade > 1; }), cb = ["Peça", "Estrutura", "Nível", "Código"].concat(qt ? ["Qtd."] : []);
        if(k.semFim.length) partes.push(solta("Peças concluídas sem foto do DEPOIS" + (k.ditas.length === k.semFim.length ? ": o líder não registrou" : "") + " (" + somaIds(k.semFim) + ")", "semfoto", k.semFim.map(lin), cb));
        var linM = function(q){ var tx = q.ocs.filter(function(c){ return c.r.destino === "entra"; }).map(function(c){ return "OC " + c.x.n + ": " + limpo(c.x.txt); }).join(" / "); return lin(q.id).concat([[q.mot && !q.ja ? q.mot.charAt(0).toUpperCase() + q.mot.slice(1) : "", tx].filter(Boolean).join(" · ")]); }, pa = pendAuto(k);
        var jaS = k.soltas.filter(function(c){ return jaFeita(c.r); });
        /* tabela da seção e, logo abaixo, as fotos das ocorrências que explicam; o motivo não se repete nos avisos */
        var comFotos = function(html, n){ var L = sec_(n), fim = "</section>\n"; if(!html && !L.length) return Promise.resolve(); if(!html) html = '<section id="' + n + '"><h2>Outras informações do líder</h2>' + fim; partes.push(html.slice(0, -fim.length)); return bloco(L).then(function(){ partes.push(fim); }); };
        return comFotos(k.naoRel.length ? solta("Peças do projeto não feitas (" + somaIds(k.naoRel.map(function(q){ return q.id; })) + ")", "naofeitas", k.naoRel.map(linM), cb.concat("Motivo")) : "", "naofeitas").then(function(){
          return comFotos(k.jaRel.length + jaS.length ? solta("Já estavam feitas antes da equipe (" + (somaIds(k.jaRel.map(function(q){ return q.id; })) + jaS.length) + ")", "jafeitas", k.jaRel.map(linM).concat(jaS.map(function(c){ return ["Sem peça ligada", "", "", ""].concat(qt ? [""] : [], ["OC " + c.x.n + ": " + limpo(c.x.txt)]); })), cb.concat("Registro")) : "", "jafeitas"); }).then(function(){
          return comFotos(pa.length ? solta("Pendências", "pendencias", pa.map(function(q){ return [q.t, q.m.charAt(0).toUpperCase() + q.m.slice(1)]; }), ["O que falta", "Motivo"]) : "", "pendencias"); }); }).then(function(){
        if(X.length) partes.push('<section id="extra"><h2>Informação extra: ' + (avisos.every(soDano) ? "danos vistos pelo líder, não trocados" : "avisos do líder") + nf(X) + '</h2>\n');
        return bloco(X); }).then(function(){ if(X.length) partes.push('</section>\n'); partes.push('</main></body></html>\n'); return new Blob(partes, { type: "text/html" }); });
    });
  }
  /* o HTML é a entrega principal. Se este aparelho não der conta dele, o resto do pacote sai assim mesmo e a tela diz que faltou */
  function montarPacote(o, passo, passoH){
    var k = contas(o), l = listaFotos(k), d = l.map(function(x){ return x.dados; }), tx = function(s, t){ return new Blob([s], { type: t || "text/plain" }); };
    var falta = "";
    return (E.html ? montarHtml(o, k, l, passoH) : Promise.reject(new Error("a planta não está neste aparelho"))).catch(function(e){ falta = e.message || String(e); registro("entrega teste: HTML não saiu: " + falta); return null; }).then(function(H){
    var monta = function(H){ return zipar((H ? [{ nome: nomeHtml(o), blob: H }] : []).concat([{ nome: "1_texto_para_o_prompt.txt", blob: tx(textoPrompt(o, k)) }, { nome: "2_lista_de_fotos.csv", blob: tx(listaCsv(d)) },
      { nome: "3_lista_de_fotos.json", blob: tx(JSON.stringify({ obra: nomeObra(o), codigo: o.codigo || "", total: d.length, semDepois: k.semFim.map(dadosPonto), naoFeitas: k.naoRel.map(function(q){ var p = dadosPonto(q.id); if(q.mot) p.motivo = q.mot; return p; }), jaEstavamFeitas: k.jaRel.length ? k.jaRel.map(function(q){ return dadosPonto(q.id); }) : undefined, fotos: d }, null, 1)) }], l.map(function(x){ return { nome: "Fotos/" + x.dados.arquivo, blob: x.blob }; })), passo); };
    return !H ? monta(null) : monta(H).catch(function(e){ falta = e.message || String(e); registro("entrega teste: pacote com HTML falhou: " + falta); return monta(null); });
    }).then(function(z){ z.semHtml = falta; return z; });
  }
  /* sem as fotos neste aparelho, ou com envio posterior à finalização, vale o texto gravado no fechamento: não muda sem ninguém ver */
  function envioNovo(){ return !!(E.final && E.final.criado && E.env && E.env.confirmadoEm && Date.parse(E.env.confirmadoEm) > Date.parse(E.final.criado)); }
  function textoPrompt(o, k){
    if(E.fotos && (!envioNovo() || mexeu(k.s))) return textoPacote(o, k, separar(k));
    return E.textoAdm || (E.final && !mexeu(k.s) && E.final.resumo) || "Baixe as fotos para montar o texto.";
  }
  function temTexto(o){ return !!(E.fotos || E.textoAdm || (E.final && !mexeu(estado(o)) && E.final.resumo)); }
  function baixarPacote(o){
    if(E.ocupado) return;
    if(!fotosOk()){ if(semSinal()) return; ocupar(true, ""); buscarFotos().then(function(){ ocupar(false); if(E.obra === o && fotosOk()) baixarPacote(o); }); return; }
    ocupar(true, ""); aviso("Montando o pacote…", "");
    montarPacote(o, function(i, n){ if(i % 20 === 0 || i === n) aviso("Montando o pacote<br>" + i + " de " + n, "", null, i / n); }, function(i, n){ if(i % 5 === 0 || i === n) aviso("Montando o HTML<br>" + i + " de " + n, "", null, i / n); }).then(function(b){
      var a = document.createElement("a"), u = URL.createObjectURL(b); a.href = u; a.download = nomeArq("RELATORIO", o, ".zip"); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 60000);
      if(b.semHtml) aviso("<b>O pacote saiu sem o HTML.</b> " + h(b.semHtml) + ". Tente de novo ou use um computador.", "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]);
      else { aviso("✓ Pacote baixado (" + mb(b.size) + " MB). O HTML está dentro dele.", "ok"); avisoSome(6000); }
    }).catch(function(e){ aviso("<b>Não consegui montar o pacote.</b> " + h(e.message || e), "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); }).then(function(){ ocupar(false); });
  }
  /* 22/12: ocorrência revisada não é o mesmo que serviço no relatório */
  function contaOcs(k){ var g = separar(k), p = k.ocs.filter(function(c){ return c.par; }).length;
    return { n: k.nRev, serv: g.extras.length + g.duvida.length + g.feitos.length + g.mais.filter(function(q){ return /outro serviço/.test(q.t); }).length, naos: g.naos.length, avisos: g.canib.length + g.avisos.length, fora: g.fora.length, pares: p }; }
  function linhaOcs(k){ if(!k.ocs.length) return ""; var x = contaOcs(k);
    return '<div class="en-conta"><b>' + plural(x.n, "ocorrência revisada", "ocorrências revisadas") + '</b><span>→ ' + plural(x.serv, "serviço", "serviços") + ' · ' + plural(x.avisos, "aviso", "avisos") + (x.naos ? ' · ' + plural(x.naos, "não feita", "não feitas") : "") + ' · ' + x.fora + ' fora do relatório</span>' + (x.pares ? '<small>' + (x.pares === 1 ? "1 par de ocorrências conta como um registro só." : x.pares + " pares de ocorrências contam como um registro cada.") + '</small>' : "") + '</div>'; }
  function jaConta(c){ return c.r.extra === false && !!c.ori.feita; }
  function nCls(l, g, cls){ return l.reduce(function(n, c){ return n + qtdC(c); }, 0) + g.mais.filter(function(q){ return q.cls === cls; }).reduce(function(n, q){ return n + q.n; }, 0); }
  function pendTxt(k){ var p = k.s.pend, a = pendLinhas(k); if(a.length) return a.concat(p.tipo === "ha" ? String(p.txt || "").trim() || "Outras pendências, não descritas" : []).join("\n"); return p.tipo === "sem" ? "Sem pendências" : p.tipo === "ha" ? (String(p.txt || "").trim() || "Há, mas não descritas") : "Não informado"; }
  function separar(k){
    var l = k.ocs.filter(function(c){ return c.revisada && !c.junto; }), en = l.filter(function(c){ return c.r.destino === "entra"; }), f = function(t){ return en.filter(t); };
    return { extras: f(function(c){ return ehFeito(c.r) && c.r.extra === true; }), duvida: f(function(c){ return ehFeito(c.r) && c.r.extra === "?"; }), feitos: f(function(c){ return ehFeito(c.r) && !c.r.extra; }), canib: f(function(c){ return c.r.oq === "canib"; }),
             avisos: f(function(c){ return c.r.oq === "visto" || c.r.oq === "outro"; }), naos: f(function(c){ return c.r.oq === "nao"; }), duv2: f(function(c){ return c.r.extra !== "?" && mais(c).some(function(q){ return q.cls === "?"; }); }), mais: en.reduce(function(r, c){ return r.concat(mais(c)); }, []), fora: l.filter(function(c){ return c.r.destino === "fora"; }), sem: k.ocs.filter(function(c){ return !c.revisada && !c.junto && ((E.final && E.final.respostas && E.final.respostas.oc) || {})[c.id]; }) };
  }
  function tabelaQtd(k){
    var tem = Object.keys(k.tipos).some(function(t){ return k.tipos[t].projeto > k.tipos[t].conc + (k.tipos[t].ja || 0); }), ja = Object.keys(k.tipos).some(function(t){ return k.tipos[t].ja; });
    return '<table><tr><th>Peça</th><th>Na planta</th><th>Concluídas</th>' + (ja ? "<th>Já feitas</th>" : "") + (tem ? "<th>Faltam</th>" : "") + '</tr>' + Object.keys(k.tipos).sort().map(function(t){ var x = k.tipos[t], fa = x.projeto - x.conc - (x.ja || 0);
      return "<tr><td>" + h(t) + "</td><td>" + x.projeto + "</td><td>" + x.conc + "</td>" + (ja ? "<td>" + (x.ja || "") + "</td>" : "") + (tem ? "<td>" + (fa > 0 ? fa : "") + "</td>" : "") + "</tr>"; }).join("") + '</table>';
  }
  function listaOc(l, comTipo){ return l.length ? l.map(function(c){ var car = c.r.oq === "feitoem" && localTxt(c.r) && !c.junto;
      return '<div class="en-reg' + (car ? " en-reg-par" : "") + '"><div><b>' + h(nomeOc(c)) + '</b> <span class="en-sub">' + h([c.x.dia ? dia(c.x.dia) : "", comTipo ? (c.junto ? "Mesmo serviço da OC " + c.junto.x.n : destinoTxt(c.r)) : "", car ? "" : c.x.pecaRot || (c.x.peca ? rotPeca(c.x.peca) : "")].filter(Boolean).join(" · ")) + '</span>'
      + (car ? vinculo(c) + (c.par && jaConta(c) ? '<p class="en-sub">A peça já está nas quantidades. Não soma de novo.</p>' : "") + '<details class="en-orig"><summary>' + (c.par ? "Textos originais das ocorrências" : "Texto original da ocorrência") + '</summary>' + (c.par ? [c.ori, c.loc] : [c]).map(function(y){ return '<p>OC ' + h(y.x.n) + ' · ' + h(y.x.txt || "(sem texto)") + '</p>'; }).join("") + '</details>' : '<br>' + h(c.x.txt || "")) + '</div>'
      + (car ? "" : btFotos(c.id, c.fotos.length)) + '</div>'; }).join("") : '<p class="en-sub">Nenhum registro.</p>'; }
  function parte(t, corpo, sub){ return '<section><h3>' + t + '</h3>' + (sub ? '<p class="en-sub">' + sub + '</p>' : "") + corpo + '</section>'; }
  function relatorio(o, k){
    var g = separar(k), pr = periodo(k); E.texto = textoPacote(o, k, g);
    return linhaOcs(k) + parte("Quantidades", tabelaQtd(k) + '<p>' + (E.fotos ? (k.conc.length - k.semFim.length) + " de " + k.conc.length + " pontos com foto do DEPOIS" : "Fotos não conferidas neste aparelho") + (pr ? '<br>Concluídas de ' + pr.de + ' a ' + pr.ate : "") + '</p>',
        "Projeto e remanejamento juntos. As extras não estão somadas aqui, nem itens do Anexo B que não são peça na planta (calços, chumbadores).")
      + parte("Comentários especiais", '<p>' + (h(String(k.s.coment || "").trim()).replace(/\n/g, "<br>") || "Não informado") + '</p>')
      + (listaMot(k) ? parte("Peças não feitas", listaMot(k)) : "") + parte("Peças extras feitas", listaOc(g.extras.filter(function(c){ return !c.lote; })) + k.lotes.filter(function(L){ return L.cs.length; }).map(function(L){ return cartaoLoteAdm(k, L); }).join(""), "Fora do projeto.") + parte("Outros serviços feitos", listaOc(g.feitos), "Peça do projeto, no local ou em outro local.")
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
    g = separar(k); x = contaOcs(k); l = E.fotos ? listaFotos(k) : null; E.lista = l; E.linhas = l ? linhasFotos(l) : []; E.ocsTela = null; var nt = fotosTiradas().length + fotosNegadas(k).length;
    var sub = [g.duvida.length + g.duv2.length ? plural(g.duvida.length + g.duv2.length, "para classificar", "para classificar") : pd.length ? "Em correção" : "Dados conferidos", l ? plural(l.length, "foto", "fotos") : "Baixar neste aparelho", x.serv + x.avisos ? plural(x.serv, "serviço", "serviços") + (x.avisos ? " · " + plural(x.avisos, "aviso", "avisos") : "") : "Nenhuma", [g.sem.length ? g.sem.length + " sem resposta" : "", g.fora.length ? plural(g.fora.length, "ocorrência", "ocorrências") : "", nt ? plural(nt, "foto", "fotos") : ""].filter(Boolean).join(" · ") || "Nada", s.pend.tipo === "ha" || pendLinhas(k).length ? "Há pendências" : "Recados e pendências"];
    return '<div class="en-etapas en-cinco"><nav aria-label="Partes da entrega">' + ["Resumo", "Fotos", "Ocorrências", "Fora do relatório", "Observações"].map(function(t, j){
        return '<button type="button" data-sec="' + j + '" class="' + (j === E.sec ? "on" : "") + '"' + (j === E.sec ? ' aria-current="page"' : "") + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICO[j] + '"/></svg><span><b>' + t + '</b><small>' + h(sub[j]) + '</small></span></button>'; }).join("")
      + '</nav><article>' + (envioNovo() ? '<div class="en-falta">Chegou outro envio da planta depois da finalização. ' + (mexeu(s) ? "O texto já usa os dados desse envio." : "O texto continua o que o líder finalizou.") + '</div>' : "")
      + (velho(F, A) ? '<div class="en-falta en-velho en-linha en-entre"><span><b>O relatório pode estar desatualizado</b><br>Algo mudou depois que ele foi marcado como feito.</span><button type="button" class="en-link" data-mudou="1">Ver mudanças</button></div>' : "")
      + (pd.length ? '<div class="en-falta en-linha en-entre"><span><b>Em correção · ' + h(pd.map(function(p){ return p.rot; }).join(", ")) + '</b><br>Copiar e baixar voltam quando a correção chegar.</span><button type="button" class="en-link" id="en-pedidos">Ver pedidos</button></div>' : "")
      + [admResumo, admFotos, admOcs, admFora, admObs][E.sec](k, g, x, l) + '</article></div>';
  }
  function aguardando(){ return '<article class="en-folha"><h2>Aguardando envio do líder</h2><p>A entrega aparece aqui assim que o líder finalizar a obra.</p><div class="en-trilha"><div><i>1</i><b>Líder</b><span>Finaliza e envia a obra</span></div><div><i>2</i><b>Entrega recebida</b><span>A obra aparece como Nova</span></div><div><i>3</i><b>Relatório</b><span>O ADM acessa o material</span></div></div><div class="en-info">Nenhuma ação necessária agora.' + (E.env && E.env.confirmadoEm ? ' Último envio da planta: ' + h(quando(E.env.confirmadoEm)) + '.' : "") + '</div></article>'; }
  function admResumo(k, g, x, l){
    var s = k.s, pr = periodo(k), A = admDe(s), feito = A.feito, dv = g.duvida.concat(g.duv2), d = dv[0], pd = pedidos(s).length, tv = d || pd ? "" : travado(E.obra, k), vl = velho(E.final || { finalizada: s.finalizada }, A), ult = A.hist.filter(muda).sort(function(a, b){ return a.em < b.em ? 1 : -1; })[0];
    return '<div class="en-linha en-entre"><h2>' + (d ? "Falta classificar" : pd ? "Em correção" : tv ? "Falta resolver" : vl ? "Relatório feito · versão anterior" : feito ? "Relatório feito" : "Pronta para o relatório") + '</h2>' + (d ? '<span class="en-selo ambar">' + plural(dv.length, "restante", "restantes") + '</span>' : pd ? '<span class="en-selo ambar">' + plural(pd, "pedido", "pedidos") + '</span>' : tv ? "" : vl ? selo("Versão anterior", true) : selo(feito ? "✓ Concluído" : "✓ Pronta para o prompt")) + '</div>'
      + (tv ? '<div class="en-falta">' + h(tv) + '</div>' : "") + (d ? classificar(d, dv.length) : "")
      + (d || pd || tv || feito ? "" : '<p class="en-frase">Não falta nada seu aqui. <b>1.</b> Copie o texto para o prompt. <b>2.</b> Baixe o HTML e as fotos. <b>3.</b> No fim, marque o relatório como feito.</p>')
      + '<div class="en-nums en-n3">' + [[k.nPecas + " de " + Object.keys(k.tipos).reduce(function(n, t){ return n + k.tipos[t].projeto; }, 0), "peças do projeto feitas"], [x.serv, x.serv === 1 ? "serviço das ocorrências" : "serviços das ocorrências"], [l ? l.length : "—", l ? "fotos no relatório" : "fotos por baixar"]].map(function(n){ return '<div><strong>' + n[0] + '</strong><span>' + n[1] + '</span></div>'; }).join("") + '</div>'
      + fatos(k)
      + (E.volta.length ? '<div class="en-info">' + plural(E.volta.length, "foto retirada voltou", "fotos retiradas voltaram") + ' ao relatório, porque virou a única do item.</div>' : "")
      + '<div class="en-meta"><div><span>Envio do líder</span><b>' + h(s.finalizada.por + " · " + quando(s.finalizada.em)) + '</b></div><div><span>Líder da obra</span><b>' + h(E.env.lider || "Não informado") + '</b></div><div><span>Execução</span><b>' + (pr ? pr.de + (pr.de === pr.ate ? "" : " a " + pr.ate) : "Não informado") + '</b></div></div>'
      + (ult || E.dif.length ? '<div class="en-info en-linha en-entre"><span><b>' + (ult && !(E.dif.length && s.finalizada.em >= ult.em) ? "Atualizada · " + h(ult.rot || ult.item) + '</b><br>' + h(ult.para + " · " + ult.por + " · " + quando(ult.em)) : "O líder finalizou de novo</b><br>" + plural(E.dif.length, "mudança", "mudanças") + " · " + h(quando(s.finalizada.em))) + '</span><button type="button" class="en-link" data-mudou="1">Só o que mudou</button></div>' : "")
      + '<p><b class="en-ok">✓ Conferido pelo líder</b><br><span class="en-sub">' + (E.fotos ? (k.conc.length - k.semFim.length) + " de " + k.conc.length + " pontos com DEPOIS · " : "") + plural(x.n, "ocorrência revisada", "ocorrências revisadas") + " · " + h(s.pend.tipo === "sem" && !pendLinhas(k).length ? "sem pendências" : s.pend.tipo === "ha" || pendLinhas(k).length ? "há pendências" : "pendências não informadas") + '</span></p>'
      + '<h3>Quantidades por tipo</h3>' + tabelaQtd(k) + '<p class="en-sub">Um ponto da planta pode reunir várias peças. Projeto e remanejamento juntos. Extras não somam aqui, nem calços e chumbadores que não são peça na planta.</p>'
      + (feito ? '<div class="' + (vl ? "en-info" : "en-tudo") + ' en-linha en-entre"><span>✓ Relatório feito · ' + h(feito.por + " · " + quando(feito.em)) + '</span><button type="button" class="en-link" id="en-reabrir">Desfazer para todos</button></div>' : "")
      + (d || pd || (feito && !vl) ? "" : '<div class="en-pe"><button type="button" class="en-bt sec" id="en-feito">' + (vl ? "Marcar nova versão como feita" : "Marcar relatório como feito") + '</button></div>');
  }
  /* peças que não foram feitas, com o motivo que o líder deu. sem = só as que não têm cartão próprio (não estavam marcadas na planta) */
  /* o que o ADM precisa saber, em frases (28/12). O código da peça só aparece ao abrir "Ver quais". Nada aqui muda o texto do prompt */
  function porTipo(ids){ var t = {}; ids.forEach(function(id){ var x = dadosPonto(id).tipo || "Peça"; t[x] = (t[x] || 0) + ((E.pecas[id] || {}).q || 1); }); return virgulas(Object.keys(t).sort().map(function(x){ return x + " (" + t[x] + ")"; })); }
  function fato(n, tit, exp, itens){ return '<details class="en-grp en-fato"><summary><i>' + n + '</i><span><b>' + h(tit) + '</b><small>' + h(exp) + '</small></span><em>Ver quais</em></summary><ul class="en-lista">' + itens.join("") + '</ul></details>'; }
  function fatos(k){
    var soma = function(l){ return somaIds(l); }, dito = function(q){ return (q.ocs || []).map(function(c){ return '<br><span class="en-sub">O líder escreveu na ocorrência ' + h(c.x.n) + ': “' + h(limpo(c.x.txt) || "sem texto") + '”</span>'; }).join(""); };
    var linha = function(id, q){ var p = dadosPonto(id), nf = q && q.marc && E.fotos ? fotosDe(id).length : 0; return '<li><span><b>' + h(localP(p)) + (p.quantidade > 1 ? " · " + p.quantidade + " peças" : "") + '</b><br><span class="en-sub">Código na planta: ' + h(subP(p)) + '</span>' + (q ? dito(q) : "") + (nf ? '<br>' + btFotos(id, nf) : "") + '</span>' + (q && q.marc ? '<button type="button" class="en-link" data-feita="' + h(id) + '">Contar como feita</button>' : "") + '</li>'; };
    var g = {}, o = [], t = [], ids = function(l){ return l.map(function(q){ return q.id; }); }, n;
    k.naoRel.forEach(function(q){ var m = q.mot || ""; if(!g[m]) o.push(g[m] = { m: m, l: [] }); g[m].l.push(q); });
    o.forEach(function(z){ n = soma(ids(z.l)); t.push(fato(n, (n === 1 ? "peça do projeto não foi feita" : "peças do projeto não foram feitas"), "Motivo: " + (z.m || "o que o líder escreveu na ocorrência") + ". " + porTipo(ids(z.l)) + ".", z.l.map(function(q){ return linha(q.id, q); }))); });
    if(k.jaRel.length){ n = soma(ids(k.jaRel)); t.push(fato(n, n === 1 ? "peça já estava pronta quando a equipe chegou" : "peças já estavam prontas quando a equipe chegou", "Não conta como serviço da equipe nem como falta. " + porTipo(ids(k.jaRel)) + ".", k.jaRel.map(function(q){ return linha(q.id, q); }))); }
    k.lotes.forEach(function(L){ if(L.faltam) t.push('<div class="en-grp en-fato"><p><i>' + L.faltam + '</i><span><b>' + h("de " + L.ids.length + (L.faltam === 1 ? " não foi registrado · " : " não foram registrados · ") + L.nome) + '</b><small>' + h(L.m && motOk(L.m) ? "Motivo: " + motivoTxt(L.m) + "." : "Sem motivo informado.") + '</small></span></p></div>'); });
    if(k.semFim && k.semFim.length){ n = soma(k.semFim); t.push(fato(n, n === 1 ? "peça foi feita, mas está sem a foto do depois" : "peças foram feitas, mas estão sem a foto do depois", (k.ditas.length === k.semFim.length ? "O líder avisou que não tem a foto, e o texto já diz isso. " : "") + porTipo(k.semFim) + ".", k.semFim.map(function(id){ return linha(id); }))); }
    return t.length ? '<h3 class="en-saber">O que você precisa saber</h3><p class="en-sub">Tudo isto já está no texto do prompt. Abra só se quiser ver a peça.</p>' + t.join("") : ""; }
  function listaMot(k, sem){ var bl = function(l, tit){ l = l.filter(function(q){ return !sem || !q.marc; }); if(!l.length) return ""; var g = {}, o = []; l.forEach(function(q){ var c = q.ocs[0], x = q.mot + (c ? "|" + c.id : ""); if(!g[x]) o.push(g[x] = { m: q.mot, ocs: q.ocs, ids: [] }); g[x].ids.push(q.id); });
      return '<details class="en-grp"' + (l.length < 9 ? " open" : "") + '><summary>' + tit + ' <span class="en-ct">' + somaIds(l.map(function(q){ return q.id; })) + '</span></summary>' + o.map(function(z){ return '<p class="en-mot-l"><b>' + h(z.m ? z.m.charAt(0).toUpperCase() + z.m.slice(1) : "Motivo no texto") + '</b><br>' + z.ids.map(function(id){ return h(rotQ(id)); }).join("<br>") + z.ocs.map(function(c){ return '<br><span class="en-sub">OC ' + h(c.x.n + ": " + (limpo(c.x.txt) || "sem texto")) + '</span>'; }).join("") + '</p>'; }).join("") + '</details>'; };
    return bl(k.naoRel, "Peças não feitas e o motivo") + bl(k.jaRel, "Já estavam feitas antes da equipe"); }
  /* uma por vez; o toque grava e abre a próxima */
  function classificar(d, n){
    var pt = d.r.extra === "?" ? "extra" : d.r.qx === "?" ? "qx" : "s2", per = pt === "extra" ? "Essa peça é do projeto?" : pt === "qx" ? "A quantidade a mais (" + (d.r.qt - baseQ(d.x, d.r)) + ") é do projeto?" : "O outro serviço (" + nomeP(d.r.s2) + ") é do projeto?", ce = complTxt(d.r, d.x);
    return '<div class="en-painel"><div class="en-linha en-entre"><b class="en-rosa">' + h(nomeOc(d) + " · " + ondeTxt(d)) + '</b><span class="en-selo ambar">O líder marcou “Não sei”</span></div><p>' + h(d.x.txt || "") + '</p>' + (ce ? '<p class="en-sub">' + h(ce) + '</p>' : "")
      + (!E.fotos ? semFotos() : localTxt(d.r) ? vinculo(d) : '<div class="en-evid">' + fotosOc(d) + '<div class="en-onde-m"><div class="en-mapa" data-mapa="oc" data-id="' + h(d.id) + '"></div></div></div>')
      + '<h3>' + h(per) + '</h3><div class="en-oq en-dois2"><button type="button" data-adm-x="0" data-parte="' + pt + '" data-id="' + h(d.id) + '"><b>Do projeto</b><small>mesmo que tenha mudado de lugar</small></button><button type="button" data-adm-x="1" data-parte="' + pt + '" data-id="' + h(d.id) + '"><b>Extra</b><small>fora do projeto</small></button></div><p class="en-sub">' + (n > 1 ? "O toque grava a resposta e abre a próxima." : "O toque grava a resposta. É a última.") + '</p></div>';
  }
  function semFotos(){ return '<div class="en-envio"><h3>Fotos ainda não baixadas neste aparelho</h3><p>Baixe uma vez para ver as fotos aqui e montar o pacote.</p><button type="button" class="en-bt" id="en-buscar">Baixar fotos' + (E.plano && E.plano.bytes ? " (" + mb(E.plano.bytes) + " MB)" : "") + '</button></div>'; }
  /* lista: uma linha por foto em grupo, por ponto e por serviço de ocorrência; carrega mais ao rolar */
  function localP(p){ return [p.tipo || "Peça", p.estrutura ? "Estrutura " + p.estrutura : "", p.nivel ? "Nível " + p.nivel : ""].filter(Boolean).join(" · "); }
  function subP(p){ return [p.codigo, p.area && nomesAreas().length > 1 ? "Aba " + p.area : ""].filter(Boolean).join(" · "); }
  function exigeFoto(c){ return ehFeito(c.r) && c.r.destino === "entra" && (c.r.extra === true || c.r.extra === "?" || c.r.qx === true || c.r.qx === "?" || s2SemFoto(c.r, 0)); }
  function rotTipo(c){ return !ehFeito(c.r) ? (c.r.oq === "canib" ? "Posição canibalizada" : c.r.oq === "nao" ? (jaFeita(c.r) ? "Já estava feita" : "Não foi feito") : "Aviso") : (c.r.oq === "feitoem" ? "Feita em outro local" : c.r.extra === true ? "Peça extra" : c.r.extra === "?" ? "Falta classificar" : "Peça do projeto") + (c.r.oq === "feitoem" && c.r.extra === true ? " · extra" : ""); }
  /* peça a que a ocorrência está ligada: tipo, lugar e código */
  function pecaOc(c){ var id = c.x.peca, p = E.pecas[id], l; if(p){ p = dadosPonto(id); return { tipo: p.tipo || "", lugar: [p.estrutura ? "Estrutura " + p.estrutura : "", p.nivel ? "Nível " + p.nivel : ""].filter(Boolean).join(" · "), codigo: p.codigo }; }
    l = String(c.x.pecaRot || "").replace(/^[A-Z0-9]{1,6} — /, "").split(" · ").filter(function(x){ return x && !/^aba /i.test(x); }); return { tipo: l[0] || "", lugar: l.slice(1).join(" · "), codigo: "" }; }
  /* na extra, o tipo da peça ligada é só o ponto de referência (a extra pode ser outra peça): entra na linha de baixo, não no título */
  function titOc(c){ var q = pecaOc(c.ori || c), ex = c.r.extra === true && ehFeito(c.r), n = c.r.oq === "visto" ? (c.feita ? "Dano visto" : "Dano visto, não feito") : rotTipo(c); return [n, ex ? "" : q.tipo, q.lugar].filter(Boolean).join(" · "); }
  function subOc(c){ var q = pecaOc(c.ori || c), ex = c.r.extra === true && ehFeito(c.r); return [nomeOc(c), ex && q.tipo ? "no ponto: " + q.tipo + (q.codigo ? " " + q.codigo : "") : q.codigo].filter(Boolean).join(" · "); }
  function yOc(c){ return { k: "oc", id: c.id, item: nomeOc(c), tipo: "Ocorrências", tit: titOc(c), sub: subOc(c), f: (E.lista || []).filter(function(x){ return x.oc && x.oc.id === c.id; }), gs: null }; }
  function linhasFotos(l){
    var m = {}, r = [], gs = [], g = {}, peca = function(id, p){ if(!m[id]){ m[id] = { k: "peca", id: id, item: p.codigo, tipo: p.tipo || "Peça", tit: localP(p), sub: subP(p), q: p.quantidade, p: p, f: [], gs: [] }; r.push(m[id]); } return m[id]; };
    l.forEach(function(x){
      if(x.oc){ if(!m[x.oc.id]) r.push(m[x.oc.id] = yOc(x.oc)); return; }
      if(!x.grupo){ peca(x.ids[0], x.dados.pontos[0]).f.push(x); return; }
      var y = g[x.grupo]; if(!y){ y = g[x.grupo] = { k: "grupo", id: x.grupo, item: /^G\d+$/.test(x.grupo) ? "Grupo " + +x.grupo.slice(1) : "Foto de " + x.ids.length + " peças", tipo: "Fotos em grupo", ps: [], f: [], gs: null }; y.tit = y.item; gs.push(y); }
      y.f.push(x); x.ids.forEach(function(id, i){ if(!y.ps.some(function(q){ return q.id === id; })) y.ps.push({ id: id, p: x.dados.pontos[i] }); var z = peca(id, x.dados.pontos[i]); if(z.gs.indexOf(y) < 0) z.gs.push(y); }); });
    gs.forEach(function(y){ var t = {}; y.ps.forEach(function(q){ t[q.p.tipo || "Peça"] = 1; }); y.sub = Object.keys(t).join(" e "); });
    gs.sort(function(a, b){ return a.item < b.item ? -1 : 1; }); var ord = function(y){ return (y.k === "oc" ? "2" : "1") + y.tipo; };
    return gs.concat(r.map(function(y, i){ return [ord(y), i, y]; }).sort(function(a, b){ return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]; }).map(function(z){ return z[2]; }));
  }
  function admFotos(k, g, x, l){
    if(!l) return '<h2>Fotos</h2>' + semFotos();
    var tp = E.linhas.map(function(y){ return y.tipo; }).filter(function(t, i, a){ return a.indexOf(t) === i; }); if(tp.indexOf(E.tipoF) < 0) E.tipoF = "";
    return '<h2>Fotos</h2><p class="en-sub">' + plural(l.length, "foto", "fotos") + ' no relatório. Toque para ver a foto e o local.</p><div class="en-filtro"><input type="search" id="en-f-busca" aria-label="Buscar" placeholder="Buscar código, estrutura ou OC" value="' + h(E.busca) + '"><select id="en-f-tipo" aria-label="Mostrar"><option value="">Tudo</option>'
      + tp.map(function(t){ return '<option' + (t === E.tipoF ? " selected" : "") + '>' + h(t) + '</option>'; }).join("") + '</select></div><div id="en-grade"></div>';
  }
  function capa(y){ var l = y.f.length ? y.f : fotosY(y), u = function(t){ var q = l.filter(function(x){ return x.dados.lado === t; }); return q[q.length - 1]; }, a = u("ANTES"), d = u("DEPOIS"); return a || d ? [a, d].filter(Boolean) : l.slice(0, 2); }
  function cartaoF(y, i){ var v = capa(y), n = y.f.length || fotosY(y).length, itens = [y.item].concat(y.f.map(function(x){ return x.nome; }));
    return '<button type="button" class="en-card" data-ver="' + i + '"><span class="en-card-f">' + v.map(function(x){ return '<span><img alt="" data-n="' + (E.lista || []).indexOf(x) + '"><small>' + ladoF(x) + '</small></span>'; }).join("") + '</span><span class="en-card-t"><b>' + h(y.tit) + '</b><small>' + h(y.sub) + '</small>'
      + (y.q > 1 ? '<em>' + y.q + ' peças neste ponto</em>' : "") + (y.k === "grupo" ? '<em>' + plural(y.ps.length, "peça", "peças") + '</em>' : "") + (y.gs && y.gs.length ? '<em>' + (y.f.length ? "Também no " : "Foto no ") + h(y.gs.map(function(g){ return g.tit; }).join(" e ")) + '</em>' : "") + (n > v.length ? '<em>' + n + ' fotos</em>' : "") + (emCorrecao(itens) ? CORR : "") + '</span></button>'; }
  function grade(){
    var cx = $e("en-grade"); if(!cx) return; var q = E.busca.trim().toLowerCase(), ant = "", tx = function(y){ return (y.item + " " + y.tit + " " + y.sub + (y.ps ? " " + y.ps.map(function(p){ return subP(p.p) + " " + localP(p.p); }).join(" ") : "")).toLowerCase(); };
    var r = E.seq = E.linhas.filter(function(y){ return (!E.tipoF || y.tipo === E.tipoF) && (!q || tx(y).indexOf(q) >= 0); }), ng = r.filter(function(y){ return y.k === "grupo"; }).length, v = r.slice(ng, ng + E.mostra), aberto = false;
    cx.innerHTML = (ng ? '<h3>Fotos em grupo · ' + ng + '</h3><div class="en-cards en-gr">' + r.slice(0, ng).map(cartaoF).join("") + '</div>' : "")
      + v.map(function(y, i){ var t = y.tipo !== ant ? (aberto ? '</div>' : "") + '<h3>' + h(y.tipo) + ' · ' + r.filter(function(z){ return z.tipo === y.tipo; }).length + '</h3><div class="en-cards">' : ""; ant = y.tipo; aberto = true; return t + cartaoF(y, ng + i); }).join("") + (aberto ? '</div>' : "")
      + (r.length - ng > v.length ? '<button type="button" class="en-bt sec" id="en-mais">Mostrar mais · faltam ' + (r.length - ng - v.length) + '</button>' : r.length ? "" : '<p class="en-sub">Nada encontrado.</p>');
    cx.querySelectorAll("img[data-n]").forEach(function(im){ var x = E.lista[+im.getAttribute("data-n")]; if(x && x.blob){ var u = URL.createObjectURL(x.blob); URLS.push(u); im.src = u; } });
    ligarItens(cx); var b = $e("en-mais"); if(b) b.onclick = function(){ E.mostra += 20; grade(); };
  }
  function fotosOc(c){ return c.fotos.length ? '<div class="en-minis">' + c.fotos.map(function(f){ return mini(f, etapaFoto(f) || "Foto", "OC " + c.x.n + " · " + (c.x.txt || "")); }).join("") + '</div>' : '<p class="en-sub">' + (E.fotos ? "Sem foto." : "Fotos ainda não baixadas.") + '</p>'; }
  function tipoOc(c){ return c.r.oq === "canib" ? "Canibalizadas" : c.r.oq === "nao" ? "Não feitas" : !ehFeito(c.r) ? "Avisos" : c.r.oq === "feitoem" ? "Outro local" : c.r.extra === true ? "Extras" : c.r.extra === "?" ? "A classificar" : "No projeto"; }
  function admOcs(k, g, x){
    var l = g.extras.concat(g.duvida, g.feitos, g.naos, g.canib, g.avisos), nomes = ["Extras", "Outro local", "No projeto", "A classificar", "Não feitas", "Canibalizadas", "Avisos"].filter(function(n){ return l.some(function(c){ return tipoOc(c) === n; }); });
    if(!l.length) return '<h2>Nenhuma ocorrência no relatório</h2><p class="en-sub">As quantidades e as fotos estão no Resumo e em Fotos.</p>';
    if(nomes.indexOf(E.ocF) < 0) E.ocF = "";
    return '<h2>Ocorrências justificadas</h2><p class="en-sub">' + plural(x.serv, "serviço", "serviços") + (x.avisos ? " · " + plural(x.avisos, "aviso", "avisos") : "") + (x.pares ? ". Um par de ocorrências conta como um serviço só." : "") + '</p><div class="en-filtros">' + [""].concat(nomes).map(function(n){ return '<button type="button" data-ocf="' + n + '" class="' + (E.ocF === n ? "on" : "") + '">' + (n || "Todas") + '</button>'; }).join("") + '</div>'
      + (E.ocsTela = nomes.filter(function(n){ return !E.ocF || n === E.ocF; }).reduce(function(r, n){ return r.concat(l.filter(function(c){ return tipoOc(c) === n; })); }, [])).map(function(c, i, a){ if(!c.lote) return cartaoOc(c); if(a.filter(function(q){ return q.lote === c.lote; })[0] !== c) return ""; return cartaoLoteAdm(k, c.lote); }).join("");
  }
  function cartaoLoteAdm(k, L){ var cs = L.cs.filter(function(c){ return c.r.destino === "entra"; });
    return '<div class="en-just"><h3>' + h(cs.length + " de " + L.ids.length + " · " + L.nome) + '</h3><p class="en-sub en-oc-n">' + h([cs[0] && cs[0].r.extra === true ? "Extras, fora do projeto" : "Do projeto", L.esp, "OC " + virgulas(cs.map(function(c){ return c.x.n; }))].filter(Boolean).join(" · ")) + '</p>' + (L.faltam && L.m ? '<p class="en-sub">' + L.faltam + ' sem registro: ' + h(motivoTxt(L.m)) + '</p>' : "") + '<button type="button" class="en-bt sec" data-lote-ver="' + h(L.k) + '">Ver ' + plural(cs.length, "foto", "fotos") + ' e locais</button></div>'; }
  function cartaoOc(c){ var lugar = localTxt(c.r) && c.r.oq === "feitoem", nm = nomeOc(c);
    return '<div class="en-just"><h3><button type="button" class="en-cod" data-item="' + h(nm) + '">' + h(titOc(c)) + ' ›</button>' + (emCorrecao(nm) ? CORR : "") + '</h3><p class="en-sub en-oc-n">' + h(subOc(c)) + '</p>'
      + (c.par ? [c.ori, c.loc] : [c]).map(function(y){ return '<p class="en-sub">' + (c.par ? "OC " + h(y.x.n) + " · " : "Líder · ") + h(String(y.x.txt || "").trim() || "sem texto") + '</p>'; }).join("") + (c.r.oq === "nao" ? '<p><b>Motivo:</b> ' + h(motivoTxt(c.r)) + '</p>' : complTxt(c.r, c.x) ? '<p>' + complL(c.r, c.x).map(function(q){ return '<b>' + h(q[0]) + ':</b> ' + h(q[1]); }).join("<br>") + '</p>' : "")
      + (lugar ? vinculo(c) + (c.par && jaConta(c) ? '<p class="en-sub">A peça já está nas quantidades. Não soma de novo.</p>' : "") : fotosOc(c)) + (c.r.destino === "fora" ? '<p><b>Por que está fora:</b> ' + (c.r.oq === "visto" ? "a equipe só viu o dano e avisou. Não fez o serviço." : "ficou marcada para não entrar no relatório.") + '</p><button type="button" class="en-bt sec" data-inclui="' + h(c.id) + '">Incluir ocorrência</button>' : "") + '</div>'; }
  /* fotos da ficha de peça não feita: ficam fora do pacote, mas à vista de quem decide */
  function fotosNegadas(k){ var v = {}, l = []; if(E.fotos) k.naoFeitas.forEach(function(q){ fotosDe(q.id).forEach(function(f){ if(!v[f.nome] && !pecasF(f).some(function(z){ return k.conc.indexOf(z) >= 0; })){ v[f.nome] = 1; l.push({ f: f, id: q.id }); } }); }); return l; }
  function admFora(k, g){ var ft = fotosTiradas(), A = admDe(k.s), fn = fotosNegadas(k);
    return '<h2>Fora do relatório</h2><div class="en-info"><b>São registros do líder que não contam como serviço da equipe.</b> Não entram no texto nem no HTML. Ficam aqui só para você conferir; se estiver certo, não precisa fazer nada.</div>' + (g.sem.length ? '<h3>Sem resposta · ' + g.sem.length + '</h3>' + g.sem.map(function(c){ return '<div class="en-just"><h3>' + h([pecaOc(c).tipo, pecaOc(c).lugar].filter(Boolean).join(" · ") || "Ocorrência") + '</h3><p class="en-sub en-oc-n">OC ' + h(c.x.n) + '</p><p class="en-sub">Líder · ' + h(String(c.x.txt || "").trim() || "sem texto") + '</p>' + fotosOc(c) + '<div class="en-linha"><button type="button" class="en-bt" data-inclui="' + h(c.id) + '">Responder</button><button type="button" class="en-bt sec" data-defora="' + h(c.id) + '">Deixar de fora</button></div></div>'; }).join("") : "") + (g.fora.length ? '<h3>Ocorrências deixadas de fora · ' + g.fora.length + '</h3><p class="en-sub">Se alguma deveria estar no relatório, toque em Incluir ocorrência.</p>' + g.fora.map(cartaoOc).join("") : "")
      + (ft.length ? '<h3>Fotos retiradas · ' + ft.length + '</h3><div class="en-tiradas">' + ft.map(function(f){ var q = E.tir[f.nome]; return '<div class="en-tirada"><div class="en-minis">' + mini({ blob: f.blob, nome: null, quando: f.quando }, f.alvo === "oc" ? etapaFoto(f) || "Foto" : f.alvo === "ini" ? "ANTES" : "DEPOIS", rotTirada(f)) + '</div><div><b>' + h(rotTirada(f)) + '</b><small>' + h(q.por + " · " + quando(q.em)) + '</small><button type="button" class="en-bt sec" data-devolve="' + h(f.nome) + '">Devolver ao relatório</button></div></div>'; }).join("") + '</div>' : "") + (fn.length ? '<h3>Fotos de peças que saíram da conta · ' + fn.length + '</h3><p class="en-sub">O líder marcou a peça na planta, mas depois disse que a equipe não fez esse serviço. Por isso as fotos não vão. Se a peça voltar, elas voltam junto.</p><div class="en-tiradas">' + fn.map(function(y){ return y.id; }).filter(function(id, i, l){ return l.indexOf(id) === i; }).map(function(id){ var p = dadosPonto(id), w = k.jaRel.concat(k.naoRel).filter(function(q){ return q.id === id; })[0] || {}; return '<div class="en-tirada"><div class="en-minis">' + fn.filter(function(y){ return y.id === id; }).map(function(y){ return mini({ blob: y.f.blob, nome: null, quando: y.f.quando }, y.f.alvo === "ini" ? "ANTES" : "DEPOIS", rotPeca(id)); }).join("") + '</div><div><b>' + h(localP(p)) + '</b><p>' + h(w.ja ? "Já estava pronta quando a equipe chegou." : "Não foi feita" + (w.mot ? ": " + w.mot : "") + ".") + '</p><small>Código na planta: ' + h(subP(p)) + '</small></div></div>'; }).join("") + '</div>' : "") + (g.fora.length || ft.length || g.sem.length || fn.length ? "" : '<p>Nada ficou de fora.</p>'); }
  function admObs(k){ return '<h2>Observações</h2><h3>Pendências</h3><p>' + h(pendTxt(k)).replace(/\n/g, "<br>") + '</p><h3>Comentários especiais do líder</h3><p>' + (h(String(k.s.coment || "").trim()).replace(/\n/g, "<br>") || "Não informado") + '</p>'; }
  var FLECHA = '<svg class="en-flecha" viewBox="0 0 70 30" aria-hidden="true"><path d="M4 15H62M49 4L63 15L49 26"/></svg>';
  /* ---- Retorno 7: foto com o local, foto em grupo, tirar foto, pedido com antes e depois ---- */
  var CORR = '<span class="en-selo ambar">Em correção</span>';
  function emCorrecao(itens){ itens = [].concat(itens); return pedidos(estado(E.obra)).some(function(p){ return itens.indexOf(p.item) >= 0; }); }
  /* quem encerra pedido à mão: conta com "corrige": true na lista de acessos do teste (nenhum nome ou e-mail no código) */
  function corrigePorCodigo(){ try{ var u = String((conta() || {}).username || "").toLowerCase(), a = EXTRAS.acessosArquivo || {};
    return !!u && (a.adms || []).concat(a.lideres || []).some(function(p){ return p.corrige === true && String(p.email || "").toLowerCase() === u; }); }catch(e){ return false; } }
  function janela(tit, corpo, cls, extra){
    fecharLocal(); var m = document.createElement("div"); m.id = "en-modal"; m.className = cls || "";
    m.innerHTML = '<div role="dialog" aria-modal="true" aria-label="' + h(tit) + '"><div class="en-linha en-entre en-m-topo"><h2>' + h(tit) + '</h2><span class="en-linha">' + (extra || "") + '<button type="button" class="en-link" id="en-m-cancelar">Fechar</button></span></div>' + (typeof corpo === "function" ? corpo() : corpo) + '</div>';
    m.style.setProperty("--o", (E.toque || [50, 50]).map(function(x){ return Math.round(x) + "%"; }).join(" "));
    $e("entrega").appendChild(m); $e("en-m-cancelar").onclick = fecharLocal; m.onclick = function(e){ if(e.target === m) fecharLocal(); };
    ligarMinis(m, 0); m.querySelectorAll("[data-ver-par]").forEach(function(x){ x.onclick = function(){ verPar(x.getAttribute("data-ver-par")); }; }); m.querySelectorAll("[data-mapa]").forEach(mapa); return m;
  }
  /* antes e depois de uma correção por código, com o que ela traz: número, dois recortes ou a foto */
  function difH(m){
    var dois = function(a, b, ta, tb){ var q = function(t, id, tx){ return '<div><b>' + t + '</b><p class="en-sub">' + h(tx) + '</p>' + (E.pecas[id] ? '<div class="en-onde-m"><div class="en-mapa" data-mapa="peca" data-id="' + h(id) + '"></div></div>' : "") + '</div>'; };
      return '<div class="en-dois-l en-dif">' + q("Antes", a, ta) + FLECHA + q("Agora", b, tb) + '</div>'; }, lista = function(x){ return [].concat(x || []); }, nm = function(l){ return lista(l).map(rotPeca).join("; ") || "—"; };
    if(m.tipo === "quantidade") return '<p class="en-num-dif">Quantidade · ' + h(m.de) + ' → ' + h(m.para) + '</p>';
    if(m.tipo === "peca" || m.tipo === "foto") return lista(m.de).length === 1 && lista(m.para).length === 1 ? dois(lista(m.de)[0], lista(m.para)[0], nm(m.de), nm(m.para)) : '<p>Antes · ' + h(nm(m.de)) + '</p><p><b>Agora · ' + h(nm(m.para)) + '</b></p>';
    if(m.tipo === "ocLocal") return '<p>Antes · ' + h(m.de || "sem local") + '</p><p><b>Agora · ' + h(m.peca ? rotPeca(m.peca) : m.localTxt) + '</b></p>';
    if(m.tipo === "fotoFora") return '<p>Foto retirada do relatório.</p>';
    if(m.tipo === "fotoNova") return '<div class="en-minis">' + (NOVAS[m.nome] ? mini({ blob: NOVAS[m.nome], nome: null, quando: m.quando }, "Foto nova", "") : "") + '</div>';
    return "";
  }
  function evento(x, novo){ return '<div class="en-ev"><div class="en-linha en-entre"><b>' + h(x.rot || x.item) + '</b>' + (novo ? selo("Mudou desde a sua última visita", true) : "") + '</div>' + (x.por ? '<span class="en-sub">' + h(x.por + " · " + quando(x.em)) + '</span>' : "") + (x.de ? '<p>Antes · ' + h(x.de) + '</p>' : "") + '<p><b>Agora · ' + h(x.para) + '</b></p>' + (x.dif || []).map(difH).join("") + '</div>'; }
  function porHora(a, b){ return a.em < b.em ? 1 : -1; }
  function historico(itens){ return admDe(estado(E.obra)).hist.filter(function(x){ return itens.indexOf(x.item) >= 0; }).sort(porHora).map(function(x){ return evento(x); }).join(""); }
  function verMudancas(){
    var s = estado(E.obra), eu = quem(), l = admDe(s).hist.filter(function(x){ return x.tipo !== "rel"; }).sort(porHora);
    janela("Só o que mudou", (E.dif.length ? '<h3>O líder finalizou de novo · ' + h(quando(s.finalizada.em)) + '</h3>' + E.dif.map(function(x){ return evento(x); }).join("") : "") + (l.length ? '<h3>Alterações dos ADMs</h3>' + l.map(function(x){ return evento(x, !!E.desde && x.em > E.desde && x.por !== eu); }).join("") : E.dif.length ? "" : '<p>Nada mudou desde o envio do líder.</p>'));
  }
  function semBase(){ if(E.fotos) return false; aviso("Baixe as fotos antes de corrigir.", "erro"); avisoSome(3500); return true; }
  function falha(t, ms){ aviso(t, "erro"); avisoSome(ms || 3000); }

  /* ---- o registro aberto: foto grande e, junto, onde foi feito. seq = a lista que está na tela (busca e filtro valem no Anterior/Próxima) ---- */
  function fotosY(y){ return y.f.concat(y.gs ? y.gs.reduce(function(l, g){ return l.concat(g.f.filter(function(x){ return x.ids.indexOf(y.id) >= 0; })); }, []) : []); }
  function ladoF(x){ return x.dados.lado || "Foto"; }
  function mapasOc(c){   /* os mesmos símbolos da 1.07: anel no projeto, pino no local real */
    var ab = abasDoPar(c), cx = function(lado){ var peca = lado === "loc" && !c.par, x = lado === "loc" ? c.loc : c.ori; return '<div class="en-onde-m"><div class="en-mapa" data-mapa="' + (peca ? "peca" : "oc") + '" data-id="' + h(peca ? c.r.peca : x.id) + '" data-par="' + h(c.id) + '"' + (lado ? ' data-lado="' + lado + '"' : "") + '></div></div>'; };
    if(!localTxt(c.r) && c.ori.x.posicao) return (c.ori.x.peca ? '<div class="en-onde-m"><div class="en-mapa" data-mapa="peca" data-id="' + h(c.ori.x.peca) + '"></div></div>' : "") + '<div class="en-real"><span>Local corrigido</span><b>' + h(ondeTxt(c.ori)) + '</b></div>';
    if(!localTxt(c.r)) return '<div class="en-onde-m"><div class="en-mapa" data-mapa="oc" data-id="' + h(c.ori.id) + '"></div></div>';
    return (ab ? '<div class="en-dois-l en-dois-m"><div><h3>Aba ' + h(ab[0]) + '</h3>' + cx("ori") + '</div>' + FLECHA + '<div><h3>Aba ' + h(ab[1]) + '</h3>' + cx("loc") + '</div></div>' : cx(c.par || c.r.peca ? "" : "ori"))
      + '<div class="en-real"><span>Local real</span><b>' + h(c.par ? "OC " + c.loc.x.n + " · " + semAba(c, ondeTxt(c.loc)) : localTxt(c.r)) + '</b></div><p class="en-sub">No projeto: OC ' + h(c.ori.x.n + " · " + semAba(c, ondeTxt(c.ori))) + '</p>';
  }
  function mapasGrupo(y){
    var por = [], n = 0; y.ps.forEach(function(q, i){ var s = areaDe("peca", q.id), g = por.filter(function(z){ return z.s === s; })[0]; if(!g) por.push(g = { s: s, a: q.p.area, ids: [], nums: [] }); g.ids.push(q.id); g.nums.push(i + 1); });
    return '<div class="' + (por.length > 1 ? "en-dois-l en-dois-g" : "") + '">' + por.map(function(g){ n++; return '<div>' + (por.length > 1 ? '<h3>Aba ' + h(g.a || n) + '</h3>' : "") + '<div class="en-onde-m"><div class="en-mapa" data-mapa="grupo" data-ids="' + h(g.ids.join("|")) + '" data-nums="' + g.nums.join("|") + '"></div></div></div>'; }).join("") + '</div>';
  }
  function ver(seq, i, nome, lado){
    var y = seq[i], l = fotosY(y), oc = y.k === "oc" ? contas(E.obra).ocs.filter(function(c){ return c.id === y.id; })[0] : null, ult = function(t){ var f = function(z){ return z.dados.lado === t; }; return y.f.filter(f).slice(-1)[0] || l.filter(f).slice(-1)[0]; };
    var x = l.filter(function(z){ return z.nome === nome; })[0] || ult("DEPOIS") || l[0] || null, itens = [y.item].concat(l.map(function(z){ return z.nome; })), ped = pedidos(estado(E.obra)).filter(function(p){ return itens.indexOf(p.item) >= 0; }), hist = historico(itens);
    var rotF = function(z){ return ladoF(z) + (y.k === "peca" && y.f.indexOf(z) < 0 ? " · " + y.gs.filter(function(g){ return g.f.indexOf(z) >= 0; })[0].tit : "") + (oc && oc.par ? " · OC " + z.dados.ocorrencia.numero : ""); };
    var m = janela(y.tit, function(){ return '<div class="en-ver' + (lado ? lado < 0 ? " en-volta" : " en-vai" : "") + '"><div class="en-ver-f" id="en-ver-f">' + (l.length ? "" : '<div class="en-vazia">' + (E.fotos ? "Sem foto." : "Fotos ainda não baixadas neste aparelho.") + '</div>') + '</div><div class="en-ver-l">'
      + (y.k === "grupo" ? mapasGrupo(y) + '<ol class="en-ps">' + y.ps.map(function(q, j){ return '<li><button type="button" data-hot="' + (j + 1) + '"><i>' + (j + 1) + '</i><span><b>' + h(localP(q.p)) + '</b><small>' + h(subP(q.p) + (q.p.quantidade > 1 ? " · " + q.p.quantidade + " peças" : "")) + '</small></span></button></li>'; }).join("") + '</ol>'
        : oc ? mapasOc(oc) + (localTxt(oc.r) ? "" : '<p class="en-cod-l">' + h(subOc(oc)) + '</p>') + (oc.par ? [oc.ori, oc.loc] : [oc]).map(function(q){ return '<p class="en-dito"><b>OC ' + h(q.x.n) + '</b> · ' + h(String(q.x.txt || "").trim() || "sem texto") + '</p>'; }).join("") + (oc.r.oq === "nao" ? '<p class="en-sub">Motivo: ' + h(motivoTxt(oc.r)) + '</p>' : complTxt(oc.r, oc.x) ? '<p class="en-sub">' + h(complTxt(oc.r, oc.x)) + '</p>' : "")
        : '<div class="en-onde-m"><div class="en-mapa" data-mapa="peca" data-cor="ok" data-id="' + h(y.id) + '"></div></div><p class="en-cod-l">' + h(y.sub) + '</p>' + (y.q > 1 ? selo(y.q + " peças neste ponto", true) + " " : "") + y.gs.map(function(g, j){ return '<button type="button" class="en-chip" data-vg="' + j + '">Foto no ' + h(g.tit) + ' · ' + g.ps.length + ' peças ›</button>'; }).join(""))
      + ped.map(function(p){ return '<div class="en-falta"><b>Em correção</b> · ' + h(p.motivo + ": " + p.txt) + '<br>' + h(p.por + " · " + quando(p.em)) + '</div>'; }).join("") + (hist ? '<details class="en-grp"><summary>O que mudou aqui</summary>' + hist + '</details>' : "")
      + '<details class="en-grp" id="en-corrigir"><summary>Corrigir este item</summary><div id="en-f"></div><div id="en-cf"></div></details></div></div>'; },
      "en-m-ver" + (lado ? " en-sem-abrir" : ""), seq.length > 1 ? '<button type="button" class="en-bt sec" id="en-ant" aria-label="Anterior">‹ <span>Anterior</span></button><span class="en-pos">' + (i + 1) + ' de ' + seq.length + '</span><button type="button" class="en-bt sec" id="en-prox" aria-label="Próxima"><span>Próxima</span> ›</button>' : "");
    var vai = function(d){ if(seq.length > 1) ver(seq, (i + d + seq.length) % seq.length, null, d); };
    if($e("en-ant")){ $e("en-ant").onclick = function(){ vai(-1); }; $e("en-prox").onclick = function(){ vai(1); }; }
    /* só a foto e as ações trocam: o mapa ao lado fica parado */
    function foto(z0){
      x = z0; var par = !x ? [] : x.dados.lado ? [x.dados.lado === "ANTES" ? x : ult("ANTES"), x.dados.lado === "DEPOIS" ? x : ult("DEPOIS")].filter(Boolean) : [x];
      var amplia = function(){ if(!x.blob) return; var g = URL.createObjectURL(x.blob); $e("foto-grande-img").onload = function(){ URL.revokeObjectURL(g); this.onload = null; }; $e("foto-grande-img").src = g; $e("foto-grande-txt").textContent = x.dados.legenda; $e("foto-grande").hidden = false; };
      if(x) $e("en-ver-f").innerHTML = '<div class="en-duo' + (par.length > 1 ? "" : " um") + '">' + par.map(function(z){ return '<button type="button" class="en-fg' + (z === x ? " on" : "") + '" data-fs="' + l.indexOf(z) + '"><img alt="' + h(z.dados.legenda) + '"><span>' + h(rotF(z)) + '</span></button>'; }).join("") + '</div>'
        + (l.length > par.length ? '<div class="en-fita">' + l.map(function(z, j){ return '<button type="button" data-fs="' + j + '" class="' + (z === x ? "on" : "") + '"><img alt=""><small>' + h(ladoF(z)) + '</small></button>'; }).join("") + '</div>' : "")
        + '<div class="en-linha en-entre en-leg"><p>' + h(x.dados.legenda) + (x.dados.quando ? '<br><span class="en-sub">' + h(dataHora(x.dados.quando)) + '</span>' : "") + '</p><button type="button" class="en-bt sec" id="en-amplia">Ampliar foto</button></div>';
      $e("en-cf").innerHTML = (x ? '<p class="en-sub">Foto selecionada: <b>' + h(rotF(x)) + '</b></p>' : "") + '<div class="en-linha">' + (x && x.nome ? '<button type="button" class="en-bt sec" id="en-tirar">Tirar foto do relatório</button>' : "") + '<button type="button" class="en-bt sec" id="en-pedir">Pedir correção</button></div>'
        + (x && x.nome ? '<label>Legenda da foto<textarea id="en-leg" rows="2">' + h(x.dados.legenda) + '</textarea></label><button type="button" class="en-bt" id="en-leg-ok">Salvar legenda</button>' : "");
      $e("en-ver-f").querySelectorAll("[data-fs]").forEach(function(b){ var z = l[+b.getAttribute("data-fs")]; if(z.blob){ var u = URL.createObjectURL(z.blob); URLS.push(u); b.querySelector("img").src = u; }
        b.onclick = function(){ if(z === x) amplia(); else foto(z); }; });
      if($e("en-amplia")) $e("en-amplia").onclick = amplia;
      var t0 = null, ar = $e("en-ver-f").querySelector(".en-duo"); if(ar){ ar.addEventListener("touchstart", function(e){ t0 = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
        ar.addEventListener("touchend", function(e){ if(!t0) return; var t = e.changedTouches[0], dx = t.clientX - t0[0], dy = t.clientY - t0[1]; t0 = null; if(Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)){ e.preventDefault(); vai(dx < 0 ? 1 : -1); } }); }
      if($e("en-tirar")) $e("en-tirar").onclick = function(){ tirarFoto(seq, i, x); };
      $e("en-pedir").onclick = function(){ pedir(y, x, ""); };
      if($e("en-leg-ok")) $e("en-leg-ok").onclick = function(){ if(semBase()) return; var d = x.dados, orig = d.legendaOriginal || d.legenda, v = String($e("en-leg").value).replace(/\s+/g, " ").trim(); if(!v || v === d.legenda) return falha(v ? "A legenda não mudou." : "A legenda não pode ficar vazia.");
        gravarAdm(E.obra, function(s, A){ var antes = A.leg[x.nome] || orig; if(v === antes) throw new Error("Outro ADM já fez esta mudança"); if(v === orig) delete A.leg[x.nome]; else A.leg[x.nome] = v; A.hist.unshift({ op: { k: "leg:" + x.nome, v: v === orig ? null : v }, em: A.em, por: A.por, item: x.nome, rot: rotFoto(y, x), de: antes, para: v, tipo: "muda" }); }, "Legenda salva."); };
    }
    foto(x);
    m.querySelectorAll("[data-vg]").forEach(function(b){ b.onclick = function(){ ver([y.gs[+b.getAttribute("data-vg")]], 0, null, 0); }; });
    m.querySelectorAll("[data-hot]").forEach(function(b){ b.onclick = function(){ var n = b.getAttribute("data-hot"); m.querySelectorAll("[data-hot]").forEach(function(q){ q.classList.toggle("on", q === b); });
      m.querySelectorAll(".en-mapa iframe").forEach(function(fr){ var d = fr.contentDocument; if(d) d.querySelectorAll(".en-numero").forEach(function(g){ var q = g.getAttribute("data-n") === n; g.querySelector("circle").style.fill = q ? "#c2185b" : "#156f35"; if(q) g.parentNode.appendChild(g); }); }); }; });
    if(oc) acoesOc(oc);
  }
  function rotFoto(y, x){ return y.item + " · foto" + (x.dados.lado ? " " + x.dados.lado : ""); }
  function verFoto(nome){ var i = -1; (E.linhas || []).some(function(y, j){ if(y.f.some(function(z){ return z.nome === nome; })){ i = j; return true; } return false; }); if(i < 0) return false; ver([E.linhas[i]], 0, nome, 0); return true; }

  /* ---- tirar foto: na hora, por qualquer ADM; a única que prova uma peça (ou uma extra) não sai sozinha ---- */
  function ficariaSem(f){
    if(!f) return []; var k = contas(E.obra), c, t;
    if(f.alvo === "oc" || /^oc-/.test(f.peca || "")){ c = k.ocs.filter(function(y){ return y.id === f.peca; })[0]; t = c && (c.junto || c); return t && exigeFoto(t) && (t.fotos.length + (t.par ? t.par.fotos.length : 0) < 2 || s2SemFoto(t.r, t.fotos.length - 1)) ? [nomeOc(t)] : []; }
    return f.alvo !== "fim" ? [] : pecasF(f).filter(function(id){ return k.conc.indexOf(id) >= 0 && fotosDe(id, "fim").length < 2; });
  }
  function tirarFoto(seq, i, x){
    if(semBase()) return; var y = seq[i], sem = ficariaSem(x.f), oc = x.dados.ocorrencia;
    janela("Tirar foto do relatório", '<div class="en-linha en-tira"><div class="en-minis">' + mini({ blob: x.blob, nome: null, quando: x.dados.quando }, ladoF(x), x.dados.legenda) + '</div><div><b>' + h(rotFoto(y, x)) + '</b><p class="en-sub">' + h(x.dados.legenda) + '</p></div></div>'
      + (sem.length ? '<div class="en-falta"><b>' + (oc ? "Esta é a única foto. " + (x.dados.ocorrencia.tipo === "extra" ? "Peça extra" : "Ocorrência sem classificar") + " precisa de foto." : sem.length === 1 && x.ids.length === 1 ? "Esta é a única foto do DEPOIS desta peça, e o DEPOIS é obrigatório." : plural(sem.length, "peça ficaria", "peças ficariam") + " sem DEPOIS, que é obrigatório:") + '</b>' + (oc || x.ids.length === 1 ? "" : '<ul>' + sem.map(function(id){ return '<li>' + h(rotPeca(id)) + '</li>'; }).join("") + '</ul>') + '</div><button type="button" class="en-bt" id="en-tira-ped">Pedir correção</button>'
        : '<p>Ela sai do texto, da lista e do pacote, e fica em Fora do relatório. Dá para devolver quando quiser.</p><button type="button" class="en-bt" id="en-tira-ok">Tirar do relatório</button>') + '<button type="button" class="en-link" id="en-tira-volta">Voltar</button>');
    $e("en-tira-volta").onclick = function(){ ver(seq, i, x.nome, 0); };
    if($e("en-tira-ped")) $e("en-tira-ped").onclick = function(){ pedir(y, x, "Foto ruim"); };
    if($e("en-tira-ok")) $e("en-tira-ok").onclick = function(){ gravarAdm(E.obra, function(s, A){ contas(E.obra); if(E.tir[x.nome]) throw new Error("Outro ADM já tirou esta foto"); if(ficariaSem(x.f).length) throw new Error("Esta foto agora é a única. Abra o item de novo");
      A.tir[x.nome] = { em: A.em, por: A.por }; A.hist.unshift({ op: { k: "tir:" + x.nome, v: A.tir[x.nome] }, em: A.em, por: A.por, item: x.nome, rot: rotFoto(y, x), de: "No relatório", para: "Foto fora do relatório", tipo: "muda" }); }, "Foto fora do relatório."); };
  }
  function devolverFoto(nome){ if(semBase()) return; gravarAdm(E.obra, function(s, A){ if(!A.tir[nome]) throw new Error("Outro ADM já devolveu esta foto"); delete A.tir[nome]; var r = A.hist.filter(function(x){ return x.item === nome && x.rot; })[0];
    A.hist.unshift({ op: { k: "tir:" + nome, v: null }, em: A.em, por: A.por, item: nome, rot: r ? r.rot : nome, de: "Foto fora do relatório", para: "No relatório", tipo: "muda" }); }, "Foto de volta ao relatório."); }

  /* ---- pedido de correção: motivo escolhido de propósito (nada vem marcado), e o item certo leva a marca ---- */
  function pedir(y, x, mot){
    var ls = (y.k === "peca" ? ["Quantidade errada", "Local errado"] : y.k === "grupo" ? ["Peça a mais ou a menos no grupo"] : ["Local errado", "Vínculo errado"]).concat(x ? ["Foto na peça errada"] : [], x && (mot === "Foto ruim" || ficariaSem(x.f).length) ? ["Foto ruim"] : [], ["Outro"]);
    janela("Pedir correção", '<p><b>' + h(y.k === "peca" ? y.item + " · " + y.tit : y.tit) + '</b></p><p class="en-sub">A obra não volta para o líder. Até a correção chegar, copiar e baixar ficam travados.</p><h3>O que está errado?</h3><div class="en-oq en-mots">' + ls.map(function(t){ return '<button type="button" data-mot="' + t + '" class="' + (t === mot ? "on" : "") + '"><b>' + t + '</b></button>'; }).join("") + '</div>'
      + (x ? '<div class="en-minis">' + mini({ blob: x.blob, nome: null }, ladoF(x), x.dados.legenda) + '</div>' : "") + '<textarea id="en-ped-txt" rows="3" aria-label="Explique" placeholder="Qual é o certo?"></textarea><button type="button" class="en-bt" id="en-ped-ok">Registrar pedido</button>');
    var m = $e("en-modal"); m.querySelectorAll("[data-mot]").forEach(function(b){ b.onclick = function(){ mot = b.getAttribute("data-mot"); m.querySelectorAll("[data-mot]").forEach(function(q){ q.classList.toggle("on", q === b); }); }; });
    $e("en-ped-ok").onclick = function(){ var v = limpo($e("en-ped-txt").value), foto = x && /^Foto/.test(mot), item = foto ? x.nome : y.item, rot = foto ? rotFoto(y, x) : y.item; if(!mot) return falha("Escolha o que está errado."); if(!v){ falha("Escreva o que está errado."); $e("en-ped-txt").focus(); return; }
      gravarAdm(E.obra, function(s, A){ if(A.ped.some(function(p){ return !p.fim && p.item === item; })) throw new Error("Este item já tem um pedido aberto");
        A.ped.push({ id: "p" + Date.parse(A.em), item: item, rot: rot, motivo: mot, txt: v, foto: x ? x.nome : null, em: A.em, por: A.por }); A.hist.unshift({ op: { k: "ped:p" + Date.parse(A.em), v: copia(A.ped[A.ped.length - 1]) }, em: A.em, por: A.por, item: item, rot: rot, de: "", para: "Em correção · " + mot + ": " + v, tipo: "pedido" }); }, "Pedido registrado."); };
  }
  function verPedidos(){
    var A = admDe(estado(E.obra)), ab = pedidos(estado(E.obra)), fe = A.ped.filter(function(p){ return p.fim; }).sort(function(a, b){ return a.fim.em < b.fim.em ? 1 : -1; }), dono = corrigePorCodigo(), eu = quem(), todas = E.fotos ? todasFotos(true) : [];
    var passo = function(p){ var f = p.foto && todas.filter(function(z){ return z.nome === p.foto; })[0]; return '<div class="en-passo"><b>Pedido feito · ' + h(p.rot) + '</b><span class="en-sub">' + h(p.por + " · " + quando(p.em)) + '</span><div class="en-linha en-tira">' + (f ? '<div class="en-minis">' + mini({ blob: f.blob, nome: null, quando: f.quando }, "Foto", p.rot) + '</div>' : "") + '<p><b>' + h(p.motivo) + '</b><br>' + h(p.txt) + '</p></div></div>'; };
    var m = janela("Pedidos de correção", (ab.length ? '<div class="en-falta">Copiar e baixar voltam quando ' + (ab.length === 1 ? "a correção chegar." : "as " + ab.length + " correções chegarem.") + '</div>' : "") + ab.map(function(p){ return '<div class="en-ped" data-ped="' + h(p.id) + '">' + passo(p) + '<div class="en-linha">' + CORR + (dono || p.por === eu ? '<button type="button" class="en-link" data-cancela="1">Cancelar pedido</button>' : "") + '</div>'
      + (dono ? '<details class="en-grp"><summary>Encerrar à mão</summary><p class="en-sub">Só registra que foi corrigido. A correção por código encerra sozinha.</p><textarea rows="2" aria-label="O que foi corrigido" placeholder="O que foi corrigido?"></textarea><button type="button" class="en-bt" data-fim="1">Marcar como corrigido</button></details>' : "") + '</div>'; }).join("")
      + (fe.length ? '<details class="en-grp"' + (ab.length ? "" : " open") + '><summary>Encerrados <span class="en-ct">' + fe.length + '</span></summary>' + fe.map(function(p){ var x = p.fim.cor && A.hist.filter(function(z){ return z.cor === p.fim.cor; })[0]; return '<div class="en-ped">' + passo(p) + '<div class="en-passo fim"><b>' + (p.fim.cancelado ? "Pedido cancelado" : E.corRuim.indexOf(p.fim.cor) >= 0 ? "Correção não aplicada" : "✓ Corrigido") + '</b><span class="en-sub">' + h(p.fim.por + " · " + quando(p.fim.em)) + '</span>' + (p.fim.txt ? '<p>' + h(p.fim.txt) + '</p>' : "") + ((x && x.dif) || []).map(difH).join("") + '</div></div>'; }).join("") + '</details>' : ab.length ? "" : '<p>Nenhum pedido.</p>'));
    m.querySelectorAll("[data-ped]").forEach(function(cx){ var id = cx.getAttribute("data-ped"), ta = cx.querySelector("textarea"), fim = function(cancela){ var v = ta && !cancela ? limpo(ta.value) : ""; if(!cancela && !v){ falha("Escreva o que foi corrigido."); ta.focus(); return; }
        gravarAdm(E.obra, function(s, A){ var p = A.ped.filter(function(y){ return y.id === id && !y.fim; })[0]; if(!p) throw new Error("Este pedido já foi encerrado"); p.fim = { em: A.em, por: A.por, txt: v, cancelado: !!cancela };
          A.hist.unshift({ op: { k: "fim:" + p.id, v: copia(p.fim) }, em: A.em, por: A.por, item: p.item, rot: p.rot, de: p.motivo + ": " + p.txt, para: cancela ? "Pedido cancelado" : "Corrigido: " + v, tipo: cancela ? "pedido" : "corrigido" }); }, cancela ? "Pedido cancelado." : "Correção registrada."); };
      if(cx.querySelector("[data-fim]")) cx.querySelector("[data-fim]").onclick = function(){ fim(false); }; if(cx.querySelector("[data-cancela]")) cx.querySelector("[data-cancela]").onclick = function(){ fim(true); }; });
  }

  /* ---- ocorrência: na hora, por qualquer ADM ---- */
  function mudarOc(id, f, msg){
    if(semBase()) return; var o = E.obra, c = contas(o).ocs.filter(function(y){ return y.id === id; })[0], nm = nomeOc(c), t = copia(c.r); f(t); var n = c.fotos.length + (t.par ? fotosDe(t.par).length : 0);
    if(ehFeito(t) && t.destino === "entra" && (t.extra === true || t.qx === true) && !n) return falha("Peça extra precisa de foto, e esta ocorrência não tem.", 4500);
    gravarAdm(o, function(s, A){ var r = s.oc[id] = s.oc[id] || {}, antes = copia(r); f(r); if(respCh(r) === respCh(antes)) throw new Error("Outro ADM já fez esta mudança");
      r.confere = A.por; A.mex[id] = nm;
      /* par desfeito: a outra ocorrência não pode ficar sem resposta e sumir; vai para Fora do relatório, à vista */
      var q = antes.par; if(q && q !== r.par && !completa(s.oc[q]) && (E.vis.oc || {})[q] && !E.vis.oc[q].apagada){ var nq = "OC " + ((E.vis.oc || {})[q] || {}).n; s.oc[q] = Object.assign(deixarFora(s.oc[q]), { confere: A.por }); A.mex[q] = nq; A.hist.unshift({ op: { k: "oc:" + q, v: { r: copia(s.oc[q]), nm: nq } }, em: A.em, por: A.por, item: nq, de: "Junto com outra ocorrência", para: respTxt(s.oc[q]), tipo: "muda" }); }
      A.hist.unshift({ op: { k: "oc:" + id, v: { r: copia(r), nm: nm } }, em: A.em, por: A.por, item: nm, de: respTxt(antes), para: respTxt(r), tipo: (antes.extra === "?" || antes.qx === "?" || (antes.s2 || {}).x === "?") && antes.destino === "entra" && r.destino === "entra" ? "class" : "muda" }); }, msg);
  }
  /* "não foi feita" leva o motivo ao relatório; desfeito, a ocorrência volta ao destino que tinha */
  function responderPeca(r, peca, sim, leva){
    var ja = negada(r), antes = ja ? r.pecaFeita.antes : r.destino; if(sim){ if(r.oq === "nao"){ limpa8(r); r.oq = "outro"; antes = "fora"; } if(ja) r.destino = antes || oqDe(r)[3]; r.pecaFeita = { peca: peca, ok: true }; return; }
    r.pecaFeita = { peca: peca, ok: false, antes: antes }; if(leva) r.destino = "entra";
  }
  /* a peça pode estar negada em mais de uma ocorrência: muda em todas, num registro só */
  function contarFeita(q, sim){
    if(semBase()) return; var saiu = false;
    var em = contas(E.obra).feitaEm[q.id]; if(!sim && em){ aviso("A OC " + em + " diz que esta peça foi feita. Mude antes a OC " + em + ".", "erro"); avisoSome(6000); return; }
    gravarAdm(E.obra, function(s, A){ var l = contas(E.obra).ocs.filter(function(c){ return q.ocs.some(function(y){ return y.id === c.id; }) && (sim ? c.nega : !c.nega); }); if(!l.length) throw new Error("Outro ADM já fez esta mudança");
      l.forEach(function(c){ var r = s.oc[c.id] = s.oc[c.id] || {}, antes = copia(r), nm = nomeOc(c); responderPeca(r, c.x.peca || q.id, sim, true); r.pecaFeita.por = "adm"; r.confere = A.por; if(sim && r.destino === "fora") saiu = true; A.mex[c.id] = nm;
        A.hist.unshift({ op: { k: "oc:" + c.id, v: { r: copia(r), nm: nm } }, em: A.em, por: A.por, item: nm, rot: rotPeca(q.id), de: respTxt(antes) + (negada(antes) ? "" : " · peça contada como feita"), para: respTxt(r) + (sim ? " · peça contada como feita" : ""), tipo: "muda" }); }); }, function(){ return sim ? "Peça volta para as concluídas." + (saiu ? " A ocorrência foi para Fora do relatório." : "") : "Peça fora das concluídas."; });
  }
  function acoesOc(c){
    var r = c.r, cx = $e("en-f"), m0 = c.x.peca && (E.vis.reg || {})[c.x.peca], pf = !c.junto && !c.par && (r.oq === "visto" || r.oq === "outro") && m0 && m0.st === "concluido"; cx.innerHTML = (pf ? '<p class="en-sub">' + h(rotPeca(c.x.peca)) + (c.nega ? (r.pecaFeita.por === "adm" ? ": marcada pelo ADM como não feita." : ": o líder disse que não foi feita.") : ": conta como feita.") + '</p><button type="button" class="en-bt sec" id="en-pf">' + (c.nega ? "Contar a peça como feita" : "A peça não foi feita") + '</button>' : "") + '<div class="en-linha"><button type="button" class="en-bt sec" data-ac="fora">Deixar ocorrência de fora</button>' + (ehFeito(r) ? (r.extra !== false ? '<button type="button" class="en-bt sec" data-ac="proj">Marcar como projeto</button>' : "") + (r.extra !== true ? '<button type="button" class="en-bt sec" data-ac="extra">Marcar como extra</button>' : "") : "") + '</div>';
    if($e("en-pf")) $e("en-pf").onclick = function(){ contarFeita((c.nega && contas(E.obra).naoFeitas.filter(function(q){ return q.ocs.some(function(y){ return y.id === c.id; }); })[0]) || { id: c.x.peca, ocs: [c] }, c.nega); };
    cx.querySelectorAll("[data-ac]").forEach(function(b){ b.onclick = function(){ var a = b.getAttribute("data-ac");
      if(a === "fora") return mudarOc(c.id, function(x){ x.destino = "fora"; }, "Ocorrência fora do relatório."); mudarOc(c.id, function(x){ x.extra = a === "extra"; }, "Classificação salva."); }; });
  }
  /* incluir o que ficou de fora: sempre pergunta o que aconteceu; vem marcado só o que já tinha sido respondido como feito */
  function incluir(c, F){
    if(semBase()) return; var r = c.r, nm = nomeOc(c); F = F || { oq: ehFeito(r) || r.oq === "canib" || r.oq === "nao" ? r.oq : "", mot: (r.mot || []).slice(), motTxt: r.motTxt || "", extra: r.extra, peca: r.peca, par: r.par && (E.vis.oc || {})[r.par] && !E.vis.oc[r.par].apagada ? r.par : undefined, onde: r.localTxt || "" };
    var bot = function(a, v, on, tit){ return '<button type="button" data-' + a + '="' + v + '" class="' + (on ? "on" : "") + '"><b>' + tit + '</b></button>'; }, nFotos = c.fotos.length + (c.par ? c.par.fotos.length : 0);
    janela("Incluir " + nm, function(){ return '<p class="en-sub">' + h(ondeTxt(c.ori)) + '</p>' + (c.par ? [c.ori, c.loc] : [c]).map(function(q){ return '<p class="en-dito"><b>' + (c.par ? "OC " + h(q.x.n) : "Líder") + '</b> · ' + h(String(q.x.txt || "").trim() || "sem texto") + '</p>'; }).join("") + (c.par ? [c.ori, c.loc] : [c]).map(fotosOc).join("") + '<div id="en-f"></div>'; });
    var liga = function(){ var cx = $e("en-f"), ex = ehFeito(F) && F.extra === true && !nFotos && !(F.par && fotosDe(F.par).length);
      cx.innerHTML = '<h3>O que aconteceu?</h3><div class="en-oq">' + opcoes(c).filter(function(q){ return q[0] !== "visto"; }).map(function(q){ return bot("fq", q[0], F.oq === q[0], q[0] === "outro" ? "Só um aviso" : q[1]); }).join("") + '</div>'
        + (F.oq === "feitoem" ? '<h3>Onde foi feito?</h3><div class="en-linha en-f-onde">' + (F.peca || F.par ? '<b>' + h(localTxt({ oq: "feitoem", peca: F.peca, par: F.par })) + '</b>' : '<input id="en-f-onde" class="en-campo" aria-label="Onde foi feito" placeholder="Ex.: rua 12, nível 2" value="' + h(F.onde) + '">') + '<button type="button" class="en-bt sec" id="en-f-planta">' + (F.peca || F.par ? "Trocar" : "Escolher na planta") + '</button></div>' : "")
        + (ehFeito(F) ? '<h3>Essa peça é do projeto?</h3><div class="en-oq en-dois2">' + bot("fx", "0", F.extra === false, "Do projeto") + bot("fx", "1", F.extra === true, "Extra") + '</div>' : "") + (F.oq === "nao" ? '<h3>Por que não foi feito?</h3>' + motivosH("adm", F) : "") + (ex ? '<div class="en-falta">Peça extra precisa de foto. Esta ocorrência não tem, então continua fora do relatório.</div>' : "") + '<button type="button" class="en-bt' + (ex ? " espera" : "") + '" data-ac="entra">Incluir no relatório</button>';
      cx.querySelectorAll("[data-mv]").forEach(function(b){ b.onclick = function(){ alternaMot(F, b.getAttribute("data-mv")); liga(); }; }); cx.querySelectorAll("[data-mt]").forEach(function(b){ b.oninput = function(){ F.motTxt = b.value; }; });
      var on = $e("en-f-onde"); if(on) on.oninput = function(){ F.onde = on.value; };
      if($e("en-f-planta")) $e("en-f-planta").onclick = function(){ var de_novo = function(){ incluir(contas(E.obra).ocs.filter(function(y){ return y.id === c.id; })[0], F); }; E.areaEsc = null; abrirLocal(c, 0, function(peca, txt, par){ F.peca = peca || undefined; F.par = par || undefined; F.onde = txt || ""; de_novo(); }, de_novo); };
      cx.querySelectorAll("[data-fq]").forEach(function(b){ b.onclick = function(){ F.oq = b.getAttribute("data-fq"); liga(); }; }); cx.querySelectorAll("[data-fx]").forEach(function(b){ b.onclick = function(){ F.extra = b.getAttribute("data-fx") === "1"; liga(); }; });
      cx.querySelector("[data-ac]").onclick = function(){ var lg = F.oq === "feitoem" && (F.peca || F.par || limpo(F.onde));
        var falta = !F.oq ? "Diga o que aconteceu." : F.oq === "feitoem" && !lg ? "Escreva onde foi feito." : ehFeito(F) && F.extra !== true && F.extra !== false ? "Diga se é do projeto ou extra." : F.oq === "nao" && !motOk(F) ? "Diga por que não foi feito." : F.oq === "nao" && c.x.peca && contas(E.obra).feitaEm[c.x.peca] ? "A OC " + contas(E.obra).feitaEm[c.x.peca] + " diz que esta peça foi feita. Mude antes a OC " + contas(E.obra).feitaEm[c.x.peca] + "." : ""; if(falta) return falha(falta);
        mudarOc(c.id, function(x){ delete x.peca; delete x.localTxt; delete x.par; if(x.oq !== F.oq || F.oq === "nao"){ if(x.oq === "nao") delete x.pecaFeita; limpa8(x); } x.oq = F.oq; x.destino = "entra"; if(F.oq === "nao"){ x.mot = F.mot.slice(); if(limpo(F.motTxt)) x.motTxt = limpo(F.motTxt); if(c.x.peca) x.pecaFeita = { peca: c.x.peca, ok: false, antes: "fora", por: "adm" }; } if(ehFeito(F)){ x.extra = F.extra; delete x.pecaFeita; } else delete x.extra; if(F.oq === "feitoem"){ if(F.par) x.par = F.par; else if(F.peca) x.peca = F.peca; else x.localTxt = limpo(F.onde); } }, "Ocorrência incluída no relatório."); }; };
    liga();
  }
  function abrirOc(c){ if(c.r.destino === "fora") return incluir(c); var l = E.ocsTela || [c], i = l.map(function(y){ return y.id; }).indexOf(c.id); if(i < 0){ l = [c]; i = 0; } ver(l.map(yOc), i, null, 0); }
  function ligarItens(raiz){ raiz.querySelectorAll("[data-item]").forEach(function(b){ b.onclick = function(){ var i = b.getAttribute("data-item"), c = contas(E.obra).ocs.filter(function(y){ return nomeOc(y) === i || "OC " + y.x.n === i; })[0]; if(c) abrirOc(c.junto || c); }; });
    raiz.querySelectorAll("[data-inclui]").forEach(function(b){ b.onclick = function(){ var c = contas(E.obra).ocs.filter(function(y){ return y.id === b.getAttribute("data-inclui"); })[0]; if(c) incluir(c); }; });
    raiz.querySelectorAll("[data-defora]").forEach(function(b){ b.onclick = function(){ mudarOc(b.getAttribute("data-defora"), function(x){ delete x.par; x.oq = x.oq || "outro"; x.destino = "fora"; }, "Ocorrência fora do relatório."); }; });
    raiz.querySelectorAll("[data-devolve]").forEach(function(b){ b.onclick = function(){ devolverFoto(b.getAttribute("data-devolve")); }; });
    raiz.querySelectorAll("[data-ver]").forEach(function(b){ b.onclick = function(){ ver(E.seq, +b.getAttribute("data-ver"), null, 0); }; }); }
  /* prévia: o que vai no pacote e o que ficou de fora, antes de copiar ou baixar */
  function verTexto(o, manual){
    var k = contas(o), g = separar(k), l = E.fotos ? listaFotos(k) : null, tir = fotosTiradas(), neg = fotosNegadas(k), d = travado(o, k), nt = tir.length + neg.length, nf = g.fora.length + nt;
    janela("Prévia do pacote", (manual ? '<p>O navegador não deixou copiar. Selecione o texto e copie.</p>' : "") + '<div class="en-nums en-n4"><div><strong>1</strong><span>HTML da entrega</span></div><div><strong>' + (l ? l.length : "—") + '</strong><span>' + (l ? "fotos" : "fotos por baixar") + '</span></div><div><strong>1</strong><span>texto para o prompt</span></div><div><strong>1</strong><span>lista de fotos</span></div></div>'
      + (nf ? '<details class="en-grp"><summary>Ficou de fora · ' + [g.fora.length ? plural(g.fora.length, "ocorrência", "ocorrências") : "", nt ? plural(nt, "foto", "fotos") : ""].filter(Boolean).join(" e ") + '</summary><ul>' + g.fora.map(function(c){ return '<li>' + h(nomeOc(c) + " · " + (String(c.x.txt || "").trim() || "sem texto")) + '</li>'; }).join("") + tir.map(function(f){ return '<li>Foto · ' + h(rotTirada(f)) + '</li>'; }).join("") + neg.map(function(y){ return '<li>Foto de peça não feita · ' + h(rotPeca(y.id)) + '</li>'; }).join("") + '</ul></details>' : "")
      + (l ? '<details class="en-grp"><summary>Lista de fotos</summary><ul>' + l.slice(0, 200).map(function(x){ return '<li>' + h(x.dados.legenda) + '</li>'; }).join("") + '</ul>' + (l.length > 200 ? '<p class="en-sub">Mais ' + (l.length - 200) + ' no pacote.</p>' : "") + '</details>' : "")
      + '<h3>Texto para o prompt</h3><textarea id="en-texto" readonly rows="12" aria-label="Texto para o prompt"></textarea>' + (d ? '<p class="en-falta">' + h(d) + '</p>' : '<div class="en-linha"><button type="button" class="en-bt" id="en-m-copiar">Copiar texto para o prompt</button><button type="button" class="en-bt sec" id="en-m-baixar">Baixar HTML e fotos</button></div>'));
    $e("en-texto").value = textoPrompt(o, k);
    if($e("en-m-copiar")){ $e("en-m-copiar").onclick = function(){ if(!temTexto(o)) return falha("Baixe as fotos antes de copiar: o texto precisa ser montado de novo.", 4500); copiarTexto(o); }; $e("en-m-baixar").onclick = function(){ fecharLocal(); baixarPacote(o); }; } if(manual) $e("en-texto").select();
  }
  function copiarTexto(o){ var tx = textoPrompt(o, contas(o)); if(!navigator.clipboard) return verTexto(o, true); navigator.clipboard.writeText(tx).then(function(){ aviso("✓ Texto copiado.", "ok"); avisoSome(3000); }, function(){ verTexto(o, true); }); }
  /* só no site de teste: o mesmo que mudar "Papel neste teste" na lista de obras, abrir a obra de novo e voltar ao Finalizar */
  function virarLider(o){
    if(E.ocupado) return; var era = ler("papelTeste", ""), visao = VISAO; gravar("papelTeste", "lider"); VISAO = null; EXTRAS.acessos = acessosDoTeste(EXTRAS.acessosArquivo);
    /* obra de outro líder: trocar o papel não basta, a obra abriria só para consulta */
    if(!Nucleo.listasDaConta({ versao: 2, obras: [o], encerradas: [] }, perfil(), ctxObras()).minhas.length){ gravar("papelTeste", era); VISAO = visao; EXTRAS.acessos = acessosDoTeste(EXTRAS.acessosArquivo);
      aviso("<b>Esta obra está com outro líder.</b> Só ele finaliza. No teste, volte à lista, escolha o papel Líder e toque em “Agora sou o líder desta obra”.", "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); return; }
    registro("site de teste: papel lider (pela Entrega)");
    var velha = docPlanta(); LISTA++; fechar(); $e("b-trocar").onclick();
    esperar(function(){ return [].filter.call(document.querySelectorAll("#lista-obras button.obra"), function(b){ var n = b.querySelector(".obra-nome"); return n && n.textContent === o.nome && !b.hidden && b.offsetParent; })[0]; }, 15000).then(function(b){
      if(b) b.click();
      /* a obra pode trazer antes o que outro líder já fez: só volta para a Entrega quando a planta terminou de abrir */
      return b && esperar(function(){ var d = docPlanta(); if(CONSULTA && OBRA && OBRA.id === o.id) return "consulta"; return OBRA && OBRA.id === o.id && !CONSULTA && !$e("faixa-obra").hidden && d && d !== velha && d.readyState === "complete" && d.getElementById("env-so-fotos"); }, 90000);
    }).then(function(ok){ if(ok && ok !== "consulta"){ E.passoApos = 3; abrir(false); } else { aviso("Papel trocado para Líder. Abra a obra e toque em Entrega.", "ok"); avisoSome(6000); } });
  }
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
  function danoDepois(c){ var m = (E.vis.reg || {})[c.x.peca], f = m && String(m.fim || "").slice(0, 10); if(c.r.oq !== "visto" && !/dan(o|ific)|amass|bat(eu|eram|id)|quebr|tort|entort/i.test(c.x.txt || "")) return false; return !!f && String(c.x.dia || c.x.criada || "").slice(0, 10) >= f; }
  function irPara(id){ if(id === "en-b-pend") return ir(2); if(/^lote-/.test(id)){ E.oc = id; ir(1); return; } if(/^oc-/.test(id)){ E.oc = id.replace(/^oc-/, ""); ir(1); } else ir(0); }
  function ligarMinis(raiz, de){
    raiz.querySelectorAll("[data-mini]").forEach(function(m){ var i = +m.getAttribute("data-mini"), x = E.minis[i]; if(i < de || !x || !x.f.blob) return; var u = URL.createObjectURL(x.f.blob); URLS.push(u); m.querySelector("img").src = u;
      m.onclick = function(){ if(E.aba === "adm" && x.f.nome && verFoto(x.f.nome)) return; $e("foto-grande-img").src = u; $e("foto-grande-txt").textContent = x.rot + (x.f.quando ? " · " + dataHora(x.f.quando) : ""); $e("foto-grande").hidden = false; }; });
  }
  function ligar(o, k){
    if(!E.ouvindo){ E.ouvindo = true; $e("entrega").addEventListener("pointerdown", function(e){ E.toque = [e.clientX / innerWidth * 100, e.clientY / innerHeight * 100]; }, true); }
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
    box.onscroll = function(){ if($e("en-mais") && box.scrollTop + box.clientHeight > box.scrollHeight - 500){ E.mostra += 20; grade(); } };
    if((b = $e("en-feito"))) b.onclick = function(){ gravarAdm(o, function(s, A){ var tv = travado(o); if(tv) throw new Error(tv.replace(/\.$/, "")); A.feito = { em: A.em, por: A.por }; A.hist.unshift({ op: { k: "feito", v: A.feito }, em: A.em, por: A.por, item: "Relatório", de: "", para: "Relatório feito", tipo: "rel" }); }, "Relatório marcado como feito."); };
    if((b = $e("en-reabrir"))) b.onclick = function(){ pergunta("Desfazer para todos os ADMs?", "A marca de relatório feito sai para toda a equipe. A entrega continua disponível.", "Desfazer", "Cancelar").then(function(sim){
      if(sim) gravarAdm(o, function(s, A){ A.feito = null; A.hist.unshift({ op: { k: "feito", v: null }, em: A.em, por: A.por, item: "Relatório", de: "Relatório feito", para: "Marca desfeita", tipo: "rel" }); }, "Relatório voltou para pronto."); }); };
    if((b = $e("en-ver"))) b.onclick = function(){ verTexto(o); };
    todos("[data-passo]", function(x){ x.onclick = function(){ ir(+x.getAttribute("data-passo")); }; });
    todos("[data-ir]", function(x){ x.onclick = function(){ irPara(x.getAttribute("data-ir")); }; });
    todos("[data-tirar]", function(x){ x.onclick = function(){ pedirFoto(x.getAttribute("data-tirar"), x.getAttribute("data-id"), x.hasAttribute("data-cam")); }; });
    todos("[data-foto]", function(f){ f.onclick = function(){ var id = f.getAttribute("data-foto"), c = E.aba === "adm" && k.ocs.filter(function(y){ return y.id === id; })[0]; if(c) abrirOc(c.junto || c); else abrirGaleria(id); }; });
    todos("[data-sem-foto]", function(x){ x.onclick = function(){ mudar(function(s){ (s.semFoto = s.semFoto || {})[x.getAttribute("data-sem-foto")] = { em: new Date().toISOString() }; }); aviso("✓ Anotado: sem foto do DEPOIS.", "ok"); avisoSome(2500); }; });
    todos("[data-com-foto]", function(x){ x.onclick = function(){ mudar(function(s){ if(s.semFoto) delete s.semFoto[x.getAttribute("data-com-foto")]; }); }; });
    todos("[data-feita]", function(x){ x.onclick = function(){ var q = k.naoFeitas.filter(function(y){ return y.id === x.getAttribute("data-feita"); })[0]; if(q) contarFeita(q, true); }; });
    todos("[data-pf]", function(x){ x.onclick = function(){ var sim = x.getAttribute("data-pf") === "1", c = contas(o).ocs.filter(function(y){ return y.id === E.oc; })[0];
      var cn = sim && contas(o).ocs.filter(function(y){ return y.id !== c.id && y.r.oq === "nao" && y.x.peca === c.x.peca; })[0]; if(cn){ falha("A OC " + cn.x.n + " diz que esta peça não foi feita. Mude antes a OC " + cn.x.n + ".", 5000); return; }
      aviso(null);
      /* a resposta é da PEÇA: vale igual nas outras ocorrências ligadas a ela. "Não" leva o motivo ao relatório; o líder pode desmarcar */
      mudar(function(s){ contas(o).ocs.forEach(function(y){ if(y.perg && y.x.peca === c.x.peca) responderPeca(s.oc[y.id], c.x.peca, sim, y.id === c.id); });
        /* 28/12: dano numa peça que já estava pronta interessa ao cliente: entra como aviso, e o líder pode desmarcar */
        if(sim && danoDepois(c)) s.oc[c.id].destino = "entra"; }); }; });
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
      var troca = function(){ daOc(function(r){ if(r.oq !== q){ E.areaEsc = null; delete r.extra; delete r.peca; delete r.localTxt; delete r.par; delete r.pecaFeita; limpa8(r); r.oq = q; r.destino = oqDe(r)[3]; if(q === "nao" && c.x.peca) r.pecaFeita = { peca: c.x.peca, ok: false, antes: "entra" }; } });
        /* a resposta é da PEÇA: quem mais fala dela não pode continuar perguntando se foi feita */
        if(q === "nao" && c.x.peca) mudar(function(s){ contas(o).ocs.forEach(function(y){ if(y.id !== c.id && y.perg && y.x.peca === c.x.peca) responderPeca(s.oc[y.id], c.x.peca, false, false); }); }); if(q === "feitoem" && !localTxt(estado(o).oc[E.oc])) local(); };
      if(c.par && q !== "feitoem") pergunta("Separar as ocorrências?", "Para mudar a resposta, a OC " + c.par.x.n + " deixa de ir junto com a OC " + c.x.n + ". Fotos e textos não mudam.", "Separar e mudar", "Cancelar").then(function(sim){ if(sim) troca(); });
      else troca(); }; });
    todos("[data-x]", function(x){ x.onclick = function(){ daOc(function(r){ var v = x.getAttribute("data-x"); r.extra = v === "?" ? "?" : v === "1"; delete r.qx; }); }; });
    todos("[data-mv]", function(x){ x.onclick = function(){ mudar(function(s){ alternaMot(alvoMot(s, x.getAttribute("data-al")), x.getAttribute("data-mv")); }); }; });
    todos("[data-mt]", function(x){ x.oninput = function(){ var v = x.value; mudar(function(s){ alvoMot(s, x.getAttribute("data-mt")).motTxt = v; }, true); }; });
    todos("[data-pt]", function(x){ x.oninput = function(){ var v = x.value; mudar(function(s){ var r = s.oc[E.oc]; (x.getAttribute("data-pt") === "sp" ? r.s2 : r.vg).pt = v; }, true); }; });
    todos("[data-va]", function(x){ x.onclick = function(){ daOc(function(r){ (r.vg = r.vg || {}).a = x.getAttribute("data-va"); }); }; });
    todos("[data-vp]", function(x){ x.onclick = function(){ daOc(function(r){ (r.vg = r.vg || {}).p = x.getAttribute("data-vp"); }); }; });
    todos("[data-qt]", function(x){ x.onclick = function(){ var d = +x.getAttribute("data-qt"), y = (E.vis.oc || {})[E.oc]; daOc(function(r){ var b = baseQ(y, r); r.qt = Math.min(99, Math.max(b, (r.qt || b) + d)); if(r.qt <= b) delete r.qx; }); }; });
    todos("[data-qx]", function(x){ x.onclick = function(){ daOc(function(r){ var v = x.getAttribute("data-qx"); r.qx = v === "?" ? "?" : v === "1"; }); }; });
    todos("[data-s2]", function(x){ x.onclick = function(){ daOc(function(r){ if(x.getAttribute("data-s2") === "abrir") r.s2 = {}; else delete r.s2; }); }; });
    todos("[data-sp]", function(x){ x.onclick = function(){ daOc(function(r){ r.s2.p = x.getAttribute("data-sp"); }); }; });
    todos("[data-sx]", function(x){ x.onclick = function(){ daOc(function(r){ var v = x.getAttribute("data-sx"), t = r.s2; if(v === "n"){ t.nao = true; delete t.x; delete t.usa; delete t.nf; } else { delete t.nao; delete t.mot; delete t.motTxt; t.x = v === "?" ? "?" : v === "1"; } }); }; });
    todos("[data-sf]", function(x){ x.onclick = function(){ var nova = x.getAttribute("data-sf") === "nova", id = E.oc, n = fotosDe(id).length; daOc(function(r){ if(nova){ delete r.s2.usa; r.s2.nf = n; } else { r.s2.usa = true; delete r.s2.nf; } }); if(nova) pedirFoto("oc", id, true); }; });
    todos("[data-lote-ver]", function(x){ x.onclick = function(){ verLote(contas(o), x.getAttribute("data-lote-ver")); }; });
    todos("[data-lote-x]", function(x){ x.onclick = function(){ var v = x.getAttribute("data-lote-x"), L = contas(o).lotes.filter(function(q){ return "lote-" + q.k === E.oc; })[0]; if(!L) return;
      mudar(function(s){ L.cs.forEach(function(c){ if(v === "") delete s.oc[c.id]; else s.oc[c.id] = { oq: "feito", destino: "entra", extra: v === "1", lote: L.k }; }); }); }; });
    todos("[data-separa]", function(x){ x.onclick = function(){ mudar(function(s){ (s.pdtS = s.pdtS || {})[x.getAttribute("data-separa")] = 1; }); }; });
    todos("[data-junta]", function(x){ x.onclick = function(){ mudar(function(s){ var id = x.getAttribute("data-junta"); delete s.pdtS[id]; if(s.pdt) delete s.pdt[id]; }); }; });
    todos("[data-mesmo]", function(x){ x.onclick = function(){ mudar(function(s){ var m = s.pdt[x.getAttribute("data-mesmo")]; contas(o).grupos.forEach(function(g){ if(!g.ok) s.pdt[g.k] = copia(m); }); }); }; });
    todos("[data-adm-x]", function(x){ x.onclick = function(){ var v = x.getAttribute("data-adm-x") === "1"; var pt = x.getAttribute("data-parte"); mudarOc(x.getAttribute("data-id"), function(r){ if(pt === "s2") r.s2.x = v; else r[pt || "extra"] = v; }, "Classificação salva."); }; });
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
      var kA = contas(o), l = itensOc(kA), i = l.map(function(q){ return q.id; }).indexOf(E.oc), it = l[i], c = it.c;
      if(!it.ok){ aviso(it.L ? (it.L.cs.length && !it.L.resp ? "Confirme as fotos antes." : (it.L.m && (it.L.m.mot || []).length ? "Escreva qual foi o motivo." : "Diga por que " + (it.L.faltam === 1 ? "falta 1." : "faltam " + it.L.faltam + "."))) : c.precisaFoto ? (c.fotos.length ? "Falta a foto da outra peça." : "Tire a foto da peça para avançar.") : !c.r.oq ? "Escolha o que aconteceu." : c.conf ? "A OC " + c.conf + " diz que esta peça foi feita. Se não foi, mude antes a resposta da OC " + c.conf + "." : c.perg && !c.r.pecaFeita ? "Diga se esta peça foi feita." : c.r.oq === "feitoem" && !localTxt(c.r) ? "Indique onde foi feito." : (ehFeito(c.r) && c.r.extra === undefined ? "" : falta8(c.x, c.r)) || "Diga se a peça é do projeto ou extra.", "erro"); avisoSome(3500); return; }
      var prox = l.slice(i + 1).concat(l.slice(0, i)).filter(function(y){ return !y.ok; })[0];
      if(!prox){ ir(2); return; }
      /* 22/12: a tela fica parada nas respostas; quem sobe para reler é o dedo do líder. O 200 garante o texto da próxima à vista. */
      if(!$e("en-oque") || prox.L){ E.oc = prox.id; ir(1); return; }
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
    var trava = function(f){ return function(){ var d = travado(o);
      if(!d){ if(f === copiarTexto && !temTexto(o)){ aviso("Baixe as fotos antes de copiar: o texto precisa ser montado de novo.", "erro"); avisoSome(4500); return; } return f(o); }
      E.sec = /Fora do relatório/.test(d) ? 3 : 0; pintar(); box.scrollTop = 0; aviso(h(d), "erro"); avisoSome(4500); }; };
    if((b = $e("en-pacote"))) b.onclick = trava(baixarPacote);
    if((b = $e("en-copiar"))) b.onclick = trava(copiarTexto);
    $e("en-atualizar").onclick = function(){ abrir(true); };
    $e("en-zerar").onclick = function(){
      pergunta("Zerar as escolhas desta obra?", "Apaga só a revisão, os comentários, as pendências, e a finalização feitas aqui na Entrega. A planta e as fotos continuam.", "Zerar", "Cancelar").then(function(sim){
        if(!sim) return; salvar(o, { desfeita: new Date().toISOString() }); E.aba = papel() === "adm" ? "adm" : "lider"; E.passo = null; E.oc = null; pintar(); box.scrollTop = 0; }); };
    if((b = $e("en-finalizar"))) b.onclick = function(){
      var kk = contas(o);
      if(kk.bloq.length){ irPara(kk.alvo[0]); return; }   /* com impedimento: leva ao primeiro item a corrigir */
      if(!podeAbrir() || OBRA !== o){ aviso("Para finalizar, troque o papel do app para Líder.", "erro"); avisoSome(5000); return; }
      pergunta("Finalizar " + nomeObra(o) + "?", "Sai agora o envio especial de finalização para o ADM" + (faltaEnviar() && novas().length ? ", com " + plural(novas().length, "foto nova", "fotos novas") : "") + ". A obra não volta para você." + (kk.avisos.length ? " " + kk.avisos.join(" ") : ""), "Finalizar", "Cancelar").then(function(sim){
        if(sim) finalizarObra(o); });
    };
    if((b = $e("en-virar"))) b.onclick = function(){ virarLider(o); };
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
    E.obra = o; E.carregando = true; E.aberto = null; E.passo = E.passoApos == null ? null : E.passoApos; E.passoApos = null; E.oc = null; E.ponto = false; E.areaEsc = null; E.envio = null; E.plano = null; E.desde = ""; E.dif = []; fecharLocal();
    $e("entrega").hidden = false; $e("entrega-corpo").innerHTML = '<p class="en-nota">Lendo o último envio confirmado de ' + h(o.nome) + '…</p>';
    buscarPlanta(o).then(function(html){
      if(!html) throw new Error("planta não abriu (precisa de sinal na primeira vez)");
      E.html = html; E.pecas0 = E.pecas = jsonDaPlanta(html, "PECAS"); E.obrig = jsonDaPlanta(html, "OBRIG"); if(!Array.isArray(E.obrig)) E.obrig = []; E.ident = Nucleo.identidadeDaPlanta(html);
      if((o.familia && o.familia !== "peca") || !E.pecas || !Object.keys(E.pecas).length) return { achou: false, indisponivel: true };   /* sem lista de peças: módulo, rua/nível, remanejamento, 1.0 */
      return Nucleo.ultimoEnvioConfirmado(o, { listar: listarPasta, baixarInicio: baixarInicio, baixarFaixa: baixarFaixa, identidade: E.ident });
    }).then(function(env){
      if(env.indisponivel){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st info"><b>Fechamento ainda não disponível para este tipo de obra.</b><br>A Entrega 0.4 cobre obra tradicional por peça. Rua/nível, remanejamento, módulo e 1.0 vêm depois.</div>'; $e("en-fechar").onclick = fechar; return; }
      if(!env.achou){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st bloq"><b>' + (E.aba === "adm" ? "Aguardando envio do líder" : "Ainda não há envio completo desta obra.") + '</b><br>' + (E.aba === "adm" ? "A entrega aparece aqui assim que o líder finalizar a obra." : "A Entrega lê o que foi enviado. Faça ENVIAR na planta e volte aqui.") + '</div>'; $e("en-fechar").onclick = fechar; return; }
      E.env = env;
      E.final = E.textoAdm = null; E.herdado = E.falhou = false; E.viu = []; E.busca = E.tipoF = E.ocF = ""; E.mostra = 20; if(!recarregar) E.sec = 0; return buscarFechamento(o, true).then(function(x){ adotarFechamento(o, x); return x; }, function(){}).then(function(x){ return carregarFotos(o).then(function(){ E.dif = x && E.final ? difLider(x.antes, E.final) : []; }); }).then(function(){ pintar(); $e("entrega-corpo").scrollTop = 0; if(E.fotos && navigator.onLine) buscarFotos(true); else if(papel() === "adm") verPlano(o); });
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
      var le = function(){ return buscarFechamento(o).then(function(x){ if(x.falhou && !x.final) throw new Error("leitura incompleta"); return x; }); };
      /* uma leitura que falha não pode esconder a obra finalizada: tenta mais uma vez */
      return le().catch(function(){ return new Promise(function(ok){ setTimeout(ok, 2000); }).then(function(){ return vez === LISTA ? le() : {}; }); }).then(function(x){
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
  window.EntregaTeste = { abrir: abrir, _contas: contas, _lista: listaFotos, _pacote: montarPacote, _html: function(o, p){ var k = contas(o); return montarHtml(o, k, listaFotos(k), p); }, _texto: textoPrompt, _ver: function(i){ ver(E.seq, i, null, 0); }, _E: E, _jsonDaPlanta: jsonDaPlanta, _travado: travado };
})();
