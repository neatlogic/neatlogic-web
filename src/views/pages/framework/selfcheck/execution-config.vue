<template>
  <div>
    <TsFormItem v-if="risk === 'READ_ONLY'" :label="$t('term.framework.selfcheck.poll')">
      <TsFormSwitch :value="config.pollInterval !== 0 ? 1 : 0" @change="togglePoll"></TsFormSwitch>
      <div v-if="config.pollInterval !== 0" class="mt-sm">
        <Row :gutter="16">
          <Col :xs="24" :sm="12">
            <div class="flex-start">
              <span class="mr-xs">{{ $t('term.framework.selfcheck.interval') }}</span>
              <TsFormInput
                v-model="config.pollInterval"
                type="number"
                :min="1"
                :max="600"
                width="120px"
              ></TsFormInput>
              <span class="ml-xs">{{ $t('page.second') }}</span>
            </div>
          </Col>
          <Col :xs="24" :sm="12">
            <div class="flex-start">
              <span class="mr-xs">{{ $t('term.framework.selfcheck.maxattempts') }}</span>
              <TsFormInput
                v-model="config.maxAttempts"
                type="number"
                :min="1"
                :max="100"
                width="120px"
              ></TsFormInput>
              <span class="ml-xs">{{ $t('page.times') }}</span>
            </div>
          </Col>
        </Row>
        <div class="text-tip mt-xs">{{ $t('term.framework.selfcheck.polltip') }}</div>
      </div>
    </TsFormItem>
    <TsFormItem v-if="showCondition" :label="$t('term.framework.selfcheck.condition')">
      <StepCondition
        ref="condition"
        :config="config"
        :conditionUri="conditionUri"
        :conditionExtension="conditionExtension"
        :groups="groups"
        :previousItems="previousItems"
        :scenarioId="scenarioId"
      ></StepCondition>
    </TsFormItem>
    <TsFormItem :label="$t('term.framework.selfcheck.outputs')">
      <span class="tsfont-plus text-action" @click="config.outputs.push({ name: '', path: '' })">{{ $t('term.framework.selfcheck.variable') }}</span>
      <TsTable
        v-if="config.outputs.length"
        class="mt-sm"
        :theadList="columns"
        :tbodyList="config.outputs"
        :hideAction="true"
        :fixedHeader="false"
      >
        <template v-slot:name="{ index }">
          <TsFormInput v-model="config.outputs[index].name" placeholder="alertId" :maxlength="64"></TsFormInput>
        </template>
        <template v-slot:path="{ index }">
          <TsFormSelect
            :value="config.outputs[index].path"
            :dataList="pathOptions"
            :firstSelect="false"
            :isChangeWrite="false"
            placeholder="response.alertId"
            search
            allowCreate
            transfer
            @on-change="changePath(index, $event)"
          >
            <template v-slot:option="{ item }">
              {{ item.text }} <span class="text-grey">{{ item.typeDisplay }} {{ item.descriptionText }}</span>
            </template>
          </TsFormSelect>
        </template>
        <template v-slot:fieldInfo="{ row }">
          <span v-if="fieldsByPath.has(row.path)">{{ fieldsByPath.get(row.path).typeDisplay }} {{ fieldsByPath.get(row.path).descriptionText }}</span>
          <span v-else>-</span>
        </template>
        <template v-slot:remove="{ index }">
          <span class="tsfont-trash-o text-action" @click="config.outputs.splice(index, 1)">{{ $t('page.delete') }}</span>
        </template>
      </TsTable>
      <div v-if="config.outputs.length" class="text-tip mt-xs">{{ $t('term.framework.selfcheck.pathselecttip') }}</div>
      <div class="text-tip mt-xs">{{ $t('term.framework.selfcheck.outputtip') }}</div>
    </TsFormItem>
    <TsFormItem :label="$t('term.framework.selfcheck.stop')">
      <TsFormSwitch v-model="config.stopOnFailure" :trueValue="1" :falseValue="0"></TsFormSwitch>
    </TsFormItem>
    <TsFormItem v-if="risk === 'SELF_CLEANING'" :label="$t('term.framework.selfcheck.deferred')">
      <TsFormSwitch v-model="config.cleanupAtEnd" :trueValue="1" :falseValue="0"></TsFormSwitch>
    </TsFormItem>
  </div>
