import TsTableStateMixin from './ts-table-state-mixin.js';
import {safeDisplayText} from '../display-policy.js';

export default {
  mixins: [TsTableStateMixin],
  methods: {
    // 简表按声明顺序直接渲染所有列，没有固定列副本或拖动包装。
    nlPageGetColumnList() {
      return this.theadList || [];
    },
    // 只定位本组件的主表体，避免取到插槽中的嵌套表格。
    nlPageGetBody() {
      return {element: this.$el.querySelector(':scope > .tstable-container > div > table > tbody.tbody-main'), list: this.tbodyList};
    },
    // 简表没有勾选机制。
    nlPageGetSelection() {
      return new Set();
    },
    // 无分页信息时不把默认的零误报为总记录数。
    nlPageGetSelfState(ctx) {
      const table = TsTableStateMixin.methods.nlPageGetSelfState.call(this, ctx);
      if (table && this.rowNum == null) delete table.total;
      return table;
    },
    // 自定义插槽仍需过滤联系方式等敏感展示内容。
    nlPageGetCellText(...args) {
      return safeDisplayText(TsTableStateMixin.methods.nlPageGetCellText.call(this, ...args));
    }
  }
};
