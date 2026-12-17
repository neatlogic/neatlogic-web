import { collectChildren, collectComponent, describeState } from '../state-collector.js';

// 仅由支持状态描述的组件局部接入，不给全局 Vue 实例注入同名方法。
export default {
  pageStateProvider: true,
  props: {
    pageState: Object
  },
  methods: {
    // 直接调用创建独立快照，递归调用沿用当前采集上下文。
    nlPageGetState(context) {
      return context ? describeState(this, context) : collectComponent(this);
    },
    // 专属 Mixin 可以补充白名单属性，或返回 null 排除整个子树。
    nlPageGetSelfState() {
      return { type: this.$options.name };
    },
    // 叶子组件可覆盖本方法，避免采集内部实现控件。
    nlPageGetChildrenState(context) {
      return collectChildren(this, context);
    },
    // 字段包装器可覆盖此方法，将标签和控件合并成单个语义节点。
    nlPageMergeState(self, children) {
      if (children.length) self.children = children;
      return self;
    }
  }
};
