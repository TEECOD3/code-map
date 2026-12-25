import ts from "typescript";
import type {
  ApiCodeGraph,
  ApiFact,
  ApiFile,
  ApiLink,
  ApiSymbol,
  ApiWorkspace,
  FileRole,
  LinkKind,
  SymbolKind,
} from "../src/modules/graph/graph.types.ts";
import {
  tanstackRoute,
  FETCH_CALLS,
  HTTP_CLIENT,
  HTTP_METHODS,
  NAVIGATE_CALL,
  QUERY_HOOKS,
  ROUTER_FACTORIES,
  clip,
  detectFramework,
  entryCandidates,
  fileRoute,
  isInternalPath,
  isLinkTag,
  joinRoutePath,
  objectProperty,
  outlineOf,
  scriptFromHtml,
  unwrapExpression,
} from "./frontend.ts";
import { SOURCE_EXTENSIONS, SKIP_FILE, isSkippedDir, paths, type ScanHost } from "./host.ts";

const { dirname, join, relative, resolve } = paths;
const ROOT_CONFIG = /^[^/]+\.config\.[cm]?[tj]s$/;
const LINK_RANK: Record<LinkKind, number> = { uses: 0, calls: 1, renders: 2 };
const EXTERNAL = "\0external";

let host: ScanHost;

interface Workspace extends ApiWorkspace {
  absDir: string;
  aliases: ReadonlyArray<{ prefix: string; suffix: string; targets: ReadonlyArray<string> }>;
  exportsMap: Readonly<Record<string, string>>;
}

interface Binding {
  module: string;
  imported: string;
}

interface Declaration {
  name: string;
  kind: SymbolKind;
  line: number;
  endLine: number;
  node: ts.Node;
}

interface ParsedFile {
  id: string;
  abs: string;
  workspace: Workspace;
  source: ts.SourceFile;
  bindings: Map<string, Binding>;
  declarations: Map<string, Declaration>;
  exportNames: Map<string, string>;
  localReexports: Map<string, string>;
  namedReexports: Map<string, Binding>;
  starReexports: string[];
  imports: Set<string>;
  constants: Map<string, ts.Expression>;
}

const readJson = (path: string): Record<string, unknown> | null => {
  const text = host.readFile(path);
  if (text === undefined) return null;
  const parsed = ts.parseConfigFileTextToJson(path, text);
  return parsed.error ? null : (parsed.config as Record<string, unknown>);
};

const expandGlob = (root: string, pattern: string): string[] => {
  let dirs = [root];
  for (const part of pattern.replace(/^\.\//, "").replace(/\/$/, "").split("/")) {
    dirs = dirs.flatMap((dir) =>
      part === "*" || part === "**"
        ? host
            .readDir(dir)
            .filter((entry) => entry.dir && !isSkippedDir(entry.name))
            .map((entry) => join(dir, entry.name))
        : [join(dir, part)].filter((path) => host.isDir(path)),
    );
  }
  return dirs;
};

const workspaceGlobs = (root: string): string[] => {
  const yaml = host.readFile(join(root, "pnpm-workspace.yaml"));
  if (yaml)
    return [...yaml.matchAll(/^\s*-\s*["']?([^"'\n#]+)["']?/gm)]
      .map((match) => match[1]!.trim())
      .filter((glob) => !glob.startsWith("!"));
  const field = readJson(join(root, "package.json"))?.workspaces;
  const list = Array.isArray(field)
    ? field
    : field && typeof field === "object" && Array.isArray((field as { packages?: unknown }).packages)
      ? (field as { packages: unknown[] }).packages
      : [];
  return list.filter((glob): glob is string => typeof glob === "string" && !glob.startsWith("!"));
};

const readAliases = (absDir: string, seen = new Set<string>()): Workspace["aliases"] => {
  const configPath = [join(absDir, "tsconfig.json"), join(absDir, "jsconfig.json")].find((path) =>
    host.isFile(path),
  );
  if (!configPath || seen.has(configPath)) return [];
  seen.add(configPath);
  const collect = (
    path: string,
  ): { baseDir: string; options: { baseUrl?: string; paths?: Record<string, string[]> } } | null => {
    const config = readJson(path);
    if (!config) return null;
    const options = (config.compilerOptions ?? {}) as { baseUrl?: string; paths?: Record<string, string[]> };
    if (options.paths) return { baseDir: dirname(path), options };
    const parent =
      typeof config.extends === "string" && config.extends.startsWith(".")
        ? resolve(dirname(path), config.extends.endsWith(".json") ? config.extends : `${config.extends}.json`)
        : null;
    return parent && !seen.has(parent) ? (seen.add(parent), collect(parent)) : null;
  };
  const found = collect(configPath);
  if (!found) return [];
  const base = resolve(found.baseDir, found.options.baseUrl ?? ".");
  return Object.entries(found.options.paths ?? {}).map(([pattern, targets]) => {
    const [prefix, suffix = ""] = pattern.split("*");
    return { prefix: prefix!, suffix, targets: targets.map((target) => resolve(base, target)) };
  });
};

const readExportsMap = (absDir: string, manifest: Record<string, unknown>): Record<string, string> => {
  const pick = (value: unknown): string | undefined => {
    if (typeof value === "string") return value;
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      return pick(record.import ?? record.default ?? record.types ?? record.require);
    }
    return undefined;
  };
  const map: Record<string, string> = {};
  const exportsField = manifest.exports;
  if (typeof exportsField === "string") map["."] = exportsField;
  else if (exportsField && typeof exportsField === "object") {
    for (const [key, value] of Object.entries(exportsField)) {
      const target = pick(value);
      if (key.startsWith(".") && target) map[key] = target;
    }
  }
  if (!map["."] && typeof manifest.main === "string") map["."] = manifest.main;
  for (const key of Object.keys(map)) map[key] = resolve(absDir, map[key]!);
  return map;
};

