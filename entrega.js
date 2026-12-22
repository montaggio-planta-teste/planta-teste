/* ENTREGA 0.4 · PROTÓTIPO SÓ NO SITE DE TESTE (Claude, 21/12/2026, pedido do Gustavo).
   Desenho: PLANO_0.4_E_1.07.md §8 + protótipo do Codex (design_0.4) + retorno 1.
   Lê do SharePoint o último envio confirmado da obra aberta e as fotos dos envios (as mesmas da "Sincronizar fotos").
   As escolhas da revisão (OC entra/fica de fora, extra, pendências, finalizar, liberar) ficam SÓ NESTE APARELHO
   (localStorage "online:entrega-teste:<obra>"): nada é gravado no SharePoint e nenhum aviso é enviado.
   Não existe no app_0.3 nem na produção: o montar_site_teste.py copia este arquivo e liga o botão "Entrega". */
(function(){
  "use strict";
  var E = { obra: null, env: null, pecas: null, fotos: null, aba: "lider", carregando: false };

  function $e(id){ return document.getElementById(id); }
  function h(s){ return esc(s); }
  function chave(o){ return "entrega-teste:" + o.id; }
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
  function abrirNaPlanta(tipo, id){
    var d = null; try{ d = $e("planta").contentDocument; }catch(e){}
    var cx = d && d.getElementById(tipo === "oc" ? "o-lista" : "escolha"); if(!cx) { aviso("Não consegui abrir na planta. Procure pelo código.", "erro"); avisoSome(5000); return; }
    fechar();
    if(tipo === "peca" && !d.getElementById(id)){
      var a = (E.pecas[id] || {}).a;
      [].some.call(d.querySelectorAll("#abas button[data-area]"), function(b){ var n = b.querySelector("span"); if(a && n && n.textContent === a){ b.click(); return true; } return false; });
    }
    var bt = d.createElement("button"); bt.type = "button"; bt.hidden = true; bt.setAttribute(tipo === "oc" ? "data-oc-abre" : "data-id", id);
    cx.appendChild(bt); bt.click(); bt.remove();
  }
  function listaOcs(env){
    var oc = env.oc || {}, l = [];
    if(Array.isArray(oc)) oc.forEach(function(x){ if(x && x.id) l.push([x.id, x]); });
    else Object.keys(oc).forEach(function(k){ l.push([k, oc[k]]); });
    return l.filter(function(p){ return !p[1].apagada; }).sort(function(a, b){ return (a[1].n || 0) - (b[1].n || 0); });
  }
  function fotosDe(id, alvo){
    if(!E.fotos) return [];
    return E.fotos.filter(function(f){
      var ps = typeof Nucleo.pecasDaFoto === "function" ? Nucleo.pecasDaFoto(f, E.env.grupos) : [f.peca];
      return (f.peca === id || ps.indexOf(id) >= 0) && (!alvo || f.alvo === alvo);
    });
  }

  /* toque na contagem abre a galeria do app (22/12): lider, ADM e Darlan conferem a evidencia sem sair da Entrega */
  function btFotos(id, n){ return n ? '<button type="button" class="en-foto" data-foto="' + h(id) + '">Ver ' + n + (n === 1 ? " foto" : " fotos") + '</button>' : "sem foto"; }

  /* ---------- as contas (fatos do envio; regras do §8.3) ---------- */
  function contas(o){
    var env = E.env, s = estado(o), reg = env.reg || {}, P = E.pecas || {};
    var conc = Object.keys(reg).filter(function(k){ return reg[k] && reg[k].st === "concluido"; });
    var tipos = {};
    Object.keys(P).forEach(function(k){ var t = P[k].i || "?"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 }; tipos[t].projeto += (P[k].q || 1); });
    conc.forEach(function(k){ var t = P[k] ? P[k].i : "Fora da planta"; tipos[t] = tipos[t] || { projeto: 0, conc: 0, fora: 0 };
      tipos[t].conc += (P[k] ? P[k].q || 1 : 1); if(!P[k]) tipos[t].fora++; });
    var semDepois = E.fotos ? conc.filter(function(k){ return !fotosDe(k, "fim").length; }) : null;
    var comAntes = E.fotos ? conc.filter(function(k){ return fotosDe(k, "ini").length; }).length : null;
    var ocs = listaOcs(env).map(function(p){
      var id = p[0], x = p[1], r = s.oc[id] || {}, fotos = fotosDe(id);
      var precisaFoto = r.destino === "entra" && r.extra === true && !fotos.length;
      return { id: id, x: x, r: r, fotos: fotos, revisada: r.destino === "fora" || (r.destino === "entra" && (r.extra === true || r.extra === false)), precisaFoto: precisaFoto };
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
  function linhaFalta(id){ return '<li><span>' + h(rotPeca(id)) + '</span><em>sem DEPOIS</em>' + btAbrir("peca", id) + '</li>'; }
  function blocoFotos(k){
    if(!E.fotos) return '<section class="en-bl" id="en-b-fotos"><h2>Fotos do DEPOIS</h2><p>Para conferir, este aparelho precisa das fotos dos envios.</p><button type="button" class="en-bt" id="en-buscar">Buscar fotos dos envios</button></section>';
    var t = '<section class="en-bl" id="en-b-fotos"><h2>Fotos do DEPOIS (por ponto) <span class="en-ct">' + (k.conc.length - k.semDepois.length) + ' de ' + k.conc.length + '</span></h2>'
      + '<small>DEPOIS é obrigatório em toda peça concluída. ANTES é opcional (' + k.comAntes + ' com ANTES). Foto em grupo conta para cada peça do grupo.</small>';
    if(!k.semDepois.length) return t + '<p class="en-ok">✓ Todas as peças concluídas têm DEPOIS.</p></section>';
    t += '<p class="en-dica">Para resolver: toque em Abrir na planta, tire ou vincule o DEPOIS e faça ENVIAR. Depois volte aqui e toque em Atualizar.</p>';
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
  function blocoOcs(k, modo){
    var lst = k.ocs; if(!lst.length) return '<section class="en-bl"><h2>Ocorrências</h2><p>Nenhuma ocorrência registrada.</p></section>';
    var t = '<section class="en-bl"><h2>Revisão das ocorrências <span class="en-ct">' + k.nRev + ' de ' + lst.length + ' revisadas</span></h2>'
      + '<small>Ocorrência em texto livre (planta 1.05/1.06): o líder decide o que entra no relatório. Foto só é obrigatória quando a ocorrência é peça extra feita.</small>';
    lst.forEach(function(c){
      var x = c.x, r = c.r, peca = x.pecaRot || (x.peca ? rotPeca(x.peca) : "");
      t += '<div class="en-oc' + (c.revisada ? " feita" : "") + '" id="oc-' + h(c.id) + '"><div class="en-oc-t"><b>OC ' + h(x.n) + '</b> · ' + h(x.dia || "") + ' · '
        + btFotos(c.id, c.fotos.length) + '<br>' + h(x.txt || "(sem texto)") + '<br><small>' + (peca ? "Peça: " + h(peca) : "Sem peça ligada") + '</small></div>';
      if(modo === "lider" && !k.s.finalizada){
        t += '<div class="en-esc"><button type="button" data-oc="' + h(c.id) + '" data-d="entra" class="' + (r.destino === "entra" ? "on" : "") + '">Entra no relatório</button>'
          + '<button type="button" data-oc="' + h(c.id) + '" data-d="fora" class="' + (r.destino === "fora" ? "on" : "") + '">Fica de fora</button></div>';
        if(r.destino === "entra") t += '<div class="en-esc"><span>É peça extra feita?</span><button type="button" data-oc="' + h(c.id) + '" data-x="1" class="' + (r.extra === true ? "on" : "") + '">Sim</button>'
          + '<button type="button" data-oc="' + h(c.id) + '" data-x="0" class="' + (r.extra === false ? "on" : "") + '">Não</button></div>';
        if(c.precisaFoto) t += '<p class="en-alerta">Extra sem foto: tire a foto da ocorrência na planta e faça ENVIAR.</p>' + btAbrir("oc", c.id);
      } else {
        t += '<p class="en-dest">' + (r.destino === "entra" ? "Entra no relatório" + (r.extra === true ? " · extra" : r.extra === false ? " · não é extra" : "") : r.destino === "fora" ? "Fica de fora (só o ADM vê)" : "Não revisada") + '</p>';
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
    return blocoFotos(k) + blocoOcs(k, "lider") + blocoPend(k, "lider") + blocoQtd(k) + fim;
  }
  function telaAdm(o, k){
    if(!k.s.finalizada) return '<section class="en-bl"><p>O líder ainda não finalizou. O ADM só entra depois disso (sem devolver a obra).</p></section>' + blocoFotos(k) + blocoOcs(k, "adm") + blocoQtd(k);
    var fora = k.ocs.filter(function(c){ return c.r.destino === "fora"; });
    return '<section class="en-bl"><h2>Ficaram de fora · só o ADM vê</h2>' + (fora.length ? '<ul class="en-lista">' + fora.map(function(c){ return '<li><span>OC ' + h(c.x.n) + ' · ' + h(c.x.txt || "") + '</span>' + btFotos(c.id, c.fotos.length) + '</li>'; }).join("") + '</ul>' : "<p>Nenhuma.</p>") + '</section>'
      + telaDarlan(o, k, true)
      + (k.s.liberada ? "" : '<section class="en-bl"><button type="button" class="en-bt" id="en-liberar">Validar e liberar para o Darlan</button><small>Correção extrema: o ADM corrige por código, sem devolver ao líder.</small></section>');
  }
  function telaDarlan(o, k, previa){
    if(!previa && !k.s.liberada) return '<section class="en-bl"><p>O Darlan só recebe depois que o ADM libera. Abaixo, a prévia do que chegaria.</p></section>' + telaDarlan(o, k, true);
    var entra = k.ocs.filter(function(c){ return c.r.destino === "entra"; }), env = E.env;
    var extras = entra.filter(function(c){ return c.r.extra === true; }).length;
    return '<section class="en-bl"><h2>Pacote para o relatório</h2><p><b>' + h(o.nome.replace(/^TESTE · /, "")) + '</b> · ' + h(o.codigo || "") + '<br>Líder: ' + h(env.lider || "")
      + ' · Finalizou: ' + h(k.s.finalizada ? k.s.finalizada.por + " em " + quando(k.s.finalizada.em) : "—") + ' · Validou: ' + h(k.s.liberada ? k.s.liberada.por + " em " + quando(k.s.liberada.em) : "—") + '</p>'
      + '<p>' + k.conc.length + ' pontos concluídos na planta' + (E.fotos ? ', ' + (k.conc.length - k.semDepois.length) + ' com DEPOIS' : "") + ' · ' + entra.length + ' ocorrência(s) no relatório' + (extras ? ' (' + extras + ' extra)' : "") + '</p></section>'
      + blocoQtd(k)
      + '<section class="en-bl"><h2>Ocorrências no relatório</h2>' + (entra.length ? entra.map(function(c){ return '<div class="en-oc feita"><b>OC ' + h(c.x.n) + '</b>' + (c.r.extra ? " · extra" : "") + ' · ' + btFotos(c.id, c.fotos.length) + '<br>' + h(c.x.txt || "") + '<br><small>' + h(c.x.pecaRot || (c.x.peca ? rotPeca(c.x.peca) : "Sem peça ligada")) + '</small></div>'; }).join("") : "<p>Nenhuma.</p>") + '</section>'
      + blocoPend(k, "darlan")
      + blocoIndice(k)
      + '<section class="en-bl"><small>As fotos de cada peça seguem o nome padrão do app (peça + ANTES/DEPOIS).</small></section>';
  }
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
    box.querySelectorAll("[data-aba]").forEach(function(b){ b.onclick = function(){ E.aba = b.getAttribute("data-aba"); pintar(); box.scrollTop = 0; }; });
    box.querySelectorAll("[data-oc]").forEach(function(b){ b.onclick = function(){
      var s = estado(o), id = b.getAttribute("data-oc"), r = s.oc[id] = s.oc[id] || {};
      /* retorno 1 (Codex): trocar o destino não reaproveita a resposta antiga do extra */
      if(b.hasAttribute("data-d")){ var d = b.getAttribute("data-d"); if(r.destino !== d) delete r.extra; r.destino = d; }
      if(b.hasAttribute("data-x")) r.extra = b.getAttribute("data-x") === "1";
      salvar(o, s); var y = box.scrollTop; pintar(); box.scrollTop = y;
      /* fechou a resposta desta OC (fica de fora, ou entra + Sim/Não): vai para a próxima ainda sem resposta */
      if(r.destino === "fora" || r.extra === true || r.extra === false){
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
      var n = contas(o).ocs.filter(function(c){ return c.r.destino === "entra"; }).length;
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
    return Nucleo.fotosSincronizadas(o.id).then(function(s){ E.fotos = s.fotos.length ? s.fotos : null; });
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
    E.obra = o; E.carregando = true;
    $e("entrega").hidden = false; $e("entrega-corpo").innerHTML = '<p class="en-nota">Lendo o último envio confirmado de ' + h(o.nome) + '…</p>';
    buscarPlanta(o).then(function(html){
      if(!html) throw new Error("planta não abriu (precisa de sinal na primeira vez)");
      E.pecas = jsonDaPlanta(html, "PECAS"); E.ident = Nucleo.identidadeDaPlanta(html);
      if((o.familia && o.familia !== "peca") || !E.pecas || !Object.keys(E.pecas).length) return { achou: false, indisponivel: true };   /* sem lista de peças: módulo, rua/nível, remanejamento, 1.0 */
      return Nucleo.ultimoEnvioConfirmado(o, { listar: listarPasta, baixarInicio: baixarInicio, baixarFaixa: baixarFaixa, identidade: E.ident });
    }).then(function(env){
      if(env.indisponivel){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st info"><b>Fechamento ainda não disponível para este tipo de obra.</b><br>A Entrega 0.4 cobre obra tradicional por peça. Rua/nível, remanejamento, módulo e 1.0 vêm depois.</div>'; $e("en-fechar").onclick = fechar; return; }
      if(!env.achou){ E.env = null; $e("entrega-corpo").innerHTML = '<div class="en-topo"><b>Entrega</b><button type="button" id="en-fechar">Voltar à planta</button></div><div class="en-st bloq"><b>Ainda não há envio completo desta obra.</b><br>A Entrega lê o que foi enviado. Faça ENVIAR na planta e volte aqui.</div>'; $e("en-fechar").onclick = fechar; return; }
      E.env = env;
      return carregarFotos(o).then(function(){ pintar(); if(E.fotos && navigator.onLine) buscarFotos(true); });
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
    new MutationObserver(ver).observe(f, { attributes: true, attributeFilter: ["hidden"] }); ver();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", prender); else prender();
  window.EntregaTeste = { abrir: abrir, _contas: contas, _E: E, _jsonDaPlanta: jsonDaPlanta };
})();
