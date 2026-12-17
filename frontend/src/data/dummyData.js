// All data in this file is static demo data for Phase 1 (UI Foundation only).
// Nothing here is produced by real scanning, hashing, or analysis.

export const project = {
  name: 'acme-storefront',
  scanDate: 'September 19, 2026',
  totalFiles: 126,
  totalSizeMB: 48,
  healthScore: 82,
  duplicateFiles: 7,
  potentialSavingsMB: 12,
  potentiallyUnused: 12,
  largeFiles: 4,
  temporaryFiles: 8,
  buildArtifacts: 2,
  brokenReferences: 3,
}

export const structureSummary = [
  { folder: 'src/', files: 68, sizeMB: 6.1 },
  { folder: 'public/assets/', files: 21, sizeMB: 14.8 },
  { folder: 'node_modules/ (excluded)', files: 0, sizeMB: 0 },
  { folder: 'dist/', files: 9, sizeMB: 9.4 },
  { folder: 'tests/', files: 14, sizeMB: 1.2 },
  { folder: 'docs/', files: 6, sizeMB: 0.6 },
  { folder: 'misc / root', files: 8, sizeMB: 15.9 },
]

export const storage = {
  totalMB: 48,
  breakdown: [
    { label: 'Source files', mb: 6.1, color: 'mint' },
    { label: 'Images & assets', mb: 14.8, color: 'violet' },
    { label: 'Dependencies (tracked)', mb: 3.2, color: 'faint' },
    { label: 'Build artifacts', mb: 9.4, color: 'amber' },
    { label: 'Temporary files', mb: 2.1, color: 'coral' },
    { label: 'Duplicate storage', mb: 12, color: 'coral' },
    { label: 'Other', mb: 0.4, color: 'faint' },
  ],
  potentialSavingsMB: 23.5,
}

export const findingsSummary = [
  { key: 'duplicates', label: 'Duplicate Files', count: 7, severity: 'coral', to: '/duplicates' },
  { key: 'unused', label: 'Potentially Unused', count: 12, severity: 'amber', to: '/unused' },
  { key: 'large', label: 'Large Files', count: 4, severity: 'violet', to: '/large-files' },
  { key: 'temp', label: 'Temporary Files', count: 8, severity: 'amber', to: '/temporary-files' },
  { key: 'artifacts', label: 'Build Artifacts', count: 2, severity: 'faint', to: '/build-artifacts' },
  { key: 'broken', label: 'Broken References', count: 3, severity: 'coral', to: '/references' },
]

export const recentScans = [
  { id: 'scan-014', date: 'September 19, 2026', project: 'acme-storefront', files: 126, sizeMB: 48, healthScore: 82 },
  { id: 'scan-013', date: 'September 17, 2026', project: 'acme-storefront', files: 130, sizeMB: 51, healthScore: 78 },
  { id: 'scan-012', date: 'September 12, 2026', project: 'acme-storefront', files: 124, sizeMB: 47, healthScore: 80 },
  { id: 'scan-011', date: 'September 5, 2026', project: 'acme-storefront', files: 119, sizeMB: 44, healthScore: 85 },
]

export const healthTrend = [78, 74, 80, 79, 85, 80, 78, 82]

export const duplicates = [
  {
    file: 'logo-copy.png',
    group: 'Group A · 2 files',
    size: '1.2 MB',
    location: 'public/assets/brand/',
    saving: '1.2 MB',
    status: 'Review',
  },
  {
    file: 'utils-backup.js',
    group: 'Group B · 2 files',
    size: '18 KB',
    location: 'src/lib/',
    saving: '18 KB',
    status: 'Review',
  },
  {
    file: 'hero-banner (1).jpg',
    group: 'Group C · 3 files',
    size: '3.4 MB',
    location: 'public/assets/marketing/',
    saving: '6.8 MB',
    status: 'Review',
  },
  {
    file: 'config.old.json',
    group: 'Group D · 2 files',
    size: '4 KB',
    location: 'src/config/',
    saving: '4 KB',
    status: 'Ignored',
  },
  {
    file: 'checkout-v2.jsx',
    group: 'Group E · 2 files',
    size: '22 KB',
    location: 'src/pages/checkout/',
    saving: '22 KB',
    status: 'Review',
  },
  {
    file: 'favicon-old.ico',
    group: 'Group F · 2 files',
    size: '14 KB',
    location: 'public/',
    saving: '14 KB',
    status: 'Review',
  },
  {
    file: 'README copy.md',
    group: 'Group G · 2 files',
    size: '6 KB',
    location: 'docs/',
    saving: '6 KB',
    status: 'Ignored',
  },
]

