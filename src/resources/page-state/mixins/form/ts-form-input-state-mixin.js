import FormStateMixin, { fieldState, registerWriter } from './form-state-mixin.js';

export default {
  mixins: [FormStateMixin],
  methods: {
    // 直接读取控件当前输入，避免丢失尚未提交到父表单的编辑。
    nlPageGetSelfState(ctx) {
      const state = fieldState(this, 'input', this.currentValue, ctx);
      if (!state) return null;
      state.inputType = this.type || 'text';
      if (this.maxlength != null && this.maxlength !== '' && Number.isFinite(Number(this.maxlength))) {
        state.maxlength = Number(this.maxlength);
      }
      if (Number.isFinite(this.min)) state.min = this.min;
      if (Number.isFinite(this.max)) state.max = this.max;
      if (['text', 'email', 'tel', 'textarea'].includes(state.inputType)) {
        registerWriter(ctx, state, this, value => {
          if (typeof value !== 'string' || (state.maxlength > 0 && value.length > state.maxlength)) return null;
          return () => {
            this.currentValue = value;
            this.onChangeValue();
          };
        });
      }
      return state;
    }
  }
};
