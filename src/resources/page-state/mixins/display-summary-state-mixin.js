import BaseStateMixin from './base-state-mixin.js';
import {canReadDisplay, safeDisplayText} from '../display-policy.js';
import {isVisible} from '../state-filter.js';
import {sensitive, visibleText} from '../visible-text.js';

// 独立的展示信息按只读字段描述。单元格已由表格读取，不再重复生成字段。
export function displaySummary(vm, ctx, key, label, text) {
  if (ctx.inTable || !text || !canReadDisplay(vm)) return null;
  const config = vm.pageState || {};
  if (sensitive.test([config.key, config.description, vm.$vnode?.data?.model?.expression, label].join(' '))) return null;
  const value = Array.from(safeDisplayText(text)).slice(0, 500).join('');
  if (!value) return null;
  return {
    type: 'form', name: key + '_' + vm._uid, editable: false,
    children: [{type: 'filter', name: key, label: config.description || label, value, editable: false, capabilities: {}}]
  };
}

// 只处理本控件已展示的标签，不遍历浮层和未提交的编辑区。
function summary(key, label, read) {
  return {
    mixins: [BaseStateMixin],
    methods: {
      // 采集时不触发点击、联想搜索或引用详情查询。
      nlPageGetSelfState(ctx) {
        if (ctx.inTable || process.env.NODE_ENV !== 'development') return null;
        return displaySummary(this, ctx, key, this.$t(label), read(this, ctx));
      },
      // 标签内部的展示组件已合并。
      nlPageGetChildrenState() {
        return [];
      }
    }
  };
}

export const StatusStateMixin = summary('status', 'page.status', (vm, ctx) => visibleText(vm.$el, ctx));
export const BreadcrumbStateMixin = summary('path', 'page.path', (vm, ctx) =>
  Array.from(vm.$el.children).map(el => visibleText(el, ctx)).filter(Boolean).join(' / '));
export const ConditionTagsStateMixin = summary('conditions', 'page.condition', (vm, ctx) => visibleText(vm.$el, ctx));
export const ReferenceStateMixin = summary('references', 'page.referencecount', (vm, ctx) => {
  const count = vm.$el.querySelector('.reference-number');
  if (!count || !isVisible(count, ctx.visibility)) return '';
  return [vm.title, visibleText(count, ctx)].join(' ');
});
