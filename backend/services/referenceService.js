const fs = require('fs').promises;
const path = require('path');

const JS_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx'];
const PYTHON_EXTENSIONS = ['.py'];
const PHP_EXTENSIONS = ['.php', '.phtml'];
const C_EXTENSIONS = ['.c', '.h', '.cc', '.cpp', '.cxx', '.hpp', '.hh', '.hxx'];
const WEB_EXTENSIONS = ['.html', '.htm', '.css'];

const JS_EXTERNAL = new Set([
  'react', 'react-dom', 'express', 'fs', 'path', 'http', 'https', 'url', 'crypto',
  'os', 'util', 'events', 'stream', 'buffer', 'child_process', 'assert', 'node:fs',
  'node:path', 'node:http', 'node:https', 'node:crypto', 'node:os', 'node:url',
]);
const PYTHON_EXTERNAL = new Set([
  'os', 'sys', 'json', 're', 'math', 'pathlib', 'typing', 'datetime', 'collections',
  'itertools', 'functools', 'subprocess', 'threading', 'asyncio', 'unittest', 'logging',
]);

function normalizeSlashes(value) {
  return value.replace(/\\/g, '/');
}

function getExtension(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  return ext;
}

function lineNumberAt(content, index) {
  return content.slice(0, index).split('\n').length;
}

function pushMatch(matches, seen, item) {
  const key = `${item.sourcePath}|${item.referenceType}|${item.referenceText}|${item.lineNumber || 0}`;
  if (!seen.has(key)) {
    seen.add(key);
    matches.push(item);
  }
}

function detectJavaScript(content, source) {
  const matches = [];
  const seen = new Set();
  const patterns = [
    { type: 'IMPORT', re: /\bimport\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g },
    { type: 'IMPORT', re: /\bimport\s*["']([^"']+)["']/g },
    { type: 'REQUIRE', re: /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g },
  ];
  for (const { type, re } of patterns) {
    let m;
    while ((m = re.exec(content))) {
      pushMatch(matches, seen, { sourcePath: source.path, sourceFileId: source.id, referenceText: m[1], referenceType: type, lineNumber: lineNumberAt(content, m.index) });
    }
  }
  return matches;
}

function detectPython(content, source) {
  const matches = [];
  const seen = new Set();
  const patterns = [
    { type: 'IMPORT', re: /^\s*import\s+([A-Za-z_][\w.]*)/gm },
    { type: 'IMPORT', re: /^\s*from\s+([A-Za-z_][\w.]*)\s+import\s+/gm },
  ];
  for (const { type, re } of patterns) {
    let m;
    while ((m = re.exec(content))) {
      pushMatch(matches, seen, { sourcePath: source.path, sourceFileId: source.id, referenceText: m[1], referenceType: type, lineNumber: lineNumberAt(content, m.index) });
    }
  }
  return matches;
}

function detectCIncludes(content, source) {
  const matches = [];
  const seen = new Set();
  const re = /^\s*#\s*include\s*["']([^"']+)["']/gm;
  let m;
  while ((m = re.exec(content))) {
    pushMatch(matches, seen, { sourcePath: source.path, sourceFileId: source.id, referenceText: m[1], referenceType: 'INCLUDE', lineNumber: lineNumberAt(content, m.index) });
  }
  return matches;
}

function detectWeb(content, source) {
  const matches = [];
  const seen = new Set();
  const script = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
  const link = /<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let m;
  while ((m = script.exec(content))) pushMatch(matches, seen, { sourcePath: source.path, sourceFileId: source.id, referenceText: m[1], referenceType: 'SCRIPT', lineNumber: lineNumberAt(content, m.index) });
  while ((m = link.exec(content))) pushMatch(matches, seen, { sourcePath: source.path, sourceFileId: source.id, referenceText: m[1], referenceType: 'STYLESHEET_IMPORT', lineNumber: lineNumberAt(content, m.index) });
  if (getExtension(source.name) === '.css') {
    const css = /@import\s+(?:url\(\s*)?["']?([^"')\s]+)["']?\s*\)?/gi;
    while ((m = css.exec(content))) pushMatch(matches, seen, { sourcePath: source.path, sourceFileId: source.id, referenceText: m[1], referenceType: 'STYLESHEET_IMPORT', lineNumber: lineNumberAt(content, m.index) });
  }
  return matches;
}

function detectPhp(content, source) {
  const matches = [];
  const seen = new Set();
  const re = /\b(include|require|include_once|require_once)\s*(?:\(\s*)?["']([^"']+)["']\s*\)?/g;
  let m;
  while ((m = re.exec(content))) pushMatch(matches, seen, { sourcePath: source.path, sourceFileId: source.id, referenceText: m[2], referenceType: 'PHP_INCLUDE', lineNumber: lineNumberAt(content, m.index) });
  return matches;
}

function detectReferences(content, source) {
  const ext = getExtension(source.name);
  if (JS_EXTENSIONS.includes(ext)) return detectJavaScript(content, source);
  if (PYTHON_EXTENSIONS.includes(ext)) return detectPython(content, source);
  if (C_EXTENSIONS.includes(ext)) return detectCIncludes(content, source);
  if (PHP_EXTENSIONS.includes(ext)) return detectPhp(content, source);
  if (WEB_EXTENSIONS.includes(ext)) return detectWeb(content, source);
  return [];
}

