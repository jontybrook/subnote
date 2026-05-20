-- Subnote D1 Database Schema

CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  properties TEXT NOT NULL, -- JSON stringified properties
  parentId TEXT,
  isDatabase INTEGER NOT NULL DEFAULT 0,
  databaseId TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS databases (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  properties TEXT NOT NULL, -- JSON stringified column types
  parentPageId TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workers (
  name TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS worker_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workerName TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  FOREIGN KEY(workerName) REFERENCES workers(name) ON DELETE CASCADE
);
