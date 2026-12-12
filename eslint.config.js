// ESLint flat config (ESLint 9+). Node.js / CommonJS project.
module.exports = [
  { ignores: ["node_modules/", "logs/", "coverage/"] },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: {
        require: "readonly", module: "writable", exports: "writable",
        process: "readonly", __dirname: "readonly", __filename: "readonly",
        console: "readonly", Buffer: "readonly",
        setTimeout: "readonly", clearTimeout: "readonly", setInterval: "readonly", clearInterval: "readonly",
      },
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^(_|next$|req$|res$)" }],
      "no-unreachable": "error",
      "eqeqeq": ["warn", "smart"],
    },
  },
];
