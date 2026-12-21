import {collectDeclaredGroups} from '../declared-groups.js';
import BaseStateMixin from './base-state-mixin.js';
import {isVisible, stateText} from '../state-filter.js';

// 只使用明确的标签或工具栏中紧邻控件的短文本，不读取其他控件正文。
function nearbyLabel(field, ctx) {
  const wrapper = field.$el.closest('.action-item') || field.$el;
  const label = wrapper.previousElementSibling;
  if (!label || label.childElementCount || !label.matches('label, .action-item') || !isVisible(label, ctx.visibility)) return '';
  const text = stateText(label.textContent);
  return text.length <= 40 ? text : '';
}

// 重名时尝试完整静态路径，仍有歧义的字段留在容器中，不交给填写工具。
function duplicateNames(fields) {
  const seen = new Set();
  const repeated = new Set();
  for (const field of fields) {
    if (seen.has(field.name)) repeated.add(field.name);
    seen.add(field.name);
  }
  return repeated;
}

export default {
  mixins: [BaseStateMixin],
  methods: {
    // 仅解析静态点路径；动态下标和循环变量不能作为填写地址。
    nlPageDescribeStandalone(field, ctx) {
      const data = field.$vnode?.data || {};
      const path = data.model?.expression || '';
      if (data.refInFor || (path && !/^[a-zA-Z_$][\w$]*(\.[a-zA-Z_$][\w$]*)*$/.test(path))) return null;
      const explicit = field.pageState?.key || field.name || field.$attrs?.name;
      const name = stateText(explicit || path.split('.').pop() || data.ref);
      if (!name) return null;
      const label = field.pageState?.description || field.label || nearbyLabel(field, ctx) || field.placeholder || name;
      return {name, label: stateText(label), path: explicit ? '' : path};
    },
    // 仅重组当前快照，保留字段对象及其弱映射中的写入能力。
    nlPageMergeState(self, children, ctx) {
      collectDeclaredGroups(this, this.$el, ctx);
      const fields = children.filter(node => ctx.standalone?.has(node));
      if (fields.length) {
        const repeated = duplicateNames(fields);
        for (const field of fields) {
          if (repeated.has(field.name)) field.name = ctx.standalone.get(field) || field.name;
        }
        const ambiguous = duplicateNames(fields);
        const accepted = new Set();
        for (const field of fields) {
          if (ambiguous.has(field.name)) {
            field.writable = false;
            ctx.warn('duplicate-name', field.name);
          } else {
            accepted.add(field);
          }
        }
        if (accepted.size) {
          children = children.filter(node => !accepted.has(node));
          children.unshift({type: 'form', name: 'virtualForm_' + this._uid, editable: true, children: [...accepted]});
        }
      }
      if (children.length) self.children = children;
      return self;
    },
    // 记录当前布局，忽略宽度测量和拖动过程等框架内部状态。
    nlPageGetSelfState(ctx) {
      const config = this.pageState;
      if (config) {
        // 语义与读写能力分离，容器声明仅约束自己的子树。
        const meta = ctx.region;
        for (const key of ['title', 'description', 'viewMode']) {
          if (!meta[key] && config[key]) meta[key] = stateText(config[key]);
        }
        if (config.chartScope && !ctx.formsOnly) {
          // 当前作用域随组件出栈还原，不能把同层其他容器登记到该画布。
          ctx.chartScope = config.chartScope;
          if (!meta.chartScopes) meta.chartScopes = [];
          meta.chartScopes.push(config.chartScope);
        }
        if (config.loading) meta.status = 'loading';
        else if (config.unavailable) meta.status = 'unavailable';
        else if (config.available === false) meta.status = 'unsupported';
        if (config.mode === 'readonly') ctx.readonly = true;
      }
      return {
        type: 'container',
        mode: this.mode,
        headerVisible: !this.hideHeader,
        siderVisible: !!this.$slots.sider && !this.siderHide,
        rightVisible: !!this.$slots.right && !this.rightSiderHide
      };
    }
  }
};
