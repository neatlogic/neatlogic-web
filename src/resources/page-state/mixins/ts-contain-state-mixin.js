import BaseStateMixin from './base-state-mixin.js';

export default {
  mixins: [BaseStateMixin],
  methods: {
    // 记录当前布局，忽略宽度测量和拖动过程等框架内部状态。
    nlPageGetSelfState() {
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
