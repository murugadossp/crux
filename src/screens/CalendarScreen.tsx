import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ScrollView, ActivityIndicator, Platform } from 'react-native';
import { fetchCalendarEvents, CalendarEvent } from '../services/calendar';
import { createTask } from '../services/database';
import { CheckCircle, RefreshCw, Sparkles, ArrowRight, CornerRightDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

export default function CalendarScreen() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [sortedCount, setSortedCount] = useState<number>(7); // start with 7 mock sorted
  const [pushedCount, setPushedCount] = useState<number>(3); // start with 3 mock pushed

  // Load events
  useEffect(() => {
    loadEvents();
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const data = await fetchCalendarEvents(true); // pass true for testing unclassified list
      setEvents(data);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  const handleClassify = (event: CalendarEvent, quadrant: number) => {
    // 1. Create a task in local SQLite database representing this classified calendar event
    createTask({
      id: event.id,
      title: event.title,
      notes: `Calendar Event: ${new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      quadrant: quadrant,
      completed: 0,
      duration_seconds: event.duration_minutes * 60, // set default task duration to the event duration
      calendar_event_id: event.id
    });

    // 2. Remove the card from queue
    setEvents((prev) => prev.filter((e) => e.id !== event.id));
    setSortedCount((c) => c + 1);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handlePush = (eventId: string) => {
    // Push event: delay classification
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
    setPushedCount((c) => c + 1);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleRefresh = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    loadEvents();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#BD93F9" />
        <Text style={styles.loadingText}>Fetching events from Google Calendar...</Text>
      </View>
    );
  }

  // Render Inbox Zero (Screen 08)
  if (events.length === 0) {
    return (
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
          <RefreshCw size={16} color="#BD93F9" />
          <Text style={styles.refreshBtnText}>Refresh from Google</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Calendar Sync</Text>
        <Text style={styles.subtitle}>Classify incoming events into matrix</Text>
      </View>

      <ScrollView contentContainerStyle={styles.cardList} showsVerticalScrollIndicator={false}>
        {events.map((event) => (
          <View key={event.id} style={styles.eventCard}>
            <View style={styles.eventInfo}>
              <Text style={styles.eventTitle}>{event.title}</Text>
              <Text style={styles.eventTime}>
                {new Date(event.start_time).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} at{' '}
                {new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({event.duration_minutes} mins)
              </Text>
            </View>

            {/* Classification matrix buttons */}
            <View style={styles.classificationGrid}>
              <TouchableOpacity
                style={[styles.quadrantBtn, { borderColor: '#FF4C60' }]}
                onPress={() => handleClassify(event, 1)}
                activeOpacity={0.7}
              >
                <Text style={[styles.quadrantBtnText, { color: '#FF4C60' }]}>Q1: Do Now</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quadrantBtn, { borderColor: '#00E676' }]}
                onPress={() => handleClassify(event, 2)}
                activeOpacity={0.7}
              >
                <Text style={[styles.quadrantBtnText, { color: '#00E676' }]}>Q2: Plan</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quadrantBtn, { borderColor: '#BD93F9' }]}
                onPress={() => handleClassify(event, 3)}
                activeOpacity={0.7}
              >
                <Text style={[styles.quadrantBtnText, { color: '#BD93F9' }]}>Q3: Delegate</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quadrantBtn, { borderColor: '#8b939d' }]}
                onPress={() => handleClassify(event, 4)}
                activeOpacity={0.7}
              >
                <Text style={[styles.quadrantBtnText, { color: '#8b939d' }]}>Q4: Eliminate</Text>
              </TouchableOpacity>
            </View>

            {/* Push / Delay Action */}
            <TouchableOpacity 
              style={styles.pushBtn} 
              onPress={() => handlePush(event.id)}
              activeOpacity={0.7}
            >
              <CornerRightDown size={14} color="#8b939d" />
              <Text style={styles.pushBtnText}>Push / Delay event</Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0C10',
    paddingTop: 16,
  },
  header: {
    paddingHorizontal: 22,
    marginBottom: 16,
  },
  title: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#8b939d',
    fontSize: 12.5,
    marginTop: 3,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0B0C10',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  loadingText: {
    color: '#8b939d',
    fontSize: 13,
    marginTop: 14,
    textAlign: 'center',
    lineHeight: 1.5,
  },
  cardList: {
    paddingHorizontal: 22,
    paddingBottom: 40,
  },
  eventCard: {
    backgroundColor: '#1F2833',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.03)',
  },
  eventInfo: {
    marginBottom: 14,
  },
  eventTitle: {
    color: '#fff',
    fontSize: 15.5,
    fontWeight: '700',
  },
  eventTime: {
    color: '#8b939d',
    fontSize: 12,
    marginTop: 4,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  classificationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  quadrantBtn: {
    flex: 1,
    minWidth: '45%',
    borderWidth: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  quadrantBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  pushBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
    marginTop: 4,
  },
  pushBtnText: {
    color: '#8b939d',
    fontSize: 11.5,
    fontWeight: '500',
  },

  // Inbox Zero styles
  inboxZeroContainer: {
    flex: 1,
    backgroundColor: '#0B0C10',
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
    marginBottom: 24,
  },
  checkmarkInner: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(0, 230, 118, 0.1)',
    borderWidth: 1.5,
    borderColor: 'rgba(0, 230, 118, 0.35)',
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
    fontSize: 13,
    lineHeight: 1.5,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 24,
    marginBottom: 28,
  },
  sortedBadge: {
    backgroundColor: 'rgba(0, 230, 118, 0.08)',
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 8,
  },
  badgeTextSorted: {
    color: '#00E676',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  pushedBadge: {
    backgroundColor: 'rgba(189, 147, 249, 0.08)',
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 8,
  },
  badgeTextPushed: {
    color: '#BD93F9',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 22,
  },
  refreshBtnText: {
    color: '#C5C6C7',
    fontSize: 13,
    fontWeight: '600',
  },
});
