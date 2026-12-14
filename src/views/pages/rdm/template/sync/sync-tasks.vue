<template>
  <div>
    <template v-if="!taskId">
      <Alert v-if="!selectedId && failed" type="error">{{ $t('term.rdm.templatesync.failedload') }}</Alert>
      <TsTable
        v-bind="table"
        :fixedHeader="false"
        :theadList="columns"
        @changeCurrent="search"
        @changePageSize="search(1, $event)"
      >
        <template v-slot:operator="{row}">
          <UserCard
            :uuid="row.operatorUuid"
            :name="row.operator"
            :iconSize="20"
            :nameLength="6"
          ></UserCard>
        </template>
        <template v-slot:status="{row}">
          <CommonStatus :statusValue="statusValue(row.status)" :statusName="$t('term.rdm.templatesync.state.' + row.status)"></CommonStatus>
        </template>
        <template v-slot:progress="{row}">
          <Progress v-if="active(row)" :percent="percent(row)" status="active"></Progress>
          <div class="text-tip">{{ countText(row) }}</div>
        </template>
        <template v-slot:createTime="{row}">{{ row.createTime | formatDate }}</template>
        <template v-slot:endTime="{row}">
          <span v-if="row.endTime != null">{{ row.endTime | formatDate }}</span>
          <span v-else>—</span>
        </template>
        <template v-slot:timeCost="{row}">
          <span v-if="row.createTime == null || row.endTime == null || row.endTime < row.createTime">—</span>
          <span v-else-if="row.endTime - row.createTime < 1000">{{ row.endTime - row.createTime }}{{ $t('page.ms') }}</span>
          <span v-else>{{ row.endTime - row.createTime | formatTimeCost({ unit: 'millisecond' }) }}</span>
        </template>
        <template v-slot:action="{row}">
          <div class="tstable-action">
            <ul class="tstable-action-ul">
              <li class="tsfont-list" @click="openTask(row.id)">{{ $t('page.detail') }}</li>
              <li v-if="canRetry(row)" class="tsfont-time" @click="$emit('retry', row.id)">{{ $t('page.retry') }}</li>
            </ul>
          </div>
        </template>
      </TsTable>
      <Loading :loadingShow="!selectedId && loading"></Loading>
    </template>
    <TsDialog
      v-if="selectedId"
      v-bind="detailConfig"
      :showCloseIcon="!retrying"
      @on-close="closeDetail"
    >
      <template v-slot:header>
        <div class="overflow">
          <span>{{ $t('term.rdm.templatesync.detail') }}</span>
          <span v-if="task && task.templateName"> · {{ task.templateName }}</span>
        </div>
      </template>
      <Alert v-if="failed" type="error">{{ $t('term.rdm.templatesync.failedload') }}</Alert>
      <template v-if="task">
        <div class="flex-between mb-sm">
          <div class="flex-start align-center">
            <CommonStatus :statusValue="statusValue(task.status)" :statusName="$t('term.rdm.templatesync.state.' + task.status)"></CommonStatus>
            <span class="ml-md">{{ countText(task) }}</span>
          </div>
          <Button
            v-if="canRetry(task)"
            :loading="retrying"
            type="primary"
            @click="$emit('retry', task.id)"
          >{{ $t('term.rdm.templatesync.retry') }}</Button>
        </div>
        <Progress v-if="active(task)" :percent="percent(task)" status="active"></Progress>
        <TsTable
          :fixedHeader="false"
          :theadList="projectColumns"
          :tbodyList="task.projects"
        >
          <template v-slot:status="{row}">
            <CommonStatus :statusValue="statusValue(row.status)" :statusName="$t('term.rdm.templatesync.state.' + row.status)"></CommonStatus>
          </template>
          <template v-slot:name="{row}">
            <a v-if="!active(row)" @click="details(row)">{{ row.name }}</a>
            <span v-else>{{ row.name }}</span>
          </template>
          <template v-slot:currentStep="{row}">
            <span v-if="row.currentStep">{{ $t('term.rdm.templatesync.stepname.' + row.currentStep) }}</span>
          </template>
          <template v-slot:error="{row}"><div class="pre text-error text-word-break">{{ row.error }}</div></template>
        </TsTable>
        <div v-if="project" class="mt-lg">
          <div class="text-title mb-sm">{{ project.name }} · {{ $t('page.actionaudit') }}</div>
          <SyncChanges :items="changes"></SyncChanges>
          <Button
            v-if="changes.length < changeCount"
            class="mt-sm"
            :loading="reading"
            @click="details(project, detailPage + 1)"
          >{{ $t('page.loadmore') }}</Button>
        </div>
      </template>
      <Loading :loadingShow="loading"></Loading>
      <template v-slot:footer>
        <Button :disabled="retrying" @click="closeDetail">{{ $t('page.close') }}</Button>
      </template>
    </TsDialog>
  </div>
