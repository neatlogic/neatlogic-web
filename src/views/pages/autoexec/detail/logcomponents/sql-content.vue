<template>
  <div class="node-code padding radius-lg" :style="{ '--height': offsetHeight }">
    <div style="text-align:right" class="mb-nm action-group">
      <span class="padding-xs tsfont-copy cursor-pointer" :title="$t('page.copy')" @click="onCopy"></span>
      <span
        v-if="!isDownloading"
        v-download="downloadConfig"
        class="padding-xs tsfont-download cursor-pointer"
        :title="$t('page.download')"
      ></span>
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
    </div>
    <div ref="sqlContentContainer" @mouseup="handleLogSelection">
      <TsCodemirror :value="content" :is-read-only="true"></TsCodemirror>
    </div>
    <component
      :is="logAiSelectionComponent"
      v-if="logAiSelectionComponent"
      ref="logAiSelection"
      :logContext="buildLogAiContext()"
    ></component>
  </div>
</template>
<script>
import download from '@/resources/directives/download.js';
import ImportComponent from '@/views/components/import-component.js';
export default {
  name: '',
  components: {
    TsCodemirror: () => import('@/resources/plugins/TsCodemirror/TsCodemirror.vue')
  },
  directives: { download },
  filters: {},
  props: {
    jobData: Object,
    phaseData: Object,
    nodeData: Object,
    mode: {type: String, default: 'page'},
    isHasExtraInfo: Boolean
  },
  data() {
    return {
      content: '',
      isDownloading: false,
      encodeList: [], //编码列表
      encoding: 'UTF-8'
    };
  },
  beforeCreate() {},
  created() {},
  beforeMount() {},
  mounted() {
    this.getJobEncodeList();
    this.getContent();
  },
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {
  },
  destroyed() {},
  methods: {
    // SQL 源文件按编辑器正文复制。
    onCopy() {
      this.$utils.copyText(null, this.content);
    },
    getContent() {
      const param = {
        jobPhaseId: this.phaseData.id,
        resourceId: this.nodeData.resourceId,
        sqlName: this.nodeData.sqlFile,
        nodeId: this.nodeData.id,
        encoding: this.encoding
      };
      this.$api.autoexec.job
        .getSqlCode(param)
        .then(res => {
          if (res.Return && res.Return.lineList) {
            res.Return.lineList.forEach(c => {
              this.content += (c.content + '\n');
            });
          }
        });
    },
    getJobEncodeList() {
      this.$api.autoexec.job.getJobEncodeList().then(res => {
        this.encodeList = res.Return || [];
      });
    },
    changeEncoding(item) {
      this.encoding = item;
      this.content = '';
      this.getContent();
    },
    handleLogSelection() {
      if (this.$refs.logAiSelection) {
        this.$refs.logAiSelection.handleSelection(this.$refs.sqlContentContainer, this.buildLogAiContext());
      }
    },
    buildLogAiContext() {
      const jobData = this.jobData || {};
      const phaseData = this.phaseData || {};
      const nodeData = this.nodeData || {};
      return {
        type: 'sqlContent',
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
        sqlName: nodeData.sqlFile,
        execMode: phaseData.execMode
      };
    }
  },
  computed: {
    // 商业模块注册选区组件后，才挂载日志 AI 入口。
    logAiSelectionComponent() {
      return ImportComponent.autoexecLogAiSelection;
    },
    downloadConfig() {
      return {
        url: '/api/binary/autoexec/job/phase/node/sql/file/download',
        method: 'post',
        params: {
          jobPhaseId: this.phaseData.id,
          resourceId: this.nodeData.resourceId,
          nodeId: this.nodeData.id,
          sqlId: this.nodeData.id,
          sqlName: this.nodeData.sqlFile
        },
        changeStatus: status => {
          if (status == 'start') {
            this.isDownloading = true;
          } else if (status == 'success' || status == 'error') {
            this.isDownloading = false;
          }
        }
      };
    },
    offsetHeight() {
      return this.mode == 'page' ? this.isHasExtraInfo ? '310px' : '247px' : '165px';
    }
  },
  watch: {
  }
};
</script>
<style lang="less" scoped>
.node-code {
  position: relative;
  height: calc(100vh - var(--height));
}
</style>
