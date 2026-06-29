import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Platform, StatusBar, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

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

const googleDiscovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
const googleRedirectScheme = process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_SCHEME ?? 'priorityfocus';
const googleRedirectPath = process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_PATH ?? 'oauth2redirect';
const googleRedirectUri = `${googleRedirectScheme}:/${googleRedirectPath}`;

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('matrix');
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>('signin');
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string>('');
  const [calendarConnected, setCalendarConnected] = useState<boolean>(false);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [dbReady, setDbReady] = useState<boolean>(false);
  const [googleRequest, googleResponse, promptGoogleSignIn] = AuthSession.useAuthRequest(
    {
      clientId: googleClientId,
      redirectUri: googleRedirectUri,
      responseType: AuthSession.ResponseType.Code,
      scopes: [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/calendar.events',
      ],
    },
    googleDiscovery
  );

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

  useEffect(() => {
    const finishGoogleSignIn = async () => {
      if (!googleResponse) {
        return;
      }

      setIsSigningIn(false);

      if (googleResponse.type === 'success') {
        const code = googleResponse.params.code;
        const codeVerifier = googleRequest?.codeVerifier;

        if (!code || !codeVerifier) {
          Alert.alert('Google Sign-In', 'Google did not return the sign-in code. Please try again.');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          return;
        }

        try {
          const tokenResponse = await AuthSession.exchangeCodeAsync(
            {
              clientId: googleClientId,
              code,
              redirectUri: googleRedirectUri,
              scopes: [
                'openid',
                'email',
                'profile',
                'https://www.googleapis.com/auth/calendar.events',
              ],
              extraParams: {
                code_verifier: codeVerifier,
              },
            },
            googleDiscovery
          );
          const accessToken = tokenResponse.accessToken;

          const profileResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          });

          if (!profileResponse.ok) {
            throw new Error('Could not load Google profile.');
          }

          const profile = await profileResponse.json();
          const email = typeof profile.email === 'string' ? profile.email : 'you@gmail.com';

          await Promise.all([
            SecureStore.setItemAsync('crux.userEmail', email),
            SecureStore.setItemAsync('crux.googleAccessToken', accessToken),
            tokenResponse.refreshToken
              ? SecureStore.setItemAsync('crux.googleRefreshToken', tokenResponse.refreshToken)
              : Promise.resolve(),
          ]);

          setUserEmail(email);
          setOnboardingStep('calendar');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (e) {
          console.log('Google profile fetch failed:', e);
          Alert.alert('Google Sign-In', 'Sign-in worked, but loading your Google profile failed.');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      } else if (googleResponse.type === 'cancel' || googleResponse.type === 'dismiss') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else if (googleResponse.type === 'error') {
        const message = googleResponse.error?.message ?? 'Google sign-in failed.';
        Alert.alert('Google Sign-In', message);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    };

    finishGoogleSignIn();
  }, [googleResponse]);

  const handleTabPress = (tabName: AppTab) => {
    setActiveTab(tabName);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleGoogleSignIn = async () => {
    if (!googleClientId) {
      Alert.alert(
        'Google Sign-In setup missing',
        'Add EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID to your environment, then restart Expo.'
      );
      return;
    }

    if (!googleRequest) {
      Alert.alert('Google Sign-In', 'Google sign-in is still preparing. Please try again in a moment.');
      return;
    }

    setIsSigningIn(true);
    try {
      const result = await promptGoogleSignIn();
      if (result.type === 'dismiss' || result.type === 'cancel') {
        setIsSigningIn(false);
      }
    } catch (e) {
      console.log('Google sign-in failed:', e);
      setIsSigningIn(false);
      Alert.alert('Google Sign-In', 'Could not open Google sign-in.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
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
        SecureStore.deleteItemAsync('crux.googleAccessToken'),
        SecureStore.deleteItemAsync('crux.googleRefreshToken'),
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
