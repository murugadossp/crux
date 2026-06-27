# Development Plan: PriorityFocus App

PriorityFocus is a mobile application built with React Native and Expo. It combines the **Eisenhower 2x2 Matrix** for task prioritization, a **Pomodoro Focus Timer** with background alerts (featuring a "Fake Call" distraction shield), and **two-way Google Calendar integration** using local-first storage.

---

## 🎨 Visual Design: Modern Dark Theme with Neon Accents
*   **Background:** Deep Obsidian Black (`#0B0C10`)
*   **Cards/Containers:** Dark Charcoal (`#1F2833`)
*   **Text/Primary:** Ice Blue / Off-white (`#C5C6C7`)
*   **Accent Color (Timer / Interactive):** **Neon Purple/Violet (`#BD93F9`)** (Selected to avoid visual muddying with Q2's Emerald Green. We will utilize flat vibrant fills for layout items to guarantee performance on lower-end Android devices).
*   **Quadrant Neon Accents:**
    1.  **Q1 (Urgent & Important):** Neon Crimson/Red (`#FF4C60`)
    2.  **Q2 (Not Urgent & Important):** Neon Emerald/Green (`#00E676`)
    3.  **Q3 (Urgent & Not Important):** Neon Amber/Orange (`#FFB300`)
    4.  **Q4 (Not Urgent & Not Important):** Muted Slate Blue (`#78909C`)

---

## 🏗️ Technical Architecture & Key Risks
*   **Frontend Framework:** React Native + Expo (TypeScript)
*   **Navigation:** Expo Router or `@react-navigation/native`
*   **Local Database:** `expo-sqlite` (Offline-first repository layer)
*   **Authentication & Secure Storage:** `expo-auth-session` (for Google OAuth) and `expo-secure-store` (for access/refresh tokens)
*   **Background Alerts & Audio:** `expo-notifications` (for background alerts), `expo-av` (for playing the ringtone sound)
*   **Haptics:** `expo-haptics` (for tactile ticks and alarm vibes)
*   **Icons:** `lucide-react-native`

### ⚠️ Technical Risk Spikes (Phase 1 Validation)
1.  **Background Timer & Permission Request Flow:** Request permission for system notifications early. Validate that `expo-notifications` fires a local notification at the correct timestamp even if the app is put in the background, the screen is locked, or the OS terminates the app process.
2.  **Google OAuth Redirects & Failure Recovery:** Deep linking callback configurations (`exp://` locally and custom schemes like `priorityfocus://` in production) must be validated early to ensure auth tokens route correctly. *Crucially, we must explicitly test the failure paths (e.g., user cancels login, closes the OAuth tab midway, or denies permissions) to prevent the app from getting stuck in an infinite loading state.*

---

## 🗄️ SQLite Database Schema (Updated)

### `tasks` Table
```sql
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    quadrant INTEGER NOT NULL CHECK(quadrant BETWEEN 1 AND 4), -- Restricted to 1, 2, 3, or 4
    completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0, 1)), -- Boolean constraint
    due_date TEXT, -- ISO 8601 Date String with timezone offset (e.g. YYYY-MM-DDTHH:MM:SSZ)
    google_event_id TEXT, -- ID of matched Google Calendar event if synced
    sync_status TEXT NOT NULL DEFAULT 'pending' CHECK(sync_status IN ('synced', 'pending', 'failed')), -- Defaults to pending for local tasks
    deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0, 1)), -- Soft-delete flag (tombstone for sync propagation)
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### `settings` Table
```sql
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL, -- Includes Pomodoro settings (focus_duration, break_duration, etc.)
    value TEXT NOT NULL
);
```

### SQLite Triggers
To ensure `updated_at` is auto-bumped on every update (preventing app-code write drift) while guarding against trigger recursion:
```sql
CREATE TRIGGER IF NOT EXISTS bump_tasks_updated_at 
AFTER UPDATE ON tasks
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at -- Recursion guard if PRAGMA recursive_triggers = ON
BEGIN
    UPDATE tasks 
    SET updated_at = datetime('now') 
    WHERE id = OLD.id;
