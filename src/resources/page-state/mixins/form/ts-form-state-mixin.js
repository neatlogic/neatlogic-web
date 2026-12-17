import BaseStateMixin from '../base-state-mixin.js';
import { fieldState, registerWriter } from './form-state-mixin.js';

export default {
  mixins: [BaseStateMixin],
  methods: {
    // 表单只描述自身，字段按实际挂载的子组件采集，避免 getFormValue 回写表单数据。
    nlPageGetSelfState() {
      if (this.isHidden) return null;
      return { type: 'form', editable: !this.readonly && !this.disabled };
    },
    // 插槽不一定有内置控件，通过表单项名称读取当前声明，禁止抓取插槽正文。
    nlPageGetSlotFieldState(name, ctx) {
      const item = this.getItemByName(name);
      if (!item || item.type !== 'slot') return null;
      const state = fieldState(item, 'slot', item.value, ctx);
      if (state && item.pageState?.description) state.description = item.pageState.description;
      // 仅支持显式声明枚举且直接绑定 item.value 的插槽。
      const choices = item.pageState?.allowedValues;
      if (Array.isArray(choices) && choices.length && choices.every(v => typeof v === 'string' || Number.isFinite(v) || typeof v === 'boolean')) {
        registerWriter(ctx, state, item, value => {
          if (!choices.includes(value)) return null;
          return () => this.$set(item, 'value', value);
        });
        if (state?.writable) state.allowedValues = choices.slice();
      }
      return state;
    }
  }
};
