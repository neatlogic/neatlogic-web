import BaseStateMixin from '../base-state-mixin.js';

// 只解析必填声明，不执行校验器，也不读取规则中的请求参数或错误原文。
export function isRequiredField(field) {
  return !!field.required || (Array.isArray(field.validateList) && field.validateList.some(rule => rule === 'required' || rule?.name === 'required'));
}

// 空字符串和空集合表示未填写，零值及关闭状态均是有效输入。
function isFilled(value) {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return !!value.trim();
  return value !== null && value !== undefined;
}

// 包装项的敏感声明同样约束内部控件，避免单独查询控件时绕过限制。
function isSensitive(field) {
  for (let item = field; item; item = item.$parent) {
    const config = item.pageState || {};
    const name = item.name || item.$attrs?.name || item.$vnode?.data?.props?.name;
    const identifiers = [name, config.key].join(' ').replace(/[_-]/g, '');
    if (config.sensitive || config.ignore || item.type === 'password' || /password|passcode|pwd|secret|apikey|privatekey|token/i.test(identifiers)) return true;
  }
  return false;
}

// 只允许明确开放的简单值，选择器另行投影已选标识和显示名称。
export function fieldState(field, type, value, ctx) {
  const config = field.pageState || {};
  const name = field.name || field.$attrs?.name || field.$vnode?.data?.props?.name;
  if (field.isHidden || config.ignore || /token/i.test(name || '') || /token/i.test(config.key || '')) return null;
  const state = {
    type,
    capabilities: {},
    name: config.key || name,
    required: isRequiredField(field),
    filled: isFilled(value),
    editable: !field.disabled && !field.readonly,
    hasError: !!field.validMesage || field.isValidPass === false
  };
  if (config.includeValue === true) {
    if (isSensitive(field)) {
      ctx.warn('sensitive-value');
    } else if (field.nlPageProjectValue) {
      Object.assign(state, field.nlPageProjectValue(value));
    } else if (['boolean', 'string'].includes(typeof value) || Number.isFinite(value)) {
      state.value = value;
    }
  }
  return state;
}

// 写入目标只在本次调用的弱映射中保存，快照不包含函数或组件引用。
export function registerWriter(ctx, state, field, prepare) {
  if (process.env.NODE_ENV !== 'development' || !state || field.pageState?.writable !== true || field.pageState.includeValue !== true || isSensitive(field)) return;
  state.writable = !!state.name && state.editable;
  if (!state.writable) return;
  const actions = field.nlPageGetCapabilities?.() || {};
  state.capabilities = {
    setValue: true,
    searchOptions: typeof actions.searchOptions === 'function',
    selectOptions: typeof actions.selectOptions === 'function',
    resolveOptions: typeof actions.resolveOptions === 'function'
  };
  if (ctx.targets) ctx.targets.set(state, {field, prepare, actions});
}

export default {
  mixins: [BaseStateMixin],
  methods: {
    // 表单控件作为叶子节点，内部第三方组件不再重复采集。
    nlPageGetChildrenState() {
      return [];
    }
  }
};
