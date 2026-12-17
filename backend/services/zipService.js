const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const yauzl = require('yauzl');
const config = require('../config');
const { safeJoin } = require('../utils/pathSecurity');

// ZIP local-file-header / end-of-central-directory magic numbers. Checking
// these bytes (rather than trusting the .zip extension or the browser's
// reported MIME type) is the first line of defense against a renamed
// non-ZIP file — see requirement "Do not rely only on the filename extension".
const ZIP_SIGNATURES = [
  Buffer.from([0x50, 0x4b, 0x03, 0x04]), // local file header (normal, non-empty archive)
  Buffer.from([0x50, 0x4b, 0x05, 0x06]), // end of central directory (empty archive)
  Buffer.from([0x50, 0x4b, 0x07, 0x08]), // spanned archive
];

class ZipValidationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ZipValidationError';
    this.code = code;
  }
}

/** Reads the first 4 bytes of a file and checks them against known ZIP signatures. */
async function hasZipMagicBytes(filePath) {
  const fd = await fsp.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(4);
    const { bytesRead } = await fd.read(buffer, 0, 4, 0);
    if (bytesRead < 4) return false;
    return ZIP_SIGNATURES.some((sig) => buffer.equals(sig));
  } finally {
    await fd.close();
  }
}

async function removeDir(dirPath) {
  await fsp.rm(dirPath, { recursive: true, force: true }).catch(() => {});
}

/**
 * Validate that `filePath` is a real, readable ZIP archive.
 * Throws ZipValidationError('NOT_A_ZIP' | 'CORRUPTED') otherwise.
 */
async function assertValidZip(filePath) {
  const looksLikeZip = await hasZipMagicBytes(filePath);
  if (!looksLikeZip) {
    throw new ZipValidationError('NOT_A_ZIP', 'The uploaded file is not a valid ZIP archive.');
  }

  await new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true, validateEntrySizes: true }, (err, zipfile) => {
      if (err || !zipfile) {
        reject(new ZipValidationError('CORRUPTED', 'The uploaded ZIP file is corrupted or cannot be read.'));
        return;
      }
      zipfile.close();
      resolve();
    });
  });
}

/**
 * Safely extract `zipPath` into `destDir`, enforcing:
 *  - ZIP Slip / path traversal protection (every entry path is verified)
 *  - a max extracted file count
 *  - a max total extracted size, tracked from ACTUAL bytes written (not the
 *    archive's declared/spoofable uncompressed-size field)
 *  - a max single-file size
 *
 * On any violation, extraction stops immediately, partial output under
 * `destDir` is removed, and the returned promise rejects with a
 * ZipValidationError carrying a stable `code` for the controller to map to
 * a user-facing message.
 */