const makeWorkspace = (root: string, absDir: string, manifest: Record<string, unknown> | null): Workspace => {
  const dir = relative(root, absDir);
  const parts = dir.split("/");
  const deps = { ...(manifest?.dependencies as object), ...(manifest?.devDependencies as object) } as Record<
    string,
    string
  >;
  const isPackage = ["packages", "libs", "lib", "modules", "shared"].includes(parts[0] ?? "");
  return {
    name: typeof manifest?.name === "string" ? manifest.name : root.split("/").pop() || "project",
    dir,
    group: !dir
      ? "root"
      : parts[0] === "apps"
        ? (parts[1] ?? "apps")
        : parts.length > 1 && !isPackage
          ? parts[0]!
          : isPackage
            ? parts[0]!
            : "apps",
    kind: isPackage ? "package" : "app",
    dependsOn: Object.entries(deps)
      .filter(([, version]) => /^(workspace:|file:|link:)/.test(String(version)))
      .map(([name]) => name),
    external: {},
    framework: manifest ? detectFramework(deps) : null,
    absDir,
    aliases: readAliases(absDir),
    exportsMap: manifest ? readExportsMap(absDir, manifest) : {},
  };
};

const discoverWorkspaces = (root: string): Workspace[] => {
  const found: Workspace[] = [];
  const seen = new Set<string>();
  for (const pattern of workspaceGlobs(root)) {
    for (const absDir of expandGlob(root, pattern)) {
      const manifest = readJson(join(absDir, "package.json"));
      if (!manifest || seen.has(absDir)) continue;
      seen.add(absDir);
      found.push(makeWorkspace(root, absDir, manifest));
    }
  }
  if (!found.length) found.push(makeWorkspace(root, root, readJson(join(root, "package.json"))));
  return found.sort((a, b) => a.dir.localeCompare(b.dir));
};

const listSourceFiles = (absDir: string, nested: ReadonlySet<string>): string[] => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of host.readDir(dir)) {
      const path = join(dir, entry.name);
      if (entry.dir) {
        if (!isSkippedDir(entry.name) && !nested.has(path)) walk(path);
      } else if (SOURCE_EXTENSIONS.some((ext) => entry.name.endsWith(ext)) && !SKIP_FILE.test(entry.name)) {
        if (!ROOT_CONFIG.test(relative(absDir, path))) files.push(path);
      }
    }
  };
  walk(absDir);
  return files;
};

const resolveFile = (candidate: string): string | null => {
  const tries = [
    candidate,
    ...SOURCE_EXTENSIONS.map((ext) => candidate + ext),
    ...SOURCE_EXTENSIONS.map((ext) => join(candidate, "index" + ext)),
  ];
  for (const path of tries) {
    if (host.isFile(path)) return path;
  }
  const withoutJs = candidate.replace(/\.(m?js|jsx)$/, "");
  return withoutJs !== candidate ? resolveFile(withoutJs) : null;
};

const roleOf = (relPath: string, source: ts.SourceFile): FileRole => {
  const name = relPath.split("/").pop()!;
  if (/^(page|route)\.[tj]sx?$/.test(name) || relPath.includes("/routes/")) return "route";
  if (/^(layout|template)\.[tj]sx?$/.test(name) || /^__root\./.test(name)) return "layout";
  if (
    /^index\.[tj]sx?$/.test(name) &&
    source.statements.every(
      (statement) => ts.isExportDeclaration(statement) || ts.isImportDeclaration(statement),
    )
  )
    return "barrel";
  return "module";
};

const hasModifier = (node: ts.Node, kind: ts.SyntaxKind): boolean =>
  ts.canHaveModifiers(node)
    ? (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind)
    : false;

const containsJsx = (node: ts.Node): boolean => {
  let found = false;
  const visit = (child: ts.Node) => {
    if (found) return;
    if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child) || ts.isJsxFragment(child)) found = true;
    else ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
};

const WRAPPER =
  /(^|\.)(forwardRef|memo|lazy|observer|create|createElement|withRouter|cache|useCallback|useMemo)$/;

const unwrapFunction = (node: ts.Expression | undefined): ts.Node | null => {
  if (!node) return null;
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return node;
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node))
    return unwrapFunction(node.expression);
  if (ts.isCallExpression(node) && WRAPPER.test(node.expression.getText())) {
    for (const argument of node.arguments) {
      const inner = unwrapFunction(argument);
      if (inner) return inner;
    }
    return node;
  }
  return null;
};

const classify = (
  name: string,
  fn: ts.Node | null,
  initializer: ts.Expression | undefined,
  isTsx: boolean,
): SymbolKind => {
  if (/^use[A-Z0-9]/.test(name)) return "hook";
  const pascal = /^[A-Z]/.test(name);
  if (fn) {
    if (pascal && (containsJsx(fn) || (isTsx && initializer && ts.isCallExpression(initializer))))
      return "component";
    return "function";
  }
  if (initializer && ts.isCallExpression(initializer) && pascal && isTsx && containsJsx(initializer))
    return "component";
  if (
    initializer &&
    ts.isObjectLiteralExpression(initializer) &&
    initializer.properties.some(
      (property) =>
        ts.isMethodDeclaration(property) ||
        (ts.isPropertyAssignment(property) && unwrapFunction(property.initializer)),
    )
  )
    return "object";
  return "value";
};

