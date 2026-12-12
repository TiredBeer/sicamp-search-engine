import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve("src");
const layers = ["shared", "entities", "features", "widgets", "pages", "app"];
const errors = [];
function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory()
      ? walk(filename)
      : /\.tsx?$/.test(filename)
        ? [filename]
        : [];
  });
}
for (const filename of walk(root)) {
  const source = ts.createSourceFile(
    filename,
    fs.readFileSync(filename, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const from = path.relative(root, filename).split(path.sep);
  for (const statement of source.statements) {
    if (
      (!ts.isImportDeclaration(statement) &&
        !ts.isExportDeclaration(statement)) ||
      !statement.moduleSpecifier ||
      !ts.isStringLiteral(statement.moduleSpecifier)
    )
      continue;
    const specifier = statement.moduleSpecifier.text;
    if (!specifier.startsWith(".")) continue;
    const target = path
      .relative(root, path.resolve(path.dirname(filename), specifier))
      .split(path.sep);
    const fromLayer = layers.indexOf(from[0]);
    const toLayer = layers.indexOf(target[0]);
    if (fromLayer < 0 || toLayer < 0) continue;
    const sameSlice =
      from[0] === target[0] &&
      (from[1] === target[1] || ["app", "shared"].includes(from[0]));
    const crossEntityApi =
      from[0] === "entities" &&
      target[0] === "entities" &&
      target[2] === "@x" &&
      target[3] === from[1];
    if (
      toLayer > fromLayer ||
      (toLayer === fromLayer && !sameSlice && !crossEntityApi)
    )
      errors.push(
        `${path.relative(root, filename)}: forbidden dependency ${specifier}`,
      );
    if (
      toLayer < fromLayer &&
      !["app", "shared"].includes(target[0]) &&
      target.length > 2
    )
      errors.push(
        `${path.relative(root, filename)}: use slice public API for ${specifier}`,
      );
  }
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    "FSD: layer dependencies, isolated slices and public APIs checked.",
  );
