import BaseStateMixin from '@/resources/page-state/mixins/base-state-mixin.js';

// 仅记录权限面板上实际渲染的分组与勾选状态，不包含人员、角色和授权来源。
export default {
  mixins: [BaseStateMixin],
  methods: {
    // 勾选状态与复选框共享合并结果；只读和继承权限均不可编辑。
    nlPageGetSelfState() {
      const readonly = this.isReadOnly();
      const groups = (this.authList || []).map(group => {
        const selected = new Set(this.displayAuthSelectList[group.name] || []);
        return {
          name: group.name,
          label: group.displayName,
          permissions: (group.authVoList || []).map(auth => ({
            name: auth.name,
            label: auth.displayName,
            checked: selected.has(auth.name),
            editable: !readonly && !this.isDisabled(auth, group.name)
          }))
        };
      });
      return {type: 'authorization', groups};
    },
    // 授权面板已描述所有权限，跳过内部复选框及提示组件。
    nlPageGetChildrenState() {
      return [];
    }
  }
};
