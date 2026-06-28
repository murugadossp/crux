export interface CalendarEvent {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
}

// Mock Google Calendar events for local testing and classification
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
 * Fetch calendar events. Returns mock events if not authenticated.
 */
export const fetchCalendarEvents = async (isAuthenticated: boolean): Promise<CalendarEvent[]> => {
  if (!isAuthenticated) return [];
  // Return mock events for development. In Phase 4, this will integrate with Google Calendar REST API.
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve([...MOCK_EVENTS]);
    }, 800);
  });
};
