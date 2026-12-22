/* ENTREGA 0.4 · PROTÓTIPO SÓ NO SITE DE TESTE (Claude, 21/12/2026, pedido do Gustavo).
   Desenho: PLANO_0.4_E_1.07.md §8 + protótipo do Codex (design_0.4) + retorno 1.
   Lê do SharePoint o último envio confirmado da obra aberta e as fotos dos envios (as mesmas da "Sincronizar fotos").
   As escolhas da revisão (OC entra/fica de fora, extra, pendências, finalizar, liberar) ficam SÓ NESTE APARELHO
   (localStorage "online:entrega-teste:<obra>"): nada é gravado no SharePoint e nenhum aviso é enviado.
   Não existe no app_0.3 nem na produção: o montar_site_teste.py copia este arquivo e liga o botão "Entrega". */
(function(){
  "use strict";
  var E = { obra: null, env: null, vis: null, pecas: null, fotos: null, locais: [], cor: "", html: null, aberto: null, voltar: null, ocupado: false, aba: "lider", carregando: false };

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
  function btAbrir(tipo, id){ return podeAbrir() ? '<button type="button" class="en-foto" data-abrir="' + tipo + '" data-id="' + h(id) + '">Abrir na planta</button>' : ""; }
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
      c.setAttribute("style", "fill:none;stroke:#d81b60;stroke-width:5px;vector-effect:non-scaling-stroke"); s.appendChild(c);
      base = { x: px, y: py, w: r * 14, h: r * 14, max: Math.max(W, H) * 1.05 / (r * 14), cx: vb.x + W / 2, cy: vb.y + H / 2 }; enq(); cx.setAttribute("data-pronto", "1");
    };
    var bs = document.createElement("div"); bs.className = "en-mapa-bt";
    [["−", "Afastar", 1.7], ["+", "Aproximar", 1 / 1.7]].forEach(function(b){ var x = document.createElement("button"); x.type = "button"; x.textContent = b[0]; x.setAttribute("aria-label", b[1]);
      x.onclick = function(){ if(base){ z = Math.max(0.35, Math.min(base.max, z * b[2])); enq(); } }; bs.appendChild(x); });
    cx.replaceChildren(fr, bs);
  }
  function cartaoMapa(tipo, id, acoes){ return '<div class="en-onde"><div class="en-mapa" data-mapa="' + tipo + '" data-id="' + h(id) + '"></div><div class="en-onde-a">' + acoes + '</div></div>'; }
  function btTirar(tipo, id){ return podeAbrir() ? '<button type="button" class="en-bt" data-tirar="' + tipo + '" data-id="' + h(id) + '" data-cam="1">Tirar foto do DEPOIS</button>'
    + '<button type="button" class="en-bt sec" data-tirar="' + tipo + '" data-id="' + h(id) + '">Escolher da galeria</button>' : ""; }
  function btOnde(id){ return '<button type="button" class="en-foto" data-onde="' + h(id) + '">' + (E.aberto === id ? "Esconder planta" : "Ver na planta") + '</button>'; }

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
  function btFotos(id, n){ return n ? '<button type="button" class="en-foto" data-foto="' + h(id) + '">Ver ' + n + (n === 1 ? " foto" : " fotos") + '</button>' : "sem foto"; }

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

  /* ---------- tela ---------- */
  function cab(o, k){
    var env = E.env, s = k.s;
    var st = s.liberada ? ["ok", "Liberada para o Darlan · " + quando(s.liberada.em) + " · " + h(s.liberada.por)]
           : s.finalizada ? ["info", "Finalizada pelo líder · " + quando(s.finalizada.em) + " · " + h(s.finalizada.por) + " · aguardando o ADM"]
           : k.bloq.length ? ["bloq", "Ainda não dá para finalizar"] : ["ok", "Pronta para finalizar"];
    return '<div class="en-topo"><div><b>' + h(o.nome.replace(/^TESTE · /, "")) + '</b><small>Líder do envio: ' + h(env.lider || "?")
      + ' · Último envio confirmado: ' + h(quando(env.confirmadoEm)) + (env.autor ? " · " + h(env.autor) : "") + ' · planta ' + h(env.versao || "") + (env.arquivo ? '<br>Arquivo: ' + h(env.arquivo) : '') + '</small></div>'
      + '<button type="button" id="en-fechar">Voltar à planta</button></div>'
      + '<nav class="en-abas">' + [["lider", "Líder"], ["adm", "ADM"], ["darlan", "Darlan"]].map(function(a){
          return '<button type="button" data-aba="' + a[0] + '" class="' + (E.aba === a[0] ? "on" : "") + '">' + a[1] + '</button>'; }).join("")
      + '</nav><p class="en-nota">Protótipo 0.4 · só no site de teste · as abas mostram o que cada papel veria. As marcações desta tela ficam só neste aparelho.</p>'
      + '<div class="en-st ' + st[0] + '"><b>' + st[1] + '</b>' + (!s.finalizada && k.bloq.length ? "<ul>" + k.bloq.map(function(b, i){ return '<li><a href="#" data-ir="' + h(k.alvo[i]) + '">' + h(b) + "</a></li>"; }).join("") + "</ul>" : "")
      + (!s.finalizada && k.avisos.length ? '<p class="en-av">' + k.avisos.map(h).join(" ") + ' Não impede finalizar.</p>' : "") + '</div>';
  }
  function blocoQtd(k){
    var linhas = Object.keys(k.tipos).sort().map(function(t){ var x = k.tipos[t];
      return "<tr><td>" + h(t) + "</td><td>" + x.projeto + "</td><td>" + x.conc + "</td><td>" + (x.projeto - x.conc > 0 ? x.projeto - x.conc : "") + "</td></tr>"; }).join("");
    return '<section class="en-bl"><h2>Quantidades</h2><table><tr><th>Peça</th><th>Na planta</th><th>Concluídas</th><th>Não concluídas</th></tr>' + linhas + '</table>'
      + '<small>Na planta = peças desenhadas para a obra (projeto + remanejamento juntos: o app ainda não separa a origem). Remanejamento não é extra.</small></section>'
      + '<section class="en-bl en-anexo"><h2>Anexo B fora da planta</h2><p>Itens do Anexo B que não são peça na planta (ex.: calços, chumbadores) não entram nos totais acima e não pedem foto.</p>'
      + '<small>Conferência sugerida pelo ADM · a decidir pelo Gustavo.</small></section>';
  }
  function linhaFalta(id){
    return '<li><span>' + h(rotPeca(id)) + '</span><em>sem DEPOIS</em>' + btOnde(id) + '</li>'
      + (E.aberto === id ? '<li class="en-li-mapa">' + cartaoMapa("peca", id, '<b>' + h(rotPeca(id)) + '</b><small>A foto entra nesta peça e não muda a data em que ela foi concluída.</small>' + btTirar("peca", id) + btAbrir("peca", id)) + '</li>' : ""); }
  function blocoEnvio(o, k){
    if(!podeAbrir() || k.s.finalizada || !faltaEnviar()) return "";
    var n = novas();
    return '<section class="en-bl en-envio" id="en-b-envio"><h2>Falta ENVIAR</h2><p>' + (n.length ? (n.length === 1 ? "1 foto está" : n.length + " fotos estão") + " só neste aparelho." : "Há alterações da planta só neste aparelho.") + ' O ADM só vê depois do envio.</p>'
      + (n.length ? '<div class="en-minis">' + n.slice(0, 12).map(function(f, i){ return '<figure><img data-nova="' + i + '" alt=""><figcaption>' + h(/^oc-/.test(f.peca) ? "Ocorrência" : rotPeca(f.peca).split(" · ").slice(0, 2).join(" · ")) + '</figcaption></figure>'; }).join("") + '</div>' : "")
      + '<button type="button" class="en-bt" id="en-enviar">ENVIAR agora</button><small>Abre o ENVIAR da planta. Quando o SharePoint confirmar, esta tela volta sozinha.</small></section>';
  }
  function blocoFotos(k){
    if(!E.fotos) return '<section class="en-bl" id="en-b-fotos"><h2>Fotos do DEPOIS</h2><p>Para conferir, este aparelho precisa das fotos dos envios.</p><button type="button" class="en-bt" id="en-buscar">Buscar fotos dos envios</button></section>';
    var t = '<section class="en-bl" id="en-b-fotos"><h2>Fotos do DEPOIS (por ponto) <span class="en-ct">' + (k.conc.length - k.semDepois.length) + ' de ' + k.conc.length + '</span></h2>'
      + '<small>DEPOIS é obrigatório em toda peça concluída. ANTES é opcional (' + k.comAntes + ' com ANTES). Foto em grupo conta para cada peça do grupo.</small>';
    if(!k.semDepois.length) return t + '<p class="en-ok">✓ Todas as peças concluídas têm DEPOIS.</p></section>';
    t += '<p class="en-dica">Toque em Ver na planta para ver onde fica a peça e tire a foto ali mesmo.</p>';
    /* retorno 1 (Codex): até 10 faltas, linhas diretas; acima disso, agrupado por tipo e recolhido */
    if(k.semDepois.length <= 10) return t + '<ul class="en-lista">' + k.semDepois.map(linhaFalta).join("") + '</ul></section>';
    var grp = {};
    k.semDepois.forEach(function(id){ var p = E.pecas && E.pecas[id], tp = p ? p.i : "Outras"; (grp[tp] = grp[tp] || []).push(id); });
    return t + Object.keys(grp).sort().map(function(tp){
      return '<details class="en-grp"><summary>' + h(tp) + ' <span class="en-ct">' + grp[tp].length + ' sem DEPOIS</span></summary><ul class="en-lista">' + grp[tp].map(linhaFalta).join("") + '</ul></details>';
    }).join("") + '</section>';
  }
  function blocoIndice(k){
    var linhas = k.conc.map(function(id){
      var a = fotosDe(id, "ini").length, d = fotosDe(id, "fim").length;
      return '<li data-busca="' + h(rotPeca(id).toLowerCase()) + '"><span>' + h(rotPeca(id)) + '</span><em class="' + (E.fotos && !d ? "" : "en-okc") + '">'
        + (E.fotos ? (d ? "DEPOIS ✓" : "sem DEPOIS") + (a ? " · ANTES ✓" : "") : "fotos não buscadas") + '</em>' + (a + d ? btFotos(id, a + d) : "") + '</li>'; }).join("");
    return '<section class="en-bl"><details class="en-grp"><summary>Todas as peças concluídas <span class="en-ct">' + k.conc.length + '</span></summary>'
      + '<input type="search" id="en-busca" placeholder="Procurar por código ou tipo (ex.: 3D3E7, coluna)"><ul class="en-lista" id="en-indice">' + linhas + '</ul></details></section>';
  }
  /* 22/12 (Gustavo): primeiro o que aconteceu; o destino vem sugerido e o líder pode mudar */
  var OQ = [["feito", "Foi feito", "trocado ou consertado · entra no relatório", "entra"], ["visto", "Só vi o dano", "não foi feito · fica de fora", "fora"],
            ["canib", "Posição canibalizada", "tiramos peça daqui · entra só como aviso", "entra"], ["outro", "Outro recado", "espera, pedido, dúvida · fica de fora", "fora"]];
  function oqDe(r){ return OQ.filter(function(q){ return q[0] === r.oq; })[0] || null; }
  function destinoTxt(r){ var q = oqDe(r); if(!q) return "Não revisada";
    return q[1] + " · " + (r.destino === "fora" ? "fica de fora (só o ADM vê)" : r.oq === "feito" ? "entra no relatório" + (r.extra === true ? " · peça extra" : r.extra === false ? " · não é extra" : "") : "entra como aviso"); }
  function blocoOcs(k, modo){
    var lst = k.ocs; if(!lst.length) return '<section class="en-bl"><h2>Ocorrências</h2><p>Nenhuma ocorrência registrada.</p></section>';
    var t = '<section class="en-bl"><h2>Revisão das ocorrências <span class="en-ct">' + k.nRev + ' de ' + lst.length + ' revisadas</span></h2>'
      + '<small>Diga o que aconteceu. O app já sugere se entra no relatório, e você pode mudar. Foto só é obrigatória em peça extra feita.</small>';
    lst.forEach(function(c){
      var x = c.x, r = c.r, peca = x.pecaRot || (x.peca ? rotPeca(x.peca) : "");
      t += '<div class="en-oc' + (c.revisada ? " feita" : "") + '" id="oc-' + h(c.id) + '"><div class="en-oc-t"><b>OC ' + h(x.n) + '</b> · ' + h(x.dia || "") + ' · '
        + btFotos(c.id, c.fotos.length) + '<br>' + h(x.txt || "(sem texto)") + '<br><small>' + (peca ? "Peça: " + h(peca) : "Sem peça ligada") + '</small></div>';
      if(modo === "lider" && !k.s.finalizada){
        t += '<div class="en-oq">' + OQ.map(function(q){ return '<button type="button" data-oc="' + h(c.id) + '" data-q="' + q[0] + '" class="' + (r.oq === q[0] ? "on" : "") + '"><b>' + q[1] + '</b><small>' + q[2] + '</small></button>'; }).join("") + '</div>';
        if(r.oq){
          if(r.oq === "feito" && r.destino === "entra") t += '<div class="en-esc"><span>É peça extra (fora do projeto)?</span><button type="button" data-oc="' + h(c.id) + '" data-x="1" class="' + (r.extra === true ? "on" : "") + '">Sim</button>'
            + '<button type="button" data-oc="' + h(c.id) + '" data-x="0" class="' + (r.extra === false ? "on" : "") + '">Não</button></div>';
          t += '<p class="en-dest">' + h(destinoTxt(r)) + ' <button type="button" class="en-foto" data-oc="' + h(c.id) + '" data-d="' + (r.destino === "entra" ? "fora" : "entra") + '">' + (r.destino === "entra" ? "Mudar: deixar de fora" : r.oq === "feito" ? "Mudar: entra no relatório" : "Mudar: entra como aviso") + '</button></p>';
        }
        if(c.precisaFoto) t += '<p class="en-alerta">Peça extra sem foto.</p><div class="en-esc">' + btTirar("oc", c.id) + '</div>';
        t += '<div class="en-esc">' + btOnde(c.id) + '</div>';
        if(E.aberto === c.id) t += cartaoMapa("oc", c.id, '<b>OC ' + h(x.n) + '</b><small>O círculo mostra onde a ocorrência foi marcada.</small>' + btAbrir("oc", c.id));
      } else {
        t += '<p class="en-dest">' + h(destinoTxt(r)) + '</p>';
      }
      t += '</div>';
    });
    return t + '</section>';
  }
  function blocoPend(k, modo){
    var p = k.s.pend;
    var txt = p.tipo === "sem" ? "Sem pendências" : p.tipo === "ha" ? "Há pendências: " + (p.txt || "") : "Não informado";
    if(modo !== "lider" || k.s.finalizada) return '<section class="en-bl"><h2>Pendências da entrega</h2><p>' + h(txt) + '</p></section>';
    return '<section class="en-bl"><h2>Pendências da entrega</h2><small>O que ficou por fazer. Em branco aparece "Não informado".</small><div class="en-esc">'
      + '<button type="button" data-p="sem" class="' + (p.tipo === "sem" ? "on" : "") + '">Sem pendências</button><button type="button" data-p="ha" class="' + (p.tipo === "ha" ? "on" : "") + '">Há pendências</button></div>'
      + (p.tipo === "ha" ? '<textarea id="en-pend-txt" rows="3" placeholder="Quais e por quê">' + h(p.txt || "") + '</textarea>' : "") + '</section>';
  }
  function telaLider(o, k){
    var fim = k.s.finalizada
      ? '<section class="en-bl"><p class="en-ok">✓ Você finalizou em ' + h(quando(k.s.finalizada.em)) + '. O ADM seria avisado agora (no teste nada é enviado).</p><button type="button" class="en-bt sec" id="en-desfazer">Desfazer (só no teste)</button></section>'
      : '<section class="en-bl"><button type="button" class="en-bt' + (k.bloq.length ? " bloq" : "") + '" id="en-finalizar">Finalizar obra</button>'
        + (k.bloq.length ? '<small>Ainda há itens a resolver: tocar em Finalizar leva ao primeiro.</small>' : '<small>Depois de finalizar, a obra vai para o ADM. Não volta para você.</small>') + '</section>';
    return blocoEnvio(o, k) + blocoFotos(k) + blocoOcs(k, "lider") + blocoPend(k, "lider") + blocoQtd(k) + fim;
  }
  function telaAdm(o, k){
    if(!k.s.finalizada) return '<section class="en-bl"><p>O líder ainda não finalizou. O ADM só entra depois disso (sem devolver a obra).</p></section>' + blocoFotos(k) + blocoOcs(k, "adm") + blocoQtd(k);
    var fora = k.ocs.filter(function(c){ return c.r.destino === "fora"; });
    return '<section class="en-bl"><h2>Ficaram de fora · só o ADM vê</h2>' + (fora.length ? '<ul class="en-lista">' + fora.map(function(c){ return '<li><span>OC ' + h(c.x.n) + ' · ' + h((oqDe(c.r) || [])[1] || "") + '<br>' + h(c.x.txt || "") + '</span>' + btFotos(c.id, c.fotos.length) + '</li>'; }).join("") + '</ul>' : "<p>Nenhuma.</p>") + '</section>'
      + telaDarlan(o, k, true)
      + (k.s.liberada ? "" : '<section class="en-bl"><button type="button" class="en-bt" id="en-liberar">Validar e liberar para o Darlan</button><small>Correção extrema: o ADM corrige por código, sem devolver ao líder.</small></section>');
  }
  function dia(s){ var a = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); if(a) return a[3] + "/" + a[2] + "/" + a[1]; var d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("pt-BR"); }
  function periodo(k){ var l = k.conc.map(function(id){ return (E.vis.reg[id] || {}).fim; }).filter(Boolean).sort(); return l.length ? { de: dia(l[0]), ate: dia(l[l.length - 1]) } : null; }
  function textoPacote(o, k, g){
    var pr = periodo(k), p = k.s.pend, L = [], ls = function(tit, l){ L.push("", tit + ": " + (l.length || "nenhuma")); l.forEach(function(c){
      L.push("- OC " + c.x.n + (c.x.dia ? " (" + dia(c.x.dia) + ")" : "") + ": " + String(c.x.txt || "").replace(/\s+/g, " ").trim() + (c.x.pecaRot ? " [" + c.x.pecaRot + "]" : "") + " · " + c.fotos.length + " foto(s)"); }); };
    L.push("Obra: " + o.nome.replace(/^TESTE · /, "") + " · " + (o.codigo || ""), "Líder: " + (E.env.lider || "não informado"));
    if(pr) L.push("Peças concluídas de " + pr.de + " a " + pr.ate);
    L.push("", "Quantidades (na planta / concluídas):");
    Object.keys(k.tipos).sort().forEach(function(t){ L.push("- " + t + ": " + k.tipos[t].projeto + " / " + k.tipos[t].conc); });
    L.push("Fotos do DEPOIS: " + (E.fotos ? (k.conc.length - k.semDepois.length) + " de " + k.conc.length + " pontos" : "não conferidas"));
    ls("Peças extras feitas", g.extras); ls("Outros serviços feitos (ocorrências)", g.feitos); ls("Posições canibalizadas (aviso, não é serviço)", g.canib); ls("Outros avisos", g.avisos);
    L.push("", "Pendências: " + (p.tipo === "sem" ? "sem pendências" : p.tipo === "ha" ? (p.txt || "há, mas não descritas") : "não informado"));
    L.push("Finalizou: " + (k.s.finalizada ? k.s.finalizada.por + " em " + quando(k.s.finalizada.em) : "ainda não"), "Validou: " + (k.s.liberada ? k.s.liberada.por + " em " + quando(k.s.liberada.em) : "ainda não"));
    return L.join("\n");
  }
  function telaDarlan(o, k, previa){
    if(!previa && !k.s.liberada) return '<section class="en-bl"><p>O Darlan só recebe depois que o ADM libera. Abaixo, a prévia do que chegaria.</p></section>' + telaDarlan(o, k, true);
    var entra = k.ocs.filter(function(c){ return c.revisada && c.r.destino === "entra"; }), env = E.env, pr = periodo(k);
    var de = function(f){ return entra.filter(f); }, feitos = de(function(c){ return c.r.oq === "feito" && !c.r.extra; }), extras = de(function(c){ return c.r.oq === "feito" && c.r.extra; }),
        canib = de(function(c){ return c.r.oq === "canib"; }), avisos = de(function(c){ return c.r.oq === "visto" || c.r.oq === "outro"; });
    function grupo(tit, sub, l){ return '<section class="en-bl"><h2>' + tit + ' <span class="en-ct">' + l.length + '</span></h2>' + (sub ? '<small>' + sub + '</small>' : "") + (l.length ? l.map(function(c){
      return '<div class="en-oc feita"><b>OC ' + h(c.x.n) + '</b> · ' + h(c.x.dia ? dia(c.x.dia) : "") + ' · ' + btFotos(c.id, c.fotos.length) + '<br>' + h(c.x.txt || "") + '<br><small>' + h(c.x.pecaRot || (c.x.peca ? rotPeca(c.x.peca) : "Sem peça ligada")) + (c.x.area ? ' · ' + h(c.x.area) : "") + '</small></div>'; }).join("") : "<p>Nenhuma.</p>") + '</section>'; }
    E.texto = textoPacote(o, k, { feitos: feitos, extras: extras, canib: canib, avisos: avisos });
    return '<section class="en-bl"><h2>Pacote para o relatório</h2><p><b>' + h(o.nome.replace(/^TESTE · /, "")) + '</b> · ' + h(o.codigo || "") + '<br>Líder: ' + h(env.lider || "") + (pr ? '<br>Peças concluídas de ' + pr.de + ' a ' + pr.ate : "")
      + '<br>Finalizou: ' + h(k.s.finalizada ? k.s.finalizada.por + " em " + quando(k.s.finalizada.em) : "—") + ' · Validou: ' + h(k.s.liberada ? k.s.liberada.por + " em " + quando(k.s.liberada.em) : "—") + '</p>'
      + '<p>' + k.conc.length + ' pontos concluídos na planta' + (E.fotos ? ', ' + (k.conc.length - k.semDepois.length) + ' com DEPOIS' : "") + ' · ' + extras.length + ' extra(s) · ' + feitos.length + ' outro(s) serviço(s) de ocorrência</p>'
      + '<button type="button" class="en-bt sec" id="en-copiar">Copiar o resumo em texto</button><small> Para colar na ferramenta que monta o relatório.</small><textarea id="en-texto" rows="8" readonly hidden></textarea></section>'
      + blocoQtd(k)
      + grupo("Peças extras feitas", "Fora do projeto. Não somadas na tabela acima.", extras)
      + grupo("Outros serviços feitos (ocorrências)", "O líder disse que foi feito e que não é peça extra.", feitos)
      + grupo("Posições canibalizadas", "Aviso: a peça saiu daqui para outro local. Não conta como serviço.", canib)
      + grupo("Outros avisos", "Registrados, sem serviço feito.", avisos)
      + blocoPend(k, "darlan")
      + blocoIndice(k)
      + '<section class="en-bl"><small>As fotos de cada peça seguem o nome padrão do app (peça + ANTES/DEPOIS).</small></section>';
  }
  function repintar(){ var b = $e("entrega-corpo"), y = b.scrollTop; pintar(); b.scrollTop = y; }
  function pintar(){
    var o = E.obra, box = $e("entrega-corpo"); if(!o || !E.env){ return; }
    var k = contas(o);
    box.innerHTML = cab(o, k) + (E.aba === "lider" ? telaLider(o, k) : E.aba === "adm" ? telaAdm(o, k) : telaDarlan(o, k, false))
      + '<section class="en-bl"><button type="button" class="en-bt sec" id="en-atualizar">Atualizar (ler o último envio de novo)</button> <button type="button" class="en-bt sec" id="en-zerar">Zerar minhas escolhas (só no teste)</button></section>';
    ligar(o, k);
  }
  function ligar(o, k){
    var box = $e("entrega-corpo");
    $e("en-fechar").onclick = fechar;
    box.querySelectorAll("[data-mapa]").forEach(mapa);
    box.querySelectorAll("[data-onde]").forEach(function(b){ b.onclick = function(){ var id = b.getAttribute("data-onde"); E.aberto = E.aberto === id ? null : id; repintar(); }; });
    box.querySelectorAll("[data-tirar]").forEach(function(b){ b.onclick = function(){ pedirFoto(b.getAttribute("data-tirar"), b.getAttribute("data-id"), b.hasAttribute("data-cam")); }; });
    var nv = novas(); box.querySelectorAll("img[data-nova]").forEach(function(im){ var f = nv[+im.getAttribute("data-nova")]; if(!f || !f.blob) return; var u = URL.createObjectURL(f.blob); im.onload = im.onerror = function(){ URL.revokeObjectURL(u); }; im.src = u; });
    if($e("en-enviar")) $e("en-enviar").onclick = enviarAgora;
    if($e("en-copiar")) $e("en-copiar").onclick = function(){ var tx = $e("en-texto"), ok = function(){ aviso("✓ Resumo copiado.", "ok"); avisoSome(3000); };
      tx.value = E.texto; tx.hidden = false; tx.select();
      if(navigator.clipboard) navigator.clipboard.writeText(E.texto).then(ok, function(){}); };
    box.querySelectorAll("[data-aba]").forEach(function(b){ b.onclick = function(){ E.aba = b.getAttribute("data-aba"); pintar(); box.scrollTop = 0; }; });
    box.querySelectorAll("[data-oc]").forEach(function(b){ b.onclick = function(){
      var s = estado(o), id = b.getAttribute("data-oc"), r = s.oc[id] = s.oc[id] || {};
      /* retorno 1 (Codex): trocar o destino não reaproveita a resposta antiga do extra */
      if(b.hasAttribute("data-q")){ var q = b.getAttribute("data-q"); if(r.oq !== q){ delete r.extra; r.oq = q; r.destino = oqDe(r)[3]; } }
      if(b.hasAttribute("data-d")){ var d = b.getAttribute("data-d"); if(r.destino !== d) delete r.extra; r.destino = d; }
      if(b.hasAttribute("data-x")) r.extra = b.getAttribute("data-x") === "1";
      salvar(o, s); var y = box.scrollTop; pintar(); box.scrollTop = y;
      /* fechou a resposta desta OC (fica de fora, ou entra + Sim/Não): vai para a próxima ainda sem resposta */
      var eu = contas(o).ocs.filter(function(c){ return c.id === id; })[0];
      if(eu && eu.revisada && !eu.precisaFoto && !b.hasAttribute("data-d")){
        var prox = contas(o).ocs.filter(function(c){ return !c.revisada; })[0];
        if(prox) irPara("oc-" + prox.id);
      }
    }; });
    box.querySelectorAll("[data-ir]").forEach(function(a){ a.onclick = function(ev){ ev.preventDefault(); irPara(a.getAttribute("data-ir")); }; });
    var busca = $e("en-busca");
    if(busca) busca.oninput = function(){ var q = busca.value.trim().toLowerCase();
      $e("en-indice").querySelectorAll("li").forEach(function(li){ li.hidden = !!q && li.getAttribute("data-busca").indexOf(q) < 0; }); };
    box.querySelectorAll("[data-p]").forEach(function(b){ b.onclick = function(){ var s = estado(o); s.pend.tipo = b.getAttribute("data-p"); salvar(o, s); var y = box.scrollTop; pintar(); box.scrollTop = y; }; });
    var tx = $e("en-pend-txt"); if(tx) tx.onblur = function(){ var s = estado(o); s.pend.txt = tx.value; salvar(o, s); var y = box.scrollTop; pintar(); box.scrollTop = y; };
    var b;
    if((b = $e("en-buscar"))) b.onclick = buscarFotos;
    box.querySelectorAll("[data-foto]").forEach(function(f){ f.onclick = function(ev){ ev.stopPropagation(); abrirGaleria(f.getAttribute("data-foto")); }; });
    box.querySelectorAll("[data-abrir]").forEach(function(f){ f.onclick = function(){ abrirNaPlanta(f.getAttribute("data-abrir"), f.getAttribute("data-id")); }; });
    if((b = $e("en-zerar"))) b.onclick = function(){
      pergunta("Zerar as escolhas desta obra?", "Apaga só a revisão, as pendências, a finalização e a liberação feitas aqui na Entrega. A planta e as fotos continuam.", "Zerar", "Cancelar").then(function(sim){
        if(!sim) return; salvar(o, {}); E.aba = papel() === "adm" ? "adm" : "lider"; pintar(); $e("entrega-corpo").scrollTop = 0; }); };
    if((b = $e("en-atualizar"))) b.onclick = function(){ abrir(true); };
    if((b = $e("en-finalizar"))) b.onclick = function(){
      var kk = contas(o);
      if(kk.bloq.length){ irPara(kk.alvo[0]); return; }   /* com impedimento: leva ao primeiro item a corrigir */
      pergunta("Finalizar " + o.nome.replace(/^TESTE · /, "") + "?", "A obra vai para o ADM conferir e não volta para você." + (kk.avisos.length ? " " + kk.avisos.join(" ") : ""), "Finalizar", "Cancelar").then(function(sim){
        if(!sim) return; var s = estado(o); s.finalizada = { em: new Date().toISOString(), por: quem() }; salvar(o, s); registro("entrega teste: finalizada " + o.id); pintar(); $e("entrega-corpo").scrollTop = 0; });
    };
    if((b = $e("en-desfazer"))) b.onclick = function(){ var s = estado(o); delete s.finalizada; delete s.liberada; salvar(o, s); pintar(); };
    if((b = $e("en-liberar"))) b.onclick = function(){
      var n = contas(o).ocs.filter(function(c){ return c.revisada && c.r.destino === "entra"; }).length;
      pergunta("Liberar para o Darlan?", "O pacote leva " + n + " ocorrência(s), as quantidades, as pendências declaradas e as fotos das peças. As que ficaram de fora não vão.", "Validar e liberar", "Cancelar").then(function(sim){
        if(!sim) return; var s = estado(o); s.liberada = { em: new Date().toISOString(), por: quem() }; salvar(o, s); registro("entrega teste: liberada " + o.id); pintar(); $e("entrega-corpo").scrollTop = 0; });
    };
  }
  function irPara(id){
    var el = id && $e(id), box = $e("entrega-corpo"); if(!el || !box) return;
    var det = el.closest && el.closest("details"); if(det) det.open = true;
    box.scrollTop = el.offsetTop - 70; el.classList.add("en-foco"); setTimeout(function(){ el.classList.remove("en-foco"); }, 1600);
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
      return carregarFotos(o).then(function(){ var bx = $e("entrega-corpo"), y = bx.scrollTop; pintar(); bx.scrollTop = y; });
    }).catch(function(e){ aviso("<b>Não consegui buscar as fotos.</b> " + h(e.message || e), "erro", [{ txt: "OK", fn: function(){ aviso(null); } }]); });
  }
  function abrir(recarregar){
    var o = OBRA; if(!o){ return; }
    if(E.carregando) return;
    if(!recarregar || E.obra !== o){ E.aba = papel() === "adm" ? "adm" : "lider"; }
    E.obra = o; E.carregando = true; E.aberto = null;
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
      return carregarFotos(o).then(function(){ var k0 = contas(o); if(!E.aberto && k0.semDepois && k0.semDepois.length && k0.semDepois.length <= 10) E.aberto = k0.semDepois[0]; pintar(); if(E.fotos && navigator.onLine) buscarFotos(true); });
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
