<template>
  <TsDialog v-bind="dialogConfig" @on-close="close()">
    <template v-slot>
      <div class="mb-lg">{{ row.name }} <span class="text-grey ml-md">{{ row.token }}</span></div>
      <div v-if="metadata">
        <div v-if="metadata.handlerChanged" class="text-warning mb-md">{{ $t('term.framework.selfcheck.handlerchanged') }}</div>
        <TsFormItem :label="$t('term.framework.selfcheck.enabletarget')">
          <TsFormSwitch v-model="config.isActive" :trueValue="1" :falseValue="0"></TsFormSwitch>
          <div v-if="disabling" class="text-warning">{{ $t('term.framework.selfcheck.disableonly') }}</div>
        </TsFormItem>
        <TsFormItem v-if="metadata.hasDefaultConfig" :label="$t('term.framework.selfcheck.mode')">
          <TsFormRadio
            :value="mode"
            :dataList="modes"
            :isChangeWrite="false"
            :disabled="disabling"
            @on-change="changeMode"
          ></TsFormRadio>
          <div class="text-tip">{{ readOnly ? $t('term.framework.selfcheck.factorytip') : $t('term.framework.selfcheck.customtip') }}</div>
        </TsFormItem>
        <div v-if="!disabling && (config.isActive || metadata.hasDefaultConfig || metadata.customConfig)">
          <TsFormItem :label="$t('term.framework.selfcheck.impact')" :required="true">
            <TsFormRadio
              :value="config.risk"
              :dataList="risks"
              :isChangeWrite="false"
              :disabled="metadata.hasDefaultConfig"
              @on-change="changeRisk"
            ></TsFormRadio>
            <div v-if="config.risk === 'EXTERNAL_EFFECT'" class="text-warning">{{ $t('term.framework.selfcheck.effecttip') }}</div>
            <div v-else-if="config.risk === 'SELF_CLEANING'" class="text-tip">{{ $t('term.framework.selfcheck.cleantip') }}</div>
            <div v-else class="text-tip">{{ $t('term.framework.selfcheck.querytip') }}</div>
          </TsFormItem>
          <TsFormItem v-if="!config.defaultScript" :label="$t('term.framework.selfcheck.script')">
            <span class="text-tip">{{ $t('term.framework.selfcheck.invocationtip') }}</span>
          </TsFormItem>
          <span class="text-action" :class="expanded ? 'tsfont-down' : 'tsfont-right'" @click="expanded = !expanded">{{ $t('term.framework.selfcheck.advanced') }}</span>
          <Tabs
            v-show="expanded"
            v-model="tab"
            :animated="false"
            class="mt-md"
          >
            <TabPane name="script" :label="$t('term.framework.selfcheck.defaultscript')" :index="1">
              <TsMonacoEditor
                v-if="expanded && tab === 'script'"
                :key="mode"
                v-model="config.defaultScript"
                :isReadOnly="readOnly"
                codeMode="selfcheck-javascript"
                height="260px"
                :languageExtension="languageExtension"
                :modelUri="'inmemory://selfcheck/api/' + row.token + '/' + mode + '/script'"
              ></TsMonacoEditor>
              <div class="text-tip mt-sm">{{ $t('term.framework.selfcheck.scriptbodytip') }}</div>
            </TabPane>
            <TabPane name="form" :label="$t('term.framework.selfcheck.requestform')" :index="2">
              <TsFormRadio v-model="customForm" :dataList="formModes" :disabled="readOnly"></TsFormRadio>
              <template v-if="customForm">
                <div v-if="!readOnly" class="mt-md mb-sm">
                  <span class="tsfont-edit text-action" @click="regenerate">{{ $t('term.framework.selfcheck.regenerate') }}</span>
                </div>
                <TsMonacoEditor
                  v-if="expanded && tab === 'form'"
                  :key="mode"
                  v-model="formText"
                  codeMode="json"
                  :isReadOnly="readOnly"
                  height="240px"
                ></TsMonacoEditor>
                <Button class="mt-md mb-md" :loading="busy" @click="validateConfig(true)">{{ $t('term.framework.selfcheck.previewform') }}</Button>
                <RequestForm v-if="preview && preview.source === formText" v-model="preview.value" :fields="preview.fields"></RequestForm>
              </template>
            </TabPane>
            <TabPane name="strategy" :label="$t('term.framework.selfcheck.strategy')" :index="3">
              <ExecutionStrategyPreview
                v-if="readOnly && expanded && tab === 'strategy'"
                :config="config.executionConfig"
                :risk="config.risk"
              ></ExecutionStrategyPreview>
              <ExecutionConfig
                v-if="!readOnly"
                ref="execution"
                :config="config.executionConfig"
                :showCondition="false"
                :risk="config.risk"
                :groups="[]"
                :previousItems="[]"
                :outputFields="outputFields"
                conditionUri=""
                :conditionExtension="{}"
              ></ExecutionConfig>
              <TsFormItem v-if="config.risk === 'READ_ONLY'" :label="$t('term.framework.selfcheck.stopfield')">
                <TsFormInput v-model="config.stopPollingField" :disabled="readOnly || !!(metadata.defaultConfig && metadata.defaultConfig.stopPollingField)"></TsFormInput>
                <div class="text-tip">{{ $t('term.framework.selfcheck.stopfieldtip') }}</div>
              </TsFormItem>
            </TabPane>
            <TabPane name="safety" :label="$t('term.framework.selfcheck.protection')" :index="4">
              <TsFormItem v-for="field in protections" :key="field.key" :label="field.label">
                <Tag v-for="entry in inherited(field.key)" :key="entry">{{ entry }}</Tag>
                <span v-if="readOnly && !inherited(field.key).length" class="text-grey">—</span>
                <TsFormSelect
                  v-if="!readOnly"
                  v-model="config[field.key]"
                  :dataList="field.options"
                  multiple
                  search
                  allowCreate
                  transfer
                ></TsFormSelect>
              </TsFormItem>
              <div class="text-tip">{{ $t('term.framework.selfcheck.protectiontip') }}</div>
            </TabPane>
            <TabPane
              v-if="config.executionConfig && config.executionConfig.conditionScript"
              :label="$t('term.framework.selfcheck.condition')"
              name="condition"
              :index="5"
            >
              <ConditionPreview
                v-if="tab === 'condition'"
                :config="config.executionConfig"
                :modelUri="'inmemory://selfcheck/api/' + row.token + '/' + mode + '/condition'"
              ></ConditionPreview>
            </TabPane>
          </Tabs>
        </div>
      </div>
    </template>
    <template v-slot:footer>
      <Button @click="close()">{{ $t('page.cancel') }}</Button>
      <Button v-if="expanded && !disabling && !readOnly && (config.isActive || metadata.customConfig)" :disabled="busy" @click="validateConfig(false)">{{ $t('term.framework.selfcheck.checkconfig') }}</Button>
      <Button
        type="primary"
        :disabled="!metadata || (!metadata.isActive && !config.isActive && !metadata.customConfig && !metadata.hasDefaultConfig)"
        :loading="busy"
        @click="confirmSave"
      >{{ $t('page.save') }}</Button>
    </template>
  </TsDialog>