const parseFile = (abs: string, root: string, workspace: Workspace): ParsedFile => {
  const text = host.readFile(abs) ?? "";
  const kind = abs.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : abs.endsWith(".jsx")
      ? ts.ScriptKind.JSX
      : abs.endsWith(".ts")
        ? ts.ScriptKind.TS
        : ts.ScriptKind.JS;
  const source = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true, kind);
  const isTsx = kind === ts.ScriptKind.TSX || kind === ts.ScriptKind.JSX;
  const parsed: ParsedFile = {
    id: relative(root, abs),
    abs,
    workspace,
    source,
    bindings: new Map(),
    declarations: new Map(),
    exportNames: new Map(),
    localReexports: new Map(),
    namedReexports: new Map(),
    starReexports: [],
    imports: new Set(),
    constants: new Map(),
  };
  const lineOf = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const declare = (name: string, kindOf: SymbolKind, node: ts.Node, exported: boolean, exportedAs = name) => {
    const host =
      ts.isVariableDeclaration(node) &&
      ts.isVariableDeclarationList(node.parent) &&
      ts.isVariableStatement(node.parent.parent) &&
      node.parent.declarations.length === 1
        ? node.parent.parent
        : node;
    parsed.declarations.set(name, {
      name,
      kind: kindOf,
      line: lineOf(host),
      endLine: source.getLineAndCharacterOfPosition(host.end).line + 1,
      node,
    });
    if (exported) parsed.exportNames.set(exportedAs, name);
  };

  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const module = statement.moduleSpecifier.text;
      const clause = statement.importClause;
      if (!clause || !clause.isTypeOnly) parsed.imports.add(module);
      if (!clause || clause.isTypeOnly) continue;
      if (clause.name) parsed.bindings.set(clause.name.text, { module, imported: "default" });
      const named = clause.namedBindings;
      if (named && ts.isNamespaceImport(named))
        parsed.bindings.set(named.name.text, { module, imported: "*" });
      if (named && ts.isNamedImports(named)) {
        for (const element of named.elements) {
          if (!element.isTypeOnly)
            parsed.bindings.set(element.name.text, {
              module,
              imported: (element.propertyName ?? element.name).text,
            });
        }
      }
      continue;
    }
    if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) continue;
      const module =
        statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
          ? statement.moduleSpecifier.text
          : null;
      if (module) parsed.imports.add(module);
      if (!statement.exportClause) {
        if (module) parsed.starReexports.push(module);
      } else if (ts.isNamedExports(statement.exportClause)) {
        for (const element of statement.exportClause.elements) {
          if (element.isTypeOnly) continue;
          const local = (element.propertyName ?? element.name).text;
          if (module) parsed.namedReexports.set(element.name.text, { module, imported: local });
          else parsed.localReexports.set(element.name.text, local);
        }
      } else if (ts.isNamespaceExport(statement.exportClause) && module) {
        parsed.namedReexports.set(statement.exportClause.name.text, { module, imported: "*" });
      }
      continue;
    }
    const exported = hasModifier(statement, ts.SyntaxKind.ExportKeyword);
    const isDefault = hasModifier(statement, ts.SyntaxKind.DefaultKeyword);
    if (ts.isFunctionDeclaration(statement)) {
      const name = statement.name?.text ?? "default";
      declare(
        name,
        classify(name === "default" ? "Default" : name, statement, undefined, isTsx),
        statement,
        exported,
        isDefault ? "default" : name,
      );
      if (isDefault && name !== "default") parsed.exportNames.set("default", name);
    } else if (ts.isClassDeclaration(statement)) {
      const name = statement.name?.text ?? "default";
      const extendsComponent = statement.heritageClauses?.some((clause) =>
        clause.types.some((type) => /Component$/.test(type.expression.getText(source))),
      );
      declare(
        name,
        extendsComponent ? "component" : "class",
        statement,
        exported,
        isDefault ? "default" : name,
      );
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) continue;
        const name = declaration.name.text;
        if (declaration.initializer && statement.declarationList.flags & ts.NodeFlags.Const)
          parsed.constants.set(name, declaration.initializer);
        const fn = unwrapFunction(declaration.initializer);
        const kindOf = classify(name, fn, declaration.initializer, isTsx);
        if (kindOf === "value" && !exported) continue;
        declare(name, kindOf, declaration, exported);
      }
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
      const expression = statement.expression;
      if (ts.isIdentifier(expression)) parsed.localReexports.set("default", expression.text);
      else {
        const fn = unwrapFunction(expression);
        declare(
          "default",
          fn && isTsx && containsJsx(fn) ? "component" : fn ? "function" : "value",
          statement,
          true,
        );
      }
    }
  }
  return parsed;
};

const collectReferences = (
  node: ts.Node,
  source: ts.SourceFile,
  onRef: (name: string, kind: LinkKind, member?: string) => void,
) => {
  const visit = (child: ts.Node) => {
    if (ts.isJsxOpeningElement(child) || ts.isJsxSelfClosingElement(child)) {
      const tag = child.tagName;
      if (ts.isIdentifier(tag)) onRef(tag.text, "renders");
      else if (ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.expression))
        onRef(tag.expression.text, "renders", tag.name.text);
      ts.forEachChild(child.attributes, visit);
      return;
    }
    if (ts.isJsxClosingElement(child)) return;
    if (ts.isCallExpression(child)) {
      const callee = child.expression;
      if (ts.isIdentifier(callee)) onRef(callee.text, "calls");
      else if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression))
        onRef(callee.expression.text, "calls", callee.name.text);
      else visit(callee);
      child.arguments.forEach(visit);
      return;
    }
    if (ts.isPropertyAccessExpression(child)) {
      if (ts.isIdentifier(child.expression)) onRef(child.expression.text, "uses", child.name.text);
      else visit(child.expression);
      return;
    }
    if (ts.isIdentifier(child)) {
      const parent = child.parent;
      const isName =
        (ts.isPropertyAssignment(parent) ||
          ts.isPropertySignature(parent) ||
          ts.isMethodDeclaration(parent) ||
          ts.isVariableDeclaration(parent) ||
          ts.isParameter(parent) ||
          ts.isFunctionDeclaration(parent) ||
          ts.isBindingElement(parent) ||
          ts.isJsxAttribute(parent)) &&
        parent.name === child;
      if (!isName && !ts.isTypeReferenceNode(parent) && !ts.isQualifiedName(parent))
        onRef(child.text, "uses");
      return;
    }
    if (ts.isTypeNode(child) || ts.isInterfaceDeclaration(child) || ts.isTypeAliasDeclaration(child)) return;
    ts.forEachChild(child, visit);
  };
  ts.forEachChild(node, visit);
  void source;
};

