<template>
  <div>
    <TsContain>
      <template v-slot:navigation>
        <span v-if="$hasBack()" class="tsfont-left text-action" @click="$back()">{{ $getFromPage() }}</span>
      </template>
      <template v-slot:topLeft>
        <span>{{ $t('term.framework.selfcheck.runhistory') }}</span>
      </template>
      <template v-slot:topRight>
        <CombineSearcher v-model="searchValue" v-bind="searchConfig" @change="searchRun(1)"></CombineSearcher>
      </template>
      <template v-slot:content>
        <TsTable
          v-bind="tableData"
          :theadList="theadList"
          @changeCurrent="searchRun"
          @changePageSize="changePageSize"
        >
          <template v-slot:id="{ row }">
            <span class="text-href" @click="showDetail(row)">{{ row.id || row.runId }}</span>
          </template>
          <template v-slot:status="{ row }">
            <CommonStatus :statusName="getStatusText(row.status)" :statusValue="getCommonStatusValue(row.status)"></CommonStatus>
          </template>
          <template v-slot:executorUuid="{ row }">
            <UserCard v-if="row.executorUuid" :uuid="row.executorUuid"></UserCard>
            <span v-else>-</span>
          </template>
          <template v-slot:durationMs="{ row }">
            <span v-if="row.durationMs != null">{{ row.durationMs | formatTimeCost({ unitNumber: 1, unit: 'millisecond' }) }}</span>
            <span v-else>-</span>
          </template>
          <template v-slot:action="{ row }">
            <div class="tstable-action">
              <ul class="tstable-action-ul">
                <li class="tsfont-eye" @click="showDetail(row)">{{ $t('page.view') }}</li>
              </ul>
            </div>
          </template>
        </TsTable>
      </template>
    </TsContain>
  </div>
</template>
<script>
import runDisplay from './selfcheck-run-display.js';
export default {
  name: 'SelfCheckRunManage',
  components: {
    TsContain: () => import('@/resources/components/TsContain/TsContain.vue'),
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    CombineSearcher: () => import('@/resources/components/CombineSearcher/CombineSearcher.vue'),
    UserCard: () => import('@/resources/components/UserCard/UserCard.vue')
  },
  mixins: [runDisplay],
  data() {
    return {
      searchValue: {},
      searchParam: {
        currentPage: 1,
        pageSize: 20
      },
      tableData: {},
      searchConfig: {
        labelPosition: 'left',
        searchList: [
          {
            type: 'select',
            name: 'status',
            label: this.$t('page.status'),
            dataList: ['PENDING', 'RUNNING', 'SUCCEED', 'FAILED', 'ABORTED'].map(value => ({
              value,
              text: this.getStatusText(value)
            })),
            transfer: true
          },
          {
            type: 'select',
            name: 'scenarioId',
            label: this.$t('term.framework.selfcheck.scenario'),
            dynamicUrl: '/api/rest/selfcheck/scenario/search',
            rootName: 'tbodyList',
            textName: 'name',
            valueName: 'id',
            search: true,
            transfer: true
          },
          {
            type: 'userselect',
            name: 'executorUuid',
            label: this.$t('page.executeuser'),
            groupList: ['user'],
            multiple: false,
            transfer: true
          },
          {
            type: 'timeselect',
            name: 'startTimeRange',
            label: this.$t('page.starttime'),
            transfer: true
          }
        ]
      },
      theadList: [
        { key: 'id', title: this.$t('term.framework.selfcheck.runid') },
        { key: 'scenarioName', title: this.$t('term.framework.selfcheck.scenario') },
        { key: 'status', title: this.$t('page.status') },
        { key: 'triggerType', title: this.$t('term.framework.selfcheck.triggertype') },
        { key: 'executorUuid', title: this.$t('page.executeuser') },
        { key: 'startTime', title: this.$t('page.starttime'), type: 'time' },
        { key: 'endTime', title: this.$t('page.endtime'), type: 'time' },
        { key: 'durationMs', title: this.$t('term.framework.selfcheck.duration') },
        { key: 'action', title: '', align: 'right' }
      ]
    };
  },
  created() {
    this.searchRun();
  },
  methods: {
    searchRun(currentPage) {
      if (currentPage) {
        this.searchParam.currentPage = currentPage;
      }
      const params = Object.assign({}, this.searchParam, this.searchValue);
      if (!params.status) {
        delete params.status;
      }
      this.$api.framework.selfcheck.searchRun(params).then(res => {
        if (res.Status === 'OK') {
          this.tableData = res.Return || {};
        }
      });
    },
    changePageSize(pageSize) {
      this.searchParam.pageSize = pageSize;
      this.searchRun(1);
    },
    showDetail(row) {
      this.$router.push({ name: 'scenario-run', query: { runId: row.runId || row.id } });
    }
  }
};
</script>
