import FormStateMixin, { fieldState, registerWriter } from './form-state-mixin.js';

export default {
  mixins: [FormStateMixin],
  methods: {
    // 保留开关实际使用的布尔、数值或字符串类型。
    nlPageGetSelfState(ctx) {
      const state = fieldState(this, 'switch', this.currentValue, ctx);
      registerWriter(ctx, state, this, async value => {
        if (!state.allowedValues.includes(value)) return null;
        await this.handleBeforeChange();
        return () => {
          this.currentValue = value;
          this.onChangeValue();
        };
      });
      if (state?.writable) {
        state.allowedValues = [this.falseValue, this.trueValue];
        state.falseValue = this.falseValue;
        state.trueValue = this.trueValue;
      }
      return state;
    }
  }
};
