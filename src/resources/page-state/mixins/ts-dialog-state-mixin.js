import {collectDeclaredGroups} from '../declared-groups.js';
import BaseStateMixin from './base-state-mixin.js';
import { trackDialog } from '../state-collector.js';
import { isVisible } from '../state-filter.js';

// 仅登记实际渲染的层级变化，不写入 Vue 响应式数据。
const layers = new WeakMap();
function syncLayer(vm) {
  const previous = layers.get(vm);
  const element = vm.isShow && vm.nlPageGetStateLayerElement();
  if (!element) {
    if (layers.delete(vm)) trackDialog(vm, false);
  } else if (previous?.element !== element || previous.z !== vm.zindex) {
    layers.set(vm, {element, z: vm.zindex});
    trackDialog(vm, true);
  }
}

export default {
  mixins: [BaseStateMixin],
  // 独立创建的弹窗可能在挂载时就已打开。
  mounted() {
    syncLayer(this);
  },
  // 复用同一弹窗时，渲染结束后再检查真实面板。
  updated() {
    syncLayer(this);
  },
  // 被父页面直接移除时同样清除引用。
  beforeDestroy() {
    if (layers.delete(this)) trackDialog(this, false);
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
      if (process.env.NODE_ENV === 'development' && this.pageState?.loading) context.region.status = 'loading';
      if (process.env.NODE_ENV === 'development' && this.pageState?.relatedGraph) context.region.relatedGraph = this.pageState.relatedGraph;
      else collectDeclaredGroups(this, this.$refs.dialogContent || this.$refs.slider, context);
      return { type: 'dialog', dialogType: this.type, title: this.hasHeader ? this.title : '', visible: true, active: false };
    }
  }
};