</template>
<script>
import escape from 'lodash/escape';
import { createSelfCheckLanguageExtension, createSelfCheckSchemaFieldList } from '../selfcheck/selfcheck-language-extension.js';

const safetyKeys = ['reservedVariables', 'sensitiveParamPathList', 'sensitiveResultPathList'];

export default {
  components: {
    ConditionPreview: () => import('../selfcheck/condition-preview.vue'),
    ExecutionStrategyPreview: () => import('../selfcheck/execution-strategy-preview.vue'),
    TsFormItem: () => import('@/resources/plugins/TsForm/TsFormItem'),
    TsFormInput: () => import('@/resources/plugins/TsForm/TsFormInput'),
    TsFormSwitch: () => import('@/resources/plugins/TsForm/TsFormSwitch'),
    TsFormRadio: () => import('@/resources/plugins/TsForm/TsFormRadio'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect'),
    TsMonacoEditor: () => import('@/resources/plugins/TsMonacoEditor/TsMonacoEditor.vue'),
    RequestForm: () => import('../selfcheck/request-form.vue'),
    ExecutionConfig: () => import('../selfcheck/execution-config.vue')
  },
  props: { row: { type: Object, required: true } },
  data() {
    return {
      dialogConfig: { title: this.$t('term.framework.selfcheck.config'), type: 'slider', width: 'large', maskClose: false, isShow: true },
      busy: false,
      metadata: null,
      config: {},
      mode: '',
      draft: null,
      original: '',
      formText: '',
      customForm: 0,
      preview: null,
      expanded: false,
      tab: 'script',
      modes: [
        { value: 'DEFAULT', text: this.$t('term.framework.selfcheck.factory') },
        { value: 'CUSTOM', text: this.$t('term.framework.selfcheck.custom') }
      ],
      formModes: [
        { value: 0, text: 'JSON' },
        { value: 1, text: this.$t('term.framework.selfcheck.requestform') }
      ]
    };
  },
  // 只在打开弹窗时读取完整配置，列表无需加载脚本与表单。
  async created() {
    this.busy = true;
    try {
      const res = await this.$api.framework.apiManage.getSelfCheck({ token: this.row.token });
      if (res.Status === 'OK') {
        this.metadata = res.Return;
        this.config.isActive = this.metadata.isActive;
        this.changeMode(this.metadata.hasDefaultConfig ? this.metadata.configMode : 'CUSTOM');
        this.original = this.signature();
      }
    } finally {
      this.busy = false;
    }
  },
  methods: {
    // 区分仅启用与同时修改配置，避免覆盖已有自定义配置。
    signature() {
      const { isActive, ...settings } = this.config;
      return JSON.stringify([this.mode, settings, this.customForm, this.formText]);
    },
    // 内置约束以接口当前声明为准。
    inherited(key) {
      return (this.metadata.defaultConfig && this.metadata.defaultConfig[key]) || [];
    },
    // 切换模式保留未保存的自定义草稿，切回出厂时不修改原对象。
    changeMode(mode) {
      if (this.mode === mode) return;
      const isActive = this.config.isActive;
      if (this.mode === 'CUSTOM') {
        this.draft = { config: this.config, formText: this.formText, customForm: this.customForm };
      }
      this.mode = mode;
      this.preview = null;
      if (mode === 'CUSTOM' && this.draft) {
        Object.assign(this, this.draft);
        this.config.isActive = isActive;
        return;
      }
      const defaults = this.metadata.defaultConfig || {};
      const source = this.$utils.deepClone(mode === 'CUSTOM' && this.metadata.customConfig || defaults);
      this.config = {
        isActive,
        risk: defaults.risk || source.risk || '',
        defaultScript: source.defaultScript || '',
        stopPollingField: defaults.stopPollingField || source.stopPollingField || '',
        executionConfig: { pollInterval: 0, maxAttempts: 1, outputs: [], stopOnFailure: 0, cleanupAtEnd: 0, ...source.executionConfig }
      };
      safetyKeys.forEach(key => this.$set(this.config, key, (source[key] || []).filter(item => !this.inherited(key).includes(item))));
      this.customForm = source.formConfig ? 1 : 0;
      this.formText = JSON.stringify(source.formConfig || this.formTemplate(), null, 2);
    },
    // 仅查询接口允许轮询，自动清理需要目标接口支持。
    changeRisk(value) {
      if (this.metadata.hasDefaultConfig) return;
      this.config.risk = value;
      if (value !== 'READ_ONLY') {
        this.config.executionConfig.pollInterval = 0;
        this.config.executionConfig.maxAttempts = 1;
        this.config.stopPollingField = '';
      }
      if (value !== 'SELF_CLEANING') this.config.executionConfig.cleanupAtEnd = 0;
    },
    // 枚举选项、标签和必填属性由后端按接口定义补全。
    formTemplate() {
      const fields = (this.metadata.inputSchema || []).map(field => {
        const numeric = ['integer', 'long', 'float', 'double', 'number'].includes(String(field.type).toLowerCase());
        return { name: field.name, type: field.enumOptions ? 'select' : numeric ? 'number' : 'text' };
      });
      return { fields };
    },
    // 重建模板前确认覆盖编辑器中的草稿。
    regenerate() {
      this.$createDialog({
        title: this.$t('term.framework.selfcheck.regenerate'),
        content: this.$t('term.framework.selfcheck.overwriteform'),
        'on-ok': vnode => {
          this.formText = JSON.stringify(this.formTemplate(), null, 2);
          this.preview = null;
          vnode.isShow = false;
        }
      });
    },
    // 仅提交当前模式所需字段。停用不校验也不保存草稿。
    params(forValidation = false) {
      const { handler, version } = this.metadata;
      const { isActive, risk, defaultScript, stopPollingField } = this.config;
      const params = { token: this.row.token, handler, version, isActive, configMode: this.mode };
      const enabling = isActive && !this.metadata.isActive && !this.metadata.handlerChanged;
      const existing = this.metadata.customConfig || this.metadata.hasDefaultConfig;
      if (!forValidation && (this.disabling || (enabling && existing && this.original === this.signature()))) {
        return { ...params, configMode: this.metadata.configMode, statusOnly: true };
      }
      if (this.readOnly) return params;
      if (!risk || (risk === 'SELF_CLEANING' && !this.metadata.supportCleanup)) {
        this.$Message.warning(this.$t('term.framework.selfcheck.chooseimpact'));
        return;
      }
      if (this.$refs.execution && !this.$refs.execution.valid()) {
        this.expanded = true;
        this.tab = 'strategy';
        return;
      }
      const executionConfig = this.$utils.deepClone(this.config.executionConfig);
      executionConfig.pollInterval = Number(executionConfig.pollInterval);
      executionConfig.maxAttempts = executionConfig.pollInterval ? Number(executionConfig.maxAttempts) : 1;
      let formConfig = null;
      if (this.customForm) {
        try {
          formConfig = JSON.parse(this.formText);
          if (!formConfig || !Array.isArray(formConfig.fields) || !formConfig.fields.length) throw new Error();
        } catch {
          this.expanded = true;
          this.tab = 'form';
          this.$Message.warning(this.$t('term.framework.selfcheck.invalidform'));
          return;
        }
      }
      safetyKeys.forEach(key => {
        params[key] = [...new Set([...this.inherited(key), ...(this.config[key] || [])])];
      });
      return { ...params, risk, defaultScript, stopPollingField, executionConfig, formConfig };
    },
    // 预览仅使用后端校验并补全后的字段定义。
    async validateConfig(showPreview) {
      const params = this.params(true);
      if (!params) return;
      const source = this.formText;
      this.busy = true;
      try {
        const res = await this.$api.framework.apiManage.validateSelfCheck(params);
        if (res.Status !== 'OK') return;
        if (showPreview && source === this.formText && res.Return.formConfig) {
          const fields = res.Return.formConfig.fields;
          const value = {};
          fields.forEach(field => {
            value[field.name] = field.defaultValue != null ? field.defaultValue : field.multiple || field.type === 'checkbox' ? [] : null;
          });
          this.preview = { fields, value, source };
        } else {
          this.$Message.success(this.$t('term.framework.selfcheck.checked'));
        }
      } finally {
        this.busy = false;
      }
    },
    // 列明受影响场景，避免把接口或场景名称当作 HTML。
    confirmSave() {
      const params = this.params();
      if (!params) return;
      const { customConfig, scenarioList = [], handlerChanged } = this.metadata;
      const restoring = !params.statusOnly && this.readOnly && customConfig;
      const changed = customConfig && customConfig.risk !== this.config.risk;
      if (!this.disabling && !restoring && !changed && !handlerChanged) return this.save(params);
      const messages = [];
      if (this.disabling) messages.push(this.$t('term.framework.selfcheck.disableonly'));
      if (restoring) messages.push(this.$t('term.framework.selfcheck.restoreconfirm'));
      if (changed && !this.disabling) messages.push(this.$t('term.framework.selfcheck.impactconfirm'));
      if (handlerChanged) messages.push(this.$t('term.framework.selfcheck.handlerchanged'));
      if (scenarioList.length) messages.push(this.$t('term.framework.selfcheck.affected', { count: scenarioList.length, names: scenarioList.map(item => escape(item.name)).join(', ') }));
      this.$createDialog({
        title: this.$t('term.framework.selfcheck.config'),
        content: messages.join('<br>'),
        'on-ok': vnode => {
          vnode.isShow = false;
          this.save(params);
        }
      });
    },
    // 由列表统一关闭弹窗并刷新状态。
    async save(params) {
      this.busy = true;
      try {
        const res = await this.$api.framework.apiManage.saveSelfCheck(params);
        if (res.Status === 'OK') this.close(true);
      } finally {
        this.busy = false;
      }
    },
    close(saved = false) {
      this.$emit('close', saved);
    }
  },
  computed: {
    readOnly() {
      return this.mode === 'DEFAULT';
    },
    disabling() {
      return this.metadata && !!this.metadata.isActive && !this.config.isActive;
    },
    risks() {
      return [
        { value: 'READ_ONLY', text: this.$t('term.framework.selfcheck.query') },
        { value: 'SELF_CLEANING', text: this.$t('term.framework.selfcheck.clean'), disabled: !this.metadata.supportCleanup },
        { value: 'EXTERNAL_EFFECT', text: this.$t('term.framework.selfcheck.effect') }
      ];
    },
    languageExtension() {
      return createSelfCheckLanguageExtension(this.metadata, key => this.$t(key));
    },
    outputFields() {
      return createSelfCheckSchemaFieldList(this.metadata.outputSchema).map(field => ({ ...field, typeDisplay: field.typeText || field.type, descriptionText: field.description || field.help }));
    },
    // 内置保护项独立显示，选择器仅编辑新增项。
    protections() {
      const paths = schema => schema.map(field => ({ text: field.path, value: field.path }));
      return [
        { key: 'reservedVariables', label: this.$t('term.framework.selfcheck.reserved'), options: [] },
        { key: 'sensitiveParamPathList', label: this.$t('term.framework.selfcheck.sensitiverequest'), options: paths(createSelfCheckSchemaFieldList(this.metadata.inputSchema)) },
        { key: 'sensitiveResultPathList', label: this.$t('term.framework.selfcheck.sensitiveresponse'), options: paths(this.outputFields) }
      ];
    }
  },
  watch: {
    /** 删除条件后，避免仍选中已移除的页签。 */
    'config.executionConfig.conditionScript'(script) {
      if (!script && this.tab === 'condition') this.tab = 'script';
    }
  }
};
</script>
