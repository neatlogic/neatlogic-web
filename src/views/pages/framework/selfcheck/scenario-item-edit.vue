<template>
  <TsDialog v-bind="dialogConfig" @on-close="close()">
    <template v-slot>
      <TsFormItem :label="$t('term.framework.selfcheck.target')" :required="true">
        <TsFormSelect
          ref="targetSelect"
          v-model="itemData.apiToken"
          mode="group"
          :clearable="false"
          dynamicUrl="/api/rest/selfcheck/target/search"
          rootName="tbodyList"
          childrenName="apiList"
          parentValueName="moduleGroup"
          parentTextName="moduleGroupName"
          valueName="token"
          textName="name"
          :dynamicDefaultValue="itemData.apiToken ? [itemData.apiToken] : []"
          :pageSize="50"
          :search="true"
          :groupCollapsible="true"
          :validateList="['required']"
          transfer
          @on-change="changeTarget"
        >
          <template v-slot:option="{ item: api }">
            <div>
              <span>{{ api.name }}</span>
              <span class="text-grey ml-xs">{{ api.risk }}</span>
              <div class="text-grey fz10">{{ api.token }}</div>
            </div>
          </template>
        </TsFormSelect>
        <div v-if="targetUnavailable" class="text-warning">{{ $t('term.framework.selfcheck.targetunavailable') }}</div>
      </TsFormItem>
      <TsFormItem v-if="currentTarget" :label="$t('page.description')">
        <div>{{ currentTarget.description || '-' }}</div>
        <div class="text-grey fz10 mt-xs">{{ currentTarget.token }} · {{ currentTarget.risk }}</div>
        <div v-if="risk === 'EXTERNAL_EFFECT'" class="text-warning mt-xs tsfont-warning-s">{{ $t('term.framework.selfcheck.external') }}</div>
      </TsFormItem>
      <TsFormItem :label="$t('page.isactive')">
        <TsFormSwitch v-model="itemData.isActive" :trueValue="1" :falseValue="0"></TsFormSwitch>
      </TsFormItem>
      <TsFormItem :label="$t('term.framework.selfcheck.apitimeout')">
        <div class="flex-start">
          <TsFormInput
            v-model="itemData.apiTimeout"
            type="number"
            :min="1"
            :max="120"
            width="120px"
          ></TsFormInput>
          <span class="ml-xs">{{ $t('page.second') }}</span>
        </div>
      </TsFormItem>
      <TsFormItem v-if="currentTarget" :label="$t('term.framework.selfcheck.requestparamdescription')">
        <TsTable
          v-if="inputParamList.length"
          :theadList="requestParamTheadList"
          :tbodyList="inputParamList"
          :hideAction="true"
          :fixedHeader="false"
        ></TsTable>
        <div v-else class="text-tip">{{ $t('term.framework.selfcheck.norequestparam') }}</div>
      </TsFormItem>
      <TsFormItem :label="$t('term.framework.selfcheck.requestparam')">
        <RequestForm
          v-if="formConfig"
          :key="currentTarget.token"
          ref="requestForm"
          v-model="formRequest"
          :fields="formConfig.fields"
          :previousItems="previousItems"
        ></RequestForm>
        <TsMonacoEditor
          v-else
          ref="requestEditor"
          v-model="requestParamText"
          codeMode="json"
          height="180px"
          :modelUri="modelUri('request')"
        ></TsMonacoEditor>
        <div v-if="!formConfig && outputGroups.length" class="mt-xs">
          <span class="text-tip">{{ $t('term.framework.selfcheck.insertrequest') }}</span>
          <div v-for="group in outputGroups" :key="group.value">
            <span class="text-grey">{{ group.text }}</span>
            <span
              v-for="variable in group.children"
              :key="variable.value"
              class="ml-sm text-href"
              :title="variable.path"
              @click="$refs.requestEditor.insertText('${' + variable.value + '}')"
            >{{ variable.value }}</span>
          </div>
        </div>
      </TsFormItem>
      <TsFormItem v-if="currentTarget" :label="$t('term.framework.selfcheck.responseparamdescription')">
        <TsTable
          v-if="outputParamList.length"
          :theadList="responseParamTheadList"
          :tbodyList="outputParamList"
          :hideAction="true"
          :fixedHeader="false"
        ></TsTable>
        <div v-else class="text-tip">{{ $t('term.framework.selfcheck.noresponseparam') }}</div>
      </TsFormItem>
      <TsFormItem :label="$t('term.framework.selfcheck.script')" :required="true">
        <div v-if="isCallOnly" class="text-tip mb-xs">{{ $t('term.framework.selfcheck.callonlytip') }}</div>
        <div v-else class="text-tip mb-xs">{{ $t('term.framework.selfcheck.scriptbodytip') }}</div>
        <div class="mb-xs">
          <span v-if="validating" class="text-grey">{{ $t('page.validating') }}</span>
          <span v-else-if="isScriptValid" class="text-success tsfont-check">{{ $t('message.validatesuccess') }}</span>
          <span v-else-if="scriptValidated" class="text-error tsfont-close">{{ $t('term.framework.selfcheck.scriptinvalid') }}</span>
        </div>
        <TsMonacoEditor
          ref="scriptEditor"
          v-model="itemData.verifyScript"
          codeMode="selfcheck-javascript"
          height="320px"
          :languageExtension="languageExtension"
          :modelUri="modelUri('script')"
          :markerList="diagnosticList"
          markerOwner="selfcheck-validate"
          @change="scheduleValidate"
        ></TsMonacoEditor>
        <ul v-if="diagnosticList.length" class="mt-md">
          <li
            v-for="(diagnostic, index) in diagnosticList"
            :key="index"
            class="text-error text-href mb-xs"
            @click="revealDiagnostic(diagnostic)"
          >
            <span>{{ getDiagnosticText(diagnostic) }}</span>
            <div v-if="diagnostic.sourceSnippet" class="text-grey mt-xs">
              <code>{{ diagnostic.sourceSnippet }}</code>
            </div>
          </li>
        </ul>
      </TsFormItem>
      <TsFormItem :label="$t('term.framework.selfcheck.scripttimeout')">
        <div class="flex-start">
          <TsFormInput
            v-model="itemData.scriptTimeout"
            type="number"
            :min="1"
            :max="10"
            width="120px"
          ></TsFormInput>
          <span class="ml-xs">{{ $t('page.second') }}</span>
        </div>
      </TsFormItem>
      <ExecutionConfig
        :key="itemData.apiToken"
        ref="strategy"
        :groups="outputGroups"
        :previousItems="previousItems"
        :scenarioId="scenarioId"
        :outputFields="outputParamList"
        :config="itemData.executionConfig"
        :risk="risk"
        :conditionUri="modelUri('condition')"
        :conditionExtension="conditionExtension"
      ></ExecutionConfig>
      <TsFormItem :label="$t('term.framework.selfcheck.debugvars')">
        <TsMonacoEditor
          v-model="debugText"
          codeMode="json"
          height="140px"
          :modelUri="modelUri('debug')"
        ></TsMonacoEditor>
        <div class="text-tip mt-xs">{{ $t('term.framework.selfcheck.debugtip') }}</div>
      </TsFormItem>
      <div v-if="testResult" class="mt-lg bg-block padding-md radius-lg">
        <div ref="testResultTitle" class="text-bold mb-md">{{ $t('term.framework.selfcheck.testresult') }}</div>
        <div v-if="testResultOutdated" class="text-warning mb-md">{{ $t('term.framework.selfcheck.testresultoutdated') }}</div>
        <SelfCheckExecutionResult
          :key="testRequestId"
          :result="testResult"
          initialTab="response"
          @ready.once="scrollToTestResult(testRequestId)"
        ></SelfCheckExecutionResult>
      </div>
    </template>
    <template v-slot:footer>
      <Button @click="close()">{{ $t('page.cancel') }}</Button>
      <Button :loading="testing" :disabled="targetUnavailable" @click="confirmTest">{{ $t('page.test') }}</Button>
      <Button type="primary" :loading="validating" @click="confirm">{{ $t('page.confirm') }}</Button>
    </template>
  </TsDialog>