</template>
<script>
import { validVariable } from './selfcheck-condition.js';

export default {
  components: {
    StepCondition: () => import('./step-condition.vue'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect'),
    TsFormItem: () => import('@/resources/plugins/TsForm/TsFormItem'),
    TsFormInput: () => import('@/resources/plugins/TsForm/TsFormInput'),
    TsFormSwitch: () => import('@/resources/plugins/TsForm/TsFormSwitch'),
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue')
  },
  props: {
    // 接口默认策略不依赖场景内的前序步骤。
    showCondition: { type: Boolean, default: true },
    scenarioId: [String, Number],
    groups: { type: Array, required: true },
    previousItems: { type: Array, required: true },
    outputFields: { type: Array, required: true },
    conditionUri: { type: String, required: true },
    conditionExtension: { type: Object, required: true },
    config: { type: Object, required: true },
    risk: { type: String, default: '' }
  },
  data() {
    return {
      columns: [
        { key: 'path', title: this.$t('term.framework.selfcheck.path') },
        { key: 'fieldInfo', title: this.$t('page.description') },
        { key: 'name', title: this.$t('term.framework.selfcheck.variable') },
        { key: 'remove', title: '', width: 90 }
      ]
    };
  },
  methods: {
    /** 根据字段名填充变量名，保留手动修改过的别名。 */
    changePath(index, value) {
      const output = this.config.outputs[index];
      const path = value && !value.startsWith('response.') ? 'response.' + value : (value || '');
      const name = path.split('.').pop();
      if (!output.name || output.name === (output.path || '').split('.').pop()) {
        output.name = validVariable(name) ? name : '';
      }
      output.path = path;
    },
    /** 关闭轮询后恢复单次执行。 */
    togglePoll(enabled) {
      this.config.pollInterval = enabled ? 3 : 0;
      this.config.maxAttempts = enabled ? 10 : 1;
    },
    /** 校验轮询间隔、次数和输出映射。仅数值 0 表示关闭轮询。 */
    valid() {
      const interval = Number(this.config.pollInterval);
      const attempts = Number(this.config.maxAttempts);
      const validInterval = Number.isInteger(interval) && interval >= 1 && interval <= 600;
      const validAttempts = Number.isInteger(attempts) && attempts >= 1 && attempts <= 100;
      if (this.config.pollInterval !== 0 && (!validInterval || !validAttempts)) {
        this.$Message.warning(this.$t('term.framework.selfcheck.invalidpoll'));
        return false;
      }
      if (this.showCondition && (!this.$refs.condition || !this.$refs.condition.valid())) return false;
      const names = new Set();
      for (const output of this.config.outputs) {
        if (!validVariable(output.name) || !/^response(\.[a-zA-Z_0-9-]+)+$/.test(output.path || '') || names.has(output.name)) {
          this.$Message.warning(this.$t('term.framework.selfcheck.invalidoutput'));
          return false;
        }
        names.add(output.name);
      }
      return true;
    }
  },
  computed: {
    /** 只推荐可以提取为单个值的响应字段。 */
    pathOptions() {
      return this.outputFields.filter(field => /^[a-zA-Z0-9_-]+(\.[a-zA-Z0-9_-]+)*$/.test(field.path) &&
        !['JSONOBJECT', 'JSONARRAY', 'OBJECT', 'ARRAY', 'MAP', 'LIST'].includes(String(field.type).toUpperCase())
      ).map(field => ({ ...field, value: 'response.' + field.path, text: 'response.' + field.path }));
    },
    /** 手填路径没有对应的字段说明时保留原路径。 */
    fieldsByPath() {
      return new Map(this.pathOptions.map(field => [field.value, field]));
    }
  }
};
</script>
