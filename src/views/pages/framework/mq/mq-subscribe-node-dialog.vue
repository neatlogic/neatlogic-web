<template>
  <TsDialog v-bind="dialogConfig" :showCloseIcon="!saving" @on-close="close()">
    <template v-slot:header>
      <div>{{ title }}</div>
    </template>
    <template v-if="diagnosticFilter">
      <div v-if="!subscription" class="mb-md">
        <a href="#" class="tsfont-left text-action" @click.prevent="diagnosticFilter = null">{{ $t('term.framework.mqnode.settings') }}</a>
      </div>
      <TsTable
        v-bind="diagnosticData"
        :theadList="diagnosticColumns"
        :loading="loadingDiagnostic"
        @changeCurrent="loadDiagnostic"
        @changePageSize="changeDiagnosticPageSize"
      >
        <template v-slot:stage="{ row }">
          {{ $t('term.framework.mqnode.stages.' + row.stage) }}
        </template>
        <template v-slot:reason="{ row }">
          <div>{{ $t('term.framework.mqnode.reasons.' + row.reason) }}</div>
          <div class="text-grey">{{ row.exceptionType }}</div>
        </template>
        <template v-slot:result="{ row }">
          <span v-if="row.recoveredAt" class="text-success">{{ $t('term.framework.mqnode.recovered') }}</span>
          <span v-else class="text-error">{{ $t('term.framework.mqnode.unresolved') }}</span>
          <div v-if="row.isExcluded" class="text-grey">{{ $t('term.framework.mqnode.excluded') }}</div>
          <div v-else-if="!row.isActive" class="text-grey">{{ $t('term.framework.mqnode.inactive') }}</div>
        </template>
      </TsTable>
    </template>
    <template v-else>
      <div class="mb-md text-grey">{{ $t('term.framework.mqnode.description') }}</div>
      <TsTable
        :theadList="nodeColumns"
        :tbodyList="nodes"
        :loading="loadingNodes"
        :showPager="false"
      >
        <template v-slot:isExcluded="{ row }">
          <TsFormCheckbox
            :dataList="[{ value: row.serverId, text: $t('term.framework.mqnode.exclude') }]"
            :value="excludedIds.includes(row.serverId) ? [row.serverId] : []"
            :disabled="saving || (row.status === 'unregistered' && !row.isExcluded)"
            :isChangeWrite="false"
            @on-change="value => changeExclusion(row.serverId, value)"
          >
            <template v-slot:label="{ node }">
              <span class="node-exclusion-label">{{ node.text }} {{ node.value }}</span>
            </template>
          </TsFormCheckbox>
        </template>
        <template v-slot:serverId="{ row }">
          {{ row.serverId }}
          <Tag v-if="row.serverId === currentServerId" class="ml-xs" color="blue">{{ $t('term.process.currentnode') }}</Tag>
        </template>
        <template v-slot:status="{ row }">
          <span :class="row.status === 'startup' ? 'text-success' : 'text-grey'">
            {{ $t('term.framework.mqnode.' + row.status) }}
          </span>
        </template>
        <template v-slot:diagnosticCount="{ row }">
          <template v-if="row.diagnosticCount">
            <span v-if="row.unresolvedCount" class="mr-sm text-error">
              {{ $t('term.framework.mqnode.unresolvedcount', { count: row.unresolvedCount }) }}
            </span>
            <span v-else-if="row.isExcluded" class="mr-sm text-grey">{{ $t('term.framework.mqnode.excluded') }}</span>
            <a href="#" @click.prevent="openNodeDiagnostic(row)">{{ $t('term.framework.mqnode.seediagnostic') }}</a>
          </template>
          <span v-else-if="row.isExcluded" class="text-grey">{{ $t('term.framework.mqnode.excluded') }}</span>
          <span v-else class="text-grey">{{ $t('term.framework.mqnode.nodediagnosticempty') }}</span>
        </template>
      </TsTable>
      <div v-if="!loadingNodes && syncInterval" class="mt-md text-grey">
        <span class="mr-md">{{ $t('term.framework.mqnode.selectedcount', { count: excludedIds.length }) }}</span>
        <span class="mr-md">{{ $t('term.framework.mqnode.eligiblecount', { count: eligibleCount }) }}</span>
        <span>{{ $t('term.framework.mqnode.interval', { seconds: syncInterval }) }}</span>
      </div>
      <div v-if="confirmNoEligible" class="mt-md text-warning" role="alert">{{ $t('term.framework.mqnode.noeligiblenode') }}</div>
    </template>
    <template v-slot:footer>
      <Button v-if="diagnosticFilter" @click="close()">{{ $t('page.close') }}</Button>
      <template v-else>
        <Button v-if="policyError" :disabled="saving || loadingNodes" @click="loadNodes()">{{ $t('term.framework.mqnode.reload') }}</Button>
        <Button :disabled="saving" @click="close()">{{ $t('page.cancel') }}</Button>
        <Button
          type="primary"
          :loading="saving"
          :disabled="loadingNodes || !changeList.length"
          @click="save()"
        >{{ confirmNoEligible ? $t('page.confirm') : $t('page.save') }}</Button>
      </template>
    </template>
  </TsDialog>
</template>

