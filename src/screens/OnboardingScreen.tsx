import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ArrowRight, CalendarDays, Eye, Plus } from 'lucide-react-native';

type OnboardingScreenProps = {
  step: 'signin' | 'calendar';
  isLoading?: boolean;
  onGoogleSignIn: () => void;
  onConnectCalendar: () => void;
  onSkipCalendar: () => void;
};

function CruxMark({ size = 80, colorful = false }: { size?: number; colorful?: boolean }) {
  const gap = Math.max(5, size * 0.08);
  const padding = Math.max(14, size * 0.22);
  const cellRadius = Math.max(4, size * 0.075);

  return (
    <View style={[styles.cruxMark, { width: size, height: size, borderRadius: size * 0.3, padding, gap }]}>
      <View
        style={[
          styles.cruxCell,
          { borderRadius: cellRadius, backgroundColor: colorful ? '#FF4C60' : '#BD93F9' },
        ]}
      />
      <View
        style={[
          styles.cruxCell,
          colorful ? { backgroundColor: '#00E676' } : styles.cruxCellOutline,
          { borderRadius: cellRadius },
        ]}
      />
      <View
        style={[
          styles.cruxCell,
          colorful ? { backgroundColor: '#FFB300' } : styles.cruxCellOutline,
          { borderRadius: cellRadius },
        ]}
      />
      <View
        style={[
          styles.cruxCell,
          colorful ? { backgroundColor: '#78909C' } : styles.cruxCellOutline,
          { borderRadius: cellRadius },
        ]}
      />
    </View>
  );
}

function GoogleGlyph({ size = 20 }: { size?: number }) {
  return (
    <View style={[styles.googleGlyph, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.googleGlyphText, { fontSize: size * 0.66 }]}>G</Text>
    </View>
  );
}

function StepRail() {
  return (
    <View style={styles.stepRail}>
      <View style={styles.stepDotActive} />
      <View style={styles.stepDotActive} />
      <View style={styles.stepDot} />
    </View>
  );
}