function stripQueryAndFragment(value) {
  return value.split(/[?#]/, 1)[0];
}

function isExternalReference(referenceText, sourceExt) {
  const ref = stripQueryAndFragment(referenceText);
  if (/^(https?:|data:|mailto:|#|\/\/)/i.test(ref)) return true;
  if (sourceExt === '.js' || sourceExt === '.jsx' || sourceExt === '.ts' || sourceExt === '.tsx') {
    return !ref.startsWith('.') && !ref.startsWith('/') && (JS_EXTERNAL.has(ref) || !ref.includes('/'));
  }
  if (sourceExt === '.py') return PYTHON_EXTERNAL.has(ref.split('.')[0]);
  return false;
}

function candidatePaths(referenceText, source, fileIndex) {
  let ref = stripQueryAndFragment(referenceText);
  if (!ref || ref.startsWith('/')) return [];
  const sourceDir = path.posix.dirname(normalizeSlashes(source.path));
  const relative = ref.startsWith('.') ? path.posix.normalize(path.posix.join(sourceDir, ref)) : path.posix.normalize(ref);
  if (relative.startsWith('../') || relative === '..') return [];

  const ext = getExtension(source.name);
  const candidates = [relative];
  const addExts = (list) => list.forEach((e) => candidates.push(`${relative}${e}`));

  if (JS_EXTENSIONS.includes(ext)) {
    if (!path.posix.extname(relative)) addExts(JS_EXTENSIONS);
    JS_EXTENSIONS.forEach((e) => candidates.push(`${relative}/index${e}`));
    if (relative.endsWith('.json')) candidates.push(relative);
  } else if (source.name.toLowerCase().endsWith('.py')) {
    if (!path.posix.extname(relative)) candidates.push(`${relative}.py`);
    candidates.push(`${relative}/__init__.py`);
  } else if (C_EXTENSIONS.includes(ext)) {
    candidates.push(relative);
  } else if (PHP_EXTENSIONS.includes(ext)) {
    if (!path.posix.extname(relative)) candidates.push(`${relative}.php`);
  } else if (WEB_EXTENSIONS.includes(ext)) {
    if (!path.posix.extname(relative) && ext === '.html') candidates.push(`${relative}.html`);
    if (!path.posix.extname(relative) && ext === '.css') candidates.push(`${relative}.css`);
  }
  return [...new Set(candidates.map(normalizeSlashes))].filter((p) => fileIndex.has(p));
}

function resolvePython(referenceText, source, fileIndex) {
  const modulePath = referenceText.replace(/\./g, '/');
  const sourceDir = path.posix.dirname(normalizeSlashes(source.path));
  const candidates = [
    path.posix.normalize(path.posix.join(sourceDir, modulePath)),
    path.posix.normalize(modulePath),
    `${path.posix.normalize(path.posix.join(sourceDir, modulePath))}.py`,
    `${path.posix.normalize(modulePath)}.py`,
    `${path.posix.normalize(path.posix.join(sourceDir, modulePath))}/__init__.py`,
    `${path.posix.normalize(modulePath)}/__init__.py`,
  ];
  return [...new Set(candidates.map(normalizeSlashes))].find((p) => fileIndex.has(p)) || null;
}

async function analyzeReferences(project, files) {
  const fileIndex = new Map();
  for (const file of files) {
    if (file.status !== 'SCANNED') continue;
    fileIndex.set(normalizeSlashes(file.path), file);
  }

  const references = [];
  for (const source of files) {
    if (source.status !== 'SCANNED') continue;
    const ext = getExtension(source.name);
    const supported = [...JS_EXTENSIONS, ...PYTHON_EXTENSIONS, ...C_EXTENSIONS, ...PHP_EXTENSIONS, ...WEB_EXTENSIONS].includes(ext);
    if (!supported) continue;

    let content;
    try {
      const absolute = path.resolve(project.extractionPath, source.path);
      const root = path.resolve(project.extractionPath);
      if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) continue;
      content = await fs.readFile(absolute, 'utf8');
    } catch {
      continue;
    }

    for (const detected of detectReferences(content, source)) {
      const result = {
        id: `${source.id}:${detected.referenceType}:${detected.referenceText}:${detected.lineNumber || 0}`,
        projectId: project.id,
        scanId: source.scanId,
        sourceFileId: source.id,
        sourcePath: source.path,
        referenceText: detected.referenceText,
        referenceType: detected.referenceType,
        resolvedFileId: null,
        resolvedPath: null,
        status: 'UNRESOLVED',
        lineNumber: detected.lineNumber || null,
      };

      const cleanRef = stripQueryAndFragment(detected.referenceText);
      let resolvedPath = null;
      if (ext === '.py') resolvedPath = resolvePython(cleanRef, source, fileIndex);
      else {
        const candidates = candidatePaths(cleanRef, source, fileIndex);
        resolvedPath = candidates[0] || null;
      }

      if (resolvedPath) {
        const target = fileIndex.get(resolvedPath);
        result.status = 'RESOLVED';
        result.resolvedFileId = target.id;
        result.resolvedPath = target.path;
      } else if (isExternalReference(cleanRef, ext)) {
        result.status = 'EXTERNAL';
      }
      references.push(result);
    }
  }

  const resolvedReferences = references.filter((r) => r.status === 'RESOLVED').length;
  const externalReferences = references.filter((r) => r.status === 'EXTERNAL').length;
  const unresolvedReferences = references.filter((r) => r.status === 'UNRESOLVED').length;
  return {
    projectId: project.id,
    scanId: files[0]?.scanId || null,
    totalReferences: references.length,
    resolvedReferences,
    externalReferences,
    unresolvedReferences,
    references,
    analyzedAt: new Date().toISOString(),
  };
}

module.exports = { analyzeReferences, detectReferences, resolvePython };
