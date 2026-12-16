<template>
  <div v-if="rules" class="pt-sm text-word-break">
    <div class="text-grey mb-sm">{{ $t('term.framework.selfcheck.' + rules.join) }}</div>
    <div v-for="(row, index) in rules.rows" :key="index" class="mb-xs">
      <code>{{ row.name }}</code>
      <span class="ml-xs mr-xs">{{ $t('term.framework.selfcheck.' + row.operator) }}</span>
      <code v-if="row.operator !== 'empty' && row.operator !== 'notempty'">{{ row.value }}</code>
    </div>
  </div>
  <TsMonacoEditor
    v-else
    :value="config.conditionScript"
    codeMode="selfcheck-javascript"
    height="200px"
    :isReadOnly="true"
    :isCopy="true"
    :modelUri="modelUri"
    :languageExtension="conditionExtension"
  ></TsMonacoEditor>
</template>
<script>
import { compileCondition } from './selfcheck-condition.js';
import { createSelfCheckLanguageExtension } from './selfcheck-language-extension.js';

export default {
  name: 'SelfCheckConditionPreview',
  components: {
    TsMonacoEditor: () => import('@/resources/plugins/TsMonacoEditor/TsMonacoEditor.vue')
  },
  props: {
    config: { type: Object, required: true },
    modelUri: { type: String, required: true }
  },
  computed: {
    /** 只展示与实际脚本一致的规则，避免旧规则误导用户。 */
    rules() {
      const { conditionRules, conditionScript } = this.config;
      if (conditionScript && compileCondition(conditionRules) === conditionScript) return conditionRules;
      return null;
    },
    /** 手写脚本和仅保存脚本的历史快照沿用条件语言模式。 */
    conditionExtension() {
      return createSelfCheckLanguageExtension(null, key => this.$t(key), { condition: true });
    }
  }
};
</script>
