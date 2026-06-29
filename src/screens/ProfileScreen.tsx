import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Bell,
  CalendarDays,
  ChevronRight,
  LogOut,
  SlidersHorizontal,
} from 'lucide-react-native';

type ProfileScreenProps = {
  userEmail: string;
  calendarConnected: boolean;
  onSignOut: () => void;
};

function GoogleGlyph({ size = 16 }: { size?: number }) {
  return (
    <View style={[styles.googleGlyph, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.googleGlyphText, { fontSize: size * 0.62 }]}>G</Text>
    </View>
  );
}

function StatCard({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function AccountRow({
  icon,
  label,
  trailing,
}: {
  icon: React.ReactNode;
  label: string;
  trailing?: React.ReactNode;
}) {
  return (
    <View style={styles.accountRow}>
      {icon}
      <Text style={styles.accountLabel}>{label}</Text>
      {trailing ?? <ChevronRight size={15} color="#5a626d" strokeWidth={2.6} />}
    </View>
  );
}

export default function ProfileScreen({
  userEmail,
  calendarConnected,
  onSignOut,
}: ProfileScreenProps) {
  const email = userEmail || 'you@gmail.com';
  const initial = email.slice(0, 1).toUpperCase();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.navBar}>
        <View style={styles.navSide} />
        <Text style={styles.navTitle}>Profile</Text>
        <View style={styles.navSide} />
      </View>

      <View style={styles.identity}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <Text style={styles.nameText}>Murugadoss</Text>
        <View style={styles.emailPill}>
          <GoogleGlyph />
          <Text style={styles.emailText}>{email}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <StatCard value="12.5" label="focus hrs wk" color="#BD93F9" />
        <StatCard value="9" label="day streak" color="#00E676" />
        <StatCard value="148" label="tasks done" color="#fff" />
      </View>

      <View style={styles.chartCard}>
        <View style={styles.chartHeader}>
          <Text style={styles.chartLabel}>FOCUS THIS WEEK</Text>
          <Text style={styles.chartTrend}>+18%</Text>
        </View>
        <View style={styles.chartBars}>
          {[38, 60, 48, 75, 88, 30, 18].map((height, index) => (
            <View
              key={`${height}-${index}`}
              style={[
                styles.chartBar,
                {
                  height: `${height}%`,
                  backgroundColor: index === 4 ? '#BD93F9' : 'rgba(189, 147, 249, 0.3)',
                },
              ]}
            />
          ))}
        </View>
        <View style={styles.chartDays}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
            <Text key={`${day}-${index}`} style={[styles.dayLabel, index === 4 && styles.dayLabelActive]}>
              {day}
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.accountList}>
        <AccountRow
          icon={<CalendarDays size={17} color="#BD93F9" strokeWidth={2.1} />}
          label="Google Calendar"
          trailing={
            <View style={styles.connectedWrap}>
              <View style={[styles.connectedDot, !calendarConnected && styles.disconnectedDot]} />
              <Text style={[styles.connectedText, !calendarConnected && styles.disconnectedText]}>
                {calendarConnected ? 'Connected' : 'Skipped'}
              </Text>
              <ChevronRight size={15} color="#5a626d" strokeWidth={2.6} />
            </View>
          }
        />
        <AccountRow icon={<Bell size={17} color="#BD93F9" strokeWidth={2.1} />} label="Notifications" />
        <AccountRow
          icon={<SlidersHorizontal size={17} color="#BD93F9" strokeWidth={2.1} />}
          label="Preferences"
        />
      </View>

      <Pressable style={styles.signOutButton} onPress={onSignOut}>
        <LogOut size={16} color="#FF4C60" strokeWidth={2.2} />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const monoFont = Platform.OS === 'ios' ? 'Space Mono' : 'monospace';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0C10',
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 6,
    paddingBottom: 24,
    gap: 12,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  navSide: {
    width: 34,
    height: 34,
  },
  navTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  identity: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 8,
  },
  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#8a63e0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#fff',
    fontSize: 30,
    fontWeight: '800',
  },
  nameText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 13,
  },
  emailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 8,
    backgroundColor: '#1F2833',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  googleGlyph: {
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleGlyphText: {
    color: '#4285F4',
    fontWeight: '800',
  },
  emailText: {
    color: '#C5C6C7',
    fontSize: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#1F2833',
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: monoFont,
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    color: '#8b939d',
    fontSize: 10,
    marginTop: 3,
    textAlign: 'center',
  },
  chartCard: {
    backgroundColor: '#1F2833',
    borderRadius: 14,
    padding: 14,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chartLabel: {
    color: '#8b939d',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  chartTrend: {
    color: '#BD93F9',
    fontSize: 11,
    fontWeight: '700',
  },
  chartBars: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 7,
    marginTop: 13,
  },
  chartBar: {
    flex: 1,
    borderRadius: 4,
    minHeight: 10,
  },
  chartDays: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 7,
    marginTop: 7,
  },
  dayLabel: {
    flex: 1,
    color: '#5a626d',
    fontFamily: monoFont,
    fontSize: 9,
    textAlign: 'center',
  },
  dayLabelActive: {
    color: '#BD93F9',
  },
  accountList: {
    backgroundColor: '#1F2833',
    borderRadius: 14,
    overflow: 'hidden',
  },
  accountRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  accountLabel: {
    flex: 1,
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  connectedWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  connectedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00E676',
  },
  disconnectedDot: {
    backgroundColor: '#FFB300',
  },
  connectedText: {
    color: '#00E676',
    fontSize: 12,
    fontWeight: '700',
  },
  disconnectedText: {
    color: '#FFB300',
  },
  signOutButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 76, 96, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  signOutText: {
    color: '#FF4C60',
    fontSize: 14,
    fontWeight: '700',
  },
});