</template>

<script>
export default {
  components: {
    CommonStatus: () => import('@/resources/components/Status/CommonStatus.vue'),
    UserCard: () => import('@/resources/components/UserCard/UserCard.vue'),
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    SyncChanges: () => import('./sync-changes.vue')
  },
  props: {
    templateId: { type: [String, Number], required: true },
    taskId: [String, Number],
    retrying: Boolean
  },
  data() {
    return {
      detailConfig: {
        isShow: true,
        type: 'modal',
        width: 'medium',
        maskClose: false
      },
      sequence: 0,
      timer: null,
      loading: false,
      failed: false,
      task: null,
      project: null,
      selectedId: null,
      changes: [],
      changeCount: 0,
      detailPage: 1,
      reading: false,
      table: { currentPage: 1, pageSize: 10, tbodyList: [], rowNum: 0 },
      columns: [
        { key: 'operator', title: this.$t('page.operator'), width: 120 },
        { key: 'createTime', title: this.$t('page.createtime'), width: 160 },
        { key: 'endTime', title: this.$t('page.endtime'), width: 160 },
        { key: 'timeCost', title: this.$t('page.timecost') },
        { key: 'status', title: this.$t('page.status') },
        { key: 'progress', title: this.$t('term.rdm.templatesync.progress') },
        { key: 'action' }
      ],
      projectColumns: [
        { key: 'name', title: this.$t('page.project') },
        { key: 'status', title: this.$t('page.status') },
        { key: 'currentStep', title: this.$t('term.rdm.templatesync.step') },
        { key: 'error', title: this.$t('page.error') }
      ]
    };
  },
  created() {
    if (this.taskId) this.openTask(this.taskId);
    else this.search();
  },
  beforeDestroy() {
    this.sequence++;
    clearTimeout(this.timer);
  },
  methods: {
    active(row) {
      return ['queued', 'running'].includes(row.status);
    },
    canRetry(row) {
      return !this.active(row) && row.failedCount > 0;
    },
    // 同步状态映射到 CommonStatus 的主题配色，文案保留原始状态。
    statusValue(status) {
      return { queued: 'pending', success: 'succeed', partial: 'waiting' }[status] || status;
    },
    percent(task) {
      return task.totalCount ? Math.floor((task.successCount + task.failedCount) * 100 / task.totalCount) : 0;
    },
    countText(task) {
      return this.$t('term.rdm.templatesync.result', { total: task.totalCount, success: task.successCount, failed: task.failedCount });
    },
    search(currentPage = this.table.currentPage, pageSize = this.table.pageSize) {
      this.selectedId = null;
      this.task = null;
      this.project = null;
      this.read(currentPage, pageSize);
    },
    // 列表入口关闭详情后恢复原页轮询，新任务入口直接返回模板。
    closeDetail() {
      if (this.retrying) return;
      if (this.taskId) this.$emit('close');
      else this.search();
    },
    // 详情和列表共用同一个轮询计时器。
    openTask(id) {
      this.selectedId = id;
      this.read();
    },
    // 上一轮结束才调度下一轮，换页或离开后不再处理旧响应。
    async read(currentPage, pageSize, poll = false) {
      clearTimeout(this.timer);
      const seq = ++this.sequence;
      const api = this.$api.rdm.projecttemplate;
      this.loading = !poll;
      try {
        const res = this.selectedId ? await api.getSyncTask(this.selectedId) : await api.searchSyncTasks({ templateId: this.templateId, currentPage, pageSize });
        if (seq !== this.sequence) return;
        this.failed = res.Status !== 'OK';
        if (this.failed) return;
        if (this.selectedId) this.task = res.Return;
        else this.table = { ...res.Return, currentPage, pageSize };
        if (this.task ? this.active(this.task) : this.table.tbodyList.some(this.active)) {
          this.timer = setTimeout(() => this.read(currentPage, pageSize, true), 3000);
        }
      } catch (error) {
        if (seq === this.sequence) this.failed = true;
      } finally {
        if (seq === this.sequence) this.loading = false;
      }
    },
    // 日志按项目按需加载，不随进度轮询反复读取配置快照。
    async details(row, currentPage = 1) {
      if (this.reading) return;
      this.reading = true;
      this.project = row;
      if (currentPage === 1) {
        this.changes = [];
        this.changeCount = 0;
      }
      try {
        const res = await this.$api.rdm.projecttemplate.searchSyncDetails({ taskId: this.selectedId, projectId: row.projectId, currentPage, pageSize: 20 });
        if (this.project !== row || res.Status !== 'OK') return;
        this.detailPage = currentPage;
        this.changeCount = res.Return.rowNum;
        this.changes.push(...res.Return.tbodyList);
      } finally {
        this.reading = false;
      }
    }
  }
};
</script>
