/**
 * Runtime TypeScript support.
 *
 * `data.ts` is real TypeScript, and browsers cannot execute `.ts` files, so the
 * file is compiled inside the page by the official TypeScript compiler (vendored
 * at assets/vendor/typescript.js) before it is executed. No build step and no
 * network access are needed; the compiler is fetched on demand, once per page
 * load, and the emitted JavaScript is then imported as an ES module.
 *
 * Only compilation is performed (`transpileModule`): types are erased, syntax
 * errors still surface as errors. Type checking would need the standard library
 * declarations, which are not shipped here.
 */

const COMPILER_URL = new URL('../vendor/typescript.js', import.meta.url);

let compilerPromise = null;

/** Insert the UMD compiler with a plain <script>; it publishes `window.ts`. */
function loadCompiler() {
  const existing = globalThis.ts;
  if (existing && typeof existing.transpileModule === 'function') return Promise.resolve(existing);
  if (compilerPromise) return compilerPromise;

  compilerPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = COMPILER_URL.href;
    script.async = true;
    script.addEventListener('load', () => {
      if (globalThis.ts && typeof globalThis.ts.transpileModule === 'function') {
        resolve(globalThis.ts);
        return;
      }
      compilerPromise = null;
      reject(new Error(`The TypeScript compiler at ${COMPILER_URL.pathname} did not expose ts.transpileModule.`));
    });
    script.addEventListener('error', () => {
      compilerPromise = null;
      reject(new Error(`Could not load the TypeScript compiler from ${COMPILER_URL.pathname}.`));
    });
    document.head.append(script);
  });

  return compilerPromise;
}

/** Render one diagnostic as `data.ts:12:7 — error TS1005: ';' expected.` */
function formatDiagnostic(ts, diagnostic, source, fileName) {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
  const label = `error TS${diagnostic.code}: ${message}`;
  if (typeof diagnostic.start !== 'number') return `${fileName} — ${label}`;
  const before = source.slice(0, diagnostic.start);
  const line = before.split('\n').length;
  const column = diagnostic.start - before.lastIndexOf('\n');
  return `${fileName}:${line}:${column} — ${label}`;
}

/**
 * Compile TypeScript module source to ES module JavaScript.
 * Throws an Error carrying every compiler diagnostic when the file does not compile.
 */
export async function transpileTypeScript(source, fileName = 'data.ts') {
  let ts;
  try {
    ts = await loadCompiler();
  } catch (error) {
    throw new Error(`${fileName} needs the bundled TypeScript compiler: ${error.message}`);
  }

  let result;
  try {
    result = ts.transpileModule(source, {
      fileName,
      reportDiagnostics: true,
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.ESNext,
        useDefineForClassFields: true
      }
    });
  } catch (error) {
    throw new Error(`${fileName} could not be compiled: ${error.message}`);
  }

  const diagnostics = result.diagnostics ?? [];
  const errors = diagnostics.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (errors.length) {
    const details = errors.map((diagnostic) => formatDiagnostic(ts, diagnostic, source, fileName)).join('\n');
    throw new Error(`${fileName} did not compile.\n${details}`);
  }

  const output = String(result.outputText ?? '').trim();
  if (!output) throw new Error(`${fileName} compiled to an empty module.`);
  return output;
}
