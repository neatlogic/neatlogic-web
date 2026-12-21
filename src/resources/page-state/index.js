import { createOptionScope } from './option-scope.js';
import { fillForm, searchOptions } from './fill-form.js';
import { activeLayer, onLayerChange, collectPage } from './state-collector.js';

export default {
  // 路由在公共插件之后初始化，每次调用都读取最新实例。
  install(Vue) {
    async function snapshot(options, warnings, targets) {
      await Vue.nextTick();
      const router = Vue.prototype.$tsrouter;
      return collectPage(router && router.currentRoute, options, warnings, targets);
    }
    // 每轮独立保存选项和活动层，调用方不能指定组件实例或执行方法。
    const createScope = layerId => {
      // 将本轮活动层约束同时传给搜索、候选项回读和每一次写入检查。
      const read = (options, warnings, targets) => snapshot({...options, layerId}, warnings, targets);
      const scope = createOptionScope(() => Vue.prototype.$tsrouter?.currentRoute);
      return Object.freeze({
        getState: options => read(options),
        fillForm: (name, values, isCurrent) => fillForm(read, scope, name, values, isCurrent),
        searchOptions: (form, field, keyword) => searchOptions(read, scope, form, field, keyword)
      });
    };
    const api = {...createScope(), createScope, activeLayer, onLayerChange};
    if (process.env.NODE_ENV === 'development') {
      // 只在开发者主动检查时生成诊断，避免自动输出页面数据。
      api.inspect = async function() {
        const warnings = [];
        const state = await snapshot({}, warnings);
        return { state, warnings };
      };
      window.$pageState = api;
    }
    Vue.prototype.$pageState = Object.freeze(api);
  }
};