export function scanRepository(scanHost: ScanHost, rootDir: string): ApiCodeGraph {
  host = scanHost;
  const started = performance.now();
  const root = paths.normalize(rootDir);
  const workspaces = discoverWorkspaces(root);
  const workspaceDirs = new Set(workspaces.map((workspace) => workspace.absDir));
  const byName = new Map(workspaces.map((workspace) => [workspace.name, workspace]));
  const files = new Map<string, ParsedFile>();

  for (const workspace of workspaces) {
    for (const abs of listSourceFiles(
      workspace.absDir,
      new Set([...workspaceDirs].filter((dir) => dir !== workspace.absDir)),
    )) {
      try {
        const parsed = parseFile(abs, root, workspace);
        files.set(abs, parsed);
      } catch {
        /* a file the parser cannot read is left out of the graph */
      }
    }
  }

  const resolveModule = (from: ParsedFile, specifier: string): ParsedFile | null => {
    let target: string | null = null;
    if (specifier.startsWith(".")) target = resolveFile(resolve(dirname(from.abs), specifier));
    else {
      for (const alias of from.workspace.aliases) {
        if (specifier.startsWith(alias.prefix) && specifier.endsWith(alias.suffix)) {
          const middle = specifier.slice(alias.prefix.length, specifier.length - alias.suffix.length);
          for (const pattern of alias.targets) {
            target = resolveFile(pattern.replace("*", middle));
            if (target) break;
          }
          if (target) break;
        }
      }
      if (!target) {
        const owner = [...byName.values()].find(
          (workspace) => specifier === workspace.name || specifier.startsWith(workspace.name + "/"),
        );
        if (owner) {
          const subpath = "." + specifier.slice(owner.name.length);
          const exact = owner.exportsMap[subpath];
          if (exact) target = resolveFile(exact);
          for (const [key, value] of Object.entries(owner.exportsMap)) {
            if (target || !key.includes("*")) continue;
            const [prefix, suffix = ""] = key.split("*");
            if (subpath.startsWith(prefix!) && subpath.endsWith(suffix))
              target = resolveFile(
                value.replace("*", subpath.slice(prefix!.length, subpath.length - suffix.length)),
              );
          }
          target ??=
            resolveFile(join(owner.absDir, subpath)) ?? resolveFile(join(owner.absDir, "src", subpath));
        } else {
          const pkg = specifier.startsWith("@")
            ? specifier.split("/").slice(0, 2).join("/")
            : specifier.split("/")[0]!;
          if (!pkg.startsWith("node:") && !/\.(css|scss|svg|png|jpe?g|json)$/.test(specifier)) {
            const external = from.workspace.external as Record<string, number>;
            external[pkg] = (external[pkg] ?? 0) + 1;
          }
        }
      }
    }
    return target ? (files.get(target) ?? null) : null;
  };

  const moduleCache = new Map<string, ParsedFile | null>();
  const moduleOf = (from: ParsedFile, specifier: string) => {
    const key = from.abs + "\0" + specifier;
    if (!moduleCache.has(key)) moduleCache.set(key, resolveModule(from, specifier));
    return moduleCache.get(key)!;
  };

  const symbolId = (file: ParsedFile, local: string) => `${file.id}#${local}`;

  const resolveExport = (file: ParsedFile, name: string, seen = new Set<string>()): string | null => {
    const key = file.abs + "#" + name;
    if (seen.has(key)) return null;
    seen.add(key);
    const local = file.exportNames.get(name);
    if (local) return symbolId(file, local);
    const renamed = file.localReexports.get(name);
    if (renamed) {
      if (file.declarations.has(renamed)) return symbolId(file, renamed);
      const binding = file.bindings.get(renamed);
      if (binding) return resolveBinding(file, binding, seen);
    }
    const named = file.namedReexports.get(name);
    if (named) {
      const target = moduleOf(file, named.module);
      if (!target) return EXTERNAL;
      return named.imported === "*" ? target.id : resolveExport(target, named.imported, seen);
    }
    if (name !== "default") {
      let external = false;
      for (const module of file.starReexports) {
        const target = moduleOf(file, module);
        if (!target) {
          external = true;
          continue;
        }
        const found = resolveExport(target, name, seen);
        if (found) return found;
      }
      if (external) return EXTERNAL;
    }
    return null;
  };

  const resolveBinding = (file: ParsedFile, binding: Binding, seen?: Set<string>): string | null => {
    const target = moduleOf(file, binding.module);
    if (!target) return null;
    if (binding.imported === "*") return target.id;
    const found = resolveExport(target, binding.imported, seen);
    return found === EXTERNAL ? null : (found ?? target.id);
  };

  const byId = new Map([...files.values()].map((file) => [file.id, file]));
  const facts: ApiFact[] = [];

  const constantOf = (
    file: ParsedFile,
    name: string,
    seen = new Set<string>(),
  ): { file: ParsedFile; init: ts.Expression } | null => {
    const key = `${file.abs}#${name}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const init = file.constants.get(name);
    if (init) return { file, init };
    const binding = file.bindings.get(name);
    if (!binding || binding.imported === "*") return null;
    const from = moduleOf(file, binding.module);
    if (!from) return null;
    const resolved = resolveExport(from, binding.imported);
    if (!resolved || resolved === EXTERNAL || !resolved.includes("#")) return null;
    const [fileId, local] = resolved.split("#");
    const owner = fileId ? byId.get(fileId) : undefined;
    return owner && local ? constantOf(owner, local, seen) : null;
  };

  const objectOf = (
    file: ParsedFile,
    raw: ts.Expression,
    depth = 0,
  ): { file: ParsedFile; object: ts.ObjectLiteralExpression } | null => {
    if (depth > 6) return null;
    const expression = unwrapExpression(raw);
    if (ts.isObjectLiteralExpression(expression)) return { file, object: expression };
    if (ts.isIdentifier(expression)) {
      const found = constantOf(file, expression.text);
      return found ? objectOf(found.file, found.init, depth + 1) : null;
    }
    if (ts.isPropertyAccessExpression(expression)) {
      const parent = objectOf(file, expression.expression, depth + 1);
      const property = parent ? objectProperty(parent.object, expression.name.text) : undefined;
      return parent && property ? objectOf(parent.file, property, depth + 1) : null;
    }
    return null;
  };

  const paramName = (expression: ts.Expression): string =>
    expression.getText().match(/([A-Za-z_$][\w$]*)\W*$/)?.[1] ?? "param";

  const functionBody = (
    file: ParsedFile,
    raw: ts.Expression | undefined,
  ): { file: ParsedFile; body: ts.Expression } | null => {
    if (!raw) return null;
    const expression = unwrapExpression(raw);
    if (
      (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression)) &&
      !ts.isBlock(expression.body)
    )
      return { file, body: expression.body as ts.Expression };
    if (
      (ts.isArrowFunction(expression) ||
        ts.isFunctionExpression(expression) ||
        ts.isMethodDeclaration(expression as ts.Node)) &&
      (expression as ts.ArrowFunction).body &&
      ts.isBlock((expression as ts.ArrowFunction).body)
    ) {
      const returned = ((expression as ts.ArrowFunction).body as ts.Block).statements.find(
        ts.isReturnStatement,
      )?.expression;
      return returned ? { file, body: returned } : null;
    }
    if (ts.isIdentifier(expression)) {
      const found = constantOf(file, expression.text);
      return found ? functionBody(found.file, found.init) : null;
    }
    if (ts.isPropertyAccessExpression(expression)) {
      const parent = objectOf(file, expression.expression);
      const property = parent ? objectProperty(parent.object, expression.name.text) : undefined;
      return parent && property ? functionBody(parent.file, property) : null;
    }
    return null;
  };

  const evalString = (file: ParsedFile, raw: ts.Expression, depth = 0): string | null => {
    if (depth > 8) return null;
    const expression = unwrapExpression(raw);
    if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression))
      return expression.text;
    if (ts.isTemplateExpression(expression)) {
      return (
        expression.head.text +
        expression.templateSpans
          .map(
            (span) =>
              (evalString(file, span.expression, depth + 1) ?? `:${paramName(span.expression)}`) +
              span.literal.text,
          )
          .join("")
      );
    }
    if (ts.isBinaryExpression(expression) && expression.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = evalString(file, expression.left, depth + 1);
      const right = evalString(file, expression.right, depth + 1);
      if (left === null && right === null) return null;
      return (left ?? `:${paramName(expression.left)}`) + (right ?? `:${paramName(expression.right)}`);
    }
    if (ts.isIdentifier(expression)) {
      const found = constantOf(file, expression.text);
      return found ? evalString(found.file, found.init, depth + 1) : null;
    }
    if (ts.isPropertyAccessExpression(expression)) {
      const parent = objectOf(file, expression.expression);
      const property = parent ? objectProperty(parent.object, expression.name.text) : undefined;
      return parent && property ? evalString(parent.file, property, depth + 1) : null;
    }
    if (ts.isCallExpression(expression)) {
      const found = functionBody(file, expression.expression);
      return found ? evalString(found.file, found.body, depth + 1) : null;
    }
    return null;
  };

  const shownValue = (file: ParsedFile, expression: ts.Expression | undefined): string =>
    expression ? (evalString(file, expression) ?? clip(expression.getText(), 70)) : "";

  const shownKey = (file: ParsedFile, expression: ts.Expression | undefined): string => {
    if (!expression) return "";
    const unwrapped = unwrapExpression(expression);
    if (ts.isArrayLiteralExpression(unwrapped)) {
      return clip(
        `[${unwrapped.elements
          .map((element) => {
            const value = evalString(file, element as ts.Expression);
            return value !== null ? JSON.stringify(value) : clip(element.getText(), 28);
          })
          .join(", ")}]`,
        90,
      );
    }
    return shownValue(file, expression);
  };

  const symbols: ApiSymbol[] = [];
  const knownSymbols = new Set<string>();
  for (const file of files.values()) {
    const exportedLocals = new Set([...file.exportNames.values(), ...file.localReexports.values()]);
    for (const declaration of file.declarations.values()) {
      const id = symbolId(file, declaration.name);
      knownSymbols.add(id);
      const initializer =
        ts.isVariableDeclaration(declaration.node) && declaration.node.initializer
          ? unwrapExpression(declaration.node.initializer)
          : undefined;
      const members =
        declaration.kind === "object" && initializer && ts.isObjectLiteralExpression(initializer)
          ? initializer.properties
              .filter((property) => property.name)
              .map((property) => ({
                name: property.name!.getText(file.source).replace(/["']/g, ""),
                line: file.source.getLineAndCharacterOfPosition(property.getStart(file.source)).line + 1,
                endLine: file.source.getLineAndCharacterOfPosition(property.end).line + 1,
              }))
          : undefined;
      symbols.push({
        id,
        file: file.id,
        name: declaration.name,
        kind: declaration.kind,
        exported: exportedLocals.has(declaration.name),
        line: declaration.line,
        endLine: declaration.endLine,
        ...(members?.length ? { members } : {}),
      });
    }
  }
  const fileIds = new Set([...files.values()].map((file) => file.id));

  const entryFiles = new Set<string>();
  const layoutFiles = new Set<string>();
  for (const workspace of workspaces) {
    if (!workspace.framework) continue;
    const html = host.readFile(join(workspace.absDir, "index.html"));
    const script = html ? scriptFromHtml(html) : null;
    const fromHtml = script ? resolveFile(join(workspace.absDir, script.replace(/^\//, ""))) : null;
    const candidate =
      fromHtml ??
      entryCandidates(workspace.framework)
        .map((path) => join(workspace.absDir, path))
        .find((path) => files.has(path)) ??
      null;
    const entry = candidate ? files.get(candidate) : undefined;
    if (!entry) continue;
    entryFiles.add(entry.id);
    facts.push({
      type: "entry",
      workspace: workspace.name,
      file: entry.id,
      via: fromHtml
        ? `index.html loads ${relative(workspace.absDir, entry.abs)}`
        : relative(workspace.absDir, entry.abs),
    });
  }
  for (const file of files.values()) {
    const route = fileRoute(file.workspace.framework, relative(file.workspace.absDir, file.abs));
    if (!route) continue;
    if (route.role === "layout") layoutFiles.add(file.id);
    const component = resolveExport(file, "default");
    facts.push({
      type: "route",
      workspace: file.workspace.name,
      file: file.id,
      path: route.path,
      component: component && component !== EXTERNAL ? component : null,
      line: 1,
      role: route.role,
      source: "file",
    });
  }

  const links = new Map<string, ApiLink & { memberSet: Set<string> }>();
  const addLink = (from: string, to: string, kind: LinkKind, member?: string) => {
    if (from === to) return;
    const key = from + "\0" + to;
    const existing = links.get(key);
    if (existing) {
      existing.count += 1;
      if (LINK_RANK[kind] > LINK_RANK[existing.kind]) existing.kind = kind;
      if (member) existing.memberSet.add(member);
    } else {
      links.set(key, { from, to, kind, count: 1, memberSet: new Set(member ? [member] : []) });
    }
  };

  const apiFiles: ApiFile[] = [];
  for (const file of files.values()) {
    const namespaceTargets = new Map<string, ParsedFile>();
    for (const [local, binding] of file.bindings) {
      if (binding.imported === "*") {
        const target = moduleOf(file, binding.module);
        if (target) namespaceTargets.set(local, target);
      }
    }
    const bindingCache = new Map<string, string | null>();
    const target = (name: string, member?: string, hops = 0): string | null => {
      if (file.declarations.has(name)) return symbolId(file, name);
      const alias = file.constants.get(name);
      if (alias && hops < 4) {
        const unwrapped = unwrapExpression(alias);
        if (ts.isIdentifier(unwrapped)) return target(unwrapped.text, member, hops + 1);
      }
      const namespace = namespaceTargets.get(name);
      if (namespace) {
        const found = member ? resolveExport(namespace, member) : null;
        return found === EXTERNAL ? null : (found ?? namespace.id);
      }
      const binding = file.bindings.get(name);
      if (!binding) return null;
      if (!bindingCache.has(name)) bindingCache.set(name, resolveBinding(file, binding));
      return bindingCache.get(name)!;
    };
    const importedMember = (name: string, to: string, member?: string): string | undefined => {
      if (member || !fileIds.has(to)) return member;
      const binding = file.bindings.get(name);
      return binding && binding.imported !== "*" && binding.imported !== "default"
        ? binding.imported
        : undefined;
    };
    const record = (from: string) => (name: string, kind: LinkKind, member?: string) => {
      const to = target(name, member);
      if (to && (knownSymbols.has(to) || fileIds.has(to)))
        addLink(from, to, kind, namespaceTargets.has(name) ? undefined : importedMember(name, to, member));
    };

    const known = (id: string | null): string | null =>
      id && (knownSymbols.has(id) || fileIds.has(id)) ? id : null;
    const resolveSymbol = (name: string, member?: string): string | null => known(target(name, member));
    const lineOf = (node: ts.Node) =>
      file.source.getLineAndCharacterOfPosition(node.getStart(file.source)).line + 1;
    const wantsOutline =
      entryFiles.has(file.id) ||
      layoutFiles.has(file.id) ||
      roleOf(relative(file.workspace.absDir, file.abs), file.source) === "layout";

    const componentFrom = (raw: ts.Expression | undefined): string | null => {
      if (!raw) return null;
      const expression = unwrapExpression(raw);
      const fromTag = (tag: string) => {
        const [head, member] = tag.split(".");
        return head ? resolveSymbol(head, member) : null;
      };
      if (ts.isJsxSelfClosingElement(expression)) return fromTag(expression.tagName.getText());
      if (ts.isJsxElement(expression)) return fromTag(expression.openingElement.tagName.getText());
      if (ts.isIdentifier(expression)) return resolveSymbol(expression.text);
      if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression))
        return resolveSymbol(expression.expression.text, expression.name.text);
      let imported: string | null = null;
      const findImport = (node: ts.Node) => {
        if (imported) return;
        if (
          ts.isCallExpression(node) &&
          node.expression.kind === ts.SyntaxKind.ImportKeyword &&
          node.arguments[0] &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          const module = moduleOf(file, node.arguments[0].text);
          if (module) {
            const found = resolveExport(module, "default");
            imported = found && found !== EXTERNAL ? found : module.id;
          }
          return;
        }
        ts.forEachChild(node, findImport);
      };
      findImport(expression);
      return known(imported);
    };

    const collectFacts = (root: ts.Node, owner: string, member?: string) => {
      const routeStack: string[] = [];
      const pushNavigation = (node: ts.Node, raw: ts.Expression | undefined, via: string) => {
        if (!raw) return;
        let expression = unwrapExpression(raw);
        if (ts.isObjectLiteralExpression(expression)) {
          const to =
            objectProperty(expression, "to") ??
            objectProperty(expression, "pathname") ??
            objectProperty(expression, "href");
          if (!to) return;
          expression = unwrapExpression(to);
        }
        const value = evalString(file, expression);
        if (value && isInternalPath(value))
          facts.push({
            type: "navigate",
            owner,
            member,
            line: lineOf(node),
            to: value.split(/[?#]/)[0] || "/",
            via,
          });
      };
      const pushRoute = (
        node: ts.Node,
        path: string,
        component: ts.Expression | undefined,
        role: "page" | "layout" = "page",
      ) =>
        facts.push({
          type: "route",
          workspace: file.workspace.name,
          file: file.id,
          path: path || "/",
          component: componentFrom(component),
          line: lineOf(node),
          role,
          source: "code",
        });
      const routeObjects = (raw: ts.Expression, parent: string) => {
        const array = unwrapExpression(raw);
        if (!ts.isArrayLiteralExpression(array)) return;
        for (const element of array.elements) {
          const object = unwrapExpression(element as ts.Expression);
          if (!ts.isObjectLiteralExpression(object)) continue;
          const pathExpression = objectProperty(object, "path");
          const path = pathExpression ? evalString(file, pathExpression) : null;
          const full = path !== null ? joinRoutePath(parent, path) : parent || "/";
          const component =
            objectProperty(object, "element") ??
            objectProperty(object, "Component") ??
            objectProperty(object, "component") ??
            objectProperty(object, "lazy");
          if (component && (path !== null || objectProperty(object, "index")))
            pushRoute(
              element,
              full,
              component,
              objectProperty(object, "children") && !objectProperty(object, "index") && path === null
                ? "layout"
                : "page",
            );
          const children = objectProperty(object, "children");
          if (children) routeObjects(children, full);
        }
      };
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node)) {
          const callee = node.expression;
          const calleeText = callee.getText(file.source);
          const name = ts.isIdentifier(callee)
            ? callee.text
            : ts.isPropertyAccessExpression(callee)
              ? callee.name.text
              : "";
          if (
            ts.isCallExpression(callee) &&
            /(^|\.)createFileRoute$/.test(callee.expression.getText(file.source))
          ) {
            const path = callee.arguments[0] ? evalString(file, callee.arguments[0]) : null;
            const options = node.arguments[0] ? unwrapExpression(node.arguments[0]) : undefined;
            if (path !== null) {
              const route = tanstackRoute(path);
              pushRoute(
                node,
                route.path,
                options && ts.isObjectLiteralExpression(options)
                  ? objectProperty(options, "component")
                  : undefined,
                route.role,
              );
            }
          } else if (
            /^createRootRoute(WithContext)?$/.test(
              ts.isCallExpression(callee)
                ? callee.expression.getText(file.source).replace(/<.*>$/s, "")
                : name,
            )
          ) {
            const options = node.arguments[0] ? unwrapExpression(node.arguments[0]) : undefined;
            if (options && ts.isObjectLiteralExpression(options))
              pushRoute(node, "/", objectProperty(options, "component"), "layout");
          } else if (name === "createRoute" && node.arguments[0]) {
            const options = unwrapExpression(node.arguments[0]);
            const path = ts.isObjectLiteralExpression(options) ? objectProperty(options, "path") : undefined;
            const value = path ? evalString(file, path) : null;
            if (value !== null && ts.isObjectLiteralExpression(options))
              pushRoute(
                node,
                value.startsWith("/") ? value : `/${value}`,
                objectProperty(options, "component"),
              );
          } else if (ROUTER_FACTORIES.has(name) && node.arguments[0]) {
            routeObjects(node.arguments[0], "");
          } else if (QUERY_HOOKS.has(name)) {
            const first = node.arguments[0] ? unwrapExpression(node.arguments[0]) : undefined;
            const options = first && ts.isObjectLiteralExpression(first) ? first : undefined;
            const keyExpression = options
              ? (objectProperty(options, "queryKey") ?? objectProperty(options, "mutationKey"))
              : node.arguments[0];
            const fnExpression = options
              ? (objectProperty(options, "queryFn") ??
                objectProperty(options, "mutationFn") ??
                objectProperty(options, "fetcher"))
              : node.arguments[1];
            let fn: string | null = null;
            let fnTarget: string | null = null;
            let fnMember: string | undefined;
            const findCall = (current: ts.Node) => {
              if (fn) return;
              if (
                ts.isCallExpression(current) ||
                ts.isIdentifier(current) ||
                ts.isPropertyAccessExpression(current)
              ) {
                const reached = ts.isCallExpression(current) ? current.expression : current;
                if (ts.isIdentifier(reached)) {
                  fn = reached.text;
                  fnTarget = resolveSymbol(reached.text);
                  return;
                }
                if (ts.isPropertyAccessExpression(reached) && ts.isIdentifier(reached.expression)) {
                  fn = `${reached.expression.text}.${reached.name.text}`;
                  fnTarget = resolveSymbol(reached.expression.text, reached.name.text);
                  fnMember = reached.name.text;
                  return;
                }
              }
              ts.forEachChild(current, findCall);
            };
            if (fnExpression) {
              const unwrapped = unwrapExpression(fnExpression);
              if (ts.isArrowFunction(unwrapped) || ts.isFunctionExpression(unwrapped))
                ts.forEachChild(unwrapped.body, findCall);
              else findCall(unwrapped);
            }
            const trpcPath =
              ts.isPropertyAccessExpression(callee) &&
              /\.use(Suspense)?(Infinite)?(Query|Mutation)$/.test(calleeText) &&
              calleeText.split(".").length > 2
                ? calleeText.split(".").slice(1, -1).join(".")
                : "";
            facts.push({
              type: "query",
              owner,
              member,
              line: lineOf(node),
              mode: /Mutation/.test(name) ? "mutation" : "query",
              hook: clip(calleeText, 48),
              key: trpcPath || shownKey(file, keyExpression),
              fn,
              target: fnTarget,
              ...(fnMember ? { targetMember: fnMember } : {}),
            });
          } else if (FETCH_CALLS.has(calleeText) && node.arguments[0]) {
            const init = node.arguments[1] ? unwrapExpression(node.arguments[1]) : undefined;
            const method =
              init && ts.isObjectLiteralExpression(init) ? objectProperty(init, "method") : undefined;
            facts.push({
              type: "http",
              owner,
              member,
              line: lineOf(node),
              method: (method ? (evalString(file, method) ?? "GET") : "GET").toUpperCase(),
              url: shownValue(file, node.arguments[0]),
              client: calleeText,
            });
          } else if (
            ts.isPropertyAccessExpression(callee) &&
            HTTP_METHODS.has(name) &&
            HTTP_CLIENT.test(callee.expression.getText(file.source))
          ) {
            const first = node.arguments[0] ? unwrapExpression(node.arguments[0]) : undefined;
            const config = first && ts.isObjectLiteralExpression(first) ? first : undefined;
            const url = config ? objectProperty(config, "url") : node.arguments[0];
            const method =
              name === "request"
                ? config && objectProperty(config, "method")
                  ? (evalString(file, objectProperty(config, "method")!) ?? "GET")
                  : "GET"
                : name;
            if (url)
              facts.push({
                type: "http",
                owner,
                member,
                line: lineOf(node),
                method: method.toUpperCase(),
                url: shownValue(file, url),
                client: clip(callee.expression.getText(file.source), 30),
              });
          } else if (NAVIGATE_CALL.test(calleeText)) {
            pushNavigation(node, node.arguments[0], name);
          }
        }
        if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
          const opening = ts.isJsxElement(node) ? node.openingElement : node;
          const tag = opening.tagName.getText(file.source);
          const attribute = (attributeName: string): { present: boolean; value?: ts.Expression } => {
            for (const property of opening.attributes.properties) {
              if (!ts.isJsxAttribute(property) || property.name.getText(file.source) !== attributeName)
                continue;
              const initializer = property.initializer;
              if (!initializer) return { present: true };
              return {
                present: true,
                value: ts.isJsxExpression(initializer) ? initializer.expression : initializer,
              };
            }
            return { present: false };
          };
          if (isLinkTag(tag)) pushNavigation(node, attribute("to").value ?? attribute("href").value, tag);
          if (tag === "Route") {
            const pathValue = attribute("path").value;
            const path = pathValue ? evalString(file, pathValue) : null;
            const parent = routeStack[routeStack.length - 1] ?? "";
            const full = path !== null ? joinRoutePath(parent, path) : parent;
            const component =
              attribute("element").value ?? attribute("Component").value ?? attribute("component").value;
            if (component && (path !== null || attribute("index").present)) pushRoute(node, full, component);
            if (ts.isJsxElement(node)) {
              routeStack.push(full);
              node.children.forEach(visit);
              routeStack.pop();
              return;
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(root);
    };

    const covered = new Set<ts.Node>();
    for (const declaration of file.declarations.values()) {
      covered.add(declaration.node);
      const owner = symbolId(file, declaration.name);
      collectReferences(declaration.node, file.source, record(owner));
      const initializer =
        ts.isVariableDeclaration(declaration.node) && declaration.node.initializer
          ? unwrapExpression(declaration.node.initializer)
          : undefined;
      if (declaration.kind === "object" && initializer && ts.isObjectLiteralExpression(initializer)) {
        for (const property of initializer.properties) {
          if (!property.name) continue;
          const member = property.name.getText(file.source).replace(/["']/g, "");
          const seenTargets = new Set<string>();
          collectReferences(property, file.source, (name, _kind, rawMember) => {
            const to = resolveSymbol(name, rawMember);
            const reachedMember = to ? importedMember(name, to, rawMember) : rawMember;
            const key = `${to}\0${reachedMember ?? ""}`;
            if (!to || to === owner || seenTargets.has(key)) return;
            seenTargets.add(key);
            facts.push({
              type: "member",
              owner,
              member,
              to,
              ...(reachedMember ? { members: [reachedMember] } : {}),
            });
          });
          collectFacts(property, owner, member);
        }
      } else {
        collectFacts(declaration.node, owner);
      }
      if (wantsOutline) {
        const tree = outlineOf(declaration.node);
        if (tree.length) facts.push({ type: "outline", owner, tree });
      }
    }
    for (const statement of file.source.statements) {
      if (
        covered.has(statement) ||
        ts.isImportDeclaration(statement) ||
        ts.isExportDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement)
      )
        continue;
      if (
        ts.isVariableStatement(statement) &&
        statement.declarationList.declarations.every((declaration) => covered.has(declaration))
      )
        continue;
      collectReferences(statement, file.source, record(file.id));
      collectFacts(statement, file.id);
      if (wantsOutline) {
        const tree = outlineOf(statement);
        if (tree.length) facts.push({ type: "outline", owner: file.id, tree });
      }
    }

    const imports = new Set<string>();
    for (const specifier of file.imports) {
      const resolved = moduleOf(file, specifier);
      if (resolved && resolved !== file) imports.add(resolved.id);
    }
    apiFiles.push({
      id: file.id,
      workspace: file.workspace.name,
      lines: file.source.getLineAndCharacterOfPosition(file.source.end).line + 1,
      role: roleOf(relative(file.workspace.absDir, file.abs), file.source),
      imports: [...imports],
    });
  }

  return {
    root,
    generatedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - started),
    workspaces: workspaces.map(({ name, dir, group, kind, dependsOn, external, framework }) => ({
      name,
      dir,
      group,
      kind,
      dependsOn,
      external,
      framework,
    })),
    files: apiFiles,
    symbols,
    links: [...links.values()].map(({ memberSet, ...link }) =>
      memberSet.size ? { ...link, members: [...memberSet].slice(0, 12) } : link,
    ),
    facts,
  };
}
