import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ScrollView, ActivityIndicator, Platform } from 'react-native';
import { fetchCalendarEvents, CalendarEvent, syncLocalTasksToGoogle } from '../services/calendar';
import { createTask, getActiveTasks, Task } from '../services/database';
import { Check, CheckCircle, RefreshCw, Sparkles, ArrowRight, CornerRightDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';

export default function CalendarScreen() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [pushedTasks, setPushedTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [sortedCount, setSortedCount] = useState<number>(0);
  const [pushedCount, setPushedCount] = useState<number>(0);
  const [userEmail, setUserEmail] = useState<string>('you@gmail.com');
  const [lastSynced, setLastSynced] = useState<string>('Synced just now');

  // Load email and calendar sync stats on mount
  useEffect(() => {
    const initData = async () => {
      const email = await SecureStore.getItemAsync('crux.userEmail');
      if (email) {
        setUserEmail(email);
      }
      loadEvents();
    };
    initData();
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    try {
      // 1. Push local additions/modifications/deletions to Google and update stats
      const stats = await syncLocalTasksToGoogle();
      setSortedCount(stats.sortedCount);
      setPushedCount(stats.pushedCount);

      // 2. Fetch unclassified primary events from Google Calendar
      const hasToken = await SecureStore.getItemAsync('crux.googleAccessToken');
      const data = await fetchCalendarEvents(!!hasToken);
      setEvents(data);

      // 3. Load current pushed tasks list
      const active = getActiveTasks();
      const pushed = active.filter(t => t.calendar_event_id !== null);
      setPushedTasks(pushed);

      // 4. Update sync timestamp
      const now = new Date();
      setLastSynced(`Synced at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    } catch (e) {
      console.log('Error loading/syncing calendar tab:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleClassify = async (event: CalendarEvent, quadrant: number) => {
    // 1. Create a task in local SQLite database
    createTask({
      id: event.id,
      title: event.title,
      notes: `Calendar Event: ${new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      quadrant: quadrant,
      completed: 0,
      duration_seconds: event.duration_minutes * 60,
      calendar_event_id: event.id
    });

    // 2. Remove from unclassified events state
    setEvents((prev) => prev.filter((e) => e.id !== event.id));
    setSortedCount((c) => c + 1);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // 3. Trigger background sync to create corresponding event in Crux calendar
    try {
      const stats = await syncLocalTasksToGoogle();
      setSortedCount(stats.sortedCount);
      setPushedCount(stats.pushedCount);
      
      const active = getActiveTasks();
      setPushedTasks(active.filter(t => t.calendar_event_id !== null));
    } catch (err) {
      console.log('Sync error after classification:', err);
    }
  };

  const handleRefresh = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    loadEvents();
  };

  const getQuadrantColor = (quad: number) => {
    switch (quad) {
      case 1: return '#FF4C60';
      case 2: return '#00E676';
      case 3: return '#FFB300';
      case 4: return '#78909C';
      default: return '#BD93F9';
    }
  };

  const formatDueDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      const today = new Date();
      const isToday = d.toDateString() === today.toDateString();
      
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      if (isToday) {
        return `Today ${timeStr}`;
      }
      const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
      return `${dateStr} ${timeStr}`;
    } catch (e) {
      return 'Upcoming';
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Header with Connection Card */}
      <View style={styles.header}>
        <Text style={styles.title}>Calendar Sync</Text>
        
        <View style={styles.connectionCard}>
          <View style={styles.googleGlyph}>
            <Text style={styles.googleGlyphText}>G</Text>
          </View>
          <View style={styles.connectionDetails}>
            <Text style={styles.emailText} numberOfLines={1}>{userEmail}</Text>
            <View style={styles.statusRow}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>{lastSynced}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={handleRefresh} disabled={loading} style={styles.syncIconBtn} hitSlop={10}>
            {loading ? (
              <ActivityIndicator size="small" color="#BD93F9" />
            ) : (
              <RefreshCw size={16} color="#BD93F9" />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {events.length === 0 ? (
        /* Render Inbox Zero (Screen 08) */
        <View style={styles.inboxZeroContainer}>
          <View style={styles.checkmarkOuter}>
            <View style={styles.checkmarkInner}>
              <CheckCircle size={44} color="#00E676" style={styles.checkmarkGlow} />
            </View>
          </View>

          <Text style={styles.inboxZeroTitle}>All caught up</Text>
          <Text style={styles.inboxZeroSubtitle}>
            Every calendar event is sorted into your matrix. Nothing left to classify.
          </Text>

          {/* Counter badges */}
          <View style={styles.badgeRow}>
            <View style={styles.sortedBadge}>
              <Text style={styles.badgeTextSorted}>{sortedCount} SORTED TODAY</Text>
            </View>
            <View style={styles.pushedBadge}>
              <Text style={styles.badgeTextPushed}>{pushedCount} PUSHED</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.refreshBtn} onPress={handleRefresh} activeOpacity={0.8}>
            <RefreshCw size={14} color="#BD93F9" />
            <Text style={styles.refreshBtnText}>Refresh from Google</Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* Render Queue list (Screen 06) */
        <View style={{ flex: 1 }}>
          <View style={styles.subHeader}>
            <Text style={styles.unclassifiedLabel}>UNCLASSIFIED · {events.length}</Text>
            <Text style={styles.sortGuideText}>Tap a color to sort →</Text>
          </View>

          <ScrollView contentContainerStyle={styles.cardList} showsVerticalScrollIndicator={false}>
            {events.map((event) => (
              <View key={event.id} style={styles.eventCard}>
                <View style={styles.splitRow}>
                  {/* Time column on the left */}
                  <View style={styles.timeColumn}>
                    <Text style={styles.startTimeText}>
                      {new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                    </Text>
                    {event.end_time ? (
                      <Text style={styles.endTimeText}>
                        {new Date(event.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                      </Text>
                    ) : null}
                  </View>
                  
                  {/* Separator line */}
                  <View style={styles.divider} />
                  
                  {/* Title & info on the right */}
                  <View style={styles.infoColumn}>
                    <Text style={styles.eventTitle} numberOfLines={1}>{event.title}</Text>
                    <Text style={styles.eventDetails}>
                      {new Date(event.start_time).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                    </Text>
                  </View>
                </View>

                {/* Flat classification buttons row */}
                <View style={styles.classificationRow}>
                  <TouchableOpacity
                    style={[styles.quadrantBtn, styles.q1Btn]}
                    onPress={() => handleClassify(event, 1)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.colorDot, { backgroundColor: '#FF4C60' }]} />
                    <Text style={[styles.quadrantText, { color: '#FF4C60' }]}>Q1</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.quadrantBtn, styles.q2Btn]}
                    onPress={() => handleClassify(event, 2)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.colorDot, { backgroundColor: '#00E676' }]} />
                    <Text style={[styles.quadrantText, { color: '#00E676' }]}>Q2</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.quadrantBtn, styles.q3Btn]}
                    onPress={() => handleClassify(event, 3)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.colorDot, { backgroundColor: '#FFB300' }]} />
                    <Text style={[styles.quadrantText, { color: '#FFB300' }]}>Q3</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.quadrantBtn, styles.q4Btn]}
                    onPress={() => handleClassify(event, 4)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.colorDot, { backgroundColor: '#78909C' }]} />
                    <Text style={[styles.quadrantText, { color: '#9aa3ad' }]}>Q4</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {/* Sync Pushed to Calendar list */}
            {pushedTasks.length > 0 && (
              <View style={styles.pushedSection}>
                <Text style={styles.pushedSectionTitle}>PUSHED TO CALENDAR</Text>
                {pushedTasks.map((task) => (
                  <View 
                    key={task.id} 
                    style={[
                      styles.pushedCard, 
                      { borderLeftColor: getQuadrantColor(task.quadrant) }
                    ]}
                  >
                    <View style={styles.pushedCheck}>
                      <Check size={11} color="#0B0C10" strokeWidth={4} />
                    </View>
                    <View style={styles.pushedDetails}>
                      <Text style={styles.pushedTitle} numberOfLines={1}>{task.title}</Text>
                      <Text style={styles.pushedSubtitle}>
                        {task.due_date ? `${formatDueDate(task.due_date)} → ` : ''}"Crux" cal
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0C10',
    paddingTop: Platform.OS === 'android' ? 16 : 8,
  },
  header: {
    paddingHorizontal: 22,
    marginBottom: 10,
  },
  title: {
    color: '#fff',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  connectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1F2833',
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.02)',
  },
  googleGlyph: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleGlyphText: {
    color: '#4285F4',
    fontSize: 16,
    fontWeight: '800',
  },
  connectionDetails: {
    flex: 1,
  },
  emailText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00E676',
    shadowColor: '#00E676',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 3,
    elevation: 3,
  },
  statusText: {
    color: '#8b939d',
    fontSize: 10.5,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  syncIconBtn: {
    padding: 6,
  },
  subHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 10,
  },
  unclassifiedLabel: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: '#BD93F9',
    fontSize: 11,
    letterSpacing: 1.4,
    fontWeight: '700',
  },
  sortGuideText: {
    color: '#5a626d',
    fontSize: 11,
  },
  cardList: {
    paddingHorizontal: 22,
    paddingBottom: 40,
  },
  eventCard: {
    backgroundColor: '#1F2833',
    borderRadius: 15,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.03)',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  timeColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
  },
  startTimeText: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  endTimeText: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: '#5a626d',
    fontSize: 10,
    marginTop: 2,
  },
  divider: {
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  infoColumn: {
    flex: 1,
    justifyContent: 'center',
  },
  eventTitle: {
    color: '#fff',
    fontSize: 14.5,
    fontWeight: '700',
  },
  eventDetails: {
    color: '#8b939d',
    fontSize: 11,
    marginTop: 3,
  },
  classificationRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 13,
  },
  quadrantBtn: {
    flex: 1,
    height: 34,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
  },
  q1Btn: {
    backgroundColor: 'rgba(255, 76, 96, 0.12)',
    borderColor: 'rgba(255, 76, 96, 0.4)',
  },
  q2Btn: {
    backgroundColor: 'rgba(0, 230, 118, 0.12)',
    borderColor: 'rgba(0, 230, 118, 0.4)',
  },
  q3Btn: {
    backgroundColor: 'rgba(255, 179, 0, 0.12)',
    borderColor: 'rgba(255, 179, 0, 0.4)',
  },
  q4Btn: {
    backgroundColor: 'rgba(120, 144, 156, 0.12)',
    borderColor: 'rgba(120, 144, 156, 0.4)',
  },
  colorDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  quadrantText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pushedSection: {
    marginTop: 4,
  },
  pushedSectionTitle: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: '#5a626d',
    fontSize: 11,
    letterSpacing: 1.4,
    fontWeight: '700',
    marginBottom: 10,
  },
  pushedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161b22',
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderLeftWidth: 3,
    marginBottom: 10,
  },
  pushedCheck: {
    width: 18,
    height: 18,
    borderRadius: 6,
    backgroundColor: '#00E676',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  pushedDetails: {
    flex: 1,
  },
  pushedTitle: {
    color: '#fff',
    fontSize: 13.5,
    fontWeight: '600',
  },
  pushedSubtitle: {
    color: '#8b939d',
    fontSize: 10.5,
    marginTop: 2,
  },

  // Inbox Zero styles
  inboxZeroContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  checkmarkOuter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: 'rgba(0, 230, 118, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 26,
  },
  checkmarkInner: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(0, 230, 118, 0.1)',
    borderWidth: 1.5,
    borderColor: 'rgba(0, 230, 118, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmarkGlow: {
    shadowColor: '#00E676',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
  },
  inboxZeroTitle: {
    color: '#fff',
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  inboxZeroSubtitle: {
    color: '#8b939d',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 20,
    marginBottom: 28,
  },
  sortedBadge: {
    backgroundColor: 'rgba(0, 230, 118, 0.1)',
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 8,
  },
  badgeTextSorted: {
    color: '#00E676',
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  pushedBadge: {
    backgroundColor: 'rgba(189, 147, 249, 0.1)',
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 8,
  },
  badgeTextPushed: {
    color: '#BD93F9',
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 24,
  },
  refreshBtnText: {
    color: '#C5C6C7',
    fontSize: 14,
    fontWeight: '600',
  },
});
