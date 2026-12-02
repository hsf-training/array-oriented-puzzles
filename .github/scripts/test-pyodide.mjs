import fs from "node:fs";
import path from "node:path";
import { loadPyodide } from "pyodide";

const filesDir = path.resolve(process.argv[2] ?? "site/files");

function readCodeCells(notebookPath) {
  const nb = JSON.parse(fs.readFileSync(notebookPath, "utf8"));
  return nb.cells
    .filter((cell) => cell.cell_type === "code")
    .map((cell) => (Array.isArray(cell.source) ? cell.source.join("") : cell.source));
}

async function runCell(pyodide, label, code) {
  console.log(`--- ${label} ---`);
  await pyodide.loadPackagesFromImports(code);
  await pyodide.runPythonAsync(code);
}

async function main() {
  const pyodide = await loadPyodide();

  pyodide.FS.mkdirTree("/work");
  pyodide.FS.mount(pyodide.FS.filesystems.NODEFS, { root: filesDir }, "/work");
  pyodide.FS.chdir("/work");

  await pyodide.loadPackage("micropip");
  await pyodide.runPythonAsync(`
import os
import sys
import types
import micropip

os.environ["MPLBACKEND"] = "Agg"

piplite = types.ModuleType("piplite")
piplite.install = micropip.install
sys.modules["piplite"] = piplite
`);

  const tutorialPath = path.join(filesDir, "tutorial.ipynb");
  const tutorialPipliteCells = readCodeCells(tutorialPath).filter((code) =>
    code.includes("piplite"),
  );
  if (tutorialPipliteCells.length === 0) {
    throw new Error(`No piplite cell found in ${tutorialPath}`);
  }
  for (const [i, code] of tutorialPipliteCells.entries()) {
    await runCell(pyodide, `tutorial.ipynb piplite cell ${i + 1}`, code);
  }

  const solutionsPath = path.join(filesDir, "solutions-NO-PEEKING.ipynb");
  const solutionCells = readCodeCells(solutionsPath);
  for (const [i, code] of solutionCells.entries()) {
    await runCell(
      pyodide,
      `solutions-NO-PEEKING.ipynb cell ${i + 1}/${solutionCells.length}`,
      code,
    );
  }

  console.log("All Pyodide notebook checks passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
