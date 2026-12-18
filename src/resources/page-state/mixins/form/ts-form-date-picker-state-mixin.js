import {formatDate, parseDate} from 'neatlogic-ui/iview/components/date-picker/util';
import FormStateMixin, {fieldState, registerWriter} from './form-state-mixin.js';

// 使用面板同一格式解析并回读，拒绝自动进位的无效日期及不可选时间。
function parseChoice(vm, value) {
  const date = typeof value === 'string' ? parseDate(value, vm.getFormat) : null;
  if (!date || formatDate(date, vm.getFormat) !== value || vm.getDateOptions().disabledDate?.(date)) return null;
  const limits = vm.getTimeDisabledList(date);
  if ([vm.options, limits].some(rule => rule?.disabledHours?.includes(date.getHours()) ||
    rule?.disabledMinutes?.includes(date.getMinutes()) || rule?.disabledSeconds?.includes(date.getSeconds()))) return null;
  return date;
}

export default {
  mixins: [FormStateMixin],
  methods: {
    // 工具按面板显示格式填写，组件自行转换为业务要求的时间戳或字符串。
    nlPageGetSelfState(ctx) {
      const range = (this.type || 'date').endsWith('range');
      const multiple = this.multiple || range;
      const time = this.type === 'time' || this.type === 'timerange';
      const display = item => item instanceof Date ? formatDate(item, this.getPickerFormat) : item;
      const value = Array.isArray(this.currentValue) ? this.currentValue.map(display).filter(Boolean) : display(this.currentValue);
      const state = fieldState(this, 'date', value, ctx);
      if (!state) return null;
      state.multiple = multiple;
      state.inputType = this.type;
      state.format = this.getFormat;
      registerWriter(ctx, state, this, input => {
        const values = multiple ? input : [input];
        if (!Array.isArray(values) || !values.length || (range && values.length !== 2)) return null;
        const dates = values.map(item => parseChoice(this, item));
        if (dates.includes(null) || (range && dates[1] < dates[0])) return null;
        return () => {
          const selected = time ? values : dates;
          this.currentValue = multiple ? selected.slice() : selected[0];
          this.onChangeValue(input, 'time');
        };
      });
      return state;
    },
    // 仅投影日期文本，不返回绑定对象。
    nlPageProjectValue(value) {
      return {value: Array.isArray(value) ? value.filter(item => typeof item === 'string') : typeof value === 'string' ? value : ''};
    }
  }
};
