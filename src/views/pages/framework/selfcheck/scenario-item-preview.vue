<template>
  <Tabs v-model="currentTab" :animated="false">
    <TabPane :label="$t('term.framework.selfcheck.requestparam')" name="request">
      <TsMonacoEditor
        v-if="currentTab === 'request'"
        :value="requestParamText"
        codeMode="json"
        height="260px"
        :isReadOnly="true"
        :isCopy="true"
        :modelUri="modelUri('request')"
      ></TsMonacoEditor>
    </TabPane>
    <TabPane v-if="item.executionConfig && item.executionConfig.conditionScript" :label="$t('term.framework.selfcheck.condition')" name="condition">
      <TsMonacoEditor
        v-if="currentTab === 'condition'"
        :value="item.executionConfig.conditionScript"
        codeMode="selfcheck-javascript"
        height="200px"
        :isReadOnly="true"
        :isCopy="true"
        :modelUri="modelUri('condition')"
        :languageExtension="conditionExtension"
      ></TsMonacoEditor>
    </TabPane>
    <TabPane :label="$t('term.framework.selfcheck.script')" name="script">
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
    <TabPane v-if="item.executionConfig" :label="$t('term.framework.selfcheck.strategy')" name="strategy">
      <TsMonacoEditor
        v-if="currentTab === 'strategy'"
        :value="JSON.stringify(item.executionConfig, null, 2)"
        codeMode="json"
        height="260px"
        :isReadOnly="true"
        :modelUri="modelUri('strategy')"
      ></TsMonacoEditor>
    </TabPane>
  </Tabs>
</template>
<script>
import { createSelfCheckLanguageExtension } from './selfcheck-language-extension.js';

export default {
  name: 'SelfCheckScenarioItemPreview',
  components: {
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
    /** 只读条件脚本使用与配置页相同的自检语言模式。 */
    conditionExtension() {
      return createSelfCheckLanguageExtension(null, key => this.$t(key), { condition: true });
    },
    requestParamText() {
      const value = this.item.requestParam;
      if (typeof value === 'string') {
        try {
          return JSON.stringify(JSON.parse(value), null, 2);
        } catch (error) {
          return value;
        }
      }
      return JSON.stringify(value || {}, null, 2);
    },
    languageExtension() {
      return createSelfCheckLanguageExtension(null, key => this.$t(key));
    }
  }
};
</script>
