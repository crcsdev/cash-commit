// mode development: sem minificacao (terser quebra no Node do Termux);
// o sw.js fica pequeno de qualquer forma.
module.exports = {
	globDirectory: "dist",
	globPatterns: ["**/*.{png,jpg,jpeg,webp,gif,svg,json,html,ico,js,css,ttf,woff,woff2}"],
	swDest: "dist/sw.js",
	mode: "development",
	// Offline de verdade: o padrao do Workbox exclui do precache
	// arquivos acima de 2 MB, e o bundle __common do Expo passa disso
	// (HIDRATE.SE 2,65 MB, CALC 2,48 MB) — o app abria offline sem o
	// JS principal e nao saia da tela inicial. Teto em 10 MB.
	maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
	// Rota profunda (ex.: /user/stoic) offline cai no index do app.
	navigateFallback: '/index.html',
	navigateFallbackDenylist: [/^\/api\//, /^\/dav\//, /^\/privacidade/, /^\/privacy/, /^\/termos/, /^\/terms/, /^\/(en|es|de|it|ja|he)(\/|$)/],
	skipWaiting: true,
	clientsClaim: true,
	cleanupOutdatedCaches: true,
	ignoreURLParametersMatching: [/^utm_/, /^fbclid$/]
};
