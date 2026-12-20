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
function isSensitive(field, label) {
  for (let item = field; item; item = item.$parent) {
    const config = item.pageState || {};
    const name = item.name || item.$attrs?.name || item.$vnode?.data?.props?.name;
    const identifiers = [name, config.key, item.label, label, item.$vnode?.data?.model?.expression].join(' ').replace(/[_-]/g, '');
    if (config.sensitive || config.ignore || item.type === 'password' || /password|passwd|passcode|pwd|secret|credential|apikey|privatekey|token|密码|密钥|令牌|口令/i.test(identifiers)) return true;
  }
  return false;
}

// 仅由最近的容器组织独立控件，不穿过真实表单、弹窗或其他状态组件。
function standaloneField(field, ctx) {
  if (process.env.NODE_ENV !== 'development') return null;
  for (let vm = field.$parent; vm; vm = vm.$parent) {
    if (vm.nlPageDescribeStandalone) return vm.nlPageDescribeStandalone(field, ctx);
    if (vm.$options.pageStateProvider && !vm.$options.nlPageTable && vm.$options.name !== 'TsFormItem') break;
  }
  return null;
}

// 仅开发环境对可定位的表单和容器字段开放默认读写。
function defaultAccess(field, standalone, reading = false) {
  if (process.env.NODE_ENV !== 'development' || !field.$parent || (!reading && (field.disabled || field.readonly))) return false;
  // 配置式表单通过 render 的 props 传入名称，未声明 name 属性的组件仅可据此读取。
  const name = field.name || field.$attrs?.name || field.pageState?.key || (reading && field.$vnode?.data?.props?.name);
  if (!standalone && !name) return false;
  for (let vm = field.$parent; vm; vm = vm.$parent) {
    if ((!reading && (vm.disabled || vm.readonly)) || vm.pageState?.includeValue === false) return false;
    if (vm.nlPageGetSlotFieldState || (standalone && vm.nlPageDescribeStandalone)) return true;
  }
  return false;
}

// 只投影简单值，选择器另行投影已选标识和显示名称。
export function fieldState(field, type, value, ctx) {
  const config = field.pageState || {};
  const name = field.name || field.$attrs?.name || field.$vnode?.data?.props?.name;
  if (field.isHidden || config.ignore || /token/i.test(name || '') || /token/i.test(config.key || '')) return null;
  const standalone = standaloneField(field, ctx);
  if (standalone && /token/i.test(field.$vnode?.data?.model?.expression || standalone.name)) return null;
  const state = {
    type,
    capabilities: {},
    name: config.key || name || standalone?.name,
    required: isRequiredField(field),
    filled: isFilled(value),
    editable: !field.disabled && !field.readonly,
    hasError: !!field.validMesage || field.isValidPass === false
  };
  if (standalone) {
    state.label = standalone.label;
    if (!ctx.standalone) ctx.standalone = new WeakMap();
    ctx.standalone.set(state, standalone.path);
  }
  if (config.includeValue === true || (config.includeValue == null && defaultAccess(field, standalone, true))) {
    if (isSensitive(field, state.label)) {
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
  if (ctx.readonly || process.env.NODE_ENV !== 'development' || !state || isSensitive(field, state.label)) return;
  const config = field.pageState || {};
  if (config.writable === false || config.includeValue === false) return;
  if (!(config.writable && config.includeValue) && !defaultAccess(field, ctx.standalone?.has(state))) return;
  for (let vm = field.$parent; vm; vm = vm.$parent) {
    if (vm.pageState?.writable === false || vm.pageState?.includeValue === false) return;
  }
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
