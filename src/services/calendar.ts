import * as SecureStore from 'expo-secure-store';
import { getActiveTasks, getPendingSyncTasks, updateTask, hardDeleteTask } from './database';

export interface CalendarEvent {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
}

// Environment variables
const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

// Mock Google Calendar events for local testing and offline classification fallback
const MOCK_EVENTS: CalendarEvent[] = [
  {
    id: 'evt_1',
    title: 'QBR Board Meeting Presentation',
    start_time: new Date(Date.now() + 3600000).toISOString(), // in 1 hour
    end_time: new Date(Date.now() + 7200000).toISOString(),
    duration_minutes: 60,
  },
  {
    id: 'evt_2',
    title: 'Review PR comments & merge',
    start_time: new Date(Date.now() + 10800000).toISOString(), // in 3 hours
    end_time: new Date(Date.now() + 12600000).toISOString(),
    duration_minutes: 30,
  },
  {
    id: 'evt_3',
    title: 'Weekly Sync with Product Team',
    start_time: new Date(Date.now() + 86400000).toISOString(), // tomorrow
    end_time: new Date(Date.now() + 90000000).toISOString(),
    duration_minutes: 60,
  },
  {
    id: 'evt_4',
    title: 'Renew gym membership',
    start_time: new Date(Date.now() + 95000000).toISOString(),
    end_time: new Date(Date.now() + 96800000).toISOString(),
    duration_minutes: 30,
  }
];

/**
 * Perform a token refresh using the stored Google refresh token.
 */
export async function refreshAccessToken(): Promise<string | null> {
  try {
    const refreshToken = await SecureStore.getItemAsync('crux.googleRefreshToken');
    if (!refreshToken) {
      console.log('[Google Auth] No refresh token found.');
      return null;
    }

    console.log('[Google Auth] Refreshing access token...');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }).toString(),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log('[Google Auth] Token refresh request failed:', errorText);
      return null;
    }

    const data = await response.json();
    const newAccessToken = data.access_token;
    if (newAccessToken) {
      await SecureStore.setItemAsync('crux.googleAccessToken', newAccessToken);
      if (data.refresh_token) {
        await SecureStore.setItemAsync('crux.googleRefreshToken', data.refresh_token);
      }
      console.log('[Google Auth] Token refresh successful.');
      return newAccessToken;
    }
  } catch (e) {
    console.log('[Google Auth] Error during token refresh:', e);
  }
  return null;
}

/**
 * Fetch helper that attaches the access token and automatically refreshes it on 401.
 */
async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  let token = await SecureStore.getItemAsync('crux.googleAccessToken');
  if (!token) {
    throw new Error('Unauthenticated');
  }

  const headers = {
    ...options.headers,
    'Authorization': `Bearer ${token}`,
  };

  let response = await fetch(url, { ...options, headers });

  if (response.status === 401) {
    console.log('[Google API] Access token expired, attempting refresh...');
    const newToken = await refreshAccessToken();
    if (newToken) {
      const newHeaders = {
        ...options.headers,
        'Authorization': `Bearer ${newToken}`,
      };
      response = await fetch(url, { ...options, headers: newHeaders });
    } else {
      throw new Error('SessionExpired');
    }
  }

  return response;
}

/**
 * Check if the dedicated "Crux" calendar exists, and create it if not.
 */
async function getOrCreateCruxCalendar(): Promise<string> {
  let calId = await SecureStore.getItemAsync('crux.googleCalendarId');
  if (calId) {
    return calId;
  }

  console.log('[Google Calendar] Querying calendar list...');
  const listResponse = await fetchWithAuth('https://www.googleapis.com/calendar/v3/users/me/calendarList');
  if (!listResponse.ok) {
    throw new Error('Failed to fetch calendar list');
  }

  const listData = await listResponse.json();
  const existingCal = listData.items?.find((item: any) => item.summary === 'Crux');
  if (existingCal) {
    await SecureStore.setItemAsync('crux.googleCalendarId', existingCal.id);
    return existingCal.id;
  }

  console.log('[Google Calendar] Crux calendar not found. Creating a new one...');
  const createResponse = await fetchWithAuth('https://www.googleapis.com/calendar/v3/calendars', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: 'Crux',
      description: 'Designated calendar for tasks categorized in Crux app.',
    }),
  });

  if (!createResponse.ok) {
    const errorText = await createResponse.text();
    console.log('[Google Calendar] Failed to create Crux calendar:', errorText);
    throw new Error('Failed to create Crux calendar');
  }

  const createdCal = await createResponse.json();
  await SecureStore.setItemAsync('crux.googleCalendarId', createdCal.id);
  console.log('[Google Calendar] Created new calendar with ID:', createdCal.id);
  return createdCal.id;
}

