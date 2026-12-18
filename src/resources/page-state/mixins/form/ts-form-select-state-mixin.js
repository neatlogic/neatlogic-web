import FormStateMixin, {fieldState, registerWriter} from './form-state-mixin.js';
import {projectOption} from './ts-form-radio-state-mixin.js';

// 原始选项只保留在本轮作用域，用于复用控件自身的选择事件。
function optionsOf(vm, rows) {
  if (vm.mode === 'group') rows = rows.flatMap(group => group[vm.childrenName] || []);
  return rows.filter(Boolean).map(row => {
    const option = projectOption(vm, row);
    return option && {...option, row};
  }).filter(Boolean);
}

export default {
  mixins: [FormStateMixin],
  methods: {
    // 普通选择器仅允许通过已选项或本轮搜索结果赋值。
    nlPageGetSelfState(ctx) {
      const state = fieldState(this, 'select', this.currentValue, ctx);
      if (!state) return null;
      state.multiple = this.multiple;
      if (!this.isCustomValue) registerWriter(ctx, state, this);
      return state;
    },
    // 仅提供简单标识和用户可见的名称。
    nlPageProjectValue(value) {
      const keys = (Array.isArray(value) ? value : [value]).filter(key => typeof key === 'string' || Number.isFinite(key));
      const labels = (this.selectedList || []).map(row => projectOption(this, row)?.text || '');
      return {value: this.multiple ? keys : keys[0], displayValue: this.multiple ? labels : labels[0]};
    },
    // 搜索参数和静态列表改变时，已缓存的候选自动失效。
    nlPageGetCapabilities() {
      return {
        scope: () => [this.dynamicUrl, this.url, this.params, this.valueName, this.textName, this.multiple,
          !this.dynamicUrl && optionsOf(this, this.nodeList || []).map(({value, text, row}) => [value, text, !!(row.disabled || row._disabled)])],
        selectedOptions: () => (this.selectedList || []).map(row => ({...projectOption(this, row), row})),
        isDisabled: item => !!(item.row.disabled || item.row._disabled),
        searchOptions: this.nlPageSearchOptions,
        selectOptions: this.nlPageSelectOptions
      };
    },
    // 使用组件的请求和解析方法，独立取消令牌，避免覆盖用户手动搜索。
    async nlPageSearchOptions(keyword) {
      let rows = this.nodeList || [];
      let more = false;
      if (this.dynamicUrl) {
        const params = {currentPage: 1, pageSize: this.pageSize, [this.keyword]: keyword};
        // 原方法会更新分页游标，将这些副作用限制在本次查询内。
        const query = Object.create(this, {
          pageCount: {value: 0, writable: true},
          reachPage: {value: 0, writable: true},
          hasLoadMore: {value: false, writable: true}
        });
        const result = await this.$options.methods.getDataByAjax.call(query, params, this.dynamicUrl, 'nlPageCancelSearch');
        if (!result.isSuccess) throw new Error('search-failed');
        rows = result.nodeList;
        more = rows.includes(this.moreSearchTip) || query.pageCount > 1;
      }
      const options = optionsOf(this, rows).filter(({row}) => {
        if (this.dynamicUrl) return true;
        const fields = this.filterName || [this.textName, this.valueName];
        return [].concat(fields).some(key => String(row[key] ?? '').toLowerCase().includes(keyword.toLowerCase()));
      });
      return {options, more};
    },
    // 单选走原有手选入口，多选一次触发联动。
    nlPageSelectOptions(items) {
      if (!this.multiple) return this.toggleSelect(items[0].row);
      this.selectedList = items.map(item => item.row);
      this.currentValue = items.map(item => item.value);
      this.onChangeValue();
    }
  }
};
