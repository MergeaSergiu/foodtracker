import { Circle, Gauge, HStack, Image, Link, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel, containerBackground, environment, font, foregroundStyle, frame, gaugeStyle, lineLimit, minimumScaleFactor, progressViewStyle, tint,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { DayWidget } from '@/lib/widget';

/**
 * Funcția rulează separat de aplicație: nu poate folosi nimic declarat în afara ei, în afară de componentele Expo UI.
 * De aceea culorile din theme.ts sunt repetate aici.
 */
function Summary(data: DayWidget, env: WidgetEnvironment) {
  'widget';
  const navy = '#14233F';
  const ink = '#41506B';
  const redInk = '#A32914';
  const colors = { carbs: '#2F9E8F', fat: '#F08AA8', protein: '#7B3FA0' };
  const family = env.widgetFamily;

  // Ecranul de blocare: iOS alege singur culoarea.
  if (family === 'accessoryInline') {
    return <Text modifiers={[containerBackground('#00000000', 'widget')]}>{data.signedIn ? `${data.left} kcal ${data.leftLabel}` : 'Intră în cont'}</Text>;
  }
  if (family === 'accessoryCircular') {
    return (
      <Gauge
        value={data.progress}
        currentValueLabel={<Text modifiers={[minimumScaleFactor(0.5), lineLimit(1)]}>{!data.signedIn ? '–' : data.over ? `+${data.left}` : data.left}</Text>}
        modifiers={[gaugeStyle('circularCapacity'), accessibilityLabel(`${data.left} kcal ${data.leftLabel}`), containerBackground('#00000000', 'widget')]}
      />
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={3} modifiers={[containerBackground('#00000000', 'widget')]}>
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(1), minimumScaleFactor(0.7)]}>
          {data.signedIn ? `${data.kcal} / ${data.limit} kcal` : 'Food Tracker'}
        </Text>
        <ProgressView value={data.progress} modifiers={[progressViewStyle('linear')]} />
        <Text modifiers={[font({ size: 13, weight: 'medium' }), lineLimit(1), minimumScaleFactor(0.7)]}>
          {data.signedIn ? data.macros.map((m) => `${m.letter} ${m.grams}`).join('  ') + ' g' : 'Intră în cont'}
        </Text>
      </VStack>
    );
  }

  const root = [containerBackground('#FFFFFF', 'widget'), environment('colorScheme', 'light')];
  if (!data.signedIn) {
    return (
      <VStack alignment="leading" modifiers={[frame({ maxWidth: 9999, alignment: 'leading' }), ...root]}>
        <Text modifiers={[font({ size: 17, weight: 'semibold' }), foregroundStyle(navy)]}>Food Tracker</Text>
        <Spacer />
        <Text modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle('#1F4FC4')]}>Intră în cont</Text>
      </VStack>
    );
  }

  const bar = (value: number, color: string) => <ProgressView value={value} modifiers={[progressViewStyle('linear'), tint(color)]} />;
  const kcalBar = bar(data.progress, data.over ? '#C2331A' : '#7CCB8B');

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[frame({ maxWidth: 9999, alignment: 'leading' }), ...root]}>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(navy)]}>Calorii azi</Text>
        <Spacer />
        <Text modifiers={[font({ size: 34, weight: 'semibold' }), foregroundStyle(data.over ? redInk : navy), lineLimit(1), minimumScaleFactor(0.6)]}>{data.left}</Text>
        <Text modifiers={[font({ size: 14 }), foregroundStyle(data.over ? redInk : ink)]}>{data.leftLabel}</Text>
        <Spacer />
        {kcalBar}
        <Spacer />
        <Text modifiers={[font({ size: 12 }), foregroundStyle(ink), lineLimit(1), minimumScaleFactor(0.8)]}>{`${data.kcal} / ${data.limit} kcal`}</Text>
      </VStack>
    );
  }

  // Când iOS colorează widgeturile într-o singură nuanță, discul plin ar acoperi simbolul.
  const plain = env.widgetRenderingMode !== undefined && env.widgetRenderingMode !== 'fullColor';
  return (
    <VStack alignment="leading" spacing={0} modifiers={root}>
      <HStack>
        <VStack alignment="leading" spacing={0}>
          <HStack alignment="firstTextBaseline" spacing={4}>
            <Text modifiers={[font({ size: 28, weight: 'semibold' }), foregroundStyle(navy), lineLimit(1)]}>{data.kcal}</Text>
            <Text modifiers={[font({ size: 14 }), foregroundStyle(ink), lineLimit(1)]}>{`/ ${data.limit} kcal azi`}</Text>
          </HStack>
          <Text modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle(data.over ? redInk : ink)]}>{`${data.left} ${data.leftLabel}`}</Text>
        </VStack>
        <Spacer />
        <Link destination="foodtracker://scaneaza" modifiers={[accessibilityLabel('Scanează un produs')]}>
          <ZStack modifiers={[frame({ width: 44, height: 44 })]}>
            {plain ? <Spacer /> : <Circle modifiers={[foregroundStyle(navy)]} />}
            <Image systemName="barcode.viewfinder" size={22} color={plain ? navy : '#FFFFFF'} />
          </ZStack>
        </Link>
      </HStack>
      <Spacer />
      {kcalBar}
      <Spacer />
      <HStack spacing={14}>
        {data.macros.map((m) => (
          <VStack key={m.id} alignment="leading" spacing={3}>
            <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(navy), lineLimit(1), minimumScaleFactor(0.8)]}>{m.name}</Text>
            <HStack alignment="firstTextBaseline" spacing={3}>
              <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(navy), lineLimit(1)]}>{`${m.grams} g`}</Text>
              <Text modifiers={[font({ size: 12 }), foregroundStyle(ink), lineLimit(1)]}>{`/ ${m.goal}`}</Text>
            </HStack>
            {bar(m.progress, colors[m.id])}
          </VStack>
        ))}
      </HStack>
    </VStack>
  );
}

/** Până la prima deschidere a aplicației. Scris direct aici, pentru că fișierul se compilează și separat de aplicație. */
const EMPTY: DayWidget = { signedIn: false, over: false, progress: 0, kcal: '0', limit: '0', left: '0', leftLabel: '', macros: [] };

export default createWidget('Sumar', Summary, EMPTY);
