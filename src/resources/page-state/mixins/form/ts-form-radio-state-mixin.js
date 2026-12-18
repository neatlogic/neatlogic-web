import FormStateMixin, {fieldState, registerWriter} from './form-state-mixin.js';
import {stateText} from '../../state-filter.js';

// 只输出实际展示的选项标识和文案，不复制完整业务对象。
export function projectOption(vm, row) {
  const value = row[vm.valueName];
  const text = row[vm.textName];
  if (!(typeof value === 'string' || Number.isFinite(value) || typeof value === 'boolean') || text == null) return null;
  return {value, text: stateText(String(text))};
}

// 单选和复选只接受当前可选项，保留原始值类型和不可更改的已选项。
export function choiceState(vm, ctx, multiple) {
  const state = fieldState(vm, multiple ? 'checkbox' : 'radio', vm.currentValue, ctx);
  if (!state) return null;
  state.multiple = multiple;
  if (vm.isCustomValue) return state;
  const rows = vm.nodeList || [];
  const options = rows.filter(item => !item.disabled && !item._disabled).map(item => projectOption(vm, item)).filter(Boolean);
  const keys = options.map(item => item.value);
  if (!keys.length || new Set(keys).size !== keys.length) return state;
  registerWriter(ctx, state, vm, value => {
    const values = multiple ? value : [value];
    if (!Array.isArray(values) || new Set(values).size !== values.length) return null;
    const locked = multiple ? (vm.currentValue || []).filter(key => !keys.includes(key)) : [];
    if (locked.some(key => !values.includes(key)) || values.some(key => !keys.includes(key) && !locked.includes(key))) return null;
    return () => {
      vm.currentValue = multiple ? values.slice() : value;
      vm.onChangeValue(vm.currentValue);
    };
  });
  if (state.writable) {
    state.options = options;
    state.allowedValues = keys;
  }
  return state;
}

export default {
  mixins: [FormStateMixin],
  methods: {
    // 沿用单选组件的值与变更事件。
    nlPageGetSelfState(ctx) {
      return choiceState(this, ctx, false);
    }
  }
};
