import BaseStateMixin from '@/resources/page-state/mixins/base-state-mixin.js';
import {canReadDisplay} from '@/resources/page-state/display-policy.js';
import {isVisible} from '@/resources/page-state/state-filter.js';
import {dataState} from './data-source.js';
import {describeFields, scalar} from './fields.js';
import {getProvider} from './providers/index.js';

// 没有业务身份时只在当前挂载实例内比较，避免同名页面或重载后复用旧版明细。
const temporaryOwners = new WeakMap();
function ownerOf(vm) {
  const host = vm.$vnode?.context || vm;
  if (!temporaryOwners.has(host)) temporaryOwners.set(host, vm.$utils.setUuid());
  return temporaryOwners.get(host);
}

export default {
  mixins: [BaseStateMixin],
  nlPageChart: true,
  methods: {
    // 只登记组件引用，待框架选定活动区域后读取。网格和业务身份分别传递。
    nlPageChartSource(context) {
      if (!canReadDisplay(this) || !this.widget) return;
      const scope = context.chartScope;
      const editing = scope?.editing === true;
      if (this.mode === 'edit' && !editing) return;
      const {uuid, name, type, x, y, w, h, _selected} = this.widget;
      if (!scalar(type) || typeof type !== 'string' || type.length > 64) return;
      const base = {type, title: scalar(name) || '', selected: !!_selected, source: 'none'};
      if ([x, y, w, h].every(Number.isInteger) && x >= 0 && y >= 0 && w > 0 && h > 0) base.grid = {x, y, w, h};
      return {
        key: uuid, order: this.pageState?.order, owner: scope?.objectKey ?? ownerOf(this), base,
        collect: () => this.nlPageGetSelfState(context, editing)
      };
    },
    // 每次只消费已完成的渲染结果。不可确定归属时保留配置，跳过全部数值。
    nlPageGetSelfState(context, editing) {
      const definition = this.widgetComponent;
      const read = getProvider(definition);
      if (!read) return {status: 'unavailable'};
      if (definition.needData === false) return {source: 'none', status: 'display'};
      const chart = this.$refs.chart;
      const status = chart && !this.isLoading && isVisible(chart.$el, context.visibility) ? dataState(chart) : 'loading';
      const headers = ['ready', 'empty'].includes(status) ? chart.tableData?.theadList : [];
      const {config, fields} = describeFields(this.widget, definition, headers || [], editing, this.pageState?.chartPolicy || definition.chartPolicy);
      let source = ['dynamic', 'static'].includes(this.widget.dataType) ? this.widget.dataType : 'none';
      if (status === 'sample') source = 'sample';
      const result = {source, config, status};
      if (status !== 'ready') return result;
      return {...result, ...read({chart, fields, context})};
    },
    // 仅给自定义模板内部的独立控件提供显示标签，不向页面登记虚拟表单。
    nlPageDescribeStandalone(field, context) {
      if (!context.inChart) return null;
      const name = field.pageState?.key || field.name || field.$attrs?.name || field.$vnode?.data?.model?.expression;
      const label = scalar(field.pageState?.description || field.label || field.$attrs?.label || field.placeholder || this.$t('page.value'));
      return label ? {name: name || label, label} : null;
    },
    // 由类型策略控制递归，禁止重复采集模板内容。
    nlPageGetChildrenState() {
      return [];
    }
  }
};
