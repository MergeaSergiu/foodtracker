import { registerWidgetTaskHandler, requestWidgetUpdate, type WidgetInfo } from 'react-native-android-widget';

import { readDay } from './data';
import { SummaryWidget } from './summary-android';

/** Numele din app.json. Cel lat pornește la 4×2 celule, cel mic la 2×2; amândouă se pot redimensiona. */
const WIDGETS = ['SumarLat', 'SumarMic'];

const render = async ({ width, height }: WidgetInfo, data = readDay()) => <SummaryWidget data={await data} width={width} height={height} />;

/** Android cheamă asta și cu aplicația închisă: la adăugare, la redimensionare și la 30 de minute, ca să treacă la ziua nouă. */
export function registerWidget() {
  registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
    if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
    renderWidget(await render(widgetInfo));
  });
}

export async function updateWidget() {
  // Ziua se citește o singură dată pentru toate widgeturile, și numai dacă există vreunul pe ecran.
  let data: ReturnType<typeof readDay> | undefined;
  for (const widgetName of WIDGETS) await requestWidgetUpdate({ widgetName, renderWidget: (info) => render(info, (data ??= readDay())) });
}
