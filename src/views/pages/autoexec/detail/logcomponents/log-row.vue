<template functional>
  <div
    :key="data.key"
    class="content-grid"
    :class="props.log.anchor && ('content_' + props.log.anchor).replace(/[-\.\/]+?/gi, '_')"
  >
    <div class="text-grey">{{ props.log.time }}</div>
    <div
      v-if="props.htmlContent"
      v-dompurify-html="props.log.content"
      class="content"
      :class="{FINE: 'text-success', INFO: 'text-info', ERROR: 'text-error', WARN: 'text-warning'}[props.log.type]"
    ></div>
    <div v-else class="content" :class="{FINE: 'text-success', INFO: 'text-info', ERROR: 'text-error', WARN: 'text-warning'}[props.log.type]">{{ props.log.content }}</div>
  </div>
</template>

<script>
// 标准输出和日志助手共用时间列、级别样式与正文渲染。
export default {
  name: 'LogRow',
  props: {
    log: { type: Object, required: true },
    htmlContent: Boolean
  }
};
</script>

<style lang="less" scoped>
.content-grid {
  display: grid;
  grid-template-columns: var(--log-time-width, minmax(8ch, max-content)) minmax(0, 1fr);
  column-gap: var(--log-column-gap, 1ch);
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