export const potentiallyUnused = [
  { file: 'legacy-modal.jsx', location: 'src/components/', type: 'Component', confidence: 'High', reason: 'No import references found', status: 'Review' },
  { file: 'promo-banner-2024.png', location: 'public/assets/marketing/', type: 'Image', confidence: 'Medium', reason: 'Not referenced in current templates', status: 'Review' },
  { file: 'old-theme.css', location: 'src/styles/', type: 'Stylesheet', confidence: 'High', reason: 'Not imported by any entry point', status: 'Review' },
  { file: 'debug-panel.jsx', location: 'src/components/dev/', type: 'Component', confidence: 'Low', reason: 'Referenced only in a commented-out import', status: 'Review' },
  { file: 'sample-data.json', location: 'src/data/', type: 'Data', confidence: 'Medium', reason: 'No read references detected', status: 'Ignored' },
  { file: 'unused-icon-set/', location: 'public/assets/icons/', type: 'Folder', confidence: 'Medium', reason: '14 icons with zero references', status: 'Review' },
  { file: 'v1-pricing-table.jsx', location: 'src/components/pricing/', type: 'Component', confidence: 'High', reason: 'Superseded by pricing-table-v2', status: 'Review' },
  { file: 'test-fixture-old.json', location: 'tests/fixtures/', type: 'Data', confidence: 'Low', reason: 'Only referenced in a skipped test', status: 'Review' },
  { file: 'mobile-nav-draft.jsx', location: 'src/components/nav/', type: 'Component', confidence: 'Medium', reason: 'No route or component imports it', status: 'Review' },
  { file: 'og-image-draft.png', location: 'public/assets/meta/', type: 'Image', confidence: 'Low', reason: 'Not referenced in current meta tags', status: 'Ignored' },
  { file: 'analytics-v0.js', location: 'src/lib/', type: 'Script', confidence: 'High', reason: 'Replaced by analytics-v1.js', status: 'Review' },
  { file: 'unused-font.woff2', location: 'public/assets/fonts/', type: 'Font', confidence: 'Medium', reason: 'No @font-face reference found', status: 'Review' },
]

export const largeFiles = [
  { file: 'dataset.csv', location: 'src/data/', size: '9.8 MB', type: 'Data', status: 'Review' },
  { file: 'video.mp4', location: 'public/assets/marketing/', size: '11.2 MB', type: 'Video', status: 'Review' },
  { file: 'large-image.png', location: 'public/assets/hero/', size: '6.4 MB', type: 'Image', status: 'Review' },
  { file: 'archive-backup.zip', location: 'misc/', size: '4.1 MB', type: 'Archive', status: 'Ignored' },
]

export const temporaryFiles = [
  { file: 'debug.log', location: 'root/', extension: '.log', size: '2.1 MB', status: 'Review' },
  { file: 'server.tmp', location: 'src/server/', extension: '.tmp', size: '640 KB', status: 'Review' },
  { file: 'notes.swp', location: 'docs/', extension: '.swp', size: '4 KB', status: 'Review' },
  { file: 'build-cache.temp', location: '.cache/', extension: '.temp', size: '1.3 MB', status: 'Review' },
  { file: 'config.js.bak', location: 'src/config/', extension: '.bak', size: '8 KB', status: 'Review' },
  { file: 'npm-debug.log', location: 'root/', extension: '.log', size: '312 KB', status: 'Review' },
  { file: 'editor-swap.swp', location: 'src/components/', extension: '.swp', size: '2 KB', status: 'Ignored' },
  { file: 'old-styles.css.bak', location: 'src/styles/', extension: '.bak', size: '6 KB', status: 'Review' },
]

export const buildArtifacts = [
  { file: 'dist/', location: 'root/', type: 'Build output', size: '9.4 MB', status: 'Review' },
  { file: 'build/', location: 'root/', type: 'Build output', size: '7.1 MB', status: 'Review' },
  { file: 'out/', location: 'root/', type: 'Build output', size: '2.6 MB', status: 'Ignored' },
  { file: 'target/', location: 'root/', type: 'Compiled output', size: '3.8 MB', status: 'Review' },
  { file: 'coverage/', location: 'root/', type: 'Test coverage', size: '1.1 MB', status: 'Review' },
  { file: '.next/', location: 'root/', type: 'Framework cache', size: '5.9 MB', status: 'Ignored' },
]

export const references = [
  { from: 'src/pages/Home.jsx', to: 'src/components/Hero.jsx', type: 'Import', status: 'Referenced' },
  { from: 'src/pages/Home.jsx', to: 'public/assets/hero/banner.png', type: 'Asset', status: 'Referenced' },
  { from: 'src/components/Header.jsx', to: 'src/components/Logo.jsx', type: 'Import', status: 'Referenced' },
  { from: 'src/pages/Checkout.jsx', to: 'src/lib/analytics-v0.js', type: 'Import', status: 'Broken Reference' },
  { from: 'src/styles/main.css', to: 'public/assets/fonts/brand.woff2', type: 'Asset', status: 'Referenced' },
  { from: 'src/components/PricingTable.jsx', to: 'src/data/pricing-old.json', type: 'Import', status: 'Broken Reference' },
  { from: 'docs/README.md', to: 'docs/architecture-diagram.png', type: 'Link', status: 'Broken Reference' },
  { from: 'src/pages/About.jsx', to: 'src/components/TeamGrid.jsx', type: 'Import', status: 'Referenced' },
]

export const safeTrash = []
// Example of a populated Safe Trash item, for reference only (unused while safeTrash is empty):
// { file: 'logo-copy.png', originalLocation: 'public/assets/brand/', movedDate: 'September 18, 2026', size: '1.2 MB' }

export const scanHistory = [
  { id: 'scan-014', date: 'September 19, 2026', project: 'acme-storefront', files: 126, sizeMB: 48, healthScore: 82 },
  { id: 'scan-013', date: 'September 17, 2026', project: 'acme-storefront', files: 130, sizeMB: 51, healthScore: 78 },
  { id: 'scan-012', date: 'September 12, 2026', project: 'acme-storefront', files: 124, sizeMB: 47, healthScore: 80 },
  { id: 'scan-011', date: 'September 5, 2026', project: 'acme-storefront', files: 119, sizeMB: 44, healthScore: 85 },
  { id: 'scan-010', date: 'August 29, 2026', project: 'acme-storefront', files: 115, sizeMB: 41, healthScore: 88 },
]
