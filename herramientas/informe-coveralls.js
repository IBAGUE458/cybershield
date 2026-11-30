#!/usr/bin/env node
/**
 * Genera INFORME-COVERALLS-CyberShield.html: UN SOLO ARCHIVO con el resultado de Coveralls explicado.
 * Entradas: herramientas/datos-coveralls.json (datos de la API pública de Coveralls y de GitHub Actions)
 *           coverage/lcov.info (opcional: para listar las líneas sin cubrir con su código)
 * Uso: node herramientas/informe-coveralls.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const datos = JSON.parse(fs.readFileSync(path.join(__dirname, 'datos-coveralls.json'), 'utf8'));
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v, d = 0) => (v === undefined || v === null || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }));
const fecha = (iso) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';

const builds = datos.builds.slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
const ultimo = builds[builds.length - 1];
const primero = builds[0];

/* ---------- Líneas sin cubrir (desde lcov.info) ---------- */
const EXPLICA = {
  'servidor.js': [
    [[66, 67], 'Error al leer CyberShield.html del disco (el archivo existe siempre en las pruebas).', 'Probar arrancando el servidor sin el archivo.'],
    [[161, 172], 'Cálculo de percentiles y conteo de errores del resumen interno, solo cuando ya hay peticiones registradas.', 'Hacer peticiones antes de pedir el resumen en la prueba del event loop.'],
    [[216, 231], 'El panel HTML /observabilidad. Se prueba con k6 y JMeter, pero ninguna de las 27 suites lo visita.', 'Añadir una prueba que pida /observabilidad y compruebe el panel.'],
    [[283, 285], 'Escritura de logs en consola o en archivo (las pruebas arrancan el servidor sin logs).', 'Probar el servidor con la opción logFile.'],
    [[335, 337], 'Error 500 cuando el HTML no está disponible.', 'Igual que las líneas 66–67.'],
    [[350, 351], 'Respuesta del panel /observabilidad (misma causa que las líneas 216–231).', 'Igual que las líneas 216–231.']
  ],
  'src/cybershield.js': [
    [[710, 711], 'Respaldo con Math.random si el navegador no tuviera crypto.getRandomValues (todos los navegadores modernos lo tienen).', 'Se puede eliminar el respaldo o simularlo en una prueba.'],
    [[1111, 1111], 'Tipo de contexto de pregunta desconocido (todas las preguntas tienen un tipo válido).', 'Código defensivo; no hace falta probarlo.'],
    [[1205, 1205], 'Tipo de respuesta desconocido (no existe en el banco de preguntas).', 'Código defensivo; no hace falta probarlo.'],
    [[1555, 1555], 'Sincronización entre pestañas: ocurre en una segunda pestaña que no se mide.', 'Medir también la cobertura de la segunda pestaña en la suite 23.']
  ]
};
function sinCubrir() {
  const lcov = path.join(RAIZ, 'coverage', 'lcov.info');
  if (!fs.existsSync(lcov)) return null;
  const res = {}; let actual = null;
  for (const l of fs.readFileSync(lcov, 'utf8').split('\n')) {
    if (l.startsWith('SF:')) { actual = l.slice(3); res[actual] = []; }
    else if (l.startsWith('DA:') && actual) { const [ln, c] = l.slice(3).split(','); if (c === '0') res[actual].push(Number(ln)); }
  }
  return res;
}
const huecos = sinCubrir();
function bloqueHuecos(archivo) {
  if (!huecos || !huecos[archivo]) return '';
  const codigo = fs.readFileSync(path.join(RAIZ, archivo), 'utf8').split('\n');
  const grupos = (EXPLICA[archivo] || []).map(([[a, b], que, mejora]) => {
    const lineas = huecos[archivo].filter((x) => x >= a && x <= b);
    if (!lineas.length) return '';
    const muestra = codigo[lineas[0] - 1].trim().slice(0, 110);
    return `<tr><td><code>${a === b ? a : a + '–' + b}</code></td><td>${lineas.length}</td><td><code>${esc(muestra)}</code></td><td>${esc(que)}</td><td>${esc(mejora)}</td></tr>`;
  }).join('');
  return `<h3><code>${esc(archivo)}</code> · ${huecos[archivo].length} líneas sin cubrir</h3>
<div class="tw"><table><tr><th>Líneas</th><th>Nº</th><th>Código (primera línea)</th><th>Qué es y por qué no se ejecuta</th><th>Cómo cubrirlo</th></tr>${grupos}</table></div>`;
}