</template>
<script>
import { variableGroups } from './selfcheck-condition.js';
import { createDefaultScript, createSelfCheckLanguageExtension, createSelfCheckSchemaFieldList } from './selfcheck-language-extension.js';

/** 历史检查项默认执行一次，原有的清理和失败行为保持不变。 */
function createConfig(overrides) {
  return Object.assign({ pollInterval: 0, maxAttempts: 1, outputs: [], conditionScript: '', stopOnFailure: 0, cleanupAtEnd: 0 }, overrides);
}

export default {
  name: 'SelfCheckScenarioItemEdit',
  components: {
    TsFormItem: () => import('@/resources/plugins/TsForm/TsFormItem'),
    TsFormInput: () => import('@/resources/plugins/TsForm/TsFormInput'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect'),
    TsFormSwitch: () => import('@/resources/plugins/TsForm/TsFormSwitch'),
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    TsMonacoEditor: () => import('@/resources/plugins/TsMonacoEditor/TsMonacoEditor.vue'),
    RequestForm: () => import('./request-form.vue'),
    ExecutionConfig: () => import('./execution-config.vue'),
    SelfCheckExecutionResult: () => import('./execution-result.vue')
  },
  props: {
    item: { type: Object, default: null },
    scenarioId: [String, Number],
    previousItems: { type: Array, default: () => [] }
  },
  data() {
    const isNew = !this.item;
    const itemData = this.item
      ? this.$utils.deepClone(this.item)
      : {
        isActive: 1,
        apiToken: '',
        requestParam: {},
        verifyScript: createDefaultScript(),
        scriptTimeout: 3,
        apiTimeout: 30
      };
    let requestParamText = '';
    if (typeof itemData.requestParam === 'string') {
      try {
        requestParamText = JSON.stringify(JSON.parse(itemData.requestParam), null, 2);
      } catch {
        requestParamText = itemData.requestParam;
      }
    } else {
      requestParamText = JSON.stringify(itemData.requestParam || {}, null, 2);
    }
    itemData.executionConfig = createConfig(itemData.executionConfig);
    let formRequest = {};
    try {
      formRequest = JSON.parse(requestParamText) || {};
    } catch {
      // 保留原始文本，由 JSON 编辑器显示并修正。
      formRequest = null;
    }
    return {
      formRequest,
      debugText: '{}',
      itemData,
      requestParamText,
      currentTarget: null,
      targetUnavailable: false,
      previousSchemas: new Map(),
      previousApiToken: itemData.apiToken || '',
      isAutoScript: isNew,
      applyingDefaultScript: false,
      diagnosticList: itemData.diagnosticList || [],
      isScriptValid: itemData.isScriptValid === true || itemData.isScriptValid === 1,
      scriptValidated: itemData.isScriptValid != null,
      validateTimer: null,
      validating: false,
      testing: false,
      testResult: null,
      testRequestId: 0,
      lastTestSignature: '',
      isClosed: false,
      validationRequestId: 0,
      dialogConfig: {
        title: this.$t('term.framework.selfcheck.itemconfig'),
        type: 'slider',
        width: 'large',
        maskClose: false,
        isShow: true
      },
      requestParamTheadList: [
        { key: 'path', title: this.$t('page.name') },
        { key: 'typeDisplay', title: this.$t('page.type') },
        { key: 'requiredText', title: this.$t('page.isrequired'), width: 90 },
        { key: 'ruleText', title: this.$t('page.rule') },
        { key: 'descriptionText', title: this.$t('page.description') }
      ],
      responseParamTheadList: [
        { key: 'path', title: this.$t('page.name') },
        { key: 'typeDisplay', title: this.$t('page.type') },
        { key: 'descriptionText', title: this.$t('page.description') }
      ]
    };
  },
  created() {
    this.loadCurrentTarget();
  },
  beforeDestroy() {
    this.invalidatePendingRequests();
  },
  methods: {
    modelUri(type) {
      return `inmemory://selfcheck/item/${this.itemData.id || 'new'}/${type}`;
    },
    /** 一次查询当前目标及有输出的前序目标，补齐变量类型和说明。 */
    loadCurrentTarget() {
      const token = this.itemData.apiToken;
      const tokens = new Set();
      if (token) tokens.add(token);
      for (const item of this.previousItems || []) {
        if (item.isActive && item.apiToken && item.executionConfig && item.executionConfig.outputs && item.executionConfig.outputs.length) {
          tokens.add(item.apiToken);
        }
      }
      if (!tokens.size) return;
      this.$api.framework.selfcheck.searchTarget({
        currentPage: 1,
        pageSize: 1,
        defaultValue: Array.from(tokens)
      }).then(res => {
        if (this.isClosed || res.Status !== 'OK') return;
        const groups = res.Return && res.Return.tbodyList;
        const schemas = new Map();
        for (const name of tokens) {
          const api = this.findTarget(groups, name);
          if (api) schemas.set(name, createSelfCheckSchemaFieldList(api.outputSchema).map(field => this.formatSchemaField(field)));
        }
        this.previousSchemas = schemas;
        if (token && token === this.itemData.apiToken) {
          this.currentTarget = this.findTarget(groups, token);
          this.targetUnavailable = !this.currentTarget;
          const fields = this.currentTarget && this.currentTarget.formConfig && this.currentTarget.formConfig.fields;
          if (fields && this.formRequest && !this.canDisplayRequest(fields, this.formRequest)) {
            this.formRequest = null;
          }
          if (this.currentTarget && this.currentTarget.defaultScript) {
            this.isAutoScript = this.itemData.verifyScript === this.currentTarget.defaultScript;
          }
        }
      });
    },
    findTarget(groupList, token) {
      for (const group of groupList || []) {
        const target = (group.apiList || []).find(api => api.token === token);
        if (target) {
          return target;
        }
      }
      return null;
    },
    changeTarget(value) {
      const target = arguments[2];
      if (!value) {
        this.itemData.apiToken = this.previousApiToken;
        return;
      }
      const resetsForm = this.formConfig || (target && target.formConfig);
      if (this.previousApiToken && this.previousApiToken !== value) {
        const nextToken = value;
        this.itemData.apiToken = this.previousApiToken;
        this.$createDialog({
          title: this.$t('page.warning'),
          content: this.$t(resetsForm ? 'term.framework.selfcheck.resetconfirm' : 'term.framework.selfcheck.switchapiconfirm'),
          'on-ok': vnode => {
            this.applyTarget(nextToken, target);
            vnode.isShow = false;
          }
        });
        return;
      }
      this.applyTarget(value, target);
    },
    /** 表单无法表达历史参数时退回 JSON 编辑，避免丢失字段。 */
    canDisplayRequest(fields, request) {
      return Object.keys(request).every(name => {
        const field = fields.find(item => item.name === name);
        if (!field) return false;
        const value = request[name];
        if (value == null) return true;
        if (field.multiple || field.type === 'checkbox') return Array.isArray(value) && value.every(entry => typeof entry !== 'object');
        if (field.type === 'number') return typeof value === 'number';
        return typeof value !== 'object';
      });
    },
    /** 只有切换目标时应用后端默认值，重新打开已保存的步骤保留原配置。 */
    applyTarget(token, target) {
      const config = target && target.formConfig;
      this.targetUnavailable = !target;
      if (token !== this.previousApiToken) {
        this.itemData.executionConfig = createConfig(this.$utils.deepClone((target && target.executionConfig) || (config && config.executionConfig) || {}));
      }
      if (token !== this.previousApiToken && (config || this.formConfig)) {
        const request = {};
        for (const field of (config && config.fields) || []) {
          if (field.defaultValue !== undefined) {
            request[field.name] = this.$utils.deepClone(field.defaultValue);
          } else {
            request[field.name] = field.multiple || field.type === 'checkbox' ? [] : null;
          }
        }
        this.formRequest = request;
        this.requestParamText = JSON.stringify(request, null, 2);
        this.isAutoScript = true;
      }
      if (target && target.risk !== 'READ_ONLY') {
        this.itemData.executionConfig.pollInterval = 0;
        this.itemData.executionConfig.maxAttempts = 1;
      }
      if (target && target.risk !== 'SELF_CLEANING') {
        this.itemData.executionConfig.cleanupAtEnd = 0;
      }
      this.itemData.apiToken = token;
      this.previousApiToken = token;
      this.currentTarget = target || null;
      if (this.isAutoScript) {
        this.applyingDefaultScript = true;
        this.itemData.verifyScript = (target && target.defaultScript) || createDefaultScript();
        this.$nextTick(() => {
          if (this.isClosed) {
            return;
          }
          this.applyingDefaultScript = false;
          this.scheduleValidate();
        });
      }
    },
    scheduleValidate() {
      if (this.isClosed) {
        return;
      }
      if (!this.applyingDefaultScript) {
        const defaultScriptList = [createDefaultScript()];
        if (this.currentTarget && this.currentTarget.defaultScript) {
          defaultScriptList.push(this.currentTarget.defaultScript);
        }
        this.isAutoScript = defaultScriptList.includes(this.itemData.verifyScript);
      }
      clearTimeout(this.validateTimer);
      this.scriptValidated = false;
      this.isScriptValid = false;
      this.validateTimer = setTimeout(() => this.validateScript(), 800);
    },
    async validateScript() {
      if (this.isClosed) {
        return false;
      }
      clearTimeout(this.validateTimer);
      if (!this.itemData.verifyScript) {
        this.scriptValidated = true;
        this.isScriptValid = false;
        this.diagnosticList = [];
        return false;
      }
      const script = this.itemData.verifyScript;
      const requestId = ++this.validationRequestId;
      this.validating = true;
      try {
        const res = await this.$api.framework.selfcheck.validateScript({ script });
        if (this.isClosed || requestId !== this.validationRequestId || script !== this.itemData.verifyScript) {
          return false;
        }
        if (res.Status === 'OK') {
          const result = res.Return || {};
          this.scriptValidated = true;
          this.isScriptValid = result.valid === true || result.valid === 1;
          this.diagnosticList = result.diagnosticList || [];
          return this.isScriptValid;
        }
      } finally {
        if (requestId === this.validationRequestId) {
          this.validating = false;
        }
      }
      return false;
    },
    /** 表单和 JSON 两种输入都按本次请求的快照提交。 */
    parseRequestParam() {
      if (this.formConfig) {
        return this.$utils.deepClone(this.formRequest);
      }
      return this.parseObject(this.requestParamText);
    },
    /** 调试变量和普通请求均限定为 JSON 对象。 */
    parseObject(text) {
      try {
        const value = JSON.parse(text || '{}');
        if (!value || Array.isArray(value) || typeof value !== 'object') {
          throw new Error(this.$t('term.framework.selfcheck.requestobjectrequired'));
        }
        return value;
      } catch (error) {
        this.$Message.error(error.message || this.$t('term.framework.selfcheck.requestjsoninvalid'));
        return null;
      }
    },
    validBasic() {
      const targetValid = this.$refs.targetSelect && this.$refs.targetSelect.valid();
      if (!targetValid || !this.itemData.verifyScript) {
        this.$Message.warning(this.$t('message.completerequired', { target: this.$t('term.framework.selfcheck.itemconfig') }));
        return false;
      }
      if (!this.currentTarget || (this.formConfig && (!this.$refs.requestForm || !this.$refs.requestForm.valid()))) {
        return false;
      }
      return this.$refs.strategy && this.$refs.strategy.valid();
    },
    buildItemData(requestParam) {
      const result = Object.assign({}, this.itemData, {
        requestParam,
        apiRisk: this.risk,
        executionConfig: this.$utils.deepClone(this.itemData.executionConfig),
        isScriptValid: this.isScriptValid,
        diagnosticList: this.diagnosticList,
        apiName: this.currentTarget && this.currentTarget.name
      });
      const config = result.executionConfig;
      config.pollInterval = Number(config.pollInterval) || 0;
      config.maxAttempts = config.pollInterval ? Number(config.maxAttempts) || 1 : 1;
      result.apiTimeout = Math.min(120, Math.max(1, Number(result.apiTimeout) || 30));
      result.scriptTimeout = Math.min(10, Math.max(1, Number(result.scriptTimeout) || 3));
      return result;
    },
    buildSubmitData(itemData) {
      return {
        id: itemData.id,
        isActive: itemData.isActive,
        sort: itemData.sort,
        apiToken: itemData.apiToken,
        requestParam: itemData.requestParam,
        executionConfig: itemData.executionConfig,
        verifyScript: itemData.verifyScript,
        apiTimeout: itemData.apiTimeout,
        scriptTimeout: itemData.scriptTimeout
      };
    },
    async confirm() {
      if (this.targetUnavailable) {
        if (!this.isClosed && this.item && !this.itemData.isActive) {
          this.close({ ...this.item, isActive: 0 });
        }
        return;
      }
      if (this.isClosed || !this.validBasic()) {
        return;
      }
      const requestParam = this.parseRequestParam();
      if (requestParam == null) {
        return;
      }
      await this.validateScript();
      if (!this.isClosed) {
        this.close(this.buildItemData(requestParam));
      }
    },
    /** 真实发送前明确告知外部副作用。 */
    confirmTest() {
      if (this.risk !== 'EXTERNAL_EFFECT') {
        this.testItem();
        return;
      }
      this.$createDialog({
        title: this.$t('page.warning'),
        content: this.$t('term.framework.selfcheck.external'),
        'on-ok': vnode => {
          vnode.isShow = false;
          this.testItem();
        }
      });
    },
    /** 固化本次提交参数，校验及执行完成后只展示仍属于当前窗口的结果。 */
    async testItem() {
      if (this.isClosed || this.targetUnavailable || this.testing || !this.validBasic()) {
        return;
      }
      const requestParam = this.parseRequestParam();
      if (requestParam == null) {
        return;
      }
      const variables = this.parseObject(this.debugText);
      if (!variables) {
        return;
      }
      this.testing = true;
      this.testResult = null;
      this.lastTestSignature = '';
      const requestId = ++this.testRequestId;
      const params = this.buildSubmitData(this.buildItemData(requestParam));
      params.variables = variables;
      try {
        const valid = await this.validateScript();
        if (this.isClosed || requestId !== this.testRequestId) {
          return;
        }
        if (!valid) {
          this.$Message.warning(this.$t('term.framework.selfcheck.fixscriptbeforetest'));
          return;
        }
        const res = await this.$api.framework.selfcheck.testItem(params);
        if (!this.isClosed && requestId === this.testRequestId && res.Status === 'OK' && res.Return) {
          const result = res.Return || {};
          result.verifyScript = result.verifyScript || params.verifyScript;
          this.testResult = result;
          this.lastTestSignature = JSON.stringify(params);
        }
      } finally {
        if (requestId === this.testRequestId) {
          this.testing = false;
        }
      }
    },
    /** 等待异步结果编辑器布局完成后再定位，避免首屏高度不足导致提前滚动。 */
    scrollToTestResult(requestId) {
      this.$nextTick(() => {
        if (!this.isClosed && this.testResult && requestId === this.testRequestId && this.$refs.testResultTitle) {
          this.$refs.testResultTitle.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
      });
    },
    getDiagnosticText(diagnostic) {
      const line = diagnostic.startLine || diagnostic.line || 1;
      const column = diagnostic.startColumn || diagnostic.column || 1;
      return `${line}:${column} ${diagnostic.errorType || ''} ${diagnostic.message || ''}`;
    },
    revealDiagnostic(diagnostic) {
      if (this.$refs.scriptEditor) {
        this.$refs.scriptEditor.revealMarker(diagnostic);
      }
    },
    /** 关闭与销毁共用失效逻辑，避免迟到响应更新已离开的窗口。 */
    invalidatePendingRequests() {
      this.isClosed = true;
      clearTimeout(this.validateTimer);
      this.validationRequestId++;
      this.testRequestId++;
      this.testing = false;
      this.validating = false;
      this.testResult = null;
    },
    /** 取消或确认均先终止窗口异步更新，再将结果交回父组件。 */
    close(result) {
      this.invalidatePendingRequests();
      this.$emit('close', result);
    },
    formatSchemaField(field) {
      const ruleList = [];
      if (field.rule) {
        ruleList.push(field.rule);
      }
      if (field.maxLength) {
        ruleList.push(`${this.$t('page.maxlength')}: ${field.maxLength}`);
      }
      const descriptionList = [];
      if (field.description) {
        descriptionList.push(field.description);
      }
      if (field.help && field.help !== field.description) {
        descriptionList.push(field.help);
      }
      return Object.assign({}, field, {
        typeDisplay: field.typeText || field.type || '-',
        requiredText: field.required ? this.$t('page.yes') : this.$t('page.no'),
        ruleText: ruleList.join(' / ') || '-',
        descriptionText: descriptionList.join(' / ') || '-'
      });
    }
  },
  computed: {
    /** 标明默认脚本只检查调用结果。 */
    isCallOnly() {
      return this.itemData.verifyScript === createDefaultScript();
    },
    /** 未声明表单或已有参数无法解析时仍可直接编辑 JSON。 */
    formConfig() {
      return this.formRequest && this.currentTarget && this.currentTarget.formConfig;
    },
    risk() {
      return this.currentTarget ? this.currentTarget.risk : this.itemData.apiRisk;
    },
    /** 仅比较实际提交字段；无效 JSON 只标记过期，不在计算属性中触发表单提示。 */
    testResultOutdated() {
      if (!this.testResult) {
        return false;
      }
      try {
        const requestParam = this.formConfig ? this.formRequest : JSON.parse(this.requestParamText || '{}');
        if (!requestParam || Array.isArray(requestParam) || typeof requestParam !== 'object') {
          return true;
        }
        const params = this.buildSubmitData(this.buildItemData(requestParam));
        params.variables = JSON.parse(this.debugText || '{}');
        return JSON.stringify(params) !== this.lastTestSignature;
      } catch {
        return true;
      }
    },
    inputParamList() {
      return createSelfCheckSchemaFieldList(this.currentTarget && this.currentTarget.inputSchema).map(field => this.formatSchemaField(field));
    },
    /** 变量名来自当前草稿，字段说明来自目标接口。 */
    outputGroups() {
      return variableGroups(this.previousItems, this.previousSchemas);
    },
    outputParamList() {
      return createSelfCheckSchemaFieldList(this.currentTarget && this.currentTarget.outputSchema).map(field => this.formatSchemaField(field));
    },
    /** 仅补全已启用的前序步骤声明的输出，实际取值由运行时决定。 */
    variableNames() {
      const names = new Set();
      for (const item of this.previousItems || []) {
        if (item.isActive === 1 || item.isActive === true) {
          for (const output of (item.executionConfig && item.executionConfig.outputs) || []) {
            if (output.name) {
              names.add(output.name);
            }
          }
        }
      }
      return Array.from(names);
    },
    /** 前置条件执行时尚未调用目标接口。 */
    conditionExtension() {
      return createSelfCheckLanguageExtension(this.currentTarget, key => this.$t(key), { condition: true, variableNames: this.variableNames });
    },
    languageExtension() {
      return createSelfCheckLanguageExtension(this.currentTarget, key => this.$t(key), { variableNames: this.variableNames });
    }
  }
};
</script>