/**
 * Fetch calendar events. Returns mock events if not authenticated or offline.
 */
export const fetchCalendarEvents = async (isAuthenticated: boolean): Promise<CalendarEvent[]> => {
  if (!isAuthenticated) return [];

  const token = await SecureStore.getItemAsync('crux.googleAccessToken');
  if (!token || !CLIENT_ID) {
    console.log('[Google Calendar] Local testing mode: returning mock events.');
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([...MOCK_EVENTS]);
      }, 800);
    });
  }

  try {
    const timeMin = new Date().toISOString();
    const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&singleEvents=true&orderBy=startTime&maxResults=20`;
    console.log('[Google Calendar] Fetching primary calendar events...');
    const response = await fetchWithAuth(url);

    if (!response.ok) {
      console.log('[Google Calendar] Failed to fetch events:', await response.text());
      return [];
    }

    const data = await response.json();
    const googleEvents = data.items || [];

    // Filter out already classified tasks
    const activeTasks = getActiveTasks();
    const classifiedIds = new Set(
      activeTasks
        .map(t => t.calendar_event_id)
        .filter((id): id is string => id !== null && id !== undefined)
    );

    const unclassifiedEvents: CalendarEvent[] = googleEvents
      .filter((evt: any) => evt.id && !classifiedIds.has(evt.id))
      .map((evt: any) => {
        const start = evt.start?.dateTime || evt.start?.date || '';
        const end = evt.end?.dateTime || evt.end?.date || '';
        
        let duration = 30;
        if (start && end) {
          const diffMs = new Date(end).getTime() - new Date(start).getTime();
          duration = Math.round(diffMs / 60000);
        }

        return {
          id: evt.id,
          title: evt.summary || '(No Title)',
          start_time: start,
          end_time: end,
          duration_minutes: duration,
        };
      });

    return unclassifiedEvents;
  } catch (e) {
    console.log('[Google Calendar] Error fetching events, falling back to mock events:', e);
    return [...MOCK_EVENTS];
  }
};

/**
 * Synchronize local database task modifications with Google Calendar (Crux calendar).
 * Push changes and calculate the daily stats (sorted today vs pushed items).
 */
export const syncLocalTasksToGoogle = async (): Promise<{ sortedCount: number; pushedCount: number }> => {
  try {
    const token = await SecureStore.getItemAsync('crux.googleAccessToken');
    if (!token || !CLIENT_ID) {
      console.log('[Google Calendar] Local testing mode: returning dummy stats.');
      const activeTasks = getActiveTasks();
      const todayStr = new Date().toISOString().split('T')[0];
      const sortedTodayCount = activeTasks.filter(t => t.updated_at.startsWith(todayStr) || t.created_at.startsWith(todayStr)).length;
      return { sortedCount: sortedTodayCount + 2, pushedCount: activeTasks.length };
    }

    const cruxCalendarId = await getOrCreateCruxCalendar();
    const pendingTasks = getPendingSyncTasks();

    console.log(`[Google Calendar] Starting sync cycle: processing ${pendingTasks.length} changes...`);

    for (const task of pendingTasks) {
      try {
        if (task.sync_status === 'deleted' || task.deleted === 1) {
          // Deletion sync
          if (task.calendar_event_id) {
            console.log(`[Google Calendar] Deleting event ${task.calendar_event_id} from Crux calendar...`);
            const delRes = await fetchWithAuth(
              `https://www.googleapis.com/calendar/v3/calendars/${cruxCalendarId}/events/${task.calendar_event_id}`,
              { method: 'DELETE' }
            );
            if (!delRes.ok && delRes.status !== 404) {
              console.log(`[Google Calendar] Failed to delete event ${task.calendar_event_id}:`, await delRes.text());
            }
          }
          hardDeleteTask(task.id);
        } else if (task.sync_status === 'local') {
          // Push new task
          if (task.due_date) {
            const startDate = new Date(task.due_date);
            const endDate = new Date(startDate.getTime() + task.duration_seconds * 1000);

            console.log(`[Google Calendar] Creating event for task "${task.title}"...`);
            const createRes = await fetchWithAuth(
              `https://www.googleapis.com/calendar/v3/calendars/${cruxCalendarId}/events`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  summary: task.title,
                  description: task.notes || `Quadrant: Q${task.quadrant}. Classified via Crux app.`,
                  start: { dateTime: startDate.toISOString() },
                  end: { dateTime: endDate.toISOString() },
                }),
              }
            );

            if (createRes.ok) {
              const createdEvent = await createRes.json();
              updateTask({
                id: task.id,
                calendar_event_id: createdEvent.id,
                sync_status: 'synced',
              });
            } else {
              console.log(`[Google Calendar] Failed to create event for task "${task.title}":`, await createRes.text());
            }
          } else {
            // No due date, just mark as synced locally
            updateTask({
              id: task.id,
              sync_status: 'synced',
            });
          }
        } else if (task.sync_status === 'modified') {
          // Update existing task
          if (task.calendar_event_id && task.due_date) {
            const startDate = new Date(task.due_date);
            const endDate = new Date(startDate.getTime() + task.duration_seconds * 1000);

            console.log(`[Google Calendar] Updating event ${task.calendar_event_id} ("${task.title}")...`);
            const updateRes = await fetchWithAuth(
              `https://www.googleapis.com/calendar/v3/calendars/${cruxCalendarId}/events/${task.calendar_event_id}`,
              {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  summary: task.title,
                  description: task.notes || `Quadrant: Q${task.quadrant}. Updated via Crux app.`,
                  start: { dateTime: startDate.toISOString() },
                  end: { dateTime: endDate.toISOString() },
                }),
              }
            );

            if (updateRes.ok) {
              updateTask({
                id: task.id,
                sync_status: 'synced',
              });
            } else if (updateRes.status === 404) {
              // Remote event was deleted on Google Calendar. Re-create it.
              console.log(`[Google Calendar] Event ${task.calendar_event_id} not found. Re-creating...`);
              const recreateRes = await fetchWithAuth(
                `https://www.googleapis.com/calendar/v3/calendars/${cruxCalendarId}/events`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    summary: task.title,
                    description: task.notes || `Quadrant: Q${task.quadrant}. Classified via Crux app.`,
                    start: { dateTime: startDate.toISOString() },
                    end: { dateTime: endDate.toISOString() },
                  }),
                }
              );
              if (recreateRes.ok) {
                const createdEvent = await recreateRes.json();
                updateTask({
                  id: task.id,
                  calendar_event_id: createdEvent.id,
                  sync_status: 'synced',
                });
              }
            } else {
              console.log(`[Google Calendar] Failed to update event ${task.calendar_event_id}:`, await updateRes.text());
            }
          } else if (task.due_date) {
            // Task now has a due date. Push to calendar.
            const startDate = new Date(task.due_date);
            const endDate = new Date(startDate.getTime() + task.duration_seconds * 1000);

            console.log(`[Google Calendar] Creating event for updated task "${task.title}"...`);
            const createRes = await fetchWithAuth(
              `https://www.googleapis.com/calendar/v3/calendars/${cruxCalendarId}/events`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  summary: task.title,
                  description: task.notes || `Quadrant: Q${task.quadrant}. Classified via Crux app.`,
                  start: { dateTime: startDate.toISOString() },
                  end: { dateTime: endDate.toISOString() },
                }),
              }
            );

            if (createRes.ok) {
              const createdEvent = await createRes.json();
              updateTask({
                id: task.id,
                calendar_event_id: createdEvent.id,
                sync_status: 'synced',
              });
            }
          } else {
            // No due date, just mark as synced
            updateTask({
              id: task.id,
              sync_status: 'synced',
            });
          }
        }
      } catch (err) {
        console.log(`[Google Calendar] Error processing task ${task.id}:`, err);
      }
    }

    // Compute stats for the user
    const activeTasks = getActiveTasks();
    const todayStr = new Date().toISOString().split('T')[0];
    const sortedTodayCount = activeTasks.filter(t => t.updated_at.startsWith(todayStr) || t.created_at.startsWith(todayStr)).length;
    const pushedCount = activeTasks.filter(t => t.calendar_event_id !== null && t.sync_status === 'synced').length;

    console.log(`[Google Calendar] Sync complete. Today Sorted: ${sortedTodayCount}, Total Synced: ${pushedCount}`);
    return {
      sortedCount: sortedTodayCount,
      pushedCount: pushedCount
    };
  } catch (e) {
    console.log('[Google Calendar] Sync failed:', e);
    return { sortedCount: 0, pushedCount: 0 };
  }
};
