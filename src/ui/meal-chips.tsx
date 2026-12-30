import { View } from 'react-native';

import { type Meal, MEALS } from '@/lib/nutrition';

import { Chip } from './kit';

export const MealChips = ({ value, onChange }: { value: Meal; onChange: (meal: Meal) => void }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {MEALS.map((m) => <Chip key={m.id} label={m.name} on={m.id === value} onPress={() => onChange(m.id)} style={{ flexGrow: 1, flexBasis: '45%' }} />)}
  </View>
);
