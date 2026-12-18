import FormStateMixin, {fieldState, registerWriter} from './form-state-mixin.js';

export default {
  mixins: [FormStateMixin],
  methods: {
    // 只采集可编辑的代码正文，排除只读范例、预览和加载中的编辑器。
    nlPageGetSelfState(ctx) {
      if (this.isLoading || this.disabled || this.readonly || this.isReadOnly || this.cmOptions.readOnly || this.config?.readOnly) return null;
      // 匿名同步绑定没有可验证的字段语义，需由调用方声明标识。
      if (!this.pageState?.key && !this.$attrs.name && !this.$vnode?.data?.model?.expression) return null;
      const state = fieldState(this, 'codemirror', this.currentValue ?? '', ctx);
      if (!state) return null;
      const mode = this.config?.mode || this.codeMode;
      if (typeof mode === 'string') state.codeMode = mode;
      // 通过原组件的 currentValue 传播 change 和 update:value，不重复发事件。
      if (this.$listeners['update:value'] || this.$listeners.change) {
        registerWriter(ctx, state, this, value => {
          if (typeof value !== 'string') return null;
          return () => {
            this.currentValue = value;
          };
        });
      }
      return state;
    }
  }
};
