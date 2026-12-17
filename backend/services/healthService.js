function clamp(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Deterministic Phase 8 health model. It intentionally uses only findings
 * already produced by Phases 4–7; it never executes or rescans project code.
 *
 * Penalties are capped so one unusually large finding cannot drive the score
 * below zero by itself:
 * - duplicate storage ratio: up to 25 points
 * - potentially unused storage ratio: up to 25 points
 * - temporary/backup/build storage ratio: up to 15 points
 * - broken references: up to 20 points (5 each)
 * - large files: up to 15 points (1.5 each)
 */
function calculateHealthScore({ totalBytes, storage, phase7, findings }) {
  const total = Math.max(Number(totalBytes) || 0, 0);
  const duplicateBytes = Number(storage?.savingsBreakdown?.find((r) => r.label === 'Duplicate copies')?.bytes) || 0;
  const unusedBytes = Number(storage?.savingsBreakdown?.find((r) => r.label === 'Potentially Unused')?.bytes) || 0;
  const clutterBytes = ['Temporary / Logs', 'Backup Files', 'Build Artifacts']
    .map((label) => Number(storage?.savingsBreakdown?.find((r) => r.label === label)?.bytes) || 0)
    .reduce((sum, value) => sum + value, 0);

  const duplicatePenalty = total > 0 ? clamp((duplicateBytes / total) * 100, 0, 25) : 0;
  const unusedPenalty = total > 0 ? clamp((unusedBytes / total) * 100, 0, 25) : 0;
  const clutterPenalty = total > 0 ? clamp((clutterBytes / total) * 100, 0, 15) : 0;
  const brokenPenalty = clamp((Number(phase7?.totalBrokenReferences) || 0) * 5, 0, 20);
  const largePenalty = clamp((Number(findings?.largeFiles) || 0) * 1.5, 0, 15);

  const deductions = {
    duplicateStorage: Number(duplicatePenalty.toFixed(1)),
    potentiallyUnusedStorage: Number(unusedPenalty.toFixed(1)),
    temporaryBackupBuildStorage: Number(clutterPenalty.toFixed(1)),
    brokenReferences: Number(brokenPenalty.toFixed(1)),
    largeFiles: Number(largePenalty.toFixed(1)),
  };

  const totalPenalty = Object.values(deductions).reduce((sum, value) => sum + value, 0);
  const score = Math.round(clamp(100 - totalPenalty));

  let label = 'Healthy';
  if (score < 50) label = 'At risk';
  else if (score < 80) label = 'Needs attention';

  return {
    score,
    label,
    totalPenalty: Number(totalPenalty.toFixed(1)),
    deductions,
    methodology: {
      duplicateStorage: 'Up to 25 points based on duplicate removable storage as a percentage of total storage.',
      potentiallyUnusedStorage: 'Up to 25 points based on potentially unused storage as a percentage of total storage.',
      temporaryBackupBuildStorage: 'Up to 15 points based on temporary/log, backup, and build-artifact storage as a percentage of total storage.',
      brokenReferences: '5 points per broken local reference, capped at 20.',
      largeFiles: '1.5 points per large file, capped at 15.',
    },
  };
}

module.exports = { calculateHealthScore };
