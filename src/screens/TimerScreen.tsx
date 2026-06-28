import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Dimensions, ActivityIndicator, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { Play, Pause, RotateCcw, PhoneCall, PhoneOff, Award, Coffee } from 'lucide-react-native';
import { Task } from '../services/database';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const FOCUS_TIME_DEFAULT = 1200; // 20 minutes in seconds
const BREAK_TIME_DEFAULT = 300;   // 5 minutes in seconds

interface TimerScreenProps {
  activeTask: Task | null;
  onClearActiveTask: () => void;
}

export default function TimerScreen({ activeTask, onClearActiveTask }: TimerScreenProps) {
  // Timer configurations
  const [mode, setMode] = useState<'idle' | 'focus' | 'break' | 'fakecall'>('idle');
  const [timeLeft, setTimeLeft] = useState<number>(FOCUS_TIME_DEFAULT);
  const [isActive, setIsActive] = useState<boolean>(false);
  
  const timerRef = useRef<any>(null);
  const vibrationIntervalRef = useRef<any>(null);

  // Initialize time when task changes
  useEffect(() => {
    if (activeTask && mode === 'idle') {
      setTimeLeft(activeTask.duration_seconds);
      setMode('focus');
      setIsActive(true);
    }
  }, [activeTask]);

  // Main countdown driver
  useEffect(() => {
    if (isActive && timeLeft > 0) {
      timerRef.current = setTimeout(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isActive) {
      handleTimerCompletion();
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isActive, timeLeft]);

  // Clean up alarm triggers on unmount
  useEffect(() => {
    return () => {
      stopFakeCallAlert();
      if (vibrationIntervalRef.current) clearInterval(vibrationIntervalRef.current);
    };
  }, []);

  const handleTimerCompletion = () => {
    setIsActive(false);
    if (mode === 'focus') {
      triggerFakeCall();
    } else if (mode === 'break') {
      // Break is over! Reset to focus mode
      triggerBreakFinishedAlert();
    }
  };

  // Fake Call routines
  const triggerFakeCall = async () => {
    setMode('fakecall');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

    // Schedule instant notification alert in case app is backgrounded
    // This will trigger the default system alert sound automatically (sound: true)
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Incoming Call: Distraction Shield 📞',
        body: 'Focus session complete. Answer to take your break!',
        sound: true,
      },
      trigger: null, // trigger immediately
    });

    // Start periodic telephone vibrations
    if (vibrationIntervalRef.current) clearInterval(vibrationIntervalRef.current);
    vibrationIntervalRef.current = setInterval(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }, 1500);
  };

  const stopFakeCallAlert = () => {
    if (vibrationIntervalRef.current) {
      clearInterval(vibrationIntervalRef.current);
      vibrationIntervalRef.current = null;
    }
  };

  const handleDeclineCall = () => {
    // Decline call: keep working (reset focus)
    stopFakeCallAlert();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    setMode('focus');
    setTimeLeft(activeTask ? activeTask.duration_seconds : FOCUS_TIME_DEFAULT);
    setIsActive(true);
  };

  const handleAnswerCall = () => {
    // Answer call: start break!
    stopFakeCallAlert();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setMode('break');
    setTimeLeft(BREAK_TIME_DEFAULT);
    setIsActive(true);
  };

  const triggerBreakFinishedAlert = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    
    // Play default notification sound via expo-notifications
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Break Over! ⚡',
        body: 'Time to start focusing again.',
        sound: true,
      },
      trigger: null,
    });

    // Reset back to focus
    setMode('idle');
    setTimeLeft(FOCUS_TIME_DEFAULT);
    onClearActiveTask();
  };

  // Basic controls
  const togglePlayPause = () => {
    setIsActive(!isActive);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleReset = () => {
    setIsActive(false);
    setTimeLeft(mode === 'break' ? BREAK_TIME_DEFAULT : (activeTask ? activeTask.duration_seconds : FOCUS_TIME_DEFAULT));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleSkip = () => {
    setIsActive(false);
    if (mode === 'focus') {
      triggerFakeCall();
    } else {
      setMode('idle');
      setTimeLeft(FOCUS_TIME_DEFAULT);
      onClearActiveTask();
    }
  };

  // Helper formats
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Render Incoming Call Screen (Screen 05)
  if (mode === 'fakecall') {
    return (
      <View style={[styles.container, styles.callScreenContainer]}>
        <View style={styles.callHeader}>
          <PhoneCall size={40} color="#BD93F9" style={styles.callIconGlow} />
          <Text style={styles.callerName}>Distraction Shield</Text>
          <Text style={styles.callStatus}>Incoming alarm...</Text>
        </View>

        {/* Color-coded helper instructions */}
        <View style={styles.helperOverlay}>
          <View style={styles.helperRow}>
            <Text style={styles.helperText}>
              <Text style={{ color: '#FF4C60', fontWeight: '700' }}>Decline</Text> keeps you working
            </Text>
          </View>
          <View style={styles.helperRow}>
            <Text style={styles.helperText}>
              <Text style={{ color: '#00E676', fontWeight: '700' }}>Answer</Text> ends focus & starts break
            </Text>
          </View>
        </View>

        <View style={styles.callActions}>
          <TouchableOpacity style={[styles.callBtn, styles.declineBtn]} onPress={handleDeclineCall} activeOpacity={0.8}>
            <PhoneOff size={28} color="#fff" />
            <Text style={styles.callBtnText}>Decline</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.callBtn, styles.answerBtn]} onPress={handleAnswerCall} activeOpacity={0.8}>
            <PhoneCall size={28} color="#fff" />
            <Text style={styles.callBtnText}>Answer</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Calculate circular progress ratio
  const totalDuration = mode === 'break' ? BREAK_TIME_DEFAULT : (activeTask ? activeTask.duration_seconds : FOCUS_TIME_DEFAULT);
  const progressRatio = totalDuration > 0 ? (timeLeft / totalDuration) : 0;
  
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        {/* Active Task Info */}
        <View style={styles.taskBanner}>
          {mode === 'break' ? (
            <View style={styles.modeBadgeBreak}>
              <Coffee size={14} color="#00E676" />
              <Text style={styles.modeBadgeTextBreak}>TAKING A BREAK</Text>
            </View>
          ) : (
            <View style={styles.modeBadgeFocus}>
              <Award size={14} color="#BD93F9" />
              <Text style={styles.modeBadgeTextFocus}>FOCUS SESSION</Text>
            </View>
          )}

          <Text style={styles.taskTitle}>
            {mode === 'break' ? 'Time to relax' : (activeTask ? activeTask.title : 'General Focus Session')}
          </Text>
          {activeTask?.notes ? (
            <Text style={styles.taskNotes}>{activeTask.notes}</Text>
          ) : null}
        </View>

        {/* Circular Timer Display */}
        <View style={styles.timerOuterCircle}>
          <View style={styles.timerInnerCircle}>
            <Text style={styles.timerText}>{formatTime(timeLeft)}</Text>
            <Text style={styles.timerSubtitle}>
              {mode === 'break' ? 'BREAK' : 'REMAINING'}
            </Text>
          </View>
        </View>

        {/* Control Actions */}
        <View style={styles.controlsRow}>
          <TouchableOpacity style={styles.iconBtn} onPress={handleReset} activeOpacity={0.7}>
            <RotateCcw size={20} color="#C5C6C7" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.playBtn, mode === 'break' ? styles.playBtnBreak : styles.playBtnFocus]} 
            onPress={togglePlayPause} 
            activeOpacity={0.8}
          >
            {isActive ? (
              <Pause size={24} color="#0B0C10" strokeWidth={3} />
            ) : (
              <Play size={24} color="#0B0C10" strokeWidth={3} style={{ marginLeft: 3 }} />
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipBtn} onPress={handleSkip} activeOpacity={0.7}>
            <Text style={styles.skipBtnText}>SKIP</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0C10',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  card: {
    backgroundColor: '#1F2833',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  taskBanner: {
    alignItems: 'center',
    marginBottom: 35,
    width: '100%',
  },
  modeBadgeFocus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(189, 147, 249, 0.12)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  modeBadgeTextFocus: {
    color: '#BD93F9',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  modeBadgeBreak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 230, 118, 0.12)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  modeBadgeTextBreak: {
    color: '#00E676',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  taskTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: 10,
  },
  taskNotes: {
    color: '#8b939d',
    fontSize: 12.5,
    marginTop: 6,
    textAlign: 'center',
  },
  timerOuterCircle: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    borderWidth: 6,
    borderColor: '#0B0C10',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 35,
    shadowColor: '#BD93F9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  timerInnerCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerText: {
    color: '#fff',
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: -1,
  },
  timerSubtitle: {
    color: '#8b939d',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginTop: 2,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 10,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  playBtnFocus: {
    backgroundColor: '#BD93F9',
  },
  playBtnBreak: {
    backgroundColor: '#00E676',
  },
  skipBtn: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 22,
  },
  skipBtnText: {
    color: '#8b939d',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },

  // Fake Call Styles
  callScreenContainer: {
    backgroundColor: '#070709',
    justifyContent: 'space-between',
    paddingVertical: 80,
  },
  callHeader: {
    alignItems: 'center',
    marginTop: 40,
  },
  callIconGlow: {
    shadowColor: '#BD93F9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 12,
    marginBottom: 20,
  },
  callerName: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  callStatus: {
    color: '#8b939d',
    fontSize: 14.5,
    marginTop: 8,
  },
  helperOverlay: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingVertical: 16,
    paddingHorizontal: 22,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.02)',
  },
  helperRow: {
    flexDirection: 'row',
  },
  helperText: {
    color: '#C5C6C7',
    fontSize: 12.5,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    letterSpacing: -0.2,
  },
  callActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  callBtn: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  declineBtn: {
    backgroundColor: '#FF4C60',
  },
  answerBtn: {
    backgroundColor: '#00E676',
  },
  callBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
});