<script>
export default {
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    TsFormCheckbox: () => import('@/resources/plugins/TsForm/TsFormCheckbox.vue')
  },
  props: {
    subscription: Object
  },
  data() {
    return {
      dialogConfig: { type: 'modal', isShow: true, maskClose: false, width: 'large' },
      nodes: [],
      currentServerId: null,
      excludedIds: [],
      syncInterval: null,
      loadingNodes: false,
      policyError: false,
      saving: false,
      confirmNoEligible: false,
      diagnosticFilter: null,
      diagnosticData: {},
      diagnosticPageSize: 20,
      loadingDiagnostic: false,
      diagnosticRequest: 0
    };
  },
  created() {
    if (this.subscription) {
      this.diagnosticFilter = { subscribeId: this.subscription.id };
      this.loadDiagnostic();
    } else {
      this.loadNodes();
    }
  },
  methods: {
    loadNodes() {
      this.loadingNodes = true;
      this.confirmNoEligible = false;
      this.$api.framework.mq.getSubscribeNodePolicy().then(res => {
        this.nodes = res.Return.tbodyList;
        this.currentServerId = res.Return.currentServerId;
        this.syncInterval = res.Return.syncInterval;
        this.excludedIds = this.nodes.filter(node => node.isExcluded === 1).map(node => node.serverId);
        this.policyError = false;
      }).catch(() => {
        this.policyError = true;
      }).finally(() => {
        this.loadingNodes = false;
      });
    },
    changeExclusion(serverId, value) {
      if (this.saving || value.includes(serverId) === this.excludedIds.includes(serverId)) {
        return;
      }
      this.confirmNoEligible = false;
      const next = this.excludedIds.filter(id => id !== serverId);
      this.excludedIds = next.concat(value);
    },
    openNodeDiagnostic(row) {
      this.confirmNoEligible = false;
      this.diagnosticData = {};
      this.diagnosticFilter = { serverId: row.serverId };
      this.loadDiagnostic();
    },
    loadDiagnostic(currentPage = 1) {
      const filter = this.diagnosticFilter;
      const request = ++this.diagnosticRequest;
      this.loadingDiagnostic = true;
      this.$api.framework.mq.searchSubscribeNodeDiagnostic({
        ...filter,
        currentPage,
        pageSize: this.diagnosticPageSize
      }).then(res => {
        if (this.diagnosticFilter === filter && this.diagnosticRequest === request) {
          this.diagnosticData = res.Return;
        }
      }).catch(() => {
        // 请求失败由公共拦截器提示。
      }).finally(() => {
        if (this.diagnosticFilter === filter && this.diagnosticRequest === request) {
          this.loadingDiagnostic = false;
        }
      });
    },
    changeDiagnosticPageSize(pageSize) {
      this.diagnosticPageSize = pageSize;
      this.loadDiagnostic();
    },
    save() {
      if (this.saving || !this.changeList.length) {
        return;
      }
      if (!this.eligibleCount && !this.confirmNoEligible) {
        this.confirmNoEligible = true;
        return;
      }
      this.saving = true;
      this.$api.framework.mq.saveSubscribeNodePolicy(this.changeList).then(() => {
        this.$Message.success(this.$t('term.framework.mqnode.saved'));
        this.$emit('close', true);
      }).catch(() => {
        this.confirmNoEligible = false;
        this.policyError = true;
      }).finally(() => {
        this.saving = false;
      });
    },
    close() {
      if (!this.saving) {
        this.$emit('close');
      }
    }
  },
  computed: {
    title() {
      if (this.subscription) {
        return this.$t('term.framework.mqnode.subscribediagnostic', { name: this.subscription.name });
      }
      if (this.diagnosticFilter) {
        return this.$t('term.framework.mqnode.nodediagnostic', { id: this.diagnosticFilter.serverId });
      }
      return this.$t('term.framework.mqnode.settings');
    },
    nodeColumns() {
      return [
        { key: 'isExcluded', title: this.$t('term.framework.mqnode.exclude') },
        { key: 'serverId', title: this.$t('page.serverid') },
        { key: 'ip', title: this.$t('term.framework.mqnode.ip') },
        { key: 'status', title: this.$t('term.framework.mqnode.nodestatus') },
        { key: 'diagnosticCount', title: this.$t('term.framework.mqnode.diagnostic') }
      ];
    },
    diagnosticColumns() {
      const columns = [
        { key: 'subscribeName', title: this.$t('term.framework.subscribe') },
        { key: 'topicName', title: this.$t('page.theme') },
        { key: 'handler', title: this.$t('term.framework.mqhandler') },
        { key: 'stage', title: this.$t('term.framework.mqnode.stage') },
        { key: 'firstFailedAt', title: this.$t('term.framework.mqnode.firstfailure'), type: 'time' },
        { key: 'lastFailedAt', title: this.$t('term.framework.mqnode.lastfailure'), type: 'time' },
        { key: 'reason', title: this.$t('term.framework.mqnode.reasonlabel') },
        { key: 'result', title: this.$t('term.framework.mqnode.result') },
        { key: 'recoveredAt', title: this.$t('term.framework.mqnode.recoveredat'), type: 'time' }
      ];
      if (this.subscription) {
        columns.splice(0, 1, { key: 'serverId', title: this.$t('page.serverid') });
      }
      return columns;
    },
    eligibleCount() {
      return this.nodes.filter(node => node.status === 'startup' && !this.excludedIds.includes(node.serverId)).length;
    },
    changeList() {
      const changes = [];
      this.nodes.forEach(node => {
        const isExcluded = this.excludedIds.includes(node.serverId) ? 1 : 0;
        if (isExcluded !== node.isExcluded) {
          changes.push({ serverId: node.serverId, isExcluded, revision: node.revision });
        }
      });
      return changes;
    }
  }
};
</script>

<style scoped lang="less">
.node-exclusion-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