async function extractZip(zipPath, destDir, limits = {}) {
  const maxFiles = limits.maxFiles ?? config.MAX_EXTRACTED_FILES;
  const maxTotalSize = limits.maxTotalSize ?? config.MAX_EXTRACTED_SIZE;
  const maxSingleFileSize = limits.maxSingleFileSize ?? config.MAX_SINGLE_FILE_SIZE;

  await fsp.mkdir(destDir, { recursive: true });

  let fileCount = 0;
  let totalBytes = 0;
  // Duplicate archive paths can otherwise overwrite previously extracted files.
  const explicitEntries = new Map();
  const extractedFiles = new Set();

  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        try {
          zipfileRef?.close();
        } catch {
          /* already closed */
        }
        reject(err);
      };
      const succeed = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      let zipfileRef = null;

      yauzl.open(zipPath, { lazyEntries: true, validateEntrySizes: true }, (err, zipfile) => {
        if (err || !zipfile) {
          fail(new ZipValidationError('CORRUPTED', 'The uploaded ZIP file is corrupted or cannot be read.'));
          return;
        }
        zipfileRef = zipfile;
        zipfile.readEntry();

        zipfile.on('entry', (entry) => {
          const isDirectory = /\/$/.test(entry.fileName);

          const safePath = safeJoin(destDir, entry.fileName);
          if (!safePath) {
            fail(new ZipValidationError('UNSAFE_PATH', 'Upload rejected because the archive contains unsafe paths.'));
            return;
          }

          const relativePath = path.relative(path.resolve(destDir), safePath).split(path.sep).join('/');
          const entryType = isDirectory ? 'directory' : 'file';
          if (explicitEntries.has(relativePath)) {
            fail(new ZipValidationError('DUPLICATE_ENTRY', 'Upload rejected because the archive contains duplicate file paths.'));
            return;
          }
          // A file cannot also be a parent directory or share its path with a directory.
          const parentParts = relativePath.split('/');
          for (let i = 1; i < parentParts.length; i += 1) {
            if (extractedFiles.has(parentParts.slice(0, i).join('/'))) {
              fail(new ZipValidationError('DUPLICATE_ENTRY', 'Upload rejected because the archive contains conflicting file paths.'));
              return;
            }
          }
          if (entryType === 'file' && [...explicitEntries.entries()].some(([knownPath, knownType]) => knownType === 'directory' && knownPath.startsWith(`${relativePath}/`))) {
            fail(new ZipValidationError('DUPLICATE_ENTRY', 'Upload rejected because the archive contains conflicting file paths.'));
            return;
          }
          explicitEntries.set(relativePath, entryType);
          if (entryType === 'file') extractedFiles.add(relativePath);

          if (isDirectory) {
            fileCount += 1;
            if (fileCount > maxFiles) {
              fail(new ZipValidationError('TOO_MANY_FILES', 'Project contains too many files.'));
              return;
            }
            fsp
              .mkdir(safePath, { recursive: true })
              .then(() => zipfile.readEntry())
              .catch(() => fail(new ZipValidationError('SERVER_ERROR', 'Failed to extract the project.')));
            return;
          }

          fileCount += 1;
          if (fileCount > maxFiles) {
            fail(new ZipValidationError('TOO_MANY_FILES', 'Project contains too many files.'));
            return;
          }

          zipfile.openReadStream(entry, (streamErr, readStream) => {
            if (streamErr || !readStream) {
              fail(new ZipValidationError('CORRUPTED', 'The uploaded ZIP file is corrupted or cannot be read.'));
              return;
            }

            fsp
              .mkdir(path.dirname(safePath), { recursive: true })
              .then(() => {
                const writeStream = fs.createWriteStream(safePath);
                let entryBytes = 0;
                let aborted = false;

                const abort = (error) => {
                  if (aborted) return;
                  aborted = true;
                  readStream.unpipe(writeStream);
                  readStream.destroy();
                  writeStream.destroy();
                  fail(error);
                };

                readStream.on('data', (chunk) => {
                  entryBytes += chunk.length;
                  totalBytes += chunk.length;

                  if (entryBytes > maxSingleFileSize) {
                    abort(new ZipValidationError('EXTRACTED_TOO_LARGE', 'Extracted project exceeds the allowed size.'));
                    return;
                  }
                  if (totalBytes > maxTotalSize) {
                    abort(new ZipValidationError('EXTRACTED_TOO_LARGE', 'Extracted project exceeds the allowed size.'));
                  }
                });

                readStream.on('error', () =>
                  abort(new ZipValidationError('CORRUPTED', 'The uploaded ZIP file is corrupted or cannot be read.'))
                );
                writeStream.on('error', () =>
                  abort(new ZipValidationError('SERVER_ERROR', 'Failed to extract the project.'))
                );

                writeStream.on('close', () => {
                  if (aborted) return;
                  zipfile.readEntry();
                });

                readStream.pipe(writeStream);
              })
              .catch(() => fail(new ZipValidationError('SERVER_ERROR', 'Failed to extract the project.')));
          });
        });

        zipfile.on('end', succeed);
        zipfile.on('error', (zipErr) => {
          // yauzl itself rejects some traversal/invalid-path entries before
          // they ever reach our own safeJoin check — surface those as an
          // unsafe-path rejection rather than a generic "corrupted" one.
          const message = String(zipErr && zipErr.message || '');
          if (/invalid relative path|invalid characters in fileName/i.test(message)) {
            fail(new ZipValidationError('UNSAFE_PATH', 'Upload rejected because the archive contains unsafe paths.'));
            return;
          }
          fail(new ZipValidationError('CORRUPTED', 'The uploaded ZIP file is corrupted or cannot be read.'));
        });
      });
    });
  } catch (err) {
    // Never leave a partial extraction behind on disk.
    await removeDir(destDir);
    throw err;
  }

  return { fileCount, totalBytes };
}

module.exports = { assertValidZip, extractZip, removeDir, ZipValidationError };
