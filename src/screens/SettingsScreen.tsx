import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ActivityIndicator, Platform, Alert } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { Key, User, ShieldAlert, LogOut, CheckCircle } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

// WebBrowser is required to handle OAuth redirects
WebBrowser.maybeCompleteAuthSession();

// Google OAuth Discovery Endpoints
const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

export default function SettingsScreen() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Generate OAuth Redirect URI
  const redirectUri = AuthSession.makeRedirectUri({
    scheme: 'priorityfocus',
    path: 'redirect',
  });

  // Setup Google OAuth Session
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: '841577777777-dummyapps.googleusercontent.com',
      scopes: [
        'https://www.googleapis.com/auth/calendar.events',
        'https://www.googleapis.com/auth/calendar'
      ],
      redirectUri: redirectUri,
      responseType: AuthSession.ResponseType.Token,
    },
    discovery
  );

  // Monitor Google OAuth authentication results
  useEffect(() => {
    if (response) {
      setIsLoading(false);
      if (response.type === 'success') {
        setIsAuthenticated(true);
        setUserEmail('you@gmail.com'); // Mock user email retrieved
        setErrorMsg(null);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (response.type === 'cancel') {
        setErrorMsg('Authentication canceled by user.');
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else if (response.type === 'error' || response.type === 'dismiss') {
        const errorMsg = (response as any).error?.message || 'Authentication failed.';
        setErrorMsg(errorMsg);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    }
  }, [response]);

  const handleLogin = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await promptAsync();
      if (result.type === 'dismiss') {
        setIsLoading(false);
        setErrorMsg('Authentication browser dismissed.');
      }
    } catch (err: any) {
      setIsLoading(false);
      setErrorMsg(err.message);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setUserEmail('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Configure Google Sync & profile options</Text>
      </View>

      <View style={styles.cardList}>
        {/* Google Authentication Section */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Key size={18} color="#BD93F9" />
            <Text style={styles.cardTitle}>Google Calendar Account</Text>
          </View>

          {isAuthenticated ? (
            <View style={styles.profileBox}>
              <View style={styles.profileInfo}>
                <User size={16} color="#00E676" />
                <Text style={styles.profileEmail}>{userEmail}</Text>
              </View>
              <View style={styles.syncBadge}>
                <CheckCircle size={12} color="#00E676" />
                <Text style={styles.syncBadgeText}>CONNECTED</Text>
              </View>

              <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
                <LogOut size={16} color="#FF4C60" />
                <Text style={styles.logoutBtnText}>Log Out Account</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.loginBox}>
              <Text style={styles.loginDescription}>
                Connect your Google Account to automatically sync events from Google Calendar into your Matrix unclassified task queue.
              </Text>

              <TouchableOpacity 
                style={[styles.primaryButton, isLoading && styles.buttonDisabled]} 
                onPress={handleLogin}
                disabled={isLoading || !request}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color="#0B0C10" />
                ) : (
                  <Text style={styles.buttonText}>Log in with Google</Text>
                )}
              </TouchableOpacity>

              {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
            </View>
          )}

          <View style={styles.infoBlock}>
            <Text style={styles.infoLabel}>Google Redirect URI (Deep Link):</Text>
            <Text style={styles.infoCode} selectable={true}>{redirectUri}</Text>
          </View>
        </View>

        {/* Timezone Notice / Warnings */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <ShieldAlert size={18} color="#FFB300" />
            <Text style={styles.cardTitle}>Conflict Resolution Notice</Text>
          </View>
          <Text style={styles.warningDescription}>
            Google Calendar Sync uses the <Text style={{ color: '#fff', fontWeight: '600' }}>"Most Recent Update Wins"</Text> policy based on timestamps.
          </Text>
          <Text style={styles.warningDetail}>
            ⚠️ **Known Limitation:** If your device clock or timezone settings are out of sync (clock drift), local updates may overwrite calendar events backwards. Please ensure your device clock is synchronized automatically in system settings.
          </Text>
        </View>
      </View>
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
  cardList: {
    paddingHorizontal: 22,
    gap: 16,
  },
  card: {
    backgroundColor: '#1F2833',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.03)',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    paddingBottom: 10,
    marginBottom: 12,
  },
  cardTitle: {
    color: '#fff',
    fontSize: 14.5,
    fontWeight: '700',
  },
  loginBox: {
    gap: 12,
  },
  loginDescription: {
    color: '#8b939d',
    fontSize: 12.5,
    lineHeight: 1.45,
  },
  primaryButton: {
    backgroundColor: '#BD93F9',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#0B0C10',
    fontSize: 13.5,
    fontWeight: '700',
  },
  profileBox: {
    gap: 12,
  },
  profileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileEmail: {
    color: '#fff',
    fontSize: 14.5,
    fontWeight: '600',
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  syncBadgeText: {
    color: '#00E676',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 76, 96, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 76, 96, 0.25)',
    borderRadius: 10,
    paddingVertical: 10,
  },
  logoutBtnText: {
    color: '#FF4C60',
    fontSize: 13,
    fontWeight: '600',
  },
  infoBlock: {
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    padding: 12,
    borderRadius: 10,
    marginTop: 14,
  },
  infoLabel: {
    color: '#8b939d',
    fontSize: 10.5,
    fontWeight: '600',
  },
  infoCode: {
    color: '#C5C6C7',
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    marginTop: 4,
  },
  errorText: {
    color: '#FF4C60',
    fontSize: 12,
    marginTop: 4,
  },
  warningDescription: {
    color: '#C5C6C7',
    fontSize: 13,
    lineHeight: 1.45,
  },
  warningDetail: {
    color: '#8b939d',
    fontSize: 11.5,
    lineHeight: 1.5,
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
    padding: 10,
    borderRadius: 8,
    marginTop: 10,
  },
});
