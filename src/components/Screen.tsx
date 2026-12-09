import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, space } from '../design/tokens';
import { repo } from '../data';
import { Txt } from './Txt';

/** Page frame: cream paper, centred column, optional sticky bottom action in the thumb zone. */
export function Screen({
  children,
  scroll = true,
  footer,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  footer?: React.ReactNode;
  style?: ViewStyle;
}) {
  const body = <View style={[styles.column, style]}>{children}</View>;
  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      {repo.mode === 'demo' && <DemoBanner />}
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, { flex: 1 }]}>{body}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

/** Always visible in demo mode so demo content is never mistaken for a real user's data. */
export function DemoBanner() {
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Txt variant="caption">DEMO · 데모 데이터입니다</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  scroll: { flexGrow: 1, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xl },
  column: { width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', gap: space.lg, flexGrow: 1 },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.lg,
    width: '100%',
    maxWidth: layout.maxWidth + space.lg * 2,
    alignSelf: 'center',
  },
  banner: { backgroundColor: color.reward, alignItems: 'center', paddingVertical: 2 },
});
