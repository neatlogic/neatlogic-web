import FormStateMixin from './form-state-mixin.js';
import {choiceState} from './ts-form-radio-state-mixin.js';

export default {
  mixins: [FormStateMixin],
  methods: {
    // 复选值使用独立数组，避免快照跟随表单变化。
    nlPageProjectValue(value) {
      return {value: (value || []).filter(key => typeof key === 'string' || Number.isFinite(key) || typeof key === 'boolean')};
    },
    // 一次提交整组选择，避免中间状态触发联动。
    nlPageGetSelfState(ctx) {
      return choiceState(this, ctx, true);
    }
  }
};
