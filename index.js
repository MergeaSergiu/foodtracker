import { registerWidget } from './src/widget/update';
import 'expo-router/entry';

// Android pornește widgetul fără ecrane, deci înregistrarea se face aici, nu în _layout.tsx.
registerWidget();
