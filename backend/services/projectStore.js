const fs = require('fs');
const path = require('path');
const config = require('../config');

// A minimal persistence layer for project records. Deliberately simple —
// a single JSON file behind a small CRUD-style API — so a later phase can
// swap this module's internals for a real SQLite table without touching
// any calling code (controllers only ever call the functions below).

const DB_FILE = path.join(config.DATA_DIR, 'projects.json');

function ensureDataDir() {
  fs.mkdirSync(config.DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ projects: [] }, null, 2));
  }
}

function readAll() {
  ensureDataDir();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.projects) ? parsed.projects : [];
  } catch {
    // A corrupted store file should never crash the server — start fresh
    // rather than take the whole API down.
    return [];
  }
}

function writeAll(projects) {
  ensureDataDir();
  fs.writeFileSync(DB_FILE, JSON.stringify({ projects }, null, 2));
}

function createProject(project) {
  const projects = readAll();
  projects.unshift(project);
  writeAll(projects);
  return project;
}

function getProjectById(id) {
  return readAll().find((p) => p.id === id) || null;
}

function listProjects() {
  // Most recently uploaded first.
  return readAll().slice().sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
}

function getLatestProject() {
  const projects = listProjects();
  return projects[0] || null;
}

function updateProject(id, patch) {
  const projects = readAll();
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  projects[idx] = { ...projects[idx], ...patch };
  writeAll(projects);
  return projects[idx];
}

function deleteProject(id) {
  const projects = readAll();
  const next = projects.filter((p) => p.id !== id);
  writeAll(next);
  return next.length !== projects.length;
}

module.exports = {
  createProject,
  getProjectById,
  listProjects,
  getLatestProject,
  updateProject,
  deleteProject,
};
