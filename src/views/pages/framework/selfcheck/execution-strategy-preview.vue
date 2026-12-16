<template>
  <div class="pt-sm">
    <Row :gutter="16">
      <Col
        :xs="24"
        :sm="12"
        :lg="8"
        class="mb-md"
      >
        <div class="strategy-field">
          <div class="text-grey">{{ $t('term.framework.selfcheck.executionmode') }}</div>
          <span v-if="interval && attempts > 1">{{ $t('term.framework.selfcheck.pollsummary', { interval, attempts }) }}</span>
          <span v-else>{{ $t('term.framework.selfcheck.once') }}</span>
        </div>
      </Col>
      <Col
        :xs="24"
        :sm="12"
        :lg="8"
        class="mb-md"
      >
        <div class="strategy-field">
          <div class="text-grey">{{ $t('term.framework.selfcheck.failureaction') }}</div>
          <span>{{ $t(Number(config.stopOnFailure) === 1 ? 'term.framework.selfcheck.stopscene' : 'term.framework.selfcheck.continuescene') }}</span>
        </div>
      </Col>
      <Col
        v-if="risk === 'SELF_CLEANING' || Number(config.cleanupAtEnd) === 1"
        :xs="24"
        :sm="12"
        :lg="8"
        class="mb-md"
      >
        <div class="strategy-field">
          <div class="text-grey">{{ $t('term.framework.selfcheck.cleanuptime') }}</div>
          <span>{{ $t(Number(config.cleanupAtEnd) === 1 ? 'term.framework.selfcheck.deferred' : 'term.framework.selfcheck.afterstep') }}</span>
        </div>
      </Col>
    </Row>
    <div class="strategy-field">
      <div class="text-grey">{{ $t('term.framework.selfcheck.outputs') }}</div>
      <TsTable
        v-if="outputs.length"
        :theadList="columns"
        :tbodyList="outputs"
        :hideAction="true"
        :fixedHeader="false"
      >
        <template v-slot:path="{ row }"><code class="text-word-break">{{ row.path }}</code></template>
        <template v-slot:name="{ row }"><code class="text-word-break">{{ row.name }}</code></template>
      </TsTable>
      <div v-else>{{ $t('term.framework.selfcheck.nooutputs') }}</div>
    </div>
  </div>
</template>
<script>
export default {
  name: 'ExecutionStrategyPreview',
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue')
  },
  props: {
    config: { type: Object, required: true },
    risk: { type: String, default: '' }
  },
  computed: {
    /** 首次调用计入总次数。 */
    attempts() {
      return Number(this.config.maxAttempts) || 1;
    },
    /** 旧快照使用总时限，按后端相同的向上取整规则换算。 */
    interval() {
      if (this.config.pollInterval != null) return Number(this.config.pollInterval);
      return Math.ceil((this.config.pollTimeout || 0) / this.attempts);
    },
    /** 隔离表格选择状态，防止预览修改场景或运行快照。 */
    outputs() {
      return (this.config.outputs || []).map(({ name, path }) => ({ name, path }));
    },
    /** 按响应字段到变量的赋值顺序展示。 */
    columns() {
      return [
        { key: 'path', title: this.$t('term.framework.selfcheck.path') },
        { key: 'name', title: this.$t('term.framework.selfcheck.variable') }
      ];
    }
  }
};
</script>

<style scoped lang="less">
.strategy-field {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 16px;
  align-items: start;
}
</style>