END;
```

---

## 🔄 Two-Way Google Calendar Sync & Conflict Resolution
*   **Sync Precedence:** **Most Recent Update Wins** (`updated_at` timestamp comparison).
    *   *Known Limitation:* This rule assumes accurate clock synchronization on the mobile device. Inaccurate device clocks (common on simulators or devices with manual time overrides) may result in incorrect sync precedence.
*   **Delete Conflicts & Tombstoning:** **Delete Always Wins.** 
    *   To sync deletions without resurrecting items, the local app uses a **soft-delete (tombstone) flag** (`deleted = 1`).
    *   When a local task is deleted, the app sets `deleted = 1` and `sync_status = 'pending'`. During the sync cycle, the app pushes the deletion to the Google Calendar API, and then permanently hard-deletes the task from the local database.
    *   If a synced Google Calendar event is deleted on the server, the task is immediately deleted locally.
    *   **Read-Path Filtering:** Because task deletion is deferred until sync execution, all UI read queries (matrix view, quadrant counts, calendar selection dashboard) must filter rows with `WHERE deleted = 0`. This prevents soft-deleted tasks from lingering on-screen.
*   **Timezones:** All dates in `due_date` are stored in ISO 8601 format containing the timezone offset (e.g. `2026-06-27T08:00:00+05:30`). Before sending to Google Calendar, dates are normalized to UTC.
*   **Conflict Scenario:** If a task due date changes locally and its matched Google Calendar event changes remotely before the next sync, the app will compare the local `updated_at` column against Google's `updated` API metadata. The one with the newer timestamp overrides the other.
*   **State Tracking:** A `sync_status` of `pending` flag is marked whenever a task is created or updated locally. Once successfully synced via the API, the status updates to `synced`.

---

## 📋 Implementation Phases

### Phase 1: Project Setup & Risk Spikes (De-risking Early)
1.  Initialize Expo App with TypeScript template.
2.  Install core dependencies (`expo-sqlite`, `expo-notifications`, `expo-av`, `expo-haptics`, `expo-secure-store`, `lucide-react-native`).
3.  **Spike 1: Background Timer & Notification Permission Validation.** Trigger the notification permission prompt. Build a barebones screen to schedule a 10-second timer, put the app in the background, lock the device, and verify if the OS-level notification fires accurately.
4.  **Spike 2: Google OAuth & Cancel Flow Validation.** Configure Google Developer Console credentials, setup deep linking redirect schemes, and verify a successful login flow returning a token. Explicitly validate rejection/cancellation paths.

### Phase 2: Core Task Management & Swipable Matrix
1.  Initialize SQLite Database Service, run table migrations, and register the `bump_tasks_updated_at` trigger.
2.  Implement Task CRUD operations. Ensure new tasks default to `sync_status = 'pending'`, and any local updates set `sync_status = 'pending'` (the trigger will auto-update `updated_at`). Soft-deletions set `deleted = 1` and `sync_status = 'pending'`.
3.  Design the Swipeable Quadrant Pager UI:
    *   Horizontal swiping between Q1, Q2, Q3, Q4.
    *   Distinct neon colors matching the quadrant importance.
    *   Clean check/uncheck animations, swipe-to-delete (which triggers soft-delete), and Quick Add.
    *   **Query Constraint:** Ensure all UI data reads execute with a `WHERE deleted = 0` filter.

### Phase 3: Pomodoro Focus Timer & "Fake Call" Distraction Shield
1.  Implement Pomodoro state machine (Focus -> Short Break -> Long Break).
2.  Implement radial/circular progress bar with Neon Purple style.
3.  Design the **"Fake Call" Full-Screen Modal**:
    *   Incoming call screen with custom "Distraction Buster" contact name.
    *   Simulated phone vibrating pattern (`expo-haptics`).
    *   Looping ringtone using `expo-av`.
    *   **Cleanup & Stop Handlers:** Explicitly stop and unload the ringtone, and stop the haptic engines when the user clicks "Decline", "Answer", or if the app backgrounds unexpectedly during a call state.
4.  Integrate the background alert triggers validated in the Phase 1 Spike.

### Phase 4: Google Calendar OAuth & Two-Way Sync
1.  Integrate the Google OAuth flow validated in the Phase 1 Spike.
2.  Implement sync logic:
    *   **Pull:** Fetch upcoming Google Calendar events and list them so the user can classify them into quadrants.
    *   **Push:** Automatically create/update events in a designated "PriorityFocus" calendar for tasks with due dates. Push soft-deleted tasks to delete their corresponding calendar events, then hard-delete them locally.
    *   Handle conflict resolution and deletions according to the sync rules.

### Phase 5: UI/UX Polishing & Real-Device Testing
1.  Apply haptic responses to task completion and timer ticks.
2.  Refine glowing styling on buttons, text fields, and matrix headers. Use flat vibrant highlights to prevent performance drops on lower-end devices.
3.  **Real-Device Testing Protocol:**
    *   *Foreground State:* Verify UI animations and haptic transitions.
    *   *Background State:* Validate timer transition to notifications while in background.
    *   *Screen Locked State:* Verify that notifications/audio alerts successfully wake/alert the device.
    *   *App Terminated (Killed) State:* Test if OS-scheduled notifications still trigger after the app is swiped closed.
