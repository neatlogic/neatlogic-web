<script>
import NodeLog from './node-log.vue';

export default {
  extends: NodeLog,
  data() {
    return { refreshInterval: 5000, terminalReads: 0 };
  },
  methods: {
    // 保留当前日志入口的请求参数，翻页及刷新由日志视图处理。
    readLog({direction, logPos}) {
      return this.$api.autoexec.job.getJobLog({
        jobId: this.jobData.id, runnerId: this.runnerData.id, status: this.jobData.status,
        direction, logPos: logPos || -1
      });
    }
  },
  computed: {
    pending() {
      return this.jobData.status === 'pending';
    },
    completedText() {
      return this.$t('page.dataloadingcompleted');
    },
    downloadConfig() {
      return {
        url: '/api/binary/autoexec/job/console/log/download',
        method: 'post',
        params: {
          jobId: this.jobData.id,
          runnerId: this.runnerData.id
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
      return this.mode == 'page' ? this.isHasExtraInfo ? '310px' : '247px' : '180px';
    }
  }
};
</script>
