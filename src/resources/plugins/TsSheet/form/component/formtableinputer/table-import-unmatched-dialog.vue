<template>
  <TsDialog
    :isShow="true"
    :title="$t('term.framework.tableimportunmatchedtitle')"
    :okText="$t('term.framework.tableimportcontinue')"
    :cancelText="$t('term.framework.tableimportcancel')"
    width="min(640px, 94vw)"
    @on-ok="$emit('confirm')"
    @on-close="$emit('cancel')"
  >
    <p class="mb-md">{{ $t('term.framework.tableimportunmatchedsummary', { rows: rowCount, count: items.length }) }}</p>
    <div class="tstable-container border radius-md unmatched-list">
      <table class="tstable-body">
        <thead>
          <tr>
            <th class="bg-grey row-number">{{ $t('term.framework.tableimportexcelrow') }}</th>
            <th class="bg-grey column-name">{{ $t('page.fieldname') }}</th>
            <th class="bg-grey">{{ $t('term.framework.tableimportoriginalvalue') }}</th>
          </tr>
        </thead>
        <tbody class="tbody-main">
          <tr v-for="(item, index) in items" :key="index" class="tstable-tr">
            <td>{{ item.rowIndex }}</td>
            <td>{{ item.label }}</td>
            <td>{{ item.value }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </TsDialog>
</template>
<script>
export default {
  name: 'TableImportUnmatchedDialog',
  props: {
    items: { type: Array, required: true }
  },
  computed: {
    rowCount() {
      return new Set(this.items.map(item => item.rowIndex)).size;
    }
  }
};
</script>
<style scoped lang="less">
.unmatched-list {
  max-height: 45vh;
  overflow: auto;
  table {
    width: 100%;
    table-layout: fixed;
  }
  th {
    position: sticky;
    top: 0;
    z-index: 1;
  }
  .row-number {
    width: 100px;
  }
  .column-name {
    width: 30%;
  }
  td {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
}
</style>
