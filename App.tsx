import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, SafeAreaView, TouchableOpacity, Platform, StatusBar, ActivityIndicator } from 'react-native';
import { LayoutGrid, Timer, Calendar, Sliders } from 'lucide-react-native';
import MatrixScreen from './src/screens/MatrixScreen';
import TimerScreen from './src/screens/TimerScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { initDatabase, Task } from './src/services/database';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';

// Configure notifications handler to show alerts even when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function App() {
  const [activeTab, setActiveTab] = useState<'matrix' | 'timer' | 'calendar' | 'settings'>('matrix');
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [dbReady, setDbReady] = useState<boolean>(false);

  // Initialize SQLite database on load
  useEffect(() => {
    try {
      initDatabase();
      console.log('Local SQLite Database initialized successfully.');
      setDbReady(true);
    } catch (e) {
      console.log('Database initialization failed:', e);
    }
  }, []);

  const handleTabPress = (tabName: 'matrix' | 'timer' | 'calendar' | 'settings') => {
    setActiveTab(tabName);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
      case 'settings':
        return <SettingsScreen />;
      default:
        return <MatrixScreen onStartFocus={handleStartFocus} />;
    }
  };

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
        <Text style={styles.headerTitle}>PriorityFocus</Text>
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
          onPress={() => handleTabPress('settings')}
          activeOpacity={0.7}
        >
          <Sliders size={22} color={activeTab === 'settings' ? '#BD93F9' : '#5a626d'} />
          <Text style={[styles.tabText, activeTab === 'settings' ? styles.tabTextActive : styles.tabTextInactive]}>
            Settings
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
