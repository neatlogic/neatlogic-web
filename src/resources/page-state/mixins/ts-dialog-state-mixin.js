import BaseStateMixin from './base-state-mixin.js';
import { trackStandaloneDialog } from '../state-collector.js';
import { isVisible } from '../state-filter.js';

export default {
  mixins: [BaseStateMixin],
  // 独立创建的弹窗可能在挂载时就已打开。
  mounted() {
    trackStandaloneDialog(this, this.isShow);
  },
  // 被父页面直接移除时同样清除引用。
  beforeDestroy() {
    trackStandaloneDialog(this, false);
  },
  methods: {
    // transfer 会移动内容而保留外壳，层级以真正的遮罩或侧滑面板为准。
    nlPageGetStateLayerElement() {
      const { slider, dialogContent } = this.$refs;
      if (slider) return this.hasMask ? slider.parentElement : slider;
      return dialogContent && dialogContent.closest('.tsmodal-wrap');
    },
    // 只描述可见弹窗，不采集弹窗正文或按钮回调。
    nlPageGetSelfState(context) {
      if (!this.isShow || !isVisible(this.nlPageGetStateLayerElement(), context.visibility)) return null;
      return { type: 'dialog', dialogType: this.type, title: this.hasHeader ? this.title : '', visible: true, active: false };
    }
  },
  watch: {
    // $createDialog 关闭时可能仅改变 isShow，并不销毁根实例。
    isShow(visible) {
      trackStandaloneDialog(this, visible);
    }
  }
};
