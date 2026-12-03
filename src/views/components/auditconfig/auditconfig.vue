<template>
  <Poptip
    v-model="isSettingVisible"
    width="250"
    popper-class="auditconfig-wap"
    style="text-align: left"
    :transfer="true"
  >
    <span class="tsfont-setting text-action">{{ buttonName }}</span>
    <div slot="title" class="pre">{{ title }}</div>
    <div slot="content">
      <TimeSelect
        ref="timeSelect"
        v-model="auditConfig"
        clearable
        v-bind="timeSelectConfig"
      ></TimeSelect>
      <div v-if="!help" class="mt-nm text-grey pre">{{ $t('message.autoexec.savedeadlinenolimit') }}</div>
      <div v-else style="white-space: normal; work-break: break-all;" class="mt-nm text-grey">
        {{ help }}
      </div>
      <div class="mt-nm text-right">
        <Button
          v-if="loadFailed"
          type="text"
          :loading="loading"
          @click="getAuditConfig()"
        >{{ $t('page.retry') }}</Button>
        <Button
          v-else
          type="primary"
          size="small"
          :loading="saving"
          :disabled="loading"
          @click="saveAuditConfig()"
        >{{ $t('page.save') }}</Button>
      </div>
    </div>
  </Poptip>
</template>
<script>
export default {
  name: '',
  components: {
    TimeSelect: () => import('@/resources/components/TimeSelect/TimeSelect')
  },
  props: {
    help: { type: String },
    allowClear: Boolean,
    auditName: { type: String },
    buttonName: {
      type: String,
      default() {
        return this.$t('page.setting');
      }
    },
    title: {
      type: String,
      default() {
        return this.$t('dialog.title.logsavedeadline');
      }
    }
  },
  data() {
    return {
      isSettingVisible: false,
      auditConfig: null,
      loading: false,
      saving: false,
      loadFailed: false,
      timeSelectConfig: {
        //时间选择器的数据
        border: 'border',
        placement: 'bottom-start',
        clearable: this.allowClear,
        isCustomDay: true,
        transfer: true,
        width: '100%',
        isMore: false,
        validateList: ['required'],
        type: 'datetimerange',
        format: 'yyyy-MM-dd HH:mm:ss'
      }
    };
  },
  beforeCreate() {},
  created() {
    this.getAuditConfig();
  },
  beforeMount() {},
  mounted() {},
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {},
  destroyed() {},
  methods: {
    // 配置加载完成后才允许保存，防止初始空值覆盖已有保留期限。
    async getAuditConfig() {
      if (this.loading) return;
      this.loading = true;
      try {
        const res = await this.$api.framework.auditconfig.getAuditConfig(this.auditName.toUpperCase());
        this.loadFailed = res.Status !== 'OK';
        if (!this.loadFailed) this.auditConfig = res.Return?.config ?? null;
      } catch (error) {
        this.loadFailed = true;
      } finally {
        this.loading = false;
      }
    },
    // 保存期间避免重复提交，失败时保留当前设置以便重试。
    async saveAuditConfig() {
      if (this.loading || this.saving || this.loadFailed) return;
      this.saving = true;
      try {
        const res = await this.$api.framework.auditconfig.saveApiConfig({
          name: this.auditName.toUpperCase(), config: this.auditConfig
        });
        if (res.Status === 'OK') {
          this.$Message.success(this.$t('message.savesuccess'));
          this.isSettingVisible = false;
        }
      } finally {
        this.saving = false;
      }
    }
  },
  filter: {},
  computed: {},
  watch: {}
};
</script>
<style lang="less">
.auditconfig-wap {
  .ivu-poptip-title:after {
    left: 16px;
    right: 16px;
  }
}
</style>
