<template>
  <div>
    <div v-for="field in fields" :key="field.name" class="request-field mb-sm">
      <span class="text-grey text-word-break">{{ field.name }}</span>
      <JsonViewer
        v-if="field.json"
        :value="field.json"
        :expandDepth="2"
        :showDoubleQuotes="true"
        boxed
        copyable
      ></JsonViewer>
      <span v-else class="pre text-word-break">{{ field.text }}</span>
    </div>
  </div>
</template>
<script>
export default {
  name: 'RequestFields',
  components: {
    JsonViewer: () => import('vue-json-viewer')
  },
  props: {
    fields: { type: Array, required: true }
  }
};
</script>
<style scoped lang="less">
.request-field {
  display: grid;
  grid-template-columns: min(28%, 160px) minmax(0, 1fr);
  column-gap: 16px;

  .jv-container {
    margin: 0;
  }

  // 去掉查看器默认的顶部留白，让首行与字段名对齐。
  ::v-deep .jv-container .jv-code {
    padding-top: 0;
  }
}
</style>
