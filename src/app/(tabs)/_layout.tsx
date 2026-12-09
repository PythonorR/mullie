import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabCamera, TabChart, TabHat, TabHome, TabMap } from '../../components/Icons';
import { Txt } from '../../components/Txt';
import { color, motion, palette, space } from '../../design/tokens';
import { feedback } from '../../services/feedback';

/** Plain words for every tab — no metaphors to decode (항해/등대방 were too vague). */
const TABS = {
  index: { label: '홈', Icon: TabHome },
  capture: { label: '오답 찍기', Icon: TabCamera },
  map: { label: '학습 지도', Icon: TabMap },
  room: { label: '꾸미기', Icon: TabHat },
  records: { label: '내 기록', Icon: TabChart },
} as const;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.bg } }} tabBar={(p) => <TabBar {...p} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="capture" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="room" />
      <Tabs.Screen name="records" />
    </Tabs>
  );
}

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.xs) }]}>
      {state.routes.map((route, i) => {
        const meta = TABS[route.name as keyof typeof TABS];
        if (!meta) return null;
        const focused = state.index === i;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={meta.label}
            onPress={() => {
              feedback.tap();
              if (!focused) navigateToTab(route.key);
            }}
            style={styles.item}
          >
            <TabIcon focused={focused}>
              <meta.Icon active={focused} />
            </TabIcon>
            <Txt variant="caption" style={{ fontSize: 11.5, color: focused ? palette.ink : palette.muted, fontWeight: focused ? '700' : '500' }}>
              {meta.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

function TabIcon({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: withSpring(focused ? -2 : 0, motion.pop) }, { scale: withSpring(focused ? 1.06 : 1, motion.pop) }],
  }));
  return <Animated.View style={[styles.icon, focused && styles.iconOn, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: palette.paper,
    borderTopWidth: 2,
    borderColor: palette.sand,
    paddingTop: 6,
  },
  item: { flex: 1, alignItems: 'center', gap: 1 },
  icon: { height: 34, width: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: '#FFF1E6' },
});
