// Extension -> display type. Intentionally small (Phase 3 requirement:
// "Do not try to support every programming language in this phase") and
// structured as a flat lookup so a later phase can extend it without
// touching the scanner itself.
const TYPE_BY_EXTENSION = {
  '.js': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.jsx': 'JavaScript/React',
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript/React',
  '.css': 'CSS',
  '.scss': 'CSS',
  '.html': 'HTML',
  '.htm': 'HTML',
  '.json': 'JSON',
  '.py': 'Python',
  '.java': 'Java',
  '.png': 'Image',
  '.jpg': 'Image',
  '.jpeg': 'Image',
  '.gif': 'Image',
  '.webp': 'Image',
  '.svg': 'Image/SVG',
  '.md': 'Markdown',
  '.txt': 'Text',
};

/** Classify a file by its (already-lowercased) extension, e.g. ".jsx" -> "JavaScript/React". */
function classifyExtension(extension) {
  if (!extension) return 'Unknown';
  return TYPE_BY_EXTENSION[extension.toLowerCase()] || 'Unknown';
}

module.exports = { classifyExtension, TYPE_BY_EXTENSION };