export default function OnboardingScreen({
  step,
  isLoading = false,
  onGoogleSignIn,
  onConnectCalendar,
  onSkipCalendar,
}: OnboardingScreenProps) {
  if (step === 'calendar') {
    return (
      <View style={styles.screen}>
        <View style={styles.topBar}>
          <StepRail />
          <Pressable onPress={onSkipCalendar} hitSlop={12}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>

        <View style={styles.calendarHero}>
          <View style={styles.syncCluster}>
            <View style={styles.calendarIcon}>
              <CalendarDays size={42} color="#4285F4" strokeWidth={1.8} />
            </View>
            <View style={styles.syncArrow}>
              <ArrowRight size={16} color="#BD93F9" strokeWidth={2.8} />
            </View>
            <CruxMark size={72} colorful />
          </View>

          <Text style={styles.calendarTitle}>Connect your calendar</Text>
          <Text style={styles.calendarCopy}>
            Crux reads your events so it can sort them into quadrants, and writes the ones you
            classify back to a dedicated calendar.
          </Text>
        </View>

        <View style={styles.permissionList}>
          <View style={styles.permissionRow}>
            <View style={[styles.permissionIcon, styles.permissionIconGreen]}>
              <Eye size={15} color="#00E676" strokeWidth={2.2} />
            </View>
            <View style={styles.permissionText}>
              <Text style={styles.permissionTitle}>Read your events</Text>
              <Text style={styles.permissionDetail}>To suggest a quadrant for each</Text>
            </View>
          </View>

          <View style={styles.permissionRow}>
            <View style={styles.permissionIcon}>
              <Plus size={15} color="#BD93F9" strokeWidth={2.3} />
            </View>
            <View style={styles.permissionText}>
              <Text style={styles.permissionTitle}>Create calendar entries</Text>
              <Text style={styles.permissionDetail}>Only on a Crux calendar</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionDock}>
          <TouchableOpacity style={styles.primaryButton} onPress={onConnectCalendar} activeOpacity={0.82}>
            <Text style={styles.primaryButtonText}>Connect Google Calendar</Text>
          </TouchableOpacity>
          <Pressable onPress={onSkipCalendar} hitSlop={12}>
            <Text style={styles.laterText}>Maybe later</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.signInGlow} />

      <View style={styles.signInHero}>
        <CruxMark />
        <Text style={styles.brandTitle}>Crux</Text>
        <Text style={styles.brandTagline}>What actually matters.</Text>
      </View>

      <View style={styles.signInDock}>
        <TouchableOpacity
          style={[styles.googleButton, isLoading && styles.disabledButton]}
          onPress={onGoogleSignIn}
          disabled={isLoading}
          activeOpacity={0.84}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color="#1a1a20" />
          ) : (
            <>
              <GoogleGlyph />
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            </>
          )}
        </TouchableOpacity>
        <Text style={styles.termsText}>
          By continuing you agree to our <Text style={styles.termsLink}>Terms</Text> &{' '}
          <Text style={styles.termsLink}>Privacy Policy</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0B0C10',
    paddingHorizontal: 26,
    paddingTop: Platform.OS === 'android' ? 28 : 8,
    paddingBottom: 22,
  },
  signInGlow: {
    position: 'absolute',
    top: -90,
    alignSelf: 'center',
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(189, 147, 249, 0.08)',
  },
  signInHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cruxMark: {
    backgroundColor: '#121820',
    borderWidth: 1,
    borderColor: 'rgba(189, 147, 249, 0.24)',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cruxCell: {
    width: '44%',
    height: '44%',
  },
  cruxCellOutline: {
    borderWidth: 1.6,
    borderColor: 'rgba(189, 147, 249, 0.38)',
  },
  brandTitle: {
    color: '#fff',
    fontSize: 38,
    fontWeight: '800',
    marginTop: 24,
  },
  brandTagline: {
    color: '#8b939d',
    fontSize: 14.5,
    marginTop: 10,
    lineHeight: 22,
    textAlign: 'center',
  },
  signInDock: {
    gap: 12,
  },
  googleButton: {
    height: 54,
    borderRadius: 15,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 11,
  },
  disabledButton: {
    opacity: 0.72,
  },
  googleGlyph: {
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e6e6ea',
  },
  googleGlyphText: {
    color: '#4285F4',
    fontWeight: '800',
  },
  googleButtonText: {
    color: '#1a1a20',
    fontSize: 16,
    fontWeight: '700',
  },
  termsText: {
    color: '#5a626d',
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
  },
  termsLink: {
    color: '#8b939d',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
  },
  stepRail: {
    flexDirection: 'row',
    gap: 6,
  },
  stepDotActive: {
    width: 22,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#BD93F9',
  },
  stepDot: {
    width: 22,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#2a323c',
  },
  skipText: {
    color: '#8b939d',
    fontSize: 13,
    fontWeight: '600',
  },
  calendarHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  syncCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
  },
  calendarIcon: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0B0C10',
    borderWidth: 2,
    borderColor: '#BD93F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: -10,
    zIndex: 2,
  },
  calendarTitle: {
    color: '#fff',
    fontSize: 23,
    fontWeight: '800',
    textAlign: 'center',
  },
  calendarCopy: {
    color: '#8b939d',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 10,
    textAlign: 'center',
  },
  permissionList: {
    gap: 10,
  },
  permissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1F2833',
    borderRadius: 13,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  permissionIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: 'rgba(189, 147, 249, 0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionIconGreen: {
    backgroundColor: 'rgba(0, 230, 118, 0.13)',
  },
  permissionText: {
    flex: 1,
  },
  permissionTitle: {
    color: '#fff',
    fontSize: 13.5,
    fontWeight: '700',
  },
  permissionDetail: {
    color: '#8b939d',
    fontSize: 11,
    marginTop: 2,
  },
  actionDock: {
    paddingTop: 12,
    gap: 13,
  },
  primaryButton: {
    height: 54,
    borderRadius: 15,
    backgroundColor: '#BD93F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  laterText: {
    color: '#5a626d',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
});
