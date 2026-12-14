<template>
  <Tag :color="colors[action]">{{ $t('term.rdm.templatesync.operation.' + action) }}<span v-if="count != null" class="ml-xs text-bold">{{ count }}</span></Tag>
</template>

<script>
// 操作明细、分组统计和提交预览使用同一套颜色。
const colors = { add: 'green', enable: 'cyan', update: 'blue', disable: 'red', bind: 'purple', conflict: 'orange' };

export default {
  props: {
    action: { type: String, required: true },
    count: Number
  },
  data() {
    return { colors };
  }
};
</script>
