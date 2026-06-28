import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, SafeAreaView, TouchableOpacity, Platform, StatusBar, ActivityIndicator } from 'react-native';
import { LayoutGrid, Timer, Calendar, UserCircle } from 'lucide-react-native';
import MatrixScreen from './src/screens/MatrixScreen';
import TimerScreen from './src/screens/TimerScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { initDatabase, Task } from './src/services/database';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';

// Configure notifications handler to show alerts even when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type AppTab = 'matrix' | 'timer' | 'calendar' | 'profile';
type OnboardingStep = 'signin' | 'calendar' | 'app';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('matrix');
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>('signin');
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string>('');
  const [calendarConnected, setCalendarConnected] = useState<boolean>(false);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [dbReady, setDbReady] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;

    const loadOnboardingState = async () => {
      try {
        const [storedEmail, storedOnboarded, storedCalendar] = await Promise.all([
          SecureStore.getItemAsync('crux.userEmail'),
          SecureStore.getItemAsync('crux.onboarded'),
          SecureStore.getItemAsync('crux.calendarConnected'),
        ]);

        if (!isMounted) {
          return;
        }

        if (storedEmail) {
          setUserEmail(storedEmail);
        }
        setCalendarConnected(storedCalendar === 'true');
        setOnboardingStep(storedOnboarded === 'true' ? 'app' : 'signin');
      } catch (e) {
        console.log('Onboarding state load failed:', e);
      } finally {
        if (isMounted) {
          setAuthReady(true);
        }
      }
    };

    loadOnboardingState();

    return () => {
      isMounted = false;
    };
  }, []);

  // Initialize SQLite database only after the sign-in gate has unlocked the app.
  useEffect(() => {
    if (!authReady || onboardingStep !== 'app' || dbReady) {
      return;
    }

    try {
      initDatabase();
      console.log('Local SQLite Database initialized successfully.');
      setDbReady(true);
    } catch (e) {
      console.log('Database initialization failed:', e);
    }
  }, [authReady, dbReady, onboardingStep]);

  const handleTabPress = (tabName: AppTab) => {
    setActiveTab(tabName);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      const email = 'murugadossp@gmail.com';
      await SecureStore.setItemAsync('crux.userEmail', email);
      setUserEmail(email);
      setOnboardingStep('calendar');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.log('Google sign-in mock failed:', e);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsSigningIn(false);
    }
  };

  const completeOnboarding = async (didConnectCalendar: boolean) => {
    try {
      await Promise.all([
        SecureStore.setItemAsync('crux.onboarded', 'true'),
        SecureStore.setItemAsync('crux.calendarConnected', didConnectCalendar ? 'true' : 'false'),
      ]);
      setCalendarConnected(didConnectCalendar);
      setOnboardingStep('app');
      setActiveTab('matrix');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.log('Onboarding completion failed:', e);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleSignOut = async () => {
    try {
      await Promise.all([
        SecureStore.deleteItemAsync('crux.userEmail'),
        SecureStore.deleteItemAsync('crux.onboarded'),
        SecureStore.deleteItemAsync('crux.calendarConnected'),
      ]);
    } catch (e) {
      console.log('Sign out cleanup failed:', e);
    }

    setUserEmail('');
    setCalendarConnected(false);
    setActiveTask(null);
    setActiveTab('matrix');
    setDbReady(false);
    setOnboardingStep('signin');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleStartFocus = (task: Task) => {
    setActiveTask(task);
    setActiveTab('timer'); // Switch to Timer tab
  };

  const handleClearActiveTask = () => {
    setActiveTask(null);
  };

  // Render current active screen
  const renderScreen = () => {
    switch (activeTab) {
      case 'matrix':
        return <MatrixScreen onStartFocus={handleStartFocus} />;
      case 'timer':
        return (
          <TimerScreen 
            activeTask={activeTask} 
            onClearActiveTask={handleClearActiveTask} 
          />
        );
      case 'calendar':
        return <CalendarScreen />;
      case 'profile':
        return (
          <ProfileScreen
            userEmail={userEmail}
            calendarConnected={calendarConnected}
            onSignOut={handleSignOut}
          />
        );
      default:
        return <MatrixScreen onStartFocus={handleStartFocus} />;
    }
  };

  if (!authReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#BD93F9" />
        <Text style={styles.loadingText}>Preparing Crux...</Text>
      </View>
    );
  }

  if (onboardingStep !== 'app') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor="#0B0C10" />
        <OnboardingScreen
          step={onboardingStep}
          isLoading={isSigningIn}
          onGoogleSignIn={handleGoogleSignIn}
          onConnectCalendar={() => completeOnboarding(true)}
          onSkipCalendar={() => completeOnboarding(false)}
        />
      </SafeAreaView>
    );
  }

  if (!dbReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#BD93F9" />
        <Text style={styles.loadingText}>Initializing Database...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0C10" />
      
      {/* Premium Top Navigation Bar */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Crux</Text>
        <View style={styles.glowDot} />
      </View>

      {/* Screen View */}
      <View style={styles.content}>
        {renderScreen()}
      </View>

      {/* Premium Bottom Tab Navigation Bar (Screen 08 spec highlights) */}
      <View style={styles.tabBar}>
        <TouchableOpacity 
          style={styles.tabItem} 
          onPress={() => handleTabPress('matrix')}
          activeOpacity={0.7}
        >
          <LayoutGrid size={22} color={activeTab === 'matrix' ? '#BD93F9' : '#5a626d'} />
          <Text style={[styles.tabText, activeTab === 'matrix' ? styles.tabTextActive : styles.tabTextInactive]}>
            Matrix
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.tabItem} 
          onPress={() => handleTabPress('timer')}
          activeOpacity={0.7}
        >
          <Timer size={22} color={activeTab === 'timer' ? '#BD93F9' : '#5a626d'} />
          <Text style={[styles.tabText, activeTab === 'timer' ? styles.tabTextActive : styles.tabTextInactive]}>
            Focus
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.tabItem} 
          onPress={() => handleTabPress('calendar')}
          activeOpacity={0.7}
        >
          <Calendar size={22} color={activeTab === 'calendar' ? '#BD93F9' : '#5a626d'} />
          <Text style={[styles.tabText, activeTab === 'calendar' ? styles.tabTextActive : styles.tabTextInactive]}>
            Calendar
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.tabItem} 
          onPress={() => handleTabPress('profile')}
          activeOpacity={0.7}
        >
          <UserCircle size={22} color={activeTab === 'profile' ? '#BD93F9' : '#5a626d'} />
          <Text style={[styles.tabText, activeTab === 'profile' ? styles.tabTextActive : styles.tabTextInactive]}>
            Profile
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0B0C10',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    backgroundColor: '#0B0C10',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.03)',
    paddingTop: Platform.OS === 'android' ? 10 : 0,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  glowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#BD93F9',
    shadowColor: '#BD93F9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 5,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    height: 64,
    backgroundColor: 'rgba(13, 14, 18, 0.96)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: Platform.OS === 'ios' ? 12 : 4,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingTop: 8,
  },
  tabText: {
    fontSize: 9.5,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    marginTop: 4,
  },
  tabTextActive: {
    color: '#BD93F9',
    fontWeight: '600',
  },
  tabTextInactive: {
    color: '#5a626d',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0B0C10',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#8b939d',
    fontSize: 14,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
});
