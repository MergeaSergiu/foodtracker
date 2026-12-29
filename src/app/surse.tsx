import { Linking } from 'react-native';

import { H2, Header, LinkButton, Screen, T } from '@/ui/kit';

const p = { lineHeight: 20 };

export default function SourcesScreen() {
  return (
    <Screen top={<Header title="Surse și licențe" />}>
      <H2>Open Food Facts</H2>
      <T style={p}>Produsele cu cod de bare vin din Open Food Facts, o bază făcută de voluntari, sub licența Open Database License (ODbL). Valorile pot fi incomplete sau greșite, așa că verifică eticheta.</T>
      <LinkButton label="openfoodfacts.org" onPress={() => Linking.openURL('https://world.openfoodfacts.org')} />
      <LinkButton label="Licența ODbL" onPress={() => Linking.openURL('https://opendatacommons.org/licenses/odbl/1-0/')} />
      <H2>USDA FoodData Central</H2>
      <T style={p}>Alimentele simple, precum merele sau orezul, au valorile din setul SR Legacy al Departamentului Agriculturii din SUA, aflat în domeniul public. Numele și porțiile în română sunt adăugate de noi și sunt orientative.</T>
      <LinkButton label="fdc.nal.usda.gov" onPress={() => Linking.openURL('https://fdc.nal.usda.gov')} />
      <H2>Baza ta</H2>
      <T style={p}>Produsele adăugate de tine stau separat și nu sunt trimise către Open Food Facts.</T>
    </Screen>
  );
}
