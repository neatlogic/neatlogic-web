import {dualAxes, percent, pie, plotRows} from './plot.js';
import {indicators, nestedContent, textContent} from './content.js';

// 角色映射和渲染差异留在组件模块。相同展示语义的组件共用纯读取策略。
const providers = new Map();
function register(types, read) {
  for (const type of types) providers.set(type, read);
}

register(['line', 'area', 'column', 'funnel'], plotRows('yField'));
register(['mline', 'marea', 'stackedcolumn', 'groupedcolumn', 'radar', 'rose'], plotRows('yField', 'seriesField'));
register(['bar', 'stackedbar'], plotRows('xField', 'seriesField'));
register(['scatter', 'pscatter'], plotRows('yField', 'colorField'));
register(['heatmap'], plotRows('colorField'));
register(['wordcloud'], plotRows('weightField'));
register(['pie'], pie);
register(['bullet'], plotRows('measure'));
register(['gauge', 'liquid'], percent);
register(['columnline'], dualAxes);
register(['text'], textContent);
register(['number'], indicators);
register(['custom'], nestedContent);
register(['table'], params => nestedContent({...params, table: true}));
register(['time', 'point'], () => ({status: 'display'}));

// 私有展示策略可由组件定义提供。未注册类型只描述画布，不猜测业务数据。
export function getProvider(definition) {
  return definition?.nlPageRead || providers.get(definition?.type);
}
