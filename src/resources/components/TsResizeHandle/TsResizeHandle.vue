<template>
  <div
    class="ts-resize-handle"
    :class="[`is-${direction}`, { 'is-interactive': interactive, 'is-resizing': drag }]"
    :aria-hidden="interactive ? null : 'true'"
    :role="interactive ? 'separator' : null"
    :tabindex="interactive ? 0 : null"
    :aria-orientation="interactive ? direction : null"
    @pointerdown="startResize"
    @pointermove="moveResize"
    @pointerup="endResize"
    @pointercancel="endResize"
    @lostpointercapture="endResize"
    @keydown="nudge"
  >
    <span class="ts-resize-handle-line"></span>
    <span class="ts-resize-handle-grip">
      <i v-for="index in 5" :key="index"></i>
    </span>
  </div>
</template>
<script>
export default {
  name: 'TsResizeHandle',
  props: {
    interactive: Boolean,
    direction: {
      type: String,
      default: 'vertical',
      validator: value => ['vertical', 'horizontal'].includes(value)
    }
  },
  data() {
    return {drag: null};
  },
  methods: {
    // 手柄只记录指针起点和位移，目标尺寸由调用方管理。
    startResize(event) {
      if (!this.interactive || this.drag || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      this.drag = {id: event.pointerId, start: this.pointerPosition(event)};
      this.$emit('resize-start');
    },
    // 报告相对起点的位移，拖到尺寸边界时也能从同一位置回拉。
    moveResize(event) {
      if (this.drag?.id === event.pointerId) this.$emit('resize', this.pointerPosition(event) - this.drag.start);
    },
    // 松手、取消或失去指针捕获均结束拖动高亮。
    endResize(event) {
      if (this.drag?.id === event.pointerId) this.drag = null;
    },
    // 分隔线只响应与其垂直的方向键。
    nudge(event) {
      if (!this.interactive || this.drag) return;
      const [backward, forward] = this.direction === 'vertical' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
      if (event.key !== backward && event.key !== forward) return;
      event.preventDefault();
      this.$emit('nudge', event.key === backward ? -12 : 12);
    },
    // 竖线左右移动，横线上下移动。
    pointerPosition(event) {
      return this.direction === 'vertical' ? event.clientX : event.clientY;
    }
  }
};
</script>
<style lang="less" scoped>
.ts-resize-handle {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
  touch-action: none;

  .ts-resize-handle-line {
    position: absolute;
    opacity: 0;
    background-color: var(--dividing-color, #e8eaec);
    transition: opacity 0.2s ease, background-color 0.2s ease;
  }

  .ts-resize-handle-grip {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    box-sizing: border-box;
    opacity: 0;
    background: #f3f3f3;
    box-shadow: 0 0 1px 1px rgba(0, 0, 0, 0.2);
    transition: opacity 0.2s ease, box-shadow 0.2s ease;

    i {
      display: block;
      flex: none;
      background: silver;
    }
  }

  // 键盘焦点和拖动状态复用握把高亮，热区本身保持无边框。
  &:focus-visible { outline: none; }

  &:hover,
  &:active,
  &:focus-visible,
  &.is-resizing {
    .ts-resize-handle-line {
      opacity: 1;
      background-color: var(--primary-color, #1677ff);
    }

    .ts-resize-handle-grip {
      opacity: 1;
      box-shadow: 0 0 0 1px var(--primary-color, #1677ff), 0 0 1px 1px rgba(0, 0, 0, 0.2);
    }
  }

  // 交互手柄固定热区厚度，装饰手柄铺满宿主提供的区域。
  &.is-interactive.is-vertical { width: 12px; }
  &.is-interactive.is-horizontal { height: 12px; }

  &.is-vertical {
    cursor: col-resize;

    .ts-resize-handle-line {
      top: 0;
      bottom: 0;
      left: 50%;
      width: 1px;
      transform: translateX(-50%);
    }

    .ts-resize-handle-grip {
      width: 8px;
      height: 100px;
      flex-direction: column;
      border-radius: 4px / 6px;

      i {
        width: 4px;
        height: 1px;
      }
    }
  }

  &.is-horizontal {
    cursor: row-resize;

    .ts-resize-handle-line {
      top: 50%;
      right: 0;
      left: 0;
      height: 1px;
      transform: translateY(-50%);
    }

    .ts-resize-handle-grip {
      width: 100px;
      height: 8px;
      flex-direction: row;
      border-radius: 6px / 4px;

      i {
        width: 1px;
        height: 4px;
      }
    }
  }
}
</style>
