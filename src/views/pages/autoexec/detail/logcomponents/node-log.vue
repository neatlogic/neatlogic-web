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
    <component
      :is="logAiSelectionComponent"
      v-if="logAiSelectionComponent"
      ref="logAiSelection"
      :logContext="buildLogAiContext()"
    ></component>
  </LogViewer>
</template>
<script>
import download from '@/resources/directives/download.js';
import ImportComponent from '@/views/components/import-component.js';
import LogViewer from './log-viewer.vue';

// 作业入口负责作业请求、下载、等待输入及选区上下文。
export default {
  components: {
    LogViewer,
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
    stdoutOperations: { type: Array, default: null },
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
    // 只有标准输出入口提供步骤列表，并将选区扩展为完整日志行。
    handleLogSelection(container) {
      if (this.$refs.logAiSelection) {
        const resolveSelection = this.stdoutOperations ? this.getStdoutLogSelection : null;
        this.$refs.logAiSelection.handleSelection(container, this.buildLogAiContext(), resolveSelection);
      }
    },
    // 固定选中的行和纯文本，助手打开后不受后续日志轮询影响。
    getStdoutLogSelection(range) {
      const viewer = this.$refs.viewer;
      const selection = viewer.getSelectedLogs(range);
      if (!selection) return null;
      return {
        selectedLog: selection.selectedLog,
        selectedLogRows: selection.selectedLogRows,
        ...this.getSelectedOperation(viewer.logContentList, selection.firstIndex, selection.lastIndex)
      };
    },
    // 根据 Runner 起止标记区分单个工具、跨工具和无明确归属的选区。
    getSelectedOperation(logs, firstIndex, lastIndex) {
      const operationNames = new Map();
      const collectNames = operations => {
        for (const operation of operations || []) {
          // 条件和循环容器也可能是 tool 类型，但不计入实际执行工具。
          const isContainer = operation.name === 'native/IF-Block' || operation.name === 'native/LOOP-Block';
          if (!isContainer && (operation.type === 'tool' || operation.type === 'script')) {
            operationNames.set(`${operation.name}_${operation.id}`, operation.name);
          }
          collectNames(operation.ifList);
          collectNames(operation.elseList);
          collectNames(operation.operations);
        }
      };
      collectNames(this.stdoutOperations);
      if (!operationNames.size) return {};

      const activeOperations = [];
      let selectedOperation;
      let hasBoundary = false;
      for (let index = 0; index < logs.length; index++) {
        if (index > lastIndex && hasBoundary) break;
        const { anchor, content } = logs[index];
        const boundary = /^------(START|END)--\[([^\]]+)\]/.exec(content);
        const startOperation = anchor || (boundary?.[1] === 'START' ? boundary[2] : '');
        const endOperation = boundary?.[1] === 'END' ? boundary[2] : '';
        if (!hasBoundary && (startOperation || endOperation)) {
          hasBoundary = true;
          // 首屏可能从工具正文开始，首个结束标记可以确定此前的归属。
          if (index >= firstIndex && operationNames.has(endOperation)) selectedOperation = endOperation;
        }
        if (index > lastIndex) continue;
        if (startOperation) activeOperations.push(startOperation);
        if (index >= firstIndex) {
          // 条件与循环会嵌套日志标记，以最内层的执行步骤为准。
          const operation = endOperation || activeOperations[activeOperations.length - 1];
          if (operationNames.has(operation)) {
            if (selectedOperation && selectedOperation !== operation) return { hasMultipleOperations: true };
            selectedOperation = operation;
          }
        }
        if (endOperation) {
          const position = activeOperations.lastIndexOf(endOperation);
          if (position >= 0) activeOperations.length = position;
        }
      }
      return { selectedOperationName: operationNames.get(selectedOperation) || '' };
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
    // 商业模块注册选区组件后，才挂载日志 AI 入口。
    logAiSelectionComponent() {
      return ImportComponent.autoexecLogAiSelection;
    },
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
