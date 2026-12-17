import { createOptionScope } from './option-scope.js';
import { fillForm, searchOptions } from './fill-form.js';
import { collectPage } from './state-collector.js';

export default {
  // 路由在公共插件之后初始化，每次调用都读取最新实例。
  install(Vue) {
    async function snapshot(options, warnings, targets) {
      await Vue.nextTick();
      const router = Vue.prototype.$tsrouter;
      return collectPage(router && router.currentRoute, options, warnings, targets);
    }
    const api = {
      // 获取无数据绑定的页面快照。
      getState(options) {
        return snapshot(options);
      }
    };
    if (process.env.NODE_ENV === 'development') {
      // 仅开发环境提供自动填写，调用方不能指定组件实例或执行方法。
      const createScope = () => {
        const scope = createOptionScope(() => Vue.prototype.$tsrouter?.currentRoute);
        return Object.freeze({
          getState: api.getState,
          fillForm: (name, values, isCurrent) => fillForm(snapshot, scope, name, values, isCurrent),
          searchOptions: (form, field, keyword) => searchOptions(snapshot, scope, form, field, keyword)
        });
      };
      Object.assign(api, createScope(), {createScope});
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
