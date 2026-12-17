<template>
  <div>
    <TsContain border="border">
      <template v-slot:topRight>
        <CombineSearcher v-model="searchValue" v-bind="searchConfig" @change="searchChangelogAuditList(1)"></CombineSearcher>
      </template>
      <div slot="content">
        <TsTable
          v-if="tableData"
          v-bind="tableData"
          :theadList="theadList"
          @changeCurrent="searchChangelogAuditList"
          @changePageSize="changePageSize"
        >
          <template slot="sqlStatus" slot-scope="{ row }">
            <CommonStatus v-if="row.sqlStatus == 1" statusValue="succeed" :statusName="$t('page.success')"></CommonStatus>
            <CommonStatus v-else statusValue="failed" :statusName="$t('page.fail')"></CommonStatus>
          </template>
          <template slot="lcd" slot-scope="{ row }">
            {{ row.lcd | formatDate }}
          </template>
          <template v-slot:sql="{ row, index}">
            <Poptip
              v-if="row.sql"
              trigger="hover"
              :title="$t('term.framework.sqlsstatement')"
              word-wrap
              width="700"
              :transfer="true"
              placement="left"
            >
              <span class="tsfont-zirenwu" style="cursor:pointer"></span>
              <div
                slot="content"
                class="fz10 scroll"
                style="max-height:500px"
              >
                <div :id="'sql_' + row.version + '_' + row.moduleId + '_' + index">{{ row.sql }}</div>
                <div style="text-align:right"><Button size="small" @click="copySql('#sql_' + row.version + '_' + row.moduleId + '_' + index)">{{ $t('page.copy') }}</Button></div>
              </div>
            </Poptip>
          </template>
          <template v-slot:errorMsg="{ row, index}">
            <Poptip
              v-if="row.errorMsg"
              trigger="hover"
              :title="$t('term.framework.sqlsstatement')"
              word-wrap
              width="700"
              :transfer="true"
              placement="left"
            >
              <span class="tsfont-zirenwu" style="cursor:pointer"></span>
              <div
                slot="content"
                class="fz10 scroll"
                style="max-height:500px"
              >
                <div :id="'errorMsg_' + row.version + '_' + row.moduleId + '_' + index">{{ row.errorMsg }}</div>
                <div style="text-align:right"><Button size="small" @click="copySql('#errorMsg_' + row.version + '_' + row.moduleId + '_' + index)">{{ $t('page.copy') }}</Button></div>
              </div>
            </Poptip>
          </template>
        </TsTable>
      </div>
    </TsContain>
  </div>
</template>
<script>
export default {
  name: '',
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    CombineSearcher: () => import('@/resources/components/CombineSearcher/CombineSearcher.vue'),
    CommonStatus: () => import('@/resources/components/Status/CommonStatus.vue')
  },
  props: {},
  data() {
    return {
      searchValue: {},
      searchParam: {
        currentPage: 1,
        pageSize: 20
      },
      searchConfig: {
        labelPosition: 'left',
        searchList: [
          { type: 'text', name: 'version', label: this.$t('page.versions') },
          {
            type: 'select',
            name: 'sqlStatus',
            label: this.$t('page.status'),
            dataList: [
              { value: '1', text: this.$t('page.success') },
              { value: '0', text: this.$t('page.fail') }
            ],
            transfer: true
          }
        ]
      },
      theadList: [
        {
          key: 'version',
          title: this.$t('page.versions')
        },
        {
          key: 'moduleId',
          title: this.$t('page.module')
        },
        {
          key: 'sqlStatus',
          title: this.$t('page.status')
        },
        {
          key: 'sql',
          title: this.$t('term.framework.sqlsstatement')
        },
        {
          key: 'errorMsg',
          title: this.$t('term.framework.errorinfo')
        },
        {
          key: 'lcd',
          title: this.$t('term.autoexec.executiontime')
        }
      ],
      tableData: []
    };
  },
  created() {
    this.searchChangelogAuditList();
  },
  methods: {
    // 每次用当前筛选条件和分页参数查询，避免清空后沿用旧条件。
    searchChangelogAuditList(currentPage = 1) {
      this.searchParam.currentPage = currentPage;
      const params = { ...this.searchParam, ...this.searchValue };
      this.$api.framework.changelogaudit.searchChangelogAuditList(params).then(res => {
        this.tableData = res.Return;
      });
    },
    // 修改每页条数后从第一页查询。
    changePageSize(pageSize) {
      this.searchParam.pageSize = pageSize;
      this.searchChangelogAuditList();
    },
    copySql(id) {
      this.$utils.copyText(id);
    }
  },
  filter: {},
  computed: {},
  watch: {}
};
</script>
<style lang="less"></style>
