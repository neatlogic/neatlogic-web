import BaseStateMixin from './base-state-mixin.js';
import {safeDisplayText} from '../display-policy.js';
import {sensitive} from '../visible-text.js';

export default {
  mixins: [BaseStateMixin],
  methods: {
    // 输入框内容可能尚未提交，仅说明当前输入，不调用搜索或开放填写。
    nlPageGetSelfState() {
      const config = this.pageState || {};
      if (process.env.NODE_ENV !== 'development' || config.ignore || config.sensitive || config.readable === false || config.includeValue === false) return null;
      if (sensitive.test([config.key, config.description, this.placeholder, this.$vnode?.data?.model?.expression].join(' '))) return null;
      const value = safeDisplayText(this.currentValue).slice(0, 500);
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
