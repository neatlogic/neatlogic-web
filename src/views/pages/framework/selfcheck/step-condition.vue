<template>
  <div>
    <TsFormRadio v-model="mode" :dataList="modes"></TsFormRadio>
    <template v-if="mode !== 'none'">
      <div v-if="!groups.length" class="mt-sm text-tip">{{ $t('term.framework.selfcheck.novariables') }}</div>
      <template v-if="mode === 'rules'">
        <div class="mt-sm">
          <TsFormRadio v-model="rules.join" :dataList="joins"></TsFormRadio>
        </div>
        <Row
          v-for="(row, index) in rules.rows"
          :key="index"
          :gutter="8"
          class="mt-sm"
        >
          <Col :span="9">
            <TsFormSelect
              v-model="row.name"
              mode="group"
              :dataList="groups"
              :placeholder="$t('page.variable')"
              :firstSelect="false"
              search
              transfer
            >
              <template v-slot:option="{ item }">
                <span>{{ item.text }}</span>
                <span class="text-grey ml-xs">{{ item.type }} {{ item.description }}</span>
                <div class="text-tip">{{ item.path }}</div>
              </template>
            </TsFormSelect>
          </Col>
          <Col :span="5">
            <TsFormSelect
              v-model="row.operator"
              :dataList="operators"
              :clearable="false"
              transfer
            ></TsFormSelect>
          </Col>
          <Col :span="7">
            <TsFormInput
              v-if="!['empty', 'notempty'].includes(row.operator)"
              v-model="row.value"
              :placeholder="$t('term.framework.selfcheck.comparevalue')"
            ></TsFormInput>
          </Col>
          <Col :span="3">
            <span class="tsfont-trash-o text-action" @click="rules.rows.splice(index, 1)">{{ $t('page.delete') }}</span>
          </Col>
        </Row>
        <div class="mt-sm">
          <span class="tsfont-plus text-action" @click="addRule">{{ $t('page.condition') }}</span>
        </div>
        <div class="text-tip mt-xs">{{ $t('term.framework.selfcheck.ruletip') }}</div>
      </template>
      <template v-else>
        <TsMonacoEditor
          ref="editor"
          v-model="script"
          class="mt-sm"
          codeMode="selfcheck-javascript"
          height="160px"
          :modelUri="conditionUri"
          :languageExtension="conditionExtension"
        ></TsMonacoEditor>
        <div class="text-tip mt-xs">{{ $t('term.framework.selfcheck.conditiontip') }}</div>
      </template>
      <div v-if="groups.length" class="mt-sm">
        <span class="text-grey mr-sm">{{ $t('term.framework.selfcheck.availablevars') }}</span>
        <span v-if="mode === 'script'" class="text-tip">{{ $t('term.framework.selfcheck.insertvar') }}</span>
        <span v-if="scenarioId && $AuthUtils.hasRole('SELF_CHECK_VIEW')" class="text-href ml-sm" @click="loadHistory">{{ $t('term.framework.selfcheck.lastoutputs') }}</span>
        <span v-if="historyLoaded" class="text-tip ml-sm">{{ runId ? $t('term.framework.selfcheck.runid') + ' ' + runId : $t('term.framework.selfcheck.nohistory') }}</span>
        <div v-for="group in groups" :key="group.value" class="mt-xs">
          <span class="text-grey">{{ group.text }}</span>
          <div v-for="variable in group.children" :key="variable.value" class="ml-md text-word-break">
            <span v-if="mode === 'script'" class="text-href" @click="insertVariable(variable.value)">{{ variable.value }}</span>
            <span v-else>{{ variable.value }}</span>
            <span class="text-grey ml-xs">{{ variable.path }} · {{ variable.type || '-' }} · {{ variable.description || '-' }}</span>
            <span v-if="variable._disabled" class="text-warning ml-xs">{{ $t('term.framework.selfcheck.duplicatevar') }}</span>
            <span v-if="historyLoaded && runId" class="ml-sm">{{ historyValue(group, variable) }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
<script>
import { compileCondition } from './selfcheck-condition.js';

// 条件行只保存变量名，避免将上次执行值或界面标签写入场景。
function newRule() {
  return { name: '', operator: 'notempty', value: '' };
}

export default {
  components: {
    TsFormRadio: () => import('@/resources/plugins/TsForm/TsFormRadio'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect'),
    TsFormInput: () => import('@/resources/plugins/TsForm/TsFormInput'),
    TsMonacoEditor: () => import('@/resources/plugins/TsMonacoEditor/TsMonacoEditor.vue')
  },
  props: {
    config: { type: Object, required: true },
    conditionUri: { type: String, required: true },
    conditionExtension: { type: Object, required: true },
    groups: { type: Array, required: true },
    previousItems: { type: Array, required: true },
    scenarioId: [String, Number]
  },
  data() {
    const script = this.config.conditionScript || '';
    // 已有脚本或由外部修改过的脚本按原文打开，避免被旧规则覆盖。
    const visual = script && compileCondition(this.config.conditionRules) === script;
    const options = names => names.map(value => ({ value, text: this.$t('term.framework.selfcheck.' + value) }));
    return {
      mode: visual ? 'rules' : (script ? 'script' : 'none'),
      modes: [...options(['none', 'rules']), { value: 'script', text: this.$t('page.customscript') }],
      joins: options(['all', 'any']),
      operators: options(['notempty', 'empty', 'eq', 'ne', 'gt', 'lt', 'contains']),
      rules: visual ? this.$utils.deepClone(this.config.conditionRules) : { join: 'all', rows: [newRule()] },
      script: visual ? '' : script,
      runId: null,
      historyLoaded: false,
      loading: false,
      history: []
    };
  },
  methods: {
    /** 模式切换保留本次编辑的草稿，提交时移除停用的规则。 */
    syncCondition() {
      this.$set(this.config, 'conditionScript', this.condition.script);
      if (this.condition.rules) {
        this.$set(this.config, 'conditionRules', this.condition.rules);
      } else {
        this.$delete(this.config, 'conditionRules');
      }
    },
    /** 追加一行独立条件。 */
    addRule() {
      this.rules.rows.push(newRule());
    },
    /** 在光标位置插入前序输出。 */
    insertVariable(name) {
      if (this.$refs.editor) this.$refs.editor.insertText('context.variables.' + name);
    },
    /** 规则不完整或上游输出失效时，不能把条件降级成无条件执行。 */
    valid() {
      this.syncCondition();
      if (this.mode === 'none') return true;
      const invalid = this.mode === 'rules' && this.rules.rows.some(row =>
        !this.groups.some(group => group.children.some(child => !child._disabled && child.value === row.name)));
      if (invalid || !this.condition.script.trim()) {
        this.$Message.warning(this.$t('term.framework.selfcheck.invalidcondition'));
        return false;
      }
      return true;
    },
    /** 只按需读取当前场景最近一次执行，绝不触发新执行。 */
    async loadHistory() {
      if (this.loading) return;
      this.loading = true;
      try {
        const api = this.$api.framework.selfcheck;
        const list = await api.searchRun({ scenarioId: this.scenarioId, currentPage: 1, pageSize: 1 });
        if (list.Status !== 'OK') return;
        const latest = (list.Return.tbodyList || [])[0];
        this.runId = null;
        this.history = [];
        if (latest) {
          const runId = latest.runId || latest.id;
          const detail = await api.getRun({ runId });
          if (detail.Status !== 'OK') return;
          this.history = detail.Return.itemList || (detail.Return.run && detail.Return.run.itemList) || [];
          this.runId = runId;
        }
        this.historyLoaded = true;
      } finally {
        this.loading = false;
      }
    },
    /** 只展示同一步骤、同一路径成功发布的非敏感输出，不从原始响应取值。 */
    historyValue(group, variable) {
      const item = this.previousItems[group.value - 1];
      const result = item && item.id && this.history.find(row => String(row.scenarioItemId) === String(item.id) && row.apiToken === item.apiToken && row.status === 'SUCCEED');
      const outputs = result && result.executionConfig && result.executionConfig.outputs;
      if (!outputs || !outputs.some(o => o.name === variable.value && o.path === variable.path)) return '-';
      const value = result.outputVariables && result.outputVariables[variable.value];
      if (!['string', 'boolean', 'number'].includes(typeof value)) return '-';
      const text = JSON.stringify(value);
      return text.length > 120 ? text.slice(0, 120) + '…' : text;
    }
  },
  computed: {
    /** 只有选中的模式会参与保存和单项测试。 */
    condition() {
      if (this.mode === 'rules') {
        const rows = this.rules.rows.map(row => ({ ...row, value: ['empty', 'notempty'].includes(row.operator) ? '' : row.value }));
        const rules = { join: this.rules.join, rows };
        return { script: compileCondition(rules), rules };
      }
      return { script: this.mode === 'script' ? this.script : '' };
    }
  },
  watch: {
    /** 首次切到脚本时带入生成结果，已有手写内容优先保留。 */
    mode(value, previous) {
      if (value === 'script' && previous === 'rules' && !this.script) {
        this.script = compileCondition(this.rules);
      }
    },
    condition: 'syncCondition'
  }
};
</script>
