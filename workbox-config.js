// mode development: sem minificacao (terser quebra no Node do Termux);
// o sw.js fica pequeno de qualquer forma.
module.exports = {
	globDirectory: "dist",
	globPatterns: ["**/*.{png,json,html,ico,js}"],
	swDest: "dist/sw.js",
	mode: "development",
	ignoreURLParametersMatching: [/^utm_/, /^fbclid$/]
};
