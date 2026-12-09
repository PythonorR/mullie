import { Text, type TextProps } from 'react-native';
import { color, type as typeScale } from '../design/tokens';
import { prettyMath } from '../design/prettyMath';

type Variant = keyof typeof typeScale;

export function Txt({
  variant = 'body',
  tone = 'default',
  style,
  children,
  ...rest
}: TextProps & { variant?: Variant; tone?: 'default' | 'muted' | 'faint' | 'inverse' }) {
  const c =
    tone === 'muted' ? color.textMuted : tone === 'faint' ? color.textFaint : tone === 'inverse' ? color.surface : color.text;
  const body = variant === 'math' && typeof children === 'string' ? prettyMath(children) : children;
  return (
    <Text {...rest} style={[typeScale[variant], { color: c }, style]}>
      {body}
    </Text>
  );
}
