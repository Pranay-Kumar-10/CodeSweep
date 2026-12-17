const crypto = require('crypto');

// Duplicate detection is deliberately kept separate from scannerService.js:
// the scanner's job is discovering files and computing their hashes; this
// module's job is analyzing already-scanned records. It never reads a file
// from disk or recalculates a hash — everything here operates on the
// metadata Phase 3 already collected.

/**
 * Find groups of files with identical content among a scan's file records.
 *
 * Algorithm (deliberately NOT O(n^2) — never compares every file to every
 * other file):
 *   1. Filter to files that were actually read (skip UNREADABLE / SKIPPED_SYMLINK
 *      / directory-less entries with no hash) — an unreadable file has no
 *      hash to compare and is excluded from duplicate analysis entirely.
 *   2. Group by exact byte size. A group of one is definitely not a
 *      duplicate of anything, so it's dropped immediately — this is what
 *      keeps the algorithm from ever comparing dissimilar-sized files.
 *   3. Within each remaining size group, group by SHA-256 hash. Only hash
 *      groups with 2+ files are real duplicate groups.
 *   4. Compute potential savings per group as (count - 1) * fileSize —
 *      the bytes you'd get back by keeping just one copy.
 *
 * @param {object[]} files - a scan's file records (as saved by fileStore.js)
 * @returns {{ duplicateGroups: object[], totalDuplicateGroups: number, totalDuplicateFiles: number, potentialSavings: number }}
 */
function findDuplicates(files) {
  // Step 1 — only files that were successfully hashed are eligible.
  const eligible = (files || []).filter((f) => f.status === 'SCANNED' && f.hash && typeof f.size === 'number');

  // Step 2 — group by exact size; drop singleton size groups immediately.
  const bySize = new Map();
  for (const file of eligible) {
    const bucket = bySize.get(file.size);
    if (bucket) bucket.push(file);
    else bySize.set(file.size, [file]);
  }

  const duplicateGroups = [];

  for (const [size, sameSizeFiles] of bySize) {
    if (sameSizeFiles.length < 2) continue; // Can't be a duplicate alone.

    // Step 3 — within this size bucket, group by hash.
    const byHash = new Map();
    for (const file of sameSizeFiles) {
      const bucket = byHash.get(file.hash);
      if (bucket) bucket.push(file);
      else byHash.set(file.hash, [file]);
    }

    for (const [hash, sameHashFiles] of byHash) {
      if (sameHashFiles.length < 2) continue; // Same size, different content.

      const duplicateCount = sameHashFiles.length;
      const potentialSaving = (duplicateCount - 1) * size;

      duplicateGroups.push({
        groupId: crypto.randomUUID(),
        hash,
        fileSize: size,
        files: sameHashFiles.map((f) => ({ fileId: f.id, path: f.path, name: f.name, size: f.size })),
        duplicateCount,
        potentialSaving,
      });
    }
  }

  // Largest potential saving first — most actionable groups surface first.
  duplicateGroups.sort((a, b) => b.potentialSaving - a.potentialSaving);

  const totalDuplicateFiles = duplicateGroups.reduce((sum, g) => sum + g.duplicateCount, 0);
  const potentialSavings = duplicateGroups.reduce((sum, g) => sum + g.potentialSaving, 0);

  return {
    duplicateGroups,
    totalDuplicateGroups: duplicateGroups.length,
    totalDuplicateFiles,
    potentialSavings,
  };
}

module.exports = { findDuplicates };
