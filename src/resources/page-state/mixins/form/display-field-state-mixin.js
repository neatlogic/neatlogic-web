import {displaySummary} from '../display-summary-state-mixin.js';
import FormStateMixin, {fieldState} from './form-state-mixin.js';
import {canReadDisplay, safeDisplayText} from '../../display-policy.js';
import {sensitive, visibleText} from '../../visible-text.js';

// 仅使用已回显的短文本，拒绝把选项对象、主键、查询条件或编辑器文档直接序列化。
function displayText(value) {
  if (!['string', 'number', 'boolean'].includes(typeof value)) return '';
  return Array.from(safeDisplayText(value)).slice(0, 500).join('');
}

// 复用真实表单和虚拟表单的定位与敏感检查。只投影展示值，不注册填写或选项能力。
function displayField(type, read, {requiresConsent = false, multiple = false, fallbackLabel} = {}) {
  return {
    mixins: [FormStateMixin],
    methods: {
      // 没有授权正文的编辑器只传填写状态，避免将脚本、文档和附件地址作为普通输入传出。
      nlPageGetSelfState(ctx) {
        const config = this.pageState || {};
        if (!canReadDisplay(this) ||
          this.isLoading || this.editorLoading || this.loadError || sensitive.test([config.description, this.textName, this.placeholder].join(' '))) return null;
        const value = requiresConsent && config.includeValue !== true ? this.value : read(this, ctx);
        const state = fieldState(this, type, value, ctx);
        if (!state) return null;
        // 仅绑定 :value 的独立时间过滤器没有表单地址，仍可描述当前显示的时间范围。
        if (fallbackLabel && !state.name && !this.$vnode?.data?.model && !this.$vnode?.data?.refInFor) {
          return displaySummary(this, ctx, type, this.$t(fallbackLabel), value);
        }
        state.writable = false;
        if (this.isReadOnly || this.config?.readOnly || this.showType === 'read') state.editable = false;
        if (multiple) state.multiple = !!this.multiple;
        return state;
      },
      // 多选按显示顺序保留路径，单选保持标量。空值不回退到原始绑定。
      nlPageProjectValue(value) {
        if (requiresConsent && this.pageState?.includeValue !== true) return {};
        const values = (Array.isArray(value) ? value : [value]).slice(0, 50).map(displayText).filter(Boolean);
        if (!values.length) return {};
        return {displayValue: multiple && this.multiple ? values : values[0]};
      }
    }
  };
}

export const TreeSelectStateMixin = displayField('tree', vm =>
  vm.selectedList.map(item => vm.showPath && !vm.multiple ? item._path : item[vm.textName]), {multiple: true});
export const CascadeStateMixin = displayField('cascade', vm => vm.selectedList.map(item => item._pathLabel), {multiple: true});
// renderFormat 会改写 labels，直接使用组件上一次渲染的结果。
export const CascaderStateMixin = displayField('cascader', vm => vm.currentValue.length ? vm.labels : '');
export const TimeSelectStateMixin = displayField('timeselect', vm => vm.showText, {fallbackLabel: 'page.timerange'});
export const PoptipSelectStateMixin = displayField('select', vm => vm.disabled || vm.selectValue ? vm.showName(vm.disabled ? vm.value : vm.selectValue) : '');
export const QuartzStateMixin = displayField('quartz', (vm, ctx) =>
  Array.from(vm.$el.querySelectorAll('.cron-controller .pl-xs')).map(el => visibleText(el, ctx)).join(' '));

// 富文本取实际展示的纯文本，禁止读取 HTML 或调用编辑器的导出、保存逻辑。
export const CkeditorStateMixin = displayField('ckeditor', (vm, ctx) => {
  const content = vm.$el.querySelector('.ckeditor-readonly-content-box, .ck-editor__editable');
  return content && vm.currentValue ? visibleText(content, ctx) : '';
}, {requiresConsent: true});
export const MonacoStateMixin = displayField('monaco', vm => vm.currentValue, {requiresConsent: true});
export const MarkdownStateMixin = displayField('markdown', vm => vm.getMarkdown(), {requiresConsent: true});
export const DslStateMixin = displayField('dsl', vm => vm.valueLocal, {requiresConsent: true});
