import BaseStateMixin from '../base-state-mixin.js';
import { isRequiredField } from './form-state-mixin.js';

export default {
  mixins: [BaseStateMixin],
  methods: {
    // 配置式插槽由所属表单提供状态，独立表单项只提供名称、标签和约束。
    nlPageGetSelfState(ctx) {
      if (/token/i.test(this.name || '')) return null;
      let state = { type: 'form-item', name: this.name };
      if (this.type === 'slot' && this.$parent.nlPageGetSlotFieldState) {
        state = this.$parent.nlPageGetSlotFieldState(this.name, ctx);
        if (!state) return null;
      }
      state.label = this.label;
      state.required = isRequiredField(this);
      state.editable = state.editable !== false && !this.disabled && !this.readonly;
      if (!state.editable && state.writable) state.writable = false;
      state.hasError = !!this.validateMessage;
      return state;
    },
    // 单一控件继承外层说明。复合插槽保留多个子字段，忽略掉被隐藏的空壳项。
    nlPageMergeState(self, children) {
      if (!children.length) return self.type === 'slot' ? self : null;
      const field = children[0];
      if (children.length === 1 && field.capabilities) {
        // 保留本次快照字段对象，写入时可定位到实际控件。
        if (!self.editable && field.writable) field.writable = false;
        return Object.assign(field, {
          name: field.name || self.name,
          label: self.label || field.label,
          required: self.required || field.required,
          editable: self.editable && field.editable,
          hasError: self.hasError || field.hasError
        });
      }
      return { ...self, children };
    }
  }
};
