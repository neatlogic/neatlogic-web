import BaseStateMixin from '@/resources/page-state/mixins/base-state-mixin.js';

// 页面仅描述所处的业务步骤，当前用户的身份和路由参数不进入快照。
export default {
  mixins: [BaseStateMixin],
  methods: {
    // 新增向导和编辑页签使用相同的基本信息、授权步骤名称。
    nlPageGetSelfState() {
      const state = {
        type: 'page',
        name: 'user-addview-test',
        title: this.pageTitle,
        mode: 'create',
        currentStep: this.stepList[this.current]
      };
      if (this.uuid) {
        state.mode = this.readonly ? 'readonly' : 'edit';
        state.currentTab = this.tabsName;
        state.currentStep = this.stepList[this.tabsName === 'auth' ? 1 : 0];
      }
      return state;
    }
  }
};
