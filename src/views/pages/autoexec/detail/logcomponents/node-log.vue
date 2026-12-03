<template>
  <LogViewer
    ref="viewer"
    :encoding="encoding"
    class="job-log"
    :style="{ '--height': offsetHeight }"
    :loadLog="readLog"
    :pending="pending"
    :refreshInterval="refreshInterval"
    :terminalReads="terminalReads"
    :locationId="locationId"
    htmlContent
    @selection="handleLogSelection"
    @scroll="hideLogSelectionToolbar"
  >
    <template v-slot:tail="{ data }">
      <Waitinput
        v-if="nodeData && nodeData.status == 'waitInput' && data && data.interact"
        :jobData="jobData"
        :phaseData="phaseData"
        :nodeData="nodeData"
        :interactData="data.interact"
        @action="afterInteract"
      ></Waitinput>
    </template>
    <template v-slot:tools>
      <span
        v-if="!isDownloading"
        v-download="downloadConfig"
        class="tsfont-download action-item"
      >{{ $t('page.download') }}</span>
      <span v-else><Icon type="ios-loading" size="16" class="loading"></Icon></span>
      <span v-if="encodeList.length" class="action-item">
        <Dropdown trigger="click">
          <span class="tsfont-down">{{ encoding }}</span>
          <template slot="list">
            <DropdownMenu>
              <DropdownItem
                v-for="(item,index) in encodeList"
                :key="index"
                :disabled="encoding==item"
                @click.native="changeEncoding(item)"
              >{{ item }}</DropdownItem>
            </DropdownMenu>
          </template>
        </Dropdown>
      </span>
    </template>
    <template v-slot:status="{ complete }">
      <div class="desc-div">{{ complete ? completedText : $t('page.loading') }}</div>
    </template>
    <LogAiSelection ref="logAiSelection" :logContext="buildLogAiContext()"></LogAiSelection>
  </LogViewer>
</template>
<script>
import download from '@/resources/directives/download.js';
import LogViewer from './log-viewer.vue';

// 作业入口负责作业请求、下载、等待输入及选区上下文。
export default {
  components: {
    LogViewer,
    LogAiSelection: () => import('./log-ai-selection.vue'),
    Waitinput: () => import('./waitinput.vue')
  },
  directives: { download },
  props: {
    jobData: { type: Object }, //作业信息
    phaseData: { type: Object }, //阶段信息
    nodeData: { type: Object, default: () => {} }, //节点信息
    runnerData: { type: Object }, //执行器信息
    mode: { type: String, default: 'page' }, //page或 dialog两种模式，主要用来决定日志框高度
    locationId: {type: String}, //定位行id
    isHasExtraInfo: {type: Boolean} //是否有额外信息,主要用来计算内容高度
  },
  data() {
    return {
      isDownloading: false,
      encodeList: [],
      encoding: 'UTF-8',
      refreshInterval: null,
      terminalReads: 3
    };
  },
  mounted() {
    this.getJobEncodeList();
  },
  methods: {
    // 节点和 SQL 文件共用节点日志接口。
    readLog({direction, logPos}) {
      const params = {
        jobPhaseId: this.phaseData.id,
        status: this.nodeData.status,
        resourceId: this.nodeData.resourceId,
        nodeId: this.nodeData.id,
        encoding: this.encoding,
        direction,
        logPos: logPos || -1
      };
      if (this.nodeData.sqlFile) params.sqlName = this.nodeData.sqlFile;
      return this.$api.autoexec.job.getNodeLog(params);
    },
    afterInteract() {
      this.$refs.viewer.refresh();
      this.$emit('refresh');
    },
    getJobEncodeList() {
      this.$api.autoexec.job.getJobEncodeList().then(res => {
        this.encodeList = res.Return || [];
      });
    },
    // 日志视图重读正文时保留等待输入控件。
    changeEncoding(item) {
      this.encoding = item;
    },
    handleLogSelection(container) {
      if (this.$refs.logAiSelection) {
        this.$refs.logAiSelection.handleSelection(container, this.buildLogAiContext());
      }
    },
    hideLogSelectionToolbar() {
      if (this.$refs.logAiSelection) {
        this.$refs.logAiSelection.hideToolbar();
      }
    },
    buildLogAiContext() {
      const jobData = this.jobData || {};
      const phaseData = this.phaseData || {};
      const nodeData = this.nodeData || {};
      const runnerData = this.runnerData || {};
      const sourceType = nodeData.id ? 'node' : (phaseData.id ? 'phase' : 'job');
      return {
        type: sourceType,
        mode: this.mode,
        jobId: jobData.id,
        jobName: jobData.name,
        jobStatus: jobData.status,
        phaseId: phaseData.id,
        phaseName: phaseData.name,
        phaseStatus: phaseData.status,
        nodeId: nodeData.id,
        nodeName: nodeData.name || nodeData.nodeName,
        nodeStatus: nodeData.status,
        status: nodeData.status || phaseData.status || jobData.status,
        resourceId: nodeData.resourceId,
        resourceName: nodeData.resourceName,
        ip: nodeData.ip || nodeData.host,
        runnerId: runnerData.id,
        runnerName: runnerData.name,
        runnerHost: runnerData.host || runnerData.ip,
        runnerPort: runnerData.port,
        execMode: phaseData.execMode
      };
    }
  },
  computed: {
    pending() {
      return this.nodeData?.status === 'pending';
    },
    completedText() {
      return this.$t('page.loadfinish');
    },
    offsetHeight() {
      return this.mode == 'page' ? (this.isHasExtraInfo ? '330px' : '235px') : '190px';
    },
    downloadConfig() {
      return {
        url: '/api/binary/autoexec/job/phase/node/log/download',
        method: 'post',
        params: {
          jobPhaseId: this.phaseData.id,
          resourceId: this.nodeData.resourceId,
          sqlName: this.nodeData.sqlFile,
          nodeId: this.nodeData.id,
          runnerId: this.runnerData ? this.runnerData.id : null
        },
        changeStatus: status => {
          if (status == 'start') {
            this.isDownloading = true;
          } else if (status == 'success' || status == 'error') {
            this.isDownloading = false;
          }
        }
      };
    }
  }
};
</script>

<style lang="less" scoped>
.job-log {
  height: calc(100vh - var(--height));
  --log-time-width: 60px;
  --log-column-gap: 0px;
}
.desc-div {
  position: absolute;
  z-index: 10;
  bottom: 6px;
  right: 16px;
  text-align: right;
  opacity: 0.5;
  &:hover { opacity: 1; }
}
</style>
