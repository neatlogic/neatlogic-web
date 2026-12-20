<template>
  <component
    :is="canDrag ? 'Draggable' : 'ol'"
    class="ts-step-list"
    :class="{ 'is-draggable': canDrag }"
    v-bind="canDrag ? { tag: 'ol', value: itemList, handle: '.ts-step-list-drag', animation: 150 } : {}"
    v-on="canDrag ? { input: reorder } : {}"
  >
    <li
      v-for="(item, index) in itemList"
      :key="getKey(item, itemKey)"
      class="ts-step-list-item"
      :class="{ 'is-expanded': isExpanded(item) }"
    >
      <Tooltip
        v-if="canDrag"
        class="ts-step-list-handle"
        placement="right"
        transfer
        :content="dragOptions[index] ? dragOptions[index].tip : $t('page.dragsort')"
      >
        <span v-if="dragOptions[index] && dragOptions[index].locked" class="tsfont-lock text-grey"></span>
        <span v-else class="ts-step-list-drag tsfont-drag"></span>
      </Tooltip>
      <span class="ts-step-list-number" :class="{ 'is-highlighted': highlightedIndexes.includes(index) }" aria-hidden="true">{{ index + 1 }}</span>
      <div class="flex-start">
        <div
          class="ts-step-list-header"
          role="button"
          tabindex="0"
          :aria-expanded="isExpanded(item) ? 'true' : 'false'"
          @click="toggle(item)"
          @keydown.enter.prevent="toggle(item)"
          @keydown.space.prevent="toggle(item)"
        >
          <span class="ts-step-list-chevron" :class="isExpanded(item) ? 'tsfont-drop-down' : 'tsfont-drop-right'" aria-hidden="true"></span>
          <div class="ts-step-list-title">
            <slot
              name="header"
              :item="item"
              :index="index"
              :isExpanded="isExpanded(item)"
            ></slot>
          </div>
          <div v-if="$scopedSlots.meta" class="ts-step-list-meta">
            <slot
              name="meta"
              :item="item"
              :index="index"
              :isExpanded="isExpanded(item)"
            ></slot>
          </div>
        </div>
        <slot name="actions" :item="item" :index="index"></slot>
      </div>
      <div v-if="isExpanded(item)" class="ts-step-list-content">
        <slot
          name="content"
          :item="item"
          :index="index"
          :isExpanded="true"
        ></slot>
      </div>
    </li>
  </component>
</template>
<script>
import {StepListStateMixin} from '@/resources/page-state/mixins/display-list-state-mixin.js';
/** 支持按字段或回调取键，便于未保存的列表项使用临时键。 */
function getKey(item, itemKey) {
  return typeof itemKey === 'function' ? itemKey(item) : item[itemKey];
}

export default {
  name: 'TsStepList',
  components: {
    Draggable: () => import('vuedraggable')
  },
  mixins: [StepListStateMixin],
  props: {
    canDrag: Boolean,
    dragOptions: { type: Array, default: () => [] },
    highlightedIndexes: { type: Array, default: () => [] },
    itemList: { type: Array, default: () => [] },
    itemKey: { type: [String, Function], default: 'id' },
    value: { type: [String, Number, Array], default: null }
  },
  methods: {
    getKey,
    /** 拖拽后由父组件更新顺序，展开状态仍按键关联。 */
    reorder(items) {
      this.$emit('reorder', items);
    },
    /** 数组允许多项同时展开，单值保持原有互斥行为。 */
    isExpanded(item) {
      const key = getKey(item, this.itemKey);
      return Array.isArray(this.value) ? this.value.includes(key) : this.value === key;
    },
    /** 只切换当前项，返回新数组以保留父组件对展开状态的控制。 */
    toggle(item) {
      const key = getKey(item, this.itemKey);
      if (Array.isArray(this.value)) {
        this.$emit('input', this.isExpanded(item) ? this.value.filter(id => id !== key) : [...this.value, key]);
      } else {
        this.$emit('input', this.value === key ? null : key);
      }
    }
  }
};
</script>
<style scoped lang="less">
@import (reference) '~@/resources/assets/css/variable.less';

.ts-step-list {
  margin: 0;
  padding: 0 0 0 36px;
  list-style: none;

  &.is-draggable { padding-left: 60px; }
}
.ts-step-list-handle {
  position: absolute;
  top: 26px;
  left: -60px;
  width: 20px;
  line-height: 28px;
  text-align: center;
  .ts-step-list-drag {
    display: block;
    width: 20px;
    cursor: move;
  }
  .tsfont-lock { cursor: not-allowed; }
}
.ts-step-list-item {
  position: relative;
  min-width: 0;

  &::before {
    position: absolute;
    top: 36px;
    bottom: -36px;
    left: -23px;
    border-left: 1px solid var(--dividing-color, @default-dividing);
    content: '';
  }
  &:last-child::before { display: none; }
}
.ts-step-list-number {
  position: absolute;
  top: 26px;
  left: -36px;
  width: 28px;
  height: 28px;
  line-height: 26px;
  border: 1px solid var(--primary-color, @default-primary-color);
  border-radius: 50%;
  color: var(--primary-color, @default-primary-color);
  text-align: center;
  background: var(--op-color, @default-op);
}
.is-expanded > .ts-step-list-number {
  color: var(--op-color, @default-op);
  background: var(--primary-color, @default-primary-color);
}
.ts-step-list-number.is-highlighted {
  outline: 2px solid var(--primary-color, @default-primary-color);
  outline-offset: 3px;
}
.ts-step-list-header {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 80px;
  padding: 16px 0;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--primary-color, @default-primary-color);
    outline-offset: 2px;
  }
}
.ts-step-list-chevron {
  flex: 0 0 auto;
  align-self: flex-start;
  line-height: 24px;
}
.ts-step-list-title {
  flex: 1 1 240px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.ts-step-list-meta {
  display: flex;
  flex: 0 1 auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 12px 24px;
  overflow-wrap: anywhere;
}
.ts-step-list-content {
  min-width: 0;
  padding: 0 0 24px 32px;
  overflow-wrap: anywhere;
}
.theme-dark {
  .ts-step-list-number.is-highlighted { outline-color: @dark-primary-color; }
  .ts-step-list-item::before { border-color: @dark-dividing; }
  .ts-step-list-number {
    border-color: @dark-primary-color;
    color: @dark-primary-color;
    background: @dark-op;
  }
  .is-expanded > .ts-step-list-number {
    color: @dark-background;
    background: @dark-primary-color;
  }
}
@media (max-width: 1200px) {
  .ts-step-list-header {
    flex-wrap: wrap;
    gap: 12px;
  }
  .ts-step-list-title { flex-basis: calc(100% - 32px); }
  .ts-step-list-meta {
    justify-content: flex-start;
    padding-left: 28px;
  }
  .ts-step-list-content { padding-left: 0; }
}
</style>
