// The page's width ladder (src/app/breakpoints.ts) loaded for tests of the modules that import it.
const fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const output = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/app/breakpoints.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', output)(loaded, loaded.exports);

module.exports = loaded.exports;
