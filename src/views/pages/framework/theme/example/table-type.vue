<template>
  <div class="padding">
    <TsTable class="table-preview" v-bind="tableConfig" :theadList="theadList"></TsTable>
  </div>
</template>
<script>
export default {
  name: '',
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue')
  },
  props: { item: Object, type: String, list: Array },
  data() {
    return {
      tableConfig: {
        rowNum: 0,
        pageSize: 20,
        currentPage: 1,
        tbodyList: [
          { name: 'test', url: 'NANSHAN', referenceCount: 100 },
          { name: 'test1', url: 'LUOHU', referenceCount: 200 },
          { name: 'test2', url: 'FUTIAN', referenceCount: 10 },
          { name: 'test3', url: 'BAOAN', referenceCount: 0 },
          { name: 'test4', url: 'LONGGANG', referenceCount: 60 }
        ]
      },
      theadList: [
        {
          key: 'name',
          title: this.$t('page.name'),
          type: 'linktext',
          textValue: 'views'
        },
        {
          key: 'url',
          title: this.$t('page.address')
        },
        {
          key: 'referenceCount',
          title: this.$t('page.count')
        }
      ]
    };
  }
};
</script>
<style lang="less" scoped>
// 全局表格可能只启用边框，示例始终展示斑马色，保留悬停和选中效果。
.table-preview ::v-deep .tstable-body > tbody > tr:nth-of-type(odd):not(:hover):not(.selected) {
  background-color: var(--table-stripe-color);
}
</style>
