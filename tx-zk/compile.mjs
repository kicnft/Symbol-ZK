import { readFile } from 'node:fs/promises';

export async function compileCircuit() {
  const compiler = new URL('../web/main.mjs', import.meta.resolve('@noir-lang/noir_wasm'));
  const { compile, createFileManager } = await import(compiler.href);
  const fm = createFileManager('/');
  for (const path of ['Nargo.toml', 'src/main.nr', 'src/sha3.nr']) {
    const bytes = await readFile(new URL(path, import.meta.url));
    await fm.writeFile('circuit/' + path, new Blob([bytes]).stream());
  }
  const { program } = await compile(fm, '/circuit');
  return program;
}
