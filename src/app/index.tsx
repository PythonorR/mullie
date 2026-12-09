import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { Mullie } from '../components/Mullie';
import { Txt } from '../components/Txt';
import { PlayButton } from '../components/PlayButton';
import { color, space } from '../design/tokens';
import { repo } from '../data';
import { useAsync } from '../state/useAsync';

/** Boot gate: sign in → onboarding if needed → Home. */
export default function Boot() {
  const { data, error, loading, reload } = useAsync(async () => {
    await repo.ensureSession();
    return repo.getUser();
  });

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.lg }}>
        <Mullie mood="encourage" size={120} />
        <Txt variant="heading">연결이 잠깐 끊겼어요</Txt>
        <PlayButton label="다시 시도" onPress={reload} />
      </View>
    );
  }
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Mullie mood="idle" size={120} />
      </View>
    );
  }
  return <Redirect href={data?.onboardedAt ? '/(tabs)' : '/onboarding'} />;
}
