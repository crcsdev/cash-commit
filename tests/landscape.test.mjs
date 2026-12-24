import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Layout landscape (Caio, 2026-12-23): girar o iPhone aproveita a
// largura em colunas; retrato continua como estava.
const index = readFileSync(new URL("../src/app/index.tsx", import.meta.url), "utf8");
const appJson = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8"));
const manifest = JSON.parse(readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"));

test("orientacao liberada no app nativo e no PWA", () => {
  assert.equal(appJson.expo.orientation, "default");
  assert.equal(manifest.orientation, "any");
  // Todo Modal aceita landscape no iOS nativo.
  const modals = (index.match(/<Modal\n/g) || []).length;
  const supported = (index.match(/supportedOrientations=\{\["portrait", "landscape"\]\}/g) || []).length;
  assert.equal(supported, modals);
});

test("landscape detectado pela janela e repassado aos estilos", () => {
  assert.match(index, /useWindowDimensions/);
  assert.match(index, /const landscape = windowWidth > windowHeight/);
  assert.match(index, /makeStyles\(colors, fontFamily, landscape\)/);
  assert.match(index, /const contentMax = landscape \? 1100 : 640/);
  assert.match(index, /const chartHeight = landscape \? 72 : 96/);
});

test("inicial em colunas no landscape, coluna unica no retrato", () => {
  assert.match(index, /styles\.homeGrid/);
  assert.match(index, /homeGrid: landscape/);
  assert.match(index, /flexDirection: "row",\n\s+flexWrap: "wrap",\n\s+gap: 12/);
  assert.match(index, /homeGridCard: landscape/);
  assert.match(index, /flexBasis: "48%"/);
  // Categorias com porcentagem continuam na inicial.
  assert.match(index, /categoryShares\.get\(row\.category\)/);
});

test("extrato largo com filtros em colunas no landscape", () => {
  assert.match(index, /styles\.filterGroups/);
  assert.match(index, /filterGroups: landscape/);
  assert.match(index, /filterGroup: landscape/);
  assert.match(index, /flexBasis: "23%"/);
  // Filtros continuam recolhidos por padrao.
  assert.match(index, /const \[filtersOpen, setFiltersOpen\] = useState\(false\)/);
});

test("popups cabem na altura menor com rolagem interna", () => {
  assert.match(index, /const sheetMax = landscape \? 760 : 520/);
  assert.match(index, /maxHeight: landscape \? "96%" : "92%"/);
  // Menu/configuracoes e reset rolam por dentro no landscape.
  assert.match(index, /<ScrollView style=\{styles\.sheetScroll\} contentContainerStyle=\{styles\.sheetContent\}[^>]*>\n\s+\{menuView === "main"/);
  assert.match(index, /<ScrollView style=\{styles\.sheet\} contentContainerStyle=\{styles\.sheetContent\}[^>]*>\n\s+<Text style=\{styles\.sheetTitle\}>\{t\.reset\}/);
});

test("cabecalho compacto no landscape, retrato intacto", () => {
  assert.match(index, /fontSize: landscape \? 20 : 23/);
  // Retrato mantem rodape horizontal com botoes de 64.
  assert.match(index, /minHeight: landscape \? 88 : 64/);
  assert.equal((index.match(/minHeight: landscape \? 88 : 64/g) || []).length, 2);
});

test("landscape: Extrato e + na vertical a direita, dashboards na area restante", () => {
  // Inicial em linha: rolagem dos dashboards + barra lateral.
  assert.match(index, /flexDirection: landscape \? "row" : "column"/);
  assert.match(index, /homeScroll: \{ flex: 1, minHeight: 0, minWidth: 0/);
  // Barra lateral vertical fixa a direita, empilhada.
  assert.match(index, /homeActions: landscape/);
  assert.match(index, /flexDirection: "column",\n\s+gap: 10,\n\s+flexShrink: 0,\n\s+width: 104/);
  assert.match(index, /alignSelf: "stretch"/);
  // Botoes preenchem a altura da barra, icones centrados.
  assert.match(index, /statementBtn: \{\n\s+flex: 1,/);
  assert.match(index, /plusBtn: \{\n\s+flex: 1,/);
  // Dashboards ocupam toda a largura e altura restantes,
  // sem teto de 1100 nem faixa vazia embaixo.
  assert.match(index, /alignContent: "stretch"/);
  assert.match(index, /homeGrid: landscape[\s\S]*?flex: 1,/);
  assert.match(index, /maxWidth: landscape \? "100%" : contentMax/);
  // Barra pinta do tema atual, sem ficar preta ao voltar.
  assert.match(index, /key=\{"home-actions-" \+ themeMode\}/);
  assert.match(index, /styles\.homeActions, \{ backgroundColor: colors\.background \}/);
});

test("filtro por dia no extrato, combinado e limpavel", () => {
  const i18n = readFileSync(new URL("../src/lib/i18n.tsx", import.meta.url), "utf8");
  assert.equal((i18n.match(/^\s+byDay:/gm) || []).length, 7);
  assert.equal((i18n.match(/^\s+allDays:/gm) || []).length, 7);
  // Seletor de data nativo no web, campo validado no nativo.
  assert.match(index, /"aria-label": t\.byDay/);
  assert.match(index, /pickDayFilter\(event\.target\.value\)/);
  // Combina com mes/conta/forma/categoria na lista do extrato.
  assert.match(index, /localDateText\(new Date\(item\.createdAt\)\) === dayFilter/);
  assert.match(index, /\[monthItems, monthCardMovements, monthPeopleItems, monthCrossItems, categoryFilter, dayFilter, typeFilter\]/);
  // Escolher dia de outro mes navega o mes junto.
  assert.match(index, /if \(offset <= 0\) setMonthOffset\(offset\)/);
  // Limpar filtros volta tudo, inclusive o dia.
  assert.match(index, /setCategoryFilter\("all"\); setTypeFilter\("all"\); setDayFilter\(""\)/);
  assert.match(index, /t\.allDays/);
});
