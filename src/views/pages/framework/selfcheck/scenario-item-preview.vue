<template>
  <Tabs v-model="currentTab" :animated="false">
    <TabPane :label="$t('term.framework.selfcheck.requestparam')" name="request" :index="1">
      <RequestPreview
        v-if="currentTab === 'request'"
        :value="item.requestParam"
        :modelUri="modelUri('request')"
      ></RequestPreview>
    </TabPane>
    <TabPane
      v-if="item.executionConfig"
      :label="$t('term.framework.selfcheck.strategy')"
      name="strategy"
      :index="2"
    >
      <ExecutionStrategyPreview
        v-if="currentTab === 'strategy'"
        :config="item.executionConfig"
        :risk="item.apiRisk"
      ></ExecutionStrategyPreview>
    </TabPane>
    <TabPane :label="$t('term.framework.selfcheck.script')" name="script" :index="3">
      <TsMonacoEditor
        v-if="currentTab === 'script'"
        :value="item.verifyScript || ''"
        codeMode="selfcheck-javascript"
        height="320px"
        :isReadOnly="true"
        :isCopy="true"
        :modelUri="modelUri('script')"
        :languageExtension="languageExtension"
      ></TsMonacoEditor>
    </TabPane>
    <TabPane
      v-if="item.executionConfig && item.executionConfig.conditionScript"
      :label="$t('term.framework.selfcheck.condition')"
      name="condition"
      :index="4"
    >
      <ConditionPreview
        v-if="currentTab === 'condition'"
        :config="item.executionConfig"
        :modelUri="modelUri('condition')"
      ></ConditionPreview>
    </TabPane>
  </Tabs>
</template>
<script>
import { createSelfCheckLanguageExtension } from './selfcheck-language-extension.js';

export default {
  name: 'SelfCheckScenarioItemPreview',
  components: {
    RequestPreview: () => import('./request-preview.vue'),
    ConditionPreview: () => import('./condition-preview.vue'),
    ExecutionStrategyPreview: () => import('./execution-strategy-preview.vue'),
    TsMonacoEditor: () => import('@/resources/plugins/TsMonacoEditor/TsMonacoEditor.vue')
  },
  props: {
    item: { type: Object, required: true }
  },
  data() {
    return { currentTab: 'request' };
  },
  methods: {
    /** 以稳定检查项标识隔离只读编辑器模型。 */
    modelUri(type) {
      return `inmemory://selfcheck/scenario-preview/${this.item.id || this.item.draftId}/${type}`;
    }
  },
  computed: {
    languageExtension() {
      return createSelfCheckLanguageExtension(null, key => this.$t(key));
    }
  },
  watch: {
    /** 删除条件后，避免仍选中已移除的页签。 */
    'item.executionConfig.conditionScript'(script) {
      if (!script && this.currentTab === 'condition') this.currentTab = 'request';
    }
  }
};
</script>
