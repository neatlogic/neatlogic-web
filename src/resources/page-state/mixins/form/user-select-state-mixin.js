import FormStateMixin, { fieldState, registerWriter } from './form-state-mixin.js';

export default {
  mixins: [FormStateMixin],
  methods: {
    // 字段只有显式允许读写时才会对外开放选择能力。
    nlPageGetSelfState(ctx) {
      const state = fieldState(this, 'userselect', this.currentValue, ctx);
      if (!state) return null;
      state.multiple = this.multiple;
      state.groupList = Array.isArray(this.groupList) ? this.groupList.filter(group => typeof group === 'string') : [];
      state.selectedCount = this.currentValue.length;
      if (state.multiple && state.groupList.length) registerWriter(ctx, state, this);
      return state;
    },
    // 只投影已选标识和对应的显示文本，不输出原始选项。
    nlPageProjectValue(value) {
      const selected = new Map(this.selectedList.map(item => [item.value, item.text]));
      const values = value.filter(key => typeof key === 'string');
      const labels = values.map(key => typeof selected.get(key) === 'string' ? selected.get(key) : null);
      return {
        value: this.multiple ? values : values[0] || '',
        displayValue: this.multiple ? labels : labels[0] || ''
      };
    },
    // getUserlist 会直接改写选中状态，不能作为无副作用的标识解析器。
    nlPageGetCapabilities() {
      return {
        scope: () => this.getSearchParams('', 1, this.pageSize),
        searchOptions: this.nlPageSearchOptions,
        selectedOptions: () => this.selectedList,
        optionPath: item => item.fullPath || (item.parentPathList || []).concat(item.text).join(' / '),
        isDisabled: item => item.disabled || item._disabled,
        selectOptions: this.nlPageSelectOptions
      };
    },
    // 搜索条件完全由组件构造，使用已有查询封装，不打开下拉框或改变当前分页。
    async nlPageSearchOptions(keyword) {
      const res = await this.$api.common.getUserRoleTeam(this.getSearchParams(keyword, 1, this.pageSize));
      if (res.Status !== 'OK') throw new Error('search-failed');
      const options = [];
      let more = false;
      for (const group of res.Return) {
        const rows = group.dataList || [];
        if (group.pageCount > 1 || group.rowNum > rows.length || (!group.rowNum && !group.pageCount && rows.length >= this.pageSize)) more = true;
        for (const item of rows) {
          if (!item.text || !this.groupList.some(type => item.value?.startsWith(type + '#'))) continue;
          options.push(item);
        }
      }
      return {options, more};
    },
    // 单次增减复用手选入口。批量替换只触发一次原有变更，避免中间状态重复查询授权。
    nlPageSelectOptions(items) {
      const keys = items.map(item => item.value);
      const removed = this.selectedList.filter(item => !keys.includes(item.value));
      const added = items.filter(item => !this.currentValue.includes(item.value));
      const next = this.currentValue.filter(key => keys.includes(key)).concat(added.map(item => item.value));
      if (removed.length + added.length === 1 && this.selectedList.length === this.currentValue.length && this.$utils.isSame(next, keys)) {
        this.toggleSelect(added[0] || removed[0]);
      } else if (!this.$utils.isSame(this.currentValue, keys)) {
        this.currentValue = keys;
        this.selectedList = items;
        this.changeSelectedList(items, false);
      }
    }
  }
};
