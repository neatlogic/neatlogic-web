import BaseStateMixin from './base-state-mixin.js';
import {canReadDisplay, safeDisplayText} from '../display-policy.js';
import {isVisible} from '../state-filter.js';
import {sensitive, visibleText} from '../visible-text.js';

// 只沿实际渲染的列表项建立父子关系。折叠分支即使保留在 DOM 中也不参与采集。
function displayList({item, label, selected, expanded, content, key = 'name'}) {
  return {
    mixins: [BaseStateMixin],
    nlPageTable: true,
    nlPageContentSelector: content,
    methods: {
      // 列表使用表格协议，共享活动层、行数和字节预算。导航高亮只描述所在位置，不改变其他表格的勾选范围。
      nlPageGetSelfState(ctx) {
        const config = this.pageState || {};
        const policy = config.columns;
        const allows = name => policy === undefined || (Array.isArray(policy) ? policy.includes(name) : policy?.[name] === true);
        if (ctx.region.status || config.sensitive || config.readable === false || config.includeValue === false ||
          !allows(key) || sensitive.test([config.key, config.description, this.textName, this.propKey?.name].join(' '))) return null;
        if (config.loading || this.loading || this.loaded === false) {
          ctx.region.status = 'loading';
          return null;
        }
        if (!canReadDisplay(this)) return null;
        const showSelection = selected && allows('selected');
        const table = {
          type: 'table', scope: 'currentPage', currentPage: this.currentPage, pageSize: this.pageSize,
          columns: [this.$t('page.' + key)], loadedCount: 0, selectedCount: 0, includedCount: 0, truncated: false, rows: []
        };
        if (showSelection) table.columns.push(this.$t('page.selected'));
        const numbers = new Map();
        for (const el of this.$el.querySelectorAll(item)) {
          if (el.closest('.is-folded,.tree-ghost,[aria-hidden="true"],[data-page-ignore]') || !isVisible(el, ctx.visibility)) continue;
          // 步骤正文有独立的表单语义，即使标题为空或被过滤也应保留其原有能力。
          if (content) {
            const body = el.querySelector(':scope > ' + content);
            if (body) ctx.inTable.add(body);
          }
          const cell = el.querySelector(label);
          if (!cell || !isVisible(cell, ctx.visibility)) continue;
          const rowNumber = ++table.loadedCount;
          if (rowNumber > 50) continue;
          const chars = Array.from(safeDisplayText(visibleText(cell, ctx)));
          if (!chars.length) continue;
          if (chars.length > 500) table.truncated = true;
          const row = {rowNumber, values: [chars.slice(0, 500).join('')]};
          if (showSelection) row.values.push(this.$t(selected(el) ? 'page.yes' : 'page.no'));
          if (expanded) row.expanded = expanded(el);
          const parent = el.parentElement.closest(item);
          if (numbers.has(parent)) row.parentRowNumber = numbers.get(parent);
          numbers.set(el, rowNumber);
          table.rows.push(row);
        }
        table.includedCount = table.rows.length;
        table.truncated = table.truncated || table.loadedCount > table.includedCount;
        if (this.rowNum != null) table.total = Number(this.rowNum) || 0;
        return table.includedCount ? table : null;
      },
      // 节点递归由列表自身处理，控制区和子树不再各自生成快照。
      nlPageGetChildrenState() {
        return [];
      }
    }
  };
}

// 两种拖动树共用 NodeList 的标题结构，排除右侧动作区和懒加载占位。
export const TreeStateMixin = displayList({
  item: '.tree > .tree-node',
  label: ':scope > .tree-node-content > .node-left > div',
  expanded: el => !!el.querySelector(':scope > .subtree:not(.is-folded) > .tree-node')
});
export const ZtreeStateMixin = displayList({
  item: 'li[treenode]',
  label: ':scope > a > .node_name',
  selected: el => !!el.querySelector(':scope > a.curSelectedNode'),
  expanded: el => !!el.querySelector(':scope > .switch[class*="_open"]')
});
export const ResourceTreeStateMixin = displayList({
  item: '.common-resource-type-tree-main .ivu-tree-children > li',
  label: ':scope > .ivu-tree-title',
  selected: el => !!el.querySelector(':scope > .ivu-tree-title-selected'),
  expanded: el => !!el.querySelector(':scope > .ivu-tree-arrow-open')
});
export const UlListStateMixin = displayList({
  item: 'div.radius-sm',
  label: ':scope > .ivu-cell > .ivu-cell-item > .ivu-cell-main > .ivu-cell-title',
  selected: el => el.classList.contains('bg-selected')
});
export const StepListStateMixin = displayList({
  item: ':scope > .ts-step-list-item',
  key: 'title',
  label: ':scope > .flex-start > .ts-step-list-header > .ts-step-list-title',
  expanded: el => el.classList.contains('is-expanded'),
  content: '.ts-step-list-content'
});
