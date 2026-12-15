// 历史列表、场景详情与单项调试共用同一套状态展示规则。
export default {
  components: {
    CommonStatus: () => import('@/resources/components/Status/CommonStatus.vue')
  },
  methods: {
    /** 使用已有状态多语言资源。 */
    getStatusText(status) {
      return this.$t(`term.framework.selfcheck.status.${String(status || 'UNKNOWN').toLowerCase()}`);
    },
    /** 将业务状态映射为公共状态组件的视觉状态。 */
    getCommonStatusValue(status) {
      if (status === 'SUCCEED' || status === 'SUCCESS') {
        return 'succeed';
      }
      if (status === 'PENDING') {
        return 'pending';
      }
      if (status === 'RUNNING') {
        return 'running';
      }
      if (status === 'ABORTED' || status === 'SKIPPED') {
        return 'aborted';
      }
      if (!status || status === 'NOT_REQUIRED') {
        return 'saved';
      }
      return 'failed';
    }
  }
};
