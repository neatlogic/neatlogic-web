<template>
  <div>
    <div v-if="fields" class="text-right mb-sm">
      <Button size="small" @click="raw = !raw">{{ $t(raw ? 'term.framework.selfcheck.fieldview' : 'term.framework.selfcheck.rawrequest') }}</Button>
    </div>
    <TsMonacoEditor
      v-if="raw || !fields"
      :value="source"
      codeMode="json"
      height="260px"
      :isReadOnly="true"
      :isCopy="true"
      :modelUri="modelUri"
      @ready="$emit('ready')"
    ></TsMonacoEditor>
    <RequestFields v-else-if="fields.length" :fields="fields"></RequestFields>
    <div v-else class="text-grey">{{ $t('term.framework.selfcheck.emptyrequest') }}</div>
  </div>
</template>
<script>
import RequestFields from './request-fields.vue';

// 展开对象和数组形式的 JSON 字符串，普通字符串、占位符及脱敏文本保持原样。
function parseContainer(value) {
  if (typeof value !== 'string' || !/^\s*[{\[]/.test(value)) return value;
  try {
    return JSON.parse(value, (key, item) => {
      // 不将超出安全整数范围的标识转换为舍入后的数字。
      if (Number.isInteger(item) && !Number.isSafeInteger(item)) throw new RangeError();
      return item;
    });
  } catch {
    return value;
  }
}

export default {
  name: 'SelfCheckRequestPreview',
  components: {
    RequestFields,
    TsMonacoEditor: () => import('@/resources/plugins/TsMonacoEditor/TsMonacoEditor.vue')
  },
  props: {
    value: [Object, Array, String, Number, Boolean],
    modelUri: { type: String, required: true },
    truncated: Boolean
  },
  data() {
    return { raw: false };
  },
  mounted() {
    // 结构化预览没有编辑器的就绪事件，沿用结果页的布局通知。
    if (this.fields) this.$emit('ready');
  },
  computed: {
    /** 原文只使用当前页面的请求数据，保留字符串内的转义及原始精度。 */
    source() {
      if (this.value == null) return '';
      if (typeof this.value === 'string') return this.value;
      return JSON.stringify(this.value, null, 2);
    },
    /** 只拆分第一层字段，嵌套内容交给 JSON 查看器；截断快照保留原文。 */
    fields() {
      if (this.truncated) return null;
      const data = parseContainer(this.value);
      if (!data || typeof data !== 'object') return null;
      const keys = Object.keys(data);
      if (keys.length > 300) return null;
      return keys.map(key => {
        const value = parseContainer(data[key]);
        const name = Array.isArray(data) ? '[' + key + ']' : key;
        if (value && typeof value === 'object') return { name, json: value };
        return { name, text: value === '' ? '""' : String(value) };
      });
    }
  }
};
</script>