/* ---------- Gráfica de evolución ---------- */
function grafica() {
  const W = 760, H = 200, P = 46;
  const ys = builds.map((b) => b.pct);
  const min = Math.floor(Math.min(...ys) * 10) / 10 - 0.1, max = Math.ceil(Math.max(...ys) * 10) / 10 + 0.1;
  const x = (i) => P + (i / Math.max(1, ys.length - 1)) * (W - P - 20);
  const y = (v) => H - 30 - ((v - min) / (max - min)) * (H - 50);
  const pts = ys.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const puntos = ys.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="#10b981"/><text x="${x(i).toFixed(1)}" y="${(y(v) - 9).toFixed(1)}" class="lbl" text-anchor="middle">${n(v, 2)}</text>
<text x="${x(i).toFixed(1)}" y="${H - 10}" class="lbl" text-anchor="middle">${esc(builds[i].commit.slice(0, 7))}</text>`).join('');
  return `<figure><figcaption>Cobertura registrada por Coveralls en cada build (eje vertical ampliado entre ${n(min, 1)} % y ${n(max, 1)} %)</figcaption>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de la cobertura"><line x1="${P}" y1="${H - 30}" x2="${W - 20}" y2="${H - 30}" class="eje"/>
<text x="4" y="${y(max) + 4}" class="lbl">${n(max, 1)} %</text><text x="4" y="${y(min) + 4}" class="lbl">${n(min, 1)} %</text>
<polyline fill="none" stroke="#10b981" stroke-width="2" points="${pts}"/>${puntos}</svg></figure>`;
}

const filasBuilds = builds.slice().reverse().map((b) => `<tr><td>${esc(fecha(b.fecha))}</td><td><code>${esc(b.commit.slice(0, 7))}</code></td><td>${esc(b.mensaje)}</td>
<td><b>${n(b.pct, 2)} %</b></td><td class="${b.cambio > 0 ? 'ok' : b.cambio < 0 ? 'mu' : ''}">${b === primero ? 'primer build' : (b.cambio > 0 ? '+' : '') + n(b.cambio, 3)}</td>
<td>${n(b.pruebas.superadas)} / ${n(b.pruebas.total)}${b.pruebas.omitidas ? ` <small>(${b.pruebas.omitidas} omitidas)</small>` : ''}</td>
<td><a href="${esc(b.url)}">Coveralls</a> · <a href="${esc(b.run)}">Actions</a></td></tr>`).join('')
  + `<tr class="fallo"><td>${esc(fecha(datos.fallida.fecha))}</td><td><code>${esc(datos.fallida.commit)}</code></td><td>${esc(datos.fallida.mensaje)}</td><td colspan="2" class="ko">No subido</td><td>158 / 160 <small>(2 omitidas)</small></td><td><a href="${esc(datos.fallida.run)}">Actions</a></td></tr>`;

const filaArchivo = (f) => `<tr><td><code>${esc(f.nombre)}</code></td><td>${n(f.lineas)}</td><td>${n(f.cubiertas)}</td><td>${n(f.sinCubrir)}</td>
<td>${n(f.ramasCubiertas)} / ${n(f.ramasCubiertas + f.ramasSinCubrir)}</td><td><b>${n(f.pct, 2)} %</b></td></tr>`;
const archivosUltimo = ultimo.archivos;
const servPrimero = primero.archivos.find((f) => f.nombre === 'servidor.js');
const servUltimo = ultimo.archivos.find((f) => f.nombre === 'servidor.js');
const juego = ultimo.archivos.find((f) => f.nombre === 'src/cybershield.js');
const okBuilds = builds.length;
const totalPruebas = ultimo.pruebas;
const L = ultimo.lineas, B = ultimo.ramas;

const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Informe Coveralls CyberShield</title>
<style>:root{--bg:#f6f8fc;--s:#fff;--b:#d8deea;--t:#0f172a;--t2:#334155;--m:#64748b;--c:#0e7490;--ok:#047857;--ko:#be123c;--av:#b45309;--hl:#ecfeff}
@media (prefers-color-scheme: dark){:root{--bg:#070b14;--s:#111a2e;--b:#1f2c47;--t:#e8eefc;--t2:#b4c0da;--m:#8492b0;--c:#22d3ee;--ok:#10b981;--ko:#f43f5e;--av:#f59e0b;--hl:#0b2530}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}main{max-width:1120px;margin:0 auto;padding:28px 16px 64px}
h1{font-size:1.75rem;margin:0 0 6px;line-height:1.2}h2{font-size:1.25rem;margin:38px 0 10px;border-bottom:2px solid var(--b);padding-bottom:6px}h3{font-size:1.02rem;margin:20px 0 6px}p,li{color:var(--t2)}small{color:var(--m)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:18px 0}.kpi{background:var(--s);border:1px solid var(--b);border-radius:12px;padding:14px}.kpi small{display:block}.kpi b{font:700 1.4rem ui-monospace,Menlo,Consolas,monospace}.kpi span{display:block;font-size:.8rem;color:var(--m)}
.tw{overflow-x:auto}table{width:100%;border-collapse:collapse;background:var(--s);font-size:.88rem}th,td{border:1px solid var(--b);padding:7px 9px;text-align:left;vertical-align:top}th{color:var(--c)}tr.fallo td{background:var(--hl)}
.ok{color:var(--ok);font-weight:700}.ko{color:var(--ko);font-weight:700}.mu{color:var(--m)}a{color:var(--c)}code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.88em;word-break:break-all}
.tarjeta{background:var(--s);border:1px solid var(--b);border-radius:12px;padding:16px;margin:12px 0}.nota{background:var(--s);border-left:5px solid var(--c);padding:12px 16px;border-radius:0 12px 12px 0;margin:14px 0}
.veredicto{background:var(--s);border:2px solid var(--ok);border-radius:14px;padding:16px 20px;margin:16px 0}.flujo{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.85rem;background:var(--s);border:1px solid var(--b);border-radius:12px;padding:14px;overflow-x:auto;white-space:pre}
dl{display:grid;grid-template-columns:minmax(150px,220px) 1fr;background:var(--s);border:1px solid var(--b);border-radius:12px;overflow:hidden;margin:0}dt,dd{margin:0;padding:10px 14px;border-bottom:1px solid var(--b)}dt{font-weight:700;color:var(--c)}dd{color:var(--t2)}
@media (max-width:640px){dl{grid-template-columns:1fr}dt{border-bottom:0;padding-bottom:0}}
figure{margin:12px 0}figcaption{font-size:.88rem;color:var(--t2);margin-bottom:4px}svg{width:100%;height:auto;display:block}svg .eje{stroke:var(--b)}svg .lbl{fill:var(--m);font-size:11px}</style></head><body><main>

<h1>Informe de cobertura de código con Coveralls · CyberShield</h1>
<p>Repositorio <a href="https://github.com/${esc(datos.repositorio)}">github.com/${esc(datos.repositorio)}</a> · panel en <a href="${esc(datos.paginaCoveralls)}">${esc(datos.paginaCoveralls)}</a><br>
<small>Datos obtenidos de la API pública de Coveralls y de los registros de GitHub Actions el ${esc(fecha(datos.obtenido))}.</small></p>

<div class="veredicto"><b class="ok">Resultado: cobertura del ${n(ultimo.pct, 2)} % según Coveralls, con todas las pruebas superadas.</b>
<p style="margin:6px 0 0">Coveralls recibió <b>${okBuilds} builds</b> desde GitHub Actions, uno por cada <code>push</code> a <code>main</code>, y en todos se superaron las ${n(totalPruebas.superadas)} pruebas (0 fallidas). La cobertura pasó del <b>${n(primero.pct, 2)} %</b> al <b>${n(ultimo.pct, 2)} %</b>. El código del juego (<code>src/cybershield.js</code>) está cubierto al <b>${n(juego.pct, 1)} %</b> y el servidor (<code>servidor.js</code>) al <b>${n(servUltimo.pct, 1)} %</b>.</p></div>

<div class="kpis">
<div class="kpi"><small>Cobertura Coveralls</small><b class="ok">${n(ultimo.pct, 2)} %</b><span>líneas + ramas combinadas</span></div>
<div class="kpi"><small>Líneas cubiertas</small><b>${n(L[0])} / ${n(L[1])}</b><span>${n((L[0] / L[1]) * 100, 2)} %</span></div>
<div class="kpi"><small>Ramas cubiertas</small><b>${n(B[0])} / ${n(B[1])}</b><span>${n((B[0] / B[1]) * 100, 2)} %</span></div>
<div class="kpi"><small>Builds en Coveralls</small><b>${okBuilds}</b><span>+1 rechazado (repo privado)</span></div>
<div class="kpi"><small>Pruebas por build</small><b class="ok">${n(totalPruebas.superadas)}/${n(totalPruebas.total)}</b><span>${totalPruebas.omitidas} omitidas · 0 fallidas</span></div>
</div>

<h2>1. Qué es la cobertura de código y qué hace Coveralls</h2>
<p>La <b>cobertura de código</b> mide qué parte del código se ejecuta mientras pasan las pruebas automáticas. Si una línea nunca se ejecuta en ninguna prueba, un fallo en ella pasaría desapercibido. <b>Coveralls</b> es un servicio en la nube que <b>recibe</b> el informe de cobertura en cada cambio, guarda el historial, muestra cada archivo línea a línea (verde = probada, rojo = sin probar) y genera la insignia del README. Coveralls no ejecuta las pruebas: solo recibe y analiza el resultado.</p>
<div class="flujo">git push a GitHub
   │
   ▼
GitHub Actions (.github/workflows/cobertura.yml)
   1. instala Node.js 22, dependencias y Chromium
   2. npm run cobertura → 27 suites de pruebas midiendo la cobertura
        · servidor.js        → c8 (V8 de Node.js)
        · src/cybershield.js → V8 de Chromium vía Playwright, atribuido línea a línea al archivo fuente
   3. genera coverage/lcov.info
   4. coverallsapp/github-action@v2 sube lcov.info a Coveralls
   │
   ▼
Coveralls: porcentaje, historial, detalle por archivo e insignia</div>

<h2>2. Cómo calcula Coveralls el porcentaje</h2>
<p>Coveralls da <b>un único número</b> que combina líneas y ramas. Por eso no coincide con el porcentaje de líneas que muestra el comando local:</p>
<div class="tw"><table><tr><th>Medida</th><th>Cálculo (último build)</th><th>Resultado</th></tr>
<tr><td>Solo líneas (comando local <code>npm run cobertura</code>)</td><td>${n(L[0])} ÷ ${n(L[1])}</td><td>${n((L[0] / L[1]) * 100, 2)} %</td></tr>
<tr><td>Solo ramas</td><td>${n(B[0])} ÷ ${n(B[1])}</td><td>${n((B[0] / B[1]) * 100, 2)} %</td></tr>
<tr><td><b>Coveralls (líneas + ramas)</b></td><td>(${n(L[0])} + ${n(B[0])}) ÷ (${n(L[1])} + ${n(B[1])})</td><td><b>${n(ultimo.pct, 2)} %</b></td></tr></table></div>
<div class="nota">Calculando la cobertura combinada con el <code>lcov.info</code> generado en local sale exactamente el mismo ${n(ultimo.pct, 2)} %: el informe local y Coveralls coinciden. Una <b>rama</b> es cada camino posible de una decisión (los dos lados de un <code>if</code>, de un <code>? :</code> o de un <code>||</code>). Es la medida más exigente, porque obliga a probar también el camino "raro".</div>

<h2>3. Historial de builds</h2>
${grafica()}
<div class="tw"><table><tr><th>Fecha</th><th>Commit</th><th>Cambio subido</th><th>Cobertura</th><th>Variación</th><th>Pruebas</th><th>Enlaces</th></tr>${filasBuilds}</table></div>
<h3>Qué quiere decir</h3>
<ul>
<li><b>Primer intento rechazado:</b> el repositorio era privado y Coveralls solo es gratuito para repositorios públicos. Las pruebas pasaron igualmente (158/160); solo falló la subida. Al hacer público el repositorio, el siguiente <code>push</code> se subió sin problemas.</li>
<li><b>Subida del ${n(primero.pct, 2)} % al ${n(ultimo.pct, 2)} %</b> en el commit de New Relic: se añadió una prueba que arranca el servidor con telemetría y le envía tráfico. Eso ejecutó código del servidor que antes no se probaba: <code>servidor.js</code> pasó del ${n(servPrimero.pct, 1)} % al ${n(servUltimo.pct, 1)} %.</li>
<li><b>Variaciones de ±0,003–0,006 %:</b> son normales. Unas pocas ramas dependen del ritmo de las peticiones (el limitador anti-DoS o el retardo del event loop) y pueden ejecutarse o no según la velocidad de la máquina de GitHub. Equivalen a 1 rama de ${n(B[1])}.</li>
<li><b>Los commits de documentación no cambian la cobertura</b>: el código medido es el mismo.</li>
</ul>

<h2>4. Cobertura por archivo (último build)</h2>
<div class="tw"><table><tr><th>Archivo</th><th>Líneas relevantes</th><th>Cubiertas</th><th>Sin cubrir</th><th>Ramas cubiertas</th><th>Cobertura Coveralls</th></tr>${archivosUltimo.map(filaArchivo).join('')}</table></div>
<p><b>Qué quiere decir:</b> <code>src/cybershield.js</code> es toda la lógica del juego (preguntas, puntuación, pistas, cronómetro, guardado, informe…) y casi todo está probado: solo quedan ${n(juego.sinCubrir)} líneas sin ejecutar: código defensivo para casos que no ocurren en un navegador moderno y la sincronización entre pestañas, que no se mide. <code>servidor.js</code> tiene más huecos porque algunas funciones solo se usan en las pruebas de rendimiento (k6/JMeter), que no se miden en la cobertura.</p>
<p><small>"Líneas relevantes" son las líneas con código ejecutable: no cuentan los comentarios ni las líneas en blanco.</small></p>

<h2>5. Qué queda sin cubrir y cómo mejorarlo</h2>
${huecos ? bloqueHuecos('src/cybershield.js') + bloqueHuecos('servidor.js') : '<p>Ejecuta <code>npm run cobertura</code> para listar las líneas sin cubrir.</p>'}
<div class="nota"><b>Recomendación principal:</b> añadir una prueba automática que visite <code>/observabilidad</code> y arranque el servidor con logs a archivo. Con eso, <code>servidor.js</code> pasaría aproximadamente del ${n(servUltimo.pct, 0)} % al 95 %, y la cobertura total de Coveralls superaría el 98 %.</div>

<h2>6. Umbrales y garantías</h2>
<ul>
<li>El comando <code>npm run cobertura</code> <b>falla</b> si las líneas o las funciones bajan del 80 %, o las ramas del 70 %. Así una bajada importante de cobertura rompe el build en GitHub Actions.</li>
<li>Se <b>descartan</b> las mediciones incompletas del navegador: la primera versión daba un 100 % falso porque el conversor contaba como ejecutadas las líneas sin datos.</li>
<li>La insignia del README (<i>coverage ${n(ultimo.pct, 0)} %</i>) se actualiza sola en cada <code>push</code>.</li>
</ul>

<h2>7. Glosario</h2>
<dl>
<dt>Cobertura de líneas</dt><dd>Porcentaje de líneas ejecutables que se ejecutaron al menos una vez durante las pruebas.</dd>
<dt>Cobertura de ramas</dt><dd>Porcentaje de caminos de decisión recorridos (cada lado de un if, de un ?: o de un ||).</dd>
<dt>Build</dt><dd>Cada envío de cobertura a Coveralls. Aquí, uno por cada push a la rama main.</dd>
<dt>Variación (coverage change)</dt><dd>Diferencia de cobertura respecto al build anterior.</dd>
<dt>LCOV (lcov.info)</dt><dd>Formato estándar de texto con la cobertura línea a línea y rama a rama. Es lo que se sube a Coveralls.</dd>
<dt>c8 / V8</dt><dd>V8 es el motor de JavaScript de Chrome y Node.js, que mide qué código se ejecuta. c8 es la herramienta que recoge esa medición en Node.js.</dd>
<dt>GitHub Actions</dt><dd>El servicio de GitHub que ejecuta automáticamente las pruebas y la subida a Coveralls en cada cambio.</dd>
</dl>

<h2>8. Cómo verlo y repetirlo</h2>
<ol><li>Panel de Coveralls: <a href="${esc(datos.paginaCoveralls)}">${esc(datos.paginaCoveralls)}</a>. Pulsa un archivo para verlo línea a línea.</li>
<li>Ejecuciones: pestaña <b>Actions</b> del repositorio. Cada una incluye el artefacto descargable <i>informe-cobertura</i> con el informe HTML.</li>
<li>En tu PC: <code>npm run cobertura</code> y abre <code>coverage/index.html</code>.</li>
<li>Regenerar este informe: <code>node herramientas/informe-coveralls.js</code>.</li></ol>
</main></body></html>`;

fs.writeFileSync(path.join(RAIZ, 'INFORME-COVERALLS-CyberShield.html'), html);
console.log('Informe: INFORME-COVERALLS-CyberShield.html');
