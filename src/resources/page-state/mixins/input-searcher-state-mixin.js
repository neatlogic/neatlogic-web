import {isVisible} from '../state-filter.js';
import BaseStateMixin from './base-state-mixin.js';
import {canReadDisplay, safeDisplayText} from '../display-policy.js';
import {sensitive} from '../visible-text.js';

const InputSearcherStateMixin = {
  mixins: [BaseStateMixin],
  methods: {
    // 从已绑定的输入值读取，不执行搜索回调。
    nlPageGetSearchText() {
      return this.currentValue;
    },
    // 输入框内容可能尚未提交，仅说明当前输入，不调用搜索或开放填写。
    nlPageGetSelfState(ctx) {
      const config = this.pageState || {};
      if (process.env.NODE_ENV !== 'development' || config.ignore || config.sensitive || config.readable === false || config.includeValue === false) return null;
      if (sensitive.test([config.key, config.description, this.placeholder, this.$vnode?.data?.model?.expression].join(' '))) return null;
      const value = safeDisplayText(this.nlPageGetSearchText(ctx)).slice(0, 500);
      if (!value) return null;
      return {
        type: 'form', name: 'search_' + this._uid, editable: false,
        children: [{type: 'filter', name: 'keyword', label: config.description || this.placeholder || this.$t('page.keyword'), value, editable: false, capabilities: {}}]
      };
    },
    // 不读取内部输入控件和前缀插槽。
    nlPageGetChildrenState() {
      return [];
    }
  }
};

export default InputSearcherStateMixin;

export const DebounceSearchStateMixin = {
  mixins: [InputSearcherStateMixin],
  methods: {
    // 防抖组件不保存关键字，只读取当前显示的普通输入框。
    nlPageGetSearchText(ctx) {
      const input = this.$el.querySelector('input');
      if (!canReadDisplay(this) || !isVisible(input, ctx.visibility) || sensitive.test(this.search) || !['text', 'search'].includes(input.type)) return '';
      return input.value;
    }
  }
};
