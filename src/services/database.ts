import * as SQLite from 'expo-sqlite';

// Initialize connection to local SQLite database
const db = SQLite.openDatabaseSync('priority_focus.db');

export interface Task {
  id: string;
  title: string;
  notes?: string | null;
  quadrant: number; // 1 = Q1 (Urgent/Important), 2 = Q2 (Important/Not Urgent), etc.
  completed: number; // 0 = false, 1 = true
  duration_seconds: number; // default focus duration (default: 1200 seconds / 20 mins)
  calendar_event_id?: string | null;
  sync_status: 'local' | 'synced' | 'modified' | 'deleted';
  deleted: number; // 0 = active, 1 = soft-deleted
  due_date?: string | null; // ISO YYYY-MM-DD format for AI prioritization shifting
  created_at: string;
  updated_at: string;
}

/**
 * Initialize database schema, tables, and auto-updated_at triggers
 */
export const initDatabase = (): void => {
  // Create tasks table with CHECK constraints
  db.execSync(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      notes TEXT,
      quadrant INTEGER NOT NULL CHECK(quadrant BETWEEN 1 AND 4),
      completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0, 1)),
      duration_seconds INTEGER NOT NULL DEFAULT 1200,
      calendar_event_id TEXT UNIQUE,
      sync_status TEXT NOT NULL DEFAULT 'local' CHECK(sync_status IN ('local', 'synced', 'modified', 'deleted')),
      deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0, 1)),
      due_date TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Migration: Add due_date column if it doesn't exist on already created tables
  try {
    const tableInfo = db.getAllSync<{ cid: number; name: string; type: string }>(`PRAGMA table_info(tasks);`);
    const hasDueDate = tableInfo.some(column => column.name === 'due_date');
    if (!hasDueDate) {
      db.execSync(`ALTER TABLE tasks ADD COLUMN due_date TEXT;`);
      console.log('Local SQLite Migrator: Successfully added due_date column.');
    }
  } catch (e) {
    console.log('Local SQLite Migrator Error:', e);
  }

  // Create SQLite trigger to automatically bump updated_at on database updates.
  db.execSync(`
    CREATE TRIGGER IF NOT EXISTS bump_tasks_updated_at
    AFTER UPDATE ON tasks
    FOR EACH ROW
    WHEN NEW.updated_at = OLD.updated_at
    BEGIN
      UPDATE tasks SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
    END;
  `);
};

/**
 * Create a new task in SQLite database
 */
export const createTask = (task: Omit<Task, 'created_at' | 'updated_at' | 'deleted' | 'sync_status'>): Task => {
  const sync_status = 'local';
  const deleted = 0;
  
  db.runSync(
    `INSERT INTO tasks (id, title, notes, quadrant, completed, duration_seconds, calendar_event_id, sync_status, deleted, due_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      task.id,
      task.title,
      task.notes || null,
      task.quadrant,
      task.completed,
      task.duration_seconds,
      task.calendar_event_id || null,
      sync_status,
      deleted,
      task.due_date || null
    ]
  );

  // Retrieve the newly inserted task to return full database entity
  const result = db.getFirstSync<Task>('SELECT * FROM tasks WHERE id = ?', [task.id]);
  if (!result) throw new Error('Failed to create task in local database.');
  return result;
};

/**
 * Retrieve active tasks (filtering out soft-deleted tasks)
 */
export const getActiveTasks = (): Task[] => {
  return db.getAllSync<Task>('SELECT * FROM tasks WHERE deleted = 0 ORDER BY created_at DESC');
};

/**
 * Retrieve tasks by specific quadrant
 */
export const getTasksByQuadrant = (quadrant: number): Task[] => {
  return db.getAllSync<Task>(
    'SELECT * FROM tasks WHERE quadrant = ? AND deleted = 0 ORDER BY completed ASC, created_at DESC',
    [quadrant]
  );
};

/**
 * Update a task details. Will automatically flag it as 'modified' if currently 'synced'
 */
export const updateTask = (task: Partial<Task> & { id: string }): Task => {
  const existing = db.getFirstSync<Task>('SELECT * FROM tasks WHERE id = ?', [task.id]);
  if (!existing) throw new Error(`Task with ID ${task.id} not found.`);

  // Determine updated sync status
  let newSyncStatus = task.sync_status || existing.sync_status;
  if (existing.sync_status === 'synced' && !task.sync_status) {
    newSyncStatus = 'modified';
  }

  const title = task.title !== undefined ? task.title : existing.title;
  const notes = task.notes !== undefined ? task.notes : existing.notes;
  const quadrant = task.quadrant !== undefined ? task.quadrant : existing.quadrant;
  const completed = task.completed !== undefined ? task.completed : existing.completed;
  const duration_seconds = task.duration_seconds !== undefined ? task.duration_seconds : existing.duration_seconds;
  const calendar_event_id = task.calendar_event_id !== undefined ? task.calendar_event_id : existing.calendar_event_id;
  const due_date = task.due_date !== undefined ? task.due_date : existing.due_date;

  db.runSync(
    `UPDATE tasks 
     SET title = ?, notes = ?, quadrant = ?, completed = ?, duration_seconds = ?, calendar_event_id = ?, sync_status = ?, due_date = ?
     WHERE id = ?`,
    [
      title,
      notes || null,
      quadrant,
      completed,
      duration_seconds,
      calendar_event_id || null,
      newSyncStatus,
      due_date || null,
      task.id
    ]
  );

  const updated = db.getFirstSync<Task>('SELECT * FROM tasks WHERE id = ?', [task.id]);
  if (!updated) throw new Error('Failed to update task.');
  return updated;
};

/**
 * Soft delete a task (tombstoning for Google Calendar deletion sync).
 * Sets deleted = 1 and sync_status = 'deleted'.
 */
export const softDeleteTask = (id: string): void => {
  db.runSync(
    "UPDATE tasks SET deleted = 1, sync_status = 'deleted' WHERE id = ?",
    [id]
  );
};

/**
 * Hard delete a task (clean up database after successful sync with Google Calendar API).
 */
export const hardDeleteTask = (id: string): void => {
  db.runSync('DELETE FROM tasks WHERE id = ?', [id]);
};

/**
 * Fetch all tasks pending sync (local additions, modifications, or deletions)
 */
export const getPendingSyncTasks = (): Task[] => {
  return db.getAllSync<Task>("SELECT * FROM tasks WHERE sync_status != 'synced'");
};
