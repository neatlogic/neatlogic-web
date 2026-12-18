import BaseStateMixin from './base-state-mixin.js';
import {displayText, readableColumn} from '../display-policy.js';

// 只使用搜索器已经回显的标签，不读取请求参数或下拉面板中的草稿。
export default {
  mixins: [BaseStateMixin],
  methods: {
    // 查询条件作为只读字段参与页面理解，不向模型开放搜索操作。
    nlPageGetSelfState() {
      if (process.env.NODE_ENV !== 'development' || this.pageState?.sensitive || this.pageState?.readable === false) return null;
      const children = [];
      for (const [name, value] of Object.entries(this.totalText || {})) {
        const item = (this.searchList || []).find(entry => entry.name === name);
        if (item?.isHidden || item?.pageState?.ignore || item?.pageState?.sensitive || item?.pageState?.includeValue === false) continue;
        const label = this.getLabel(name);
        if (!readableColumn(name, label, item?.type, item?.pageState?.includeValue, item?.pageState?.includeValue !== true)) continue;
        const text = (Array.isArray(value) ? value : [value]).filter(v => ['string', 'number', 'boolean'].includes(typeof v))
          .map(displayText).filter(Boolean).join(', ').slice(0, 500);
        if (text) children.push({type: 'filter', name, label, value: text, editable: false, capabilities: {}});
      }
      return children.length ? {type: 'form', name: 'filters_' + this._uid, editable: false, children} : null;
    },
    // 不重复遍历内部表单，避免未提交的搜索条件成为写入目标。
    nlPageGetChildrenState() {
      return [];
    }
  }
};
